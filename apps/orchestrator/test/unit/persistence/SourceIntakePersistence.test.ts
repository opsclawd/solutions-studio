import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, afterEach } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import {
  createActorId,
  createInitiative,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createProduct,
  createProductId,
  createProductScope,
  createSourceId
} from '@solutions-studio/domain';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { FilesystemObjectStore } from '../../../src/infrastructure/persistence/object-store/FilesystemObjectStore.js';
import type { IRequirementsRepository } from '../../../src/application/ports/persistence/IRequirementsRepository.js';
import type { IObjectStore } from '../../../src/application/ports/persistence/IObjectStore.js';

interface AdapterHarness {
  readonly name: string;
  readonly repo: IRequirementsRepository;
  readonly objectStore: IObjectStore;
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
    async cleanup() {
      await pglite.close();
    }
  };
}

async function createFilesystemHarness(): Promise<AdapterHarness> {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-source-fs-'));
  const objectStore = new FilesystemObjectStore({ baseDir: path.join(tmpDir, 'objects') });
  const repo = new FilesystemRequirementsRepository({
    baseDir: path.join(tmpDir, 'store'),
    objectStore
  });
  return {
    name: 'filesystem',
    repo,
    objectStore,
    async cleanup() {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  };
}

describe.each([
  { label: 'PostgresRequirementsRepository', factory: createPostgresHarness },
  { label: 'FilesystemRequirementsRepository', factory: createFilesystemHarness }
])('$label — Source intake & scope isolation', ({ factory }) => {
  let harness: AdapterHarness | undefined;

  afterEach(async () => {
    if (harness) {
      await harness.cleanup();
      harness = undefined;
    }
  });

  it('persists sources in objectStore, separates product-inventory vs PlanningScope visibility, preserves revisions on metadata edit, and enforces cross-product isolation', async () => {
    harness = await factory();
    const { repo, objectStore } = harness;

    const actor = createActorId('operator-1');
    const prodA = createProductId('PROD-A');
    const prodB = createProductId('PROD-B');
    const initA1 = createInitiativeId('INIT-A1');
    const initA2 = createInitiativeId('INIT-A2');

    await repo.saveProduct(
      createProduct({
        id: prodA,
        name: 'Product A',
        slug: 'product-a',
        createdBy: actor,
        createdAt: createInstant('2026-09-15T10:00:00.000Z')
      })
    );
    await repo.saveProduct(
      createProduct({
        id: prodB,
        name: 'Product B',
        slug: 'product-b',
        createdBy: actor,
        createdAt: createInstant('2026-09-15T10:00:00.000Z')
      })
    );
    await repo.saveInitiative(
      createInitiative({
        id: initA1,
        productId: prodA,
        name: 'Init A1',
        slug: 'init-a1',
        createdBy: actor,
        createdAt: createInstant('2026-09-15T10:01:00.000Z')
      })
    );
    await repo.saveInitiative(
      createInitiative({
        id: initA2,
        productId: prodA,
        name: 'Init A2',
        slug: 'init-a2',
        createdBy: actor,
        createdAt: createInstant('2026-09-15T10:02:00.000Z')
      })
    );

    const srcProdId = createSourceId('SRC-PROD-1');
    const srcInitId = createSourceId('SRC-INIT-1');

    const r1 = await repo.captureSourceRevision({
      sourceId: srcProdId,
      sourceType: 'knowledge-document',
      markdownText: '# Design\nPrimary palette #111\n<script>alert(1)</script>',
      capturedAt: createInstant('2026-09-15T10:05:00.000Z'),
      actorId: actor,
      scope: createProductScope(prodA),
      title: 'DESIGN.md',
      category: 'design',
      description: 'Design system doc',
      originalFilename: 'DESIGN.md',
      mimeType: 'text/markdown',
      intakeMethod: 'upload',
      byteCount: 55
    });

    const rInit = await repo.captureSourceRevision({
      sourceId: srcInitId,
      sourceType: 'knowledge-document',
      markdownText: 'Feature wish list for A1',
      capturedAt: createInstant('2026-09-15T10:06:00.000Z'),
      actorId: actor,
      scope: createInitiativeScope(prodA, initA1),
      title: 'A1 Wish List',
      category: 'feature-intent',
      mimeType: 'text/plain',
      intakeMethod: 'paste',
      byteCount: 24
    });

    // Verify objectStore persistence under product/initiative-scoped keys
    const storedProdBlob = await objectStore.getObjectString(
      `products/${prodA}/sources/${srcProdId}/${r1.revision.id}.md`
    );
    expect(storedProdBlob).toBe('# Design\nPrimary palette #111\n<script>alert(1)</script>');

    const storedInitBlob = await objectStore.getObjectString(
      `products/${prodA}/initiatives/${initA1}/sources/${srcInitId}/${rInit.revision.id}.txt`
    );
    expect(storedInitBlob).toBe('Feature wish list for A1');

    // Product-inventory queries see both product-wide and initiative-scoped sources
    expect(await repo.countSourcesInProduct(prodA)).toBe(2);
    expect(await repo.countSourcesInProduct(prodB)).toBe(0);
    expect((await repo.listSourcesInProduct(prodA)).map((s) => s.id).sort()).toEqual([
      srcInitId,
      srcProdId
    ]);
    expect(
      (
        await repo.listSourcesInProduct(prodA, { scopeKind: 'initiative', initiativeId: initA1 })
      ).map((s) => s.id)
    ).toEqual([srcInitId]);

    // PlanningScope visibility strictly isolates product-wide vs initiative-scoped
    expect((await repo.listSourcesForScope(createProductScope(prodA))).map((s) => s.id)).toEqual([
      srcProdId
    ]);
    expect(
      (await repo.listSourcesForScope(createInitiativeScope(prodA, initA1))).map((s) => s.id).sort()
    ).toEqual([srcInitId, srcProdId]);
    expect(
      (await repo.listSourcesForScope(createInitiativeScope(prodA, initA2))).map((s) => s.id)
    ).toEqual([srcProdId]);

    // Cross-product isolation
    expect(await repo.getSource(srcProdId, prodB)).toBeUndefined();
    expect(await repo.listSourcesInProduct(prodB)).toEqual([]);
    expect(await repo.listSourcesForScope(createProductScope(prodB))).toEqual([]);

    // Append revision + deduplication
    const r1Dup = await repo.captureSourceRevision({
      sourceId: srcProdId,
      sourceType: 'knowledge-document',
      markdownText: '# Design\nPrimary palette #111\n<script>alert(1)</script>',
      actorId: actor,
      scope: createProductScope(prodA)
    });
    expect(r1Dup.revision.id).toBe(r1.revision.id);

    const r2 = await repo.captureSourceRevision({
      sourceId: srcProdId,
      sourceType: 'knowledge-document',
      markdownText: '# Design v2\nUpdated tokens',
      capturedAt: createInstant('2026-09-15T11:00:00.000Z'),
      actorId: actor,
      scope: createProductScope(prodA),
      originalFilename: 'DESIGN-v2.md',
      mimeType: 'text/markdown',
      intakeMethod: 'upload',
      byteCount: 26
    });
    expect(r2.revision.revision).toBe(2);
    expect(r2.revision.supersedes).toBe(r1.revision.id);
    expect(r2.revision.originalFilename).toBe('DESIGN-v2.md');

    // Update metadata without altering historical revision content or hash
    const updatedSource = await repo.updateSourceMetadata({
      sourceId: srcProdId,
      productId: prodA,
      title: 'Updated Design Title',
      category: 'architecture',
      description: null,
      updatedAt: createInstant('2026-09-15T12:00:00.000Z'),
      updatedBy: actor
    });
    expect(updatedSource.title).toBe('Updated Design Title');
    expect(updatedSource.category).toBe('architecture');
    expect(updatedSource.description).toBeUndefined();
    expect(updatedSource.revisionCount).toBe(2);

    const reloadedR1 = await repo.getSourceRevision(r1.revision.id, createProductScope(prodA));
    expect(reloadedR1?.rawText).toBe('# Design\nPrimary palette #111\n<script>alert(1)</script>');
    expect(reloadedR1?.revision.contentHash).toBe(r1.revision.contentHash);
    expect(reloadedR1?.revision.originalFilename).toBe('DESIGN.md');
  });
});
