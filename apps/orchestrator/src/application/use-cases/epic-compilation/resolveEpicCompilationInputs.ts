import { createHash } from 'node:crypto';
import {
  createEpicCompilationTarget,
  evaluateEpicCompilationReadiness,
  InvalidEpicCompilationTargetError,
  isBlockingCandidateFinding,
  resolveRegisteredExecutionTarget,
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
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { GetEngineeringHandoffBundleUseCase } from '../GetEngineeringHandoffBundleUseCase.js';
import { UnknownDesignArtifactRevisionError } from '../product/DesignArtifactErrors.js';
import { UnknownRepositoryError } from '../product/RepositoryErrors.js';
import { UnknownRequirementsBaselineError } from '../ReconciliationErrors.js';
import {
  evaluateBehavioralSpecLiveReports,
  loadBehavioralSpecLiveInputs
} from './resolveBehavioralSpecLiveState.js';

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

  return {
    approvedBaselineId: baseline.id,
    approvedBaselineDigest: baselineDigest,
    pinnedSourceRevisions: pinnedSources,
    pinnedDecisionRevisions: pinnedDecisions
  };
}

export async function resolveDesignBranchConfig(input: {
  readonly requirementsRepo: IRequirementsRepository;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly mode: EpicDesignBranchMode;
  readonly requireDesignArtifacts?: boolean;
  readonly productDesignSystemRevisionId?: string;
  readonly initiativeDesignPackageRevisionId?: string;
  readonly designBriefRef?: string;
  readonly now: Instant;
}): Promise<EpicDesignBranchConfig> {
  const scope = {
    kind: 'initiative' as const,
    productId: input.productId,
    initiativeId: input.initiativeId
  };

  let productDesignSystemDigest: string | undefined;
  if (input.productDesignSystemRevisionId) {
    const rev = await input.requirementsRepo.getDesignArtifactRevision(
      input.productDesignSystemRevisionId,
      { kind: 'product', productId: input.productId }
    );
    if (!rev) {
      throw new UnknownDesignArtifactRevisionError(input.productDesignSystemRevisionId);
    }
    productDesignSystemDigest = rev.manifestDigest;
  }

  let initiativeDesignPackageDigest: string | undefined;
  let visualIntentStatus: EpicDesignBranchConfig['visualIntentStatus'];
  if (input.initiativeDesignPackageRevisionId) {
    const rev = await input.requirementsRepo.getDesignArtifactRevision(
      input.initiativeDesignPackageRevisionId,
      scope
    );
    if (!rev) {
      throw new UnknownDesignArtifactRevisionError(input.initiativeDesignPackageRevisionId);
    }
    initiativeDesignPackageDigest = rev.manifestDigest;
    visualIntentStatus = rev.visualIntentStatus;
  }

  return {
    mode: input.mode,
    required: input.mode === 'no-design' ? false : Boolean(input.requireDesignArtifacts ?? true),
    ...(input.productDesignSystemRevisionId
      ? { productDesignSystemRevisionId: input.productDesignSystemRevisionId as never }
      : {}),
    ...(productDesignSystemDigest ? { productDesignSystemDigest } : {}),
    ...(input.initiativeDesignPackageRevisionId
      ? { initiativeDesignPackageRevisionId: input.initiativeDesignPackageRevisionId as never }
      : {}),
    ...(initiativeDesignPackageDigest ? { initiativeDesignPackageDigest } : {}),
    ...(visualIntentStatus ? { visualIntentStatus } : {}),
    ...(input.designBriefRef ? { designBriefRef: input.designBriefRef } : {}),
    ...(input.mode === 'design-brief-return' && !input.initiativeDesignPackageRevisionId
      ? { waitingSince: input.now }
      : {})
  };
}

export async function evaluateLiveCandidateReadiness(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly requirementsRepo: IRequirementsRepository;
  readonly epicCompilationRepo?: IEpicCompilationRepository;
  readonly jobRepo?: IBackgroundJobRepository;
  readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase;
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

  return evaluateEpicCompilationReadiness({
    inputManifest: manifest,
    stages: candidate.stages,
    ...(liveBaselineState ? { liveBaselineState } : {}),
    ...(staleSourceRevisionIds.length > 0 ? { staleSourceRevisionIds } : {}),
    ...(liveRepositoryState ? { liveRepositoryState } : {}),
    ...(staleDesignRevisionIds.length > 0 ? { staleDesignRevisionIds } : {}),
    ...(handoffBundleCheck ? { handoffBundleCheck } : {}),
    ...(behavioralSpecState ? { behavioralSpecState } : {}),
    evaluatedAt: input.now
  });
}
