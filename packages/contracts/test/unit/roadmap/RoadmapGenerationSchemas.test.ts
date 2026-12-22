import { describe, expect, it } from 'vitest';
import {
  JobRoadmapConfigDtoSchema,
  RoadmapGenerationRunDtoSchema,
  RoadmapRevisionDtoSchema,
  StartRoadmapGenerationRequestSchema
} from '../../../src/index.js';

const DIGEST = 'c'.repeat(64);

describe('Roadmap generation contracts', () => {
  it('validates StartRoadmapGenerationRequestSchema and JobRoadmapConfigDtoSchema', () => {
    const req = StartRoadmapGenerationRequestSchema.parse({
      featureIds: ['feat-1'],
      forceRegenerate: true,
      targetWaveCount: 3
    });
    expect(req.forceRegenerate).toBe(true);

    const jobCfg = JobRoadmapConfigDtoSchema.parse({
      operation: 'roadmap-generation',
      forceRegenerate: false,
      targetWaveCount: 2
    });
    expect(jobCfg.operation).toBe('roadmap-generation');
  });

  it('validates RoadmapRevisionDtoSchema and RoadmapGenerationRunDtoSchema', () => {
    const rev = RoadmapRevisionDtoSchema.parse({
      id: 'rrev-1',
      roadmapId: 'roadmap-1',
      productId: 'prod-1',
      revisionNumber: 1,
      revisionOrigin: 'ai-generated',
      authority: 'ai-advisory',
      generationRunId: 'run-1',
      contextManifestId: 'cm-1',
      contextManifestHash: DIGEST,
      inputDigest: DIGEST,
      contentDigest: DIGEST,
      graphDigest: DIGEST,
      pinnedPriorityRevisionMap: { 'feat-1': 'fprev-1' },
      pinnedDependencyEdgeRevisionMap: {},
      pinnedAlignmentRevisionMap: { 'align-1': 'farev-1' },
      epics: [],
      unassignedFeatures: [],
      epicDependencies: [],
      crossRepoFlags: [],
      conflicts: [],
      coverageSummary: {
        totalInputFeatures: 0,
        acceptedFeatureCount: 0,
        deferredFeatureCount: 0,
        assignedAcceptedFeatureCount: 0,
        unassignedAcceptedFeatureCount: 0,
        deferredVisibleCount: 0,
        epicCount: 0,
        executableEpicCount: 0,
        blockedEpicCount: 0,
        crossRepoDependencyCount: 0,
        blockingConflictCount: 0
      },
      createdBy: 'system',
      createdByActorType: 'system',
      createdAt: '2026-01-01T00:00:00.000Z'
    });
    expect(rev.revisionNumber).toBe(1);

    const run = RoadmapGenerationRunDtoSchema.parse({
      id: 'run-1',
      productId: 'prod-1',
      contextManifestId: 'cm-1',
      contextManifestHash: DIGEST,
      pinnedFeatureRevisionMap: { 'feat-1': 'frev-1' },
      pinnedPriorityRevisionMap: {},
      pinnedDependencyEdgeRevisionMap: {},
      pinnedAlignmentRunIds: ['arun-1', 'arun-2'],
      pinnedAlignmentRevisionMap: { 'align-1': 'farev-1' },
      pinnedGoalIds: [],
      pinnedRepositoryIds: ['repo-1'],
      pinnedExistingInitiativeIds: [],
      inputDigest: DIGEST,
      status: 'succeeded',
      summary: 'Done',
      omissionDisclosures: [],
      missingEvidenceDisclosures: [],
      emittedProposalIds: [],
      createdBy: 'founder-1',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    });
    expect(run.pinnedAlignmentRunIds).toEqual(['arun-1', 'arun-2']);
  });
});
