import type { FindingId, RequirementRevisionId, ActorId, RequirementsBaselineId } from './ids.js';
import type { EvidenceReference } from './EvidenceReference.js';
import { DomainError, FindingRationaleRequiredError } from './errors.js';
import type { InitiativeScope } from '../product/Scope.js';
import { resolveInitiativeScope } from '../product/Scope.js';

export const FINDING_TYPES = [
  'contradiction',
  'missing-authorization',
  'incomplete-state-machine',
  'missing-failure-recovery',
  'undefined-cardinality',
  'temporal-ambiguity',
  'data-boundary-ambiguity',
  'unsupported-assumption',
  'subjective-normative-language',
  'capability-overlap',
  'integration-gap',
  'nfr-gap',
  'design-conflict',
  'design-interaction-ambiguity'
] as const;

export type FindingType = (typeof FINDING_TYPES)[number];

export const FINDING_DISPOSITIONS = [
  'OPEN',
  'RESOLVED',
  'DISMISSED_FALSE_POSITIVE',
  'ACCEPTED_RISK',
  'SUPERSEDED'
] as const;

export type FindingDisposition = (typeof FINDING_DISPOSITIONS)[number];

export const DISCOVERED_BY = ['model', 'heuristic', 'artifact-validation', 'human'] as const;

export type DiscoveredBy = (typeof DISCOVERED_BY)[number];

export const FINDING_SEVERITIES = ['blocker', 'advisory'] as const;

export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];

export const FINDING_ANALYSIS_SOURCES = [
  'deterministic',
  'independent-model',
  'compilation-model',
  'human'
] as const;

export type FindingAnalysisSource = (typeof FINDING_ANALYSIS_SOURCES)[number];

const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;
const MAX_IMPACT_LENGTH = 2000;

export interface CandidateFinding {
  readonly id: FindingId;
  readonly type: FindingType;
  readonly affectedRequirementRevisions: readonly RequirementRevisionId[];
  readonly evidence: readonly EvidenceReference[];
  readonly discoveredBy: DiscoveredBy;
  readonly disposition: FindingDisposition;
  readonly rationale?: string;
  readonly actorId?: ActorId;
  readonly baselineId?: RequirementsBaselineId;
  readonly originatingProjectionId?: string;
  readonly scope?: InitiativeScope;
  readonly severity?: FindingSeverity;
  readonly impact?: string;
  readonly missingEvidence?: readonly string[];
  readonly stableKey?: string;
  readonly inputDigest?: string;
  readonly priorityRank?: number;
  readonly analysisSource?: FindingAnalysisSource;
  readonly supersedesFindingId?: FindingId;
  readonly supersededByFindingId?: FindingId;
}

export function isBlockingCandidateFinding(finding: CandidateFinding): boolean {
  return finding.disposition === 'OPEN' && (finding.severity ?? 'blocker') === 'blocker';
}

export function createCandidateFinding(params: {
  id: FindingId;
  type: FindingType;
  affectedRequirementRevisions?: readonly RequirementRevisionId[];
  evidence?: readonly EvidenceReference[];
  discoveredBy: DiscoveredBy;
  disposition?: FindingDisposition;
  rationale?: string;
  actorId?: ActorId;
  baselineId?: RequirementsBaselineId;
  originatingProjectionId?: string;
  scope?: InitiativeScope;
  severity?: FindingSeverity;
  impact?: string;
  missingEvidence?: readonly string[];
  stableKey?: string;
  inputDigest?: string;
  priorityRank?: number;
  analysisSource?: FindingAnalysisSource;
  supersedesFindingId?: FindingId;
  supersededByFindingId?: FindingId;
}): CandidateFinding {
  if (!FINDING_TYPES.includes(params.type)) {
    throw new DomainError(`Invalid FindingType: '${String(params.type)}'`);
  }

  if (!DISCOVERED_BY.includes(params.discoveredBy)) {
    throw new DomainError(`Invalid DiscoveredBy: '${String(params.discoveredBy)}'`);
  }

  const disposition = params.disposition ?? 'OPEN';
  if (!FINDING_DISPOSITIONS.includes(disposition)) {
    throw new DomainError(`Invalid FindingDisposition: '${String(disposition)}'`);
  }

  if (disposition !== 'OPEN') {
    if (typeof params.rationale !== 'string' || params.rationale.trim().length === 0) {
      throw new FindingRationaleRequiredError(disposition);
    }
  }

  if (params.severity !== undefined && !FINDING_SEVERITIES.includes(params.severity)) {
    throw new DomainError(`Invalid FindingSeverity: '${String(params.severity)}'`);
  }

  if (
    params.analysisSource !== undefined &&
    !FINDING_ANALYSIS_SOURCES.includes(params.analysisSource)
  ) {
    throw new DomainError(`Invalid FindingAnalysisSource: '${String(params.analysisSource)}'`);
  }

  if (params.stableKey !== undefined && !SHA256_HEX_REGEX.test(params.stableKey)) {
    throw new DomainError(`Invalid stableKey: must be a 64-character lowercase hex SHA-256 digest`);
  }

  if (params.inputDigest !== undefined && !SHA256_HEX_REGEX.test(params.inputDigest)) {
    throw new DomainError(
      `Invalid inputDigest: must be a 64-character lowercase hex SHA-256 digest`
    );
  }

  if (
    params.priorityRank !== undefined &&
    (!Number.isInteger(params.priorityRank) || params.priorityRank < 1)
  ) {
    throw new DomainError(`Invalid priorityRank: must be an integer >= 1`);
  }

  if (params.supersedesFindingId !== undefined && params.supersedesFindingId === params.id) {
    throw new DomainError(`Finding '${params.id}' cannot supersede itself`);
  }

  if (params.supersededByFindingId !== undefined && params.supersededByFindingId === params.id) {
    throw new DomainError(`Finding '${params.id}' cannot be superseded by itself`);
  }

  if (disposition === 'SUPERSEDED' && params.supersededByFindingId === undefined) {
    throw new DomainError(
      `Finding '${params.id}' with disposition 'SUPERSEDED' requires supersededByFindingId`
    );
  }

  if (disposition !== 'SUPERSEDED' && params.supersededByFindingId !== undefined) {
    throw new DomainError(
      `Finding '${params.id}' with disposition '${disposition}' cannot set supersededByFindingId`
    );
  }

  const affectedRequirementRevisions = params.affectedRequirementRevisions
    ? Object.freeze([...params.affectedRequirementRevisions])
    : Object.freeze([]);

  const evidence = Object.freeze(
    params.evidence
      ? params.evidence.map((ref) =>
          Object.freeze({
            sourceRevisionId: ref.sourceRevisionId,
            locator: ref.locator
          })
        )
      : []
  );

  const rationale =
    disposition !== 'OPEN'
      ? params.rationale!.trim()
      : params.rationale !== undefined && params.rationale.trim().length > 0
        ? params.rationale.trim()
        : undefined;

  const trimmedImpact =
    params.impact !== undefined && params.impact.trim().length > 0
      ? params.impact.trim()
      : undefined;
  if (trimmedImpact !== undefined && trimmedImpact.length > MAX_IMPACT_LENGTH) {
    throw new DomainError(
      `Finding impact exceeds maximum length of ${MAX_IMPACT_LENGTH} characters`
    );
  }

  const missingEvidence =
    params.missingEvidence !== undefined
      ? Object.freeze(
          params.missingEvidence.map((item) => item.trim()).filter((item) => item.length > 0)
        )
      : undefined;

  const scope = params.scope !== undefined ? resolveInitiativeScope(params.scope) : undefined;

  return Object.freeze({
    id: params.id,
    type: params.type,
    affectedRequirementRevisions,
    evidence,
    discoveredBy: params.discoveredBy,
    disposition,
    ...(rationale !== undefined ? { rationale } : {}),
    ...(params.actorId !== undefined ? { actorId: params.actorId } : {}),
    ...(params.baselineId !== undefined ? { baselineId: params.baselineId } : {}),
    ...(params.originatingProjectionId !== undefined
      ? { originatingProjectionId: params.originatingProjectionId }
      : {}),
    ...(scope !== undefined ? { scope } : {}),
    ...(params.severity !== undefined ? { severity: params.severity } : {}),
    ...(trimmedImpact !== undefined ? { impact: trimmedImpact } : {}),
    ...(missingEvidence !== undefined ? { missingEvidence } : {}),
    ...(params.stableKey !== undefined ? { stableKey: params.stableKey } : {}),
    ...(params.inputDigest !== undefined ? { inputDigest: params.inputDigest } : {}),
    ...(params.priorityRank !== undefined ? { priorityRank: params.priorityRank } : {}),
    ...(params.analysisSource !== undefined ? { analysisSource: params.analysisSource } : {}),
    ...(params.supersedesFindingId !== undefined
      ? { supersedesFindingId: params.supersedesFindingId }
      : {}),
    ...(params.supersededByFindingId !== undefined
      ? { supersededByFindingId: params.supersededByFindingId }
      : {})
  });
}

function preserveMetadata(finding: CandidateFinding) {
  return {
    ...(finding.actorId !== undefined ? { actorId: finding.actorId } : {}),
    ...(finding.baselineId !== undefined ? { baselineId: finding.baselineId } : {}),
    ...(finding.originatingProjectionId !== undefined
      ? { originatingProjectionId: finding.originatingProjectionId }
      : {}),
    ...(finding.scope !== undefined ? { scope: finding.scope } : {}),
    ...(finding.severity !== undefined ? { severity: finding.severity } : {}),
    ...(finding.impact !== undefined ? { impact: finding.impact } : {}),
    ...(finding.missingEvidence !== undefined ? { missingEvidence: finding.missingEvidence } : {}),
    ...(finding.stableKey !== undefined ? { stableKey: finding.stableKey } : {}),
    ...(finding.inputDigest !== undefined ? { inputDigest: finding.inputDigest } : {}),
    ...(finding.priorityRank !== undefined ? { priorityRank: finding.priorityRank } : {}),
    ...(finding.analysisSource !== undefined ? { analysisSource: finding.analysisSource } : {}),
    ...(finding.supersedesFindingId !== undefined
      ? { supersedesFindingId: finding.supersedesFindingId }
      : {})
  };
}

function transitionDisposition(
  finding: CandidateFinding,
  newDisposition: Exclude<FindingDisposition, 'OPEN' | 'SUPERSEDED'>,
  rationale: string
): CandidateFinding {
  if (finding.disposition === 'SUPERSEDED') {
    throw new DomainError(
      `Cannot transition SUPERSEDED finding '${finding.id}' to '${newDisposition}'`
    );
  }
  if (typeof rationale !== 'string' || rationale.trim().length === 0) {
    throw new FindingRationaleRequiredError(newDisposition);
  }

  return Object.freeze({
    id: finding.id,
    type: finding.type,
    affectedRequirementRevisions: finding.affectedRequirementRevisions,
    evidence: finding.evidence,
    discoveredBy: finding.discoveredBy,
    disposition: newDisposition,
    rationale: rationale.trim(),
    ...preserveMetadata(finding)
  });
}

export function resolveFinding(finding: CandidateFinding, rationale: string): CandidateFinding {
  return transitionDisposition(finding, 'RESOLVED', rationale);
}

export function dismissAsFalsePositive(
  finding: CandidateFinding,
  rationale: string
): CandidateFinding {
  return transitionDisposition(finding, 'DISMISSED_FALSE_POSITIVE', rationale);
}

export function acceptRisk(finding: CandidateFinding, rationale: string): CandidateFinding {
  return transitionDisposition(finding, 'ACCEPTED_RISK', rationale);
}

export function supersedeFinding(
  finding: CandidateFinding,
  supersededByFindingId: FindingId,
  rationale: string
): CandidateFinding {
  if (finding.disposition !== 'OPEN') {
    throw new DomainError(
      `Cannot supersede finding '${finding.id}' with disposition '${finding.disposition}'; only OPEN findings can be superseded`
    );
  }
  if (supersededByFindingId === finding.id) {
    throw new DomainError(`Finding '${finding.id}' cannot be superseded by itself`);
  }
  if (typeof rationale !== 'string' || rationale.trim().length === 0) {
    throw new FindingRationaleRequiredError('SUPERSEDED');
  }

  return Object.freeze({
    id: finding.id,
    type: finding.type,
    affectedRequirementRevisions: finding.affectedRequirementRevisions,
    evidence: finding.evidence,
    discoveredBy: finding.discoveredBy,
    disposition: 'SUPERSEDED',
    rationale: rationale.trim(),
    ...preserveMetadata(finding),
    supersededByFindingId
  });
}

export function reopenFinding(finding: CandidateFinding, rationale?: string): CandidateFinding {
  if (finding.disposition === 'SUPERSEDED') {
    throw new DomainError(
      `Cannot reopen SUPERSEDED finding '${finding.id}'; act on its successor finding instead`
    );
  }

  return Object.freeze({
    id: finding.id,
    type: finding.type,
    affectedRequirementRevisions: finding.affectedRequirementRevisions,
    evidence: finding.evidence,
    discoveredBy: finding.discoveredBy,
    disposition: 'OPEN',
    ...(rationale !== undefined && rationale.trim().length > 0
      ? { rationale: rationale.trim() }
      : {}),
    ...preserveMetadata(finding)
  });
}
