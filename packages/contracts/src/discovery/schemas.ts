import { z } from 'zod';
import {
  CLARIFICATION_PROPOSAL_STATUSES,
  DESIGN_RESOLUTION_IMPACTS,
  DISCOVERY_SESSION_STATUSES,
  FOUNDER_DECISION_ACTIONS,
  isValidInstant,
  MAX_BEHAVIORAL_NOTE_LENGTH,
  MAX_DISCOVERY_INTENT_SUMMARY_LENGTH,
  MAX_DISCOVERY_TITLE_LENGTH,
  MAX_OBSERVED_ELEMENT_LENGTH,
  MAX_PROPOSAL_QUESTION_LENGTH,
  MAX_PROPOSAL_SCOPE_SUMMARY_LENGTH,
  MAX_PROPOSAL_TEXT_FIELD_LENGTH,
  MAX_PROPOSAL_WHY_MATERIAL_LENGTH,
  PROPOSAL_AUTHORITY_CLASSES,
  PROPOSAL_DESIGN_ACTIONS,
  REMEDIATION_PATH_KINDS,
  REMEDIATION_PATH_STATUSES
} from '@solutions-studio/domain';
import { InitiativeScopeDtoSchema, PlanningScopeDtoSchema } from '../product/schemas.js';
import {
  BackgroundJobAttemptDtoSchema,
  BackgroundJobDtoSchema,
  ConfirmedDesignObservationDtoSchema,
  IdempotencyKeyDtoSchema,
  JobResultReferenceDtoSchema
} from '../jobs/schemas.js';
import {
  CandidateFindingDtoSchema,
  EvidenceReferenceDtoSchema,
  RequirementRevisionDtoSchema
} from '../requirements/schemas.js';

const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});

const Sha256DtoSchema = z.string().regex(/^[a-f0-9]{64}$/);
const NonEmptyIdSchema = z.string().trim().min(1).max(200);

export const DiscoverySessionStatusSchema = z.enum(DISCOVERY_SESSION_STATUSES);

export { ConfirmedDesignObservationDtoSchema };

export const ConfirmedDesignObservationInputDtoSchema = z.object({
  observationId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._-]{1,64}$/),
  designArtifactId: NonEmptyIdSchema,
  designRevisionId: NonEmptyIdSchema,
  screenId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._:-]{1,128}$/),
  regionRef: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._:-]{1,128}$/)
    .optional(),
  observedElement: z.string().trim().min(1).max(MAX_OBSERVED_ELEMENT_LENGTH),
  behavioralNote: z.string().trim().min(1).max(MAX_BEHAVIORAL_NOTE_LENGTH).optional()
});

export const WaitingDecisionSummaryDtoSchema = z.object({
  jobId: NonEmptyIdSchema,
  reason: z.string().max(500),
  decisionRefs: z.array(JobResultReferenceDtoSchema),
  pausedAt: InstantDtoSchema
});

export const DiscoverySessionDtoSchema = z.object({
  id: NonEmptyIdSchema,
  scope: PlanningScopeDtoSchema,
  title: z.string().trim().min(1).max(MAX_DISCOVERY_TITLE_LENGTH),
  featureIntentSummary: z.string().trim().min(1).max(MAX_DISCOVERY_INTENT_SUMMARY_LENGTH),
  featureIntentDigest: Sha256DtoSchema,
  featureIntentSourceId: NonEmptyIdSchema.optional(),
  featureIntentSourceRevisionId: NonEmptyIdSchema.optional(),
  contextManifestId: NonEmptyIdSchema.optional(),
  contextManifestHash: Sha256DtoSchema.optional(),
  status: DiscoverySessionStatusSchema,
  latestJobId: NonEmptyIdSchema.optional(),
  jobIds: z.array(NonEmptyIdSchema),
  resultRefs: z.array(JobResultReferenceDtoSchema),
  waitingDecisionSummary: WaitingDecisionSummaryDtoSchema.optional(),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedAt: InstantDtoSchema,
  version: z.number().int().positive()
});

export const StartDiscoverySessionRequestDtoSchema = z
  .object({
    initiativeId: NonEmptyIdSchema.optional(),
    title: z.string().trim().min(1).max(MAX_DISCOVERY_TITLE_LENGTH),
    featureIntent: z.string().trim().min(1).optional(),
    featureIntentSummary: z
      .string()
      .trim()
      .min(1)
      .max(MAX_DISCOVERY_INTENT_SUMMARY_LENGTH)
      .optional(),
    featureIntentSourceId: NonEmptyIdSchema.optional(),
    contextManifestId: NonEmptyIdSchema.optional(),
    repositoryId: NonEmptyIdSchema.optional(),
    repositorySnapshotId: NonEmptyIdSchema.optional(),
    requiredSourceIds: z.array(NonEmptyIdSchema).optional(),
    excludedSourceIds: z.array(NonEmptyIdSchema).optional(),
    selectedSourceRevisionIds: z.record(NonEmptyIdSchema, NonEmptyIdSchema).optional(),
    productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
    initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
    requireDesignArtifacts: z.boolean().optional(),
    requireRepositorySnapshot: z.boolean().optional(),
    confirmedDesignObservations: z.array(ConfirmedDesignObservationInputDtoSchema).optional(),
    idempotencyKey: IdempotencyKeyDtoSchema.optional()
  })
  .refine((data) => Boolean(data.featureIntent?.trim() || data.featureIntentSummary?.trim()), {
    message: 'Either featureIntent or featureIntentSummary must be provided',
    path: ['featureIntent']
  });

export const CompileDiscoverySessionRequestDtoSchema = z.object({
  featureIntent: z.string().trim().min(1).optional(),
  featureIntentSummary: z
    .string()
    .trim()
    .min(1)
    .max(MAX_DISCOVERY_INTENT_SUMMARY_LENGTH)
    .optional(),
  contextManifestId: NonEmptyIdSchema.optional(),
  repositoryId: NonEmptyIdSchema.optional(),
  repositorySnapshotId: NonEmptyIdSchema.optional(),
  requiredSourceIds: z.array(NonEmptyIdSchema).optional(),
  excludedSourceIds: z.array(NonEmptyIdSchema).optional(),
  selectedSourceRevisionIds: z.record(NonEmptyIdSchema, NonEmptyIdSchema).optional(),
  productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
  initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
  requireDesignArtifacts: z.boolean().optional(),
  requireRepositorySnapshot: z.boolean().optional(),
  confirmedDesignObservations: z.array(ConfirmedDesignObservationInputDtoSchema).optional(),
  idempotencyKey: IdempotencyKeyDtoSchema.optional()
});

export const CompileDiscoverySessionResponseDtoSchema = z.object({
  session: DiscoverySessionDtoSchema,
  job: BackgroundJobDtoSchema,
  idempotentReplay: z.boolean()
});

export const StartDiscoverySessionResponseDtoSchema = z.object({
  session: DiscoverySessionDtoSchema,
  job: BackgroundJobDtoSchema,
  idempotentReplay: z.boolean()
});

export const ListDiscoverySessionsResponseDtoSchema = z.object({
  sessions: z.array(DiscoverySessionDtoSchema)
});

export const DesignProposalReferenceDtoSchema = z
  .object({
    designArtifactId: NonEmptyIdSchema,
    designRevisionId: NonEmptyIdSchema,
    revisionNumber: z.number().int().min(1),
    screenId: z.string().trim().min(1).max(128).optional(),
    regionRef: z.string().trim().min(1).max(128).optional()
  })
  .refine((data) => data.regionRef === undefined || data.screenId !== undefined, {
    message: 'regionRef requires screenId to be specified',
    path: ['regionRef']
  });

export const EstablishedFactDtoSchema = z.object({
  statement: z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH),
  evidence: z.array(EvidenceReferenceDtoSchema).min(1)
});

export const ProposalAlternativeDtoSchema = z.object({
  id: z.string().trim().min(1).max(128),
  label: z.string().trim().min(1).max(300),
  description: z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH),
  tradeoffs: z.array(z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH)).min(1),
  isEngineeringDefault: z.boolean().optional(),
  designAction: z.enum(PROPOSAL_DESIGN_ACTIONS).optional(),
  supportingEvidence: z.array(EvidenceReferenceDtoSchema).optional()
});

export const ProposalGenerationProvenanceDtoSchema = z.object({
  provider: z.string().trim().min(1).max(120).optional(),
  model: z.string().trim().min(1).max(120).optional(),
  generatedAt: InstantDtoSchema
});

export const ClarificationProposalDtoSchema = z
  .object({
    id: NonEmptyIdSchema,
    version: z.number().int().min(1),
    scope: InitiativeScopeDtoSchema,
    sessionId: NonEmptyIdSchema.optional(),
    contextManifestId: NonEmptyIdSchema.optional(),
    contextManifestHash: Sha256DtoSchema.optional(),
    inputDigest: Sha256DtoSchema,
    groupKey: Sha256DtoSchema,
    status: z.enum(CLARIFICATION_PROPOSAL_STATUSES),
    authorityClass: z.enum(PROPOSAL_AUTHORITY_CLASSES),
    requiresFounderDecision: z.boolean(),
    findingIds: z.array(NonEmptyIdSchema).min(1),
    findingStableKeys: z.array(NonEmptyIdSchema).optional(),
    affectedRequirementRevisionIds: z.array(NonEmptyIdSchema),
    affectedScopeSummary: z.string().trim().min(1).max(MAX_PROPOSAL_SCOPE_SUMMARY_LENGTH),
    question: z.string().trim().min(1).max(MAX_PROPOSAL_QUESTION_LENGTH),
    whyMaterial: z.string().trim().min(1).max(MAX_PROPOSAL_WHY_MATERIAL_LENGTH),
    alternatives: z.array(ProposalAlternativeDtoSchema).min(2),
    recommendedAlternativeId: z.string().trim().min(1).max(128),
    recommendationRationale: z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH),
    recommendationTradeoffs: z
      .array(z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH))
      .min(1),
    recommendationStatus: z.literal('proposed'),
    evidence: z.array(EvidenceReferenceDtoSchema).min(1),
    establishedFacts: z.array(EstablishedFactDtoSchema).min(1),
    explicitAssumptions: z.array(z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH)),
    isDesignRelated: z.boolean(),
    designResolutionImpact: z.enum(DESIGN_RESOLUTION_IMPACTS).optional(),
    designReferences: z.array(DesignProposalReferenceDtoSchema),
    generationProvenance: ProposalGenerationProvenanceDtoSchema.optional(),
    priorityRank: z.number().int().min(1).optional(),
    supersedesProposalId: NonEmptyIdSchema.optional(),
    supersededByProposalId: NonEmptyIdSchema.optional(),
    staleReason: z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH).optional(),
    selectedAlternativeId: z.string().trim().min(1).max(128).optional(),
    modifiedDecisionContent: z
      .string()
      .trim()
      .min(1)
      .max(MAX_PROPOSAL_TEXT_FIELD_LENGTH)
      .optional(),
    decisionRationale: z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH).optional(),
    answeredBy: NonEmptyIdSchema.optional(),
    answeredAt: InstantDtoSchema.optional(),
    latestDecisionId: NonEmptyIdSchema.optional(),
    founderEvidenceSourceRevisionId: NonEmptyIdSchema.optional(),
    createdBy: NonEmptyIdSchema,
    createdAt: InstantDtoSchema,
    updatedAt: InstantDtoSchema
  })
  .superRefine((data, ctx) => {
    if ((data.contextManifestId !== undefined) !== (data.contextManifestHash !== undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'contextManifestId and contextManifestHash must both be provided or omitted',
        path: ['contextManifestHash']
      });
    }
    if (data.authorityClass === 'material-product-decision' && !data.requiresFounderDecision) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'material-product-decision requires requiresFounderDecision=true',
        path: ['requiresFounderDecision']
      });
    }
    if (data.isDesignRelated !== (data.designResolutionImpact !== undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'designResolutionImpact must be present iff isDesignRelated is true',
        path: ['designResolutionImpact']
      });
    }
    if (data.designReferences.length > 0 && !data.isDesignRelated) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'designReferences require isDesignRelated=true',
        path: ['isDesignRelated']
      });
    }
    const altIds = new Set(data.alternatives.map((a) => a.id));
    if (!altIds.has(data.recommendedAlternativeId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'recommendedAlternativeId must reference an alternative id',
        path: ['recommendedAlternativeId']
      });
    }
    for (const [idx, alt] of data.alternatives.entries()) {
      if (data.isDesignRelated && alt.designAction === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Design-related proposal alternative requires designAction',
          path: ['alternatives', idx, 'designAction']
        });
      }
      if (!data.isDesignRelated && alt.designAction !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Non-design proposal alternative must not specify designAction',
          path: ['alternatives', idx, 'designAction']
        });
      }
    }
    if (data.status === 'SUPERSEDED' && data.supersededByProposalId === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'SUPERSEDED status requires supersededByProposalId',
        path: ['supersededByProposalId']
      });
    }
    if (data.status === 'STALE' && data.staleReason === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'STALE status requires staleReason',
        path: ['staleReason']
      });
    }
    if (data.status === 'ANSWERED') {
      if (data.selectedAlternativeId === undefined && data.modifiedDecisionContent === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'ANSWERED status requires selectedAlternativeId or modifiedDecisionContent',
          path: ['selectedAlternativeId']
        });
      }
      if (data.selectedAlternativeId !== undefined && !altIds.has(data.selectedAlternativeId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'selectedAlternativeId must reference an alternative id',
          path: ['selectedAlternativeId']
        });
      }
      if (
        data.decisionRationale === undefined ||
        data.answeredBy === undefined ||
        data.answeredAt === undefined
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'ANSWERED status requires decisionRationale, answeredBy, and answeredAt',
          path: ['decisionRationale']
        });
      }
    }
  });

export const NonDecisionRemediationPathDtoSchema = z.object({
  id: NonEmptyIdSchema,
  scope: InitiativeScopeDtoSchema,
  sessionId: NonEmptyIdSchema.optional(),
  contextManifestId: NonEmptyIdSchema.optional(),
  contextManifestHash: Sha256DtoSchema.optional(),
  inputDigest: Sha256DtoSchema,
  findingId: NonEmptyIdSchema,
  findingStableKey: NonEmptyIdSchema.optional(),
  remediationKind: z.enum(REMEDIATION_PATH_KINDS),
  status: z.enum(REMEDIATION_PATH_STATUSES),
  actionRequired: z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH),
  rationale: z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH),
  missingEvidence: z.array(z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH)),
  evidence: z.array(EvidenceReferenceDtoSchema),
  designReferences: z.array(DesignProposalReferenceDtoSchema),
  supersededByRemediationPathId: NonEmptyIdSchema.optional(),
  resolvedAt: InstantDtoSchema.optional(),
  resolutionReason: z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH).optional(),
  createdBy: NonEmptyIdSchema,
  createdAt: InstantDtoSchema,
  updatedAt: InstantDtoSchema
});

export const ClarificationProposalGenerationItemDtoSchema = z.object({
  groupKey: Sha256DtoSchema,
  findingIds: z.array(NonEmptyIdSchema).min(1),
  affectedRequirementRevisionIds: z.array(NonEmptyIdSchema),
  affectedScopeSummary: z.string().trim().min(1).max(MAX_PROPOSAL_SCOPE_SUMMARY_LENGTH),
  authorityClass: z.enum(PROPOSAL_AUTHORITY_CLASSES),
  requiresFounderDecision: z.boolean(),
  status: z.enum(CLARIFICATION_PROPOSAL_STATUSES).optional(),
  question: z.string().trim().min(1).max(MAX_PROPOSAL_QUESTION_LENGTH),
  whyMaterial: z.string().trim().min(1).max(MAX_PROPOSAL_WHY_MATERIAL_LENGTH),
  alternatives: z.array(ProposalAlternativeDtoSchema).min(2),
  recommendedAlternativeId: z.string().trim().min(1).max(128),
  recommendationRationale: z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH),
  recommendationTradeoffs: z
    .array(z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH))
    .min(1),
  evidence: z.array(EvidenceReferenceDtoSchema).min(1),
  establishedFacts: z.array(EstablishedFactDtoSchema).min(1),
  explicitAssumptions: z.array(z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH)),
  isDesignRelated: z.boolean(),
  designResolutionImpact: z.enum(DESIGN_RESOLUTION_IMPACTS).optional(),
  designReferences: z.array(DesignProposalReferenceDtoSchema)
});

export const ClarificationProposalGenerationResponseDtoSchema = z.object({
  proposals: z.array(ClarificationProposalGenerationItemDtoSchema)
});

export const GenerateClarificationProposalsRequestDtoSchema = z.object({});

export const GenerateClarificationProposalsResponseDtoSchema = z.object({
  sessionId: NonEmptyIdSchema,
  scope: InitiativeScopeDtoSchema,
  proposals: z.array(ClarificationProposalDtoSchema),
  historicalProposals: z.array(ClarificationProposalDtoSchema),
  remediationPaths: z.array(NonDecisionRemediationPathDtoSchema),
  createdCount: z.number().int().nonnegative(),
  reusedCount: z.number().int().nonnegative(),
  supersededCount: z.number().int().nonnegative(),
  staleCount: z.number().int().nonnegative(),
  skippedAnsweredCount: z.number().int().nonnegative()
});

export const FounderDecisionActionDtoSchema = z.enum(FOUNDER_DECISION_ACTIONS);

export const FounderDecisionRecordDtoSchema = z.object({
  id: NonEmptyIdSchema,
  decisionRevision: z.number().int().min(1),
  supersedesDecisionId: NonEmptyIdSchema.optional(),
  proposalId: NonEmptyIdSchema,
  proposalVersionBefore: z.number().int().min(1),
  proposalVersionAfter: z.number().int().min(2),
  proposalInputDigest: Sha256DtoSchema,
  scope: InitiativeScopeDtoSchema,
  sessionId: NonEmptyIdSchema.optional(),
  contextManifestId: NonEmptyIdSchema.optional(),
  contextManifestHash: Sha256DtoSchema.optional(),
  action: FounderDecisionActionDtoSchema,
  authorityClass: z.enum(PROPOSAL_AUTHORITY_CLASSES),
  selectedAlternativeId: z.string().trim().min(1).max(128).optional(),
  decisionContent: z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH),
  rationale: z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH),
  actorId: NonEmptyIdSchema,
  actorName: z.string().trim().min(1).max(200),
  actorType: z.literal('human'),
  decidedAt: InstantDtoSchema,
  findingIds: z.array(NonEmptyIdSchema),
  affectedRequirementRevisionIds: z.array(NonEmptyIdSchema),
  evidence: z.array(EvidenceReferenceDtoSchema),
  designReferences: z.array(DesignProposalReferenceDtoSchema),
  recordedAssumptions: z.array(z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH)),
  isAcceptedAssumption: z.boolean(),
  bulkBatchId: NonEmptyIdSchema.optional(),
  founderEvidenceSourceId: NonEmptyIdSchema.optional(),
  founderEvidenceSourceRevisionId: NonEmptyIdSchema.optional(),
  founderEvidenceRef: EvidenceReferenceDtoSchema.optional()
});

export const DecisionQueueReadinessSummaryDtoSchema = z.object({
  openCount: z.number().int().nonnegative(),
  deferredCount: z.number().int().nonnegative(),
  rejectedCount: z.number().int().nonnegative(),
  staleCount: z.number().int().nonnegative(),
  answeredCount: z.number().int().nonnegative(),
  openRemediationCount: z.number().int().nonnegative(),
  blockingProposalIds: z.array(NonEmptyIdSchema),
  isDecisionQueueClear: z.boolean(),
  blockingReasons: z.array(z.string())
});

// Strictly omit client-supplied actorId or actorType — derived exclusively from authenticated request.actor
export const RecordFounderDecisionRequestDtoSchema = z
  .object({
    action: FounderDecisionActionDtoSchema,
    expectedVersion: z.number().int().min(1),
    expectedInputDigest: Sha256DtoSchema,
    selectedAlternativeId: z.string().trim().min(1).max(128).optional(),
    modifiedDecisionContent: z
      .string()
      .trim()
      .min(1)
      .max(MAX_PROPOSAL_TEXT_FIELD_LENGTH)
      .optional(),
    rationale: z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH)
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.action === 'select-alternative' && data.selectedAlternativeId === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "selectedAlternativeId is required for action 'select-alternative'",
        path: ['selectedAlternativeId']
      });
    }
    if (data.action === 'modify' && data.modifiedDecisionContent === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "modifiedDecisionContent is required for action 'modify'",
        path: ['modifiedDecisionContent']
      });
    }
  });

export const RecordFounderDecisionResponseDtoSchema = z.object({
  proposal: ClarificationProposalDtoSchema,
  decision: FounderDecisionRecordDtoSchema,
  readiness: DecisionQueueReadinessSummaryDtoSchema,
  resolvedFindingIds: z.array(NonEmptyIdSchema)
});

export const BulkDecisionSelectionItemDtoSchema = z
  .object({
    proposalId: NonEmptyIdSchema,
    expectedVersion: z.number().int().min(1),
    expectedInputDigest: Sha256DtoSchema,
    expectedRecommendedAlternativeId: z.string().trim().min(1).max(128)
  })
  .strict();

export const BulkDecisionPreviewRequestDtoSchema = z
  .object({
    items: z
      .array(BulkDecisionSelectionItemDtoSchema)
      .min(1)
      .max(50)
      .refine((items) => new Set(items.map((i) => i.proposalId)).size === items.length, {
        message: 'Duplicate proposalId entries are not allowed in bulk selection'
      })
  })
  .strict();

export const BulkDecisionPreviewItemDtoSchema = z.object({
  proposalId: NonEmptyIdSchema,
  question: z.string(),
  status: z.enum(CLARIFICATION_PROPOSAL_STATUSES),
  authorityClass: z.enum(PROPOSAL_AUTHORITY_CLASSES),
  version: z.number().int().min(1),
  inputDigest: Sha256DtoSchema,
  recommendedAlternativeId: z.string(),
  recommendedAlternativeLabel: z.string(),
  explicitAssumptions: z.array(z.string()),
  eligible: z.boolean(),
  conflictReason: z.string().optional(),
  staleReason: z.string().optional()
});

export const BulkDecisionPreviewResponseDtoSchema = z.object({
  previewDigest: Sha256DtoSchema,
  eligible: z.boolean(),
  items: z.array(BulkDecisionPreviewItemDtoSchema),
  relatedness: z.object({
    sharedSessionId: NonEmptyIdSchema.optional(),
    sharedInitiativeId: NonEmptyIdSchema,
    authorityClasses: z.array(z.enum(PROPOSAL_AUTHORITY_CLASSES)),
    sharedRequirementRevisionIds: z.array(NonEmptyIdSchema),
    sharedDesignArtifactIds: z.array(NonEmptyIdSchema)
  }),
  impactSummary: z.object({
    selectedCount: z.number().int().nonnegative(),
    findingsToResolveCount: z.number().int().nonnegative(),
    remainingBlockingCount: z.number().int().nonnegative(),
    willClearDecisionQueue: z.boolean()
  }),
  assumptionsSummary: z.object({
    proposalsWithAssumptionsCount: z.number().int().nonnegative(),
    assumptionsToPreserve: z.array(z.string()),
    notice: z.string()
  })
});

export const BulkApproveDecisionsRequestDtoSchema = z
  .object({
    items: z
      .array(BulkDecisionSelectionItemDtoSchema)
      .min(1)
      .max(50)
      .refine((items) => new Set(items.map((i) => i.proposalId)).size === items.length, {
        message: 'Duplicate proposalId entries are not allowed in bulk approval'
      }),
    rationale: z.string().trim().min(1).max(MAX_PROPOSAL_TEXT_FIELD_LENGTH),
    previewDigest: Sha256DtoSchema.optional()
  })
  .strict();

export const BulkApproveDecisionsResponseDtoSchema = z.object({
  bulkBatchId: NonEmptyIdSchema,
  proposals: z.array(ClarificationProposalDtoSchema),
  decisions: z.array(FounderDecisionRecordDtoSchema),
  readiness: DecisionQueueReadinessSummaryDtoSchema,
  resolvedFindingIds: z.array(NonEmptyIdSchema)
});

export const ListFounderDecisionsResponseDtoSchema = z.object({
  sessionId: NonEmptyIdSchema,
  scope: InitiativeScopeDtoSchema,
  decisions: z.array(FounderDecisionRecordDtoSchema)
});

export const ListClarificationProposalsResponseDtoSchema = z.object({
  sessionId: NonEmptyIdSchema,
  scope: InitiativeScopeDtoSchema,
  proposals: z.array(ClarificationProposalDtoSchema),
  historicalProposals: z.array(ClarificationProposalDtoSchema),
  remediationPaths: z.array(NonDecisionRemediationPathDtoSchema),
  decisionReadiness: DecisionQueueReadinessSummaryDtoSchema.optional(),
  founderDecisions: z.array(FounderDecisionRecordDtoSchema).optional()
});

export const GetClarificationProposalResponseDtoSchema = z.object({
  proposal: ClarificationProposalDtoSchema
});

export const DiscoverySessionDetailResponseDtoSchema = z.object({
  session: DiscoverySessionDtoSchema,
  latestJob: BackgroundJobDtoSchema.optional(),
  attempts: z.array(BackgroundJobAttemptDtoSchema),
  compiledRequirements: z.array(RequirementRevisionDtoSchema).optional(),
  compiledFindings: z.array(CandidateFindingDtoSchema).optional(),
  supersededFindings: z.array(CandidateFindingDtoSchema).optional(),
  clarificationProposals: z.array(ClarificationProposalDtoSchema).optional(),
  historicalProposals: z.array(ClarificationProposalDtoSchema).optional(),
  remediationPaths: z.array(NonDecisionRemediationPathDtoSchema).optional(),
  decisionReadiness: DecisionQueueReadinessSummaryDtoSchema.optional(),
  founderDecisions: z.array(FounderDecisionRecordDtoSchema).optional()
});

export const AnalyzeDiscoverySessionRequestDtoSchema = z.object({
  runIndependentPass: z.boolean().optional()
});

export const AnalyzeDiscoverySessionResponseDtoSchema = z.object({
  sessionId: NonEmptyIdSchema,
  scope: PlanningScopeDtoSchema,
  inputDigest: Sha256DtoSchema,
  findings: z.array(CandidateFindingDtoSchema),
  supersededFindings: z.array(CandidateFindingDtoSchema),
  createdCount: z.number().int().nonnegative(),
  reusedCount: z.number().int().nonnegative(),
  supersededCount: z.number().int().nonnegative(),
  respectedResolvedCount: z.number().int().nonnegative(),
  blockerCount: z.number().int().nonnegative(),
  advisoryCount: z.number().int().nonnegative()
});
