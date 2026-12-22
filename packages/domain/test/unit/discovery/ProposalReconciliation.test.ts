import { describe, expect, it } from 'vitest';
import {
  createActorId,
  createCandidateFinding,
  createClarificationProposal,
  createClarificationProposalId,
  createEvidenceLocator,
  createEvidenceReference,
  createFindingId,
  createInitiativeScope,
  createInstant,
  createNonDecisionRemediationPath,
  createRemediationPathId,
  createRequirementId,
  createRequirementRevisionId,
  createSourceRevisionId,
  detectDuplicateOrConflictingProposals,
  groupBlockingFindingsForProposals,
  reconcileClarificationProposals,
  reconcileNonDecisionRemediationPaths
} from '../../../src/index.js';

const SK_1 = '1'.repeat(64);
const SK_2 = '2'.repeat(64);
const SK_3 = '3'.repeat(64);
const SK_PA = 'a'.repeat(64);
const SK_PB = 'b'.repeat(64);
const SK_OBS = 'c'.repeat(64);

const SCOPE = createInitiativeScope('prod-1', 'init-1');
const NOW = createInstant('2026-12-21T12:00:00Z');
const EV_1 = createEvidenceReference(
  createSourceRevisionId('srev-1'),
  createEvidenceLocator('#L10')
);
const EV_2 = createEvidenceReference(
  createSourceRevisionId('srev-2'),
  createEvidenceLocator('#L20')
);

describe('ProposalReconciliation', () => {
  it('groups findings sharing a requirement or evidence anchor into one group', () => {
    const reqRev1 = createRequirementRevisionId('rrev-1');
    const reqRev2 = createRequirementRevisionId('rrev-2');
    const reqId1 = createRequirementId('REQ-1');
    const reqId2 = createRequirementId('REQ-2');

    const f1 = createCandidateFinding({
      id: createFindingId('f-1'),
      type: 'contradiction',
      affectedRequirementRevisions: [reqRev1],
      evidence: [EV_1],
      discoveredBy: 'heuristic',
      stableKey: SK_1
    });
    const f2 = createCandidateFinding({
      id: createFindingId('f-2'),
      type: 'missing-authorization',
      affectedRequirementRevisions: [reqRev1],
      evidence: [EV_1],
      discoveredBy: 'heuristic',
      stableKey: SK_2
    });
    const f3 = createCandidateFinding({
      id: createFindingId('f-3'),
      type: 'nfr-gap',
      affectedRequirementRevisions: [reqRev2],
      evidence: [EV_2],
      discoveredBy: 'heuristic',
      stableKey: SK_3
    });

    const groups = groupBlockingFindingsForProposals([f1, f2, f3], {
      requirementIdByRevisionId: new Map([
        [reqRev1, reqId1],
        [reqRev2, reqId2]
      ])
    });

    expect(groups).toHaveLength(2);
    expect(groups[0].findings.map((f) => f.id).sort()).toEqual(['f-1', 'f-2']);
    expect(groups[1].findings.map((f) => f.id)).toEqual(['f-3']);
  });

  it('reuses unchanged OPEN proposal even when FindingId rotates, and skips unchanged ANSWERED proposal', () => {
    const groupKeyA = 'a'.repeat(64);
    const groupKeyB = 'b'.repeat(64);
    const digestA = '1'.repeat(64);
    const digestB = '2'.repeat(64);
    const digestBNew = '3'.repeat(64);

    const baseProposal = (
      id: string,
      groupKey: string,
      inputDigest: string,
      status: 'OPEN' | 'ANSWERED'
    ) =>
      createClarificationProposal({
        id: createClarificationProposalId(id),
        scope: SCOPE,
        inputDigest,
        groupKey,
        status,
        authorityClass: 'material-product-decision',
        requiresFounderDecision: true,
        findingIds: [createFindingId(`old-${id}`)],
        findingStableKeys: [id === 'pA' ? SK_PA : SK_PB],
        affectedRequirementRevisionIds: [],
        affectedScopeSummary: 'Scope',
        question: 'Question?',
        whyMaterial: 'Material',
        alternatives: [
          { id: 'a1', label: 'A1', description: 'D1', tradeoffs: ['T1'] },
          { id: 'a2', label: 'A2', description: 'D2', tradeoffs: ['T2'] }
        ],
        recommendedAlternativeId: 'a1',
        recommendationRationale: 'Because',
        recommendationTradeoffs: ['Tradeoff'],
        evidence: [EV_1],
        establishedFacts: [{ statement: 'Fact', evidence: [EV_1] }],
        explicitAssumptions: [],
        isDesignRelated: false,
        designReferences: [],
        ...(status === 'ANSWERED'
          ? {
              selectedAlternativeId: 'a1',
              decisionRationale: 'Approved',
              answeredBy: createActorId('founder-1'),
              answeredAt: NOW
            }
          : {}),
        createdBy: createActorId('agent-1'),
        createdAt: NOW,
        updatedAt: NOW
      });

    const openA = baseProposal('pA', groupKeyA, digestA, 'OPEN');
    const answeredB = baseProposal('pB', groupKeyB, digestB, 'ANSWERED');

    const rotatedFindingA = createCandidateFinding({
      id: createFindingId('rotated-fA'),
      type: 'contradiction',
      evidence: [EV_1],
      discoveredBy: 'heuristic',
      stableKey: SK_PA
    });
    const findingB = createCandidateFinding({
      id: createFindingId('fB'),
      type: 'nfr-gap',
      evidence: [EV_2],
      discoveredBy: 'heuristic',
      stableKey: SK_PB
    });

    // Case 1: Group A rotated FindingId, Group B unchanged ANSWERED
    const res1 = reconcileClarificationProposals(
      [
        {
          groupKey: groupKeyA,
          groupInputDigest: digestA,
          findings: [rotatedFindingA],
          priorityRank: 1
        },
        { groupKey: groupKeyB, groupInputDigest: digestB, findings: [findingB], priorityRank: 2 }
      ],
      [openA, answeredB]
    );
    expect(res1.reusedProposals).toHaveLength(1);
    expect(res1.reusedProposals[0].findingIdsRotated).toBe(true);
    expect(res1.skippedAnsweredProposals).toHaveLength(1);
    expect(res1.groupsToGenerate).toHaveLength(0);

    // Case 2: Group B evidence changed -> generates new proposal superseding answeredB
    const res2 = reconcileClarificationProposals(
      [
        {
          groupKey: groupKeyA,
          groupInputDigest: digestA,
          findings: [rotatedFindingA],
          priorityRank: 1
        },
        { groupKey: groupKeyB, groupInputDigest: digestBNew, findings: [findingB], priorityRank: 2 }
      ],
      [openA, answeredB]
    );
    expect(res2.groupsToGenerate).toHaveLength(1);
    expect(res2.groupsToGenerate[0].supersedesProposalId).toBe(answeredB.id);
  });

  it('detects duplicate groupKeys and conflicting finding assignments', () => {
    const makeProp = (id: string, groupKey: string, findingId: string) =>
      createClarificationProposal({
        id: createClarificationProposalId(id),
        scope: SCOPE,
        inputDigest: '1'.repeat(64),
        groupKey,
        authorityClass: 'material-product-decision',
        requiresFounderDecision: true,
        findingIds: [createFindingId(findingId)],
        affectedRequirementRevisionIds: [],
        affectedScopeSummary: 'Scope',
        question: 'Q?',
        whyMaterial: 'Why',
        alternatives: [
          { id: 'a1', label: 'A1', description: 'D1', tradeoffs: ['T1'] },
          { id: 'a2', label: 'A2', description: 'D2', tradeoffs: ['T2'] }
        ],
        recommendedAlternativeId: 'a1',
        recommendationRationale: 'R',
        recommendationTradeoffs: ['T'],
        evidence: [EV_1],
        establishedFacts: [{ statement: 'Fact', evidence: [EV_1] }],
        explicitAssumptions: [],
        isDesignRelated: false,
        designReferences: [],
        createdBy: createActorId('agent-1'),
        createdAt: NOW,
        updatedAt: NOW
      });

    const report = detectDuplicateOrConflictingProposals([
      makeProp('p1', 'a'.repeat(64), 'f-shared'),
      makeProp('p2', 'a'.repeat(64), 'f-shared')
    ]);
    expect(report.duplicateGroupKeys).toEqual(['a'.repeat(64)]);
    expect(report.conflictingFindingIds).toEqual(['f-shared']);
  });

  it('reconciles NonDecisionRemediationPaths (reuse, supersede, resolve)', () => {
    const f1 = createCandidateFinding({
      id: createFindingId('f-1-new'),
      type: 'integration-gap',
      evidence: [],
      missingEvidence: ['API spec'],
      discoveredBy: 'heuristic',
      stableKey: SK_1
    });
    const existing1 = createNonDecisionRemediationPath({
      id: createRemediationPathId('rem-1'),
      scope: SCOPE,
      inputDigest: '1'.repeat(64),
      findingId: createFindingId('f-1-old'),
      findingStableKey: SK_1,
      remediationKind: 'supply-missing-evidence',
      actionRequired: 'Upload API spec',
      rationale: 'Missing',
      missingEvidence: ['API spec'],
      createdBy: createActorId('agent-1'),
      createdAt: NOW,
      updatedAt: NOW
    });
    const existingObsolete = createNonDecisionRemediationPath({
      id: createRemediationPathId('rem-obs'),
      scope: SCOPE,
      inputDigest: '2'.repeat(64),
      findingId: createFindingId('f-obs'),
      findingStableKey: SK_OBS,
      remediationKind: 'supply-missing-evidence',
      actionRequired: 'Old',
      rationale: 'Old',
      missingEvidence: ['Old'],
      createdBy: createActorId('agent-1'),
      createdAt: NOW,
      updatedAt: NOW
    });

    const res = reconcileNonDecisionRemediationPaths(
      [
        {
          finding: f1,
          inputDigest: '1'.repeat(64),
          remediationKind: 'supply-missing-evidence',
          actionRequired: 'Upload API spec',
          rationale: 'Missing',
          missingEvidence: ['API spec'],
          evidence: [],
          designReferences: []
        }
      ],
      [existing1, existingObsolete]
    );

    expect(res.reusedPaths).toHaveLength(1);
    expect(res.reusedPaths[0].findingIdRotated).toBe(true);
    expect(res.pathsToCreate).toHaveLength(0);
    expect(res.pathsToResolve.map((p) => p.id)).toEqual(['rem-obs']);
  });
});
