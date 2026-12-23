import { createHash, randomUUID } from 'node:crypto';
import {
  now,
  createStoryId,
  computeStoryNormativeHash,
  validateStoryDependencies,
  MissingStoryDependencyNodeError,
  StorySelfDependencyError,
  StoryDependencyCycleError,
  NonExecutableStoryDependencyError,
  MissingStoryDependencyRationaleError,
  StoryInvariantViolationError,
  type ActorId,
  type InitiativeScope,
  type Story,
  type StoryPrerequisiteLink,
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
import { OptimisticConcurrencyConflictError } from './ReconciliationErrors.js';
import { UnknownStoryError, StoryProvenanceValidationError } from './StoryProjectionErrors.js';
import { mapStoryRecordToDomainStory } from './BuildStoryDependencyGraphUseCase.js';
import {
  resolveStoryScopeValidationContext,
  invalidateApprovedCandidatesForStoryEdit
} from './resolveStoryScopeValidationContext.js';

export interface UpdateStoryDependenciesInput {
  readonly storyId: string;
  readonly dependencies: readonly string[];
  readonly prerequisiteLinks?: readonly StoryPrerequisiteLink[];
  readonly expectedVersion?: number;
  readonly editedBy?: ActorId;
  readonly editRationale?: string;
  readonly scope?: InitiativeScope;
}

export function synchronizeGherkinDependencies(
  gherkinText: string,
  dependencies: readonly string[]
): string {
  const lines = gherkinText.split(/\r?\n/);
  const depTagLine = dependencies.length > 0 ? `# @depends-on: ${dependencies.join(', ')}` : null;

  let replaced = false;
  const newLines: string[] = [];

  for (const line of lines) {
    if (/^#\s*@(depends-on|dependencies)(?::)?/i.test(line.trim())) {
      if (depTagLine !== null && !replaced) {
        newLines.push(depTagLine);
        replaced = true;
      }
      // If depTagLine is null (dependencies emptied), line is omitted
    } else {
      newLines.push(line);
    }
  }

  if (depTagLine !== null && !replaced) {
    // Insert after # @requirements or other header comments, or before Feature:
    let insertIdx = -1;
    for (let i = 0; i < newLines.length; i++) {
      const l = newLines[i].trim();
      if (/^#\s*@(requirements|req|policy-constraints|baseline)(?::)?/i.test(l)) {
        insertIdx = i + 1;
      } else if (/^Feature:/i.test(l) && insertIdx === -1) {
        insertIdx = i;
        break;
      }
    }

    if (insertIdx !== -1) {
      newLines.splice(insertIdx, 0, depTagLine);
    } else {
      newLines.unshift(depTagLine);
    }
  }

  return newLines.join('\n');
}

export class UpdateStoryDependenciesUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly epicCompilationRepo?: IEpicCompilationRepository,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async execute(input: UpdateStoryDependenciesInput): Promise<StoryRecord> {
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

        const baselineStories = await this.repository.listStories(story.baselineId, effectiveScope);
        const baselineStoryMap = new Map(baselineStories.map((s) => [s.id as string, s]));

        // Validate linked projection existence and provenance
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

        if (linkedProjection.baselineId !== story.baselineId) {
          throw new StoryProvenanceValidationError(
            `Cross-baseline projection mismatch: projection '${linkedProjection.id}' belongs to baseline '${linkedProjection.baselineId}', expected '${story.baselineId}'`,
            story.baselineId
          );
        }

        if (linkedProjection.artifactType !== 'stories') {
          throw new StoryProvenanceValidationError(
            `Invalid projection artifact type: projection '${linkedProjection.id}' has type '${linkedProjection.artifactType}', expected 'stories'`,
            story.baselineId
          );
        }

        // Validate no ambiguous sharing of projection across distinct stories
        const sharingStories = baselineStories.filter(
          (s) => s.id !== story.id && s.projectionId === story.projectionId
        );
        if (sharingStories.length > 0) {
          throw new StoryProvenanceValidationError(
            `Ambiguously shared projection '${story.projectionId}': shared by stories '${story.id}' and '${sharingStories.map((s) => s.id).join(', ')}'`,
            story.baselineId
          );
        }

        // Deduplicate and sort requested dependencies
        const sortedDeps = Array.from(new Set(input.dependencies)).sort((a, b) =>
          a.localeCompare(b)
        );

        const scopeContext = await resolveStoryScopeValidationContext({
          baselineId: story.baselineId,
          scope: effectiveScope,
          epicCompilationRepo: this.epicCompilationRepo,
          architecturePolicyRepo: this.architecturePolicyRepo
        });
        const nonExecutableSet = new Set(scopeContext.nonExecutableDependencyIds);

        // Validate self-dependencies
        if (sortedDeps.includes(story.id)) {
          throw new StorySelfDependencyError(story.id);
        }

        // Validate non-executable dependencies (parent trackers, operator seed tasks) and existence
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

        // Synchronize or validate prerequisiteLinks when richSpecification is present
        let updatedRichSpecification: StoryRichSpecification | undefined = story.richSpecification;
        if (story.richSpecification) {
          if (input.prerequisiteLinks !== undefined) {
            const linkIds = new Set<string>();
            for (const link of input.prerequisiteLinks) {
              if (!link.rationale || link.rationale.trim().length === 0) {
                throw new MissingStoryDependencyRationaleError(story.id, link.storyId);
              }
              if (linkIds.has(link.storyId)) {
                throw new StoryInvariantViolationError(
                  `Duplicate prerequisiteLink for '${link.storyId}' on story '${story.id}'`
                );
              }
              linkIds.add(link.storyId);
            }
            const depsSet = new Set(sortedDeps);
            if (linkIds.size !== depsSet.size || [...depsSet].some((d) => !linkIds.has(d))) {
              throw new StoryInvariantViolationError(
                `Story '${story.id}' dependencies must exactly match prerequisiteLinks storyIds`
              );
            }
            updatedRichSpecification = Object.freeze({
              ...story.richSpecification,
              prerequisiteLinks: Object.freeze(
                [...input.prerequisiteLinks].sort((a, b) => a.storyId.localeCompare(b.storyId))
              )
            });
          } else {
            const existingByStoryId = new Map(
              story.richSpecification.prerequisiteLinks.map((l) => [l.storyId as string, l])
            );
            const nextLinks: StoryPrerequisiteLink[] = [];
            for (const dep of sortedDeps) {
              const existingLink = existingByStoryId.get(dep);
              if (!existingLink || !existingLink.rationale.trim()) {
                throw new MissingStoryDependencyRationaleError(story.id, dep);
              }
              nextLinks.push(existingLink);
            }
            updatedRichSpecification = Object.freeze({
              ...story.richSpecification,
              prerequisiteLinks: Object.freeze(nextLinks)
            });
          }
        }

        // Construct candidate stories to validate cycle freedom
        const candidateStories: Story[] = baselineStories.map((s) => {
          if (s.id === story.id) {
            const candidateRecord: StoryRecord = {
              ...s,
              dependencies:
                sortedDeps.length > 0
                  ? Object.freeze(sortedDeps.map((d) => createStoryId(d)))
                  : undefined,
              ...(updatedRichSpecification ? { richSpecification: updatedRichSpecification } : {})
            };
            return mapStoryRecordToDomainStory(candidateRecord);
          }
          return mapStoryRecordToDomainStory(s);
        });

        const validation = validateStoryDependencies(candidateStories, {
          excludedOperatorSeedTaskIds: scopeContext.excludedOperatorSeedTaskIds,
          nonExecutableDependencyIds: scopeContext.nonExecutableDependencyIds
        });
        if (validation.cycles.length > 0) {
          throw new StoryDependencyCycleError(validation.cycles[0]);
        }

        // Synchronize Gherkin text and recalculate contentHash + normativeContentHash
        const updatedGherkinText = synchronizeGherkinDependencies(story.gherkinText, sortedDeps);
        const editTimestamp = now();
        const newContentHash = createHash('sha256').update(updatedGherkinText).digest('hex');

        const updatedMetadata: ProjectionMetadataDto = {
          ...story.metadata,
          measuredVerification: {
            ...story.metadata.measuredVerification,
            contentHash: newContentHash,
            verifiedAt: editTimestamp
          }
        };

        const preNormativeStoryRecord: StoryRecord = {
          ...story,
          dependencies: Object.freeze(sortedDeps.map((d) => createStoryId(d))),
          gherkinText: updatedGherkinText,
          metadata: updatedMetadata,
          ...(updatedRichSpecification ? { richSpecification: updatedRichSpecification } : {})
        };
        const domainCandidate = mapStoryRecordToDomainStory(preNormativeStoryRecord);
        const newNormativeContentHash = computeStoryNormativeHash(domainCandidate);
        const nextVersion = (story.version ?? 1) + 1;

        const updatedStory: StoryRecord = {
          ...preNormativeStoryRecord,
          normativeContentHash: newNormativeContentHash,
          version: nextVersion
        };

        const updatedProjection: ProjectionRecord = {
          ...linkedProjection,
          content: updatedGherkinText,
          metadata: updatedMetadata
        };

        // Preserve immutable snapshot of previous version before updating
        await this.repository.saveStoryRevision?.({
          id: `SREV-${story.id}-v${story.version ?? 1}-${randomUUID().slice(0, 8)}`,
          storyId: story.id,
          version: story.version ?? 1,
          normativeContentHash: story.normativeContentHash,
          snapshot: story,
          editedBy: input.editedBy,
          editRationale: input.editRationale ?? 'Updated story dependencies',
          createdAt: editTimestamp,
          scope: effectiveScope
        });

        // Atomic paired persistence under baseline lock with rollback safety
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
          staleReason: `Story '${story.id}' dependencies were updated (v${story.version ?? 1} -> v${nextVersion})`,
          now: editTimestamp,
          epicCompilationRepo: this.epicCompilationRepo
        });

        return updatedStory;
      },
      effectiveScope
    );
  }
}
