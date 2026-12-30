import { describe, expect, it, vi } from 'vitest';
import {
  createRequirementRevisionId,
  createRequirementsBaselineId,
  createStoryId,
  type Instant
} from '@solutions-studio/domain';
import { EvaluateStoryReadinessUseCase } from '../../src/application/use-cases/EvaluateStoryReadinessUseCase.js';
import type {
  IRequirementsRepository,
  ProjectionRecord,
  StoryRecord
} from '../../src/application/ports/persistence/IRequirementsRepository.js';
import type { ISqlValidatorGateway } from '../../src/application/ports/validation/ISqlValidatorGateway.js';
import type { IOpenApiValidatorGateway } from '../../src/application/ports/validation/IOpenApiValidatorGateway.js';
import { PGliteSqlValidatorAdapter } from '../../src/infrastructure/validation/PGliteSqlValidatorAdapter.js';

const NOW = '2026-12-30T12:00:00.000Z' as Instant;

function makeStoryRecord(id: string, baselineId: string): StoryRecord {
  return {
    id: createStoryId(id),
    baselineId: createRequirementsBaselineId(baselineId),
    projectionId: `PROJ-${id}`,
    title: `Story ${id}`,
    narrative: { role: 'founder', feature: 'cached readiness', benefit: 'exports are fast' },
    gherkinText: `Feature: ${id}\n  Scenario: Happy path\n    Given ready\n    When invoked\n    Then succeeds\n`,
    scenarios: [
      {
        title: 'Happy path',
        steps: [
          { keyword: 'Given', text: 'ready' },
          { keyword: 'When', text: 'invoked' },
          { keyword: 'Then', text: 'succeeds' }
        ],
        requirementRevisionIds: [createRequirementRevisionId('REQ-1-R1')],
        policyConstraintRevisionIds: []
      }
    ],
    acceptanceCriteria: ['Succeeds cleanly'],
    requirementRevisionIds: [createRequirementRevisionId('REQ-1-R1')],
    policyConstraintRevisionIds: [],
    dependencies: [],
    metadata: {} as StoryRecord['metadata'],
    createdAt: NOW
  };
}

describe('EvaluateStoryReadinessUseCase baseline caching & PGliteSqlValidatorAdapter memoization', () => {
  it('validates SQL/OpenAPI projections and loads baseline-shared inputs once across all stories in executeForBaseline', async () => {
    const baselineId = 'BASELINE-1';
    const stories = [
      makeStoryRecord('STORY-1', baselineId),
      makeStoryRecord('STORY-2', baselineId),
      makeStoryRecord('STORY-3', baselineId)
    ];

    const sqlProjection: ProjectionRecord = {
      id: 'PROJ-SQL-1',
      baselineId: createRequirementsBaselineId(baselineId),
      requirementRevisionIds: [createRequirementRevisionId('REQ-1-R1')],
      artifactType: 'sql-schema',
      content: 'CREATE TABLE tasks (id TEXT PRIMARY KEY);',
      metadata: {} as ProjectionRecord['metadata'],
      createdAt: NOW
    };
    const oasProjection: ProjectionRecord = {
      id: 'PROJ-OAS-1',
      baselineId: createRequirementsBaselineId(baselineId),
      requirementRevisionIds: [createRequirementRevisionId('REQ-1-R1')],
      artifactType: 'openapi',
      content: 'openapi: 3.0.3\ninfo:\n  title: Test\n  version: 1.0.0\npaths: {}\n',
      metadata: {} as ProjectionRecord['metadata'],
      createdAt: NOW
    };

    const getRequirementsBaseline = vi.fn(async () => ({
      id: createRequirementsBaselineId(baselineId),
      version: 1,
      requirementRevisions: [createRequirementRevisionId('REQ-1-R1')],
      policyConstraintRevisions: [],
      createdAt: NOW,
      createdBy: 'founder-1' as never
    }));
    const getRequirementRevision = vi.fn(async () => undefined);
    const listCandidateFindings = vi.fn(async () => []);
    const listEngineeringDecisions = vi.fn(async () => []);
    const listProjectionRecords = vi.fn(async () => [sqlProjection, oasProjection]);
    const listStories = vi.fn(async () => stories);
    const getStory = vi.fn(async () => {
      throw new Error('executeForBaseline should not re-fetch stories individually');
    });

    const repo = {
      getRequirementsBaseline,
      getRequirementRevision,
      listCandidateFindings,
      listEngineeringDecisions,
      listProjectionRecords,
      listStories,
      getStory
    } as unknown as IRequirementsRepository;

    const sqlValidator: ISqlValidatorGateway = {
      validate: vi.fn(async () => ({ isValid: true }))
    };
    const openApiValidator: IOpenApiValidatorGateway = {
      validate: vi.fn(async () => ({ isValid: true }))
    };

    const useCase = new EvaluateStoryReadinessUseCase(repo, sqlValidator, openApiValidator);
    const reports = await useCase.executeForBaseline(baselineId);

    expect(reports).toHaveLength(3);
    expect(sqlValidator.validate).toHaveBeenCalledTimes(1);
    expect(openApiValidator.validate).toHaveBeenCalledTimes(1);
    expect(getRequirementsBaseline).toHaveBeenCalledTimes(1);
    expect(getRequirementRevision).toHaveBeenCalledTimes(1);
    expect(listCandidateFindings).toHaveBeenCalledTimes(1);
    expect(listEngineeringDecisions).toHaveBeenCalledTimes(1);
    expect(listProjectionRecords).toHaveBeenCalledTimes(1);
    expect(listStories).toHaveBeenCalledTimes(1);
    expect(getStory).not.toHaveBeenCalled();
  });

  it('memoizes and coalesces repeated PGliteSqlValidatorAdapter validations for identical SQL DDL', async () => {
    const adapter = new PGliteSqlValidatorAdapter();
    const sql = 'CREATE TABLE memo_test (id INT PRIMARY KEY, label TEXT NOT NULL);';

    const [r1, r2] = await Promise.all([adapter.validate(sql), adapter.validate(sql)]);
    expect(r1.isValid).toBe(true);
    expect(r2.isValid).toBe(true);

    const t0 = Date.now();
    const r3 = await adapter.validate(`  ${sql}  `);
    const elapsedMs = Date.now() - t0;
    expect(r3.isValid).toBe(true);
    expect(elapsedMs).toBeLessThan(50);

    const invalid = await adapter.validate('CREATE TABLE broken (id INT PRIMARY');
    expect(invalid.isValid).toBe(false);
    const t1 = Date.now();
    const invalidCached = await adapter.validate('CREATE TABLE broken (id INT PRIMARY');
    expect(invalidCached.isValid).toBe(false);
    expect(Date.now() - t1).toBeLessThan(50);
  });
});
