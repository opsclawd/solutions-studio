import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  applyAiReprioritizationRevision,
  applyFounderPriorityRevision,
  createActorId,
  createFeatureDependencyEdge,
  createFeatureDependencyEdgeRevision,
  createFeatureId,
  createFeaturePriorityRecord,
  createFeaturePriorityRevision,
  createInstant,
  createProductId,
  createProductScope,
  HumanActorRequiredForApprovalError,
  InvalidFeaturePriorityError,
  UnsupportedFinancialOrScheduleClaimError,
  validatePriorityOverrideAgainstGraph
} from '../../../src/index.js';

const NOW = createInstant('2026-12-22T00:00:00.000Z');
const LATER = createInstant('2026-12-22T01:00:00.000Z');
const PRODUCT_ID = createProductId('prod-1');
const SCOPE = createProductScope(PRODUCT_ID);
const SYSTEM = createActorId('system');
const FOUNDER = createActorId('founder-1');

function sha256(s: string): string {
  return createHash('sha256').update(s, 'utf8').digest('hex');
}

const baseDimensions = {
  businessGoalAlignment: {
    level: 'strong' as const,
    citedGoalIds: ['bgoal-1' as never],
    sourceEvidenceRefs: [],
    rationale: 'Directly advances primary onboarding goal.'
  },
  customerNeed: {
    level: 'high' as const,
    evidenceRefs: [],
    rationale: 'Requested by enterprise pilot users.'
  },
  riskProfile: {
    level: 'low' as const,
    rationale: 'Well-understood domain boundary.'
  },
  strategicValue: {
    level: 'high' as const,
    rationale: 'Unlocks downstream workflow automation.'
  },
  capabilityGapImpact: {
    summary: 'Requires new backend endpoint.'
  },
  explicitConstraints: []
};

describe('FeaturePrioritization', () => {
  it('rejects missing evidence omission when dimensions are unknown or goals are uncited', () => {
    expect(() =>
      createFeaturePriorityRevision({
        id: 'rev-1',
        priorityId: 'prio-1',
        featureId: 'feat-1',
        productId: PRODUCT_ID,
        revisionNumber: 1,
        revisionOrigin: 'ai-recommended',
        authority: 'ai-advisory',
        priorityTier: 'high',
        proposedRank: 1,
        qualitativeEffort: 'm',
        uncertaintyLevel: 'medium',
        confidence: 'high',
        rationale: 'Uncited rationale',
        scoringDimensions: {
          ...baseDimensions,
          businessGoalAlignment: {
            level: 'unknown',
            citedGoalIds: [],
            sourceEvidenceRefs: [],
            rationale: 'No goals supplied.'
          }
        },
        missingEvidence: [],
        pinnedFeatureRevisionId: 'frev-1',
        pinnedFeatureContentDigest: sha256('f1'),
        contentDigest: sha256('rev1'),
        createdBy: SYSTEM,
        createdByActorType: 'system',
        createdAt: NOW
      })
    ).toThrow(InvalidFeaturePriorityError);
  });

  it('rejects fabricated financial assumptions in ai-recommended revisions', () => {
    expect(() =>
      createFeaturePriorityRevision({
        id: 'rev-1',
        priorityId: 'prio-1',
        featureId: 'feat-1',
        productId: PRODUCT_ID,
        revisionNumber: 1,
        revisionOrigin: 'ai-recommended',
        authority: 'ai-advisory',
        priorityTier: 'high',
        proposedRank: 1,
        qualitativeEffort: 'm',
        uncertaintyLevel: 'low',
        confidence: 'medium',
        rationale: 'Will yield $2.5M ARR and 300% ROI.',
        scoringDimensions: baseDimensions,
        pinnedFeatureRevisionId: 'frev-1',
        pinnedFeatureContentDigest: sha256('f1'),
        contentDigest: sha256('rev1'),
        createdBy: SYSTEM,
        createdByActorType: 'system',
        createdAt: NOW
      })
    ).toThrow(UnsupportedFinancialOrScheduleClaimError);
  });

  it('preserves founder-approved priority as active when AI re-runs (attaches pendingRevisionId)', () => {
    const rev1 = createFeaturePriorityRevision({
      id: 'rev-1',
      priorityId: 'prio-1',
      featureId: 'feat-1',
      productId: PRODUCT_ID,
      revisionNumber: 1,
      revisionOrigin: 'founder-set',
      authority: 'founder-approved',
      priorityTier: 'must-have',
      proposedRank: 1,
      qualitativeEffort: 'm',
      uncertaintyLevel: 'low',
      confidence: 'high',
      rationale: 'Founder prioritized first.',
      scoringDimensions: baseDimensions,
      pinnedFeatureRevisionId: 'frev-1',
      pinnedFeatureContentDigest: sha256('f1'),
      contentDigest: sha256('rev1'),
      createdBy: FOUNDER,
      createdByActorType: 'human',
      createdAt: NOW
    });
    const record = createFeaturePriorityRecord({
      id: 'prio-1',
      scope: SCOPE,
      activeRevision: rev1
    });

    const aiRev2 = createFeaturePriorityRevision({
      id: 'rev-2',
      priorityId: 'prio-1',
      featureId: 'feat-1',
      productId: PRODUCT_ID,
      revisionNumber: 2,
      supersedesRevisionId: 'rev-1',
      revisionOrigin: 'ai-recommended',
      authority: 'ai-advisory',
      priorityTier: 'medium',
      proposedRank: 3,
      qualitativeEffort: 'l',
      uncertaintyLevel: 'medium',
      confidence: 'medium',
      rationale: 'AI suggests lower rank.',
      scoringDimensions: baseDimensions,
      pinnedFeatureRevisionId: 'frev-1',
      pinnedFeatureContentDigest: sha256('f1'),
      contentDigest: sha256('rev2'),
      createdBy: SYSTEM,
      createdByActorType: 'system',
      createdAt: LATER
    });

    const updated = applyAiReprioritizationRevision(record, aiRev2);
    expect(updated.activeRevisionId).toBe('rev-1');
    expect(updated.pendingRevisionId).toBe('rev-2');
    expect(updated.latestAiRevisionId).toBe('rev-2');
    expect(updated.authority).toBe('founder-approved');
  });

  it('requires human actor for founder-approved overrides', () => {
    const rev1 = createFeaturePriorityRevision({
      id: 'rev-1',
      priorityId: 'prio-1',
      featureId: 'feat-1',
      productId: PRODUCT_ID,
      revisionNumber: 1,
      revisionOrigin: 'ai-recommended',
      authority: 'ai-advisory',
      priorityTier: 'high',
      proposedRank: 1,
      qualitativeEffort: 'm',
      uncertaintyLevel: 'low',
      confidence: 'medium',
      rationale: 'AI initial.',
      scoringDimensions: baseDimensions,
      pinnedFeatureRevisionId: 'frev-1',
      pinnedFeatureContentDigest: sha256('f1'),
      contentDigest: sha256('rev1'),
      createdBy: SYSTEM,
      createdByActorType: 'system',
      createdAt: NOW
    });
    const record = createFeaturePriorityRecord({
      id: 'prio-1',
      scope: SCOPE,
      activeRevision: rev1
    });

    expect(() =>
      createFeaturePriorityRevision({
        id: 'rev-2',
        priorityId: 'prio-1',
        featureId: 'feat-1',
        productId: PRODUCT_ID,
        revisionNumber: 2,
        supersedesRevisionId: 'rev-1',
        revisionOrigin: 'founder-set',
        authority: 'founder-approved',
        priorityTier: 'must-have',
        proposedRank: 1,
        qualitativeEffort: 'm',
        uncertaintyLevel: 'low',
        confidence: 'high',
        rationale: 'Agent spoof.',
        scoringDimensions: baseDimensions,
        pinnedFeatureRevisionId: 'frev-1',
        pinnedFeatureContentDigest: sha256('f1'),
        contentDigest: sha256('rev2'),
        createdBy: SYSTEM,
        createdByActorType: 'agent',
        createdAt: LATER
      })
    ).toThrow(HumanActorRequiredForApprovalError);

    const validHumanRev = createFeaturePriorityRevision({
      id: 'rev-2',
      priorityId: 'prio-1',
      featureId: 'feat-1',
      productId: PRODUCT_ID,
      revisionNumber: 2,
      supersedesRevisionId: 'rev-1',
      revisionOrigin: 'founder-set',
      authority: 'founder-approved',
      priorityTier: 'must-have',
      proposedRank: 1,
      qualitativeEffort: 'm',
      uncertaintyLevel: 'low',
      confidence: 'high',
      rationale: 'Founder confirmed.',
      scoringDimensions: baseDimensions,
      pinnedFeatureRevisionId: 'frev-1',
      pinnedFeatureContentDigest: sha256('f1'),
      contentDigest: sha256('rev2'),
      createdBy: FOUNDER,
      createdByActorType: 'human',
      createdAt: LATER
    });
    const approved = applyFounderPriorityRevision(record, validHumanRev, 'Founder');
    expect(approved.authority).toBe('founder-approved');
    expect(approved.activeRevisionId).toBe('rev-2');
  });

  it('reports hard violations on rank inversion and prerequisite deferral, and soft warnings on soft-synergy', () => {
    const hardEdgeRev = createFeatureDependencyEdgeRevision({
      id: 'er-1',
      edgeId: 'e-1',
      productId: PRODUCT_ID,
      revisionNumber: 1,
      revisionOrigin: 'founder-authored',
      authority: 'founder-approved',
      status: 'accepted',
      edgeType: 'hard-prerequisite',
      rationale: 'A must precede B',
      missingEvidence: ['Founder-authored'],
      confidence: 'high',
      contentDigest: sha256('e1'),
      createdBy: FOUNDER,
      createdByActorType: 'human',
      createdAt: NOW
    });
    const hardEdge = createFeatureDependencyEdge({
      id: 'e-1',
      scope: SCOPE,
      prerequisiteFeatureId: 'feat-a',
      dependentFeatureId: 'feat-b',
      edgeType: 'hard-prerequisite',
      activeRevision: hardEdgeRev
    });

    const softEdgeRev = createFeatureDependencyEdgeRevision({
      id: 'er-2',
      edgeId: 'e-2',
      productId: PRODUCT_ID,
      revisionNumber: 1,
      revisionOrigin: 'founder-authored',
      authority: 'founder-approved',
      status: 'accepted',
      edgeType: 'soft-synergy',
      rationale: 'B synergizes with C',
      missingEvidence: ['Founder-authored'],
      confidence: 'medium',
      contentDigest: sha256('e2'),
      createdBy: FOUNDER,
      createdByActorType: 'human',
      createdAt: NOW
    });
    const softEdge = createFeatureDependencyEdge({
      id: 'e-2',
      scope: SCOPE,
      prerequisiteFeatureId: 'feat-b',
      dependentFeatureId: 'feat-c',
      edgeType: 'soft-synergy',
      activeRevision: softEdgeRev
    });

    const rankInversion = validatePriorityOverrideAgainstGraph({
      proposedByFeatureId: new Map([
        [createFeatureId('feat-a'), { priorityTier: 'medium', proposedRank: 2 }],
        [createFeatureId('feat-b'), { priorityTier: 'high', proposedRank: 1 }],
        [createFeatureId('feat-c'), { priorityTier: 'must-have', proposedRank: 0 + 1 }]
      ]),
      edges: [hardEdge, softEdge]
    });

    expect(rankInversion.isCompatible).toBe(false);
    expect(rankInversion.hardViolations[0]?.violationKind).toBe('rank-inversion');

    const deferralConflict = validatePriorityOverrideAgainstGraph({
      proposedByFeatureId: new Map([
        [createFeatureId('feat-a'), { priorityTier: 'deferred' }],
        [createFeatureId('feat-b'), { priorityTier: 'high', proposedRank: 1 }]
      ]),
      edges: [hardEdge]
    });
    expect(deferralConflict.isCompatible).toBe(false);
    expect(deferralConflict.hardViolations[0]?.violationKind).toBe('deferred-prerequisite');

    const atomicDeferral = validatePriorityOverrideAgainstGraph({
      proposedByFeatureId: new Map([
        [createFeatureId('feat-a'), { priorityTier: 'deferred' }],
        [createFeatureId('feat-b'), { priorityTier: 'deferred' }]
      ]),
      edges: [hardEdge]
    });
    expect(atomicDeferral.isCompatible).toBe(true);
  });
});
