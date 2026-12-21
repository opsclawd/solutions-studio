import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import {
  archiveRegisteredRepository,
  createInstant,
  createProduct,
  createRegisteredRepository,
  recordRepositoryVerificationFailure,
  recordRepositoryVerificationSuccess
} from '@solutions-studio/domain';
import {
  ImmutableRecordConflictError,
  type IRequirementsRepository
} from '../../../src/application/ports/persistence/IRequirementsRepository.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemObjectStore } from '../../../src/infrastructure/persistence/object-store/FilesystemObjectStore.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { BackupService } from '../../../src/infrastructure/persistence/backup/BackupService.js';
import { RestoreService } from '../../../src/infrastructure/persistence/backup/RestoreService.js';
import { LocalStoreMigrationService } from '../../../src/infrastructure/persistence/migration/LocalStoreMigrationService.js';

interface AdapterHarness {
  readonly name: string;
  create(): Promise<{
    readonly repo: IRequirementsRepository;
    readonly cleanup: () => Promise<void>;
  }>;
}

const harnesses: readonly AdapterHarness[] = [
  {
    name: 'FilesystemRequirementsRepository',
    async create() {
      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'repo-fs-'));
      const repo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
      return {
        repo,
        cleanup: async () => {
          await fs.rm(tmpDir, { recursive: true, force: true });
        }
      };
    }
  },
  {
    name: 'PostgresRequirementsRepository (PGlite)',
    async create() {
      const pg = new PGlite();
      const db = new PGliteDatabaseClient(pg);
      const runner = new SchemaMigrationRunner({ db });
      await runner.migrate();
      const repo = new PostgresRequirementsRepository({
        db,
        objectStore: new InMemoryObjectStore()
      });
      return {
        repo,
        cleanup: async () => {
          await pg.close();
        }
      };
    }
  }
];

describe.each(harnesses)('RegisteredRepository persistence ($name)', (harness) => {
  let repo: IRequirementsRepository;
  let cleanup: () => Promise<void>;

  beforeEach(async () => {
    const ctx = await harness.create();
    repo = ctx.repo;
    cleanup = ctx.cleanup;
  });

  afterEach(async () => {
    await cleanup();
  });

  it('saves, isolates by productId, enforces active slug uniqueness, and allows re-registration after archive', async () => {
    const t0 = createInstant('2026-01-01T00:00:00.000Z');
    const sha1 = '1'.repeat(40);
    const sha2 = '2'.repeat(40);

    const productA = createProduct({
      id: 'prod-a',
      name: 'Product A',
      slug: 'product-a',
      createdAt: t0,
      createdBy: 'founder-1'
    });
    const productB = createProduct({
      id: 'prod-b',
      name: 'Product B',
      slug: 'product-b',
      createdAt: t0,
      createdBy: 'founder-1'
    });
    await repo.saveProduct(productA);
    await repo.saveProduct(productB);

    const regA = createRegisteredRepository(
      {
        id: 'repo-a1',
        productId: 'prod-a',
        provider: 'github',
        repositorySlug: 'Acme/Alpha',
        externalRepositoryId: '1001',
        defaultBranch: 'main',
        visibility: 'private',
        refreshStatus: 'VERIFIED',
        lastVerifiedAt: t0,
        lastRefreshedAt: t0,
        lastVerifiedCommitSha: sha1,
        registeredAt: t0,
        registeredBy: 'founder-1'
      },
      productA
    );
    await repo.saveRegisteredRepository(regA);

    // Product-scoped lookup isolates across products
    expect(await repo.getRegisteredRepository('repo-a1', 'prod-a')).toEqual(regA);
    expect(await repo.getRegisteredRepository('repo-a1', 'prod-b')).toBeUndefined();

    // Case-insensitive active slug uniqueness within product A
    const dupA = createRegisteredRepository(
      {
        id: 'repo-a2',
        productId: 'prod-a',
        provider: 'github',
        repositorySlug: 'acme/alpha',
        registeredAt: t0,
        registeredBy: 'founder-1'
      },
      productA
    );
    await expect(repo.saveRegisteredRepository(dupA)).rejects.toThrow(ImmutableRecordConflictError);

    // Same slug allowed in Product B
    const regB = createRegisteredRepository(
      {
        id: 'repo-b1',
        productId: 'prod-b',
        provider: 'github',
        repositorySlug: 'Acme/Alpha',
        registeredAt: t0,
        registeredBy: 'founder-1'
      },
      productB
    );
    await repo.saveRegisteredRepository(regB);
    expect(await repo.listRegisteredRepositories('prod-b')).toHaveLength(1);

    // Update verification failure & recovery
    const failed = recordRepositoryVerificationFailure(regA, {
      errorCode: 'REPOSITORY_RATE_LIMITED',
      errorMessage: 'Rate limit exceeded',
      failedAt: createInstant('2026-01-02T00:00:00.000Z')
    });
    await repo.updateRegisteredRepository(failed);
    expect((await repo.getRegisteredRepository('repo-a1', 'prod-a'))?.refreshStatus).toBe('FAILED');

    const reverified = recordRepositoryVerificationSuccess(failed, {
      externalRepositoryId: '1001',
      defaultBranch: 'main',
      visibility: 'private',
      commitSha: sha2,
      verifiedAt: createInstant('2026-01-03T00:00:00.000Z')
    });
    await repo.updateRegisteredRepository(reverified);
    const loaded = await repo.getRegisteredRepository('repo-a1', 'prod-a');
    expect(loaded?.refreshStatus).toBe('VERIFIED');
    expect(loaded?.lastVerifiedCommitSha).toBe(sha2);

    // Archive hides from default listing, retains in includeArchived=true, and permits re-registration
    const archived = archiveRegisteredRepository(reverified, {
      archivedBy: 'founder-1',
      archivedAt: createInstant('2026-01-04T00:00:00.000Z'),
      rationale: 'Rotated'
    });
    await repo.updateRegisteredRepository(archived);

    expect(await repo.listRegisteredRepositories('prod-a')).toHaveLength(0);
    expect(await repo.listRegisteredRepositories('prod-a', { includeArchived: true })).toHaveLength(
      1
    );
    await expect(repo.saveRegisteredRepository(dupA)).resolves.toBeUndefined();
    expect(await repo.listRegisteredRepositories('prod-a')).toHaveLength(1);
  });
});

describe('RegisteredRepository Backup/Restore and LocalStoreMigrationService', () => {
  it('round-trips registered_repositories through BackupService/RestoreService and LocalStoreMigrationService', async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'repo-backup-mig-'));
    const fsStoreDir = path.join(tmpRoot, 'fs-store');
    const backupDir = path.join(tmpRoot, 'backup');
    const pg1 = new PGlite();
    const pg2 = new PGlite();

    try {
      const db1 = new PGliteDatabaseClient(pg1);
      await new SchemaMigrationRunner({ db: db1 }).migrate();
      const objStore1 = new FilesystemObjectStore({ baseDir: path.join(tmpRoot, 'obj1') });
      const pgRepo1 = new PostgresRequirementsRepository({ db: db1, objectStore: objStore1 });

      // Migrate from filesystem store to pg1
      const fsRepo = new FilesystemRequirementsRepository({ baseDir: fsStoreDir });
      const t0 = createInstant('2026-01-01T00:00:00.000Z');
      const prod = createProduct({
        id: 'prod-mig',
        name: 'Migrated Product',
        slug: 'migrated-product',
        createdAt: t0,
        createdBy: 'founder-1'
      });
      await fsRepo.saveProduct(prod);

      const regRepo = createRegisteredRepository(
        {
          id: 'repo-mig-1',
          productId: 'prod-mig',
          provider: 'github',
          repositorySlug: 'acme/migrated',
          externalRepositoryId: '777',
          defaultBranch: 'main',
          visibility: 'public',
          refreshStatus: 'VERIFIED',
          lastVerifiedAt: t0,
          lastRefreshedAt: t0,
          lastVerifiedCommitSha: 'a'.repeat(40),
          registeredAt: t0,
          registeredBy: 'founder-1'
        },
        prod
      );
      await fsRepo.saveRegisteredRepository(regRepo);

      const migrator = new LocalStoreMigrationService({
        sourceDir: fsStoreDir,
        targetRepo: pgRepo1,
        targetDb: db1,
        targetObjectStore: objStore1
      });
      const migReport = await migrator.migrate();
      expect(migReport.recordCounts.registeredRepositories).toBe(1);
      expect(await pgRepo1.getRegisteredRepository('repo-mig-1', 'prod-mig')).toEqual(regRepo);

      // Backup pg1 -> Restore into pg2
      const backupService = new BackupService({
        db: db1,
        objectStore: objStore1,
        targetDir: backupDir
      });
      await backupService.createBackup();

      const db2 = new PGliteDatabaseClient(pg2);
      await new SchemaMigrationRunner({ db: db2 }).migrate();
      const objStore2 = new FilesystemObjectStore({ baseDir: path.join(tmpRoot, 'obj2') });
      const pgRepo2 = new PostgresRequirementsRepository({ db: db2, objectStore: objStore2 });
      const restoreService = new RestoreService({
        db: db2,
        objectStore: objStore2,
        backupDir,
        repo: pgRepo2
      });
      await restoreService.restore();

      expect(await pgRepo2.getRegisteredRepository('repo-mig-1', 'prod-mig')).toEqual(regRepo);
    } finally {
      await pg1.close();
      await pg2.close();
      await fs.rm(tmpRoot, { recursive: true, force: true });
    }
  });
});
