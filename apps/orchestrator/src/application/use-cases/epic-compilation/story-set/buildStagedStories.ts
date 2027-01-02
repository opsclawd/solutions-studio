import { randomUUID } from 'node:crypto';
import {
  computeSliceInputDigest,
  createEpicStorySetRevision,
  createEpicStorySetRevisionId,
  createStory,
  deriveEpicStorySetId,
  deriveEpicStorySetProjectionId,
  type EpicCompilationCandidate,
  type EpicDecompositionPlan,
  type EpicStorySetRevision,
  type Instant,
  type RequirementsBaseline,
  type StagedCompiledStory,
  type StorySetPinnedInputs
} from '@solutions-studio/domain';
import { mapStoryRecordToDomainStory } from '../../BuildStoryDependencyGraphUseCase.js';
import type { GenerateStoriesProjectionUseCase } from '../../GenerateStoriesProjectionUseCase.js';
import { buildSliceRichSpecification } from './buildSliceRichSpecification.js';

type StorySlice = EpicDecompositionPlan['slices'][number];

export function buildDraftStorySetRevision(params: {
  readonly candidate: EpicCompilationCandidate;
  readonly latestExisting?: EpicStorySetRevision;
  readonly pinnedInputs: StorySetPinnedInputs;
  readonly orderedPlan: EpicDecompositionPlan;
  readonly coverageReport: EpicStorySetRevision['coverageReport'];
  readonly nowTs: Instant;
}): EpicStorySetRevision {
  const { candidate, latestExisting, pinnedInputs, orderedPlan, coverageReport, nowTs } = params;
  const storySetId = latestExisting?.storySetId ?? deriveEpicStorySetId(candidate.id);
  const nextRevisionNumber = (latestExisting?.revisionNumber ?? 0) + 1;

  return createEpicStorySetRevision({
    id: createEpicStorySetRevisionId(`ess-rev-${randomUUID()}`),
    storySetId,
    productId: candidate.productId,
    initiativeId: candidate.initiativeId,
    candidateId: candidate.id,
    revisionNumber: nextRevisionNumber,
    ...(latestExisting ? { supersedesRevisionId: latestExisting.id } : {}),
    status: 'DRAFT',
    promotionStatus: 'staged',
    promotedStoryIds: [],
    pinnedInputs,
    decompositionPlan: orderedPlan,
    stagedStories: orderedPlan.slices.map((slice) => ({
      sliceKey: slice.sliceKey,
      storyId: slice.storyId,
      projectionId: deriveEpicStorySetProjectionId(slice.storyId),
      sliceInputDigest: computeSliceInputDigest(slice, pinnedInputs),
      status: 'pending',
      attemptCount: 0,
      repairsNeeded: 0,
      declaredRequirementRevisionIds: [],
      declaredPolicyConstraintRevisionIds: [],
      declaredEngineeringDecisionIds: [],
      validationErrors: []
    })),
    coverageReport,
    validationReport: {
      isValid: false,
      issues: [
        {
          code: 'PARTIAL_OR_INVALID_STORY_SET',
          severity: 'error',
          message: 'Story set compilation in progress'
        }
      ],
      validatedAt: nowTs
    },
    createdAt: nowTs,
    updatedAt: nowTs
  });
}

export function buildGeneratedStagedStory(params: {
  readonly result: Awaited<ReturnType<GenerateStoriesProjectionUseCase['execute']>>;
  readonly slice: StorySlice;
  readonly sliceInputDigest: StagedCompiledStory['sliceInputDigest'];
  readonly baselineId: RequirementsBaseline['id'];
  readonly specificationContext: Omit<
    Parameters<typeof buildSliceRichSpecification>[0],
    'slice' | 'domainStory'
  >;
}): StagedCompiledStory {
  const { result, slice, sliceInputDigest, baselineId, specificationContext } = params;
  const baseDomainStory = mapStoryRecordToDomainStory(result.story);
  const richSpecification = buildSliceRichSpecification({
    ...specificationContext,
    slice,
    domainStory: baseDomainStory
  });
  const authoritativeDependencies =
    richSpecification.prerequisiteLinks.length > 0
      ? richSpecification.prerequisiteLinks.map((link) => link.storyId)
      : baseDomainStory.dependencies;
  const enrichedStory = createStory({
    id: baseDomainStory.id,
    baselineId: baseDomainStory.baselineId,
    title: baseDomainStory.title,
    narrative: baseDomainStory.narrative,
    requirementRevisionIds: baseDomainStory.requirementRevisionIds,
    policyConstraintRevisionIds: baseDomainStory.policyConstraintRevisionIds,
    scenarios: baseDomainStory.scenarios,
    acceptanceCriteria: baseDomainStory.acceptanceCriteria,
    gherkinText: baseDomainStory.gherkinText,
    dependencies: authoritativeDependencies,
    richSpecification,
    version: baseDomainStory.version,
    createdAt: baseDomainStory.createdAt
  });

  return {
    sliceKey: slice.sliceKey,
    storyId: slice.storyId,
    projectionId: result.projectionId,
    sliceInputDigest,
    status: 'generated',
    story: enrichedStory,
    contentHash: result.metadata.measuredVerification.contentHash,
    ...(enrichedStory.normativeContentHash
      ? { normativeContentHash: enrichedStory.normativeContentHash }
      : {}),
    provider: result.metadata.configuredExecution.provider,
    model: result.metadata.configuredExecution.model,
    attemptCount: result.metadata.measuredVerification.attemptCount,
    repairsNeeded: result.metadata.measuredVerification.repairsNeeded,
    declaredBaselineId: baselineId,
    declaredRequirementRevisionIds: result.story.requirementRevisionIds,
    declaredPolicyConstraintRevisionIds: result.story.policyConstraintRevisionIds ?? [],
    declaredEngineeringDecisionIds:
      result.metadata.declaredProvenance.engineeringDecisionIds?.map(
        (id) => id as StagedCompiledStory['declaredEngineeringDecisionIds'][number]
      ) ?? [],
    validationErrors: [],
    verifiedAt: result.metadata.measuredVerification.verifiedAt
  };
}

export function buildFailedStagedStory(params: {
  readonly slice: StorySlice;
  readonly sliceInputDigest: StagedCompiledStory['sliceInputDigest'];
  readonly error: unknown;
}): StagedCompiledStory {
  const { slice, sliceInputDigest, error } = params;
  return {
    sliceKey: slice.sliceKey,
    storyId: slice.storyId,
    projectionId: deriveEpicStorySetProjectionId(slice.storyId),
    sliceInputDigest,
    status: 'generation-failed',
    attemptCount: 1,
    repairsNeeded: 0,
    declaredRequirementRevisionIds: [],
    declaredPolicyConstraintRevisionIds: [],
    declaredEngineeringDecisionIds: [],
    validationErrors: [error instanceof Error ? error.message : String(error)]
  };
}
