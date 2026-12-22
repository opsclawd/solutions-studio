import fs from 'node:fs/promises';
import path from 'node:path';
import {
  assertNonLegacyProductScope,
  canonicalizeFeaturePair,
  createProductScope,
  type FeatureExtractionRun,
  type FeatureExtractionRunId,
  type FeatureId,
  type FeatureInventoryItem,
  type FeatureOverlapCandidate,
  type FeatureOverlapId,
  type FeatureRevision,
  type FeatureRevisionId,
  type ProductId
} from '@solutions-studio/domain';
import {
  FeatureInventoryConcurrencyError,
  type FeatureInventoryListFilter,
  type FeatureOverlapListFilter,
  type IFeatureInventoryRepository
} from '../../../application/ports/persistence/IFeatureInventoryRepository.js';
import { ensureDir, readJson, writeJsonAtomic } from './atomicFile.js';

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

export class FilesystemFeatureInventoryRepository implements IFeatureInventoryRepository {
  constructor(private readonly baseDir: string) {}

  private productRoot(productId: ProductId): string {
    const validProductId = assertValidProductId(productId);
    return path.join(this.baseDir, 'feature-inventory', validProductId);
  }

  private runPath(productId: ProductId, runId: FeatureExtractionRunId): string {
    return path.join(this.productRoot(productId), 'runs', `${runId}.json`);
  }

  private featurePath(productId: ProductId, featureId: FeatureId): string {
    return path.join(this.productRoot(productId), 'features', `${featureId}.json`);
  }

  private revisionPath(productId: ProductId, revisionId: FeatureRevisionId): string {
    return path.join(this.productRoot(productId), 'revisions', `${revisionId}.json`);
  }

  private overlapPath(productId: ProductId, overlapId: FeatureOverlapId): string {
    return path.join(this.productRoot(productId), 'overlaps', `${overlapId}.json`);
  }

  async createExtractionRun(run: FeatureExtractionRun): Promise<FeatureExtractionRun> {
    await writeJsonAtomic(this.runPath(run.productId, run.id), run);
    return run;
  }

  async updateExtractionRun(run: FeatureExtractionRun): Promise<FeatureExtractionRun> {
    await writeJsonAtomic(this.runPath(run.productId, run.id), run);
    return run;
  }

  async getExtractionRun(
    productId: ProductId,
    runId: FeatureExtractionRunId
  ): Promise<FeatureExtractionRun | undefined> {
    return readJson<FeatureExtractionRun>(this.runPath(productId, runId));
  }

  async findSucceededExtractionRunByInputDigest(
    productId: ProductId,
    inputDigest: string
  ): Promise<FeatureExtractionRun | undefined> {
    const runs = await this.listExtractionRuns(productId, { limit: 500 });
    return runs.find((r) => r.inputDigest === inputDigest && r.status === 'succeeded');
  }

  async listExtractionRuns(
    productId: ProductId,
    filter?: { readonly limit?: number }
  ): Promise<readonly FeatureExtractionRun[]> {
    const dir = path.join(this.productRoot(productId), 'runs');
    const runs = await listJsonFiles<FeatureExtractionRun>(dir);
    runs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return runs.slice(0, filter?.limit ?? 50);
  }

  async createFeatureWithRevision(
    item: FeatureInventoryItem,
    initialRevision: FeatureRevision
  ): Promise<{ readonly item: FeatureInventoryItem; readonly revision: FeatureRevision }> {
    const productId = item.scope.productId;
    const existing = await this.getFeatureByStableKey(productId, item.stableKey);
    if (existing) {
      throw new Error(`Duplicate stableKey '${item.stableKey}' for product '${productId}'`);
    }
    await ensureDir(path.join(this.productRoot(productId), 'features'));
    await ensureDir(path.join(this.productRoot(productId), 'revisions'));
    await writeJsonAtomic(this.featurePath(productId, item.id), item);
    await writeJsonAtomic(this.revisionPath(productId, initialRevision.id), initialRevision);
    return { item, revision: initialRevision };
  }

  async appendFeatureRevisionAndUpdateItem(
    item: FeatureInventoryItem,
    newRevision: FeatureRevision,
    expectedVersion: number
  ): Promise<{ readonly item: FeatureInventoryItem; readonly revision: FeatureRevision }> {
    const productId = item.scope.productId;
    const current = await this.getFeature(productId, item.id);
    if (!current || current.version !== expectedVersion) {
      throw new FeatureInventoryConcurrencyError(item.id, expectedVersion);
    }
    await writeJsonAtomic(this.revisionPath(productId, newRevision.id), newRevision);
    await writeJsonAtomic(this.featurePath(productId, item.id), item);
    return { item, revision: newRevision };
  }

  async updateFeatureItem(
    item: FeatureInventoryItem,
    expectedVersion: number
  ): Promise<FeatureInventoryItem> {
    const productId = item.scope.productId;
    const current = await this.getFeature(productId, item.id);
    if (!current || current.version !== expectedVersion) {
      throw new FeatureInventoryConcurrencyError(item.id, expectedVersion);
    }
    await writeJsonAtomic(this.featurePath(productId, item.id), item);
    return item;
  }

  async getFeature(
    productId: ProductId,
    featureId: FeatureId
  ): Promise<FeatureInventoryItem | undefined> {
    return readJson<FeatureInventoryItem>(this.featurePath(productId, featureId));
  }

  async getFeatureByStableKey(
    productId: ProductId,
    stableKey: string
  ): Promise<FeatureInventoryItem | undefined> {
    const all = await listJsonFiles<FeatureInventoryItem>(
      path.join(this.productRoot(productId), 'features')
    );
    return all.find((item) => item.stableKey === stableKey);
  }

  async listFeatures(
    productId: ProductId,
    filter?: FeatureInventoryListFilter
  ): Promise<readonly FeatureInventoryItem[]> {
    const all = await listJsonFiles<FeatureInventoryItem>(
      path.join(this.productRoot(productId), 'features')
    );
    const filtered = all.filter((item) => {
      if (!filter?.includeArchived && item.archived) {
        return false;
      }
      if (filter?.lifecycleState && item.lifecycleState !== filter.lifecycleState) {
        return false;
      }
      return true;
    });
    filtered.sort((a, b) => {
      const cmp = a.createdAt.localeCompare(b.createdAt);
      return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
    });
    const offset = filter?.offset ?? 0;
    const limit = filter?.limit ?? 200;
    return filtered.slice(offset, offset + limit);
  }

  async getFeatureRevision(
    productId: ProductId,
    revisionId: FeatureRevisionId
  ): Promise<FeatureRevision | undefined> {
    return readJson<FeatureRevision>(this.revisionPath(productId, revisionId));
  }

  async listFeatureRevisions(
    productId: ProductId,
    featureId: FeatureId
  ): Promise<readonly FeatureRevision[]> {
    const all = await listJsonFiles<FeatureRevision>(
      path.join(this.productRoot(productId), 'revisions')
    );
    return all
      .filter((r) => r.featureId === featureId)
      .sort((a, b) => a.revisionNumber - b.revisionNumber);
  }

  async upsertOverlapCandidate(overlap: FeatureOverlapCandidate): Promise<FeatureOverlapCandidate> {
    const [sourceId, targetId] = canonicalizeFeaturePair(
      overlap.sourceFeatureId,
      overlap.targetFeatureId
    );
    const existingAll = await listJsonFiles<FeatureOverlapCandidate>(
      path.join(this.productRoot(overlap.productId), 'overlaps')
    );
    const existing = existingAll.find(
      (o) =>
        o.sourceFeatureId === sourceId &&
        o.targetFeatureId === targetId &&
        o.relationshipKind === overlap.relationshipKind
    );
    const toPersist: FeatureOverlapCandidate = existing
      ? {
          ...existing,
          detectionSource: overlap.detectionSource,
          similarityScore: overlap.similarityScore ?? existing.similarityScore,
          rationale: overlap.rationale,
          evidence: overlap.evidence,
          extractionRunId: overlap.extractionRunId ?? existing.extractionRunId
        }
      : {
          ...overlap,
          sourceFeatureId: sourceId,
          targetFeatureId: targetId
        };
    await writeJsonAtomic(this.overlapPath(overlap.productId, toPersist.id), toPersist);
    return toPersist;
  }

  async updateOverlapCandidate(overlap: FeatureOverlapCandidate): Promise<FeatureOverlapCandidate> {
    await writeJsonAtomic(this.overlapPath(overlap.productId, overlap.id), overlap);
    return overlap;
  }

  async getOverlapCandidate(
    productId: ProductId,
    overlapId: FeatureOverlapId
  ): Promise<FeatureOverlapCandidate | undefined> {
    return readJson<FeatureOverlapCandidate>(this.overlapPath(productId, overlapId));
  }

  async listOverlapCandidates(
    productId: ProductId,
    filter?: FeatureOverlapListFilter
  ): Promise<readonly FeatureOverlapCandidate[]> {
    const all = await listJsonFiles<FeatureOverlapCandidate>(
      path.join(this.productRoot(productId), 'overlaps')
    );
    const filtered = all.filter((o) => {
      if (filter?.status && o.status !== filter.status) {
        return false;
      }
      if (filter?.relationshipKind && o.relationshipKind !== filter.relationshipKind) {
        return false;
      }
      if (
        filter?.featureId &&
        o.sourceFeatureId !== filter.featureId &&
        o.targetFeatureId !== filter.featureId
      ) {
        return false;
      }
      return true;
    });
    filtered.sort((a, b) => {
      const cmp = b.detectedAt.localeCompare(a.detectedAt);
      return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
    });
    return filtered;
  }
}
