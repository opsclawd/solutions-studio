import { createHash, randomUUID } from 'node:crypto';
import {
  now,
  createStoryId,
  computeStoryNormativeHash,
  validateStoryDependencies,
  validateStoryRichSpecification,
  MissingStoryDependencyNodeError,
  StorySelfDependencyError,
  StoryDependencyCycleError,
  NonExecutableStoryDependencyError,
  StoryInvariantViolationError,
  type ActorId,
  type InitiativeScope,
  type Story,
  type StoryNarrative,
  type StoryRichSpecification
} from '@solutions-studio/domain';
import type { ProjectionMetadataDto } from '@solutions-studio/contracts';
import type {
  IRequirementsRepository,
  StoryRecord,
  ProjectionRecord
} from '../ports/persistence/IRequirementsRepository.js';
import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchitecturePolicyRepository.js';
import type { IGherkinValidatorGateway } from '../ports/validation/IGherkinValidatorGateway.js';
import { OptimisticConcurrencyConflictError } from './ReconciliationErrors.js';
import { UnknownStoryError, StoryProvenanceValidationError } from './StoryProjectionErrors.js';
import { mapStoryRecordToDomainStory } from './storyMappers.js';
import { synchronizeGherkinDependencies } from './UpdateStoryDependenciesUseCase.js';
import {
  resolveStoryScopeValidationContext,
  invalidateApprovedCandidatesForStoryEdit
} from './resolveStoryScopeValidationContext.js';

export interface UpdateStoryInput {
  readonly storyId: string;
  readonly title?: string;
  readonly narrative?: StoryNarrative;
  readonly acceptanceCriteria?: readonly string[];
  readonly gherkinText?: string;
  readonly richSpecification?: StoryRichSpecification;
  readonly dependencies?: readonly string[];
  readonly expectedVersion?: number;
  readonly editedBy?: ActorId;
  readonly editRationale?: string;
  readonly scope?: InitiativeScope;
}

export class UpdateStoryUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly gherkinValidatorGateway?: IGherkinValidatorGateway,
    private readonly epicCompilationRepo?: IEpicCompilationRepository,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async execute(input: UpdateStoryInput): Promise<StoryRecord> {
    const targetStoryId = createStoryId(input.storyId);
    const existingStory = await this.repository.getStory(targetStoryId, input.scope);
    if (!existingStory) {
      throw new UnknownStoryError(input.storyId);
    }

    const effectiveScope = input.scope ?? existingStory.scope;

    return this.repository.withBaselineLock(
      existingStory.baselineId,
      async () => {
        const story = await this.repository.getStory(targetStoryId, effectiveScope);
        if (!story) {
          throw new UnknownStoryError(input.storyId);
        }

        if (
          input.expectedVersion !== undefined &&
          story.version !== undefined &&
          story.version !== input.expectedVersion
        ) {
          throw new OptimisticConcurrencyConflictError(
            `Concurrency conflict updating story '${story.id}': expected version ${input.expectedVersion}, found ${story.version}`
          );
        }

        if (!story.projectionId) {
          throw new StoryProvenanceValidationError(
            `Story '${story.id}' is missing a linked projection ID`,
            story.baselineId
          );
        }

        const linkedProjection = await this.repository.getProjectionRecord(
          story.projectionId,
          effectiveScope
        );
        if (!linkedProjection) {
          throw new StoryProvenanceValidationError(
            `Missing linked projection '${story.projectionId}' for story '${story.id}'`,
            story.baselineId
          );
        }

        const nextRichSpec = input.richSpecification ?? story.richSpecification;
        const rawDeps =
          input.dependencies ??
          (nextRichSpec
            ? nextRichSpec.prerequisiteLinks.map((l) => l.storyId as string)
            : (story.dependencies ?? []).map((d) => d as string));
        const sortedDeps = Array.from(new Set(rawDeps)).sort((a, b) => a.localeCompare(b));

        const scopeContext = await resolveStoryScopeValidationContext({
          baselineId: story.baselineId,
          scope: effectiveScope,
          epicCompilationRepo: this.epicCompilationRepo,
          architecturePolicyRepo: this.architecturePolicyRepo
        });
        const nonExecutableSet = new Set(scopeContext.nonExecutableDependencyIds);

        if (sortedDeps.includes(story.id)) {
          throw new StorySelfDependencyError(story.id);
        }

        const baselineStories = await this.repository.listStories(story.baselineId, effectiveScope);
        const baselineStoryMap = new Map(baselineStories.map((s) => [s.id as string, s]));

        for (const dep of sortedDeps) {
          if (nonExecutableSet.has(dep) || /^#\d+$/.test(dep) || /^(?:EPIC|TRACKER)-/i.test(dep)) {
            throw new NonExecutableStoryDependencyError(
              story.id,
              dep,
              'Parent tracker or operator-only seed task cannot be an executable story prerequisite'
            );
          }
          if (!baselineStoryMap.has(dep)) {
            throw new MissingStoryDependencyNodeError(story.id, dep);
          }
        }

        const nextGherkinText = synchronizeGherkinDependencies(
          input.gherkinText ?? story.gherkinText,
          sortedDeps
        );

        if (input.gherkinText !== undefined && this.gherkinValidatorGateway) {
          const gherkinVal = await this.gherkinValidatorGateway.validate(nextGherkinText, {
            strictRichAc: Boolean(nextRichSpec)
          });
          if (!gherkinVal.isValid) {
            throw new StoryProvenanceValidationError(
              gherkinVal.errorMessage ?? `Invalid Gherkin for story '${story.id}'`,
              story.baselineId
            );
          }
        }

        const preNormativeRecord: StoryRecord = {
          ...story,
          title: input.title ?? story.title,
          narrative: input.narrative ?? story.narrative,
          acceptanceCriteria: input.acceptanceCriteria ?? story.acceptanceCriteria,
          gherkinText: nextGherkinText,
          dependencies: Object.freeze(sortedDeps.map((d) => createStoryId(d))),
          ...(nextRichSpec ? { richSpecification: nextRichSpec } : {})
        };

        const domainCandidate = mapStoryRecordToDomainStory(preNormativeRecord);

        if (nextRichSpec) {
          const richVal = validateStoryRichSpecification(domainCandidate, {
            architecturePolicy: scopeContext.architecturePolicy,
            activePolicyExceptions: scopeContext.appliedPolicyExceptions,
            architectureFoundation: scopeContext.architectureFoundation,
            visualIntentContract: scopeContext.visualIntentContract,
            excludedOperatorSeedTaskIds: scopeContext.excludedOperatorSeedTaskIds
          });
          if (!richVal.isValid) {
            throw new StoryInvariantViolationError(
              richVal.issues.map((i) => `${i.code}: ${i.message}`).join('; ')
            );
          }
        }

        const candidateStories: Story[] = baselineStories.map((s) =>
          s.id === story.id ? domainCandidate : mapStoryRecordToDomainStory(s)
        );
        const depValidation = validateStoryDependencies(candidateStories, {
          excludedOperatorSeedTaskIds: scopeContext.excludedOperatorSeedTaskIds,
          nonExecutableDependencyIds: scopeContext.nonExecutableDependencyIds
        });
        if (depValidation.cycles.length > 0) {
          throw new StoryDependencyCycleError(depValidation.cycles[0]);
        }

        const editTimestamp = now();
        const newContentHash = createHash('sha256').update(nextGherkinText).digest('hex');
        const newNormativeContentHash = computeStoryNormativeHash(domainCandidate);
        const nextVersion = (story.version ?? 1) + 1;

        const updatedMetadata: ProjectionMetadataDto = {
          ...story.metadata,
          measuredVerification: {
            ...story.metadata.measuredVerification,
            contentHash: newContentHash,
            verifiedAt: editTimestamp
          }
        };

        const updatedStory: StoryRecord = {
          ...preNormativeRecord,
          metadata: updatedMetadata,
          normativeContentHash: newNormativeContentHash,
          version: nextVersion
        };

        const updatedProjection: ProjectionRecord = {
          ...linkedProjection,
          content: nextGherkinText,
          metadata: updatedMetadata
        };

        await this.repository.saveStoryRevision?.({
          id: `SREV-${story.id}-v${story.version ?? 1}-${randomUUID().slice(0, 8)}`,
          storyId: story.id,
          version: story.version ?? 1,
          normativeContentHash: story.normativeContentHash,
          snapshot: story,
          editedBy: input.editedBy,
          editRationale: input.editRationale ?? 'Updated story specification',
          createdAt: editTimestamp,
          scope: effectiveScope
        });

        await this.repository.updateStoryAndProjection(
          { ...updatedStory, version: story.version },
          updatedProjection,
          {
            expectedStoryVersion: story.version,
            expectedProjectionVersion: linkedProjection.version
          }
        );

        await invalidateApprovedCandidatesForStoryEdit({
          storyId: story.id,
          scope: effectiveScope,
          staleReason: `Story '${story.id}' was edited (v${story.version ?? 1} -> v${nextVersion})`,
          now: editTimestamp,
          epicCompilationRepo: this.epicCompilationRepo
        });

        return updatedStory;
      },
      effectiveScope
    );
  }
}
