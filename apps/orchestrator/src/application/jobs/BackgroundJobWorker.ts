import crypto from 'node:crypto';
import {
  computeJobProgressPercent,
  createInstant,
  createJobAttemptId,
  createJobStageCheckpoint,
  JobCancelledError,
  StaleJobAttemptError,
  type BackgroundJob,
  type BackgroundJobId,
  type Instant,
  type JobAttemptId,
  type JobKind,
  type JobProgress,
  type JobResultReference
} from '@solutions-studio/domain';
import type { IOperationalLogger } from '../ports/observability/IOperationalLogger.js';
import type { ITelemetryRegistry } from '../ports/observability/ITelemetryRegistry.js';
import type { IBackgroundJobRepository } from '../ports/persistence/IBackgroundJobRepository.js';
import type { IJobStagePipeline, JobStageDescriptor } from './IJobStagePipeline.js';
import {
  classifyJobFailure,
  JobStageTimeoutError,
  sanitizeJobMessage
} from './JobFailureClassifier.js';

class WorkerStoppingError extends Error {
  constructor() {
    super('Worker stopping');
    this.name = 'WorkerStoppingError';
  }
}

export interface BackgroundJobWorkerOptions {
  readonly jobRepository: IBackgroundJobRepository;
  readonly pipelines: ReadonlyMap<JobKind, IJobStagePipeline>;
  readonly workerId?: string;
  readonly pollIntervalMs?: number;
  readonly leaseTtlMs?: number;
  readonly heartbeatIntervalMs?: number;
  readonly stageTimeoutMs?: number;
  readonly maxConcurrentJobs?: number;
  readonly baseRetryBackoffMs?: number;
  readonly maxRetryBackoffMs?: number;
  readonly recoveryIntervalMs?: number;
  readonly clock?: () => Date;
  readonly attemptIdGenerator?: () => JobAttemptId;
  readonly operationalLogger?: IOperationalLogger;
  readonly telemetryRegistry?: ITelemetryRegistry;
}

interface ActiveExecution {
  readonly jobId: BackgroundJobId;
  readonly abortController: AbortController;
  readonly cancelReasonRef: { reason?: string };
  readonly promise: Promise<void>;
}

export class BackgroundJobWorker {
  private readonly jobRepository: IBackgroundJobRepository;
  private readonly pipelines: ReadonlyMap<JobKind, IJobStagePipeline>;
  private readonly workerId: string;
  private readonly pollIntervalMs: number;
  private readonly leaseTtlMs: number;
  private readonly heartbeatIntervalMs: number;
  private readonly stageTimeoutMs: number;
  private readonly maxConcurrentJobs: number;
  private readonly baseRetryBackoffMs: number;
  private readonly maxRetryBackoffMs: number;
  private readonly recoveryIntervalMs: number;
  private readonly clock: () => Date;
  private readonly attemptIdGenerator: () => JobAttemptId;
  private readonly operationalLogger?: IOperationalLogger;
  private readonly telemetryRegistry?: ITelemetryRegistry;

  private readonly activeExecutions = new Map<BackgroundJobId, ActiveExecution>();
  private pollTimer?: ReturnType<typeof setInterval>;
  private recoveryTimer?: ReturnType<typeof setInterval>;
  private nudgeTimer?: ReturnType<typeof setTimeout>;
  private started = false;
  private stopping = false;

  constructor(options: BackgroundJobWorkerOptions) {
    this.jobRepository = options.jobRepository;
    this.pipelines = options.pipelines;
    this.workerId = options.workerId ?? `worker-${crypto.randomUUID().slice(0, 8)}`;
    this.pollIntervalMs = options.pollIntervalMs ?? 500;
    this.leaseTtlMs = options.leaseTtlMs ?? 15_000;
    this.heartbeatIntervalMs =
      options.heartbeatIntervalMs ?? Math.max(1_000, Math.floor(this.leaseTtlMs / 3));
    this.stageTimeoutMs = options.stageTimeoutMs ?? 60_000;
    this.maxConcurrentJobs = Math.max(1, options.maxConcurrentJobs ?? 2);
    this.baseRetryBackoffMs = options.baseRetryBackoffMs ?? 1_000;
    this.maxRetryBackoffMs = options.maxRetryBackoffMs ?? 30_000;
    this.recoveryIntervalMs = options.recoveryIntervalMs ?? 10_000;
    this.clock = options.clock ?? (() => new Date());
    this.attemptIdGenerator =
      options.attemptIdGenerator ?? (() => createJobAttemptId(`att-${crypto.randomUUID()}`));
    this.operationalLogger = options.operationalLogger;
    this.telemetryRegistry = options.telemetryRegistry;
  }

  private nowInstant(): Instant {
    return createInstant(this.clock().toISOString());
  }

  private leaseExpiryInstant(): Instant {
    return createInstant(new Date(this.clock().getTime() + this.leaseTtlMs).toISOString());
  }

  async start(): Promise<void> {
    if (this.started) {
      return;
    }
    this.started = true;
    this.stopping = false;

    try {
      await this.recoverInterruptedJobs();
    } catch (err: unknown) {
      this.logBackgroundError('background_job.startup_recovery_failed', err);
    }

    this.pollTimer = setInterval(() => {
      void this.runOnce().catch((err: unknown) => {
        this.logBackgroundError('background_job.poll_failed', err);
      });
    }, this.pollIntervalMs);
    this.pollTimer.unref?.();

    this.recoveryTimer = setInterval(() => {
      void this.recoverInterruptedJobs().catch((err: unknown) => {
        this.logBackgroundError('background_job.recovery_failed', err);
      });
    }, this.recoveryIntervalMs);
    this.recoveryTimer.unref?.();
  }

  async stop(): Promise<void> {
    this.stopping = true;
    this.started = false;

    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = undefined;
    }
    if (this.recoveryTimer) {
      clearInterval(this.recoveryTimer);
      this.recoveryTimer = undefined;
    }
    if (this.nudgeTimer) {
      clearTimeout(this.nudgeTimer);
      this.nudgeTimer = undefined;
    }

    for (const active of this.activeExecutions.values()) {
      active.abortController.abort(new WorkerStoppingError());
    }

    await Promise.allSettled(Array.from(this.activeExecutions.values()).map((a) => a.promise));
  }

  nudge(): void {
    if (!this.started || this.stopping) {
      return;
    }
    if (this.nudgeTimer) {
      return;
    }
    this.nudgeTimer = setTimeout(() => {
      this.nudgeTimer = undefined;
      void this.runOnce().catch((err: unknown) => {
        this.logBackgroundError('background_job.nudge_failed', err);
      });
    }, 5);
    this.nudgeTimer.unref?.();
  }

  private logBackgroundError(action: string, error: unknown): void {
    const message =
      error instanceof Error
        ? sanitizeJobMessage(error.message)
        : sanitizeJobMessage(String(error));
    const errorName = error instanceof Error ? error.name : 'UnknownError';
    this.operationalLogger?.log(
      'command.executed',
      {
        action,
        workerId: this.workerId,
        errorName,
        message
      },
      { level: 'error' }
    );
  }

  requestCancel(jobId: BackgroundJobId, reason?: string): void {
    const active = this.activeExecutions.get(jobId);
    if (active) {
      active.cancelReasonRef.reason = reason;
      active.abortController.abort(new JobCancelledError(jobId, reason));
    }
  }

  async recoverInterruptedJobs(): Promise<number> {
    const recovered = await this.jobRepository.recoverExpiredLeases({
      now: this.nowInstant(),
      recoveryReason:
        'Previous worker lease expired before completion; recovered from last committed checkpoint'
    });
    if (recovered.length > 0) {
      this.operationalLogger?.log(
        'command.executed',
        {
          action: 'background_job.leases_recovered',
          workerId: this.workerId,
          recoveredCount: recovered.length,
          jobIds: recovered.map((j) => j.id)
        },
        { level: 'warn' }
      );
      this.telemetryRegistry?.incrementCounter(
        'background_job_leases_recovered',
        { workerId: this.workerId },
        recovered.length
      );
    }
    return recovered.length;
  }

  async runOnce(): Promise<number> {
    if (this.stopping) {
      return 0;
    }

    const allowedKinds = Array.from(this.pipelines.keys());
    if (allowedKinds.length === 0) {
      return 0;
    }

    let claimedCount = 0;
    while (!this.stopping && this.activeExecutions.size < this.maxConcurrentJobs) {
      const claimed = await this.jobRepository.claimNextQueuedJob({
        workerId: this.workerId,
        attemptId: this.attemptIdGenerator(),
        now: this.nowInstant(),
        leaseExpiresAt: this.leaseExpiryInstant(),
        allowedKinds
      });

      if (!claimed) {
        break;
      }

      claimedCount += 1;
      const abortController = new AbortController();
      const cancelReasonRef: { reason?: string } = {};
      const promise = this.executeClaimedJob(claimed, abortController, cancelReasonRef).finally(
        () => {
          this.activeExecutions.delete(claimed.id);
        }
      );

      this.activeExecutions.set(claimed.id, {
        jobId: claimed.id,
        abortController,
        cancelReasonRef,
        promise
      });

      // Wait if maxConcurrentJobs === 1 or let runOnce await spawned work?
      // Awaiting active executions in runOnce when called directly makes deterministic tests clean.
    }

    if (claimedCount > 0) {
      await Promise.all(Array.from(this.activeExecutions.values()).map((a) => a.promise));
    }
    return claimedCount;
  }

  private async executeClaimedJob(
    initialJob: BackgroundJob,
    abortController: AbortController,
    cancelReasonRef: { reason?: string }
  ): Promise<void> {
    let job = initialJob;
    const attemptId = job.currentAttemptId!;
    const pipeline = this.pipelines.get(job.kind);

    if (!pipeline) {
      const now = this.nowInstant();
      const failure = classifyJobFailure(
        new Error(`No stage pipeline registered for job kind '${job.kind}'`),
        { attemptId, occurredAt: now }
      );
      await this.jobRepository.failOrRetryJob({
        jobId: job.id,
        productId: job.scope.productId,
        attemptId,
        workerId: this.workerId,
        now,
        failure: { ...failure, retryable: false }
      });
      return;
    }

    this.operationalLogger?.log('command.executed', {
      action: 'background_job.attempt_started',
      jobId: job.id,
      kind: job.kind,
      productId: job.scope.productId,
      attemptId,
      attemptCount: job.attemptCount,
      workerId: this.workerId
    });

    const heartbeatTimer = setInterval(() => {
      if (abortController.signal.aborted) {
        return;
      }
      void this.jobRepository
        .renewJobLease({
          jobId: job.id,
          productId: job.scope.productId,
          attemptId,
          workerId: this.workerId,
          now: this.nowInstant(),
          leaseExpiresAt: this.leaseExpiryInstant()
        })
        .catch((err) => {
          if (err instanceof JobCancelledError || err instanceof StaleJobAttemptError) {
            abortController.abort(err);
          }
        });
    }, this.heartbeatIntervalMs);
    heartbeatTimer.unref?.();

    let currentStageKey: string | undefined;

    try {
      const session = job.sessionId
        ? await this.jobRepository.getDiscoverySession(
            job.sessionId as Parameters<IBackgroundJobRepository['getDiscoverySession']>[0],
            job.scope.productId
          )
        : undefined;

      const stages = pipeline.getStages ? pipeline.getStages(job) : pipeline.stages;
      const totalStages = stages.length;
      const completedStageKeys = new Set(
        job.checkpoints
          .filter((c) => c.status === 'completed' || c.status === 'skipped')
          .map((c) => c.stageKey)
      );
      let completedCount = completedStageKeys.size;
      const accumulatedRefs: JobResultReference[] = [...job.resultRefs];

      for (const stage of stages) {
        if (abortController.signal.aborted) {
          throw (
            abortController.signal.reason ?? new JobCancelledError(job.id, cancelReasonRef.reason)
          );
        }

        if (completedStageKeys.has(stage.stageKey)) {
          continue;
        }

        currentStageKey = stage.stageKey;
        const progressBefore: JobProgress = Object.freeze({
          currentStageKey: stage.stageKey,
          currentStageLabel: stage.stageLabel,
          completedStages: completedCount,
          totalStages,
          percent: computeJobProgressPercent(completedCount, totalStages),
          message: `Running: ${stage.stageLabel}`,
          updatedAt: this.nowInstant()
        });

        job = await this.jobRepository.updateJobProgress({
          jobId: job.id,
          productId: job.scope.productId,
          attemptId,
          workerId: this.workerId,
          now: this.nowInstant(),
          progress: progressBefore
        });

        const stageOutcome = await this.runStageWithTimeout(pipeline, stage, {
          job,
          session,
          attemptId,
          completedCheckpoints: job.checkpoints,
          signal: abortController.signal,
          reportProgress: async (message: string) => {
            if (abortController.signal.aborted) {
              throw abortController.signal.reason ?? new JobCancelledError(job.id);
            }
            await this.jobRepository.updateJobProgress({
              jobId: job.id,
              productId: job.scope.productId,
              attemptId,
              workerId: this.workerId,
              now: this.nowInstant(),
              progress: Object.freeze({
                currentStageKey: stage.stageKey,
                currentStageLabel: stage.stageLabel,
                completedStages: completedCount,
                totalStages,
                percent: computeJobProgressPercent(completedCount, totalStages),
                message: sanitizeJobMessage(message, 400),
                updatedAt: this.nowInstant()
              })
            });
          },
          assertActive: () => {
            if (abortController.signal.aborted) {
              throw (
                abortController.signal.reason ??
                new JobCancelledError(job.id, cancelReasonRef.reason)
              );
            }
          }
        });

        if (abortController.signal.aborted) {
          throw (
            abortController.signal.reason ?? new JobCancelledError(job.id, cancelReasonRef.reason)
          );
        }

        if (
          stageOutcome.kind === 'waiting-for-decision' ||
          stageOutcome.kind === 'waiting-for-design' ||
          stageOutcome.kind === 'waiting-for-bootstrap-evidence'
        ) {
          const checkpoint = createJobStageCheckpoint({
            stageKey: stage.stageKey,
            stageOrder: stage.stageOrder,
            status: stageOutcome.kind,
            attemptId,
            committedAt: this.nowInstant(),
            outputDigest: stageOutcome.outputDigest,
            resultRefs: stageOutcome.resultRefs,
            summary: sanitizeJobMessage(stageOutcome.summary, 400)
          });

          const progressWaiting: JobProgress = Object.freeze({
            currentStageKey: stage.stageKey,
            currentStageLabel: stage.stageLabel,
            completedStages: completedCount,
            totalStages,
            percent: computeJobProgressPercent(completedCount, totalStages),
            message: sanitizeJobMessage(stageOutcome.waitingReason, 400),
            updatedAt: this.nowInstant()
          });

          await this.jobRepository.transitionJobToWaiting({
            waitingStatus: stageOutcome.kind,
            jobId: job.id,
            productId: job.scope.productId,
            attemptId,
            workerId: this.workerId,
            now: this.nowInstant(),
            checkpoint,
            progress: progressWaiting,
            waitingReason: sanitizeJobMessage(stageOutcome.waitingReason, 400),
            resultRefs: stageOutcome.resultRefs
          });

          this.operationalLogger?.log('command.executed', {
            action: `background_job.${stageOutcome.kind.replaceAll('-', '_')}`,
            jobId: job.id,
            productId: job.scope.productId,
            stageKey: stage.stageKey,
            attemptId
          });
          return;
        }

        completedCount += 1;
        accumulatedRefs.push(...stageOutcome.resultRefs);
        const checkpoint = createJobStageCheckpoint({
          stageKey: stage.stageKey,
          stageOrder: stage.stageOrder,
          status: stageOutcome.kind === 'skipped' ? 'skipped' : 'completed',
          attemptId,
          committedAt: this.nowInstant(),
          outputDigest: stageOutcome.outputDigest,
          resultRefs: stageOutcome.resultRefs,
          summary: sanitizeJobMessage(stageOutcome.summary, 400)
        });

        const progressAfter: JobProgress = Object.freeze({
          currentStageKey: stage.stageKey,
          currentStageLabel: stage.stageLabel,
          completedStages: completedCount,
          totalStages,
          percent: computeJobProgressPercent(completedCount, totalStages),
          message: sanitizeJobMessage(stageOutcome.summary, 400),
          updatedAt: this.nowInstant()
        });

        job = await this.jobRepository.commitJobCheckpoint({
          jobId: job.id,
          productId: job.scope.productId,
          attemptId,
          workerId: this.workerId,
          now: this.nowInstant(),
          checkpoint,
          progress: progressAfter,
          resultRefs: stageOutcome.resultRefs
        });
      }

      const finalProgress: JobProgress = Object.freeze({
        currentStageKey: stages[stages.length - 1]?.stageKey ?? 'done',
        currentStageLabel: stages[stages.length - 1]?.stageLabel ?? 'Completed',
        completedStages: totalStages,
        totalStages,
        percent: 100,
        message: 'Completed successfully',
        updatedAt: this.nowInstant()
      });

      await this.jobRepository.completeJobSucceeded({
        jobId: job.id,
        productId: job.scope.productId,
        attemptId,
        workerId: this.workerId,
        now: this.nowInstant(),
        progress: finalProgress,
        resultRefs: accumulatedRefs
      });

      this.operationalLogger?.log('command.executed', {
        action: 'background_job.succeeded',
        jobId: job.id,
        kind: job.kind,
        productId: job.scope.productId,
        attemptId
      });
      this.telemetryRegistry?.incrementCounter('background_job_succeeded', {
        kind: job.kind
      });
    } catch (error) {
      if (error instanceof StaleJobAttemptError) {
        this.operationalLogger?.log(
          'command.executed',
          {
            action: 'background_job.stale_attempt_fenced',
            jobId: job.id,
            productId: job.scope.productId,
            attemptId,
            workerId: this.workerId
          },
          { level: 'warn' }
        );
        return;
      }

      const isWorkerStopping =
        error instanceof WorkerStoppingError ||
        abortController.signal.reason instanceof WorkerStoppingError ||
        (this.stopping &&
          abortController.signal.aborted &&
          !(error instanceof JobCancelledError) &&
          !(abortController.signal.reason instanceof JobCancelledError));

      if (isWorkerStopping) {
        this.operationalLogger?.log(
          'command.executed',
          {
            action: 'background_job.worker_stopping_interrupted',
            jobId: job.id,
            productId: job.scope.productId,
            attemptId,
            workerId: this.workerId
          },
          { level: 'warn' }
        );
        return;
      }

      if (error instanceof JobCancelledError || abortController.signal.aborted) {
        const reason =
          cancelReasonRef.reason ?? (error instanceof JobCancelledError ? error.reason : undefined);
        const cancelledAt = this.nowInstant();
        try {
          const cancelledJob = await this.jobRepository.finalizeJobCancelled({
            jobId: job.id,
            productId: job.scope.productId,
            attemptId,
            workerId: this.workerId,
            now: cancelledAt,
            reason
          });
          await pipeline.onJobCancelled?.({
            job: cancelledJob,
            attemptId,
            now: cancelledAt,
            reason
          });
        } catch (finalizeErr) {
          if (!(finalizeErr instanceof StaleJobAttemptError)) {
            this.operationalLogger?.log(
              'command.executed',
              {
                action: 'background_job.cancel_finalize_skipped',
                jobId: job.id,
                attemptId
              },
              { level: 'warn' }
            );
          }
        }
        this.operationalLogger?.log('command.executed', {
          action: 'background_job.cancelled',
          jobId: job.id,
          productId: job.scope.productId,
          attemptId
        });
        return;
      }

      const now = this.nowInstant();
      const failure = classifyJobFailure(error, {
        stageKey: currentStageKey,
        attemptId,
        occurredAt: now
      });

      let retryAt: Instant | undefined;
      if (failure.retryable && job.attemptCount < job.maxAttempts) {
        const backoffMs = failure.retryAfterSeconds
          ? Math.min(failure.retryAfterSeconds * 1000, this.maxRetryBackoffMs)
          : Math.min(
              this.baseRetryBackoffMs * Math.pow(2, Math.max(0, job.attemptCount - 1)),
              this.maxRetryBackoffMs
            );
        retryAt = createInstant(new Date(this.clock().getTime() + backoffMs).toISOString());
      }

      try {
        const updatedJob = await this.jobRepository.failOrRetryJob({
          jobId: job.id,
          productId: job.scope.productId,
          attemptId,
          workerId: this.workerId,
          now,
          failure,
          retryAt
        });
        await pipeline.onJobFailed?.({
          job: updatedJob,
          attemptId,
          now,
          failure,
          willRetry: updatedJob.status === 'queued'
        });
      } catch (persistErr) {
        if (persistErr instanceof StaleJobAttemptError) {
          return;
        }
        throw persistErr;
      }

      this.operationalLogger?.log(
        'command.executed',
        {
          action: 'background_job.attempt_failed',
          jobId: job.id,
          productId: job.scope.productId,
          attemptId,
          category: failure.category,
          code: failure.code,
          retryable: Boolean(retryAt)
        },
        { level: 'warn' }
      );
      this.telemetryRegistry?.incrementCounter('background_job_failed', {
        kind: job.kind,
        category: failure.category
      });
    } finally {
      clearInterval(heartbeatTimer);
    }
  }

  private async runStageWithTimeout(
    pipeline: IJobStagePipeline,
    stage: JobStageDescriptor,
    ctx: Parameters<IJobStagePipeline['executeStage']>[1]
  ) {
    const stageAbort = new AbortController();
    const onParentAbort = () => stageAbort.abort(ctx.signal.reason);
    ctx.signal.addEventListener('abort', onParentAbort, { once: true });

    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(() => {
          const timeoutErr = new JobStageTimeoutError(stage.stageKey, this.stageTimeoutMs);
          stageAbort.abort(timeoutErr);
          reject(timeoutErr);
        }, this.stageTimeoutMs);
        timeoutHandle.unref?.();
      });

      return await Promise.race([
        pipeline.executeStage(stage, {
          ...ctx,
          signal: stageAbort.signal,
          assertActive: () => {
            if (stageAbort.signal.aborted) {
              throw stageAbort.signal.reason ?? new JobCancelledError(ctx.job.id);
            }
          }
        }),
        timeoutPromise
      ]);
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
      ctx.signal.removeEventListener('abort', onParentAbort);
    }
  }
}
