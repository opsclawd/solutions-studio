import type { FindingId, RequirementId, RequirementRevisionId } from './ids.js';
import type { EvidenceReference } from './EvidenceReference.js';
import {
  createCandidateFinding,
  supersedeFinding,
  type CandidateFinding,
  type FindingSeverity,
  type FindingType
} from './CandidateFinding.js';

export interface CanonicalFindingStableKeyParams {
  readonly type: FindingType;
  readonly affectedRequirementIds?: readonly RequirementId[];
  readonly evidence?: readonly EvidenceReference[];
  readonly subjectKey?: string;
}

export function buildCanonicalFindingStableKeyInput(
  params: CanonicalFindingStableKeyParams
): string {
  const sortedRequirementIds = Array.from(
    new Set((params.affectedRequirementIds ?? []).map((id) => String(id).trim()).filter(Boolean))
  ).sort();

  const sortedEvidenceAnchors = Array.from(
    new Set(
      (params.evidence ?? []).map(
        (ref) => `${String(ref.sourceRevisionId).trim()}|${String(ref.locator).trim()}`
      )
    )
  ).sort();

  const subjectKey =
    params.subjectKey !== undefined && params.subjectKey.trim().length > 0
      ? params.subjectKey.trim().toLowerCase()
      : undefined;

  return JSON.stringify({
    type: params.type,
    affectedRequirementIds: sortedRequirementIds,
    evidenceAnchors: sortedEvidenceAnchors,
    ...(subjectKey !== undefined ? { subjectKey } : {})
  });
}

const FINDING_TYPE_RISK_TIER: Record<FindingType, number> = {
  'design-conflict': 1,
  contradiction: 1,
  'missing-authorization': 1,
  'design-interaction-ambiguity': 1,
  'missing-failure-recovery': 2,
  'incomplete-state-machine': 2,
  'capability-overlap': 2,
  'data-boundary-ambiguity': 3,
  'integration-gap': 3,
  'nfr-gap': 3,
  'temporal-ambiguity': 3,
  'undefined-cardinality': 3,
  'unsupported-assumption': 4,
  'subjective-normative-language': 4
};

function severityRank(severity: FindingSeverity | undefined): number {
  return (severity ?? 'blocker') === 'blocker' ? 0 : 1;
}

function provenanceRank(finding: CandidateFinding): number {
  return finding.analysisSource === 'deterministic' ? 0 : 1;
}

export function compareCandidateFindingsForPriority(
  a: CandidateFinding,
  b: CandidateFinding
): number {
  const sevDiff = severityRank(a.severity) - severityRank(b.severity);
  if (sevDiff !== 0) {
    return sevDiff;
  }

  const tierDiff = FINDING_TYPE_RISK_TIER[a.type] - FINDING_TYPE_RISK_TIER[b.type];
  if (tierDiff !== 0) {
    return tierDiff;
  }

  const provDiff = provenanceRank(a) - provenanceRank(b);
  if (provDiff !== 0) {
    return provDiff;
  }

  const reqCountDiff =
    b.affectedRequirementRevisions.length - a.affectedRequirementRevisions.length;
  if (reqCountDiff !== 0) {
    return reqCountDiff;
  }

  const keyA = a.stableKey ?? a.id;
  const keyB = b.stableKey ?? b.id;
  return keyA < keyB ? -1 : keyA > keyB ? 1 : 0;
}

export function rankCandidateFindings(
  findings: readonly CandidateFinding[]
): readonly CandidateFinding[] {
  const sorted = [...findings].sort(compareCandidateFindingsForPriority);
  return Object.freeze(
    sorted.map((finding, index) =>
      createCandidateFinding({
        ...finding,
        priorityRank: index + 1
      })
    )
  );
}

function deduplicateEvidence(refs: readonly EvidenceReference[]): readonly EvidenceReference[] {
  const seen = new Set<string>();
  const result: EvidenceReference[] = [];
  for (const ref of refs) {
    const key = `${ref.sourceRevisionId}|${ref.locator}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(ref);
    }
  }
  return result;
}

function deduplicateStrings(values: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (trimmed.length > 0 && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

function mergeCandidatePair(
  current: CandidateFinding,
  incoming: CandidateFinding
): CandidateFinding {
  const strongerSeverity: FindingSeverity =
    (current.severity ?? 'blocker') === 'blocker' || (incoming.severity ?? 'blocker') === 'blocker'
      ? 'blocker'
      : 'advisory';

  const preferIncomingProvenance =
    incoming.analysisSource === 'deterministic' && current.analysisSource !== 'deterministic';

  const mergedRevisions = Array.from(
    new Set<RequirementRevisionId>([
      ...current.affectedRequirementRevisions,
      ...incoming.affectedRequirementRevisions
    ])
  );
  const mergedEvidence = deduplicateEvidence([...current.evidence, ...incoming.evidence]);
  const mergedMissingEvidence = deduplicateStrings([
    ...(current.missingEvidence ?? []),
    ...(incoming.missingEvidence ?? [])
  ]);

  const rationale = preferIncomingProvenance
    ? (incoming.rationale ?? current.rationale)
    : (current.rationale ?? incoming.rationale);

  const impact =
    (incoming.impact?.length ?? 0) > (current.impact?.length ?? 0)
      ? incoming.impact
      : (current.impact ?? incoming.impact);

  return createCandidateFinding({
    ...(preferIncomingProvenance ? incoming : current),
    id: current.id,
    severity: strongerSeverity,
    affectedRequirementRevisions: mergedRevisions,
    evidence: mergedEvidence,
    ...(mergedMissingEvidence.length > 0 ? { missingEvidence: mergedMissingEvidence } : {}),
    ...(rationale !== undefined ? { rationale } : {}),
    ...(impact !== undefined ? { impact } : {})
  });
}

function sameStringSet(a: readonly string[], b: readonly string[]): boolean {
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size !== setB.size) {
    return false;
  }
  for (const item of setA) {
    if (!setB.has(item)) {
      return false;
    }
  }
  return true;
}

function sameEvidenceSet(
  a: readonly EvidenceReference[],
  b: readonly EvidenceReference[]
): boolean {
  return sameStringSet(
    a.map((ref) => `${ref.sourceRevisionId}|${ref.locator}`),
    b.map((ref) => `${ref.sourceRevisionId}|${ref.locator}`)
  );
}

function isMateriallyUnchanged(
  existing: CandidateFinding,
  candidate: CandidateFinding,
  currentInputDigest: string
): boolean {
  return (
    existing.type === candidate.type &&
    (existing.severity ?? 'blocker') === (candidate.severity ?? 'blocker') &&
    existing.inputDigest === currentInputDigest &&
    existing.stableKey !== undefined &&
    existing.stableKey === candidate.stableKey &&
    sameStringSet(existing.affectedRequirementRevisions, candidate.affectedRequirementRevisions) &&
    sameEvidenceSet(existing.evidence, candidate.evidence) &&
    sameStringSet(existing.missingEvidence ?? [], candidate.missingEvidence ?? []) &&
    (existing.impact ?? '') === (candidate.impact ?? '')
  );
}

export interface SupersedePlanItem {
  readonly existing: CandidateFinding;
  readonly superseded: CandidateFinding;
  readonly successorId: FindingId;
}

export interface ReconcileAnalyzedFindingsParams {
  readonly candidates: readonly CandidateFinding[];
  readonly existingFindings: readonly CandidateFinding[];
  readonly currentInputDigest: string;
  readonly fallbackStableKeyForExisting?: (finding: CandidateFinding) => string;
}

export interface ReconcileAnalyzedFindingsResult {
  readonly toCreate: readonly CandidateFinding[];
  readonly toSupersede: readonly SupersedePlanItem[];
  readonly reusedIds: readonly FindingId[];
  readonly respectedResolvedIds: readonly FindingId[];
}

export function reconcileAnalyzedFindings(
  params: ReconcileAnalyzedFindingsParams
): ReconcileAnalyzedFindingsResult {
  // 1. Within-run deduplication by stableKey (falling back to finding id if absent)
  const dedupedByKey = new Map<string, CandidateFinding>();
  for (const candidate of params.candidates) {
    const key = candidate.stableKey ?? candidate.id;
    const existingCandidate = dedupedByKey.get(key);
    if (existingCandidate) {
      dedupedByKey.set(key, mergeCandidatePair(existingCandidate, candidate));
    } else {
      dedupedByKey.set(key, candidate);
    }
  }

  // 2. Index active (non-SUPERSEDED) existing findings by effective stableKey
  const existingByKey = new Map<string, CandidateFinding>();
  for (const existing of params.existingFindings) {
    if (existing.disposition === 'SUPERSEDED') {
      continue;
    }
    const key =
      existing.stableKey ?? params.fallbackStableKeyForExisting?.(existing) ?? existing.id;
    const prev = existingByKey.get(key);
    if (!prev) {
      existingByKey.set(key, existing);
    } else if (prev.disposition === 'OPEN' && existing.disposition !== 'OPEN') {
      existingByKey.set(key, existing);
    }
  }

  const toCreate: CandidateFinding[] = [];
  const toSupersede: SupersedePlanItem[] = [];
  const reusedIds: FindingId[] = [];
  const respectedResolvedIds: FindingId[] = [];

  for (const [key, candidate] of dedupedByKey.entries()) {
    const existing = existingByKey.get(key);
    if (!existing) {
      toCreate.push(candidate);
      continue;
    }

    if (
      existing.disposition === 'RESOLVED' ||
      existing.disposition === 'DISMISSED_FALSE_POSITIVE' ||
      existing.disposition === 'ACCEPTED_RISK'
    ) {
      if (existing.inputDigest === params.currentInputDigest) {
        respectedResolvedIds.push(existing.id);
        continue;
      }

      const updatedRationale = candidate.rationale
        ? `${candidate.rationale} (Re-opened as new finding after analysis inputs changed since prior ${existing.disposition} decision on ${existing.id}.)`
        : `Analysis inputs changed since prior ${existing.disposition} decision on ${existing.id}.`;

      toCreate.push(
        createCandidateFinding({
          ...candidate,
          inputDigest: params.currentInputDigest,
          supersedesFindingId: existing.id,
          rationale: updatedRationale
        })
      );
      continue;
    }

    // Existing is OPEN
    if (isMateriallyUnchanged(existing, candidate, params.currentInputDigest)) {
      reusedIds.push(existing.id);
      continue;
    }

    const successor = createCandidateFinding({
      ...candidate,
      inputDigest: params.currentInputDigest,
      supersedesFindingId: existing.id
    });
    const superseded = supersedeFinding(
      existing,
      successor.id,
      `Superseded by updated cross-source analysis finding '${successor.id}'`
    );

    toCreate.push(successor);
    toSupersede.push({
      existing,
      superseded,
      successorId: successor.id
    });
  }

  return {
    toCreate: Object.freeze(toCreate),
    toSupersede: Object.freeze(toSupersede),
    reusedIds: Object.freeze(reusedIds),
    respectedResolvedIds: Object.freeze(respectedResolvedIds)
  };
}
