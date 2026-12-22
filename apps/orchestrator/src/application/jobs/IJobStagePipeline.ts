import type {
  BackgroundJob,
  DiscoverySession,
  JobAttemptId,
  JobResultReference,
  JobStageCheckpoint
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
      readonly kind: 'waiting-for-decision';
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
}
