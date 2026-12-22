import fs from 'node:fs/promises';
import path from 'node:path';
import {
  assertNonLegacyProductScope,
  createCapabilityAlignmentRunId,
  createFeatureAlignmentId,
  createFeatureAlignmentRevisionId,
  createProductScope,
  createTrackerOverlapLinkId,
  type CapabilityAlignmentRun,
  type CapabilityAlignmentRunId,
  type FeatureAlignmentId,
  type FeatureAlignmentRecord,
  type FeatureAlignmentRevision,
  type FeatureAlignmentRevisionId,
  type FeatureId,
  type FeatureTrackerOverlapLink,
  type ProductId,
  type TrackerOverlapLinkId
} from '@solutions-studio/domain';
import {
  CapabilityAlignmentConcurrencyError,
  type FeatureAlignmentListFilter,
  type ICapabilityAlignmentRepository,
  type TrackerOverlapListFilter
} from '../../../application/ports/persistence/ICapabilityAlignmentRepository.js';
import { readJson, writeJsonAtomic } from './atomicFile.js';

function assertValidProductId(productId: ProductId): ProductId {
  const scope = assertNonLegacyProductScope(createProductScope(productId));
  return scope.productId;
}

async function listJsonFiles<T>(dir: string): Promise<T[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const results: T[] = [];
    for (const entry of entries) {
      if (entry.isFile() && entry.name.endsWith('.json')) {
        const parsed = await readJson<T>(path.join(dir, entry.name));
        if (parsed !== undefined) {
          results.push(parsed);
        }
      }
    }
    return results;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return [];
    }
    throw err;
  }
}

export class FilesystemCapabilityAlignmentRepository implements ICapabilityAlignmentRepository {
  constructor(private readonly baseDir: string) {}

  private productRoot(productId: ProductId): string {
    const validProductId = assertValidProductId(productId);
    return path.join(this.baseDir, 'capability-alignment', validProductId);
  }

  private runPath(productId: ProductId, runId: CapabilityAlignmentRunId): string {
    return path.join(
      this.productRoot(productId),
      'runs',
      `${createCapabilityAlignmentRunId(runId)}.json`
    );
  }

  private alignmentPath(productId: ProductId, alignmentId: FeatureAlignmentId): string {
    return path.join(
      this.productRoot(productId),
      'alignments',
      `${createFeatureAlignmentId(alignmentId)}.json`
    );
  }

  private revisionPath(productId: ProductId, revisionId: FeatureAlignmentRevisionId): string {
    return path.join(
      this.productRoot(productId),
      'revisions',
      `${createFeatureAlignmentRevisionId(revisionId)}.json`
    );
  }

  private overlapPath(productId: ProductId, overlapId: TrackerOverlapLinkId): string {
    return path.join(
      this.productRoot(productId),
      'tracker-overlaps',
      `${createTrackerOverlapLinkId(overlapId)}.json`
    );
  }

  async createAlignmentRun(run: CapabilityAlignmentRun): Promise<CapabilityAlignmentRun> {
    await writeJsonAtomic(this.runPath(run.productId, run.id), run);
    return run;
  }

  async updateAlignmentRun(run: CapabilityAlignmentRun): Promise<CapabilityAlignmentRun> {
    await writeJsonAtomic(this.runPath(run.productId, run.id), run);
    return run;
  }

  async getAlignmentRun(
    productId: ProductId,
    runId: CapabilityAlignmentRunId
  ): Promise<CapabilityAlignmentRun | undefined> {
    return readJson<CapabilityAlignmentRun>(this.runPath(productId, runId));
  }

  async findSucceededAlignmentRunByInputDigest(
    productId: ProductId,
    inputDigest: string
  ): Promise<CapabilityAlignmentRun | undefined> {
    const runs = await this.listAlignmentRuns(productId, { limit: 200 });
    return runs.find((run) => run.inputDigest === inputDigest && run.status === 'succeeded');
  }

  async listAlignmentRuns(
    productId: ProductId,
    filter?: { readonly limit?: number }
  ): Promise<readonly CapabilityAlignmentRun[]> {
    const runs = await listJsonFiles<CapabilityAlignmentRun>(
      path.join(this.productRoot(productId), 'runs')
    );
    runs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const limit = Math.min(Math.max(filter?.limit ?? 50, 1), 200);
    return runs.slice(0, limit);
  }

  async createAlignmentWithRevision(
    record: FeatureAlignmentRecord,
    initialRevision: FeatureAlignmentRevision
  ): Promise<{
    readonly record: FeatureAlignmentRecord;
    readonly revision: FeatureAlignmentRevision;
  }> {
    const existing = await this.getAlignmentByFeatureAndRepo(
      record.scope.productId,
      record.featureId,
      record.repositoryKey
    );
    if (existing) {
      throw new Error(
        `Alignment already exists for feature '${record.featureId}' and repository '${record.repositoryKey}'`
      );
    }
    await writeJsonAtomic(this.alignmentPath(record.scope.productId, record.id), record);
    await writeJsonAtomic(
      this.revisionPath(record.scope.productId, initialRevision.id),
      initialRevision
    );
    return { record, revision: initialRevision };
  }

  async appendAlignmentRevisionAndUpdateRecord(
    record: FeatureAlignmentRecord,
    newRevision: FeatureAlignmentRevision,
    expectedVersion: number
  ): Promise<{
    readonly record: FeatureAlignmentRecord;
    readonly revision: FeatureAlignmentRevision;
  }> {
    const current = await this.getAlignment(record.scope.productId, record.id);
    if (!current || current.version !== expectedVersion) {
      throw new CapabilityAlignmentConcurrencyError(record.id, expectedVersion);
    }
    await writeJsonAtomic(this.revisionPath(record.scope.productId, newRevision.id), newRevision);
    await writeJsonAtomic(this.alignmentPath(record.scope.productId, record.id), record);
    return { record, revision: newRevision };
  }

  async updateAlignmentRecord(
    record: FeatureAlignmentRecord,
    expectedVersion: number
  ): Promise<FeatureAlignmentRecord> {
    const current = await this.getAlignment(record.scope.productId, record.id);
    if (!current || current.version !== expectedVersion) {
      throw new CapabilityAlignmentConcurrencyError(record.id, expectedVersion);
    }
    await writeJsonAtomic(this.alignmentPath(record.scope.productId, record.id), record);
    return record;
  }

  async getAlignment(
    productId: ProductId,
    alignmentId: FeatureAlignmentId
  ): Promise<FeatureAlignmentRecord | undefined> {
    return readJson<FeatureAlignmentRecord>(this.alignmentPath(productId, alignmentId));
  }

  async getAlignmentByFeatureAndRepo(
    productId: ProductId,
    featureId: FeatureId,
    repositoryKey: string
  ): Promise<FeatureAlignmentRecord | undefined> {
    const all = await listJsonFiles<FeatureAlignmentRecord>(
      path.join(this.productRoot(productId), 'alignments')
    );
    return all.find((item) => item.featureId === featureId && item.repositoryKey === repositoryKey);
  }

  async listAlignmentsForFeature(
    productId: ProductId,
    featureId: FeatureId
  ): Promise<readonly FeatureAlignmentRecord[]> {
    const all = await listJsonFiles<FeatureAlignmentRecord>(
      path.join(this.productRoot(productId), 'alignments')
    );
    const filtered = all.filter((item) => item.featureId === featureId);
    filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return filtered;
  }

  async listAlignments(
    productId: ProductId,
    filter?: FeatureAlignmentListFilter
  ): Promise<readonly FeatureAlignmentRecord[]> {
    let items = await listJsonFiles<FeatureAlignmentRecord>(
      path.join(this.productRoot(productId), 'alignments')
    );
    if (filter?.repositoryId) {
      items = items.filter((item) => item.repositoryId === filter.repositoryId);
    }
    if (filter?.featureId) {
      items = items.filter((item) => item.featureId === filter.featureId);
    }
    items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const offset = Math.max(filter?.offset ?? 0, 0);
    const limit = Math.min(Math.max(filter?.limit ?? 100, 1), 500);
    return items.slice(offset, offset + limit);
  }

  async getAlignmentRevision(
    productId: ProductId,
    revisionId: FeatureAlignmentRevisionId
  ): Promise<FeatureAlignmentRevision | undefined> {
    return readJson<FeatureAlignmentRevision>(this.revisionPath(productId, revisionId));
  }

  async listAlignmentRevisions(
    productId: ProductId,
    alignmentId: FeatureAlignmentId
  ): Promise<readonly FeatureAlignmentRevision[]> {
    const all = await listJsonFiles<FeatureAlignmentRevision>(
      path.join(this.productRoot(productId), 'revisions')
    );
    const filtered = all.filter((rev) => rev.alignmentId === alignmentId);
    filtered.sort((a, b) => b.revisionNumber - a.revisionNumber);
    return filtered;
  }

  async upsertTrackerOverlapLink(
    link: FeatureTrackerOverlapLink
  ): Promise<FeatureTrackerOverlapLink> {
    const all = await listJsonFiles<FeatureTrackerOverlapLink>(
      path.join(this.productRoot(link.scope.productId), 'tracker-overlaps')
    );
    const existing = all.find(
      (item) =>
        item.featureId === link.featureId &&
        item.repositoryId === link.repositoryId &&
        item.trackerKind === link.trackerKind &&
        item.trackerNumber === link.trackerNumber
    );
    if (existing) {
      const merged: FeatureTrackerOverlapLink = Object.freeze({
        ...existing,
        alignmentId: link.alignmentId,
        ...(link.alignmentRunId ? { alignmentRunId: link.alignmentRunId } : {}),
        trackerTitle: link.trackerTitle,
        trackerState: link.trackerState,
        trackerUrl: link.trackerUrl,
        ...(link.trackerSnapshotHash ? { trackerSnapshotHash: link.trackerSnapshotHash } : {}),
        similarityScore: link.similarityScore,
        ...(existing.status === 'open'
          ? {
              relationshipKind: link.relationshipKind,
              detectionSource: link.detectionSource,
              ambiguous: link.ambiguous,
              rationale: link.rationale
            }
          : {}),
        updatedAt: link.updatedAt
      });
      await writeJsonAtomic(this.overlapPath(link.scope.productId, existing.id), merged);
      return merged;
    }
    await writeJsonAtomic(this.overlapPath(link.scope.productId, link.id), link);
    return link;
  }

  async updateTrackerOverlapLink(
    link: FeatureTrackerOverlapLink,
    expectedVersion: number
  ): Promise<FeatureTrackerOverlapLink> {
    const current = await this.getTrackerOverlapLink(link.scope.productId, link.id);
    if (!current || current.version !== expectedVersion) {
      throw new CapabilityAlignmentConcurrencyError(link.id, expectedVersion);
    }
    await writeJsonAtomic(this.overlapPath(link.scope.productId, link.id), link);
    return link;
  }

  async getTrackerOverlapLink(
    productId: ProductId,
    overlapId: TrackerOverlapLinkId
  ): Promise<FeatureTrackerOverlapLink | undefined> {
    return readJson<FeatureTrackerOverlapLink>(this.overlapPath(productId, overlapId));
  }

  async listTrackerOverlapLinks(
    productId: ProductId,
    filter?: TrackerOverlapListFilter
  ): Promise<readonly FeatureTrackerOverlapLink[]> {
    let items = await listJsonFiles<FeatureTrackerOverlapLink>(
      path.join(this.productRoot(productId), 'tracker-overlaps')
    );
    if (filter?.featureId) {
      items = items.filter((item) => item.featureId === filter.featureId);
    }
    if (filter?.repositoryId) {
      items = items.filter((item) => item.repositoryId === filter.repositoryId);
    }
    if (filter?.alignmentId) {
      items = items.filter((item) => item.alignmentId === filter.alignmentId);
    }
    if (filter?.status) {
      items = items.filter((item) => item.status === filter.status);
    }
    if (filter?.ambiguous !== undefined) {
      items = items.filter((item) => item.ambiguous === filter.ambiguous);
    }
    items.sort(
      (a, b) => b.similarityScore - a.similarityScore || b.updatedAt.localeCompare(a.updatedAt)
    );
    return items;
  }
}
