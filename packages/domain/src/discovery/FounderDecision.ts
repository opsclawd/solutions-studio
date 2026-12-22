import type {
  ActorId,
  FindingId,
  Instant,
  RequirementRevisionId,
  SourceId,
  SourceRevisionId
} from '../requirements/ids.js';
import type { EvidenceReference } from '../requirements/EvidenceReference.js';
import { DomainError } from '../requirements/errors.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type { ActorType } from '../identity/AuthenticatedActor.js';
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
import type { ContextManifestId } from '../product/ids.js';
import { createContextManifestId } from '../product/ids.js';
import type {
  ClarificationProposalId,
  DecisionBulkBatchId,
  DiscoverySessionId,
  FounderDecisionId
} from './ids.js';
import {
  createClarificationProposalId,
  createDecisionBulkBatchId,
  createDiscoverySessionId,
  createFounderDecisionId
} from './ids.js';
import {
  isBlockingClarificationProposal,
  MAX_PROPOSAL_TEXT_FIELD_LENGTH,
  type ClarificationProposal,
  type DesignProposalReference,
  type NonDecisionRemediationPath,
  type ProposalAuthorityClass
} from './ClarificationProposal.js';

export const FOUNDER_DECISION_ACTIONS = [
  'approve-recommended',
  'select-alternative',
  'modify',
  'reject',
  'defer'
] as const;

export type FounderDecisionAction = (typeof FOUNDER_DECISION_ACTIONS)[number];

const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;

export interface FounderDecisionRecord {
  readonly id: FounderDecisionId;
  readonly decisionRevision: number;
  readonly supersedesDecisionId?: FounderDecisionId;
  readonly proposalId: ClarificationProposalId;
  readonly proposalVersionBefore: number;
  readonly proposalVersionAfter: number;
  readonly proposalInputDigest: string;
  readonly scope: PlanningScope;
  readonly sessionId?: DiscoverySessionId;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly action: FounderDecisionAction;
  readonly authorityClass: ProposalAuthorityClass;
  readonly selectedAlternativeId?: string;
  readonly decisionContent: string;
  readonly rationale: string;
  readonly actorId: ActorId;
  readonly actorName: string;
  readonly actorType: 'human';
  readonly decidedAt: Instant;
  readonly findingIds: readonly FindingId[];
  readonly affectedFeatureIds?: readonly FeatureId[];
  readonly affectedRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly evidence: readonly EvidenceReference[];
  readonly designReferences: readonly DesignProposalReference[];
  readonly recordedAssumptions: readonly string[];
  readonly isAcceptedAssumption: boolean;
  readonly bulkBatchId?: DecisionBulkBatchId;
  readonly founderEvidenceSourceId?: SourceId;
  readonly founderEvidenceSourceRevisionId?: SourceRevisionId;
  readonly founderEvidenceRef?: EvidenceReference;
}

export interface CreateFounderDecisionRecordParams {
  readonly id: FounderDecisionId;
  readonly decisionRevision: number;
  readonly supersedesDecisionId?: FounderDecisionId;
  readonly proposalId: ClarificationProposalId;
  readonly proposalVersionBefore: number;
  readonly proposalVersionAfter: number;
  readonly proposalInputDigest: string;
  readonly scope: PlanningScope;
  readonly sessionId?: DiscoverySessionId;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly action: FounderDecisionAction;
  readonly authorityClass: ProposalAuthorityClass;
  readonly selectedAlternativeId?: string;
  readonly decisionContent: string;
  readonly rationale: string;
  readonly actorId: ActorId;
  readonly actorName: string;
  readonly actorType: ActorType;
  readonly decidedAt: Instant;
  readonly findingIds: readonly FindingId[];
  readonly affectedFeatureIds?: readonly FeatureId[];
  readonly affectedRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly evidence: readonly EvidenceReference[];
  readonly designReferences: readonly DesignProposalReference[];
  readonly recordedAssumptions: readonly string[];
  readonly isAcceptedAssumption: boolean;
  readonly bulkBatchId?: DecisionBulkBatchId;
  readonly founderEvidenceSourceId?: SourceId;
  readonly founderEvidenceSourceRevisionId?: SourceRevisionId;
  readonly founderEvidenceRef?: EvidenceReference;
}

function requireNonEmpty(value: unknown, fieldName: string, maxLength?: number): string {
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

export function createFounderDecisionRecord(
  params: CreateFounderDecisionRecordParams
): FounderDecisionRecord {
  const id = createFounderDecisionId(params.id);
  const proposalId = createClarificationProposalId(params.proposalId);

  if (!Number.isInteger(params.decisionRevision) || params.decisionRevision < 1) {
    throw new DomainError('FounderDecisionRecord.decisionRevision must be an integer >= 1');
  }

  const supersedesDecisionId =
    params.supersedesDecisionId !== undefined
      ? createFounderDecisionId(params.supersedesDecisionId)
      : undefined;

  if (supersedesDecisionId === id) {
    throw new DomainError('FounderDecisionRecord cannot supersede itself');
  }

  if ((params.decisionRevision === 1) !== (supersedesDecisionId === undefined)) {
    throw new DomainError(
      'FounderDecisionRecord requires supersedesDecisionId iff decisionRevision > 1'
    );
  }

  if (!Number.isInteger(params.proposalVersionBefore) || params.proposalVersionBefore < 1) {
    throw new DomainError('FounderDecisionRecord.proposalVersionBefore must be an integer >= 1');
  }
  if (params.proposalVersionAfter !== params.proposalVersionBefore + 1) {
    throw new DomainError(
      'FounderDecisionRecord.proposalVersionAfter must equal proposalVersionBefore + 1'
    );
  }

  const proposalInputDigest = requireSha256(params.proposalInputDigest, 'proposalInputDigest');

  const validatedScope = validatePlanningScope(params.scope);
  const scope: PlanningScope =
    validatedScope.kind === 'product'
      ? createProductScope(validatedScope.productId, { isLegacy: validatedScope.isLegacy })
      : createInitiativeScope(validatedScope.productId, validatedScope.initiativeId, {
          isLegacy: validatedScope.isLegacy
        });
  if (isLegacyScope(scope)) {
    throw new LegacyScopeAssignmentError(
      'FounderDecisionRecord requires a non-legacy PlanningScope'
    );
  }

  const sessionId =
    params.sessionId !== undefined ? createDiscoverySessionId(params.sessionId) : undefined;

  const hasManifestId = params.contextManifestId !== undefined;
  const hasManifestHash = params.contextManifestHash !== undefined;
  if (hasManifestId !== hasManifestHash) {
    throw new DomainError(
      'contextManifestId and contextManifestHash must both be provided or both omitted'
    );
  }
  const contextManifestId = hasManifestId
    ? createContextManifestId(params.contextManifestId)
    : undefined;
  const contextManifestHash = hasManifestHash
    ? requireSha256(params.contextManifestHash, 'contextManifestHash')
    : undefined;

  if (!FOUNDER_DECISION_ACTIONS.includes(params.action)) {
    throw new DomainError(`Invalid FounderDecisionAction: '${String(params.action)}'`);
  }

  if (params.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      `Founder decision '${params.action}' requires a human actor, received '${params.actorType}'`
    );
  }

  const actorName = requireNonEmpty(params.actorName, 'actorName', 200);
  const decisionContent = requireNonEmpty(
    params.decisionContent,
    'decisionContent',
    MAX_PROPOSAL_TEXT_FIELD_LENGTH
  );
  const rationale = requireNonEmpty(params.rationale, 'rationale', MAX_PROPOSAL_TEXT_FIELD_LENGTH);

  const selectedAlternativeId =
    params.selectedAlternativeId !== undefined
      ? requireNonEmpty(params.selectedAlternativeId, 'selectedAlternativeId', 128)
      : undefined;

  if (
    (params.action === 'approve-recommended' || params.action === 'select-alternative') &&
    selectedAlternativeId === undefined
  ) {
    throw new DomainError(
      `FounderDecisionRecord with action '${params.action}' requires selectedAlternativeId`
    );
  }

  if (params.action === 'reject' || params.action === 'defer') {
    if (selectedAlternativeId !== undefined) {
      throw new DomainError(
        `FounderDecisionRecord with action '${params.action}' must not set selectedAlternativeId`
      );
    }
    if (params.isAcceptedAssumption !== false) {
      throw new DomainError(
        `FounderDecisionRecord with action '${params.action}' must have isAcceptedAssumption=false`
      );
    }
  }

  const recordedAssumptions = Object.freeze(
    params.recordedAssumptions.map((item) => item.trim()).filter((item) => item.length > 0)
  );

  if (
    (params.action === 'approve-recommended' ||
      params.action === 'select-alternative' ||
      params.action === 'modify') &&
    recordedAssumptions.length > 0 &&
    params.isAcceptedAssumption !== true
  ) {
    throw new DomainError(
      'Accepting a proposal with explicit assumptions must preserve isAcceptedAssumption=true'
    );
  }

  const bulkBatchId =
    params.bulkBatchId !== undefined ? createDecisionBulkBatchId(params.bulkBatchId) : undefined;

  const hasEvidenceSourceId = params.founderEvidenceSourceId !== undefined;
  const hasEvidenceRevisionId = params.founderEvidenceSourceRevisionId !== undefined;
  const hasEvidenceRef = params.founderEvidenceRef !== undefined;
  const evidenceTupleCount =
    Number(hasEvidenceSourceId) + Number(hasEvidenceRevisionId) + Number(hasEvidenceRef);
  if (evidenceTupleCount !== 0 && evidenceTupleCount !== 3) {
    throw new DomainError(
      'FounderDecisionRecord requires founderEvidenceSourceId, founderEvidenceSourceRevisionId, and founderEvidenceRef to all be provided together or all omitted'
    );
  }

  if (params.action === 'modify' && evidenceTupleCount !== 3) {
    throw new DomainError(
      "FounderDecisionRecord with action 'modify' requires founderEvidenceSourceId, founderEvidenceSourceRevisionId, and founderEvidenceRef"
    );
  }

  return Object.freeze({
    id,
    decisionRevision: params.decisionRevision,
    ...(supersedesDecisionId !== undefined ? { supersedesDecisionId } : {}),
    proposalId,
    proposalVersionBefore: params.proposalVersionBefore,
    proposalVersionAfter: params.proposalVersionAfter,
    proposalInputDigest,
    scope,
    ...(sessionId !== undefined ? { sessionId } : {}),
    ...(contextManifestId !== undefined && contextManifestHash !== undefined
      ? { contextManifestId, contextManifestHash }
      : {}),
    action: params.action,
    authorityClass: params.authorityClass,
    ...(selectedAlternativeId !== undefined ? { selectedAlternativeId } : {}),
    decisionContent,
    rationale,
    actorId: params.actorId,
    actorName,
    actorType: 'human',
    decidedAt: params.decidedAt,
    findingIds: Object.freeze([...params.findingIds]),
    ...(params.affectedFeatureIds !== undefined && params.affectedFeatureIds.length > 0
      ? {
          affectedFeatureIds: Object.freeze(
            Array.from(new Set(params.affectedFeatureIds.map((fId) => createFeatureId(fId))))
          )
        }
      : {}),
    affectedRequirementRevisionIds: Object.freeze([...params.affectedRequirementRevisionIds]),
    evidence: Object.freeze([...params.evidence]),
    designReferences: Object.freeze([...params.designReferences]),
    recordedAssumptions,
    isAcceptedAssumption: params.isAcceptedAssumption,
    ...(bulkBatchId !== undefined ? { bulkBatchId } : {}),
    ...(params.founderEvidenceSourceId !== undefined
      ? { founderEvidenceSourceId: params.founderEvidenceSourceId }
      : {}),
    ...(params.founderEvidenceSourceRevisionId !== undefined
      ? { founderEvidenceSourceRevisionId: params.founderEvidenceSourceRevisionId }
      : {}),
    ...(params.founderEvidenceRef !== undefined
      ? { founderEvidenceRef: Object.freeze({ ...params.founderEvidenceRef }) }
      : {})
  });
}

export interface DecisionQueueReadinessSummary {
  readonly openCount: number;
  readonly deferredCount: number;
  readonly rejectedCount: number;
  readonly staleCount: number;
  readonly answeredCount: number;
  readonly openRemediationCount: number;
  readonly blockingProposalIds: readonly ClarificationProposalId[];
  readonly isDecisionQueueClear: boolean;
  readonly blockingReasons: readonly string[];
}

export function evaluateDecisionQueueReadiness(
  proposals: readonly ClarificationProposal[],
  remediationPaths: readonly NonDecisionRemediationPath[] = []
): DecisionQueueReadinessSummary {
  let openCount = 0;
  let deferredCount = 0;
  let rejectedCount = 0;
  let staleCount = 0;
  let answeredCount = 0;

  const blockingProposalIds: ClarificationProposalId[] = [];
  const blockingReasons: string[] = [];

  for (const proposal of proposals) {
    switch (proposal.status) {
      case 'OPEN':
        openCount += 1;
        break;
      case 'DEFERRED':
        deferredCount += 1;
        break;
      case 'REJECTED':
        rejectedCount += 1;
        break;
      case 'STALE':
        staleCount += 1;
        break;
      case 'ANSWERED':
        answeredCount += 1;
        break;
      default:
        break;
    }

    if (isBlockingClarificationProposal(proposal)) {
      blockingProposalIds.push(proposal.id);
      if (proposal.status === 'DEFERRED') {
        blockingReasons.push(
          `Deferred material decision '${proposal.id}' remains unresolved: ${proposal.question}`
        );
      } else if (proposal.status === 'REJECTED') {
        blockingReasons.push(
          `Rejected material decision '${proposal.id}' requires resolution or modification: ${proposal.question}`
        );
      } else {
        blockingReasons.push(
          `Open material decision '${proposal.id}' requires founder decision: ${proposal.question}`
        );
      }
    }
  }

  let openRemediationCount = 0;
  for (const path of remediationPaths) {
    if (path.status === 'OPEN') {
      openRemediationCount += 1;
      blockingReasons.push(
        `Open non-decision remediation '${path.id}' (${path.remediationKind}): ${path.actionRequired}`
      );
    }
  }

  return Object.freeze({
    openCount,
    deferredCount,
    rejectedCount,
    staleCount,
    answeredCount,
    openRemediationCount,
    blockingProposalIds: Object.freeze(blockingProposalIds),
    isDecisionQueueClear: blockingProposalIds.length === 0 && openRemediationCount === 0,
    blockingReasons: Object.freeze(blockingReasons)
  });
}
