import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { afterEach, describe, expect, it } from 'vitest';
import {
  approveRoadmapRevision,
  createInstant,
  createProductId,
  createProductRoadmap,
  createRegisteredRepository,
  createRoadmapApprovalAuditRecord,
  createRoadmapEpic,
  createRoadmapEpicSelectionRecord,
  createRoadmapGenerationRun,
  createRoadmapRevision,
  createRoadmapUnassignedFeature,
  RoadmapRevisionImmutabilityError
} from '@solutions-studio/domain';
import type { IRoadmapRepository } from '../../../src/application/ports/persistence/IRoadmapRepository.js';
import { RoadmapConcurrencyError } from '../../../src/application/use-cases/roadmap/RoadmapGenerationErrors.js';
import { FilesystemRoadmapRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRoadmapRepository.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { PostgresRoadmapRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRoadmapRepository.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';

const DIGEST = 'd'.repeat(64);
const NOW = createInstant('2026-01-01T00:00:00.000Z');
const PROD_1 = createProductId('prod-1');
const PROD_2 = createProductId('prod-2');

function buildRevision1(productId = PROD_1) {
  const epic = createRoadmapEpic({
    id: 'epic-1',
    initiativeId: 'init-1',
    initiativeBinding: 'proposed-new-initiative',
    epicKey: 'foundation',
    title: 'Shared Foundation',
    outcome: 'Establish core platform.',
    rationale: 'Prerequisite for delivery.',
    epicKind: 'shared-foundation',
    executability: 'executable',
    targetRepositoryId: 'repo-1',
    targetRepositorySlug: 'org/api',
    sequenceOrder: 1,
    releaseWave: 1,
    riskLevel: 'low',
    riskSummary: 'Low risk.',
    featureMappings: [
      {
        featureId: 'feat-1',
        featureRevisionId: 'frev-1',
        featureContentDigest: DIGEST,
        roleInEpic: 'foundation',
        rationale: 'Primary.'
      }
    ]
  });

  return createRoadmapRevision({
    id: `rrev-1-${productId}`,
    roadmapId: `roadmap-${productId}`,
    productId,
    revisionNumber: 1,
    revisionOrigin: 'ai-generated',
    authority: 'ai-advisory',
    inputDigest: DIGEST,
    graphDigest: DIGEST,
    pinnedPriorityRevisionMap: {},
    pinnedDependencyEdgeRevisionMap: {},
    pinnedAlignmentRevisionMap: { 'align-1': 'farev-1' as never },
    epics: [epic],
    unassignedFeatures: [
      createRoadmapUnassignedFeature({
        featureId: 'feat-2',
        featureRevisionId: 'frev-2',
        featureContentDigest: DIGEST,
        reasonKind: 'deferred-by-priority',
        rationale: 'Deferred.'
      })
    ],
    epicDependencies: [],
    crossRepoFlags: [],
    conflicts: [],
    coverageSummary: {
      totalInputFeatures: 2,
      acceptedFeatureCount: 1,
      deferredFeatureCount: 1,
      assignedAcceptedFeatureCount: 1,
      unassignedAcceptedFeatureCount: 0,
      deferredVisibleCount: 1,
      epicCount: 1,
      executableEpicCount: 1,
      blockedEpicCount: 0,
      crossRepoDependencyCount: 0,
      blockingConflictCount: 0
    },
    createdBy: 'system',
    createdByActorType: 'system',
    createdAt: NOW
  });
}

describe('RoadmapRepository parity (Postgres + Filesystem)', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function createAdapters(): Promise<
    {
      readonly name: string;
      readonly repo: IRoadmapRepository;
    }[]
  > {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'roadmap-repo-fs-'));
    cleanups.push(() => fs.rm(tmpDir, { recursive: true, force: true }));

    const pglite = new PGlite();
    const db = new PGliteDatabaseClient({ pgliteInstance: pglite });
    const runner = new SchemaMigrationRunner({ db });
    await runner.migrate();
    await db.query(
      `INSERT INTO products (id, name, slug, lifecycle_state, is_legacy, created_at, created_by, updated_at)
       VALUES ($1, 'Prod 1', 'prod-1', 'ACTIVE', FALSE, $3, 'founder-1', $3),
              ($2, 'Prod 2', 'prod-2', 'ACTIVE', FALSE, $3, 'founder-1', $3);`,
      [PROD_1, PROD_2, NOW]
    );
    await db.query(
      `INSERT INTO registered_repositories (
         id, product_id, provider, repository_slug, access_mode, status, registered_at, registered_by
       ) VALUES ('repo-1', $1, 'github', 'org/api', 'read-only', 'ACTIVE', $2, 'founder-1');`,
      [PROD_1, NOW]
    );
    await db.query(
      `INSERT INTO initiatives (
         id, product_id, name, slug, lifecycle_state, selected_repository_id, is_legacy, created_at, created_by, updated_at
       ) VALUES ('init-1', $1, 'Init 1', 'init-1', 'ACTIVE', 'repo-1', FALSE, $2, 'founder-1', $2);`,
      [PROD_1, NOW]
    );
    cleanups.push(async () => {
      await db.close();
      await pglite.close();
    });

    return [
      { name: 'Filesystem', repo: new FilesystemRoadmapRepository(tmpDir) },
      { name: 'Postgres', repo: new PostgresRoadmapRepository(db) }
    ];
  }

  it('persists runs, append-only revisions, optimistic concurrency, and product isolation', async () => {
    const adapters = await createAdapters();
    for (const { repo } of adapters) {
      const run = createRoadmapGenerationRun({
        id: 'run-1',
        productId: PROD_1,
        contextManifestId: 'cm-1',
        contextManifestHash: DIGEST,
        pinnedFeatureRevisionMap: { 'feat-1': 'frev-1' as never },
        pinnedPriorityRevisionMap: {},
        pinnedDependencyEdgeRevisionMap: {},
        pinnedAlignmentRunIds: ['arun-1', 'arun-2'],
        pinnedAlignmentRevisionMap: { 'align-1': 'farev-1' as never },
        inputDigest: DIGEST,
        status: 'succeeded',
        summary: 'Succeeded',
        createdBy: 'founder-1',
        createdAt: NOW,
        completedAt: NOW
      });
      await repo.saveGenerationRun(run);
      const found = await repo.findLatestSucceededGenerationRunByInputDigest(PROD_1, DIGEST);
      expect(found?.id).toBe('run-1');
      expect(found?.pinnedAlignmentRunIds).toEqual(['arun-1', 'arun-2']);
      expect(await repo.getGenerationRun(PROD_2, run.id)).toBeUndefined();

      const r1 = buildRevision1(PROD_1);
      const roadmap0 = createProductRoadmap({
        id: `roadmap-${PROD_1}`,
        productId: PROD_1,
        initialRevision: r1
      });
      await repo.saveProductRoadmapWithInitialRevision(roadmap0, r1);

      const { roadmap: roadmap1, approvedRevision: r2 } = approveRoadmapRevision(roadmap0, r1, {
        approvedRevisionId: 'rrev-2',
        approvedBy: 'founder-1',
        approvedByName: 'Founder',
        actorType: 'human',
        approvedAt: NOW
      });

      await repo.appendRoadmapRevision({
        roadmap: roadmap1,
        newRevision: r2,
        expectedVersion: roadmap0.version
      });

      // Stale expectedVersion fails with RoadmapConcurrencyError
      await expect(
        repo.appendRoadmapRevision({
          roadmap: roadmap1,
          newRevision: createRoadmapRevision({
            ...r1,
            id: 'rrev-3',
            revisionNumber: 3,
            supersedesRevisionId: r2.id
          }),
          expectedVersion: roadmap0.version
        })
      ).rejects.toThrow(RoadmapConcurrencyError);

      // Duplicate revision ID fails immutably
      await expect(
        repo.appendRoadmapRevision({
          roadmap: roadmap1,
          newRevision: r2
        })
      ).rejects.toThrow();

      // Cross-product isolation
      expect(await repo.getProductRoadmap(PROD_2)).toBeUndefined();
      expect(await repo.getRoadmapRevision(PROD_2, r1.id)).toBeUndefined();

      const revs = await repo.listRoadmapRevisions(PROD_1);
      expect(revs.map((r) => r.revisionNumber)).toEqual([2, 1]);
      expect(revs[1]!.authority).toBe('ai-advisory');
      expect(revs[0]!.authority).toBe('founder-approved');
    }
  });

  it('FilesystemRoadmapRepository explicitly rejects overwriting an existing revision', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'roadmap-immut-'));
    cleanups.push(() => fs.rm(tmpDir, { recursive: true, force: true }));
    const repo = new FilesystemRoadmapRepository(tmpDir);
    const r1 = buildRevision1(PROD_1);
    const roadmap = createProductRoadmap({
      id: `roadmap-${PROD_1}`,
      productId: PROD_1,
      initialRevision: r1
    });
    await repo.saveProductRoadmapWithInitialRevision(roadmap, r1);
    await expect(repo.appendRoadmapRevision({ roadmap, newRevision: r1 })).rejects.toThrow(
      RoadmapRevisionImmutabilityError
    );
  });

  it('persists approval audit records and initiative selections across both adapters', async () => {
    const adapters = await createAdapters();
    const regRepo = createRegisteredRepository({
      id: 'repo-1',
      productId: PROD_1,
      provider: 'github',
      repositorySlug: 'org/api',
      registeredBy: 'founder-1',
      registeredAt: NOW
    });

    for (const { repo } of adapters) {
      const r1 = buildRevision1(PROD_1);
      const roadmap0 = createProductRoadmap({
        id: `roadmap-${PROD_1}`,
        productId: PROD_1,
        initialRevision: r1,
        createdBy: 'system',
        createdAt: NOW
      });
      await repo.saveProductRoadmapWithInitialRevision(roadmap0, r1);

      const { roadmap: roadmap1, approvedRevision: r2 } = approveRoadmapRevision(roadmap0, r1, {
        approvedRevisionId: 'rrev-2',
        approvedBy: 'founder-1',
        approvedByName: 'Founder One',
        actorType: 'human',
        approvedAt: NOW
      });
      await repo.appendRoadmapRevision({
        roadmap: roadmap1,
        newRevision: r2,
        expectedVersion: roadmap0.version
      });

      const audit = createRoadmapApprovalAuditRecord({
        id: 'raudit-1',
        productId: PROD_1,
        roadmapId: roadmap1.id,
        sourceRevisionId: r1.id,
        approvedRevisionId: r2.id,
        revisionNumber: r2.revisionNumber,
        inputDigest: r2.inputDigest,
        contentDigest: r2.contentDigest,
        graphDigest: r2.graphDigest,
        approvedBy: 'founder-1',
        approvedByName: 'Founder One',
        actorType: 'human',
        approvedAt: NOW,
        rationale: 'Approved for Q1',
        stalenessCheckedAt: NOW,
        blockingConflictCount: 0,
        executableEpicCount: 1,
        deferredFeatureCount: 1
      });
      await repo.saveApprovalAuditRecord(audit);

      const audits = await repo.listApprovalAuditRecords(PROD_1);
      expect(audits).toHaveLength(1);
      expect(audits[0]?.approvedRevisionId).toBe(r2.id);
      expect(await repo.listApprovalAuditRecords(PROD_2)).toHaveLength(0);

      const selection = createRoadmapEpicSelectionRecord({
        id: 'sel-1',
        productId: PROD_1,
        initiativeId: 'init-1',
        revision: r2,
        epicId: r2.epics[0]!.id,
        targetRepository: regRepo,
        roadmapApprovalAuditId: audit.id,
        selectedBy: 'founder-1',
        selectedByName: 'Founder One',
        selectedByActorType: 'human',
        selectedAt: NOW,
        rationale: 'Start with foundation epic'
      });
      await repo.saveInitiativeSelection(selection);

      const latest = await repo.getLatestInitiativeSelection(PROD_1, 'init-1' as never);
      expect(latest?.id).toBe('sel-1');
      expect(latest?.roadmapRevisionId).toBe(r2.id);

      const byEpic = await repo.findInitiativeSelectionByRoadmapEpic(
        PROD_1,
        r2.id,
        r2.epics[0]!.id
      );
      expect(byEpic?.id).toBe('sel-1');
      expect(await repo.listInitiativeSelectionsByProduct(PROD_1)).toHaveLength(1);
      expect(await repo.listInitiativeSelectionsByProduct(PROD_2)).toHaveLength(0);
    }
  });
});
