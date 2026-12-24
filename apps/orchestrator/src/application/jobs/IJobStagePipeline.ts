import type {
  BackgroundJob,
  DiscoverySession,
  Instant,
  JobAttemptId,
  JobResultReference,
  JobStageCheckpoint,
  TypedJobFailure
} from '@solutions-studio/domain';

export interface JobStageDescriptor {
  readonly stageKey: string;
  readonly stageLabel: string;
  readonly stageOrder: number;
}

export type JobStageOutcome =
  | {
      readonly kind: 'completed';
      readonly outputDigest: string;
      readonly resultRefs: readonly JobResultReference[];
      readonly summary: string;
    }
  | {
      readonly kind: 'skipped';
      readonly outputDigest: string;
      readonly resultRefs: readonly JobResultReference[];
      readonly summary: string;
    }
  | {
      readonly kind:
        'waiting-for-decision' | 'waiting-for-design' | 'waiting-for-bootstrap-evidence';
      readonly outputDigest: string;
      readonly waitingReason: string;
      readonly resultRefs: readonly JobResultReference[];
      readonly summary: string;
    };

export interface JobStageExecutionContext {
  readonly job: BackgroundJob;
  readonly session?: DiscoverySession;
  readonly attemptId: JobAttemptId;
  readonly completedCheckpoints: readonly JobStageCheckpoint[];
  readonly signal: AbortSignal;
  reportProgress(message: string): Promise<void>;
  assertActive(): void;
}

export interface IJobStagePipeline {
  readonly stages: readonly JobStageDescriptor[];
  getStages?(job: BackgroundJob): readonly JobStageDescriptor[];
  executeStage(
    stage: JobStageDescriptor,
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome>;
  onJobCancelled?(input: {
    readonly job: BackgroundJob;
    readonly attemptId: JobAttemptId;
    readonly now: Instant;
    readonly reason?: string;
  }): Promise<void>;
  onJobFailed?(input: {
    readonly job: BackgroundJob;
    readonly attemptId: JobAttemptId;
    readonly now: Instant;
    readonly failure: TypedJobFailure;
    readonly willRetry: boolean;
  }): Promise<void>;
}
