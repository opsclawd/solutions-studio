import { createHash } from 'node:crypto';
import {
  createInitiativeScope,
  evaluateEpicStorySetReadiness,
  evaluateEpicStorySetStaleness,
  getTargetArchitectureMode,
  now as nowInstant,
  resolveEffectiveArchitecturePolicy,
  type ArchitecturePolicyException,
  type ArchitecturePolicyRevision,
  type EpicCompilationCandidate,
  type EpicStorySetLiveInputs,
  type EpicStorySetReadinessResult,
  type EpicStorySetRevision,
  type EpicStorySetStalenessResult,
  type RepositoryContextSnapshot
} from '@solutions-studio/domain';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';

export interface StorySetLiveStateResult {
  readonly liveInputs: EpicStorySetLiveInputs;
  readonly staleness: EpicStorySetStalenessResult;
  readonly readiness: EpicStorySetReadinessResult;
  readonly effectivePolicy?: ArchitecturePolicyRevision;
  readonly activePolicyExceptions: readonly ArchitecturePolicyException[];
  readonly repositorySnapshot?: RepositoryContextSnapshot;
}

export async function resolveStorySetLiveState(params: {
  readonly candidate: EpicCompilationCandidate;
  readonly storySet?: EpicStorySetRevision;
  readonly requirementsRepo: IRequirementsRepository;
  readonly epicCompilationRepo: IEpicCompilationRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
}): Promise<StorySetLiveStateResult> {
  const { candidate, storySet } = params;
  const manifest = candidate.inputManifest;
  const scope = createInitiativeScope(candidate.productId, candidate.initiativeId);

  const [
    baselines,
    latestSpec,
    latestFoundation,
    latestSharedDesign,
    latestVisualContract,
    latestArtifactPlan
  ] = await Promise.all([
    params.requirementsRepo.listRequirementsBaselines(scope),
    params.epicCompilationRepo.getLatestBehavioralSpecRevision(candidate.id, candidate.productId),
    params.epicCompilationRepo.getLatestArchitectureFoundationRevision(
      candidate.id,
      candidate.productId
    ),
    params.epicCompilationRepo.getLatestSharedSolutionDesignRevision(
      candidate.id,
      candidate.productId
    ),
    params.epicCompilationRepo.getLatestVisualIntentContractRevision(
      candidate.id,
      candidate.productId
    ),
    params.epicCompilationRepo.getLatestConditionalArtifactPlanRevision(
      candidate.id,
      candidate.productId
    )
  ]);

  const sortedBaselines = [...baselines].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const activeBaseline = sortedBaselines[0];
  const activeBaselineDigest = activeBaseline
    ? createHash('sha256')
        .update(
          JSON.stringify({
            id: activeBaseline.id,
            requirementRevisions: [...activeBaseline.requirementRevisions].sort(),
            policyConstraintRevisions: [...activeBaseline.policyConstraintRevisions].sort()
          })
        )
        .digest('hex')
    : undefined;

  let effectivePolicy: ArchitecturePolicyRevision | undefined;
  let activePolicyExceptions: readonly ArchitecturePolicyException[] = [];
  let effectivePolicyDigest: string | undefined;

  if (params.architecturePolicyRepo) {
    const activePolicy = await params.architecturePolicyRepo.findActivePolicyForProduct(
      candidate.productId
    );
    if (activePolicy) {
      const [revisions, exceptions] = await Promise.all([
        params.architecturePolicyRepo.listRevisionsForPolicy(candidate.productId, activePolicy.id),
        params.architecturePolicyRepo.listExceptionsForPolicy(candidate.productId, activePolicy.id)
      ]);
      const resolved = resolveEffectiveArchitecturePolicy({
        productId: candidate.productId,
        initiativeId: candidate.initiativeId,
        target: {
          mode: getTargetArchitectureMode(manifest.target),
          ...(manifest.target.mode === 'registered-execution'
            ? { repositoryId: manifest.target.repositoryId }
            : {})
        },
        policy: activePolicy,
        revisions,
        exceptions,
        now: nowInstant()
      });
      if (resolved.status === 'resolved' && resolved.basePolicy) {
        effectivePolicy = revisions.find((r) => r.id === resolved.basePolicy?.policyRevisionId);
        const appliedIds = new Set(resolved.appliedExceptions.map((e) => e.exceptionId));
        activePolicyExceptions = exceptions.filter((e) => appliedIds.has(e.id));
        effectivePolicyDigest = resolved.effectivePolicyDigest;
      }
    }
  }

  let repositorySnapshotId: string | undefined;
  let repositoryCommitSha: string | undefined;
  let repositorySnapshot: RepositoryContextSnapshot | undefined;
  if (manifest.target.mode === 'registered-execution') {
    const latestSnap = await params.requirementsRepo.getLatestRepositoryContextSnapshot(
      candidate.productId,
      manifest.target.repositoryId
    );
    repositorySnapshot = latestSnap ?? undefined;
    repositorySnapshotId = latestSnap?.id ?? manifest.target.repositorySnapshotId;
    repositoryCommitSha = latestSnap?.commitSha ?? manifest.target.commitSha;
  }

  let promotedStoryLiveStates:
    | {
        readonly storyId: (typeof candidate)['id'] extends never
          ? never
          : NonNullable<typeof storySet>['promotedStoryIds'][number];
        readonly exists: boolean;
        readonly version?: number;
        readonly normativeContentHash?: string;
      }[]
    | undefined;
  const trackedStoryIds =
    storySet?.promotedStorySnapshots && storySet.promotedStorySnapshots.length > 0
      ? storySet.promotedStorySnapshots.map((s) => s.storyId)
      : (storySet?.promotedStoryIds ?? []);
  if (trackedStoryIds.length > 0) {
    const baselineId = activeBaseline?.id ?? manifest.approvedBaselineId;
    const persistedStories = baselineId
      ? await params.requirementsRepo.listStories(baselineId, scope)
      : [];
    const byId = new Map(persistedStories.map((s) => [s.id, s]));
    promotedStoryLiveStates = trackedStoryIds.map((storyId) => {
      const found = byId.get(storyId);
      return found
        ? {
            storyId,
            exists: true,
            version: found.version ?? 1,
            normativeContentHash: found.normativeContentHash
          }
        : {
            storyId,
            exists: false
          };
    });
  }

  const liveInputs: EpicStorySetLiveInputs = {
    approvedBaselineId: activeBaseline?.id ?? manifest.approvedBaselineId,
    approvedBaselineDigest: activeBaselineDigest ?? manifest.approvedBaselineDigest,
    behavioralSpecRevisionId: latestSpec?.id,
    behavioralSpecDigest: latestSpec?.specContentDigest,
    architecturePolicyRevisionId: effectivePolicy?.id,
    architecturePolicyDigest: effectivePolicy?.policyDigest,
    effectivePolicyDigest,
    approvedExceptionDigests: activePolicyExceptions.map((e) => e.exceptionDigest),
    architectureFoundationRevisionId: latestFoundation?.id,
    architectureFoundationDigest: latestFoundation?.foundationContentDigest,
    sharedSolutionDesignRevisionId: latestSharedDesign?.id,
    sharedSolutionDesignDigest: latestSharedDesign?.contentDigest,
    visualIntentContractRevisionId: latestVisualContract?.id,
    visualIntentContractDigest: latestVisualContract?.contractContentDigest,
    conditionalArtifactPlanRevisionId: latestArtifactPlan?.id,
    conditionalArtifactPlanDigest: latestArtifactPlan?.planContentDigest,
    repositorySnapshotId,
    repositoryCommitSha,
    ...(promotedStoryLiveStates ? { promotedStoryLiveStates } : {})
  };

  const staleness = storySet
    ? evaluateEpicStorySetStaleness(storySet, liveInputs)
    : Object.freeze({ isStale: false, staleReasons: Object.freeze([]) });

  const readiness = evaluateEpicStorySetReadiness(storySet, staleness);

  return {
    liveInputs,
    staleness,
    readiness,
    effectivePolicy,
    activePolicyExceptions,
    ...(repositorySnapshot ? { repositorySnapshot } : {})
  };
}
