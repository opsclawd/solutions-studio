import type {
  EpicCompilationCandidateDetailResponseDto,
  InitiativeDto,
  InitiativeSelectionRecordDto,
  RegisteredRepositoryDto,
  RoadmapEpicDto,
  RoadmapRevisionDto,
  StartEpicCompilationRequestDto
} from '@solutions-studio/contracts';
import {
  compileEpicArchitectureFoundation,
  compileEpicBehavioralSpec,
  compileEpicSharedSolutionDesign,
  getEpicCompilationCandidateDetail,
  reconcileEpicDesign,
  refreshAndResumeEpicCompilation,
  retryEpicCompilation,
  startEpicCompilation
} from '../../epic/api/epicCompilationApi';
import { approveRoadmapRevision, selectRoadmapEpicInitiative } from '../../roadmap/api/roadmapApi';
import type { Step3ReadinessState } from './step3Readiness';
import { deriveProspectiveRepositorySlug } from './step3ScopeDesign';

export function buildStep3StartCompilationInput(params: {
  readonly targetInitiativeId: string;
  readonly targetMode: 'registered-execution' | 'greenfield-planning-only';
  readonly targetRepositoryId?: string;
  readonly selectionId?: string;
  readonly initiativeSlug?: string;
  readonly initialScope: {
    readonly initiativeId?: string;
    readonly baselineId?: string;
    readonly sessionId?: string;
  };
  readonly initiatives: readonly InitiativeDto[];
  readonly activeRepos: readonly RegisteredRepositoryDto[];
  readonly productSlug?: string;
  readonly hasAttachedDesigns: boolean;
}): StartEpicCompilationRequestDto {
  const {
    targetInitiativeId,
    targetMode,
    targetRepositoryId,
    selectionId,
    initiativeSlug,
    initialScope,
    initiatives,
    activeRepos,
    productSlug,
    hasAttachedDesigns
  } = params;
  const sameInitial = targetInitiativeId === initialScope.initiativeId;
  const scopedBaselineId = sameInitial ? initialScope.baselineId : undefined;
  const scopedSessionId = sameInitial ? initialScope.sessionId : undefined;
  const initRecord = initiatives.find((i) => i.id === targetInitiativeId);
  const repoId = targetRepositoryId ?? initRecord?.selectedRepositoryId ?? activeRepos[0]?.id;

  return {
    ...(selectionId ? { selectionId } : {}),
    targetMode,
    ...(targetMode === 'registered-execution' && repoId ? { repositoryId: repoId } : {}),
    ...(targetMode === 'greenfield-planning-only'
      ? {
          prospectiveRepositorySlug: deriveProspectiveRepositorySlug(
            initiativeSlug ?? initRecord?.slug,
            productSlug
          )
        }
      : {}),
    ...(scopedBaselineId ? { approvedBaselineId: scopedBaselineId } : {}),
    ...(scopedSessionId ? { sessionId: scopedSessionId } : {}),
    designBranchMode: hasAttachedDesigns ? 'design-first' : 'no-design'
  };
}

export async function selectRoadmapEpicAndStart(params: {
  readonly productId: string;
  readonly roadmapRevision: RoadmapRevisionDto;
  readonly selections: readonly InitiativeSelectionRecordDto[];
  readonly epic: RoadmapEpicDto;
  readonly buildStartInput: (opts: {
    readonly targetInitiativeId: string;
    readonly targetMode: 'registered-execution' | 'greenfield-planning-only';
    readonly targetRepositoryId?: string;
    readonly selectionId?: string;
  }) => StartEpicCompilationRequestDto;
}): Promise<{ readonly initiativeId: string; readonly candidateId: string }> {
  const { productId, roadmapRevision, selections, epic, buildStartInput } = params;
  const existingSelection = selections.find(
    (s) =>
      s.roadmapEpicId === epic.id &&
      (s.roadmapRevisionId === roadmapRevision.id || s.initiativeId === epic.initiativeId)
  );
  let targetInitiativeId = existingSelection?.initiativeId;
  let targetSelectionId = existingSelection?.id;
  let targetRepoId = existingSelection?.targetRepositoryId ?? epic.targetRepositoryId;

  if (!targetInitiativeId) {
    let revId = roadmapRevision.id;
    let digest = roadmapRevision.contentDigest;
    if (roadmapRevision.authority !== 'founder-approved') {
      const { approvedRevision } = await approveRoadmapRevision(productId, roadmapRevision.id, {
        expectedContentDigest: roadmapRevision.contentDigest,
        expectedGraphDigest: roadmapRevision.graphDigest,
        rationale: 'Approved feature plan in Guided Workspace Step 3',
        changeSummary: 'Founder approved feature plan from Guided Workspace'
      });
      revId = approvedRevision.id;
      digest = approvedRevision.contentDigest;
    }
    const selRes = await selectRoadmapEpicInitiative(productId, revId, epic.id, {
      mode: 'create',
      name: epic.title,
      expectedContentDigest: digest,
      rationale: 'Selected epic in Guided Workspace Step 3'
    });
    targetInitiativeId = selRes.initiative.id;
    targetSelectionId = selRes.selection.id;
    targetRepoId = selRes.selection.targetRepositoryId ?? targetRepoId;
  }

  const started = await startEpicCompilation(
    productId,
    targetInitiativeId,
    buildStartInput({
      targetInitiativeId,
      targetMode: targetRepoId ? 'registered-execution' : 'greenfield-planning-only',
      targetRepositoryId: targetRepoId,
      selectionId: targetSelectionId
    })
  );

  return {
    initiativeId: targetInitiativeId,
    candidateId: started.candidate.id
  };
}

export async function startDirectEpicAndCompile(params: {
  readonly productId: string;
  readonly initiativeId: string;
  readonly initiativeSlug?: string;
  readonly selectedRepositoryId?: string;
  readonly mode?: string;
  readonly buildStartInput: (opts: {
    readonly targetInitiativeId: string;
    readonly targetMode: 'registered-execution' | 'greenfield-planning-only';
    readonly targetRepositoryId?: string;
    readonly initiativeSlug?: string;
  }) => StartEpicCompilationRequestDto;
}): Promise<string> {
  const targetMode =
    params.mode === 'greenfield-planning-only'
      ? 'greenfield-planning-only'
      : 'registered-execution';
  const started = await startEpicCompilation(
    params.productId,
    params.initiativeId,
    params.buildStartInput({
      targetInitiativeId: params.initiativeId,
      targetMode,
      targetRepositoryId: params.selectedRepositoryId,
      initiativeSlug: params.initiativeSlug
    })
  );
  return started.candidate.id;
}

export async function prepareOrResumeStep3Plan(params: {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly detail: EpicCompilationCandidateDetailResponseDto;
  readonly readiness: Step3ReadinessState;
  readonly hasAttachedDesigns: boolean;
}): Promise<void> {
  const { productId, initiativeId, candidateId, detail, readiness, hasAttachedDesigns } = params;

  if (readiness.needsResume) {
    await refreshAndResumeEpicCompilation(productId, initiativeId, candidateId, {
      rationale: 'Resumed planning from Guided Workspace Step 3'
    });
    return;
  }

  if (readiness.needsRetry) {
    await retryEpicCompilation(productId, initiativeId, candidateId, {
      rationale: 'Retried planning from Guided Workspace Step 3'
    });
    return;
  }

  let currentDetail = detail;

  if (!currentDetail.latestBehavioralSpec || currentDetail.behavioralSpecStaleness?.isStale) {
    await compileEpicBehavioralSpec(productId, initiativeId, candidateId, {
      forceRecompile: Boolean(currentDetail.behavioralSpecStaleness?.isStale)
    });
    currentDetail = await getEpicCompilationCandidateDetail(productId, initiativeId, candidateId);
  }
  if (
    !currentDetail.latestArchitectureFoundation ||
    currentDetail.architectureFoundationStaleness?.isStale
  ) {
    await compileEpicArchitectureFoundation(productId, initiativeId, candidateId, {
      forceRecompile: Boolean(currentDetail.architectureFoundationStaleness?.isStale)
    });
    currentDetail = await getEpicCompilationCandidateDetail(productId, initiativeId, candidateId);
  }
  if (
    hasAttachedDesigns &&
    (!currentDetail.latestVisualIntentContract ||
      currentDetail.visualIntentContractLiveReport?.isStale)
  ) {
    await reconcileEpicDesign(productId, initiativeId, candidateId, {
      forceReconcile: Boolean(currentDetail.visualIntentContractLiveReport?.isStale)
    });
    currentDetail = await getEpicCompilationCandidateDetail(productId, initiativeId, candidateId);
  }
  if (
    !currentDetail.latestSharedSolutionDesign ||
    currentDetail.sharedSolutionDesignStaleness?.isStale
  ) {
    await compileEpicSharedSolutionDesign(productId, initiativeId, candidateId, {
      forceRecompile: Boolean(currentDetail.sharedSolutionDesignStaleness?.isStale)
    });
  }
}
