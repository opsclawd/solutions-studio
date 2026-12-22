import type { ActorId, Instant } from '../requirements/ids.js';
import type { EvidenceReference } from '../requirements/EvidenceReference.js';
import { createEvidenceReference } from '../requirements/EvidenceReference.js';
import { InvalidRevisionNumberError } from '../requirements/errors.js';
import type { ActorType } from '../identity/AuthenticatedActor.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type { ContextManifestId, ProductId } from '../product/ids.js';
import { createContextManifestId } from '../product/ids.js';
import type { ProductScope } from '../product/Scope.js';
import type { BackgroundJobId } from '../jobs/ids.js';
import type { ClarificationProposalId } from '../discovery/ids.js';
import { createClarificationProposalId } from '../discovery/ids.js';
import { assertNonLegacyProductScope, type FeatureSourcePriority } from './FeatureInventory.js';
import type { FeatureAlignmentClassification } from './CapabilityBacklogAlignment.js';
import type {
  BusinessGoalId,
  FeatureAlignmentRevisionId,
  FeatureDependencyEdgeId,
  FeatureId,
  FeaturePriorityId,
  FeaturePriorityRevisionId,
  FeatureRevisionId,
  PriorityConflictId,
  PriorityProposalRunId
} from './ids.js';
import {
  createBusinessGoalId,
  createFeatureAlignmentRevisionId,
  createFeatureDependencyEdgeId,
  createFeatureId,
  createFeaturePriorityId,
  createFeaturePriorityRevisionId,
  createFeatureRevisionId,
  createPriorityConflictId,
  createPriorityProposalRunId
} from './ids.js';
import { InvalidFeaturePriorityError, type PriorityConstraintViolationDetail } from './errors.js';
import { isHardDependencyEdgeType, type FeatureDependencyEdge } from './FeatureDependencyGraph.js';
import { assertNoUnsupportedFinancialOrScheduleClaims } from './PriorityFabricationGuard.js';

const SHA256_LOWERCASE_REGEX = /^[0-9a-f]{64}$/;

export const PRIORITY_TIERS = ['must-have', 'high', 'medium', 'low', 'deferred'] as const;
export type PriorityTier = (typeof PRIORITY_TIERS)[number];

export const QUALITATIVE_EFFORTS = ['xs', 's', 'm', 'l', 'xl', 'unknown'] as const;
export type QualitativeEffort = (typeof QUALITATIVE_EFFORTS)[number];

export const UNCERTAINTY_LEVELS = ['low', 'medium', 'high'] as const;
export type UncertaintyLevel = (typeof UNCERTAINTY_LEVELS)[number];

export const PRIORITY_CONFIDENCE_LEVELS = ['high', 'medium', 'low'] as const;
export type PriorityConfidenceLevel = (typeof PRIORITY_CONFIDENCE_LEVELS)[number];

export const PRIORITY_AUTHORITIES = ['ai-advisory', 'founder-approved'] as const;
export type PriorityAuthority = (typeof PRIORITY_AUTHORITIES)[number];

export const PRIORITY_REVISION_ORIGINS = [
  'ai-recommended',
  'founder-set',
  'founder-approved-ai',
  'founder-deferred'
] as const;
export type PriorityRevisionOrigin = (typeof PRIORITY_REVISION_ORIGINS)[number];

export const PRIORITY_PROPOSAL_RUN_STATUSES = [
  'queued',
  'running',
  'succeeded',
  'failed',
  'cancelled'
] as const;
export type PriorityProposalRunStatus = (typeof PRIORITY_PROPOSAL_RUN_STATUSES)[number];

export const PRIORITY_CONFLICT_KINDS = [
  'cycle-detected',
  'priority-goal-conflict',
  'source-priority-conflict',
  'prerequisite-ordering-conflict',
  'unsupported-financial-assumption'
] as const;
export type PriorityConflictKind = (typeof PRIORITY_CONFLICT_KINDS)[number];

export const PRIORITY_CONFLICT_STATUSES = ['open', 'resolved', 'dismissed'] as const;
export type PriorityConflictStatus = (typeof PRIORITY_CONFLICT_STATUSES)[number];

export const BUSINESS_GOAL_ALIGNMENT_LEVELS = [
  'strong',
  'moderate',
  'weak',
  'unaligned',
  'unknown'
] as const;
export type BusinessGoalAlignmentLevel = (typeof BUSINESS_GOAL_ALIGNMENT_LEVELS)[number];

export const CUSTOMER_NEED_LEVELS = ['critical', 'high', 'moderate', 'low', 'unknown'] as const;
export type CustomerNeedLevel = (typeof CUSTOMER_NEED_LEVELS)[number];

export const QUALITATIVE_RISK_OR_VALUE_LEVELS = ['high', 'medium', 'low', 'unknown'] as const;
export type QualitativeRiskOrValueLevel = (typeof QUALITATIVE_RISK_OR_VALUE_LEVELS)[number];

export const MAX_PRIORITY_RATIONALE_LENGTH = 3000;
export const MAX_PRIORITY_ASSUMPTION_LENGTH = 500;
export const MAX_PRIORITY_MISSING_EVIDENCE_LENGTH = 500;
export const MAX_PRIORITY_CHANGE_SUMMARY_LENGTH = 500;

export interface PriorityScoringDimensions {
  readonly businessGoalAlignment: {
    readonly level: BusinessGoalAlignmentLevel;
    readonly citedGoalIds: readonly BusinessGoalId[];
    readonly sourceEvidenceRefs: readonly EvidenceReference[];
    readonly rationale: string;
  };
  readonly customerNeed: {
    readonly level: CustomerNeedLevel;
    readonly evidenceRefs: readonly EvidenceReference[];
    readonly rationale: string;
  };
  readonly riskProfile: {
    readonly level: QualitativeRiskOrValueLevel;
    readonly rationale: string;
  };
  readonly strategicValue: {
    readonly level: QualitativeRiskOrValueLevel;
    readonly rationale: string;
  };
  readonly capabilityGapImpact: {
    readonly alignmentRevisionId?: FeatureAlignmentRevisionId;
    readonly classification?: FeatureAlignmentClassification;
    readonly summary: string;
  };
  readonly explicitConstraints: readonly string[];
}

export interface FeaturePriorityRevision {
  readonly id: FeaturePriorityRevisionId;
  readonly priorityId: FeaturePriorityId;
  readonly featureId: FeatureId;
  readonly productId: ProductId;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: FeaturePriorityRevisionId;
  readonly revisionOrigin: PriorityRevisionOrigin;
  readonly authority: PriorityAuthority;
  readonly priorityTier: PriorityTier;
  readonly proposedRank?: number;
  readonly qualitativeEffort: QualitativeEffort;
  readonly uncertaintyLevel: UncertaintyLevel;
  readonly confidence: PriorityConfidenceLevel;
  readonly rationale: string;
  readonly scoringDimensions: PriorityScoringDimensions;
  readonly missingEvidence: readonly string[];
  readonly explicitAssumptions: readonly string[];
  readonly sourcePrioritySnapshot?: FeatureSourcePriority;
  readonly pinnedFeatureRevisionId: FeatureRevisionId;
  readonly pinnedFeatureContentDigest: string;
  readonly pinnedAlignmentRevisionId?: FeatureAlignmentRevisionId;
  readonly contextManifestId?: ContextManifestId;
  readonly proposalRunId?: PriorityProposalRunId;
  readonly contentDigest: string;
  readonly createdBy: ActorId;
  readonly createdByActorType: ActorType;
  readonly createdAt: Instant;
  readonly changeSummary?: string;
}

export interface FeaturePriorityRecord {
  readonly id: FeaturePriorityId;
  readonly scope: ProductScope;
  readonly productId: ProductId;
  readonly featureId: FeatureId;
  readonly activeRevisionId: FeaturePriorityRevisionId;
  readonly pendingRevisionId?: FeaturePriorityRevisionId;
  readonly latestAiRevisionId?: FeaturePriorityRevisionId;
  readonly latestRevisionNumber: number;
  readonly authority: PriorityAuthority;
  readonly approvedBy?: ActorId;
  readonly approvedByName?: string;
  readonly approvedAt?: Instant;
  readonly approvedRevisionId?: FeaturePriorityRevisionId;
  readonly version: number;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedBy: ActorId;
  readonly updatedAt: Instant;
}

export interface PriorityProposalRun {
  readonly id: PriorityProposalRunId;
  readonly scope: ProductScope;
  readonly productId: ProductId;
  readonly backgroundJobId?: BackgroundJobId;
  readonly contextManifestId: ContextManifestId;
  readonly contextManifestHash: string;
  readonly pinnedGoalIds: readonly BusinessGoalId[];
  readonly pinnedFeatureRevisionMap: Readonly<Record<string, FeatureRevisionId>>;
  readonly pinnedAlignmentRunId?: string;
  readonly inputDigest: string;
  readonly status: PriorityProposalRunStatus;
  readonly summary: string;
  readonly modelProvider?: string;
  readonly modelId?: string;
  readonly omissionDisclosures: readonly string[];
  readonly missingEvidenceDisclosures: readonly string[];
  readonly emittedProposalIds: readonly ClarificationProposalId[];
  readonly graphDigest?: string;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
  readonly completedAt?: Instant;
}

export interface PriorityConflictRecord {
  readonly id: PriorityConflictId;
  readonly scope: ProductScope;
  readonly productId: ProductId;
  readonly proposalRunId?: PriorityProposalRunId;
  readonly conflictKind: PriorityConflictKind;
  readonly status: PriorityConflictStatus;
  readonly affectedFeatureIds: readonly FeatureId[];
  readonly affectedEdgeIds: readonly FeatureDependencyEdgeId[];
  readonly cyclePath?: readonly FeatureId[];
  readonly title: string;
  readonly rationale: string;
  readonly remediationOptions: readonly string[];
  readonly linkedDecisionProposalId?: ClarificationProposalId;
  readonly resolutionNotes?: string;
  readonly resolvedBy?: ActorId;
  readonly resolvedAt?: Instant;
  readonly version: number;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
}

export interface CreateFeaturePriorityRevisionParams {
  readonly id: FeaturePriorityRevisionId | string;
  readonly priorityId: FeaturePriorityId | string;
  readonly featureId: FeatureId | string;
  readonly productId: ProductId;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: FeaturePriorityRevisionId | string;
  readonly revisionOrigin: PriorityRevisionOrigin;
  readonly authority: PriorityAuthority;
  readonly priorityTier: PriorityTier;
  readonly proposedRank?: number;
  readonly qualitativeEffort: QualitativeEffort;
  readonly uncertaintyLevel: UncertaintyLevel;
  readonly confidence: PriorityConfidenceLevel;
  readonly rationale: string;
  readonly scoringDimensions: PriorityScoringDimensions;
  readonly missingEvidence?: readonly string[];
  readonly explicitAssumptions?: readonly string[];
  readonly sourcePrioritySnapshot?: FeatureSourcePriority;
  readonly pinnedFeatureRevisionId: FeatureRevisionId | string;
  readonly pinnedFeatureContentDigest: string;
  readonly pinnedAlignmentRevisionId?: FeatureAlignmentRevisionId | string;
  readonly contextManifestId?: ContextManifestId | string;
  readonly proposalRunId?: PriorityProposalRunId | string;
  readonly contentDigest: string;
  readonly createdBy: ActorId;
  readonly createdByActorType: ActorType;
  readonly createdAt: Instant;
  readonly changeSummary?: string;
}

function requireText(value: unknown, fieldName: string, maxLength: number): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new InvalidFeaturePriorityError(`${fieldName} must be a non-empty string`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new InvalidFeaturePriorityError(
      `${fieldName} exceeds maximum length of ${maxLength} characters`
    );
  }
  return trimmed;
}

function normalizeStringList(
  items: readonly string[] | undefined,
  maxLength: number
): readonly string[] {
  if (!items) return Object.freeze([]);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (trimmed.length === 0) continue;
    if (trimmed.length > maxLength) {
      throw new InvalidFeaturePriorityError(
        `Entry exceeds maximum length of ${maxLength} characters`
      );
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return Object.freeze(out);
}

export function buildFeaturePriorityRevisionDigestInput(fields: {
  readonly priorityId: FeaturePriorityId;
  readonly featureId: FeatureId;
  readonly productId: ProductId;
  readonly revisionNumber: number;
  readonly priorityTier: PriorityTier;
  readonly proposedRank?: number;
  readonly qualitativeEffort: QualitativeEffort;
  readonly uncertaintyLevel: UncertaintyLevel;
  readonly confidence: PriorityConfidenceLevel;
  readonly rationale: string;
  readonly scoringDimensions: PriorityScoringDimensions;
  readonly missingEvidence: readonly string[];
  readonly explicitAssumptions: readonly string[];
  readonly pinnedFeatureRevisionId: FeatureRevisionId;
  readonly pinnedFeatureContentDigest: string;
}): string {
  return JSON.stringify(fields);
}

export function createFeaturePriorityRevision(
  params: CreateFeaturePriorityRevisionParams
): FeaturePriorityRevision {
  const id = createFeaturePriorityRevisionId(params.id);
  const priorityId = createFeaturePriorityId(params.priorityId);
  const featureId = createFeatureId(params.featureId);

  if (!Number.isInteger(params.revisionNumber) || params.revisionNumber < 1) {
    throw new InvalidRevisionNumberError(params.revisionNumber);
  }

  const supersedesRevisionId =
    params.supersedesRevisionId !== undefined
      ? createFeaturePriorityRevisionId(params.supersedesRevisionId)
      : undefined;

  if ((params.revisionNumber === 1) !== (supersedesRevisionId === undefined)) {
    throw new InvalidFeaturePriorityError(
      'FeaturePriorityRevision requires supersedesRevisionId iff revisionNumber > 1'
    );
  }

  if (!PRIORITY_REVISION_ORIGINS.includes(params.revisionOrigin)) {
    throw new InvalidFeaturePriorityError(
      `Invalid PriorityRevisionOrigin: '${String(params.revisionOrigin)}'`
    );
  }
  if (!PRIORITY_AUTHORITIES.includes(params.authority)) {
    throw new InvalidFeaturePriorityError(
      `Invalid PriorityAuthority: '${String(params.authority)}'`
    );
  }
  if (params.authority === 'founder-approved' && params.createdByActorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      `Founder-approved priority revision requires a human actor, received '${params.createdByActorType}'`
    );
  }
  if (params.revisionOrigin === 'ai-recommended' && params.authority !== 'ai-advisory') {
    throw new InvalidFeaturePriorityError(
      "AI-recommended priority revision must have authority 'ai-advisory'"
    );
  }

  if (!PRIORITY_TIERS.includes(params.priorityTier)) {
    throw new InvalidFeaturePriorityError(`Invalid PriorityTier: '${String(params.priorityTier)}'`);
  }

  if (params.priorityTier === 'deferred') {
    if (params.proposedRank !== undefined) {
      throw new InvalidFeaturePriorityError('Deferred priority revision must not set proposedRank');
    }
  } else {
    if (
      params.proposedRank === undefined ||
      !Number.isInteger(params.proposedRank) ||
      params.proposedRank < 1
    ) {
      throw new InvalidFeaturePriorityError(
        'Non-deferred priority revision requires proposedRank to be an integer >= 1'
      );
    }
  }

  if (!QUALITATIVE_EFFORTS.includes(params.qualitativeEffort)) {
    throw new InvalidFeaturePriorityError(
      `Invalid QualitativeEffort: '${String(params.qualitativeEffort)}'`
    );
  }
  if (!UNCERTAINTY_LEVELS.includes(params.uncertaintyLevel)) {
    throw new InvalidFeaturePriorityError(
      `Invalid UncertaintyLevel: '${String(params.uncertaintyLevel)}'`
    );
  }
  if (!PRIORITY_CONFIDENCE_LEVELS.includes(params.confidence)) {
    throw new InvalidFeaturePriorityError(
      `Invalid PriorityConfidenceLevel: '${String(params.confidence)}'`
    );
  }

  const rationale = requireText(params.rationale, 'rationale', MAX_PRIORITY_RATIONALE_LENGTH);
  const dims = params.scoringDimensions;
  if (!dims) {
    throw new InvalidFeaturePriorityError('scoringDimensions is required');
  }

  const goalAlignmentRationale = requireText(
    dims.businessGoalAlignment.rationale,
    'scoringDimensions.businessGoalAlignment.rationale',
    MAX_PRIORITY_RATIONALE_LENGTH
  );
  const customerNeedRationale = requireText(
    dims.customerNeed.rationale,
    'scoringDimensions.customerNeed.rationale',
    MAX_PRIORITY_RATIONALE_LENGTH
  );
  const riskRationale = requireText(
    dims.riskProfile.rationale,
    'scoringDimensions.riskProfile.rationale',
    MAX_PRIORITY_RATIONALE_LENGTH
  );
  const strategicRationale = requireText(
    dims.strategicValue.rationale,
    'scoringDimensions.strategicValue.rationale',
    MAX_PRIORITY_RATIONALE_LENGTH
  );
  const capabilitySummary = requireText(
    dims.capabilityGapImpact.summary,
    'scoringDimensions.capabilityGapImpact.summary',
    MAX_PRIORITY_RATIONALE_LENGTH
  );

  const explicitAssumptions = normalizeStringList(
    params.explicitAssumptions,
    MAX_PRIORITY_ASSUMPTION_LENGTH
  );

  if (params.revisionOrigin === 'ai-recommended') {
    assertNoUnsupportedFinancialOrScheduleClaims(rationale, 'priority rationale');
    assertNoUnsupportedFinancialOrScheduleClaims(
      goalAlignmentRationale,
      'businessGoalAlignment.rationale'
    );
    assertNoUnsupportedFinancialOrScheduleClaims(customerNeedRationale, 'customerNeed.rationale');
    assertNoUnsupportedFinancialOrScheduleClaims(riskRationale, 'riskProfile.rationale');
    assertNoUnsupportedFinancialOrScheduleClaims(strategicRationale, 'strategicValue.rationale');
    assertNoUnsupportedFinancialOrScheduleClaims(capabilitySummary, 'capabilityGapImpact.summary');
    for (const assumption of explicitAssumptions) {
      assertNoUnsupportedFinancialOrScheduleClaims(assumption, 'explicitAssumptions');
    }
  }

  const citedGoalIds = Object.freeze(
    Array.from(new Set(dims.businessGoalAlignment.citedGoalIds.map((g) => createBusinessGoalId(g))))
  );
  const goalSourceRefs = Object.freeze(
    dims.businessGoalAlignment.sourceEvidenceRefs.map((ref) =>
      createEvidenceReference(ref.sourceRevisionId, ref.locator)
    )
  );
  const customerEvidenceRefs = Object.freeze(
    dims.customerNeed.evidenceRefs.map((ref) =>
      createEvidenceReference(ref.sourceRevisionId, ref.locator)
    )
  );
  const explicitConstraints = normalizeStringList(
    dims.explicitConstraints,
    MAX_PRIORITY_ASSUMPTION_LENGTH
  );

  const missingEvidence = normalizeStringList(
    params.missingEvidence,
    MAX_PRIORITY_MISSING_EVIDENCE_LENGTH
  );

  const hasUnknownDimension =
    dims.businessGoalAlignment.level === 'unknown' ||
    dims.customerNeed.level === 'unknown' ||
    dims.riskProfile.level === 'unknown' ||
    dims.strategicValue.level === 'unknown';
  const lacksGoalAndStrategyCitation = citedGoalIds.length === 0 && goalSourceRefs.length === 0;

  if (hasUnknownDimension || lacksGoalAndStrategyCitation) {
    if (missingEvidence.length === 0) {
      throw new InvalidFeaturePriorityError(
        'Priority revision with unknown dimensions or no cited business goals/strategy evidence must declare non-empty missingEvidence'
      );
    }
    if (params.confidence === 'high') {
      throw new InvalidFeaturePriorityError(
        "Priority revision with unknown dimensions or missing goal evidence cannot have confidence 'high'"
      );
    }
  }

  const pinnedFeatureRevisionId = createFeatureRevisionId(params.pinnedFeatureRevisionId);
  if (!SHA256_LOWERCASE_REGEX.test(params.pinnedFeatureContentDigest)) {
    throw new InvalidFeaturePriorityError(
      'pinnedFeatureContentDigest must be a lowercase 64-char SHA-256 hex digest'
    );
  }
  if (!SHA256_LOWERCASE_REGEX.test(params.contentDigest)) {
    throw new InvalidFeaturePriorityError(
      'contentDigest must be a lowercase 64-char SHA-256 hex digest'
    );
  }

  const pinnedAlignmentRevisionId =
    params.pinnedAlignmentRevisionId !== undefined
      ? createFeatureAlignmentRevisionId(params.pinnedAlignmentRevisionId)
      : undefined;
  const contextManifestId =
    params.contextManifestId !== undefined
      ? createContextManifestId(params.contextManifestId)
      : undefined;
  const proposalRunId =
    params.proposalRunId !== undefined
      ? createPriorityProposalRunId(params.proposalRunId)
      : undefined;
  const changeSummary =
    params.changeSummary !== undefined && params.changeSummary.trim().length > 0
      ? requireText(params.changeSummary, 'changeSummary', MAX_PRIORITY_CHANGE_SUMMARY_LENGTH)
      : undefined;

  return Object.freeze({
    id,
    priorityId,
    featureId,
    productId: params.productId,
    revisionNumber: params.revisionNumber,
    ...(supersedesRevisionId !== undefined ? { supersedesRevisionId } : {}),
    revisionOrigin: params.revisionOrigin,
    authority: params.authority,
    priorityTier: params.priorityTier,
    ...(params.proposedRank !== undefined ? { proposedRank: params.proposedRank } : {}),
    qualitativeEffort: params.qualitativeEffort,
    uncertaintyLevel: params.uncertaintyLevel,
    confidence: params.confidence,
    rationale,
    scoringDimensions: Object.freeze({
      businessGoalAlignment: Object.freeze({
        level: dims.businessGoalAlignment.level,
        citedGoalIds,
        sourceEvidenceRefs: goalSourceRefs,
        rationale: goalAlignmentRationale
      }),
      customerNeed: Object.freeze({
        level: dims.customerNeed.level,
        evidenceRefs: customerEvidenceRefs,
        rationale: customerNeedRationale
      }),
      riskProfile: Object.freeze({
        level: dims.riskProfile.level,
        rationale: riskRationale
      }),
      strategicValue: Object.freeze({
        level: dims.strategicValue.level,
        rationale: strategicRationale
      }),
      capabilityGapImpact: Object.freeze({
        ...(dims.capabilityGapImpact.alignmentRevisionId !== undefined
          ? {
              alignmentRevisionId: createFeatureAlignmentRevisionId(
                dims.capabilityGapImpact.alignmentRevisionId
              )
            }
          : {}),
        ...(dims.capabilityGapImpact.classification !== undefined
          ? { classification: dims.capabilityGapImpact.classification }
          : {}),
        summary: capabilitySummary
      }),
      explicitConstraints
    }),
    missingEvidence,
    explicitAssumptions,
    ...(params.sourcePrioritySnapshot !== undefined
      ? { sourcePrioritySnapshot: params.sourcePrioritySnapshot }
      : {}),
    pinnedFeatureRevisionId,
    pinnedFeatureContentDigest: params.pinnedFeatureContentDigest,
    ...(pinnedAlignmentRevisionId !== undefined ? { pinnedAlignmentRevisionId } : {}),
    ...(contextManifestId !== undefined ? { contextManifestId } : {}),
    ...(proposalRunId !== undefined ? { proposalRunId } : {}),
    contentDigest: params.contentDigest,
    createdBy: params.createdBy,
    createdByActorType: params.createdByActorType,
    createdAt: params.createdAt,
    ...(changeSummary !== undefined ? { changeSummary } : {})
  });
}

export function createFeaturePriorityRecord(params: {
  readonly id: FeaturePriorityId | string;
  readonly scope: ProductScope;
  readonly activeRevision: FeaturePriorityRevision;
  readonly approvedByName?: string;
}): FeaturePriorityRecord {
  const id = createFeaturePriorityId(params.id);
  const scope = assertNonLegacyProductScope(params.scope);
  const rev = params.activeRevision;

  if (rev.priorityId !== id) {
    throw new InvalidFeaturePriorityError(
      `activeRevision.priorityId '${rev.priorityId}' does not match record id '${id}'`
    );
  }
  if (rev.productId !== scope.productId) {
    throw new InvalidFeaturePriorityError(
      `activeRevision.productId '${rev.productId}' does not match scope productId '${scope.productId}'`
    );
  }

  return Object.freeze({
    id,
    scope,
    productId: scope.productId,
    featureId: rev.featureId,
    activeRevisionId: rev.id,
    ...(rev.revisionOrigin === 'ai-recommended' ? { latestAiRevisionId: rev.id } : {}),
    latestRevisionNumber: rev.revisionNumber,
    authority: rev.authority,
    ...(rev.authority === 'founder-approved'
      ? {
          approvedBy: rev.createdBy,
          ...(params.approvedByName !== undefined ? { approvedByName: params.approvedByName } : {}),
          approvedAt: rev.createdAt,
          approvedRevisionId: rev.id
        }
      : {}),
    version: 1,
    createdBy: rev.createdBy,
    createdAt: rev.createdAt,
    updatedBy: rev.createdBy,
    updatedAt: rev.createdAt
  });
}

export function applyAiReprioritizationRevision(
  record: FeaturePriorityRecord,
  revision: FeaturePriorityRevision
): FeaturePriorityRecord {
  if (revision.priorityId !== record.id || revision.featureId !== record.featureId) {
    throw new InvalidFeaturePriorityError(
      `Revision '${revision.id}' does not belong to priority record '${record.id}'`
    );
  }
  if (revision.revisionOrigin !== 'ai-recommended' || revision.authority !== 'ai-advisory') {
    throw new InvalidFeaturePriorityError(
      'AI reprioritization revision must have revisionOrigin=ai-recommended and authority=ai-advisory'
    );
  }
  if (revision.revisionNumber !== record.latestRevisionNumber + 1) {
    throw new InvalidRevisionNumberError(revision.revisionNumber);
  }

  if (record.authority === 'founder-approved') {
    // Preserve founder-approved active revision; attach AI recommendation as pending
    return Object.freeze({
      ...record,
      pendingRevisionId: revision.id,
      latestAiRevisionId: revision.id,
      latestRevisionNumber: revision.revisionNumber,
      version: record.version + 1,
      updatedBy: revision.createdBy,
      updatedAt: revision.createdAt
    });
  }

  return Object.freeze({
    ...record,
    activeRevisionId: revision.id,
    pendingRevisionId: undefined,
    latestAiRevisionId: revision.id,
    latestRevisionNumber: revision.revisionNumber,
    version: record.version + 1,
    updatedBy: revision.createdBy,
    updatedAt: revision.createdAt
  });
}

export function applyFounderPriorityRevision(
  record: FeaturePriorityRecord,
  revision: FeaturePriorityRevision,
  approvedByName?: string
): FeaturePriorityRecord {
  if (revision.createdByActorType !== 'human' || revision.authority !== 'founder-approved') {
    throw new HumanActorRequiredForApprovalError(
      'Founder priority mutation requires a human actor and founder-approved authority'
    );
  }
  if (revision.priorityId !== record.id || revision.featureId !== record.featureId) {
    throw new InvalidFeaturePriorityError(
      `Revision '${revision.id}' does not belong to priority record '${record.id}'`
    );
  }
  if (revision.revisionNumber !== record.latestRevisionNumber + 1) {
    throw new InvalidRevisionNumberError(revision.revisionNumber);
  }

  return Object.freeze({
    ...record,
    activeRevisionId: revision.id,
    pendingRevisionId: undefined,
    latestRevisionNumber: revision.revisionNumber,
    authority: 'founder-approved',
    approvedBy: revision.createdBy,
    ...(approvedByName !== undefined
      ? { approvedByName }
      : record.approvedByName !== undefined
        ? { approvedByName: record.approvedByName }
        : {}),
    approvedAt: revision.createdAt,
    approvedRevisionId: revision.id,
    version: record.version + 1,
    updatedBy: revision.createdBy,
    updatedAt: revision.createdAt
  });
}

export function dismissPendingAiPriorityRevision(
  record: FeaturePriorityRecord,
  params: {
    readonly actorId: ActorId;
    readonly actorType: ActorType;
    readonly now: Instant;
  }
): FeaturePriorityRecord {
  if (params.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      `Dismissing pending AI priority revision requires a human actor, received '${params.actorType}'`
    );
  }
  if (!record.pendingRevisionId) {
    throw new InvalidFeaturePriorityError(
      `Priority record '${record.id}' has no pending AI revision to dismiss`
    );
  }

  return Object.freeze({
    ...record,
    pendingRevisionId: undefined,
    version: record.version + 1,
    updatedBy: params.actorId,
    updatedAt: params.now
  });
}

export interface PriorityOrderingTarget {
  readonly priorityTier: PriorityTier;
  readonly proposedRank?: number;
}

export interface PriorityOverrideValidationResult {
  readonly isCompatible: boolean;
  readonly hardViolations: readonly PriorityConstraintViolationDetail[];
  readonly softWarnings: readonly PriorityConstraintViolationDetail[];
}

export function validatePriorityOverrideAgainstGraph(params: {
  readonly proposedByFeatureId: ReadonlyMap<FeatureId, PriorityOrderingTarget>;
  readonly edges: readonly FeatureDependencyEdge[];
}): PriorityOverrideValidationResult {
  const hardViolations: PriorityConstraintViolationDetail[] = [];
  const softWarnings: PriorityConstraintViolationDetail[] = [];

  for (const edge of params.edges) {
    if (edge.status !== 'accepted' && edge.status !== 'proposed') {
      continue;
    }

    const prereqTarget = params.proposedByFeatureId.get(edge.prerequisiteFeatureId);
    const depTarget = params.proposedByFeatureId.get(edge.dependentFeatureId);
    if (!prereqTarget || !depTarget) {
      continue;
    }

    const isHard = isHardDependencyEdgeType(edge.edgeType);
    const prereqDeferred = prereqTarget.priorityTier === 'deferred';
    const depDeferred = depTarget.priorityTier === 'deferred';

    if (prereqDeferred && !depDeferred) {
      const detail: PriorityConstraintViolationDetail = Object.freeze({
        edgeId: edge.id,
        edgeType: edge.edgeType,
        edgeStatus: edge.status,
        prerequisiteFeatureId: edge.prerequisiteFeatureId,
        dependentFeatureId: edge.dependentFeatureId,
        violationKind: 'deferred-prerequisite',
        message: `Cannot keep dependent feature '${edge.dependentFeatureId}' active while its ${edge.edgeType} prerequisite '${edge.prerequisiteFeatureId}' is deferred`,
        remediationOptions: Object.freeze([
          `Defer dependent feature '${edge.dependentFeatureId}' in the same atomic batch`,
          `Keep prerequisite feature '${edge.prerequisiteFeatureId}' active`,
          `Reject dependency edge '${edge.id}' if no longer required`
        ])
      });
      if (isHard) {
        hardViolations.push(detail);
      } else {
        softWarnings.push(detail);
      }
      continue;
    }

    if (
      !prereqDeferred &&
      !depDeferred &&
      prereqTarget.proposedRank !== undefined &&
      depTarget.proposedRank !== undefined &&
      depTarget.proposedRank < prereqTarget.proposedRank
    ) {
      const detail: PriorityConstraintViolationDetail = Object.freeze({
        edgeId: edge.id,
        edgeType: edge.edgeType,
        edgeStatus: edge.status,
        prerequisiteFeatureId: edge.prerequisiteFeatureId,
        dependentFeatureId: edge.dependentFeatureId,
        violationKind: 'rank-inversion',
        message: `Rank inversion on ${edge.edgeType} edge '${edge.id}': dependent '${edge.dependentFeatureId}' (rank ${depTarget.proposedRank}) cannot precede prerequisite '${edge.prerequisiteFeatureId}' (rank ${prereqTarget.proposedRank})`,
        remediationOptions: Object.freeze([
          `Order '${edge.prerequisiteFeatureId}' ahead of '${edge.dependentFeatureId}'`,
          `Reject or downgrade dependency edge '${edge.id}' before reordering`
        ])
      });
      if (isHard) {
        hardViolations.push(detail);
      } else {
        softWarnings.push(detail);
      }
    }
  }

  return Object.freeze({
    isCompatible: hardViolations.length === 0,
    hardViolations: Object.freeze(hardViolations),
    softWarnings: Object.freeze(softWarnings)
  });
}

export function createPriorityConflictRecord(params: {
  readonly id: PriorityConflictId | string;
  readonly scope: ProductScope;
  readonly proposalRunId?: PriorityProposalRunId | string;
  readonly conflictKind: PriorityConflictKind;
  readonly status?: PriorityConflictStatus;
  readonly affectedFeatureIds: readonly (FeatureId | string)[];
  readonly affectedEdgeIds?: readonly (FeatureDependencyEdgeId | string)[];
  readonly cyclePath?: readonly (FeatureId | string)[];
  readonly title: string;
  readonly rationale: string;
  readonly remediationOptions: readonly string[];
  readonly linkedDecisionProposalId?: ClarificationProposalId | string;
  readonly createdBy: ActorId;
  readonly now: Instant;
}): PriorityConflictRecord {
  const id = createPriorityConflictId(params.id);
  const scope = assertNonLegacyProductScope(params.scope);
  if (!PRIORITY_CONFLICT_KINDS.includes(params.conflictKind)) {
    throw new InvalidFeaturePriorityError(
      `Invalid PriorityConflictKind: '${String(params.conflictKind)}'`
    );
  }
  const status = params.status ?? 'open';
  if (!PRIORITY_CONFLICT_STATUSES.includes(status)) {
    throw new InvalidFeaturePriorityError(`Invalid PriorityConflictStatus: '${String(status)}'`);
  }

  const affectedFeatureIds = Object.freeze(
    Array.from(new Set(params.affectedFeatureIds.map((f) => createFeatureId(f))))
  );
  const affectedEdgeIds = Object.freeze(
    Array.from(new Set((params.affectedEdgeIds ?? []).map((e) => createFeatureDependencyEdgeId(e))))
  );
  const cyclePath =
    params.cyclePath !== undefined && params.cyclePath.length > 0
      ? Object.freeze(params.cyclePath.map((f) => createFeatureId(f)))
      : undefined;

  const title = requireText(params.title, 'conflict.title', 250);
  const rationale = requireText(params.rationale, 'conflict.rationale', 2000);
  const remediationOptions = normalizeStringList(params.remediationOptions, 500);
  if (remediationOptions.length === 0) {
    throw new InvalidFeaturePriorityError(
      'PriorityConflictRecord requires at least one remediationOption'
    );
  }

  return Object.freeze({
    id,
    scope,
    productId: scope.productId,
    ...(params.proposalRunId !== undefined
      ? { proposalRunId: createPriorityProposalRunId(params.proposalRunId) }
      : {}),
    conflictKind: params.conflictKind,
    status,
    affectedFeatureIds,
    affectedEdgeIds,
    ...(cyclePath !== undefined ? { cyclePath } : {}),
    title,
    rationale,
    remediationOptions,
    ...(params.linkedDecisionProposalId !== undefined
      ? { linkedDecisionProposalId: createClarificationProposalId(params.linkedDecisionProposalId) }
      : {}),
    version: 1,
    createdBy: params.createdBy,
    createdAt: params.now,
    updatedAt: params.now
  });
}
