import { describe, expect, it } from 'vitest';
import {
  applyAiReextractionRevision,
  applyFounderEdit,
  applyPendingFeatureRevision,
  archiveFeatureInventoryItem,
  buildFeatureRevisionDigestInput,
  createActorId,
  createEvidenceLocator,
  createEvidenceReference,
  createFeatureEvidenceItem,
  createFeatureId,
  createFeatureInventoryItem,
  createFeatureRevision,
  createFeatureRevisionId,
  createFeatureSourcePriority,
  createInstant,
  createProductId,
  createProductScope,
  createSourceId,
  createSourceRevisionId,
  dismissPendingFeatureRevision,
  DomainError,
  FeatureArchivedMutationError,
  HumanActorRequiredForApprovalError,
  InvalidFeatureInventoryError,
  LEGACY_PRODUCT_SCOPE,
  LegacyScopeAssignmentError,
  transitionFeatureLifecycle,
  unarchiveFeatureInventoryItem,
  UngroundedSourcePriorityError
} from '../../../src/index.js';

const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const NOW_1 = createInstant('2026-04-01T10:00:00Z');
const NOW_2 = createInstant('2026-04-01T11:00:00Z');
const NOW_3 = createInstant('2026-04-01T12:00:00Z');
const PRODUCT_ID = createProductId('PROD-1');
const SCOPE = createProductScope(PRODUCT_ID);
const HUMAN_ACTOR = createActorId('founder-1');
const AGENT_ACTOR = createActorId('agent-extractor');

function makeEvidence() {
  return [
    createFeatureEvidenceItem({
      sourceId: createSourceId('SRC-1'),
      evidenceRef: createEvidenceReference(
        createSourceRevisionId('SREV-1'),
        createEvidenceLocator('heading:Wish-List:L10-L12')
      ),
      sourceWording: 'Allow founders to export feature inventory to Markdown.'
    })
  ];
}

describe('FeatureInventory domain invariants', () => {
  it('rejects path-traversal or control characters in roadmap IDs', () => {
    expect(() => createFeatureId('../escape')).toThrow(DomainError);
    expect(() => createFeatureId('FEAT\u00001')).toThrow(DomainError);
    expect(() => createFeatureRevisionId('a/b')).toThrow(DomainError);
  });

  it('rejects legacy product scope assignment', () => {
    const featureId = createFeatureId('FEAT-1');
    const rev = createFeatureRevision({
      id: createFeatureRevisionId('FREV-1'),
      featureId,
      productId: LEGACY_PRODUCT_SCOPE.productId,
      revisionNumber: 1,
      revisionOrigin: 'ai-extracted',
      authority: 'ai-advisory',
      title: 'Export inventory',
      conciseOutcome: 'Export feature inventory as Markdown',
      targetUsers: ['Founder'],
      confidence: 'medium',
      unknowns: [],
      evidence: makeEvidence(),
      contentDigest: DIGEST_A,
      createdBy: AGENT_ACTOR,
      createdByActorType: 'agent',
      createdAt: NOW_1
    });

    expect(() =>
      createFeatureInventoryItem({
        id: featureId,
        scope: LEGACY_PRODUCT_SCOPE,
        stableKey: 'feat-export-inventory',
        initialRevision: rev
      })
    ).toThrow(LegacyScopeAssignmentError);
  });

  it('enforces AI cannot create accepted or founder-approved features', () => {
    const featureId = createFeatureId('FEAT-1');
    expect(() =>
      createFeatureRevision({
        id: createFeatureRevisionId('FREV-1'),
        featureId,
        productId: PRODUCT_ID,
        revisionNumber: 1,
        revisionOrigin: 'ai-extracted',
        authority: 'founder-approved',
        title: 'Export inventory',
        conciseOutcome: 'Export feature inventory as Markdown',
        targetUsers: ['Founder'],
        confidence: 'high',
        unknowns: [],
        evidence: makeEvidence(),
        contentDigest: DIGEST_A,
        createdBy: AGENT_ACTOR,
        createdByActorType: 'agent',
        createdAt: NOW_1
      })
    ).toThrow(InvalidFeatureInventoryError);

    const aiRev = createFeatureRevision({
      id: createFeatureRevisionId('FREV-1'),
      featureId,
      productId: PRODUCT_ID,
      revisionNumber: 1,
      revisionOrigin: 'ai-extracted',
      authority: 'ai-advisory',
      title: 'Export inventory',
      conciseOutcome: 'Export feature inventory as Markdown',
      targetUsers: ['Founder'],
      confidence: 'high',
      unknowns: [],
      evidence: makeEvidence(),
      contentDigest: DIGEST_A,
      createdBy: AGENT_ACTOR,
      createdByActorType: 'agent',
      createdAt: NOW_1
    });

    expect(() =>
      createFeatureInventoryItem({
        id: featureId,
        scope: SCOPE,
        stableKey: 'feat-export-inventory',
        initialRevision: aiRev,
        lifecycleState: 'accepted'
      })
    ).toThrow(InvalidFeatureInventoryError);
  });

  it('requires authenticated human actor for founder lifecycle decisions', () => {
    const featureId = createFeatureId('FEAT-1');
    const aiRev = createFeatureRevision({
      id: createFeatureRevisionId('FREV-1'),
      featureId,
      productId: PRODUCT_ID,
      revisionNumber: 1,
      revisionOrigin: 'ai-extracted',
      authority: 'ai-advisory',
      title: 'Export inventory',
      conciseOutcome: 'Export feature inventory as Markdown',
      targetUsers: ['Founder'],
      confidence: 'high',
      unknowns: [],
      evidence: makeEvidence(),
      contentDigest: DIGEST_A,
      createdBy: AGENT_ACTOR,
      createdByActorType: 'agent',
      createdAt: NOW_1
    });
    const item = createFeatureInventoryItem({
      id: featureId,
      scope: SCOPE,
      stableKey: 'feat-export-inventory',
      initialRevision: aiRev
    });

    expect(() =>
      transitionFeatureLifecycle(item, {
        targetState: 'accepted',
        actorId: AGENT_ACTOR,
        actorType: 'agent',
        now: NOW_2
      })
    ).toThrow(HumanActorRequiredForApprovalError);

    const accepted = transitionFeatureLifecycle(item, {
      targetState: 'accepted',
      actorId: HUMAN_ACTOR,
      actorName: 'Alice Founder',
      actorType: 'human',
      now: NOW_2
    });
    expect(accepted.lifecycleState).toBe('accepted');
    expect(accepted.authority).toBe('founder-approved');
    expect(accepted.approvedBy).toBe(HUMAN_ACTOR);
    expect(accepted.approvedRevisionId).toBe(aiRev.id);
  });

  it('advances proposed AI feature directly on re-extraction, but attaches pendingRevisionId on accepted feature', () => {
    const featureId = createFeatureId('FEAT-2');
    const rev1 = createFeatureRevision({
      id: createFeatureRevisionId('FREV-1'),
      featureId,
      productId: PRODUCT_ID,
      revisionNumber: 1,
      revisionOrigin: 'ai-extracted',
      authority: 'ai-advisory',
      title: 'Audit log export',
      conciseOutcome: 'Export audit logs to CSV',
      targetUsers: ['Admin'],
      confidence: 'medium',
      unknowns: [],
      evidence: makeEvidence(),
      contentDigest: DIGEST_A,
      createdBy: AGENT_ACTOR,
      createdByActorType: 'agent',
      createdAt: NOW_1
    });
    const proposedItem = createFeatureInventoryItem({
      id: featureId,
      scope: SCOPE,
      stableKey: 'feat-audit-log-export',
      initialRevision: rev1
    });

    const rev2 = createFeatureRevision({
      id: createFeatureRevisionId('FREV-2'),
      featureId,
      productId: PRODUCT_ID,
      revisionNumber: 2,
      supersedesRevisionId: rev1.id,
      revisionOrigin: 'ai-extracted',
      authority: 'ai-advisory',
      title: 'Audit log export',
      conciseOutcome: 'Export audit logs to CSV and JSON',
      targetUsers: ['Admin'],
      confidence: 'high',
      unknowns: [],
      evidence: makeEvidence(),
      contentDigest: DIGEST_B,
      createdBy: AGENT_ACTOR,
      createdByActorType: 'agent',
      createdAt: NOW_2
    });

    const advanced = applyAiReextractionRevision(proposedItem, rev2, 'ai-extracted');
    expect(advanced.activeRevisionId).toBe(rev2.id);
    expect(advanced.pendingRevisionId).toBeUndefined();
    expect(advanced.latestRevisionNumber).toBe(2);

    // Now accept the feature, then re-extract rev3 -> must NOT overwrite activeRevisionId
    const accepted = transitionFeatureLifecycle(advanced, {
      targetState: 'accepted',
      actorId: HUMAN_ACTOR,
      actorType: 'human',
      now: NOW_2
    });
    const rev3 = createFeatureRevision({
      id: createFeatureRevisionId('FREV-3'),
      featureId,
      productId: PRODUCT_ID,
      revisionNumber: 3,
      supersedesRevisionId: rev2.id,
      revisionOrigin: 'ai-extracted',
      authority: 'ai-advisory',
      title: 'Audit log export',
      conciseOutcome: 'Export audit logs to CSV, JSON, and Parquet',
      targetUsers: ['Admin'],
      confidence: 'high',
      unknowns: [],
      evidence: makeEvidence(),
      contentDigest: 'c'.repeat(64),
      createdBy: AGENT_ACTOR,
      createdByActorType: 'agent',
      createdAt: NOW_3
    });

    const withPending = applyAiReextractionRevision(accepted, rev3, 'ai-extracted');
    expect(withPending.activeRevisionId).toBe(rev2.id);
    expect(withPending.approvedRevisionId).toBe(rev2.id);
    expect(withPending.pendingRevisionId).toBe(rev3.id);
    expect(withPending.lifecycleState).toBe('accepted');
    expect(withPending.authority).toBe('founder-approved');

    // Founder can apply or dismiss pending revision
    const applied = applyPendingFeatureRevision(withPending, rev3, {
      actorId: HUMAN_ACTOR,
      actorType: 'human',
      now: NOW_3
    });
    expect(applied.activeRevisionId).toBe(rev3.id);
    expect(applied.approvedRevisionId).toBe(rev3.id);
    expect(applied.pendingRevisionId).toBeUndefined();

    const dismissed = dismissPendingFeatureRevision(withPending, {
      actorId: HUMAN_ACTOR,
      actorType: 'human',
      now: NOW_3
    });
    expect(dismissed.activeRevisionId).toBe(rev2.id);
    expect(dismissed.pendingRevisionId).toBeUndefined();
  });

  it('preserves lifecycleState and authority when archiving and blocks edits while archived', () => {
    const featureId = createFeatureId('FEAT-3');
    const rev1 = createFeatureRevision({
      id: createFeatureRevisionId('FREV-1'),
      featureId,
      productId: PRODUCT_ID,
      revisionNumber: 1,
      revisionOrigin: 'founder-authored',
      authority: 'founder-approved',
      title: 'Role-based access',
      conciseOutcome: 'Enforce RBAC on roadmap endpoints',
      targetUsers: ['Founder'],
      confidence: 'high',
      unknowns: [],
      evidence: [],
      contentDigest: DIGEST_A,
      createdBy: HUMAN_ACTOR,
      createdByActorType: 'human',
      createdAt: NOW_1
    });
    const item = createFeatureInventoryItem({
      id: featureId,
      scope: SCOPE,
      stableKey: 'feat-rbac',
      initialRevision: rev1,
      lifecycleState: 'accepted'
    });

    const archived = archiveFeatureInventoryItem(item, {
      actorId: HUMAN_ACTOR,
      now: NOW_2,
      rationale: 'Superseded by platform auth'
    });
    expect(archived.archived).toBe(true);
    expect(archived.lifecycleState).toBe('accepted');
    expect(archived.authority).toBe('founder-approved');

    const rev2 = createFeatureRevision({
      id: createFeatureRevisionId('FREV-2'),
      featureId,
      productId: PRODUCT_ID,
      revisionNumber: 2,
      supersedesRevisionId: rev1.id,
      revisionOrigin: 'founder-edited',
      authority: 'founder-approved',
      title: 'Role-based access v2',
      conciseOutcome: 'Enforce RBAC',
      targetUsers: ['Founder'],
      confidence: 'high',
      unknowns: [],
      evidence: [],
      contentDigest: DIGEST_B,
      createdBy: HUMAN_ACTOR,
      createdByActorType: 'human',
      createdAt: NOW_3
    });

    expect(() => applyFounderEdit(archived, rev2, 'human')).toThrow(FeatureArchivedMutationError);

    const unarchived = unarchiveFeatureInventoryItem(archived, {
      actorId: HUMAN_ACTOR,
      now: NOW_3
    });
    expect(unarchived.archived).toBe(false);
    expect(unarchived.lifecycleState).toBe('accepted');
  });

  it('requires evidenceRef on sourcePriority and builds deterministic digest inputs', () => {
    expect(() =>
      createFeatureSourcePriority({
        statedLabel: 'P1',
        // @ts-expect-error testing missing evidenceRef runtime guard
        evidenceRef: undefined,
        sourceExcerpt: 'Priority: P1'
      })
    ).toThrow(UngroundedSourcePriorityError);

    const input1 = buildFeatureRevisionDigestInput({
      title: 'Feature A',
      conciseOutcome: 'Do A',
      targetUsers: ['User B', 'User A'],
      confidence: 'medium',
      unknowns: ['Unknown 2', 'Unknown 1'],
      evidence: makeEvidence()
    });
    const input2 = buildFeatureRevisionDigestInput({
      title: ' Feature A ',
      conciseOutcome: 'Do A',
      targetUsers: ['User A', 'User B'],
      confidence: 'medium',
      unknowns: ['Unknown 1', 'Unknown 2'],
      evidence: makeEvidence()
    });
    expect(input1).toBe(input2);
  });
});
