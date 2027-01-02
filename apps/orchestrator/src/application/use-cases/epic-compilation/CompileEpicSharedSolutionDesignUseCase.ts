import { randomUUID } from 'node:crypto';
import {
  computeSharedSolutionDesignInputDigest,
  createEpicCompilationCandidateId,
  createEpicSharedSolutionDesignId,
  createEpicSharedSolutionDesignRevision,
  createEpicSharedSolutionDesignRevisionId,
  createInitiativeId,
  createProductId,
  detectTargetRepoLayoutGaps,
  EpicCompilationCandidateNotFoundError,
  EpicSharedSolutionDesignValidationError,
  extractObservedTargetRepoLayout,
  isBlockingCandidateFinding,
  now as nowInstant,
  validateEpicSharedSolutionDesign,
  type AuthorityBundle,
  type AuthenticatedActor,
  type EpicArchitectureFoundationRevision,
  type EpicCompilationCandidate,
  type EpicSharedSolutionDesignRevision,
  type ObservedTargetRepoLayout,
  type SharedSolutionDesignPinnedInputs,
  type SharedSolutionDesignReadinessReport,
  type SharedSolutionDesignStalenessReport,
  type TargetRepoLayoutGap
} from '@solutions-studio/domain';
import type { IGenerationGateway } from '../../ports/generation/IGenerationGateway.js';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IOperationalLogger } from '../../ports/observability/index.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { StructuredGenerationRunner } from '../../generation/index.js';
import type { GetAuthorityBundleUseCase } from '../GetAuthorityBundleUseCase.js';
import {
  computeEngineeringDecisionDigest,
  evaluateSharedSolutionDesignLiveReports,
  loadSharedSolutionDesignLiveInputs,
  type SharedSolutionDesignLiveInputs
} from './resolveSharedSolutionDesignLiveState.js';
import {
  buildSharedSolutionDesignPrompt,
  SHARED_SOLUTION_DESIGN_SYSTEM_PROMPT,
  SharedSolutionDesignProposalSchema,
  validateSharedSolutionDesignProposalSemantic,
  type ProposedDesignPayload
} from './shared-solution-design/buildSharedSolutionDesignPrompt.js';
import { emitSharedSolutionDesignBlockingArtifacts } from './shared-solution-design/emitSharedSolutionDesignBlockingArtifacts.js';
import { normalizeSharedSolutionDesignSections } from './shared-solution-design/normalizeSharedSolutionDesignSections.js';

export interface CompileEpicSharedSolutionDesignInput {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly actor: AuthenticatedActor;
  readonly forceRecompile?: boolean;
}

export interface CompileEpicSharedSolutionDesignResult {
  readonly designRevision: EpicSharedSolutionDesignRevision;
  readonly readiness: SharedSolutionDesignReadinessReport;
  readonly staleness: SharedSolutionDesignStalenessReport;
  readonly reusedExisting: boolean;
  readonly newFindingsCount: number;
  readonly newProposalsCount: number;
}

export class CompileEpicSharedSolutionDesignUseCase {
  private readonly structuredRunner?: StructuredGenerationRunner;

  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly getAuthorityBundleUseCase: GetAuthorityBundleUseCase,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
    private readonly generationGateway?: IGenerationGateway,
    private readonly operationalLogger?: IOperationalLogger
  ) {
    if (this.generationGateway) {
      this.structuredRunner = new StructuredGenerationRunner(
        this.generationGateway,
        this.operationalLogger
      );
    }
  }

  async execute(
    input: CompileEpicSharedSolutionDesignInput
  ): Promise<CompileEpicSharedSolutionDesignResult> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);

    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    const now = nowInstant();
    const live = await loadSharedSolutionDesignLiveInputs({
      candidate,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      ...(this.architecturePolicyRepo
        ? { architecturePolicyRepo: this.architecturePolicyRepo }
        : {}),
      now
    });

    const baselineId = candidate.inputManifest.approvedBaselineId ?? live.latestBaseline?.id;
    if (!baselineId) {
      throw new EpicSharedSolutionDesignValidationError(
        `Candidate '${candidate.id}' requires an approved requirements baseline before compiling shared solution design`
      );
    }

    const foundation = live.latestArchitectureFoundation;
    if (!foundation) {
      throw new EpicSharedSolutionDesignValidationError(
        `Candidate '${candidate.id}' requires an architecture foundation revision before compiling shared solution design`
      );
    }

    const basePolicy = live.effectivePolicy.basePolicy;
    if (!basePolicy || !live.effectivePolicy.effectivePolicyDigest) {
      throw new EpicSharedSolutionDesignValidationError(
        `Candidate '${candidate.id}' requires an approved product architecture policy before compiling shared solution design`
      );
    }

    const scope = {
      kind: 'initiative' as const,
      productId,
      initiativeId
    };
    const authorityBundle = await this.getAuthorityBundleUseCase.execute({
      baselineId,
      scope
    });

    const pinnedInputs = this.buildPinnedInputs({
      candidate,
      baselineId,
      live,
      foundation
    });
    const inputDigest = computeSharedSolutionDesignInputDigest(pinnedInputs);

    const existingRevisions = await this.epicCompilationRepo.listSharedSolutionDesignRevisions(
      candidate.id,
      productId
    );
    const latest = existingRevisions[0];
    if (latest && !input.forceRecompile) {
      const latestReports = evaluateSharedSolutionDesignLiveReports({
        revision: latest,
        live
      });
      if (!latestReports.staleness.isStale && latest.inputDigest === inputDigest) {
        return {
          designRevision: latest,
          readiness: latestReports.readiness,
          staleness: latestReports.staleness,
          reusedExisting: true,
          newFindingsCount: 0,
          newProposalsCount: 0
        };
      }
    }

    const observedLayout = extractObservedTargetRepoLayout(live.repositorySnapshot);
    const layoutGaps = detectTargetRepoLayoutGaps({
      ...(live.repositorySnapshot ? { snapshot: live.repositorySnapshot } : {}),
      ...(live.effectivePolicy.resolvedStackConstraints?.effective
        ? { stackConstraints: live.effectivePolicy.resolvedStackConstraints.effective }
        : {}),
      architectureFoundation: foundation,
      ...(live.latestBehavioralSpec ? { behavioralSpec: live.latestBehavioralSpec } : {}),
      requirements: authorityBundle.requirements,
      ...(live.latestVisualIntentContract
        ? { visualIntentContract: live.latestVisualIntentContract }
        : {}),
      designRequired: candidate.inputManifest.designBranch.required
    });

    const proposed = await this.tryGenerateProposal({
      authorityBundle,
      foundation,
      live,
      observedLayout,
      layoutGaps
    });

    const synthesized = normalizeSharedSolutionDesignSections({
      candidate,
      authorityBundle,
      foundation,
      live,
      proposed,
      layoutGaps
    });

    const revisionId = createEpicSharedSolutionDesignRevisionId(`ssd-rev-${randomUUID()}`);
    const designId = latest?.designId ?? createEpicSharedSolutionDesignId(`ssd-${candidate.id}`);
    const revisionNumber = latest ? latest.revisionNumber + 1 : 1;

    const draftRevision = createEpicSharedSolutionDesignRevision({
      id: revisionId,
      designId,
      productId,
      initiativeId,
      candidateId: candidate.id,
      revisionNumber,
      ...(latest ? { supersedesRevisionId: latest.id } : {}),
      status: 'DRAFT',
      pinnedInputs,
      rationaleSummary: synthesized.rationaleSummary,
      sharedBoundaries: synthesized.sharedBoundaries,
      integrationContracts: synthesized.integrationContracts,
      migrationConstraints: synthesized.migrationConstraints,
      securityConstraints: synthesized.securityConstraints,
      uiDesignConstraints: synthesized.uiDesignConstraints,
      designDecisions: synthesized.designDecisions,
      assumptions: synthesized.assumptions,
      architectureConflicts: synthesized.architectureConflicts,
      untrustedEvidenceCitations: synthesized.untrustedEvidenceCitations,
      deferredToSdlc: synthesized.deferredToSdlc,
      createdAt: now,
      createdBy: input.actor.id
    });

    const validation = validateEpicSharedSolutionDesign(draftRevision, {
      policyProfileKind: basePolicy.profileKind,
      hasDomainModelingException: live.effectivePolicy.appliedExceptions.length > 0,
      ...(live.repositorySnapshot ? { repositorySnapshot: live.repositorySnapshot } : {})
    });

    const { newFindingsCount, newProposalsCount, resolvedStaleFindingsCount } =
      await emitSharedSolutionDesignBlockingArtifacts({
        requirementsRepo: this.requirementsRepo,
        candidate,
        baselineId,
        revision: draftRevision,
        validationIssues: validation.issues.map((i) => `${i.code}: ${i.message}`),
        authorityBundle,
        inputDigest,
        actorId: input.actor.id,
        now
      });

    const refreshedOpenBlockingFindings =
      newFindingsCount > 0 || resolvedStaleFindingsCount > 0
        ? (await this.requirementsRepo.listCandidateFindings(scope)).filter(
            isBlockingCandidateFinding
          )
        : live.openBlockingFindings;

    const reports = evaluateSharedSolutionDesignLiveReports({
      revision: draftRevision,
      live: {
        ...live,
        openBlockingFindings: refreshedOpenBlockingFindings
      }
    });

    const finalRevision = createEpicSharedSolutionDesignRevision({
      id: draftRevision.id,
      designId: draftRevision.designId,
      productId: draftRevision.productId,
      initiativeId: draftRevision.initiativeId,
      candidateId: draftRevision.candidateId,
      revisionNumber: draftRevision.revisionNumber,
      ...(draftRevision.supersedesRevisionId
        ? { supersedesRevisionId: draftRevision.supersedesRevisionId }
        : {}),
      status: reports.readiness.isReadyForApproval ? 'READY_FOR_APPROVAL' : 'PENDING_DECISIONS',
      pinnedInputs: draftRevision.pinnedInputs,
      rationaleSummary: draftRevision.rationaleSummary,
      sharedBoundaries: draftRevision.sharedBoundaries,
      integrationContracts: draftRevision.integrationContracts,
      migrationConstraints: draftRevision.migrationConstraints,
      securityConstraints: draftRevision.securityConstraints,
      uiDesignConstraints: draftRevision.uiDesignConstraints,
      designDecisions: draftRevision.designDecisions,
      assumptions: draftRevision.assumptions,
      architectureConflicts: draftRevision.architectureConflicts,
      untrustedEvidenceCitations: draftRevision.untrustedEvidenceCitations,
      deferredToSdlc: draftRevision.deferredToSdlc,
      createdAt: now,
      createdBy: input.actor.id
    });

    const persisted =
      await this.epicCompilationRepo.createSharedSolutionDesignRevision(finalRevision);

    return {
      designRevision: persisted,
      readiness: reports.readiness,
      staleness: reports.staleness,
      reusedExisting: false,
      newFindingsCount,
      newProposalsCount
    };
  }

  private buildPinnedInputs(input: {
    readonly candidate: EpicCompilationCandidate;
    readonly baselineId: string;
    readonly live: SharedSolutionDesignLiveInputs;
    readonly foundation: EpicArchitectureFoundationRevision;
  }): SharedSolutionDesignPinnedInputs {
    const { candidate, baselineId, live, foundation } = input;
    const basePolicy = live.effectivePolicy.basePolicy!;
    const approvedBaselineDigest =
      live.approvedBaselineDigest ??
      candidate.inputManifest.approvedBaselineDigest ??
      foundation.pinnedInputs.approvedBaselineDigest;

    const targetContext = live.repositorySnapshot
      ? {
          kind: 'repository-snapshot' as const,
          repositoryId: live.repositorySnapshot.repositoryId,
          snapshotId: live.repositorySnapshot.id,
          commitSha: live.repositorySnapshot.commitSha,
          manifestDigest: live.repositorySnapshot.manifestDigest
        }
      : {
          kind: 'declared-unseeded-empty' as const,
          prospectiveRepositorySlug:
            candidate.inputManifest.target.mode === 'greenfield-planning-only'
              ? candidate.inputManifest.target.prospectiveRepositorySlug
              : candidate.inputManifest.target.repositorySlug
        };

    return {
      approvedBaselineId: baselineId as SharedSolutionDesignPinnedInputs['approvedBaselineId'],
      approvedBaselineDigest,
      ...(live.latestBehavioralSpec
        ? {
            behavioralSpecRevisionId: live.latestBehavioralSpec.id,
            behavioralSpecContentDigest: live.latestBehavioralSpec.specContentDigest
          }
        : {}),
      policyId: basePolicy.policyId,
      policyRevisionId: basePolicy.policyRevisionId,
      policyRevisionNumber: basePolicy.revisionNumber,
      policyDigest: basePolicy.policyDigest,
      effectivePolicyDigest: live.effectivePolicy.effectivePolicyDigest!,
      policyProfileKind: basePolicy.profileKind,
      appliedExceptionRefs: live.effectivePolicy.appliedExceptions.map((e) => ({
        exceptionId: e.exceptionId,
        exceptionDigest: e.exceptionDigest
      })),
      architectureFoundationRevisionId: foundation.id,
      architectureFoundationContentDigest: foundation.foundationContentDigest,
      architectureFoundationPlanningMode: foundation.planningMode,
      architectureFoundationModelingProfile: foundation.modelingProfile,
      pinnedEngineeringDecisions: live.engineeringDecisions.map((d) => ({
        decisionId: d.id,
        state: d.state,
        digest: computeEngineeringDecisionDigest(d),
        ...(d.acceptedBy ? { acceptedBy: d.acceptedBy } : {}),
        ...(d.acceptedAt ? { acceptedAt: d.acceptedAt } : {})
      })),
      pinnedPolicyConstraints: live.policyConstraints,
      pinnedSourceRevisions: candidate.inputManifest.pinnedSourceRevisions,
      targetContext,
      pinnedDesignArtifacts: {
        ...(live.productDesignSystem
          ? {
              productDesignSystemRevisionId: live.productDesignSystem.id,
              productDesignSystemDigest: live.productDesignSystem.manifestDigest
            }
          : {}),
        ...(live.initiativeDesignPackage
          ? {
              initiativeDesignPackageRevisionId: live.initiativeDesignPackage.id,
              initiativeDesignPackageDigest: live.initiativeDesignPackage.manifestDigest
            }
          : {})
      },
      ...(candidate.inputManifest.contextManifestId
        ? { contextManifestId: candidate.inputManifest.contextManifestId }
        : {}),
      ...(candidate.inputManifest.contextManifestHash
        ? { contextManifestHash: candidate.inputManifest.contextManifestHash }
        : {})
    };
  }

  private async tryGenerateProposal(input: {
    readonly authorityBundle: AuthorityBundle;
    readonly foundation: EpicArchitectureFoundationRevision;
    readonly live: SharedSolutionDesignLiveInputs;
    readonly observedLayout: ObservedTargetRepoLayout;
    readonly layoutGaps: readonly TargetRepoLayoutGap[];
  }): Promise<ProposedDesignPayload | undefined> {
    if (!this.structuredRunner) {
      return undefined;
    }

    const prompt = buildSharedSolutionDesignPrompt(input);

    try {
      const runResult = await this.structuredRunner.run({
        operation: 'epic-shared-solution-design',
        systemPrompt: SHARED_SOLUTION_DESIGN_SYSTEM_PROMPT,
        prompt,
        temperature: 0.1,
        repairTemperature: 0,
        maxRepairAttempts: 1,
        // DeterministicFallbackGateway returns a Mermaid graph for unrecognized prompts;
        // fall through cleanly without wasting a repair attempt on non-JSON fixture stubs.
        bypassPredicate: (rawText) => rawText.trim().startsWith('graph '),
        repairHints: [
          'Provide non-empty sharedBoundaries (each requiring boundaryKey, name, responsibility).',
          'Any architectureConflicts entry must include non-empty description and explicit materiality ("material" or "advisory").',
          'Any uiDivergences entry must include non-empty summary and explicit materiality ("material" or "advisory").'
        ],
        schema: SharedSolutionDesignProposalSchema,
        validateSemantic: validateSharedSolutionDesignProposalSemantic
      });

      if (runResult.status === 'bypassed') {
        return undefined;
      }
      return runResult.data as ProposedDesignPayload;
    } catch {
      return undefined;
    }
  }
}
