import { describe, expect, it } from 'vitest';
import {
  createInstant,
  createProductId,
  createProductRoadmap,
  createRegisteredRepository,
  createRoadmapEpic,
  createRoadmapEpicDependency,
  createRoadmapRevision,
  DroppedAcceptedFeaturesError,
  editRoadmapRevision,
  evaluateRoadmapStaleness,
  HumanActorRequiredForApprovalError,
  RoadmapDependencyCycleError,
  RoadmapSequenceInversionError,
  type FeatureDependencyEdge
} from '../../../src/index.js';

const DIGEST = 'a'.repeat(64);
const DIGEST_2 = 'b'.repeat(64);
const NOW = createInstant('2026-01-01T00:00:00.000Z');
const PROD_1 = createProductId('prod-1');

const REPO_API = createRegisteredRepository({
  id: 'repo-1',
  productId: PROD_1,
  provider: 'github',
  repositorySlug: 'org/api',
  registeredBy: 'founder-1',
  registeredAt: NOW
});

function makeBaseRoadmap() {
  const epic1 = createRoadmapEpic({
    id: 'epic-1',
    initiativeId: 'init-1',
    initiativeBinding: 'proposed-new-initiative',
    epicKey: 'core-api',
    title: 'Core API',
    outcome: 'Deliver core API endpoints.',
    rationale: 'Foundation.',
    epicKind: 'shared-foundation',
    executability: 'executable',
    targetRepositoryId: REPO_API.id,
    targetRepositorySlug: REPO_API.repositorySlug,
    sequenceOrder: 1,
    releaseWave: 1,
    riskLevel: 'low',
    riskSummary: 'Low risk.',
    featureMappings: [
      {
        featureId: 'feat-1',
        featureRevisionId: 'frev-1',
        featureContentDigest: DIGEST,
        roleInEpic: 'foundation',
        rationale: 'Primary.'
      }
    ]
  });

  const epic2 = createRoadmapEpic({
    id: 'epic-2',
    initiativeId: 'init-2',
    initiativeBinding: 'proposed-new-initiative',
    epicKey: 'billing',
    title: 'Billing',
    outcome: 'Deliver billing.',
    rationale: 'Follow-up.',
    epicKind: 'feature-delivery',
    executability: 'executable',
    targetRepositoryId: REPO_API.id,
    targetRepositorySlug: REPO_API.repositorySlug,
    sequenceOrder: 2,
    releaseWave: 1,
    riskLevel: 'medium',
    riskSummary: 'Moderate risk.',
    featureMappings: [
      {
        featureId: 'feat-2',
        featureRevisionId: 'frev-2',
        featureContentDigest: DIGEST,
        roleInEpic: 'primary',
        rationale: 'Primary.'
      }
    ]
  });

  const rev1 = createRoadmapRevision({
    id: 'rrev-1',
    roadmapId: 'roadmap-1',
    productId: PROD_1,
    revisionNumber: 1,
    revisionOrigin: 'ai-generated',
    authority: 'ai-advisory',
    inputDigest: DIGEST,
    graphDigest: DIGEST,
    pinnedPriorityRevisionMap: {
      'feat-1': 'fprev-1' as never,
      'feat-2': 'fprev-2' as never
    },
    pinnedDependencyEdgeRevisionMap: {},
    epics: [epic1, epic2],
    unassignedFeatures: [],
    epicDependencies: [],
    crossRepoFlags: [],
    conflicts: [],
    coverageSummary: {
      totalInputFeatures: 2,
      acceptedFeatureCount: 2,
      deferredFeatureCount: 0,
      assignedAcceptedFeatureCount: 2,
      unassignedAcceptedFeatureCount: 0,
      deferredVisibleCount: 0,
      epicCount: 2,
      executableEpicCount: 2,
      blockedEpicCount: 0,
      crossRepoDependencyCount: 0,
      blockingConflictCount: 0
    },
    createdBy: 'system',
    createdByActorType: 'system',
    createdAt: NOW
  });

  const roadmap = createProductRoadmap({
    id: 'roadmap-1',
    productId: PROD_1,
    initialRevision: rev1,
    createdBy: 'system',
    createdAt: NOW
  });

  return { roadmap, rev1, epic1, epic2 };
}

describe('editRoadmapRevision & evaluateRoadmapStaleness', () => {
  it('appends an immutable founder-revised revision while keeping authority ai-advisory', () => {
    const { roadmap, rev1, epic1, epic2 } = makeBaseRoadmap();

    const edited = editRoadmapRevision(roadmap, rev1, {
      newRevisionId: 'rrev-2',
      editedBy: 'founder-1',
      actorType: 'human',
      editedAt: NOW,
      changeSummary: 'Swapped epic order',
      epics: [
        createRoadmapEpic({ ...epic2, sequenceOrder: 1 }),
        createRoadmapEpic({ ...epic1, sequenceOrder: 2 })
      ],
      unassignedFeatures: [],
      explicitEpicDependencies: [],
      activeRepositories: [REPO_API],
      inputFeatures: [
        {
          id: 'feat-1' as never,
          productId: PROD_1,
          lifecycleState: 'accepted',
          revisionId: 'frev-1' as never,
          contentDigest: DIGEST
        },
        {
          id: 'feat-2' as never,
          productId: PROD_1,
          lifecycleState: 'accepted',
          revisionId: 'frev-2' as never,
          contentDigest: DIGEST
        }
      ],
      featureDependencyEdges: [],
      inputDigest: DIGEST,
      pinnedPriorityRevisionMap: rev1.pinnedPriorityRevisionMap,
      pinnedDependencyEdgeRevisionMap: {}
    });

    expect(edited.revision.revisionNumber).toBe(2);
    expect(edited.revision.revisionOrigin).toBe('founder-revised');
    expect(edited.revision.authority).toBe('ai-advisory');
    expect(edited.revision.supersedesRevisionId).toBe(rev1.id);
    expect(edited.roadmap.pendingRevisionId).toBe(edited.revision.id);
    expect(edited.roadmap.approvedRevisionId).toBeUndefined();
  });

  it('rejects non-human actors, dropped accepted features, cycles, and sequence inversions', () => {
    const { roadmap, rev1, epic1, epic2 } = makeBaseRoadmap();
    const baseInputFeatures = [
      {
        id: 'feat-1' as never,
        productId: PROD_1,
        lifecycleState: 'accepted' as const,
        revisionId: 'frev-1' as never,
        contentDigest: DIGEST
      },
      {
        id: 'feat-2' as never,
        productId: PROD_1,
        lifecycleState: 'accepted' as const,
        revisionId: 'frev-2' as never,
        contentDigest: DIGEST
      }
    ];

    expect(() =>
      editRoadmapRevision(roadmap, rev1, {
        newRevisionId: 'rrev-2',
        editedBy: 'agent-1',
        actorType: 'agent',
        epics: [epic1, epic2],
        unassignedFeatures: [],
        explicitEpicDependencies: [],
        activeRepositories: [REPO_API],
        inputFeatures: baseInputFeatures,
        featureDependencyEdges: [],
        inputDigest: DIGEST,
        pinnedPriorityRevisionMap: rev1.pinnedPriorityRevisionMap,
        pinnedDependencyEdgeRevisionMap: {}
      })
    ).toThrow(HumanActorRequiredForApprovalError);

    expect(() =>
      editRoadmapRevision(roadmap, rev1, {
        newRevisionId: 'rrev-2',
        editedBy: 'founder-1',
        actorType: 'human',
        epics: [epic1],
        unassignedFeatures: [],
        explicitEpicDependencies: [],
        activeRepositories: [REPO_API],
        inputFeatures: baseInputFeatures,
        featureDependencyEdges: [],
        inputDigest: DIGEST,
        pinnedPriorityRevisionMap: rev1.pinnedPriorityRevisionMap,
        pinnedDependencyEdgeRevisionMap: {}
      })
    ).toThrow(DroppedAcceptedFeaturesError);

    expect(() =>
      editRoadmapRevision(roadmap, rev1, {
        newRevisionId: 'rrev-2',
        editedBy: 'founder-1',
        actorType: 'human',
        epics: [epic1, epic2],
        unassignedFeatures: [],
        explicitEpicDependencies: [
          createRoadmapEpicDependency({
            id: 'dep-1',
            prerequisiteEpicId: epic1.id,
            dependentEpicId: epic2.id,
            kind: 'hard-prerequisite',
            isCrossRepository: false,
            canShareExecutionBatch: true,
            rationale: 'A'
          }),
          createRoadmapEpicDependency({
            id: 'dep-2',
            prerequisiteEpicId: epic2.id,
            dependentEpicId: epic1.id,
            kind: 'hard-prerequisite',
            isCrossRepository: false,
            canShareExecutionBatch: true,
            rationale: 'B'
          })
        ],
        activeRepositories: [REPO_API],
        inputFeatures: baseInputFeatures,
        featureDependencyEdges: [],
        inputDigest: DIGEST,
        pinnedPriorityRevisionMap: rev1.pinnedPriorityRevisionMap,
        pinnedDependencyEdgeRevisionMap: {}
      })
    ).toThrow(RoadmapDependencyCycleError);

    expect(() =>
      editRoadmapRevision(roadmap, rev1, {
        newRevisionId: 'rrev-2',
        editedBy: 'founder-1',
        actorType: 'human',
        epics: [
          createRoadmapEpic({ ...epic1, sequenceOrder: 2 }),
          createRoadmapEpic({ ...epic2, sequenceOrder: 1 })
        ],
        unassignedFeatures: [],
        explicitEpicDependencies: [
          createRoadmapEpicDependency({
            id: 'dep-1',
            prerequisiteEpicId: epic1.id,
            dependentEpicId: epic2.id,
            kind: 'hard-prerequisite',
            isCrossRepository: false,
            canShareExecutionBatch: true,
            rationale: 'Epic 1 must precede Epic 2'
          })
        ],
        activeRepositories: [REPO_API],
        inputFeatures: baseInputFeatures,
        featureDependencyEdges: [],
        inputDigest: DIGEST,
        pinnedPriorityRevisionMap: rev1.pinnedPriorityRevisionMap,
        pinnedDependencyEdgeRevisionMap: {}
      })
    ).toThrow(RoadmapSequenceInversionError);
  });

  it('detects all staleness drift kinds (feature, priority, dependency edge, repo, digest)', () => {
    const { roadmap, rev1 } = makeBaseRoadmap();

    const fresh = evaluateRoadmapStaleness({
      roadmap,
      revision: rev1,
      currentFeatures: [
        {
          id: 'feat-1' as never,
          productId: PROD_1,
          lifecycleState: 'accepted',
          isArchived: false,
          activeRevisionId: 'frev-1' as never,
          contentDigest: DIGEST
        },
        {
          id: 'feat-2' as never,
          productId: PROD_1,
          lifecycleState: 'accepted',
          isArchived: false,
          activeRevisionId: 'frev-2' as never,
          contentDigest: DIGEST
        }
      ],
      currentPriorities: [
        { featureId: 'feat-1' as never, activeRevisionId: 'fprev-1' as never },
        { featureId: 'feat-2' as never, activeRevisionId: 'fprev-2' as never }
      ],
      currentDependencyEdges: [],
      currentRepositories: [REPO_API]
    });
    expect(fresh.isStale).toBe(false);

    const newEdge = {
      id: 'edge-1',
      productId: PROD_1,
      prerequisiteFeatureId: 'feat-1',
      dependentFeatureId: 'feat-2',
      edgeType: 'hard-prerequisite',
      status: 'accepted',
      activeRevisionId: 'ederev-1',
      latestRevisionNumber: 1,
      createdBy: 'founder-1',
      createdAt: NOW,
      updatedAt: NOW
    } as unknown as FeatureDependencyEdge;

    const stale = evaluateRoadmapStaleness({
      roadmap,
      revision: rev1,
      expectedContentDigest: DIGEST_2,
      currentFeatures: [
        {
          id: 'feat-1' as never,
          productId: PROD_1,
          lifecycleState: 'accepted',
          isArchived: false,
          activeRevisionId: 'frev-1-v2' as never,
          contentDigest: DIGEST_2
        },
        {
          id: 'feat-2' as never,
          productId: PROD_1,
          lifecycleState: 'accepted',
          isArchived: false,
          activeRevisionId: 'frev-2' as never,
          contentDigest: DIGEST
        }
      ],
      currentPriorities: [
        { featureId: 'feat-1' as never, activeRevisionId: 'fprev-1-v2' as never },
        { featureId: 'feat-2' as never, activeRevisionId: 'fprev-2' as never }
      ],
      currentDependencyEdges: [newEdge],
      currentRepositories: []
    });

    expect(stale.isStale).toBe(true);
    const kinds = new Set(stale.reasons.map((r) => r.kind));
    expect(kinds.has('digest-mismatch')).toBe(true);
    expect(kinds.has('feature-inventory-drift')).toBe(true);
    expect(kinds.has('priority-drift')).toBe(true);
    expect(kinds.has('dependency-edge-drift')).toBe(true);
    expect(kinds.has('target-repository-drift')).toBe(true);
  });
});
