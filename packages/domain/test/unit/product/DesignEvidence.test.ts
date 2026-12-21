import { describe, it, expect } from 'vitest';
import {
  CrossScopeOwnershipError,
  DomainError,
  InvalidScopeError,
  LEGACY_PRODUCT_SCOPE,
  assertDesignEvidenceScopeCompatibility,
  createBinaryEvidenceDescriptor,
  createDesignEvidenceAssociation,
  createInitiativeScope,
  createProductScope,
  createSource,
  createSourceId,
  createSourceRevision,
  createSourceRevisionId
} from '../../../src/index.js';

describe('External design evidence extension points', () => {
  const validSha = 'b'.repeat(64);
  const scopeProdA = createProductScope('prod-a');
  const scopeInitA1 = createInitiativeScope('prod-a', 'init-1');
  const scopeInitA2 = createInitiativeScope('prod-a', 'init-2');
  const scopeProdB = createProductScope('prod-b');
  const scopeInitB1 = createInitiativeScope('prod-b', 'init-1');

  it('validates BinaryEvidenceDescriptor path safety, MIME allowlist, byteCount, and SHA-256', () => {
    const descriptor = createBinaryEvidenceDescriptor({
      objectKey: 'design/prod-a/screens/dashboard.png',
      originalPath: 'screens/dashboard.png',
      mimeType: 'image/png',
      byteCount: 2048,
      contentHash: validSha
    });
    expect(descriptor.mimeType).toBe('image/png');
    expect(descriptor.byteCount).toBe(2048);

    // Unsafe paths rejected
    for (const badPath of [
      '../secret.png',
      'screens/../../etc/passwd',
      '/abs/path.png',
      'C:\\windows\\path.png',
      'bad\u0000.png',
      ''
    ]) {
      expect(() =>
        createBinaryEvidenceDescriptor({
          objectKey: badPath,
          originalPath: 'screens/dashboard.png',
          mimeType: 'image/png',
          byteCount: 100,
          contentHash: validSha
        })
      ).toThrow(DomainError);
    }

    // Scriptable / unsupported MIME types rejected
    for (const badMime of ['image/svg+xml', 'application/javascript', 'application/zip']) {
      expect(() =>
        createBinaryEvidenceDescriptor({
          objectKey: 'design/file',
          originalPath: 'file',
          mimeType: badMime,
          byteCount: 100,
          contentHash: validSha
        })
      ).toThrow(DomainError);
    }

    // Non-positive byteCount & bad SHA-256 rejected
    expect(() =>
      createBinaryEvidenceDescriptor({
        objectKey: 'design/a.png',
        originalPath: 'a.png',
        mimeType: 'image/png',
        byteCount: 0,
        contentHash: validSha
      })
    ).toThrow(DomainError);

    expect(() =>
      createBinaryEvidenceDescriptor({
        objectKey: 'design/a.png',
        originalPath: 'a.png',
        mimeType: 'image/png',
        byteCount: 100,
        contentHash: 'not-a-sha256'
      })
    ).toThrow(DomainError);
  });

  it('supports design-system and design-package SourceTypes and binaryEvidence on SourceRevision', () => {
    const src = createSource({
      id: createSourceId('src-design-1'),
      sourceType: 'design-system',
      scope: scopeProdA
    });
    expect(src.sourceType).toBe('design-system');

    const rev = createSourceRevision({
      id: createSourceRevisionId('src-design-1@r1'),
      sourceId: src.id,
      revision: 1,
      contentHash: validSha,
      scope: scopeProdA,
      binaryEvidence: createBinaryEvidenceDescriptor({
        objectKey: 'design/prod-a/DESIGN.md',
        originalPath: 'DESIGN.md',
        mimeType: 'text/markdown',
        byteCount: 512,
        contentHash: validSha
      })
    });
    expect(rev.binaryEvidence?.mimeType).toBe('text/markdown');
    expect(rev.scope).toEqual(scopeProdA);
  });

  it('enforces scope-kind rules on DesignEvidenceAssociation', () => {
    expect(() =>
      createDesignEvidenceAssociation({
        designArtifactId: 'da-1',
        sourceRevisionId: 'sr-1',
        artifactKind: 'product-design-system',
        owningScope: scopeInitA1,
        contentHash: validSha
      })
    ).toThrow(InvalidScopeError);

    expect(() =>
      createDesignEvidenceAssociation({
        designArtifactId: 'da-1',
        sourceRevisionId: 'sr-1',
        artifactKind: 'product-design-system',
        owningScope: scopeProdA,
        contentHash: validSha,
        productDesignSystemRevisionId: 'sr-parent'
      })
    ).toThrow(InvalidScopeError);

    expect(() =>
      createDesignEvidenceAssociation({
        designArtifactId: 'da-2',
        sourceRevisionId: 'sr-2',
        artifactKind: 'initiative-design-package',
        owningScope: scopeProdA,
        contentHash: validSha
      })
    ).toThrow(InvalidScopeError);
  });

  it('permits product-wide and initiative-specific design evidence within same product and rejects cross-product/cross-initiative references', () => {
    const prodADesignSystem = createDesignEvidenceAssociation({
      designArtifactId: 'da-sys-a',
      sourceRevisionId: 'sr-sys-a@r1',
      artifactKind: 'product-design-system',
      owningScope: scopeProdA,
      contentHash: validSha
    });

    const prodBDesignSystem = createDesignEvidenceAssociation({
      designArtifactId: 'da-sys-b',
      sourceRevisionId: 'sr-sys-b@r1',
      artifactKind: 'product-design-system',
      owningScope: scopeProdB,
      contentHash: validSha
    });

    const initA1Package = createDesignEvidenceAssociation({
      designArtifactId: 'da-pkg-a1',
      sourceRevisionId: 'sr-pkg-a1@r1',
      artifactKind: 'initiative-design-package',
      owningScope: scopeInitA1,
      contentHash: validSha,
      productDesignSystemRevisionId: 'sr-sys-a@r1',
      screenId: 'dashboard',
      route: '/dashboard',
      viewport: '1440x900',
      state: 'loaded'
    });

    // Allowed: product design system referenced by same product or its initiatives
    expect(() =>
      assertDesignEvidenceScopeCompatibility(scopeProdA, prodADesignSystem)
    ).not.toThrow();
    expect(() =>
      assertDesignEvidenceScopeCompatibility(scopeInitA1, prodADesignSystem)
    ).not.toThrow();
    expect(() =>
      assertDesignEvidenceScopeCompatibility(scopeInitA2, prodADesignSystem)
    ).not.toThrow();

    // Allowed: initiative design package referenced by same initiative with matching parent design system
    expect(() =>
      assertDesignEvidenceScopeCompatibility(scopeInitA1, initA1Package, prodADesignSystem)
    ).not.toThrow();

    // Rejected: cross-product design references
    expect(() => assertDesignEvidenceScopeCompatibility(scopeProdB, prodADesignSystem)).toThrow(
      CrossScopeOwnershipError
    );
    expect(() => assertDesignEvidenceScopeCompatibility(scopeInitB1, prodADesignSystem)).toThrow(
      CrossScopeOwnershipError
    );
    expect(() => assertDesignEvidenceScopeCompatibility(scopeInitB1, initA1Package)).toThrow(
      CrossScopeOwnershipError
    );

    // Rejected: cross-initiative design reference within same product
    expect(() => assertDesignEvidenceScopeCompatibility(scopeInitA2, initA1Package)).toThrow(
      CrossScopeOwnershipError
    );

    // Rejected: product referencing initiative-specific design package
    expect(() => assertDesignEvidenceScopeCompatibility(scopeProdA, initA1Package)).toThrow(
      CrossScopeOwnershipError
    );

    // Rejected: cross-product parent design system
    expect(() =>
      assertDesignEvidenceScopeCompatibility(scopeInitA1, initA1Package, prodBDesignSystem)
    ).toThrow(CrossScopeOwnershipError);

    // Rejected: legacy vs non-legacy mixing
    expect(() =>
      assertDesignEvidenceScopeCompatibility(LEGACY_PRODUCT_SCOPE, prodADesignSystem)
    ).toThrow(CrossScopeOwnershipError);
  });
});
