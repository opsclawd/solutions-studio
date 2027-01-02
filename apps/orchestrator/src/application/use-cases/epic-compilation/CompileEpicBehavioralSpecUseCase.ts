import { createHash, randomUUID } from 'node:crypto';
import {
  computeBehavioralSpecInputDigest,
  createCandidateFinding,
  createEpicBehavioralSpecId,
  createEpicBehavioralSpecRevision,
  createEpicBehavioralSpecRevisionId,
  createEpicCompilationCandidateId,
  createEvidenceReference,
  createFindingId,
  createInitiativeId,
  createProductId,
  detectDeterministicBehavioralSpecGaps,
  EpicBehavioralSpecValidationError,
  EpicCompilationCandidateNotFoundError,
  evaluateDesignBranchPolicy,
  isBlockingCandidateFinding,
  isBlockingClarificationProposal,
  now as nowInstant,
  UI_BEHAVIORAL_GAP_KINDS,
  type AuthenticatedActor,
  type BehavioralSpecAssumption,
  type BehavioralSpecSection,
  type BehavioralSpecUiContext,
  type EpicBehavioralSpecReadinessReport,
  type EpicBehavioralSpecRevision,
  type EpicBehavioralSpecStalenessReport,
  type InitiativeScope
} from '@solutions-studio/domain';
import type { ConfirmedDesignObservationInputDto } from '@solutions-studio/contracts';
import type { IGenerationGateway } from '../../ports/generation/IGenerationGateway.js';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IOperationalLogger } from '../../ports/observability/index.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import {
  StructuredGenerationExhaustedError,
  StructuredGenerationRunner
} from '../../generation/index.js';
import type { GenerateClarificationProposalsUseCase } from '../GenerateClarificationProposalsUseCase.js';
import type { GetAuthorityBundleUseCase } from '../GetAuthorityBundleUseCase.js';
import {
  evaluateBehavioralSpecLiveReports,
  loadBehavioralSpecLiveInputs,
  mergeObservations
} from './resolveBehavioralSpecLiveState.js';
import { buildBehavioralSpecPrompt } from './behavioral-spec/buildBehavioralSpecPrompt.js';
import {
  BehavioralSpecGenerationPayloadSchema,
  normalizeBehavioralSpecPayload
} from './behavioral-spec/normalizeBehavioralSpecPayload.js';
import {
  buildBehavioralSpecPinnedInputs,
  buildBehavioralSpecTargetContext,
  loadDesignReferenceMap,
  resolveBehavioralSpecBaselineResolution,
  validateConfirmedDesignObservations
} from './behavioral-spec/resolveBehavioralSpecContext.js';

export interface CompileEpicBehavioralSpecInput {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly actor: AuthenticatedActor;
  readonly forceRecompile?: boolean;
  readonly confirmedDesignObservations?: readonly ConfirmedDesignObservationInputDto[];
}

export interface CompileEpicBehavioralSpecOutput {
  readonly specRevision: EpicBehavioralSpecRevision;
  readonly readiness: EpicBehavioralSpecReadinessReport;
  readonly staleness: EpicBehavioralSpecStalenessReport;
  readonly reusedExisting: boolean;
  readonly newFindingsCount: number;
  readonly newProposalsCount: number;
}

export class CompileEpicBehavioralSpecUseCase {
  private readonly structuredRunner: StructuredGenerationRunner;

  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly jobRepo: IBackgroundJobRepository,
    private readonly generationGateway: IGenerationGateway,
    private readonly getAuthorityBundleUseCase: GetAuthorityBundleUseCase,
    private readonly authz: IAuthorizationPolicy,
    private readonly generateClarificationProposalsUseCase?: GenerateClarificationProposalsUseCase,
    private readonly operationalLogger?: IOperationalLogger
  ) {
    this.structuredRunner = new StructuredGenerationRunner(
      this.generationGateway,
      this.operationalLogger
    );
  }

  async execute(input: CompileEpicBehavioralSpecInput): Promise<CompileEpicBehavioralSpecOutput> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    const scope: InitiativeScope = { kind: 'initiative', productId, initiativeId };
    const now = nowInstant();
    const live = await loadBehavioralSpecLiveInputs({
      candidate,
      requirementsRepo: this.requirementsRepo,
      jobRepo: this.jobRepo,
      epicCompilationRepo: this.epicCompilationRepo
    });

    const validatedRequestObs = await validateConfirmedDesignObservations({
      observations: input.confirmedDesignObservations,
      actor: input.actor,
      scope,
      productId,
      now,
      requirementsRepo: this.requirementsRepo
    });

    if (validatedRequestObs.length > 0) {
      await this.epicCompilationRepo.upsertCandidateConfirmedDesignObservations({
        candidateId,
        productId,
        observations: validatedRequestObs
      });
    }

    const confirmedObservations = mergeObservations(
      live.persistedConfirmedObservations,
      validatedRequestObs
    );

    const baselineResolution = await resolveBehavioralSpecBaselineResolution({
      candidate,
      live,
      scope,
      getAuthorityBundleUseCase: this.getAuthorityBundleUseCase
    });
    const { planningMode, targetContext } = buildBehavioralSpecTargetContext(candidate);

    const designPolicy = evaluateDesignBranchPolicy(candidate.inputManifest.designBranch, {
      hasLiveDesignRevisions: live.liveDesignRevisionIds.length > 0
    });
    const uiApplicability: 'applicable' | 'not-applicable' = designPolicy.isDesignActive
      ? 'applicable'
      : 'not-applicable';

    const pinnedInputs = buildBehavioralSpecPinnedInputs({
      candidate,
      live,
      targetContext,
      confirmedObservations
    });

    const specInputDigest = computeBehavioralSpecInputDigest({
      planningMode,
      uiApplicability,
      pinnedInputs
    });

    const existingLatest = await this.epicCompilationRepo.getLatestBehavioralSpecRevision(
      candidateId,
      productId
    );
    if (
      !input.forceRecompile &&
      existingLatest &&
      existingLatest.specInputDigest === specInputDigest
    ) {
      const reports = evaluateBehavioralSpecLiveReports({
        spec: existingLatest,
        live,
        extraConfirmedObservations: validatedRequestObs
      });
      if (!reports.staleness.isStale) {
        return {
          specRevision: existingLatest,
          readiness: reports.readiness,
          staleness: reports.staleness,
          reusedExisting: true,
          newFindingsCount: 0,
          newProposalsCount: 0
        };
      }
    }

    const designRefMap = await loadDesignReferenceMap({
      liveDesignRevisionIds: live.liveDesignRevisionIds,
      scope,
      productId,
      requirementsRepo: this.requirementsRepo
    });

    const prompt = buildBehavioralSpecPrompt({
      candidateId,
      planningMode,
      targetContext,
      uiApplicability,
      live,
      designRefs: Array.from(designRefMap.values()),
      confirmedObservations
    });

    const specId = existingLatest?.specId ?? createEpicBehavioralSpecId(`ebspec-${candidateId}`);
    const revisionNumber = (existingLatest?.revisionNumber ?? 0) + 1;
    const revisionId = createEpicBehavioralSpecRevisionId(`ebsrev-${randomUUID()}`);

    let built: {
      readonly sections: BehavioralSpecSection[];
      readonly uiContext: BehavioralSpecUiContext;
      readonly assumptions: BehavioralSpecAssumption[];
      readonly draftSpec: EpicBehavioralSpecRevision;
    };

    try {
      const runResult = await this.structuredRunner.run({
        operation: 'epic-behavioral-spec',
        prompt,
        maxRepairAttempts: 1,
        repairHints: [
          `Valid UI behavioral gap kinds: ${UI_BEHAVIORAL_GAP_KINDS.join(', ')}`,
          'Never include fenced code blocks inside string values; use non-empty required strings and valid enum values.'
        ],
        schema: BehavioralSpecGenerationPayloadSchema,
        validateSemantic: (rawPayload) => {
          try {
            const draft = normalizeBehavioralSpecPayload({
              rawPayload,
              specId,
              revisionId,
              revisionNumber,
              existingLatest,
              productId,
              initiativeId,
              candidateId,
              planningMode,
              targetContext,
              uiApplicability,
              baselineResolution,
              pinnedInputs,
              live,
              designRefMap,
              actorId: input.actor.id,
              now
            });
            return { ok: true, value: draft };
          } catch (err) {
            return {
              ok: false,
              errors: [err instanceof Error ? err.message : String(err)],
              retryable: true,
              cause: err instanceof Error ? err : undefined
            };
          }
        }
      });
      if (runResult.status !== 'ok') {
        throw new EpicBehavioralSpecValidationError(
          'Behavioral spec generation was unexpectedly bypassed'
        );
      }
      built = runResult.data;
    } catch (err) {
      if (err instanceof StructuredGenerationExhaustedError) {
        if (err.lastCause instanceof EpicBehavioralSpecValidationError) {
          throw err.lastCause;
        }
        throw new EpicBehavioralSpecValidationError(err.message);
      }
      throw err;
    }

    const { sections, uiContext, assumptions, draftSpec } = built;

    // Run deterministic gap detectors and persist new findings
    const detectedGaps = detectDeterministicBehavioralSpecGaps(draftSpec);
    const existingStableKeys = new Set(
      live.findings.map((f) => f.stableKey).filter((k): k is string => Boolean(k))
    );
    const newFindingIds: string[] = [];
    const fallbackEvidence = live.activeSourceRevisions[0]
      ? [createEvidenceReference(live.activeSourceRevisions[0].revisionId, 'line:1' as never)]
      : [];

    for (const gap of detectedGaps) {
      const stableKeyDigest = createHash('sha256').update(gap.stableKey).digest('hex');
      if (existingStableKeys.has(stableKeyDigest)) continue;
      const finding = createCandidateFinding({
        id: createFindingId(`find-spec-${randomUUID()}`),
        type: gap.findingType,
        affectedRequirementRevisions: gap.affectedRequirementRevisionIds,
        evidence: gap.evidence.length > 0 ? gap.evidence : fallbackEvidence,
        discoveredBy: 'heuristic',
        disposition: 'OPEN',
        scope,
        severity: gap.severity,
        impact: gap.summary,
        missingEvidence: gap.missingEvidence,
        stableKey: stableKeyDigest,
        analysisSource: 'deterministic',
        ...pinnedBaselineIdForFinding(candidate.inputManifest.approvedBaselineId)
      });
      await this.requirementsRepo.saveCandidateFinding(finding);
      newFindingIds.push(finding.id);
      existingStableKeys.add(stableKeyDigest);
    }

    const pinnedBaselineId = candidate.inputManifest.approvedBaselineId;
    let newProposalsCount = 0;
    if (
      newFindingIds.length > 0 &&
      this.generateClarificationProposalsUseCase &&
      (live.acceptedRequirements.length > 0 || pinnedBaselineId)
    ) {
      const proposalOut = await this.generateClarificationProposalsUseCase.execute({
        scope,
        ...(candidate.inputManifest.sessionId
          ? { sessionId: candidate.inputManifest.sessionId as never }
          : {}),
        actorId: input.actor.id
      });
      newProposalsCount = proposalOut.proposals.filter(
        (p) =>
          isBlockingClarificationProposal(p) &&
          p.findingIds.some((fid) => newFindingIds.includes(fid))
      ).length;
    }

    // Reload live findings/proposals to determine final status & readiness
    const refreshedLive = await loadBehavioralSpecLiveInputs({
      candidate,
      requirementsRepo: this.requirementsRepo,
      jobRepo: this.jobRepo,
      epicCompilationRepo: this.epicCompilationRepo
    });
    const openBlockingFindings = refreshedLive.findings.filter(isBlockingCandidateFinding);
    const openBlockingProposals = refreshedLive.proposals.filter(isBlockingClarificationProposal);

    const hasNoScopeReqs = live.acceptedRequirements.length === 0 && !pinnedBaselineId;
    const finalStatus: EpicBehavioralSpecRevision['status'] = hasNoScopeReqs
      ? 'DRAFT'
      : openBlockingFindings.length > 0 ||
          openBlockingProposals.length > 0 ||
          assumptions.some((a) => a.status !== 'accepted-by-founder') ||
          uiContext.unresolvedBehavioralGaps.length > 0
        ? 'PENDING_DECISIONS'
        : 'READY_FOR_APPROVAL';

    const finalSpec = createEpicBehavioralSpecRevision({
      id: revisionId,
      specId,
      productId,
      initiativeId,
      candidateId,
      revisionNumber,
      ...(existingLatest ? { supersedesRevisionId: existingLatest.id } : {}),
      status: finalStatus,
      authorityClassification: 'proposed-specification',
      planningMode,
      targetContext,
      sections,
      uiContext,
      assumptions,
      linkedFindingIds: openBlockingFindings.map((f) => f.id),
      linkedProposalIds: openBlockingProposals.map((p) => p.id),
      baselineResolution,
      pinnedInputs,
      createdBy: input.actor.id,
      createdAt: now
    });

    await this.epicCompilationRepo.createBehavioralSpecRevision(finalSpec);

    const reports = evaluateBehavioralSpecLiveReports({
      spec: finalSpec,
      live: refreshedLive,
      extraConfirmedObservations: validatedRequestObs
    });

    return {
      specRevision: finalSpec,
      readiness: reports.readiness,
      staleness: reports.staleness,
      reusedExisting: false,
      newFindingsCount: newFindingIds.length,
      newProposalsCount
    };
  }
}

function pinnedBaselineIdForFinding(
  baselineId: EpicBehavioralSpecRevision['pinnedInputs']['baselineId']
) {
  return baselineId ? { baselineId } : {};
}
