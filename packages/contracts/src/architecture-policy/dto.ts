import type { z } from 'zod';
import type {
  ApproveArchitecturePolicyExceptionRequestDtoSchema,
  ApproveArchitecturePolicyRevisionRequestDtoSchema,
  ArchiveArchitecturePolicyRequestDtoSchema,
  ArchitectureComposableDecisionsDtoSchema,
  ArchitectureExceptionOverrideKindSchema,
  ArchitectureExceptionScopeKindSchema,
  ArchitectureExceptionStatusSchema,
  ArchitectureNormativeRuleCategorySchema,
  ArchitectureNormativeRuleDtoSchema,
  ArchitectureObservedEvidenceRefDtoSchema,
  ArchitecturePolicyApplicabilityDtoSchema,
  ArchitecturePolicyAuthorityClassificationSchema,
  ArchitecturePolicyExceptionDtoSchema,
  ArchitecturePolicyLifecycleStateSchema,
  ArchitecturePolicyOverrideItemDtoSchema,
  ArchitecturePolicyProfileKindSchema,
  ArchitecturePolicyProfileTemplateDtoSchema,
  ArchitecturePolicyRevisionDtoSchema,
  ArchitecturePolicyRevisionStatusSchema,
  ArchitecturePolicySpecificationDtoSchema,
  ArchitectureStackConstraintsDtoSchema,
  ArchitectureTargetModeSchema,
  CreateArchitecturePolicyExceptionRequestDtoSchema,
  CreateArchitecturePolicyRequestDtoSchema,
  CreateArchitecturePolicyRevisionRequestDtoSchema,
  EffectiveArchitecturePolicyBlockerCodeSchema,
  EffectiveArchitecturePolicyBlockerDtoSchema,
  GetArchitecturePolicyDetailResponseDtoSchema,
  ListArchitecturePolicyProfilesResponseDtoSchema,
  ListProductArchitecturePoliciesResponseDtoSchema,
  ProductArchitecturePolicyDtoSchema,
  ProposePreserveExistingArchitecturePolicyRequestDtoSchema,
  ResolveArchitecturePolicyDecisionRequestDtoSchema,
  ResolvedArchitectureNormativeRuleDtoSchema,
  ResolvedEffectiveArchitecturePolicyDtoSchema,
  ResolvedStackConstraintsDtoSchema,
  ResolveEffectiveArchitecturePolicyRequestDtoSchema,
  RevokeArchitecturePolicyExceptionRequestDtoSchema
} from './schemas.js';

export type ArchitecturePolicyProfileKindDto = z.infer<typeof ArchitecturePolicyProfileKindSchema>;
export type ArchitecturePolicyLifecycleStateDto = z.infer<
  typeof ArchitecturePolicyLifecycleStateSchema
>;
export type ArchitecturePolicyRevisionStatusDto = z.infer<
  typeof ArchitecturePolicyRevisionStatusSchema
>;
export type ArchitecturePolicyAuthorityClassificationDto = z.infer<
  typeof ArchitecturePolicyAuthorityClassificationSchema
>;
export type ArchitectureNormativeRuleCategoryDto = z.infer<
  typeof ArchitectureNormativeRuleCategorySchema
>;
export type ArchitectureTargetModeDto = z.infer<typeof ArchitectureTargetModeSchema>;
export type ArchitectureExceptionScopeKindDto = z.infer<
  typeof ArchitectureExceptionScopeKindSchema
>;
export type ArchitectureExceptionOverrideKindDto = z.infer<
  typeof ArchitectureExceptionOverrideKindSchema
>;
export type ArchitectureExceptionStatusDto = z.infer<typeof ArchitectureExceptionStatusSchema>;
export type EffectiveArchitecturePolicyBlockerCodeDto = z.infer<
  typeof EffectiveArchitecturePolicyBlockerCodeSchema
>;
export type ArchitectureStackConstraintsDto = z.infer<typeof ArchitectureStackConstraintsDtoSchema>;
export type ArchitectureComposableDecisionsDto = z.infer<
  typeof ArchitectureComposableDecisionsDtoSchema
>;
export type ArchitecturePolicyApplicabilityDto = z.infer<
  typeof ArchitecturePolicyApplicabilityDtoSchema
>;
export type ArchitectureNormativeRuleDto = z.infer<typeof ArchitectureNormativeRuleDtoSchema>;
export type ArchitecturePolicySpecificationDto = z.infer<
  typeof ArchitecturePolicySpecificationDtoSchema
>;
export type ArchitectureObservedEvidenceRefDto = z.infer<
  typeof ArchitectureObservedEvidenceRefDtoSchema
>;
export type ArchitecturePolicyProfileTemplateDto = z.infer<
  typeof ArchitecturePolicyProfileTemplateDtoSchema
>;
export type ProductArchitecturePolicyDto = z.infer<typeof ProductArchitecturePolicyDtoSchema>;
export type ArchitecturePolicyRevisionDto = z.infer<typeof ArchitecturePolicyRevisionDtoSchema>;
export type ArchitecturePolicyOverrideItemDto = z.infer<
  typeof ArchitecturePolicyOverrideItemDtoSchema
>;
export type ArchitecturePolicyExceptionDto = z.infer<typeof ArchitecturePolicyExceptionDtoSchema>;
export type ResolvedArchitectureNormativeRuleDto = z.infer<
  typeof ResolvedArchitectureNormativeRuleDtoSchema
>;
export type ResolvedStackConstraintsDto = z.infer<typeof ResolvedStackConstraintsDtoSchema>;
export type EffectiveArchitecturePolicyBlockerDto = z.infer<
  typeof EffectiveArchitecturePolicyBlockerDtoSchema
>;
export type ResolvedEffectiveArchitecturePolicyDto = z.infer<
  typeof ResolvedEffectiveArchitecturePolicyDtoSchema
>;
export type ListArchitecturePolicyProfilesResponseDto = z.infer<
  typeof ListArchitecturePolicyProfilesResponseDtoSchema
>;
export type ListProductArchitecturePoliciesResponseDto = z.infer<
  typeof ListProductArchitecturePoliciesResponseDtoSchema
>;
export type GetArchitecturePolicyDetailResponseDto = z.infer<
  typeof GetArchitecturePolicyDetailResponseDtoSchema
>;
export type CreateArchitecturePolicyRequestDto = z.infer<
  typeof CreateArchitecturePolicyRequestDtoSchema
>;
export type ProposePreserveExistingArchitecturePolicyRequestDto = z.infer<
  typeof ProposePreserveExistingArchitecturePolicyRequestDtoSchema
>;
export type CreateArchitecturePolicyRevisionRequestDto = z.infer<
  typeof CreateArchitecturePolicyRevisionRequestDtoSchema
>;
export type ApproveArchitecturePolicyRevisionRequestDto = z.infer<
  typeof ApproveArchitecturePolicyRevisionRequestDtoSchema
>;
export type ArchiveArchitecturePolicyRequestDto = z.infer<
  typeof ArchiveArchitecturePolicyRequestDtoSchema
>;
export type CreateArchitecturePolicyExceptionRequestDto = z.infer<
  typeof CreateArchitecturePolicyExceptionRequestDtoSchema
>;
export type ApproveArchitecturePolicyExceptionRequestDto = z.infer<
  typeof ApproveArchitecturePolicyExceptionRequestDtoSchema
>;
export type RevokeArchitecturePolicyExceptionRequestDto = z.infer<
  typeof RevokeArchitecturePolicyExceptionRequestDtoSchema
>;
export type ResolveEffectiveArchitecturePolicyRequestDto = z.infer<
  typeof ResolveEffectiveArchitecturePolicyRequestDtoSchema
>;
export type ResolveArchitecturePolicyDecisionRequestDto = z.infer<
  typeof ResolveArchitecturePolicyDecisionRequestDtoSchema
>;
