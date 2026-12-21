import { describe, expect, it } from 'vitest';
import {
  CrossScopeOwnershipError,
  DEFAULT_CONTEXT_ASSEMBLY_BOUNDS,
  DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
  DomainError,
  LEGACY_PRODUCT_SCOPE,
  LegacyScopeAssignmentError,
  RequiredContextBudgetExceededError,
  RequiredContextUnavailableError,
  buildCanonicalContextHashInput,
  createActorId,
  createContextManifest,
  createDesignArtifact,
  createDesignArtifactId,
  createDesignArtifactRevision,
  createDesignArtifactRevisionId,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createProductId,
  createProductScope,
  createRegisteredRepository,
  createRegisteredRepositoryId,
  createRepositoryContextSnapshot,
  createRepositorySnapshotId,
  createSourceId,
  createSourceRevision,
  createSourceRevisionId,
  evaluateContextManifestStaleness,
  scoreContextCandidatesDeterministically,
  truncateUtf8ToByteBudget,
  validateContextAssemblyBounds
} from '../../../src/index.js';

const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);
const HASH_C = 'c'.repeat(64);
const NOW_INSTANT = createInstant('2026-01-01T00:00:00.000Z');
const ACTOR_ID = createActorId('actor-1');
const PRODUCT_ID = createProductId('prod-1');
const INIT_ID = createInitiativeId('init-1');
const PRODUCT_SCOPE = createProductScope(PRODUCT_ID);
const INIT_SCOPE = createInitiativeScope(PRODUCT_ID, INIT_ID);

describe('ContextManifest domain model', () => {
  it('creates a valid no-design manifest and enforces completeness invariant', () => {
    const manifest = createContextManifest({
      id: 'ctx-1',
      productId: PRODUCT_ID,
      scope: PRODUCT_SCOPE,
      operationType: 'requirements-compile',
      createdBy: ACTOR_ID,
      contextHash: HASH_A,
      bounds: DEFAULT_CONTEXT_ASSEMBLY_BOUNDS,
      modelRuntime: {
        requestedMode: 'deterministic',
        effectiveMode: 'deterministic',
        advisoryApplied: false,
        recordedAt: NOW_INSTANT
      },
      sources: [
        {
          sourceId: createSourceId('src-1'),
          revisionId: createSourceRevisionId('rev-1'),
          revisionNumber: 1,
          sourceType: 'knowledge-document',
          category: 'business-strategy',
          title: 'Vision',
          scope: PRODUCT_SCOPE,
          contentHash: HASH_B,
          locator: 'source:src-1@r1',
          required: true,
          relevanceScore: 1000,
          selectionRationale: 'Required by caller.',
          authorityClassification: 'untrusted-product-evidence',
          truncated: false,
          includedByteCount: 120,
          originalByteCount: 120
        }
      ],
      designContext: {
        hasDesignArtifacts: false,
        requireDesignArtifacts: false,
        pinnedArtifacts: [],
        visualInspectionDisclosure: DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
        conflicts: []
      },
      exclusions: [],
      truncations: []
    });

    expect(manifest.completeness).toBe('complete');
    expect(manifest.totalIncludedBytes).toBe(120);
    expect(manifest.designContext.hasDesignArtifacts).toBe(false);
    expect(manifest.designContext.visualInspectionDisclosure.imageAnalysisSupported).toBe(false);
  });

  it('rejects legacy scope and cross-initiative source leaks', () => {
    expect(() =>
      createContextManifest({
        id: 'ctx-legacy',
        productId: LEGACY_PRODUCT_SCOPE.productId,
        scope: LEGACY_PRODUCT_SCOPE,
        operationType: 'discovery',
        createdBy: ACTOR_ID,
        contextHash: HASH_A,
        bounds: DEFAULT_CONTEXT_ASSEMBLY_BOUNDS,
        modelRuntime: {
          requestedMode: 'deterministic',
          effectiveMode: 'deterministic',
          advisoryApplied: false,
          recordedAt: NOW_INSTANT
        },
        sources: [],
        designContext: {
          hasDesignArtifacts: false,
          requireDesignArtifacts: false,
          pinnedArtifacts: [],
          visualInspectionDisclosure: DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
          conflicts: []
        },
        exclusions: [],
        truncations: []
      })
    ).toThrow(LegacyScopeAssignmentError);

    const otherInitScope = createInitiativeScope(PRODUCT_ID, 'init-other');
    expect(() =>
      createContextManifest({
        id: 'ctx-cross',
        productId: PRODUCT_ID,
        scope: INIT_SCOPE,
        operationType: 'discovery',
        createdBy: ACTOR_ID,
        contextHash: HASH_A,
        bounds: DEFAULT_CONTEXT_ASSEMBLY_BOUNDS,
        modelRuntime: {
          requestedMode: 'deterministic',
          effectiveMode: 'deterministic',
          advisoryApplied: false,
          recordedAt: NOW_INSTANT
        },
        sources: [
          {
            sourceId: createSourceId('src-other'),
            revisionId: createSourceRevisionId('rev-other'),
            revisionNumber: 1,
            sourceType: 'knowledge-document',
            title: 'Other Init Doc',
            scope: otherInitScope,
            contentHash: HASH_B,
            locator: 'source:src-other@r1',
            required: false,
            relevanceScore: 50,
            selectionRationale: 'Test',
            authorityClassification: 'untrusted-product-evidence',
            truncated: false,
            includedByteCount: 10,
            originalByteCount: 10
          }
        ],
        designContext: {
          hasDesignArtifacts: false,
          requireDesignArtifacts: false,
          pinnedArtifacts: [],
          visualInspectionDisclosure: DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
          conflicts: []
        },
        exclusions: [],
        truncations: []
      })
    ).toThrow(CrossScopeOwnershipError);
  });

  it('rejects silent truncation of required sources and missing fallback reason', () => {
    expect(() =>
      createContextManifest({
        id: 'ctx-trunc-req',
        productId: PRODUCT_ID,
        scope: PRODUCT_SCOPE,
        operationType: 'requirements-compile',
        createdBy: ACTOR_ID,
        contextHash: HASH_A,
        bounds: DEFAULT_CONTEXT_ASSEMBLY_BOUNDS,
        modelRuntime: {
          requestedMode: 'deterministic',
          effectiveMode: 'deterministic',
          advisoryApplied: false,
          recordedAt: NOW_INSTANT
        },
        sources: [
          {
            sourceId: createSourceId('src-1'),
            revisionId: createSourceRevisionId('rev-1'),
            revisionNumber: 1,
            sourceType: 'knowledge-document',
            title: 'Required Doc',
            scope: PRODUCT_SCOPE,
            contentHash: HASH_B,
            locator: 'source:src-1@r1',
            required: true,
            relevanceScore: 1000,
            selectionRationale: 'Required',
            authorityClassification: 'untrusted-product-evidence',
            truncated: true,
            includedByteCount: 50,
            originalByteCount: 100
          }
        ],
        designContext: {
          hasDesignArtifacts: false,
          requireDesignArtifacts: false,
          pinnedArtifacts: [],
          visualInspectionDisclosure: DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
          conflicts: []
        },
        exclusions: [],
        truncations: []
      })
    ).toThrow(RequiredContextBudgetExceededError);

    expect(() =>
      createContextManifest({
        id: 'ctx-fallback-missing-reason',
        productId: PRODUCT_ID,
        scope: PRODUCT_SCOPE,
        operationType: 'requirements-compile',
        createdBy: ACTOR_ID,
        contextHash: HASH_A,
        bounds: DEFAULT_CONTEXT_ASSEMBLY_BOUNDS,
        modelRuntime: {
          requestedMode: 'advisory',
          effectiveMode: 'deterministic',
          advisoryApplied: false,
          recordedAt: NOW_INSTANT
        },
        sources: [],
        designContext: {
          hasDesignArtifacts: false,
          requireDesignArtifacts: false,
          pinnedArtifacts: [],
          visualInspectionDisclosure: DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
          conflicts: []
        },
        exclusions: [],
        truncations: []
      })
    ).toThrow(DomainError);
  });

  it('rejects requireDesignArtifacts=true when no design artifacts are pinned', () => {
    expect(() =>
      createContextManifest({
        id: 'ctx-req-design',
        productId: PRODUCT_ID,
        scope: PRODUCT_SCOPE,
        operationType: 'requirements-compile',
        createdBy: ACTOR_ID,
        contextHash: HASH_A,
        bounds: DEFAULT_CONTEXT_ASSEMBLY_BOUNDS,
        modelRuntime: {
          requestedMode: 'deterministic',
          effectiveMode: 'deterministic',
          advisoryApplied: false,
          recordedAt: NOW_INSTANT
        },
        sources: [],
        designContext: {
          hasDesignArtifacts: false,
          requireDesignArtifacts: true,
          pinnedArtifacts: [],
          visualInspectionDisclosure: DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
          conflicts: []
        },
        exclusions: [],
        truncations: []
      })
    ).toThrow(RequiredContextUnavailableError);
  });

  it('evaluates source, repository snapshot, and design staleness accurately', () => {
    const srcId = createSourceId('src-1');
    const rev1Id = createSourceRevisionId('rev-1');
    const rev2Id = createSourceRevisionId('rev-2');
    const repoId = createRegisteredRepositoryId('repo-1');
    const snap1Id = createRepositorySnapshotId('snap-1');
    const snap2Id = createRepositorySnapshotId('snap-2');
    const designId = createDesignArtifactId('design-1');
    const designRev1Id = createDesignArtifactRevisionId('drev-1');
    const designRev2Id = createDesignArtifactRevisionId('drev-2');

    const repo = createRegisteredRepository({
      id: repoId,
      productId: PRODUCT_ID,
      provider: 'github',
      repositorySlug: 'acme/app',
      defaultBranch: 'main',
      externalRepositoryId: 'ext-1',
      accessMode: 'read-only',
      registeredBy: ACTOR_ID,
      lastObservedCommitSha: '2222222222222222222222222222222222222222',
      lastObservedIssuesSnapshotHash: HASH_C,
      refreshStatus: 'STALE'
    });

    const snap1 = createRepositoryContextSnapshot({
      id: snap1Id,
      productId: PRODUCT_ID,
      repositoryId: repoId,
      provider: 'github',
      repositorySlug: 'acme/app',
      branch: 'main',
      commitSha: '1111111111111111111111111111111111111111',
      sequenceNumber: 1,
      capturedBy: ACTOR_ID,
      manifestDigest: HASH_A,
      manifest: {
        selectionPolicyVersion: '1.0',
        treeEntryCount: 0,
        omittedSecretPathCount: 0,
        totalBytesRead: 0,
        commitSha: '1111111111111111111111111111111111111111',
        treeTruncated: false,
        completeness: 'complete',
        bounds: {
          maxFiles: 100,
          maxTotalBytes: 1024 * 1024,
          maxFileBytes: 64 * 1024,
          maxTreeEntries: 100,
          maxTrackerItems: 20
        },
        collectedFiles: [],
        omissions: [],
        mutableMetadata: {
          capturedAt: NOW_INSTANT,
          issues: {
            available: true,
            itemCount: 0,
            truncated: false,
            capturedAt: NOW_INSTANT,
            snapshotHash: HASH_A,
            items: []
          },
          pullRequests: {
            available: true,
            itemCount: 0,
            truncated: false,
            capturedAt: NOW_INSTANT,
            snapshotHash: HASH_A,
            items: []
          }
        },
        modelMetadata: { analysisMode: 'structural_only' }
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
        missingSignals: ['none']
      }
    });

    const designArtifact = createDesignArtifact({
      id: designId,
      scope: PRODUCT_SCOPE,
      artifactKind: 'product-design-system',
      title: 'Design System',
      companionSourceId: createSourceId('comp-1'),
      activeRevisionId: designRev2Id,
      latestRevisionNumber: 2,
      createdBy: ACTOR_ID
    });

    const designRev2 = createDesignArtifactRevision({
      id: designRev2Id,
      designArtifactId: designId,
      scope: PRODUCT_SCOPE,
      artifactKind: 'product-design-system',
      revision: 2,
      supersedes: designRev1Id,
      companionSourceRevisionId: createSourceRevisionId('comp-rev-2'),
      manifestDigest: HASH_B,
      sourceAttribution: { sourceTool: 'claude-design' },
      assets: [
        {
          assetId: 'asset-1',
          relativePath: 'tokens.md',
          assetRole: 'design-rules',
          mimeType: 'text/markdown',
          byteCount: 20,
          contentHash: HASH_B,
          objectKey: 'design/tokens.md'
        }
      ],
      screens: [],
      evidenceLocators: [],
      createdBy: ACTOR_ID
    });

    const manifest = createContextManifest({
      id: 'ctx-stale',
      productId: PRODUCT_ID,
      scope: PRODUCT_SCOPE,
      operationType: 'requirements-compile',
      createdBy: ACTOR_ID,
      contextHash: HASH_A,
      bounds: DEFAULT_CONTEXT_ASSEMBLY_BOUNDS,
      modelRuntime: {
        requestedMode: 'deterministic',
        effectiveMode: 'deterministic',
        advisoryApplied: false,
        recordedAt: NOW_INSTANT
      },
      sources: [
        {
          sourceId: srcId,
          revisionId: rev1Id,
          revisionNumber: 1,
          sourceType: 'knowledge-document',
          title: 'Vision',
          scope: PRODUCT_SCOPE,
          contentHash: HASH_A,
          locator: 'source:src-1@r1',
          required: false,
          relevanceScore: 70,
          selectionRationale: 'Scored',
          authorityClassification: 'untrusted-product-evidence',
          truncated: false,
          includedByteCount: 10,
          originalByteCount: 10
        }
      ],
      repositorySnapshot: {
        repositoryId: repoId,
        snapshotId: snap1Id,
        sequenceNumber: 1,
        provider: 'github',
        repositorySlug: 'acme/app',
        branch: 'main',
        commitSha: '1111111111111111111111111111111111111111',
        manifestDigest: HASH_A,
        completeness: 'complete',
        authorityClassification: 'untrusted-repository-evidence',
        required: false,
        selectionRationale: 'Latest',
        includedFiles: [],
        includedByteCount: 0,
        omittedFileCount: 0,
        capabilitiesSummary: 'none'
      },
      designContext: {
        hasDesignArtifacts: true,
        requireDesignArtifacts: false,
        pinnedArtifacts: [
          {
            designArtifactId: designId,
            revisionId: designRev1Id,
            revisionNumber: 1,
            artifactKind: 'product-design-system',
            applicability: 'product-default',
            title: 'Design System',
            manifestDigest: HASH_A,
            companionSourceRevisionId: createSourceRevisionId('comp-rev-1'),
            required: false,
            selectionRationale: 'Active',
            visualIntentStatus: 'PROPOSED_REFERENCE',
            authorityClassification: 'proposed-visual-reference',
            sourceAttribution: { sourceTool: 'claude-design' },
            screens: [],
            evidenceLocators: [],
            includedTextAssets: [],
            referencedBinaryAssets: []
          }
        ],
        visualInspectionDisclosure: DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
        conflicts: []
      },
      exclusions: [],
      truncations: []
    });

    const staleness = evaluateContextManifestStaleness({
      manifest,
      currentSourcesById: new Map([
        [
          srcId,
          {
            id: srcId,
            sourceType: 'knowledge-document',
            title: 'Vision',
            scope: PRODUCT_SCOPE,
            lifecycleState: 'ACTIVE',
            activeRevisionId: rev2Id
          }
        ]
      ]),
      currentActiveSourceRevisionsById: new Map([
        [
          rev2Id,
          createSourceRevision({
            id: rev2Id,
            sourceId: srcId,
            revision: 2,
            contentHash: HASH_B
          })
        ]
      ]),
      currentRepository: repo,
      pinnedRepositorySnapshot: snap1,
      latestRepositorySnapshot: { ...snap1, id: snap2Id, sequenceNumber: 2 },
      currentDesignArtifacts: [designArtifact],
      currentDesignRevisionsById: new Map([[designRev2Id, designRev2]])
    });

    expect(staleness.isStale).toBe(true);
    expect(staleness.staleSources[0]?.cause).toBe('SOURCE_REVISION_SUPERSEDED');
    expect(staleness.repositoryStaleness?.isStale).toBe(true);
    expect(staleness.repositoryStaleness?.reasons).toContain('COMMIT_SHA_CHANGED');
    expect(staleness.repositoryStaleness?.reasons).toContain('ISSUES_METADATA_CHANGED');
    expect(staleness.repositoryStaleness?.reasons).toContain('SUPERSEDED_BY_NEWER_SNAPSHOT');
    expect(staleness.designStaleness.isStale).toBe(true);
    expect(staleness.designStaleness.reasons).toContain('superseded-by-newer-revision');
  });

  it('provides deterministic scoring, UTF-8 safe truncation, and canonical hash input', () => {
    const bounds = validateContextAssemblyBounds({ maxTotalBytes: 4096 });
    expect(bounds.maxTotalBytes).toBe(4096);

    const scored = scoreContextCandidatesDeterministically(
      [
        { id: 'b', title: 'Other notes', category: 'other', isInitiativeScoped: false },
        {
          id: 'a',
          title: 'Onboarding flow',
          category: 'feature-intent',
          isInitiativeScoped: true
        }
      ],
      { preferInitiativeScope: true, focusQuery: 'onboarding' }
    );
    expect(scored[0]?.id).toBe('a');

    const truncated = truncateUtf8ToByteBudget('Hello 😀 world', 8);
    expect(truncated.truncated).toBe(true);
    expect(Buffer.byteLength(truncated.text, 'utf8')).toBeLessThanOrEqual(8);

    const canonical = buildCanonicalContextHashInput({
      productId: PRODUCT_ID,
      scope: PRODUCT_SCOPE,
      operationType: 'discovery',
      bounds,
      sources: [],
      designContext: {
        hasDesignArtifacts: false,
        requireDesignArtifacts: false,
        pinnedArtifacts: [],
        visualInspectionDisclosure: DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
        conflicts: []
      },
      exclusions: [],
      truncations: []
    });
    expect(canonical).toContain(PRODUCT_ID);
  });
});
