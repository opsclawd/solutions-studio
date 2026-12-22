import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ActiveEpicCompilationJobExistsError,
  computeSelectiveStageInvalidation,
  createBackgroundJob,
  createBackgroundJobId,
  createEpicCompilationCandidate,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createIdempotencyKey,
  createInitiative,
  createInitiativeId,
  createJobAttemptId,
  createJobInputManifest,
  createProduct,
  createProductId,
  EPIC_COMPILATION_STAGES,
  evaluateEpicCompilationReadiness,
  IdempotencyConflictError,
  StaleJobAttemptError,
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
const SHA256_B = 'b'.repeat(64);

function buildTestCandidateAndJob(opts: {
  readonly candidateId: string;
  readonly jobId: string;
  readonly productId: string;
  readonly initiativeId: string;
  readonly version: number;
  readonly idempotencyKey?: string;
  readonly designMode?: 'no-design' | 'design-brief-return';
}) {
  const productId = createProductId(opts.productId);
  const initiativeId = createInitiativeId(opts.initiativeId);
  const manifest = createEpicCompilationInputManifest({
    productId,
    initiativeId,
    originKind: 'direct-epic',
    target: createEpicCompilationTarget({
      mode: 'greenfield-planning-only',
      targetStatus: 'prospective-unseeded',
      prospectiveRepositorySlug: 'test-greenfield'
    }),
    designBranch: {
      mode: opts.designMode ?? 'no-design',
      required: opts.designMode === 'design-brief-return'
    }
  });
  const readiness = evaluateEpicCompilationReadiness({
    inputManifest: manifest,
    evaluatedAt: NOW
  });
  const candidate = createEpicCompilationCandidate({
    id: createEpicCompilationCandidateId(opts.candidateId),
    productId,
    initiativeId,
    candidateVersion: opts.version,
    jobId: createBackgroundJobId(opts.jobId),
    inputManifest: manifest,
    readiness,
    createdBy: 'actor-1',
    createdAt: NOW
  });
  const job = createBackgroundJob({
    id: createBackgroundJobId(opts.jobId),
    kind: 'epic-compilation',
    scope: { kind: 'initiative', productId, initiativeId },
    ...(opts.idempotencyKey ? { idempotencyKey: createIdempotencyKey(opts.idempotencyKey) } : {}),
    inputManifest: createJobInputManifest({
      operationType: 'epic-compilation',
      scope: { kind: 'initiative', productId, initiativeId },
      inputDigest: manifest.inputDigest,
      parametersSummary: 'Epic compilation',
      epicCompilationConfig: {
        candidateId: candidate.id,
        targetMode: manifest.target.mode,
        designBranchMode: manifest.designBranch.mode,
        stageInputDigests: manifest.stageInputDigests
      }
    }),
    totalStages: EPIC_COMPILATION_STAGES.length,
    createdBy: 'actor-1' as never,
    createdAt: NOW
  });
  return { candidate, job, manifest };
}

describe.each(['postgres', 'filesystem'] as const)(
  'IEpicCompilationRepository (%s adapter)',
  (adapter) => {
    const cleanups: (() => Promise<void>)[] = [];

    afterEach(async () => {
      while (cleanups.length > 0) {
        await cleanups.pop()!();
      }
    });

    async function setupRepos(): Promise<{
      jobRepo: IBackgroundJobRepository;
      epicRepo: IEpicCompilationRepository;
    }> {
      if (adapter === 'postgres') {
        const db = new PGliteDatabaseClient();
        await new SchemaMigrationRunner({ db }).migrate();
        const reqRepo = new PostgresRequirementsRepository({
          db,
          objectStore: new InMemoryObjectStore()
        });
        await reqRepo.saveProduct(
          createProduct({
            id: 'prod-1',
            name: 'Product One',
            slug: 'product-one',
            createdAt: NOW,
            createdBy: 'actor-1'
          })
        );
        await reqRepo.saveInitiative(
          createInitiative({
            id: 'init-1',
            productId: 'prod-1',
            name: 'Initiative One',
            slug: 'initiative-one',
            lifecycleState: 'ACTIVE',
            createdAt: NOW,
            createdBy: 'actor-1'
          })
        );
        const jobRepo = new PostgresBackgroundJobRepository(db);
        const epicRepo = new PostgresEpicCompilationRepository(db, jobRepo);
        cleanups.push(async () => db.close());
        return { jobRepo, epicRepo };
      }

      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-repo-test-'));
      cleanups.push(async () => {
        await fs.rm(tmpDir, { recursive: true, force: true });
      });
      const jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
      const epicRepo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
      return { jobRepo, epicRepo };
    }

    it('enforces idempotency, single active job per initiative, and attempt fencing', async () => {
      const { jobRepo, epicRepo } = await setupRepos();
      const { candidate, job } = buildTestCandidateAndJob({
        candidateId: 'cand-1',
        jobId: 'job-1',
        productId: 'prod-1',
        initiativeId: 'init-1',
        version: 1,
        idempotencyKey: 'idem-1'
      });

      const first = await epicRepo.createCandidateAndJobAtomic({ candidate, job });
      expect(first.reusedExisting).toBe(false);

      // Idempotent replay
      const replay = await epicRepo.createCandidateAndJobAtomic({ candidate, job });
      expect(replay.reusedExisting).toBe(true);
      expect(replay.candidate.id).toBe('cand-1');

      // Conflicting idempotency key with different manifest
      const diff = buildTestCandidateAndJob({
        candidateId: 'cand-2',
        jobId: 'job-2',
        productId: 'prod-1',
        initiativeId: 'init-1',
        version: 2,
        idempotencyKey: 'idem-1',
        designMode: 'design-brief-return'
      });
      await expect(
        epicRepo.createCandidateAndJobAtomic({ candidate: diff.candidate, job: diff.job })
      ).rejects.toThrow(IdempotencyConflictError);

      // Second active job without matching idempotency key rejected
      const second = buildTestCandidateAndJob({
        candidateId: 'cand-3',
        jobId: 'job-3',
        productId: 'prod-1',
        initiativeId: 'init-1',
        version: 2
      });
      await expect(
        epicRepo.createCandidateAndJobAtomic({ candidate: second.candidate, job: second.job })
      ).rejects.toThrow(ActiveEpicCompilationJobExistsError);

      // Claim job and verify attempt fencing
      const claimed = await jobRepo.claimNextQueuedJob({
        workerId: 'worker-a',
        attemptId: createJobAttemptId('att-1'),
        now: NOW,
        leaseExpiresAt: '2026-12-22T12:05:00.000Z' as Instant
      });
      expect(claimed?.currentAttemptId).toBe('att-1');

      // Obsolete attempt cannot mutate candidate
      await expect(
        epicRepo.commitStageOutputFenced({
          stageOutputId: 'out-stale' as never,
          candidateId: candidate.id,
          productId: candidate.productId,
          initiativeId: candidate.initiativeId,
          attemptId: createJobAttemptId('att-obsolete'),
          stageKey: 'validate-scope-and-inputs',
          stageOrder: 0,
          stageInputDigest: candidate.inputManifest.stageInputDigests['validate-scope-and-inputs'],
          outputDigest: SHA256_A,
          status: 'completed',
          resultRefs: [],
          summary: 'Stale write',
          now: NOW
        })
      ).rejects.toThrow(StaleJobAttemptError);

      // Active attempt succeeds
      const committed = await epicRepo.commitStageOutputFenced({
        stageOutputId: 'out-1' as never,
        candidateId: candidate.id,
        productId: candidate.productId,
        initiativeId: candidate.initiativeId,
        attemptId: createJobAttemptId('att-1'),
        stageKey: 'validate-scope-and-inputs',
        stageOrder: 0,
        stageInputDigest: candidate.inputManifest.stageInputDigests['validate-scope-and-inputs'],
        outputDigest: SHA256_A,
        status: 'completed',
        resultRefs: [],
        summary: 'Validated',
        now: NOW
      });
      expect(committed.stages[0]!.status).toBe('completed');

      // Cross-product isolation
      const crossProduct = await epicRepo.getCandidate(candidate.id, createProductId('prod-other'));
      expect(crossProduct).toBeUndefined();
    });

    it('applies selective invalidation and clears only invalidated job checkpoints', async () => {
      const { jobRepo, epicRepo } = await setupRepos();
      const { candidate, job } = buildTestCandidateAndJob({
        candidateId: 'cand-sel-1',
        jobId: 'job-sel-1',
        productId: 'prod-1',
        initiativeId: 'init-1',
        version: 1,
        designMode: 'design-brief-return'
      });
      await epicRepo.createCandidateAndJobAtomic({ candidate, job });

      await jobRepo.claimNextQueuedJob({
        workerId: 'worker-a',
        attemptId: createJobAttemptId('att-1'),
        now: NOW,
        leaseExpiresAt: '2026-12-22T12:05:00.000Z' as Instant
      });

      // Commit stages 0..2 and pause at stage 3 (waiting-for-design)
      for (const stage of EPIC_COMPILATION_STAGES.slice(0, 3)) {
        await epicRepo.commitStageOutputFenced({
          stageOutputId: `out-${stage.stageOrder}` as never,
          candidateId: candidate.id,
          productId: candidate.productId,
          initiativeId: candidate.initiativeId,
          attemptId: createJobAttemptId('att-1'),
          stageKey: stage.stageKey,
          stageOrder: stage.stageOrder,
          stageInputDigest: candidate.inputManifest.stageInputDigests[stage.stageKey],
          outputDigest: SHA256_A,
          status: 'completed',
          resultRefs: [],
          summary: 'Done',
          now: NOW
        });
      }

      await jobRepo.transitionJobToWaiting({
        waitingStatus: 'waiting-for-design',
        jobId: job.id,
        productId: candidate.productId,
        attemptId: createJobAttemptId('att-1'),
        workerId: 'worker-a',
        now: NOW,
        progress: {
          currentStageKey: 'resolve-design-branch',
          currentStageLabel: 'Resolve Design Branch',
          completedStages: 3,
          totalStages: 7,
          percent: 43,
          message: 'Waiting for design',
          updatedAt: NOW
        },
        waitingReason: 'Waiting for design package'
      });

      const nextManifest = createEpicCompilationInputManifest({
        ...candidate.inputManifest,
        designBranch: {
          mode: 'design-brief-return',
          required: true,
          initiativeDesignPackageRevisionId: 'drev-1' as never,
          initiativeDesignPackageDigest: SHA256_B
        }
      });
      const inv = computeSelectiveStageInvalidation(
        candidate.inputManifest.stageInputDigests,
        nextManifest.stageInputDigests
      );

      const refreshed = await epicRepo.applyRefreshAndSelectiveInvalidationAtomic({
        candidateId: candidate.id,
        productId: candidate.productId,
        actorId: 'actor-1' as never,
        nextManifest,
        invalidatedStages: inv.invalidatedStages,
        invalidationReasons: inv.invalidationReasons,
        nextReadiness: evaluateEpicCompilationReadiness({
          inputManifest: nextManifest,
          evaluatedAt: NOW
        }),
        updatedJobManifest: job.inputManifest,
        rationale: 'Attached design package',
        now: NOW
      });

      expect(refreshed.job.status).toBe('queued');
      expect(
        refreshed.candidate.stages.find((s) => s.stageKey === 'compile-epic-scope-spec')?.status
      ).toBe('completed');
      expect(
        refreshed.candidate.stages.find((s) => s.stageKey === 'resolve-design-branch')?.status
      ).toBe('invalidated');
    });
  }
);
