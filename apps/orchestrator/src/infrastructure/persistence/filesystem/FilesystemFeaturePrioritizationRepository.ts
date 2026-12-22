import fs from 'node:fs/promises';
import path from 'node:path';
import {
  assertNonLegacyProductScope,
  createBusinessGoalId,
  createFeatureDependencyEdgeId,
  createFeatureDependencyEdgeRevisionId,
  createFeaturePriorityId,
  createFeaturePriorityRevisionId,
  createPriorityConflictId,
  createPriorityProposalRunId,
  createProductScope,
  type BusinessGoalId,
  type BusinessGoalLifecycleState,
  type FeatureDependencyEdge,
  type FeatureDependencyEdgeId,
  type FeatureDependencyEdgeRevision,
  type FeatureDependencyEdgeStatus,
  type FeatureId,
  type FeaturePriorityId,
  type FeaturePriorityRecord,
  type FeaturePriorityRevision,
  type FeaturePriorityRevisionId,
  type PriorityConflictId,
  type PriorityConflictRecord,
  type PriorityConflictStatus,
  type PriorityProposalRun,
  type PriorityProposalRunId,
  type ProductBusinessGoal,
  type ProductId
} from '@solutions-studio/domain';
import { OptimisticConcurrencyConflictError } from '../../../application/use-cases/ReconciliationErrors.js';
import type {
  FeaturePriorityWithRevisions,
  IFeaturePrioritizationRepository
} from '../../../application/ports/persistence/IFeaturePrioritizationRepository.js';
import { readJson, writeJsonAtomic } from './atomicFile.js';

function assertProductId(productId: ProductId): ProductId {
  return assertNonLegacyProductScope(createProductScope(productId)).productId;
}

async function listJsonFiles<T>(dir: string): Promise<T[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const out: T[] = [];
    for (const entry of entries) {
      if (entry.isFile() && entry.name.endsWith('.json')) {
        const parsed = await readJson<T>(path.join(dir, entry.name));
        if (parsed !== undefined) {
          out.push(parsed);
        }
      }
    }
    return out;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return [];
    }
    throw err;
  }
}

export class FilesystemFeaturePrioritizationRepository implements IFeaturePrioritizationRepository {
  constructor(private readonly baseDir: string) {}

  private productDir(productId: ProductId): string {
    const pid = assertProductId(productId);
    return path.join(this.baseDir, 'feature-prioritization', pid);
  }

  private goalPath(productId: ProductId, goalId: BusinessGoalId): string {
    return path.join(this.productDir(productId), 'goals', `${createBusinessGoalId(goalId)}.json`);
  }

  private runPath(productId: ProductId, runId: PriorityProposalRunId): string {
    return path.join(
      this.productDir(productId),
      'runs',
      `${createPriorityProposalRunId(runId)}.json`
    );
  }

  private priorityPath(productId: ProductId, priorityId: FeaturePriorityId): string {
    return path.join(
      this.productDir(productId),
      'priorities',
      `${createFeaturePriorityId(priorityId)}.json`
    );
  }

  private priorityRevisionPath(
    productId: ProductId,
    revisionId: FeaturePriorityRevisionId
  ): string {
    return path.join(
      this.productDir(productId),
      'priority-revisions',
      `${createFeaturePriorityRevisionId(revisionId)}.json`
    );
  }

  private edgePath(productId: ProductId, edgeId: FeatureDependencyEdgeId): string {
    return path.join(
      this.productDir(productId),
      'edges',
      `${createFeatureDependencyEdgeId(edgeId)}.json`
    );
  }

  private edgeRevisionPath(productId: ProductId, revisionId: string): string {
    return path.join(
      this.productDir(productId),
      'edge-revisions',
      `${createFeatureDependencyEdgeRevisionId(revisionId)}.json`
    );
  }

  private conflictPath(productId: ProductId, conflictId: PriorityConflictId): string {
    return path.join(
      this.productDir(productId),
      'conflicts',
      `${createPriorityConflictId(conflictId)}.json`
    );
  }

  async saveBusinessGoal(goal: ProductBusinessGoal): Promise<void> {
    await writeJsonAtomic(this.goalPath(goal.productId, goal.id), goal);
  }

  async updateBusinessGoal(goal: ProductBusinessGoal, expectedVersion?: number): Promise<void> {
    const filePath = this.goalPath(goal.productId, goal.id);
    const existing = await readJson<ProductBusinessGoal>(filePath);
    if (!existing) {
      throw new Error(`ProductBusinessGoal '${goal.id}' not found in product '${goal.productId}'`);
    }
    if (expectedVersion !== undefined && existing.version !== expectedVersion) {
      throw new OptimisticConcurrencyConflictError(
        `ProductBusinessGoal '${goal.id}' version conflict: expected ${expectedVersion}, actual ${existing.version}`
      );
    }
    await writeJsonAtomic(filePath, goal);
  }

  async getBusinessGoal(
    productId: ProductId,
    goalId: BusinessGoalId
  ): Promise<ProductBusinessGoal | undefined> {
    return readJson<ProductBusinessGoal>(this.goalPath(productId, goalId));
  }

  async listBusinessGoals(
    productId: ProductId,
    options?: { readonly lifecycleState?: BusinessGoalLifecycleState }
  ): Promise<readonly ProductBusinessGoal[]> {
    const items = await listJsonFiles<ProductBusinessGoal>(
      path.join(this.productDir(productId), 'goals')
    );
    const filtered =
      options?.lifecycleState !== undefined
        ? items.filter((g) => g.lifecycleState === options.lifecycleState)
        : items;
    filtered.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (a.createdAt !== b.createdAt) return a.createdAt.localeCompare(b.createdAt);
      return a.id.localeCompare(b.id);
    });
    return Object.freeze(filtered);
  }

  async saveProposalRun(run: PriorityProposalRun): Promise<void> {
    await writeJsonAtomic(this.runPath(run.productId, run.id), run);
  }

  async updateProposalRun(run: PriorityProposalRun): Promise<void> {
    await writeJsonAtomic(this.runPath(run.productId, run.id), run);
  }

  async getProposalRun(
    productId: ProductId,
    runId: PriorityProposalRunId
  ): Promise<PriorityProposalRun | undefined> {
    return readJson<PriorityProposalRun>(this.runPath(productId, runId));
  }

  async listProposalRuns(productId: ProductId): Promise<readonly PriorityProposalRun[]> {
    const runs = await listJsonFiles<PriorityProposalRun>(
      path.join(this.productDir(productId), 'runs')
    );
    runs.sort((a, b) => {
      if (a.createdAt !== b.createdAt) return b.createdAt.localeCompare(a.createdAt);
      return a.id.localeCompare(b.id);
    });
    return Object.freeze(runs);
  }

  async findLatestSucceededProposalRunByInputDigest(
    productId: ProductId,
    inputDigest: string
  ): Promise<PriorityProposalRun | undefined> {
    const runs = await this.listProposalRuns(productId);
    return runs.find((r) => r.inputDigest === inputDigest && r.status === 'succeeded');
  }

  async saveFeaturePriority(
    record: FeaturePriorityRecord,
    initialRevision: FeaturePriorityRevision
  ): Promise<void> {
    await writeJsonAtomic(
      this.priorityRevisionPath(record.productId, initialRevision.id),
      initialRevision
    );
    await writeJsonAtomic(this.priorityPath(record.productId, record.id), record);
  }

  async updateFeaturePriorityWithRevision(params: {
    readonly record: FeaturePriorityRecord;
    readonly newRevision?: FeaturePriorityRevision;
    readonly expectedVersion?: number;
  }): Promise<void> {
    const { record, newRevision, expectedVersion } = params;
    const filePath = this.priorityPath(record.productId, record.id);
    const existing = await readJson<FeaturePriorityRecord>(filePath);
    if (!existing) {
      throw new Error(
        `FeaturePriorityRecord '${record.id}' not found in product '${record.productId}'`
      );
    }
    if (expectedVersion !== undefined && existing.version !== expectedVersion) {
      throw new OptimisticConcurrencyConflictError(
        `FeaturePriorityRecord '${record.id}' version conflict: expected ${expectedVersion}, actual ${existing.version}`
      );
    }
    if (newRevision) {
      await writeJsonAtomic(
        this.priorityRevisionPath(record.productId, newRevision.id),
        newRevision
      );
    }
    await writeJsonAtomic(filePath, record);
  }

  async updateFeaturePrioritiesWithRevisions(
    items: readonly {
      readonly record: FeaturePriorityRecord;
      readonly newRevision?: FeaturePriorityRevision;
      readonly expectedVersion?: number;
    }[]
  ): Promise<void> {
    if (items.length === 0) return;

    const snapshots: { filePath: string; previous: FeaturePriorityRecord }[] = [];
    for (const { record, expectedVersion } of items) {
      const filePath = this.priorityPath(record.productId, record.id);
      const existing = await readJson<FeaturePriorityRecord>(filePath);
      if (!existing) {
        throw new Error(
          `FeaturePriorityRecord '${record.id}' not found in product '${record.productId}'`
        );
      }
      if (expectedVersion !== undefined && existing.version !== expectedVersion) {
        throw new OptimisticConcurrencyConflictError(
          `FeaturePriorityRecord '${record.id}' version conflict: expected ${expectedVersion}, actual ${existing.version}`
        );
      }
      snapshots.push({ filePath, previous: existing });
    }

    const writtenRevisions: string[] = [];
    try {
      for (const { record, newRevision } of items) {
        if (newRevision) {
          const revPath = this.priorityRevisionPath(record.productId, newRevision.id);
          await writeJsonAtomic(revPath, newRevision);
          writtenRevisions.push(revPath);
        }
        await writeJsonAtomic(this.priorityPath(record.productId, record.id), record);
      }
    } catch (err) {
      for (const { filePath, previous } of snapshots) {
        await writeJsonAtomic(filePath, previous).catch(() => undefined);
      }
      for (const revPath of writtenRevisions) {
        await fs.unlink(revPath).catch(() => undefined);
      }
      throw err;
    }
  }

  private async hydratePriority(
    productId: ProductId,
    record: FeaturePriorityRecord
  ): Promise<FeaturePriorityWithRevisions> {
    const activeRevision = await this.getFeaturePriorityRevision(
      productId,
      record.activeRevisionId
    );
    if (!activeRevision) {
      throw new Error(`Missing activeRevision '${record.activeRevisionId}' for '${record.id}'`);
    }
    const pendingRevision = record.pendingRevisionId
      ? await this.getFeaturePriorityRevision(productId, record.pendingRevisionId)
      : undefined;
    const latestAiRevision = record.latestAiRevisionId
      ? await this.getFeaturePriorityRevision(productId, record.latestAiRevisionId)
      : undefined;
    return Object.freeze({
      record,
      activeRevision,
      ...(pendingRevision ? { pendingRevision } : {}),
      ...(latestAiRevision ? { latestAiRevision } : {})
    });
  }

  async getFeaturePriorityByFeatureId(
    productId: ProductId,
    featureId: FeatureId
  ): Promise<FeaturePriorityWithRevisions | undefined> {
    const records = await listJsonFiles<FeaturePriorityRecord>(
      path.join(this.productDir(productId), 'priorities')
    );
    const match = records.find((r) => r.featureId === featureId);
    return match ? this.hydratePriority(productId, match) : undefined;
  }

  async getFeaturePriorityById(
    productId: ProductId,
    priorityId: FeaturePriorityId
  ): Promise<FeaturePriorityWithRevisions | undefined> {
    const record = await readJson<FeaturePriorityRecord>(this.priorityPath(productId, priorityId));
    return record ? this.hydratePriority(productId, record) : undefined;
  }

  async listFeaturePriorities(
    productId: ProductId
  ): Promise<readonly FeaturePriorityWithRevisions[]> {
    const records = await listJsonFiles<FeaturePriorityRecord>(
      path.join(this.productDir(productId), 'priorities')
    );
    records.sort((a, b) => a.featureId.localeCompare(b.featureId));
    const out: FeaturePriorityWithRevisions[] = [];
    for (const r of records) {
      out.push(await this.hydratePriority(productId, r));
    }
    return Object.freeze(out);
  }

  async listFeaturePriorityRevisions(
    productId: ProductId,
    priorityId: FeaturePriorityId
  ): Promise<readonly FeaturePriorityRevision[]> {
    const revisions = await listJsonFiles<FeaturePriorityRevision>(
      path.join(this.productDir(productId), 'priority-revisions')
    );
    const filtered = revisions.filter((r) => r.priorityId === priorityId);
    filtered.sort((a, b) => b.revisionNumber - a.revisionNumber);
    return Object.freeze(filtered);
  }

  async getFeaturePriorityRevision(
    productId: ProductId,
    revisionId: FeaturePriorityRevisionId
  ): Promise<FeaturePriorityRevision | undefined> {
    return readJson<FeaturePriorityRevision>(this.priorityRevisionPath(productId, revisionId));
  }

  async saveDependencyEdge(
    edge: FeatureDependencyEdge,
    initialRevision: FeatureDependencyEdgeRevision
  ): Promise<void> {
    await writeJsonAtomic(
      this.edgeRevisionPath(edge.productId, initialRevision.id),
      initialRevision
    );
    await writeJsonAtomic(this.edgePath(edge.productId, edge.id), edge);
  }

  async updateDependencyEdgeWithRevision(params: {
    readonly edge: FeatureDependencyEdge;
    readonly newRevision: FeatureDependencyEdgeRevision;
    readonly expectedVersion?: number;
  }): Promise<void> {
    const { edge, newRevision, expectedVersion } = params;
    const filePath = this.edgePath(edge.productId, edge.id);
    const existing = await readJson<FeatureDependencyEdge>(filePath);
    if (!existing) {
      throw new Error(
        `FeatureDependencyEdge '${edge.id}' not found in product '${edge.productId}'`
      );
    }
    if (expectedVersion !== undefined && existing.version !== expectedVersion) {
      throw new OptimisticConcurrencyConflictError(
        `FeatureDependencyEdge '${edge.id}' version conflict: expected ${expectedVersion}, actual ${existing.version}`
      );
    }
    await writeJsonAtomic(this.edgeRevisionPath(edge.productId, newRevision.id), newRevision);
    await writeJsonAtomic(filePath, edge);
  }

  async getDependencyEdge(
    productId: ProductId,
    edgeId: FeatureDependencyEdgeId
  ): Promise<FeatureDependencyEdge | undefined> {
    return readJson<FeatureDependencyEdge>(this.edgePath(productId, edgeId));
  }

  async listDependencyEdges(
    productId: ProductId,
    options?: { readonly statuses?: readonly FeatureDependencyEdgeStatus[] }
  ): Promise<readonly FeatureDependencyEdge[]> {
    const edges = await listJsonFiles<FeatureDependencyEdge>(
      path.join(this.productDir(productId), 'edges')
    );
    const filtered =
      options?.statuses && options.statuses.length > 0
        ? edges.filter((e) => options.statuses!.includes(e.status))
        : edges;
    filtered.sort((a, b) => {
      const c1 = a.prerequisiteFeatureId.localeCompare(b.prerequisiteFeatureId);
      if (c1 !== 0) return c1;
      const c2 = a.dependentFeatureId.localeCompare(b.dependentFeatureId);
      if (c2 !== 0) return c2;
      const c3 = a.edgeType.localeCompare(b.edgeType);
      if (c3 !== 0) return c3;
      return a.id.localeCompare(b.id);
    });
    return Object.freeze(filtered);
  }

  async listDependencyEdgeRevisions(
    productId: ProductId,
    edgeId: FeatureDependencyEdgeId
  ): Promise<readonly FeatureDependencyEdgeRevision[]> {
    const revisions = await listJsonFiles<FeatureDependencyEdgeRevision>(
      path.join(this.productDir(productId), 'edge-revisions')
    );
    const filtered = revisions.filter((r) => r.edgeId === edgeId);
    filtered.sort((a, b) => b.revisionNumber - a.revisionNumber);
    return Object.freeze(filtered);
  }

  async savePriorityConflict(conflict: PriorityConflictRecord): Promise<void> {
    await writeJsonAtomic(this.conflictPath(conflict.productId, conflict.id), conflict);
  }

  async updatePriorityConflict(
    conflict: PriorityConflictRecord,
    expectedVersion?: number
  ): Promise<void> {
    const filePath = this.conflictPath(conflict.productId, conflict.id);
    const existing = await readJson<PriorityConflictRecord>(filePath);
    if (!existing) {
      throw new Error(
        `PriorityConflictRecord '${conflict.id}' not found in product '${conflict.productId}'`
      );
    }
    if (expectedVersion !== undefined && existing.version !== expectedVersion) {
      throw new OptimisticConcurrencyConflictError(
        `PriorityConflictRecord '${conflict.id}' version conflict: expected ${expectedVersion}, actual ${existing.version}`
      );
    }
    await writeJsonAtomic(filePath, conflict);
  }

  async getPriorityConflict(
    productId: ProductId,
    conflictId: PriorityConflictId
  ): Promise<PriorityConflictRecord | undefined> {
    return readJson<PriorityConflictRecord>(this.conflictPath(productId, conflictId));
  }

  async listPriorityConflicts(
    productId: ProductId,
    options?: { readonly status?: PriorityConflictStatus }
  ): Promise<readonly PriorityConflictRecord[]> {
    const conflicts = await listJsonFiles<PriorityConflictRecord>(
      path.join(this.productDir(productId), 'conflicts')
    );
    const filtered =
      options?.status !== undefined
        ? conflicts.filter((c) => c.status === options.status)
        : conflicts;
    filtered.sort((a, b) => {
      if (a.createdAt !== b.createdAt) return b.createdAt.localeCompare(a.createdAt);
      return a.id.localeCompare(b.id);
    });
    return Object.freeze(filtered);
  }
}
