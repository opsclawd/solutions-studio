import {
  evaluateIndependentReviewReadiness,
  evaluateIndependentReviewStaleness,
  type EpicCompilationCandidate,
  type EpicIndependentReview,
  type IndependentReviewLiveInputs,
  type IndependentReviewReadinessResult,
  type IndependentReviewStalenessResult
} from '@solutions-studio/domain';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { resolveStorySetLiveState } from './resolveStorySetLiveState.js';

export interface IndependentReviewLiveStateResult {
  readonly liveInputs: IndependentReviewLiveInputs;
  readonly staleness: IndependentReviewStalenessResult;
  readonly readiness: IndependentReviewReadinessResult;
}

export async function resolveIndependentReviewLiveState(params: {
  readonly candidate: EpicCompilationCandidate;
  readonly review?: EpicIndependentReview;
  readonly requirementsRepo: IRequirementsRepository;
  readonly epicCompilationRepo: IEpicCompilationRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
}): Promise<IndependentReviewLiveStateResult> {
  const { candidate, review } = params;
  const latestStorySet = await params.epicCompilationRepo.getLatestStorySetRevision(
    candidate.id,
    candidate.productId
  );
  const storySetLive = await resolveStorySetLiveState({
    candidate,
    ...(latestStorySet ? { storySet: latestStorySet } : {}),
    requirementsRepo: params.requirementsRepo,
    epicCompilationRepo: params.epicCompilationRepo,
    ...(params.architecturePolicyRepo
      ? { architecturePolicyRepo: params.architecturePolicyRepo }
      : {})
  });

  const liveInputs: IndependentReviewLiveInputs = {
    latestStorySetRevisionId: latestStorySet?.id,
    latestStorySetContentDigest: latestStorySet?.storySetContentDigest,
    approvedBaselineId: storySetLive.liveInputs.approvedBaselineId,
    approvedBaselineDigest: storySetLive.liveInputs.approvedBaselineDigest,
    inScopeRequirementRevisionIds:
      latestStorySet?.pinnedInputs.inScopeRequirementRevisionIds ??
      review?.pinnedInputs.inScopeRequirementRevisionIds,
    behavioralSpecRevisionId: storySetLive.liveInputs.behavioralSpecRevisionId,
    behavioralSpecDigest: storySetLive.liveInputs.behavioralSpecDigest,
    architecturePolicyRevisionId: storySetLive.liveInputs.architecturePolicyRevisionId,
    architecturePolicyDigest: storySetLive.liveInputs.architecturePolicyDigest,
    effectivePolicyDigest: storySetLive.liveInputs.effectivePolicyDigest,
    architectureFoundationRevisionId: storySetLive.liveInputs.architectureFoundationRevisionId,
    architectureFoundationDigest: storySetLive.liveInputs.architectureFoundationDigest,
    sharedSolutionDesignRevisionId: storySetLive.liveInputs.sharedSolutionDesignRevisionId,
    sharedSolutionDesignDigest: storySetLive.liveInputs.sharedSolutionDesignDigest,
    visualIntentContractRevisionId: storySetLive.liveInputs.visualIntentContractRevisionId,
    visualIntentContractDigest: storySetLive.liveInputs.visualIntentContractDigest,
    conditionalArtifactPlanRevisionId: storySetLive.liveInputs.conditionalArtifactPlanRevisionId,
    conditionalArtifactPlanDigest: storySetLive.liveInputs.conditionalArtifactPlanDigest,
    repositorySnapshotId: storySetLive.liveInputs.repositorySnapshotId,
    repositoryCommitSha: storySetLive.liveInputs.repositoryCommitSha
  };

  const staleness = review
    ? evaluateIndependentReviewStaleness(review, liveInputs)
    : Object.freeze({ isStale: false, staleReasons: Object.freeze([]) });
  const readiness = evaluateIndependentReviewReadiness(review, liveInputs);

  return {
    liveInputs,
    staleness,
    readiness
  };
}
