import { createHash } from 'node:crypto';
import type {
  CandidateFinding,
  ConfirmedDesignObservation,
  DesignArtifactRevisionId,
  PolicyConstraintRevision,
  RequirementRevision
} from '@solutions-studio/domain';

function sha256Hex(payload: string): string {
  return createHash('sha256').update(payload, 'utf8').digest('hex');
}

export function computeProposalGroupKey(canonicalGroupKeyInput: string): string {
  return sha256Hex(canonicalGroupKeyInput);
}

/**
 * Computes a deterministic group-local semantic input digest for a proposal group.
 * Explicitly excludes `finding.id`, global `CandidateFinding.inputDigest`, and
 * global `contextManifestHash` so unrelated changes in other groups do not
 * invalidate unchanged proposals.
 */
export function computeProposalGroupInputDigest(params: {
  readonly findings: readonly CandidateFinding[];
  readonly affectedRequirements: readonly RequirementRevision[];
  readonly activePolicyConstraints: readonly PolicyConstraintRevision[];
  readonly referencedDesignRevisionIds: readonly DesignArtifactRevisionId[];
  readonly confirmedDesignObservations: readonly ConfirmedDesignObservation[];
}): string {
  const findingInputs = [...params.findings]
    .map((f) => ({
      stableKey: f.stableKey ?? '',
      type: f.type,
      severity: f.severity ?? 'blocker',
      impact: f.impact ?? '',
      missingEvidence: [...(f.missingEvidence ?? [])].sort(),
      evidenceAnchors: [...f.evidence].map((e) => `${e.sourceRevisionId}|${e.locator}`).sort()
    }))
    .sort((a, b) => (a.stableKey < b.stableKey ? -1 : a.stableKey > b.stableKey ? 1 : 0));

  const requirementInputs = [...params.affectedRequirements]
    .map((r) => ({
      id: r.id,
      requirementId: r.requirementId,
      statement: r.statement,
      reviewState: r.reviewState,
      resolutionState: r.resolutionState ?? null
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const policyInputs = [...params.activePolicyConstraints]
    .map((p) => ({
      id: p.id,
      statement: p.statement,
      state: p.state
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const designRevisionIds = Array.from(new Set(params.referencedDesignRevisionIds)).sort();

  const observations = [...params.confirmedDesignObservations]
    .map((o) => ({
      observationId: o.observationId,
      designArtifactId: o.designArtifactId,
      designRevisionId: o.designRevisionId,
      screenId: o.screenId,
      regionRef: o.regionRef ?? null,
      observedElement: o.observedElement,
      behavioralNote: o.behavioralNote ?? null
    }))
    .sort((a, b) =>
      a.observationId < b.observationId ? -1 : a.observationId > b.observationId ? 1 : 0
    );

  return sha256Hex(
    JSON.stringify({
      findingInputs,
      requirementInputs,
      policyInputs,
      designRevisionIds,
      observations
    })
  );
}

/**
 * Computes a deterministic finding-local semantic input digest for a
 * NonDecisionRemediationPath, excluding `finding.id` and global digests.
 */
export function computeRemediationPathInputDigest(params: {
  readonly finding: CandidateFinding;
  readonly referencedDesignRevisionIds: readonly DesignArtifactRevisionId[];
}): string {
  const f = params.finding;
  return sha256Hex(
    JSON.stringify({
      stableKey: f.stableKey ?? '',
      type: f.type,
      severity: f.severity ?? 'blocker',
      impact: f.impact ?? '',
      missingEvidence: [...(f.missingEvidence ?? [])].sort(),
      evidenceAnchors: [...f.evidence].map((e) => `${e.sourceRevisionId}|${e.locator}`).sort(),
      designRevisionIds: Array.from(new Set(params.referencedDesignRevisionIds)).sort()
    })
  );
}
