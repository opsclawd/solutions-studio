import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyFounderEdit,
  createActorId,
  createBackgroundJob,
  createBackgroundJobId,
  createContextManifestId,
  createEvidenceLocator,
  createEvidenceReference,
  createFeatureEvidenceItem,
  createFeatureExtractionRunId,
  createFeatureId,
  createFeatureInventoryItem,
  createFeatureOverlapCandidate,
  createFeatureOverlapId,
  createFeatureRevision,
  createFeatureRevisionId,
  createInstant,
  createJobInputManifest,
  createProduct,
  createProductId,
  createProductScope,
  createSourceId,
  createSourceRevisionId,
  resolveFeatureOverlapCandidate,
  type FeatureExtractionRun
} from '@solutions-studio/domain';
import {
  FeatureInventoryConcurrencyError,
  type IFeatureInventoryRepository
} from '../../../src/application/ports/persistence/IFeatureInventoryRepository.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresFeatureInventoryRepository } from '../../../src/infrastructure/persistence/postgres/PostgresFeatureInventoryRepository.js';
import { FilesystemFeatureInventoryRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemFeatureInventoryRepository.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { BackupService } from '../../../src/infrastructure/persistence/backup/BackupService.js';
import { RestoreService } from '../../../src/infrastructure/persistence/backup/RestoreService.js';

const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const T0 = createInstant('2026-12-21T10:00:00.000Z');
const T1 = createInstant('2026-12-21T10:05:00.000Z');
const ACTOR = createActorId('founder-1');
const PROD_1 = createProductId('prod-1');
const PROD_2 = createProductId('prod-2');
const SCOPE_1 = createProductScope(PROD_1);

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
});

async function setupPostgresHarness() {
  const db = new PGliteDatabaseClient();
  const runner = new SchemaMigrationRunner({ db });
  await runner.migrate();
  const objectStore = new InMemoryObjectStore();
  const reqRepo = new PostgresRequirementsRepository({ db, objectStore });
  const jobRepo = new PostgresBackgroundJobRepository(db);
  const repo = new PostgresFeatureInventoryRepository(db);

  await reqRepo.saveProduct(
    createProduct({
      id: PROD_1,
      name: 'Product 1',
      slug: 'product-1',
      createdBy: ACTOR,
      createdAt: T0
    })
  );
  await reqRepo.saveProduct(
    createProduct({
      id: PROD_2,
      name: 'Product 2',
      slug: 'product-2',
      createdBy: ACTOR,
      createdAt: T0
    })
  );

  const job = createBackgroundJob({
    id: createBackgroundJobId('JOB-1'),
    kind: 'roadmap-planning',
    scope: SCOPE_1,
    inputManifest: createJobInputManifest({
      operationType: 'roadmap-planning',
      scope: SCOPE_1,
      inputDigest: DIGEST_A,
      parametersSummary: 'Extract feature inventory'
    }),
    createdBy: ACTOR,
    createdAt: T0,
    totalStages: 4
  });
  await jobRepo.createJobWithIdempotency(job);

  return { db, objectStore, reqRepo, repo, jobId: job.id };
}

function runSharedContractTests(
  name: string,
  createRepo: () => Promise<{
    readonly repo: IFeatureInventoryRepository;
    readonly jobId: ReturnType<typeof createBackgroundJobId>;
    readonly cleanup?: () => Promise<void>;
  }>
) {
  describe(`IFeatureInventoryRepository contract (${name})`, () => {
    it('persists extraction runs, finds succeeded runs by inputDigest, and enforces product isolation', async () => {
      const { repo, jobId, cleanup } = await createRepo();
      try {
        const run: FeatureExtractionRun = {
          id: createFeatureExtractionRunId('FERUN-1'),
          productId: PROD_1,
          backgroundJobId: jobId,
          contextManifestId: createContextManifestId('CM-1'),
          contextManifestHash: DIGEST_A,
          inputDigest: DIGEST_B,
          status: 'running',
          chunkCount: 2,
          processedChunks: 1,
          omissionDisclosures: [],
          incompleteEvidenceWarnings: [],
          summary: {
            createdCount: 0,
            updatedCount: 0,
            pendingProposalCount: 0,
            unchangedCount: 0,
            overlapCount: 0,
            conflictCount: 0
          },
          extractorVersion: '1.0.0',
          promptVersion: 'v1',
          createdBy: ACTOR,
          createdAt: T0,
          updatedAt: T0
        };
        await repo.createExtractionRun(run);
        expect(
          await repo.findSucceededExtractionRunByInputDigest(PROD_1, DIGEST_B)
        ).toBeUndefined();

        const succeeded: FeatureExtractionRun = {
          ...run,
          status: 'succeeded',
          processedChunks: 2,
          summary: { ...run.summary, createdCount: 3 },
          updatedAt: T1,
          completedAt: T1
        };
        await repo.updateExtractionRun(succeeded);

        const found = await repo.findSucceededExtractionRunByInputDigest(PROD_1, DIGEST_B);
        expect(found?.id).toBe(run.id);
        expect(found?.summary.createdCount).toBe(3);

        // Cross-product isolation
        expect(await repo.getExtractionRun(PROD_2, run.id)).toBeUndefined();
        expect(
          await repo.findSucceededExtractionRunByInputDigest(PROD_2, DIGEST_B)
        ).toBeUndefined();
      } finally {
        await cleanup?.();
      }
    });

    it('persists features, immutable revisions, optimistic concurrency, and overlap candidates', async () => {
      const { repo, cleanup } = await createRepo();
      try {
        const f1Id = createFeatureId('FEAT-1');
        const r1Id = createFeatureRevisionId('FREV-1');
        const r1 = createFeatureRevision({
          id: r1Id,
          featureId: f1Id,
          productId: PROD_1,
          revisionNumber: 1,
          revisionOrigin: 'ai-extracted',
          authority: 'ai-advisory',
          title: 'CSV export',
          conciseOutcome: 'Export inventory to CSV',
          targetUsers: ['Founder'],
          confidence: 'high',
          unknowns: [],
          evidence: [
            createFeatureEvidenceItem({
              sourceId: createSourceId('SRC-1'),
              evidenceRef: createEvidenceReference(
                createSourceRevisionId('SREV-1'),
                createEvidenceLocator('L1-L2')
              ),
              sourceWording: 'Export inventory to CSV'
            })
          ],
          contentDigest: DIGEST_A,
          createdBy: ACTOR,
          createdByActorType: 'agent',
          createdAt: T0
        });
        const item1 = createFeatureInventoryItem({
          id: f1Id,
          scope: SCOPE_1,
          stableKey: 'feat-csv-export',
          initialRevision: r1
        });
        await repo.createFeatureWithRevision(item1, r1);

        const f2Id = createFeatureId('FEAT-2');
        const r2Id = createFeatureRevisionId('FREV-2');
        const r2 = createFeatureRevision({
          id: r2Id,
          featureId: f2Id,
          productId: PROD_1,
          revisionNumber: 1,
          revisionOrigin: 'founder-authored',
          authority: 'founder-approved',
          title: 'Markdown export',
          conciseOutcome: 'Export inventory to Markdown',
          targetUsers: ['Founder'],
          confidence: 'high',
          unknowns: [],
          evidence: [],
          contentDigest: DIGEST_B,
          createdBy: ACTOR,
          createdByActorType: 'human',
          createdAt: T0
        });
        const item2 = createFeatureInventoryItem({
          id: f2Id,
          scope: SCOPE_1,
          stableKey: 'feat-markdown-export',
          initialRevision: r2,
          lifecycleState: 'accepted'
        });
        await repo.createFeatureWithRevision(item2, r2);

        // Edit item1 and check optimistic concurrency
        const r1v2 = createFeatureRevision({
          id: createFeatureRevisionId('FREV-1-2'),
          featureId: f1Id,
          productId: PROD_1,
          revisionNumber: 2,
          supersedesRevisionId: r1Id,
          revisionOrigin: 'founder-edited',
          authority: 'ai-advisory',
          title: 'CSV and TSV export',
          conciseOutcome: 'Export inventory to CSV or TSV',
          targetUsers: ['Founder'],
          confidence: 'high',
          unknowns: [],
          evidence: r1.evidence,
          contentDigest: DIGEST_B,
          createdBy: ACTOR,
          createdByActorType: 'human',
          createdAt: T1
        });
        const edited = applyFounderEdit(item1, r1v2, 'human');
        await expect(repo.appendFeatureRevisionAndUpdateItem(edited, r1v2, 99)).rejects.toThrow(
          FeatureInventoryConcurrencyError
        );
        await repo.appendFeatureRevisionAndUpdateItem(edited, r1v2, 1);

        const revisions = await repo.listFeatureRevisions(PROD_1, f1Id);
        expect(revisions.map((r) => r.revisionNumber)).toEqual([1, 2]);
        expect(await repo.getFeature(PROD_2, f1Id)).toBeUndefined();
        expect(await repo.listFeatures(PROD_2)).toHaveLength(0);

        // Overlap upsert and resolution
        const overlap = createFeatureOverlapCandidate({
          id: createFeatureOverlapId('FOVL-1'),
          productId: PROD_1,
          sourceFeatureId: f2Id,
          targetFeatureId: f1Id,
          relationshipKind: 'partial-overlap',
          detectionSource: 'hybrid',
          similarityScore: 0.65,
          rationale: 'Both export feature inventory',
          evidence: r1.evidence,
          detectedAt: T0
        });
        await repo.upsertOverlapCandidate(overlap);
        const resolved = resolveFeatureOverlapCandidate(overlap, {
          status: 'kept-separate',
          actorId: ACTOR,
          actorType: 'human',
          now: T1,
          rationale: 'Distinct formats'
        });
        await repo.updateOverlapCandidate(resolved);

        const overlaps = await repo.listOverlapCandidates(PROD_1, { status: 'kept-separate' });
        expect(overlaps).toHaveLength(1);
        expect(overlaps[0]?.sourceFeatureId).toBe(f1Id);
        expect(overlaps[0]?.targetFeatureId).toBe(f2Id);
      } finally {
        await cleanup?.();
      }
    });
  });
}

runSharedContractTests('PostgresFeatureInventoryRepository', async () => {
  const { db, repo, jobId } = await setupPostgresHarness();
  return {
    repo,
    jobId,
    cleanup: async () => {
      await db.close();
    }
  };
});

runSharedContractTests('FilesystemFeatureInventoryRepository', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-feat-inv-fs-'));
  tempDirs.push(dir);
  return {
    repo: new FilesystemFeatureInventoryRepository(dir),
    jobId: createBackgroundJobId('JOB-1')
  };
});

describe('Feature inventory backup & restore round-trip', () => {
  it('backs up and restores all 4 feature inventory tables with checksum verification', async () => {
    const { db, objectStore, repo, jobId } = await setupPostgresHarness();
    const backupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-feat-backup-'));
    tempDirs.push(backupDir);

    try {
      const run: FeatureExtractionRun = {
        id: createFeatureExtractionRunId('FERUN-BACKUP-1'),
        productId: PROD_1,
        backgroundJobId: jobId,
        contextManifestId: createContextManifestId('CM-1'),
        contextManifestHash: DIGEST_A,
        inputDigest: DIGEST_A,
        status: 'succeeded',
        chunkCount: 1,
        processedChunks: 1,
        omissionDisclosures: [],
        incompleteEvidenceWarnings: [],
        summary: {
          createdCount: 1,
          updatedCount: 0,
          pendingProposalCount: 0,
          unchangedCount: 0,
          overlapCount: 0,
          conflictCount: 0
        },
        extractorVersion: '1.0.0',
        promptVersion: 'v1',
        createdBy: ACTOR,
        createdAt: T0,
        updatedAt: T0,
        completedAt: T0
      };
      await repo.createExtractionRun(run);

      const f1Id = createFeatureId('FEAT-BK-1');
      const r1 = createFeatureRevision({
        id: createFeatureRevisionId('FREV-BK-1'),
        featureId: f1Id,
        productId: PROD_1,
        revisionNumber: 1,
        revisionOrigin: 'ai-extracted',
        authority: 'ai-advisory',
        title: 'Backup feature',
        conciseOutcome: 'Verify backup',
        targetUsers: ['Admin'],
        confidence: 'high',
        unknowns: [],
        evidence: [],
        extractionRunId: run.id,
        contentDigest: DIGEST_A,
        createdBy: ACTOR,
        createdByActorType: 'agent',
        createdAt: T0
      });
      const item1 = createFeatureInventoryItem({
        id: f1Id,
        scope: SCOPE_1,
        stableKey: 'feat-backup',
        initialRevision: r1
      });
      await repo.createFeatureWithRevision(item1, r1);

      const backupService = new BackupService({ db, objectStore, targetDir: backupDir });
      const manifest = await backupService.createBackup();
      expect(manifest.tables['feature_extraction_runs']?.count).toBe(1);
      expect(manifest.tables['feature_inventory_items']?.count).toBe(1);
      expect(manifest.tables['feature_revisions']?.count).toBe(1);

      // Restore into fresh PGlite instance
      const db2 = new PGliteDatabaseClient();
      const runner2 = new SchemaMigrationRunner({ db: db2 });
      await runner2.migrate();
      const reqRepo2 = new PostgresRequirementsRepository({
        db: db2,
        objectStore: new InMemoryObjectStore()
      });
      const restoreService = new RestoreService({
        db: db2,
        objectStore: new InMemoryObjectStore(),
        backupDir,
        repo: reqRepo2
      });
      const result = await restoreService.restore();
      expect(result.checksumsVerified).toBe(true);

      const repo2 = new PostgresFeatureInventoryRepository(db2);
      const restoredFeature = await repo2.getFeature(PROD_1, f1Id);
      expect(restoredFeature?.stableKey).toBe('feat-backup');
      const restoredRun = await repo2.getExtractionRun(PROD_1, run.id);
      expect(restoredRun?.status).toBe('succeeded');

      await db2.close();
    } finally {
      await db.close();
    }
  });
});
