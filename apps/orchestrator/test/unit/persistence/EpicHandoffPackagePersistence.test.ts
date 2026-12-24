import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import {
  createActorId,
  createApprovedSourceDisclosureExcerpt,
  createApprovedSourceExcerptId,
  createAuthenticatedActor,
  createBackgroundJob,
  createBackgroundJobId,
  createDesignArtifactId,
  createDesignArtifactRevisionId,
  createEpicCompilationCandidate,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createEpicHandoffPackageId,
  createExternalDesignAssetLocator,
  createExternalDesignAssetLocatorId,
  createInitiative,
  createInitiativeId,
  createInstant,
  createProduct,
  createProductId,
  createRequirementsBaselineId,
  createSourceId,
  createSourceRevisionId,
  type EpicHandoffPackageRecord
} from '@solutions-studio/domain';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresEpicCompilationRepository } from '../../../src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemEpicCompilationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { BackupService } from '../../../src/infrastructure/persistence/backup/BackupService.js';
import { RestoreService } from '../../../src/infrastructure/persistence/backup/RestoreService.js';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const SHA_A = 'a'.repeat(64);
const SHA_B = 'b'.repeat(64);
const COMMIT_SHA = '1234567890abcdef1234567890abcdef12345678';
const ACTOR_ID = createActorId('actor-founder');
const HUMAN_ACTOR = createAuthenticatedActor({
  id: 'actor-founder',
  name: 'Founder',
  actorType: 'human',
  capabilities: ['backlog:export', 'product:manage']
});
const APPROVAL_ACTOR = { ...HUMAN_ACTOR, actorType: 'human' as const };

describe('EpicHandoffPackage Persistence Parity & Backup/Restore (Migration 035)', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('maintains parity between Postgres and Filesystem repositories and survives Backup/Restore', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-147-pers-'));
    const backupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-147-bkp-'));
    const pglite = new PGlite();
    const db = new PGliteDatabaseClient({ pgliteInstance: pglite });
    cleanups.push(async () => {
      await db.close().catch(() => {});
      await pglite.close().catch(() => {});
      await fs.rm(tmpDir, { recursive: true, force: true });
      await fs.rm(backupDir, { recursive: true, force: true });
    });

    const runner = new SchemaMigrationRunner({ db });
    await runner.migrate();

    const objectStore = new InMemoryObjectStore();
    const pgReqRepo = new PostgresRequirementsRepository({ db, objectStore });
    const pgJobRepo = new PostgresBackgroundJobRepository(db);
    const pgEpicRepo = new PostgresEpicCompilationRepository(db, pgJobRepo);

    const fsJobRepo = new FilesystemBackgroundJobRepository(tmpDir);
    const fsEpicRepo = new FilesystemEpicCompilationRepository(tmpDir, fsJobRepo);

    const productId = createProductId('prod-147-pers');
    const initiativeId = createInitiativeId('init-147-pers');
    const candidateId = createEpicCompilationCandidateId('cand-147-pers');
    const jobId = createBackgroundJobId('job-147-pers');

    await pgReqRepo.saveProduct(
      createProduct({
        id: productId,
        name: 'Product 147 Pers',
        slug: 'product-147-pers',
        createdBy: ACTOR_ID,
        createdAt: NOW
      })
    );
    await pgReqRepo.saveInitiative(
      createInitiative({
        id: initiativeId,
        productId,
        name: 'Initiative 147 Pers',
        slug: 'initiative-147-pers',
        createdBy: ACTOR_ID,
        createdAt: NOW
      })
    );

    const candidate = createEpicCompilationCandidate({
      id: candidateId,
      productId,
      initiativeId,
      candidateVersion: 1,
      jobId,
      inputManifest: createEpicCompilationInputManifest({
        productId,
        initiativeId,
        originKind: 'roadmap-epic',
        approvedBaselineId: createRequirementsBaselineId('base-147-pers'),
        approvedBaselineDigest: SHA_A,
        target: createEpicCompilationTarget({
          mode: 'greenfield-planning-only',
          targetStatus: 'prospective-unseeded',
          prospectiveRepositorySlug: 'greenfield-pers'
        }),
        designBranch: { mode: 'no-design', required: false }
      }),
      readiness: {
        status: 'planning-only',
        isExecutionReady: false,
        isPlanningOnly: true,
        isPlanningDownloadable: true,
        canApproveForExecution: false,
        blockers: [],
        evaluatedAt: NOW
      },
      createdBy: ACTOR_ID,
      createdAt: NOW
    });
    const job = createBackgroundJob({
      id: jobId,
      kind: 'epic-compilation',
      scope: { kind: 'initiative', productId, initiativeId },
      totalStages: 1,
      inputManifest: {
        operationType: 'epic-compilation',
        scope: { kind: 'initiative', productId, initiativeId },
        inputDigest: SHA_A,
        parametersSummary: 'pers-test'
      },
      createdBy: ACTOR_ID,
      createdAt: NOW
    });

    await pgEpicRepo.createCandidateAndJobAtomic({ candidate, job });
    await fsEpicRepo.createCandidateAndJobAtomic({ candidate, job });

    const locator = createExternalDesignAssetLocator({
      id: createExternalDesignAssetLocatorId('edl-pers-1'),
      productId,
      initiativeId,
      candidateId,
      designArtifactId: createDesignArtifactId('da-pers-1'),
      designRevisionId: createDesignArtifactRevisionId('dar-pers-1'),
      assetRelativePath: 'screens/home.png',
      expectedContentHash: SHA_A,
      target: {
        kind: 'git-commit-path',
        provider: 'github',
        repositorySlug: 'acme/web-app',
        commitSha: COMMIT_SHA,
        path: 'design/screens/home.png'
      },
      pinnedBy: APPROVAL_ACTOR,
      pinnedAt: NOW
    });

    const excerpt = createApprovedSourceDisclosureExcerpt({
      id: createApprovedSourceExcerptId('ex-pers-1'),
      productId,
      initiativeId,
      candidateId,
      sourceId: createSourceId('src-pers-1'),
      sourceRevisionId: createSourceRevisionId('sr-pers-1'),
      locator: 'L1-L4',
      excerptText: 'Publicly shareable specification excerpt.',
      rationale: 'Approved for coding agent',
      approvedBy: APPROVAL_ACTOR,
      approvedAt: NOW
    });

    const pkgId = createEpicHandoffPackageId('ehp-pers-1');
    const archiveBytes = Buffer.from('deterministic-targz-fixture');
    const archiveKey = `products/${productId}/initiatives/${initiativeId}/handoff-packages/${candidateId}/${SHA_B}.tar.gz`;
    await objectStore.putObject(archiveKey, archiveBytes, {
      contentType: 'application/gzip',
      contentHash: SHA_B,
      overwrite: true
    });

    const pkgRecord: EpicHandoffPackageRecord = {
      id: pkgId,
      productId,
      initiativeId,
      candidateId,
      candidateVersion: 1,
      packageVersion: 1,
      packageKind: 'executable-handoff-package',
      isExportReady: true,
      packageDigest: SHA_B,
      archiveObjectKey: archiveKey,
      archiveSha256: SHA_B,
      archiveByteCount: archiveBytes.byteLength,
      disclosurePreviewDigest: SHA_A,
      manifest: {
        schemaVersion: 'epic-handoff-package/v1',
        packageKind: 'executable-handoff-package',
        isExportReady: true,
        executableBatchManifestEligible: true,
        productId,
        initiativeId,
        candidateId,
        candidateVersion: 1,
        candidateDigest: SHA_A,
        targetRepo: {
          mode: 'greenfield-planning-only',
          repositorySlug: 'greenfield-pers'
        },
        baselineRef: {
          approvedBaselineId: createRequirementsBaselineId('base-147-pers'),
          approvedBaselineDigest: SHA_A
        },
        stageRevisionRefs: {
          appliedPolicyExceptionRefs: []
        },
        sourceProvenanceRefs: [],
        approvedSourceExcerptIds: [excerpt.id],
        externalDesignAssetLocators: [],
        storyManifest: [],
        operatorSeedPrerequisites: [],
        excludedItemCount: 0,
        entries: []
      },
      renderedAt: NOW,
      renderedBy: ACTOR_ID
    };

    for (const repo of [pgEpicRepo, fsEpicRepo]) {
      const savedLocs = await repo.upsertExternalDesignAssetLocators({
        candidateId,
        productId,
        locators: [locator]
      });
      expect(savedLocs).toHaveLength(1);
      const listedLocs = await repo.listExternalDesignAssetLocators(candidateId, productId);
      expect(listedLocs).toHaveLength(1);
      expect(listedLocs[0]!.expectedContentHash).toBe(SHA_A);

      await repo.saveApprovedSourceDisclosureExcerpt(excerpt);
      const listedExcerpts = await repo.listApprovedSourceDisclosureExcerpts(
        candidateId,
        productId
      );
      expect(listedExcerpts).toHaveLength(1);
      expect(listedExcerpts[0]!.excerptText).toBe('Publicly shareable specification excerpt.');

      expect(await repo.getNextHandoffPackageVersion(candidateId, productId)).toBe(1);
      await repo.saveHandoffPackage(pkgRecord);
      expect(await repo.getNextHandoffPackageVersion(candidateId, productId)).toBe(2);

      const byId = await repo.getHandoffPackage(pkgId, productId);
      expect(byId?.packageDigest).toBe(SHA_B);
      const byDigest = await repo.getHandoffPackageByDigest(candidateId, productId, SHA_B);
      expect(byDigest?.id).toBe(pkgId);
      const listedPkgs = await repo.listHandoffPackages(candidateId, productId);
      expect(listedPkgs).toHaveLength(1);
    }

    // Backup & Restore round-trip
    const backupService = new BackupService({ db, objectStore, targetDir: backupDir });
    await backupService.createBackup();

    // Restore into a fresh PGlite + ObjectStore
    const pglite2 = new PGlite();
    const db2 = new PGliteDatabaseClient({ pgliteInstance: pglite2 });
    const objectStore2 = new InMemoryObjectStore();
    cleanups.push(async () => {
      await db2.close().catch(() => {});
      await pglite2.close().catch(() => {});
    });

    await new SchemaMigrationRunner({ db: db2 }).migrate();
    const restoreRepo = new PostgresRequirementsRepository({ db: db2, objectStore: objectStore2 });
    const restoreService = new RestoreService({
      db: db2,
      objectStore: objectStore2,
      backupDir,
      repo: restoreRepo
    });
    await restoreService.restore();

    const restoredEpicRepo = new PostgresEpicCompilationRepository(
      db2,
      new PostgresBackgroundJobRepository(db2)
    );
    expect(
      await restoredEpicRepo.listExternalDesignAssetLocators(candidateId, productId)
    ).toHaveLength(1);
    expect(
      await restoredEpicRepo.listApprovedSourceDisclosureExcerpts(candidateId, productId)
    ).toHaveLength(1);
    const restoredPkg = await restoredEpicRepo.getHandoffPackage(pkgId, productId);
    expect(restoredPkg?.packageDigest).toBe(SHA_B);
    expect((await objectStore2.getObject(archiveKey))?.toString('utf8')).toBe(
      'deterministic-targz-fixture'
    );
  }, 30000);
});
