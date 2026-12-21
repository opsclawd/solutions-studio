import { describe, it, expect } from 'vitest';
import {
  ArchivedScopeMutationError,
  DomainError,
  InvalidProductLifecycleTransitionError,
  LEGACY_PRODUCT_ID,
  LegacyScopeAssignmentError,
  archiveProduct,
  assertProductCanInitiateWork,
  createInstant,
  createLegacyProduct,
  createProduct,
  renameProduct
} from '../../../src/index.js';

describe('Product entity', () => {
  const createdAt = createInstant('2026-01-01T00:00:00.000Z');
  const archivedAt = createInstant('2026-01-02T00:00:00.000Z');

  it('creates an ACTIVE product with validated name and slug', () => {
    const product = createProduct({
      id: 'prod-1',
      name: '  Founder Studio  ',
      slug: 'founder-studio',
      description: '  Core planning workspace  ',
      createdAt,
      createdBy: 'founder-1'
    });

    expect(product.id).toBe('prod-1');
    expect(product.name).toBe('Founder Studio');
    expect(product.slug).toBe('founder-studio');
    expect(product.description).toBe('Core planning workspace');
    expect(product.lifecycleState).toBe('ACTIVE');
    expect(product.isLegacy).toBeUndefined();
    expect(() => assertProductCanInitiateWork(product)).not.toThrow();
  });

  it('rejects invalid slugs, empty names, and control characters', () => {
    expect(() =>
      createProduct({
        id: 'prod-1',
        name: '   ',
        slug: 'valid-slug',
        createdBy: 'founder-1'
      })
    ).toThrow(DomainError);

    expect(() =>
      createProduct({
        id: 'prod-1',
        name: 'Bad\u0007Name',
        slug: 'valid-slug',
        createdBy: 'founder-1'
      })
    ).toThrow(DomainError);

    expect(() =>
      createProduct({
        id: 'prod-1',
        name: 'Valid Name',
        slug: 'Invalid_Slug!',
        createdBy: 'founder-1'
      })
    ).toThrow(DomainError);
  });

  it('rejects creating a normal product with the reserved legacy product ID', () => {
    expect(() =>
      createProduct({
        id: LEGACY_PRODUCT_ID,
        name: 'Spoofed Legacy',
        slug: 'spoofed-legacy',
        createdBy: 'founder-1'
      })
    ).toThrow(LegacyScopeAssignmentError);
  });

  it('creates the explicit legacy product container as ARCHIVED and read-only', () => {
    const legacy = createLegacyProduct();
    expect(legacy.id).toBe(LEGACY_PRODUCT_ID);
    expect(legacy.lifecycleState).toBe('ARCHIVED');
    expect(legacy.isLegacy).toBe(true);
    expect(() => assertProductCanInitiateWork(legacy)).toThrow(ArchivedScopeMutationError);
    expect(() => renameProduct(legacy, { name: 'New Name' })).toThrow(ArchivedScopeMutationError);
  });

  it('enforces archive lifecycle and blocks mutations on archived products', () => {
    const active = createProduct({
      id: 'prod-1',
      name: 'Alpha',
      slug: 'alpha',
      createdAt,
      createdBy: 'founder-1'
    });

    const renamed = renameProduct(active, {
      name: 'Alpha v2',
      updatedAt: createInstant('2026-01-01T12:00:00.000Z')
    });
    expect(renamed.name).toBe('Alpha v2');

    const archived = archiveProduct(renamed, {
      archivedBy: 'founder-1',
      archivedAt,
      rationale: 'Product retired'
    });
    expect(archived.lifecycleState).toBe('ARCHIVED');
    expect(archived.archivedAt).toBe(archivedAt);
    expect(archived.archivedBy).toBe('founder-1');

    // Readable, but cannot mutate or initiate work or archive twice
    expect(archived.name).toBe('Alpha v2');
    expect(() => renameProduct(archived, { name: 'Alpha v3' })).toThrow(ArchivedScopeMutationError);
    expect(() => assertProductCanInitiateWork(archived)).toThrow(ArchivedScopeMutationError);
    expect(() => archiveProduct(archived, { archivedBy: 'founder-1' })).toThrow(
      InvalidProductLifecycleTransitionError
    );
  });

  it('enforces archive metadata consistency in createProduct', () => {
    expect(() =>
      createProduct({
        id: 'prod-1',
        name: 'Alpha',
        slug: 'alpha',
        lifecycleState: 'ARCHIVED',
        createdBy: 'founder-1'
      })
    ).toThrow(DomainError);

    expect(() =>
      createProduct({
        id: 'prod-1',
        name: 'Alpha',
        slug: 'alpha',
        lifecycleState: 'ACTIVE',
        createdBy: 'founder-1',
        archivedAt
      })
    ).toThrow(DomainError);
  });
});
