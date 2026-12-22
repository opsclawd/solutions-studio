import { describe, expect, it } from 'vitest';
import {
  applyFounderDecisionToProposal,
  createActorId,
  createBacklogExportMapping,
  createBacklogExportMappingId,
  createClarificationProposal,
  createClarificationProposalId,
  createContextManifestId,
  createDesignArtifactId,
  createDesignArtifactRevisionId,
  createDiscoverySessionId,
  createEvidenceLocator,
  createEvidenceReference,
  createFindingId,
  createFounderDecisionId,
  createFounderDecisionRecord,
  createInitiativeScope,
  createInstant,
  createProductId,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  createSourceId,
  createSourceRevisionId,
  createStoryId,
  detectConflictingFounderDecisions,
  DomainError,
  evaluateInitiativeStaleArtifacts,
  reverseClarificationProposalDecision,
  type DesignArtifact,
  type DesignArtifactRevision
} from '../../../src/index.js';

const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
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

function makeProposal(id = 'cprop-1') {
  return createClarificationProposal({
    id: createClarificationProposalId(id),
    version: 1,
    scope: SCOPE,
    sessionId: createDiscoverySessionId('dsess-1'),
    inputDigest: DIGEST_A,
    groupKey: DIGEST_B,
    status: 'OPEN',
    authorityClass: 'material-product-decision',
    requiresFounderDecision: true,
    findingIds: [createFindingId('find-1')],
    affectedRequirementRevisionIds: [createRequirementRevisionId('REQ-1-R1')],
    affectedScopeSummary: 'Checkout flow',
    question: 'Should guest checkout be supported?',
    whyMaterial: 'Changes auth and order flow',
    alternatives: [
      {
        id: 'alt-1',
        label: 'Yes',
        description: 'Support guest checkout',
        tradeoffs: ['More surface']
      },
      { id: 'alt-2', label: 'No', description: 'Require account', tradeoffs: ['Higher friction'] }
    ],
    recommendedAlternativeId: 'alt-1',
    recommendationRationale: 'Reduces friction',
    recommendationTradeoffs: ['More surface'],
    evidence: [EV_REF],
    establishedFacts: [{ statement: 'Checkout requires decision', evidence: [EV_REF] }],
    explicitAssumptions: [],
    isDesignRelated: false,
    designReferences: [],
    createdBy: createActorId('system'),
    createdAt: NOW,
    updatedAt: NOW
  });
}

describe('Iterative Reconciliation & Baseline Successor Domain Invariants', () => {
  it('enforces RequirementsBaseline successor lineage and paired manifest invariants', () => {
    const rev = createRequirementRevision({
      id: createRequirementRevisionId('REQ-1-R1'),
      requirementId: createRequirementId('REQ-1'),
      revision: 1,
      statement: 'Support guest checkout.',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence: [EV_REF],
      scope: SCOPE
    });

    expect(() =>
      createRequirementsBaseline({
        id: createRequirementsBaselineId('BASE-1'),
        requirements: [rev],
        createdBy: createReviewerId('founder-1'),
        scope: SCOPE,
        supersedesBaselineId: createRequirementsBaselineId('BASE-1'),
        supersessionRationale: 'Self'
      })
    ).toThrow(DomainError);

    expect(() =>
      createRequirementsBaseline({
        id: createRequirementsBaselineId('BASE-2'),
        requirements: [rev],
        createdBy: createReviewerId('founder-1'),
        scope: SCOPE,
        supersedesBaselineId: createRequirementsBaselineId('BASE-1')
      })
    ).toThrow(DomainError);

    expect(() =>
      createRequirementsBaseline({
        id: createRequirementsBaselineId('BASE-2'),
        requirements: [rev],
        createdBy: createReviewerId('founder-1'),
        scope: SCOPE,
        contextManifestId: createContextManifestId('cm-1')
      })
    ).toThrow(DomainError);

    const valid = createRequirementsBaseline({
      id: createRequirementsBaselineId('BASE-2'),
      requirements: [rev],
      createdBy: createReviewerId('founder-1'),
      scope: SCOPE,
      supersedesBaselineId: createRequirementsBaselineId('BASE-1'),
      supersessionRationale: 'Reconciled after founder decision reversal',
      contextManifestId: createContextManifestId('cm-1'),
      contextManifestHash: MANIFEST_HASH,
      sessionId: createDiscoverySessionId('dsess-1')
    });

    expect(valid.supersedesBaselineId).toBe('BASE-1');
    expect(valid.contextManifestId).toBe('cm-1');
  });

  it('preserves founderEvidenceSourceRevisionId on approve-recommended and enforces all-or-nothing tuple', () => {
    const proposal = makeProposal();
    const answered = applyFounderDecisionToProposal(proposal, {
      action: 'approve-recommended',
      decisionId: createFounderDecisionId('fdec-1'),
      rationale: 'Approved recommended option',
      actorId: createActorId('founder-1'),
      decidedAt: NOW,
      selectedAlternativeId: 'alt-1',
      founderEvidenceSourceRevisionId: createSourceRevisionId('srev-founder-1')
    });

    expect(answered.status).toBe('ANSWERED');
    expect(answered.founderEvidenceSourceRevisionId).toBe('srev-founder-1');

    expect(() =>
      createFounderDecisionRecord({
        id: createFounderDecisionId('fdec-1'),
        decisionRevision: 1,
        proposalId: proposal.id,
        proposalVersionBefore: 1,
        proposalVersionAfter: 2,
        proposalInputDigest: DIGEST_A,
        scope: SCOPE,
        action: 'approve-recommended',
        authorityClass: 'material-product-decision',
        selectedAlternativeId: 'alt-1',
        decisionContent: 'Support guest checkout',
        rationale: 'Approved',
        actorId: createActorId('founder-1'),
        actorName: 'Founder',
        actorType: 'human',
        decidedAt: NOW,
        findingIds: proposal.findingIds,
        affectedRequirementRevisionIds: proposal.affectedRequirementRevisionIds,
        evidence: proposal.evidence,
        designReferences: [],
        recordedAssumptions: [],
        isAcceptedAssumption: false,
        founderEvidenceSourceId: createSourceId('src-founder-1')
      })
    ).toThrow(DomainError);

    const reversed = reverseClarificationProposalDecision(answered, {
      action: 'reject',
      decisionId: createFounderDecisionId('fdec-2'),
      rationale: 'Changed mind after security review',
      actorId: createActorId('founder-1'),
      decidedAt: LATER,
      founderEvidenceSourceRevisionId: createSourceRevisionId('srev-founder-2')
    });

    expect(reversed.status).toBe('REJECTED');
    expect(reversed.version).toBe(3);
    expect(reversed.latestDecisionId).toBe('fdec-2');
    expect(reversed.founderEvidenceSourceRevisionId).toBe('srev-founder-2');
  });

  it('detects conflicting founder decisions on shared findings', () => {
    const p1 = makeProposal('cprop-1');
    const p2 = makeProposal('cprop-2');
    const d1 = createFounderDecisionRecord({
      id: createFounderDecisionId('fdec-1'),
      decisionRevision: 1,
      proposalId: p1.id,
      proposalVersionBefore: 1,
      proposalVersionAfter: 2,
      proposalInputDigest: DIGEST_A,
      scope: SCOPE,
      action: 'approve-recommended',
      authorityClass: 'material-product-decision',
      selectedAlternativeId: 'alt-1',
      decisionContent: 'Yes',
      rationale: 'Approve',
      actorId: createActorId('founder-1'),
      actorName: 'Founder',
      actorType: 'human',
      decidedAt: NOW,
      findingIds: [createFindingId('find-1')],
      affectedRequirementRevisionIds: [createRequirementRevisionId('REQ-1-R1')],
      evidence: [EV_REF],
      designReferences: [],
      recordedAssumptions: [],
      isAcceptedAssumption: false,
      founderEvidenceSourceId: createSourceId('src-1'),
      founderEvidenceSourceRevisionId: createSourceRevisionId('srev-founder-1'),
      founderEvidenceRef: FOUNDER_EV_REF
    });
    const d2 = createFounderDecisionRecord({
      id: createFounderDecisionId('fdec-2'),
      decisionRevision: 1,
      proposalId: p2.id,
      proposalVersionBefore: 1,
      proposalVersionAfter: 2,
      proposalInputDigest: DIGEST_A,
      scope: SCOPE,
      action: 'reject',
      authorityClass: 'material-product-decision',
      decisionContent: 'Reject',
      rationale: 'Reject',
      actorId: createActorId('founder-1'),
      actorName: 'Founder',
      actorType: 'human',
      decidedAt: NOW,
      findingIds: [createFindingId('find-1')],
      affectedRequirementRevisionIds: [createRequirementRevisionId('REQ-1-R1')],
      evidence: [EV_REF],
      designReferences: [],
      recordedAssumptions: [],
      isAcceptedAssumption: false
    });

    const conflicts = detectConflictingFounderDecisions([d1, d2], [p1, p2]);
    expect(conflicts.length).toBe(1);
    expect(conflicts[0].proposalIds).toEqual(['cprop-1', 'cprop-2']);
  });

  it('evaluates stale baselines, superseded design revisions, and preserved export identities', () => {
    const rev1 = createRequirementRevision({
      id: createRequirementRevisionId('REQ-1-R1'),
      requirementId: createRequirementId('REQ-1'),
      revision: 1,
      statement: 'V1',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence: [EV_REF],
      scope: SCOPE
    });
    const rev2 = createRequirementRevision({
      id: createRequirementRevisionId('REQ-1-R2'),
      requirementId: createRequirementId('REQ-1'),
      revision: 2,
      supersedes: rev1.id,
      statement: 'V2',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'PENDING',
      resolutionState: 'UNRESOLVED',
      evidence: [EV_REF],
      scope: SCOPE
    });
    const b1 = createRequirementsBaseline({
      id: createRequirementsBaselineId('BASE-1'),
      requirements: [rev1],
      createdBy: createReviewerId('founder-1'),
      scope: SCOPE
    });

    const designArtifact: DesignArtifact = {
      id: createDesignArtifactId('da-1'),
      productId: createProductId('prod-1'),
      scope: SCOPE,
      artifactKind: 'initiative-design-package',
      applicability: 'initiative-override',
      title: 'Checkout UI',
      companionSourceId: createSourceId('src-design-1'),
      lifecycleState: 'ACTIVE',
      activeRevisionId: createDesignArtifactRevisionId('drev-2'),
      latestRevisionNumber: 2,
      createdAt: NOW,
      createdBy: createActorId('founder-1'),
      updatedAt: LATER,
      updatedBy: createActorId('founder-1')
    };

    const designRev1: DesignArtifactRevision = {
      id: createDesignArtifactRevisionId('drev-1'),
      designArtifactId: designArtifact.id,
      productId: createProductId('prod-1'),
      scope: SCOPE,
      artifactKind: 'initiative-design-package',
      revision: 1,
      companionSourceRevisionId: createSourceRevisionId('srev-1'),
      manifestDigest: DIGEST_A,
      sourceAttribution: { sourceTool: 'figma-export' },
      assets: [],
      screens: [],
      evidenceLocators: [],
      visualIntentStatus: 'APPROVED_VISUAL_INTENT',
      authorityClassification: 'founder-approved-visual-intent',
      totalByteCount: 100,
      createdAt: NOW,
      createdBy: createActorId('founder-1')
    };

    const exportMapping = createBacklogExportMapping({
      id: createBacklogExportMappingId('bmap-1'),
      storyId: createStoryId('STORY-1'),
      baselineId: b1.id,
      requirementRevisionIds: [rev1.id],
      provider: 'github',
      externalContainer: 'org/repo',
      externalWorkItemId: 'ISSUE-42',
      externalUrl: 'https://github.com/org/repo/issues/42',
      exportContentHash: DIGEST_A,
      exportedAt: NOW,
      exportedBy: createActorId('founder-1'),
      scope: SCOPE
    });

    const report = evaluateInitiativeStaleArtifacts({
      baselines: [b1],
      allRequirementRevisions: [rev1, rev2],
      designArtifacts: [designArtifact],
      designRevisions: [designRev1],
      backlogExportMappings: [exportMapping]
    });

    expect(report.hasStaleArtifacts).toBe(true);
    expect(report.staleBaselines.length).toBe(1);
    expect(report.staleBaselines[0].reasons).toContain('REQUIREMENT_REVISION_SUPERSEDED');
    expect(report.staleBaselines[0].readableAsHistoricalRecord).toBe(true);
    expect(report.staleDesignReferences.length).toBe(1);
    expect(report.staleDesignReferences[0].supersededByRevisionId).toBe('drev-2');
    expect(report.staleDesignReferences[0].readableAsHistoricalRecord).toBe(true);
    expect(report.preservedExports.length).toBe(1);
    expect(report.preservedExports[0].externalWorkItemId).toBe('ISSUE-42');
    expect(report.preservedExports[0].status).toBe('STALE');
    expect(report.preservedExports[0].identityPreserved).toBe(true);
  });
});
