import type { Instant } from '../requirements/ids.js';
import { now } from '../requirements/ids.js';
import type { ProductId, RegisteredRepositoryId } from '../product/ids.js';
import type { RegisteredRepository } from '../product/RegisteredRepository.js';
import type { FeatureLifecycleState } from './FeatureInventory.js';
import { isHardDependencyEdgeType, type FeatureDependencyEdge } from './FeatureDependencyGraph.js';
import type {
  FeatureAlignmentRevisionId,
  FeatureId,
  FeaturePriorityRevisionId,
  FeatureRevisionId
} from './ids.js';
import type { RoadmapStalenessReason } from './errors.js';
import type { ProductRoadmap, RoadmapRevision } from './Roadmap.js';

export interface CurrentFeatureStalenessSnapshot {
  readonly id: FeatureId;
  readonly productId: ProductId;
  readonly lifecycleState: FeatureLifecycleState;
  readonly isArchived: boolean;
  readonly activeRevisionId: FeatureRevisionId;
  readonly contentDigest: string;
}

export interface CurrentPriorityStalenessSnapshot {
  readonly featureId: FeatureId;
  readonly activeRevisionId: FeaturePriorityRevisionId;
}

export interface CurrentAlignmentStalenessSnapshot {
  readonly featureId: FeatureId;
  readonly activeRevisionId: FeatureAlignmentRevisionId;
}

export interface RoadmapStalenessReport {
  readonly roadmapId: string;
  readonly revisionId: string;
  readonly revisionNumber: number;
  readonly isStale: boolean;
  readonly reasons: readonly RoadmapStalenessReason[];
  readonly evaluatedAt: Instant;
}

export function evaluateRoadmapStaleness(params: {
  readonly roadmap: ProductRoadmap;
  readonly revision: RoadmapRevision;
  readonly mode?: 'draft-approval' | 'approved-selection';
  readonly expectedContentDigest?: string;
  readonly expectedGraphDigest?: string;
  readonly currentFeatures: readonly CurrentFeatureStalenessSnapshot[];
  readonly currentPriorities: readonly CurrentPriorityStalenessSnapshot[];
  readonly currentDependencyEdges: readonly FeatureDependencyEdge[];
  readonly currentAlignments?: readonly CurrentAlignmentStalenessSnapshot[];
  readonly currentRepositories: readonly RegisteredRepository[];
  readonly evaluatedAt?: Instant;
}): RoadmapStalenessReport {
  const reasons: RoadmapStalenessReason[] = [];
  const mode = params.mode ?? 'draft-approval';
  const { roadmap, revision } = params;

  if (mode === 'approved-selection') {
    if (roadmap.approvedRevisionId !== revision.id) {
      reasons.push({
        kind: 'superseded-revision',
        entityId: revision.id,
        message: `Revision '${revision.id}' is not the currently approved roadmap revision '${roadmap.approvedRevisionId ?? 'none'}'`,
        ...(roadmap.approvedRevisionId !== undefined
          ? { actualRevisionId: roadmap.approvedRevisionId }
          : {}),
        expectedRevisionId: revision.id
      });
    }
  } else if (revision.revisionNumber < roadmap.latestRevisionNumber) {
    reasons.push({
      kind: 'superseded-revision',
      entityId: revision.id,
      message: `Revision ${revision.revisionNumber} is superseded by latest revision ${roadmap.latestRevisionNumber}`,
      expectedRevisionId: String(revision.revisionNumber),
      actualRevisionId: String(roadmap.latestRevisionNumber)
    });
  }

  if (
    params.expectedContentDigest !== undefined &&
    params.expectedContentDigest.trim() !== revision.contentDigest
  ) {
    reasons.push({
      kind: 'digest-mismatch',
      entityId: revision.id,
      message: `Expected contentDigest '${params.expectedContentDigest}' does not match revision contentDigest '${revision.contentDigest}'`,
      expectedRevisionId: params.expectedContentDigest.trim(),
      actualRevisionId: revision.contentDigest
    });
  }

  if (
    params.expectedGraphDigest !== undefined &&
    params.expectedGraphDigest.trim() !== revision.graphDigest
  ) {
    reasons.push({
      kind: 'digest-mismatch',
      entityId: revision.id,
      message: `Expected graphDigest '${params.expectedGraphDigest}' does not match revision graphDigest '${revision.graphDigest}'`,
      expectedRevisionId: params.expectedGraphDigest.trim(),
      actualRevisionId: revision.graphDigest
    });
  }

  const featureById = new Map<FeatureId, CurrentFeatureStalenessSnapshot>();
  for (const feature of params.currentFeatures) {
    if (feature.productId === revision.productId) {
      featureById.set(feature.id, feature);
    }
  }

  const referencedFeatureIds = new Set<FeatureId>();
  const checkFeatureRef = (
    featureId: FeatureId,
    pinnedRevisionId: FeatureRevisionId,
    pinnedContentDigest: string
  ): void => {
    referencedFeatureIds.add(featureId);
    const current = featureById.get(featureId);
    if (!current || current.isArchived) {
      reasons.push({
        kind: 'feature-inventory-drift',
        entityId: featureId,
        message: `Feature '${featureId}' referenced in roadmap revision was archived or removed`,
        expectedRevisionId: pinnedRevisionId
      });
      return;
    }
    if (
      current.activeRevisionId !== pinnedRevisionId ||
      current.contentDigest !== pinnedContentDigest
    ) {
      reasons.push({
        kind: 'feature-inventory-drift',
        entityId: featureId,
        message: `Feature '${featureId}' changed since roadmap revision was generated (pinned '${pinnedRevisionId}', current '${current.activeRevisionId}')`,
        expectedRevisionId: pinnedRevisionId,
        actualRevisionId: current.activeRevisionId
      });
    }
  };

  for (const epic of revision.epics) {
    for (const mapping of epic.featureMappings) {
      checkFeatureRef(mapping.featureId, mapping.featureRevisionId, mapping.featureContentDigest);
    }
  }
  for (const unassigned of revision.unassignedFeatures) {
    checkFeatureRef(
      unassigned.featureId,
      unassigned.featureRevisionId,
      unassigned.featureContentDigest
    );
  }

  for (const feature of featureById.values()) {
    if (
      !feature.isArchived &&
      feature.lifecycleState === 'accepted' &&
      !referencedFeatureIds.has(feature.id)
    ) {
      reasons.push({
        kind: 'feature-inventory-drift',
        entityId: feature.id,
        message: `Accepted feature '${feature.id}' was added to inventory after roadmap revision ${revision.revisionNumber}`,
        actualRevisionId: feature.activeRevisionId
      });
    }
  }

  // Priority drift
  const currentPriorityMap = new Map<string, FeaturePriorityRevisionId>();
  for (const priority of params.currentPriorities) {
    const feat = featureById.get(priority.featureId);
    if (feat && !feat.isArchived) {
      currentPriorityMap.set(priority.featureId, priority.activeRevisionId);
    }
  }
  for (const [featureId, pinnedPriorityRevId] of Object.entries(
    revision.pinnedPriorityRevisionMap
  )) {
    const currentRevId = currentPriorityMap.get(featureId);
    if (currentRevId !== pinnedPriorityRevId) {
      reasons.push({
        kind: 'priority-drift',
        entityId: featureId,
        message: `Priority for feature '${featureId}' changed since roadmap revision (pinned '${pinnedPriorityRevId}', current '${currentRevId ?? 'none'}')`,
        expectedRevisionId: pinnedPriorityRevId,
        ...(currentRevId !== undefined ? { actualRevisionId: currentRevId } : {})
      });
    }
  }
  for (const [featureId, currentRevId] of currentPriorityMap.entries()) {
    if (revision.pinnedPriorityRevisionMap[featureId] === undefined) {
      reasons.push({
        kind: 'priority-drift',
        entityId: featureId,
        message: `Priority for feature '${featureId}' was added after roadmap revision`,
        actualRevisionId: currentRevId
      });
    }
  }

  // Dependency edge drift (active non-rejected hard edges)
  const currentEdgeMap = new Map<string, string>();
  for (const edge of params.currentDependencyEdges) {
    if (
      edge.productId === revision.productId &&
      edge.status !== 'rejected' &&
      isHardDependencyEdgeType(edge.edgeType)
    ) {
      currentEdgeMap.set(edge.id, edge.activeRevisionId);
    }
  }
  for (const [edgeId, pinnedEdgeRevId] of Object.entries(
    revision.pinnedDependencyEdgeRevisionMap
  )) {
    const currentRevId = currentEdgeMap.get(edgeId);
    if (currentRevId !== pinnedEdgeRevId) {
      reasons.push({
        kind: 'dependency-edge-drift',
        entityId: edgeId,
        message: `Hard dependency edge '${edgeId}' changed or was rejected/removed since roadmap revision`,
        expectedRevisionId: pinnedEdgeRevId,
        ...(currentRevId !== undefined ? { actualRevisionId: currentRevId } : {})
      });
    }
  }
  for (const [edgeId, currentRevId] of currentEdgeMap.entries()) {
    if (revision.pinnedDependencyEdgeRevisionMap[edgeId] === undefined) {
      reasons.push({
        kind: 'dependency-edge-drift',
        entityId: edgeId,
        message: `Hard dependency edge '${edgeId}' was added after roadmap revision`,
        actualRevisionId: currentRevId
      });
    }
  }

  // Alignment drift (only when pinnedAlignmentRevisionMap and currentAlignments are supplied)
  if (revision.pinnedAlignmentRevisionMap !== undefined && params.currentAlignments !== undefined) {
    const currentAlignmentMap = new Map<string, FeatureAlignmentRevisionId>();
    for (const alignment of params.currentAlignments) {
      const feat = featureById.get(alignment.featureId);
      if (feat && !feat.isArchived) {
        currentAlignmentMap.set(alignment.featureId, alignment.activeRevisionId);
      }
    }
    for (const [featureId, pinnedAlignRevId] of Object.entries(
      revision.pinnedAlignmentRevisionMap
    )) {
      const currentRevId = currentAlignmentMap.get(featureId);
      if (currentRevId !== pinnedAlignRevId) {
        reasons.push({
          kind: 'alignment-drift',
          entityId: featureId,
          message: `Capability alignment for feature '${featureId}' changed since roadmap revision`,
          expectedRevisionId: pinnedAlignRevId,
          ...(currentRevId !== undefined ? { actualRevisionId: currentRevId } : {})
        });
      }
    }
    for (const [featureId, currentRevId] of currentAlignmentMap.entries()) {
      if (revision.pinnedAlignmentRevisionMap[featureId] === undefined) {
        reasons.push({
          kind: 'alignment-drift',
          entityId: featureId,
          message: `Capability alignment for feature '${featureId}' was added after roadmap revision`,
          actualRevisionId: currentRevId
        });
      }
    }
  }

  // Target repository drift
  const repoById = new Map<RegisteredRepositoryId, RegisteredRepository>();
  for (const repo of params.currentRepositories) {
    if (repo.productId === revision.productId) {
      repoById.set(repo.id, repo);
    }
  }
  for (const epic of revision.epics) {
    if (epic.targetRepositoryId !== undefined) {
      const repo = repoById.get(epic.targetRepositoryId);
      if (!repo || repo.status !== 'ACTIVE') {
        reasons.push({
          kind: 'target-repository-drift',
          entityId: epic.targetRepositoryId,
          message: `Target repository '${epic.targetRepositoryId}' for epic '${epic.id}' is missing or archived`
        });
      }
    }
  }

  return Object.freeze({
    roadmapId: roadmap.id,
    revisionId: revision.id,
    revisionNumber: revision.revisionNumber,
    isStale: reasons.length > 0,
    reasons: Object.freeze(reasons),
    evaluatedAt: params.evaluatedAt ?? now()
  });
}
