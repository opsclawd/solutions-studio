import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import {
  ArchivedSourceMutationError,
  CrossScopeOwnershipError,
  InvalidSourceSupersessionError,
  createActorId,
  createInstant,
  createProduct,
  createProductId,
  createProductScope,
  createSourceId,
  now
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../../../src/application/ports/persistence/IRequirementsRepository.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemObjectStore } from '../../../src/infrastructure/persistence/object-store/FilesystemObjectStore.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';

describe('SourceLineage dual persistence parity (Filesystem + Postgres)', () => {
  const adapters = ['filesystem', 'postgres'] as const;

  for (const adapter of adapters) {
    describe(`${adapter} adapter`, () => {
      let tempDir: string;
      let pglite: PGlite | undefined;
      let db: PGliteDatabaseClient | undefined;
      let repo: IRequirementsRepository;

      beforeEach(async () => {
        tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `source-lineage-${adapter}-`));
        const objectStore = new FilesystemObjectStore({
          baseDir: path.join(tempDir, 'blobs')
        });
        if (adapter === 'filesystem') {
          repo = new FilesystemRequirementsRepository({
            baseDir: tempDir,
            objectStore
          });
        } else {
          pglite = new PGlite();
          db = new PGliteDatabaseClient({ pgliteInstance: pglite });
          const runner = new SchemaMigrationRunner({ db });
          await runner.migrate();
          repo = new PostgresRequirementsRepository({
            db,
            objectStore
          });
        }

        const prodA = createProduct({
          id: 'PROD-A',
          name: 'Product A',
          slug: 'product-a',
          createdBy: 'operator-1'
        });
        const prodB = createProduct({
          id: 'PROD-B',
          name: 'Product B',
          slug: 'product-b',
          createdBy: 'operator-1'
        });
        await repo.saveProduct(prodA);
        await repo.saveProduct(prodB);
      }, 30000);

      afterEach(async () => {
        if (db) await db.close();
        if (pglite) await pglite.close();
        await fs.rm(tempDir, { recursive: true, force: true });
      });

      it('supports multiple revisions, duplicate retry idempotency, active revision switching, and archival immutability', async () => {
        const prodA = createProductId('PROD-A');
        const scopeA = createProductScope(prodA);
        const sourceId = createSourceId('SRC-LIN-1');
        const actor = createActorId('operator-1');

        const r1 = await repo.captureSourceRevision({
          sourceId,
          sourceType: 'design-system',
          category: 'design',
          title: 'Design System',
          markdownText: '# Tokens\nPrimary: #111111',
          scope: scopeA,
          actorId: actor
        });
        expect(r1.revision.revision).toBe(1);

        // Duplicate retry returns R1 idempotently
        const r1Dup = await repo.captureSourceRevision({
          sourceId,
          sourceType: 'design-system',
          markdownText: '# Tokens\nPrimary: #111111',
          scope: scopeA,
          actorId: actor
        });
        expect(r1Dup.revision.id).toBe(r1.revision.id);

        // R2 supersedes R1
        const r2 = await repo.captureSourceRevision({
          sourceId,
          sourceType: 'design-system',
          markdownText: '# Tokens\nPrimary: #222222',
          scope: scopeA,
          actorId: actor
        });
        expect(r2.revision.revision).toBe(2);
        expect(r2.revision.supersedes).toBe(r1.revision.id);

        // R3 supersedes R2
        const r3 = await repo.captureSourceRevision({
          sourceId,
          sourceType: 'design-system',
          markdownText: '# Tokens\nPrimary: #333333',
          scope: scopeA,
          actorId: actor
        });
        expect(r3.revision.revision).toBe(3);
        expect(r3.revision.supersedes).toBe(r2.revision.id);

        // Switch active revision back to R1 without deleting R2 or R3
        const switched = await repo.setActiveSourceRevision({
          sourceId,
          productId: prodA,
          revisionId: r1.revision.id,
          updatedAt: now(),
          updatedBy: actor
        });
        expect(switched.activeRevisionId).toBe(r1.revision.id);
        expect(switched.revisionCount).toBe(3);

        // Duplicate retry against current active (R1) returns R1
        const r1Retry = await repo.captureSourceRevision({
          sourceId,
          sourceType: 'design-system',
          markdownText: '# Tokens\nPrimary: #111111',
          scope: scopeA,
          actorId: actor
        });
        expect(r1Retry.revision.id).toBe(r1.revision.id);

        // Cross-product scope check rejects PROD-B access
        const prodB = createProductId('PROD-B');
        expect(await repo.getSource(sourceId, prodB)).toBeUndefined();
        expect(await repo.getSourceForScope(sourceId, createProductScope(prodB))).toBeUndefined();
        await expect(
          repo.captureSourceRevision({
            sourceId,
            sourceType: 'design-system',
            markdownText: '# Cross product',
            scope: createProductScope(prodB),
            actorId: actor
          })
        ).rejects.toThrow(CrossScopeOwnershipError);

        // Invalid revision selection fails
        await expect(
          repo.setActiveSourceRevision({
            sourceId,
            productId: prodA,
            revisionId: 'SRC-LIN-1-R99' as typeof r1.revision.id,
            updatedAt: now(),
            updatedBy: actor
          })
        ).rejects.toThrow(InvalidSourceSupersessionError);

        // Archive source
        const archived = await repo.archiveSource({
          sourceId,
          productId: prodA,
          rationale: 'Replaced by v2 design package',
          archivedAt: createInstant('2026-06-01T10:00:00.000Z'),
          archivedBy: actor
        });
        expect(archived.lifecycleState).toBe('ARCHIVED');
        expect(archived.archiveRationale).toBe('Replaced by v2 design package');

        // Mutations on archived source are rejected
        await expect(
          repo.captureSourceRevision({
            sourceId,
            sourceType: 'design-system',
            markdownText: '# After archive',
            scope: scopeA,
            actorId: actor
          })
        ).rejects.toThrow(ArchivedSourceMutationError);

        await expect(
          repo.setActiveSourceRevision({
            sourceId,
            productId: prodA,
            revisionId: r2.revision.id,
            updatedAt: now(),
            updatedBy: actor
          })
        ).rejects.toThrow(ArchivedSourceMutationError);

        // Historical revisions remain readable
        const historicalR2 = await repo.getSourceRevision(r2.revision.id, scopeA);
        expect(historicalR2?.rawText).toBe('# Tokens\nPrimary: #222222');
      });
    });
  }
});
