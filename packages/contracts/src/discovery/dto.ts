import type { z } from 'zod';
import type {
  AnalyzeDiscoverySessionRequestDtoSchema,
  AnalyzeDiscoverySessionResponseDtoSchema,
  ClarificationProposalDtoSchema,
  ClarificationProposalGenerationItemDtoSchema,
  ClarificationProposalGenerationResponseDtoSchema,
  CompileDiscoverySessionRequestDtoSchema,
  CompileDiscoverySessionResponseDtoSchema,
  ConfirmedDesignObservationInputDtoSchema,
  DesignProposalReferenceDtoSchema,
  DiscoverySessionDetailResponseDtoSchema,
  DiscoverySessionDtoSchema,
  DiscoverySessionStatusSchema,
  EstablishedFactDtoSchema,
  GenerateClarificationProposalsRequestDtoSchema,
  GenerateClarificationProposalsResponseDtoSchema,
  GetClarificationProposalResponseDtoSchema,
  ListClarificationProposalsResponseDtoSchema,
  ListDiscoverySessionsResponseDtoSchema,
  NonDecisionRemediationPathDtoSchema,
  ProposalAlternativeDtoSchema,
  ProposalGenerationProvenanceDtoSchema,
  StartDiscoverySessionRequestDtoSchema,
  StartDiscoverySessionResponseDtoSchema,
  WaitingDecisionSummaryDtoSchema
} from './schemas.js';

export type ConfirmedDesignObservationInputDto = z.infer<
  typeof ConfirmedDesignObservationInputDtoSchema
>;
export type DiscoverySessionStatusDto = z.infer<typeof DiscoverySessionStatusSchema>;
export type WaitingDecisionSummaryDto = z.infer<typeof WaitingDecisionSummaryDtoSchema>;
export type DiscoverySessionDto = z.infer<typeof DiscoverySessionDtoSchema>;
export type StartDiscoverySessionRequestDto = z.infer<typeof StartDiscoverySessionRequestDtoSchema>;
export type StartDiscoverySessionResponseDto = z.infer<
  typeof StartDiscoverySessionResponseDtoSchema
>;
export type CompileDiscoverySessionRequestDto = z.infer<
  typeof CompileDiscoverySessionRequestDtoSchema
>;
export type CompileDiscoverySessionResponseDto = z.infer<
  typeof CompileDiscoverySessionResponseDtoSchema
>;
export type ListDiscoverySessionsResponseDto = z.infer<
  typeof ListDiscoverySessionsResponseDtoSchema
>;
export type DiscoverySessionDetailResponseDto = z.infer<
  typeof DiscoverySessionDetailResponseDtoSchema
>;
export type AnalyzeDiscoverySessionRequestDto = z.infer<
  typeof AnalyzeDiscoverySessionRequestDtoSchema
>;
export type AnalyzeDiscoverySessionResponseDto = z.infer<
  typeof AnalyzeDiscoverySessionResponseDtoSchema
>;
export type DesignProposalReferenceDto = z.infer<typeof DesignProposalReferenceDtoSchema>;
export type EstablishedFactDto = z.infer<typeof EstablishedFactDtoSchema>;
export type ProposalAlternativeDto = z.infer<typeof ProposalAlternativeDtoSchema>;
export type ProposalGenerationProvenanceDto = z.infer<typeof ProposalGenerationProvenanceDtoSchema>;
export type ClarificationProposalDto = z.infer<typeof ClarificationProposalDtoSchema>;
export type NonDecisionRemediationPathDto = z.infer<typeof NonDecisionRemediationPathDtoSchema>;
export type ClarificationProposalGenerationItemDto = z.infer<
  typeof ClarificationProposalGenerationItemDtoSchema
>;
export type ClarificationProposalGenerationResponseDto = z.infer<
  typeof ClarificationProposalGenerationResponseDtoSchema
>;
export type GenerateClarificationProposalsRequestDto = z.infer<
  typeof GenerateClarificationProposalsRequestDtoSchema
>;
export type GenerateClarificationProposalsResponseDto = z.infer<
  typeof GenerateClarificationProposalsResponseDtoSchema
>;
export type ListClarificationProposalsResponseDto = z.infer<
  typeof ListClarificationProposalsResponseDtoSchema
>;
export type GetClarificationProposalResponseDto = z.infer<
  typeof GetClarificationProposalResponseDtoSchema
>;
