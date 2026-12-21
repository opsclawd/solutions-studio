import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import {
  createActorId,
  createAuthenticatedActor,
  createInitiative,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createProduct,
  createProductId,
  createProductScope
} from '@solutions-studio/domain';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { FilesystemObjectStore } from '../../../src/infrastructure/persistence/object-store/FilesystemObjectStore.js';
import { BackupService } from '../../../src/infrastructure/persistence/backup/BackupService.js';
import { RestoreService } from '../../../src/infrastructure/persistence/backup/RestoreService.js';
import { LocalStoreMigrationService } from '../../../src/infrastructure/persistence/migration/LocalStoreMigrationService.js';
import type { IRequirementsRepository } from '../../../src/application/ports/persistence/IRequirementsRepository.js';
import type { IObjectStore } from '../../../src/application/ports/persistence/IObjectStore.js';
import {
  ApproveDesignVisualIntentUseCase,
  ImportDesignArtifactUseCase
} from '../../../src/application/use-cases/product/DesignArtifactUseCases.js';
import { buildMinimalPng } from '../product/DesignPackageValidator.test.js';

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
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-design-fs-'));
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

describe.each([
  { label: 'PostgresRequirementsRepository', factory: createPostgresHarness },
  { label: 'FilesystemRequirementsRepository', factory: createFilesystemHarness }
])('$label — Design artifact persistence, restart survival & scope isolation', ({ factory }) => {
  let harness: AdapterHarness | undefined;

  afterEach(async () => {
    if (harness) {
      await harness.cleanup();
      harness = undefined;
    }
  });

  it('persists design artifacts, revisions, binary objects, survives reopen, and enforces cross-product isolation', async () => {
    harness = await factory();
    const { repo } = harness;
    const actor = createActorId('founder-1');
    const prodA = createProductId('PROD-A');
    const prodB = createProductId('PROD-B');
    const initA1 = createInitiativeId('INIT-A1');
    const initA2 = createInitiativeId('INIT-A2');

    await repo.saveProduct(
      createProduct({
        id: prodA,
        name: 'Product A',
        slug: 'prod-a',
        createdAt: createInstant('2026-01-01T00:00:00.000Z'),
        createdBy: actor
      })
    );
    await repo.saveProduct(
      createProduct({
        id: prodB,
        name: 'Product B',
        slug: 'prod-b',
        createdAt: createInstant('2026-01-01T00:00:00.000Z'),
        createdBy: actor
      })
    );
    await repo.saveInitiative(
      createInitiative({
        id: initA1,
        productId: prodA,
        name: 'Initiative A1',
        slug: 'init-a1',
        createdAt: createInstant('2026-01-01T00:00:00.000Z'),
        createdBy: actor
      })
    );
    await repo.saveInitiative(
      createInitiative({
        id: initA2,
        productId: prodA,
        name: 'Initiative A2',
        slug: 'init-a2',
        createdAt: createInstant('2026-01-01T00:00:00.000Z'),
        createdBy: actor
      })
    );

    const importUseCase = new ImportDesignArtifactUseCase(repo);
    const pngBytes = buildMinimalPng(200, 100);
    const sysRes = await importUseCase.execute({
      productId: prodA,
      artifactKind: 'product-design-system',
      title: 'Product A Design System',
      sourceTool: 'claude-design',
      files: [
        { relativePath: 'DESIGN.md', bytes: Buffer.from('# Design Rules\nUse 8px grid', 'utf8') },
        { relativePath: 'tokens/swatch.png', bytes: pngBytes }
      ],
      actorId: actor
    });

    const pkgRes = await importUseCase.execute({
      productId: prodA,
      initiativeId: initA1,
      artifactKind: 'initiative-design-package',
      title: 'Init A1 Checkout',
      sourceTool: 'google-stitch',
      pinnedProductDesignSystem: {
        designArtifactId: sysRes.artifact.id,
        revisionId: sysRes.revision.id,
        revisionNumber: 1,
        manifestDigest: sysRes.revision.manifestDigest
      },
      screens: [{ screenId: 'checkout', label: 'Checkout', assetPaths: ['screens/checkout.png'] }],
      files: [
        { relativePath: 'screens/checkout.png', bytes: pngBytes },
        { relativePath: 'ref/checkout.html', bytes: Buffer.from('<main>Checkout</main>', 'utf8') }
      ],
      actorId: actor
    });

    // Same PNG in Product B must get its own scoped object key (no cross-product sharing)
    const prodBRes = await importUseCase.execute({
      productId: prodB,
      artifactKind: 'product-design-system',
      title: 'Product B System',
      sourceTool: 'manual',
      files: [{ relativePath: 'tokens/swatch.png', bytes: pngBytes }],
      actorId: actor
    });

    expect(await repo.countDesignArtifactsInProduct(prodA)).toBe(2);
    expect(await repo.countDesignArtifactsInProduct(prodB)).toBe(1);

    // Cross-product lookup returns undefined
    expect(await repo.getDesignArtifact(sysRes.artifact.id, prodB)).toBeUndefined();
    expect(
      await repo.getDesignArtifactRevision(sysRes.revision.id, createProductScope(prodB))
    ).toBeUndefined();
    expect(
      await repo.getDesignArtifactRevision(pkgRes.revision.id, createInitiativeScope(prodA, initA2))
    ).toBeUndefined();

    const prodAObjKey = sysRes.revision.assets.find(
      (a) => a.relativePath === 'tokens/swatch.png'
    )!.objectKey;
    const prodBObjKey = prodBRes.revision.assets[0]!.objectKey;
    expect(prodAObjKey).not.toBe(prodBObjKey);
    expect(
      await repo.findScopedBinaryObjectByKey(prodAObjKey, createProductScope(prodB))
    ).toBeUndefined();

    // Digest lookup works
    const foundByDigest = await repo.findDesignArtifactRevisionByDigest(
      sysRes.artifact.id,
      sysRes.revision.manifestDigest
    );
    expect(foundByDigest?.id).toBe(sysRes.revision.id);

    // Approve visual intent and verify persistence update
    const approveUseCase = new ApproveDesignVisualIntentUseCase(repo);
    const approved = await approveUseCase.execute({
      productId: prodA,
      designArtifactId: sysRes.artifact.id,
      revisionId: sysRes.revision.id,
      rationale: 'Approved for Q1',
      actor: createAuthenticatedActor({
        id: actor,
        name: 'Founder',
        actorType: 'human',
        capabilities: ['product:manage']
      })
    });
    expect(approved.artifact.approvedRevisionId).toBe(sysRes.revision.id);

    // Reopen repository (restart simulation) and verify everything survives
    const reopenedRepo = await harness.reopen();
    const loadedSys = await reopenedRepo.getDesignArtifact(sysRes.artifact.id, prodA);
    expect(loadedSys?.approvedRevisionId).toBe(sysRes.revision.id);
    const loadedRevs = await reopenedRepo.listDesignArtifactRevisions(
      sysRes.artifact.id,
      createProductScope(prodA)
    );
    expect(loadedRevs).toHaveLength(1);
    expect(loadedRevs[0]?.visualIntentStatus).toBe('APPROVED_VISUAL_INTENT');

    const initA1List = await reopenedRepo.listDesignArtifacts(prodA, { initiativeId: initA1 });
    expect(initA1List.map((a) => a.id)).toContain(pkgRes.artifact.id);
    const initA2List = await reopenedRepo.listDesignArtifacts(prodA, { initiativeId: initA2 });
    expect(initA2List.map((a) => a.id)).not.toContain(pkgRes.artifact.id);

    // Verify stored binary bytes match original PNG
    const pngAsset = pkgRes.revision.assets.find((a) => a.relativePath === 'screens/checkout.png')!;
    const pkgScope = createInitiativeScope(prodA, initA1);
    const pngRecord = await reopenedRepo.findScopedBinaryObjectByKey(pngAsset.objectKey, pkgScope);
    expect(pngRecord).toBeDefined();
    const loadedBytes = await reopenedRepo.getScopedBinaryObjectContent(pngRecord!.id, pkgScope);
    expect(new Uint8Array(loadedBytes!.content)).toEqual(pngBytes);
  });
});

describe('Design artifacts — BackupService, RestoreService & LocalStoreMigrationService', () => {
  let tmpDir: string;
  let pgliteA: PGlite;
  let dbA: PGliteDatabaseClient;
  let pgliteB: PGlite;
  let dbB: PGliteDatabaseClient;

  afterEach(async () => {
    await dbA?.close().catch(() => {});
    await pgliteA?.close().catch(() => {});
    await dbB?.close().catch(() => {});
    await pgliteB?.close().catch(() => {});
    if (tmpDir) {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('backs up and restores design_artifacts, design_artifact_revisions, companion sources, and binary objects', async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-design-dr-'));
    pgliteA = new PGlite();
    dbA = new PGliteDatabaseClient({ pgliteInstance: pgliteA });
    await new SchemaMigrationRunner({ db: dbA }).migrate();
    const objStoreA = new InMemoryObjectStore();
    const repoA = new PostgresRequirementsRepository({ db: dbA, objectStore: objStoreA });

    const actor = createActorId('founder-dr');
    const prodId = createProductId('PROD-DR');
    const initId = createInitiativeId('INIT-DR');
    await repoA.saveProduct(
      createProduct({
        id: prodId,
        name: 'DR Product',
        slug: 'dr-product',
        createdAt: createInstant('2026-01-01T00:00:00.000Z'),
        createdBy: actor
      })
    );
    await repoA.saveInitiative(
      createInitiative({
        id: initId,
        productId: prodId,
        name: 'DR Initiative',
        slug: 'dr-init',
        createdAt: createInstant('2026-01-01T00:00:00.000Z'),
        createdBy: actor
      })
    );

    const importUseCase = new ImportDesignArtifactUseCase(repoA);
    const pngBytes = buildMinimalPng(80, 60);
    const sys = await importUseCase.execute({
      productId: prodId,
      artifactKind: 'product-design-system',
      title: 'DR Design System',
      sourceTool: 'claude-design',
      files: [{ relativePath: 'DESIGN.md', bytes: Buffer.from('# DR Rules', 'utf8') }],
      actorId: actor
    });
    const pkg = await importUseCase.execute({
      productId: prodId,
      initiativeId: initId,
      artifactKind: 'initiative-design-package',
      title: 'DR Package',
      sourceTool: 'google-stitch',
      screens: [{ screenId: 'main', label: 'Main', assetPaths: ['main.png'] }],
      files: [{ relativePath: 'main.png', bytes: pngBytes }],
      actorId: actor
    });

    const backupDir = path.join(tmpDir, 'backup');
    const backupService = new BackupService({
      db: dbA,
      objectStore: objStoreA,
      targetDir: backupDir
    });
    const manifest = await backupService.createBackup();
    expect(manifest.tables.design_artifacts.count).toBe(2);
    expect(manifest.tables.design_artifact_revisions.count).toBe(2);

    // Restore into a fresh PostgreSQL + ObjectStore instance
    pgliteB = new PGlite();
    dbB = new PGliteDatabaseClient({ pgliteInstance: pgliteB });
    await new SchemaMigrationRunner({ db: dbB }).migrate();
    const objStoreB = new InMemoryObjectStore();
    const repoB = new PostgresRequirementsRepository({ db: dbB, objectStore: objStoreB });
    const restoreService = new RestoreService({
      db: dbB,
      objectStore: objStoreB,
      backupDir,
      repo: repoB
    });
    const report = await restoreService.restore();
    expect(report.verified).toBe(true);
    const restoredSys = await repoB.getDesignArtifact(sys.artifact.id, prodId);
    const restoredPkg = await repoB.getDesignArtifact(pkg.artifact.id, prodId);
    expect(restoredSys?.title).toBe('DR Design System');
    expect(restoredPkg?.title).toBe('DR Package');

    const restoredRev = await repoB.getDesignArtifactRevision(
      pkg.revision.id,
      createInitiativeScope(prodId, initId)
    );
    expect(restoredRev?.manifestDigest).toBe(pkg.revision.manifestDigest);
    const pkgScope = createInitiativeScope(prodId, initId);
    const restoredObj = await repoB.findScopedBinaryObjectByKey(
      pkg.revision.assets[0]!.objectKey,
      pkgScope
    );
    expect(restoredObj).toBeDefined();
    const restoredBytes = await repoB.getScopedBinaryObjectContent(restoredObj!.id, pkgScope);
    expect(new Uint8Array(restoredBytes!.content)).toEqual(pngBytes);
  });

  it('migrates design artifacts and revisions from filesystem store to PostgreSQL idempotently', async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-design-mig-'));
    const fsRepo = new FilesystemRequirementsRepository({
      baseDir: tmpDir
    });

    const actor = createActorId('founder-mig');
    const prodId = createProductId('PROD-MIG');
    const initId = createInitiativeId('INIT-MIG');
    await fsRepo.saveProduct(
      createProduct({
        id: prodId,
        name: 'Mig Product',
        slug: 'mig-product',
        createdAt: createInstant('2026-01-01T00:00:00.000Z'),
        createdBy: actor
      })
    );
    await fsRepo.saveInitiative(
      createInitiative({
        id: initId,
        productId: prodId,
        name: 'Mig Initiative',
        slug: 'mig-init',
        createdAt: createInstant('2026-01-01T00:00:00.000Z'),
        createdBy: actor
      })
    );

    const importUseCase = new ImportDesignArtifactUseCase(fsRepo);
    const pngBytes = buildMinimalPng(100, 100);
    const sys = await importUseCase.execute({
      productId: prodId,
      artifactKind: 'product-design-system',
      title: 'Mig System',
      sourceTool: 'manual',
      files: [{ relativePath: 'DESIGN.md', bytes: Buffer.from('# Mig Rules', 'utf8') }],
      actorId: actor
    });
    const pkg = await importUseCase.execute({
      productId: prodId,
      initiativeId: initId,
      artifactKind: 'initiative-design-package',
      title: 'Mig Package',
      sourceTool: 'claude-design',
      screens: [{ screenId: 'home', label: 'Home', assetPaths: ['home.png'] }],
      files: [{ relativePath: 'home.png', bytes: pngBytes }],
      actorId: actor
    });

    pgliteA = new PGlite();
    dbA = new PGliteDatabaseClient({ pgliteInstance: pgliteA });
    await new SchemaMigrationRunner({ db: dbA }).migrate();
    const pgObjectStore = new InMemoryObjectStore();
    const pgRepo = new PostgresRequirementsRepository({ db: dbA, objectStore: pgObjectStore });

    const migrationService = new LocalStoreMigrationService({
      sourceDir: tmpDir,
      targetRepo: pgRepo,
      targetDb: dbA,
      targetObjectStore: pgObjectStore
    });

    const firstReport = await migrationService.migrate();
    expect(firstReport.verified).toBe(true);
    expect(firstReport.recordCounts.designArtifacts).toBe(2);
    expect(firstReport.recordCounts.designArtifactRevisions).toBe(2);

    // Idempotent second run
    const secondReport = await migrationService.migrate();
    expect(secondReport.verified).toBe(true);
    expect(secondReport.recordCounts.designArtifacts).toBe(2);
    expect(secondReport.recordCounts.designArtifactRevisions).toBe(2);

    const migratedSys = await pgRepo.getDesignArtifact(sys.artifact.id, prodId);
    const migratedPkg = await pgRepo.getDesignArtifact(pkg.artifact.id, prodId);
    expect(migratedSys?.title).toBe('Mig System');
    expect(migratedPkg?.title).toBe('Mig Package');

    const pkgScope = createInitiativeScope(prodId, initId);
    const migratedObj = await pgRepo.findScopedBinaryObjectByKey(
      pkg.revision.assets[0]!.objectKey,
      pkgScope
    );
    expect(migratedObj).toBeDefined();
    const migratedBytes = await pgRepo.getScopedBinaryObjectContent(migratedObj!.id, pkgScope);
    expect(new Uint8Array(migratedBytes!.content)).toEqual(pngBytes);
  });
});
