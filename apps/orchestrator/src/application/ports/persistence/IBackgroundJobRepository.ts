import type {
  ActorId,
  BackgroundJob,
  BackgroundJobAttempt,
  BackgroundJobId,
  ContextManifestId,
  DiscoverySession,
  DiscoverySessionId,
  DiscoverySessionStatus,
  IdempotencyKey,
  InitiativeId,
  Instant,
  JobAttemptId,
  JobInputManifest,
  JobKind,
  JobProgress,
  JobResultReference,
  JobStageCheckpoint,
  JobStatus,
  PlanningScope,
  ProductId,
  SourceRevisionId,
  TypedJobFailure,
  WaitingJobStatus
} from '@solutions-studio/domain';

export class DiscoverySessionNotFoundError extends Error {
  constructor(public readonly sessionId: string) {
    super(`Discovery session '${sessionId}' was not found`);
    this.name = 'DiscoverySessionNotFoundError';
  }
}

export class BackgroundJobNotFoundError extends Error {
  constructor(public readonly jobId: string) {
    super(`Background job '${jobId}' was not found`);
    this.name = 'BackgroundJobNotFoundError';
  }
}

export interface DiscoverySessionFilter {
  readonly initiativeId?: InitiativeId;
  readonly status?: DiscoverySessionStatus;
  readonly limit?: number;
}

export interface BackgroundJobFilter {
  readonly sessionId?: DiscoverySessionId;
  readonly initiativeId?: InitiativeId;
  readonly kind?: JobKind;
  readonly status?: JobStatus;
  readonly limit?: number;
}

export interface CreateSessionAndJobAtomicInput {
  readonly session: DiscoverySession;
  readonly job: BackgroundJob;
}

export interface CreateSessionAndJobAtomicResult {
  readonly session: DiscoverySession;
  readonly job: BackgroundJob;
  readonly idempotentReplay: boolean;
}

export interface AttachJobToSessionAtomicInput {
  readonly sessionId: DiscoverySessionId;
  readonly productId: ProductId;
  readonly job: BackgroundJob;
  readonly featureIntentSummary?: string;
  readonly featureIntentDigest?: string;
  readonly featureIntentSourceRevisionId?: SourceRevisionId;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
}

export interface CreateJobWithIdempotencyResult {
  readonly job: BackgroundJob;
  readonly idempotentReplay: boolean;
}

export interface ClaimNextQueuedJobInput {
  readonly workerId: string;
  readonly attemptId: JobAttemptId;
  readonly now: Instant;
  readonly leaseExpiresAt: Instant;
  readonly allowedKinds?: readonly JobKind[];
}

export interface FencedJobWriteBase {
  readonly jobId: BackgroundJobId;
  readonly productId: ProductId;
  readonly attemptId: JobAttemptId;
  readonly workerId: string;
  readonly now: Instant;
}

export interface RenewJobLeaseInput extends FencedJobWriteBase {
  readonly leaseExpiresAt: Instant;
}

export interface UpdateJobProgressInput extends FencedJobWriteBase {
  readonly progress: JobProgress;
}

export interface CommitJobCheckpointInput extends FencedJobWriteBase {
  readonly checkpoint: JobStageCheckpoint;
  readonly progress: JobProgress;
  readonly resultRefs?: readonly JobResultReference[];
}

export interface TransitionJobToWaitingInput extends FencedJobWriteBase {
  readonly waitingStatus?: WaitingJobStatus;
  readonly checkpoint?: JobStageCheckpoint;
  readonly progress: JobProgress;
  readonly waitingReason: string;
  readonly resultRefs?: readonly JobResultReference[];
}

export interface CompleteJobSucceededInput extends FencedJobWriteBase {
  readonly checkpoint?: JobStageCheckpoint;
  readonly progress: JobProgress;
  readonly resultRefs: readonly JobResultReference[];
}

export interface FailOrRetryJobInput extends FencedJobWriteBase {
  readonly failure: TypedJobFailure;
  readonly retryAt?: Instant;
}

export interface RequestJobCancellationInput {
  readonly jobId: BackgroundJobId;
  readonly productId: ProductId;
  readonly actorId: ActorId;
  readonly now: Instant;
  readonly reason?: string;
}

export interface FinalizeJobCancelledInput extends FencedJobWriteBase {
  readonly reason?: string;
}

export interface ResumeJobInput {
  readonly jobId: BackgroundJobId;
  readonly productId: ProductId;
  readonly actorId: ActorId;
  readonly now: Instant;
  readonly rationale: string;
  readonly decisionRef?: string;
  readonly invalidateStageKeys?: readonly string[];
  readonly updatedInputManifest?: JobInputManifest;
}

export interface RecoverExpiredLeasesInput {
  readonly now: Instant;
  readonly recoveryReason: string;
}

export interface IBackgroundJobRepository {
  createSessionAndJobAtomic(
    input: CreateSessionAndJobAtomicInput
  ): Promise<CreateSessionAndJobAtomicResult>;

  attachJobToSessionAtomic(
    input: AttachJobToSessionAtomicInput
  ): Promise<CreateSessionAndJobAtomicResult>;

  findJobByIdempotencyKey(
    scope: PlanningScope,
    kind: JobKind,
    idempotencyKey: IdempotencyKey
  ): Promise<BackgroundJob | undefined>;

  createJobWithIdempotency(job: BackgroundJob): Promise<CreateJobWithIdempotencyResult>;

  getDiscoverySession(
    sessionId: DiscoverySessionId,
    productId: ProductId
  ): Promise<DiscoverySession | undefined>;

  listDiscoverySessions(
    productId: ProductId,
    filter?: DiscoverySessionFilter
  ): Promise<readonly DiscoverySession[]>;

  getJob(jobId: BackgroundJobId, productId: ProductId): Promise<BackgroundJob | undefined>;

  listJobs(productId: ProductId, filter?: BackgroundJobFilter): Promise<readonly BackgroundJob[]>;

  listJobAttempts(
    jobId: BackgroundJobId,
    productId: ProductId
  ): Promise<readonly BackgroundJobAttempt[]>;

  claimNextQueuedJob(input: ClaimNextQueuedJobInput): Promise<BackgroundJob | undefined>;

  renewJobLease(input: RenewJobLeaseInput): Promise<BackgroundJob>;

  updateJobProgress(input: UpdateJobProgressInput): Promise<BackgroundJob>;

  commitJobCheckpoint(input: CommitJobCheckpointInput): Promise<BackgroundJob>;

  transitionJobToWaitingForDecision(input: TransitionJobToWaitingInput): Promise<BackgroundJob>;

  transitionJobToWaiting(
    input: TransitionJobToWaitingInput & { readonly waitingStatus: WaitingJobStatus }
  ): Promise<BackgroundJob>;

  completeJobSucceeded(input: CompleteJobSucceededInput): Promise<BackgroundJob>;

  failOrRetryJob(input: FailOrRetryJobInput): Promise<BackgroundJob>;

  requestJobCancellation(input: RequestJobCancellationInput): Promise<BackgroundJob>;

  finalizeJobCancelled(input: FinalizeJobCancelledInput): Promise<BackgroundJob>;

  resumeJob(input: ResumeJobInput): Promise<BackgroundJob>;

  recoverExpiredLeases(input: RecoverExpiredLeasesInput): Promise<readonly BackgroundJob[]>;
}
