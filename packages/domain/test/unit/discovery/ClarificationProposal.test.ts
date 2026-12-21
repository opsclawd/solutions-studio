import { describe, expect, it } from 'vitest';
import {
  createActorId,
  createClarificationProposal,
  createClarificationProposalId,
  createContextManifestId,
  createDesignArtifactId,
  createDesignArtifactRevisionId,
  createEvidenceLocator,
  createEvidenceReference,
  createFindingId,
  createInitiativeScope,
  createInstant,
  createNonDecisionRemediationPath,
  createRemediationPathId,
  createRequirementRevisionId,
  createSourceRevisionId,
  DomainError,
  LEGACY_INITIATIVE_SCOPE,
  LegacyScopeAssignmentError,
  markProposalStale,
  resolveRemediationPath,
  supersedeProposal,
  supersedeRemediationPath
} from '../../../src/index.js';

const DIGEST_A = 'a'.repeat(64);
const GROUP_A = 'b'.repeat(64);
const MANIFEST_HASH = 'c'.repeat(64);
const NOW = createInstant('2026-12-21T12:00:00Z');
const LATER = createInstant('2026-12-21T13:00:00Z');
const SCOPE = createInitiativeScope('prod-1', 'init-1');
const EV_REF = createEvidenceReference(
  createSourceRevisionId('srev-1'),
  createEvidenceLocator('#L10')
);

function validBaseParams() {
  return {
    id: createClarificationProposalId('prop-1'),
    scope: SCOPE,
    contextManifestId: createContextManifestId('cm-1'),
    contextManifestHash: MANIFEST_HASH,
    inputDigest: DIGEST_A,
    groupKey: GROUP_A,
    authorityClass: 'material-product-decision' as const,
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
        tradeoffs: ['Stricter security; adds friction']
      },
      {
        id: 'alt-2',
        label: 'Allow guest preview',
        description: 'Permit cart preview without login.',
        tradeoffs: ['Lower friction; requires guest session']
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
    updatedAt: NOW
  };
}

describe('ClarificationProposal domain model', () => {
  it('creates a valid immutable proposal with version 1 and recommendationStatus proposed', () => {
    const proposal = createClarificationProposal(validBaseParams());
    expect(proposal.version).toBe(1);
    expect(proposal.status).toBe('OPEN');
    expect(proposal.recommendationStatus).toBe('proposed');
    expect(Object.isFrozen(proposal)).toBe(true);
  });

  it('rejects legacy scope', () => {
    expect(() =>
      createClarificationProposal({
        ...validBaseParams(),
        scope: LEGACY_INITIATIVE_SCOPE
      })
    ).toThrow(LegacyScopeAssignmentError);
  });

  it('requires requiresFounderDecision=true for material-product-decision', () => {
    expect(() =>
      createClarificationProposal({
        ...validBaseParams(),
        authorityClass: 'material-product-decision',
        requiresFounderDecision: false
      })
    ).toThrow(DomainError);
  });

  it('enforces biconditional design invariants and regionRef => screenId', () => {
    const designRef = {
      designArtifactId: createDesignArtifactId('des-1'),
      designRevisionId: createDesignArtifactRevisionId('drev-1'),
      revisionNumber: 2,
      screenId: 'checkout-screen',
      regionRef: 'delete-btn'
    };

    const designProposal = createClarificationProposal({
      ...validBaseParams(),
      isDesignRelated: true,
      designResolutionImpact: 'both',
      designReferences: [designRef],
      alternatives: [
        { ...validBaseParams().alternatives[0], designAction: 'change-behavior' },
        { ...validBaseParams().alternatives[1], designAction: 'change-design' }
      ]
    });
    expect(designProposal.isDesignRelated).toBe(true);
    expect(designProposal.designResolutionImpact).toBe('both');

    // Artifact-level design ref without screenId is allowed
    const artifactLevel = createClarificationProposal({
      ...validBaseParams(),
      isDesignRelated: true,
      designResolutionImpact: 'visual-intent',
      designReferences: [
        {
          designArtifactId: createDesignArtifactId('des-sys'),
          designRevisionId: createDesignArtifactRevisionId('drev-sys'),
          revisionNumber: 1
        }
      ],
      alternatives: [
        { ...validBaseParams().alternatives[0], designAction: 'change-behavior' },
        { ...validBaseParams().alternatives[1], designAction: 'change-design' }
      ]
    });
    expect(artifactLevel.designReferences[0].screenId).toBeUndefined();

    // regionRef without screenId fails
    expect(() =>
      createClarificationProposal({
        ...validBaseParams(),
        isDesignRelated: true,
        designResolutionImpact: 'visual-intent',
        designReferences: [
          {
            designArtifactId: createDesignArtifactId('des-1'),
            designRevisionId: createDesignArtifactRevisionId('drev-1'),
            revisionNumber: 1,
            regionRef: 'header'
          }
        ],
        alternatives: [
          { ...validBaseParams().alternatives[0], designAction: 'change-behavior' },
          { ...validBaseParams().alternatives[1], designAction: 'change-design' }
        ]
      })
    ).toThrow(DomainError);

    // isDesignRelated=true without designResolutionImpact fails
    expect(() =>
      createClarificationProposal({
        ...validBaseParams(),
        isDesignRelated: true
      })
    ).toThrow(DomainError);
  });

  it('supports ANSWERED with either selectedAlternativeId or modifiedDecisionContent', () => {
    const answeredModified = createClarificationProposal({
      ...validBaseParams(),
      status: 'ANSWERED',
      modifiedDecisionContent: 'Allow guest preview with rate limit.',
      decisionRationale: 'Founder compromise.',
      answeredBy: createActorId('founder-1'),
      answeredAt: LATER
    });
    expect(answeredModified.status).toBe('ANSWERED');
    expect(answeredModified.modifiedDecisionContent).toBe('Allow guest preview with rate limit.');
  });

  it('increments version on markProposalStale and supersedeProposal', () => {
    const open = createClarificationProposal(validBaseParams());
    const staled = markProposalStale(open, 'No longer applicable', LATER);
    expect(staled.status).toBe('STALE');
    expect(staled.version).toBe(2);

    const superseded = supersedeProposal(open, createClarificationProposalId('prop-2'), LATER);
    expect(superseded.status).toBe('SUPERSEDED');
    expect(superseded.version).toBe(2);
    expect(superseded.supersededByProposalId).toBe('prop-2');
  });

  it('creates, resolves, and supersedes NonDecisionRemediationPath', () => {
    const rem = createNonDecisionRemediationPath({
      id: createRemediationPathId('rem-1'),
      scope: SCOPE,
      inputDigest: DIGEST_A,
      findingId: createFindingId('find-missing'),
      findingStableKey: 'sk-1',
      remediationKind: 'supply-missing-evidence',
      actionRequired: 'Upload API spec',
      rationale: 'Cannot frame decision without API spec',
      missingEvidence: ['OpenAPI spec'],
      evidence: [],
      designReferences: [],
      createdBy: createActorId('agent-1'),
      createdAt: NOW,
      updatedAt: NOW
    });
    expect(rem.status).toBe('OPEN');

    const resolved = resolveRemediationPath(rem, 'Spec uploaded', LATER);
    expect(resolved.status).toBe('RESOLVED');

    const superseded = supersedeRemediationPath(rem, createRemediationPathId('rem-2'), LATER);
    expect(superseded.status).toBe('SUPERSEDED');
  });
});
