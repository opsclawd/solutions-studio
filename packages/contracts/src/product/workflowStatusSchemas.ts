import { z } from 'zod';
import { isValidInstant } from '@solutions-studio/domain';
import { JobKindSchema, JobStatusSchema } from '../jobs/schemas.js';
import { InitiativeLifecycleStateSchema, ProductLifecycleStateSchema } from './schemas.js';

const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});

const NonEmptyIdSchema = z.string().trim().min(1);

export const FounderWorkflowStageSchema = z.enum([
  'product-setup',
  'knowledge',
  'discovery',
  'roadmap',
  'epic-compilation',
  'review-approval',
  'delivery'
]);

export const TargetEvidenceClassificationSchema = z.enum([
  'greenfield-planning-only',
  'greenfield-seeded',
  'brownfield-grounded',
  'unknown-target'
]);

export const WorkflowJobRecoveryModeSchema = z.enum([
  'job-resume',
  'epic-retry',
  'epic-refresh-resume',
  'start-new-run',
  'none'
]);

export const WorkflowActiveJobSummaryDtoSchema = z
  .object({
    jobId: NonEmptyIdSchema,
    kind: JobKindSchema,
    status: JobStatusSchema,
    progress: z.object({
      completedStages: z.number().int().min(0),
      totalStages: z.number().int().min(0),
      currentStage: z.string().min(1).optional()
    }),
    initiativeId: NonEmptyIdSchema.optional(),
    candidateId: NonEmptyIdSchema.optional(),
    sessionId: NonEmptyIdSchema.optional(),
    waitingReason: z.string().optional(),
    failure: z
      .object({
        category: z.string().min(1),
        message: z.string(),
        retryable: z.boolean()
      })
      .optional(),
    canCancel: z.boolean(),
    canRetry: z.boolean(),
    canResume: z.boolean(),
    recoveryMode: WorkflowJobRecoveryModeSchema
  })
  .superRefine((job, ctx) => {
    if (
      (job.recoveryMode === 'epic-retry' || job.recoveryMode === 'epic-refresh-resume') &&
      (!job.initiativeId || !job.candidateId)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `recoveryMode '${job.recoveryMode}' requires both initiativeId and candidateId`
      });
    }
    if (job.status === 'cancelled') {
      if (job.canCancel || job.canRetry || job.canResume || job.recoveryMode !== 'start-new-run') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Cancelled jobs must have canCancel=false, canRetry=false, canResume=false, and recoveryMode='start-new-run'"
        });
      }
    }
    if (job.status === 'succeeded') {
      if (job.canCancel || job.canRetry || job.canResume || job.recoveryMode !== 'none') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Succeeded jobs must have canCancel=false, canRetry=false, canResume=false, and recoveryMode='none'"
        });
      }
    }
  });

export const WorkflowStaleSignalDtoSchema = z.object({
  code: NonEmptyIdSchema,
  message: z.string().min(1),
  affectedStage: FounderWorkflowStageSchema,
  remediationHref: z.string().min(1).optional()
});

export const WorkflowBlockerDtoSchema = z.object({
  code: NonEmptyIdSchema,
  severity: z.enum(['blocking', 'warning']),
  message: z.string().min(1),
  affectedStage: FounderWorkflowStageSchema,
  actionLabel: z.string().min(1).optional(),
  actionHref: z.string().min(1).optional()
});

export const WorkflowNextActionDtoSchema = z.object({
  id: NonEmptyIdSchema,
  label: z.string().min(1),
  reason: z.string().min(1),
  href: z.string().min(1),
  stage: FounderWorkflowStageSchema,
  priority: z.enum(['primary', 'secondary'])
});

export const WorkflowPolicySummaryDtoSchema = z.object({
  status: z.enum(['approved', 'unapproved', 'missing', 'stale']),
  policyId: NonEmptyIdSchema.optional(),
  policyName: z.string().min(1).optional(),
  profileId: NonEmptyIdSchema.optional(),
  activeRevisionId: NonEmptyIdSchema.optional(),
  activeRevisionDigest: NonEmptyIdSchema.optional(),
  approvedExceptionCount: z.number().int().min(0),
  pendingExceptionCount: z.number().int().min(0)
});

export const WorkflowDesignSummaryDtoSchema = z.object({
  designBranchMode: z.enum(['design-first', 'design-brief-return', 'no-design']).optional(),
  productDesignSystemCount: z.number().int().min(0),
  initiativeDesignPackageCount: z.number().int().min(0),
  approvedDesignPackageCount: z.number().int().min(0),
  waitingForDesign: z.boolean(),
  visualAnalysisProviderMode: z
    .enum(['text-only-confirmed-observations', 'live', 'fixture'])
    .optional(),
  unverifiedExternalAssetCount: z.number().int().min(0),
  exportBlockedByDesignAssets: z.boolean()
});

export const WorkflowTargetEvidenceSummaryDtoSchema = z.object({
  classification: TargetEvidenceClassificationSchema,
  repositoryId: NonEmptyIdSchema.optional(),
  prospectiveRepositorySlug: z.string().min(1).optional(),
  repositorySnapshotId: NonEmptyIdSchema.optional(),
  commitSha: z.string().min(1).optional(),
  manifestDigest: z.string().min(1).optional(),
  seedEvidenceVerified: z.boolean(),
  seedEvidenceId: NonEmptyIdSchema.optional()
});

export const WorkflowDiscoveryRoadmapSummaryDtoSchema = z.object({
  latestSessionId: NonEmptyIdSchema.optional(),
  latestSessionStatus: z.string().min(1).optional(),
  openBlockingFindingsCount: z.number().int().min(0),
  pendingDecisionProposalsCount: z.number().int().min(0),
  frozenBaselineId: NonEmptyIdSchema.optional(),
  hasApprovedRoadmap: z.boolean(),
  initiativeMode: z.enum(['roadmap-selected', 'direct-epic', 'unselected']).optional()
});

export const WorkflowEpicDeliverySummaryDtoSchema = z.object({
  candidateId: NonEmptyIdSchema.optional(),
  candidateVersion: z.number().int().min(1).optional(),
  lifecycleStatus: z.string().min(1).optional(),
  readinessStatus: z.string().min(1).optional(),
  approved: z.boolean(),
  latestExportRunId: NonEmptyIdSchema.optional(),
  latestExportStatus: z.string().min(1).optional(),
  partialExportCompletedCount: z.number().int().min(0).optional(),
  partialExportTotalCount: z.number().int().min(0).optional(),
  hasVerifiedBatchManifest: z.boolean()
});

export const FounderWorkflowStatusResponseDtoSchema = z.object({
  productId: NonEmptyIdSchema,
  productName: z.string().min(1),
  productLifecycleState: ProductLifecycleStateSchema,
  isLegacyProduct: z.boolean(),
  initiativeId: NonEmptyIdSchema.optional(),
  initiativeName: z.string().min(1).optional(),
  initiativeLifecycleState: InitiativeLifecycleStateSchema.optional(),
  currentStage: FounderWorkflowStageSchema,
  completedStages: z.array(FounderWorkflowStageSchema),
  policy: WorkflowPolicySummaryDtoSchema,
  targetEvidence: WorkflowTargetEvidenceSummaryDtoSchema,
  design: WorkflowDesignSummaryDtoSchema,
  discoveryRoadmap: WorkflowDiscoveryRoadmapSummaryDtoSchema,
  epicDelivery: WorkflowEpicDeliverySummaryDtoSchema,
  activeJobs: z.array(WorkflowActiveJobSummaryDtoSchema),
  staleSignals: z.array(WorkflowStaleSignalDtoSchema),
  blockers: z.array(WorkflowBlockerDtoSchema),
  nextActions: z.array(WorkflowNextActionDtoSchema),
  evaluatedAt: InstantDtoSchema
});
