import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  assertValidJobTransition,
  canCancelJob,
  canResumeJob,
  isWaitingJobStatus,
  MAX_JOB_ATTEMPTS_HARD_CAP,
  MAX_JOB_FAILURE_MESSAGE_LENGTH,
  syncDiscoverySessionWithJob,
  type BackgroundJob,
  type BackgroundJobAttempt,
  type BackgroundJobId,
  type DiscoverySession,
  type DiscoverySessionId,
  type IdempotencyKey,
  type Instant,
  type JobAttemptId,
  type JobKind,
  type JobResultReference,
  type JobStageCheckpoint,
  type PlanningScope,
  type ProductId,
  type TypedJobFailure,
  type WaitingJobStatus,
  IdempotencyConflictError,
  InvalidJobStateTransitionError,
  JobCancelledError,
  JobRetryBudgetExhaustedError,
  StaleJobAttemptError
} from '@solutions-studio/domain';
import {
  BackgroundJobNotFoundError,
  DiscoverySessionNotFoundError,
  type AttachJobToSessionAtomicInput,
  type BackgroundJobFilter,
  type ClaimNextQueuedJobInput,
  type CommitJobCheckpointInput,
  type CompleteJobSucceededInput,
  type CreateJobWithIdempotencyResult,
  type CreateSessionAndJobAtomicInput,
  type CreateSessionAndJobAtomicResult,
  type DiscoverySessionFilter,
  type FailOrRetryJobInput,
  type FinalizeJobCancelledInput,
  type IBackgroundJobRepository,
  type RecoverExpiredLeasesInput,
  type RenewJobLeaseInput,
  type RequestJobCancellationInput,
  type ResumeJobInput,
  type TransitionJobToWaitingInput,
  type UpdateJobProgressInput
} from '../../../application/ports/persistence/IBackgroundJobRepository.js';
import { ensureDir, readJson, writeJsonAtomic } from './atomicFile.js';

function buildIdempotencyScopeKey(
  scope: PlanningScope,
  kind: JobKind,
  idempotencyKey?: string
): string | undefined {
  if (!idempotencyKey) {
    return undefined;
  }
  const initiativePart = scope.kind === 'initiative' ? scope.initiativeId : '';
  return `${scope.productId}::${initiativePart}::${kind}::${idempotencyKey}`;
}

function hashKey(raw: string): string {
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

function mergeResultRefs(
  existing: readonly JobResultReference[],
  incoming?: readonly JobResultReference[]
): readonly JobResultReference[] {
  if (!incoming || incoming.length === 0) {
    return existing;
  }
  const map = new Map<string, JobResultReference>();
  for (const ref of existing) {
    map.set(`${ref.kind}::${ref.id}`, ref);
  }
  for (const ref of incoming) {
    map.set(`${ref.kind}::${ref.id}`, ref);
  }
  return Object.freeze(Array.from(map.values()));
}

function omitKeys<T extends object, K extends keyof T>(obj: T, keys: readonly K[]): Omit<T, K> {
  const copy = { ...obj } as Record<string, unknown>;
  for (const key of keys) {
    delete copy[key as string];
  }
  return copy as Omit<T, K>;
}

function appendOrUpdateCheckpoint(
  existing: readonly JobStageCheckpoint[],
  checkpoint: JobStageCheckpoint
): readonly JobStageCheckpoint[] {
  const filtered = existing.filter((c) => c.stageKey !== checkpoint.stageKey);
  return Object.freeze([...filtered, checkpoint].sort((a, b) => a.stageOrder - b.stageOrder));
}

export class FilesystemBackgroundJobRepository implements IBackgroundJobRepository {
  private mutex: Promise<void> = Promise.resolve();

  constructor(private readonly baseDir: string) {}

  private sessionsDir(): string {
    return path.join(this.baseDir, 'discovery-sessions');
  }

  private jobsDir(): string {
    return path.join(this.baseDir, 'background-jobs');
  }

  private attemptsDir(): string {
    return path.join(this.baseDir, 'background-job-attempts');
  }

  private idempotencyDir(): string {
    return path.join(this.baseDir, 'background-job-idempotency');
  }

  private sessionPath(id: string): string {
    return path.join(this.sessionsDir(), `${encodeURIComponent(id)}.json`);
  }

  private jobPath(id: string): string {
    return path.join(this.jobsDir(), `${encodeURIComponent(id)}.json`);
  }

  private attemptsPath(jobId: string): string {
    return path.join(this.attemptsDir(), `${encodeURIComponent(jobId)}.json`);
  }

  private idempotencyPath(scopeKey: string): string {
    return path.join(this.idempotencyDir(), `${hashKey(scopeKey)}.json`);
  }

  private withMutex<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.mutex.then(fn, fn);
    this.mutex = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private async readAllSessions(): Promise<DiscoverySession[]> {
    await ensureDir(this.sessionsDir());
    const files = await fs.readdir(this.sessionsDir());
    const items: DiscoverySession[] = [];
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const item = await readJson<DiscoverySession>(path.join(this.sessionsDir(), file));
      if (item) items.push(item);
    }
    return items;
  }

  private async readAllJobs(): Promise<BackgroundJob[]> {
    await ensureDir(this.jobsDir());
    const files = await fs.readdir(this.jobsDir());
    const items: BackgroundJob[] = [];
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const item = await readJson<BackgroundJob>(path.join(this.jobsDir(), file));
      if (item) items.push(item);
    }
    return items;
  }

  private async readAttemptsFile(jobId: string): Promise<BackgroundJobAttempt[]> {
    const existing = await readJson<BackgroundJobAttempt[]>(this.attemptsPath(jobId));
    return existing ? [...existing] : [];
  }

  private async syncLinkedSession(job: BackgroundJob): Promise<void> {
    if (!job.sessionId) return;
    const session = await readJson<DiscoverySession>(this.sessionPath(job.sessionId));
    if (!session || session.scope.productId !== job.scope.productId) return;
    const synced = syncDiscoverySessionWithJob(session, job);
    if (synced !== session) {
      await writeJsonAtomic(this.sessionPath(synced.id), synced);
    }
  }

  async findJobByIdempotencyKey(
    scope: PlanningScope,
    kind: JobKind,
    idempotencyKey: IdempotencyKey
  ): Promise<BackgroundJob | undefined> {
    const scopeKey = buildIdempotencyScopeKey(scope, kind, idempotencyKey);
    if (!scopeKey) {
      return undefined;
    }
    const record = await readJson<{ jobId: BackgroundJobId; inputDigest: string }>(
      this.idempotencyPath(scopeKey)
    );
    if (!record) {
      return undefined;
    }
    return readJson<BackgroundJob>(this.jobPath(record.jobId));
  }

  async attachJobToSessionAtomic(
    input: AttachJobToSessionAtomicInput
  ): Promise<CreateSessionAndJobAtomicResult> {
    return this.withMutex(async () => {
      const scopeKey = buildIdempotencyScopeKey(
        input.job.scope,
        input.job.kind,
        input.job.idempotencyKey
      );
      if (scopeKey) {
        const record = await readJson<{ jobId: BackgroundJobId; inputDigest: string }>(
          this.idempotencyPath(scopeKey)
        );
        if (record) {
          if (record.inputDigest !== input.job.inputManifest.inputDigest) {
            throw new IdempotencyConflictError(input.job.idempotencyKey ?? '', record.jobId);
          }
          const existingJob = await readJson<BackgroundJob>(this.jobPath(record.jobId));
          if (!existingJob || !existingJob.sessionId) {
            throw new DiscoverySessionNotFoundError(input.sessionId);
          }
          const existingSession = await readJson<DiscoverySession>(
            this.sessionPath(existingJob.sessionId)
          );
          if (!existingSession) {
            throw new DiscoverySessionNotFoundError(existingJob.sessionId);
          }
          return {
            session: existingSession,
            job: existingJob,
            idempotentReplay: true
          };
        }
      }

      const current = await readJson<DiscoverySession>(this.sessionPath(input.sessionId));
      if (!current || current.scope.productId !== input.productId) {
        throw new DiscoverySessionNotFoundError(input.sessionId);
      }

      const restSession = { ...current };
      delete (restSession as { waitingDecisionSummary?: unknown }).waitingDecisionSummary;

      const updatedSession: DiscoverySession = Object.freeze({
        ...restSession,
        ...(input.featureIntentSummary !== undefined
          ? { featureIntentSummary: input.featureIntentSummary }
          : {}),
        ...(input.featureIntentDigest !== undefined
          ? { featureIntentDigest: input.featureIntentDigest }
          : {}),
        ...(input.featureIntentSourceRevisionId !== undefined
          ? { featureIntentSourceRevisionId: input.featureIntentSourceRevisionId }
          : {}),
        ...(input.contextManifestId !== undefined
          ? { contextManifestId: input.contextManifestId }
          : {}),
        ...(input.contextManifestHash !== undefined
          ? { contextManifestHash: input.contextManifestHash }
          : {}),
        status: 'active',
        latestJobId: input.job.id,
        jobIds: Object.freeze(
          current.jobIds.includes(input.job.id) ? current.jobIds : [...current.jobIds, input.job.id]
        ),
        updatedAt: input.job.createdAt,
        version: current.version + 1
      });

      await writeJsonAtomic(this.sessionPath(updatedSession.id), updatedSession);
      await writeJsonAtomic(this.jobPath(input.job.id), input.job);
      if (scopeKey) {
        await writeJsonAtomic(this.idempotencyPath(scopeKey), {
          jobId: input.job.id,
          inputDigest: input.job.inputManifest.inputDigest
        });
      }
      return { session: updatedSession, job: input.job, idempotentReplay: false };
    });
  }

  async createSessionAndJobAtomic(
    input: CreateSessionAndJobAtomicInput
  ): Promise<CreateSessionAndJobAtomicResult> {
    return this.withMutex(async () => {
      const scopeKey = buildIdempotencyScopeKey(
        input.job.scope,
        input.job.kind,
        input.job.idempotencyKey
      );
      if (scopeKey) {
        const record = await readJson<{ jobId: BackgroundJobId; inputDigest: string }>(
          this.idempotencyPath(scopeKey)
        );
        if (record) {
          if (record.inputDigest !== input.job.inputManifest.inputDigest) {
            throw new IdempotencyConflictError(input.job.idempotencyKey ?? '', record.jobId);
          }
          const existingJob = await readJson<BackgroundJob>(this.jobPath(record.jobId));
          if (!existingJob || !existingJob.sessionId) {
            throw new DiscoverySessionNotFoundError(input.session.id);
          }
          const existingSession = await readJson<DiscoverySession>(
            this.sessionPath(existingJob.sessionId)
          );
          if (!existingSession) {
            throw new DiscoverySessionNotFoundError(existingJob.sessionId);
          }
          return {
            session: existingSession,
            job: existingJob,
            idempotentReplay: true
          };
        }
      }

      await writeJsonAtomic(this.sessionPath(input.session.id), input.session);
      await writeJsonAtomic(this.jobPath(input.job.id), input.job);
      if (scopeKey) {
        await writeJsonAtomic(this.idempotencyPath(scopeKey), {
          jobId: input.job.id,
          inputDigest: input.job.inputManifest.inputDigest
        });
      }
      return { session: input.session, job: input.job, idempotentReplay: false };
    });
  }

  async createJobWithIdempotency(job: BackgroundJob): Promise<CreateJobWithIdempotencyResult> {
    return this.withMutex(async () => {
      const scopeKey = buildIdempotencyScopeKey(job.scope, job.kind, job.idempotencyKey);
      if (scopeKey) {
        const record = await readJson<{ jobId: BackgroundJobId; inputDigest: string }>(
          this.idempotencyPath(scopeKey)
        );
        if (record) {
          if (record.inputDigest !== job.inputManifest.inputDigest) {
            throw new IdempotencyConflictError(job.idempotencyKey ?? '', record.jobId);
          }
          const existingJob = await readJson<BackgroundJob>(this.jobPath(record.jobId));
          if (!existingJob) {
            throw new BackgroundJobNotFoundError(record.jobId);
          }
          return { job: existingJob, idempotentReplay: true };
        }
      }

      await writeJsonAtomic(this.jobPath(job.id), job);
      if (scopeKey) {
        await writeJsonAtomic(this.idempotencyPath(scopeKey), {
          jobId: job.id,
          inputDigest: job.inputManifest.inputDigest
        });
      }
      return { job, idempotentReplay: false };
    });
  }

  async getDiscoverySession(
    sessionId: DiscoverySessionId,
    productId: ProductId
  ): Promise<DiscoverySession | undefined> {
    const item = await readJson<DiscoverySession>(this.sessionPath(sessionId));
    if (!item || item.scope.productId !== productId) {
      return undefined;
    }
    return item;
  }

  async listDiscoverySessions(
    productId: ProductId,
    filter?: DiscoverySessionFilter
  ): Promise<readonly DiscoverySession[]> {
    const all = await this.readAllSessions();
    const filtered = all
      .filter((s) => s.scope.productId === productId)
      .filter((s) =>
        filter?.initiativeId
          ? s.scope.kind === 'initiative' && s.scope.initiativeId === filter.initiativeId
          : true
      )
      .filter((s) => (filter?.status ? s.status === filter.status : true))
      .sort(
        (a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.createdAt.localeCompare(a.createdAt)
      );

    const limit = Math.min(Math.max(filter?.limit ?? 100, 1), 200);
    return Object.freeze(filtered.slice(0, limit));
  }

  async getJob(jobId: BackgroundJobId, productId: ProductId): Promise<BackgroundJob | undefined> {
    const item = await readJson<BackgroundJob>(this.jobPath(jobId));
    if (!item || item.scope.productId !== productId) {
      return undefined;
    }
    return item;
  }

  async listJobs(
    productId: ProductId,
    filter?: BackgroundJobFilter
  ): Promise<readonly BackgroundJob[]> {
    const all = await this.readAllJobs();
    const filtered = all
      .filter((j) => j.scope.productId === productId)
      .filter((j) => (filter?.sessionId ? j.sessionId === filter.sessionId : true))
      .filter((j) =>
        filter?.initiativeId
          ? j.scope.kind === 'initiative' && j.scope.initiativeId === filter.initiativeId
          : true
      )
      .filter((j) => (filter?.kind ? j.kind === filter.kind : true))
      .filter((j) => (filter?.status ? j.status === filter.status : true))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const limit = Math.min(Math.max(filter?.limit ?? 100, 1), 200);
    return Object.freeze(filtered.slice(0, limit));
  }

  async listJobAttempts(
    jobId: BackgroundJobId,
    productId: ProductId
  ): Promise<readonly BackgroundJobAttempt[]> {
    const job = await this.getJob(jobId, productId);
    if (!job) {
      return Object.freeze([]);
    }
    const attempts = await this.readAttemptsFile(jobId);
    return Object.freeze(attempts.sort((a, b) => a.attemptNumber - b.attemptNumber));
  }

  async claimNextQueuedJob(input: ClaimNextQueuedJobInput): Promise<BackgroundJob | undefined> {
    return this.withMutex(async () => {
      const all = await this.readAllJobs();
      const eligible = all
        .filter((j) => j.status === 'queued' && !j.cancelRequestedAt)
        .filter((j) => !j.nextEligibleAt || j.nextEligibleAt <= input.now)
        .filter((j) =>
          input.allowedKinds && input.allowedKinds.length > 0
            ? input.allowedKinds.includes(j.kind)
            : true
        )
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

      const current = eligible[0];
      if (!current) {
        return undefined;
      }

      assertValidJobTransition(current.id, current.status, 'running');
      const nextAttemptNumber = current.attemptCount + 1;
      const updatedJob: BackgroundJob = Object.freeze({
        ...omitKeys(current, ['nextEligibleAt']),
        status: 'running',
        attemptCount: nextAttemptNumber,
        currentAttemptId: input.attemptId,
        claimedByWorkerId: input.workerId,
        leaseExpiresAt: input.leaseExpiresAt,
        startedAt: current.startedAt ?? input.now,
        updatedAt: input.now,
        version: current.version + 1
      });

      await writeJsonAtomic(this.jobPath(updatedJob.id), updatedJob);

      const attempts = await this.readAttemptsFile(updatedJob.id);
      attempts.push(
        Object.freeze({
          attemptId: input.attemptId,
          jobId: updatedJob.id,
          attemptNumber: nextAttemptNumber,
          workerId: input.workerId,
          startedAt: input.now,
          outcome: 'active'
        })
      );
      await writeJsonAtomic(this.attemptsPath(updatedJob.id), attempts);
      await this.syncLinkedSession(updatedJob);
      return updatedJob;
    });
  }

  async renewJobLease(input: RenewJobLeaseInput): Promise<BackgroundJob> {
    return this.executeFencedWrite(
      input,
      { requireNotCancelled: true, requireActiveLease: true },
      (current) =>
        Object.freeze({
          ...current,
          leaseExpiresAt: input.leaseExpiresAt,
          updatedAt: input.now,
          version: current.version + 1
        })
    );
  }

  async updateJobProgress(input: UpdateJobProgressInput): Promise<BackgroundJob> {
    return this.executeFencedWrite(
      input,
      { requireNotCancelled: true, requireActiveLease: true },
      (current) =>
        Object.freeze({
          ...current,
          progress: input.progress,
          updatedAt: input.now,
          version: current.version + 1
        })
    );
  }

  async commitJobCheckpoint(input: CommitJobCheckpointInput): Promise<BackgroundJob> {
    return this.executeFencedWrite(
      input,
      { requireNotCancelled: true, requireActiveLease: true },
      (current) =>
        Object.freeze({
          ...current,
          checkpoints: appendOrUpdateCheckpoint(current.checkpoints, input.checkpoint),
          progress: input.progress,
          resultRefs: mergeResultRefs(current.resultRefs, input.resultRefs),
          updatedAt: input.now,
          version: current.version + 1
        }),
      { syncSession: true }
    );
  }

  async transitionJobToWaitingForDecision(
    input: TransitionJobToWaitingInput
  ): Promise<BackgroundJob> {
    return this.transitionJobToWaiting({
      ...input,
      waitingStatus: input.waitingStatus ?? 'waiting-for-decision'
    });
  }

  async transitionJobToWaiting(
    input: TransitionJobToWaitingInput & { readonly waitingStatus: WaitingJobStatus }
  ): Promise<BackgroundJob> {
    return this.executeFencedWrite(
      input,
      { requireNotCancelled: true, requireActiveLease: true },
      (current) => {
        assertValidJobTransition(current.id, current.status, input.waitingStatus);
        return Object.freeze({
          ...omitKeys(current, ['currentAttemptId', 'claimedByWorkerId', 'leaseExpiresAt']),
          status: input.waitingStatus,
          checkpoints: input.checkpoint
            ? appendOrUpdateCheckpoint(current.checkpoints, input.checkpoint)
            : current.checkpoints,
          progress: input.progress,
          resultRefs: mergeResultRefs(current.resultRefs, input.resultRefs),
          waitingReason: input.waitingReason,
          updatedAt: input.now,
          version: current.version + 1
        });
      },
      { syncSession: true, attemptOutcome: input.waitingStatus }
    );
  }

  async completeJobSucceeded(input: CompleteJobSucceededInput): Promise<BackgroundJob> {
    return this.executeFencedWrite(
      input,
      { requireNotCancelled: true, requireActiveLease: true },
      (current) => {
        assertValidJobTransition(current.id, current.status, 'succeeded');
        return Object.freeze({
          ...omitKeys(current, [
            'currentAttemptId',
            'claimedByWorkerId',
            'leaseExpiresAt',
            'waitingReason',
            'failure'
          ]),
          status: 'succeeded',
          checkpoints: input.checkpoint
            ? appendOrUpdateCheckpoint(current.checkpoints, input.checkpoint)
            : current.checkpoints,
          progress: input.progress,
          resultRefs: mergeResultRefs(current.resultRefs, input.resultRefs),
          updatedAt: input.now,
          completedAt: input.now,
          version: current.version + 1
        });
      },
      { syncSession: true, attemptOutcome: 'succeeded' }
    );
  }

  async failOrRetryJob(input: FailOrRetryJobInput): Promise<BackgroundJob> {
    return this.executeFencedWrite(
      input,
      { requireNotCancelled: false, requireActiveLease: false },
      (current) => {
        const shouldRetry =
          Boolean(input.retryAt) &&
          input.failure.retryable &&
          current.attemptCount < current.maxAttempts;
        const targetStatus = shouldRetry ? 'queued' : 'failed';
        assertValidJobTransition(current.id, current.status, targetStatus);

        const rest = omitKeys(current, [
          'currentAttemptId',
          'claimedByWorkerId',
          'leaseExpiresAt',
          'nextEligibleAt'
        ]);

        if (shouldRetry) {
          return Object.freeze({
            ...rest,
            status: 'queued',
            nextEligibleAt: input.retryAt,
            failure: input.failure,
            progress: Object.freeze({
              ...current.progress,
              message: `Retry scheduled (${current.attemptCount}/${current.maxAttempts}): ${input.failure.code}`,
              updatedAt: input.now
            }),
            updatedAt: input.now,
            version: current.version + 1
          });
        }

        return Object.freeze({
          ...rest,
          status: 'failed',
          failure: input.failure,
          progress: Object.freeze({
            ...current.progress,
            message: `Failed (${input.failure.category}): ${input.failure.code}`,
            updatedAt: input.now
          }),
          updatedAt: input.now,
          completedAt: input.now,
          version: current.version + 1
        });
      },
      { syncSession: true, attemptOutcome: 'failed', attemptFailure: input.failure }
    );
  }

  async requestJobCancellation(input: RequestJobCancellationInput): Promise<BackgroundJob> {
    return this.withMutex(async () => {
      const current = await readJson<BackgroundJob>(this.jobPath(input.jobId));
      if (!current || current.scope.productId !== input.productId) {
        throw new BackgroundJobNotFoundError(input.jobId);
      }
      if (!canCancelJob(current.status)) {
        throw new InvalidJobStateTransitionError(current.id, current.status, 'cancelled');
      }

      if (current.status === 'queued' || isWaitingJobStatus(current.status)) {
        const cancelledJob: BackgroundJob = Object.freeze({
          ...omitKeys(current, [
            'currentAttemptId',
            'claimedByWorkerId',
            'leaseExpiresAt',
            'nextEligibleAt'
          ]),
          status: 'cancelled',
          cancelRequestedAt: input.now,
          cancelRequestedBy: input.actorId,
          ...(input.reason ? { cancelReason: input.reason } : {}),
          progress: Object.freeze({
            ...current.progress,
            message: input.reason ? `Cancelled: ${input.reason}` : 'Cancelled',
            updatedAt: input.now
          }),
          updatedAt: input.now,
          completedAt: input.now,
          version: current.version + 1
        });
        await writeJsonAtomic(this.jobPath(cancelledJob.id), cancelledJob);
        await this.syncLinkedSession(cancelledJob);
        return cancelledJob;
      }

      const requestedJob: BackgroundJob = Object.freeze({
        ...current,
        cancelRequestedAt: current.cancelRequestedAt ?? input.now,
        cancelRequestedBy: current.cancelRequestedBy ?? input.actorId,
        ...(input.reason ? { cancelReason: input.reason } : {}),
        updatedAt: input.now,
        version: current.version + 1
      });
      await writeJsonAtomic(this.jobPath(requestedJob.id), requestedJob);
      return requestedJob;
    });
  }

  async finalizeJobCancelled(input: FinalizeJobCancelledInput): Promise<BackgroundJob> {
    return this.executeFencedWrite(
      input,
      { requireNotCancelled: false, requireActiveLease: false },
      (current) => {
        assertValidJobTransition(current.id, current.status, 'cancelled');
        const reason = input.reason ?? current.cancelReason;
        return Object.freeze({
          ...omitKeys(current, [
            'currentAttemptId',
            'claimedByWorkerId',
            'leaseExpiresAt',
            'nextEligibleAt'
          ]),
          status: 'cancelled',
          cancelRequestedAt: current.cancelRequestedAt ?? input.now,
          ...(reason ? { cancelReason: reason } : {}),
          progress: Object.freeze({
            ...current.progress,
            message: reason ? `Cancelled: ${reason}` : 'Cancelled',
            updatedAt: input.now
          }),
          updatedAt: input.now,
          completedAt: input.now,
          version: current.version + 1
        });
      },
      { syncSession: true, attemptOutcome: 'cancelled' }
    );
  }

  async resumeJob(input: ResumeJobInput): Promise<BackgroundJob> {
    return this.withMutex(async () => {
      const current = await readJson<BackgroundJob>(this.jobPath(input.jobId));
      if (!current || current.scope.productId !== input.productId) {
        throw new BackgroundJobNotFoundError(input.jobId);
      }
      const allowSelectiveRequeueFromSucceeded =
        current.status === 'succeeded' && (input.invalidateStageKeys?.length ?? 0) > 0;
      if (!canResumeJob(current.status) && !allowSelectiveRequeueFromSucceeded) {
        throw new InvalidJobStateTransitionError(current.id, current.status, 'queued');
      }
      if (current.status === 'failed' && current.attemptCount >= MAX_JOB_ATTEMPTS_HARD_CAP) {
        throw new JobRetryBudgetExhaustedError(
          current.id,
          current.attemptCount,
          MAX_JOB_ATTEMPTS_HARD_CAP
        );
      }

      const nextMaxAttempts =
        current.status === 'failed' && current.attemptCount >= current.maxAttempts
          ? Math.min(current.maxAttempts + 1, MAX_JOB_ATTEMPTS_HARD_CAP)
          : current.maxAttempts;

      const decisionRefs: readonly JobResultReference[] = input.decisionRef
        ? [{ kind: 'decision-batch', id: input.decisionRef, label: input.rationale.slice(0, 120) }]
        : [];

      const invalidateSet = new Set(input.invalidateStageKeys ?? []);
      const nextCheckpoints =
        invalidateSet.size > 0
          ? Object.freeze(current.checkpoints.filter((c) => !invalidateSet.has(c.stageKey)))
          : current.checkpoints;
      const nextInputManifest = input.updatedInputManifest ?? current.inputManifest;

      const resumedJob: BackgroundJob = Object.freeze({
        ...omitKeys(current, [
          'waitingReason',
          'failure',
          'completedAt',
          'nextEligibleAt',
          'currentAttemptId',
          'claimedByWorkerId',
          'leaseExpiresAt'
        ]),
        status: 'queued',
        inputManifest: nextInputManifest,
        checkpoints: nextCheckpoints,
        maxAttempts: nextMaxAttempts,
        resultRefs: mergeResultRefs(current.resultRefs, decisionRefs),
        progress: Object.freeze({
          ...current.progress,
          completedStages: nextCheckpoints.filter(
            (c) => c.status === 'completed' || c.status === 'skipped'
          ).length,
          message: `Resumed by ${input.actorId}: ${input.rationale.slice(0, 120)}`,
          updatedAt: input.now
        }),
        updatedAt: input.now,
        version: current.version + 1
      });

      await writeJsonAtomic(this.jobPath(resumedJob.id), resumedJob);
      await this.syncLinkedSession(resumedJob);
      return resumedJob;
    });
  }

  async recoverExpiredLeases(input: RecoverExpiredLeasesInput): Promise<readonly BackgroundJob[]> {
    return this.withMutex(async () => {
      const all = await this.readAllJobs();
      const expired = all.filter(
        (j) =>
          j.status === 'running' && j.leaseExpiresAt !== undefined && j.leaseExpiresAt <= input.now
      );

      const recovered: BackgroundJob[] = [];
      for (const current of expired) {
        const priorAttemptId = current.currentAttemptId;
        const rest = omitKeys(current, [
          'currentAttemptId',
          'claimedByWorkerId',
          'leaseExpiresAt',
          'nextEligibleAt'
        ]);

        let nextJob: BackgroundJob;
        let attemptOutcome: BackgroundJobAttempt['outcome'] = 'recovered';
        let attemptFailure: TypedJobFailure | undefined;

        if (current.cancelRequestedAt) {
          attemptOutcome = 'cancelled';
          nextJob = Object.freeze({
            ...rest,
            status: 'cancelled',
            progress: Object.freeze({
              ...current.progress,
              message: 'Cancelled after lease expiration',
              updatedAt: input.now
            }),
            updatedAt: input.now,
            completedAt: input.now,
            version: current.version + 1
          });
        } else if (current.attemptCount < current.maxAttempts) {
          nextJob = Object.freeze({
            ...rest,
            status: 'queued',
            nextEligibleAt: input.now,
            progress: Object.freeze({
              ...current.progress,
              message: input.recoveryReason.slice(0, MAX_JOB_FAILURE_MESSAGE_LENGTH),
              updatedAt: input.now
            }),
            updatedAt: input.now,
            version: current.version + 1
          });
        } else {
          attemptFailure = Object.freeze({
            category: 'stale-ownership',
            code: 'JOB_ATTEMPTS_EXHAUSTED_AFTER_INTERRUPTION',
            message: input.recoveryReason.slice(0, MAX_JOB_FAILURE_MESSAGE_LENGTH),
            retryable: false,
            ...(priorAttemptId ? { attemptId: priorAttemptId } : {}),
            occurredAt: input.now
          });
          attemptOutcome = 'failed';
          nextJob = Object.freeze({
            ...rest,
            status: 'failed',
            failure: attemptFailure,
            progress: Object.freeze({
              ...current.progress,
              message: 'Failed after interrupted attempt exhausted retry budget',
              updatedAt: input.now
            }),
            updatedAt: input.now,
            completedAt: input.now,
            version: current.version + 1
          });
        }

        await writeJsonAtomic(this.jobPath(nextJob.id), nextJob);
        if (priorAttemptId) {
          await this.finalizeAttemptFile(
            nextJob.id,
            priorAttemptId,
            input.now,
            attemptOutcome,
            attemptFailure
          );
        }
        await this.syncLinkedSession(nextJob);
        recovered.push(nextJob);
      }

      return Object.freeze(recovered);
    });
  }

  private async executeFencedWrite(
    base: {
      readonly jobId: BackgroundJobId;
      readonly productId: ProductId;
      readonly attemptId: JobAttemptId;
      readonly workerId: string;
      readonly now: Instant;
    },
    guards: {
      readonly requireNotCancelled: boolean;
      readonly requireActiveLease: boolean;
    },
    transform: (current: BackgroundJob) => BackgroundJob,
    options?: {
      readonly syncSession?: boolean;
      readonly attemptOutcome?: BackgroundJobAttempt['outcome'];
      readonly attemptFailure?: TypedJobFailure;
    }
  ): Promise<BackgroundJob> {
    return this.withMutex(async () => {
      const existing = await readJson<BackgroundJob>(this.jobPath(base.jobId));
      if (!existing || existing.scope.productId !== base.productId) {
        throw new BackgroundJobNotFoundError(base.jobId);
      }
      if (
        guards.requireNotCancelled &&
        (existing.cancelRequestedAt || existing.status === 'cancelled')
      ) {
        throw new JobCancelledError(base.jobId, existing.cancelReason);
      }
      if (
        existing.status !== 'running' ||
        existing.currentAttemptId !== base.attemptId ||
        existing.claimedByWorkerId !== base.workerId ||
        (guards.requireActiveLease &&
          existing.leaseExpiresAt !== undefined &&
          existing.leaseExpiresAt <= base.now)
      ) {
        throw new StaleJobAttemptError(base.jobId, base.attemptId, existing.currentAttemptId);
      }

      const next = transform(existing);
      await writeJsonAtomic(this.jobPath(next.id), next);

      if (options?.attemptOutcome) {
        await this.finalizeAttemptFile(
          next.id,
          base.attemptId,
          base.now,
          options.attemptOutcome,
          options.attemptFailure
        );
      }
      if (options?.syncSession) {
        await this.syncLinkedSession(next);
      }
      return next;
    });
  }

  private async finalizeAttemptFile(
    jobId: string,
    attemptId: JobAttemptId,
    endedAt: Instant,
    outcome: BackgroundJobAttempt['outcome'],
    failure?: TypedJobFailure
  ): Promise<void> {
    const attempts = await this.readAttemptsFile(jobId);
    const idx = attempts.findIndex((a) => a.attemptId === attemptId);
    if (idx === -1) return;
    attempts[idx] = Object.freeze({
      ...attempts[idx],
      endedAt,
      outcome,
      ...(failure ? { failure } : {})
    });
    await writeJsonAtomic(this.attemptsPath(jobId), attempts);
  }
}
