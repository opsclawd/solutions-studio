import { describe, expect, it } from 'vitest';
import {
  applyFounderDecisionToProposal,
  createActorId,
  createClarificationProposal,
  createClarificationProposalId,
  createContextManifestId,
  createDecisionBulkBatchId,
  createEvidenceLocator,
  createEvidenceReference,
  createFindingId,
  createFounderDecisionId,
  createFounderDecisionRecord,
  createInitiativeScope,
  createInstant,
  createNonDecisionRemediationPath,
  createRemediationPathId,
  createRequirementRevisionId,
  createSourceId,
  createSourceRevisionId,
  DomainError,
  evaluateDecisionQueueReadiness,
  HumanActorRequiredForApprovalError,
  isBlockingClarificationProposal,
  LEGACY_INITIATIVE_SCOPE,
  LegacyScopeAssignmentError,
  markProposalStale,
  reconcileClarificationProposals,
  supersedeProposal
} from '../../../src/index.js';

const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'd'.repeat(64);
const GROUP_A = 'b'.repeat(64);
const MANIFEST_HASH = 'c'.repeat(64);
const NOW = createInstant('2026-12-21T12:00:00Z');
const LATER = createInstant('2026-12-21T13:00:00Z');
const SCOPE = createInitiativeScope('prod-1', 'init-1');
const EV_REF = createEvidenceReference(
  createSourceRevisionId('srev-1'),
  createEvidenceLocator('#L10')
);
const FOUNDER_EV_REF = createEvidenceReference(
  createSourceRevisionId('srev-founder-1'),
  createEvidenceLocator('#L1')
);

function makeProposal(overrides: Record<string, unknown> = {}) {
  return createClarificationProposal({
    id: createClarificationProposalId('prop-1'),
    scope: SCOPE,
    contextManifestId: createContextManifestId('cm-1'),
    contextManifestHash: MANIFEST_HASH,
    inputDigest: DIGEST_A,
    groupKey: GROUP_A,
    authorityClass: 'material-product-decision',
    requiresFounderDecision: true,
    findingIds: [createFindingId('find-1')],
    affectedRequirementRevisionIds: [createRequirementRevisionId('req-rev-1')],
    affectedScopeSummary: 'Affects checkout authorization',
    question: 'Should unauthenticated users be allowed to preview cart totals?',
    whyMaterial: 'Policy and feature intent conflict on guest cart access.',
    alternatives: [
      {
        id: 'alt-1',
        label: 'Require authentication',
        description: 'Require login before cart preview.',
        tradeoffs: ['Stricter security']
      },
      {
        id: 'alt-2',
        label: 'Allow guest preview',
        description: 'Permit cart preview without login.',
        tradeoffs: ['Lower friction']
      }
    ],
    recommendedAlternativeId: 'alt-1',
    recommendationRationale: 'Matches security policy.',
    recommendationTradeoffs: ['Requires login screen before checkout.'],
    evidence: [EV_REF],
    establishedFacts: [{ statement: 'Policy requires auth on cart.', evidence: [EV_REF] }],
    explicitAssumptions: ['Assumes single-tenant storefront.'],
    isDesignRelated: false,
    designReferences: [],
    createdBy: createActorId('agent-1'),
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides
  });
}

function makeDecisionParams(overrides: Record<string, unknown> = {}) {
  return {
    id: createFounderDecisionId('dec-1'),
    decisionRevision: 1,
    proposalId: createClarificationProposalId('prop-1'),
    proposalVersionBefore: 1,
    proposalVersionAfter: 2,
    proposalInputDigest: DIGEST_A,
    scope: SCOPE,
    contextManifestId: createContextManifestId('cm-1'),
    contextManifestHash: MANIFEST_HASH,
    action: 'approve-recommended' as const,
    authorityClass: 'material-product-decision' as const,
    selectedAlternativeId: 'alt-1',
    decisionContent: 'Require authentication: Require login before cart preview.',
    rationale: 'Security policy takes precedence.',
    actorId: createActorId('founder-1'),
    actorName: 'Alice Founder',
    actorType: 'human' as const,
    decidedAt: LATER,
    findingIds: [createFindingId('find-1')],
    affectedRequirementRevisionIds: [createRequirementRevisionId('req-rev-1')],
    evidence: [EV_REF],
    designReferences: [],
    recordedAssumptions: ['Assumes single-tenant storefront.'],
    isAcceptedAssumption: true,
    ...overrides
  };
}

describe('FounderDecision domain', () => {
  it('creates an immutable FounderDecisionRecord for a valid human approval', () => {
    const record = createFounderDecisionRecord(
      makeDecisionParams({ bulkBatchId: createDecisionBulkBatchId('batch-1') })
    );
    expect(record.actorType).toBe('human');
    expect(record.decisionRevision).toBe(1);
    expect(record.proposalVersionAfter).toBe(2);
    expect(record.isAcceptedAssumption).toBe(true);
    expect(record.bulkBatchId).toBe('batch-1');
    expect(Object.isFrozen(record)).toBe(true);
  });

  it('rejects non-human actors with HumanActorRequiredForApprovalError', () => {
    expect(() => createFounderDecisionRecord(makeDecisionParams({ actorType: 'agent' }))).toThrow(
      HumanActorRequiredForApprovalError
    );
    expect(() => createFounderDecisionRecord(makeDecisionParams({ actorType: 'system' }))).toThrow(
      HumanActorRequiredForApprovalError
    );
  });

  it('rejects legacy scope', () => {
    expect(() =>
      createFounderDecisionRecord(makeDecisionParams({ scope: LEGACY_INITIATIVE_SCOPE }))
    ).toThrow(LegacyScopeAssignmentError);
  });

  it('enforces conditional invariants for action, revision, manifest, and assumptions', () => {
    // Missing selectedAlternativeId for approve-recommended
    expect(() =>
      createFounderDecisionRecord(makeDecisionParams({ selectedAlternativeId: undefined }))
    ).toThrow(DomainError);

    // reject/defer must not set selectedAlternativeId or isAcceptedAssumption=true
    expect(() =>
      createFounderDecisionRecord(
        makeDecisionParams({
          action: 'defer',
          selectedAlternativeId: 'alt-1',
          isAcceptedAssumption: false
        })
      )
    ).toThrow(DomainError);

    expect(() =>
      createFounderDecisionRecord(
        makeDecisionParams({
          action: 'reject',
          selectedAlternativeId: undefined,
          isAcceptedAssumption: true
        })
      )
    ).toThrow(DomainError);

    // Revision > 1 requires supersedesDecisionId; revision 1 forbids it
    expect(() => createFounderDecisionRecord(makeDecisionParams({ decisionRevision: 2 }))).toThrow(
      DomainError
    );
    expect(() =>
      createFounderDecisionRecord(
        makeDecisionParams({
          decisionRevision: 1,
          supersedesDecisionId: createFounderDecisionId('dec-0')
        })
      )
    ).toThrow(DomainError);

    // Context manifest ID and hash must be paired
    expect(() =>
      createFounderDecisionRecord(makeDecisionParams({ contextManifestHash: undefined }))
    ).toThrow(DomainError);

    // Accepting with recordedAssumptions requires isAcceptedAssumption=true
    expect(() =>
      createFounderDecisionRecord(makeDecisionParams({ isAcceptedAssumption: false }))
    ).toThrow(DomainError);

    // modify requires founder evidence
    expect(() =>
      createFounderDecisionRecord(
        makeDecisionParams({
          action: 'modify',
          selectedAlternativeId: undefined
        })
      )
    ).toThrow(DomainError);

    const modified = createFounderDecisionRecord(
      makeDecisionParams({
        action: 'modify',
        selectedAlternativeId: undefined,
        founderEvidenceSourceId: createSourceId('src-founder-1'),
        founderEvidenceSourceRevisionId: createSourceRevisionId('srev-founder-1'),
        founderEvidenceRef: FOUNDER_EV_REF
      })
    );
    expect(modified.founderEvidenceSourceRevisionId).toBe('srev-founder-1');
  });

  it('applies founder decisions to proposals and enforces allowed transitions', () => {
    const open = makeProposal();
    const deferred = applyFounderDecisionToProposal(open, {
      action: 'defer',
      decisionId: createFounderDecisionId('dec-1'),
      rationale: 'Need legal review first',
      actorId: createActorId('founder-1'),
      decidedAt: LATER
    });
    expect(deferred.status).toBe('DEFERRED');
    expect(deferred.version).toBe(2);
    expect(isBlockingClarificationProposal(deferred)).toBe(true);

    const rejected = applyFounderDecisionToProposal(deferred, {
      action: 'reject',
      decisionId: createFounderDecisionId('dec-2'),
      rationale: 'Neither option fits compliance',
      actorId: createActorId('founder-1'),
      decidedAt: LATER
    });
    expect(rejected.status).toBe('REJECTED');
    expect(rejected.version).toBe(3);
    expect(isBlockingClarificationProposal(rejected)).toBe(true);

    const answered = applyFounderDecisionToProposal(rejected, {
      action: 'modify',
      decisionId: createFounderDecisionId('dec-3'),
      rationale: 'Use session token with masked totals',
      modifiedDecisionContent: 'Show masked cart badge until login.',
      founderEvidenceSourceRevisionId: createSourceRevisionId('srev-founder-1'),
      actorId: createActorId('founder-1'),
      decidedAt: LATER
    });
    expect(answered.status).toBe('ANSWERED');
    expect(answered.version).toBe(4);
    expect(answered.founderEvidenceSourceRevisionId).toBe('srev-founder-1');
    expect(isBlockingClarificationProposal(answered)).toBe(false);

    // Cannot decide an already ANSWERED or STALE proposal
    expect(() =>
      applyFounderDecisionToProposal(answered, {
        action: 'approve-recommended',
        decisionId: createFounderDecisionId('dec-4'),
        rationale: 'Retry',
        actorId: createActorId('founder-1'),
        decidedAt: LATER
      })
    ).toThrow(DomainError);

    const stale = markProposalStale(deferred, 'Findings resolved', LATER);
    expect(stale.status).toBe('STALE');
    expect(isBlockingClarificationProposal(stale)).toBe(false);

    const superseded = supersedeProposal(rejected, createClarificationProposalId('prop-2'), LATER);
    expect(superseded.status).toBe('SUPERSEDED');
    expect(isBlockingClarificationProposal(superseded)).toBe(false);
  });

  it('evaluates decision queue readiness across open, deferred, rejected, stale, and answered proposals', () => {
    const open = makeProposal({ id: createClarificationProposalId('prop-open') });
    const deferred = applyFounderDecisionToProposal(
      makeProposal({ id: createClarificationProposalId('prop-def') }),
      {
        action: 'defer',
        decisionId: createFounderDecisionId('dec-1'),
        rationale: 'Wait',
        actorId: createActorId('founder-1'),
        decidedAt: LATER
      }
    );
    const rejected = applyFounderDecisionToProposal(
      makeProposal({ id: createClarificationProposalId('prop-rej') }),
      {
        action: 'reject',
        decisionId: createFounderDecisionId('dec-2'),
        rationale: 'Reject',
        actorId: createActorId('founder-1'),
        decidedAt: LATER
      }
    );
    const stale = markProposalStale(
      makeProposal({ id: createClarificationProposalId('prop-stale') }),
      'Resolved',
      LATER
    );
    const answered = applyFounderDecisionToProposal(
      makeProposal({ id: createClarificationProposalId('prop-ans') }),
      {
        action: 'approve-recommended',
        decisionId: createFounderDecisionId('dec-3'),
        rationale: 'Approved',
        actorId: createActorId('founder-1'),
        decidedAt: LATER
      }
    );
    const remediation = createNonDecisionRemediationPath({
      id: createRemediationPathId('rem-1'),
      scope: SCOPE,
      inputDigest: DIGEST_A,
      findingId: createFindingId('find-2'),
      remediationKind: 'supply-missing-evidence',
      actionRequired: 'Upload API spec',
      rationale: 'Missing spec',
      missingEvidence: ['OpenAPI'],
      createdBy: createActorId('agent-1'),
      createdAt: NOW,
      updatedAt: NOW
    });

    const summary = evaluateDecisionQueueReadiness(
      [open, deferred, rejected, stale, answered],
      [remediation]
    );
    expect(summary.openCount).toBe(1);
    expect(summary.deferredCount).toBe(1);
    expect(summary.rejectedCount).toBe(1);
    expect(summary.staleCount).toBe(1);
    expect(summary.answeredCount).toBe(1);
    expect(summary.openRemediationCount).toBe(1);
    expect(summary.blockingProposalIds).toEqual(['prop-open', 'prop-def', 'prop-rej']);
    expect(summary.isDecisionQueueClear).toBe(false);

    const clearSummary = evaluateDecisionQueueReadiness([stale, answered], []);
    expect(clearSummary.isDecisionQueueClear).toBe(true);
    expect(clearSummary.blockingProposalIds).toEqual([]);
  });

  it('reconciles DEFERRED and REJECTED proposals across regeneration', () => {
    const deferred = applyFounderDecisionToProposal(
      makeProposal({ id: createClarificationProposalId('prop-def'), groupKey: GROUP_A }),
      {
        action: 'defer',
        decisionId: createFounderDecisionId('dec-1'),
        rationale: 'Defer',
        actorId: createActorId('founder-1'),
        decidedAt: LATER
      }
    );
    const rejected = applyFounderDecisionToProposal(
      makeProposal({
        id: createClarificationProposalId('prop-rej'),
        groupKey: 'e'.repeat(64)
      }),
      {
        action: 'reject',
        decisionId: createFounderDecisionId('dec-2'),
        rationale: 'Reject',
        actorId: createActorId('founder-1'),
        decidedAt: LATER
      }
    );

    const sameDigestResult = reconcileClarificationProposals(
      [
        {
          groupKey: GROUP_A,
          groupInputDigest: DIGEST_A,
          findings: [],
          priorityRank: 1
        }
      ],
      [deferred, rejected]
    );
    expect(sameDigestResult.reusedProposals.map((r) => r.proposal.id)).toEqual(['prop-def']);
    expect(sameDigestResult.proposalsToMarkStale.map((p) => p.id)).toEqual(['prop-rej']);

    const changedDigestResult = reconcileClarificationProposals(
      [
        {
          groupKey: GROUP_A,
          groupInputDigest: DIGEST_B,
          findings: [],
          priorityRank: 1
        }
      ],
      [deferred]
    );
    expect(changedDigestResult.groupsToGenerate).toHaveLength(1);
    expect(changedDigestResult.groupsToGenerate[0].openProposalToSupersede?.id).toBe('prop-def');
  });
});
