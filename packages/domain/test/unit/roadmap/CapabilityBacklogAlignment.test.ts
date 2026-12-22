import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  applyAiRealignmentRevision,
  applyFounderAlignmentReview,
  applyPendingAlignmentRevision,
  buildFeatureAlignmentRevisionDigestInput,
  createActorId,
  createFeatureAlignmentId,
  createFeatureAlignmentRecord,
  createFeatureAlignmentRevision,
  createFeatureAlignmentRevisionId,
  createFeatureId,
  createFeatureRevisionId,
  createFeatureTrackerOverlapLink,
  createInstant,
  createProductId,
  createProductScope,
  createRegisteredRepositoryId,
  createRepositoryContextSnapshot,
  createRepositorySnapshotId,
  createTrackerOverlapLinkId,
  dismissPendingAlignmentRevision,
  evaluateFeatureAlignmentStaleness,
  FabricatedAbsenceClassificationError,
  hasObservedImplementationEvidence,
  HumanActorRequiredForApprovalError,
  InvalidFeatureAlignmentError,
  resolveFeatureTrackerOverlapLink,
  UngroundedAlignmentClassificationError
} from '../../../src/index.js';

const sha = (v: string) => crypto.createHash('sha256').update(v, 'utf8').digest('hex');
const NOW = createInstant('2026-12-22T00:00:00.000Z');
const PRODUCT_ID = createProductId('PROD-1');
const SCOPE = createProductScope(PRODUCT_ID);
const FEATURE_ID = createFeatureId('FEAT-1');
const FEATURE_REV_ID = createFeatureRevisionId('FREV-1');
const FEATURE_DIGEST = sha('feature-1');
const REPO_ID = createRegisteredRepositoryId('REPO-1');
const SNAPSHOT_ID = createRepositorySnapshotId('SNAP-1');
const COMMIT_SHA = 'a'.repeat(40);
const ISSUES_HASH = sha('issues-1');
const PRS_HASH = sha('prs-1');
const ACTOR = createActorId('founder-1');
const SYS = createActorId('system-capability-alignment');

const IMPL_FILE_CITATION = {
  kind: 'file' as const,
  path: 'src/auth/login.ts',
  contentHash: sha('login-ts'),
  locator: 'L1-L50',
  fileCategory: 'source' as const
};

const DOC_FILE_CITATION = {
  kind: 'file' as const,
  path: 'README.md',
  contentHash: sha('readme'),
  locator: 'L1-L20',
  fileCategory: 'readme' as const
};

const CLOSED_ISSUE_CITATION = {
  kind: 'issue' as const,
  number: 42,
  title: 'Add SSO login',
  state: 'closed',
  htmlUrl: 'https://github.com/acme/app/issues/42',
  trackerSnapshotHash: ISSUES_HASH
};

const OPEN_ISSUE_CITATION = {
  kind: 'issue' as const,
  number: 43,
  title: 'Implement audit log export',
  state: 'open',
  htmlUrl: 'https://github.com/acme/app/issues/43',
  trackerSnapshotHash: ISSUES_HASH
};

describe('CapabilityBacklogAlignment domain invariants', () => {
  it('enforces observed implementation evidence on ai-advisory implemented and partial classifications', () => {
    expect(hasObservedImplementationEvidence([DOC_FILE_CITATION])).toBe(false);
    expect(hasObservedImplementationEvidence([CLOSED_ISSUE_CITATION])).toBe(false);
    expect(hasObservedImplementationEvidence([IMPL_FILE_CITATION])).toBe(true);

    expect(() =>
      createFeatureAlignmentRevision({
        id: createFeatureAlignmentRevisionId('ALNREV-1'),
        alignmentId: createFeatureAlignmentId('ALN-1'),
        featureId: FEATURE_ID,
        productId: PRODUCT_ID,
        revisionNumber: 1,
        revisionOrigin: 'ai-aligned',
        authority: 'ai-advisory',
        classification: 'implemented',
        confidence: 'high',
        rationale: 'README claims it is implemented',
        citations: [DOC_FILE_CITATION],
        alignedFeatureRevisionId: FEATURE_REV_ID,
        alignedFeatureContentDigest: FEATURE_DIGEST,
        repositoryId: REPO_ID,
        repositorySnapshotId: SNAPSHOT_ID,
        snapshotAvailability: 'complete',
        contentDigest: sha('rev-doc-only'),
        createdBy: SYS,
        createdByActorType: 'system',
        createdAt: NOW
      })
    ).toThrow(UngroundedAlignmentClassificationError);

    expect(() =>
      createFeatureAlignmentRevision({
        id: createFeatureAlignmentRevisionId('ALNREV-2'),
        alignmentId: createFeatureAlignmentId('ALN-1'),
        featureId: FEATURE_ID,
        productId: PRODUCT_ID,
        revisionNumber: 1,
        revisionOrigin: 'ai-aligned',
        authority: 'ai-advisory',
        classification: 'implemented',
        confidence: 'high',
        rationale: 'Issue #42 is closed',
        citations: [CLOSED_ISSUE_CITATION],
        alignedFeatureRevisionId: FEATURE_REV_ID,
        alignedFeatureContentDigest: FEATURE_DIGEST,
        repositoryId: REPO_ID,
        repositorySnapshotId: SNAPSHOT_ID,
        snapshotAvailability: 'complete',
        contentDigest: sha('rev-closed-issue'),
        createdBy: SYS,
        createdByActorType: 'system',
        createdAt: NOW
      })
    ).toThrow(UngroundedAlignmentClassificationError);
  });

  it('requires non-empty gaps and suggestedDelta for ai-advisory partial and suggestedDelta for new', () => {
    expect(() =>
      createFeatureAlignmentRevision({
        id: createFeatureAlignmentRevisionId('ALNREV-P1'),
        alignmentId: createFeatureAlignmentId('ALN-1'),
        featureId: FEATURE_ID,
        productId: PRODUCT_ID,
        revisionNumber: 1,
        revisionOrigin: 'ai-aligned',
        authority: 'ai-advisory',
        classification: 'partial',
        confidence: 'medium',
        rationale: 'Partially implemented in login.ts',
        gaps: [],
        citations: [IMPL_FILE_CITATION],
        alignedFeatureRevisionId: FEATURE_REV_ID,
        alignedFeatureContentDigest: FEATURE_DIGEST,
        repositoryId: REPO_ID,
        repositorySnapshotId: SNAPSHOT_ID,
        snapshotAvailability: 'complete',
        contentDigest: sha('rev-partial-bad'),
        createdBy: SYS,
        createdByActorType: 'system',
        createdAt: NOW
      })
    ).toThrow(InvalidFeatureAlignmentError);

    const validPartial = createFeatureAlignmentRevision({
      id: createFeatureAlignmentRevisionId('ALNREV-P2'),
      alignmentId: createFeatureAlignmentId('ALN-1'),
      featureId: FEATURE_ID,
      productId: PRODUCT_ID,
      revisionNumber: 1,
      revisionOrigin: 'ai-aligned',
      authority: 'ai-advisory',
      classification: 'partial',
      confidence: 'medium',
      rationale: 'Partially implemented in login.ts',
      gaps: ['Missing SAML metadata rotation'],
      suggestedDelta: 'Add SAML metadata rotation endpoint',
      citations: [IMPL_FILE_CITATION],
      alignedFeatureRevisionId: FEATURE_REV_ID,
      alignedFeatureContentDigest: FEATURE_DIGEST,
      repositoryId: REPO_ID,
      repositorySnapshotId: SNAPSHOT_ID,
      snapshotAvailability: 'complete',
      contentDigest: sha('rev-partial-ok'),
      createdBy: SYS,
      createdByActorType: 'system',
      createdAt: NOW
    });
    expect(validPartial.classification).toBe('partial');
  });

  it('forbids ai-advisory new classification when snapshotAvailability is not complete', () => {
    for (const availability of [
      'partial',
      'inaccessible',
      'no-repository',
      'no-snapshot'
    ] as const) {
      expect(() =>
        createFeatureAlignmentRevision({
          id: createFeatureAlignmentRevisionId(`ALNREV-${availability}`),
          alignmentId: createFeatureAlignmentId('ALN-1'),
          featureId: FEATURE_ID,
          productId: PRODUCT_ID,
          revisionNumber: 1,
          revisionOrigin: 'ai-aligned',
          authority: 'ai-advisory',
          classification: 'new',
          confidence: 'medium',
          rationale: 'Not found',
          suggestedDelta: 'Build it',
          alignedFeatureRevisionId: FEATURE_REV_ID,
          alignedFeatureContentDigest: FEATURE_DIGEST,
          snapshotAvailability: availability,
          contentDigest: sha(`rev-${availability}`),
          createdBy: SYS,
          createdByActorType: 'system',
          createdAt: NOW
        })
      ).toThrow(FabricatedAbsenceClassificationError);
    }
  });

  it('requires grounded planned evidence for planned and uncertaintyReasons for unknown', () => {
    expect(() =>
      createFeatureAlignmentRevision({
        id: createFeatureAlignmentRevisionId('ALNREV-PL1'),
        alignmentId: createFeatureAlignmentId('ALN-1'),
        featureId: FEATURE_ID,
        productId: PRODUCT_ID,
        revisionNumber: 1,
        revisionOrigin: 'ai-aligned',
        authority: 'ai-advisory',
        classification: 'planned',
        confidence: 'low',
        rationale: 'Planned',
        citations: [CLOSED_ISSUE_CITATION],
        alignedFeatureRevisionId: FEATURE_REV_ID,
        alignedFeatureContentDigest: FEATURE_DIGEST,
        snapshotAvailability: 'complete',
        contentDigest: sha('rev-pl-bad'),
        createdBy: SYS,
        createdByActorType: 'system',
        createdAt: NOW
      })
    ).toThrow(UngroundedAlignmentClassificationError);

    const validPlanned = createFeatureAlignmentRevision({
      id: createFeatureAlignmentRevisionId('ALNREV-PL2'),
      alignmentId: createFeatureAlignmentId('ALN-1'),
      featureId: FEATURE_ID,
      productId: PRODUCT_ID,
      revisionNumber: 1,
      revisionOrigin: 'ai-aligned',
      authority: 'ai-advisory',
      classification: 'planned',
      confidence: 'medium',
      rationale: 'Open issue #43 tracks this capability',
      citations: [OPEN_ISSUE_CITATION],
      alignedFeatureRevisionId: FEATURE_REV_ID,
      alignedFeatureContentDigest: FEATURE_DIGEST,
      snapshotAvailability: 'complete',
      contentDigest: sha('rev-pl-ok'),
      createdBy: SYS,
      createdByActorType: 'system',
      createdAt: NOW
    });
    expect(validPlanned.classification).toBe('planned');

    expect(() =>
      createFeatureAlignmentRevision({
        id: createFeatureAlignmentRevisionId('ALNREV-U1'),
        alignmentId: createFeatureAlignmentId('ALN-1'),
        featureId: FEATURE_ID,
        productId: PRODUCT_ID,
        revisionNumber: 1,
        revisionOrigin: 'ai-aligned',
        authority: 'ai-advisory',
        classification: 'unknown',
        confidence: 'low',
        rationale: 'Cannot tell',
        uncertaintyReasons: [],
        alignedFeatureRevisionId: FEATURE_REV_ID,
        alignedFeatureContentDigest: FEATURE_DIGEST,
        snapshotAvailability: 'inaccessible',
        contentDigest: sha('rev-u-bad'),
        createdBy: SYS,
        createdByActorType: 'system',
        createdAt: NOW
      })
    ).toThrow(InvalidFeatureAlignmentError);
  });

  it('protects founder-approved alignments from non-human actors and AI re-alignment overwrites', () => {
    const rev1 = createFeatureAlignmentRevision({
      id: createFeatureAlignmentRevisionId('ALNREV-1'),
      alignmentId: createFeatureAlignmentId('ALN-1'),
      featureId: FEATURE_ID,
      productId: PRODUCT_ID,
      revisionNumber: 1,
      revisionOrigin: 'ai-aligned',
      authority: 'ai-advisory',
      classification: 'implemented',
      confidence: 'high',
      rationale: 'Observed in src/auth/login.ts',
      citations: [IMPL_FILE_CITATION],
      alignedFeatureRevisionId: FEATURE_REV_ID,
      alignedFeatureContentDigest: FEATURE_DIGEST,
      repositoryId: REPO_ID,
      repositorySnapshotId: SNAPSHOT_ID,
      pinnedCommitSha: COMMIT_SHA,
      pinnedIssuesSnapshotHash: ISSUES_HASH,
      pinnedPullRequestsSnapshotHash: PRS_HASH,
      snapshotAvailability: 'complete',
      contentDigest: sha('rev1'),
      createdBy: SYS,
      createdByActorType: 'system',
      createdAt: NOW
    });

    const record = createFeatureAlignmentRecord({
      id: createFeatureAlignmentId('ALN-1'),
      scope: SCOPE,
      featureId: FEATURE_ID,
      repositoryId: REPO_ID,
      initialRevision: rev1,
      createdBy: SYS,
      createdAt: NOW
    });

    expect(() =>
      applyFounderAlignmentReview(record, {
        action: 'approve',
        actorId: SYS,
        actorType: 'agent',
        now: NOW
      })
    ).toThrow(HumanActorRequiredForApprovalError);

    const approved = applyFounderAlignmentReview(record, {
      action: 'approve',
      actorId: ACTOR,
      actorName: 'Founder',
      actorType: 'human',
      now: NOW
    });
    expect(approved.authority).toBe('founder-approved');

    const rev2 = createFeatureAlignmentRevision({
      id: createFeatureAlignmentRevisionId('ALNREV-2'),
      alignmentId: createFeatureAlignmentId('ALN-1'),
      featureId: FEATURE_ID,
      productId: PRODUCT_ID,
      revisionNumber: 2,
      supersedesRevisionId: rev1.id,
      revisionOrigin: 'ai-aligned',
      authority: 'ai-advisory',
      classification: 'partial',
      confidence: 'medium',
      rationale: 'New snapshot shows gap',
      gaps: ['Missing MFA'],
      suggestedDelta: 'Add MFA',
      citations: [IMPL_FILE_CITATION],
      alignedFeatureRevisionId: FEATURE_REV_ID,
      alignedFeatureContentDigest: FEATURE_DIGEST,
      repositoryId: REPO_ID,
      repositorySnapshotId: SNAPSHOT_ID,
      snapshotAvailability: 'complete',
      contentDigest: sha('rev2'),
      createdBy: SYS,
      createdByActorType: 'system',
      createdAt: NOW
    });

    const withPending = applyAiRealignmentRevision(approved, rev2, { actorId: SYS, now: NOW });
    expect(withPending.activeRevisionId).toBe(rev1.id);
    expect(withPending.pendingRevisionId).toBe(rev2.id);

    const dismissed = dismissPendingAlignmentRevision(withPending, {
      actorId: ACTOR,
      actorType: 'human',
      now: NOW
    });
    expect(dismissed.pendingRevisionId).toBeUndefined();

    const applied = applyPendingAlignmentRevision(withPending, rev2, {
      actorId: ACTOR,
      actorType: 'human',
      now: NOW
    });
    expect(applied.activeRevisionId).toBe(rev2.id);
    expect(applied.pendingRevisionId).toBeUndefined();
  });

  it('evaluates live staleness across feature revision, snapshot, and repository refresh failures', () => {
    const snapshot = createRepositoryContextSnapshot({
      id: SNAPSHOT_ID,
      productId: PRODUCT_ID,
      repositoryId: REPO_ID,
      provider: 'github',
      repositorySlug: 'acme/app',
      branch: 'main',
      commitSha: COMMIT_SHA,
      sequenceNumber: 1,
      capturedAt: NOW,
      capturedBy: ACTOR,
      manifestDigest: sha('manifest'),
      manifest: {
        commitSha: COMMIT_SHA,
        selectionPolicyVersion: '1',
        treeEntryCount: 1,
        treeTruncated: false,
        omittedSecretPathCount: 0,
        collectedFiles: [
          {
            path: 'src/auth/login.ts',
            blobSha: 'b'.repeat(40),
            contentHash: sha('login-ts'),
            byteCount: 100,
            lineCount: 50,
            category: 'source',
            untrusted: true
          }
        ],
        omissions: [],
        totalBytesRead: 100,
        bounds: {
          maxTreeEntries: 1000,
          maxFiles: 100,
          maxFileBytes: 100000,
          maxTotalBytes: 1000000,
          maxTrackerItems: 100
        },
        completeness: 'complete',
        mutableMetadata: {
          capturedAt: NOW,
          issues: {
            available: true,
            itemCount: 0,
            truncated: false,
            snapshotHash: ISSUES_HASH,
            capturedAt: NOW,
            items: []
          },
          pullRequests: {
            available: true,
            itemCount: 0,
            truncated: false,
            snapshotHash: PRS_HASH,
            capturedAt: NOW,
            items: []
          }
        },
        modelMetadata: { analysisMode: 'deterministic_fallback' }
      },
      capabilityMap: {
        entries: [],
        contradictions: [],
        evidenceGaps: []
      },
      designEvidence: {
        status: 'missing',
        authorityDistinction: 'observed_repository_convention',
        designDocs: [],
        tokensAndThemes: [],
        componentLibraries: [],
        uiRoutes: [],
        visualAndInteractionTests: [],
        contradictions: [],
        missingSignals: ['No design tokens observed']
      }
    });

    const digestInput = buildFeatureAlignmentRevisionDigestInput({
      classification: 'implemented',
      confidence: 'high',
      rationale: 'Observed',
      gaps: [],
      uncertaintyReasons: [],
      citations: [IMPL_FILE_CITATION],
      disagreements: [],
      alignedFeatureRevisionId: FEATURE_REV_ID,
      alignedFeatureContentDigest: FEATURE_DIGEST,
      repositoryId: REPO_ID,
      repositorySnapshotId: SNAPSHOT_ID,
      pinnedCommitSha: COMMIT_SHA,
      pinnedIssuesSnapshotHash: ISSUES_HASH,
      pinnedPullRequestsSnapshotHash: PRS_HASH,
      snapshotAvailability: 'complete'
    });

    const rev = createFeatureAlignmentRevision({
      id: createFeatureAlignmentRevisionId('ALNREV-S1'),
      alignmentId: createFeatureAlignmentId('ALN-1'),
      featureId: FEATURE_ID,
      productId: PRODUCT_ID,
      revisionNumber: 1,
      revisionOrigin: 'ai-aligned',
      authority: 'ai-advisory',
      classification: 'implemented',
      confidence: 'high',
      rationale: 'Observed',
      citations: [IMPL_FILE_CITATION],
      alignedFeatureRevisionId: FEATURE_REV_ID,
      alignedFeatureContentDigest: FEATURE_DIGEST,
      repositoryId: REPO_ID,
      repositorySnapshotId: SNAPSHOT_ID,
      pinnedCommitSha: COMMIT_SHA,
      pinnedIssuesSnapshotHash: ISSUES_HASH,
      pinnedPullRequestsSnapshotHash: PRS_HASH,
      snapshotAvailability: 'complete',
      contentDigest: sha(digestInput),
      createdBy: SYS,
      createdByActorType: 'system',
      createdAt: NOW
    });

    const fresh = evaluateFeatureAlignmentStaleness(rev, {
      currentFeatureRevisionId: FEATURE_REV_ID,
      currentFeatureContentDigest: FEATURE_DIGEST,
      pinnedSnapshot: snapshot,
      repositoryExists: true,
      repositoryRefreshStatus: 'VERIFIED',
      latestSnapshotId: SNAPSHOT_ID
    });
    expect(fresh.isStale).toBe(false);

    const stale = evaluateFeatureAlignmentStaleness(rev, {
      currentFeatureRevisionId: createFeatureRevisionId('FREV-2'),
      currentFeatureContentDigest: sha('feature-2'),
      pinnedSnapshot: snapshot,
      repositoryExists: true,
      repositoryRefreshStatus: 'FAILED',
      latestSnapshotId: createRepositorySnapshotId('SNAP-2')
    });
    expect(stale.isStale).toBe(true);
    expect(stale.reasons).toContain('FEATURE_REVISION_CHANGED');
    expect(stale.reasons).toContain('REPOSITORY_REFRESH_FAILED');
    expect(stale.reasons).toContain('SUPERSEDED_BY_NEWER_SNAPSHOT');
  });

  it('enforces human actor for confirmed-overlap and conflict-acknowledged tracker overlap resolutions', () => {
    const link = createFeatureTrackerOverlapLink({
      id: createTrackerOverlapLinkId('OVLP-1'),
      scope: SCOPE,
      featureId: FEATURE_ID,
      repositoryId: REPO_ID,
      alignmentId: createFeatureAlignmentId('ALN-1'),
      trackerKind: 'issue',
      trackerNumber: 43,
      trackerTitle: 'Audit log export',
      trackerState: 'open',
      trackerUrl: 'https://github.com/acme/app/issues/43',
      relationshipKind: 'possible-duplicate',
      detectionSource: 'deterministic',
      similarityScore: 0.85,
      ambiguous: true,
      rationale: 'Close match',
      now: NOW
    });

    expect(() =>
      resolveFeatureTrackerOverlapLink(link, {
        resolution: 'confirmed-overlap',
        actorId: SYS,
        actorType: 'agent',
        rationale: 'Confirmed',
        now: NOW
      })
    ).toThrow(HumanActorRequiredForApprovalError);

    const resolved = resolveFeatureTrackerOverlapLink(link, {
      resolution: 'confirmed-overlap',
      actorId: ACTOR,
      actorType: 'human',
      rationale: 'Same feature',
      now: NOW
    });
    expect(resolved.status).toBe('confirmed-overlap');
    expect(resolved.version).toBe(2);
  });
});
