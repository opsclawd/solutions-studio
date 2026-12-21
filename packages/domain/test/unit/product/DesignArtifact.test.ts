import { describe, expect, it } from 'vitest';
import {
  approveDesignVisualIntent,
  archiveDesignArtifact,
  assertUniqueDesignAssetPaths,
  buildDesignEvidenceLocators,
  createAuthenticatedActor,
  createDesignArtifact,
  createDesignArtifactRevision,
  createInitiativeScope,
  createProductScope,
  DesignPackageValidationError,
  evaluateDesignAlignmentAndConflicts,
  HumanActorRequiredForApprovalError,
  InvalidScopeError,
  LEGACY_PRODUCT_SCOPE,
  LegacyScopeAssignmentError,
  resolveDesignContextBundle,
  UnsafeDesignPathError,
  validateDesignRelativePath
} from '../../../src/index.js';

const SHA_A = 'a'.repeat(64);
const SHA_B = 'b'.repeat(64);
const SHA_C = 'c'.repeat(64);

const founderActor = createAuthenticatedActor({
  id: 'actor-founder-1',
  name: 'Founder',
  actorType: 'human',
  capabilities: ['product:manage']
});

const agentActor = createAuthenticatedActor({
  id: 'actor-agent-1',
  name: 'Agent',
  actorType: 'agent',
  capabilities: ['product:manage']
});

describe('DesignArtifact domain model', () => {
  it('rejects unsafe relative paths and case-insensitive duplicates', () => {
    expect(validateDesignRelativePath('screens/home.png')).toBe('screens/home.png');
    expect(() => validateDesignRelativePath('../secret.txt')).toThrow(UnsafeDesignPathError);
    expect(() => validateDesignRelativePath('/etc/passwd')).toThrow(UnsafeDesignPathError);
    expect(() => validateDesignRelativePath('C:\\foo.png')).toThrow(UnsafeDesignPathError);
    expect(() => validateDesignRelativePath('screens\\home.png')).toThrow(UnsafeDesignPathError);
    expect(() => assertUniqueDesignAssetPaths(['screens/Home.png', 'screens/home.png'])).toThrow(
      DesignPackageValidationError
    );
  });

  it('enforces scope and conditional override/pin invariants', () => {
    const productScope = createProductScope('prod-1');
    const initScope = createInitiativeScope('prod-1', 'init-1');

    expect(() =>
      createDesignArtifact({
        id: 'des-legacy',
        scope: LEGACY_PRODUCT_SCOPE,
        artifactKind: 'product-design-system',
        title: 'Legacy',
        companionSourceId: 'src-1',
        createdBy: 'actor-1'
      })
    ).toThrow(LegacyScopeAssignmentError);

    expect(() =>
      createDesignArtifact({
        id: 'des-bad-scope',
        scope: initScope,
        artifactKind: 'product-design-system',
        title: 'Wrong scope',
        companionSourceId: 'src-1',
        createdBy: 'actor-1'
      })
    ).toThrow(InvalidScopeError);

    expect(() =>
      createDesignArtifactRevision({
        id: 'desrev-1',
        designArtifactId: 'des-1',
        scope: productScope,
        artifactKind: 'product-design-system',
        revision: 1,
        companionSourceRevisionId: 'srcrev-1',
        manifestDigest: SHA_A,
        sourceAttribution: { sourceTool: 'claude-design' },
        overrideDeclaration: { declaresOverride: true, rationale: 'bad', overriddenRefs: ['x'] },
        assets: [
          {
            assetId: 'da-1',
            relativePath: 'DESIGN.md',
            assetRole: 'design-rules',
            mimeType: 'text/markdown',
            byteCount: 10,
            contentHash: SHA_B,
            objectKey: 'products/prod-1/objects/design/sha256/' + SHA_B
          }
        ],
        screens: [],
        createdBy: 'actor-1'
      })
    ).toThrow(InvalidScopeError);

    expect(() =>
      createDesignArtifactRevision({
        id: 'desrev-2',
        designArtifactId: 'des-2',
        scope: initScope,
        artifactKind: 'initiative-design-package',
        revision: 1,
        companionSourceRevisionId: 'srcrev-2',
        manifestDigest: SHA_A,
        sourceAttribution: { sourceTool: 'google-stitch' },
        overrideDeclaration: { declaresOverride: true, rationale: 'Override', overriddenRefs: [] },
        assets: [
          {
            assetId: 'da-1',
            relativePath: 'screen.png',
            assetRole: 'screenshot',
            mimeType: 'image/png',
            byteCount: 100,
            contentHash: SHA_B,
            objectKey: 'products/prod-1/initiatives/init-1/design/sha256/' + SHA_B
          }
        ],
        screens: [],
        createdBy: 'actor-1'
      })
    ).toThrow(DesignPackageValidationError);
  });

  it('builds deterministic file, screen, and region locators', () => {
    const locators = buildDesignEvidenceLocators({
      designArtifactId: 'des-1',
      revision: 2,
      assets: [
        { relativePath: 'screens/login.png', contentHash: SHA_A },
        { relativePath: 'DESIGN.md', contentHash: SHA_B }
      ],
      screens: [
        {
          screenId: 'login',
          label: 'Login',
          assetPaths: ['screens/login.png'],
          regions: [{ regionRef: 'cta-button', assetPath: 'screens/login.png' }]
        }
      ]
    });
    expect(locators.map((l) => l.locator)).toEqual([
      'design:des-1@r2:file:DESIGN.md',
      'design:des-1@r2:file:screens/login.png',
      'design:des-1@r2:screen:login',
      'design:des-1@r2:screen:login#region:cta-button'
    ]);
  });

  it('requires human actor for visual intent approval and supersedes prior approved revision', () => {
    const scope = createProductScope('prod-1');
    const art = createDesignArtifact({
      id: 'des-1',
      scope,
      artifactKind: 'product-design-system',
      title: 'System',
      companionSourceId: 'src-1',
      activeRevisionId: 'desrev-2',
      approvedRevisionId: 'desrev-1',
      latestRevisionNumber: 2,
      createdBy: 'actor-founder-1'
    });
    const rev1 = createDesignArtifactRevision({
      id: 'desrev-1',
      designArtifactId: 'des-1',
      scope,
      artifactKind: 'product-design-system',
      revision: 1,
      companionSourceRevisionId: 'srcrev-1',
      manifestDigest: SHA_A,
      sourceAttribution: { sourceTool: 'claude-design' },
      assets: [
        {
          assetId: 'da-1',
          relativePath: 'DESIGN.md',
          assetRole: 'design-rules',
          mimeType: 'text/markdown',
          byteCount: 10,
          contentHash: SHA_B,
          objectKey: 'products/prod-1/objects/design/sha256/' + SHA_B
        }
      ],
      screens: [],
      visualIntentStatus: 'APPROVED_VISUAL_INTENT',
      approvalRecord: {
        approvedBy: founderActor.id,
        approvedByName: founderActor.name,
        approvedAt: '2026-01-01T00:00:00.000Z' as never,
        rationale: 'Initial',
        exactRevisionId: 'desrev-1' as never,
        exactManifestDigest: SHA_A,
        scopeBoundaryAck: 'visual-intent-only'
      },
      createdBy: 'actor-founder-1'
    });
    const rev2 = createDesignArtifactRevision({
      id: 'desrev-2',
      designArtifactId: 'des-1',
      scope,
      artifactKind: 'product-design-system',
      revision: 2,
      supersedes: 'desrev-1',
      companionSourceRevisionId: 'srcrev-2',
      manifestDigest: SHA_C,
      sourceAttribution: { sourceTool: 'claude-design' },
      assets: rev1.assets,
      screens: [],
      createdBy: 'actor-founder-1'
    });

    expect(() =>
      approveDesignVisualIntent({
        artifact: art,
        targetRevision: rev2,
        previouslyApprovedRevision: rev1,
        actor: agentActor,
        rationale: 'Auto approve'
      })
    ).toThrow(HumanActorRequiredForApprovalError);

    const approved = approveDesignVisualIntent({
      artifact: art,
      targetRevision: rev2,
      previouslyApprovedRevision: rev1,
      actor: founderActor,
      rationale: 'Looks good'
    });
    expect(approved.approvedRevision.visualIntentStatus).toBe('APPROVED_VISUAL_INTENT');
    expect(approved.supersededRevision?.visualIntentStatus).toBe('SUPERSEDED');
    expect(approved.artifact.approvedRevisionId).toBe('desrev-2');

    const archived = archiveDesignArtifact({
      artifact: approved.artifact,
      actorId: founderActor.id,
      rationale: 'Retired'
    });
    expect(archived.lifecycleState).toBe('ARCHIVED');
  });

  it('detects undeclared rule overlap, pinned supersession, and resolves bounded context + no-design path', () => {
    const productScope = createProductScope('prod-1');
    const initScope = createInitiativeScope('prod-1', 'init-1');

    const sysArt = createDesignArtifact({
      id: 'des-sys',
      scope: productScope,
      artifactKind: 'product-design-system',
      title: 'Product System',
      companionSourceId: 'src-sys',
      activeRevisionId: 'desrev-sys-2',
      latestRevisionNumber: 2,
      createdBy: 'actor-1'
    });
    const sysRev1 = createDesignArtifactRevision({
      id: 'desrev-sys-1',
      designArtifactId: 'des-sys',
      scope: productScope,
      artifactKind: 'product-design-system',
      revision: 1,
      companionSourceRevisionId: 'srcrev-sys-1',
      manifestDigest: SHA_A,
      sourceAttribution: { sourceTool: 'claude-design' },
      assets: [
        {
          assetId: 'da-1',
          relativePath: 'DESIGN.md',
          assetRole: 'design-rules',
          mimeType: 'text/markdown',
          byteCount: 20,
          contentHash: SHA_A,
          objectKey: 'products/prod-1/objects/design/sha256/' + SHA_A
        }
      ],
      screens: [],
      createdBy: 'actor-1'
    });
    const sysRev2 = createDesignArtifactRevision({
      id: 'desrev-sys-2',
      designArtifactId: 'des-sys',
      scope: productScope,
      artifactKind: 'product-design-system',
      revision: 2,
      supersedes: 'desrev-sys-1',
      companionSourceRevisionId: 'srcrev-sys-2',
      manifestDigest: SHA_B,
      sourceAttribution: { sourceTool: 'claude-design' },
      assets: sysRev1.assets,
      screens: [],
      createdBy: 'actor-1'
    });

    const pkgArt = createDesignArtifact({
      id: 'des-pkg',
      scope: initScope,
      artifactKind: 'initiative-design-package',
      title: 'Checkout Package',
      companionSourceId: 'src-pkg',
      activeRevisionId: 'desrev-pkg-1',
      latestRevisionNumber: 1,
      createdBy: 'actor-1'
    });
    const pkgRev1 = createDesignArtifactRevision({
      id: 'desrev-pkg-1',
      designArtifactId: 'des-pkg',
      scope: initScope,
      artifactKind: 'initiative-design-package',
      revision: 1,
      companionSourceRevisionId: 'srcrev-pkg-1',
      manifestDigest: SHA_C,
      sourceAttribution: { sourceTool: 'google-stitch' },
      pinnedProductDesignSystem: {
        designArtifactId: 'des-sys' as never,
        revisionId: 'desrev-sys-1' as never
      },
      assets: [
        {
          assetId: 'da-2',
          relativePath: 'DESIGN.md',
          assetRole: 'design-rules',
          mimeType: 'text/markdown',
          byteCount: 15,
          contentHash: SHA_C,
          objectKey: 'products/prod-1/initiatives/init-1/design/sha256/' + SHA_C
        },
        {
          assetId: 'da-3',
          relativePath: 'screens/checkout.png',
          assetRole: 'screenshot',
          mimeType: 'image/png',
          byteCount: 200,
          contentHash: SHA_B,
          objectKey: 'products/prod-1/initiatives/init-1/design/sha256/' + SHA_B,
          imageDimensions: { width: 1280, height: 720 }
        }
      ],
      screens: [{ screenId: 'checkout', label: 'Checkout', assetPaths: ['screens/checkout.png'] }],
      createdBy: 'actor-1'
    });

    const conflicts = evaluateDesignAlignmentAndConflicts({
      productDesignSystems: [{ artifact: sysArt, activeRevision: sysRev2 }],
      initiativePackages: [{ artifact: pkgArt, activeRevision: pkgRev1 }]
    });
    const codes = conflicts.map((c) => c.code);
    expect(codes).toContain('PINNED_DESIGN_SYSTEM_SUPERSEDED');
    expect(codes).toContain('UNDECLARED_RULE_OVERLAP_CONFLICT');
    expect(codes).toContain('UNAPPROVED_PROPOSED_REFERENCE');

    const revisionsById = new Map([
      [sysRev1.id, sysRev1],
      [sysRev2.id, sysRev2],
      [pkgRev1.id, pkgRev1]
    ]);
    const bundle = resolveDesignContextBundle({
      productId: productScope.productId,
      initiativeId: 'init-1',
      artifacts: [sysArt, pkgArt],
      revisionsById,
      readTextAsset: (_rev, asset) => `# Rules for ${asset.relativePath}`,
      productDesignSystemRevisionId: sysRev1.id
    });
    expect(bundle.hasDesignArtifacts).toBe(true);
    expect(bundle.staleness.isStale).toBe(true);
    expect(bundle.staleness.staleReasons).toContain('superseded-by-newer-revision');
    expect(bundle.visualInspectionDisclosure.imageAnalysisSupported).toBe(false);
    expect(bundle.referencedBinaryAssets).toHaveLength(1);
    expect(bundle.omittedAssets.some((o) => o.reason === 'raw-binary-not-inlined')).toBe(true);

    const noDesign = resolveDesignContextBundle({
      productId: productScope.productId,
      artifacts: [],
      revisionsById: new Map(),
      readTextAsset: () => undefined
    });
    expect(noDesign.hasDesignArtifacts).toBe(false);
    expect(noDesign.staleness.isStale).toBe(false);
    expect(noDesign.conflicts).toEqual([]);
  });
});
