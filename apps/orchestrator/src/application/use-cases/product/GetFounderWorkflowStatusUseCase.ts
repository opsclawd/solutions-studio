import {
  CrossScopeOwnershipError,
  EpicCompilationCandidateNotFoundError,
  createEpicCompilationCandidateId,
  createDiscoverySessionId,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createProductId,
  validateGreenfieldSeedEvidence,
  type BackgroundJob,
  type EpicCompilationCandidate,
  type Initiative,
  type Product,
  type RegisteredRepository,
  type RepositoryContextSnapshot
} from '@solutions-studio/domain';
import type {
  FounderWorkflowStageDto,
  FounderWorkflowStatusResponseDto,
  TargetEvidenceClassificationDto,
  WorkflowActiveJobSummaryDto,
  WorkflowBlockerDto,
  WorkflowDesignSummaryDto,
  WorkflowDiscoveryRoadmapSummaryDto,
  WorkflowEpicDeliverySummaryDto,
  WorkflowJobRecoveryModeDto,
  WorkflowNextActionDto,
  WorkflowPolicySummaryDto,
  WorkflowStaleSignalDto,
  WorkflowTargetEvidenceSummaryDto
} from '@solutions-studio/contracts';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IRoadmapRepository } from '../../ports/persistence/IRoadmapRepository.js';
import {
  DiscoverySessionNotFoundError,
  type IBackgroundJobRepository
} from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import { UnknownInitiativeError, UnknownProductError } from './ProductErrors.js';

export interface GetFounderWorkflowStatusInput {
  readonly productId: string;
  readonly initiativeId?: string;
  readonly candidateId?: string;
  readonly sessionId?: string;
}

export interface GetFounderWorkflowStatusDeps {
  readonly requirementsRepo: IRequirementsRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
  readonly roadmapRepo?: IRoadmapRepository;
  readonly backgroundJobRepo?: IBackgroundJobRepository;
  readonly epicCompilationRepo?: IEpicCompilationRepository;
}

function buildScopedHref(path: string, params: Record<string, string | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v && v.trim().length > 0) {
      qs.set(k, v.trim());
    }
  }
  const encoded = qs.toString();
  return encoded ? `${path}?${encoded}` : path;
}

export class GetFounderWorkflowStatusUseCase {
  constructor(private readonly deps: GetFounderWorkflowStatusDeps) {}

  async execute(input: GetFounderWorkflowStatusInput): Promise<FounderWorkflowStatusResponseDto> {
    const productId = createProductId(input.productId);
    const product = await this.deps.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(input.productId);
    }

    let initiative: Initiative | undefined;
    if (input.initiativeId !== undefined) {
      const initiativeId = createInitiativeId(input.initiativeId);
      const found = await this.deps.requirementsRepo.getInitiative(initiativeId, productId);
      if (!found) {
        throw new UnknownInitiativeError(input.initiativeId, input.productId);
      }
      if (found.productId !== productId) {
        throw new CrossScopeOwnershipError(
          `Initiative '${input.initiativeId}' does not belong to product '${input.productId}'`
        );
      }
      initiative = found;
    }

    let explicitCandidate: EpicCompilationCandidate | undefined;
    if (input.candidateId !== undefined) {
      if (!this.deps.epicCompilationRepo) {
        throw new EpicCompilationCandidateNotFoundError(input.candidateId);
      }
      const candidateId = createEpicCompilationCandidateId(input.candidateId);
      const candidate = await this.deps.epicCompilationRepo.getCandidate(candidateId, productId);
      if (!candidate) {
        throw new EpicCompilationCandidateNotFoundError(input.candidateId);
      }
      if (candidate.productId !== productId) {
        throw new CrossScopeOwnershipError(
          `Candidate '${input.candidateId}' does not belong to product '${input.productId}'`
        );
      }
      if (initiative && candidate.initiativeId !== initiative.id) {
        throw new CrossScopeOwnershipError(
          `Candidate '${input.candidateId}' belongs to initiative '${candidate.initiativeId}', not '${initiative.id}'`
        );
      }
      explicitCandidate = candidate;
      if (!initiative) {
        const inferredInitiative = await this.deps.requirementsRepo.getInitiative(
          candidate.initiativeId,
          productId
        );
        if (inferredInitiative && inferredInitiative.productId === productId) {
          initiative = inferredInitiative;
        }
      }
    }

    let explicitSessionId: string | undefined;
    if (input.sessionId !== undefined) {
      if (!this.deps.backgroundJobRepo) {
        throw new DiscoverySessionNotFoundError(input.sessionId);
      }
      const sessionId = createDiscoverySessionId(input.sessionId);
      const session = await this.deps.backgroundJobRepo.getDiscoverySession(sessionId, productId);
      if (!session) {
        throw new DiscoverySessionNotFoundError(input.sessionId);
      }
      if (session.scope.productId !== productId) {
        throw new CrossScopeOwnershipError(
          `Discovery session '${input.sessionId}' does not belong to product '${input.productId}'`
        );
      }
      if (
        initiative &&
        session.scope.kind === 'initiative' &&
        session.scope.initiativeId !== initiative.id
      ) {
        throw new CrossScopeOwnershipError(
          `Discovery session '${input.sessionId}' belongs to initiative '${session.scope.initiativeId}', not '${initiative.id}'`
        );
      }
      explicitSessionId = session.id;
    }

    const staleSignals: WorkflowStaleSignalDto[] = [];
    const blockers: WorkflowBlockerDto[] = [];

    const policySummary = await this.evaluatePolicy(product, staleSignals, blockers);

    const sources = await this.deps.requirementsRepo.listSourcesInProduct(productId);
    const repositories = await this.deps.requirementsRepo.listRegisteredRepositories(productId);

    const candidates =
      initiative && this.deps.epicCompilationRepo
        ? await this.deps.epicCompilationRepo.listCandidates(productId, initiative.id)
        : [];

    const activeCandidate =
      explicitCandidate ??
      (candidates.length > 0
        ? [...candidates].sort((a, b) => b.candidateVersion - a.candidateVersion)[0]
        : undefined);

    const targetEvidence = await this.evaluateTargetEvidence(
      product,
      initiative,
      activeCandidate,
      repositories,
      staleSignals,
      blockers
    );

    const designSummary = await this.evaluateDesign(product, initiative, activeCandidate, blockers);

    const discoveryRoadmap = await this.evaluateDiscoveryRoadmap(
      product,
      initiative,
      explicitSessionId,
      blockers
    );

    const epicDelivery = await this.evaluateEpicDelivery(
      product,
      initiative,
      activeCandidate,
      staleSignals,
      blockers
    );

    const activeJobs = await this.evaluateJobs(product, initiative, candidates);

    const completedStages: FounderWorkflowStageDto[] = [];
    if (policySummary.status === 'approved') {
      completedStages.push('product-setup');
    }
    if (
      sources.length > 0 ||
      designSummary.productDesignSystemCount > 0 ||
      repositories.length > 0
    ) {
      completedStages.push('knowledge');
    }
    if (discoveryRoadmap.frozenBaselineId) {
      completedStages.push('discovery');
    }
    if (discoveryRoadmap.hasApprovedRoadmap || discoveryRoadmap.initiativeMode === 'direct-epic') {
      completedStages.push('roadmap');
    }
    if (
      epicDelivery.candidateId &&
      (epicDelivery.lifecycleStatus === 'compiled-ready' ||
        epicDelivery.lifecycleStatus === 'compiled-planning-only' ||
        epicDelivery.approved)
    ) {
      completedStages.push('epic-compilation');
    }
    if (epicDelivery.approved) {
      completedStages.push('review-approval');
    }
    if (epicDelivery.hasVerifiedBatchManifest || epicDelivery.latestExportStatus === 'completed') {
      completedStages.push('delivery');
    }

    const currentStage = this.determineCurrentStage(
      policySummary,
      sources.length,
      repositories.length,
      discoveryRoadmap,
      epicDelivery,
      activeCandidate
    );

    const nextActions = this.buildNextActions({
      productId: product.id,
      initiativeId: initiative?.id,
      candidateId: activeCandidate?.id,
      sessionId: discoveryRoadmap.latestSessionId,
      baselineId: discoveryRoadmap.frozenBaselineId,
      policySummary,
      sourcesCount: sources.length,
      targetEvidence,
      designSummary,
      discoveryRoadmap,
      epicDelivery,
      activeJobs
    });

    return {
      productId: product.id,
      productName: product.name,
      productLifecycleState: product.lifecycleState,
      isLegacyProduct: product.isLegacy ?? false,
      ...(initiative
        ? {
            initiativeId: initiative.id,
            initiativeName: initiative.name,
            initiativeLifecycleState: initiative.lifecycleState
          }
        : {}),
      currentStage,
      completedStages,
      policy: policySummary,
      targetEvidence,
      design: designSummary,
      discoveryRoadmap,
      epicDelivery,
      activeJobs,
      staleSignals,
      blockers,
      nextActions,
      evaluatedAt: createInstant(new Date().toISOString())
    };
  }

  private async evaluatePolicy(
    product: Product,
    staleSignals: WorkflowStaleSignalDto[],
    blockers: WorkflowBlockerDto[]
  ): Promise<WorkflowPolicySummaryDto> {
    if (!this.deps.architecturePolicyRepo) {
      return {
        status: 'missing',
        approvedExceptionCount: 0,
        pendingExceptionCount: 0
      };
    }

    const activePolicy = await this.deps.architecturePolicyRepo.findActivePolicyForProduct(
      product.id
    );
    const exceptions = await this.deps.architecturePolicyRepo.listExceptionsForProduct(product.id);
    const approvedExceptionCount = exceptions.filter((e) => e.status === 'APPROVED').length;
    const pendingExceptionCount = exceptions.filter((e) => e.status === 'DRAFT').length;

    if (!activePolicy) {
      const allPolicies = await this.deps.architecturePolicyRepo.listPoliciesForProduct(product.id);
      const draftPolicy = allPolicies[0];
      const draftRevisions = draftPolicy
        ? await this.deps.architecturePolicyRepo.listRevisionsForPolicy(product.id, draftPolicy.id)
        : [];
      const latestDraftRevision = draftRevisions[draftRevisions.length - 1];
      blockers.push({
        code: 'MISSING_APPROVED_ARCHITECTURE_POLICY',
        severity: 'blocking',
        message: draftPolicy
          ? 'Architecture policy exists but has no approved active revision.'
          : 'No architecture policy has been created and approved for this product.',
        affectedStage: 'product-setup',
        actionLabel: 'Configure & Approve Policy',
        actionHref: buildScopedHref('/', { productId: product.id })
      });
      return {
        status: draftPolicy ? 'unapproved' : 'missing',
        ...(draftPolicy
          ? {
              policyId: draftPolicy.id,
              policyName: draftPolicy.name,
              ...(latestDraftRevision ? { profileId: latestDraftRevision.profileKind } : {})
            }
          : {}),
        approvedExceptionCount,
        pendingExceptionCount
      };
    }

    const revisions = await this.deps.architecturePolicyRepo.listRevisionsForPolicy(
      product.id,
      activePolicy.id
    );
    const activeRevision = revisions.find((r) => r.id === activePolicy.activeApprovedRevisionId);

    if (!activeRevision || activeRevision.status !== 'APPROVED') {
      staleSignals.push({
        code: 'STALE_ARCHITECTURE_POLICY',
        message: 'Active architecture policy revision is missing or no longer approved.',
        affectedStage: 'product-setup',
        remediationHref: buildScopedHref('/', { productId: product.id })
      });
      return {
        status: 'stale',
        policyId: activePolicy.id,
        policyName: activePolicy.name,
        approvedExceptionCount,
        pendingExceptionCount
      };
    }

    return {
      status: 'approved',
      policyId: activePolicy.id,
      policyName: activePolicy.name,
      profileId: activeRevision.profileKind,
      activeRevisionId: activeRevision.id,
      activeRevisionDigest: activeRevision.policyDigest,
      approvedExceptionCount,
      pendingExceptionCount
    };
  }

  private async evaluateTargetEvidence(
    product: Product,
    initiative: Initiative | undefined,
    candidate: EpicCompilationCandidate | undefined,
    repositories: readonly RegisteredRepository[],
    staleSignals: WorkflowStaleSignalDto[],
    blockers: WorkflowBlockerDto[]
  ): Promise<WorkflowTargetEvidenceSummaryDto> {
    const manifestTarget = candidate?.inputManifest.target;
    const repoId =
      (manifestTarget?.mode === 'registered-execution'
        ? manifestTarget.repositoryId
        : manifestTarget?.repositoryId) ?? initiative?.selectedRepositoryId;
    const prospectiveSlug =
      manifestTarget?.mode === 'greenfield-planning-only'
        ? manifestTarget.prospectiveRepositorySlug
        : undefined;

    if (!repoId) {
      const classification: TargetEvidenceClassificationDto = 'greenfield-planning-only';
      if (candidate) {
        blockers.push({
          code: 'UNSEEDED_GREENFIELD_TARGET',
          severity: 'warning',
          message:
            'Planning-only greenfield target has no registered repository or verified seed evidence yet. Execution export remains blocked until seeded.',
          affectedStage: 'epic-compilation',
          actionLabel: 'Review Bootstrap & Seed',
          actionHref: buildScopedHref('/epic', {
            productId: product.id,
            initiativeId: initiative?.id,
            candidateId: candidate.id,
            stage: 'architecture'
          })
        });
      }
      return {
        classification,
        ...(prospectiveSlug ? { prospectiveRepositorySlug: prospectiveSlug } : {}),
        seedEvidenceVerified: false
      };
    }

    const repo = repositories.find((r) => r.id === repoId);
    const snapshot: RepositoryContextSnapshot | undefined =
      await this.deps.requirementsRepo.getLatestRepositoryContextSnapshot(product.id, repoId);

    if (!repo || !snapshot || repo.refreshStatus === 'FAILED') {
      blockers.push({
        code: 'UNKNOWN_TARGET_SNAPSHOT',
        severity: 'blocking',
        message: repo
          ? `Repository '${repo.repositorySlug}' has no fresh verified context snapshot.`
          : `Selected repository '${repoId}' could not be resolved.`,
        affectedStage: 'knowledge',
        actionLabel: 'Refresh Repository Snapshot',
        actionHref: buildScopedHref('/knowledge', {
          productId: product.id,
          initiativeId: initiative?.id,
          section: 'repositories'
        })
      });
      return {
        classification: 'unknown-target',
        repositoryId: repoId,
        seedEvidenceVerified: false
      };
    }

    const latestSeed =
      this.deps.epicCompilationRepo && candidate
        ? await this.deps.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
            productId: product.id,
            repositoryId: repo.id,
            candidateId: candidate.id
          })
        : undefined;

    if (latestSeed) {
      const validation = validateGreenfieldSeedEvidence(latestSeed, {
        repositoryId: repo.id,
        repositorySnapshotId: snapshot.id,
        commitSha: snapshot.commitSha,
        manifestDigest: snapshot.manifestDigest
      });
      if (validation.valid) {
        return {
          classification: 'greenfield-seeded',
          repositoryId: repo.id,
          repositorySnapshotId: snapshot.id,
          commitSha: snapshot.commitSha,
          manifestDigest: snapshot.manifestDigest,
          seedEvidenceVerified: true,
          seedEvidenceId: latestSeed.id
        };
      }
      staleSignals.push({
        code: 'GREENFIELD_SEED_EVIDENCE_UNVERIFIED',
        message: `Greenfield seed evidence is stale or invalid against latest snapshot '${snapshot.id}': ${validation.errors[0] ?? 're-attestation required'}.`,
        affectedStage: 'epic-compilation',
        remediationHref: buildScopedHref('/epic', {
          productId: product.id,
          initiativeId: initiative?.id,
          candidateId: candidate?.id,
          stage: 'architecture'
        })
      });
      return {
        classification: 'greenfield-planning-only',
        repositoryId: repo.id,
        repositorySnapshotId: snapshot.id,
        commitSha: snapshot.commitSha,
        manifestDigest: snapshot.manifestDigest,
        seedEvidenceVerified: false,
        seedEvidenceId: latestSeed.id
      };
    }

    if (candidate?.lifecycleStatus === 'waiting-for-bootstrap-evidence') {
      blockers.push({
        code: 'UNSEEDED_GREENFIELD_TARGET',
        severity: 'blocking',
        message:
          'Epic compilation is waiting for verified greenfield operator seed evidence on the latest snapshot.',
        affectedStage: 'epic-compilation',
        actionLabel: 'Record Seed Evidence',
        actionHref: buildScopedHref('/epic', {
          productId: product.id,
          initiativeId: initiative?.id,
          candidateId: candidate.id,
          stage: 'architecture'
        })
      });
      return {
        classification: 'greenfield-planning-only',
        repositoryId: repo.id,
        repositorySnapshotId: snapshot.id,
        commitSha: snapshot.commitSha,
        manifestDigest: snapshot.manifestDigest,
        seedEvidenceVerified: false
      };
    }

    return {
      classification: 'brownfield-grounded',
      repositoryId: repo.id,
      repositorySnapshotId: snapshot.id,
      commitSha: snapshot.commitSha,
      manifestDigest: snapshot.manifestDigest,
      seedEvidenceVerified: false
    };
  }

  private async evaluateDesign(
    product: Product,
    initiative: Initiative | undefined,
    candidate: EpicCompilationCandidate | undefined,
    blockers: WorkflowBlockerDto[]
  ): Promise<WorkflowDesignSummaryDto> {
    const allDesigns = await this.deps.requirementsRepo.listDesignArtifacts(product.id);
    const productDesigns = allDesigns.filter((d) => d.scope.kind === 'product');
    const initiativeDesigns = initiative
      ? allDesigns.filter(
          (d) => d.scope.kind === 'initiative' && d.scope.initiativeId === initiative.id
        )
      : [];

    const approvedDesignPackageCount = [...productDesigns, ...initiativeDesigns].filter(
      (d) => d.activeRevisionId !== undefined
    ).length;

    const waitingForDesign = candidate?.lifecycleStatus === 'waiting-for-design';
    const designBranch = candidate?.inputManifest.designBranch;
    const hasDesignInputs = Boolean(
      designBranch?.productDesignSystemRevisionId || designBranch?.initiativeDesignPackageRevisionId
    );

    const designBranchMode: WorkflowDesignSummaryDto['designBranchMode'] =
      designBranch?.mode ??
      (waitingForDesign
        ? 'design-brief-return'
        : hasDesignInputs || initiativeDesigns.length > 0 || productDesigns.length > 0
          ? 'design-first'
          : candidate
            ? 'no-design'
            : undefined);

    let unverifiedExternalAssetCount = 0;
    let exportBlockedByDesignAssets = false;
    let visualAnalysisProviderMode: WorkflowDesignSummaryDto['visualAnalysisProviderMode'];

    if (candidate && this.deps.epicCompilationRepo) {
      const locators = await this.deps.epicCompilationRepo.listExternalDesignAssetLocators(
        candidate.id,
        product.id
      );
      const hasDesignAssetBlocker = candidate.readiness.blockers.some(
        (blocker) =>
          blocker.message.toLowerCase().includes('design') &&
          (blocker.message.toLowerCase().includes('asset') ||
            blocker.message.toLowerCase().includes('locator'))
      );
      if (hasDesignInputs && locators.length === 0 && hasDesignAssetBlocker) {
        unverifiedExternalAssetCount = 1;
        exportBlockedByDesignAssets = true;
        blockers.push({
          code: 'UNVERIFIED_EXTERNAL_DESIGN_ASSETS',
          severity: 'blocking',
          message: 'External design asset locators are missing or unverified, blocking export.',
          affectedStage: 'epic-compilation',
          actionLabel: 'Resolve Design Assets',
          actionHref: buildScopedHref('/epic', {
            productId: product.id,
            initiativeId: initiative?.id,
            candidateId: candidate.id,
            stage: 'design'
          })
        });
      }

      const inspections = await this.deps.epicCompilationRepo.listVisualInspectionRecords(
        candidate.id,
        product.id
      );
      const latestInspection = inspections[inspections.length - 1];
      if (latestInspection) {
        visualAnalysisProviderMode =
          latestInspection.providerMode === 'live'
            ? 'live'
            : latestInspection.providerMode === 'fixture'
              ? 'fixture'
              : 'text-only-confirmed-observations';
      } else if (hasDesignInputs) {
        visualAnalysisProviderMode = 'text-only-confirmed-observations';
      }
    }

    if (waitingForDesign) {
      blockers.push({
        code: 'WAITING_FOR_DESIGN',
        severity: 'blocking',
        message: 'Epic compilation is paused waiting for an imported design package revision.',
        affectedStage: 'epic-compilation',
        actionLabel: 'Import or Select Design Package',
        actionHref: buildScopedHref('/knowledge', {
          productId: product.id,
          initiativeId: initiative?.id,
          candidateId: candidate?.id,
          section: 'design'
        })
      });
    }

    return {
      ...(designBranchMode ? { designBranchMode } : {}),
      productDesignSystemCount: productDesigns.length,
      initiativeDesignPackageCount: initiativeDesigns.length,
      approvedDesignPackageCount,
      waitingForDesign,
      ...(visualAnalysisProviderMode ? { visualAnalysisProviderMode } : {}),
      unverifiedExternalAssetCount,
      exportBlockedByDesignAssets
    };
  }

  private async evaluateDiscoveryRoadmap(
    product: Product,
    initiative: Initiative | undefined,
    explicitSessionId: string | undefined,
    blockers: WorkflowBlockerDto[]
  ): Promise<WorkflowDiscoveryRoadmapSummaryDto> {
    const scope = initiative ? createInitiativeScope(product.id, initiative.id) : undefined;
    const sessions = this.deps.backgroundJobRepo
      ? await this.deps.backgroundJobRepo.listDiscoverySessions(
          product.id,
          initiative ? { initiativeId: initiative.id } : undefined
        )
      : [];
    const sortedSessions = [...sessions].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const latestSession = explicitSessionId
      ? (sortedSessions.find((s) => s.id === explicitSessionId) ?? sortedSessions[0])
      : sortedSessions[0];

    const findings = scope ? await this.deps.requirementsRepo.listCandidateFindings(scope) : [];
    const openBlockingFindingsCount = findings.filter(
      (f) => f.severity === 'blocker' && f.disposition === 'OPEN'
    ).length;

    const proposals = scope
      ? await this.deps.requirementsRepo.listClarificationProposals(scope)
      : [];
    const pendingDecisionProposalsCount = proposals.filter((p) => p.status === 'OPEN').length;

    const baselines = scope
      ? await this.deps.requirementsRepo.listRequirementsBaselines(scope)
      : [];
    const frozenBaseline = baselines[baselines.length - 1];

    if (openBlockingFindingsCount > 0) {
      blockers.push({
        code: 'OPEN_BLOCKING_FINDINGS',
        severity: 'blocking',
        message: `${openBlockingFindingsCount} open blocking discovery finding(s) require resolution.`,
        affectedStage: 'discovery',
        actionLabel: 'Resolve in Discovery',
        actionHref: buildScopedHref('/discovery', {
          productId: product.id,
          initiativeId: initiative?.id,
          sessionId: latestSession?.id
        })
      });
    }

    if (pendingDecisionProposalsCount > 0) {
      blockers.push({
        code: 'PENDING_FOUNDER_DECISIONS',
        severity: 'warning',
        message: `${pendingDecisionProposalsCount} pending clarification decision(s) ready for grouped approval.`,
        affectedStage: 'discovery',
        actionLabel: 'Review Decision Queue',
        actionHref: buildScopedHref('/discovery', {
          productId: product.id,
          initiativeId: initiative?.id,
          sessionId: latestSession?.id
        })
      });
    }

    const roadmap = this.deps.roadmapRepo
      ? await this.deps.roadmapRepo.getProductRoadmap(product.id)
      : undefined;
    const hasApprovedRoadmap = Boolean(roadmap?.approvedRevisionId);

    let initiativeMode: WorkflowDiscoveryRoadmapSummaryDto['initiativeMode'];
    if (initiative) {
      const selection = this.deps.roadmapRepo
        ? await this.deps.roadmapRepo.getLatestInitiativeSelection(product.id, initiative.id)
        : undefined;
      if (selection) {
        initiativeMode =
          selection.originKind === 'direct-epic' ? 'direct-epic' : 'roadmap-selected';
      } else {
        initiativeMode = 'unselected';
      }
    }

    return {
      ...(latestSession
        ? { latestSessionId: latestSession.id, latestSessionStatus: latestSession.status }
        : {}),
      openBlockingFindingsCount,
      pendingDecisionProposalsCount,
      ...(frozenBaseline ? { frozenBaselineId: frozenBaseline.id } : {}),
      hasApprovedRoadmap,
      ...(initiativeMode ? { initiativeMode } : {})
    };
  }

  private async evaluateEpicDelivery(
    product: Product,
    initiative: Initiative | undefined,
    candidate: EpicCompilationCandidate | undefined,
    staleSignals: WorkflowStaleSignalDto[],
    blockers: WorkflowBlockerDto[]
  ): Promise<WorkflowEpicDeliverySummaryDto> {
    if (!candidate || !this.deps.epicCompilationRepo) {
      return {
        approved: false,
        hasVerifiedBatchManifest: false
      };
    }

    if (candidate.approvalStatus === 'stale' || candidate.approvalStaleReason) {
      staleSignals.push({
        code: 'STALE_CANDIDATE_APPROVAL',
        message:
          candidate.approvalStaleReason ??
          'Epic candidate approval is stale due to upstream changes and must be re-approved.',
        affectedStage: 'review-approval',
        remediationHref: buildScopedHref('/epic', {
          productId: product.id,
          initiativeId: initiative?.id,
          candidateId: candidate.id,
          stage: 'approval'
        })
      });
    }

    const exportRuns = await this.deps.epicCompilationRepo.listEpicExportRuns(
      candidate.id,
      product.id
    );
    const latestExport = exportRuns[exportRuns.length - 1];
    const isPartialExport = latestExport?.status === 'partial' || latestExport?.status === 'failed';

    if (isPartialExport && latestExport) {
      blockers.push({
        code: 'PARTIAL_GITHUB_EXPORT',
        severity: 'blocking',
        message: `GitHub export run '${latestExport.id}' did not complete cleanly (${latestExport.status}). Resume export idempotently before generating batch manifest.`,
        affectedStage: 'delivery',
        actionLabel: 'Resume Export',
        actionHref: buildScopedHref('/epic', {
          productId: product.id,
          initiativeId: initiative?.id,
          candidateId: candidate.id,
          stage: 'delivery'
        })
      });
    }

    const manifests = await this.deps.epicCompilationRepo.listSdlcBatchManifests(
      candidate.id,
      product.id
    );
    const hasVerifiedBatchManifest = manifests.length > 0;

    const completedCount = latestExport
      ? latestExport.createdCount + latestExport.updatedCount + latestExport.reconciledCount
      : 0;
    const totalCount = latestExport ? latestExport.items.length : 0;

    return {
      candidateId: candidate.id,
      candidateVersion: candidate.candidateVersion,
      lifecycleStatus: candidate.lifecycleStatus,
      readinessStatus: candidate.readiness.status,
      approved: candidate.approvalStatus === 'approved',
      ...(latestExport
        ? {
            latestExportRunId: latestExport.id,
            latestExportStatus: latestExport.status,
            partialExportCompletedCount: completedCount,
            partialExportTotalCount: totalCount
          }
        : {}),
      hasVerifiedBatchManifest
    };
  }

  private async evaluateJobs(
    product: Product,
    initiative: Initiative | undefined,
    candidates: readonly EpicCompilationCandidate[]
  ): Promise<WorkflowActiveJobSummaryDto[]> {
    if (!this.deps.backgroundJobRepo) {
      return [];
    }

    const jobs = await this.deps.backgroundJobRepo.listJobs(
      product.id,
      initiative ? { initiativeId: initiative.id } : undefined
    );

    const candidateByJobId = new Map<string, EpicCompilationCandidate>();
    for (const c of candidates) {
      candidateByJobId.set(c.jobId, c);
    }

    const sorted = [...jobs]
      .filter((j) => j.status !== 'succeeded')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 10);

    const summaries: WorkflowActiveJobSummaryDto[] = [];
    for (const job of sorted) {
      const candidate =
        candidateByJobId.get(job.id) ??
        (job.kind === 'epic-compilation' && this.deps.epicCompilationRepo
          ? await this.deps.epicCompilationRepo.getCandidateByJobId(job.id, product.id)
          : undefined);

      const jobInitiativeId =
        candidate?.initiativeId ??
        (job.scope.kind === 'initiative' ? job.scope.initiativeId : initiative?.id);

      summaries.push(this.mapJobSummary(job, jobInitiativeId, candidate?.id));
    }

    return summaries;
  }

  private mapJobSummary(
    job: BackgroundJob,
    initiativeId: string | undefined,
    candidateId: string | undefined
  ): WorkflowActiveJobSummaryDto {
    const isTerminalCancelled = job.status === 'cancelled';
    const isTerminalSucceeded = job.status === 'succeeded';
    const isEpic = job.kind === 'epic-compilation';
    const isWaitingForInput =
      job.status === 'waiting-for-design' || job.status === 'waiting-for-bootstrap-evidence';
    const isWaitingDecisionOrFailed =
      job.status === 'failed' || job.status === 'waiting-for-decision';

    let recoveryMode: WorkflowJobRecoveryModeDto = 'none';
    if (isTerminalCancelled) {
      recoveryMode = 'start-new-run';
    } else if (isTerminalSucceeded) {
      recoveryMode = 'none';
    } else if (isEpic && isWaitingForInput && initiativeId && candidateId) {
      recoveryMode = 'epic-refresh-resume';
    } else if (isEpic && isWaitingDecisionOrFailed && initiativeId && candidateId) {
      recoveryMode = 'epic-retry';
    } else if (!isEpic && (isWaitingDecisionOrFailed || isWaitingForInput)) {
      recoveryMode = 'job-resume';
    }

    const canCancel = !isTerminalCancelled && !isTerminalSucceeded;
    const canRetry = recoveryMode === 'epic-retry';
    const canResume = recoveryMode === 'job-resume' || recoveryMode === 'epic-refresh-resume';

    return {
      jobId: job.id,
      kind: job.kind,
      status: job.status,
      progress: {
        completedStages: job.progress.completedStages,
        totalStages: job.progress.totalStages,
        ...(job.progress.currentStageKey ? { currentStage: job.progress.currentStageKey } : {})
      },
      ...(initiativeId ? { initiativeId } : {}),
      ...(candidateId ? { candidateId } : {}),
      ...(job.sessionId ? { sessionId: job.sessionId } : {}),
      ...(job.waitingReason ? { waitingReason: job.waitingReason } : {}),
      ...(job.failure
        ? {
            failure: {
              category: job.failure.category,
              message: job.failure.message,
              retryable: job.failure.retryable
            }
          }
        : {}),
      canCancel,
      canRetry,
      canResume,
      recoveryMode
    };
  }

  private determineCurrentStage(
    policy: WorkflowPolicySummaryDto,
    sourcesCount: number,
    repositoriesCount: number,
    discoveryRoadmap: WorkflowDiscoveryRoadmapSummaryDto,
    epicDelivery: WorkflowEpicDeliverySummaryDto,
    candidate: EpicCompilationCandidate | undefined
  ): FounderWorkflowStageDto {
    if (policy.status !== 'approved') {
      return 'product-setup';
    }
    if (sourcesCount === 0 && repositoriesCount === 0 && !discoveryRoadmap.latestSessionId) {
      return 'knowledge';
    }
    if (!discoveryRoadmap.frozenBaselineId && !candidate) {
      return 'discovery';
    }
    if (
      !discoveryRoadmap.hasApprovedRoadmap &&
      discoveryRoadmap.initiativeMode !== 'direct-epic' &&
      !candidate
    ) {
      return 'roadmap';
    }
    if (
      !candidate ||
      (candidate.lifecycleStatus !== 'compiled-ready' &&
        candidate.lifecycleStatus !== 'compiled-planning-only' &&
        !epicDelivery.approved)
    ) {
      return 'epic-compilation';
    }
    if (!epicDelivery.approved) {
      return 'review-approval';
    }
    return 'delivery';
  }

  private buildNextActions(ctx: {
    readonly productId: string;
    readonly initiativeId?: string;
    readonly candidateId?: string;
    readonly sessionId?: string;
    readonly baselineId?: string;
    readonly policySummary: WorkflowPolicySummaryDto;
    readonly sourcesCount: number;
    readonly targetEvidence: WorkflowTargetEvidenceSummaryDto;
    readonly designSummary: WorkflowDesignSummaryDto;
    readonly discoveryRoadmap: WorkflowDiscoveryRoadmapSummaryDto;
    readonly epicDelivery: WorkflowEpicDeliverySummaryDto;
    readonly activeJobs: readonly WorkflowActiveJobSummaryDto[];
  }): WorkflowNextActionDto[] {
    const actions: WorkflowNextActionDto[] = [];

    if (ctx.policySummary.status !== 'approved') {
      actions.push({
        id: 'approve-policy',
        label: 'Configure & Approve Architecture Policy',
        reason: 'An approved product architecture policy is required before planning or export.',
        href: buildScopedHref('/', { productId: ctx.productId, initiativeId: ctx.initiativeId }),
        stage: 'product-setup',
        priority: 'primary'
      });
    }

    if (ctx.sourcesCount === 0) {
      actions.push({
        id: 'add-knowledge',
        label: 'Add Knowledge Sources or Design Packages',
        reason: 'Capture requirements sources, design packages, or repository context.',
        href: buildScopedHref('/knowledge', {
          productId: ctx.productId,
          initiativeId: ctx.initiativeId
        }),
        stage: 'knowledge',
        priority: ctx.policySummary.status === 'approved' ? 'primary' : 'secondary'
      });
    }

    if (ctx.initiativeId && !ctx.discoveryRoadmap.frozenBaselineId) {
      actions.push({
        id: 'run-discovery',
        label: 'Run Discovery & Approve Baseline',
        reason: 'Compile requirements, resolve blocking findings, and freeze a baseline.',
        href: buildScopedHref('/discovery', {
          productId: ctx.productId,
          initiativeId: ctx.initiativeId,
          sessionId: ctx.sessionId
        }),
        stage: 'discovery',
        priority: 'primary'
      });
    }

    if (ctx.designSummary.waitingForDesign) {
      actions.push({
        id: 'import-design-for-epic',
        label: 'Import Design Package & Return to Epic',
        reason: 'Epic compilation is waiting for a design package revision.',
        href: buildScopedHref('/knowledge', {
          productId: ctx.productId,
          initiativeId: ctx.initiativeId,
          candidateId: ctx.candidateId,
          section: 'design'
        }),
        stage: 'epic-compilation',
        priority: 'primary'
      });
    }

    if (ctx.initiativeId && !ctx.candidateId) {
      actions.push({
        id: 'start-epic',
        label: 'Open Epic Compilation',
        reason: 'Start or resume epic compilation for this initiative (roadmap or direct epic).',
        href: buildScopedHref('/epic', {
          productId: ctx.productId,
          initiativeId: ctx.initiativeId
        }),
        stage: 'epic-compilation',
        priority: ctx.discoveryRoadmap.frozenBaselineId ? 'primary' : 'secondary'
      });
    }

    if (ctx.candidateId && !ctx.epicDelivery.approved) {
      actions.push({
        id: 'review-and-approve-epic',
        label: 'Review & Approve Epic Candidate',
        reason: 'Approve compiled stages and candidate readiness before export.',
        href: buildScopedHref('/epic', {
          productId: ctx.productId,
          initiativeId: ctx.initiativeId,
          candidateId: ctx.candidateId,
          stage: 'approval'
        }),
        stage: 'review-approval',
        priority: 'primary'
      });
    }

    if (
      ctx.candidateId &&
      ctx.epicDelivery.approved &&
      !ctx.epicDelivery.hasVerifiedBatchManifest
    ) {
      actions.push({
        id: 'export-and-manifest',
        label: 'Export & Generate SDLC Batch Manifest',
        reason: 'Preview handoff, export to GitHub, and generate verified batch manifest.',
        href: buildScopedHref('/epic', {
          productId: ctx.productId,
          initiativeId: ctx.initiativeId,
          candidateId: ctx.candidateId,
          stage: 'delivery'
        }),
        stage: 'delivery',
        priority: 'primary'
      });
    }

    if (ctx.activeJobs.some((j) => j.status === 'failed')) {
      actions.push({
        id: 'recover-failed-job',
        label: 'Recover Failed Job',
        reason: 'One or more jobs failed and can be retried or resumed.',
        href: buildScopedHref('/epic', {
          productId: ctx.productId,
          initiativeId: ctx.initiativeId,
          candidateId: ctx.candidateId,
          jobId: ctx.activeJobs.find((j) => j.status === 'failed')?.jobId
        }),
        stage: 'epic-compilation',
        priority: 'secondary'
      });
    }

    return actions;
  }
}
