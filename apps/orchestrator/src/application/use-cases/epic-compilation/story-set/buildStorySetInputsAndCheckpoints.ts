import type {
  EpicArchitectureFoundationRevision,
  EpicBehavioralSpecRevision,
  EpicCompilationCandidate,
  EpicConditionalArtifactPlanRevision,
  EpicSharedSolutionDesignRevision,
  EpicVisualIntentContractRevision,
  InitiativeScope,
  Instant,
  RequirementsBaseline,
  StagedCompiledStory,
  StorySetPinnedInputs
} from '@solutions-studio/domain';
import type { StoryRecord } from '../../../ports/persistence/IRequirementsRepository.js';
import type { resolveStorySetLiveState } from '../resolveStorySetLiveState.js';

export function buildStorySetPinnedInputs(params: {
  readonly activeBaseline: RequirementsBaseline;
  readonly baselineDigest: string;
  readonly pinnedDecisionRefs: StorySetPinnedInputs['pinnedDecisionRefs'];
  readonly candidate: EpicCompilationCandidate;
  readonly latestSpec?: EpicBehavioralSpecRevision;
  readonly latestFoundation?: EpicArchitectureFoundationRevision;
  readonly latestSharedDesign?: EpicSharedSolutionDesignRevision;
  readonly latestVisualContract?: EpicVisualIntentContractRevision;
  readonly latestArtifactPlan?: EpicConditionalArtifactPlanRevision;
  readonly liveState: Awaited<ReturnType<typeof resolveStorySetLiveState>>;
}): StorySetPinnedInputs {
  const {
    activeBaseline,
    baselineDigest,
    pinnedDecisionRefs,
    candidate,
    latestSpec,
    latestFoundation,
    latestSharedDesign,
    latestVisualContract,
    latestArtifactPlan,
    liveState
  } = params;

  return {
    approvedBaselineId: activeBaseline.id,
    approvedBaselineDigest: baselineDigest,
    inScopeRequirementRevisionIds: activeBaseline.requirementRevisions,
    pinnedDecisionRefs,
    ...(latestSpec
      ? {
          behavioralSpecRevisionId: latestSpec.id,
          behavioralSpecDigest: latestSpec.specContentDigest
        }
      : {}),
    ...(liveState.effectivePolicy
      ? {
          architecturePolicyRevisionId: liveState.effectivePolicy.id,
          architecturePolicyDigest: liveState.effectivePolicy.policyDigest,
          effectivePolicyDigest: liveState.liveInputs.effectivePolicyDigest
        }
      : {}),
    approvedExceptionRefs: liveState.activePolicyExceptions.map((e) => ({
      exceptionId: e.id,
      exceptionDigest: e.exceptionDigest
    })),
    ...(latestFoundation
      ? {
          architectureFoundationRevisionId: latestFoundation.id,
          architectureFoundationDigest: latestFoundation.foundationContentDigest
        }
      : {}),
    ...(latestSharedDesign
      ? {
          sharedSolutionDesignRevisionId: latestSharedDesign.id,
          sharedSolutionDesignDigest: latestSharedDesign.contentDigest
        }
      : {}),
    ...(latestVisualContract
      ? {
          visualIntentContractRevisionId: latestVisualContract.id,
          visualIntentContractDigest: latestVisualContract.contractContentDigest
        }
      : {}),
    ...(latestArtifactPlan
      ? {
          conditionalArtifactPlanRevisionId: latestArtifactPlan.id,
          conditionalArtifactPlanDigest: latestArtifactPlan.planContentDigest
        }
      : {}),
    designBranchMode: candidate.inputManifest.designBranch.mode,
    designRequired: candidate.inputManifest.designBranch.required,
    ...(liveState.liveInputs.repositorySnapshotId
      ? {
          repositorySnapshotId: liveState.liveInputs
            .repositorySnapshotId as StorySetPinnedInputs['repositorySnapshotId']
        }
      : {}),
    ...(liveState.liveInputs.repositoryCommitSha
      ? { repositoryCommitSha: liveState.liveInputs.repositoryCommitSha }
      : {})
  };
}

export function buildCheckpointStoryRecord(params: {
  readonly checkpoint: StagedCompiledStory;
  readonly baselineId: RequirementsBaseline['id'];
  readonly scope: InitiativeScope;
  readonly nowTs: Instant;
}): StoryRecord {
  const { checkpoint, baselineId, scope, nowTs } = params;
  const story = checkpoint.story!;
  return {
    id: story.id,
    baselineId: story.baselineId,
    projectionId: checkpoint.projectionId,
    title: story.title,
    narrative: story.narrative,
    requirementRevisionIds: story.requirementRevisionIds,
    policyConstraintRevisionIds: story.policyConstraintRevisionIds,
    scenarios: story.scenarios,
    acceptanceCriteria: story.acceptanceCriteria,
    gherkinText: story.gherkinText,
    metadata: {
      baselineId,
      requirementRevisionIds: [...story.requirementRevisionIds],
      artifactType: 'stories',
      declaredProvenance: {
        baselineId,
        requirementRevisionIds: [...checkpoint.declaredRequirementRevisionIds]
      },
      configuredExecution: {
        provider: checkpoint.provider ?? 'story-set-compiler',
        model: checkpoint.model,
        artifactType: 'stories'
      },
      measuredVerification: {
        repairsNeeded: checkpoint.repairsNeeded,
        attemptCount: checkpoint.attemptCount,
        contentHash: checkpoint.contentHash ?? '',
        verifiedAt: checkpoint.verifiedAt ?? nowTs
      }
    },
    dependencies: story.dependencies,
    createdAt: story.createdAt,
    scope
  };
}
