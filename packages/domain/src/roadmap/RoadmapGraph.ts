import type { ProductId, RegisteredRepositoryId } from '../product/ids.js';
import type { RegisteredRepository } from '../product/RegisteredRepository.js';
import type { ProductScope } from '../product/Scope.js';
import { assertNonLegacyProductScope, type FeatureLifecycleState } from './FeatureInventory.js';
import {
  isHardDependencyEdgeType,
  type FeatureDependencyEdge,
  type FeatureDependencyEdgeType
} from './FeatureDependencyGraph.js';
import type {
  FeatureDependencyEdgeId,
  FeatureDependencyEdgeRevisionId,
  FeatureId,
  FeatureRevisionId,
  RoadmapEpicId
} from './ids.js';
import { createFeatureId, createRoadmapConflictId, createRoadmapEpicDependencyId } from './ids.js';
import {
  CrossRepositoryBatchViolationError,
  DroppedAcceptedFeaturesError,
  DuplicateRoadmapFeatureMappingError,
  InvalidRoadmapError,
  InvalidRoadmapTargetRepositoryError,
  RoadmapDependencyCycleError,
  RoadmapSequenceInversionError,
  UnknownRoadmapFeatureError
} from './errors.js';
import {
  createRoadmapConflict,
  createRoadmapEpicDependency,
  type RoadmapConflict,
  type RoadmapCoverageSummary,
  type RoadmapEpic,
  type RoadmapEpicDependency,
  type RoadmapEpicDependencyKind,
  type RoadmapUnassignedFeature
} from './Roadmap.js';
import { sha256Hex } from './sha256.js';

export interface RoadmapCoverageInputFeature {
  readonly id: FeatureId;
  readonly productId: ProductId;
  readonly lifecycleState: FeatureLifecycleState;
  readonly isArchived?: boolean;
  readonly revisionId: FeatureRevisionId;
  readonly contentDigest: string;
  readonly isDeferredByPriority?: boolean;
}

export function validateRoadmapFeatureCoverage(params: {
  readonly productId: ProductId;
  readonly inputFeatures: readonly RoadmapCoverageInputFeature[];
  readonly epics: readonly RoadmapEpic[];
  readonly unassignedFeatures: readonly RoadmapUnassignedFeature[];
}): RoadmapCoverageSummary {
  const inputById = new Map<FeatureId, RoadmapCoverageInputFeature>();
  for (const feature of params.inputFeatures) {
    if (feature.productId !== params.productId) {
      throw new InvalidRoadmapError(
        `Input feature '${feature.id}' belongs to product '${feature.productId}', expected '${params.productId}'`
      );
    }
    inputById.set(feature.id, feature);
  }

  const assignedFeatureIds = new Set<FeatureId>();
  const unassignedFeatureIds = new Set<FeatureId>();
  const duplicateFeatureIds = new Set<FeatureId>();
  const unknownFeatureIds = new Set<FeatureId>();

  for (const epic of params.epics) {
    for (const mapping of epic.featureMappings) {
      if (!inputById.has(mapping.featureId)) {
        unknownFeatureIds.add(mapping.featureId);
      }
      if (assignedFeatureIds.has(mapping.featureId)) {
        duplicateFeatureIds.add(mapping.featureId);
      }
      assignedFeatureIds.add(mapping.featureId);
    }
  }

  for (const unassigned of params.unassignedFeatures) {
    if (!inputById.has(unassigned.featureId)) {
      unknownFeatureIds.add(unassigned.featureId);
    }
    if (
      assignedFeatureIds.has(unassigned.featureId) ||
      unassignedFeatureIds.has(unassigned.featureId)
    ) {
      duplicateFeatureIds.add(unassigned.featureId);
    }
    unassignedFeatureIds.add(unassigned.featureId);
  }

  if (unknownFeatureIds.size > 0) {
    const unknown = [...unknownFeatureIds].sort();
    throw new UnknownRoadmapFeatureError(
      `Roadmap references unknown feature(s): ${unknown.join(', ')}`,
      unknown
    );
  }

  if (duplicateFeatureIds.size > 0) {
    const duplicates = [...duplicateFeatureIds].sort();
    throw new DuplicateRoadmapFeatureMappingError(
      `Roadmap contains duplicate feature mapping(s): ${duplicates.join(', ')}`,
      duplicates
    );
  }

  const droppedFeatureIds: string[] = [];
  let acceptedFeatureCount = 0;
  let deferredFeatureCount = 0;
  let assignedAcceptedFeatureCount = 0;
  let unassignedAcceptedFeatureCount = 0;
  let deferredVisibleCount = 0;

  for (const feature of params.inputFeatures) {
    if (feature.isArchived) {
      continue;
    }
    const isAssigned = assignedFeatureIds.has(feature.id);
    const isUnassigned = unassignedFeatureIds.has(feature.id);

    if (feature.lifecycleState === 'deferred') {
      deferredFeatureCount += 1;
      if (isAssigned) {
        throw new InvalidRoadmapError(
          `Deferred feature '${feature.id}' must not be assigned to an epic; place it in unassignedFeatures`
        );
      }
      if (!isUnassigned) {
        droppedFeatureIds.push(feature.id);
      } else {
        deferredVisibleCount += 1;
      }
      continue;
    }

    if (feature.lifecycleState === 'accepted') {
      acceptedFeatureCount += 1;
      if (!isAssigned && !isUnassigned) {
        droppedFeatureIds.push(feature.id);
      } else if (isAssigned) {
        assignedAcceptedFeatureCount += 1;
      } else {
        unassignedAcceptedFeatureCount += 1;
        if (feature.isDeferredByPriority) {
          deferredVisibleCount += 1;
        }
      }
    }
  }

  if (droppedFeatureIds.length > 0) {
    droppedFeatureIds.sort();
    throw new DroppedAcceptedFeaturesError(
      `Roadmap dropped ${droppedFeatureIds.length} input feature(s): ${droppedFeatureIds.join(', ')}`,
      droppedFeatureIds
    );
  }

  const executableEpicCount = params.epics.filter((e) => e.executability === 'executable').length;

  return Object.freeze({
    totalInputFeatures: acceptedFeatureCount + deferredFeatureCount,
    acceptedFeatureCount,
    deferredFeatureCount,
    assignedAcceptedFeatureCount,
    unassignedAcceptedFeatureCount,
    deferredVisibleCount,
    epicCount: params.epics.length,
    executableEpicCount,
    blockedEpicCount: params.epics.length - executableEpicCount,
    crossRepoDependencyCount: 0,
    blockingConflictCount: 0
  });
}

export function validateSingleRepoEpicTargets(
  epics: readonly RoadmapEpic[],
  activeRepositories: readonly RegisteredRepository[],
  productId: ProductId
): void {
  const activeRepoMap = new Map<RegisteredRepositoryId, RegisteredRepository>();
  for (const repo of activeRepositories) {
    if (repo.productId === productId && repo.status === 'ACTIVE') {
      activeRepoMap.set(repo.id, repo);
    }
  }

  for (const epic of epics) {
    if (epic.executability === 'executable') {
      if (!epic.targetRepositoryId || !epic.targetRepositorySlug) {
        throw new InvalidRoadmapTargetRepositoryError(
          `Executable epic '${epic.id}' must specify targetRepositoryId and targetRepositorySlug`,
          epic.id
        );
      }
      const repo = activeRepoMap.get(epic.targetRepositoryId);
      if (!repo) {
        throw new InvalidRoadmapTargetRepositoryError(
          `Executable epic '${epic.id}' targets repository '${epic.targetRepositoryId}' which is not an ACTIVE repository of product '${productId}'`,
          epic.id,
          epic.targetRepositoryId
        );
      }
      if (repo.repositorySlug !== epic.targetRepositorySlug) {
        throw new InvalidRoadmapTargetRepositoryError(
          `Executable epic '${epic.id}' targetRepositorySlug '${epic.targetRepositorySlug}' does not match registered repository slug '${repo.repositorySlug}'`,
          epic.id,
          epic.targetRepositoryId
        );
      }
    } else if (epic.targetRepositoryId !== undefined || epic.targetRepositorySlug !== undefined) {
      throw new InvalidRoadmapTargetRepositoryError(
        `Non-executable epic '${epic.id}' (${epic.executability}) must not carry a target repository`,
        epic.id,
        epic.targetRepositoryId
      );
    }
  }
}

export function validateEpicFeatureAlignmentConsistency(
  epics: readonly RoadmapEpic[],
  featureGapReposByFeatureId: ReadonlyMap<FeatureId, readonly RegisteredRepositoryId[]>
): void {
  for (const epic of epics) {
    if (epic.executability !== 'executable' || !epic.targetRepositoryId) {
      continue;
    }
    for (const mapping of epic.featureMappings) {
      const gapRepos = featureGapReposByFeatureId.get(mapping.featureId) ?? [];
      const conflictingRepo = gapRepos.find((rid) => rid !== epic.targetRepositoryId);
      if (conflictingRepo) {
        throw new InvalidRoadmapTargetRepositoryError(
          `Executable epic '${epic.id}' targets repository '${epic.targetRepositoryId}' but includes feature '${mapping.featureId}' aligned to '${conflictingRepo}'`,
          epic.id,
          epic.targetRepositoryId
        );
      }
    }
  }
}

export function validateExecutionBatchSingleRepo(
  epics: readonly RoadmapEpic[],
  epicDependencies: readonly RoadmapEpicDependency[] = []
): { readonly repositoryId: RegisteredRepositoryId; readonly repositorySlug: string } {
  if (epics.length === 0) {
    throw new CrossRepositoryBatchViolationError('Execution batch must contain at least one epic');
  }

  const epicIdSet = new Set<RoadmapEpicId>();
  const repoIds = new Set<RegisteredRepositoryId>();
  let resolvedSlug = '';

  for (const epic of epics) {
    epicIdSet.add(epic.id);
    if (
      epic.executability !== 'executable' ||
      !epic.targetRepositoryId ||
      !epic.targetRepositorySlug
    ) {
      throw new CrossRepositoryBatchViolationError(
        `Non-executable epic '${epic.id}' (${epic.executability}) cannot enter an execution batch`,
        [...repoIds]
      );
    }
    repoIds.add(epic.targetRepositoryId);
    resolvedSlug = epic.targetRepositorySlug;
  }

  if (repoIds.size > 1) {
    const sortedRepos = [...repoIds].sort();
    throw new CrossRepositoryBatchViolationError(
      `Cross-repository execution batch is forbidden: epics span multiple repositories (${sortedRepos.join(', ')})`,
      sortedRepos
    );
  }

  for (const dep of epicDependencies) {
    if (
      epicIdSet.has(dep.prerequisiteEpicId) &&
      epicIdSet.has(dep.dependentEpicId) &&
      (dep.isCrossRepository || !dep.canShareExecutionBatch)
    ) {
      throw new CrossRepositoryBatchViolationError(
        `Cross-repository dependency '${dep.id}' between '${dep.prerequisiteEpicId}' and '${dep.dependentEpicId}' forbids sharing an execution batch`,
        [...repoIds]
      );
    }
  }

  const [singleRepoId] = [...repoIds];
  return {
    repositoryId: singleRepoId!,
    repositorySlug: resolvedSlug
  };
}

export interface RoadmapEpicGraph {
  readonly scope: ProductScope;
  readonly epics: readonly RoadmapEpic[];
  readonly epicDependencies: readonly RoadmapEpicDependency[];
  readonly topologicalOrder: readonly RoadmapEpicId[];
  readonly conflicts: readonly RoadmapConflict[];
  readonly graphDigest: string;
}

function mapFeatureEdgeTypeToEpicKind(
  edgeType: FeatureDependencyEdgeType
): RoadmapEpicDependencyKind {
  switch (edgeType) {
    case 'enabling-capability':
      return 'enabling-capability';
    case 'data-or-contract':
      return 'data-or-contract';
    case 'policy-or-compliance':
      return 'policy-or-compliance';
    case 'hard-prerequisite':
    default:
      return 'hard-prerequisite';
  }
}

function deriveCrossRepoFlags(
  prereq: RoadmapEpic,
  dep: RoadmapEpic
): { readonly isCrossRepository: boolean; readonly canShareExecutionBatch: boolean } {
  if (
    prereq.executability !== 'executable' ||
    dep.executability !== 'executable' ||
    !prereq.targetRepositoryId ||
    !dep.targetRepositoryId ||
    prereq.targetRepositoryId !== dep.targetRepositoryId
  ) {
    return { isCrossRepository: true, canShareExecutionBatch: false };
  }
  return { isCrossRepository: false, canShareExecutionBatch: true };
}

function findEpicCycles(
  epicIds: readonly RoadmapEpicId[],
  edges: readonly RoadmapEpicDependency[]
): readonly (readonly RoadmapEpicId[])[] {
  const adjacency = new Map<RoadmapEpicId, RoadmapEpicId[]>();
  for (const id of epicIds) {
    adjacency.set(id, []);
  }
  for (const edge of edges) {
    adjacency.get(edge.prerequisiteEpicId)?.push(edge.dependentEpicId);
  }
  for (const neighbors of adjacency.values()) {
    neighbors.sort();
  }

  const state = new Map<RoadmapEpicId, 'unvisited' | 'visiting' | 'visited'>();
  const stack: RoadmapEpicId[] = [];
  const cycles: (readonly RoadmapEpicId[])[] = [];
  const seenSignatures = new Set<string>();

  function dfs(node: RoadmapEpicId): void {
    state.set(node, 'visiting');
    stack.push(node);

    for (const next of adjacency.get(node) ?? []) {
      const nextState = state.get(next) ?? 'unvisited';
      if (nextState === 'visiting') {
        const idx = stack.indexOf(next);
        const cycle = [...stack.slice(idx), next];
        const sig = cycle.join('->');
        if (!seenSignatures.has(sig)) {
          seenSignatures.add(sig);
          cycles.push(Object.freeze(cycle));
        }
      } else if (nextState === 'unvisited') {
        dfs(next);
      }
    }

    stack.pop();
    state.set(node, 'visited');
  }

  for (const id of [...epicIds].sort()) {
    if ((state.get(id) ?? 'unvisited') === 'unvisited') {
      dfs(id);
    }
  }

  return Object.freeze(cycles);
}

export function validateAndBuildRoadmapEpicGraph(params: {
  readonly scope: ProductScope;
  readonly epics: readonly RoadmapEpic[];
  readonly unassignedFeatures?: readonly RoadmapUnassignedFeature[];
  readonly explicitEpicDependencies?: readonly RoadmapEpicDependency[];
  readonly featureDependencyEdges?: readonly FeatureDependencyEdge[];
  readonly strict?: boolean;
}): RoadmapEpicGraph {
  const scope = assertNonLegacyProductScope(params.scope);
  const strict = params.strict ?? true;

  const epicById = new Map<RoadmapEpicId, RoadmapEpic>();
  const featureToEpic = new Map<FeatureId, RoadmapEpic>();

  for (const epic of params.epics) {
    epicById.set(epic.id, epic);
    for (const mapping of epic.featureMappings) {
      featureToEpic.set(mapping.featureId, epic);
    }
  }

  const unassignedFeatureIds = new Set<FeatureId>(
    (params.unassignedFeatures ?? []).map((u) => createFeatureId(u.featureId))
  );

  // Merge explicit and feature-projected epic dependencies keyed by prereq->dep
  const pairMap = new Map<
    string,
    {
      id: string;
      prerequisiteEpicId: RoadmapEpicId;
      dependentEpicId: RoadmapEpicId;
      kind: RoadmapEpicDependencyKind;
      rationale: string;
      edgeIds: Set<FeatureDependencyEdgeId>;
      edgeRevisionIds: Set<FeatureDependencyEdgeRevisionId>;
    }
  >();

  for (const dep of params.explicitEpicDependencies ?? []) {
    const prereq = epicById.get(dep.prerequisiteEpicId);
    const target = epicById.get(dep.dependentEpicId);
    if (!prereq || !target) {
      throw new InvalidRoadmapError(
        `RoadmapEpicDependency '${dep.id}' references unknown epic(s): '${dep.prerequisiteEpicId}' -> '${dep.dependentEpicId}'`
      );
    }
    const key = `${dep.prerequisiteEpicId}::${dep.dependentEpicId}`;
    const existing = pairMap.get(key);
    if (!existing) {
      pairMap.set(key, {
        id: dep.id,
        prerequisiteEpicId: dep.prerequisiteEpicId,
        dependentEpicId: dep.dependentEpicId,
        kind: dep.kind,
        rationale: dep.rationale,
        edgeIds: new Set(dep.derivedFromFeatureEdgeIds),
        edgeRevisionIds: new Set(dep.derivedFromFeatureEdgeRevisionIds)
      });
    } else {
      for (const eid of dep.derivedFromFeatureEdgeIds) existing.edgeIds.add(eid);
      for (const rid of dep.derivedFromFeatureEdgeRevisionIds) existing.edgeRevisionIds.add(rid);
    }
  }

  const conflicts: RoadmapConflict[] = [];

  for (const edge of params.featureDependencyEdges ?? []) {
    if (edge.productId !== scope.productId) {
      throw new InvalidRoadmapError(
        `FeatureDependencyEdge '${edge.id}' belongs to product '${edge.productId}', expected '${scope.productId}'`
      );
    }
    if (edge.status === 'rejected' || !isHardDependencyEdgeType(edge.edgeType)) {
      continue;
    }

    const prereqEpic = featureToEpic.get(edge.prerequisiteFeatureId);
    const depEpic = featureToEpic.get(edge.dependentFeatureId);

    if (!prereqEpic && depEpic && unassignedFeatureIds.has(edge.prerequisiteFeatureId)) {
      conflicts.push(
        createRoadmapConflict({
          id: createRoadmapConflictId(`conflict-unassigned-prereq-${edge.id}`),
          kind: 'unassigned-prerequisite-dependency',
          severity: 'blocking',
          message: `Epic '${depEpic.title}' (${depEpic.epicKey}) depends on unassigned/deferred prerequisite feature '${edge.prerequisiteFeatureId}' via ${edge.edgeType} edge '${edge.id}'.`,
          affectedEpicIds: [depEpic.id],
          affectedFeatureIds: [edge.prerequisiteFeatureId, edge.dependentFeatureId],
          affectedEdgeIds: [edge.id],
          remediationOptions: [
            `Assign prerequisite feature '${edge.prerequisiteFeatureId}' to an earlier foundation epic`,
            `Defer dependent feature '${edge.dependentFeatureId}' until prerequisite is scheduled`
          ]
        })
      );
      continue;
    }

    if (prereqEpic && depEpic && prereqEpic.id !== depEpic.id) {
      const key = `${prereqEpic.id}::${depEpic.id}`;
      const existing = pairMap.get(key);
      if (!existing) {
        pairMap.set(key, {
          id: `epic-dep-${prereqEpic.epicKey}-to-${depEpic.epicKey}`,
          prerequisiteEpicId: prereqEpic.id,
          dependentEpicId: depEpic.id,
          kind: mapFeatureEdgeTypeToEpicKind(edge.edgeType),
          rationale: `Derived from hard feature prerequisite '${edge.prerequisiteFeatureId}' -> '${edge.dependentFeatureId}' (${edge.edgeType})`,
          edgeIds: new Set([edge.id]),
          edgeRevisionIds: new Set([edge.activeRevisionId])
        });
      } else {
        existing.edgeIds.add(edge.id);
        existing.edgeRevisionIds.add(edge.activeRevisionId);
      }
    }
  }

  const normalizedDeps: RoadmapEpicDependency[] = [];
  for (const entry of [...pairMap.values()].sort((a, b) => a.id.localeCompare(b.id))) {
    const prereq = epicById.get(entry.prerequisiteEpicId)!;
    const dep = epicById.get(entry.dependentEpicId)!;
    const { isCrossRepository, canShareExecutionBatch } = deriveCrossRepoFlags(prereq, dep);
    normalizedDeps.push(
      createRoadmapEpicDependency({
        id: createRoadmapEpicDependencyId(entry.id),
        prerequisiteEpicId: entry.prerequisiteEpicId,
        dependentEpicId: entry.dependentEpicId,
        kind: entry.kind,
        isCrossRepository,
        canShareExecutionBatch,
        rationale: entry.rationale,
        derivedFromFeatureEdgeIds: [...entry.edgeIds].sort(),
        derivedFromFeatureEdgeRevisionIds: [...entry.edgeRevisionIds].sort()
      })
    );
  }

  const epicIds = params.epics.map((e) => e.id);
  const cycles = findEpicCycles(epicIds, normalizedDeps);
  if (cycles.length > 0) {
    if (strict) {
      throw new RoadmapDependencyCycleError(
        `Roadmap epic dependency graph contains ${cycles.length} cycle(s): ${cycles.map((c) => c.join(' -> ')).join('; ')}`,
        cycles
      );
    }
    const edgeLookup = new Map<string, RoadmapEpicDependency>();
    for (const d of normalizedDeps) {
      edgeLookup.set(`${d.prerequisiteEpicId}::${d.dependentEpicId}`, d);
    }
    cycles.forEach((cycle, idx) => {
      const featureInducedEdges: FeatureDependencyEdgeId[] = [];
      for (let i = 0; i < cycle.length - 1; i++) {
        const edge = edgeLookup.get(`${cycle[i]}::${cycle[i + 1]}`);
        if (edge) {
          featureInducedEdges.push(...edge.derivedFromFeatureEdgeIds);
        }
      }
      const isFeatureInduced = featureInducedEdges.length > 0;
      conflicts.push(
        createRoadmapConflict({
          id: createRoadmapConflictId(`conflict-epic-cycle-${idx + 1}`),
          kind: isFeatureInduced ? 'feature-induced-epic-cycle' : 'epic-dependency-cycle',
          severity: 'blocking',
          message: `Epic dependency cycle detected: ${cycle.join(' -> ')}`,
          affectedEpicIds: [...new Set(cycle)],
          affectedEdgeIds: [...new Set(featureInducedEdges)].sort(),
          cyclePath: cycle,
          remediationOptions: [
            'Split the conflicting feature(s) across separate prerequisite and follow-up epics',
            'Break or reverse one of the cyclic epic dependencies'
          ]
        })
      );
    });
  }

  // Sequence & release wave validation
  for (const dep of normalizedDeps) {
    const prereq = epicById.get(dep.prerequisiteEpicId)!;
    const target = epicById.get(dep.dependentEpicId)!;
    if (prereq.sequenceOrder >= target.sequenceOrder || prereq.releaseWave > target.releaseWave) {
      if (strict) {
        throw new RoadmapSequenceInversionError(
          `Epic '${prereq.id}' (seq=${prereq.sequenceOrder}, wave=${prereq.releaseWave}) must precede dependent epic '${target.id}' (seq=${target.sequenceOrder}, wave=${target.releaseWave})`,
          prereq.id,
          target.id
        );
      }
      conflicts.push(
        createRoadmapConflict({
          id: createRoadmapConflictId(`conflict-sequence-${prereq.epicKey}-${target.epicKey}`),
          kind: 'sequence-order-inversion',
          severity: 'blocking',
          message: `Sequence or release wave inversion: prerequisite epic '${prereq.title}' (seq ${prereq.sequenceOrder}, wave ${prereq.releaseWave}) is scheduled after dependent epic '${target.title}' (seq ${target.sequenceOrder}, wave ${target.releaseWave}).`,
          affectedEpicIds: [prereq.id, target.id],
          affectedEdgeIds: dep.derivedFromFeatureEdgeIds,
          remediationOptions: [
            `Schedule '${prereq.title}' in an earlier sequenceOrder and releaseWave <= ${target.releaseWave}`,
            `Move '${target.title}' to a later releaseWave`
          ]
        })
      );
    }
  }

  // Deterministic topological order (Kahn's algorithm, breaking ties by sequenceOrder then id)
  const inDegree = new Map<RoadmapEpicId, number>();
  const outgoing = new Map<RoadmapEpicId, RoadmapEpicId[]>();
  for (const epic of params.epics) {
    inDegree.set(epic.id, 0);
    outgoing.set(epic.id, []);
  }
  for (const dep of normalizedDeps) {
    inDegree.set(dep.dependentEpicId, (inDegree.get(dep.dependentEpicId) ?? 0) + 1);
    outgoing.get(dep.prerequisiteEpicId)?.push(dep.dependentEpicId);
  }

  const ready: RoadmapEpic[] = params.epics
    .filter((e) => (inDegree.get(e.id) ?? 0) === 0)
    .sort((a, b) => a.sequenceOrder - b.sequenceOrder || a.id.localeCompare(b.id));

  const topologicalOrder: RoadmapEpicId[] = [];
  while (ready.length > 0) {
    const current = ready.shift()!;
    topologicalOrder.push(current.id);
    for (const nextId of outgoing.get(current.id) ?? []) {
      const nextDeg = (inDegree.get(nextId) ?? 0) - 1;
      inDegree.set(nextId, nextDeg);
      if (nextDeg === 0) {
        const nextEpic = epicById.get(nextId)!;
        ready.push(nextEpic);
        ready.sort((a, b) => a.sequenceOrder - b.sequenceOrder || a.id.localeCompare(b.id));
      }
    }
  }

  const graphDigest = sha256Hex(
    JSON.stringify({
      productId: scope.productId,
      epics: [...params.epics]
        .sort((a, b) => a.sequenceOrder - b.sequenceOrder || a.id.localeCompare(b.id))
        .map((e) => ({
          id: e.id,
          epicKey: e.epicKey,
          targetRepositoryId: e.targetRepositoryId ?? null,
          sequenceOrder: e.sequenceOrder,
          releaseWave: e.releaseWave
        })),
      epicDependencies: normalizedDeps.map((d) => ({
        prerequisiteEpicId: d.prerequisiteEpicId,
        dependentEpicId: d.dependentEpicId,
        kind: d.kind,
        isCrossRepository: d.isCrossRepository,
        canShareExecutionBatch: d.canShareExecutionBatch
      })),
      topologicalOrder
    })
  );

  return Object.freeze({
    scope,
    epics: Object.freeze([...params.epics]),
    epicDependencies: Object.freeze(normalizedDeps),
    topologicalOrder: Object.freeze(topologicalOrder),
    conflicts: Object.freeze(conflicts),
    graphDigest
  });
}
