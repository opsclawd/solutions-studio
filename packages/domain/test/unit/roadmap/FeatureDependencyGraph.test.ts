import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  createActorId,
  createFeatureDependencyEdge,
  createFeatureDependencyEdgeRevision,
  createFeatureId,
  createInstant,
  createProductId,
  createProductScope,
  DuplicateDependencyEdgeError,
  FeatureDependencyCycleError,
  SelfDependencyEdgeError,
  UnknownDependencyNodeError,
  validateAndBuildFeatureDependencyGraph,
  type FeatureDependencyEdge
} from '../../../src/index.js';

const NOW = createInstant('2026-12-22T00:00:00.000Z');
const PRODUCT_ID = createProductId('prod-1');
const SCOPE = createProductScope(PRODUCT_ID);
const ACTOR = createActorId('founder-1');

function sha256(s: string): string {
  return createHash('sha256').update(s, 'utf8').digest('hex');
}

function makeEdge(
  id: string,
  prereq: string,
  dep: string,
  edgeType: FeatureDependencyEdge['edgeType'] = 'hard-prerequisite'
): FeatureDependencyEdge {
  const rev = createFeatureDependencyEdgeRevision({
    id: `${id}-rev1`,
    edgeId: id,
    productId: PRODUCT_ID,
    revisionNumber: 1,
    revisionOrigin: 'founder-authored',
    authority: 'founder-approved',
    status: 'accepted',
    edgeType,
    rationale: `Grounded dependency ${prereq} -> ${dep}`,
    missingEvidence: ['Founder-authored'],
    confidence: 'high',
    contentDigest: sha256(`${id}:${prereq}:${dep}`),
    createdBy: ACTOR,
    createdByActorType: 'human',
    createdAt: NOW
  });
  return createFeatureDependencyEdge({
    id,
    scope: SCOPE,
    prerequisiteFeatureId: prereq,
    dependentFeatureId: dep,
    edgeType,
    activeRevision: rev
  });
}

describe('FeatureDependencyGraph', () => {
  it('serializes deterministically and matches Node SHA-256 digest', () => {
    const nodes = [
      { featureId: 'feat-b', productId: PRODUCT_ID, effectiveRank: 2 },
      { featureId: 'feat-a', productId: PRODUCT_ID, effectiveRank: 1 },
      { featureId: 'feat-c', productId: PRODUCT_ID, effectiveRank: 3 }
    ];
    const edges = [makeEdge('edge-1', 'feat-a', 'feat-b'), makeEdge('edge-2', 'feat-b', 'feat-c')];

    const g1 = validateAndBuildFeatureDependencyGraph({ scope: SCOPE, nodes, edges, strict: true });
    const g2 = validateAndBuildFeatureDependencyGraph({
      scope: SCOPE,
      nodes: [...nodes].reverse(),
      edges: [...edges].reverse(),
      strict: true
    });

    expect(g1.isAcyclic).toBe(true);
    expect(g1.executionOrder).toEqual(['feat-a', 'feat-b', 'feat-c']);
    expect(g1.canonicalJson).toBe(g2.canonicalJson);
    expect(g1.graphDigest).toBe(g2.graphDigest);
    expect(g1.graphDigest).toBe(sha256(g1.canonicalJson));
  });

  it('rejects self-edges, unknown nodes, duplicate edges, and cycles in strict mode', () => {
    expect(() => makeEdge('edge-self', 'feat-a', 'feat-a')).toThrow(SelfDependencyEdgeError);

    expect(() =>
      validateAndBuildFeatureDependencyGraph({
        scope: SCOPE,
        nodes: [{ featureId: 'feat-a', productId: PRODUCT_ID }],
        edges: [makeEdge('edge-missing', 'feat-a', 'feat-unknown')],
        strict: true
      })
    ).toThrow(UnknownDependencyNodeError);

    expect(() =>
      validateAndBuildFeatureDependencyGraph({
        scope: SCOPE,
        nodes: [
          { featureId: 'feat-a', productId: PRODUCT_ID },
          { featureId: 'feat-b', productId: PRODUCT_ID }
        ],
        edges: [makeEdge('edge-1', 'feat-a', 'feat-b'), makeEdge('edge-2', 'feat-a', 'feat-b')],
        strict: true
      })
    ).toThrow(DuplicateDependencyEdgeError);

    expect(() =>
      validateAndBuildFeatureDependencyGraph({
        scope: SCOPE,
        nodes: [
          { featureId: 'feat-a', productId: PRODUCT_ID },
          { featureId: 'feat-b', productId: PRODUCT_ID },
          { featureId: 'feat-c', productId: PRODUCT_ID }
        ],
        edges: [
          makeEdge('edge-1', 'feat-a', 'feat-b'),
          makeEdge('edge-2', 'feat-b', 'feat-c'),
          makeEdge('edge-3', 'feat-c', 'feat-a')
        ],
        strict: true
      })
    ).toThrow(FeatureDependencyCycleError);
  });

  it('quarantines cycles and reports normalized cycle paths in analysis mode (strict: false)', () => {
    const graph = validateAndBuildFeatureDependencyGraph({
      scope: SCOPE,
      nodes: [
        { featureId: createFeatureId('feat-c'), productId: PRODUCT_ID },
        { featureId: createFeatureId('feat-a'), productId: PRODUCT_ID },
        { featureId: createFeatureId('feat-b'), productId: PRODUCT_ID }
      ],
      edges: [
        makeEdge('edge-1', 'feat-b', 'feat-c'),
        makeEdge('edge-2', 'feat-c', 'feat-a'),
        makeEdge('edge-3', 'feat-a', 'feat-b')
      ],
      strict: false
    });

    expect(graph.isAcyclic).toBe(false);
    expect(graph.cycles).toEqual([['feat-a', 'feat-b', 'feat-c', 'feat-a']]);
    expect(graph.quarantinedEdges).toHaveLength(3);
    expect(graph.edges).toHaveLength(0);
    expect(graph.validation.conflicts[0]?.kind).toBe('cycle');
  });

  it('quarantines all edges in a multi-cycle SCC (A <-> B, B <-> C) in analysis mode', () => {
    const graph = validateAndBuildFeatureDependencyGraph({
      scope: SCOPE,
      nodes: [
        { featureId: createFeatureId('feat-a'), productId: PRODUCT_ID },
        { featureId: createFeatureId('feat-b'), productId: PRODUCT_ID },
        { featureId: createFeatureId('feat-c'), productId: PRODUCT_ID },
        { featureId: createFeatureId('feat-d'), productId: PRODUCT_ID }
      ],
      edges: [
        makeEdge('edge-ab', 'feat-a', 'feat-b'),
        makeEdge('edge-ba', 'feat-b', 'feat-a'),
        makeEdge('edge-bc', 'feat-b', 'feat-c'),
        makeEdge('edge-cb', 'feat-c', 'feat-b'),
        makeEdge('edge-cd', 'feat-c', 'feat-d')
      ],
      strict: false
    });

    expect(graph.isAcyclic).toBe(false);
    expect(graph.quarantinedEdges.map((e) => e.id).sort()).toEqual([
      'edge-ab',
      'edge-ba',
      'edge-bc',
      'edge-cb'
    ]);
    expect(graph.edges.map((e) => e.id)).toEqual(['edge-cd']);
    expect(graph.executionOrder).toEqual(['feat-a', 'feat-b', 'feat-c', 'feat-d']);
  });
});
