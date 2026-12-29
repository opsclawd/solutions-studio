import { createHash } from 'node:crypto';
import {
  ArchitecturePolicyCompatibilityError,
  ArchitecturePolicyInvalidStateError,
  createArchitecturePolicyRevisionId,
  createEpicCompilationTarget,
  evaluateArchitecturePolicyStaleness,
  evaluateEpicCompilationReadiness,
  getTargetArchitectureMode,
  InvalidEpicCompilationTargetError,
  isBlockingCandidateFinding,
  resolveEffectiveArchitecturePolicy,
  resolveRegisteredExecutionTarget,
  validateGreenfieldSeedEvidence,
  type ArchitecturePolicyRef,
  type ArchitectureTargetMode,
  type EpicCompilationCandidate,
  type EpicCompilationInputManifest,
  type EpicCompilationReadinessReport,
  type EpicCompilationTarget,
  type EpicDesignBranchConfig,
  type EpicDesignBranchMode,
  type InitiativeId,
  type Instant,
  type PinnedDecisionRevisionRef,
  type PinnedSourceRevisionRef,
  type ProductId,
  type RegisteredRepositoryId,
  type RequirementsBaselineId
} from '@solutions-studio/domain';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { GetEngineeringHandoffBundleUseCase } from '../GetEngineeringHandoffBundleUseCase.js';
import {
  computeConfirmedObservationsDigest,
  resolveVisualIntentContractLiveState
} from './resolveVisualIntentContractLiveState.js';
import { resolveConditionalArtifactPlanLiveState } from './resolveConditionalArtifactPlanLiveState.js';
import { resolveStorySetLiveState } from './resolveStorySetLiveState.js';
import { resolveIndependentReviewLiveState } from './resolveIndependentReviewLiveState.js';
import {
  computeAcceptanceContractReadinessState,
  computeStoryReadinessGraphState,
  loadLiveEpicAcceptanceInputs
} from './resolveAcceptanceContractLiveState.js';
import { UnknownDesignArtifactRevisionError } from '../product/DesignArtifactErrors.js';
import { UnknownRepositoryError } from '../product/RepositoryErrors.js';
import { UnknownRequirementsBaselineError } from '../ReconciliationErrors.js';
import {
  evaluateBehavioralSpecLiveReports,
  loadBehavioralSpecLiveInputs
} from './resolveBehavioralSpecLiveState.js';
import {
  evaluateArchitectureFoundationLiveReports,
  loadArchitectureFoundationLiveInputs
} from './resolveArchitectureFoundationLiveState.js';
import {
  computeEngineeringDecisionDigest,
  evaluateSharedSolutionDesignLiveReports,
  loadSharedSolutionDesignLiveInputs
} from './resolveSharedSolutionDesignLiveState.js';

export async function resolveExecutionTarget(input: {
  readonly requirementsRepo: IRequirementsRepository;
  readonly productId: ProductId;
  readonly targetMode: 'registered-execution' | 'greenfield-planning-only';
  readonly repositoryId?: RegisteredRepositoryId;
  readonly prospectiveRepositorySlug?: string;
}): Promise<EpicCompilationTarget> {
  if (input.targetMode === 'greenfield-planning-only') {
    const slug = input.prospectiveRepositorySlug?.trim();
    if (!slug) {
      throw new InvalidEpicCompilationTargetError(
        'prospectiveRepositorySlug is required when targetMode is greenfield-planning-only'
      );
    }
    if (input.repositoryId) {
      const repo = await input.requirementsRepo.getRegisteredRepository(
        input.repositoryId,
        input.productId
      );
      if (!repo) {
        throw new UnknownRepositoryError(input.repositoryId);
      }
      return createEpicCompilationTarget({
        mode: 'greenfield-planning-only',
        targetStatus: 'registered-unseeded',
        prospectiveRepositorySlug: slug,
        repositoryId: repo.id
      });
    }
    return createEpicCompilationTarget({
      mode: 'greenfield-planning-only',
      targetStatus: 'prospective-unseeded',
      prospectiveRepositorySlug: slug
    });
  }

  // registered-execution (brownfield default): never coerce missing/failed/stale to greenfield
  if (!input.repositoryId) {
    throw new InvalidEpicCompilationTargetError(
      'repositoryId is required for registered-execution targetMode (brownfield repositories cannot be coerced to greenfield)'
    );
  }
  const repo = await input.requirementsRepo.getRegisteredRepository(
    input.repositoryId,
    input.productId
  );
  if (!repo) {
    throw new UnknownRepositoryError(input.repositoryId);
  }
  const latestSnapshot = await input.requirementsRepo.getLatestRepositoryContextSnapshot(
    input.productId,
    repo.id
  );
  return resolveRegisteredExecutionTarget({
    repository: repo,
    ...(latestSnapshot ? { latestSnapshot } : {})
  });
}

export async function resolveBaselineAndPinnedRefs(input: {
  readonly requirementsRepo: IRequirementsRepository;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly approvedBaselineId?: RequirementsBaselineId;
}): Promise<{
  readonly approvedBaselineId?: RequirementsBaselineId;
  readonly approvedBaselineDigest?: string;
  readonly baselineSessionId?: string;
  readonly pinnedSourceRevisions: readonly PinnedSourceRevisionRef[];
  readonly pinnedDecisionRevisions: readonly PinnedDecisionRevisionRef[];
}> {
  const scope = {
    kind: 'initiative' as const,
    productId: input.productId,
    initiativeId: input.initiativeId
  };

  let baseline = input.approvedBaselineId
    ? await input.requirementsRepo.getRequirementsBaseline(input.approvedBaselineId, scope)
    : undefined;

  if (input.approvedBaselineId && !baseline) {
    throw new UnknownRequirementsBaselineError(input.approvedBaselineId);
  }

  if (!baseline && !input.approvedBaselineId) {
    const baselines = await input.requirementsRepo.listRequirementsBaselines(scope);
    baseline = baselines.length > 0 ? baselines[baselines.length - 1] : undefined;
  }

  if (!baseline) {
    return {
      pinnedSourceRevisions: [],
      pinnedDecisionRevisions: []
    };
  }

  const allRevisions = await Promise.all(
    baseline.requirementRevisions.map((revId) =>
      input.requirementsRepo.getRequirementRevision(revId, scope)
    )
  );
  const sourceRevIds = new Set<string>();
  const pinnedSources: PinnedSourceRevisionRef[] = [];
  for (const rev of allRevisions) {
    if (!rev) continue;
    for (const ev of rev.evidence) {
      if (ev.sourceRevisionId && !sourceRevIds.has(ev.sourceRevisionId)) {
        sourceRevIds.add(ev.sourceRevisionId);
        const srcRev = await input.requirementsRepo.getSourceRevision(ev.sourceRevisionId, scope);
        if (srcRev) {
          pinnedSources.push({
            sourceId: srcRev.revision.sourceId,
            revisionId: srcRev.revision.id,
            contentHash: srcRev.revision.contentHash
          });
        }
      }
    }
  }

  const baselineDigest = createHash('sha256')
    .update(
      JSON.stringify({
        id: baseline.id,
        requirementRevisions: [...baseline.requirementRevisions].sort(),
        policyConstraintRevisions: [...baseline.policyConstraintRevisions].sort()
      })
    )
    .digest('hex');

  const pinnedDecisions: PinnedDecisionRevisionRef[] = baseline.policyConstraintRevisions.map(
    (pcId) => ({
      kind: 'policy-constraint' as const,
      id: pcId,
      digest: baselineDigest
    })
  );

  const engineeringDecisions = await input.requirementsRepo.listEngineeringDecisions({
    baselineId: baseline.id,
    scope
  });
  for (const decision of engineeringDecisions) {
    pinnedDecisions.push({
      kind: 'engineering-decision',
      id: decision.id,
      digest: computeEngineeringDecisionDigest(decision)
    });
  }

  return {
    approvedBaselineId: baseline.id,
    approvedBaselineDigest: baselineDigest,
    ...(baseline.sessionId ? { baselineSessionId: baseline.sessionId } : {}),
    pinnedSourceRevisions: pinnedSources,
    pinnedDecisionRevisions: pinnedDecisions
  };
}

export async function resolveDesignBranchConfig(input: {
  readonly requirementsRepo: IRequirementsRepository;
  readonly epicCompilationRepo?: IEpicCompilationRepository;
  readonly candidateId?: EpicCompilationCandidate['id'];
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly mode: EpicDesignBranchMode;
  readonly requireDesignArtifacts?: boolean;
  readonly applicabilityRationale?: string;
  readonly productDesignSystemRevisionId?: string;
  readonly initiativeDesignPackageRevisionId?: string;
  readonly designBriefRef?: string;
  readonly designBriefRevisionId?: string;
  readonly confirmedDesignObservationsDigest?: string;
  readonly now: Instant;
}): Promise<EpicDesignBranchConfig> {
  const scope = {
    kind: 'initiative' as const,
    productId: input.productId,
    initiativeId: input.initiativeId
  };

  let productDesignSystemRevisionId = input.productDesignSystemRevisionId;
  let initiativeDesignPackageRevisionId = input.initiativeDesignPackageRevisionId;

  if (
    input.mode === 'design-first' &&
    (!productDesignSystemRevisionId || !initiativeDesignPackageRevisionId) &&
    typeof input.requirementsRepo.listDesignArtifacts === 'function'
  ) {
    const allDesignArtifacts = await input.requirementsRepo.listDesignArtifacts(input.productId);
    if (!productDesignSystemRevisionId) {
      const activeProductSystems = allDesignArtifacts.filter(
        (a) =>
          a.lifecycleState === 'ACTIVE' &&
          a.artifactKind === 'product-design-system' &&
          a.scope.kind === 'product' &&
          a.activeRevisionId !== undefined
      );
      if (activeProductSystems.length === 1) {
        productDesignSystemRevisionId = activeProductSystems[0]!.activeRevisionId;
      }
    }
    if (!initiativeDesignPackageRevisionId) {
      const activeInitiativePackages = allDesignArtifacts.filter(
        (a) =>
          a.lifecycleState === 'ACTIVE' &&
          a.artifactKind === 'initiative-design-package' &&
          a.scope.kind === 'initiative' &&
          a.scope.initiativeId === input.initiativeId &&
          a.activeRevisionId !== undefined
      );
      if (activeInitiativePackages.length === 1) {
        initiativeDesignPackageRevisionId = activeInitiativePackages[0]!.activeRevisionId;
      } else if (activeInitiativePackages.length > 1) {
        const sorted = [...activeInitiativePackages].sort((a, b) =>
          b.updatedAt.localeCompare(a.updatedAt)
        );
        initiativeDesignPackageRevisionId = sorted[0]!.activeRevisionId;
      }
    }
  }

  let productDesignSystemDigest: string | undefined;
  if (productDesignSystemRevisionId) {
    const rev = await input.requirementsRepo.getDesignArtifactRevision(
      productDesignSystemRevisionId,
      { kind: 'product', productId: input.productId }
    );
    if (!rev) {
      throw new UnknownDesignArtifactRevisionError(productDesignSystemRevisionId);
    }
    productDesignSystemDigest = rev.manifestDigest;
  }

  let initiativeDesignPackageDigest: string | undefined;
  let visualIntentStatus: EpicDesignBranchConfig['visualIntentStatus'];
  if (initiativeDesignPackageRevisionId) {
    const rev = await input.requirementsRepo.getDesignArtifactRevision(
      initiativeDesignPackageRevisionId,
      scope
    );
    if (!rev) {
      throw new UnknownDesignArtifactRevisionError(initiativeDesignPackageRevisionId);
    }
    initiativeDesignPackageDigest = rev.manifestDigest;
    visualIntentStatus = rev.visualIntentStatus;
  }

  let designBriefDigest: string | undefined;
  if (input.designBriefRevisionId && input.epicCompilationRepo) {
    const brief = await input.epicCompilationRepo.getDesignBriefRevision(
      input.designBriefRevisionId as never,
      input.productId
    );
    if (brief) {
      designBriefDigest = brief.briefContentDigest;
    }
  }

  let confirmedDesignObservationsDigest = input.confirmedDesignObservationsDigest;
  if (!confirmedDesignObservationsDigest) {
    if (input.epicCompilationRepo && input.candidateId) {
      const obs = await input.epicCompilationRepo.listCandidateConfirmedDesignObservations(
        input.candidateId,
        input.productId
      );
      confirmedDesignObservationsDigest = computeConfirmedObservationsDigest(obs);
    } else {
      confirmedDesignObservationsDigest = computeConfirmedObservationsDigest([]);
    }
  }

  return {
    mode: input.mode,
    required: input.mode === 'no-design' ? false : Boolean(input.requireDesignArtifacts ?? true),
    ...(input.applicabilityRationale?.trim()
      ? { applicabilityRationale: input.applicabilityRationale.trim() }
      : {}),
    ...(productDesignSystemRevisionId
      ? { productDesignSystemRevisionId: productDesignSystemRevisionId as never }
      : {}),
    ...(productDesignSystemDigest ? { productDesignSystemDigest } : {}),
    ...(initiativeDesignPackageRevisionId
      ? { initiativeDesignPackageRevisionId: initiativeDesignPackageRevisionId as never }
      : {}),
    ...(initiativeDesignPackageDigest ? { initiativeDesignPackageDigest } : {}),
    ...(visualIntentStatus ? { visualIntentStatus } : {}),
    ...(input.designBriefRef ? { designBriefRef: input.designBriefRef } : {}),
    ...(input.designBriefRevisionId
      ? { designBriefRevisionId: input.designBriefRevisionId as never }
      : {}),
    ...(designBriefDigest ? { designBriefDigest } : {}),
    confirmedDesignObservationsDigest,
    ...(input.mode === 'design-brief-return' && !initiativeDesignPackageRevisionId
      ? { waitingSince: input.now }
      : {})
  };
}

export async function resolveArchitecturePolicyRefForCompilation(input: {
  readonly architecturePolicyRepo: IArchitecturePolicyRepository | undefined;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly target: EpicCompilationTarget;
  readonly explicitRef?: ArchitecturePolicyRef;
  readonly now: Instant;
}): Promise<ArchitecturePolicyRef | undefined> {
  if (!input.architecturePolicyRepo) {
    return input.explicitRef;
  }

  const targetMode: ArchitectureTargetMode = getTargetArchitectureMode(input.target);
  const repositoryId = input.target.repositoryId;

  const activePolicy = await input.architecturePolicyRepo.findActivePolicyForProduct(
    input.productId
  );
  const [revisions, exceptions] = activePolicy
    ? await Promise.all([
        input.architecturePolicyRepo.listRevisionsForPolicy(input.productId, activePolicy.id),
        input.architecturePolicyRepo.listExceptionsForPolicy(input.productId, activePolicy.id)
      ])
    : [[], []];

  const live = resolveEffectiveArchitecturePolicy({
    productId: input.productId,
    target: {
      mode: targetMode,
      ...(repositoryId ? { repositoryId } : {})
    },
    initiativeId: input.initiativeId,
    policy: activePolicy,
    revisions,
    exceptions,
    now: input.now
  });

  if (input.explicitRef) {
    if (live.status !== 'resolved' || !live.basePolicy || !live.effectivePolicyDigest) {
      throw new ArchitecturePolicyInvalidStateError(
        live.blockers[0]?.message ??
          `Cannot pin architecture policy revision '${input.explicitRef.policyRevisionId}': no resolved active policy for product '${input.productId}'`
      );
    }
    if (
      live.basePolicy.policyRevisionId !== input.explicitRef.policyRevisionId ||
      live.basePolicy.policyDigest !== input.explicitRef.policyDigest
    ) {
      throw new ArchitecturePolicyCompatibilityError(
        `Supplied architecturePolicyRef '${input.explicitRef.policyRevisionId}' (${input.explicitRef.policyDigest.slice(0, 8)}) does not match active approved policy revision '${live.basePolicy.policyRevisionId}' (${live.basePolicy.policyDigest.slice(0, 8)}) for product '${input.productId}'.`
      );
    }
    return {
      policyId: live.basePolicy.policyId,
      policyRevisionId: live.basePolicy.policyRevisionId,
      revisionNumber: live.basePolicy.revisionNumber,
      policyDigest: live.basePolicy.policyDigest,
      effectivePolicyDigest: live.effectivePolicyDigest,
      profileKind: live.basePolicy.profileKind,
      approvedExceptionRefs: live.appliedExceptions.map((e) => ({
        exceptionId: e.exceptionId,
        exceptionDigest: e.exceptionDigest
      }))
    };
  }

  if (live.status !== 'resolved' || !live.basePolicy || !live.effectivePolicyDigest) {
    return undefined;
  }

  return {
    policyId: live.basePolicy.policyId,
    policyRevisionId: live.basePolicy.policyRevisionId,
    revisionNumber: live.basePolicy.revisionNumber,
    policyDigest: live.basePolicy.policyDigest,
    effectivePolicyDigest: live.effectivePolicyDigest,
    profileKind: live.basePolicy.profileKind,
    approvedExceptionRefs: live.appliedExceptions.map((e) => ({
      exceptionId: e.exceptionId,
      exceptionDigest: e.exceptionDigest
    }))
  };
}

export async function computeArchitecturePolicyReadinessState(input: {
  readonly architecturePolicyRepo: IArchitecturePolicyRepository;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly target: EpicCompilationTarget;
  readonly pinnedRef?: ArchitecturePolicyRef;
  readonly now: Instant;
}): Promise<{
  readonly hasApprovedPolicy: boolean;
  readonly isApplicable?: boolean;
  readonly isStale?: boolean;
  readonly staleReasons?: readonly string[];
  readonly hasConflict?: boolean;
  readonly conflictMessages?: readonly string[];
  readonly hasInvalidOrStaleException?: boolean;
  readonly exceptionMessages?: readonly string[];
  readonly inapplicableMessages?: readonly string[];
}> {
  const targetMode: ArchitectureTargetMode = getTargetArchitectureMode(input.target);
  const repositoryId = input.target.repositoryId;

  const activePolicy = await input.architecturePolicyRepo.findActivePolicyForProduct(
    input.productId
  );
  const [revisions, exceptions] = activePolicy
    ? await Promise.all([
        input.architecturePolicyRepo.listRevisionsForPolicy(input.productId, activePolicy.id),
        input.architecturePolicyRepo.listExceptionsForPolicy(input.productId, activePolicy.id)
      ])
    : [[], []];

  const live = resolveEffectiveArchitecturePolicy({
    productId: input.productId,
    target: {
      mode: targetMode,
      ...(repositoryId ? { repositoryId } : {})
    },
    initiativeId: input.initiativeId,
    policy: activePolicy,
    revisions,
    exceptions,
    now: input.now
  });

  if (live.status === 'missing-approval') {
    return {
      hasApprovedPolicy: false,
      ...(input.pinnedRef
        ? {
            isStale: true,
            staleReasons: [
              `Pinned architecture policy '${input.pinnedRef.policyRevisionId}' is no longer active or approved.`
            ]
          }
        : {})
    };
  }

  const inapplicableMessages = live.blockers
    .filter((b) => b.code === 'INAPPLICABLE_ARCHITECTURE_POLICY')
    .map((b) => b.message);
  const exceptionMessages = live.blockers
    .filter((b) => b.code === 'INVALID_OR_STALE_POLICY_EXCEPTION')
    .map((b) => b.message);
  const conflictMessages = live.blockers
    .filter((b) => b.code === 'ARCHITECTURE_POLICY_CONFLICT')
    .map((b) => b.message);

  let isStale = false;
  let staleReasons: readonly string[] = [];
  if (live.status === 'resolved') {
    if (!input.pinnedRef) {
      isStale = true;
      staleReasons = [
        `Candidate input manifest does not pin the active approved architecture policy revision '${live.basePolicy?.policyRevisionId ?? 'unknown'}' and must be refreshed.`
      ];
    } else {
      const staleness = evaluateArchitecturePolicyStaleness(
        {
          policyRevisionId: createArchitecturePolicyRevisionId(input.pinnedRef.policyRevisionId),
          policyDigest: input.pinnedRef.policyDigest,
          effectivePolicyDigest: input.pinnedRef.effectivePolicyDigest,
          approvedExceptionRefs: input.pinnedRef.approvedExceptionRefs?.map((e) => ({
            exceptionId: e.exceptionId as never,
            exceptionDigest: e.exceptionDigest
          }))
        },
        live
      );
      isStale = staleness.stale;
      staleReasons = staleness.reasons;
    }
  }

  return {
    hasApprovedPolicy: true,
    isApplicable: inapplicableMessages.length === 0,
    ...(inapplicableMessages.length > 0 ? { inapplicableMessages } : {}),
    isStale,
    ...(staleReasons.length > 0 ? { staleReasons } : {}),
    hasInvalidOrStaleException: exceptionMessages.length > 0,
    ...(exceptionMessages.length > 0 ? { exceptionMessages } : {}),
    hasConflict: conflictMessages.length > 0,
    ...(conflictMessages.length > 0 ? { conflictMessages } : {})
  };
}

export async function evaluateLiveCandidateReadiness(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly requirementsRepo: IRequirementsRepository;
  readonly epicCompilationRepo?: IEpicCompilationRepository;
  readonly jobRepo?: IBackgroundJobRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
  readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase;
  readonly requireWholeEpicArtifacts?: boolean;
  readonly now: Instant;
}): Promise<EpicCompilationReadinessReport> {
  const { candidate, requirementsRepo } = input;
  const manifest: EpicCompilationInputManifest = candidate.inputManifest;
  const scope = {
    kind: 'initiative' as const,
    productId: candidate.productId,
    initiativeId: candidate.initiativeId
  };

  // Live baseline & findings check
  let liveBaselineState:
    | {
        readonly isApprovedBaselineActive: boolean;
        readonly hasNewerBaseline?: boolean;
        readonly openBlockingFindingsCount?: number;
      }
    | undefined;
  let handoffBundleCheck:
    { readonly isHandoffReady: boolean; readonly reason?: string } | undefined;

  if (manifest.approvedBaselineId) {
    const baseline = await requirementsRepo.getRequirementsBaseline(
      manifest.approvedBaselineId,
      scope
    );
    const allBaselines = await requirementsRepo.listRequirementsBaselines(scope);
    const hasNewerBaseline =
      allBaselines.length > 0 &&
      allBaselines[allBaselines.length - 1]!.id !== manifest.approvedBaselineId;
    const findings = await requirementsRepo.listCandidateFindings(scope);
    const openBlockingFindingsCount = findings.filter(isBlockingCandidateFinding).length;

    liveBaselineState = {
      isApprovedBaselineActive: Boolean(baseline),
      hasNewerBaseline,
      openBlockingFindingsCount
    };

    if (baseline && input.getEngineeringHandoffBundleUseCase) {
      const completedAll = candidate.stages.every(
        (s) => s.status === 'completed' || s.status === 'skipped'
      );
      if (completedAll) {
        const bundle = await input.getEngineeringHandoffBundleUseCase.execute({
          baselineId: baseline.id,
          scope
        });
        handoffBundleCheck = {
          isHandoffReady: bundle.summary.isHandoffReady,
          ...(bundle.summary.isHandoffReady
            ? {}
            : {
                reason: `Handoff bundle incomplete (${bundle.summary.readyStories}/${bundle.summary.totalStories} ready stories, ${bundle.summary.coveredRequirements}/${bundle.summary.totalRequirements} covered requirements)`
              })
        };
      }
    }
  }

  // Live source revision staleness check
  const staleSourceRevisionIds: string[] = [];
  for (const pinned of manifest.pinnedSourceRevisions) {
    const src = await requirementsRepo.getSourceForScope(pinned.sourceId, scope);
    const srcRev = await requirementsRepo.getSourceRevision(pinned.revisionId, scope);
    if (
      !src ||
      src.archivedAt !== undefined ||
      !srcRev ||
      src.activeRevision?.id !== pinned.revisionId
    ) {
      staleSourceRevisionIds.push(pinned.revisionId);
    }
  }

  // Live repository state check
  let liveRepositoryState:
    | {
        readonly exists: boolean;
        readonly status?: 'ACTIVE' | 'ARCHIVED';
        readonly refreshStatus?: 'PENDING' | 'VERIFIED' | 'STALE' | 'FAILED';
        readonly latestSnapshotId?: string;
        readonly latestCommitSha?: string;
        readonly lastObservedCommitSha?: string;
      }
    | undefined;

  if (manifest.target.mode === 'registered-execution') {
    const repo = await requirementsRepo.getRegisteredRepository(
      manifest.target.repositoryId,
      candidate.productId
    );
    if (!repo) {
      liveRepositoryState = { exists: false };
    } else {
      const latestSnap = await requirementsRepo.getLatestRepositoryContextSnapshot(
        candidate.productId,
        repo.id
      );
      liveRepositoryState = {
        exists: true,
        status: repo.status,
        refreshStatus: repo.refreshStatus,
        ...(latestSnap
          ? { latestSnapshotId: latestSnap.id, latestCommitSha: latestSnap.commitSha }
          : {}),
        ...(repo.lastObservedCommitSha ? { lastObservedCommitSha: repo.lastObservedCommitSha } : {})
      };
    }
  }

  // Live design revision staleness check
  const staleDesignRevisionIds: string[] = [];
  if (manifest.designBranch.productDesignSystemRevisionId) {
    const rev = await requirementsRepo.getDesignArtifactRevision(
      manifest.designBranch.productDesignSystemRevisionId,
      { kind: 'product', productId: candidate.productId }
    );
    if (!rev || rev.visualIntentStatus === 'SUPERSEDED') {
      staleDesignRevisionIds.push(manifest.designBranch.productDesignSystemRevisionId);
    }
  }
  if (manifest.designBranch.initiativeDesignPackageRevisionId) {
    const rev = await requirementsRepo.getDesignArtifactRevision(
      manifest.designBranch.initiativeDesignPackageRevisionId,
      scope
    );
    if (!rev || rev.visualIntentStatus === 'SUPERSEDED') {
      staleDesignRevisionIds.push(manifest.designBranch.initiativeDesignPackageRevisionId);
    }
  }

  let behavioralSpecState:
    | {
        readonly exists: boolean;
        readonly isApproved: boolean;
        readonly isStale: boolean;
        readonly staleReasons?: readonly string[];
        readonly openFindingsCount?: number;
        readonly unacceptedAssumptionsCount?: number;
        readonly readinessBlockerMessages?: readonly string[];
      }
    | undefined;

  if (input.epicCompilationRepo) {
    const latestSpec = await input.epicCompilationRepo.getLatestBehavioralSpecRevision(
      candidate.id,
      candidate.productId
    );
    if (latestSpec) {
      const liveSpecInputs = await loadBehavioralSpecLiveInputs({
        candidate,
        requirementsRepo,
        ...(input.jobRepo ? { jobRepo: input.jobRepo } : {}),
        epicCompilationRepo: input.epicCompilationRepo
      });
      const reports = evaluateBehavioralSpecLiveReports({
        spec: latestSpec,
        live: liveSpecInputs
      });
      if (
        liveBaselineState &&
        latestSpec.status === 'APPROVED' &&
        latestSpec.baselineResolution.mode === 'successor-frozen' &&
        latestSpec.baselineResolution.pinnedBaselineId &&
        liveSpecInputs.latestBaseline?.id === latestSpec.baselineResolution.pinnedBaselineId
      ) {
        liveBaselineState = {
          ...liveBaselineState,
          hasNewerBaseline: false
        };
      }
      behavioralSpecState = {
        exists: true,
        isApproved: latestSpec.status === 'APPROVED' && !reports.staleness.isStale,
        isStale: reports.staleness.isStale,
        staleReasons: reports.staleness.reasons.map((r) => r.message),
        openFindingsCount: liveSpecInputs.findings.filter(isBlockingCandidateFinding).length,
        unacceptedAssumptionsCount: latestSpec.assumptions.filter(
          (a) => a.status !== 'accepted-by-founder'
        ).length,
        readinessBlockerMessages: reports.readiness.blockers.map((b) => b.message)
      };
    }
  }

  const architecturePolicyState = input.architecturePolicyRepo
    ? await computeArchitecturePolicyReadinessState({
        architecturePolicyRepo: input.architecturePolicyRepo,
        productId: candidate.productId,
        initiativeId: candidate.initiativeId,
        target: manifest.target,
        pinnedRef: manifest.architecturePolicyRef,
        now: input.now
      })
    : undefined;

  const architectureFoundationState = input.epicCompilationRepo
    ? await computeArchitectureFoundationReadinessState({
        candidate,
        epicCompilationRepo: input.epicCompilationRepo,
        requirementsRepo,
        ...(input.architecturePolicyRepo
          ? { architecturePolicyRepo: input.architecturePolicyRepo }
          : {}),
        ...(input.jobRepo ? { jobRepo: input.jobRepo } : {}),
        now: input.now
      })
    : undefined;

  const greenfieldSeedState = await computeGreenfieldSeedReadinessState({
    candidate,
    target: manifest.target,
    ...(liveRepositoryState ? { liveRepositoryState } : {}),
    ...(input.epicCompilationRepo ? { epicCompilationRepo: input.epicCompilationRepo } : {})
  });

  const sharedSolutionDesignState = input.epicCompilationRepo
    ? await computeSharedSolutionDesignReadinessState({
        candidate,
        epicCompilationRepo: input.epicCompilationRepo,
        requirementsRepo,
        ...(input.architecturePolicyRepo
          ? { architecturePolicyRepo: input.architecturePolicyRepo }
          : {}),
        now: input.now
      })
    : undefined;

  const visualIntentContractState = input.epicCompilationRepo
    ? await computeVisualIntentContractReadinessState({
        candidate,
        epicCompilationRepo: input.epicCompilationRepo,
        requirementsRepo,
        ...(input.architecturePolicyRepo
          ? { architecturePolicyRepo: input.architecturePolicyRepo }
          : {})
      })
    : undefined;

  const conditionalArtifactPlanState = input.epicCompilationRepo
    ? await computeConditionalArtifactPlanReadinessState({
        candidate,
        epicCompilationRepo: input.epicCompilationRepo,
        requirementsRepo
      })
    : undefined;

  const storySetState = input.epicCompilationRepo
    ? await computeStorySetReadinessState({
        candidate,
        epicCompilationRepo: input.epicCompilationRepo,
        requirementsRepo,
        ...(input.architecturePolicyRepo
          ? { architecturePolicyRepo: input.architecturePolicyRepo }
          : {})
      })
    : undefined;

  const independentReviewState =
    input.epicCompilationRepo && storySetState?.exists
      ? await computeIndependentReviewReadinessState({
          candidate,
          epicCompilationRepo: input.epicCompilationRepo,
          requirementsRepo,
          ...(input.architecturePolicyRepo
            ? { architecturePolicyRepo: input.architecturePolicyRepo }
            : {})
        })
      : undefined;

  const acceptanceContractState = input.epicCompilationRepo
    ? await computeAcceptanceContractReadinessState({
        candidate,
        epicCompilationRepo: input.epicCompilationRepo,
        requirementsRepo,
        ...(input.architecturePolicyRepo
          ? { architecturePolicyRepo: input.architecturePolicyRepo }
          : {}),
        now: input.now
      })
    : undefined;

  const strict = Boolean(input.requireWholeEpicArtifacts);
  const missingApprovedArtifact = { exists: false, isApproved: false, isStale: false } as const;
  const designApplies =
    manifest.designBranch.mode !== 'no-design' &&
    (manifest.designBranch.mode !== 'design-brief-return' ||
      Boolean(manifest.designBranch.initiativeDesignPackageRevisionId));

  let storyReadinessGraphState:
    | {
        readonly isGraphValid: boolean;
        readonly graphErrors?: readonly string[];
        readonly nonReadyStoryIds?: readonly string[];
        readonly uncoveredRequirementIds?: readonly string[];
      }
    | undefined;
  if (strict && input.epicCompilationRepo) {
    const liveInputs = await loadLiveEpicAcceptanceInputs({
      candidate,
      requirementsRepo,
      epicCompilationRepo: input.epicCompilationRepo,
      ...(input.architecturePolicyRepo
        ? { architecturePolicyRepo: input.architecturePolicyRepo }
        : {}),
      now: input.now
    });
    storyReadinessGraphState = computeStoryReadinessGraphState({ live: liveInputs });
  }

  return evaluateEpicCompilationReadiness({
    inputManifest: manifest,
    stages: candidate.stages,
    ...(liveBaselineState ? { liveBaselineState } : {}),
    ...(staleSourceRevisionIds.length > 0 ? { staleSourceRevisionIds } : {}),
    ...(liveRepositoryState ? { liveRepositoryState } : {}),
    ...(staleDesignRevisionIds.length > 0 ? { staleDesignRevisionIds } : {}),
    ...(handoffBundleCheck ? { handoffBundleCheck } : {}),
    ...(behavioralSpecState
      ? { behavioralSpecState }
      : strict
        ? { behavioralSpecState: missingApprovedArtifact }
        : {}),
    ...(architecturePolicyState ? { architecturePolicyState } : {}),
    ...(architectureFoundationState
      ? { architectureFoundationState }
      : strict
        ? { architectureFoundationState: missingApprovedArtifact }
        : {}),
    ...(greenfieldSeedState ? { greenfieldSeedState } : {}),
    ...(sharedSolutionDesignState
      ? { sharedSolutionDesignState }
      : strict
        ? { sharedSolutionDesignState: missingApprovedArtifact }
        : {}),
    ...(visualIntentContractState
      ? { visualIntentContractState }
      : strict && designApplies
        ? { visualIntentContractState: missingApprovedArtifact }
        : {}),
    ...(conditionalArtifactPlanState
      ? { conditionalArtifactPlanState }
      : strict
        ? { conditionalArtifactPlanState: missingApprovedArtifact }
        : {}),
    ...(storySetState
      ? { storySetState }
      : strict
        ? { storySetState: missingApprovedArtifact }
        : {}),
    ...(independentReviewState
      ? { independentReviewState }
      : strict
        ? {
            independentReviewState: { exists: false, isPassed: false, isStale: false }
          }
        : {}),
    ...(strict ? { requireWholeEpicArtifacts: true } : {}),
    ...(storyReadinessGraphState ? { storyReadinessGraphState } : {}),
    ...(acceptanceContractState
      ? { acceptanceContractState }
      : strict
        ? {
            acceptanceContractState: { exists: false, isValid: false, isStale: false }
          }
        : {}),
    evaluatedAt: input.now
  });
}

export async function computeIndependentReviewReadinessState(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly epicCompilationRepo: IEpicCompilationRepository;
  readonly requirementsRepo: IRequirementsRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
}): Promise<{
  readonly exists: boolean;
  readonly isPassed: boolean;
  readonly isStale: boolean;
  readonly staleReasons?: readonly string[];
  readonly openBlockingFindingsCount?: number;
  readonly openEscalationsCount?: number;
  readonly awaitingRerunEscalationsCount?: number;
  readonly isRemediationExhausted?: boolean;
  readonly readinessBlockerMessages?: readonly string[];
}> {
  const latestReview = await input.epicCompilationRepo.getLatestIndependentReview(
    input.candidate.id,
    input.candidate.productId
  );
  const liveState = await resolveIndependentReviewLiveState({
    candidate: input.candidate,
    ...(latestReview ? { review: latestReview } : {}),
    requirementsRepo: input.requirementsRepo,
    epicCompilationRepo: input.epicCompilationRepo,
    ...(input.architecturePolicyRepo
      ? { architecturePolicyRepo: input.architecturePolicyRepo }
      : {})
  });
  return {
    exists: liveState.readiness.exists,
    isPassed: liveState.readiness.isPassed,
    isStale: liveState.readiness.isStale,
    staleReasons: liveState.readiness.staleReasons,
    openBlockingFindingsCount: liveState.readiness.openBlockingFindingsCount,
    openEscalationsCount: liveState.readiness.openEscalationsCount,
    awaitingRerunEscalationsCount: liveState.readiness.awaitingRerunEscalationsCount,
    isRemediationExhausted: liveState.readiness.isRemediationExhausted,
    readinessBlockerMessages: liveState.readiness.blockerMessages
  };
}

export async function computeStorySetReadinessState(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly epicCompilationRepo: IEpicCompilationRepository;
  readonly requirementsRepo: IRequirementsRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
}): Promise<
  | {
      readonly exists: boolean;
      readonly isApproved: boolean;
      readonly isStale: boolean;
      readonly staleReasons?: readonly string[];
      readonly isPartialOrInvalid?: boolean;
      readonly uncoveredCount?: number;
      readonly hasOverlapOrOversized?: boolean;
      readonly readinessBlockerMessages?: readonly string[];
    }
  | undefined
> {
  const latest = await input.epicCompilationRepo.getLatestStorySetRevision(
    input.candidate.id,
    input.candidate.productId
  );
  if (!latest) {
    return undefined;
  }

  const liveState = await resolveStorySetLiveState({
    candidate: input.candidate,
    storySet: latest,
    requirementsRepo: input.requirementsRepo,
    epicCompilationRepo: input.epicCompilationRepo,
    ...(input.architecturePolicyRepo
      ? { architecturePolicyRepo: input.architecturePolicyRepo }
      : {})
  });

  return {
    exists: true,
    isApproved: liveState.readiness.isApproved && !liveState.staleness.isStale,
    isStale: liveState.staleness.isStale,
    staleReasons: liveState.staleness.staleReasons,
    isPartialOrInvalid: liveState.readiness.isPartialOrInvalid,
    uncoveredCount: liveState.readiness.uncoveredCount,
    hasOverlapOrOversized: liveState.readiness.hasOverlapOrOversized,
    readinessBlockerMessages: liveState.readiness.blockerMessages
  };
}

export async function computeConditionalArtifactPlanReadinessState(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly epicCompilationRepo: IEpicCompilationRepository;
  readonly requirementsRepo: IRequirementsRepository;
}): Promise<
  | {
      readonly exists: boolean;
      readonly isApproved: boolean;
      readonly isStale: boolean;
      readonly staleReasons?: readonly string[];
      readonly validationFailureCount?: number;
      readonly conflictCount?: number;
      readonly unresolvedDiscoveryCount?: number;
      readonly externalDesignInvalidCount?: number;
      readonly readinessBlockerMessages?: readonly string[];
    }
  | undefined
> {
  const latest = await input.epicCompilationRepo.getLatestConditionalArtifactPlanRevision(
    input.candidate.id,
    input.candidate.productId
  );
  if (!latest) {
    return undefined;
  }

  const liveState = await resolveConditionalArtifactPlanLiveState({
    candidate: input.candidate,
    plan: latest,
    requirementsRepo: input.requirementsRepo,
    epicCompilationRepo: input.epicCompilationRepo
  });

  return {
    exists: true,
    isApproved: latest.status === 'APPROVED' && !liveState.staleness.isStale,
    isStale: liveState.staleness.isStale,
    staleReasons: liveState.staleness.reasons,
    validationFailureCount: liveState.readiness.validationFailureCount,
    conflictCount: liveState.readiness.conflictCount,
    unresolvedDiscoveryCount: liveState.readiness.unresolvedDiscoveryCount,
    externalDesignInvalidCount: liveState.readiness.externalDesignInvalidCount,
    readinessBlockerMessages: liveState.readiness.blockers
  };
}

export async function computeVisualIntentContractReadinessState(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly epicCompilationRepo: IEpicCompilationRepository;
  readonly requirementsRepo: IRequirementsRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
}): Promise<
  | {
      readonly exists: boolean;
      readonly isApproved: boolean;
      readonly isStale: boolean;
      readonly staleReasons?: readonly string[];
      readonly openFindingsCount?: number;
      readonly unverifiedVisualClaimsCount?: number;
      readonly readinessBlockerMessages?: readonly string[];
    }
  | undefined
> {
  const { designBranch } = input.candidate.inputManifest;
  if (
    designBranch.mode === 'no-design' ||
    (designBranch.mode === 'design-brief-return' && !designBranch.initiativeDesignPackageRevisionId)
  ) {
    return undefined;
  }

  const latest = await input.epicCompilationRepo.getLatestVisualIntentContractRevision(
    input.candidate.id,
    input.candidate.productId
  );
  if (!latest) {
    return {
      exists: false,
      isApproved: false,
      isStale: false
    };
  }

  const liveState = await resolveVisualIntentContractLiveState({
    candidate: input.candidate,
    contract: latest,
    requirementsRepo: input.requirementsRepo,
    epicCompilationRepo: input.epicCompilationRepo,
    ...(input.architecturePolicyRepo
      ? { architecturePolicyRepo: input.architecturePolicyRepo }
      : {})
  });

  return {
    exists: true,
    isApproved: latest.status === 'APPROVED' && !liveState.staleness.isStale,
    isStale: liveState.staleness.isStale,
    staleReasons: liveState.staleness.staleReasons,
    openFindingsCount: liveState.liveInputs.openBlockingFindingsCount,
    unverifiedVisualClaimsCount: latest.reconciliationSummary.unverifiedVisualClaims.length,
    readinessBlockerMessages: liveState.readiness.blockerMessages
  };
}

export async function computeArchitectureFoundationReadinessState(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly epicCompilationRepo: IEpicCompilationRepository;
  readonly requirementsRepo: IRequirementsRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
  readonly jobRepo?: IBackgroundJobRepository;
  readonly now: Instant;
}): Promise<
  | {
      readonly exists: boolean;
      readonly isApproved: boolean;
      readonly isStale: boolean;
      readonly staleReasons?: readonly string[];
      readonly openConflictsCount?: number;
      readonly readinessBlockerMessages?: readonly string[];
    }
  | undefined
> {
  const latestFoundation = await input.epicCompilationRepo.getLatestArchitectureFoundationRevision(
    input.candidate.id,
    input.candidate.productId
  );
  if (!latestFoundation) {
    return undefined;
  }

  const liveFoundationInputs = await loadArchitectureFoundationLiveInputs({
    candidate: input.candidate,
    requirementsRepo: input.requirementsRepo,
    epicCompilationRepo: input.epicCompilationRepo,
    ...(input.architecturePolicyRepo
      ? { architecturePolicyRepo: input.architecturePolicyRepo }
      : {}),
    ...(input.jobRepo ? { jobRepo: input.jobRepo } : {}),
    now: input.now
  });
  const foundationReports = evaluateArchitectureFoundationLiveReports({
    revision: latestFoundation,
    live: liveFoundationInputs
  });
  const openConflictsCount =
    (latestFoundation.brownfieldDelta?.policyConflicts.filter(
      (c) => c.resolutionStatus === 'open' && c.materiality === 'material'
    ).length ?? 0) +
    liveFoundationInputs.openBlockingFindings.filter((f) => f.id.startsWith('finding-arch-'))
      .length;

  return {
    exists: true,
    isApproved: latestFoundation.status === 'APPROVED' && !foundationReports.staleness.isStale,
    isStale: foundationReports.staleness.isStale,
    staleReasons: foundationReports.staleness.reasons.map((r) => r.message),
    openConflictsCount,
    readinessBlockerMessages: foundationReports.readiness.blockers
  };
}

export async function computeSharedSolutionDesignReadinessState(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly epicCompilationRepo: IEpicCompilationRepository;
  readonly requirementsRepo: IRequirementsRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
  readonly now: Instant;
}): Promise<
  | {
      readonly exists: boolean;
      readonly isApproved: boolean;
      readonly isStale: boolean;
      readonly staleReasons?: readonly string[];
      readonly openConflictsCount?: number;
      readonly unacceptedAssumptionsCount?: number;
      readonly incompatibleContractsCount?: number;
      readonly readinessBlockerMessages?: readonly string[];
    }
  | undefined
> {
  const latestDesign = await input.epicCompilationRepo.getLatestSharedSolutionDesignRevision(
    input.candidate.id,
    input.candidate.productId
  );
  if (!latestDesign) {
    return undefined;
  }

  const live = await loadSharedSolutionDesignLiveInputs({
    candidate: input.candidate,
    requirementsRepo: input.requirementsRepo,
    epicCompilationRepo: input.epicCompilationRepo,
    ...(input.architecturePolicyRepo
      ? { architecturePolicyRepo: input.architecturePolicyRepo }
      : {}),
    now: input.now
  });
  const reports = evaluateSharedSolutionDesignLiveReports({
    revision: latestDesign,
    live
  });

  return {
    exists: true,
    isApproved: latestDesign.status === 'APPROVED' && !reports.staleness.isStale,
    isStale: reports.staleness.isStale,
    staleReasons: reports.staleness.reasons,
    openConflictsCount: reports.readiness.openConflictCount,
    unacceptedAssumptionsCount: reports.readiness.unverifiedAssumptionCount,
    incompatibleContractsCount: reports.readiness.incompatibleContractCount,
    readinessBlockerMessages: reports.readiness.blockers
  };
}

export async function computeGreenfieldSeedReadinessState(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly target: EpicCompilationTarget;
  readonly liveRepositoryState?: {
    readonly exists: boolean;
    readonly status?: 'ACTIVE' | 'ARCHIVED';
    readonly refreshStatus?: 'PENDING' | 'VERIFIED' | 'STALE' | 'FAILED';
    readonly latestSnapshotId?: string;
    readonly latestCommitSha?: string;
    readonly lastObservedCommitSha?: string;
  };
  readonly epicCompilationRepo?: IEpicCompilationRepository;
}): Promise<
  | {
      readonly required: boolean;
      readonly isVerified: boolean;
      readonly reason?: string;
    }
  | undefined
> {
  if (
    input.target.mode !== 'registered-execution' ||
    input.target.architectureOrigin !== 'greenfield-seeded'
  ) {
    return undefined;
  }

  const verifiedRef = input.target.verifiedSeedEvidenceRef;
  if (!verifiedRef) {
    return {
      required: true,
      isVerified: false,
      reason: 'Greenfield-seeded target is missing verifiedSeedEvidenceRef'
    };
  }

  if (
    input.liveRepositoryState &&
    (!input.liveRepositoryState.exists ||
      input.liveRepositoryState.refreshStatus !== 'VERIFIED' ||
      input.liveRepositoryState.latestSnapshotId !== verifiedRef.repositorySnapshotId ||
      input.liveRepositoryState.latestCommitSha !== verifiedRef.commitSha ||
      (input.liveRepositoryState.lastObservedCommitSha &&
        input.liveRepositoryState.lastObservedCommitSha !== verifiedRef.commitSha))
  ) {
    return {
      required: true,
      isVerified: false,
      reason: `Seeded greenfield repository '${input.target.repositorySlug}' drifted from verified seed commit '${verifiedRef.commitSha}'; record fresh seed evidence and reconcile`
    };
  }

  if (!input.epicCompilationRepo) {
    return undefined;
  }

  const persistedSeed = await input.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
    candidateId: input.candidate.id,
    productId: input.candidate.productId,
    repositoryId: input.target.repositoryId
  });
  if (!persistedSeed || persistedSeed.id !== verifiedRef.seedEvidenceId) {
    return {
      required: true,
      isVerified: false,
      reason: `Persisted GreenfieldSeedEvidence '${verifiedRef.seedEvidenceId}' not found or superseded`
    };
  }

  const seedCheck = validateGreenfieldSeedEvidence(persistedSeed, {
    repositoryId: input.target.repositoryId,
    repositorySnapshotId:
      input.liveRepositoryState?.latestSnapshotId ?? verifiedRef.repositorySnapshotId,
    commitSha: input.liveRepositoryState?.latestCommitSha ?? verifiedRef.commitSha,
    manifestDigest: verifiedRef.manifestDigest
  });
  return {
    required: true,
    isVerified: seedCheck.valid,
    ...(seedCheck.valid ? {} : { reason: seedCheck.errors.join('; ') })
  };
}
