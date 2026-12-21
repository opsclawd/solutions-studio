import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import {
  createActorId,
  createAuthenticatedActor,
  createInstant,
  createProduct,
  createProductId,
  createProductScope,
  createRegisteredRepository,
  createRepositoryContextSnapshot,
  createSourceId
} from '@solutions-studio/domain';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { FilesystemObjectStore } from '../../../src/infrastructure/persistence/object-store/FilesystemObjectStore.js';
import { BackupService } from '../../../src/infrastructure/persistence/backup/BackupService.js';
import { RestoreService } from '../../../src/infrastructure/persistence/backup/RestoreService.js';
import {
  ImmutableRecordConflictError,
  type IRequirementsRepository
} from '../../../src/application/ports/persistence/IRequirementsRepository.js';
import type { IObjectStore } from '../../../src/application/ports/persistence/IObjectStore.js';
import {
  AssembleProductContextUseCase,
  GetContextManifestUseCase,
  ListContextManifestsUseCase
} from '../../../src/application/use-cases/product/ContextAssemblyUseCases.js';
import { ImportDesignArtifactUseCase } from '../../../src/application/use-cases/product/DesignArtifactUseCases.js';

interface AdapterHarness {
  readonly name: string;
  readonly repo: IRequirementsRepository;
  readonly objectStore: IObjectStore;
  reopen(): Promise<IRequirementsRepository>;
  cleanup(): Promise<void>;
}

async function createPostgresHarness(): Promise<AdapterHarness> {
  const pglite = new PGlite();
  const db = new PGliteDatabaseClient({ pgliteInstance: pglite });
  const runner = new SchemaMigrationRunner({ db });
  await runner.migrate();
  const objectStore = new InMemoryObjectStore();
  const repo = new PostgresRequirementsRepository({ db, objectStore });
  return {
    name: 'postgres',
    repo,
    objectStore,
    async reopen() {
      return new PostgresRequirementsRepository({ db, objectStore });
    },
    async cleanup() {
      await db.close().catch(() => {});
      await pglite.close().catch(() => {});
    }
  };
}

async function createFilesystemHarness(): Promise<AdapterHarness> {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-ctx-fs-'));
  const objectDir = path.join(tmpDir, 'objects');
  const storeDir = path.join(tmpDir, 'store');
  const objectStore = new FilesystemObjectStore({ baseDir: objectDir });
  const repo = new FilesystemRequirementsRepository({
    baseDir: storeDir,
    objectStore
  });
  return {
    name: 'filesystem',
    repo,
    objectStore,
    async reopen() {
      const reopenedObjects = new FilesystemObjectStore({ baseDir: objectDir });
      return new FilesystemRequirementsRepository({
        baseDir: storeDir,
        objectStore: reopenedObjects
      });
    },
    async cleanup() {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  };
}

const COMMIT_1 = '1'.repeat(40);
const COMMIT_2 = '2'.repeat(40);

function buildSnapshot(params: {
  id: string;
  productId: string;
  repositoryId: string;
  commitSha: string;
  sequenceNumber: number;
  previousSnapshotId?: string;
}) {
  const capturedAt = createInstant('2026-03-01T00:00:00.000Z');
  const fileHash = createHash('sha256').update(`file-${params.sequenceNumber}`).digest('hex');
  return createRepositoryContextSnapshot({
    id: params.id,
    productId: params.productId,
    repositoryId: params.repositoryId,
    provider: 'github',
    repositorySlug: 'acme/alpha',
    branch: 'main',
    commitSha: params.commitSha,
    sequenceNumber: params.sequenceNumber,
    ...(params.previousSnapshotId ? { previousSnapshotId: params.previousSnapshotId } : {}),
    capturedAt,
    capturedBy: 'founder-1',
    manifestDigest: createHash('sha256').update(params.id).digest('hex'),
    manifest: {
      commitSha: params.commitSha,
      selectionPolicyVersion: '1.0',
      treeEntryCount: 1,
      treeTruncated: false,
      omittedSecretPathCount: 0,
      collectedFiles: [
        {
          path: 'src/index.ts',
          blobSha: 'a'.repeat(40),
          contentHash: fileHash,
          byteCount: 42,
          lineCount: 2,
          category: 'source',
          untrusted: true
        }
      ],
      omissions: [],
      totalBytesRead: 42,
      bounds: {
        maxTreeEntries: 2000,
        maxFiles: 40,
        maxFileBytes: 131072,
        maxTotalBytes: 1048576,
        maxTrackerItems: 50
      },
      completeness: 'complete',
      mutableMetadata: {
        capturedAt,
        issues: {
          available: true,
          itemCount: 0,
          truncated: false,
          snapshotHash: 'e'.repeat(64),
          capturedAt,
          items: []
        },
        pullRequests: {
          available: true,
          itemCount: 0,
          truncated: false,
          snapshotHash: 'f'.repeat(64),
          capturedAt,
          items: []
        }
      },
      modelMetadata: { analysisMode: 'structural_only' }
    },
    capabilityMap: { entries: [], contradictions: [], evidenceGaps: [] },
    designEvidence: {
      status: 'missing',
      authorityDistinction: 'observed_repository_convention',
      designDocs: [],
      tokensAndThemes: [],
      componentLibraries: [],
      uiRoutes: [],
      visualAndInteractionTests: [],
      contradictions: [],
      missingSignals: ['design_docs']
    }
  });
}

describe.each([
  { label: 'PostgresRequirementsRepository', factory: createPostgresHarness },
  { label: 'FilesystemRequirementsRepository', factory: createFilesystemHarness }
])('ContextManifestPersistence ($label)', ({ factory }) => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('survives restart across multiple products, enforces immutability and product isolation, and resolves historical evidence after repo refresh', async () => {
    const harness = await factory();
    cleanups.push(() => harness.cleanup());

    const actor = createAuthenticatedActor({
      id: 'founder-1',
      name: 'Founder',
      actorType: 'human',
      capabilities: ['product:manage']
    });
    const prodA = createProductId('prod-a');
    const prodB = createProductId('prod-b');

    await harness.repo.saveProduct(
      createProduct({ id: prodA, name: 'Product A', slug: 'product-a', createdBy: actor.id })
    );
    await harness.repo.saveProduct(
      createProduct({ id: prodB, name: 'Product B', slug: 'product-b', createdBy: actor.id })
    );

    await harness.repo.captureSourceRevision({
      sourceId: createSourceId('src-a1'),
      sourceType: 'knowledge-document',
      title: 'Prod A Vision',
      category: 'business-strategy',
      markdownText: 'Product A v1 vision',
      scope: createProductScope(prodA),
      actorId: actor.id
    });
    await harness.repo.captureSourceRevision({
      sourceId: createSourceId('src-b1'),
      sourceType: 'knowledge-document',
      title: 'Prod B Vision',
      category: 'business-strategy',
      markdownText: 'Product B v1 vision',
      scope: createProductScope(prodB),
      actorId: actor.id
    });

    const repoA = createRegisteredRepository({
      id: 'repo-a',
      productId: prodA,
      provider: 'github',
      repositorySlug: 'acme/alpha',
      defaultBranch: 'main',
      registeredBy: actor.id,
      lastVerifiedCommitSha: COMMIT_1
    });
    await harness.repo.saveRegisteredRepository(repoA);
    const snap1 = buildSnapshot({
      id: 'snap-a1',
      productId: prodA,
      repositoryId: repoA.id,
      commitSha: COMMIT_1,
      sequenceNumber: 1
    });
    await harness.repo.saveRepositoryContextSnapshot(snap1);

    const importDesign = new ImportDesignArtifactUseCase(harness.repo);
    await importDesign.execute({
      productId: prodA,
      artifactKind: 'product-design-system',
      title: 'Alpha Design System',
      sourceTool: 'claude-design',
      files: [{ relativePath: 'DESIGN.md', bytes: Buffer.from('# Alpha DS', 'utf8') }],
      actorId: actor.id
    });

    const assemble = new AssembleProductContextUseCase(harness.repo);
    const savedA = await assemble.execute({
      productId: prodA,
      actorId: actor.id,
      persist: true,
      request: {
        operationType: 'requirements-compile',
        relevanceMode: 'deterministic',
        repositoryId: repoA.id,
        requireRepositorySnapshot: true,
        requireDesignArtifacts: true
      }
    });
    const savedB = await assemble.execute({
      productId: prodB,
      actorId: actor.id,
      persist: true,
      request: {
        operationType: 'discovery',
        relevanceMode: 'deterministic',
        requireRepositorySnapshot: false,
        requireDesignArtifacts: false
      }
    });

    // Immutability conflict on duplicate manifest ID
    await expect(harness.repo.saveContextManifest(savedA.manifest)).rejects.toThrow(
      ImmutableRecordConflictError
    );

    // Cross-product isolation
    expect(await harness.repo.getContextManifest(savedA.manifest.id, prodB)).toBeUndefined();
    const listB = await harness.repo.listContextManifests(prodB);
    expect(listB.map((m) => m.id)).toEqual([savedB.manifest.id]);

    // Mutate source & refresh repository snapshot in Product A
    await harness.repo.captureSourceRevision({
      sourceId: createSourceId('src-a1'),
      sourceType: 'knowledge-document',
      title: 'Prod A Vision',
      category: 'business-strategy',
      markdownText: 'Product A v2 updated vision',
      scope: createProductScope(prodA),
      actorId: actor.id
    });
    const snap2 = buildSnapshot({
      id: 'snap-a2',
      productId: prodA,
      repositoryId: repoA.id,
      commitSha: COMMIT_2,
      sequenceNumber: 2,
      previousSnapshotId: snap1.id
    });
    await harness.repo.saveRepositoryContextSnapshot(snap2);
    await harness.repo.updateRegisteredRepository({
      ...repoA,
      lastVerifiedCommitSha: COMMIT_2,
      lastObservedCommitSha: COMMIT_2
    });

    // Simulate process restart by reopening repository
    const reopenedRepo = await harness.reopen();
    const getUc = new GetContextManifestUseCase(reopenedRepo);
    const listUc = new ListContextManifestsUseCase(reopenedRepo);

    const histA = await getUc.execute({ productId: prodA, manifestId: savedA.manifest.id });
    expect(histA.evidence.sourceContents[0]?.content).toBe('Product A v1 vision');
    expect(histA.manifest.repositorySnapshot?.snapshotId).toBe(snap1.id);
    expect(histA.manifest.repositorySnapshot?.commitSha).toBe(COMMIT_1);
    expect(histA.staleness.isStale).toBe(true);
    expect(histA.staleness.repositoryStaleness?.reasons).toContain('SUPERSEDED_BY_NEWER_SNAPSHOT');
    expect(histA.staleness.repositoryStaleness?.reasons).toContain('COMMIT_SHA_CHANGED');

    const histBList = await listUc.execute({ productId: prodB });
    expect(histBList).toHaveLength(1);
    expect(histBList[0]?.staleness.isStale).toBe(false);
  }, 30000);
});

describe('ContextManifest Backup & Restore Round-Trip', () => {
  it('round-trips context_manifests through BackupService and RestoreService', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-ctx-backup-'));
    const pglite1 = new PGlite();
    const db1 = new PGliteDatabaseClient({ pgliteInstance: pglite1 });
    const pglite2 = new PGlite();
    const db2 = new PGliteDatabaseClient({ pgliteInstance: pglite2 });

    try {
      await new SchemaMigrationRunner({ db: db1 }).migrate();
      await new SchemaMigrationRunner({ db: db2 }).migrate();

      const obj1 = new InMemoryObjectStore();
      const repo1 = new PostgresRequirementsRepository({ db: db1, objectStore: obj1 });
      const actorId = createActorId('founder-backup');
      const productId = createProductId('prod-backup');

      await repo1.saveProduct(
        createProduct({
          id: productId,
          name: 'Backup Product',
          slug: 'backup-product',
          createdBy: actorId
        })
      );
      await repo1.captureSourceRevision({
        sourceId: createSourceId('src-bk-1'),
        sourceType: 'knowledge-document',
        title: 'Backup Spec',
        category: 'business-strategy',
        markdownText: 'Backup evidence content',
        scope: createProductScope(productId),
        actorId
      });

      const assemble = new AssembleProductContextUseCase(repo1);
      const saved = await assemble.execute({
        productId,
        actorId,
        persist: true,
        request: {
          operationType: 'requirements-compile',
          relevanceMode: 'deterministic',
          requireRepositorySnapshot: false,
          requireDesignArtifacts: false
        }
      });

      const backupDir = path.join(tmpDir, 'backup');
      const backupService = new BackupService({ db: db1, objectStore: obj1, targetDir: backupDir });
      const backupResult = await backupService.createBackup();
      expect(backupResult.tables.context_manifests?.count).toBe(1);

      const obj2 = new InMemoryObjectStore();
      const repo2 = new PostgresRequirementsRepository({ db: db2, objectStore: obj2 });
      const restoreService = new RestoreService({
        db: db2,
        objectStore: obj2,
        backupDir,
        repo: repo2
      });
      await restoreService.restore();

      const getUc = new GetContextManifestUseCase(repo2);
      const restored = await getUc.execute({
        productId,
        manifestId: saved.manifest.id
      });
      expect(restored.manifest.contextHash).toBe(saved.manifest.contextHash);
      expect(restored.evidence.sourceContents[0]?.content).toBe('Backup evidence content');
    } finally {
      await db1.close().catch(() => {});
      await pglite1.close().catch(() => {});
      await db2.close().catch(() => {});
      await pglite2.close().catch(() => {});
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  }, 30000);
});
