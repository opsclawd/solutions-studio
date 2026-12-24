import { describe, it, expect, beforeEach } from 'vitest';
import {
  createRequirementsBaselineId,
  createStoryId,
  createRequirementRevisionId,
  createProductId,
  createInitiativeId,
  createInitiativeScope,
  createEpicCompilationCandidateId,
  createEpicStorySetRevisionId,
  now,
  MissingStoryDependencyRationaleError,
  NonExecutableStoryDependencyError,
  type StoryRichSpecification,
  type EpicCompilationCandidate,
  type EpicStorySetRevision
} from '@solutions-studio/domain';
import type { ProjectionMetadataDto } from '@solutions-studio/contracts';
import { UpdateStoryUseCase } from '../../src/application/use-cases/UpdateStoryUseCase.js';
import { UpdateStoryDependenciesUseCase } from '../../src/application/use-cases/UpdateStoryDependenciesUseCase.js';
import { OptimisticConcurrencyConflictError } from '../../src/application/use-cases/ReconciliationErrors.js';
import type {
  IRequirementsRepository,
  StoryRecord,
  ProjectionRecord,
  StoryRevisionRecord
} from '../../src/application/ports/persistence/IRequirementsRepository.js';
import type { IEpicCompilationRepository } from '../../src/application/ports/persistence/IEpicCompilationRepository.js';
import { GherkinValidatorAdapter } from '../../src/infrastructure/validation/GherkinValidatorAdapter.js';

describe('UpdateStoryUseCase & UpdateStoryDependenciesUseCase (#144)', () => {
  const productId = createProductId('PROD-144');
  const initiativeId = createInitiativeId('INIT-144');
  const scope = createInitiativeScope(productId, initiativeId);
  const baselineId = createRequirementsBaselineId('BASE-144');
  const req1 = createRequirementRevisionId('REQ-144-01-R1');

  const validRichSpec: StoryRichSpecification = {
    objective: 'Deliver deterministic story validation and versioning.',
    inScope: ['Story update validation'],
    outOfScope: ['Cross-repo publishing'],
    businessRules: [
      {
        ruleId: 'BR-1',
        normativeText: 'Story edits must increment version and record immutable revision snapshot.',
        sourceRefIds: [req1],
        authorityKind: 'requirement-revision'
      }
    ],
    nfrs: [],
    sharedContractInputsOutputs: [],
    behavioralAc: [
      {
        acId: 'AC-1',
        statement: 'Updating story returns incremented version and updated normativeContentHash.',
        verificationMethod: 'Unit assertion on returned StoryRecord',
        requirementRevisionIds: [req1]
      }
    ],
    negativeCases: [
      {
        caseId: 'NEG-1',
        category: 'concurrency',
        trigger: 'Stale expectedVersion supplied on edit',
        expectedOutcome: 'Throws OptimisticConcurrencyConflictError without mutating state',
        requirementRevisionIds: [req1]
      }
    ],
    prerequisiteLinks: []
  };

  let stories: Map<string, StoryRecord>;
  let projections: Map<string, ProjectionRecord>;
  let revisions: StoryRevisionRecord[];
  let invalidatedCandidates: { candidateId: string; staleReason: string }[];
  let mockRepo: Partial<IRequirementsRepository>;
  let mockEpicRepo: Partial<IEpicCompilationRepository>;
  let updateStoryUseCase: UpdateStoryUseCase;
  let updateDepsUseCase: UpdateStoryDependenciesUseCase;

  beforeEach(() => {
    stories = new Map();
    projections = new Map();
    revisions = [];
    invalidatedCandidates = [];

    const metadata: ProjectionMetadataDto = {
      baselineId: baselineId as string,
      requirementRevisionIds: [req1 as string],
      artifactType: 'stories',
      declaredProvenance: {
        baselineId: baselineId as string,
        requirementRevisionIds: [req1 as string]
      },
      configuredExecution: { provider: 'fake', artifactType: 'stories' },
      measuredVerification: {
        attemptCount: 1,
        repairsNeeded: 0,
        contentHash: 'hash-init',
        verifiedAt: now()
      }
    };

    const gherkin1 =
      '# @requirements REQ-144-01-R1\nFeature: Story 1\n  Scenario: S1\n    Given initial state\n    When action runs\n    Then system persists version 1';
    const gherkin2 =
      '# @requirements REQ-144-01-R1\nFeature: Story 2\n  Scenario: S2\n    Given initial state\n    When action runs\n    Then system persists story 2';

    stories.set('STORY-1', {
      id: createStoryId('STORY-1'),
      baselineId,
      projectionId: 'PROJ-1',
      title: 'Story 1',
      narrative: { role: 'user', feature: 'feature 1', benefit: 'benefit 1' },
      requirementRevisionIds: [req1],
      policyConstraintRevisionIds: [],
      scenarios: [
        {
          title: 'S1',
          requirementRevisionIds: [req1],
          steps: [
            { keyword: 'Given', text: 'initial state' },
            { keyword: 'When', text: 'action runs' },
            { keyword: 'Then', text: 'system persists version 1' }
          ]
        }
      ],
      acceptanceCriteria: ['System persists version 1'],
      gherkinText: gherkin1,
      metadata,
      richSpecification: validRichSpec,
      normativeContentHash: 'a'.repeat(64),
      version: 1,
      createdAt: now(),
      scope
    });

    stories.set('STORY-2', {
      id: createStoryId('STORY-2'),
      baselineId,
      projectionId: 'PROJ-2',
      title: 'Story 2',
      narrative: { role: 'user', feature: 'feature 2', benefit: 'benefit 2' },
      requirementRevisionIds: [req1],
      policyConstraintRevisionIds: [],
      scenarios: [
        {
          title: 'S2',
          requirementRevisionIds: [req1],
          steps: [
            { keyword: 'Given', text: 'initial state' },
            { keyword: 'When', text: 'action runs' },
            { keyword: 'Then', text: 'system persists story 2' }
          ]
        }
      ],
      acceptanceCriteria: ['System persists story 2'],
      gherkinText: gherkin2,
      metadata,
      version: 1,
      createdAt: now(),
      scope
    });

    projections.set('PROJ-1', {
      id: 'PROJ-1',
      baselineId,
      requirementRevisionIds: [req1],
      artifactType: 'stories',
      content: gherkin1,
      metadata,
      version: 1,
      createdAt: now(),
      scope
    });

    projections.set('PROJ-2', {
      id: 'PROJ-2',
      baselineId,
      requirementRevisionIds: [req1],
      artifactType: 'stories',
      content: gherkin2,
      metadata,
      version: 1,
      createdAt: now(),
      scope
    });

    mockRepo = {
      getStory: async (id) => stories.get(id as string),
      listStories: async () => Array.from(stories.values()),
      getProjectionRecord: async (id) => projections.get(id),
      withBaselineLock: async (_b, action) => action(),
      saveStoryRevision: async (rev) => {
        revisions.push(rev);
      },
      listStoryRevisions: async (id) => revisions.filter((r) => r.storyId === id),
      updateStoryAndProjection: async (story, proj, opts) => {
        const current = stories.get(story.id as string);
        if (
          opts?.expectedStoryVersion !== undefined &&
          current?.version !== opts.expectedStoryVersion
        ) {
          throw new OptimisticConcurrencyConflictError('stale version');
        }
        stories.set(story.id as string, {
          ...story,
          version: (current?.version ?? 1) + 1
        });
        projections.set(proj.id, {
          ...proj,
          version: (projections.get(proj.id)?.version ?? 1) + 1
        });
      }
    };

    const candidateId = createEpicCompilationCandidateId('CAND-144');
    mockEpicRepo = {
      listCandidates: async () => [
        {
          id: candidateId,
          productId,
          initiativeId,
          version: 1,
          approvalStatus: 'approved',
          inputManifest: { approvedBaselineId: baselineId, target: { mode: 'greenfield' } }
        } as unknown as EpicCompilationCandidate
      ],
      getLatestArchitectureFoundationRevision: async () =>
        ({
          bootstrapSpecification: {
            checklistItems: [{ stepId: 'SEED-01' }]
          }
        }) as unknown as Awaited<
          ReturnType<IEpicCompilationRepository['getLatestArchitectureFoundationRevision']>
        >,
      getLatestVisualIntentContractRevision: async () => undefined,
      getLatestStorySetRevision: async () =>
        ({
          id: createEpicStorySetRevisionId('ESS-1'),
          promotedStoryIds: [createStoryId('STORY-1')],
          stagedStories: []
        }) as unknown as EpicStorySetRevision,
      invalidateCandidateApproval: async (input) => {
        invalidatedCandidates.push({
          candidateId: input.candidateId,
          staleReason: input.staleReason
        });
        return undefined;
      }
    };

    updateStoryUseCase = new UpdateStoryUseCase(
      mockRepo as IRequirementsRepository,
      new GherkinValidatorAdapter(),
      mockEpicRepo as IEpicCompilationRepository
    );
    updateDepsUseCase = new UpdateStoryDependenciesUseCase(
      mockRepo as IRequirementsRepository,
      mockEpicRepo as IEpicCompilationRepository
    );
  });

  it('increments story version, saves immutable revision snapshot, updates normativeContentHash, and invalidates approved candidate', async () => {
    const updated = await updateStoryUseCase.execute({
      storyId: 'STORY-1',
      richSpecification: {
        ...validRichSpec,
        objective: 'Updated objective for deterministic story validation and versioning.'
      },
      expectedVersion: 1,
      editRationale: 'Clarified objective',
      scope
    });

    expect(updated.version).toBe(2);
    expect(updated.normativeContentHash).toBeDefined();
    expect(updated.normativeContentHash).not.toBe('a'.repeat(64));
    expect(revisions).toHaveLength(1);
    expect(revisions[0]!.version).toBe(1);
    expect(revisions[0]!.editRationale).toBe('Clarified objective');
    expect(invalidatedCandidates).toHaveLength(1);
    expect(invalidatedCandidates[0]!.candidateId).toBe('CAND-144');
  });

  it('rejects stale expectedVersion with OptimisticConcurrencyConflictError', async () => {
    await expect(
      updateStoryUseCase.execute({
        storyId: 'STORY-1',
        title: 'Should fail',
        expectedVersion: 99,
        scope
      })
    ).rejects.toThrow(OptimisticConcurrencyConflictError);
  });

  it('fails closed when adding a dependency without rationale on a rich story, and succeeds when prerequisiteLinks are supplied', async () => {
    await expect(
      updateDepsUseCase.execute({
        storyId: 'STORY-1',
        dependencies: ['STORY-2'],
        scope
      })
    ).rejects.toThrow(MissingStoryDependencyRationaleError);

    const updated = await updateDepsUseCase.execute({
      storyId: 'STORY-1',
      dependencies: ['STORY-2'],
      prerequisiteLinks: [
        {
          storyId: createStoryId('STORY-2'),
          dependencyKind: 'contract-producer',
          rationale: 'STORY-2 produces shared schema required by STORY-1'
        }
      ],
      scope
    });

    expect(updated.version).toBe(2);
    expect(updated.dependencies).toEqual([createStoryId('STORY-2')]);
    expect(updated.richSpecification?.prerequisiteLinks).toHaveLength(1);
    expect(invalidatedCandidates).toHaveLength(1);
  });

  it('rejects parent tracker and operator-only seed tasks as story prerequisites', async () => {
    await expect(
      updateDepsUseCase.execute({
        storyId: 'STORY-1',
        dependencies: ['#114'],
        scope
      })
    ).rejects.toThrow(NonExecutableStoryDependencyError);

    await expect(
      updateDepsUseCase.execute({
        storyId: 'STORY-1',
        dependencies: ['SEED-01'],
        scope
      })
    ).rejects.toThrow(NonExecutableStoryDependencyError);
  });
});
