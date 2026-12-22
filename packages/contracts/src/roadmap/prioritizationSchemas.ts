import { z } from 'zod';
import {
  BUSINESS_GOAL_ALIGNMENT_LEVELS,
  BUSINESS_GOAL_IMPORTANCES,
  BUSINESS_GOAL_LIFECYCLE_STATES,
  CUSTOMER_NEED_LEVELS,
  FEATURE_ALIGNMENT_CLASSIFICATIONS,
  FEATURE_DEPENDENCY_AUTHORITIES,
  FEATURE_DEPENDENCY_CONFIDENCE_LEVELS,
  FEATURE_DEPENDENCY_EDGE_STATUSES,
  FEATURE_DEPENDENCY_EDGE_TYPES,
  FEATURE_DEPENDENCY_REVISION_ORIGINS,
  isValidInstant,
  MAX_BUSINESS_GOAL_CONSTRAINT_LENGTH,
  MAX_BUSINESS_GOAL_DESCRIPTION_LENGTH,
  MAX_BUSINESS_GOAL_OUTCOME_LENGTH,
  MAX_BUSINESS_GOAL_TITLE_LENGTH,
  MAX_DEPENDENCY_CHANGE_SUMMARY_LENGTH,
  MAX_DEPENDENCY_MISSING_EVIDENCE_LENGTH,
  MAX_DEPENDENCY_RATIONALE_LENGTH,
  MAX_PRIORITY_ASSUMPTION_LENGTH,
  MAX_PRIORITY_CHANGE_SUMMARY_LENGTH,
  MAX_PRIORITY_MISSING_EVIDENCE_LENGTH,
  MAX_PRIORITY_RATIONALE_LENGTH,
  PRIORITY_AUTHORITIES,
  PRIORITY_CONFIDENCE_LEVELS,
  PRIORITY_CONFLICT_KINDS,
  PRIORITY_CONFLICT_STATUSES,
  PRIORITY_PROPOSAL_RUN_STATUSES,
  PRIORITY_REVISION_ORIGINS,
  PRIORITY_TIERS,
  QUALITATIVE_EFFORTS,
  QUALITATIVE_RISK_OR_VALUE_LEVELS,
  UNCERTAINTY_LEVELS
} from '@solutions-studio/domain';
import { ProductScopeDtoSchema } from '../product/schemas.js';
import { IdempotencyKeyDtoSchema, JobModelRuntimeDtoSchema } from '../jobs/schemas.js';
import { EvidenceReferenceDtoSchema } from '../requirements/schemas.js';
import {
  ClarificationProposalDtoSchema,
  FounderDecisionActionDtoSchema,
  FounderDecisionRecordDtoSchema
} from '../discovery/schemas.js';
import { FeatureSourcePriorityDtoSchema } from './schemas.js';

const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});
const Sha256DtoSchema = z.string().regex(/^[0-9a-f]{64}$/);
const NonEmptyIdSchema = z.string().trim().min(1).max(200);
const ActorTypeSchema = z.enum(['human', 'system', 'agent']);

// --- Business Goals ---

export const BusinessGoalImportanceSchema = z.enum(BUSINESS_GOAL_IMPORTANCES);
export const BusinessGoalLifecycleStateSchema = z.enum(BUSINESS_GOAL_LIFECYCLE_STATES);

export const ProductBusinessGoalDtoSchema = z.object({
  id: NonEmptyIdSchema,
  scope: ProductScopeDtoSchema,
  productId: NonEmptyIdSchema,
  title: z.string().trim().min(1).max(MAX_BUSINESS_GOAL_TITLE_LENGTH),
  description: z.string().trim().min(1).max(MAX_BUSINESS_GOAL_DESCRIPTION_LENGTH),
  targetOutcome: z.string().trim().min(1).max(MAX_BUSINESS_GOAL_OUTCOME_LENGTH),
  importance: BusinessGoalImportanceSchema,
  rank: z.number().int().min(1),
  explicitConstraints: z.array(z.string().trim().min(1).max(MAX_BUSINESS_GOAL_CONSTRAINT_LENGTH)),
  sourceEvidenceRef: EvidenceReferenceDtoSchema.optional(),
  lifecycleState: BusinessGoalLifecycleStateSchema,
  version: z.number().int().min(1),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedBy: NonEmptyIdSchema,
  updatedAt: InstantDtoSchema,
  archivedAt: InstantDtoSchema.optional(),
  archivedBy: NonEmptyIdSchema.optional(),
  archiveRationale: z.string().trim().min(1).max(MAX_BUSINESS_GOAL_CONSTRAINT_LENGTH).optional()
});

export const CreateBusinessGoalRequestSchema = z.object({
  title: z.string().trim().min(1).max(MAX_BUSINESS_GOAL_TITLE_LENGTH),
  description: z.string().trim().min(1).max(MAX_BUSINESS_GOAL_DESCRIPTION_LENGTH),
  targetOutcome: z.string().trim().min(1).max(MAX_BUSINESS_GOAL_OUTCOME_LENGTH),
  importance: BusinessGoalImportanceSchema,
  rank: z.number().int().min(1),
  explicitConstraints: z
    .array(z.string().trim().min(1).max(MAX_BUSINESS_GOAL_CONSTRAINT_LENGTH))
    .max(50)
    .optional(),
  sourceEvidenceRef: EvidenceReferenceDtoSchema.optional()
});

export const UpdateBusinessGoalRequestSchema = z.object({
  title: z.string().trim().min(1).max(MAX_BUSINESS_GOAL_TITLE_LENGTH).optional(),
  description: z.string().trim().min(1).max(MAX_BUSINESS_GOAL_DESCRIPTION_LENGTH).optional(),
  targetOutcome: z.string().trim().min(1).max(MAX_BUSINESS_GOAL_OUTCOME_LENGTH).optional(),
  importance: BusinessGoalImportanceSchema.optional(),
  rank: z.number().int().min(1).optional(),
  explicitConstraints: z
    .array(z.string().trim().min(1).max(MAX_BUSINESS_GOAL_CONSTRAINT_LENGTH))
    .max(50)
    .optional(),
  sourceEvidenceRef: EvidenceReferenceDtoSchema.nullable().optional(),
  expectedVersion: z.number().int().min(1).optional()
});

export const ArchiveBusinessGoalRequestSchema = z.object({
  rationale: z.string().trim().min(1).max(MAX_BUSINESS_GOAL_CONSTRAINT_LENGTH).optional(),
  expectedVersion: z.number().int().min(1).optional()
});

export const ListBusinessGoalsResponseSchema = z.object({
  goals: z.array(ProductBusinessGoalDtoSchema)
});

// --- Feature Prioritization ---

export const PriorityTierSchema = z.enum(PRIORITY_TIERS);
export const QualitativeEffortSchema = z.enum(QUALITATIVE_EFFORTS);
export const UncertaintyLevelSchema = z.enum(UNCERTAINTY_LEVELS);
export const PriorityConfidenceLevelSchema = z.enum(PRIORITY_CONFIDENCE_LEVELS);
export const PriorityAuthoritySchema = z.enum(PRIORITY_AUTHORITIES);
export const PriorityRevisionOriginSchema = z.enum(PRIORITY_REVISION_ORIGINS);
export const PriorityProposalRunStatusSchema = z.enum(PRIORITY_PROPOSAL_RUN_STATUSES);
export const PriorityConflictKindSchema = z.enum(PRIORITY_CONFLICT_KINDS);
export const PriorityConflictStatusSchema = z.enum(PRIORITY_CONFLICT_STATUSES);

export const PriorityScoringDimensionsDtoSchema = z.object({
  businessGoalAlignment: z.object({
    level: z.enum(BUSINESS_GOAL_ALIGNMENT_LEVELS),
    citedGoalIds: z.array(NonEmptyIdSchema),
    sourceEvidenceRefs: z.array(EvidenceReferenceDtoSchema),
    rationale: z.string().trim().min(1).max(MAX_PRIORITY_RATIONALE_LENGTH)
  }),
  customerNeed: z.object({
    level: z.enum(CUSTOMER_NEED_LEVELS),
    evidenceRefs: z.array(EvidenceReferenceDtoSchema),
    rationale: z.string().trim().min(1).max(MAX_PRIORITY_RATIONALE_LENGTH)
  }),
  riskProfile: z.object({
    level: z.enum(QUALITATIVE_RISK_OR_VALUE_LEVELS),
    rationale: z.string().trim().min(1).max(MAX_PRIORITY_RATIONALE_LENGTH)
  }),
  strategicValue: z.object({
    level: z.enum(QUALITATIVE_RISK_OR_VALUE_LEVELS),
    rationale: z.string().trim().min(1).max(MAX_PRIORITY_RATIONALE_LENGTH)
  }),
  capabilityGapImpact: z.object({
    alignmentRevisionId: NonEmptyIdSchema.optional(),
    classification: z.enum(FEATURE_ALIGNMENT_CLASSIFICATIONS).optional(),
    summary: z.string().trim().min(1).max(MAX_PRIORITY_RATIONALE_LENGTH)
  }),
  explicitConstraints: z.array(z.string().trim().min(1).max(MAX_PRIORITY_ASSUMPTION_LENGTH))
});

export const FeaturePriorityRevisionDtoSchema = z.object({
  id: NonEmptyIdSchema,
  priorityId: NonEmptyIdSchema,
  featureId: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  revisionNumber: z.number().int().min(1),
  supersedesRevisionId: NonEmptyIdSchema.optional(),
  revisionOrigin: PriorityRevisionOriginSchema,
  authority: PriorityAuthoritySchema,
  priorityTier: PriorityTierSchema,
  proposedRank: z.number().int().min(1).optional(),
  qualitativeEffort: QualitativeEffortSchema,
  uncertaintyLevel: UncertaintyLevelSchema,
  confidence: PriorityConfidenceLevelSchema,
  rationale: z.string().trim().min(1).max(MAX_PRIORITY_RATIONALE_LENGTH),
  scoringDimensions: PriorityScoringDimensionsDtoSchema,
  missingEvidence: z.array(z.string().trim().min(1).max(MAX_PRIORITY_MISSING_EVIDENCE_LENGTH)),
  explicitAssumptions: z.array(z.string().trim().min(1).max(MAX_PRIORITY_ASSUMPTION_LENGTH)),
  sourcePrioritySnapshot: FeatureSourcePriorityDtoSchema.optional(),
  pinnedFeatureRevisionId: NonEmptyIdSchema,
  pinnedFeatureContentDigest: Sha256DtoSchema,
  pinnedAlignmentRevisionId: NonEmptyIdSchema.optional(),
  contextManifestId: NonEmptyIdSchema.optional(),
  proposalRunId: NonEmptyIdSchema.optional(),
  contentDigest: Sha256DtoSchema,
  createdBy: NonEmptyIdSchema,
  createdByActorType: ActorTypeSchema,
  createdAt: InstantDtoSchema,
  changeSummary: z.string().trim().min(1).max(MAX_PRIORITY_CHANGE_SUMMARY_LENGTH).optional()
});

export const FeaturePriorityRecordDtoSchema = z.object({
  id: NonEmptyIdSchema,
  scope: ProductScopeDtoSchema,
  productId: NonEmptyIdSchema,
  featureId: NonEmptyIdSchema,
  activeRevisionId: NonEmptyIdSchema,
  pendingRevisionId: NonEmptyIdSchema.optional(),
  latestAiRevisionId: NonEmptyIdSchema.optional(),
  latestRevisionNumber: z.number().int().min(1),
  authority: PriorityAuthoritySchema,
  approvedBy: NonEmptyIdSchema.optional(),
  approvedByName: z.string().trim().min(1).max(200).optional(),
  approvedAt: InstantDtoSchema.optional(),
  approvedRevisionId: NonEmptyIdSchema.optional(),
  version: z.number().int().min(1),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedBy: NonEmptyIdSchema,
  updatedAt: InstantDtoSchema
});

export const FeaturePriorityWithRevisionsDtoSchema = z.object({
  record: FeaturePriorityRecordDtoSchema,
  activeRevision: FeaturePriorityRevisionDtoSchema,
  pendingRevision: FeaturePriorityRevisionDtoSchema.optional(),
  latestAiRevision: FeaturePriorityRevisionDtoSchema.optional()
});

export const PriorityProposalRunDtoSchema = z.object({
  id: NonEmptyIdSchema,
  scope: ProductScopeDtoSchema,
  productId: NonEmptyIdSchema,
  backgroundJobId: NonEmptyIdSchema.optional(),
  contextManifestId: NonEmptyIdSchema,
  contextManifestHash: Sha256DtoSchema,
  pinnedGoalIds: z.array(NonEmptyIdSchema),
  pinnedFeatureRevisionMap: z.record(NonEmptyIdSchema, NonEmptyIdSchema),
  pinnedAlignmentRunId: NonEmptyIdSchema.optional(),
  inputDigest: Sha256DtoSchema,
  status: PriorityProposalRunStatusSchema,
  summary: z.string(),
  modelProvider: z.string().optional(),
  modelId: z.string().optional(),
  omissionDisclosures: z.array(z.string()),
  missingEvidenceDisclosures: z.array(z.string()),
  emittedProposalIds: z.array(NonEmptyIdSchema),
  graphDigest: Sha256DtoSchema.optional(),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedAt: InstantDtoSchema,
  completedAt: InstantDtoSchema.optional()
});

export const StartFeaturePrioritizationRequestSchema = z.object({
  goalIds: z.array(NonEmptyIdSchema).max(100).optional(),
  featureIds: z.array(NonEmptyIdSchema).max(200).optional(),
  forceRepropose: z.boolean().optional(),
  idempotencyKey: IdempotencyKeyDtoSchema.optional(),
  modelRuntime: JobModelRuntimeDtoSchema.optional()
});

export const StartFeaturePrioritizationResponseSchema = z.object({
  jobId: NonEmptyIdSchema,
  status: z.string()
});

export const ListPriorityProposalRunsResponseSchema = z.object({
  runs: z.array(PriorityProposalRunDtoSchema)
});

export const GetPriorityProposalRunResponseSchema = z.object({
  run: PriorityProposalRunDtoSchema
});

export const ListFeaturePrioritiesResponseSchema = z.object({
  priorities: z.array(FeaturePriorityWithRevisionsDtoSchema)
});

export const GetFeaturePriorityResponseSchema = FeaturePriorityWithRevisionsDtoSchema;

export const ListFeaturePriorityRevisionsResponseSchema = z.object({
  record: FeaturePriorityRecordDtoSchema,
  revisions: z.array(FeaturePriorityRevisionDtoSchema)
});

export const ReviewFeaturePriorityRequestSchema = z.object({
  action: z.enum(['approve-active', 'approve-pending', 'dismiss-pending']),
  rationale: z.string().trim().min(1).max(MAX_PRIORITY_CHANGE_SUMMARY_LENGTH).optional(),
  expectedVersion: z.number().int().min(1).optional()
});

export const OverrideFeaturePriorityItemSchema = z.object({
  featureId: NonEmptyIdSchema,
  priorityTier: PriorityTierSchema,
  proposedRank: z.number().int().min(1).optional(),
  rationale: z.string().trim().min(1).max(MAX_PRIORITY_RATIONALE_LENGTH),
  qualitativeEffort: QualitativeEffortSchema.optional(),
  uncertaintyLevel: UncertaintyLevelSchema.optional(),
  expectedVersion: z.number().int().min(1).optional()
});

export const OverrideFeaturePriorityOrderRequestSchema = z.object({
  overrides: z.array(OverrideFeaturePriorityItemSchema).min(1).max(200),
  changeSummary: z.string().trim().min(1).max(MAX_PRIORITY_CHANGE_SUMMARY_LENGTH).optional()
});

export const OverrideFeaturePriorityOrderResponseSchema = z.object({
  updated: z.array(FeaturePriorityWithRevisionsDtoSchema),
  softWarnings: z.array(
    z.object({
      edgeId: NonEmptyIdSchema,
      edgeType: z.string(),
      edgeStatus: z.string(),
      prerequisiteFeatureId: NonEmptyIdSchema,
      dependentFeatureId: NonEmptyIdSchema,
      violationKind: z.enum(['rank-inversion', 'deferred-prerequisite']),
      message: z.string(),
      remediationOptions: z.array(z.string())
    })
  )
});

export const DeferFeaturePriorityRequestSchema = z.object({
  rationale: z.string().trim().min(1).max(MAX_PRIORITY_RATIONALE_LENGTH),
  alsoDeferFeatureIds: z.array(NonEmptyIdSchema).max(100).optional(),
  expectedVersion: z.number().int().min(1).optional()
});

// --- Dependency Graph & Edges ---

export const FeatureDependencyEdgeTypeSchema = z.enum(FEATURE_DEPENDENCY_EDGE_TYPES);
export const FeatureDependencyEdgeStatusSchema = z.enum(FEATURE_DEPENDENCY_EDGE_STATUSES);
export const FeatureDependencyAuthoritySchema = z.enum(FEATURE_DEPENDENCY_AUTHORITIES);
export const FeatureDependencyRevisionOriginSchema = z.enum(FEATURE_DEPENDENCY_REVISION_ORIGINS);
export const FeatureDependencyConfidenceSchema = z.enum(FEATURE_DEPENDENCY_CONFIDENCE_LEVELS);

export const DependencyEvidenceRefDtoSchema = z.object({
  kind: z.enum(['source-evidence', 'capability-alignment', 'business-goal']),
  evidenceRef: EvidenceReferenceDtoSchema.optional(),
  refId: NonEmptyIdSchema.optional(),
  summary: z.string().trim().min(1).max(500)
});

export const FeatureDependencyEdgeRevisionDtoSchema = z.object({
  id: NonEmptyIdSchema,
  edgeId: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  revisionNumber: z.number().int().min(1),
  supersedesRevisionId: NonEmptyIdSchema.optional(),
  revisionOrigin: FeatureDependencyRevisionOriginSchema,
  authority: FeatureDependencyAuthoritySchema,
  status: FeatureDependencyEdgeStatusSchema,
  edgeType: FeatureDependencyEdgeTypeSchema,
  rationale: z.string().trim().min(1).max(MAX_DEPENDENCY_RATIONALE_LENGTH),
  evidence: z.array(DependencyEvidenceRefDtoSchema),
  missingEvidence: z.array(z.string().trim().min(1).max(MAX_DEPENDENCY_MISSING_EVIDENCE_LENGTH)),
  confidence: FeatureDependencyConfidenceSchema,
  proposalRunId: NonEmptyIdSchema.optional(),
  contentDigest: Sha256DtoSchema,
  createdBy: NonEmptyIdSchema,
  createdByActorType: ActorTypeSchema,
  createdAt: InstantDtoSchema,
  changeSummary: z.string().trim().min(1).max(MAX_DEPENDENCY_CHANGE_SUMMARY_LENGTH).optional()
});

export const FeatureDependencyEdgeDtoSchema = z.object({
  id: NonEmptyIdSchema,
  scope: ProductScopeDtoSchema,
  productId: NonEmptyIdSchema,
  prerequisiteFeatureId: NonEmptyIdSchema,
  dependentFeatureId: NonEmptyIdSchema,
  edgeType: FeatureDependencyEdgeTypeSchema,
  status: FeatureDependencyEdgeStatusSchema,
  authority: FeatureDependencyAuthoritySchema,
  activeRevisionId: NonEmptyIdSchema,
  latestRevisionNumber: z.number().int().min(1),
  approvedBy: NonEmptyIdSchema.optional(),
  approvedAt: InstantDtoSchema.optional(),
  version: z.number().int().min(1),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedBy: NonEmptyIdSchema,
  updatedAt: InstantDtoSchema
});

export const FeatureDependencyGraphNodeDtoSchema = z.object({
  featureId: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  title: z.string().optional(),
  effectiveRank: z.number().int().min(1).optional(),
  isDeferred: z.boolean().optional(),
  prerequisites: z.array(NonEmptyIdSchema),
  dependents: z.array(NonEmptyIdSchema)
});

export const FeatureDependencyGraphDtoSchema = z.object({
  scope: ProductScopeDtoSchema,
  productId: NonEmptyIdSchema,
  nodes: z.array(FeatureDependencyGraphNodeDtoSchema),
  edges: z.array(FeatureDependencyEdgeDtoSchema),
  quarantinedEdges: z.array(FeatureDependencyEdgeDtoSchema),
  executionOrder: z.array(NonEmptyIdSchema),
  isAcyclic: z.boolean(),
  cycles: z.array(z.array(NonEmptyIdSchema)),
  canonicalJson: z.string(),
  graphDigest: Sha256DtoSchema
});

export const CreateFeatureDependencyEdgeRequestSchema = z.object({
  prerequisiteFeatureId: NonEmptyIdSchema,
  dependentFeatureId: NonEmptyIdSchema,
  edgeType: FeatureDependencyEdgeTypeSchema,
  rationale: z.string().trim().min(1).max(MAX_DEPENDENCY_RATIONALE_LENGTH),
  evidence: z.array(DependencyEvidenceRefDtoSchema).optional(),
  missingEvidence: z
    .array(z.string().trim().min(1).max(MAX_DEPENDENCY_MISSING_EVIDENCE_LENGTH))
    .optional(),
  confidence: FeatureDependencyConfidenceSchema.optional()
});

export const ReviewFeatureDependencyEdgeRequestSchema = z.object({
  status: z.enum(['accepted', 'rejected', 'superseded']),
  edgeType: FeatureDependencyEdgeTypeSchema.optional(),
  rationale: z.string().trim().min(1).max(MAX_DEPENDENCY_RATIONALE_LENGTH).optional(),
  expectedVersion: z.number().int().min(1).optional()
});

// --- Conflicts ---

export const PriorityConflictRecordDtoSchema = z.object({
  id: NonEmptyIdSchema,
  scope: ProductScopeDtoSchema,
  productId: NonEmptyIdSchema,
  proposalRunId: NonEmptyIdSchema.optional(),
  conflictKind: PriorityConflictKindSchema,
  status: PriorityConflictStatusSchema,
  affectedFeatureIds: z.array(NonEmptyIdSchema),
  affectedEdgeIds: z.array(NonEmptyIdSchema),
  cyclePath: z.array(NonEmptyIdSchema).optional(),
  title: z.string(),
  rationale: z.string(),
  remediationOptions: z.array(z.string()),
  linkedDecisionProposalId: NonEmptyIdSchema.optional(),
  resolutionNotes: z.string().optional(),
  resolvedBy: NonEmptyIdSchema.optional(),
  resolvedAt: InstantDtoSchema.optional(),
  version: z.number().int().min(1),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedAt: InstantDtoSchema
});

export const ListPriorityConflictsResponseSchema = z.object({
  conflicts: z.array(PriorityConflictRecordDtoSchema)
});

export const ResolvePriorityConflictRequestSchema = z.object({
  status: z.enum(['resolved', 'dismissed']),
  resolutionNotes: z.string().trim().min(1).max(2000),
  expectedVersion: z.number().int().min(1).optional()
});

// --- Product-Scoped Decision Queue ---

export const ListProductDecisionProposalsResponseSchema = z.object({
  proposals: z.array(ClarificationProposalDtoSchema),
  historicalProposals: z.array(ClarificationProposalDtoSchema)
});

export const RecordProductFounderDecisionRequestSchema = z.object({
  action: FounderDecisionActionDtoSchema,
  selectedAlternativeId: z.string().trim().min(1).max(128).optional(),
  modifiedDecisionContent: z.string().trim().min(1).max(2000).optional(),
  rationale: z.string().trim().min(1).max(2000),
  expectedProposalVersion: z.number().int().min(1).optional(),
  acceptedAssumptions: z.boolean().optional()
});

export const RecordProductFounderDecisionResponseSchema = z.object({
  proposal: ClarificationProposalDtoSchema,
  decision: FounderDecisionRecordDtoSchema
});

export const ListProductFounderDecisionsResponseSchema = z.object({
  decisions: z.array(FounderDecisionRecordDtoSchema)
});
