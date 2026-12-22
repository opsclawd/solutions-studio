import type { BackgroundJob } from '@solutions-studio/domain';
import type {
  IJobStagePipeline,
  JobStageDescriptor,
  JobStageExecutionContext,
  JobStageOutcome
} from './IJobStagePipeline.js';

export class RoadmapPlanningStagePipeline implements IJobStagePipeline {
  readonly stages: readonly JobStageDescriptor[];

  constructor(
    private readonly featureInventoryPipeline: IJobStagePipeline,
    private readonly capabilityAlignmentPipeline: IJobStagePipeline
  ) {
    this.stages = featureInventoryPipeline.stages;
  }

  private resolvePipeline(job: BackgroundJob): IJobStagePipeline {
    const op = job.inputManifest.roadmapConfig?.operation;
    if (op === 'capability-backlog-alignment') {
      return this.capabilityAlignmentPipeline;
    }
    return this.featureInventoryPipeline;
  }

  getStages(job: BackgroundJob): readonly JobStageDescriptor[] {
    const target = this.resolvePipeline(job);
    return target.getStages ? target.getStages(job) : target.stages;
  }

  executeStage(
    stage: JobStageDescriptor,
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    return this.resolvePipeline(context.job).executeStage(stage, context);
  }
}
