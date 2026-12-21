import { describe, it, expect } from 'vitest';
import {
  ArchivedScopeMutationError,
  CrossScopeOwnershipError,
  DomainError,
  LEGACY_PRODUCT_ID,
  LegacyScopeAssignmentError,
  archiveProduct,
  archiveRegisteredRepository,
  assertRepositoryBelongsToProduct,
  createInstant,
  createProduct,
  createProductId,
  createRegisteredRepository
} from '../../../src/index.js';

describe('RegisteredRepository entity', () => {
  const createdAt = createInstant('2026-01-01T00:00:00.000Z');
  const product = createProduct({
    id: 'prod-1',
    name: 'Alpha',
    slug: 'alpha',
    createdAt,
    createdBy: 'founder-1'
  });

  it('registers a read-only repository under an active product', () => {
    const repo = createRegisteredRepository(
      {
        id: 'repo-1',
        productId: 'prod-1',
        provider: 'github',
        repositorySlug: 'acme/alpha-app',
        defaultBranch: 'main',
        registeredAt: createdAt,
        registeredBy: 'founder-1'
      },
      product
    );

    expect(repo.id).toBe('repo-1');
    expect(repo.productId).toBe('prod-1');
    expect(repo.accessMode).toBe('read-only');
    expect(repo.status).toBe('ACTIVE');
    expect(repo.repositorySlug).toBe('acme/alpha-app');
    expect(() => assertRepositoryBelongsToProduct(repo, product.id)).not.toThrow();
  });

  it('rejects cross-product, archived product, and legacy product registration', () => {
    expect(() =>
      createRegisteredRepository(
        {
          id: 'repo-1',
          productId: 'prod-2',
          provider: 'github',
          repositorySlug: 'acme/alpha-app',
          registeredBy: 'founder-1'
        },
        product
      )
    ).toThrow(CrossScopeOwnershipError);

    const archivedProduct = archiveProduct(product, {
      archivedBy: 'founder-1',
      archivedAt: createInstant('2026-01-02T00:00:00.000Z')
    });

    expect(() =>
      createRegisteredRepository(
        {
          id: 'repo-1',
          productId: 'prod-1',
          provider: 'github',
          repositorySlug: 'acme/alpha-app',
          registeredBy: 'founder-1'
        },
        archivedProduct
      )
    ).toThrow(ArchivedScopeMutationError);

    expect(() =>
      createRegisteredRepository({
        id: 'repo-1',
        productId: LEGACY_PRODUCT_ID,
        provider: 'github',
        repositorySlug: 'acme/alpha-app',
        registeredBy: 'founder-1'
      })
    ).toThrow(LegacyScopeAssignmentError);
  });

  it('rejects untrusted repository slugs, credentials, URLs, traversal, and non-read-only accessMode', () => {
    const badSlugs = [
      'https://github.com/acme/repo',
      'user:token@github.com/acme/repo',
      '../acme/repo',
      'acme/../repo',
      'acme/repo with spaces',
      'single-segment',
      'acme/repo\u0000'
    ];

    for (const slug of badSlugs) {
      expect(() =>
        createRegisteredRepository({
          id: 'repo-1',
          productId: 'prod-1',
          provider: 'github',
          repositorySlug: slug,
          registeredBy: 'founder-1'
        })
      ).toThrow(DomainError);
    }

    expect(() =>
      createRegisteredRepository({
        id: 'repo-1',
        productId: 'prod-1',
        provider: 'github',
        repositorySlug: 'acme/alpha-app',
        defaultBranch: 'feature/../bad',
        registeredBy: 'founder-1'
      })
    ).toThrow(DomainError);

    expect(() =>
      createRegisteredRepository({
        id: 'repo-1',
        productId: 'prod-1',
        provider: 'github',
        repositorySlug: 'acme/alpha-app',
        accessMode: 'read-write' as unknown as 'read-only',
        registeredBy: 'founder-1'
      })
    ).toThrow(DomainError);
  });

  it('archives repository and rejects double archiving and cross-product assertion', () => {
    const repo = createRegisteredRepository({
      id: 'repo-1',
      productId: 'prod-1',
      provider: 'github',
      repositorySlug: 'acme/alpha-app',
      registeredBy: 'founder-1'
    });

    expect(() => assertRepositoryBelongsToProduct(repo, createProductId('prod-other'))).toThrow(
      CrossScopeOwnershipError
    );

    const archived = archiveRegisteredRepository(repo, {
      archivedBy: 'founder-1',
      rationale: 'Moved to monorepo'
    });
    expect(archived.status).toBe('ARCHIVED');
    expect(() => archiveRegisteredRepository(archived, { archivedBy: 'founder-1' })).toThrow(
      ArchivedScopeMutationError
    );
  });
});
