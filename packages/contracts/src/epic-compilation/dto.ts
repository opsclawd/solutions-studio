import type { z } from 'zod';
import type {
  ArchitecturePolicyRefDtoSchema,
  CancelEpicCompilationRequestDtoSchema,
  EpicCompilationApprovalStatusSchema,
  EpicCompilationBlockerCodeSchema,
  EpicCompilationCandidateDetailResponseDtoSchema,
  EpicCompilationCandidateDtoSchema,
  EpicCompilationInputManifestDtoSchema,
  EpicCompilationLifecycleStatusSchema,
  EpicCompilationReadinessBlockerDtoSchema,
  EpicCompilationReadinessReportDtoSchema,
  EpicCompilationReadinessStatusSchema,
  EpicCompilationStageKeySchema,
  EpicCompilationStageRecordDtoSchema,
  EpicCompilationStageStatusSchema,
  EpicCompilationTargetDtoSchema,
  EpicDesignBranchConfigDtoSchema,
  EpicDesignBranchModeSchema,
  GreenfieldSeedEvidenceRefDtoSchema,
  ListEpicCompilationCandidatesResponseDtoSchema,
  PinnedDecisionRevisionRefDtoSchema,
  PinnedSourceRevisionRefDtoSchema,
  RefreshAndResumeEpicCompilationRequestDtoSchema,
  RetryEpicCompilationRequestDtoSchema,
  StartEpicCompilationRequestDtoSchema,
  StartEpicCompilationResponseDtoSchema
} from './schemas.js';

export type EpicCompilationStageKeyDto = z.infer<typeof EpicCompilationStageKeySchema>;
export type EpicCompilationLifecycleStatusDto = z.infer<
  typeof EpicCompilationLifecycleStatusSchema
>;
export type EpicCompilationStageStatusDto = z.infer<typeof EpicCompilationStageStatusSchema>;
export type EpicCompilationApprovalStatusDto = z.infer<typeof EpicCompilationApprovalStatusSchema>;
export type EpicCompilationReadinessStatusDto = z.infer<
  typeof EpicCompilationReadinessStatusSchema
>;
export type EpicCompilationBlockerCodeDto = z.infer<typeof EpicCompilationBlockerCodeSchema>;
export type EpicDesignBranchModeDto = z.infer<typeof EpicDesignBranchModeSchema>;
export type GreenfieldSeedEvidenceRefDto = z.infer<typeof GreenfieldSeedEvidenceRefDtoSchema>;
export type EpicCompilationTargetDto = z.infer<typeof EpicCompilationTargetDtoSchema>;
export type EpicDesignBranchConfigDto = z.infer<typeof EpicDesignBranchConfigDtoSchema>;
export type PinnedSourceRevisionRefDto = z.infer<typeof PinnedSourceRevisionRefDtoSchema>;
export type PinnedDecisionRevisionRefDto = z.infer<typeof PinnedDecisionRevisionRefDtoSchema>;
export type ArchitecturePolicyRefDto = z.infer<typeof ArchitecturePolicyRefDtoSchema>;
export type EpicCompilationInputManifestDto = z.infer<typeof EpicCompilationInputManifestDtoSchema>;
export type EpicCompilationStageRecordDto = z.infer<typeof EpicCompilationStageRecordDtoSchema>;
export type EpicCompilationReadinessBlockerDto = z.infer<
  typeof EpicCompilationReadinessBlockerDtoSchema
>;
export type EpicCompilationReadinessReportDto = z.infer<
  typeof EpicCompilationReadinessReportDtoSchema
>;
export type EpicCompilationCandidateDto = z.infer<typeof EpicCompilationCandidateDtoSchema>;
export type StartEpicCompilationRequestDto = z.infer<typeof StartEpicCompilationRequestDtoSchema>;
export type RefreshAndResumeEpicCompilationRequestDto = z.infer<
  typeof RefreshAndResumeEpicCompilationRequestDtoSchema
>;
export type CancelEpicCompilationRequestDto = z.infer<typeof CancelEpicCompilationRequestDtoSchema>;
export type RetryEpicCompilationRequestDto = z.infer<typeof RetryEpicCompilationRequestDtoSchema>;
export type StartEpicCompilationResponseDto = z.infer<typeof StartEpicCompilationResponseDtoSchema>;
export type ListEpicCompilationCandidatesResponseDto = z.infer<
  typeof ListEpicCompilationCandidatesResponseDtoSchema
>;
export type EpicCompilationCandidateDetailResponseDto = z.infer<
  typeof EpicCompilationCandidateDetailResponseDtoSchema
>;
