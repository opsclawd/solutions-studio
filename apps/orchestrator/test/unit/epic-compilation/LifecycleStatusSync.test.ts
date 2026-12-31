import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createBackgroundJob,
  createBackgroundJobId,
  createEpicCompilationCandidate,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createInitiative,
  createInitiativeId,
  createJobAttemptId,
  createJobInputManifest,
  createProduct,
  createProductId,
  evaluateEpicCompilationReadiness,
  resolveCompiledLifecycleStatus,
  type EpicCompilationReadinessReport,
  type Instant
} from '@solutions-studio/domain';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresEpicCompilationRepository } from '../../../src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemEpicCompilationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import type { IBackgroundJobRepository } from '../../../src/application/ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../../src/application/ports/persistence/IEpicCompilationRepository.js';

const NOW = '2026-12-22T12:00:00.000Z' as Instant;
const SHA256_A = 'a'.repeat(64);
const SHA1_A = '1'.repeat(40);

function makeReadiness(
  status: EpicCompilationReadinessReport['status']
): EpicCompilationReadinessReport {
  return {
    status,
    isExecutionReady: status === 'execution-ready',
    isPlanningOnly: status === 'planning-only',
    isPlanningDownloadable: status !== 'blocked',
    canApproveForExecution: status === 'execution-ready',
    blockers:
      status === 'blocked'
        ? [{ code: 'STORY_SET_NOT_APPROVED', message: 'Story set not approved' }]
        : [],
    evaluatedAt: NOW
  };
}

describe('resolveCompiledLifecycleStatus', () => {
  it('maps compiled lifecycle statuses according to readiness.status', () => {
    expect(
      resolveCompiledLifecycleStatus('compiled-blocked', makeReadiness('execution-ready'))
    ).toBe('compiled-ready');
    expect(resolveCompiledLifecycleStatus('compiled-blocked', makeReadiness('planning-only'))).toBe(
      'compiled-planning-only'
    );
    expect(resolveCompiledLifecycleStatus('compiled-ready', makeReadiness('blocked'))).toBe(
      'compiled-blocked'
    );
  });

  it('preserves non-compiled lifecycle statuses unchanged', () => {
    for (const status of [
      'queued',
      'running',
      'waiting-for-decision',
      'waiting-for-design',
      'waiting-for-bootstrap-evidence',
      'failed',
      'cancelled',
      'superseded'
    ] as const) {
      expect(resolveCompiledLifecycleStatus(status, makeReadiness('execution-ready'))).toBe(status);
    }
  });
});

describe.each(['filesystem', 'postgres'] as const)(
  'Repository lifecycle_status synchronization (%s)',
  (backend) => {
    const cleanups: (() => Promise<void>)[] = [];

    afterEach(async () => {
      while (cleanups.length > 0) {
        const fn = cleanups.pop();
        if (fn) await fn();
      }
    });

    async function setup() {
      const productId = createProductId(`prod-${backend}-sync`);
      const initiativeId = createInitiativeId(`init-${backend}-sync`);
      let epicRepo: IEpicCompilationRepository;
      let jobRepo: IBackgroundJobRepository;

      let pgDb: PGliteDatabaseClient | undefined;

      if (backend === 'filesystem') {
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lifecycle-sync-'));
        cleanups.push(() => fs.rm(dir, { recursive: true, force: true }));
        jobRepo = new FilesystemBackgroundJobRepository(path.join(dir, 'jobs'));
        epicRepo = new FilesystemEpicCompilationRepository(path.join(dir, 'epics'), jobRepo);
      } else {
        const db = new PGliteDatabaseClient();
        pgDb = db;
        await new SchemaMigrationRunner({ db }).migrate();
        cleanups.push(() => db.close());
        const reqRepo = new PostgresRequirementsRepository({
          db,
          objectStore: new InMemoryObjectStore()
        });
        await reqRepo.saveProduct(
          createProduct({
            id: productId,
            name: 'Sync Product',
            slug: 'sync-product',
            createdBy: 'actor-1' as never,
            createdAt: NOW
          })
        );
        await reqRepo.saveInitiative(
          createInitiative({
            id: initiativeId,
            productId,
            name: 'Sync Initiative',
            slug: 'sync-initiative',
            createdBy: 'actor-1' as never,
            createdAt: NOW
          })
        );
        jobRepo = new PostgresBackgroundJobRepository(db);
        epicRepo = new PostgresEpicCompilationRepository(db, jobRepo);
      }

      const manifest = createEpicCompilationInputManifest({
        productId,
        initiativeId,
        originKind: 'direct-epic',
        target: createEpicCompilationTarget({
          mode: 'registered-execution',
          targetStatus: 'pinned-verified',
          repositoryId: 'repo-1' as never,
          repositorySlug: 'org/repo',
          commitSha: SHA1_A,
          repositorySnapshotId: 'snap-1' as never,
          repositorySnapshotManifestDigest: SHA256_A
        }),
        designBranch: { mode: 'no-design', required: false }
      });
      const candidateId = createEpicCompilationCandidateId(`cand-${backend}-sync`);
      const jobId = createBackgroundJobId(`job-${backend}-sync`);
      const candidate = createEpicCompilationCandidate({
        id: candidateId,
        productId,
        initiativeId,
        candidateVersion: 1,
        jobId,
        inputManifest: manifest,
        readiness: evaluateEpicCompilationReadiness({ inputManifest: manifest, evaluatedAt: NOW }),
        createdBy: 'actor-1' as never,
        createdAt: NOW
      });
      const job = createBackgroundJob({
        id: jobId,
        kind: 'epic-compilation',
        scope: { kind: 'initiative', productId, initiativeId },
        totalStages: 1,
        inputManifest: createJobInputManifest({
          operationType: 'epic-compilation',
          scope: { kind: 'initiative', productId, initiativeId },
          inputDigest: manifest.inputDigest,
          parametersSummary: 'Sync test',
          epicCompilationConfig: {
            candidateId,
            targetMode: 'registered-execution',
            designBranchMode: 'no-design',
            stageInputDigests: manifest.stageInputDigests
          }
        }),
        createdBy: 'actor-1' as never,
        createdAt: NOW
      });
      await epicRepo.createCandidateAndJobAtomic({ candidate, job });

      // Mark job succeeded and candidate compiled-blocked
      const attemptId = createJobAttemptId('attempt-1');
      await jobRepo.claimNextQueuedJob({
        workerId: 'w-1',
        attemptId,
        now: NOW,
        leaseExpiresAt: '2026-12-22T12:05:00.000Z' as Instant
      });
      await jobRepo.completeJobSucceeded({
        jobId,
        productId,
        attemptId,
        workerId: 'w-1',
        progress: {
          currentStageKey: 'finalize-handoff-candidate',
          currentStageLabel: 'Finalize',
          completedStages: 1,
          totalStages: 1,
          percent: 100,
          message: 'Completed',
          updatedAt: NOW
        },
        resultRefs: [],
        now: NOW
      });
      await epicRepo.syncCandidateLifecycleStatus({
        candidateId,
        productId,
        lifecycleStatus: 'compiled-blocked',
        readiness: makeReadiness('blocked'),
        now: NOW
      });

      return { epicRepo, pgDb, productId, initiativeId, candidateId, manifest, job };
    }

    it('transitions compiled-blocked to compiled-ready on no-op refresh when nextReadiness is execution-ready', async () => {
      const { epicRepo, productId, candidateId, manifest, job } = await setup();

      const refreshed = await epicRepo.applyRefreshAndSelectiveInvalidationAtomic({
        candidateId,
        productId,
        actorId: 'actor-1' as never,
        nextManifest: manifest,
        invalidatedStages: [],
        invalidationReasons: {},
        nextReadiness: makeReadiness('execution-ready'),
        updatedJobManifest: job.inputManifest,
        rationale: 'No-op refresh after artifact approvals',
        now: NOW
      });

      expect(refreshed.job.status).toBe('succeeded');
      expect(refreshed.candidate.lifecycleStatus).toBe('compiled-ready');
      expect(refreshed.candidate.readiness.status).toBe('execution-ready');
    });

    it('transitions compiled-blocked to compiled-ready on approveCandidateAtomic', async () => {
      const { epicRepo, pgDb, productId, initiativeId, candidateId } = await setup();
      if (pgDb) {
        await pgDb.query(
          `INSERT INTO epic_acceptance_contracts (
             id, contract_id, product_id, initiative_id, candidate_id,
             revision_number, status, acceptance_contract_digest,
             final_integration_story_id, final_integration_story_hash,
             created_at, created_by, payload_json
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)`,
          [
            'ac-rev-1',
            'ac-1',
            productId,
            initiativeId,
            candidateId,
            1,
            'READY',
            SHA256_A,
            'story-1',
            SHA256_A,
            NOW,
            'actor-1',
            '{}'
          ]
        );
      }
      const current = await epicRepo.getCandidate(candidateId, productId);
      expect(current).toBeDefined();

      const approved = await epicRepo.approveCandidateAtomic({
        candidateId,
        productId,
        expectedCandidateVersion: current!.version,
        expectedCandidateDigest: SHA256_A,
        approvalRecord: {
          id: 'appr-1' as never,
          productId,
          initiativeId,
          candidateId,
          candidateVersion: current!.candidateVersion,
          candidateDigest: SHA256_A,
          digestManifest: {} as never,
          acceptanceContractRevisionId: 'ac-rev-1' as never,
          acceptanceContractDigest: SHA256_A,
          actor: { id: 'actor-1' as never, name: 'Test Actor', actorType: 'human' },
          rationale: 'Approved for execution',
          decidedAt: NOW,
          status: 'ACTIVE'
        },
        updatedReadiness: makeReadiness('execution-ready'),
        now: NOW
      });

      expect(approved.candidate.approvalStatus).toBe('approved');
      expect(approved.candidate.lifecycleStatus).toBe('compiled-ready');
      expect(approved.candidate.readiness.status).toBe('execution-ready');
    });
  }
);
