import {
  applySelectiveInvalidationToCandidate,
  ActiveEpicCompilationJobExistsError,
  canResumeJob,
  computeCandidateDigest,
  createEpicCompilationInputManifest,
  createEpicCompilationStageOutputId,
  EpicArchitectureFoundationApprovalBlockedError,
  EpicArchitectureFoundationNotFoundError,
  EpicBehavioralSpecApprovalBlockedError,
  EpicBehavioralSpecNotFoundError,
  EpicCompilationCandidateNotFoundError,
  EpicSharedSolutionDesignApprovalBlockedError,
  EpicSharedSolutionDesignNotFoundError,
  EpicVisualIntentContractApprovalBlockedError,
  EpicVisualIntentContractNotFoundError,
  EpicConditionalArtifactPlanApprovalBlockedError,
  EpicConditionalArtifactPlanNotFoundError,
  EpicStorySetApprovalBlockedError,
  EpicStorySetNotFoundError,
  EpicStorySetValidationError,
  EpicIndependentReviewNotFoundError,
  EpicCandidateApprovalConflictError,
  EpicCandidateApprovalNotFoundError,
  IdempotencyConflictError,
  InvalidJobStateTransitionError,
  isActiveEpicCompilationLifecycleStatus,
  JobRetryBudgetExhaustedError,
  MAX_JOB_ATTEMPTS_HARD_CAP,
  resolveCompiledLifecycleStatus,
  StaleJobAttemptError,
  type BackgroundJob,
  type BackgroundJobId,
  type ConfirmedDesignObservation,
  type EpicArchitectureFoundationRevision,
  type EpicArchitectureFoundationRevisionId,
  type EpicBehavioralSpecRevision,
  type EpicBehavioralSpecRevisionId,
  type EpicCompilationCandidate,
  type EpicCompilationCandidateId,
  type EpicCompilationLifecycleStatus,
  type EpicCompilationReadinessReport,
  type EpicCompilationStageKey,
  type EpicCompilationStageOutputRecord,
  type EpicExportRun,
  type EpicExportRunId,
  type SdlcBatchManifestId,
  type SdlcBatchManifestRecord,
  type EpicDesignBriefRevision,
  type EpicDesignBriefRevisionId,
  type EpicSharedSolutionDesignRevision,
  type EpicSharedSolutionDesignRevisionId,
  type EpicVisualIntentContractRevision,
  type EpicVisualIntentContractRevisionId,
  type EpicConditionalArtifactPlanRevision,
  type EpicConditionalArtifactPlanRevisionId,
  type EpicStorySetRevision,
  type EpicStorySetRevisionId,
  type EpicIndependentReview,
  type EpicIndependentReviewId,
  type EpicAcceptanceContractRevision,
  type EpicAcceptanceContractRevisionId,
  type EpicCandidateApprovalRecord,
  type ApprovedSourceDisclosureExcerpt,
  type EpicHandoffPackageId,
  type EpicHandoffPackageRecord,
  type ExternalDesignAssetLocator,
  type GreenfieldSeedEvidence,
  type InitiativeId,
  type Instant,
  type JobAttemptId,
  type JobResultReference,
  type ProductId,
  type RegisteredRepositoryId,
  type RequirementsBaselineId,
  type VisualInspectionRecord,
  type VisualInspectionRecordId,
  type VisualTransmissionConsent,
  type VisualTransmissionConsentId
} from '@solutions-studio/domain';
import {
  BackgroundJobNotFoundError,
  type IBackgroundJobRepository
} from '../../../application/ports/persistence/IBackgroundJobRepository.js';
import type {
  ApplyEpicRefreshAndInvalidationAtomicInput,
  ApplyEpicRefreshAndInvalidationAtomicResult,
  CommitEpicStageOutputFencedInput,
  CompleteEpicCandidateFencedInput,
  CreateEpicCompilationCandidateAndJobInput,
  CreateEpicCompilationCandidateAndJobResult,
  FailEpicCandidateFencedInput,
  IEpicCompilationRepository,
  TransitionEpicCandidateWaitingFencedInput
} from '../../../application/ports/persistence/IEpicCompilationRepository.js';
import type { ISqlDatabaseClient } from '../../../application/ports/persistence/ISqlDatabaseClient.js';

interface PayloadRow {
  readonly payload_json: unknown;
}

function parsePayload<T>(raw: unknown): T {
  if (typeof raw === 'string') {
    return JSON.parse(raw) as T;
  }
  return raw as T;
}

function buildIdempotencyScopeKey(
  productId: ProductId,
  initiativeId: InitiativeId,
  idempotencyKey: string
): string {
  return `initiative:${productId}:${initiativeId}:epic-compilation:${idempotencyKey}`;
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

function omitJobKeys<T extends object, K extends keyof T>(obj: T, keys: readonly K[]): Omit<T, K> {
  const copy = { ...obj };
  for (const key of keys) {
    delete copy[key];
  }
  return copy;
}

function mergeJobResultRefs(
  existing: readonly JobResultReference[],
  added: readonly JobResultReference[]
): readonly JobResultReference[] {
  if (added.length === 0) {
    return existing;
  }
  const seen = new Set(existing.map((r) => `${r.kind}:${r.id}`));
  const merged = [...existing];
  for (const ref of added) {
    const key = `${ref.kind}:${ref.id}`;
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(ref);
    }
  }
  return Object.freeze(merged);
}

export class PostgresEpicCompilationRepository implements IEpicCompilationRepository {
  constructor(
    private readonly db: ISqlDatabaseClient,
    private readonly jobRepo: IBackgroundJobRepository
  ) {}

  async createCandidateAndJobAtomic(
    input: CreateEpicCompilationCandidateAndJobInput
  ): Promise<CreateEpicCompilationCandidateAndJobResult> {
    const { candidate, job } = input;
    const scopeKey = job.idempotencyKey
      ? buildIdempotencyScopeKey(candidate.productId, candidate.initiativeId, job.idempotencyKey)
      : undefined;

    const findIdempotentReplay = async (
      client: ISqlDatabaseClient
    ): Promise<CreateEpicCompilationCandidateAndJobResult | undefined> => {
      if (!scopeKey || !job.idempotencyKey) {
        return undefined;
      }
      const existingJobRes = await client.query<PayloadRow>(
        `SELECT payload_json FROM background_jobs WHERE idempotency_scope_key = $1`,
        [scopeKey]
      );
      if (existingJobRes.rows.length === 0) {
        return undefined;
      }
      const existingJob = parsePayload<BackgroundJob>(existingJobRes.rows[0].payload_json);
      if (existingJob.inputManifest.inputDigest !== job.inputManifest.inputDigest) {
        throw new IdempotencyConflictError(job.idempotencyKey, existingJob.id);
      }
      const existingCandRes = await client.query<PayloadRow>(
        `SELECT payload_json FROM epic_compilation_candidates WHERE job_id = $1 AND product_id = $2`,
        [existingJob.id, candidate.productId]
      );
      if (existingCandRes.rows.length > 0) {
        const existingCand = parsePayload<EpicCompilationCandidate>(
          existingCandRes.rows[0].payload_json
        );
        return { candidate: existingCand, job: existingJob, reusedExisting: true };
      }
      return undefined;
    };

    const assertNoActiveCandidate = async (client: ISqlDatabaseClient): Promise<void> => {
      const activeRes = await client.query<PayloadRow>(
        `SELECT payload_json FROM epic_compilation_candidates
         WHERE product_id = $1
           AND initiative_id = $2
           AND lifecycle_status IN (
             'queued',
             'running',
             'waiting-for-decision',
             'waiting-for-design',
             'waiting-for-bootstrap-evidence'
           )
         LIMIT 1`,
        [candidate.productId, candidate.initiativeId]
      );
      if (activeRes.rows.length > 0) {
        const active = parsePayload<EpicCompilationCandidate>(activeRes.rows[0].payload_json);
        throw new ActiveEpicCompilationJobExistsError(
          candidate.productId,
          candidate.initiativeId,
          active.id,
          active.jobId
        );
      }
    };

    try {
      return await this.db.transaction(async (client) => {
        const replay = await findIdempotentReplay(client);
        if (replay) {
          return replay;
        }

        await assertNoActiveCandidate(client);

        await client.query(
          `INSERT INTO background_jobs (
             id, product_id, initiative_id, scope_kind, session_id, kind, status,
             idempotency_key, idempotency_scope_key, input_digest, attempt_count, max_attempts,
             created_by, created_at, updated_at, version, payload_json
           ) VALUES (
             $1, $2, $3, 'initiative', $4, $5, $6,
             $7, $8, $9, $10, $11,
             $12, $13::timestamptz, $14::timestamptz, $15, $16::jsonb
           )`,
          [
            job.id,
            candidate.productId,
            candidate.initiativeId,
            job.sessionId ?? null,
            job.kind,
            job.status,
            job.idempotencyKey ?? null,
            scopeKey ?? null,
            job.inputManifest.inputDigest,
            job.attemptCount,
            job.maxAttempts,
            job.createdBy,
            job.createdAt,
            job.updatedAt,
            job.version,
            JSON.stringify(job)
          ]
        );

        await client.query(
          `INSERT INTO epic_compilation_candidates (
             id, product_id, initiative_id, candidate_version, supersedes_candidate_id,
             job_id, origin_kind, selection_id, target_mode, target_status,
             lifecycle_status, approval_status, input_digest, candidate_digest,
             active_attempt_id, created_by, created_at, updated_at, version, payload_json
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8, $9, $10,
             $11, $12, $13, $14,
             $15, $16, $17::timestamptz, $18::timestamptz, $19, $20::jsonb
           )`,
          [
            candidate.id,
            candidate.productId,
            candidate.initiativeId,
            candidate.candidateVersion,
            candidate.supersedesCandidateId ?? null,
            candidate.jobId,
            candidate.originKind,
            candidate.selectionId ?? null,
            candidate.inputManifest.target.mode,
            candidate.inputManifest.target.targetStatus,
            candidate.lifecycleStatus,
            candidate.approvalStatus,
            candidate.inputManifest.inputDigest,
            candidate.candidateDigest ?? null,
            candidate.activeAttemptId ?? null,
            candidate.createdBy,
            candidate.createdAt,
            candidate.updatedAt,
            candidate.version,
            JSON.stringify(candidate)
          ]
        );

        return { candidate, job, reusedExisting: false };
      });
    } catch (error) {
      if (isUniqueViolationError(error)) {
        const replay = await findIdempotentReplay(this.db);
        if (replay) {
          return replay;
        }
        await assertNoActiveCandidate(this.db);
      }
      throw error;
    }
  }

  async getCandidate(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicCompilationCandidate | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_compilation_candidates WHERE id = $1 AND product_id = $2`,
      [candidateId, productId]
    );
    return res.rows.length > 0
      ? parsePayload<EpicCompilationCandidate>(res.rows[0].payload_json)
      : undefined;
  }

  async getCandidateByJobId(
    jobId: BackgroundJobId,
    productId: ProductId
  ): Promise<EpicCompilationCandidate | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_compilation_candidates WHERE job_id = $1 AND product_id = $2`,
      [jobId, productId]
    );
    return res.rows.length > 0
      ? parsePayload<EpicCompilationCandidate>(res.rows[0].payload_json)
      : undefined;
  }

  async listCandidates(
    productId: ProductId,
    initiativeId: InitiativeId
  ): Promise<readonly EpicCompilationCandidate[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_compilation_candidates
       WHERE product_id = $1 AND initiative_id = $2
       ORDER BY candidate_version DESC`,
      [productId, initiativeId]
    );
    return res.rows.map((r) => parsePayload<EpicCompilationCandidate>(r.payload_json));
  }

  async getNextCandidateVersion(productId: ProductId, initiativeId: InitiativeId): Promise<number> {
    const res = await this.db.query<{ readonly max_ver: number | null }>(
      `SELECT MAX(candidate_version) AS max_ver
       FROM epic_compilation_candidates
       WHERE product_id = $1 AND initiative_id = $2`,
      [productId, initiativeId]
    );
    return (Number(res.rows[0]?.max_ver ?? 0) || 0) + 1;
  }

  async listStageOutputs(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicCompilationStageOutputRecord[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_compilation_stage_outputs
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY stage_order ASC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<EpicCompilationStageOutputRecord>(r.payload_json));
  }

  async findCommittedStageOutput(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    stageKey: EpicCompilationStageKey,
    stageInputDigest: string
  ): Promise<EpicCompilationStageOutputRecord | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_compilation_stage_outputs
       WHERE candidate_id = $1 AND product_id = $2 AND stage_key = $3 AND stage_input_digest = $4`,
      [candidateId, productId, stageKey, stageInputDigest]
    );
    return res.rows.length > 0
      ? parsePayload<EpicCompilationStageOutputRecord>(res.rows[0].payload_json)
      : undefined;
  }

  private async assertAttemptFenced(
    client: ISqlDatabaseClient,
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    attemptId: JobAttemptId
  ): Promise<EpicCompilationCandidate> {
    const candRes = await client.query<PayloadRow>(
      `SELECT payload_json FROM epic_compilation_candidates
       WHERE id = $1 AND product_id = $2
       FOR UPDATE`,
      [candidateId, productId]
    );
    if (candRes.rows.length === 0) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }
    const candidate = parsePayload<EpicCompilationCandidate>(candRes.rows[0].payload_json);

    const jobRes = await client.query<PayloadRow>(
      `SELECT payload_json FROM background_jobs WHERE id = $1 AND product_id = $2`,
      [candidate.jobId, productId]
    );
    if (jobRes.rows.length === 0) {
      throw new BackgroundJobNotFoundError(candidate.jobId);
    }
    const job = parsePayload<BackgroundJob>(jobRes.rows[0].payload_json);
    if (job.status !== 'running' || job.currentAttemptId !== attemptId) {
      throw new StaleJobAttemptError(job.id, attemptId, job.currentAttemptId);
    }
    return candidate;
  }

  private async updateCandidateRow(
    client: ISqlDatabaseClient,
    next: EpicCompilationCandidate
  ): Promise<EpicCompilationCandidate> {
    await client.query(
      `UPDATE epic_compilation_candidates
       SET target_mode = $1,
           target_status = $2,
           lifecycle_status = $3,
           approval_status = $4,
           input_digest = $5,
           candidate_digest = $6,
           active_attempt_id = $7,
           updated_at = $8::timestamptz,
           version = $9,
           payload_json = $10::jsonb
       WHERE id = $11 AND product_id = $12`,
      [
        next.inputManifest.target.mode,
        next.inputManifest.target.targetStatus,
        next.lifecycleStatus,
        next.approvalStatus,
        next.inputManifest.inputDigest,
        next.candidateDigest ?? null,
        next.activeAttemptId ?? null,
        next.updatedAt,
        next.version,
        JSON.stringify(next),
        next.id,
        next.productId
      ]
    );
    return next;
  }

  async markStageRunningFenced(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly attemptId: JobAttemptId;
    readonly stageKey: EpicCompilationStageKey;
    readonly now: Instant;
  }): Promise<EpicCompilationCandidate> {
    return this.db.transaction(async (client) => {
      const candidate = await this.assertAttemptFenced(
        client,
        input.candidateId,
        input.productId,
        input.attemptId
      );
      const nextStages = candidate.stages.map((s) =>
        s.stageKey === input.stageKey
          ? Object.freeze({
              ...s,
              status: 'running' as const,
              attemptId: input.attemptId,
              updatedAt: input.now
            })
          : s
      );
      const next: EpicCompilationCandidate = Object.freeze({
        ...candidate,
        lifecycleStatus: 'running',
        activeAttemptId: input.attemptId,
        stages: Object.freeze(nextStages),
        updatedAt: input.now,
        version: candidate.version + 1
      });
      return this.updateCandidateRow(client, next);
    });
  }

  async commitStageOutputFenced(
    input: CommitEpicStageOutputFencedInput
  ): Promise<EpicCompilationCandidate> {
    return this.db.transaction(async (client) => {
      const candidate = await this.assertAttemptFenced(
        client,
        input.candidateId,
        input.productId,
        input.attemptId
      );

      const outputRecord: EpicCompilationStageOutputRecord = Object.freeze({
        id: createEpicCompilationStageOutputId(input.stageOutputId),
        candidateId: input.candidateId,
        productId: input.productId,
        initiativeId: input.initiativeId,
        stageKey: input.stageKey,
        stageOrder: input.stageOrder,
        stageInputDigest: input.stageInputDigest,
        outputDigest: input.outputDigest,
        status: input.status,
        attemptId: input.attemptId,
        resultRefs: input.resultRefs,
        summary: input.summary,
        committedAt: input.now
      });

      await client.query(
        `INSERT INTO epic_compilation_stage_outputs (
           id, candidate_id, product_id, initiative_id, stage_key, stage_order,
           stage_input_digest, output_digest, status, attempt_id, committed_at, payload_json
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10, $11::timestamptz, $12::jsonb
         )
         ON CONFLICT (candidate_id, stage_key, stage_input_digest)
         DO UPDATE SET
           output_digest = EXCLUDED.output_digest,
           status = EXCLUDED.status,
           attempt_id = EXCLUDED.attempt_id,
           committed_at = EXCLUDED.committed_at,
           payload_json = EXCLUDED.payload_json`,
        [
          outputRecord.id,
          outputRecord.candidateId,
          outputRecord.productId,
          outputRecord.initiativeId,
          outputRecord.stageKey,
          outputRecord.stageOrder,
          outputRecord.stageInputDigest,
          outputRecord.outputDigest,
          outputRecord.status,
          outputRecord.attemptId,
          outputRecord.committedAt,
          JSON.stringify(outputRecord)
        ]
      );

      const nextStages = candidate.stages.map((s) => {
        if (s.stageKey !== input.stageKey) return s;
        const rest = { ...s };
        delete (rest as { invalidationReason?: string }).invalidationReason;
        return Object.freeze({
          ...rest,
          status: input.status,
          stageInputDigest: input.stageInputDigest,
          outputDigest: input.outputDigest,
          attemptId: input.attemptId,
          resultRefs: input.resultRefs,
          summary: input.summary,
          updatedAt: input.now
        });
      });

      const next: EpicCompilationCandidate = Object.freeze({
        ...candidate,
        stages: Object.freeze(nextStages),
        updatedAt: input.now,
        version: candidate.version + 1
      });
      return this.updateCandidateRow(client, next);
    });
  }

  async transitionCandidateWaitingFenced(
    input: TransitionEpicCandidateWaitingFencedInput
  ): Promise<EpicCompilationCandidate> {
    return this.db.transaction(async (client) => {
      const candidate = await this.assertAttemptFenced(
        client,
        input.candidateId,
        input.productId,
        input.attemptId
      );
      const rest = { ...candidate };
      delete (rest as { activeAttemptId?: JobAttemptId }).activeAttemptId;
      const next: EpicCompilationCandidate = Object.freeze({
        ...rest,
        lifecycleStatus: input.lifecycleStatus,
        readiness: input.readiness,
        updatedAt: input.now,
        version: candidate.version + 1
      });
      return this.updateCandidateRow(client, next);
    });
  }

  async completeCandidateFenced(
    input: CompleteEpicCandidateFencedInput
  ): Promise<EpicCompilationCandidate> {
    return this.db.transaction(async (client) => {
      const candidate = await this.assertAttemptFenced(
        client,
        input.candidateId,
        input.productId,
        input.attemptId
      );
      const rest = { ...candidate };
      delete (rest as { activeAttemptId?: JobAttemptId }).activeAttemptId;
      const next: EpicCompilationCandidate = Object.freeze({
        ...rest,
        lifecycleStatus: input.lifecycleStatus,
        readiness: input.readiness,
        candidateDigest: input.candidateDigest,
        updatedAt: input.now,
        version: candidate.version + 1
      });
      return this.updateCandidateRow(client, next);
    });
  }

  async failCandidateFenced(
    input: FailEpicCandidateFencedInput
  ): Promise<EpicCompilationCandidate> {
    return this.db.transaction(async (client) => {
      const candidate = await this.assertAttemptFenced(
        client,
        input.candidateId,
        input.productId,
        input.attemptId
      );
      const rest = { ...candidate };
      delete (rest as { activeAttemptId?: JobAttemptId }).activeAttemptId;
      const next: EpicCompilationCandidate = Object.freeze({
        ...rest,
        lifecycleStatus: 'failed',
        readiness: input.readiness,
        updatedAt: input.now,
        version: candidate.version + 1
      });
      return this.updateCandidateRow(client, next);
    });
  }

  async applyRefreshAndSelectiveInvalidationAtomic(
    input: ApplyEpicRefreshAndInvalidationAtomicInput
  ): Promise<ApplyEpicRefreshAndInvalidationAtomicResult> {
    return this.db.transaction(async (client) => {
      const candRes = await client.query<PayloadRow>(
        `SELECT payload_json FROM epic_compilation_candidates
         WHERE id = $1 AND product_id = $2
         FOR UPDATE`,
        [input.candidateId, input.productId]
      );
      if (candRes.rows.length === 0) {
        throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
      }
      const candidate = parsePayload<EpicCompilationCandidate>(candRes.rows[0].payload_json);

      const jobRes = await client.query<PayloadRow>(
        `SELECT payload_json FROM background_jobs
         WHERE id = $1 AND product_id = $2
         FOR UPDATE`,
        [candidate.jobId, input.productId]
      );
      if (jobRes.rows.length === 0) {
        throw new BackgroundJobNotFoundError(candidate.jobId);
      }
      const currentJob = parsePayload<BackgroundJob>(jobRes.rows[0].payload_json);

      const invalidateSet = new Set<string>(input.invalidatedStages);
      const allowSelectiveRequeueFromSucceeded =
        currentJob.status === 'succeeded' && invalidateSet.size > 0;

      let nextJob = currentJob;
      if (currentJob.status === 'succeeded' && invalidateSet.size === 0) {
        // Nothing invalidated on an already-succeeded job; keep job as succeeded.
      } else {
        if (!canResumeJob(currentJob.status) && !allowSelectiveRequeueFromSucceeded) {
          throw new InvalidJobStateTransitionError(currentJob.id, currentJob.status, 'queued');
        }
        if (
          currentJob.status === 'failed' &&
          currentJob.attemptCount >= MAX_JOB_ATTEMPTS_HARD_CAP
        ) {
          throw new JobRetryBudgetExhaustedError(
            currentJob.id,
            currentJob.attemptCount,
            MAX_JOB_ATTEMPTS_HARD_CAP
          );
        }

        const nextMaxAttempts =
          currentJob.status === 'failed' && currentJob.attemptCount >= currentJob.maxAttempts
            ? Math.min(currentJob.maxAttempts + 1, MAX_JOB_ATTEMPTS_HARD_CAP)
            : currentJob.maxAttempts;

        const decisionRefs: readonly JobResultReference[] = input.decisionRef
          ? [
              {
                kind: 'decision-batch',
                id: input.decisionRef,
                label: input.rationale.slice(0, 120)
              }
            ]
          : [];

        const nextCheckpoints =
          invalidateSet.size > 0
            ? Object.freeze(currentJob.checkpoints.filter((c) => !invalidateSet.has(c.stageKey)))
            : currentJob.checkpoints;

        nextJob = Object.freeze({
          ...omitJobKeys(currentJob, [
            'waitingReason',
            'failure',
            'completedAt',
            'nextEligibleAt',
            'currentAttemptId',
            'claimedByWorkerId',
            'leaseExpiresAt'
          ]),
          status: 'queued',
          inputManifest: input.updatedJobManifest,
          checkpoints: nextCheckpoints,
          maxAttempts: nextMaxAttempts,
          resultRefs: mergeJobResultRefs(currentJob.resultRefs, decisionRefs),
          progress: Object.freeze({
            ...currentJob.progress,
            completedStages: nextCheckpoints.filter(
              (c) => c.status === 'completed' || c.status === 'skipped'
            ).length,
            message: `Resumed by ${input.actorId}: ${input.rationale.slice(0, 120)}`,
            updatedAt: input.now
          }),
          updatedAt: input.now,
          version: currentJob.version + 1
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
            nextJob.inputManifest.inputDigest,
            nextJob.maxAttempts,
            input.now,
            nextJob.version,
            JSON.stringify(nextJob),
            nextJob.id,
            input.productId
          ]
        );
      }

      const updated = applySelectiveInvalidationToCandidate({
        candidate,
        nextManifest: input.nextManifest,
        invalidatedStages: input.invalidatedStages,
        invalidationReasons: input.invalidationReasons,
        nextReadiness: input.nextReadiness,
        now: input.now
      });

      const candidateDigest = computeCandidateDigest({
        inputManifest: updated.inputManifest,
        stages: updated.stages,
        readiness: updated.readiness
      });

      const finalCandidate = Object.freeze({
        ...updated,
        ...(currentJob.status === 'succeeded' && invalidateSet.size === 0
          ? {
              lifecycleStatus: resolveCompiledLifecycleStatus(
                candidate.lifecycleStatus,
                updated.readiness
              )
            }
          : {}),
        candidateDigest
      });
      await this.updateCandidateRow(client, finalCandidate);

      return { candidate: finalCandidate, job: nextJob };
    });
  }

  async syncCandidateLifecycleStatus(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly lifecycleStatus: EpicCompilationLifecycleStatus;
    readonly readiness?: EpicCompilationReadinessReport;
    readonly now: Instant;
  }): Promise<EpicCompilationCandidate> {
    return this.db.transaction(async (client) => {
      const res = await client.query<PayloadRow>(
        `SELECT payload_json FROM epic_compilation_candidates
         WHERE id = $1 AND product_id = $2
         FOR UPDATE`,
        [input.candidateId, input.productId]
      );
      if (res.rows.length === 0) {
        throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
      }
      const current = parsePayload<EpicCompilationCandidate>(res.rows[0].payload_json);
      const rest = { ...current };
      if (!isActiveEpicCompilationLifecycleStatus(input.lifecycleStatus)) {
        delete (rest as { activeAttemptId?: JobAttemptId }).activeAttemptId;
      }
      const next: EpicCompilationCandidate = Object.freeze({
        ...rest,
        lifecycleStatus: input.lifecycleStatus,
        ...(input.readiness ? { readiness: input.readiness } : {}),
        updatedAt: input.now,
        version: current.version + 1
      });
      return this.updateCandidateRow(client, next);
    });
  }

  async updateCandidateBaselinePin(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly approvedBaselineId: RequirementsBaselineId;
    readonly approvedBaselineDigest: string;
    readonly now: Instant;
  }): Promise<EpicCompilationCandidate> {
    return this.db.transaction(async (client) => {
      const res = await client.query<PayloadRow>(
        `SELECT payload_json FROM epic_compilation_candidates
         WHERE id = $1 AND product_id = $2
         FOR UPDATE`,
        [input.candidateId, input.productId]
      );
      if (res.rows.length === 0) {
        throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
      }
      const current = parsePayload<EpicCompilationCandidate>(res.rows[0].payload_json);
      const nextManifest = createEpicCompilationInputManifest({
        ...current.inputManifest,
        approvedBaselineId: input.approvedBaselineId,
        approvedBaselineDigest: input.approvedBaselineDigest
      });
      const candidateDigest = computeCandidateDigest({
        inputManifest: nextManifest,
        stages: current.stages,
        readiness: current.readiness
      });
      const next: EpicCompilationCandidate = Object.freeze({
        ...current,
        inputManifest: nextManifest,
        candidateDigest,
        updatedAt: input.now,
        version: current.version + 1
      });
      return this.updateCandidateRow(client, next);
    });
  }

  async createBehavioralSpecRevision(
    revision: EpicBehavioralSpecRevision
  ): Promise<EpicBehavioralSpecRevision> {
    return this.db.transaction(async (client) => {
      if (revision.supersedesRevisionId) {
        const prevRes = await client.query<PayloadRow>(
          `SELECT payload_json FROM epic_behavioral_spec_revisions
           WHERE id = $1 AND product_id = $2
           FOR UPDATE`,
          [revision.supersedesRevisionId, revision.productId]
        );
        if (prevRes.rows.length > 0) {
          const prev = parsePayload<EpicBehavioralSpecRevision>(prevRes.rows[0].payload_json);
          const superseded: EpicBehavioralSpecRevision = Object.freeze({
            ...prev,
            status: 'SUPERSEDED',
            authorityClassification: 'superseded-specification',
            updatedAt: revision.createdAt
          });
          await client.query(
            `UPDATE epic_behavioral_spec_revisions
             SET status = $1,
                 authority_classification = $2,
                 updated_at = $3,
                 payload_json = $4::jsonb
             WHERE id = $5 AND product_id = $6`,
            [
              superseded.status,
              superseded.authorityClassification,
              superseded.updatedAt,
              JSON.stringify(superseded),
              superseded.id,
              superseded.productId
            ]
          );
        }
      }

      await client.query(
        `INSERT INTO epic_behavioral_spec_revisions (
           id, spec_id, product_id, initiative_id, candidate_id, revision_number,
           supersedes_revision_id, status, authority_classification, planning_mode,
           ui_applicability, spec_input_digest, spec_content_digest,
           created_by, created_at, updated_at, payload_json
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10,
           $11, $12, $13,
           $14, $15, $16, $17::jsonb
         )`,
        [
          revision.id,
          revision.specId,
          revision.productId,
          revision.initiativeId,
          revision.candidateId,
          revision.revisionNumber,
          revision.supersedesRevisionId ?? null,
          revision.status,
          revision.authorityClassification,
          revision.planningMode,
          revision.uiContext.uiApplicability,
          revision.specInputDigest,
          revision.specContentDigest,
          revision.createdBy,
          revision.createdAt,
          revision.updatedAt,
          JSON.stringify(revision)
        ]
      );
      return revision;
    });
  }

  async getLatestBehavioralSpecRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicBehavioralSpecRevision | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_behavioral_spec_revisions
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY revision_number DESC
       LIMIT 1`,
      [candidateId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicBehavioralSpecRevision>(res.rows[0].payload_json);
  }

  async getBehavioralSpecRevision(
    revisionId: EpicBehavioralSpecRevisionId,
    productId: ProductId
  ): Promise<EpicBehavioralSpecRevision | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_behavioral_spec_revisions
       WHERE id = $1 AND product_id = $2`,
      [revisionId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicBehavioralSpecRevision>(res.rows[0].payload_json);
  }

  async listBehavioralSpecRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicBehavioralSpecRevision[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_behavioral_spec_revisions
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY revision_number DESC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<EpicBehavioralSpecRevision>(r.payload_json));
  }

  async approveBehavioralSpecRevision(input: {
    readonly revisionId: EpicBehavioralSpecRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicBehavioralSpecRevision;
  }): Promise<EpicBehavioralSpecRevision> {
    return this.db.transaction(async (client) => {
      const res = await client.query<PayloadRow>(
        `SELECT payload_json FROM epic_behavioral_spec_revisions
         WHERE id = $1 AND product_id = $2
         FOR UPDATE`,
        [input.revisionId, input.productId]
      );
      if (res.rows.length === 0) {
        throw new EpicBehavioralSpecNotFoundError(input.revisionId, input.productId);
      }
      const current = parsePayload<EpicBehavioralSpecRevision>(res.rows[0].payload_json);
      if (current.status === 'APPROVED' || current.status === 'SUPERSEDED') {
        throw new EpicBehavioralSpecApprovalBlockedError(input.revisionId, [
          `Specification revision in status '${current.status}' cannot be approved`
        ]);
      }
      if (input.updatedRevision.specContentDigest !== current.specContentDigest) {
        throw new EpicBehavioralSpecApprovalBlockedError(input.revisionId, [
          `Approving behavioral specification revision cannot alter specContentDigest (${current.specContentDigest} -> ${input.updatedRevision.specContentDigest})`
        ]);
      }
      await client.query(
        `UPDATE epic_behavioral_spec_revisions
         SET status = $1,
             authority_classification = $2,
             updated_at = $3,
             payload_json = $4::jsonb
         WHERE id = $5 AND product_id = $6`,
        [
          input.updatedRevision.status,
          input.updatedRevision.authorityClassification,
          input.updatedRevision.updatedAt,
          JSON.stringify(input.updatedRevision),
          input.revisionId,
          input.productId
        ]
      );
      return input.updatedRevision;
    });
  }

  async upsertCandidateConfirmedDesignObservations(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly observations: readonly ConfirmedDesignObservation[];
  }): Promise<void> {
    if (input.observations.length === 0) return;
    await this.db.transaction(async (client) => {
      for (const obs of input.observations) {
        await client.query(
          `INSERT INTO epic_candidate_confirmed_observations (
             candidate_id, observation_id, product_id, confirmed_at, payload_json
           ) VALUES ($1, $2, $3, $4, $5::jsonb)
           ON CONFLICT (candidate_id, observation_id)
           DO UPDATE SET
             confirmed_at = EXCLUDED.confirmed_at,
             payload_json = EXCLUDED.payload_json`,
          [
            input.candidateId,
            obs.observationId,
            input.productId,
            obs.confirmedAt,
            JSON.stringify(obs)
          ]
        );
      }
    });
  }

  async listCandidateConfirmedDesignObservations(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly ConfirmedDesignObservation[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_candidate_confirmed_observations
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY confirmed_at ASC, observation_id ASC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<ConfirmedDesignObservation>(r.payload_json));
  }

  async createArchitectureFoundationRevision(
    revision: EpicArchitectureFoundationRevision
  ): Promise<EpicArchitectureFoundationRevision> {
    return this.db.transaction(async (client) => {
      if (revision.supersedesRevisionId) {
        const prevRes = await client.query<PayloadRow>(
          `SELECT payload_json FROM epic_architecture_foundation_revisions
           WHERE id = $1 AND product_id = $2
           FOR UPDATE`,
          [revision.supersedesRevisionId, revision.productId]
        );
        if (prevRes.rows.length > 0) {
          const prev = parsePayload<EpicArchitectureFoundationRevision>(
            prevRes.rows[0].payload_json
          );
          const superseded: EpicArchitectureFoundationRevision = Object.freeze({
            ...prev,
            status: 'SUPERSEDED',
            authorityClassification: 'superseded-foundation',
            supersededByRevisionId: revision.id
          });
          await client.query(
            `UPDATE epic_architecture_foundation_revisions
             SET status = $1,
                 authority_classification = $2,
                 payload_json = $3::jsonb
             WHERE id = $4 AND product_id = $5`,
            [
              superseded.status,
              superseded.authorityClassification,
              JSON.stringify(superseded),
              superseded.id,
              superseded.productId
            ]
          );
        }
      }

      await client.query(
        `INSERT INTO epic_architecture_foundation_revisions (
           id, foundation_id, product_id, initiative_id, candidate_id, revision_number,
           supersedes_revision_id, status, authority_classification, planning_mode,
           modeling_profile, foundation_input_digest, domain_model_digest,
           adr_bundle_digest, bootstrap_spec_digest, foundation_content_digest,
           created_by, created_at, payload_json
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10,
           $11, $12, $13,
           $14, $15, $16,
           $17, $18, $19::jsonb
         )`,
        [
          revision.id,
          revision.foundationId,
          revision.productId,
          revision.initiativeId,
          revision.candidateId,
          revision.revisionNumber,
          revision.supersedesRevisionId ?? null,
          revision.status,
          revision.authorityClassification,
          revision.planningMode,
          revision.modelingProfile,
          revision.foundationInputDigest,
          revision.domainModelDigest,
          revision.adrBundleDigest,
          revision.bootstrapSpecDigest,
          revision.foundationContentDigest,
          revision.createdBy,
          revision.createdAt,
          JSON.stringify(revision)
        ]
      );
      return revision;
    });
  }

  async getLatestArchitectureFoundationRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicArchitectureFoundationRevision | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_architecture_foundation_revisions
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY revision_number DESC
       LIMIT 1`,
      [candidateId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicArchitectureFoundationRevision>(res.rows[0].payload_json);
  }

  async getArchitectureFoundationRevision(
    revisionId: EpicArchitectureFoundationRevisionId,
    productId: ProductId
  ): Promise<EpicArchitectureFoundationRevision | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_architecture_foundation_revisions
       WHERE id = $1 AND product_id = $2`,
      [revisionId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicArchitectureFoundationRevision>(res.rows[0].payload_json);
  }

  async listArchitectureFoundationRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicArchitectureFoundationRevision[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_architecture_foundation_revisions
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY revision_number DESC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<EpicArchitectureFoundationRevision>(r.payload_json));
  }

  async approveArchitectureFoundationRevision(input: {
    readonly revisionId: EpicArchitectureFoundationRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicArchitectureFoundationRevision;
  }): Promise<EpicArchitectureFoundationRevision> {
    return this.db.transaction(async (client) => {
      const res = await client.query<PayloadRow>(
        `SELECT payload_json FROM epic_architecture_foundation_revisions
         WHERE id = $1 AND product_id = $2
         FOR UPDATE`,
        [input.revisionId, input.productId]
      );
      if (res.rows.length === 0) {
        throw new EpicArchitectureFoundationNotFoundError(input.revisionId, input.productId);
      }
      const current = parsePayload<EpicArchitectureFoundationRevision>(res.rows[0].payload_json);
      if (current.status === 'APPROVED' || current.status === 'SUPERSEDED') {
        throw new EpicArchitectureFoundationApprovalBlockedError(input.revisionId, [
          `Foundation revision in status '${current.status}' cannot be approved`
        ]);
      }
      if (input.updatedRevision.foundationContentDigest !== current.foundationContentDigest) {
        throw new EpicArchitectureFoundationApprovalBlockedError(input.revisionId, [
          `Approving architecture foundation revision cannot alter foundationContentDigest (${current.foundationContentDigest} -> ${input.updatedRevision.foundationContentDigest})`
        ]);
      }
      await client.query(
        `UPDATE epic_architecture_foundation_revisions
         SET status = $1,
             authority_classification = $2,
             payload_json = $3::jsonb
         WHERE id = $4 AND product_id = $5`,
        [
          input.updatedRevision.status,
          input.updatedRevision.authorityClassification,
          JSON.stringify(input.updatedRevision),
          input.revisionId,
          input.productId
        ]
      );
      return input.updatedRevision;
    });
  }

  async recordGreenfieldSeedEvidence(
    evidence: GreenfieldSeedEvidence
  ): Promise<GreenfieldSeedEvidence> {
    await this.db.query(
      `INSERT INTO epic_greenfield_seed_evidence (
         id, product_id, initiative_id, candidate_id,
         repository_id, repository_snapshot_id, commit_sha,
         seed_evidence_digest, recorded_at, payload_json
       ) VALUES (
         $1, $2, $3, $4,
         $5, $6, $7,
         $8, $9, $10::jsonb
       )`,
      [
        evidence.id,
        evidence.productId,
        evidence.initiativeId,
        evidence.candidateId,
        evidence.observedFacts.repositoryId,
        evidence.observedFacts.repositorySnapshotId,
        evidence.observedFacts.commitSha,
        evidence.seedEvidenceDigest,
        evidence.recordedAt,
        JSON.stringify(evidence)
      ]
    );
    return evidence;
  }

  async getLatestGreenfieldSeedEvidence(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly repositoryId?: RegisteredRepositoryId;
  }): Promise<GreenfieldSeedEvidence | undefined> {
    const res = input.repositoryId
      ? await this.db.query<PayloadRow>(
          `SELECT payload_json FROM epic_greenfield_seed_evidence
           WHERE candidate_id = $1 AND product_id = $2 AND repository_id = $3
           ORDER BY recorded_at DESC
           LIMIT 1`,
          [input.candidateId, input.productId, input.repositoryId]
        )
      : await this.db.query<PayloadRow>(
          `SELECT payload_json FROM epic_greenfield_seed_evidence
           WHERE candidate_id = $1 AND product_id = $2
           ORDER BY recorded_at DESC
           LIMIT 1`,
          [input.candidateId, input.productId]
        );
    if (res.rows.length === 0) return undefined;
    return parsePayload<GreenfieldSeedEvidence>(res.rows[0].payload_json);
  }

  async listGreenfieldSeedEvidence(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly GreenfieldSeedEvidence[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_greenfield_seed_evidence
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY recorded_at DESC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<GreenfieldSeedEvidence>(r.payload_json));
  }

  async createSharedSolutionDesignRevision(
    revision: EpicSharedSolutionDesignRevision
  ): Promise<EpicSharedSolutionDesignRevision> {
    return this.db.transaction(async (client) => {
      if (revision.supersedesRevisionId) {
        const prevRes = await client.query<PayloadRow>(
          `SELECT payload_json FROM epic_shared_solution_design_revisions
           WHERE id = $1 AND product_id = $2
           FOR UPDATE`,
          [revision.supersedesRevisionId, revision.productId]
        );
        if (prevRes.rows.length > 0) {
          const prev = parsePayload<EpicSharedSolutionDesignRevision>(prevRes.rows[0].payload_json);
          const superseded: EpicSharedSolutionDesignRevision = Object.freeze({
            ...prev,
            status: 'SUPERSEDED',
            authorityClassification: 'superseded-shared-design',
            supersededByRevisionId: revision.id
          });
          await client.query(
            `UPDATE epic_shared_solution_design_revisions
             SET status = $1,
                 authority_classification = $2,
                 payload_json = $3::jsonb
             WHERE id = $4 AND product_id = $5`,
            [
              superseded.status,
              superseded.authorityClassification,
              JSON.stringify(superseded),
              superseded.id,
              superseded.productId
            ]
          );
        }
      }

      await client.query(
        `INSERT INTO epic_shared_solution_design_revisions (
           id, design_id, product_id, initiative_id, candidate_id, revision_number,
           supersedes_revision_id, status, authority_classification,
           design_input_digest, contracts_digest, ui_constraints_digest,
           downstream_bundle_digest, design_content_digest,
           created_by, created_at, payload_json
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9,
           $10, $11, $12,
           $13, $14,
           $15, $16, $17::jsonb
         )`,
        [
          revision.id,
          revision.designId,
          revision.productId,
          revision.initiativeId,
          revision.candidateId,
          revision.revisionNumber,
          revision.supersedesRevisionId ?? null,
          revision.status,
          revision.authorityClassification,
          revision.inputDigest,
          revision.contractsDigest,
          revision.uiConstraintsDigest,
          revision.downstreamConstraintBundleDigest,
          revision.contentDigest,
          revision.createdBy,
          revision.createdAt,
          JSON.stringify(revision)
        ]
      );
      return revision;
    });
  }

  async getLatestSharedSolutionDesignRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicSharedSolutionDesignRevision | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_shared_solution_design_revisions
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY revision_number DESC
       LIMIT 1`,
      [candidateId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicSharedSolutionDesignRevision>(res.rows[0].payload_json);
  }

  async getSharedSolutionDesignRevision(
    revisionId: EpicSharedSolutionDesignRevisionId,
    productId: ProductId
  ): Promise<EpicSharedSolutionDesignRevision | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_shared_solution_design_revisions
       WHERE id = $1 AND product_id = $2`,
      [revisionId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicSharedSolutionDesignRevision>(res.rows[0].payload_json);
  }

  async listSharedSolutionDesignRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicSharedSolutionDesignRevision[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_shared_solution_design_revisions
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY revision_number DESC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<EpicSharedSolutionDesignRevision>(r.payload_json));
  }

  async approveSharedSolutionDesignRevision(input: {
    readonly revisionId: EpicSharedSolutionDesignRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicSharedSolutionDesignRevision;
  }): Promise<EpicSharedSolutionDesignRevision> {
    return this.db.transaction(async (client) => {
      const res = await client.query<PayloadRow>(
        `SELECT payload_json FROM epic_shared_solution_design_revisions
         WHERE id = $1 AND product_id = $2
         FOR UPDATE`,
        [input.revisionId, input.productId]
      );
      if (res.rows.length === 0) {
        throw new EpicSharedSolutionDesignNotFoundError(input.revisionId, input.productId);
      }
      const current = parsePayload<EpicSharedSolutionDesignRevision>(res.rows[0].payload_json);
      if (current.status === 'APPROVED' || current.status === 'SUPERSEDED') {
        throw new EpicSharedSolutionDesignApprovalBlockedError(input.revisionId, [
          `Shared solution design revision in status '${current.status}' cannot be approved`
        ]);
      }
      if (input.updatedRevision.contentDigest !== current.contentDigest) {
        throw new EpicSharedSolutionDesignApprovalBlockedError(input.revisionId, [
          `Approving shared solution design revision cannot alter contentDigest (${current.contentDigest} -> ${input.updatedRevision.contentDigest})`
        ]);
      }
      await client.query(
        `UPDATE epic_shared_solution_design_revisions
         SET status = $1,
             authority_classification = $2,
             payload_json = $3::jsonb
         WHERE id = $4 AND product_id = $5`,
        [
          input.updatedRevision.status,
          input.updatedRevision.authorityClassification,
          JSON.stringify(input.updatedRevision),
          input.revisionId,
          input.productId
        ]
      );
      return input.updatedRevision;
    });
  }

  async createDesignBriefRevision(
    revision: EpicDesignBriefRevision
  ): Promise<EpicDesignBriefRevision> {
    return this.db.transaction(async (client) => {
      if (revision.supersedesRevisionId) {
        const prevRes = await client.query<PayloadRow>(
          `SELECT payload_json FROM epic_design_brief_revisions
           WHERE id = $1 AND product_id = $2
           FOR UPDATE`,
          [revision.supersedesRevisionId, revision.productId]
        );
        if (prevRes.rows.length > 0) {
          const prev = parsePayload<EpicDesignBriefRevision>(prevRes.rows[0].payload_json);
          const superseded: EpicDesignBriefRevision = Object.freeze({
            ...prev,
            status: 'SUPERSEDED'
          });
          await client.query(
            `UPDATE epic_design_brief_revisions
             SET status = $1, payload_json = $2::jsonb
             WHERE id = $3 AND product_id = $4`,
            [superseded.status, JSON.stringify(superseded), superseded.id, superseded.productId]
          );
        }
      }

      await client.query(
        `INSERT INTO epic_design_brief_revisions (
           id, brief_id, product_id, initiative_id, candidate_id, revision_number,
           supersedes_revision_id, status, input_digest, brief_content_digest,
           created_by, created_at, payload_json
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10,
           $11, $12, $13::jsonb
         )`,
        [
          revision.id,
          revision.briefId,
          revision.productId,
          revision.initiativeId,
          revision.candidateId,
          revision.revisionNumber,
          revision.supersedesRevisionId ?? null,
          revision.status,
          revision.inputDigest,
          revision.briefContentDigest,
          revision.createdBy,
          revision.createdAt,
          JSON.stringify(revision)
        ]
      );
      return revision;
    });
  }

  async getLatestDesignBriefRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicDesignBriefRevision | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_design_brief_revisions
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY revision_number DESC
       LIMIT 1`,
      [candidateId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicDesignBriefRevision>(res.rows[0].payload_json);
  }

  async getDesignBriefRevision(
    revisionId: EpicDesignBriefRevisionId,
    productId: ProductId
  ): Promise<EpicDesignBriefRevision | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_design_brief_revisions
       WHERE id = $1 AND product_id = $2`,
      [revisionId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicDesignBriefRevision>(res.rows[0].payload_json);
  }

  async listDesignBriefRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicDesignBriefRevision[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_design_brief_revisions
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY revision_number DESC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<EpicDesignBriefRevision>(r.payload_json));
  }

  async recordVisualInspection(record: VisualInspectionRecord): Promise<VisualInspectionRecord> {
    await this.db.query(
      `INSERT INTO epic_visual_inspection_records (
         id, product_id, initiative_id, candidate_id, design_revision_id,
         provider_name, provider_mode, consent_record_id, consent_json,
         created_by, created_at, payload_json
       ) VALUES (
         $1, $2, $3, $4, $5,
         $6, $7, $8, $9::jsonb,
         $10, $11, $12::jsonb
       )`,
      [
        record.id,
        record.productId,
        record.initiativeId,
        record.candidateId,
        record.designRevisionId,
        record.providerName,
        record.providerMode,
        record.consent.consentId,
        JSON.stringify(record.consent),
        record.createdBy,
        record.createdAt,
        JSON.stringify(record)
      ]
    );
    return record;
  }

  async getVisualInspectionRecord(
    recordId: VisualInspectionRecordId,
    productId: ProductId
  ): Promise<VisualInspectionRecord | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_visual_inspection_records
       WHERE id = $1 AND product_id = $2`,
      [recordId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<VisualInspectionRecord>(res.rows[0].payload_json);
  }

  async listVisualInspectionRecords(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly VisualInspectionRecord[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_visual_inspection_records
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY created_at DESC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<VisualInspectionRecord>(r.payload_json));
  }

  async findVisualTransmissionConsent(
    consentId: VisualTransmissionConsentId,
    productId: ProductId
  ): Promise<VisualTransmissionConsent | undefined> {
    const res = await this.db.query<{ consent_json: unknown }>(
      `SELECT consent_json FROM epic_visual_inspection_records
       WHERE consent_record_id = $1 AND product_id = $2
       LIMIT 1`,
      [consentId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<VisualTransmissionConsent>(res.rows[0].consent_json);
  }

  async createVisualIntentContractRevision(
    revision: EpicVisualIntentContractRevision
  ): Promise<EpicVisualIntentContractRevision> {
    return this.db.transaction(async (client) => {
      if (revision.supersedesRevisionId) {
        const prevRes = await client.query<PayloadRow>(
          `SELECT payload_json FROM epic_visual_intent_contract_revisions
           WHERE id = $1 AND product_id = $2
           FOR UPDATE`,
          [revision.supersedesRevisionId, revision.productId]
        );
        if (prevRes.rows.length > 0) {
          const prev = parsePayload<EpicVisualIntentContractRevision>(prevRes.rows[0].payload_json);
          const superseded: EpicVisualIntentContractRevision = Object.freeze({
            ...prev,
            status: 'SUPERSEDED',
            authorityClassification: 'superseded-visual-intent-contract'
          });
          await client.query(
            `UPDATE epic_visual_intent_contract_revisions
             SET status = $1, authority_classification = $2, payload_json = $3::jsonb
             WHERE id = $4 AND product_id = $5`,
            [
              superseded.status,
              superseded.authorityClassification,
              JSON.stringify(superseded),
              superseded.id,
              superseded.productId
            ]
          );
        }
      }

      await client.query(
        `INSERT INTO epic_visual_intent_contract_revisions (
           id, contract_id, product_id, initiative_id, candidate_id, revision_number,
           supersedes_revision_id, status, authority_classification, applicability,
           input_digest, screens_digest, contract_content_digest, downstream_bundle_digest,
           created_by, created_at, payload_json
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10,
           $11, $12, $13, $14,
           $15, $16, $17::jsonb
         )`,
        [
          revision.id,
          revision.contractId,
          revision.productId,
          revision.initiativeId,
          revision.candidateId,
          revision.revisionNumber,
          revision.supersedesRevisionId ?? null,
          revision.status,
          revision.authorityClassification,
          revision.applicability,
          revision.inputDigest,
          revision.screensDigest,
          revision.contractContentDigest,
          revision.downstreamBundleDigest,
          revision.createdBy,
          revision.createdAt,
          JSON.stringify(revision)
        ]
      );
      return revision;
    });
  }

  async getLatestVisualIntentContractRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicVisualIntentContractRevision | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_visual_intent_contract_revisions
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY revision_number DESC
       LIMIT 1`,
      [candidateId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicVisualIntentContractRevision>(res.rows[0].payload_json);
  }

  async getVisualIntentContractRevision(
    revisionId: EpicVisualIntentContractRevisionId,
    productId: ProductId
  ): Promise<EpicVisualIntentContractRevision | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_visual_intent_contract_revisions
       WHERE id = $1 AND product_id = $2`,
      [revisionId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicVisualIntentContractRevision>(res.rows[0].payload_json);
  }

  async listVisualIntentContractRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicVisualIntentContractRevision[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_visual_intent_contract_revisions
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY revision_number DESC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<EpicVisualIntentContractRevision>(r.payload_json));
  }

  async approveVisualIntentContractRevision(input: {
    readonly revisionId: EpicVisualIntentContractRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicVisualIntentContractRevision;
  }): Promise<EpicVisualIntentContractRevision> {
    return this.db.transaction(async (client) => {
      const res = await client.query<PayloadRow>(
        `SELECT payload_json FROM epic_visual_intent_contract_revisions
         WHERE id = $1 AND product_id = $2
         FOR UPDATE`,
        [input.revisionId, input.productId]
      );
      if (res.rows.length === 0) {
        throw new EpicVisualIntentContractNotFoundError(input.revisionId, input.productId);
      }
      const current = parsePayload<EpicVisualIntentContractRevision>(res.rows[0].payload_json);
      if (current.status === 'APPROVED' || current.status === 'SUPERSEDED') {
        throw new EpicVisualIntentContractApprovalBlockedError(input.revisionId, [
          `Visual intent contract revision in status '${current.status}' cannot be approved`
        ]);
      }
      await client.query(
        `UPDATE epic_visual_intent_contract_revisions
         SET status = $1,
             authority_classification = $2,
             contract_content_digest = $3,
             payload_json = $4::jsonb
         WHERE id = $5 AND product_id = $6`,
        [
          input.updatedRevision.status,
          input.updatedRevision.authorityClassification,
          input.updatedRevision.contractContentDigest,
          JSON.stringify(input.updatedRevision),
          input.revisionId,
          input.productId
        ]
      );
      return input.updatedRevision;
    });
  }

  async createConditionalArtifactPlanRevision(
    revision: EpicConditionalArtifactPlanRevision
  ): Promise<EpicConditionalArtifactPlanRevision> {
    return this.db.transaction(async (client) => {
      if (revision.supersedesRevisionId) {
        const prevRes = await client.query<PayloadRow>(
          `SELECT payload_json FROM epic_conditional_artifact_plan_revisions
           WHERE id = $1 AND product_id = $2
           FOR UPDATE`,
          [revision.supersedesRevisionId, revision.productId]
        );
        if (prevRes.rows.length > 0) {
          const prev = parsePayload<EpicConditionalArtifactPlanRevision>(
            prevRes.rows[0].payload_json
          );
          if (prev.status !== 'APPROVED') {
            const superseded: EpicConditionalArtifactPlanRevision = Object.freeze({
              ...prev,
              status: 'SUPERSEDED',
              authorityClassification: 'superseded-artifact-plan'
            });
            await client.query(
              `UPDATE epic_conditional_artifact_plan_revisions
               SET status = $1, authority_classification = $2, payload_json = $3::jsonb
               WHERE id = $4 AND product_id = $5`,
              [
                superseded.status,
                superseded.authorityClassification,
                JSON.stringify(superseded),
                superseded.id,
                superseded.productId
              ]
            );
          }
        }
      }

      await client.query(
        `INSERT INTO epic_conditional_artifact_plan_revisions (
           id, plan_id, product_id, initiative_id, candidate_id, revision_number,
           supersedes_revision_id, status, authority_classification,
           input_digest, plan_content_digest, artifacts_digest, downstream_bundle_digest,
           created_by, created_at, payload_json
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9,
           $10, $11, $12, $13,
           $14, $15, $16::jsonb
         )`,
        [
          revision.id,
          revision.planId,
          revision.productId,
          revision.initiativeId,
          revision.candidateId,
          revision.revisionNumber,
          revision.supersedesRevisionId ?? null,
          revision.status,
          revision.authorityClassification,
          revision.inputDigest,
          revision.planContentDigest,
          revision.artifactsDigest,
          revision.downstreamBundleDigest,
          revision.createdBy,
          revision.createdAt,
          JSON.stringify(revision)
        ]
      );
      return revision;
    });
  }

  async getLatestConditionalArtifactPlanRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicConditionalArtifactPlanRevision | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_conditional_artifact_plan_revisions
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY revision_number DESC
       LIMIT 1`,
      [candidateId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicConditionalArtifactPlanRevision>(res.rows[0].payload_json);
  }

  async getConditionalArtifactPlanRevision(
    revisionId: EpicConditionalArtifactPlanRevisionId,
    productId: ProductId
  ): Promise<EpicConditionalArtifactPlanRevision | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_conditional_artifact_plan_revisions
       WHERE id = $1 AND product_id = $2`,
      [revisionId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicConditionalArtifactPlanRevision>(res.rows[0].payload_json);
  }

  async listConditionalArtifactPlanRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicConditionalArtifactPlanRevision[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_conditional_artifact_plan_revisions
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY revision_number DESC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<EpicConditionalArtifactPlanRevision>(r.payload_json));
  }

  async approveConditionalArtifactPlanRevision(input: {
    readonly revisionId: EpicConditionalArtifactPlanRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicConditionalArtifactPlanRevision;
  }): Promise<EpicConditionalArtifactPlanRevision> {
    return this.db.transaction(async (client) => {
      const res = await client.query<PayloadRow>(
        `SELECT payload_json FROM epic_conditional_artifact_plan_revisions
         WHERE id = $1 AND product_id = $2
         FOR UPDATE`,
        [input.revisionId, input.productId]
      );
      if (res.rows.length === 0) {
        throw new EpicConditionalArtifactPlanNotFoundError(input.revisionId, input.productId);
      }
      const current = parsePayload<EpicConditionalArtifactPlanRevision>(res.rows[0].payload_json);
      if (current.status === 'APPROVED' || current.status === 'SUPERSEDED') {
        throw new EpicConditionalArtifactPlanApprovalBlockedError(input.revisionId, [
          `Conditional artifact plan revision in status '${current.status}' cannot be approved`
        ]);
      }

      // Supersede any previously approved revision for the same candidate
      const prevApprovedRes = await client.query<PayloadRow>(
        `SELECT payload_json FROM epic_conditional_artifact_plan_revisions
         WHERE candidate_id = $1 AND product_id = $2 AND status = 'APPROVED' AND id <> $3
         FOR UPDATE`,
        [current.candidateId, input.productId, input.revisionId]
      );
      for (const row of prevApprovedRes.rows) {
        const prev = parsePayload<EpicConditionalArtifactPlanRevision>(row.payload_json);
        const superseded: EpicConditionalArtifactPlanRevision = Object.freeze({
          ...prev,
          status: 'SUPERSEDED',
          authorityClassification: 'superseded-artifact-plan'
        });
        await client.query(
          `UPDATE epic_conditional_artifact_plan_revisions
           SET status = $1, authority_classification = $2, payload_json = $3::jsonb
           WHERE id = $4 AND product_id = $5`,
          [
            superseded.status,
            superseded.authorityClassification,
            JSON.stringify(superseded),
            superseded.id,
            superseded.productId
          ]
        );
      }

      await client.query(
        `UPDATE epic_conditional_artifact_plan_revisions
         SET status = $1,
             authority_classification = $2,
             payload_json = $3::jsonb
         WHERE id = $4 AND product_id = $5`,
        [
          input.updatedRevision.status,
          input.updatedRevision.authorityClassification,
          JSON.stringify(input.updatedRevision),
          input.revisionId,
          input.productId
        ]
      );
      return input.updatedRevision;
    });
  }

  async createStorySetRevision(revision: EpicStorySetRevision): Promise<EpicStorySetRevision> {
    return this.db.transaction(async (client) => {
      if (revision.supersedesRevisionId) {
        const prevRes = await client.query<PayloadRow>(
          `SELECT payload_json FROM epic_story_set_revisions
           WHERE id = $1 AND product_id = $2
           FOR UPDATE`,
          [revision.supersedesRevisionId, revision.productId]
        );
        if (prevRes.rows.length > 0) {
          const prev = parsePayload<EpicStorySetRevision>(prevRes.rows[0].payload_json);
          if (prev.status !== 'APPROVED') {
            const superseded: EpicStorySetRevision = Object.freeze({
              ...prev,
              status: 'SUPERSEDED',
              authorityClassification: 'superseded-story-set',
              supersededByRevisionId: revision.id
            });
            await client.query(
              `UPDATE epic_story_set_revisions
               SET status = $1, authority_classification = $2, payload_json = $3::jsonb
               WHERE id = $4 AND product_id = $5`,
              [
                superseded.status,
                superseded.authorityClassification,
                JSON.stringify(superseded),
                superseded.id,
                superseded.productId
              ]
            );
          }
        }
      }

      await client.query(
        `INSERT INTO epic_story_set_revisions (
           id, story_set_id, product_id, initiative_id, candidate_id, revision_number,
           supersedes_revision_id, status, authority_classification, promotion_status,
           story_set_input_digest, decomposition_plan_digest, staged_stories_digest,
           story_set_content_digest, created_at, updated_at, payload_json
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10,
           $11, $12, $13,
           $14, $15, $16, $17::jsonb
         )`,
        [
          revision.id,
          revision.storySetId,
          revision.productId,
          revision.initiativeId,
          revision.candidateId,
          revision.revisionNumber,
          revision.supersedesRevisionId ?? null,
          revision.status,
          revision.authorityClassification,
          revision.promotionStatus,
          revision.storySetInputDigest,
          revision.decompositionPlanDigest,
          revision.stagedStoriesDigest,
          revision.storySetContentDigest,
          revision.createdAt,
          revision.updatedAt,
          JSON.stringify(revision)
        ]
      );
      return revision;
    });
  }

  async updateStagedStorySetRevision(input: {
    readonly revisionId: EpicStorySetRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicStorySetRevision;
  }): Promise<EpicStorySetRevision> {
    return this.db.transaction(async (client) => {
      const res = await client.query<PayloadRow>(
        `SELECT payload_json FROM epic_story_set_revisions
         WHERE id = $1 AND product_id = $2
         FOR UPDATE`,
        [input.revisionId, input.productId]
      );
      if (res.rows.length === 0) {
        throw new EpicStorySetNotFoundError(input.revisionId, input.productId);
      }
      const current = parsePayload<EpicStorySetRevision>(res.rows[0].payload_json);
      if (
        (current.status !== 'DRAFT' && current.status !== 'PENDING_DECISIONS') ||
        current.promotionStatus !== 'staged'
      ) {
        throw new EpicStorySetValidationError(
          `Cannot update staged story set revision '${input.revisionId}' in status '${current.status}' (${current.promotionStatus})`
        );
      }
      await client.query(
        `UPDATE epic_story_set_revisions
         SET status = $1,
             authority_classification = $2,
             promotion_status = $3,
             staged_stories_digest = $4,
             story_set_content_digest = $5,
             updated_at = $6,
             payload_json = $7::jsonb
         WHERE id = $8 AND product_id = $9`,
        [
          input.updatedRevision.status,
          input.updatedRevision.authorityClassification,
          input.updatedRevision.promotionStatus,
          input.updatedRevision.stagedStoriesDigest,
          input.updatedRevision.storySetContentDigest,
          input.updatedRevision.updatedAt,
          JSON.stringify(input.updatedRevision),
          input.revisionId,
          input.productId
        ]
      );
      return input.updatedRevision;
    });
  }

  async getLatestStorySetRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicStorySetRevision | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_story_set_revisions
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY revision_number DESC
       LIMIT 1`,
      [candidateId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicStorySetRevision>(res.rows[0].payload_json);
  }

  async getStorySetRevision(
    revisionId: EpicStorySetRevisionId,
    productId: ProductId
  ): Promise<EpicStorySetRevision | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_story_set_revisions
       WHERE id = $1 AND product_id = $2`,
      [revisionId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicStorySetRevision>(res.rows[0].payload_json);
  }

  async listStorySetRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicStorySetRevision[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_story_set_revisions
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY revision_number DESC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<EpicStorySetRevision>(r.payload_json));
  }

  async approveStorySetRevision(input: {
    readonly revisionId: EpicStorySetRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicStorySetRevision;
  }): Promise<EpicStorySetRevision> {
    return this.db.transaction(async (client) => {
      const res = await client.query<PayloadRow>(
        `SELECT payload_json FROM epic_story_set_revisions
         WHERE id = $1 AND product_id = $2
         FOR UPDATE`,
        [input.revisionId, input.productId]
      );
      if (res.rows.length === 0) {
        throw new EpicStorySetNotFoundError(input.revisionId, input.productId);
      }
      const current = parsePayload<EpicStorySetRevision>(res.rows[0].payload_json);
      if (current.status === 'APPROVED' || current.status === 'SUPERSEDED') {
        throw new EpicStorySetApprovalBlockedError(input.revisionId, [
          `Story set revision in status '${current.status}' cannot be approved`
        ]);
      }

      const prevApprovedRes = await client.query<PayloadRow>(
        `SELECT payload_json FROM epic_story_set_revisions
         WHERE candidate_id = $1 AND product_id = $2 AND status = 'APPROVED' AND id <> $3
         FOR UPDATE`,
        [current.candidateId, input.productId, input.revisionId]
      );
      for (const row of prevApprovedRes.rows) {
        const prev = parsePayload<EpicStorySetRevision>(row.payload_json);
        const superseded: EpicStorySetRevision = Object.freeze({
          ...prev,
          status: 'SUPERSEDED',
          authorityClassification: 'superseded-story-set',
          supersededByRevisionId: input.revisionId
        });
        await client.query(
          `UPDATE epic_story_set_revisions
           SET status = $1, authority_classification = $2, payload_json = $3::jsonb
           WHERE id = $4 AND product_id = $5`,
          [
            superseded.status,
            superseded.authorityClassification,
            JSON.stringify(superseded),
            superseded.id,
            superseded.productId
          ]
        );
      }

      await client.query(
        `UPDATE epic_story_set_revisions
         SET status = $1,
             authority_classification = $2,
             promotion_status = $3,
             updated_at = $4,
             payload_json = $5::jsonb
         WHERE id = $6 AND product_id = $7`,
        [
          input.updatedRevision.status,
          input.updatedRevision.authorityClassification,
          input.updatedRevision.promotionStatus,
          input.updatedRevision.updatedAt,
          JSON.stringify(input.updatedRevision),
          input.revisionId,
          input.productId
        ]
      );
      return input.updatedRevision;
    });
  }

  async invalidateCandidateApproval(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly staleReason: string;
    readonly now: Instant;
  }): Promise<EpicCompilationCandidate | undefined> {
    return this.db.transaction(async (client) => {
      const res = await client.query<PayloadRow>(
        `SELECT payload_json FROM epic_compilation_candidates
         WHERE id = $1 AND product_id = $2
         FOR UPDATE`,
        [input.candidateId, input.productId]
      );
      if (res.rows.length === 0) {
        return undefined;
      }
      const current = parsePayload<EpicCompilationCandidate>(res.rows[0].payload_json);
      if (current.approvalStatus !== 'approved') {
        return current;
      }
      const next: EpicCompilationCandidate = Object.freeze({
        ...current,
        approvalStatus: 'stale',
        approvalStaleReason: input.staleReason,
        updatedAt: input.now,
        version: current.version + 1
      });
      return this.updateCandidateRow(client, next);
    });
  }

  async createIndependentReview(review: EpicIndependentReview): Promise<EpicIndependentReview> {
    await this.db.query(
      `INSERT INTO epic_independent_reviews (
         id, product_id, initiative_id, candidate_id, review_number, supersedes_review_id,
         idempotency_key, story_set_id,
         initial_story_set_revision_id, initial_review_input_digest,
         final_story_set_revision_id, final_story_set_content_digest, final_review_input_digest,
         status, convergence_status, review_content_digest,
         created_at, updated_at, payload_json
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         $7, $8,
         $9, $10,
         $11, $12, $13,
         $14, $15, $16,
         $17, $18, $19::jsonb
       )`,
      [
        review.id,
        review.productId,
        review.initiativeId,
        review.candidateId,
        review.reviewNumber,
        review.supersedesReviewId ?? null,
        review.idempotencyKey ?? null,
        review.storySetId,
        review.initialStorySetRevisionId,
        review.initialReviewInputDigest,
        review.finalStorySetRevisionId,
        review.finalStorySetContentDigest,
        review.finalReviewInputDigest,
        review.status,
        review.convergenceStatus,
        review.reviewContentDigest,
        review.createdAt,
        review.updatedAt,
        JSON.stringify(review)
      ]
    );
    return review;
  }

  async updateIndependentReview(input: {
    readonly reviewId: EpicIndependentReviewId;
    readonly productId: ProductId;
    readonly updatedReview: EpicIndependentReview;
  }): Promise<EpicIndependentReview> {
    const res = await this.db.query(
      `UPDATE epic_independent_reviews
       SET final_story_set_revision_id = $1,
           final_story_set_content_digest = $2,
           final_review_input_digest = $3,
           status = $4,
           convergence_status = $5,
           review_content_digest = $6,
           updated_at = $7,
           payload_json = $8::jsonb
       WHERE id = $9 AND product_id = $10`,
      [
        input.updatedReview.finalStorySetRevisionId,
        input.updatedReview.finalStorySetContentDigest,
        input.updatedReview.finalReviewInputDigest,
        input.updatedReview.status,
        input.updatedReview.convergenceStatus,
        input.updatedReview.reviewContentDigest,
        input.updatedReview.updatedAt,
        JSON.stringify(input.updatedReview),
        input.reviewId,
        input.productId
      ]
    );
    if ((res.rowCount ?? 0) === 0) {
      throw new EpicIndependentReviewNotFoundError(input.reviewId, input.productId);
    }
    return input.updatedReview;
  }

  async getIndependentReview(
    reviewId: EpicIndependentReviewId,
    productId: ProductId
  ): Promise<EpicIndependentReview | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_independent_reviews
       WHERE id = $1 AND product_id = $2`,
      [reviewId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicIndependentReview>(res.rows[0].payload_json);
  }

  async getLatestIndependentReview(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicIndependentReview | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_independent_reviews
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY review_number DESC
       LIMIT 1`,
      [candidateId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicIndependentReview>(res.rows[0].payload_json);
  }

  async findIndependentReviewByIdempotencyKey(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    idempotencyKey: string
  ): Promise<EpicIndependentReview | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_independent_reviews
       WHERE candidate_id = $1 AND product_id = $2 AND idempotency_key = $3
       ORDER BY review_number DESC
       LIMIT 1`,
      [candidateId, productId, idempotencyKey]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicIndependentReview>(res.rows[0].payload_json);
  }

  async findIndependentReviewByInputDigest(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    storySetRevisionId: EpicStorySetRevisionId,
    reviewInputDigest: string
  ): Promise<EpicIndependentReview | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_independent_reviews
       WHERE candidate_id = $1
         AND product_id = $2
         AND (
           (initial_story_set_revision_id = $3 AND initial_review_input_digest = $4)
           OR
           (final_story_set_revision_id = $3 AND final_review_input_digest = $4)
         )
       ORDER BY review_number DESC
       LIMIT 1`,
      [candidateId, productId, storySetRevisionId, reviewInputDigest]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicIndependentReview>(res.rows[0].payload_json);
  }

  async listIndependentReviews(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicIndependentReview[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_independent_reviews
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY review_number DESC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<EpicIndependentReview>(r.payload_json));
  }

  async createAcceptanceContractRevision(
    revision: EpicAcceptanceContractRevision
  ): Promise<EpicAcceptanceContractRevision> {
    try {
      await this.db.query(
        `INSERT INTO epic_acceptance_contracts (
           id, contract_id, product_id, initiative_id, candidate_id,
           revision_number, supersedes_revision_id, idempotency_key,
           status, acceptance_contract_digest,
           final_integration_story_id, final_integration_story_hash,
           created_at, created_by, payload_json
         ) VALUES (
           $1, $2, $3, $4, $5,
           $6, $7, $8,
           $9, $10,
           $11, $12,
           $13, $14, $15::jsonb
         )`,
        [
          revision.id,
          revision.contractId,
          revision.productId,
          revision.initiativeId,
          revision.candidateId,
          revision.revisionNumber,
          revision.supersedesRevisionId ?? null,
          revision.idempotencyKey ?? null,
          revision.status,
          revision.acceptanceContractDigest,
          revision.finalIntegrationStory.story.id,
          revision.finalIntegrationStory.normativeContentHash,
          revision.createdAt,
          revision.createdBy,
          JSON.stringify(revision)
        ]
      );
      return revision;
    } catch (error) {
      if (isUniqueViolationError(error)) {
        throw new IdempotencyConflictError(revision.idempotencyKey ?? revision.id, revision.id);
      }
      throw error;
    }
  }

  async getAcceptanceContractRevision(
    revisionId: EpicAcceptanceContractRevisionId,
    productId: ProductId
  ): Promise<EpicAcceptanceContractRevision | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_acceptance_contracts
       WHERE id = $1 AND product_id = $2`,
      [revisionId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicAcceptanceContractRevision>(res.rows[0].payload_json);
  }

  async getLatestAcceptanceContractRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicAcceptanceContractRevision | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_acceptance_contracts
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY revision_number DESC
       LIMIT 1`,
      [candidateId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicAcceptanceContractRevision>(res.rows[0].payload_json);
  }

  async listAcceptanceContractRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicAcceptanceContractRevision[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_acceptance_contracts
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY revision_number DESC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<EpicAcceptanceContractRevision>(r.payload_json));
  }

  async findAcceptanceContractByIdempotencyKey(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    idempotencyKey: string
  ): Promise<EpicAcceptanceContractRevision | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_acceptance_contracts
       WHERE candidate_id = $1 AND product_id = $2 AND idempotency_key = $3
       ORDER BY revision_number DESC
       LIMIT 1`,
      [candidateId, productId, idempotencyKey]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicAcceptanceContractRevision>(res.rows[0].payload_json);
  }

  async approveCandidateAtomic(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly expectedCandidateVersion: number;
    readonly expectedCandidateDigest: string;
    readonly approvalRecord: EpicCandidateApprovalRecord;
    readonly updatedReadiness: EpicCompilationReadinessReport;
    readonly now: Instant;
  }): Promise<{
    readonly approval: EpicCandidateApprovalRecord;
    readonly candidate: EpicCompilationCandidate;
  }> {
    return this.db.transaction(async (client) => {
      const candidateRes = await client.query(
        `SELECT payload_json FROM epic_compilation_candidates
         WHERE id = $1 AND product_id = $2
         FOR UPDATE`,
        [input.candidateId, input.productId]
      );
      if (candidateRes.rows.length === 0) {
        throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
      }
      const candidate = parsePayload<EpicCompilationCandidate>(
        (candidateRes.rows[0] as unknown as PayloadRow).payload_json
      );
      if (candidate.version !== input.expectedCandidateVersion) {
        throw new EpicCandidateApprovalConflictError(
          input.candidateId,
          `Expected candidate version ${input.expectedCandidateVersion}, found ${candidate.version}`
        );
      }

      const activeRes = await client.query(
        `SELECT payload_json FROM epic_candidate_approvals
         WHERE candidate_id = $1 AND product_id = $2 AND status = 'ACTIVE'
         FOR UPDATE`,
        [input.candidateId, input.productId]
      );
      for (const row of activeRes.rows) {
        const active = parsePayload<EpicCandidateApprovalRecord>(
          (row as unknown as PayloadRow).payload_json
        );
        const superseded: EpicCandidateApprovalRecord = Object.freeze({
          ...active,
          status: 'SUPERSEDED' as const
        });
        await client.query(
          `UPDATE epic_candidate_approvals
           SET status = 'SUPERSEDED', payload_json = $1::jsonb
           WHERE id = $2`,
          [JSON.stringify(superseded), active.id]
        );
      }

      await client.query(
        `INSERT INTO epic_candidate_approvals (
           id, product_id, initiative_id, candidate_id,
           candidate_version, candidate_digest,
           acceptance_contract_revision_id, acceptance_contract_digest,
           actor_id, actor_type, decided_at, status, supersedes_approval_id, payload_json
         ) VALUES (
           $1, $2, $3, $4,
           $5, $6,
           $7, $8,
           $9, $10, $11, $12, $13, $14::jsonb
         )`,
        [
          input.approvalRecord.id,
          input.approvalRecord.productId,
          input.approvalRecord.initiativeId,
          input.approvalRecord.candidateId,
          input.approvalRecord.candidateVersion,
          input.approvalRecord.candidateDigest,
          input.approvalRecord.acceptanceContractRevisionId,
          input.approvalRecord.acceptanceContractDigest,
          input.approvalRecord.actor.id,
          input.approvalRecord.actor.actorType,
          input.approvalRecord.decidedAt,
          input.approvalRecord.status,
          input.approvalRecord.supersedesApprovalId ?? null,
          JSON.stringify(input.approvalRecord)
        ]
      );

      const restCandidate = { ...candidate };
      Reflect.deleteProperty(restCandidate, 'approvalStaleReason');
      const updatedCandidate: EpicCompilationCandidate = Object.freeze({
        ...restCandidate,
        lifecycleStatus: resolveCompiledLifecycleStatus(
          candidate.lifecycleStatus,
          input.updatedReadiness
        ),
        readiness: input.updatedReadiness,
        approvalStatus: 'approved',
        approvalRef: input.approvalRecord.id,
        candidateDigest: input.expectedCandidateDigest,
        updatedAt: input.now,
        version: candidate.version + 1
      });
      const persistedCandidate = await this.updateCandidateRow(client, updatedCandidate);
      return {
        approval: input.approvalRecord,
        candidate: persistedCandidate
      };
    });
  }

  async revokeCandidateApprovalAtomic(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly revokedApproval: EpicCandidateApprovalRecord;
    readonly staleReason: string;
    readonly now: Instant;
  }): Promise<{
    readonly approval: EpicCandidateApprovalRecord;
    readonly candidate: EpicCompilationCandidate;
  }> {
    return this.db.transaction(async (client) => {
      const candidateRes = await client.query(
        `SELECT payload_json FROM epic_compilation_candidates
         WHERE id = $1 AND product_id = $2
         FOR UPDATE`,
        [input.candidateId, input.productId]
      );
      if (candidateRes.rows.length === 0) {
        throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
      }
      const candidate = parsePayload<EpicCompilationCandidate>(
        (candidateRes.rows[0] as unknown as PayloadRow).payload_json
      );

      const updRes = await client.query(
        `UPDATE epic_candidate_approvals
         SET status = 'REVOKED', payload_json = $1::jsonb
         WHERE id = $2 AND candidate_id = $3 AND product_id = $4 AND status = 'ACTIVE'`,
        [
          JSON.stringify(input.revokedApproval),
          input.revokedApproval.id,
          input.candidateId,
          input.productId
        ]
      );
      if ((updRes.rowCount ?? 0) === 0) {
        throw new EpicCandidateApprovalNotFoundError(input.revokedApproval.id, input.productId);
      }

      const updatedCandidate: EpicCompilationCandidate = Object.freeze({
        ...candidate,
        approvalStatus: 'stale',
        approvalStaleReason: input.staleReason,
        updatedAt: input.now,
        version: candidate.version + 1
      });
      const persistedCandidate = await this.updateCandidateRow(client, updatedCandidate);
      return {
        approval: input.revokedApproval,
        candidate: persistedCandidate
      };
    });
  }

  async getLatestCandidateApproval(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicCandidateApprovalRecord | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_candidate_approvals
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY decided_at DESC
       LIMIT 1`,
      [candidateId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicCandidateApprovalRecord>(res.rows[0].payload_json);
  }

  async listCandidateApprovals(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicCandidateApprovalRecord[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_candidate_approvals
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY decided_at DESC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<EpicCandidateApprovalRecord>(r.payload_json));
  }

  async upsertExternalDesignAssetLocators(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly locators: readonly ExternalDesignAssetLocator[];
  }): Promise<readonly ExternalDesignAssetLocator[]> {
    return this.db.transaction(async (client) => {
      for (const loc of input.locators) {
        await client.query(
          `INSERT INTO epic_external_design_asset_locators (
             id, product_id, initiative_id, candidate_id,
             design_artifact_id, design_revision_id, asset_relative_path,
             expected_content_hash, pinned_at, payload_json
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
           ON CONFLICT (candidate_id, design_revision_id, asset_relative_path)
           DO UPDATE SET
             id = EXCLUDED.id,
             expected_content_hash = EXCLUDED.expected_content_hash,
             pinned_at = EXCLUDED.pinned_at,
             payload_json = EXCLUDED.payload_json`,
          [
            loc.id,
            loc.productId,
            loc.initiativeId,
            loc.candidateId,
            loc.designArtifactId,
            loc.designRevisionId,
            loc.assetRelativePath,
            loc.expectedContentHash,
            loc.pinnedAt,
            JSON.stringify(loc)
          ]
        );
      }
      const res = await client.query<PayloadRow>(
        `SELECT payload_json FROM epic_external_design_asset_locators
         WHERE candidate_id = $1 AND product_id = $2
         ORDER BY asset_relative_path ASC`,
        [input.candidateId, input.productId]
      );
      return res.rows.map((r) => parsePayload<ExternalDesignAssetLocator>(r.payload_json));
    });
  }

  async listExternalDesignAssetLocators(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly ExternalDesignAssetLocator[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_external_design_asset_locators
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY asset_relative_path ASC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<ExternalDesignAssetLocator>(r.payload_json));
  }

  async saveApprovedSourceDisclosureExcerpt(
    excerpt: ApprovedSourceDisclosureExcerpt
  ): Promise<ApprovedSourceDisclosureExcerpt> {
    await this.db.query(
      `INSERT INTO epic_approved_source_excerpts (
         id, product_id, initiative_id, candidate_id,
         source_id, source_revision_id, excerpt_hash, approved_at, payload_json
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
      [
        excerpt.id,
        excerpt.productId,
        excerpt.initiativeId,
        excerpt.candidateId,
        excerpt.sourceId,
        excerpt.sourceRevisionId,
        excerpt.excerptHash,
        excerpt.approvedAt,
        JSON.stringify(excerpt)
      ]
    );
    return excerpt;
  }

  async listApprovedSourceDisclosureExcerpts(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly ApprovedSourceDisclosureExcerpt[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_approved_source_excerpts
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY approved_at DESC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<ApprovedSourceDisclosureExcerpt>(r.payload_json));
  }

  async saveHandoffPackage(record: EpicHandoffPackageRecord): Promise<EpicHandoffPackageRecord> {
    await this.db.query(
      `INSERT INTO epic_handoff_packages (
         id, product_id, initiative_id, candidate_id,
         candidate_version, package_version, package_kind, is_export_ready,
         package_digest, archive_object_key, archive_sha256, archive_byte_count,
         disclosure_preview_digest, rendered_at, rendered_by, payload_json
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb)`,
      [
        record.id,
        record.productId,
        record.initiativeId,
        record.candidateId,
        record.candidateVersion,
        record.packageVersion,
        record.packageKind,
        record.isExportReady,
        record.packageDigest,
        record.archiveObjectKey,
        record.archiveSha256,
        record.archiveByteCount,
        record.disclosurePreviewDigest,
        record.renderedAt,
        record.renderedBy,
        JSON.stringify(record)
      ]
    );
    return record;
  }

  async getHandoffPackage(
    packageId: EpicHandoffPackageId,
    productId: ProductId
  ): Promise<EpicHandoffPackageRecord | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_handoff_packages
       WHERE id = $1 AND product_id = $2`,
      [packageId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicHandoffPackageRecord>(res.rows[0].payload_json);
  }

  async getHandoffPackageByDigest(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    packageDigest: string
  ): Promise<EpicHandoffPackageRecord | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_handoff_packages
       WHERE candidate_id = $1 AND product_id = $2 AND package_digest = $3`,
      [candidateId, productId, packageDigest]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicHandoffPackageRecord>(res.rows[0].payload_json);
  }

  async listHandoffPackages(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicHandoffPackageRecord[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_handoff_packages
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY package_version DESC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<EpicHandoffPackageRecord>(r.payload_json));
  }

  async getNextHandoffPackageVersion(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<number> {
    const res = await this.db.query<{ max_ver: number | null }>(
      `SELECT MAX(package_version) AS max_ver FROM epic_handoff_packages
       WHERE candidate_id = $1 AND product_id = $2`,
      [candidateId, productId]
    );
    const maxVer = res.rows[0]?.max_ver ?? 0;
    return Number(maxVer) + 1;
  }

  async saveEpicExportRun(run: EpicExportRun): Promise<EpicExportRun> {
    await this.db.query(
      `INSERT INTO epic_export_runs (
         id, product_id, initiative_id, candidate_id, candidate_version,
         candidate_digest, handoff_package_digest, disclosure_preview_digest,
         conflict_preview_digest, operation_mode, status,
         target_repository_id, target_container, target_commit_sha,
         seed_evidence_id, seed_evidence_digest,
         authorized_by, authorized_at, all_required_mappings_verified, payload_json
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20::jsonb)`,
      [
        run.id,
        run.scope.productId,
        run.scope.initiativeId,
        run.candidateId,
        run.candidateVersion,
        run.candidateDigest,
        run.handoffPackageDigest,
        run.disclosurePreviewDigest,
        run.conflictPreviewDigest ?? null,
        run.operationMode,
        run.status,
        run.targetRepositoryId ?? null,
        run.targetContainer,
        run.targetCommitSha ?? null,
        run.seedEvidenceId ?? null,
        run.seedEvidenceDigest ?? null,
        run.authorizedBy,
        run.authorizedAt,
        run.allRequiredMappingsVerified,
        JSON.stringify(run)
      ]
    );
    return run;
  }

  async getEpicExportRun(
    runId: EpicExportRunId,
    productId: ProductId
  ): Promise<EpicExportRun | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_export_runs
       WHERE id = $1 AND product_id = $2`,
      [runId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<EpicExportRun>(res.rows[0].payload_json);
  }

  async listEpicExportRuns(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicExportRun[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_export_runs
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY authorized_at DESC, id DESC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<EpicExportRun>(r.payload_json));
  }

  async saveSdlcBatchManifest(record: SdlcBatchManifestRecord): Promise<SdlcBatchManifestRecord> {
    await this.db.query(
      `INSERT INTO epic_sdlc_batch_manifests (
         id, product_id, initiative_id, candidate_id, candidate_version,
         manifest_version, manifest_digest, handoff_package_id, handoff_package_version,
         latest_export_run_id, excluded_tracking_issue_number,
         excluded_human_gate_or_tracker_issue_numbers,
         candidate_digest, handoff_package_digest, schema_version,
         created_at, created_by, payload_json
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14, $15, $16, $17, $18::jsonb)`,
      [
        record.id,
        record.productId,
        record.initiativeId,
        record.candidateId,
        record.candidateVersion,
        record.manifestVersion,
        record.manifestDigest,
        record.handoffPackageId ?? null,
        record.handoffPackageVersion ?? null,
        record.latestExportRunId ?? null,
        record.excludedTrackingIssueNumber ?? null,
        record.excludedHumanGateOrTrackerIssueNumbers !== undefined
          ? JSON.stringify(record.excludedHumanGateOrTrackerIssueNumbers)
          : null,
        record.manifest.candidateDigest,
        record.manifest.handoffPackageDigest,
        record.manifest.schemaVersion,
        record.createdAt,
        record.createdBy,
        JSON.stringify(record)
      ]
    );
    return record;
  }

  async getSdlcBatchManifest(
    manifestId: SdlcBatchManifestId,
    productId: ProductId
  ): Promise<SdlcBatchManifestRecord | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_sdlc_batch_manifests
       WHERE id = $1 AND product_id = $2`,
      [manifestId, productId]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<SdlcBatchManifestRecord>(res.rows[0].payload_json);
  }

  async getSdlcBatchManifestByDigest(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    manifestDigest: string
  ): Promise<SdlcBatchManifestRecord | undefined> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_sdlc_batch_manifests
       WHERE candidate_id = $1 AND product_id = $2 AND manifest_digest = $3`,
      [candidateId, productId, manifestDigest]
    );
    if (res.rows.length === 0) return undefined;
    return parsePayload<SdlcBatchManifestRecord>(res.rows[0].payload_json);
  }

  async listSdlcBatchManifests(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly SdlcBatchManifestRecord[]> {
    const res = await this.db.query<PayloadRow>(
      `SELECT payload_json FROM epic_sdlc_batch_manifests
       WHERE candidate_id = $1 AND product_id = $2
       ORDER BY manifest_version DESC, created_at DESC`,
      [candidateId, productId]
    );
    return res.rows.map((r) => parsePayload<SdlcBatchManifestRecord>(r.payload_json));
  }

  async getNextSdlcBatchManifestVersion(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<number> {
    const res = await this.db.query<{ max_ver: number | null }>(
      `SELECT MAX(manifest_version) AS max_ver FROM epic_sdlc_batch_manifests
       WHERE candidate_id = $1 AND product_id = $2`,
      [candidateId, productId]
    );
    return (res.rows[0]?.max_ver ?? 0) + 1;
  }
}
