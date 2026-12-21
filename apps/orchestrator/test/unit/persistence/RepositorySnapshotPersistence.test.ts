import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createInstant,
  createProduct,
  createRegisteredRepository,
  createRepositoryContextSnapshot,
  markRepositoryRefreshStale,
  type RepositoryContextSnapshot
} from '@solutions-studio/domain';
import {
  ImmutableRecordConflictError,
  type IRequirementsRepository
} from '../../../src/application/ports/persistence/IRequirementsRepository.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { FilesystemObjectStore } from '../../../src/infrastructure/persistence/object-store/FilesystemObjectStore.js';
import { LocalStoreMigrationService } from '../../../src/infrastructure/persistence/migration/LocalStoreMigrationService.js';
import { BackupService } from '../../../src/infrastructure/persistence/backup/BackupService.js';
import { RestoreService } from '../../../src/infrastructure/persistence/backup/RestoreService.js';

const COMMIT_A = 'a'.repeat(40);
const COMMIT_B = 'b'.repeat(40);
const BLOB_A = '1'.repeat(40);
const HASH_A = '1'.repeat(64);
const HASH_ISSUES = '2'.repeat(64);
const HASH_PRS = '3'.repeat(64);
const DIGEST_A = '4'.repeat(64);

function makeSnapshot(
  id: string,
  sequenceNumber: number,
  previousSnapshotId?: string
): RepositoryContextSnapshot {
  const capturedAt = createInstant('2026-03-01T00:00:00.000Z');
  return createRepositoryContextSnapshot({
    id,
    productId: 'prod-1',
    repositoryId: 'repo-1',
    provider: 'github',
    repositorySlug: 'acme/alpha',
    branch: 'main',
    commitSha: COMMIT_A,
    sequenceNumber,
    ...(previousSnapshotId ? { previousSnapshotId } : {}),
    capturedAt,
    capturedBy: 'founder-1',
    manifestDigest: DIGEST_A,
    manifest: {
      commitSha: COMMIT_A,
      selectionPolicyVersion: '1.0',
      treeEntryCount: 1,
      treeTruncated: false,
      omittedSecretPathCount: 0,
      collectedFiles: [
        {
          path: 'src/index.ts',
          blobSha: BLOB_A,
          contentHash: HASH_A,
          byteCount: 20,
          lineCount: 1,
          category: 'source',
          untrusted: true
        }
      ],
      omissions: [],
      totalBytesRead: 20,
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
          snapshotHash: HASH_ISSUES,
          capturedAt,
          items: []
        },
        pullRequests: {
          available: true,
          itemCount: 0,
          truncated: false,
          snapshotHash: HASH_PRS,
          capturedAt,
          items: []
        }
      },
      modelMetadata: { analysisMode: 'structural_only' }
    },
    capabilityMap: {
      entries: [
        {
          id: 'cap-1',
          name: 'Main entry',
          summary: 'Entrypoint',
          classification: 'observed_implementation',
          authorityNotice: 'untrusted_repository_evidence',
          citations: [
            {
              kind: 'file',
              path: 'src/index.ts',
              contentHash: HASH_A,
              locator: 'L1-L1',
              startLine: 1,
              endLine: 1,
              fileCategory: 'source'
            }
          ]
        }
      ],
      contradictions: [],
      evidenceGaps: []
    },
    designEvidence: {
      status: 'missing',
      authorityDistinction: 'observed_repository_convention',
      designDocs: [],
      tokensAndThemes: [],
      componentLibraries: [],
      uiRoutes: [],
      visualAndInteractionTests: [],
      contradictions: [],
      missingSignals: [
        'design_docs',
        'tokens_and_themes',
        'component_libraries',
        'ui_routes',
        'visual_and_interaction_tests'
      ]
    }
  });
}

describe.each(['filesystem', 'postgres'] as const)(
  'RepositoryContextSnapshot persistence (%s)',
  (mode) => {
    let tmpDir: string;
    let pglite: PGlite | undefined;
    let db: PGliteDatabaseClient | undefined;
    let repo: IRequirementsRepository;

    beforeEach(async () => {
      tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), `snap-persist-${mode}-`));
      if (mode === 'filesystem') {
        repo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
      } else {
        pglite = new PGlite();
        db = new PGliteDatabaseClient({ pgliteInstance: pglite });
        await new SchemaMigrationRunner({ db }).migrate();
        repo = new PostgresRequirementsRepository({
          db,
          objectStore: new FilesystemObjectStore({ baseDir: path.join(tmpDir, 'pg-objects') })
        });
      }

      await repo.saveProduct(
        createProduct({ id: 'prod-1', name: 'Alpha', slug: 'alpha', createdBy: 'founder-1' })
      );
      await repo.saveProduct(
        createProduct({ id: 'prod-2', name: 'Beta', slug: 'beta', createdBy: 'founder-1' })
      );
      await repo.saveRegisteredRepository(
        createRegisteredRepository({
          id: 'repo-1',
          productId: 'prod-1',
          provider: 'github',
          repositorySlug: 'acme/alpha',
          registeredBy: 'founder-1'
        })
      );
    }, 30000);

    afterEach(async () => {
      if (db) await db.close();
      if (pglite) await pglite.close();
      await fs.rm(tmpDir, { recursive: true, force: true });
    });

    it('enforces write-once immutability, product scoping, descending sequence order, and lastObserved* round-trip', async () => {
      const snap1 = makeSnapshot('snap-1', 1);
      const snap2 = makeSnapshot('snap-2', 2, 'snap-1');
      await repo.saveRepositoryContextSnapshot(snap1);
      await repo.saveRepositoryContextSnapshot(snap2);

      await expect(repo.saveRepositoryContextSnapshot(snap1)).rejects.toThrow(
        ImmutableRecordConflictError
      );

      expect(await repo.getRepositoryContextSnapshot('snap-1', 'prod-2')).toBeUndefined();
      const loaded = await repo.getRepositoryContextSnapshot('snap-1', 'prod-1');
      expect(loaded?.id).toBe('snap-1');

      const listed = await repo.listRepositoryContextSnapshots('prod-1', 'repo-1');
      expect(listed.map((s) => s.id)).toEqual(['snap-2', 'snap-1']);

      const latest = await repo.getLatestRepositoryContextSnapshot('prod-1', 'repo-1');
      expect(latest?.id).toBe('snap-2');

      const regRepo = (await repo.getRegisteredRepository('repo-1', 'prod-1'))!;
      const stale = markRepositoryRefreshStale(regRepo, {
        observedCommitSha: COMMIT_B,
        observedIssuesSnapshotHash: HASH_ISSUES,
        observedPullRequestsSnapshotHash: HASH_PRS,
        markedAt: createInstant('2026-03-02T00:00:00.000Z')
      });
      await repo.updateRegisteredRepository(stale);

      const reloadedRepo = await repo.getRegisteredRepository('repo-1', 'prod-1');
      expect(reloadedRepo?.refreshStatus).toBe('STALE');
      expect(reloadedRepo?.lastObservedCommitSha).toBe(COMMIT_B);
      expect(reloadedRepo?.lastObservedIssuesSnapshotHash).toBe(HASH_ISSUES);
      expect(reloadedRepo?.lastObservedPullRequestsSnapshotHash).toBe(HASH_PRS);
    });
  }
);

describe('LocalStoreMigrationService repository snapshots', () => {
  it('migrates repository-snapshots from filesystem to Postgres', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'snap-mig-'));
    const pglite = new PGlite();
    const db = new PGliteDatabaseClient({ pgliteInstance: pglite });
    try {
      await new SchemaMigrationRunner({ db }).migrate();
      const fsRepo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
      await fsRepo.saveProduct(
        createProduct({ id: 'prod-1', name: 'Alpha', slug: 'alpha', createdBy: 'founder-1' })
      );
      await fsRepo.saveRegisteredRepository(
        createRegisteredRepository({
          id: 'repo-1',
          productId: 'prod-1',
          provider: 'github',
          repositorySlug: 'acme/alpha',
          registeredBy: 'founder-1'
        })
      );
      await fsRepo.saveRepositoryContextSnapshot(makeSnapshot('snap-1', 1));

      const targetObjectStore = new FilesystemObjectStore({
        baseDir: path.join(tmpDir, 'pg-blobs')
      });
      const pgRepo = new PostgresRequirementsRepository({ db, objectStore: targetObjectStore });
      const migration = new LocalStoreMigrationService({
        sourceDir: tmpDir,
        targetDb: db,
        targetRepo: pgRepo,
        targetObjectStore
      });
      const result = await migration.migrate();
      expect(result.recordCounts.repositoryContextSnapshots).toBe(1);

      const loaded = await pgRepo.getRepositoryContextSnapshot('snap-1', 'prod-1');
      expect(loaded?.id).toBe('snap-1');
    } finally {
      await db.close();
      await pglite.close();
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  }, 30000);
});

describe('BackupService and RestoreService repository snapshots', () => {
  it('restores chained snapshots whose IDs sort in reverse sequence order', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'snap-backup-'));
    const backupDir = path.join(tmpDir, 'backup');
    const pglite1 = new PGlite();
    const pglite2 = new PGlite();
    const db1 = new PGliteDatabaseClient({ pgliteInstance: pglite1 });
    const db2 = new PGliteDatabaseClient({ pgliteInstance: pglite2 });
    try {
      await new SchemaMigrationRunner({ db: db1 }).migrate();
      const objStore1 = new FilesystemObjectStore({ baseDir: path.join(tmpDir, 'obj1') });
      const pgRepo1 = new PostgresRequirementsRepository({ db: db1, objectStore: objStore1 });

      await pgRepo1.saveProduct(
        createProduct({ id: 'prod-1', name: 'Alpha', slug: 'alpha', createdBy: 'founder-1' })
      );
      await pgRepo1.saveRegisteredRepository(
        createRegisteredRepository({
          id: 'repo-1',
          productId: 'prod-1',
          provider: 'github',
          repositorySlug: 'acme/alpha',
          registeredBy: 'founder-1'
        })
      );
      // snap-z is sequence 1, snap-a is sequence 2 (child sorts lexicographically before parent)
      await pgRepo1.saveRepositoryContextSnapshot(makeSnapshot('snap-z', 1));
      await pgRepo1.saveRepositoryContextSnapshot(makeSnapshot('snap-a', 2, 'snap-z'));

      const backupService = new BackupService({
        db: db1,
        objectStore: objStore1,
        targetDir: backupDir
      });
      await backupService.createBackup();

      await new SchemaMigrationRunner({ db: db2 }).migrate();
      const objStore2 = new FilesystemObjectStore({ baseDir: path.join(tmpDir, 'obj2') });
      const pgRepo2 = new PostgresRequirementsRepository({ db: db2, objectStore: objStore2 });
      const restoreService = new RestoreService({
        db: db2,
        objectStore: objStore2,
        backupDir,
        repo: pgRepo2
      });
      await restoreService.restore();

      const restoredZ = await pgRepo2.getRepositoryContextSnapshot('snap-z', 'prod-1');
      const restoredA = await pgRepo2.getRepositoryContextSnapshot('snap-a', 'prod-1');
      expect(restoredZ?.sequenceNumber).toBe(1);
      expect(restoredA?.sequenceNumber).toBe(2);
      expect(restoredA?.previousSnapshotId).toBe('snap-z');
    } finally {
      await db1.close();
      await db2.close();
      await pglite1.close();
      await pglite2.close();
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  }, 30000);
});
