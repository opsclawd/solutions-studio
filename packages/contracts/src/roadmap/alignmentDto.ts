import type { z } from 'zod';
import type {
  AlignmentDisagreementDtoSchema,
  AlignmentEvidenceCitationDtoSchema,
  AlignmentRunSummaryDtoSchema,
  CapabilityAlignmentRunDtoSchema,
  FeatureAlignmentRecordDtoSchema,
  FeatureAlignmentRevisionDtoSchema,
  FeatureAlignmentStalenessDtoSchema,
  FeatureAlignmentWithRevisionDtoSchema,
  FeatureTrackerOverlapLinkDtoSchema,
  GetFeatureAlignmentQueryDtoSchema,
  ListFeatureAlignmentRevisionsQueryDtoSchema,
  ListFeatureAlignmentsQueryDtoSchema,
  ListTrackerOverlapsQueryDtoSchema,
  ProposedAlignmentBatchDtoSchema,
  ProposedAlignmentCitationDtoSchema,
  ProposedAlignmentDisagreementDtoSchema,
  ProposedFeatureAlignmentDtoSchema,
  ProposedTrackerOverlapDtoSchema,
  ResolveTrackerOverlapRequestDtoSchema,
  ReviewFeatureAlignmentRequestDtoSchema,
  StartCapabilityAlignmentRequestDtoSchema
} from './alignmentSchemas.js';

export type AlignmentEvidenceCitationDto = z.infer<typeof AlignmentEvidenceCitationDtoSchema>;
export type AlignmentDisagreementDto = z.infer<typeof AlignmentDisagreementDtoSchema>;
export type FeatureAlignmentRevisionDto = z.infer<typeof FeatureAlignmentRevisionDtoSchema>;
export type FeatureAlignmentRecordDto = z.infer<typeof FeatureAlignmentRecordDtoSchema>;
export type FeatureAlignmentStalenessDto = z.infer<typeof FeatureAlignmentStalenessDtoSchema>;
export type FeatureAlignmentWithRevisionDto = z.infer<typeof FeatureAlignmentWithRevisionDtoSchema>;
export type AlignmentRunSummaryDto = z.infer<typeof AlignmentRunSummaryDtoSchema>;
export type CapabilityAlignmentRunDto = z.infer<typeof CapabilityAlignmentRunDtoSchema>;
export type FeatureTrackerOverlapLinkDto = z.infer<typeof FeatureTrackerOverlapLinkDtoSchema>;

export type StartCapabilityAlignmentRequestDto = z.infer<
  typeof StartCapabilityAlignmentRequestDtoSchema
>;
export type ListFeatureAlignmentsQueryDto = z.infer<typeof ListFeatureAlignmentsQueryDtoSchema>;
export type GetFeatureAlignmentQueryDto = z.infer<typeof GetFeatureAlignmentQueryDtoSchema>;
export type ListFeatureAlignmentRevisionsQueryDto = z.infer<
  typeof ListFeatureAlignmentRevisionsQueryDtoSchema
>;
export type ReviewFeatureAlignmentRequestDto = z.infer<
  typeof ReviewFeatureAlignmentRequestDtoSchema
>;
export type ListTrackerOverlapsQueryDto = z.infer<typeof ListTrackerOverlapsQueryDtoSchema>;
export type ResolveTrackerOverlapRequestDto = z.infer<typeof ResolveTrackerOverlapRequestDtoSchema>;

export type ProposedAlignmentCitationDto = z.infer<typeof ProposedAlignmentCitationDtoSchema>;
export type ProposedAlignmentDisagreementDto = z.infer<
  typeof ProposedAlignmentDisagreementDtoSchema
>;
export type ProposedTrackerOverlapDto = z.infer<typeof ProposedTrackerOverlapDtoSchema>;
export type ProposedFeatureAlignmentDto = z.infer<typeof ProposedFeatureAlignmentDtoSchema>;
export type ProposedAlignmentBatchDto = z.infer<typeof ProposedAlignmentBatchDtoSchema>;
