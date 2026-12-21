import { describe, it, expect } from 'vitest';
import {
  buildCanonicalFindingStableKeyInput,
  createCandidateFinding,
  createEvidenceLocator,
  createEvidenceReference,
  createFindingId,
  createRequirementId,
  createRequirementRevisionId,
  createSourceRevisionId,
  isBlockingCandidateFinding,
  rankCandidateFindings,
  reconcileAnalyzedFindings,
  reopenFinding,
  resolveFinding,
  supersedeFinding,
  DomainError
} from '@solutions-studio/domain';

const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const KEY_1 = '1'.repeat(64);
const KEY_2 = '2'.repeat(64);

function makeRef(source = 'SRC-1-R1', loc = '1#1') {
  return createEvidenceReference(createSourceRevisionId(source), createEvidenceLocator(loc));
}

describe('CandidateFinding & FindingAnalysis domain primitives', () => {
  it('treats OPEN findings with unspecified or blocker severity as blocking, and advisory or non-OPEN as non-blocking', () => {
    const legacyOpen = createCandidateFinding({
      id: createFindingId('F-1'),
      type: 'contradiction',
      discoveredBy: 'model',
      evidence: [makeRef()]
    });
    expect(isBlockingCandidateFinding(legacyOpen)).toBe(true);

    const advisoryOpen = createCandidateFinding({
      id: createFindingId('F-2'),
      type: 'nfr-gap',
      discoveredBy: 'heuristic',
      severity: 'advisory',
      evidence: [makeRef()]
    });
    expect(isBlockingCandidateFinding(advisoryOpen)).toBe(false);

    const resolved = resolveFinding(legacyOpen, 'Resolved by founder');
    expect(isBlockingCandidateFinding(resolved)).toBe(false);

    const superseded = supersedeFinding(legacyOpen, createFindingId('F-3'), 'Superseded');
    expect(isBlockingCandidateFinding(superseded)).toBe(false);
    expect(superseded.disposition).toBe('SUPERSEDED');
    expect(superseded.supersededByFindingId).toBe('F-3');
  });

  it('enforces bidirectional SUPERSEDED invariants and forbids reopening SUPERSEDED findings', () => {
    expect(() =>
      createCandidateFinding({
        id: createFindingId('F-1'),
        type: 'contradiction',
        discoveredBy: 'heuristic',
        disposition: 'SUPERSEDED',
        rationale: 'Missing successor'
      })
    ).toThrow(DomainError);

    expect(() =>
      createCandidateFinding({
        id: createFindingId('F-1'),
        type: 'contradiction',
        discoveredBy: 'heuristic',
        disposition: 'OPEN',
        supersededByFindingId: createFindingId('F-2')
      })
    ).toThrow(DomainError);

    const open = createCandidateFinding({
      id: createFindingId('F-1'),
      type: 'contradiction',
      discoveredBy: 'heuristic'
    });
    const superseded = supersedeFinding(open, createFindingId('F-2'), 'Updated');
    expect(() => reopenFinding(superseded, 'Try reopen')).toThrow(DomainError);
  });

  it('builds canonical stableKey input independent of revision IDs and ranks blockers before advisory', () => {
    const input1 = buildCanonicalFindingStableKeyInput({
      type: 'design-conflict',
      affectedRequirementIds: [createRequirementId('REQ-2'), createRequirementId('REQ-1')],
      evidence: [makeRef('SRC-B', 'loc-2'), makeRef('SRC-A', 'loc-1')],
      subjectKey: 'Design-Policy'
    });
    const input2 = buildCanonicalFindingStableKeyInput({
      type: 'design-conflict',
      affectedRequirementIds: [createRequirementId('REQ-1'), createRequirementId('REQ-2')],
      evidence: [makeRef('SRC-A', 'loc-1'), makeRef('SRC-B', 'loc-2')],
      subjectKey: 'design-policy'
    });
    expect(input1).toBe(input2);

    const advisory = createCandidateFinding({
      id: createFindingId('F-ADV'),
      type: 'nfr-gap',
      discoveredBy: 'heuristic',
      analysisSource: 'deterministic',
      severity: 'advisory',
      stableKey: KEY_1
    });
    const blocker = createCandidateFinding({
      id: createFindingId('F-BLK'),
      type: 'design-conflict',
      discoveredBy: 'heuristic',
      analysisSource: 'deterministic',
      severity: 'blocker',
      stableKey: KEY_2
    });

    const ranked = rankCandidateFindings([advisory, blocker]);
    expect(ranked[0].id).toBe('F-BLK');
    expect(ranked[0].priorityRank).toBe(1);
    expect(ranked[1].id).toBe('F-ADV');
    expect(ranked[1].priorityRank).toBe(2);
  });

  it('reconciles findings: deduplicates within run, reuses unchanged OPEN, supersedes changed OPEN, and respects resolved decisions unless inputs change', () => {
    const reqRev = createRequirementRevisionId('REQ-1-R1');
    const c1 = createCandidateFinding({
      id: createFindingId('F-NEW-1'),
      type: 'missing-authorization',
      severity: 'advisory',
      affectedRequirementRevisions: [reqRev],
      evidence: [makeRef('SRC-1', '1#1')],
      discoveredBy: 'model',
      analysisSource: 'independent-model',
      stableKey: KEY_1,
      inputDigest: DIGEST_A,
      rationale: 'Model rationale'
    });
    const c2 = createCandidateFinding({
      id: createFindingId('F-NEW-2'),
      type: 'missing-authorization',
      severity: 'blocker',
      affectedRequirementRevisions: [reqRev],
      evidence: [makeRef('SRC-1', '1#1')],
      discoveredBy: 'heuristic',
      analysisSource: 'deterministic',
      stableKey: KEY_1,
      inputDigest: DIGEST_A,
      rationale: 'Deterministic rationale'
    });

    // Within-run merge: blocker + deterministic provenance win
    const firstPlan = reconcileAnalyzedFindings({
      candidates: [c1, c2],
      existingFindings: [],
      currentInputDigest: DIGEST_A
    });
    expect(firstPlan.toCreate).toHaveLength(1);
    expect(firstPlan.toCreate[0].severity).toBe('blocker');
    expect(firstPlan.toCreate[0].analysisSource).toBe('deterministic');

    const persistedOpen = firstPlan.toCreate[0];

    // Re-run with unchanged inputs -> reuse
    const reusePlan = reconcileAnalyzedFindings({
      candidates: [
        createCandidateFinding({
          ...c2,
          id: createFindingId('F-RETRY')
        })
      ],
      existingFindings: [persistedOpen],
      currentInputDigest: DIGEST_A
    });
    expect(reusePlan.reusedIds).toEqual([persistedOpen.id]);
    expect(reusePlan.toCreate).toHaveLength(0);
    expect(reusePlan.toSupersede).toHaveLength(0);

    // Re-run with changed inputDigest -> supersede OPEN
    const supersedePlan = reconcileAnalyzedFindings({
      candidates: [
        createCandidateFinding({
          ...c2,
          id: createFindingId('F-NEXT'),
          inputDigest: DIGEST_B
        })
      ],
      existingFindings: [persistedOpen],
      currentInputDigest: DIGEST_B
    });
    expect(supersedePlan.toCreate).toHaveLength(1);
    expect(supersedePlan.toCreate[0].supersedesFindingId).toBe(persistedOpen.id);
    expect(supersedePlan.toSupersede).toHaveLength(1);
    expect(supersedePlan.toSupersede[0].superseded.disposition).toBe('SUPERSEDED');

    // Resolved finding with unchanged inputDigest -> respected
    const resolved = resolveFinding(persistedOpen, 'Founder resolved');
    const respectedPlan = reconcileAnalyzedFindings({
      candidates: [
        createCandidateFinding({
          ...c2,
          id: createFindingId('F-AFTER-RESOLVE'),
          inputDigest: DIGEST_A
        })
      ],
      existingFindings: [resolved],
      currentInputDigest: DIGEST_A
    });
    expect(respectedPlan.respectedResolvedIds).toEqual([resolved.id]);
    expect(respectedPlan.toCreate).toHaveLength(0);

    // Resolved finding with changed inputDigest -> preserve resolved & emit new OPEN successor
    const changedAfterResolvePlan = reconcileAnalyzedFindings({
      candidates: [
        createCandidateFinding({
          ...c2,
          id: createFindingId('F-AFTER-CHANGE'),
          inputDigest: DIGEST_B
        })
      ],
      existingFindings: [resolved],
      currentInputDigest: DIGEST_B
    });
    expect(changedAfterResolvePlan.toCreate).toHaveLength(1);
    expect(changedAfterResolvePlan.toCreate[0].supersedesFindingId).toBe(resolved.id);
    expect(changedAfterResolvePlan.toSupersede).toHaveLength(0);
  });
});
