import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createActorId,
  createBackgroundJob,
  createBackgroundJobId,
  createDiscoverySession,
  createDiscoverySessionId,
  createIdempotencyKey,
  createInstant,
  createJobAttemptId,
  createJobInputManifest,
  createJobStageCheckpoint,
  createProduct,
  createProductId,
  createProductScope,
  IdempotencyConflictError,
  JobCancelledError,
  JobRetryBudgetExhaustedError,
  MAX_JOB_ATTEMPTS_HARD_CAP,
  StaleJobAttemptError
} from '@solutions-studio/domain';
import type { ISqlDatabaseClient } from '../../../src/application/ports/persistence/ISqlDatabaseClient.js';
import type { IBackgroundJobRepository } from '../../../src/application/ports/persistence/IBackgroundJobRepository.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemObjectStore } from '../../../src/infrastructure/persistence/object-store/FilesystemObjectStore.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { BackupService } from '../../../src/infrastructure/persistence/backup/BackupService.js';
import { RestoreService } from '../../../src/infrastructure/persistence/backup/RestoreService.js';

const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const ACTOR = createActorId('founder-1');
const PROD_1 = createProductId('prod-1');
const PROD_2 = createProductId('prod-2');
const SCOPE_1 = createProductScope(PROD_1);
const SCOPE_2 = createProductScope(PROD_2);
const T0 = createInstant('2026-12-21T10:00:00.000Z');
const T1 = createInstant('2026-12-21T10:01:00.000Z');
const T2 = createInstant('2026-12-21T10:05:00.000Z');
const T3 = createInstant('2026-12-21T10:10:00.000Z');

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
});

async function setupPostgres(): Promise<{
  db: PGliteDatabaseClient;
  repo: PostgresBackgroundJobRepository;
  reqRepo: PostgresRequirementsRepository;
}> {
  const db = new PGliteDatabaseClient();
  const runner = new SchemaMigrationRunner({ db });
  await runner.migrate();
  const reqRepo = new PostgresRequirementsRepository({
    db,
    objectStore: new InMemoryObjectStore()
  });
  await reqRepo.saveProduct(
    createProduct({
      id: PROD_1,
      name: 'Product One',
      slug: 'product-one',
      createdAt: T0,
      createdBy: ACTOR
    })
  );
  await reqRepo.saveProduct(
    createProduct({
      id: PROD_2,
      name: 'Product Two',
      slug: 'product-two',
      createdAt: T0,
      createdBy: ACTOR
    })
  );
  return { db, repo: new PostgresBackgroundJobRepository(db), reqRepo };
}

async function setupFilesystem(): Promise<{
  repo: FilesystemBackgroundJobRepository;
}> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-job-fs-'));
  tempDirs.push(dir);
  return { repo: new FilesystemBackgroundJobRepository(dir) };
}

function makeSessionAndJob(opts?: {
  sessionId?: string;
  jobId?: string;
  scope?: typeof SCOPE_1;
  idempotencyKey?: string;
  inputDigest?: string;
}) {
  const scope = opts?.scope ?? SCOPE_1;
  const sessionId = createDiscoverySessionId(opts?.sessionId ?? 'ds-1');
  const jobId = createBackgroundJobId(opts?.jobId ?? 'job-1');
  const manifest = createJobInputManifest({
    operationType: 'discovery',
    scope,
    sessionId,
    inputDigest: opts?.inputDigest ?? DIGEST_A,
    parametersSummary: 'title=Discovery'
  });
  const job = createBackgroundJob({
    id: jobId,
    kind: 'discovery',
    scope,
    sessionId,
    ...(opts?.idempotencyKey ? { idempotencyKey: createIdempotencyKey(opts.idempotencyKey) } : {}),
    inputManifest: manifest,
    totalStages: 3,
    createdBy: ACTOR,
    createdAt: T0
  });
  const session = createDiscoverySession({
    id: sessionId,
    scope,
    title: 'Discovery One',
    featureIntentSummary: 'Explore billing',
    featureIntentDigest: opts?.inputDigest ?? DIGEST_A,
    latestJobId: jobId,
    createdBy: ACTOR,
    createdAt: T0
  });
  return { session, job };
}

describe.each([
  { name: 'postgres', setup: async () => (await setupPostgres()).repo },
  { name: 'filesystem', setup: async () => (await setupFilesystem()).repo }
])('IBackgroundJobRepository ($name)', ({ setup }) => {
  it('enforces scoped idempotency replay and conflict', async () => {
    const repo: IBackgroundJobRepository = await setup();
    const first = makeSessionAndJob({ idempotencyKey: 'idem-1', inputDigest: DIGEST_A });
    const created = await repo.createSessionAndJobAtomic(first);
    expect(created.idempotentReplay).toBe(false);

    const replayInput = makeSessionAndJob({
      sessionId: 'ds-2',
      jobId: 'job-2',
      idempotencyKey: 'idem-1',
      inputDigest: DIGEST_A
    });
    const replayed = await repo.createSessionAndJobAtomic(replayInput);
    expect(replayed.idempotentReplay).toBe(true);
    expect(replayed.job.id).toBe('job-1');
    expect(replayed.session.id).toBe('ds-1');

    const conflictInput = makeSessionAndJob({
      sessionId: 'ds-3',
      jobId: 'job-3',
      idempotencyKey: 'idem-1',
      inputDigest: DIGEST_B
    });
    await expect(repo.createSessionAndJobAtomic(conflictInput)).rejects.toThrow(
      IdempotencyConflictError
    );

    // Same idempotency key in a different product scope succeeds independently
    const otherProduct = makeSessionAndJob({
      sessionId: 'ds-p2',
      jobId: 'job-p2',
      scope: SCOPE_2,
      idempotencyKey: 'idem-1',
      inputDigest: DIGEST_B
    });
    const otherCreated = await repo.createSessionAndJobAtomic(otherProduct);
    expect(otherCreated.idempotentReplay).toBe(false);
  });

  it('claims queued job atomically under concurrent workers', async () => {
    const repo = await setup();
    const { session, job } = makeSessionAndJob();
    await repo.createSessionAndJobAtomic({ session, job });

    const [claim1, claim2] = await Promise.all([
      repo.claimNextQueuedJob({
        workerId: 'worker-a',
        attemptId: createJobAttemptId('att-1'),
        now: T1,
        leaseExpiresAt: T2
      }),
      repo.claimNextQueuedJob({
        workerId: 'worker-b',
        attemptId: createJobAttemptId('att-2'),
        now: T1,
        leaseExpiresAt: T2
      })
    ]);

    const winners = [claim1, claim2].filter(Boolean);
    expect(winners).toHaveLength(1);
    expect(winners[0]?.status).toBe('running');
    expect(winners[0]?.attemptCount).toBe(1);
  });

  it('enforces cross-product isolation, stale attempt fencing, and cancellation fencing', async () => {
    const repo = await setup();
    const { session, job } = makeSessionAndJob();
    await repo.createSessionAndJobAtomic({ session, job });

    // Cross-product read returns undefined
    expect(await repo.getDiscoverySession(session.id, PROD_2)).toBeUndefined();
    expect(await repo.getJob(job.id, PROD_2)).toBeUndefined();

    const claimed = await repo.claimNextQueuedJob({
      workerId: 'worker-a',
      attemptId: createJobAttemptId('att-1'),
      now: T1,
      leaseExpiresAt: T2
    });
    expect(claimed?.currentAttemptId).toBe('att-1');

    // Stale attempt ID rejected
    await expect(
      repo.updateJobProgress({
        jobId: job.id,
        productId: PROD_1,
        attemptId: createJobAttemptId('att-wrong'),
        workerId: 'worker-a',
        now: T1,
        progress: {
          currentStageKey: 's1',
          currentStageLabel: 'S1',
          completedStages: 1,
          totalStages: 3,
          percent: 33,
          message: 'step',
          updatedAt: T1
        }
      })
    ).rejects.toThrow(StaleJobAttemptError);

    // Commit checkpoint on valid attempt
    const cp = createJobStageCheckpoint({
      stageKey: 's1',
      stageOrder: 0,
      status: 'completed',
      attemptId: createJobAttemptId('att-1'),
      committedAt: T1,
      outputDigest: DIGEST_A,
      resultRefs: [{ kind: 'discovery-session', id: session.id }],
      summary: 'Stage 1 done'
    });
    await repo.commitJobCheckpoint({
      jobId: job.id,
      productId: PROD_1,
      attemptId: createJobAttemptId('att-1'),
      workerId: 'worker-a',
      now: T1,
      checkpoint: cp,
      progress: {
        currentStageKey: 's1',
        currentStageLabel: 'S1',
        completedStages: 1,
        totalStages: 3,
        percent: 33,
        message: 'Stage 1 done',
        updatedAt: T1
      }
    });

    // Cooperative cancel blocks further checkpoint writes
    await repo.requestJobCancellation({
      jobId: job.id,
      productId: PROD_1,
      actorId: ACTOR,
      now: T1,
      reason: 'Stop now'
    });

    await expect(
      repo.commitJobCheckpoint({
        jobId: job.id,
        productId: PROD_1,
        attemptId: createJobAttemptId('att-1'),
        workerId: 'worker-a',
        now: T1,
        checkpoint: cp,
        progress: {
          currentStageKey: 's2',
          currentStageLabel: 'S2',
          completedStages: 2,
          totalStages: 3,
          percent: 67,
          message: 'Should fail',
          updatedAt: T1
        }
      })
    ).rejects.toThrow(JobCancelledError);
  });

  it('recovers expired leases and preserves committed checkpoints', async () => {
    const repo = await setup();
    const { session, job } = makeSessionAndJob();
    await repo.createSessionAndJobAtomic({ session, job });

    await repo.claimNextQueuedJob({
      workerId: 'worker-a',
      attemptId: createJobAttemptId('att-1'),
      now: T1,
      leaseExpiresAt: T2
    });

    const cp = createJobStageCheckpoint({
      stageKey: 's1',
      stageOrder: 0,
      status: 'completed',
      attemptId: createJobAttemptId('att-1'),
      committedAt: T1,
      outputDigest: DIGEST_A,
      resultRefs: [],
      summary: 'S1 committed'
    });
    await repo.commitJobCheckpoint({
      jobId: job.id,
      productId: PROD_1,
      attemptId: createJobAttemptId('att-1'),
      workerId: 'worker-a',
      now: T1,
      checkpoint: cp,
      progress: {
        currentStageKey: 's1',
        currentStageLabel: 'S1',
        completedStages: 1,
        totalStages: 3,
        percent: 33,
        message: 'S1',
        updatedAt: T1
      }
    });

    // Lease expired at T3 > T2
    const recovered = await repo.recoverExpiredLeases({
      now: T3,
      recoveryReason: 'Worker lease expired'
    });
    expect(recovered).toHaveLength(1);
    expect(recovered[0].status).toBe('queued');
    expect(recovered[0].checkpoints).toHaveLength(1);

    const attempts = await repo.listJobAttempts(job.id, PROD_1);
    expect(attempts).toHaveLength(1);
    expect(attempts[0].outcome).toBe('recovered');
  });

  it('rejects resumeJob with JobRetryBudgetExhaustedError once attemptCount reaches MAX_JOB_ATTEMPTS_HARD_CAP', async () => {
    const repo = await setup();
    const { session, job } = makeSessionAndJob({ idempotencyKey: 'idem-hard-cap' });
    await repo.createSessionAndJobAtomic({ session, job });

    for (let i = 1; i <= MAX_JOB_ATTEMPTS_HARD_CAP; i++) {
      const attemptId = createJobAttemptId(`att-cap-${i}`);
      const claimed = await repo.claimNextQueuedJob({
        workerId: 'worker-cap',
        attemptId,
        now: T1,
        leaseExpiresAt: T2
      });
      expect(claimed?.attemptCount).toBe(i);

      await repo.failOrRetryJob({
        jobId: job.id,
        productId: PROD_1,
        attemptId,
        workerId: 'worker-cap',
        now: T1,
        failure: {
          category: 'provider-error',
          code: 'PROVIDER_FAILED',
          message: `Attempt ${i} failed`,
          retryable: false,
          attemptId,
          occurredAt: T1
        }
      });

      if (i < MAX_JOB_ATTEMPTS_HARD_CAP) {
        await repo.resumeJob({
          jobId: job.id,
          productId: PROD_1,
          actorId: ACTOR,
          rationale: `Manual retry ${i}`,
          now: T1
        });
      }
    }

    await expect(
      repo.resumeJob({
        jobId: job.id,
        productId: PROD_1,
        actorId: ACTOR,
        rationale: 'Beyond hard cap',
        now: T1
      })
    ).rejects.toThrow(JobRetryBudgetExhaustedError);
  });
});

describe('PostgresBackgroundJobRepository concurrent idempotency race (23505)', () => {
  it('handles 23505 unique violation on idempotency_scope_key for replay and conflict', async () => {
    const { db, repo } = await setupPostgres();
    const { session: session1, job: job1 } = makeSessionAndJob({
      sessionId: 'ds-race-1',
      jobId: 'job-race-1',
      idempotencyKey: 'idem-race-key'
    });
    await repo.createSessionAndJobAtomic({ session: session1, job: job1 });

    // Simulate a READ COMMITTED race where the in-transaction SELECT misses the committed row
    // so INSERT hits PostgreSQL SQLSTATE 23505 on idx_background_jobs_idempotency_scope_key.
    const racingDb = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === 'transaction') {
          return <T>(fn: (client: ISqlDatabaseClient) => Promise<T>) =>
            target.transaction(async (tx) => {
              let skippedInitialSelect = false;
              const wrappedTx = new Proxy(tx, {
                get(txTarget, txProp, txReceiver) {
                  if (txProp === 'query') {
                    return async <R>(sql: string, params?: readonly unknown[]) => {
                      if (
                        !skippedInitialSelect &&
                        sql.includes('FROM background_jobs WHERE idempotency_scope_key')
                      ) {
                        skippedInitialSelect = true;
                        return { rows: [] as R[], rowCount: 0 };
                      }
                      return txTarget.query<R>(sql, params);
                    };
                  }
                  return Reflect.get(txTarget, txProp, txReceiver);
                }
              });
              return fn(wrappedTx);
            });
        }
        return Reflect.get(target, prop, receiver);
      }
    });

    const racingRepo = new PostgresBackgroundJobRepository(racingDb);

    // Matching digest -> idempotentReplay: true
    const { session: session2, job: job2 } = makeSessionAndJob({
      sessionId: 'ds-race-2',
      jobId: 'job-race-2',
      idempotencyKey: 'idem-race-key',
      inputDigest: DIGEST_A
    });
    const replay = await racingRepo.createSessionAndJobAtomic({ session: session2, job: job2 });
    expect(replay.idempotentReplay).toBe(true);
    expect(replay.job.id).toBe(job1.id);
    expect(replay.session.id).toBe(session1.id);

    const jobOnlyReplay = await racingRepo.createJobWithIdempotency(job2);
    expect(jobOnlyReplay.idempotentReplay).toBe(true);
    expect(jobOnlyReplay.job.id).toBe(job1.id);

    // Mismatched digest -> IdempotencyConflictError
    const { session: session3, job: job3 } = makeSessionAndJob({
      sessionId: 'ds-race-3',
      jobId: 'job-race-3',
      idempotencyKey: 'idem-race-key',
      inputDigest: DIGEST_B
    });
    await expect(
      racingRepo.createSessionAndJobAtomic({ session: session3, job: job3 })
    ).rejects.toThrow(IdempotencyConflictError);
    await expect(racingRepo.createJobWithIdempotency(job3)).rejects.toThrow(
      IdempotencyConflictError
    );
  });
});

describe('Backup and Restore for discovery_sessions and background_jobs', () => {
  it('round-trips discovery sessions, background jobs, and attempts through BackupService and RestoreService', async () => {
    const { db, repo, reqRepo } = await setupPostgres();
    const { session, job } = makeSessionAndJob({ idempotencyKey: 'idem-backup' });
    await repo.createSessionAndJobAtomic({ session, job });
    await repo.claimNextQueuedJob({
      workerId: 'worker-1',
      attemptId: createJobAttemptId('att-1'),
      now: T1,
      leaseExpiresAt: T2
    });

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-job-backup-'));
    tempDirs.push(tmpDir);
    const backupDir = path.join(tmpDir, 'backup');
    const blobsDir = path.join(tmpDir, 'blobs');
    const objectStore = new FilesystemObjectStore({ baseDir: blobsDir });

    const backupService = new BackupService({ db, objectStore, targetDir: backupDir });
    const manifest = await backupService.createBackup();
    expect(manifest.tables.discovery_sessions?.count).toBe(1);
    expect(manifest.tables.background_jobs?.count).toBe(1);
    expect(manifest.tables.background_job_attempts?.count).toBe(1);

    const target = await setupPostgres();
    const restoreService = new RestoreService({
      db: target.db,
      objectStore,
      backupDir,
      repo: target.reqRepo
    });
    const verification = await restoreService.restore();
    expect(verification.verified).toBe(true);

    const restoredSession = await target.repo.getDiscoverySession(session.id, PROD_1);
    const restoredJob = await target.repo.getJob(job.id, PROD_1);
    const restoredAttempts = await target.repo.listJobAttempts(job.id, PROD_1);
    expect(restoredSession?.title).toBe('Discovery One');
    expect(restoredJob?.status).toBe('running');
    expect(restoredAttempts).toHaveLength(1);
    void reqRepo;
  });
});
