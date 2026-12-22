import type {
  ActorId,
  FindingId,
  Instant,
  RequirementRevisionId,
  SourceRevisionId
} from '../requirements/ids.js';
import type { EvidenceReference } from '../requirements/EvidenceReference.js';
import { DomainError } from '../requirements/errors.js';
import type { PlanningScope } from '../product/Scope.js';
import {
  createInitiativeScope,
  createProductScope,
  isLegacyScope,
  validatePlanningScope
} from '../product/Scope.js';
import type { FeatureId } from '../roadmap/ids.js';
import { createFeatureId } from '../roadmap/ids.js';
import { LegacyScopeAssignmentError } from '../product/errors.js';
import type {
  ContextManifestId,
  DesignArtifactId,
  DesignArtifactRevisionId,
  RegisteredRepositoryId,
  RepositorySnapshotId
} from '../product/ids.js';
import {
  createContextManifestId,
  createDesignArtifactId,
  createDesignArtifactRevisionId,
  createRegisteredRepositoryId,
  createRepositorySnapshotId
} from '../product/ids.js';
import type {
  ArchitecturePolicyExceptionId,
  ArchitecturePolicyId,
  ArchitecturePolicyRevisionId
} from '../architecture-policy/ids.js';
import {
  createArchitecturePolicyExceptionId,
  createArchitecturePolicyId,
  createArchitecturePolicyRevisionId
} from '../architecture-policy/ids.js';
import type {
  ClarificationProposalId,
  DiscoverySessionId,
  FounderDecisionId,
  RemediationPathId
} from './ids.js';
import {
  createClarificationProposalId,
  createDiscoverySessionId,
  createFounderDecisionId,
  createRemediationPathId
} from './ids.js';

export const CLARIFICATION_PROPOSAL_STATUSES = [
  'OPEN',
  'DEFERRED',
  'REJECTED',
  'STALE',
  'SUPERSEDED',
  'ANSWERED',
  'DISMISSED'
] as const;

export type ClarificationProposalStatus = (typeof CLARIFICATION_PROPOSAL_STATUSES)[number];

export const PROPOSAL_AUTHORITY_CLASSES = [
  'material-product-decision',
  'engineering-default-proposal'
] as const;

export type ProposalAuthorityClass = (typeof PROPOSAL_AUTHORITY_CLASSES)[number];

export const DESIGN_RESOLUTION_IMPACTS = ['visual-intent', 'canonical-behavior', 'both'] as const;

export type DesignResolutionImpact = (typeof DESIGN_RESOLUTION_IMPACTS)[number];

export const PROPOSAL_DESIGN_ACTIONS = [
  'change-design',
  'change-behavior',
  'change-both',
  'no-design-change'
] as const;

export type ProposalDesignAction = (typeof PROPOSAL_DESIGN_ACTIONS)[number];

export const REMEDIATION_PATH_KINDS = [
  'supply-missing-evidence',
  'confirm-design-observation',
  'refresh-stale-context',
  'resolve-external-dependency'
] as const;

export type RemediationPathKind = (typeof REMEDIATION_PATH_KINDS)[number];

export const REMEDIATION_PATH_STATUSES = ['OPEN', 'RESOLVED', 'SUPERSEDED'] as const;

export type RemediationPathStatus = (typeof REMEDIATION_PATH_STATUSES)[number];

const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;
export const MAX_PROPOSAL_QUESTION_LENGTH = 1000;
export const MAX_PROPOSAL_WHY_MATERIAL_LENGTH = 2000;
export const MAX_PROPOSAL_SCOPE_SUMMARY_LENGTH = 1000;
export const MAX_PROPOSAL_TEXT_FIELD_LENGTH = 2000;

export interface DesignProposalReference {
  readonly designArtifactId: DesignArtifactId;
  readonly designRevisionId: DesignArtifactRevisionId;
  readonly revisionNumber: number;
  readonly screenId?: string;
  readonly regionRef?: string;
}

export interface ArchitecturePolicyEvidenceRef {
  readonly kind:
    'architecture-policy-revision' | 'architecture-policy-exception' | 'repository-snapshot';
  readonly refId: string;
  readonly digest: string;
  readonly summary: string;
  readonly citations?: readonly string[];
}

export interface ArchitecturePolicyProposalContext {
  readonly policyId: ArchitecturePolicyId;
  readonly policyRevisionId?: ArchitecturePolicyRevisionId;
  readonly policyDigest?: string;
  readonly exceptionIds?: readonly ArchitecturePolicyExceptionId[];
  readonly repositoryId?: RegisteredRepositoryId;
  readonly repositorySnapshotId?: RepositorySnapshotId;
}

export interface EstablishedFact {
  readonly statement: string;
  readonly evidence: readonly EvidenceReference[];
  readonly architecturePolicyEvidence?: readonly ArchitecturePolicyEvidenceRef[];
}

export interface ProposalAlternative {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly tradeoffs: readonly string[];
  readonly isEngineeringDefault?: boolean;
  readonly designAction?: ProposalDesignAction;
  readonly supportingEvidence?: readonly EvidenceReference[];
}

export interface ProposalGenerationProvenance {
  readonly provider?: string;
  readonly model?: string;
  readonly generatedAt: Instant;
}

export interface ClarificationProposal {
  readonly id: ClarificationProposalId;
  readonly version: number;
  readonly scope: PlanningScope;
  readonly sessionId?: DiscoverySessionId;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly inputDigest: string;
  readonly groupKey: string;
  readonly status: ClarificationProposalStatus;
  readonly authorityClass: ProposalAuthorityClass;
  readonly requiresFounderDecision: boolean;
  readonly findingIds: readonly FindingId[];
  readonly affectedFeatureIds?: readonly FeatureId[];
  readonly affectedArchitecturePolicyIds?: readonly ArchitecturePolicyId[];
  readonly architecturePolicyContext?: ArchitecturePolicyProposalContext;
  readonly architecturePolicyEvidence?: readonly ArchitecturePolicyEvidenceRef[];
  readonly findingStableKeys?: readonly string[];
  readonly affectedRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly affectedScopeSummary: string;
  readonly question: string;
  readonly whyMaterial: string;
  readonly alternatives: readonly ProposalAlternative[];
  readonly recommendedAlternativeId: string;
  readonly recommendationRationale: string;
  readonly recommendationTradeoffs: readonly string[];
  readonly recommendationStatus: 'proposed';
  readonly evidence: readonly EvidenceReference[];
  readonly establishedFacts: readonly EstablishedFact[];
  readonly explicitAssumptions: readonly string[];
  readonly isDesignRelated: boolean;
  readonly designResolutionImpact?: DesignResolutionImpact;
  readonly designReferences: readonly DesignProposalReference[];
  readonly generationProvenance?: ProposalGenerationProvenance;
  readonly priorityRank?: number;
  readonly supersedesProposalId?: ClarificationProposalId;
  readonly supersededByProposalId?: ClarificationProposalId;
  readonly staleReason?: string;
  readonly selectedAlternativeId?: string;
  readonly modifiedDecisionContent?: string;
  readonly decisionRationale?: string;
  readonly answeredBy?: ActorId;
  readonly answeredAt?: Instant;
  readonly latestDecisionId?: FounderDecisionId;
  readonly founderEvidenceSourceRevisionId?: SourceRevisionId;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
}

export interface NonDecisionRemediationPath {
  readonly id: RemediationPathId;
  readonly scope: Extract<PlanningScope, { readonly kind: 'initiative' }>;
  readonly sessionId?: DiscoverySessionId;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly inputDigest: string;
  readonly findingId: FindingId;
  readonly findingStableKey?: string;
  readonly remediationKind: RemediationPathKind;
  readonly status: RemediationPathStatus;
  readonly actionRequired: string;
  readonly rationale: string;
  readonly missingEvidence: readonly string[];
  readonly evidence: readonly EvidenceReference[];
  readonly designReferences: readonly DesignProposalReference[];
  readonly supersededByRemediationPathId?: RemediationPathId;
  readonly resolvedAt?: Instant;
  readonly resolutionReason?: string;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
}

function requireNonEmptyString(value: unknown, fieldName: string, maxLength?: number): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainError(`${fieldName} must be a non-empty string`);
  }
  const trimmed = value.trim();
  if (maxLength !== undefined && trimmed.length > maxLength) {
    throw new DomainError(`${fieldName} exceeds maximum length of ${maxLength} characters`);
  }
  return trimmed;
}

function requireSha256(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || !SHA256_HEX_REGEX.test(value)) {
    throw new DomainError(`${fieldName} must be a 64-character lowercase hex SHA-256 digest`);
  }
  return value;
}

function assertNonLegacyPlanningScope(scope: PlanningScope): PlanningScope {
  const validated = validatePlanningScope(scope);
  const normalized =
    validated.kind === 'product'
      ? createProductScope(validated.productId, { isLegacy: validated.isLegacy })
      : createInitiativeScope(validated.productId, validated.initiativeId, {
          isLegacy: validated.isLegacy
        });
  if (isLegacyScope(normalized)) {
    throw new LegacyScopeAssignmentError(
      'Clarification proposals and remediation paths require a non-legacy PlanningScope'
    );
  }
  return normalized;
}

function assertNonLegacyInitiativeScope(
  scope: Extract<PlanningScope, { readonly kind: 'initiative' }>
): Extract<PlanningScope, { readonly kind: 'initiative' }> {
  const normalized = createInitiativeScope(scope.productId, scope.initiativeId, {
    isLegacy: scope.isLegacy
  });
  if (isLegacyScope(normalized)) {
    throw new LegacyScopeAssignmentError(
      'Clarification proposals and remediation paths require a non-legacy InitiativeScope'
    );
  }
  return normalized;
}

function validatePairedContextManifest(
  contextManifestId: ContextManifestId | undefined,
  contextManifestHash: string | undefined
): { readonly contextManifestId?: ContextManifestId; readonly contextManifestHash?: string } {
  const hasId = contextManifestId !== undefined;
  const hasHash = contextManifestHash !== undefined;
  if (hasId !== hasHash) {
    throw new DomainError(
      'contextManifestId and contextManifestHash must both be provided or both omitted'
    );
  }
  if (!hasId) {
    return {};
  }
  return {
    contextManifestId: createContextManifestId(contextManifestId),
    contextManifestHash: requireSha256(contextManifestHash, 'contextManifestHash')
  };
}

function validateDesignReferences(
  refs: readonly DesignProposalReference[] | undefined
): readonly DesignProposalReference[] {
  if (!refs || refs.length === 0) {
    return Object.freeze([]);
  }
  const validated = refs.map((ref, idx) => {
    const designArtifactId = createDesignArtifactId(ref.designArtifactId);
    const designRevisionId = createDesignArtifactRevisionId(ref.designRevisionId);
    if (!Number.isInteger(ref.revisionNumber) || ref.revisionNumber < 1) {
      throw new DomainError(`designReferences[${idx}].revisionNumber must be an integer >= 1`);
    }
    const screenId =
      ref.screenId !== undefined
        ? requireNonEmptyString(ref.screenId, `designReferences[${idx}].screenId`, 128)
        : undefined;
    const regionRef =
      ref.regionRef !== undefined
        ? requireNonEmptyString(ref.regionRef, `designReferences[${idx}].regionRef`, 128)
        : undefined;
    if (regionRef !== undefined && screenId === undefined) {
      throw new DomainError(`designReferences[${idx}].regionRef requires screenId to be specified`);
    }
    return Object.freeze({
      designArtifactId,
      designRevisionId,
      revisionNumber: ref.revisionNumber,
      ...(screenId !== undefined ? { screenId } : {}),
      ...(regionRef !== undefined ? { regionRef } : {})
    });
  });
  return Object.freeze(validated);
}

function deduplicateStrings(values: readonly string[] | undefined): readonly string[] {
  if (!values) {
    return Object.freeze([]);
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const val of values) {
    const trimmed = val.trim();
    if (trimmed.length > 0 && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return Object.freeze(result);
}

function validateNonEmptyStringList(
  values: readonly string[] | undefined,
  fieldName: string,
  minCount = 0
): readonly string[] {
  const list = (values ?? []).map((v, idx) =>
    requireNonEmptyString(v, `${fieldName}[${idx}]`, MAX_PROPOSAL_TEXT_FIELD_LENGTH)
  );
  if (list.length < minCount) {
    throw new DomainError(`${fieldName} must contain at least ${minCount} item(s)`);
  }
  return Object.freeze(list);
}

export interface CreateClarificationProposalParams {
  readonly id: ClarificationProposalId;
  readonly version?: number;
  readonly scope: PlanningScope;
  readonly sessionId?: DiscoverySessionId;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly inputDigest: string;
  readonly groupKey: string;
  readonly status?: ClarificationProposalStatus;
  readonly authorityClass: ProposalAuthorityClass;
  readonly requiresFounderDecision: boolean;
  readonly findingIds: readonly FindingId[];
  readonly affectedFeatureIds?: readonly FeatureId[];
  readonly affectedArchitecturePolicyIds?: readonly ArchitecturePolicyId[];
  readonly architecturePolicyContext?: ArchitecturePolicyProposalContext;
  readonly architecturePolicyEvidence?: readonly ArchitecturePolicyEvidenceRef[];
  readonly findingStableKeys?: readonly string[];
  readonly affectedRequirementRevisionIds?: readonly RequirementRevisionId[];
  readonly affectedScopeSummary: string;
  readonly question: string;
  readonly whyMaterial: string;
  readonly alternatives: readonly ProposalAlternative[];
  readonly recommendedAlternativeId: string;
  readonly recommendationRationale: string;
  readonly recommendationTradeoffs: readonly string[];
  readonly recommendationStatus?: 'proposed';
  readonly evidence: readonly EvidenceReference[];
  readonly establishedFacts: readonly EstablishedFact[];
  readonly explicitAssumptions?: readonly string[];
  readonly isDesignRelated: boolean;
  readonly designResolutionImpact?: DesignResolutionImpact;
  readonly designReferences?: readonly DesignProposalReference[];
  readonly generationProvenance?: ProposalGenerationProvenance;
  readonly priorityRank?: number;
  readonly supersedesProposalId?: ClarificationProposalId;
  readonly supersededByProposalId?: ClarificationProposalId;
  readonly staleReason?: string;
  readonly selectedAlternativeId?: string;
  readonly modifiedDecisionContent?: string;
  readonly decisionRationale?: string;
  readonly answeredBy?: ActorId;
  readonly answeredAt?: Instant;
  readonly latestDecisionId?: FounderDecisionId;
  readonly founderEvidenceSourceRevisionId?: SourceRevisionId;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
}

export function createClarificationProposal(
  params: CreateClarificationProposalParams
): ClarificationProposal {
  const id = createClarificationProposalId(params.id);
  const version = params.version ?? 1;
  if (!Number.isInteger(version) || version < 1) {
    throw new DomainError('ClarificationProposal.version must be an integer >= 1');
  }

  const scope = assertNonLegacyPlanningScope(params.scope);
  const sessionId =
    params.sessionId !== undefined ? createDiscoverySessionId(params.sessionId) : undefined;
  const manifest = validatePairedContextManifest(
    params.contextManifestId,
    params.contextManifestHash
  );
  const inputDigest = requireSha256(params.inputDigest, 'inputDigest');
  const groupKey = requireSha256(params.groupKey, 'groupKey');

  const status = params.status ?? 'OPEN';
  if (!CLARIFICATION_PROPOSAL_STATUSES.includes(status)) {
    throw new DomainError(`Invalid ClarificationProposalStatus: '${String(status)}'`);
  }

  if (!PROPOSAL_AUTHORITY_CLASSES.includes(params.authorityClass)) {
    throw new DomainError(`Invalid ProposalAuthorityClass: '${String(params.authorityClass)}'`);
  }

  if (
    params.authorityClass === 'material-product-decision' &&
    params.requiresFounderDecision !== true
  ) {
    throw new DomainError(
      "Proposals with authorityClass 'material-product-decision' must have requiresFounderDecision=true"
    );
  }

  const findingIds = deduplicateStrings(params.findingIds) as readonly FindingId[];
  const affectedFeatureIds = deduplicateStrings(
    params.affectedFeatureIds?.map((fId) => createFeatureId(fId))
  ) as readonly FeatureId[];
  const affectedArchitecturePolicyIds = deduplicateStrings(
    params.affectedArchitecturePolicyIds?.map((pId) => createArchitecturePolicyId(pId))
  ) as readonly ArchitecturePolicyId[];

  if (scope.kind === 'product') {
    if (affectedFeatureIds.length === 0 && affectedArchitecturePolicyIds.length === 0) {
      throw new DomainError(
        'Product-scoped ClarificationProposal must reference at least one affectedFeatureId or affectedArchitecturePolicyId'
      );
    }
  } else if (
    findingIds.length === 0 &&
    affectedFeatureIds.length === 0 &&
    affectedArchitecturePolicyIds.length === 0
  ) {
    throw new DomainError(
      'ClarificationProposal must reference at least one findingId, affectedFeatureId, or affectedArchitecturePolicyId'
    );
  }

  const findingStableKeys =
    params.findingStableKeys !== undefined
      ? deduplicateStrings(params.findingStableKeys)
      : undefined;

  const affectedRequirementRevisionIds = deduplicateStrings(
    params.affectedRequirementRevisionIds
  ) as readonly RequirementRevisionId[];

  const affectedScopeSummary = requireNonEmptyString(
    params.affectedScopeSummary,
    'affectedScopeSummary',
    MAX_PROPOSAL_SCOPE_SUMMARY_LENGTH
  );
  const question = requireNonEmptyString(params.question, 'question', MAX_PROPOSAL_QUESTION_LENGTH);
  const whyMaterial = requireNonEmptyString(
    params.whyMaterial,
    'whyMaterial',
    MAX_PROPOSAL_WHY_MATERIAL_LENGTH
  );

  if (!params.alternatives || params.alternatives.length < 2) {
    throw new DomainError('ClarificationProposal must provide at least 2 concrete alternatives');
  }

  const alternativeIds = new Set<string>();
  const designReferences = validateDesignReferences(params.designReferences);

  if (designReferences.length > 0 && params.isDesignRelated !== true) {
    throw new DomainError(
      'ClarificationProposal with designReferences must have isDesignRelated=true'
    );
  }

  if (params.isDesignRelated) {
    if (
      params.designResolutionImpact === undefined ||
      !DESIGN_RESOLUTION_IMPACTS.includes(params.designResolutionImpact)
    ) {
      throw new DomainError(
        'Design-related ClarificationProposal must specify a valid designResolutionImpact'
      );
    }
  } else if (params.designResolutionImpact !== undefined) {
    throw new DomainError(
      'Non-design ClarificationProposal must not specify designResolutionImpact'
    );
  }

  const alternatives: ProposalAlternative[] = params.alternatives.map((alt, idx) => {
    const altId = requireNonEmptyString(alt.id, `alternatives[${idx}].id`, 128);
    if (alternativeIds.has(altId)) {
      throw new DomainError(`Duplicate alternative id '${altId}' in ClarificationProposal`);
    }
    alternativeIds.add(altId);

    const label = requireNonEmptyString(alt.label, `alternatives[${idx}].label`, 300);
    const description = requireNonEmptyString(
      alt.description,
      `alternatives[${idx}].description`,
      MAX_PROPOSAL_TEXT_FIELD_LENGTH
    );
    const tradeoffs = validateNonEmptyStringList(
      alt.tradeoffs,
      `alternatives[${idx}].tradeoffs`,
      1
    );

    if (params.isDesignRelated) {
      if (alt.designAction === undefined || !PROPOSAL_DESIGN_ACTIONS.includes(alt.designAction)) {
        throw new DomainError(
          `Design-related ClarificationProposal alternative '${altId}' must specify a valid designAction`
        );
      }
    } else if (alt.designAction !== undefined) {
      throw new DomainError(
        `Non-design ClarificationProposal alternative '${altId}' must not specify designAction`
      );
    }

    return Object.freeze({
      id: altId,
      label,
      description,
      tradeoffs,
      ...(alt.isEngineeringDefault !== undefined
        ? { isEngineeringDefault: alt.isEngineeringDefault }
        : {}),
      ...(alt.designAction !== undefined ? { designAction: alt.designAction } : {}),
      ...(alt.supportingEvidence !== undefined
        ? { supportingEvidence: Object.freeze([...alt.supportingEvidence]) }
        : {})
    });
  });

  const recommendedAlternativeId = requireNonEmptyString(
    params.recommendedAlternativeId,
    'recommendedAlternativeId',
    128
  );
  if (!alternativeIds.has(recommendedAlternativeId)) {
    throw new DomainError(
      `recommendedAlternativeId '${recommendedAlternativeId}' does not match any alternative`
    );
  }

  const recommendationRationale = requireNonEmptyString(
    params.recommendationRationale,
    'recommendationRationale',
    MAX_PROPOSAL_TEXT_FIELD_LENGTH
  );
  const recommendationTradeoffs = validateNonEmptyStringList(
    params.recommendationTradeoffs,
    'recommendationTradeoffs',
    1
  );

  const recommendationStatus = params.recommendationStatus ?? 'proposed';
  if (recommendationStatus !== 'proposed') {
    throw new DomainError("ClarificationProposal.recommendationStatus must be 'proposed'");
  }

  const architecturePolicyEvidence: readonly ArchitecturePolicyEvidenceRef[] =
    params.architecturePolicyEvidence !== undefined
      ? Object.freeze(
          params.architecturePolicyEvidence.map((item, idx) =>
            Object.freeze({
              kind: item.kind,
              refId: requireNonEmptyString(
                item.refId,
                `architecturePolicyEvidence[${idx}].refId`,
                256
              ),
              digest: requireNonEmptyString(
                item.digest,
                `architecturePolicyEvidence[${idx}].digest`,
                256
              ),
              summary: requireNonEmptyString(
                item.summary,
                `architecturePolicyEvidence[${idx}].summary`,
                MAX_PROPOSAL_TEXT_FIELD_LENGTH
              ),
              ...(item.citations && item.citations.length > 0
                ? { citations: Object.freeze([...item.citations]) }
                : {})
            })
          )
        )
      : Object.freeze([]);

  const architecturePolicyContext: ArchitecturePolicyProposalContext | undefined =
    params.architecturePolicyContext !== undefined
      ? Object.freeze({
          policyId: createArchitecturePolicyId(params.architecturePolicyContext.policyId),
          ...(params.architecturePolicyContext.policyRevisionId !== undefined
            ? {
                policyRevisionId: createArchitecturePolicyRevisionId(
                  params.architecturePolicyContext.policyRevisionId
                )
              }
            : {}),
          ...(params.architecturePolicyContext.policyDigest !== undefined
            ? {
                policyDigest: requireSha256(
                  params.architecturePolicyContext.policyDigest,
                  'architecturePolicyContext.policyDigest'
                )
              }
            : {}),
          ...(params.architecturePolicyContext.exceptionIds !== undefined &&
          params.architecturePolicyContext.exceptionIds.length > 0
            ? {
                exceptionIds: Object.freeze(
                  params.architecturePolicyContext.exceptionIds.map((eid) =>
                    createArchitecturePolicyExceptionId(eid)
                  )
                )
              }
            : {}),
          ...(params.architecturePolicyContext.repositoryId !== undefined
            ? {
                repositoryId: createRegisteredRepositoryId(
                  params.architecturePolicyContext.repositoryId
                )
              }
            : {}),
          ...(params.architecturePolicyContext.repositorySnapshotId !== undefined
            ? {
                repositorySnapshotId: createRepositorySnapshotId(
                  params.architecturePolicyContext.repositorySnapshotId
                )
              }
            : {})
        })
      : undefined;

  const isArchitecturePolicyProposal = affectedArchitecturePolicyIds.length > 0;

  if (
    (!params.evidence || params.evidence.length === 0) &&
    !(isArchitecturePolicyProposal && architecturePolicyEvidence.length > 0)
  ) {
    throw new DomainError('ClarificationProposal must include at least one EvidenceReference');
  }

  if (!params.establishedFacts || params.establishedFacts.length === 0) {
    throw new DomainError('ClarificationProposal must include at least one EstablishedFact');
  }
  const establishedFacts: EstablishedFact[] = params.establishedFacts.map((fact, idx) => {
    const statement = requireNonEmptyString(
      fact.statement,
      `establishedFacts[${idx}].statement`,
      MAX_PROPOSAL_TEXT_FIELD_LENGTH
    );
    const hasEvidence = fact.evidence && fact.evidence.length > 0;
    const hasPolicyEvidence =
      isArchitecturePolicyProposal &&
      fact.architecturePolicyEvidence !== undefined &&
      fact.architecturePolicyEvidence.length > 0;
    if (!hasEvidence && !hasPolicyEvidence) {
      throw new DomainError(`establishedFacts[${idx}] must cite at least one EvidenceReference`);
    }
    return Object.freeze({
      statement,
      evidence: Object.freeze([...(fact.evidence ?? [])]),
      ...(fact.architecturePolicyEvidence !== undefined &&
      fact.architecturePolicyEvidence.length > 0
        ? {
            architecturePolicyEvidence: Object.freeze(
              fact.architecturePolicyEvidence.map((pe) => Object.freeze({ ...pe }))
            )
          }
        : {})
    });
  });

  const explicitAssumptions = validateNonEmptyStringList(
    params.explicitAssumptions,
    'explicitAssumptions',
    0
  );

  if (
    params.priorityRank !== undefined &&
    (!Number.isInteger(params.priorityRank) || params.priorityRank < 1)
  ) {
    throw new DomainError('ClarificationProposal.priorityRank must be an integer >= 1');
  }

  const supersedesProposalId =
    params.supersedesProposalId !== undefined
      ? createClarificationProposalId(params.supersedesProposalId)
      : undefined;
  const supersededByProposalId =
    params.supersededByProposalId !== undefined
      ? createClarificationProposalId(params.supersededByProposalId)
      : undefined;

  if (supersededByProposalId === id) {
    throw new DomainError('ClarificationProposal cannot supersede itself');
  }

  if (status === 'SUPERSEDED' && supersededByProposalId === undefined) {
    throw new DomainError(
      "ClarificationProposal with status 'SUPERSEDED' requires supersededByProposalId"
    );
  }
  if (status !== 'SUPERSEDED' && supersededByProposalId !== undefined) {
    throw new DomainError(
      "supersededByProposalId is only valid when ClarificationProposal status is 'SUPERSEDED'"
    );
  }

  const staleReason =
    params.staleReason !== undefined
      ? requireNonEmptyString(params.staleReason, 'staleReason', MAX_PROPOSAL_TEXT_FIELD_LENGTH)
      : undefined;
  if (status === 'STALE' && staleReason === undefined) {
    throw new DomainError("ClarificationProposal with status 'STALE' requires staleReason");
  }

  const selectedAlternativeId =
    params.selectedAlternativeId !== undefined
      ? requireNonEmptyString(params.selectedAlternativeId, 'selectedAlternativeId', 128)
      : undefined;
  if (selectedAlternativeId !== undefined && !alternativeIds.has(selectedAlternativeId)) {
    throw new DomainError(
      `selectedAlternativeId '${selectedAlternativeId}' does not match any alternative`
    );
  }

  const modifiedDecisionContent =
    params.modifiedDecisionContent !== undefined
      ? requireNonEmptyString(
          params.modifiedDecisionContent,
          'modifiedDecisionContent',
          MAX_PROPOSAL_TEXT_FIELD_LENGTH
        )
      : undefined;

  const decisionRationale =
    params.decisionRationale !== undefined
      ? requireNonEmptyString(
          params.decisionRationale,
          'decisionRationale',
          MAX_PROPOSAL_TEXT_FIELD_LENGTH
        )
      : undefined;

  const latestDecisionId =
    params.latestDecisionId !== undefined
      ? createFounderDecisionId(params.latestDecisionId)
      : undefined;

  const founderEvidenceSourceRevisionId =
    params.founderEvidenceSourceRevisionId !== undefined
      ? (requireNonEmptyString(
          params.founderEvidenceSourceRevisionId,
          'founderEvidenceSourceRevisionId',
          200
        ) as SourceRevisionId)
      : undefined;

  if (status === 'ANSWERED') {
    if (selectedAlternativeId === undefined && modifiedDecisionContent === undefined) {
      throw new DomainError(
        "ClarificationProposal with status 'ANSWERED' requires selectedAlternativeId or modifiedDecisionContent"
      );
    }
    if (
      decisionRationale === undefined ||
      params.answeredBy === undefined ||
      params.answeredAt === undefined
    ) {
      throw new DomainError(
        "ClarificationProposal with status 'ANSWERED' requires decisionRationale, answeredBy, and answeredAt"
      );
    }
  }

  return Object.freeze({
    id,
    version,
    scope,
    ...(sessionId !== undefined ? { sessionId } : {}),
    ...(manifest.contextManifestId !== undefined
      ? {
          contextManifestId: manifest.contextManifestId,
          contextManifestHash: manifest.contextManifestHash
        }
      : {}),
    inputDigest,
    groupKey,
    status,
    authorityClass: params.authorityClass,
    requiresFounderDecision: params.requiresFounderDecision,
    findingIds,
    ...(affectedFeatureIds.length > 0 ? { affectedFeatureIds } : {}),
    ...(affectedArchitecturePolicyIds.length > 0 ? { affectedArchitecturePolicyIds } : {}),
    ...(architecturePolicyContext !== undefined ? { architecturePolicyContext } : {}),
    ...(architecturePolicyEvidence.length > 0 ? { architecturePolicyEvidence } : {}),
    ...(findingStableKeys !== undefined && findingStableKeys.length > 0
      ? { findingStableKeys }
      : {}),
    affectedRequirementRevisionIds,
    affectedScopeSummary,
    question,
    whyMaterial,
    alternatives: Object.freeze(alternatives),
    recommendedAlternativeId,
    recommendationRationale,
    recommendationTradeoffs,
    recommendationStatus,
    evidence: Object.freeze([...params.evidence]),
    establishedFacts: Object.freeze(establishedFacts),
    explicitAssumptions,
    isDesignRelated: params.isDesignRelated,
    ...(params.designResolutionImpact !== undefined
      ? { designResolutionImpact: params.designResolutionImpact }
      : {}),
    designReferences,
    ...(params.generationProvenance !== undefined
      ? { generationProvenance: Object.freeze({ ...params.generationProvenance }) }
      : {}),
    ...(params.priorityRank !== undefined ? { priorityRank: params.priorityRank } : {}),
    ...(supersedesProposalId !== undefined ? { supersedesProposalId } : {}),
    ...(supersededByProposalId !== undefined ? { supersededByProposalId } : {}),
    ...(staleReason !== undefined ? { staleReason } : {}),
    ...(selectedAlternativeId !== undefined ? { selectedAlternativeId } : {}),
    ...(modifiedDecisionContent !== undefined ? { modifiedDecisionContent } : {}),
    ...(decisionRationale !== undefined ? { decisionRationale } : {}),
    ...(params.answeredBy !== undefined ? { answeredBy: params.answeredBy } : {}),
    ...(params.answeredAt !== undefined ? { answeredAt: params.answeredAt } : {}),
    ...(latestDecisionId !== undefined ? { latestDecisionId } : {}),
    ...(founderEvidenceSourceRevisionId !== undefined ? { founderEvidenceSourceRevisionId } : {}),
    createdBy: params.createdBy,
    createdAt: params.createdAt,
    updatedAt: params.updatedAt
  });
}

export function isActionableClarificationProposalStatus(
  status: ClarificationProposalStatus
): boolean {
  return status === 'OPEN' || status === 'DEFERRED' || status === 'REJECTED';
}

export function isBlockingClarificationProposal(proposal: ClarificationProposal): boolean {
  return (
    proposal.requiresFounderDecision === true &&
    isActionableClarificationProposalStatus(proposal.status)
  );
}

export function markProposalStale(
  proposal: ClarificationProposal,
  staleReason: string,
  updatedAt: Instant
): ClarificationProposal {
  if (!isActionableClarificationProposalStatus(proposal.status)) {
    throw new DomainError(
      `Cannot mark ClarificationProposal '${proposal.id}' stale from status '${proposal.status}'`
    );
  }
  return createClarificationProposal({
    ...proposal,
    version: proposal.version + 1,
    status: 'STALE',
    staleReason,
    updatedAt
  });
}

export function supersedeProposal(
  proposal: ClarificationProposal,
  supersededByProposalId: ClarificationProposalId,
  updatedAt: Instant
): ClarificationProposal {
  if (!isActionableClarificationProposalStatus(proposal.status)) {
    throw new DomainError(
      `Cannot supersede ClarificationProposal '${proposal.id}' from status '${proposal.status}'`
    );
  }
  return createClarificationProposal({
    ...proposal,
    version: proposal.version + 1,
    status: 'SUPERSEDED',
    supersededByProposalId,
    updatedAt
  });
}

export type ProposalDecisionTransitionAction =
  'approve-recommended' | 'select-alternative' | 'modify' | 'reject' | 'defer';

export interface ApplyFounderDecisionToProposalParams {
  readonly action: ProposalDecisionTransitionAction;
  readonly decisionId: FounderDecisionId;
  readonly rationale: string;
  readonly actorId: ActorId;
  readonly decidedAt: Instant;
  readonly selectedAlternativeId?: string;
  readonly modifiedDecisionContent?: string;
  readonly founderEvidenceSourceRevisionId?: SourceRevisionId;
}

export function applyFounderDecisionToProposal(
  proposal: ClarificationProposal,
  params: ApplyFounderDecisionToProposalParams
): ClarificationProposal {
  if (!isActionableClarificationProposalStatus(proposal.status)) {
    throw new DomainError(
      `Cannot apply decision '${params.action}' to ClarificationProposal '${proposal.id}' from status '${proposal.status}'`
    );
  }

  const decisionId = createFounderDecisionId(params.decisionId);
  const rationale = requireNonEmptyString(
    params.rationale,
    'rationale',
    MAX_PROPOSAL_TEXT_FIELD_LENGTH
  );

  if (params.action === 'approve-recommended') {
    return createClarificationProposal({
      ...proposal,
      version: proposal.version + 1,
      status: 'ANSWERED',
      selectedAlternativeId: proposal.recommendedAlternativeId,
      modifiedDecisionContent: undefined,
      decisionRationale: rationale,
      answeredBy: params.actorId,
      answeredAt: params.decidedAt,
      latestDecisionId: decisionId,
      ...(params.founderEvidenceSourceRevisionId !== undefined
        ? { founderEvidenceSourceRevisionId: params.founderEvidenceSourceRevisionId }
        : {}),
      updatedAt: params.decidedAt
    });
  }

  if (params.action === 'select-alternative') {
    const altId = requireNonEmptyString(params.selectedAlternativeId, 'selectedAlternativeId', 128);
    if (!proposal.alternatives.some((alt) => alt.id === altId)) {
      throw new DomainError(
        `selectedAlternativeId '${altId}' does not match any alternative on proposal '${proposal.id}'`
      );
    }
    return createClarificationProposal({
      ...proposal,
      version: proposal.version + 1,
      status: 'ANSWERED',
      selectedAlternativeId: altId,
      modifiedDecisionContent: undefined,
      decisionRationale: rationale,
      answeredBy: params.actorId,
      answeredAt: params.decidedAt,
      latestDecisionId: decisionId,
      ...(params.founderEvidenceSourceRevisionId !== undefined
        ? { founderEvidenceSourceRevisionId: params.founderEvidenceSourceRevisionId }
        : {}),
      updatedAt: params.decidedAt
    });
  }

  if (params.action === 'modify') {
    const modifiedContent = requireNonEmptyString(
      params.modifiedDecisionContent,
      'modifiedDecisionContent',
      MAX_PROPOSAL_TEXT_FIELD_LENGTH
    );
    if (
      params.selectedAlternativeId !== undefined &&
      !proposal.alternatives.some((alt) => alt.id === params.selectedAlternativeId)
    ) {
      throw new DomainError(
        `selectedAlternativeId '${params.selectedAlternativeId}' does not match any alternative on proposal '${proposal.id}'`
      );
    }
    if (params.founderEvidenceSourceRevisionId === undefined) {
      throw new DomainError(
        "applyFounderDecisionToProposal with action 'modify' requires founderEvidenceSourceRevisionId"
      );
    }
    return createClarificationProposal({
      ...proposal,
      version: proposal.version + 1,
      status: 'ANSWERED',
      selectedAlternativeId: params.selectedAlternativeId,
      modifiedDecisionContent: modifiedContent,
      decisionRationale: rationale,
      answeredBy: params.actorId,
      answeredAt: params.decidedAt,
      latestDecisionId: decisionId,
      founderEvidenceSourceRevisionId: params.founderEvidenceSourceRevisionId,
      updatedAt: params.decidedAt
    });
  }

  if (params.action === 'reject') {
    return createClarificationProposal({
      ...proposal,
      version: proposal.version + 1,
      status: 'REJECTED',
      selectedAlternativeId: undefined,
      modifiedDecisionContent: undefined,
      decisionRationale: rationale,
      answeredBy: undefined,
      answeredAt: undefined,
      latestDecisionId: decisionId,
      updatedAt: params.decidedAt
    });
  }

  if (params.action === 'defer') {
    return createClarificationProposal({
      ...proposal,
      version: proposal.version + 1,
      status: 'DEFERRED',
      selectedAlternativeId: undefined,
      modifiedDecisionContent: undefined,
      decisionRationale: rationale,
      answeredBy: undefined,
      answeredAt: undefined,
      latestDecisionId: decisionId,
      updatedAt: params.decidedAt
    });
  }

  throw new DomainError(`Unsupported founder decision action: '${String(params.action)}'`);
}

export function reverseClarificationProposalDecision(
  proposal: ClarificationProposal,
  params: ApplyFounderDecisionToProposalParams
): ClarificationProposal {
  if (proposal.status !== 'ANSWERED') {
    throw new DomainError(
      `Cannot reverse decision on ClarificationProposal '${proposal.id}' from status '${proposal.status}' (must be 'ANSWERED')`
    );
  }

  const decisionId = createFounderDecisionId(params.decisionId);
  const rationale = requireNonEmptyString(
    params.rationale,
    'rationale',
    MAX_PROPOSAL_TEXT_FIELD_LENGTH
  );

  if (params.action === 'approve-recommended') {
    return createClarificationProposal({
      ...proposal,
      version: proposal.version + 1,
      status: 'ANSWERED',
      selectedAlternativeId: proposal.recommendedAlternativeId,
      modifiedDecisionContent: undefined,
      decisionRationale: rationale,
      answeredBy: params.actorId,
      answeredAt: params.decidedAt,
      latestDecisionId: decisionId,
      ...(params.founderEvidenceSourceRevisionId !== undefined
        ? { founderEvidenceSourceRevisionId: params.founderEvidenceSourceRevisionId }
        : {}),
      updatedAt: params.decidedAt
    });
  }

  if (params.action === 'select-alternative') {
    const altId = requireNonEmptyString(params.selectedAlternativeId, 'selectedAlternativeId', 128);
    if (!proposal.alternatives.some((alt) => alt.id === altId)) {
      throw new DomainError(
        `selectedAlternativeId '${altId}' does not match any alternative on proposal '${proposal.id}'`
      );
    }
    return createClarificationProposal({
      ...proposal,
      version: proposal.version + 1,
      status: 'ANSWERED',
      selectedAlternativeId: altId,
      modifiedDecisionContent: undefined,
      decisionRationale: rationale,
      answeredBy: params.actorId,
      answeredAt: params.decidedAt,
      latestDecisionId: decisionId,
      ...(params.founderEvidenceSourceRevisionId !== undefined
        ? { founderEvidenceSourceRevisionId: params.founderEvidenceSourceRevisionId }
        : {}),
      updatedAt: params.decidedAt
    });
  }

  if (params.action === 'modify') {
    const modifiedContent = requireNonEmptyString(
      params.modifiedDecisionContent,
      'modifiedDecisionContent',
      MAX_PROPOSAL_TEXT_FIELD_LENGTH
    );
    if (
      params.selectedAlternativeId !== undefined &&
      !proposal.alternatives.some((alt) => alt.id === params.selectedAlternativeId)
    ) {
      throw new DomainError(
        `selectedAlternativeId '${params.selectedAlternativeId}' does not match any alternative on proposal '${proposal.id}'`
      );
    }
    if (params.founderEvidenceSourceRevisionId === undefined) {
      throw new DomainError(
        "reverseClarificationProposalDecision with action 'modify' requires founderEvidenceSourceRevisionId"
      );
    }
    return createClarificationProposal({
      ...proposal,
      version: proposal.version + 1,
      status: 'ANSWERED',
      selectedAlternativeId: params.selectedAlternativeId,
      modifiedDecisionContent: modifiedContent,
      decisionRationale: rationale,
      answeredBy: params.actorId,
      answeredAt: params.decidedAt,
      latestDecisionId: decisionId,
      founderEvidenceSourceRevisionId: params.founderEvidenceSourceRevisionId,
      updatedAt: params.decidedAt
    });
  }

  if (params.action === 'reject' || params.action === 'defer') {
    return createClarificationProposal({
      ...proposal,
      version: proposal.version + 1,
      status: params.action === 'reject' ? 'REJECTED' : 'DEFERRED',
      selectedAlternativeId: undefined,
      modifiedDecisionContent: undefined,
      decisionRationale: rationale,
      answeredBy: undefined,
      answeredAt: undefined,
      latestDecisionId: decisionId,
      founderEvidenceSourceRevisionId: params.founderEvidenceSourceRevisionId,
      updatedAt: params.decidedAt
    });
  }

  throw new DomainError(`Unsupported founder decision reversal action: '${String(params.action)}'`);
}

export interface CreateNonDecisionRemediationPathParams {
  readonly id: RemediationPathId;
  readonly scope: Extract<PlanningScope, { readonly kind: 'initiative' }>;
  readonly sessionId?: DiscoverySessionId;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly inputDigest: string;
  readonly findingId: FindingId;
  readonly findingStableKey?: string;
  readonly remediationKind: RemediationPathKind;
  readonly status?: RemediationPathStatus;
  readonly actionRequired: string;
  readonly rationale: string;
  readonly missingEvidence: readonly string[];
  readonly evidence?: readonly EvidenceReference[];
  readonly designReferences?: readonly DesignProposalReference[];
  readonly supersededByRemediationPathId?: RemediationPathId;
  readonly resolvedAt?: Instant;
  readonly resolutionReason?: string;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
}

export function createNonDecisionRemediationPath(
  params: CreateNonDecisionRemediationPathParams
): NonDecisionRemediationPath {
  const id = createRemediationPathId(params.id);
  const scope = assertNonLegacyInitiativeScope(params.scope);
  const sessionId =
    params.sessionId !== undefined ? createDiscoverySessionId(params.sessionId) : undefined;
  const manifest = validatePairedContextManifest(
    params.contextManifestId,
    params.contextManifestHash
  );
  const inputDigest = requireSha256(params.inputDigest, 'inputDigest');
  const findingId = requireNonEmptyString(params.findingId, 'findingId', 200) as FindingId;
  const findingStableKey =
    params.findingStableKey !== undefined
      ? requireNonEmptyString(params.findingStableKey, 'findingStableKey', 200)
      : undefined;

  if (!REMEDIATION_PATH_KINDS.includes(params.remediationKind)) {
    throw new DomainError(`Invalid RemediationPathKind: '${String(params.remediationKind)}'`);
  }
  const status = params.status ?? 'OPEN';
  if (!REMEDIATION_PATH_STATUSES.includes(status)) {
    throw new DomainError(`Invalid RemediationPathStatus: '${String(status)}'`);
  }

  const actionRequired = requireNonEmptyString(
    params.actionRequired,
    'actionRequired',
    MAX_PROPOSAL_TEXT_FIELD_LENGTH
  );
  const rationale = requireNonEmptyString(
    params.rationale,
    'rationale',
    MAX_PROPOSAL_TEXT_FIELD_LENGTH
  );
  const missingEvidence = validateNonEmptyStringList(params.missingEvidence, 'missingEvidence', 0);
  const designReferences = validateDesignReferences(params.designReferences);

  const supersededByRemediationPathId =
    params.supersededByRemediationPathId !== undefined
      ? createRemediationPathId(params.supersededByRemediationPathId)
      : undefined;

  if (supersededByRemediationPathId === id) {
    throw new DomainError('NonDecisionRemediationPath cannot supersede itself');
  }
  if (status === 'SUPERSEDED' && supersededByRemediationPathId === undefined) {
    throw new DomainError(
      "NonDecisionRemediationPath with status 'SUPERSEDED' requires supersededByRemediationPathId"
    );
  }
  if (status !== 'SUPERSEDED' && supersededByRemediationPathId !== undefined) {
    throw new DomainError(
      "supersededByRemediationPathId is only valid when NonDecisionRemediationPath status is 'SUPERSEDED'"
    );
  }

  const resolutionReason =
    params.resolutionReason !== undefined
      ? requireNonEmptyString(
          params.resolutionReason,
          'resolutionReason',
          MAX_PROPOSAL_TEXT_FIELD_LENGTH
        )
      : undefined;
  if (
    status === 'RESOLVED' &&
    (params.resolvedAt === undefined || resolutionReason === undefined)
  ) {
    throw new DomainError(
      "NonDecisionRemediationPath with status 'RESOLVED' requires resolvedAt and resolutionReason"
    );
  }

  return Object.freeze({
    id,
    scope,
    ...(sessionId !== undefined ? { sessionId } : {}),
    ...(manifest.contextManifestId !== undefined
      ? {
          contextManifestId: manifest.contextManifestId,
          contextManifestHash: manifest.contextManifestHash
        }
      : {}),
    inputDigest,
    findingId,
    ...(findingStableKey !== undefined ? { findingStableKey } : {}),
    remediationKind: params.remediationKind,
    status,
    actionRequired,
    rationale,
    missingEvidence,
    evidence: Object.freeze([...(params.evidence ?? [])]),
    designReferences,
    ...(supersededByRemediationPathId !== undefined ? { supersededByRemediationPathId } : {}),
    ...(params.resolvedAt !== undefined ? { resolvedAt: params.resolvedAt } : {}),
    ...(resolutionReason !== undefined ? { resolutionReason } : {}),
    createdBy: params.createdBy,
    createdAt: params.createdAt,
    updatedAt: params.updatedAt
  });
}

export function resolveRemediationPath(
  path: NonDecisionRemediationPath,
  resolutionReason: string,
  resolvedAt: Instant
): NonDecisionRemediationPath {
  if (path.status !== 'OPEN') {
    throw new DomainError(
      `Cannot resolve NonDecisionRemediationPath '${path.id}' from status '${path.status}'`
    );
  }
  return createNonDecisionRemediationPath({
    ...path,
    status: 'RESOLVED',
    resolutionReason,
    resolvedAt,
    updatedAt: resolvedAt
  });
}

export function supersedeRemediationPath(
  path: NonDecisionRemediationPath,
  supersededByRemediationPathId: RemediationPathId,
  updatedAt: Instant
): NonDecisionRemediationPath {
  if (path.status !== 'OPEN') {
    throw new DomainError(
      `Cannot supersede NonDecisionRemediationPath '${path.id}' from status '${path.status}'`
    );
  }
  return createNonDecisionRemediationPath({
    ...path,
    status: 'SUPERSEDED',
    supersededByRemediationPathId,
    updatedAt
  });
}
