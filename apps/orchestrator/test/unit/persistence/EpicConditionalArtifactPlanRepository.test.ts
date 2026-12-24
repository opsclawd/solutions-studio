import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  approveEpicConditionalArtifactPlanRevision,
  createActorId,
  createAuthenticatedActor,
  createBackgroundJob,
  createBackgroundJobId,
  createEpicCompilationCandidate,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createEpicConditionalArtifactPlanId,
  createEpicConditionalArtifactPlanRevision,
  createEpicConditionalArtifactPlanRevisionId,
  createInitiative,
  createInitiativeScope,
  createInstant,
  createJobInputManifest,
  createProduct,
  createRequirementsBaselineId,
  type ConditionalArtifactEntry,
  type CrossArtifactValidationReport,
  type ProductId
} from '@solutions-studio/domain';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { BackupService } from '../../../src/infrastructure/persistence/backup/BackupService.js';
import { RestoreService } from '../../../src/infrastructure/persistence/backup/RestoreService.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresEpicCompilationRepository } from '../../../src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemEpicCompilationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import type { IEpicCompilationRepository } from '../../../src/application/ports/persistence/IEpicCompilationRepository.js';
import type { IBackgroundJobRepository } from '../../../src/application/ports/persistence/IBackgroundJobRepository.js';

const NOW = createInstant('2026-12-23T01:00:00.000Z');
const SHA256_A = '1'.repeat(64);
const HUMAN_ACTOR = createAuthenticatedActor({
  id: 'founder-1',
  name: 'Founder',
  actorType: 'human',
  capabilities: ['product:manage']
});

const CLEAN_CROSS_VALIDATION: CrossArtifactValidationReport = {
  schemaApiCrossValidation: { status: 'not-applicable', findingSummaries: [] },
  sharedDesignContractAlignment: {
    status: 'not-applicable',
    checkedContractIds: [],
    conflictSummaries: []
  },
  externalDesignReferenceValidation: {
    status: 'not-applicable',
    missingScreenRefs: [],
    invalidAssetRefs: [],
    unresolvedConflictSummaries: []
  },
  prototypeSecurityCheck: { status: 'not-applicable', violationSummaries: [] },
  gherkinScenarioValidation: { status: 'not-applicable', errorSummaries: [] }
};

function makeSkippedEntries(): ConditionalArtifactEntry[] {
  return ['process-diagram', 'state-diagram', 'prototype', 'sql-schema', 'openapi'].map((kind) => ({
    artifactKind: kind as ConditionalArtifactEntry['artifactKind'],
    applicability: 'skipped' as const,
    proposalSource: 'deterministic-rule' as const,
    rationale: `Skipped ${kind} in parity test`,
    evidenceSignals: []
  }));
}

describe('Dual-Adapter Persistence & Backup/Restore: EpicConditionalArtifactPlan (#142)', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function setupPostgres() {
    const db = new PGliteDatabaseClient();
    await new SchemaMigrationRunner({ db }).migrate();
    const objectStore = new InMemoryObjectStore();
    const reqRepo = new PostgresRequirementsRepository({ db, objectStore });
    const jobRepo = new PostgresBackgroundJobRepository(db);
    const epicRepo = new PostgresEpicCompilationRepository(db, jobRepo);
    cleanups.push(async () => {
      await db.close();
    });
    return { db, epicRepo, jobRepo, reqRepo, objectStore };
  }

  async function setupFilesystem() {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-cap-fs-'));
    cleanups.push(async () => {
      await fs.rm(dir, { recursive: true, force: true });
    });
    const jobRepo = new FilesystemBackgroundJobRepository(dir);
    const epicRepo = new FilesystemEpicCompilationRepository(dir, jobRepo);
    return { dir, epicRepo, jobRepo };
  }

  async function seedCandidate(
    epicRepo: IEpicCompilationRepository,
    _jobRepo: IBackgroundJobRepository,
    reqRepo?: PostgresRequirementsRepository
  ) {
    const product = createProduct({
      id: 'prod-cap-1',
      slug: 'prod-cap-1',
      name: 'CAP Product',
      createdAt: NOW,
      createdBy: createActorId('founder-1')
    });
    const initiative = createInitiative({
      id: 'init-cap-1',
      productId: product.id,
      slug: 'init-cap-1',
      name: 'CAP Initiative',
      lifecycleState: 'ACTIVE',
      createdAt: NOW,
      createdBy: createActorId('founder-1')
    });
    if (reqRepo) {
      await reqRepo.saveProduct(product);
      await reqRepo.saveInitiative(initiative);
    }

    const scope = createInitiativeScope(product.id, initiative.id);
    const jobId = createBackgroundJobId('job-cap-1');
    const job = createBackgroundJob({
      id: jobId,
      kind: 'epic-compilation',
      scope,
      inputManifest: createJobInputManifest({
        operationType: 'epic-compilation',
        scope,
        inputDigest: SHA256_A,
        parametersSummary: 'Test compilation'
      }),
      totalStages: 7,
      initialStageKey: 'validate-scope-and-inputs',
      initialStageLabel: 'Validate Scope',
      createdBy: createActorId('founder-1'),
      createdAt: NOW
    });

    const target = createEpicCompilationTarget({
      mode: 'greenfield-planning-only',
      targetStatus: 'prospective-unseeded',
      prospectiveRepositorySlug: 'cap-demo'
    });
    const inputManifest = createEpicCompilationInputManifest({
      productId: product.id,
      initiativeId: initiative.id,
      originKind: 'direct-epic',
      approvedBaselineId: createRequirementsBaselineId('base-cap-1'),
      approvedBaselineDigest: SHA256_A,
      target,
      designBranch: {
        mode: 'no-design',
        required: false,
        applicabilityRationale: 'No design needed'
      },
      pinnedDecisionRevisions: []
    });
    const candidate = createEpicCompilationCandidate({
      id: 'cand-cap-1',
      productId: product.id,
      initiativeId: initiative.id,
      jobId,
      candidateVersion: 1,
      inputManifest,
      readiness: {
        status: 'planning-only',
        isExecutionReady: false,
        isPlanningOnly: true,
        isPlanningDownloadable: true,
        canApproveForExecution: false,
        blockers: [],
        evaluatedAt: NOW
      },
      createdBy: 'founder-1',
      createdAt: NOW
    });
    await epicRepo.createCandidateAndJobAtomic({ candidate, job });
    return { product, initiative, candidate };
  }

  for (const mode of ['postgres', 'filesystem'] as const) {
    it(`supports create, get, list, product scoping, and approval parity on ${mode}`, async () => {
      const env = mode === 'postgres' ? await setupPostgres() : await setupFilesystem();
      const { product, initiative, candidate } = await seedCandidate(
        env.epicRepo,
        env.jobRepo,
        mode === 'postgres' ? (env as Awaited<ReturnType<typeof setupPostgres>>).reqRepo : undefined
      );

      const rev1 = createEpicConditionalArtifactPlanRevision({
        id: createEpicConditionalArtifactPlanRevisionId('cap-rev-1'),
        planId: createEpicConditionalArtifactPlanId('cap-1'),
        productId: product.id,
        initiativeId: initiative.id,
        candidateId: candidate.id,
        revisionNumber: 1,
        status: 'READY_FOR_APPROVAL',
        pinnedInputs: {
          approvedBaselineId: createRequirementsBaselineId('base-cap-1'),
          approvedBaselineDigest: SHA256_A,
          pinnedDecisionRefs: [],
          designBranchMode: 'no-design',
          designRequired: false
        },
        entries: makeSkippedEntries(),
        crossArtifactValidation: CLEAN_CROSS_VALIDATION,
        routedDiscoveries: [],
        createdAt: NOW,
        createdBy: createActorId('system-1')
      });

      const created = await env.epicRepo.createConditionalArtifactPlanRevision(rev1);
      expect(created.id).toBe(rev1.id);

      // Cross-product isolation returns undefined
      const wrongProd = await env.epicRepo.getConditionalArtifactPlanRevision(
        rev1.id,
        'prod-other' as ProductId
      );
      expect(wrongProd).toBeUndefined();

      const approvedRev1 = approveEpicConditionalArtifactPlanRevision({
        plan: created,
        actor: HUMAN_ACTOR,
        approvedAt: NOW,
        readinessBlockers: [],
        isStale: false
      });
      const savedApproved = await env.epicRepo.approveConditionalArtifactPlanRevision({
        revisionId: approvedRev1.id,
        productId: product.id,
        updatedRevision: approvedRev1
      });
      expect(savedApproved.status).toBe('APPROVED');

      const latest = await env.epicRepo.getLatestConditionalArtifactPlanRevision(
        candidate.id,
        product.id
      );
      expect(latest?.id).toBe(rev1.id);
      expect(latest?.status).toBe('APPROVED');

      const all = await env.epicRepo.listConditionalArtifactPlanRevisions(candidate.id, product.id);
      expect(all).toHaveLength(1);
    });
  }

  it('round-trips epic_conditional_artifact_plan_revisions through BackupService and RestoreService', async () => {
    const src = await setupPostgres();
    const { product, initiative, candidate } = await seedCandidate(
      src.epicRepo,
      src.jobRepo,
      src.reqRepo
    );
    const rev1 = createEpicConditionalArtifactPlanRevision({
      id: createEpicConditionalArtifactPlanRevisionId('cap-rev-backup-1'),
      planId: createEpicConditionalArtifactPlanId('cap-backup-1'),
      productId: product.id,
      initiativeId: initiative.id,
      candidateId: candidate.id,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      pinnedInputs: {
        approvedBaselineId: createRequirementsBaselineId('base-cap-1'),
        approvedBaselineDigest: SHA256_A,
        pinnedDecisionRefs: [],
        designBranchMode: 'no-design',
        designRequired: false
      },
      entries: makeSkippedEntries(),
      crossArtifactValidation: CLEAN_CROSS_VALIDATION,
      routedDiscoveries: [],
      createdAt: NOW,
      createdBy: createActorId('system-1')
    });
    await src.epicRepo.createConditionalArtifactPlanRevision(rev1);

    const backupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-cap-backup-'));
    cleanups.push(async () => {
      await fs.rm(backupDir, { recursive: true, force: true });
    });

    const backupService = new BackupService({
      db: src.db,
      objectStore: src.objectStore,
      targetDir: backupDir
    });
    await backupService.createBackup();

    const dst = await setupPostgres();
    const restoreService = new RestoreService({
      db: dst.db,
      objectStore: dst.objectStore,
      backupDir,
      repo: dst.reqRepo
    });
    await restoreService.restore();

    const restored = await dst.epicRepo.getConditionalArtifactPlanRevision(rev1.id, product.id);
    expect(restored?.id).toBe(rev1.id);
    expect(restored?.downstreamBundleDigest).toBe(rev1.downstreamBundleDigest);
  });
});
