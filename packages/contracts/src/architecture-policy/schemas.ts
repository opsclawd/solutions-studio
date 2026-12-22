import { z } from 'zod';
import {
  ARCHITECTURAL_LAYERINGS,
  ARCHITECTURE_EXCEPTION_OVERRIDE_KINDS,
  ARCHITECTURE_EXCEPTION_SCOPE_KINDS,
  ARCHITECTURE_EXCEPTION_STATUSES,
  ARCHITECTURE_NORMATIVE_RULE_CATEGORIES,
  ARCHITECTURE_POLICY_AUTHORITY_CLASSIFICATIONS,
  ARCHITECTURE_POLICY_LIFECYCLE_STATES,
  ARCHITECTURE_POLICY_PROFILE_KINDS,
  ARCHITECTURE_POLICY_REVISION_STATUSES,
  ARCHITECTURE_RULE_MATERIALITIES,
  ARCHITECTURE_TARGET_MODES,
  DEPLOYMENT_TOPOLOGIES,
  DOMAIN_MODELING_INTENSITIES,
  EFFECTIVE_ARCHITECTURE_POLICY_BLOCKER_CODES,
  SNAPSHOT_FILE_CATEGORIES,
  isValidInstant
} from '@solutions-studio/domain';
import { IdempotencyKeyDtoSchema } from '../jobs/schemas.js';

const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});
const Sha256DtoSchema = z.string().regex(/^[0-9a-f]{64}$/);
const NonEmptyIdSchema = z.string().trim().min(1).max(200);
const SlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/);

export const ArchitecturePolicyProfileKindSchema = z.enum(ARCHITECTURE_POLICY_PROFILE_KINDS);
export const ArchitecturePolicyLifecycleStateSchema = z.enum(ARCHITECTURE_POLICY_LIFECYCLE_STATES);
export const ArchitecturePolicyRevisionStatusSchema = z.enum(ARCHITECTURE_POLICY_REVISION_STATUSES);
export const ArchitecturePolicyAuthorityClassificationSchema = z.enum(
  ARCHITECTURE_POLICY_AUTHORITY_CLASSIFICATIONS
);
export const ArchitectureNormativeRuleCategorySchema = z.enum(
  ARCHITECTURE_NORMATIVE_RULE_CATEGORIES
);
export const ArchitectureRuleMaterialitySchema = z.enum(ARCHITECTURE_RULE_MATERIALITIES);
export const ArchitectureTargetModeSchema = z.enum(ARCHITECTURE_TARGET_MODES);
export const DeploymentTopologySchema = z.enum(DEPLOYMENT_TOPOLOGIES);
export const ArchitecturalLayeringSchema = z.enum(ARCHITECTURAL_LAYERINGS);
export const DomainModelingIntensitySchema = z.enum(DOMAIN_MODELING_INTENSITIES);
export const ArchitectureExceptionScopeKindSchema = z.enum(ARCHITECTURE_EXCEPTION_SCOPE_KINDS);
export const ArchitectureExceptionOverrideKindSchema = z.enum(
  ARCHITECTURE_EXCEPTION_OVERRIDE_KINDS
);
export const ArchitectureExceptionStatusSchema = z.enum(ARCHITECTURE_EXCEPTION_STATUSES);
export const EffectiveArchitecturePolicyBlockerCodeSchema = z.enum(
  EFFECTIVE_ARCHITECTURE_POLICY_BLOCKER_CODES
);

export const ArchitectureStackConstraintsDtoSchema = z.object({
  languages: z.array(z.string().trim().min(1).max(120)).optional(),
  frameworks: z.array(z.string().trim().min(1).max(120)).optional(),
  runtimeConstraints: z.array(z.string().trim().min(1).max(300)).optional(),
  storageConstraints: z.array(z.string().trim().min(1).max(300)).optional(),
  notes: z.string().trim().min(1).max(2000).optional()
});

export const ArchitectureComposableDecisionsDtoSchema = z.object({
  deploymentTopology: DeploymentTopologySchema,
  architecturalLayering: ArchitecturalLayeringSchema,
  domainModelingIntensity: DomainModelingIntensitySchema,
  stackConstraints: ArchitectureStackConstraintsDtoSchema.optional()
});

export const ArchitecturePolicyApplicabilityDtoSchema = z.object({
  targetModes: z.array(ArchitectureTargetModeSchema).min(1),
  scopeSummary: z.string().trim().min(1).max(1000),
  appliesToRepositoryIds: z.array(NonEmptyIdSchema).optional()
});

export const ArchitectureNormativeRuleDtoSchema = z.object({
  key: z.string().trim().min(1).max(120),
  category: ArchitectureNormativeRuleCategorySchema,
  statement: z.string().trim().min(1).max(2000),
  rationale: z.string().trim().min(1).max(2000),
  materiality: ArchitectureRuleMaterialitySchema
});

export const ArchitectureDependencyDirectionDtoSchema = z.object({
  summary: z.string().trim().min(1).max(1000),
  allowedDirections: z.array(z.string().trim().min(1).max(500)),
  forbiddenDirections: z.array(z.string().trim().min(1).max(500))
});

export const ArchitectureCrossModuleInteractionsDtoSchema = z.object({
  summary: z.string().trim().min(1).max(1000),
  allowedPatterns: z.array(z.string().trim().min(1).max(500)),
  forbiddenPatterns: z.array(z.string().trim().min(1).max(500))
});

export const ArchitectureDomainPurityDtoSchema = z.object({
  summary: z.string().trim().min(1).max(1000),
  pureModules: z.array(z.string().trim().min(1).max(200)),
  prohibitedDependenciesInDomain: z.array(z.string().trim().min(1).max(300))
});

export const ArchitectureCompositionRootDtoSchema = z.object({
  summary: z.string().trim().min(1).max(1000),
  assemblyRules: z.array(z.string().trim().min(1).max(500))
});

export const ArchitectureTestAndValidationObligationsDtoSchema = z.object({
  summary: z.string().trim().min(1).max(1000),
  requiredChecks: z.array(z.string().trim().min(1).max(500)),
  boundaryVerificationRequired: z.boolean()
});

export const ArchitecturePolicySpecificationDtoSchema = z.object({
  applicability: ArchitecturePolicyApplicabilityDtoSchema,
  decisions: ArchitectureComposableDecisionsDtoSchema,
  normativeRules: z.array(ArchitectureNormativeRuleDtoSchema).min(1),
  dependencyDirection: ArchitectureDependencyDirectionDtoSchema,
  allowedCrossModuleInteractions: ArchitectureCrossModuleInteractionsDtoSchema,
  domainPurity: ArchitectureDomainPurityDtoSchema,
  compositionRoot: ArchitectureCompositionRootDtoSchema,
  testAndValidationObligations: ArchitectureTestAndValidationObligationsDtoSchema,
  explicitNonGoals: z.array(z.string().trim().min(1).max(500))
});

export const ArchitectureObservedEvidenceCitationDtoSchema = z.object({
  path: z.string().trim().min(1).max(500),
  contentHash: z.string().trim().min(1).max(128),
  locator: z.string().trim().min(1).max(200),
  fileCategory: z.enum(SNAPSHOT_FILE_CATEGORIES)
});

export const ArchitectureObservedEvidenceRefDtoSchema = z.object({
  authorityClassification: z.literal('observed-repository-convention'),
  repositoryId: NonEmptyIdSchema,
  repositorySnapshotId: NonEmptyIdSchema,
  commitSha: z.string().trim().min(1).max(128),
  manifestDigest: z.string().trim().min(1).max(128),
  observedConventionsSummary: z.string().trim().min(1).max(2000),
  citations: z.array(ArchitectureObservedEvidenceCitationDtoSchema)
});

export const ArchitecturePolicyApprovalRecordDtoSchema = z.object({
  actorId: NonEmptyIdSchema,
  actorName: z.string().trim().min(1).max(200),
  actorType: z.literal('human'),
  approvedAt: InstantDtoSchema,
  rationale: z.string().trim().min(1).max(2000),
  pinnedPolicyDigest: Sha256DtoSchema
});

export const ArchitecturePolicyProfileTemplateDtoSchema = z.object({
  profileKind: ArchitecturePolicyProfileKindSchema,
  name: z.string().trim().min(1),
  summary: z.string().trim().min(1),
  recommendedFor: z.string().trim().min(1),
  authorityClassification: z.literal('suggested-template-proposal'),
  defaultSpecification: ArchitecturePolicySpecificationDtoSchema,
  defaultRationale: z.string().trim().min(1)
});

export const ProductArchitecturePolicyDtoSchema = z.object({
  id: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  slug: SlugSchema,
  name: z.string().trim().min(1).max(200),
  lifecycleState: ArchitecturePolicyLifecycleStateSchema,
  activeApprovedRevisionId: NonEmptyIdSchema.optional(),
  latestRevisionNumber: z.number().int().min(0),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedAt: InstantDtoSchema,
  archivedAt: InstantDtoSchema.optional(),
  archivedBy: NonEmptyIdSchema.optional(),
  archiveRationale: z.string().trim().min(1).max(2000).optional()
});

export const ArchitecturePolicyRevisionDtoSchema = z.object({
  id: NonEmptyIdSchema,
  policyId: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  revisionNumber: z.number().int().min(1),
  supersedesRevisionId: NonEmptyIdSchema.optional(),
  profileKind: ArchitecturePolicyProfileKindSchema,
  status: ArchitecturePolicyRevisionStatusSchema,
  authorityClassification: ArchitecturePolicyAuthorityClassificationSchema,
  specification: ArchitecturePolicySpecificationDtoSchema,
  observedEvidence: ArchitectureObservedEvidenceRefDtoSchema.optional(),
  rationale: z.string().trim().min(1).max(2000),
  policyDigest: Sha256DtoSchema,
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  approval: ArchitecturePolicyApprovalRecordDtoSchema.optional()
});

export const ArchitecturePolicyOverrideItemDtoSchema = z
  .object({
    ruleKey: z.string().trim().min(1).max(120),
    overrideKind: ArchitectureExceptionOverrideKindSchema,
    category: ArchitectureNormativeRuleCategorySchema.optional(),
    statement: z.string().trim().min(1).max(2000),
    rationale: z.string().trim().min(1).max(2000),
    materiality: ArchitectureRuleMaterialitySchema,
    stackConstraintsOverride: ArchitectureStackConstraintsDtoSchema.optional()
  })
  .refine((v) => v.overrideKind !== 'add-rule' || v.category !== undefined, {
    message: "category is required when overrideKind is 'add-rule'",
    path: ['category']
  })
  .refine((v) => v.overrideKind !== 'stack-override' || v.stackConstraintsOverride !== undefined, {
    message: "stackConstraintsOverride is required when overrideKind is 'stack-override'",
    path: ['stackConstraintsOverride']
  });

export const ArchitecturePolicyExceptionApprovalRecordDtoSchema = z.object({
  actorId: NonEmptyIdSchema,
  actorName: z.string().trim().min(1).max(200),
  actorType: z.literal('human'),
  approvedAt: InstantDtoSchema,
  rationale: z.string().trim().min(1).max(2000),
  pinnedExceptionDigest: Sha256DtoSchema
});

export const ArchitecturePolicyExceptionDtoSchema = z.object({
  id: NonEmptyIdSchema,
  policyId: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  basePolicyRevisionId: NonEmptyIdSchema,
  basePolicyDigest: Sha256DtoSchema,
  scopeKind: ArchitectureExceptionScopeKindSchema,
  repositoryId: NonEmptyIdSchema.optional(),
  initiativeId: NonEmptyIdSchema.optional(),
  overrides: z.array(ArchitecturePolicyOverrideItemDtoSchema).min(1),
  compatibleWithRepositoryExceptionIds: z.array(NonEmptyIdSchema).optional(),
  supersedesRepositoryRuleKeys: z.array(z.string().trim().min(1).max(120)).optional(),
  applicabilityNotes: z.string().trim().min(1).max(2000),
  rationale: z.string().trim().min(1).max(2000),
  expiresAt: InstantDtoSchema.optional(),
  reviewCondition: z.string().trim().min(1).max(1000).optional(),
  status: ArchitectureExceptionStatusSchema,
  exceptionDigest: Sha256DtoSchema,
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  approval: ArchitecturePolicyExceptionApprovalRecordDtoSchema.optional(),
  revokedAt: InstantDtoSchema.optional(),
  revokedBy: NonEmptyIdSchema.optional(),
  revokeRationale: z.string().trim().min(1).max(2000).optional()
});

export const ResolvedArchitectureRuleProvenanceDtoSchema = z.object({
  sourceKind: z.enum(['base-policy', 'repository-exception', 'initiative-exception']),
  sourceId: NonEmptyIdSchema,
  overrideKind: z.enum(['relax-rule', 'replace-rule', 'add-rule']).optional(),
  previousSourceKind: z.enum(['base-policy', 'repository-exception']).optional(),
  previousSourceId: NonEmptyIdSchema.optional(),
  relaxedFromStatement: z.string().optional()
});

export const ResolvedArchitectureNormativeRuleDtoSchema = z.object({
  key: z.string().min(1),
  category: ArchitectureNormativeRuleCategorySchema,
  statement: z.string().min(1),
  rationale: z.string().min(1),
  materiality: ArchitectureRuleMaterialitySchema,
  provenance: ResolvedArchitectureRuleProvenanceDtoSchema
});

export const ResolvedStackConstraintsDtoSchema = z.object({
  effective: ArchitectureStackConstraintsDtoSchema,
  provenance: z.array(
    z.object({
      sourceKind: z.enum(['base-policy', 'repository-exception', 'initiative-exception']),
      sourceId: NonEmptyIdSchema,
      fieldsApplied: z.array(
        z.enum(['languages', 'frameworks', 'runtimeConstraints', 'storageConstraints', 'notes'])
      )
    })
  )
});

export const EffectiveArchitecturePolicyBlockerDtoSchema = z.object({
  code: EffectiveArchitecturePolicyBlockerCodeSchema,
  message: z.string().min(1),
  policyId: NonEmptyIdSchema.optional(),
  policyRevisionId: NonEmptyIdSchema.optional(),
  exceptionIds: z.array(NonEmptyIdSchema).optional(),
  conflictingRuleKeys: z.array(z.string().min(1)).optional()
});

export const ResolvedEffectiveArchitecturePolicyDtoSchema = z.object({
  status: z.enum(['resolved', 'missing-approval', 'blocked']),
  productId: NonEmptyIdSchema,
  initiativeId: NonEmptyIdSchema.optional(),
  repositoryId: NonEmptyIdSchema.optional(),
  targetMode: ArchitectureTargetModeSchema.optional(),
  evaluatedAt: InstantDtoSchema,
  basePolicy: z
    .object({
      policyId: NonEmptyIdSchema,
      policyRevisionId: NonEmptyIdSchema,
      revisionNumber: z.number().int().min(1),
      policyDigest: Sha256DtoSchema,
      profileKind: ArchitecturePolicyProfileKindSchema,
      authorityClassification: z.literal('founder-approved-policy'),
      approvedBy: NonEmptyIdSchema,
      approvedAt: InstantDtoSchema,
      applicability: ArchitecturePolicyApplicabilityDtoSchema
    })
    .optional(),
  appliedExceptions: z.array(
    z.object({
      exceptionId: NonEmptyIdSchema,
      scopeKind: ArchitectureExceptionScopeKindSchema,
      exceptionDigest: Sha256DtoSchema,
      approvedBy: NonEmptyIdSchema,
      approvedAt: InstantDtoSchema,
      expiresAt: InstantDtoSchema.optional()
    })
  ),
  effectiveDecisions: ArchitectureComposableDecisionsDtoSchema.optional(),
  resolvedStackConstraints: ResolvedStackConstraintsDtoSchema.optional(),
  effectiveNormativeRules: z.array(ResolvedArchitectureNormativeRuleDtoSchema).optional(),
  dependencyDirection: ArchitectureDependencyDirectionDtoSchema.optional(),
  allowedCrossModuleInteractions: ArchitectureCrossModuleInteractionsDtoSchema.optional(),
  domainPurity: ArchitectureDomainPurityDtoSchema.optional(),
  compositionRoot: ArchitectureCompositionRootDtoSchema.optional(),
  testAndValidationObligations: ArchitectureTestAndValidationObligationsDtoSchema.optional(),
  explicitNonGoals: z.array(z.string()).optional(),
  observedEvidence: ArchitectureObservedEvidenceRefDtoSchema.optional(),
  effectivePolicyDigest: Sha256DtoSchema.optional(),
  blockers: z.array(EffectiveArchitecturePolicyBlockerDtoSchema)
});

// Requests & Responses

export const ListArchitecturePolicyProfilesResponseDtoSchema = z.object({
  profiles: z.array(ArchitecturePolicyProfileTemplateDtoSchema)
});

export const ListProductArchitecturePoliciesResponseDtoSchema = z.object({
  policies: z.array(ProductArchitecturePolicyDtoSchema),
  activePolicy: ProductArchitecturePolicyDtoSchema.optional(),
  activeApprovedRevision: ArchitecturePolicyRevisionDtoSchema.optional()
});

export const GetArchitecturePolicyDetailResponseDtoSchema = z.object({
  policy: ProductArchitecturePolicyDtoSchema,
  revisions: z.array(ArchitecturePolicyRevisionDtoSchema),
  exceptions: z.array(ArchitecturePolicyExceptionDtoSchema)
});

export const CreateArchitecturePolicyRequestDtoSchema = z.object({
  slug: SlugSchema,
  name: z.string().trim().min(1).max(200),
  profileKind: ArchitecturePolicyProfileKindSchema,
  specification: ArchitecturePolicySpecificationDtoSchema.optional(),
  rationale: z.string().trim().min(1).max(2000).optional(),
  idempotencyKey: IdempotencyKeyDtoSchema.optional()
});

export const ProposePreserveExistingArchitecturePolicyRequestDtoSchema = z.object({
  repositoryId: NonEmptyIdSchema,
  snapshotId: NonEmptyIdSchema.optional(),
  policyId: NonEmptyIdSchema.optional(),
  slug: SlugSchema.optional(),
  name: z.string().trim().min(1).max(200).optional(),
  rationale: z.string().trim().min(1).max(2000).optional(),
  idempotencyKey: IdempotencyKeyDtoSchema.optional()
});

export const CreateArchitecturePolicyRevisionRequestDtoSchema = z.object({
  profileKind: ArchitecturePolicyProfileKindSchema.optional(),
  specification: ArchitecturePolicySpecificationDtoSchema,
  rationale: z.string().trim().min(1).max(2000),
  supersedesRevisionId: NonEmptyIdSchema.optional(),
  idempotencyKey: IdempotencyKeyDtoSchema.optional()
});

export const ApproveArchitecturePolicyRevisionRequestDtoSchema = z.object({
  rationale: z.string().trim().min(1).max(2000),
  expectedPolicyDigest: Sha256DtoSchema.optional(),
  idempotencyKey: IdempotencyKeyDtoSchema.optional()
});

export const ArchiveArchitecturePolicyRequestDtoSchema = z.object({
  rationale: z.string().trim().min(1).max(2000),
  idempotencyKey: IdempotencyKeyDtoSchema.optional()
});

export const CreateArchitecturePolicyExceptionRequestDtoSchema = z
  .object({
    basePolicyRevisionId: NonEmptyIdSchema.optional(),
    scopeKind: ArchitectureExceptionScopeKindSchema,
    repositoryId: NonEmptyIdSchema.optional(),
    initiativeId: NonEmptyIdSchema.optional(),
    overrides: z.array(ArchitecturePolicyOverrideItemDtoSchema).min(1),
    compatibleWithRepositoryExceptionIds: z.array(NonEmptyIdSchema).optional(),
    supersedesRepositoryRuleKeys: z.array(z.string().trim().min(1).max(120)).optional(),
    applicabilityNotes: z.string().trim().min(1).max(2000),
    rationale: z.string().trim().min(1).max(2000),
    expiresAt: InstantDtoSchema.optional(),
    reviewCondition: z.string().trim().min(1).max(1000).optional(),
    idempotencyKey: IdempotencyKeyDtoSchema.optional()
  })
  .refine((v) => v.scopeKind !== 'repository' || v.repositoryId !== undefined, {
    message: "repositoryId is required when scopeKind is 'repository'",
    path: ['repositoryId']
  })
  .refine((v) => v.scopeKind !== 'initiative' || v.initiativeId !== undefined, {
    message: "initiativeId is required when scopeKind is 'initiative'",
    path: ['initiativeId']
  });

export const ApproveArchitecturePolicyExceptionRequestDtoSchema = z.object({
  rationale: z.string().trim().min(1).max(2000),
  expectedExceptionDigest: Sha256DtoSchema.optional(),
  idempotencyKey: IdempotencyKeyDtoSchema.optional()
});

export const RevokeArchitecturePolicyExceptionRequestDtoSchema = z.object({
  rationale: z.string().trim().min(1).max(2000),
  idempotencyKey: IdempotencyKeyDtoSchema.optional()
});

export const ResolveEffectiveArchitecturePolicyRequestDtoSchema = z.object({
  initiativeId: NonEmptyIdSchema.optional(),
  repositoryId: NonEmptyIdSchema.optional(),
  targetMode: ArchitectureTargetModeSchema.optional(),
  raiseDecisionProposalOnConflict: z.boolean().optional()
});

export const ResolveArchitecturePolicyDecisionRequestDtoSchema = z.object({
  action: z.enum(['approve-recommended', 'select-alternative', 'modify', 'defer', 'reject']),
  selectedAlternativeId: z.string().trim().min(1).max(128).optional(),
  modifiedDecisionContent: z.string().trim().min(1).max(2000).optional(),
  rationale: z.string().trim().min(1).max(2000),
  expectedVersion: z.number().int().min(1),
  expectedInputDigest: Sha256DtoSchema,
  idempotencyKey: IdempotencyKeyDtoSchema.optional()
});
