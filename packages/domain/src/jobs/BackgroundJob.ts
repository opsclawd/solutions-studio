import type { ActorId, Instant, SourceId, SourceRevisionId } from '../requirements/ids.js';
import type {
  ContextManifestId,
  DesignArtifactRevisionId,
  RegisteredRepositoryId,
  RepositorySnapshotId
} from '../product/ids.js';
import type { ConfirmedDesignObservation } from '../discovery/ConfirmedDesignObservation.js';
import type { FounderDecisionId } from '../discovery/ids.js';
import { CONTEXT_OPERATION_TYPES } from '../product/ContextManifest.js';
import type { PlanningScope } from '../product/Scope.js';
import { isLegacyScope, validatePlanningScope } from '../product/Scope.js';
import { LegacyScopeAssignmentError } from '../product/errors.js';
import type { BackgroundJobId, IdempotencyKey, JobAttemptId } from './ids.js';
import {
  InvalidJobCheckpointError,
  InvalidJobInputManifestError,
  InvalidJobStateTransitionError
} from './errors.js';

const SHA256_LOWERCASE_REGEX = /^[0-9a-f]{64}$/;

export const JOB_KINDS = CONTEXT_OPERATION_TYPES;
export type JobKind = (typeof JOB_KINDS)[number];

export const JOB_STATUSES = [
  'queued',
  'running',
  'waiting-for-decision',
  'waiting-for-design',
  'waiting-for-bootstrap-evidence',
  'succeeded',
  'failed',
  'cancelled'
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const WAITING_JOB_STATUSES = [
  'waiting-for-decision',
  'waiting-for-design',
  'waiting-for-bootstrap-evidence'
] as const;
export type WaitingJobStatus = (typeof WAITING_JOB_STATUSES)[number];

export const JOB_FAILURE_CATEGORIES = [
  'timeout',
  'quota-exceeded',
  'provider-error',
  'validation-error',
  'scope-violation',
  'stale-ownership',
  'cancelled',
  'checkpoint-corruption',
  'dependency-unavailable',
  'internal-error'
] as const;
export type JobFailureCategory = (typeof JOB_FAILURE_CATEGORIES)[number];

export const JOB_RESULT_REFERENCE_KINDS = [
  'source-revision',
  'context-manifest',
  'discovery-session',
  'requirement-revision',
  'candidate-finding',
  'baseline',
  'projection',
  'story-set',
  'decision-batch',
  'feature-extraction-run',
  'feature-candidate',
  'capability-alignment-run',
  'feature-alignment',
  'priority-proposal-run',
  'feature-priority',
  'feature-dependency-edge',
  'roadmap-generation-run',
  'roadmap-revision',
  'roadmap-epic',
  'clarification-proposal',
  'epic-compilation-candidate',
  'epic-stage-output',
  'epic-behavioral-spec',
  'epic-architecture-foundation',
  'epic-shared-solution-design',
  'epic-design-brief',
  'epic-visual-intent-contract',
  'epic-conditional-artifact-plan',
  'epic-story-set',
  'epic-independent-review',
  'greenfield-seed-evidence'
] as const;
export type JobResultReferenceKind = (typeof JOB_RESULT_REFERENCE_KINDS)[number];

export const JOB_STAGE_CHECKPOINT_STATUSES = [
  'completed',
  'skipped',
  'waiting-for-decision',
  'waiting-for-design',
  'waiting-for-bootstrap-evidence',
  'invalidated'
] as const;
export type JobStageCheckpointStatus = (typeof JOB_STAGE_CHECKPOINT_STATUSES)[number];

export const JOB_ATTEMPT_OUTCOMES = [
  'active',
  'succeeded',
  'waiting-for-decision',
  'waiting-for-design',
  'waiting-for-bootstrap-evidence',
  'failed',
  'cancelled',
  'recovered'
] as const;
export type JobAttemptOutcome = (typeof JOB_ATTEMPT_OUTCOMES)[number];

export const MAX_JOB_ATTEMPTS_HARD_CAP = 10;
export const DEFAULT_MAX_JOB_ATTEMPTS = 3;
export const MAX_JOB_FAILURE_MESSAGE_LENGTH = 500;
export const MAX_JOB_SUMMARY_LENGTH = 500;
export const MAX_JOB_PARAMETERS_SUMMARY_LENGTH = 1000;

export interface JobModelRuntime {
  readonly providerId?: string;
  readonly modelId?: string;
}

export interface JobCompilationConfig {
  readonly featureIntentSourceId?: SourceId;
  readonly featureIntentSourceRevisionId?: SourceRevisionId;
  readonly repositoryId?: RegisteredRepositoryId;
  readonly repositorySnapshotId?: RepositorySnapshotId;
  readonly requiredSourceIds?: readonly SourceId[];
  readonly excludedSourceIds?: readonly SourceId[];
  readonly selectedSourceRevisionIds?: Readonly<Record<string, SourceRevisionId>>;
  readonly productDesignSystemRevisionId?: DesignArtifactRevisionId;
  readonly initiativeDesignPackageRevisionId?: DesignArtifactRevisionId;
  readonly requireDesignArtifacts?: boolean;
  readonly requireRepositorySnapshot?: boolean;
  readonly confirmedDesignObservations?: readonly ConfirmedDesignObservation[];
  readonly pauseForDecisions?: boolean;
  readonly reconciliationMode?: 'standard' | 'iterative-reconciliation';
  readonly decisionIds?: readonly FounderDecisionId[];
}

export type JobRoadmapConfig =
  | {
      readonly operation: 'feature-inventory-extraction';
      readonly sourceIds?: readonly SourceId[];
      readonly excludedSourceIds?: readonly SourceId[];
      readonly selectedSourceRevisionIds?: Readonly<Record<string, SourceRevisionId>>;
      readonly maxChunkBytes?: number;
      readonly forceReextract?: boolean;
    }
  | {
      readonly operation: 'capability-backlog-alignment';
      readonly repositoryId?: RegisteredRepositoryId;
      readonly repositorySnapshotId?: RepositorySnapshotId;
      readonly featureIds?: readonly string[];
      readonly forceRealign?: boolean;
    }
  | {
      readonly operation: 'feature-priority-and-dependency-proposal';
      readonly goalIds?: readonly string[];
      readonly featureIds?: readonly string[];
      readonly forceRepropose?: boolean;
    }
  | {
      readonly operation: 'roadmap-generation';
      readonly featureIds?: readonly string[];
      readonly repositoryIds?: readonly string[];
      readonly forceRegenerate?: boolean;
      readonly targetWaveCount?: number;
    };

export interface JobEpicCompilationConfig {
  readonly candidateId?: string;
  readonly targetMode?: 'registered-execution' | 'greenfield-planning-only';
  readonly designBranchMode?: 'no-design' | 'design-first' | 'design-brief-return';
  readonly approvedBaselineId?: string;
  readonly stageInputDigests?: Readonly<Record<string, string>>;
}

export interface JobInputManifest {
  readonly operationType: JobKind;
  readonly scope: PlanningScope;
  readonly sessionId?: string;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly inputDigest: string;
  readonly parametersSummary: string;
  readonly modelRuntime?: JobModelRuntime;
  readonly compilationConfig?: JobCompilationConfig;
  readonly roadmapConfig?: JobRoadmapConfig;
  readonly epicCompilationConfig?: JobEpicCompilationConfig;
}

export interface JobResultReference {
  readonly kind: JobResultReferenceKind;
  readonly id: string;
  readonly digest?: string;
  readonly revision?: number;
  readonly label?: string;
}

export interface JobStageCheckpoint {
  readonly stageKey: string;
  readonly stageOrder: number;
  readonly status: JobStageCheckpointStatus;
  readonly attemptId: JobAttemptId;
  readonly committedAt: Instant;
  readonly outputDigest: string;
  readonly resultRefs: readonly JobResultReference[];
  readonly summary: string;
}

export interface JobProgress {
  readonly currentStageKey: string;
  readonly currentStageLabel: string;
  readonly completedStages: number;
  readonly totalStages: number;
  readonly percent: number;
  readonly message: string;
  readonly updatedAt: Instant;
}

export interface TypedJobFailure {
  readonly category: JobFailureCategory;
  readonly code: string;
  readonly message: string;
  readonly retryable: boolean;
  readonly stageKey?: string;
  readonly attemptId?: JobAttemptId;
  readonly retryAfterSeconds?: number;
  readonly occurredAt: Instant;
}

export interface BackgroundJobAttempt {
  readonly attemptId: JobAttemptId;
  readonly jobId: BackgroundJobId;
  readonly attemptNumber: number;
  readonly workerId: string;
  readonly startedAt: Instant;
  readonly endedAt?: Instant;
  readonly outcome: JobAttemptOutcome;
  readonly failure?: TypedJobFailure;
}

export interface BackgroundJob {
  readonly id: BackgroundJobId;
  readonly kind: JobKind;
  readonly scope: PlanningScope;
  readonly sessionId?: string;
  readonly status: JobStatus;
  readonly idempotencyKey?: IdempotencyKey;
  readonly inputManifest: JobInputManifest;
  readonly attemptCount: number;
  readonly maxAttempts: number;
  readonly currentAttemptId?: JobAttemptId;
  readonly claimedByWorkerId?: string;
  readonly leaseExpiresAt?: Instant;
  readonly nextEligibleAt?: Instant;
  readonly cancelRequestedAt?: Instant;
  readonly cancelRequestedBy?: ActorId;
  readonly cancelReason?: string;
  readonly checkpoints: readonly JobStageCheckpoint[];
  readonly progress: JobProgress;
  readonly resultRefs: readonly JobResultReference[];
  readonly waitingReason?: string;
  readonly failure?: TypedJobFailure;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
  readonly startedAt?: Instant;
  readonly completedAt?: Instant;
  readonly version: number;
}

const VALID_JOB_TRANSITIONS: Readonly<Record<JobStatus, readonly JobStatus[]>> = Object.freeze({
  queued: ['running', 'cancelled'],
  running: [
    'waiting-for-decision',
    'waiting-for-design',
    'waiting-for-bootstrap-evidence',
    'succeeded',
    'queued',
    'failed',
    'cancelled'
  ],
  'waiting-for-decision': ['queued', 'cancelled'],
  'waiting-for-design': ['queued', 'cancelled'],
  'waiting-for-bootstrap-evidence': ['queued', 'cancelled'],
  failed: ['queued'],
  succeeded: [],
  cancelled: []
});

export function isWaitingJobStatus(status: JobStatus): status is WaitingJobStatus {
  return (
    status === 'waiting-for-decision' ||
    status === 'waiting-for-design' ||
    status === 'waiting-for-bootstrap-evidence'
  );
}

export function isTerminalJobStatus(status: JobStatus): boolean {
  return status === 'succeeded' || status === 'cancelled';
}

export function canCancelJob(status: JobStatus): boolean {
  return status === 'queued' || status === 'running' || isWaitingJobStatus(status);
}

export function canResumeJob(status: JobStatus): boolean {
  return isWaitingJobStatus(status) || status === 'failed';
}

export function assertValidJobTransition(
  jobId: string,
  fromStatus: JobStatus,
  toStatus: JobStatus
): void {
  const allowed = VALID_JOB_TRANSITIONS[fromStatus];
  if (!allowed || !allowed.includes(toStatus)) {
    throw new InvalidJobStateTransitionError(jobId, fromStatus, toStatus);
  }
}

export function assertNonLegacyJobScope(scope: PlanningScope): PlanningScope {
  const validated = validatePlanningScope(scope);
  if (isLegacyScope(validated)) {
    throw new LegacyScopeAssignmentError(
      'Background jobs and discovery sessions require a non-legacy product or initiative scope'
    );
  }
  return validated;
}

export function computeJobProgressPercent(completedStages: number, totalStages: number): number {
  if (totalStages <= 0) {
    return 0;
  }
  const boundedCompleted = Math.max(0, Math.min(completedStages, totalStages));
  return Math.round((boundedCompleted / totalStages) * 100);
}

export function createJobInputManifest(input: {
  readonly operationType: JobKind;
  readonly scope: PlanningScope;
  readonly sessionId?: string;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly inputDigest: string;
  readonly parametersSummary: string;
  readonly modelRuntime?: JobModelRuntime;
  readonly compilationConfig?: JobCompilationConfig;
  readonly roadmapConfig?: JobRoadmapConfig;
  readonly epicCompilationConfig?: JobEpicCompilationConfig;
}): JobInputManifest {
  const scope = assertNonLegacyJobScope(input.scope);

  if (!SHA256_LOWERCASE_REGEX.test(input.inputDigest)) {
    throw new InvalidJobInputManifestError(
      'inputDigest must be a lowercase 64-char SHA-256 hex digest'
    );
  }

  if (
    (input.contextManifestId && !input.contextManifestHash) ||
    (!input.contextManifestId && input.contextManifestHash)
  ) {
    throw new InvalidJobInputManifestError(
      'contextManifestId and contextManifestHash must both be provided when pinning a context manifest'
    );
  }

  if (input.contextManifestHash && !SHA256_LOWERCASE_REGEX.test(input.contextManifestHash)) {
    throw new InvalidJobInputManifestError(
      'contextManifestHash must be a lowercase 64-char SHA-256 hex digest'
    );
  }

  const trimmedSummary = input.parametersSummary.trim();
  if (trimmedSummary.length > MAX_JOB_PARAMETERS_SUMMARY_LENGTH) {
    throw new InvalidJobInputManifestError(
      `parametersSummary must not exceed ${MAX_JOB_PARAMETERS_SUMMARY_LENGTH} characters`
    );
  }

  return Object.freeze({
    operationType: input.operationType,
    scope,
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    ...(input.contextManifestId ? { contextManifestId: input.contextManifestId } : {}),
    ...(input.contextManifestHash ? { contextManifestHash: input.contextManifestHash } : {}),
    inputDigest: input.inputDigest,
    parametersSummary: trimmedSummary,
    ...(input.modelRuntime
      ? {
          modelRuntime: Object.freeze({
            ...(input.modelRuntime.providerId ? { providerId: input.modelRuntime.providerId } : {}),
            ...(input.modelRuntime.modelId ? { modelId: input.modelRuntime.modelId } : {})
          })
        }
      : {}),
    ...(input.compilationConfig
      ? {
          compilationConfig: Object.freeze({
            ...(input.compilationConfig.featureIntentSourceId
              ? { featureIntentSourceId: input.compilationConfig.featureIntentSourceId }
              : {}),
            ...(input.compilationConfig.featureIntentSourceRevisionId
              ? {
                  featureIntentSourceRevisionId:
                    input.compilationConfig.featureIntentSourceRevisionId
                }
              : {}),
            ...(input.compilationConfig.repositoryId
              ? { repositoryId: input.compilationConfig.repositoryId }
              : {}),
            ...(input.compilationConfig.repositorySnapshotId
              ? { repositorySnapshotId: input.compilationConfig.repositorySnapshotId }
              : {}),
            ...(input.compilationConfig.requiredSourceIds
              ? {
                  requiredSourceIds: Object.freeze([...input.compilationConfig.requiredSourceIds])
                }
              : {}),
            ...(input.compilationConfig.excludedSourceIds
              ? {
                  excludedSourceIds: Object.freeze([...input.compilationConfig.excludedSourceIds])
                }
              : {}),
            ...(input.compilationConfig.selectedSourceRevisionIds
              ? {
                  selectedSourceRevisionIds: Object.freeze({
                    ...input.compilationConfig.selectedSourceRevisionIds
                  })
                }
              : {}),
            ...(input.compilationConfig.productDesignSystemRevisionId
              ? {
                  productDesignSystemRevisionId:
                    input.compilationConfig.productDesignSystemRevisionId
                }
              : {}),
            ...(input.compilationConfig.initiativeDesignPackageRevisionId
              ? {
                  initiativeDesignPackageRevisionId:
                    input.compilationConfig.initiativeDesignPackageRevisionId
                }
              : {}),
            ...(input.compilationConfig.requireDesignArtifacts !== undefined
              ? {
                  requireDesignArtifacts: input.compilationConfig.requireDesignArtifacts
                }
              : {}),
            ...(input.compilationConfig.requireRepositorySnapshot !== undefined
              ? {
                  requireRepositorySnapshot: input.compilationConfig.requireRepositorySnapshot
                }
              : {}),
            ...(input.compilationConfig.confirmedDesignObservations
              ? {
                  confirmedDesignObservations: Object.freeze(
                    input.compilationConfig.confirmedDesignObservations.map((obs) =>
                      Object.freeze({ ...obs })
                    )
                  )
                }
              : {}),
            ...(input.compilationConfig.pauseForDecisions !== undefined
              ? {
                  pauseForDecisions: input.compilationConfig.pauseForDecisions
                }
              : {}),
            ...(input.compilationConfig.reconciliationMode !== undefined
              ? {
                  reconciliationMode: input.compilationConfig.reconciliationMode
                }
              : {}),
            ...(input.compilationConfig.decisionIds
              ? {
                  decisionIds: Object.freeze([...input.compilationConfig.decisionIds])
                }
              : {})
          })
        }
      : {}),
    ...(input.roadmapConfig
      ? {
          roadmapConfig:
            input.roadmapConfig.operation === 'feature-inventory-extraction'
              ? Object.freeze({
                  operation: 'feature-inventory-extraction' as const,
                  ...(input.roadmapConfig.sourceIds
                    ? { sourceIds: Object.freeze([...input.roadmapConfig.sourceIds]) }
                    : {}),
                  ...(input.roadmapConfig.excludedSourceIds
                    ? {
                        excludedSourceIds: Object.freeze([...input.roadmapConfig.excludedSourceIds])
                      }
                    : {}),
                  ...(input.roadmapConfig.selectedSourceRevisionIds
                    ? {
                        selectedSourceRevisionIds: Object.freeze({
                          ...input.roadmapConfig.selectedSourceRevisionIds
                        })
                      }
                    : {}),
                  ...(input.roadmapConfig.maxChunkBytes !== undefined
                    ? { maxChunkBytes: input.roadmapConfig.maxChunkBytes }
                    : {}),
                  ...(input.roadmapConfig.forceReextract !== undefined
                    ? { forceReextract: input.roadmapConfig.forceReextract }
                    : {})
                })
              : input.roadmapConfig.operation === 'capability-backlog-alignment'
                ? Object.freeze({
                    operation: 'capability-backlog-alignment' as const,
                    ...(input.roadmapConfig.repositoryId !== undefined
                      ? { repositoryId: input.roadmapConfig.repositoryId }
                      : {}),
                    ...(input.roadmapConfig.repositorySnapshotId !== undefined
                      ? { repositorySnapshotId: input.roadmapConfig.repositorySnapshotId }
                      : {}),
                    ...(input.roadmapConfig.featureIds
                      ? { featureIds: Object.freeze([...input.roadmapConfig.featureIds]) }
                      : {}),
                    ...(input.roadmapConfig.forceRealign !== undefined
                      ? { forceRealign: input.roadmapConfig.forceRealign }
                      : {})
                  })
                : input.roadmapConfig.operation === 'feature-priority-and-dependency-proposal'
                  ? Object.freeze({
                      operation: 'feature-priority-and-dependency-proposal' as const,
                      ...(input.roadmapConfig.goalIds
                        ? { goalIds: Object.freeze([...input.roadmapConfig.goalIds]) }
                        : {}),
                      ...(input.roadmapConfig.featureIds
                        ? { featureIds: Object.freeze([...input.roadmapConfig.featureIds]) }
                        : {}),
                      ...(input.roadmapConfig.forceRepropose !== undefined
                        ? { forceRepropose: input.roadmapConfig.forceRepropose }
                        : {})
                    })
                  : Object.freeze({
                      operation: 'roadmap-generation' as const,
                      ...(input.roadmapConfig.featureIds
                        ? { featureIds: Object.freeze([...input.roadmapConfig.featureIds]) }
                        : {}),
                      ...(input.roadmapConfig.repositoryIds
                        ? { repositoryIds: Object.freeze([...input.roadmapConfig.repositoryIds]) }
                        : {}),
                      ...(input.roadmapConfig.forceRegenerate !== undefined
                        ? { forceRegenerate: input.roadmapConfig.forceRegenerate }
                        : {}),
                      ...(input.roadmapConfig.targetWaveCount !== undefined
                        ? { targetWaveCount: input.roadmapConfig.targetWaveCount }
                        : {})
                    })
        }
      : {}),
    ...(input.epicCompilationConfig
      ? {
          epicCompilationConfig: Object.freeze({
            ...(input.epicCompilationConfig.candidateId
              ? { candidateId: input.epicCompilationConfig.candidateId }
              : {}),
            ...(input.epicCompilationConfig.targetMode
              ? { targetMode: input.epicCompilationConfig.targetMode }
              : {}),
            ...(input.epicCompilationConfig.designBranchMode
              ? { designBranchMode: input.epicCompilationConfig.designBranchMode }
              : {}),
            ...(input.epicCompilationConfig.approvedBaselineId
              ? { approvedBaselineId: input.epicCompilationConfig.approvedBaselineId }
              : {}),
            ...(input.epicCompilationConfig.stageInputDigests
              ? {
                  stageInputDigests: Object.freeze({
                    ...input.epicCompilationConfig.stageInputDigests
                  })
                }
              : {})
          })
        }
      : {})
  });
}

export function createJobStageCheckpoint(input: {
  readonly stageKey: string;
  readonly stageOrder: number;
  readonly status: JobStageCheckpointStatus;
  readonly attemptId: JobAttemptId;
  readonly committedAt: Instant;
  readonly outputDigest: string;
  readonly resultRefs: readonly JobResultReference[];
  readonly summary: string;
}): JobStageCheckpoint {
  const stageKey = input.stageKey.trim();
  if (!stageKey) {
    throw new InvalidJobCheckpointError('stageKey must be non-empty');
  }
  if (!Number.isInteger(input.stageOrder) || input.stageOrder < 0) {
    throw new InvalidJobCheckpointError('stageOrder must be a non-negative integer');
  }
  if (!SHA256_LOWERCASE_REGEX.test(input.outputDigest)) {
    throw new InvalidJobCheckpointError(
      'checkpoint outputDigest must be a lowercase 64-char SHA-256 hex digest'
    );
  }

  const summary = input.summary.trim().slice(0, MAX_JOB_SUMMARY_LENGTH);

  return Object.freeze({
    stageKey,
    stageOrder: input.stageOrder,
    status: input.status,
    attemptId: input.attemptId,
    committedAt: input.committedAt,
    outputDigest: input.outputDigest,
    resultRefs: Object.freeze(input.resultRefs.map((ref) => Object.freeze({ ...ref }))),
    summary
  });
}

export function createBackgroundJob(input: {
  readonly id: BackgroundJobId;
  readonly kind: JobKind;
  readonly scope: PlanningScope;
  readonly sessionId?: string;
  readonly idempotencyKey?: IdempotencyKey;
  readonly inputManifest: JobInputManifest;
  readonly maxAttempts?: number;
  readonly totalStages: number;
  readonly initialStageKey?: string;
  readonly initialStageLabel?: string;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
}): BackgroundJob {
  const scope = assertNonLegacyJobScope(input.scope);
  const maxAttempts = input.maxAttempts ?? DEFAULT_MAX_JOB_ATTEMPTS;

  if (
    !Number.isInteger(maxAttempts) ||
    maxAttempts < 1 ||
    maxAttempts > MAX_JOB_ATTEMPTS_HARD_CAP
  ) {
    throw new InvalidJobInputManifestError(
      `maxAttempts must be an integer between 1 and ${MAX_JOB_ATTEMPTS_HARD_CAP}`
    );
  }

  if (input.inputManifest.operationType !== input.kind) {
    throw new InvalidJobInputManifestError(
      `Job kind '${input.kind}' does not match inputManifest.operationType '${input.inputManifest.operationType}'`
    );
  }

  return Object.freeze({
    id: input.id,
    kind: input.kind,
    scope,
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    status: 'queued',
    ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
    inputManifest: input.inputManifest,
    attemptCount: 0,
    maxAttempts,
    checkpoints: Object.freeze([]),
    progress: Object.freeze({
      currentStageKey: input.initialStageKey ?? 'queued',
      currentStageLabel: input.initialStageLabel ?? 'Queued',
      completedStages: 0,
      totalStages: Math.max(1, input.totalStages),
      percent: 0,
      message: 'Queued for background execution',
      updatedAt: input.createdAt
    }),
    resultRefs: Object.freeze([]),
    createdBy: input.createdBy,
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
    version: 1
  });
}
