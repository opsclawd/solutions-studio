import { describe, it, expect } from 'vitest';
import {
  BinaryEvidenceDescriptorDtoSchema,
  CreateInitiativeRequestDtoSchema,
  CreateProductRequestDtoSchema,
  DesignEvidenceAssociationDtoSchema,
  InitiativeDtoSchema,
  InitiativeScopeDtoSchema,
  LegacyScopeMigrationPlanDtoSchema,
  ProductDtoSchema,
  ProductScopeDtoSchema,
  RegisterRepositoryRequestDtoSchema,
  RegisteredRepositoryDtoSchema,
  RepositoryVerificationResultDtoSchema,
  SelectInitiativeRepositoryRequestDtoSchema,
  SourceRevisionDtoSchema
} from '../../src/index.js';
import { LEGACY_INITIATIVE_ID, LEGACY_PRODUCT_ID } from '@solutions-studio/domain';

describe('Product, Initiative, Scope, and Design Evidence contract schemas', () => {
  const nowIso = '2026-01-01T00:00:00.000Z';
  const validSha = 'c'.repeat(64);

  it('validates ProductScope and InitiativeScope DTOs and rejects legacy/non-legacy mismatch', () => {
    expect(ProductScopeDtoSchema.safeParse({ kind: 'product', productId: 'prod-1' }).success).toBe(
      true
    );
    expect(
      ProductScopeDtoSchema.safeParse({
        kind: 'product',
        productId: LEGACY_PRODUCT_ID,
        isLegacy: true
      }).success
    ).toBe(true);
    expect(
      ProductScopeDtoSchema.safeParse({ kind: 'product', productId: LEGACY_PRODUCT_ID }).success
    ).toBe(false);
    expect(
      ProductScopeDtoSchema.safeParse({
        kind: 'product',
        productId: 'prod-1',
        isLegacy: true
      }).success
    ).toBe(false);

    expect(
      InitiativeScopeDtoSchema.safeParse({
        kind: 'initiative',
        productId: 'prod-1',
        initiativeId: 'init-1'
      }).success
    ).toBe(true);
    expect(
      InitiativeScopeDtoSchema.safeParse({
        kind: 'initiative',
        productId: LEGACY_PRODUCT_ID,
        initiativeId: LEGACY_INITIATIVE_ID,
        isLegacy: true
      }).success
    ).toBe(true);
    expect(
      InitiativeScopeDtoSchema.safeParse({
        kind: 'initiative',
        productId: LEGACY_PRODUCT_ID,
        initiativeId: 'init-1',
        isLegacy: true
      }).success
    ).toBe(false);
  });

  it('validates Product and CreateProductRequest DTOs', () => {
    expect(
      CreateProductRequestDtoSchema.safeParse({
        name: 'Studio',
        slug: 'studio'
      }).success
    ).toBe(true);

    expect(
      CreateProductRequestDtoSchema.safeParse({
        id: LEGACY_PRODUCT_ID,
        name: 'Spoofed',
        slug: 'spoofed'
      }).success
    ).toBe(false);

    expect(
      ProductDtoSchema.safeParse({
        id: 'prod-1',
        name: 'Studio',
        slug: 'studio',
        lifecycleState: 'ARCHIVED',
        createdAt: nowIso,
        createdBy: 'founder-1',
        updatedAt: nowIso
      }).success
    ).toBe(false);

    expect(
      ProductDtoSchema.safeParse({
        id: LEGACY_PRODUCT_ID,
        name: 'Legacy Product',
        slug: 'legacy-product',
        lifecycleState: 'ARCHIVED',
        isLegacy: true,
        createdAt: nowIso,
        createdBy: 'system',
        updatedAt: nowIso,
        archivedAt: nowIso,
        archivedBy: 'system'
      }).success
    ).toBe(true);

    expect(
      ProductDtoSchema.safeParse({
        id: LEGACY_PRODUCT_ID,
        name: 'Legacy Spoofed Active',
        slug: 'legacy-spoofed',
        lifecycleState: 'ACTIVE',
        createdAt: nowIso,
        createdBy: 'founder-1',
        updatedAt: nowIso
      }).success
    ).toBe(false);

    expect(
      ProductDtoSchema.safeParse({
        id: LEGACY_PRODUCT_ID,
        name: 'Legacy Missing Flag',
        slug: 'legacy-missing-flag',
        lifecycleState: 'ARCHIVED',
        createdAt: nowIso,
        createdBy: 'system',
        updatedAt: nowIso,
        archivedAt: nowIso,
        archivedBy: 'system'
      }).success
    ).toBe(false);

    expect(
      ProductDtoSchema.safeParse({
        id: 'prod-1',
        name: 'Normal With Legacy Flag',
        slug: 'normal-legacy-flag',
        lifecycleState: 'ACTIVE',
        isLegacy: true,
        createdAt: nowIso,
        createdBy: 'founder-1',
        updatedAt: nowIso
      }).success
    ).toBe(false);
  });

  it('validates RegisteredRepository DTOs and rejects unsafe slugs and non-read-only modes', () => {
    expect(
      RegisterRepositoryRequestDtoSchema.safeParse({
        productId: 'prod-1',
        provider: 'github',
        repositorySlug: 'acme/studio'
      }).success
    ).toBe(true);

    expect(
      RegisterRepositoryRequestDtoSchema.safeParse({
        productId: 'prod-1',
        provider: 'github',
        repositorySlug: 'https://user:pass@github.com/acme/studio'
      }).success
    ).toBe(false);

    expect(
      RegisteredRepositoryDtoSchema.safeParse({
        id: 'repo-1',
        productId: 'prod-1',
        provider: 'github',
        repositorySlug: 'acme/studio',
        externalRepositoryId: '42',
        defaultBranch: 'main',
        visibility: 'private',
        accessMode: 'read-only',
        status: 'ACTIVE',
        refreshStatus: 'VERIFIED',
        lastVerifiedAt: nowIso,
        lastRefreshedAt: nowIso,
        lastVerifiedCommitSha: '0123456789abcdef0123456789abcdef01234567',
        registeredAt: nowIso,
        registeredBy: 'founder-1'
      }).success
    ).toBe(true);

    expect(
      RepositoryVerificationResultDtoSchema.safeParse({
        provider: 'github',
        repositorySlug: 'acme/studio',
        externalRepositoryId: '42',
        defaultBranch: 'main',
        visibility: 'public',
        commitSha: '0123456789abcdef0123456789abcdef01234567',
        verifiedAt: nowIso
      }).success
    ).toBe(true);

    expect(
      SelectInitiativeRepositoryRequestDtoSchema.safeParse({ repositoryId: null }).success
    ).toBe(true);
    expect(
      SelectInitiativeRepositoryRequestDtoSchema.safeParse({ repositoryId: 'repo-1' }).success
    ).toBe(true);

    expect(
      RegisteredRepositoryDtoSchema.safeParse({
        id: 'repo-1',
        productId: 'prod-1',
        provider: 'github',
        repositorySlug: 'acme/studio',
        accessMode: 'read-write',
        status: 'ACTIVE',
        registeredAt: nowIso,
        registeredBy: 'founder-1'
      }).success
    ).toBe(false);
  });

  it('validates Initiative and CreateInitiativeRequest DTOs', () => {
    expect(
      CreateInitiativeRequestDtoSchema.safeParse({
        productId: 'prod-1',
        name: 'MVP 2',
        slug: 'mvp-2'
      }).success
    ).toBe(true);

    expect(
      CreateInitiativeRequestDtoSchema.safeParse({
        productId: LEGACY_PRODUCT_ID,
        name: 'Bad',
        slug: 'bad'
      }).success
    ).toBe(false);

    expect(
      InitiativeDtoSchema.safeParse({
        id: 'init-1',
        productId: 'prod-1',
        name: 'MVP 2',
        slug: 'mvp-2',
        lifecycleState: 'ACTIVE',
        createdAt: nowIso,
        createdBy: 'founder-1',
        updatedAt: nowIso
      }).success
    ).toBe(true);

    expect(
      InitiativeDtoSchema.safeParse({
        id: LEGACY_INITIATIVE_ID,
        productId: LEGACY_PRODUCT_ID,
        name: 'Legacy Initiative',
        slug: 'legacy-initiative',
        lifecycleState: 'ARCHIVED',
        isLegacy: true,
        createdAt: nowIso,
        createdBy: 'system',
        updatedAt: nowIso,
        archivedAt: nowIso,
        archivedBy: 'system'
      }).success
    ).toBe(true);

    expect(
      InitiativeDtoSchema.safeParse({
        id: 'init-1',
        productId: LEGACY_PRODUCT_ID,
        name: 'Mixed Legacy Product',
        slug: 'mixed-legacy',
        lifecycleState: 'ACTIVE',
        createdAt: nowIso,
        createdBy: 'founder-1',
        updatedAt: nowIso
      }).success
    ).toBe(false);

    expect(
      InitiativeDtoSchema.safeParse({
        id: LEGACY_INITIATIVE_ID,
        productId: 'prod-1',
        name: 'Mixed Legacy Init',
        slug: 'mixed-legacy-init',
        lifecycleState: 'ARCHIVED',
        isLegacy: true,
        createdAt: nowIso,
        createdBy: 'system',
        updatedAt: nowIso,
        archivedAt: nowIso,
        archivedBy: 'system'
      }).success
    ).toBe(false);

    expect(
      InitiativeDtoSchema.safeParse({
        id: LEGACY_INITIATIVE_ID,
        productId: LEGACY_PRODUCT_ID,
        name: 'Legacy Active',
        slug: 'legacy-active',
        lifecycleState: 'ACTIVE',
        isLegacy: true,
        createdAt: nowIso,
        createdBy: 'system',
        updatedAt: nowIso
      }).success
    ).toBe(false);

    expect(
      InitiativeDtoSchema.safeParse({
        id: 'init-1',
        productId: 'prod-1',
        name: 'Normal With Legacy Flag',
        slug: 'normal-legacy-flag',
        lifecycleState: 'ACTIVE',
        isLegacy: true,
        createdAt: nowIso,
        createdBy: 'founder-1',
        updatedAt: nowIso
      }).success
    ).toBe(false);
  });

  it('validates BinaryEvidenceDescriptor and DesignEvidenceAssociation DTOs', () => {
    expect(
      BinaryEvidenceDescriptorDtoSchema.safeParse({
        objectKey: 'design/prod-1/screen.png',
        originalPath: 'screens/screen.png',
        mimeType: 'image/png',
        byteCount: 1024,
        contentHash: validSha
      }).success
    ).toBe(true);

    expect(
      BinaryEvidenceDescriptorDtoSchema.safeParse({
        objectKey: '../escape.png',
        originalPath: 'screens/screen.png',
        mimeType: 'image/png',
        byteCount: 1024,
        contentHash: validSha
      }).success
    ).toBe(false);

    expect(
      BinaryEvidenceDescriptorDtoSchema.safeParse({
        objectKey: 'design/a.svg',
        originalPath: 'a.svg',
        mimeType: 'image/svg+xml',
        byteCount: 1024,
        contentHash: validSha
      }).success
    ).toBe(false);

    expect(
      DesignEvidenceAssociationDtoSchema.safeParse({
        designArtifactId: 'da-1',
        sourceRevisionId: 'sr-1',
        artifactKind: 'product-design-system',
        owningScope: { kind: 'initiative', productId: 'prod-1', initiativeId: 'init-1' },
        contentHash: validSha
      }).success
    ).toBe(false);

    expect(
      DesignEvidenceAssociationDtoSchema.safeParse({
        designArtifactId: 'da-2',
        sourceRevisionId: 'sr-2',
        artifactKind: 'initiative-design-package',
        owningScope: { kind: 'initiative', productId: 'prod-1', initiativeId: 'init-1' },
        contentHash: validSha,
        productDesignSystemRevisionId: 'sr-sys-1',
        screenId: 'home'
      }).success
    ).toBe(true);

    // Optional scope + binaryEvidence on SourceRevisionDtoSchema
    expect(
      SourceRevisionDtoSchema.safeParse({
        id: 'sr-1',
        sourceId: 'src-1',
        revision: 1,
        contentHash: validSha,
        capturedAt: nowIso,
        scope: { kind: 'product', productId: 'prod-1' },
        binaryEvidence: {
          objectKey: 'design/prod-1/DESIGN.md',
          originalPath: 'DESIGN.md',
          mimeType: 'text/markdown',
          byteCount: 256,
          contentHash: validSha
        }
      }).success
    ).toBe(true);
  });

  it('validates LegacyScopeMigrationPlan DTO', () => {
    expect(
      LegacyScopeMigrationPlanDtoSchema.safeParse({
        sourceScope: {
          kind: 'initiative',
          productId: LEGACY_PRODUCT_ID,
          initiativeId: LEGACY_INITIATIVE_ID,
          isLegacy: true
        },
        targetProduct: { id: 'prod-1', lifecycleState: 'ACTIVE' },
        targetInitiative: { id: 'init-1', productId: 'prod-1', lifecycleState: 'ACTIVE' },
        preservedEntityIds: ['req-1'],
        migratedBy: 'operator-1',
        migratedAt: nowIso,
        rationale: 'Explicit operator migration'
      }).success
    ).toBe(true);

    expect(
      LegacyScopeMigrationPlanDtoSchema.safeParse({
        sourceScope: {
          kind: 'initiative',
          productId: LEGACY_PRODUCT_ID,
          initiativeId: LEGACY_INITIATIVE_ID,
          isLegacy: true
        },
        targetProduct: { id: 'prod-1', lifecycleState: 'ACTIVE' },
        targetInitiative: { id: 'init-2', productId: 'prod-other', lifecycleState: 'ACTIVE' },
        preservedEntityIds: ['req-1'],
        migratedBy: 'operator-1',
        migratedAt: nowIso,
        rationale: 'Cross-product mismatch'
      }).success
    ).toBe(false);
  });
});
