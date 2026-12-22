import { describe, expect, it } from 'vitest';
import {
  createActorId,
  createFeatureDependencyEdge,
  createFeatureDependencyEdgeRevision,
  createInstant,
  createProductId,
  createProductScope,
  createRegisteredRepository,
  createRoadmapEpic,
  createRoadmapEpicDependency,
  createRoadmapUnassignedFeature,
  CrossRepositoryBatchViolationError,
  DroppedAcceptedFeaturesError,
  DuplicateRoadmapFeatureMappingError,
  InvalidRoadmapTargetRepositoryError,
  RoadmapDependencyCycleError,
  UnknownRoadmapFeatureError,
  validateAndBuildRoadmapEpicGraph,
  validateEpicFeatureAlignmentConsistency,
  validateExecutionBatchSingleRepo,
  validateRoadmapFeatureCoverage,
  validateSingleRepoEpicTargets
} from '../../../src/index.js';

const DIGEST = 'b'.repeat(64);
const NOW = createInstant('2026-01-01T00:00:00.000Z');
const PRODUCT_ID = createProductId('prod-1');
const SCOPE = createProductScope(PRODUCT_ID);

function makeRepo(
  id: string,
  slug: string,
  productId = PRODUCT_ID,
  status: 'ACTIVE' | 'ARCHIVED' = 'ACTIVE'
) {
  return createRegisteredRepository({
    id,
    productId,
    provider: 'github',
    repositorySlug: slug,
    status,
    registeredBy: 'founder-1',
    registeredAt: NOW
  });
}

function makeEpic(
  id: string,
  seq: number,
  wave: number,
  repoId: string,
  repoSlug: string,
  featureIds: string[]
) {
  return createRoadmapEpic({
    id,
    initiativeId: `init-${id}`,
    initiativeBinding: 'proposed-new-initiative',
    epicKey: `key-${id}`,
    title: `Epic ${id}`,
    outcome: `Outcome for ${id}`,
    rationale: `Rationale for ${id}`,
    epicKind: seq === 1 ? 'shared-foundation' : 'feature-delivery',
    executability: 'executable',
    targetRepositoryId: repoId,
    targetRepositorySlug: repoSlug,
    sequenceOrder: seq,
    releaseWave: wave,
    riskLevel: 'low',
    riskSummary: 'Low risk.',
    featureMappings: featureIds.map((fid) => ({
      featureId: fid,
      featureRevisionId: `frev-${fid}`,
      featureContentDigest: DIGEST,
      roleInEpic: 'primary',
      rationale: 'Mapped.'
    }))
  });
}

describe('RoadmapGraph & coverage invariants', () => {
  it('enforces exhaustive disjoint feature coverage and rejects dropped/duplicate/unknown features', () => {
    const epic1 = makeEpic('e1', 1, 1, 'repo-1', 'org/api', ['f1']);
    const unassigned = [
      createRoadmapUnassignedFeature({
        featureId: 'f2',
        featureRevisionId: 'frev-f2',
        featureContentDigest: DIGEST,
        reasonKind: 'deferred-in-inventory',
        rationale: 'Deferred.'
      })
    ];

    const summary = validateRoadmapFeatureCoverage({
      productId: PRODUCT_ID,
      inputFeatures: [
        {
          id: 'f1' as never,
          productId: PRODUCT_ID,
          lifecycleState: 'accepted',
          revisionId: 'frev-f1' as never,
          contentDigest: DIGEST
        },
        {
          id: 'f2' as never,
          productId: PRODUCT_ID,
          lifecycleState: 'deferred',
          revisionId: 'frev-f2' as never,
          contentDigest: DIGEST
        }
      ],
      epics: [epic1],
      unassignedFeatures: unassigned
    });
    expect(summary.acceptedFeatureCount).toBe(1);
    expect(summary.deferredVisibleCount).toBe(1);

    // Dropped accepted feature
    expect(() =>
      validateRoadmapFeatureCoverage({
        productId: PRODUCT_ID,
        inputFeatures: [
          {
            id: 'f1' as never,
            productId: PRODUCT_ID,
            lifecycleState: 'accepted',
            revisionId: 'frev-f1' as never,
            contentDigest: DIGEST
          },
          {
            id: 'f3' as never,
            productId: PRODUCT_ID,
            lifecycleState: 'accepted',
            revisionId: 'frev-f3' as never,
            contentDigest: DIGEST
          }
        ],
        epics: [epic1],
        unassignedFeatures: []
      })
    ).toThrow(DroppedAcceptedFeaturesError);

    // Duplicate feature across epics
    const epic2 = makeEpic('e2', 2, 2, 'repo-1', 'org/api', ['f1']);
    expect(() =>
      validateRoadmapFeatureCoverage({
        productId: PRODUCT_ID,
        inputFeatures: [
          {
            id: 'f1' as never,
            productId: PRODUCT_ID,
            lifecycleState: 'accepted',
            revisionId: 'frev-f1' as never,
            contentDigest: DIGEST
          }
        ],
        epics: [epic1, epic2],
        unassignedFeatures: []
      })
    ).toThrow(DuplicateRoadmapFeatureMappingError);

    // Unknown feature
    expect(() =>
      validateRoadmapFeatureCoverage({
        productId: PRODUCT_ID,
        inputFeatures: [],
        epics: [epic1],
        unassignedFeatures: []
      })
    ).toThrow(UnknownRoadmapFeatureError);
  });

  it('enforces single active product-scoped target repo per executable epic and forbids cross-repo batches', () => {
    const repoApi = makeRepo('repo-1', 'org/api');
    const repoWeb = makeRepo('repo-2', 'org/web');
    const epicApi = makeEpic('e1', 1, 1, 'repo-1', 'org/api', ['f1']);
    const epicWeb = makeEpic('e2', 2, 2, 'repo-2', 'org/web', ['f2']);

    validateSingleRepoEpicTargets([epicApi, epicWeb], [repoApi, repoWeb], PRODUCT_ID);

    expect(() => validateSingleRepoEpicTargets([epicApi], [repoWeb], PRODUCT_ID)).toThrow(
      InvalidRoadmapTargetRepositoryError
    );

    expect(() => validateExecutionBatchSingleRepo([epicApi, epicWeb])).toThrow(
      CrossRepositoryBatchViolationError
    );

    const single = validateExecutionBatchSingleRepo([epicApi]);
    expect(single.repositoryId).toBe('repo-1');
  });

  it('projects cross-repo feature dependencies, detects unassigned-prerequisite-dependency, and catches cycles', () => {
    const epic1 = makeEpic('e1', 1, 1, 'repo-1', 'org/api', ['f1']);
    const epic2 = makeEpic('e2', 2, 2, 'repo-2', 'org/web', ['f2']);

    const makeEdge = (id: string, revId: string, prereq: string, dep: string) =>
      createFeatureDependencyEdge({
        id,
        scope: SCOPE,
        prerequisiteFeatureId: prereq,
        dependentFeatureId: dep,
        edgeType: 'hard-prerequisite',
        activeRevision: createFeatureDependencyEdgeRevision({
          id: revId,
          edgeId: id,
          productId: PRODUCT_ID,
          revisionNumber: 1,
          revisionOrigin: 'ai-proposed',
          authority: 'ai-advisory',
          status: 'accepted',
          edgeType: 'hard-prerequisite',
          rationale: 'Hard prerequisite.',
          missingEvidence: ['Test fixture prerequisite'],
          confidence: 'high',
          contentDigest: DIGEST,
          createdBy: createActorId('founder-1'),
          createdByActorType: 'human',
          createdAt: NOW
        })
      });

    const edge12 = makeEdge('edge-1', 'erev-1', 'f1', 'f2');
    const edgeUnassigned = makeEdge('edge-2', 'erev-2', 'f-deferred', 'f2');

    const graph = validateAndBuildRoadmapEpicGraph({
      scope: SCOPE,
      epics: [epic1, epic2],
      unassignedFeatures: [
        createRoadmapUnassignedFeature({
          featureId: 'f-deferred',
          featureRevisionId: 'frev-def',
          featureContentDigest: DIGEST,
          reasonKind: 'deferred-by-priority',
          rationale: 'Deferred.'
        })
      ],
      featureDependencyEdges: [edge12, edgeUnassigned],
      strict: false
    });

    expect(graph.epicDependencies).toHaveLength(1);
    expect(graph.epicDependencies[0]!.isCrossRepository).toBe(true);
    expect(graph.epicDependencies[0]!.canShareExecutionBatch).toBe(false);
    expect(graph.epicDependencies[0]!.derivedFromFeatureEdgeRevisionIds).toEqual(['erev-1']);
    expect(graph.conflicts.some((c) => c.kind === 'unassigned-prerequisite-dependency')).toBe(true);
    expect(graph.topologicalOrder).toEqual(['e1', 'e2']);

    // Feature-induced cycle
    const edge21 = makeEdge('edge-3', 'erev-3', 'f2', 'f1');

    expect(() =>
      validateAndBuildRoadmapEpicGraph({
        scope: SCOPE,
        epics: [epic1, epic2],
        featureDependencyEdges: [edge12, edge21],
        strict: true
      })
    ).toThrow(RoadmapDependencyCycleError);

    const nonStrict = validateAndBuildRoadmapEpicGraph({
      scope: SCOPE,
      epics: [epic1, epic2],
      explicitEpicDependencies: [
        createRoadmapEpicDependency({
          id: 'ed-1',
          prerequisiteEpicId: 'e1',
          dependentEpicId: 'e2',
          kind: 'hard-prerequisite',
          isCrossRepository: true,
          canShareExecutionBatch: false,
          rationale: 'Cycle test.'
        })
      ],
      featureDependencyEdges: [edge12, edge21],
      strict: false
    });
    expect(nonStrict.conflicts.some((c) => c.kind === 'feature-induced-epic-cycle')).toBe(true);
  });

  it('rejects executable epics that group features aligned to conflicting repositories', () => {
    const epic = makeEpic('e1', 1, 1, 'repo-api', 'org/api', ['f-api', 'f-web']);
    const alignments = new Map([
      ['f-api' as never, ['repo-api' as never]],
      ['f-web' as never, ['repo-web' as never]]
    ]);
    expect(() => validateEpicFeatureAlignmentConsistency([epic], alignments)).toThrow(
      InvalidRoadmapTargetRepositoryError
    );
  });
});
