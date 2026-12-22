import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyFounderPriorityRevision,
  createActorId,
  createClarificationProposal,
  createClarificationProposalId,
  createEvidenceLocator,
  createEvidenceReference,
  createFeatureDependencyEdge,
  createFeatureDependencyEdgeRevision,
  createFeatureEvidenceItem,
  createFeatureId,
  createFeatureInventoryItem,
  createFeaturePriorityRevision,
  createFeaturePriorityRecord,
  createFeatureRevision,
  createFeatureRevisionId,
  createInitiative,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createPriorityConflictRecord,
  createProduct,
  createProductBusinessGoal,
  createProductId,
  createProductScope,
  createSourceId,
  createSourceRevisionId
} from '@solutions-studio/domain';
import type { IFeaturePrioritizationRepository } from '../../../src/application/ports/persistence/IFeaturePrioritizationRepository.js';
import type { IRequirementsRepository } from '../../../src/application/ports/persistence/IRequirementsRepository.js';
import { OptimisticConcurrencyConflictError } from '../../../src/application/use-cases/ReconciliationErrors.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { PostgresFeatureInventoryRepository } from '../../../src/infrastructure/persistence/postgres/PostgresFeatureInventoryRepository.js';
import { PostgresFeaturePrioritizationRepository } from '../../../src/infrastructure/persistence/postgres/PostgresFeaturePrioritizationRepository.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemFeaturePrioritizationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemFeaturePrioritizationRepository.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { BackupService } from '../../../src/infrastructure/persistence/backup/BackupService.js';
import { RestoreService } from '../../../src/infrastructure/persistence/backup/RestoreService.js';

const NOW = createInstant('2026-12-22T00:00:00.000Z');
const LATER = createInstant('2026-12-22T01:00:00.000Z');
const ACTOR = createActorId('founder-1');
const PROD_1 = createProductId('prod-1');
const PROD_2 = createProductId('prod-2');
const INIT_1 = createInitiativeId('init-1');
const SCOPE_1 = createProductScope(PROD_1);
const SCOPE_2 = createProductScope(PROD_2);

function sha256(s: string): string {
  return createHash('sha256').update(s, 'utf8').digest('hex');
}

const cleanups: (() => Promise<void>)[] = [];

afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((fn) => fn()));
});

async function setupAdapters(): Promise<
  {
    readonly kind: 'postgres' | 'filesystem';
    readonly reqRepo: IRequirementsRepository;
    readonly prioRepo: IFeaturePrioritizationRepository;
    readonly db?: PGliteDatabaseClient;
    readonly baseDir?: string;
  }[]
> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fp-repo-fs-'));
  cleanups.push(() => fs.rm(dir, { recursive: true, force: true }));

  const db = new PGliteDatabaseClient();
  await new SchemaMigrationRunner({ db }).migrate();
  cleanups.push(() => db.close());

  const pgReq = new PostgresRequirementsRepository({
    db,
    objectStore: new InMemoryObjectStore()
  });
  const pgFeat = new PostgresFeatureInventoryRepository(db);
  const pgPrio = new PostgresFeaturePrioritizationRepository(db);

  const fsReq = new FilesystemRequirementsRepository({ baseDir: dir });
  const fsPrio = new FilesystemFeaturePrioritizationRepository(dir);

  for (const prodId of [PROD_1, PROD_2]) {
    const scope = createProductScope(prodId);
    const prod = createProduct({
      id: prodId,
      name: `Product ${prodId}`,
      slug: `product-${prodId}`,
      description: 'Desc',
      createdAt: NOW,
      createdBy: ACTOR
    });
    await pgReq.saveProduct(prod);
    await fsReq.saveProduct(prod);

    const src = await pgReq.captureSourceRevision({
      sourceId: createSourceId(`src-${prodId}`),
      sourceType: 'knowledge-document',
      category: 'business-strategy',
      title: 'Strategy',
      scope,
      actorId: ACTOR,
      capturedAt: NOW,
      markdownText: '# Strategy\nDeliver core capabilities.'
    });
    await fsReq.captureSourceRevision({
      sourceId: createSourceId(`src-${prodId}`),
      sourceType: 'knowledge-document',
      category: 'business-strategy',
      title: 'Strategy',
      scope,
      actorId: ACTOR,
      capturedAt: NOW,
      markdownText: '# Strategy\nDeliver core capabilities.'
    });

    for (const fId of [`${prodId}-f1`, `${prodId}-f2`]) {
      const rev = createFeatureRevision({
        id: createFeatureRevisionId(`frev-${fId}`),
        featureId: createFeatureId(fId),
        productId: prodId,
        revisionNumber: 1,
        revisionOrigin: 'founder-authored',
        authority: 'founder-approved',
        title: fId,
        conciseOutcome: `${fId} outcome`,
        targetUsers: ['Founder'],
        confidence: 'high',
        unknowns: [],
        evidence: [
          createFeatureEvidenceItem({
            sourceId: createSourceId(`src-${prodId}`),
            evidenceRef: createEvidenceReference(
              src.revision.id,
              createEvidenceLocator('section:1')
            ),
            sourceWording: fId
          })
        ],
        contentDigest: sha256(fId),
        createdBy: ACTOR,
        createdByActorType: 'human',
        createdAt: NOW
      });
      const item = createFeatureInventoryItem({
        id: createFeatureId(fId),
        scope,
        stableKey: fId,
        initialRevision: rev
      });
      await pgFeat.createFeatureWithRevision(item, rev);
    }
  }

  await pgReq.saveInitiative(
    createInitiative({
      id: INIT_1,
      productId: PROD_1,
      name: 'Init 1',
      slug: 'init-1',
      description: 'Desc',
      createdAt: NOW,
      createdBy: ACTOR
    })
  );
  await fsReq.saveInitiative(
    createInitiative({
      id: INIT_1,
      productId: PROD_1,
      name: 'Init 1',
      slug: 'init-1',
      description: 'Desc',
      createdAt: NOW,
      createdBy: ACTOR
    })
  );

  return [
    { kind: 'postgres', reqRepo: pgReq, prioRepo: pgPrio, db },
    { kind: 'filesystem', reqRepo: fsReq, prioRepo: fsPrio, baseDir: dir }
  ];
}

describe('FeaturePrioritizationRepository parity & scope isolation', () => {
  it('supports goals, priority revisions, edges, conflicts, optimistic locking, and cross-product isolation', async () => {
    const adapters = await setupAdapters();
    for (const { prioRepo, reqRepo } of adapters) {
      const goal = createProductBusinessGoal({
        id: 'bgoal-1',
        scope: SCOPE_1,
        title: 'Primary Goal',
        description: 'Deliver auth first',
        targetOutcome: 'Secure login',
        importance: 'primary',
        rank: 1,
        actorId: ACTOR,
        actorType: 'human',
        now: NOW
      });
      await prioRepo.saveBusinessGoal(goal);
      expect(await prioRepo.getBusinessGoal(PROD_2, goal.id)).toBeUndefined();
      expect(await prioRepo.listBusinessGoals(PROD_1)).toHaveLength(1);

      const f1 = createFeatureId(`${PROD_1}-f1`);
      const f2 = createFeatureId(`${PROD_1}-f2`);
      const rev1 = createFeaturePriorityRevision({
        id: 'fpriorev-1',
        priorityId: 'fprio-1',
        featureId: f1,
        productId: PROD_1,
        revisionNumber: 1,
        revisionOrigin: 'ai-recommended',
        authority: 'ai-advisory',
        priorityTier: 'high',
        proposedRank: 1,
        qualitativeEffort: 'm',
        uncertaintyLevel: 'medium',
        confidence: 'medium',
        rationale: 'Supports primary goal.',
        scoringDimensions: {
          businessGoalAlignment: {
            level: 'strong',
            citedGoalIds: [goal.id],
            sourceEvidenceRefs: [],
            rationale: 'Matches primary goal.'
          },
          customerNeed: { level: 'high', evidenceRefs: [], rationale: 'Needed.' },
          riskProfile: { level: 'low', rationale: 'Low risk.' },
          strategicValue: { level: 'high', rationale: 'High value.' },
          capabilityGapImpact: { summary: 'New feature.' },
          explicitConstraints: []
        },
        pinnedFeatureRevisionId: `frev-${PROD_1}-f1`,
        pinnedFeatureContentDigest: sha256(`${PROD_1}-f1`),
        contentDigest: sha256('rev1'),
        createdBy: ACTOR,
        createdByActorType: 'system',
        createdAt: NOW
      });
      const rec1 = createFeaturePriorityRecord({
        id: 'fprio-1',
        scope: SCOPE_1,
        activeRevision: rev1
      });
      await prioRepo.saveFeaturePriority(rec1, rev1);

      // Optimistic concurrency check
      const rev2 = createFeaturePriorityRevision({
        ...rev1,
        id: 'fpriorev-2',
        revisionNumber: 2,
        supersedesRevisionId: rev1.id,
        revisionOrigin: 'founder-set',
        authority: 'founder-approved',
        priorityTier: 'must-have',
        proposedRank: 1,
        rationale: 'Founder approved.',
        contentDigest: sha256('rev2'),
        createdBy: ACTOR,
        createdByActorType: 'human',
        createdAt: LATER
      });
      const updatedRec = applyFounderPriorityRevision(rec1, rev2, 'Founder');
      await expect(
        prioRepo.updateFeaturePriorityWithRevision({
          record: updatedRec,
          newRevision: rev2,
          expectedVersion: 99
        })
      ).rejects.toThrow(OptimisticConcurrencyConflictError);

      await prioRepo.updateFeaturePriorityWithRevision({
        record: updatedRec,
        newRevision: rev2,
        expectedVersion: 1
      });
      expect(await prioRepo.listFeaturePriorityRevisions(PROD_1, rec1.id)).toHaveLength(2);
      expect(await prioRepo.listFeaturePriorities(PROD_2)).toHaveLength(0);

      // Dependency edge
      const edgeRev = createFeatureDependencyEdgeRevision({
        id: 'fedgerev-1',
        edgeId: 'fedge-1',
        productId: PROD_1,
        revisionNumber: 1,
        revisionOrigin: 'founder-authored',
        authority: 'founder-approved',
        status: 'accepted',
        edgeType: 'hard-prerequisite',
        rationale: 'f1 before f2',
        missingEvidence: ['Founder-authored'],
        confidence: 'high',
        contentDigest: sha256('edge1'),
        createdBy: ACTOR,
        createdByActorType: 'human',
        createdAt: NOW
      });
      const edge = createFeatureDependencyEdge({
        id: 'fedge-1',
        scope: SCOPE_1,
        prerequisiteFeatureId: f1,
        dependentFeatureId: f2,
        edgeType: 'hard-prerequisite',
        activeRevision: edgeRev
      });
      await prioRepo.saveDependencyEdge(edge, edgeRev);
      expect(await prioRepo.listDependencyEdges(PROD_1)).toHaveLength(1);
      expect(await prioRepo.listDependencyEdges(PROD_2)).toHaveLength(0);

      // Conflict
      const conflict = createPriorityConflictRecord({
        id: 'pconf-1',
        scope: SCOPE_1,
        conflictKind: 'priority-goal-conflict',
        affectedFeatureIds: [f1, f2],
        title: 'Tradeoff',
        rationale: 'Competing goals',
        remediationOptions: ['Pick f1 first'],
        createdBy: ACTOR,
        now: NOW
      });
      await prioRepo.savePriorityConflict(conflict);
      expect(await prioRepo.listPriorityConflicts(PROD_1)).toHaveLength(1);
      expect(await prioRepo.listPriorityConflicts(PROD_2)).toHaveLength(0);

      // ProductScope vs InitiativeScope decision queue isolation
      const prodProposal = createClarificationProposal({
        id: createClarificationProposalId('cprop-prod-1'),
        scope: SCOPE_1,
        inputDigest: sha256('in-prod'),
        groupKey: sha256('grp-prod'),
        authorityClass: 'material-product-decision',
        requiresFounderDecision: true,
        findingIds: [],
        affectedFeatureIds: [f1, f2],
        affectedRequirementRevisionIds: [],
        affectedScopeSummary: 'Product tradeoff',
        question: 'Which feature first?',
        whyMaterial: 'Competing goals',
        alternatives: [
          { id: 'a1', label: 'A1', description: 'D1', tradeoffs: ['T1'] },
          { id: 'a2', label: 'A2', description: 'D2', tradeoffs: ['T2'] }
        ],
        recommendedAlternativeId: 'a1',
        recommendationRationale: 'R',
        recommendationTradeoffs: ['RT'],
        evidence: [
          createEvidenceReference(
            createSourceRevisionId('srev-1'),
            createEvidenceLocator('section:1')
          )
        ],
        establishedFacts: [
          {
            statement: 'Fact',
            evidence: [
              createEvidenceReference(
                createSourceRevisionId('srev-1'),
                createEvidenceLocator('section:1')
              )
            ]
          }
        ],
        isDesignRelated: false,
        createdBy: ACTOR,
        createdAt: NOW,
        updatedAt: NOW
      });
      await reqRepo.saveClarificationProposal(prodProposal);

      const initScope = createInitiativeScope(PROD_1, INIT_1);
      expect(await reqRepo.listClarificationProposals(SCOPE_1)).toHaveLength(1);
      expect(await reqRepo.listClarificationProposals(initScope)).toHaveLength(0);
      expect(await reqRepo.listClarificationProposals(SCOPE_2)).toHaveLength(0);
    }
  });

  it('round-trips new prioritization tables and product-scoped decisions through BackupService & RestoreService', async () => {
    const adapters = await setupAdapters();
    const pg = adapters.find((a) => a.kind === 'postgres')!;
    const db = pg.db!;

    const backupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fp-backup-'));
    cleanups.push(() => fs.rm(backupDir, { recursive: true, force: true }));
    const objStore = new InMemoryObjectStore();

    await pg.prioRepo.saveBusinessGoal(
      createProductBusinessGoal({
        id: 'bgoal-bk-1',
        scope: SCOPE_1,
        title: 'Backup Goal',
        description: 'Persist through restore',
        targetOutcome: 'Restored',
        importance: 'primary',
        rank: 1,
        actorId: ACTOR,
        actorType: 'human',
        now: NOW
      })
    );

    const backupService = new BackupService({ db, objectStore: objStore, targetDir: backupDir });
    const manifest = await backupService.createBackup();
    expect(Object.keys(manifest.tables).length).toBeGreaterThan(0);

    // Wipe and restore into a fresh DB
    const db2 = new PGliteDatabaseClient();
    await new SchemaMigrationRunner({ db: db2 }).migrate();
    cleanups.push(() => db2.close());

    const restoreService = new RestoreService({
      db: db2,
      objectStore: objStore,
      backupDir,
      repo: new PostgresRequirementsRepository({ db: db2, objectStore: objStore })
    });
    const report = await restoreService.restore();
    expect(report.verified).toBe(true);

    const restoredRepo = new PostgresFeaturePrioritizationRepository(db2);
    const goals = await restoredRepo.listBusinessGoals(PROD_1);
    expect(goals).toHaveLength(1);
    expect(goals[0]?.title).toBe('Backup Goal');
  });
});
