import { describe, it, expect } from 'vitest';
import {
  DomainError,
  InvalidSnapshotCitationError,
  LEGACY_PRODUCT_ID,
  LegacyScopeAssignmentError,
  UngroundedCapabilityClaimError,
  createInstant,
  createProduct,
  createRegisteredRepository,
  createRepositoryContextSnapshot,
  evaluateRepositorySnapshotStaleness,
  markRepositoryRefreshStale,
  recordRepositoryVerificationSuccess,
  type CreateRepositoryContextSnapshotParams,
  type RepositoryContextSnapshot
} from '../../../src/index.js';

const COMMIT_A = 'a'.repeat(40);
const COMMIT_B = 'b'.repeat(40);
const BLOB_1 = '1'.repeat(40);
const BLOB_2 = '2'.repeat(40);
const HASH_README = '1'.repeat(64);
const HASH_ROUTE = '2'.repeat(64);
const HASH_TOKENS = '3'.repeat(64);
const HASH_DESIGN = '4'.repeat(64);
const HASH_ISSUES = '5'.repeat(64);
const HASH_ISSUES_2 = '6'.repeat(64);
const HASH_PRS = '7'.repeat(64);
const HASH_PRS_2 = '8'.repeat(64);
const DIGEST_1 = '9'.repeat(64);

function buildValidParams(): CreateRepositoryContextSnapshotParams {
  const capturedAt = createInstant('2026-03-01T00:00:00.000Z');
  return {
    id: 'snap-1',
    productId: 'prod-1',
    repositoryId: 'repo-1',
    provider: 'github',
    repositorySlug: 'acme/alpha',
    branch: 'main',
    commitSha: COMMIT_A,
    sequenceNumber: 1,
    capturedAt,
    capturedBy: 'founder-1',
    manifestDigest: DIGEST_1,
    manifest: {
      commitSha: COMMIT_A,
      selectionPolicyVersion: '1.0',
      treeEntryCount: 4,
      treeTruncated: false,
      omittedSecretPathCount: 0,
      collectedFiles: [
        {
          path: 'README.md',
          blobSha: BLOB_1,
          contentHash: HASH_README,
          byteCount: 120,
          lineCount: 10,
          category: 'readme',
          untrusted: true
        },
        {
          path: 'src/routes/health.ts',
          blobSha: BLOB_2,
          contentHash: HASH_ROUTE,
          byteCount: 240,
          lineCount: 20,
          category: 'api',
          untrusted: true
        },
        {
          path: 'src/styles/tokens.css',
          blobSha: BLOB_1,
          contentHash: HASH_TOKENS,
          byteCount: 180,
          lineCount: 15,
          category: 'design_tokens',
          untrusted: true
        },
        {
          path: 'DESIGN.md',
          blobSha: BLOB_2,
          contentHash: HASH_DESIGN,
          byteCount: 90,
          lineCount: 8,
          category: 'design_doc',
          untrusted: true
        }
      ],
      omissions: [],
      totalBytesRead: 630,
      bounds: {
        maxTreeEntries: 2000,
        maxFiles: 40,
        maxFileBytes: 131072,
        maxTotalBytes: 1048576,
        maxTrackerItems: 50
      },
      completeness: 'complete',
      mutableMetadata: {
        capturedAt,
        issues: {
          available: true,
          itemCount: 1,
          truncated: false,
          snapshotHash: HASH_ISSUES,
          capturedAt,
          items: [
            {
              number: 42,
              title: 'Add billing webhook',
              state: 'open',
              labels: ['enhancement'],
              htmlUrl: 'https://github.com/acme/alpha/issues/42',
              updatedAt: capturedAt,
              untrusted: true
            }
          ]
        },
        pullRequests: {
          available: true,
          itemCount: 1,
          truncated: false,
          snapshotHash: HASH_PRS,
          capturedAt,
          items: [
            {
              number: 7,
              title: 'WIP: Billing',
              state: 'open',
              labels: [],
              htmlUrl: 'https://github.com/acme/alpha/pull/7',
              updatedAt: capturedAt,
              draft: true,
              headRef: 'feat/billing',
              baseRef: 'main',
              untrusted: true
            }
          ]
        }
      },
      modelMetadata: {
        analysisMode: 'structural_only'
      }
    },
    capabilityMap: {
      entries: [
        {
          id: 'cap-health',
          name: 'Health endpoint',
          summary: 'Exposes GET /health',
          classification: 'observed_implementation',
          authorityNotice: 'untrusted_repository_evidence',
          citations: [
            {
              kind: 'file',
              path: 'src/routes/health.ts',
              contentHash: HASH_ROUTE,
              locator: 'L1-L20',
              startLine: 1,
              endLine: 20,
              fileCategory: 'api'
            }
          ]
        },
        {
          id: 'cap-billing',
          name: 'Billing webhook',
          summary: 'Planned in issue #42',
          classification: 'planned_work',
          authorityNotice: 'untrusted_repository_evidence',
          citations: [
            {
              kind: 'issue',
              number: 42,
              title: 'Add billing webhook',
              htmlUrl: 'https://github.com/acme/alpha/issues/42',
              trackerSnapshotHash: HASH_ISSUES
            }
          ]
        }
      ],
      contradictions: [],
      evidenceGaps: []
    },
    designEvidence: {
      status: 'partial',
      authorityDistinction: 'observed_repository_convention',
      designDocs: [
        {
          path: 'DESIGN.md',
          contentHash: HASH_DESIGN,
          locator: 'L1-L8',
          startLine: 1,
          endLine: 8,
          fileCategory: 'design_doc'
        }
      ],
      tokensAndThemes: [
        {
          path: 'src/styles/tokens.css',
          contentHash: HASH_TOKENS,
          locator: 'L1-L15',
          startLine: 1,
          endLine: 15,
          fileCategory: 'design_tokens'
        }
      ],
      componentLibraries: [],
      uiRoutes: [],
      visualAndInteractionTests: [],
      contradictions: [],
      missingSignals: ['ui_routes', 'visual_and_interaction_tests']
    }
  };
}

describe('RepositoryContextSnapshot domain entity', () => {
  it('creates an immutable, grounded snapshot and rejects legacy product', () => {
    const snapshot = createRepositoryContextSnapshot(buildValidParams());
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(snapshot.id).toBe('snap-1');
    expect(snapshot.designEvidence.authorityDistinction).toBe('observed_repository_convention');

    expect(() =>
      createRepositoryContextSnapshot({
        ...buildValidParams(),
        productId: LEGACY_PRODUCT_ID
      })
    ).toThrow(LegacyScopeAssignmentError);
  });

  it('rejects observed_implementation backed only by README, DESIGN.md, or issue citations', () => {
    const base = buildValidParams();

    expect(() =>
      createRepositoryContextSnapshot({
        ...base,
        capabilityMap: {
          ...base.capabilityMap,
          entries: [
            {
              id: 'cap-readme-only',
              name: 'Claimed feature',
              summary: 'Only in README',
              classification: 'observed_implementation',
              authorityNotice: 'untrusted_repository_evidence',
              citations: [
                {
                  kind: 'file',
                  path: 'README.md',
                  contentHash: HASH_README,
                  locator: 'L1-L5',
                  startLine: 1,
                  endLine: 5,
                  fileCategory: 'readme'
                }
              ]
            }
          ]
        }
      })
    ).toThrow(UngroundedCapabilityClaimError);

    expect(() =>
      createRepositoryContextSnapshot({
        ...base,
        capabilityMap: {
          ...base.capabilityMap,
          entries: [
            {
              id: 'cap-design-only',
              name: 'Mockup feature',
              summary: 'Only in DESIGN.md',
              classification: 'observed_implementation',
              authorityNotice: 'untrusted_repository_evidence',
              citations: [
                {
                  kind: 'file',
                  path: 'DESIGN.md',
                  contentHash: HASH_DESIGN,
                  locator: 'L1-L8',
                  fileCategory: 'design_doc'
                }
              ]
            }
          ]
        }
      })
    ).toThrow(UngroundedCapabilityClaimError);
  });

  it('rejects fabricated file paths, mismatched contentHash, out-of-range lines, and unknown issues', () => {
    const base = buildValidParams();

    expect(() =>
      createRepositoryContextSnapshot({
        ...base,
        capabilityMap: {
          ...base.capabilityMap,
          entries: [
            {
              id: 'cap-bad-path',
              name: 'Ghost',
              summary: 'Nonexistent file',
              classification: 'intended_behavior',
              authorityNotice: 'untrusted_repository_evidence',
              citations: [
                {
                  kind: 'file',
                  path: 'src/ghost.ts',
                  contentHash: HASH_ROUTE,
                  locator: 'L1',
                  fileCategory: 'source'
                }
              ]
            }
          ]
        }
      })
    ).toThrow(InvalidSnapshotCitationError);

    expect(() =>
      createRepositoryContextSnapshot({
        ...base,
        capabilityMap: {
          ...base.capabilityMap,
          entries: [
            {
              id: 'cap-mismatched-category',
              name: 'Spoofed category',
              summary: 'README cited with source fileCategory',
              classification: 'observed_implementation',
              authorityNotice: 'untrusted_repository_evidence',
              citations: [
                {
                  kind: 'file',
                  path: 'README.md',
                  contentHash: HASH_README,
                  locator: 'L1-L5',
                  startLine: 1,
                  endLine: 5,
                  fileCategory: 'source'
                }
              ]
            }
          ]
        }
      })
    ).toThrow(InvalidSnapshotCitationError);

    expect(() =>
      createRepositoryContextSnapshot({
        ...base,
        capabilityMap: {
          ...base.capabilityMap,
          entries: [
            {
              id: 'cap-bad-lines',
              name: 'Out of range',
              summary: 'Line 99',
              classification: 'observed_implementation',
              authorityNotice: 'untrusted_repository_evidence',
              citations: [
                {
                  kind: 'file',
                  path: 'src/routes/health.ts',
                  contentHash: HASH_ROUTE,
                  locator: 'L1-L99',
                  startLine: 1,
                  endLine: 99,
                  fileCategory: 'api'
                }
              ]
            }
          ]
        }
      })
    ).toThrow(InvalidSnapshotCitationError);

    expect(() =>
      createRepositoryContextSnapshot({
        ...base,
        capabilityMap: {
          ...base.capabilityMap,
          entries: [
            {
              id: 'cap-bad-issue',
              name: 'Unknown issue',
              summary: 'Issue 999',
              classification: 'planned_work',
              authorityNotice: 'untrusted_repository_evidence',
              citations: [
                {
                  kind: 'issue',
                  number: 999,
                  title: 'Ghost',
                  htmlUrl: 'https://github.com/acme/alpha/issues/999',
                  trackerSnapshotHash: HASH_ISSUES
                }
              ]
            }
          ]
        }
      })
    ).toThrow(InvalidSnapshotCitationError);
  });

  it('enforces designEvidence conditional status invariants', () => {
    const base = buildValidParams();

    // DESIGN.md alone cannot be 'present'
    expect(() =>
      createRepositoryContextSnapshot({
        ...base,
        designEvidence: {
          status: 'present',
          authorityDistinction: 'observed_repository_convention',
          designDocs: base.designEvidence.designDocs,
          tokensAndThemes: [],
          componentLibraries: [],
          uiRoutes: [],
          visualAndInteractionTests: [],
          contradictions: [],
          missingSignals: []
        }
      })
    ).toThrow(DomainError);

    // Non-empty contradictions forces 'contradictory'
    expect(() =>
      createRepositoryContextSnapshot({
        ...base,
        designEvidence: {
          ...base.designEvidence,
          status: 'partial',
          contradictions: ['DESIGN.md specifies Chakra UI but package.json uses Tailwind']
        }
      })
    ).toThrow(DomainError);

    // Empty signals requires 'missing' and non-empty missingSignals
    const missing = createRepositoryContextSnapshot({
      ...base,
      designEvidence: {
        status: 'missing',
        authorityDistinction: 'observed_repository_convention',
        designDocs: [],
        tokensAndThemes: [],
        componentLibraries: [],
        uiRoutes: [],
        visualAndInteractionTests: [],
        contradictions: [],
        missingSignals: ['design_docs', 'tokens_and_themes', 'component_libraries']
      }
    });
    expect(missing.designEvidence.status).toBe('missing');
  });

  it('enforces tracker summary conditional consistency and manifest completeness', () => {
    const base = buildValidParams();

    // unavailable tracker without tracker_unavailable omission throws
    expect(() =>
      createRepositoryContextSnapshot({
        ...base,
        manifest: {
          ...base.manifest,
          completeness: 'partial',
          mutableMetadata: {
            ...base.manifest.mutableMetadata,
            issues: {
              available: false,
              itemCount: 0,
              truncated: false,
              capturedAt: base.capturedAt!,
              unavailableReason: '403 forbidden',
              items: []
            }
          }
        },
        capabilityMap: {
          ...base.capabilityMap,
          entries: [base.capabilityMap.entries[0]!]
        }
      })
    ).toThrow(DomainError);
  });

  it('evaluates staleness across commit SHA, issues hash, PRs hash, supersession, and repository stale flag', () => {
    const snapshot: RepositoryContextSnapshot = createRepositoryContextSnapshot(buildValidParams());

    expect(
      evaluateRepositorySnapshotStaleness(snapshot, {
        observedCommitSha: COMMIT_A,
        observedIssuesSnapshotHash: HASH_ISSUES,
        observedPullRequestsSnapshotHash: HASH_PRS,
        latestSnapshotId: 'snap-1',
        repositoryRefreshStatus: 'VERIFIED'
      })
    ).toEqual({ isStale: false, reasons: [] });

    const drifted = evaluateRepositorySnapshotStaleness(snapshot, {
      observedCommitSha: COMMIT_B,
      observedIssuesSnapshotHash: HASH_ISSUES_2,
      observedPullRequestsSnapshotHash: HASH_PRS_2,
      latestSnapshotId: 'snap-2',
      repositoryRefreshStatus: 'STALE'
    });
    expect(drifted.isStale).toBe(true);
    expect(drifted.reasons).toEqual([
      'COMMIT_SHA_CHANGED',
      'ISSUES_METADATA_CHANGED',
      'PULL_REQUESTS_METADATA_CHANGED',
      'SUPERSEDED_BY_NEWER_SNAPSHOT'
    ]);

    const markedStale = evaluateRepositorySnapshotStaleness(snapshot, {
      repositoryRefreshStatus: 'STALE'
    });
    expect(markedStale).toEqual({ isStale: true, reasons: ['REPOSITORY_MARKED_STALE'] });
  });

  it('persists and clears lastObserved* staleness fields on RegisteredRepository', () => {
    const product = createProduct({
      id: 'prod-1',
      name: 'Alpha',
      slug: 'alpha',
      createdBy: 'founder-1'
    });
    const repo = createRegisteredRepository(
      {
        id: 'repo-1',
        productId: 'prod-1',
        provider: 'github',
        repositorySlug: 'acme/alpha',
        registeredBy: 'founder-1'
      },
      product
    );

    const stale = markRepositoryRefreshStale(repo, {
      observedCommitSha: COMMIT_B,
      observedIssuesSnapshotHash: HASH_ISSUES_2,
      observedPullRequestsSnapshotHash: HASH_PRS_2,
      markedAt: createInstant('2026-03-02T00:00:00.000Z')
    });
    expect(stale.refreshStatus).toBe('STALE');
    expect(stale.lastObservedCommitSha).toBe(COMMIT_B);
    expect(stale.lastObservedIssuesSnapshotHash).toBe(HASH_ISSUES_2);
    expect(stale.lastObservedPullRequestsSnapshotHash).toBe(HASH_PRS_2);

    const verified = recordRepositoryVerificationSuccess(stale, {
      externalRepositoryId: '123',
      defaultBranch: 'main',
      visibility: 'private',
      commitSha: COMMIT_B
    });
    expect(verified.refreshStatus).toBe('VERIFIED');
    expect(verified.lastObservedCommitSha).toBeUndefined();
    expect(verified.lastObservedIssuesSnapshotHash).toBeUndefined();
    expect(verified.lastObservedPullRequestsSnapshotHash).toBeUndefined();
    expect(verified.lastStalenessCheckedAt).toBeUndefined();
  });
});
