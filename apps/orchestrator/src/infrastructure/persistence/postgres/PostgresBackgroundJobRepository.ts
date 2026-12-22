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
import type { ISqlDatabaseClient } from '../../../application/ports/persistence/ISqlDatabaseClient.js';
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
import { OptimisticConcurrencyConflictError } from '../../../application/use-cases/ReconciliationErrors.js';
import { planningScopeToColumns } from '../scopePersistenceHelpers.js';

interface PayloadRow {
  readonly payload_json: unknown;
}

function parseJsonPayload<T>(raw: unknown): T {
  if (typeof raw === 'string') {
    return JSON.parse(raw) as T;
  }
  return raw as T;
}

function buildIdempotencyScopeKey(
  scope: PlanningScope,
  kind: JobKind,
  idempotencyKey?: string
): string | null {
  if (!idempotencyKey) {
    return null;
  }
  const initiativePart = scope.kind === 'initiative' ? scope.initiativeId : '';
  return `${scope.productId}::${initiativePart}::${kind}::${idempotencyKey}`;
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

function isUniqueViolationError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const err = error as { code?: unknown; cause?: unknown };
  if (err.code === '23505') {
    return true;
  }
  if (
    err.cause &&
    typeof err.cause === 'object' &&
    (err.cause as { code?: unknown }).code === '23505'
  ) {
    return true;
  }
  return false;
}

export class PostgresBackgroundJobRepository implements IBackgroundJobRepository {
  constructor(private readonly db: ISqlDatabaseClient) {}

  private async findReplayByIdempotencyKey(
    client: ISqlDatabaseClient,
    idempotencyScopeKey: string,
    expectedInputDigest: string,
    idempotencyKey: string
  ): Promise<BackgroundJob | undefined> {
    const existingJobRes = await client.query<PayloadRow>(
      `SELECT payload_json FROM background_jobs WHERE idempotency_scope_key = $1`,
      [idempotencyScopeKey]
    );
    if (existingJobRes.rows.length === 0) {
      return undefined;
    }
    const existingJob = parseJsonPayload<BackgroundJob>(existingJobRes.rows[0].payload_json);
    if (existingJob.inputManifest.inputDigest !== expectedInputDigest) {
      throw new IdempotencyConflictError(idempotencyKey, existingJob.id);
    }
    return existingJob;
  }

  private async resolveSessionForReplay(
    client: ISqlDatabaseClient,
    existingJob: BackgroundJob,
    fallbackSessionId: DiscoverySessionId
  ): Promise<CreateSessionAndJobAtomicResult> {
    if (!existingJob.sessionId) {
      throw new DiscoverySessionNotFoundError(fallbackSessionId);
    }
    const existingSessionRes = await client.query<PayloadRow>(
      `SELECT payload_json FROM discovery_sessions WHERE id = $1 AND product_id = $2`,
      [existingJob.sessionId, existingJob.scope.productId]
    );
    if (existingSessionRes.rows.length === 0) {
      throw new DiscoverySessionNotFoundError(existingJob.sessionId);
    }
    return {
      session: parseJsonPayload<DiscoverySession>(existingSessionRes.rows[0].payload_json),
      job: existingJob,
      idempotentReplay: true
    };
  }

  async findJobByIdempotencyKey(
    scope: PlanningScope,
    kind: JobKind,
    idempotencyKey: IdempotencyKey
  ): Promise<BackgroundJob | undefined> {
    const idempotencyScopeKey = buildIdempotencyScopeKey(scope, kind, idempotencyKey);
    if (!idempotencyScopeKey) {
      return undefined;
    }
    const existingJobRes = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM background_jobs WHERE idempotency_scope_key = $1`,
      [idempotencyScopeKey]
    );
    if (existingJobRes.rows.length === 0) {
      return undefined;
    }
    return parseJsonPayload<BackgroundJob>(existingJobRes.rows[0].payload_json);
  }

  async attachJobToSessionAtomic(
    input: AttachJobToSessionAtomicInput
  ): Promise<CreateSessionAndJobAtomicResult> {
    const idempotencyScopeKey = buildIdempotencyScopeKey(
      input.job.scope,
      input.job.kind,
      input.job.idempotencyKey
    );

    try {
      return await this.db.transaction(async (client) => {
        if (idempotencyScopeKey) {
          const existingJob = await this.findReplayByIdempotencyKey(
            client,
            idempotencyScopeKey,
            input.job.inputManifest.inputDigest,
            input.job.idempotencyKey ?? ''
          );
          if (existingJob) {
            return this.resolveSessionForReplay(client, existingJob, input.sessionId);
          }
        }

        const res = await client.query<PayloadRow>(
          `SELECT payload_json FROM discovery_sessions WHERE id = $1 AND product_id = $2 FOR UPDATE`,
          [input.sessionId, input.productId]
        );
        if (res.rows.length === 0) {
          throw new DiscoverySessionNotFoundError(input.sessionId);
        }

        const current = parseJsonPayload<DiscoverySession>(res.rows[0].payload_json);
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
            current.jobIds.includes(input.job.id)
              ? current.jobIds
              : [...current.jobIds, input.job.id]
          ),
          updatedAt: input.job.createdAt,
          version: current.version + 1
        });

        await client.query(
          `UPDATE discovery_sessions
           SET feature_intent_digest = $1,
               context_manifest_id = $2,
               context_manifest_hash = $3,
               status = $4,
               latest_job_id = $5,
               updated_at = $6::timestamptz,
               version = $7,
               payload_json = $8::jsonb
           WHERE id = $9 AND product_id = $10`,
          [
            updatedSession.featureIntentDigest,
            updatedSession.contextManifestId ?? null,
            updatedSession.contextManifestHash ?? null,
            updatedSession.status,
            updatedSession.latestJobId ?? null,
            updatedSession.updatedAt,
            updatedSession.version,
            JSON.stringify(updatedSession),
            updatedSession.id,
            updatedSession.scope.productId
          ]
        );

        await this.insertBackgroundJob(client, input.job, idempotencyScopeKey);

        return {
          session: updatedSession,
          job: input.job,
          idempotentReplay: false
        };
      });
    } catch (error) {
      if (idempotencyScopeKey && isUniqueViolationError(error)) {
        const existingJob = await this.findReplayByIdempotencyKey(
          this.db,
          idempotencyScopeKey,
          input.job.inputManifest.inputDigest,
          input.job.idempotencyKey ?? ''
        );
        if (existingJob) {
          return this.resolveSessionForReplay(this.db, existingJob, input.sessionId);
        }
      }
      throw error;
    }
  }

  async createSessionAndJobAtomic(
    input: CreateSessionAndJobAtomicInput
  ): Promise<CreateSessionAndJobAtomicResult> {
    const idempotencyScopeKey = buildIdempotencyScopeKey(
      input.job.scope,
      input.job.kind,
      input.job.idempotencyKey
    );

    try {
      return await this.db.transaction(async (client) => {
        if (idempotencyScopeKey) {
          const existingJob = await this.findReplayByIdempotencyKey(
            client,
            idempotencyScopeKey,
            input.job.inputManifest.inputDigest,
            input.job.idempotencyKey ?? ''
          );
          if (existingJob) {
            return this.resolveSessionForReplay(client, existingJob, input.session.id);
          }
        }

        await this.insertDiscoverySession(client, input.session);
        await this.insertBackgroundJob(client, input.job, idempotencyScopeKey);

        return {
          session: input.session,
          job: input.job,
          idempotentReplay: false
        };
      });
    } catch (error) {
      if (idempotencyScopeKey && isUniqueViolationError(error)) {
        const existingJob = await this.findReplayByIdempotencyKey(
          this.db,
          idempotencyScopeKey,
          input.job.inputManifest.inputDigest,
          input.job.idempotencyKey ?? ''
        );
        if (existingJob) {
          return this.resolveSessionForReplay(this.db, existingJob, input.session.id);
        }
      }
      throw error;
    }
  }

  async createJobWithIdempotency(job: BackgroundJob): Promise<CreateJobWithIdempotencyResult> {
    const idempotencyScopeKey = buildIdempotencyScopeKey(job.scope, job.kind, job.idempotencyKey);

    try {
      return await this.db.transaction(async (client) => {
        if (idempotencyScopeKey) {
          const existingJob = await this.findReplayByIdempotencyKey(
            client,
            idempotencyScopeKey,
            job.inputManifest.inputDigest,
            job.idempotencyKey ?? ''
          );
          if (existingJob) {
            return {
              job: existingJob,
              idempotentReplay: true
            };
          }
        }

        await this.insertBackgroundJob(client, job, idempotencyScopeKey);
        return { job, idempotentReplay: false };
      });
    } catch (error) {
      if (idempotencyScopeKey && isUniqueViolationError(error)) {
        const existingJob = await this.findReplayByIdempotencyKey(
          this.db,
          idempotencyScopeKey,
          job.inputManifest.inputDigest,
          job.idempotencyKey ?? ''
        );
        if (existingJob) {
          return {
            job: existingJob,
            idempotentReplay: true
          };
        }
      }
      throw error;
    }
  }

  async getDiscoverySession(
    sessionId: DiscoverySessionId,
    productId: ProductId
  ): Promise<DiscoverySession | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM discovery_sessions WHERE id = $1 AND product_id = $2`,
      [sessionId, productId]
    );
    if (res.rows.length === 0) {
      return undefined;
    }
    return parseJsonPayload<DiscoverySession>(res.rows[0].payload_json);
  }

  async listDiscoverySessions(
    productId: ProductId,
    filter?: DiscoverySessionFilter
  ): Promise<readonly DiscoverySession[]> {
    const conditions: string[] = ['product_id = $1'];
    const params: unknown[] = [productId];
    let idx = 2;

    if (filter?.initiativeId) {
      conditions.push(`initiative_id = $${idx++}`);
      params.push(filter.initiativeId);
    }
    if (filter?.status) {
      conditions.push(`status = $${idx++}`);
      params.push(filter.status);
    }

    const limit = Math.min(Math.max(filter?.limit ?? 100, 1), 200);
    params.push(limit);

    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json
       FROM discovery_sessions
       WHERE ${conditions.join(' AND ')}
       ORDER BY updated_at DESC, created_at DESC
       LIMIT $${idx}`,
      params
    );
    return Object.freeze(res.rows.map((r) => parseJsonPayload<DiscoverySession>(r.payload_json)));
  }

  async getJob(jobId: BackgroundJobId, productId: ProductId): Promise<BackgroundJob | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM background_jobs WHERE id = $1 AND product_id = $2`,
      [jobId, productId]
    );
    if (res.rows.length === 0) {
      return undefined;
    }
    return parseJsonPayload<BackgroundJob>(res.rows[0].payload_json);
  }

  async listJobs(
    productId: ProductId,
    filter?: BackgroundJobFilter
  ): Promise<readonly BackgroundJob[]> {
    const conditions: string[] = ['product_id = $1'];
    const params: unknown[] = [productId];
    let idx = 2;

    if (filter?.sessionId) {
      conditions.push(`session_id = $${idx++}`);
      params.push(filter.sessionId);
    }
    if (filter?.initiativeId) {
      conditions.push(`initiative_id = $${idx++}`);
      params.push(filter.initiativeId);
    }
    if (filter?.kind) {
      conditions.push(`kind = $${idx++}`);
      params.push(filter.kind);
    }
    if (filter?.status) {
      conditions.push(`status = $${idx++}`);
      params.push(filter.status);
    }

    const limit = Math.min(Math.max(filter?.limit ?? 100, 1), 200);
    params.push(limit);

    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json
       FROM background_jobs
       WHERE ${conditions.join(' AND ')}
       ORDER BY created_at DESC
       LIMIT $${idx}`,
      params
    );
    return Object.freeze(res.rows.map((r) => parseJsonPayload<BackgroundJob>(r.payload_json)));
  }

  async listJobAttempts(
    jobId: BackgroundJobId,
    productId: ProductId
  ): Promise<readonly BackgroundJobAttempt[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json
       FROM background_job_attempts
       WHERE job_id = $1 AND product_id = $2
       ORDER BY attempt_number ASC`,
      [jobId, productId]
    );
    return Object.freeze(
      res.rows.map((r) => parseJsonPayload<BackgroundJobAttempt>(r.payload_json))
    );
  }

  async claimNextQueuedJob(input: ClaimNextQueuedJobInput): Promise<BackgroundJob | undefined> {
    return this.db.transaction(async (client) => {
      const params: unknown[] = [input.now];
      let kindFilter = '';
      if (input.allowedKinds && input.allowedKinds.length > 0) {
        kindFilter = `AND kind = ANY($2::text[])`;
        params.push(input.allowedKinds);
      }

      const selectRes = await client.query<PayloadRow>(
        `SELECT payload_json
         FROM background_jobs
         WHERE status = 'queued'
           AND cancel_requested_at IS NULL
           AND (next_eligible_at IS NULL OR next_eligible_at <= $1::timestamptz)
           ${kindFilter}
         ORDER BY created_at ASC
         LIMIT 1
         FOR UPDATE SKIP LOCKED`,
        params
      );

      if (selectRes.rows.length === 0) {
        return undefined;
      }

      const current = parseJsonPayload<BackgroundJob>(selectRes.rows[0].payload_json);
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

      const updateRes = await client.query<PayloadRow>(
        `UPDATE background_jobs
         SET status = 'running',
             attempt_count = $1,
             current_attempt_id = $2,
             claimed_by_worker_id = $3,
             lease_expires_at = $4::timestamptz,
             next_eligible_at = NULL,
             started_at = COALESCE(started_at, $5::timestamptz),
             updated_at = $5::timestamptz,
             version = $6,
             payload_json = $7::jsonb
         WHERE id = $8
           AND status = 'queued'
           AND cancel_requested_at IS NULL
           AND version = $9
         RETURNING payload_json`,
        [
          updatedJob.attemptCount,
          input.attemptId,
          input.workerId,
          input.leaseExpiresAt,
          input.now,
          updatedJob.version,
          JSON.stringify(updatedJob),
          current.id,
          current.version
        ]
      );

      if (updateRes.rowCount === 0) {
        return undefined;
      }

      const attempt: BackgroundJobAttempt = Object.freeze({
        attemptId: input.attemptId,
        jobId: current.id,
        attemptNumber: nextAttemptNumber,
        workerId: input.workerId,
        startedAt: input.now,
        outcome: 'active'
      });

      await client.query(
        `INSERT INTO background_job_attempts (
           attempt_id, job_id, product_id, attempt_number, worker_id, started_at, outcome, payload_json
         ) VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7, $8::jsonb)`,
        [
          attempt.attemptId,
          attempt.jobId,
          current.scope.productId,
          attempt.attemptNumber,
          attempt.workerId,
          attempt.startedAt,
          attempt.outcome,
          JSON.stringify(attempt)
        ]
      );

      await this.syncLinkedSession(client, updatedJob);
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
    return this.db.transaction(async (client) => {
      const existingRes = await client.query<PayloadRow>(
        `SELECT payload_json FROM background_jobs WHERE id = $1 AND product_id = $2 FOR UPDATE`,
        [input.jobId, input.productId]
      );
      if (existingRes.rows.length === 0) {
        throw new BackgroundJobNotFoundError(input.jobId);
      }
      const current = parseJsonPayload<BackgroundJob>(existingRes.rows[0].payload_json);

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

        await client.query(
          `UPDATE background_jobs
           SET status = 'cancelled',
               current_attempt_id = NULL,
               claimed_by_worker_id = NULL,
               lease_expires_at = NULL,
               next_eligible_at = NULL,
               cancel_requested_at = $1::timestamptz,
               updated_at = $1::timestamptz,
               completed_at = $1::timestamptz,
               version = $2,
               payload_json = $3::jsonb
           WHERE id = $4 AND product_id = $5`,
          [
            input.now,
            cancelledJob.version,
            JSON.stringify(cancelledJob),
            current.id,
            input.productId
          ]
        );
        await this.syncLinkedSession(client, cancelledJob);
        return cancelledJob;
      }

      // status === 'running': cooperative cancel request
      const requestedJob: BackgroundJob = Object.freeze({
        ...current,
        cancelRequestedAt: current.cancelRequestedAt ?? input.now,
        cancelRequestedBy: current.cancelRequestedBy ?? input.actorId,
        ...(input.reason ? { cancelReason: input.reason } : {}),
        updatedAt: input.now,
        version: current.version + 1
      });

      await client.query(
        `UPDATE background_jobs
         SET cancel_requested_at = COALESCE(cancel_requested_at, $1::timestamptz),
             updated_at = $1::timestamptz,
             version = $2,
             payload_json = $3::jsonb
         WHERE id = $4 AND product_id = $5`,
        [input.now, requestedJob.version, JSON.stringify(requestedJob), current.id, input.productId]
      );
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
    return this.db.transaction(async (client) => {
      const existingRes = await client.query<PayloadRow>(
        `SELECT payload_json FROM background_jobs WHERE id = $1 AND product_id = $2 FOR UPDATE`,
        [input.jobId, input.productId]
      );
      if (existingRes.rows.length === 0) {
        throw new BackgroundJobNotFoundError(input.jobId);
      }
      const current = parseJsonPayload<BackgroundJob>(existingRes.rows[0].payload_json);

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
        ? [
            {
              kind: 'decision-batch',
              id: input.decisionRef,
              label: input.rationale.slice(0, 120)
            }
          ]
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

      await client.query(
        `UPDATE background_jobs
         SET status = 'queued',
             input_digest = $1,
             max_attempts = $2,
             current_attempt_id = NULL,
             claimed_by_worker_id = NULL,
             lease_expires_at = NULL,
             next_eligible_at = NULL,
             completed_at = NULL,
             updated_at = $3::timestamptz,
             version = $4,
             payload_json = $5::jsonb
         WHERE id = $6 AND product_id = $7`,
        [
          resumedJob.inputManifest.inputDigest,
          resumedJob.maxAttempts,
          input.now,
          resumedJob.version,
          JSON.stringify(resumedJob),
          current.id,
          input.productId
        ]
      );

      await this.syncLinkedSession(client, resumedJob);
      return resumedJob;
    });
  }

  async recoverExpiredLeases(input: RecoverExpiredLeasesInput): Promise<readonly BackgroundJob[]> {
    return this.db.transaction(async (client) => {
      const expiredRes = await client.query<PayloadRow>(
        `SELECT payload_json
         FROM background_jobs
         WHERE status = 'running'
           AND lease_expires_at IS NOT NULL
           AND lease_expires_at <= $1::timestamptz
         FOR UPDATE SKIP LOCKED`,
        [input.now]
      );

      const recovered: BackgroundJob[] = [];
      for (const current of expiredRes.rows.map((r) =>
        parseJsonPayload<BackgroundJob>(r.payload_json)
      )) {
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

        await client.query(
          `UPDATE background_jobs
           SET status = $1,
               current_attempt_id = NULL,
               claimed_by_worker_id = NULL,
               lease_expires_at = NULL,
               next_eligible_at = $2::timestamptz,
               updated_at = $3::timestamptz,
               completed_at = $4::timestamptz,
               version = $5,
               payload_json = $6::jsonb
           WHERE id = $7`,
          [
            nextJob.status,
            nextJob.nextEligibleAt ?? null,
            input.now,
            nextJob.completedAt ?? null,
            nextJob.version,
            JSON.stringify(nextJob),
            current.id
          ]
        );

        if (priorAttemptId) {
          await this.finalizeAttemptRecord(
            client,
            priorAttemptId,
            input.now,
            attemptOutcome,
            attemptFailure
          );
        }

        await this.syncLinkedSession(client, nextJob);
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
    return this.db.transaction(async (client) => {
      const selectConditions = [
        `id = $1`,
        `product_id = $2`,
        `status = 'running'`,
        `current_attempt_id = $3`,
        `claimed_by_worker_id = $4`
      ];
      const params: unknown[] = [base.jobId, base.productId, base.attemptId, base.workerId];
      let idx = 5;

      if (guards.requireActiveLease) {
        selectConditions.push(`lease_expires_at > $${idx++}::timestamptz`);
        params.push(base.now);
      }
      if (guards.requireNotCancelled) {
        selectConditions.push(`cancel_requested_at IS NULL`);
      }

      const selectRes = await client.query<PayloadRow>(
        `SELECT payload_json
         FROM background_jobs
         WHERE ${selectConditions.join(' AND ')}
         FOR UPDATE`,
        params
      );

      if (selectRes.rows.length === 0) {
        const inspectRes = await client.query<PayloadRow>(
          `SELECT payload_json FROM background_jobs WHERE id = $1 AND product_id = $2`,
          [base.jobId, base.productId]
        );
        if (inspectRes.rows.length === 0) {
          throw new BackgroundJobNotFoundError(base.jobId);
        }
        const existing = parseJsonPayload<BackgroundJob>(inspectRes.rows[0].payload_json);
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
        throw new OptimisticConcurrencyConflictError(
          `Concurrent modification detected on job '${base.jobId}'`
        );
      }

      const current = parseJsonPayload<BackgroundJob>(selectRes.rows[0].payload_json);
      const next = transform(current);

      await client.query(
        `UPDATE background_jobs
         SET status = $1,
             current_attempt_id = $2,
             claimed_by_worker_id = $3,
             lease_expires_at = $4::timestamptz,
             next_eligible_at = $5::timestamptz,
             cancel_requested_at = $6::timestamptz,
             updated_at = $7::timestamptz,
             completed_at = $8::timestamptz,
             version = $9,
             payload_json = $10::jsonb
         WHERE id = $11 AND product_id = $12 AND version = $13`,
        [
          next.status,
          next.currentAttemptId ?? null,
          next.claimedByWorkerId ?? null,
          next.leaseExpiresAt ?? null,
          next.nextEligibleAt ?? null,
          next.cancelRequestedAt ?? null,
          next.updatedAt,
          next.completedAt ?? null,
          next.version,
          JSON.stringify(next),
          next.id,
          base.productId,
          current.version
        ]
      );

      if (options?.attemptOutcome) {
        await this.finalizeAttemptRecord(
          client,
          base.attemptId,
          base.now,
          options.attemptOutcome,
          options.attemptFailure
        );
      }

      if (options?.syncSession) {
        await this.syncLinkedSession(client, next);
      }

      return next;
    });
  }

  private async finalizeAttemptRecord(
    client: ISqlDatabaseClient,
    attemptId: JobAttemptId,
    endedAt: Instant,
    outcome: BackgroundJobAttempt['outcome'],
    failure?: TypedJobFailure
  ): Promise<void> {
    const res = await client.query<PayloadRow>(
      `SELECT payload_json FROM background_job_attempts WHERE attempt_id = $1`,
      [attemptId]
    );
    if (res.rows.length === 0) {
      return;
    }
    const existing = parseJsonPayload<BackgroundJobAttempt>(res.rows[0].payload_json);
    const updated: BackgroundJobAttempt = Object.freeze({
      ...existing,
      endedAt,
      outcome,
      ...(failure ? { failure } : {})
    });
    await client.query(
      `UPDATE background_job_attempts
       SET ended_at = $1::timestamptz, outcome = $2, payload_json = $3::jsonb
       WHERE attempt_id = $4`,
      [endedAt, outcome, JSON.stringify(updated), attemptId]
    );
  }

  private async syncLinkedSession(client: ISqlDatabaseClient, job: BackgroundJob): Promise<void> {
    if (!job.sessionId) {
      return;
    }
    const res = await client.query<PayloadRow>(
      `SELECT payload_json FROM discovery_sessions WHERE id = $1 AND product_id = $2 FOR UPDATE`,
      [job.sessionId, job.scope.productId]
    );
    if (res.rows.length === 0) {
      return;
    }
    const current = parseJsonPayload<DiscoverySession>(res.rows[0].payload_json);
    const synced = syncDiscoverySessionWithJob(current, job);
    if (synced === current) {
      return;
    }
    await client.query(
      `UPDATE discovery_sessions
       SET feature_intent_digest = $1,
           context_manifest_id = $2,
           context_manifest_hash = $3,
           status = $4,
           latest_job_id = $5,
           updated_at = $6::timestamptz,
           version = $7,
           payload_json = $8::jsonb
       WHERE id = $9 AND product_id = $10`,
      [
        synced.featureIntentDigest,
        synced.contextManifestId ?? null,
        synced.contextManifestHash ?? null,
        synced.status,
        synced.latestJobId ?? null,
        synced.updatedAt,
        synced.version,
        JSON.stringify(synced),
        synced.id,
        synced.scope.productId
      ]
    );
  }

  private async insertDiscoverySession(
    client: ISqlDatabaseClient,
    session: DiscoverySession
  ): Promise<void> {
    const scopeCols = planningScopeToColumns(session.scope);
    await client.query(
      `INSERT INTO discovery_sessions (
         id, product_id, initiative_id, scope_kind, title, feature_intent_digest,
         context_manifest_id, context_manifest_hash, status, latest_job_id,
         created_by, created_at, updated_at, version, payload_json
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::timestamptz, $13::timestamptz, $14, $15::jsonb)`,
      [
        session.id,
        scopeCols.productId,
        scopeCols.initiativeId,
        scopeCols.scopeKind,
        session.title,
        session.featureIntentDigest,
        session.contextManifestId ?? null,
        session.contextManifestHash ?? null,
        session.status,
        session.latestJobId ?? null,
        session.createdBy,
        session.createdAt,
        session.updatedAt,
        session.version,
        JSON.stringify(session)
      ]
    );
  }

  private async insertBackgroundJob(
    client: ISqlDatabaseClient,
    job: BackgroundJob,
    idempotencyScopeKey: string | null
  ): Promise<void> {
    const scopeCols = planningScopeToColumns(job.scope);
    await client.query(
      `INSERT INTO background_jobs (
         id, product_id, initiative_id, scope_kind, session_id, kind, status,
         idempotency_key, idempotency_scope_key, input_digest, attempt_count, max_attempts,
         current_attempt_id, claimed_by_worker_id, lease_expires_at, next_eligible_at,
         cancel_requested_at, created_by, created_at, updated_at, started_at, completed_at,
         version, payload_json
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7,
         $8, $9, $10, $11, $12,
         $13, $14, $15::timestamptz, $16::timestamptz,
         $17::timestamptz, $18, $19::timestamptz, $20::timestamptz, $21::timestamptz, $22::timestamptz,
         $23, $24::jsonb
       )`,
      [
        job.id,
        scopeCols.productId,
        scopeCols.initiativeId,
        scopeCols.scopeKind,
        job.sessionId ?? null,
        job.kind,
        job.status,
        job.idempotencyKey ?? null,
        idempotencyScopeKey,
        job.inputManifest.inputDigest,
        job.attemptCount,
        job.maxAttempts,
        job.currentAttemptId ?? null,
        job.claimedByWorkerId ?? null,
        job.leaseExpiresAt ?? null,
        job.nextEligibleAt ?? null,
        job.cancelRequestedAt ?? null,
        job.createdBy,
        job.createdAt,
        job.updatedAt,
        job.startedAt ?? null,
        job.completedAt ?? null,
        job.version,
        JSON.stringify(job)
      ]
    );
  }
}
