import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createAuthenticatedActor,
  createBackgroundJob,
  createBackgroundJobId,
  createDiscoverySession,
  createDiscoverySessionId,
  createInstant,
  createJobInputManifest,
  createProduct,
  createProductId,
  createProductScope,
  HumanActorRequiredForApprovalError,
  type JobKind
} from '@solutions-studio/domain';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { BackgroundJobWorker } from '../../../src/application/jobs/BackgroundJobWorker.js';
import type {
  IJobStagePipeline,
  JobStageDescriptor,
  JobStageExecutionContext,
  JobStageOutcome
} from '../../../src/application/jobs/IJobStagePipeline.js';
import { GenerationQuotaExceededError } from '../../../src/application/ports/generation/GenerationErrors.js';
import type { IOperationalLogger } from '../../../src/application/ports/observability/IOperationalLogger.js';
import {
  CancelBackgroundJobUseCase,
  ResumeBackgroundJobUseCase
} from '../../../src/application/use-cases/discovery/DiscoverySessionUseCases.js';

const DIGEST = 'c'.repeat(64);
const PROD_ID = createProductId('prod-worker-1');
const SCOPE = createProductScope(PROD_ID);
const HUMAN_ACTOR = createAuthenticatedActor({
  id: 'founder-1',
  name: 'Founder One',
  actorType: 'human',
  capabilities: ['product:manage']
});
const AGENT_ACTOR = createAuthenticatedActor({
  id: 'agent-1',
  name: 'Agent One',
  actorType: 'agent',
  capabilities: ['product:manage']
});

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
});

async function setupEnv(initialTimeMs = Date.parse('2026-12-21T10:00:00.000Z')) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-worker-unit-'));
  tempDirs.push(dir);
  let nowMs = initialTimeMs;
  const clock = () => new Date(nowMs);
  const advanceMs = (ms: number) => {
    nowMs += ms;
  };

  const jobRepo = new FilesystemBackgroundJobRepository(dir);
  const reqRepo = new FilesystemRequirementsRepository({ baseDir: dir });
  await reqRepo.saveProduct(
    createProduct({
      id: PROD_ID,
      name: 'Worker Test Product',
      slug: 'worker-test-product',
      createdAt: createInstant(clock().toISOString()),
      createdBy: HUMAN_ACTOR.id
    })
  );

  const logs: Array<{ event: string; details: Record<string, unknown>; level?: string }> = [];
  const logger: IOperationalLogger = {
    log: (event, details, opts) => logs.push({ event, details, level: opts?.level })
  };

  return { dir, jobRepo, reqRepo, clock, advanceMs, logs, logger };
}

async function seedJob(
  jobRepo: FilesystemBackgroundJobRepository,
  opts?: { jobId?: string; sessionId?: string; maxAttempts?: number; now?: string }
) {
  const createdAt = createInstant(opts?.now ?? '2026-12-21T10:00:00.000Z');
  const sessionId = createDiscoverySessionId(opts?.sessionId ?? 'ds-1');
  const jobId = createBackgroundJobId(opts?.jobId ?? 'job-1');
  const manifest = createJobInputManifest({
    operationType: 'discovery',
    scope: SCOPE,
    sessionId,
    inputDigest: DIGEST,
    parametersSummary: 'title=Worker Test'
  });
  const job = createBackgroundJob({
    id: jobId,
    kind: 'discovery',
    scope: SCOPE,
    sessionId,
    inputManifest: manifest,
    maxAttempts: opts?.maxAttempts ?? 3,
    totalStages: 2,
    createdBy: HUMAN_ACTOR.id,
    createdAt
  });
  const session = createDiscoverySession({
    id: sessionId,
    scope: SCOPE,
    title: 'Worker Test Session',
    featureIntentSummary: 'Test background worker lifecycle',
    featureIntentDigest: DIGEST,
    latestJobId: jobId,
    createdBy: HUMAN_ACTOR.id,
    createdAt
  });
  await jobRepo.createSessionAndJobAtomic({ session, job });
  return { session, job };
}

describe('BackgroundJobWorker', () => {
  it('resumes interrupted job from committed checkpoint without re-running completed stages', async () => {
    const { jobRepo, clock, advanceMs } = await setupEnv();
    const { job } = await seedJob(jobRepo);

    const executedStages: string[] = [];
    const pipeline1: IJobStagePipeline = {
      stages: [
        { stageKey: 's1', stageLabel: 'Stage 1', stageOrder: 0 },
        { stageKey: 's2', stageLabel: 'Stage 2', stageOrder: 1 }
      ],
      async executeStage(stage, _ctx): Promise<JobStageOutcome> {
        executedStages.push(`w1:${stage.stageKey}`);
        if (stage.stageKey === 's2') {
          // Simulate crash / lease expiry before committing s2
          advanceMs(20_000);
          throw new Error('Simulated transient crash');
        }
        return {
          kind: 'completed',
          outputDigest: DIGEST,
          resultRefs: [],
          summary: 'S1 done'
        };
      }
    };

    const worker1 = new BackgroundJobWorker({
      jobRepository: jobRepo,
      pipelines: new Map<JobKind, IJobStagePipeline>([['discovery', pipeline1]]),
      workerId: 'worker-1',
      leaseTtlMs: 5_000,
      baseRetryBackoffMs: 1_000,
      clock
    });

    await worker1.runOnce();
    const afterCrash = await jobRepo.getJob(job.id, PROD_ID);
    expect(afterCrash?.status).toBe('queued');
    expect(afterCrash?.checkpoints).toHaveLength(1);
    expect(afterCrash?.checkpoints[0].stageKey).toBe('s1');

    // Advance past retry backoff and run with worker 2
    advanceMs(2_000);
    const pipeline2: IJobStagePipeline = {
      stages: pipeline1.stages,
      async executeStage(stage): Promise<JobStageOutcome> {
        executedStages.push(`w2:${stage.stageKey}`);
        return {
          kind: 'completed',
          outputDigest: DIGEST,
          resultRefs: [{ kind: 'discovery-session', id: 'ds-1' }],
          summary: `${stage.stageKey} done`
        };
      }
    };

    const worker2 = new BackgroundJobWorker({
      jobRepository: jobRepo,
      pipelines: new Map<JobKind, IJobStagePipeline>([['discovery', pipeline2]]),
      workerId: 'worker-2',
      clock
    });

    await worker2.runOnce();
    const completed = await jobRepo.getJob(job.id, PROD_ID);
    expect(completed?.status).toBe('succeeded');
    expect(completed?.checkpoints).toHaveLength(2);
    expect(executedStages).toEqual(['w1:s1', 'w1:s2', 'w2:s2']);
  });

  it('cancels running job cooperatively and produces no post-cancel side effects', async () => {
    const { jobRepo, reqRepo, clock } = await setupEnv();
    const { job } = await seedJob(jobRepo);

    let stage2Called = false;
    let stage1StartedResolve: (() => void) | undefined;
    const stage1Started = new Promise<void>((r) => {
      stage1StartedResolve = r;
    });

    const pipeline: IJobStagePipeline = {
      stages: [
        { stageKey: 's1', stageLabel: 'Stage 1', stageOrder: 0 },
        { stageKey: 's2', stageLabel: 'Stage 2', stageOrder: 1 }
      ],
      async executeStage(stage, ctx): Promise<JobStageOutcome> {
        if (stage.stageKey === 's1') {
          stage1StartedResolve?.();
          await new Promise<void>((resolve) => {
            if (ctx.signal.aborted) {
              resolve();
              return;
            }
            ctx.signal.addEventListener('abort', () => resolve(), { once: true });
          });
          ctx.assertActive();
        }
        stage2Called = true;
        return {
          kind: 'completed',
          outputDigest: DIGEST,
          resultRefs: [],
          summary: 'should not commit'
        };
      }
    };

    const worker = new BackgroundJobWorker({
      jobRepository: jobRepo,
      pipelines: new Map<JobKind, IJobStagePipeline>([['discovery', pipeline]]),
      workerId: 'worker-cancel',
      clock
    });

    const runPromise = worker.runOnce();
    await stage1Started;

    const cancelUseCase = new CancelBackgroundJobUseCase({
      jobRepository: jobRepo,
      requirementsRepository: reqRepo,
      worker,
      clock
    });
    await cancelUseCase.execute({
      productId: PROD_ID,
      jobId: job.id,
      reason: 'Founder cancelled',
      actor: HUMAN_ACTOR
    });

    await runPromise;
    const finalJob = await jobRepo.getJob(job.id, PROD_ID);
    expect(finalJob?.status).toBe('cancelled');
    expect(finalJob?.checkpoints).toHaveLength(0);
    expect(stage2Called).toBe(false);
  });

  it('fences stale worker writes when lease expires and another worker claims the job', async () => {
    const { jobRepo, clock, advanceMs } = await setupEnv();
    const { job } = await seedJob(jobRepo);

    let releaseSlowStage: (() => void) | undefined;
    const slowStageStarted = new Promise<void>((resolve) => {
      const pipelineA: IJobStagePipeline = {
        stages: [{ stageKey: 's1', stageLabel: 'Stage 1', stageOrder: 0 }],
        async executeStage(): Promise<JobStageOutcome> {
          resolve();
          await new Promise<void>((r) => {
            releaseSlowStage = r;
          });
          return {
            kind: 'completed',
            outputDigest: DIGEST,
            resultRefs: [],
            summary: 'Late worker A'
          };
        }
      };

      const workerA = new BackgroundJobWorker({
        jobRepository: jobRepo,
        pipelines: new Map<JobKind, IJobStagePipeline>([['discovery', pipelineA]]),
        workerId: 'worker-a',
        leaseTtlMs: 5_000,
        heartbeatIntervalMs: 60_000,
        clock
      });

      void workerA.runOnce();
    });

    await slowStageStarted;
    // Expire worker A lease
    advanceMs(10_000);

    const pipelineB: IJobStagePipeline = {
      stages: [{ stageKey: 's1', stageLabel: 'Stage 1', stageOrder: 0 }],
      async executeStage(): Promise<JobStageOutcome> {
        return {
          kind: 'completed',
          outputDigest: DIGEST,
          resultRefs: [{ kind: 'discovery-session', id: 'ds-1' }],
          summary: 'Worker B succeeded'
        };
      }
    };
    const workerB = new BackgroundJobWorker({
      jobRepository: jobRepo,
      pipelines: new Map<JobKind, IJobStagePipeline>([['discovery', pipelineB]]),
      workerId: 'worker-b',
      clock
    });

    const recoveredCount = await workerB.recoverInterruptedJobs();
    expect(recoveredCount).toBe(1);
    await workerB.runOnce();

    // Release slow worker A; its late write must be fenced and not overwrite worker B
    releaseSlowStage?.();
    await new Promise((r) => setTimeout(r, 20));

    const finalJob = await jobRepo.getJob(job.id, PROD_ID);
    expect(finalJob?.status).toBe('succeeded');
    expect(finalJob?.checkpoints[0]?.summary).toBe('Worker B succeeded');
  });

  it('handles timeout, quota backoff, retry exhaustion, and human-only waiting-for-decision resume', async () => {
    const { jobRepo, reqRepo, clock, advanceMs, logger, logs } = await setupEnv();
    const { job } = await seedJob(jobRepo, { maxAttempts: 2 });

    let mode: 'timeout' | 'quota' | 'wait' | 'complete' = 'quota';
    const pipeline: IJobStagePipeline = {
      stages: [
        { stageKey: 's1', stageLabel: 'Stage 1', stageOrder: 0 },
        { stageKey: 's2', stageLabel: 'Stage 2', stageOrder: 1 }
      ],
      async executeStage(
        stage: JobStageDescriptor,
        ctx: JobStageExecutionContext
      ): Promise<JobStageOutcome> {
        if (mode === 'quota') {
          throw new GenerationQuotaExceededError(
            'Quota hit with Authorization: Bearer sk-secret-token-12345\nraw evidence line'
          );
        }
        if (mode === 'timeout') {
          await new Promise<void>((_, reject) => {
            ctx.signal.addEventListener('abort', () => reject(ctx.signal.reason), { once: true });
          });
        }
        if (mode === 'wait' && stage.stageKey === 's1') {
          return {
            kind: 'waiting-for-decision',
            outputDigest: DIGEST,
            waitingReason: 'Founder confirmation required',
            resultRefs: [{ kind: 'decision-batch', id: 'db-1' }],
            summary: 'Paused for founder decision'
          };
        }
        return {
          kind: 'completed',
          outputDigest: DIGEST,
          resultRefs: [{ kind: 'discovery-session', id: 'ds-1' }],
          summary: `${stage.stageKey} completed`
        };
      }
    };

    const worker = new BackgroundJobWorker({
      jobRepository: jobRepo,
      pipelines: new Map<JobKind, IJobStagePipeline>([['discovery', pipeline]]),
      workerId: 'worker-1',
      stageTimeoutMs: 40,
      baseRetryBackoffMs: 1_000,
      clock,
      operationalLogger: logger
    });

    // Attempt 1: quota exceeded -> queued with nextEligibleAt, secret redacted
    await worker.runOnce();
    const afterQuota = await jobRepo.getJob(job.id, PROD_ID);
    expect(afterQuota?.status).toBe('queued');
    expect(afterQuota?.failure?.category).toBe('quota-exceeded');
    expect(afterQuota?.failure?.message).not.toContain('sk-secret-token-12345');
    expect(JSON.stringify(logs)).not.toContain('sk-secret-token-12345');

    // Attempt 2: before nextEligibleAt, worker does not claim prematurely
    expect(await worker.runOnce()).toBe(0);

    // Advance past retryAfterSeconds (15s) and trigger timeout on attempt 2 -> exhausts maxAttempts (2) -> failed
    advanceMs(20_000);
    mode = 'timeout';
    await worker.runOnce();
    const afterExhaustion = await jobRepo.getJob(job.id, PROD_ID);
    expect(afterExhaustion?.status).toBe('failed');
    expect(afterExhaustion?.failure?.category).toBe('timeout');

    // Explicit human resume from failed -> queued, then pause at waiting-for-decision
    const resumeUseCase = new ResumeBackgroundJobUseCase({
      jobRepository: jobRepo,
      requirementsRepository: reqRepo,
      worker,
      clock
    });
    await resumeUseCase.execute({
      productId: PROD_ID,
      jobId: job.id,
      rationale: 'Retry after increasing quota',
      actor: HUMAN_ACTOR
    });

    mode = 'wait';
    await worker.runOnce();
    const waitingJob = await jobRepo.getJob(job.id, PROD_ID);
    expect(waitingJob?.status).toBe('waiting-for-decision');
    expect(waitingJob?.claimedByWorkerId).toBeUndefined();

    // Automated agent cannot resume waiting-for-decision
    await expect(
      resumeUseCase.execute({
        productId: PROD_ID,
        jobId: job.id,
        rationale: 'Agent trying to approve',
        actor: AGENT_ACTOR
      })
    ).rejects.toThrow(HumanActorRequiredForApprovalError);

    // Human founder resumes -> completes remaining stages
    mode = 'complete';
    await resumeUseCase.execute({
      productId: PROD_ID,
      jobId: job.id,
      rationale: 'Founder approved discovery direction',
      decisionRef: 'db-1',
      actor: HUMAN_ACTOR
    });
    await worker.runOnce();

    const finalJob = await jobRepo.getJob(job.id, PROD_ID);
    expect(finalJob?.status).toBe('succeeded');
    expect(finalJob?.checkpoints.map((c) => c.stageKey)).toEqual(['s1', 's2']);
  });

  it('leaves in-flight job recoverable (not cancelled) when worker.stop() interrupts execution', async () => {
    const { jobRepo, clock, advanceMs, logger } = await setupEnv();
    const { job } = await seedJob(jobRepo, { maxAttempts: 3 });

    const executed: string[] = [];
    let stage2Entered!: () => void;
    const stage2EnteredPromise = new Promise<void>((resolve) => {
      stage2Entered = resolve;
    });

    const stages: JobStageDescriptor[] = [
      { stageKey: 's1', stageLabel: 'Stage 1', stageOrder: 1 },
      { stageKey: 's2', stageLabel: 'Stage 2', stageOrder: 2 }
    ];

    let blockStage2 = true;
    const pipeline: IJobStagePipeline = {
      stages,
      async executeStage(stage, ctx): Promise<JobStageOutcome> {
        executed.push(stage.stageKey);
        if (stage.stageKey === 's2' && blockStage2) {
          stage2Entered();
          await new Promise<void>((_, reject) => {
            ctx.signal.addEventListener('abort', () => reject(ctx.signal.reason), { once: true });
          });
        }
        return {
          kind: 'completed',
          outputDigest: DIGEST,
          resultRefs: [{ kind: 'discovery-session', id: 'ds-1' }],
          summary: `${stage.stageKey} completed`
        };
      }
    };

    const worker1 = new BackgroundJobWorker({
      jobRepository: jobRepo,
      pipelines: new Map<JobKind, IJobStagePipeline>([['discovery', pipeline]]),
      workerId: 'worker-stop-1',
      leaseTtlMs: 10_000,
      clock,
      operationalLogger: logger
    });

    const runPromise = worker1.runOnce();
    await stage2EnteredPromise;
    await worker1.stop();
    await runPromise;

    const afterStop = await jobRepo.getJob(job.id, PROD_ID);
    expect(afterStop?.status).toBe('running');
    expect(afterStop?.checkpoints.map((c) => c.stageKey)).toEqual(['s1']);

    // Simulate process restart after lease expiration
    advanceMs(15_000);
    blockStage2 = false;
    const worker2 = new BackgroundJobWorker({
      jobRepository: jobRepo,
      pipelines: new Map<JobKind, IJobStagePipeline>([['discovery', pipeline]]),
      workerId: 'worker-stop-2',
      leaseTtlMs: 10_000,
      clock,
      operationalLogger: logger
    });

    await worker2.recoverInterruptedJobs();
    await worker2.runOnce();

    const finalJob = await jobRepo.getJob(job.id, PROD_ID);
    expect(finalJob?.status).toBe('succeeded');
    expect(executed).toEqual(['s1', 's2', 's2']);
  });

  it('catches and logs transient repository errors in poll, recovery, and nudge timers', async () => {
    const { jobRepo, clock, logs, logger } = await setupEnv();

    let failClaim = false;
    let failRecover = false;
    const flakyRepo = new Proxy(jobRepo, {
      get(target, prop, receiver) {
        if (prop === 'claimNextQueuedJob') {
          return async (...args: Parameters<typeof target.claimNextQueuedJob>) => {
            if (failClaim) {
              throw new Error('Transient DB error with Bearer secret-token-999');
            }
            return target.claimNextQueuedJob(...args);
          };
        }
        if (prop === 'recoverExpiredLeases') {
          return async (...args: Parameters<typeof target.recoverExpiredLeases>) => {
            if (failRecover) {
              throw new Error('Transient recovery I/O error');
            }
            return target.recoverExpiredLeases(...args);
          };
        }
        return Reflect.get(target, prop, receiver);
      }
    });

    const worker = new BackgroundJobWorker({
      jobRepository: flakyRepo,
      pipelines: new Map<JobKind, IJobStagePipeline>([
        [
          'discovery',
          {
            stages: [{ stageKey: 's1', stageLabel: 'S1', stageOrder: 1 }],
            executeStage: async () => ({
              kind: 'completed',
              outputDigest: DIGEST,
              resultRefs: [],
              summary: 'done'
            })
          }
        ]
      ]),
      workerId: 'worker-flaky',
      pollIntervalMs: 15,
      recoveryIntervalMs: 15,
      clock,
      operationalLogger: logger
    });

    await worker.start();
    failClaim = true;
    failRecover = true;
    worker.nudge();

    await new Promise((resolve) => setTimeout(resolve, 60));
    await worker.stop();

    const errorActions = logs.filter((l) => l.level === 'error').map((l) => l.details.action);
    expect(errorActions).toContain('background_job.poll_failed');
    expect(errorActions).toContain('background_job.recovery_failed');
    expect(JSON.stringify(logs)).not.toContain('secret-token-999');
  });
});
