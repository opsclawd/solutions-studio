import type { ActorId, Instant } from '../requirements/ids.js';
import { createActorId, now } from '../requirements/ids.js';
import type { ActorType } from '../identity/AuthenticatedActor.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type { RegisteredRepository } from '../product/RegisteredRepository.js';
import type { FeatureDependencyEdge } from './FeatureDependencyGraph.js';
import { assertNoUnsupportedFinancialOrScheduleClaims } from './PriorityFabricationGuard.js';
import type {
  FeatureAlignmentRevisionId,
  FeatureDependencyEdgeRevisionId,
  FeaturePriorityRevisionId,
  RoadmapRevisionId
} from './ids.js';
import { createRoadmapConflictId } from './ids.js';
import { InvalidRoadmapError } from './errors.js';
import {
  createRoadmapConflict,
  createRoadmapRevision,
  type ProductRoadmap,
  type RoadmapConflict,
  type RoadmapEpic,
  type RoadmapEpicDependency,
  type RoadmapRevision,
  type RoadmapUnassignedFeature
} from './Roadmap.js';
import {
  validateAndBuildRoadmapEpicGraph,
  validateRoadmapFeatureCoverage,
  validateSingleRepoEpicTargets,
  type RoadmapCoverageInputFeature
} from './RoadmapGraph.js';

export function editRoadmapRevision(
  roadmap: ProductRoadmap,
  baseRevision: RoadmapRevision,
  params: {
    readonly newRevisionId: RoadmapRevisionId | string;
    readonly editedBy: ActorId | string;
    readonly actorType: ActorType;
    readonly editedAt?: Instant;
    readonly changeSummary?: string;
    readonly epics: readonly RoadmapEpic[];
    readonly unassignedFeatures: readonly RoadmapUnassignedFeature[];
    readonly explicitEpicDependencies: readonly RoadmapEpicDependency[];
    readonly activeRepositories: readonly RegisteredRepository[];
    readonly inputFeatures: readonly RoadmapCoverageInputFeature[];
    readonly featureDependencyEdges: readonly FeatureDependencyEdge[];
    readonly inputDigest: string;
    readonly pinnedPriorityRevisionMap: Readonly<Record<string, FeaturePriorityRevisionId>>;
    readonly pinnedDependencyEdgeRevisionMap: Readonly<
      Record<string, FeatureDependencyEdgeRevisionId>
    >;
    readonly pinnedAlignmentRevisionMap?: Readonly<Record<string, FeatureAlignmentRevisionId>>;
  }
): { readonly roadmap: ProductRoadmap; readonly revision: RoadmapRevision } {
  if (params.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(params.actorType);
  }
  if (baseRevision.roadmapId !== roadmap.id || baseRevision.productId !== roadmap.productId) {
    throw new InvalidRoadmapError('baseRevision does not belong to target ProductRoadmap');
  }
  if (params.changeSummary !== undefined) {
    assertNoUnsupportedFinancialOrScheduleClaims(params.changeSummary, 'changeSummary');
  }

  validateSingleRepoEpicTargets(params.epics, params.activeRepositories, roadmap.productId);

  const baseCoverage = validateRoadmapFeatureCoverage({
    productId: roadmap.productId,
    inputFeatures: params.inputFeatures,
    epics: params.epics,
    unassignedFeatures: params.unassignedFeatures
  });

  const graph = validateAndBuildRoadmapEpicGraph({
    scope: roadmap.scope,
    epics: params.epics,
    unassignedFeatures: params.unassignedFeatures,
    explicitEpicDependencies: params.explicitEpicDependencies,
    featureDependencyEdges: params.featureDependencyEdges,
    strict: true
  });

  const conflicts: RoadmapConflict[] = [...graph.conflicts];
  const blockingEpicIds = new Set<string>();
  for (const conflict of conflicts) {
    if (conflict.severity === 'blocking') {
      for (const epicId of conflict.affectedEpicIds) {
        blockingEpicIds.add(epicId);
      }
    }
  }
  for (const epic of params.epics) {
    if (epic.executability !== 'executable' && !blockingEpicIds.has(epic.id)) {
      conflicts.push(
        createRoadmapConflict({
          id: createRoadmapConflictId(`conflict-epic-${epic.id}-${epic.executability}`),
          kind:
            epic.executability === 'blocked-missing-repo'
              ? 'missing-target-repository'
              : 'cross-repo-epic-split-required',
          severity: 'blocking',
          message: `Epic '${epic.title}' (${epic.epicKey}) is ${epic.executability} and requires remediation before approval.`,
          affectedEpicIds: [epic.id],
          affectedFeatureIds: epic.featureMappings.map((m) => m.featureId),
          remediationOptions: [
            'Bind an active target repository to the epic',
            'Split cross-repository work into single-repository epics'
          ]
        })
      );
    }
  }

  const crossRepoDependencyCount = graph.epicDependencies.filter((d) => d.isCrossRepository).length;
  const blockingConflictCount = conflicts.filter((c) => c.severity === 'blocking').length;

  const editedBy = createActorId(params.editedBy);
  const editedAt = params.editedAt ?? now();

  const newRevision = createRoadmapRevision({
    id: params.newRevisionId,
    roadmapId: roadmap.id,
    productId: roadmap.productId,
    revisionNumber: roadmap.latestRevisionNumber + 1,
    supersedesRevisionId: baseRevision.id,
    revisionOrigin: 'founder-revised',
    authority: 'ai-advisory',
    ...(baseRevision.generationRunId !== undefined
      ? { generationRunId: baseRevision.generationRunId }
      : {}),
    ...(baseRevision.contextManifestId !== undefined
      ? { contextManifestId: baseRevision.contextManifestId }
      : {}),
    ...(baseRevision.contextManifestHash !== undefined
      ? { contextManifestHash: baseRevision.contextManifestHash }
      : {}),
    inputDigest: params.inputDigest,
    graphDigest: graph.graphDigest,
    pinnedPriorityRevisionMap: params.pinnedPriorityRevisionMap,
    pinnedDependencyEdgeRevisionMap: params.pinnedDependencyEdgeRevisionMap,
    ...(params.pinnedAlignmentRevisionMap !== undefined
      ? { pinnedAlignmentRevisionMap: params.pinnedAlignmentRevisionMap }
      : {}),
    epics: params.epics,
    unassignedFeatures: params.unassignedFeatures,
    epicDependencies: graph.epicDependencies,
    crossRepoFlags: baseRevision.crossRepoFlags,
    conflicts,
    coverageSummary: {
      ...baseCoverage,
      crossRepoDependencyCount,
      blockingConflictCount
    },
    createdBy: editedBy,
    createdByActorType: params.actorType,
    createdAt: editedAt,
    changeSummary:
      params.changeSummary ?? `Founder revised roadmap from revision ${baseRevision.revisionNumber}`
  });

  const updatedRoadmap: ProductRoadmap = Object.freeze({
    ...roadmap,
    activeRevisionId: roadmap.approvedRevisionId ?? newRevision.id,
    pendingRevisionId: newRevision.id,
    latestRevisionNumber: newRevision.revisionNumber,
    version: roadmap.version + 1,
    updatedBy: editedBy,
    updatedAt: editedAt
  });

  return { roadmap: updatedRoadmap, revision: newRevision };
}
