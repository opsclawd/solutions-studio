import { describe, expect, it } from 'vitest';
import {
  applyAiGeneratedRoadmapRevision,
  approveRoadmapRevision,
  createInstant,
  createProductRoadmap,
  createRoadmapConflict,
  createRoadmapEpic,
  createRoadmapGenerationRun,
  createRoadmapRevision,
  createRoadmapUnassignedFeature,
  HumanActorRequiredForApprovalError,
  InvalidRoadmapTargetRepositoryError,
  RoadmapApprovalBlockedError,
  UnsupportedFinancialOrScheduleClaimError
} from '../../../src/index.js';

const DIGEST = 'a'.repeat(64);
const NOW = createInstant('2026-01-01T00:00:00.000Z');

function makeValidEpic(overrides: Partial<Parameters<typeof createRoadmapEpic>[0]> = {}) {
  return createRoadmapEpic({
    id: 'epic-1',
    initiativeId: 'init-1',
    initiativeBinding: 'existing-initiative',
    epicKey: 'core-foundation',
    title: 'Core Foundation',
    outcome: 'Establish shared foundation capabilities.',
    rationale: 'Unblocks downstream feature delivery.',
    epicKind: 'shared-foundation',
    executability: 'executable',
    targetRepositoryId: 'repo-1',
    targetRepositorySlug: 'org/repo-api',
    sequenceOrder: 1,
    releaseWave: 1,
    riskLevel: 'low',
    riskSummary: 'Low technical risk.',
    featureMappings: [
      {
        featureId: 'feat-1',
        featureRevisionId: 'frev-1',
        featureContentDigest: DIGEST,
        roleInEpic: 'foundation',
        rationale: 'Core capability.'
      }
    ],
    ...overrides
  });
}

describe('Roadmap domain model', () => {
  it('enforces conditional invariants on executability and targetRepositoryId', () => {
    expect(() =>
      makeValidEpic({
        executability: 'executable',
        targetRepositoryId: undefined,
        targetRepositorySlug: undefined
      })
    ).toThrow(InvalidRoadmapTargetRepositoryError);

    expect(() =>
      makeValidEpic({
        executability: 'blocked-missing-repo',
        targetRepositoryId: 'repo-1',
        targetRepositorySlug: 'org/repo-api'
      })
    ).toThrow(InvalidRoadmapTargetRepositoryError);
  });

  it('rejects fabricated ROI, currency, or calendar dates in epic fields', () => {
    expect(() =>
      makeValidEpic({
        outcome: 'Delivers $50k ARR by Q2 2026.'
      })
    ).toThrow(UnsupportedFinancialOrScheduleClaimError);
  });

  it('appends immutable founder-approved revision without mutating R1 and preserves approvedRevisionId on regeneration', () => {
    const epic1 = makeValidEpic();
    const r1 = createRoadmapRevision({
      id: 'rrev-1',
      roadmapId: 'roadmap-1',
      productId: 'prod-1',
      revisionNumber: 1,
      revisionOrigin: 'ai-generated',
      authority: 'ai-advisory',
      generationRunId: 'run-1',
      inputDigest: DIGEST,
      graphDigest: DIGEST,
      pinnedPriorityRevisionMap: { 'feat-1': 'fprev-1' as never },
      pinnedDependencyEdgeRevisionMap: {},
      pinnedAlignmentRevisionMap: {
        'align-repo-1': 'farev-1' as never,
        'align-repo-2': 'farev-2' as never
      },
      epics: [epic1],
      unassignedFeatures: [
        createRoadmapUnassignedFeature({
          featureId: 'feat-2',
          featureRevisionId: 'frev-2',
          featureContentDigest: DIGEST,
          reasonKind: 'deferred-by-priority',
          rationale: 'Deferred by priority.'
        })
      ],
      epicDependencies: [],
      crossRepoFlags: [],
      conflicts: [],
      coverageSummary: {
        totalInputFeatures: 2,
        acceptedFeatureCount: 1,
        deferredFeatureCount: 1,
        assignedAcceptedFeatureCount: 1,
        unassignedAcceptedFeatureCount: 0,
        deferredVisibleCount: 1,
        epicCount: 1,
        executableEpicCount: 1,
        blockedEpicCount: 0,
        crossRepoDependencyCount: 0,
        blockingConflictCount: 0
      },
      createdBy: 'system',
      createdByActorType: 'system',
      createdAt: NOW
    });

    const roadmap0 = createProductRoadmap({
      id: 'roadmap-1',
      productId: 'prod-1',
      initialRevision: r1
    });
    expect(roadmap0.authority).toBe('ai-advisory');
    expect(roadmap0.approvedRevisionId).toBeUndefined();

    // Non-human actor cannot approve
    expect(() =>
      approveRoadmapRevision(roadmap0, r1, {
        approvedRevisionId: 'rrev-2',
        approvedBy: 'bot',
        actorType: 'system',
        approvedAt: NOW
      })
    ).toThrow(HumanActorRequiredForApprovalError);

    // Human approval appends R2 without mutating R1
    const { roadmap: roadmap1, approvedRevision: r2 } = approveRoadmapRevision(roadmap0, r1, {
      approvedRevisionId: 'rrev-2',
      approvedBy: 'founder-1',
      approvedByName: 'Founder',
      actorType: 'human',
      approvedAt: NOW
    });
    expect(r1.authority).toBe('ai-advisory');
    expect(r2.revisionNumber).toBe(2);
    expect(r2.supersedesRevisionId).toBe(r1.id);
    expect(r2.authority).toBe('founder-approved');
    expect(r2.pinnedAlignmentRevisionMap).toEqual({
      'align-repo-1': 'farev-1',
      'align-repo-2': 'farev-2'
    });
    expect(roadmap1.approvedRevisionId).toBe(r2.id);
    expect(roadmap1.activeRevisionId).toBe(r2.id);
    expect(roadmap1.pendingRevisionId).toBeUndefined();

    // Regenerating R3 sets pendingRevisionId without mutating approvedRevisionId
    const r3 = createRoadmapRevision({
      ...r1,
      id: 'rrev-3',
      revisionNumber: 3,
      supersedesRevisionId: r2.id,
      revisionOrigin: 'ai-generated',
      authority: 'ai-advisory',
      createdBy: 'system',
      createdByActorType: 'system',
      createdAt: NOW
    });
    const roadmap2 = applyAiGeneratedRoadmapRevision(roadmap1, r3);
    expect(roadmap2.approvedRevisionId).toBe(r2.id);
    expect(roadmap2.activeRevisionId).toBe(r2.id);
    expect(roadmap2.pendingRevisionId).toBe(r3.id);
    expect(roadmap2.latestAiRevisionId).toBe(r3.id);
  });

  it('blocks approval when blocking conflicts or non-executable epics exist', () => {
    const blockedEpic = makeValidEpic({
      executability: 'blocked-missing-repo',
      targetRepositoryId: undefined,
      targetRepositorySlug: undefined
    });
    const conflict = createRoadmapConflict({
      id: 'conf-1',
      kind: 'missing-target-repository',
      severity: 'blocking',
      message: 'Missing target repository',
      affectedEpicIds: [blockedEpic.id],
      remediationOptions: ['Select target repository']
    });
    const r1 = createRoadmapRevision({
      id: 'rrev-1',
      roadmapId: 'roadmap-1',
      productId: 'prod-1',
      revisionNumber: 1,
      revisionOrigin: 'ai-generated',
      authority: 'ai-advisory',
      inputDigest: DIGEST,
      graphDigest: DIGEST,
      pinnedPriorityRevisionMap: {},
      pinnedDependencyEdgeRevisionMap: {},
      epics: [blockedEpic],
      unassignedFeatures: [],
      epicDependencies: [],
      crossRepoFlags: [],
      conflicts: [conflict],
      coverageSummary: {
        totalInputFeatures: 1,
        acceptedFeatureCount: 1,
        deferredFeatureCount: 0,
        assignedAcceptedFeatureCount: 1,
        unassignedAcceptedFeatureCount: 0,
        deferredVisibleCount: 0,
        epicCount: 1,
        executableEpicCount: 0,
        blockedEpicCount: 1,
        crossRepoDependencyCount: 0,
        blockingConflictCount: 1
      },
      createdBy: 'system',
      createdByActorType: 'system',
      createdAt: NOW
    });
    const roadmap = createProductRoadmap({
      id: 'roadmap-1',
      productId: 'prod-1',
      initialRevision: r1
    });
    expect(() =>
      approveRoadmapRevision(roadmap, r1, {
        approvedRevisionId: 'rrev-2',
        approvedBy: 'founder-1',
        actorType: 'human',
        approvedAt: NOW
      })
    ).toThrow(RoadmapApprovalBlockedError);
  });

  it('sorts and deduplicates pinnedAlignmentRunIds on RoadmapGenerationRun', () => {
    const run = createRoadmapGenerationRun({
      id: 'run-1',
      productId: 'prod-1',
      contextManifestId: 'cm-1',
      contextManifestHash: DIGEST,
      pinnedFeatureRevisionMap: {},
      pinnedPriorityRevisionMap: {},
      pinnedDependencyEdgeRevisionMap: {},
      pinnedAlignmentRunIds: ['arun-2', 'arun-1', 'arun-2'],
      inputDigest: DIGEST,
      status: 'running',
      summary: 'Running',
      createdBy: 'founder-1',
      createdAt: NOW
    });
    expect(run.pinnedAlignmentRunIds).toEqual(['arun-1', 'arun-2']);
  });
});
