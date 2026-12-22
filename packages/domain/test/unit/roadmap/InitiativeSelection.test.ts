import { describe, expect, it } from 'vitest';
import {
  approveRoadmapRevision,
  archiveRegisteredRepository,
  createDirectEpicSelectionRecord,
  createInstant,
  createProductId,
  createProductRoadmap,
  createRegisteredRepository,
  createRoadmapEpic,
  createRoadmapEpicSelectionRecord,
  createRoadmapRevision,
  HumanActorRequiredForApprovalError,
  InvalidRoadmapError,
  InvalidRoadmapTargetRepositoryError,
  RoadmapEpicNotFoundError,
  RoadmapRevisionNotApprovedError
} from '../../../src/index.js';

const DIGEST = 'c'.repeat(64);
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

function buildApprovedRevision() {
  const epic = createRoadmapEpic({
    id: 'epic-1',
    initiativeId: 'init-1',
    initiativeBinding: 'proposed-new-initiative',
    epicKey: 'core-api',
    title: 'Core API',
    outcome: 'Deliver core API.',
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

  const rev1 = createRoadmapRevision({
    id: 'rrev-1',
    roadmapId: 'roadmap-1',
    productId: PROD_1,
    revisionNumber: 1,
    revisionOrigin: 'ai-generated',
    authority: 'ai-advisory',
    inputDigest: DIGEST,
    graphDigest: DIGEST,
    pinnedPriorityRevisionMap: { 'feat-1': 'fprev-1' as never },
    pinnedDependencyEdgeRevisionMap: {},
    epics: [epic],
    unassignedFeatures: [],
    epicDependencies: [],
    crossRepoFlags: [],
    conflicts: [],
    coverageSummary: {
      totalInputFeatures: 1,
      acceptedFeatureCount: 1,
      deferredFeatureCount: 0,
      assignedAcceptedFeatureCount: 1,
      unassignedAcceptedFeatureCount: 0,
      deferredVisibleCount: 0,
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

  const roadmap = createProductRoadmap({
    id: 'roadmap-1',
    productId: PROD_1,
    initialRevision: rev1,
    createdBy: 'system',
    createdAt: NOW
  });

  const approved = approveRoadmapRevision(roadmap, rev1, {
    approvedRevisionId: 'rrev-2',
    approvedBy: 'founder-1',
    approvedByName: 'Founder',
    actorType: 'human',
    approvedAt: NOW
  });

  return { advisory: rev1, approved: approved.approvedRevision, epic };
}

describe('InitiativeSelectionRecord', () => {
  it('creates a pinned roadmap-epic selection from an approved revision', () => {
    const { approved, epic } = buildApprovedRevision();

    const selection = createRoadmapEpicSelectionRecord({
      id: 'sel-1',
      productId: PROD_1,
      initiativeId: 'init-1',
      revision: approved,
      epicId: epic.id,
      targetRepository: REPO_API,
      roadmapApprovalAuditId: 'raudit-1',
      selectedBy: 'founder-1',
      selectedByName: 'Founder',
      selectedByActorType: 'human',
      selectedAt: NOW
    });

    expect(selection.originKind).toBe('roadmap-epic');
    expect(selection.roadmapRevisionId).toBe(approved.id);
    expect(selection.roadmapContentDigest).toBe(approved.contentDigest);
    expect(selection.pinnedFeatureRefs).toHaveLength(1);
    expect(selection.pinnedFeatureRefs[0]?.featureRevisionId).toBe('frev-1');
  });

  it('blocks selection from unapproved advisory revision, unknown epic, archived repo, or non-human actor', () => {
    const { advisory, approved, epic } = buildApprovedRevision();

    expect(() =>
      createRoadmapEpicSelectionRecord({
        id: 'sel-1',
        productId: PROD_1,
        initiativeId: 'init-1',
        revision: advisory,
        epicId: epic.id,
        targetRepository: REPO_API,
        selectedBy: 'founder-1',
        selectedByActorType: 'human'
      })
    ).toThrow(RoadmapRevisionNotApprovedError);

    expect(() =>
      createRoadmapEpicSelectionRecord({
        id: 'sel-1',
        productId: PROD_1,
        initiativeId: 'init-1',
        revision: approved,
        epicId: 'epic-missing',
        targetRepository: REPO_API,
        selectedBy: 'founder-1',
        selectedByActorType: 'human'
      })
    ).toThrow(RoadmapEpicNotFoundError);

    const archivedRepo = archiveRegisteredRepository(REPO_API, {
      archivedBy: 'founder-1',
      archivedAt: NOW
    });

    expect(() =>
      createRoadmapEpicSelectionRecord({
        id: 'sel-1',
        productId: PROD_1,
        initiativeId: 'init-1',
        revision: approved,
        epicId: epic.id,
        targetRepository: archivedRepo,
        selectedBy: 'founder-1',
        selectedByActorType: 'human'
      })
    ).toThrow(InvalidRoadmapTargetRepositoryError);

    expect(() =>
      createRoadmapEpicSelectionRecord({
        id: 'sel-1',
        productId: PROD_1,
        initiativeId: 'init-1',
        revision: approved,
        epicId: epic.id,
        targetRepository: REPO_API,
        selectedBy: 'agent-1',
        selectedByActorType: 'agent'
      })
    ).toThrow(HumanActorRequiredForApprovalError);
  });

  it('creates a direct-epic selection with active repository and non-empty intent', () => {
    const direct = createDirectEpicSelectionRecord({
      id: 'sel-direct-1',
      productId: PROD_1,
      initiativeId: 'init-direct-1',
      targetRepository: REPO_API,
      founderIntentSummary: 'Deliver emergency SSO hotfix for enterprise login.',
      selectedBy: 'founder-1',
      selectedByActorType: 'human',
      selectedAt: NOW
    });

    expect(direct.originKind).toBe('direct-epic');
    expect(direct.targetRepositoryId).toBe(REPO_API.id);

    expect(() =>
      createDirectEpicSelectionRecord({
        id: 'sel-direct-2',
        productId: PROD_1,
        initiativeId: 'init-direct-2',
        targetRepository: REPO_API,
        founderIntentSummary: '   ',
        selectedBy: 'founder-1',
        selectedByActorType: 'human'
      })
    ).toThrow(InvalidRoadmapError);
  });
});
