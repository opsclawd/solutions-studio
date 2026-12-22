import type { z } from 'zod';
import type {
  BackgroundJobAttemptDtoSchema,
  BackgroundJobDetailResponseDtoSchema,
  BackgroundJobDtoSchema,
  CancelBackgroundJobRequestDtoSchema,
  ConfirmedDesignObservationDtoSchema,
  JobAttemptOutcomeSchema,
  JobCompilationConfigDtoSchema,
  JobEpicCompilationConfigDtoSchema,
  JobFailureCategorySchema,
  JobInputManifestDtoSchema,
  JobKindSchema,
  JobModelRuntimeDtoSchema,
  JobProgressDtoSchema,
  JobResultReferenceDtoSchema,
  JobResultReferenceKindSchema,
  JobRoadmapConfigDtoSchema,
  JobStageCheckpointDtoSchema,
  JobStageCheckpointStatusSchema,
  JobStatusSchema,
  ListBackgroundJobsResponseDtoSchema,
  ResumeBackgroundJobRequestDtoSchema,
  TypedJobFailureDtoSchema
} from './schemas.js';

export type JobKindDto = z.infer<typeof JobKindSchema>;
export type JobStatusDto = z.infer<typeof JobStatusSchema>;
export type JobFailureCategoryDto = z.infer<typeof JobFailureCategorySchema>;
export type JobResultReferenceKindDto = z.infer<typeof JobResultReferenceKindSchema>;
export type JobStageCheckpointStatusDto = z.infer<typeof JobStageCheckpointStatusSchema>;
export type JobAttemptOutcomeDto = z.infer<typeof JobAttemptOutcomeSchema>;
export type JobModelRuntimeDto = z.infer<typeof JobModelRuntimeDtoSchema>;
export type ConfirmedDesignObservationDto = z.infer<typeof ConfirmedDesignObservationDtoSchema>;
export type JobCompilationConfigDto = z.infer<typeof JobCompilationConfigDtoSchema>;
export type JobEpicCompilationConfigDto = z.infer<typeof JobEpicCompilationConfigDtoSchema>;
export type JobRoadmapConfigDto = z.infer<typeof JobRoadmapConfigDtoSchema>;
export type JobInputManifestDto = z.infer<typeof JobInputManifestDtoSchema>;
export type JobResultReferenceDto = z.infer<typeof JobResultReferenceDtoSchema>;
export type JobStageCheckpointDto = z.infer<typeof JobStageCheckpointDtoSchema>;
export type JobProgressDto = z.infer<typeof JobProgressDtoSchema>;
export type TypedJobFailureDto = z.infer<typeof TypedJobFailureDtoSchema>;
export type BackgroundJobAttemptDto = z.infer<typeof BackgroundJobAttemptDtoSchema>;
export type BackgroundJobDto = z.infer<typeof BackgroundJobDtoSchema>;
export type ListBackgroundJobsResponseDto = z.infer<typeof ListBackgroundJobsResponseDtoSchema>;
export type BackgroundJobDetailResponseDto = z.infer<typeof BackgroundJobDetailResponseDtoSchema>;
export type CancelBackgroundJobRequestDto = z.infer<typeof CancelBackgroundJobRequestDtoSchema>;
export type ResumeBackgroundJobRequestDto = z.infer<typeof ResumeBackgroundJobRequestDtoSchema>;
