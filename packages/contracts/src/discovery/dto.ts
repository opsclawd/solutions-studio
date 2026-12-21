import type { z } from 'zod';
import type {
  AnalyzeDiscoverySessionRequestDtoSchema,
  AnalyzeDiscoverySessionResponseDtoSchema,
  CompileDiscoverySessionRequestDtoSchema,
  CompileDiscoverySessionResponseDtoSchema,
  ConfirmedDesignObservationInputDtoSchema,
  DiscoverySessionDetailResponseDtoSchema,
  DiscoverySessionDtoSchema,
  DiscoverySessionStatusSchema,
  ListDiscoverySessionsResponseDtoSchema,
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
