import type { EpicCompilationCandidateDetailResponseDto } from '@solutions-studio/contracts';
import {
  approveEpicArchitectureFoundation,
  approveEpicBehavioralSpec,
  approveEpicConditionalArtifactPlan,
  approveEpicSharedSolutionDesign,
  approveEpicVisualIntentContract,
  compileEpicArchitectureFoundation,
  compileEpicBehavioralSpec,
  compileEpicConditionalArtifacts,
  compileEpicSharedSolutionDesign,
  compileEpicStorySet,
  getEpicCompilationCandidateDetail,
  reconcileEpicDesign
} from '../../epic/api/epicCompilationApi';

export interface ApproveStep3StoriesResult {
  readonly completed: boolean;
  readonly updatedDetail: EpicCompilationCandidateDetailResponseDto;
  readonly blockerMessage?: string;
}

export async function approveAndGenerateStep3Stories(params: {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly initialDetail: EpicCompilationCandidateDetailResponseDto;
}): Promise<ApproveStep3StoriesResult> {
  const { productId, initiativeId, candidateId, initialDetail } = params;
  let currentDetail = initialDetail;
  const reload = () => getEpicCompilationCandidateDetail(productId, initiativeId, candidateId);

  if (
    currentDetail.latestBehavioralSpec &&
    currentDetail.latestBehavioralSpec.status !== 'APPROVED'
  ) {
    if (currentDetail.behavioralSpecStaleness?.isStale) {
      await compileEpicBehavioralSpec(productId, initiativeId, candidateId, {
        forceRecompile: true
      });
      currentDetail = await reload();
    }
    if (currentDetail.behavioralSpecReadiness?.isReadyForApproval === false) {
      return {
        completed: false,
        updatedDetail: currentDetail,
        blockerMessage:
          currentDetail.behavioralSpecReadiness.blockers[0]?.message ??
          'Scope spec has unresolved blockers that need attention before continuing.'
      };
    }
    await approveEpicBehavioralSpec(
      productId,
      initiativeId,
      candidateId,
      currentDetail.latestBehavioralSpec!.id,
      { rationale: 'Approved in Guided Workspace Step 3' }
    );
    currentDetail = await reload();
  }

  if (
    currentDetail.latestArchitectureFoundation &&
    currentDetail.latestArchitectureFoundation.status !== 'APPROVED'
  ) {
    if (currentDetail.architectureFoundationStaleness?.isStale) {
      await compileEpicArchitectureFoundation(productId, initiativeId, candidateId, {
        forceRecompile: true
      });
      currentDetail = await reload();
    }
    if (currentDetail.architectureFoundationReadiness?.isReadyForApproval === false) {
      return {
        completed: false,
        updatedDetail: currentDetail,
        blockerMessage:
          currentDetail.architectureFoundationReadiness.blockers[0] ??
          'Technical foundation has unresolved blockers.'
      };
    }
    await approveEpicArchitectureFoundation(
      productId,
      initiativeId,
      candidateId,
      currentDetail.latestArchitectureFoundation!.id,
      { rationale: 'Approved in Guided Workspace Step 3' }
    );
    currentDetail = await reload();
  }

  if (
    currentDetail.latestVisualIntentContract &&
    currentDetail.latestVisualIntentContract.status !== 'APPROVED'
  ) {
    if (currentDetail.visualIntentContractLiveReport?.isStale) {
      await reconcileEpicDesign(productId, initiativeId, candidateId, {
        forceReconcile: true
      });
      currentDetail = await reload();
    }
    if (
      (currentDetail.visualIntentContractLiveReport?.openFindingsCount ?? 0) > 0 ||
      (currentDetail.visualIntentContractLiveReport?.readinessBlockerMessages.length ?? 0) > 0
    ) {
      return {
        completed: false,
        updatedDetail: currentDetail,
        blockerMessage:
          currentDetail.visualIntentContractLiveReport?.readinessBlockerMessages[0] ??
          'Design alignment has open findings to resolve.'
      };
    }
    await approveEpicVisualIntentContract(
      productId,
      initiativeId,
      candidateId,
      currentDetail.latestVisualIntentContract!.id,
      {
        rationale: 'Approved in Guided Workspace Step 3',
        scopeBoundaryAck: 'visual-intent-only-not-business-logic'
      }
    );
    currentDetail = await reload();
  }

  if (
    currentDetail.latestSharedSolutionDesign &&
    currentDetail.latestSharedSolutionDesign.status !== 'APPROVED'
  ) {
    if (currentDetail.sharedSolutionDesignStaleness?.isStale) {
      await compileEpicSharedSolutionDesign(productId, initiativeId, candidateId, {
        forceRecompile: true
      });
      currentDetail = await reload();
    }
    if (currentDetail.sharedSolutionDesignReadiness?.isReadyForApproval === false) {
      return {
        completed: false,
        updatedDetail: currentDetail,
        blockerMessage:
          currentDetail.sharedSolutionDesignReadiness.blockers[0] ??
          'New solution plan items need your review above before continuing.'
      };
    }
    await approveEpicSharedSolutionDesign(
      productId,
      initiativeId,
      candidateId,
      currentDetail.latestSharedSolutionDesign!.id,
      { rationale: 'Approved in Guided Workspace Step 3' }
    );
    currentDetail = await reload();
  }

  if (
    currentDetail.latestConditionalArtifactPlan &&
    currentDetail.latestConditionalArtifactPlan.status !== 'APPROVED'
  ) {
    if (currentDetail.conditionalArtifactPlanLiveReport?.isStale) {
      await compileEpicConditionalArtifacts(productId, initiativeId, candidateId, {
        forceRecompile: true
      });
      currentDetail = await reload();
    }
    if (
      (currentDetail.conditionalArtifactPlanLiveReport?.readinessBlockerMessages.length ?? 0) > 0
    ) {
      return {
        completed: false,
        updatedDetail: currentDetail,
        blockerMessage:
          currentDetail.conditionalArtifactPlanLiveReport?.readinessBlockerMessages[0] ??
          'Conditional artifact plan has unresolved blockers.'
      };
    }
    await approveEpicConditionalArtifactPlan(
      productId,
      initiativeId,
      candidateId,
      currentDetail.latestConditionalArtifactPlan!.id,
      { rationale: 'Approved in Guided Workspace Step 3' }
    );
    currentDetail = await reload();
  }

  if (!currentDetail.latestStorySet || currentDetail.storySetLiveReport?.isStale) {
    await compileEpicStorySet(productId, initiativeId, candidateId, {});
  }

  return { completed: true, updatedDetail: currentDetail };
}
