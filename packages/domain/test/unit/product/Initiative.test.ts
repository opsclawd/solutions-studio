import { describe, it, expect } from 'vitest';
import {
  ArchivedScopeMutationError,
  CrossScopeOwnershipError,
  ImplementationRepositoryRequiredError,
  InvalidInitiativeLifecycleTransitionError,
  LEGACY_INITIATIVE_ID,
  LegacyScopeAssignmentError,
  RepositoryProductMismatchError,
  archiveInitiative,
  archiveProduct,
  archiveRegisteredRepository,
  assertInitiativeReadyForCompilation,
  clearInitiativeRepository,
  createInitiative,
  createInstant,
  createLegacyInitiative,
  createProduct,
  createRegisteredRepository,
  renameInitiative,
  selectInitiativeRepository,
  transitionInitiativeLifecycle
} from '../../../src/index.js';

describe('Initiative entity and lifecycle', () => {
  const t0 = createInstant('2026-01-01T00:00:00.000Z');
  const productA = createProduct({
    id: 'prod-a',
    name: 'Product A',
    slug: 'product-a',
    createdAt: t0,
    createdBy: 'founder-1'
  });
  const productB = createProduct({
    id: 'prod-b',
    name: 'Product B',
    slug: 'product-b',
    createdAt: t0,
    createdBy: 'founder-1'
  });
  const repoA = createRegisteredRepository(
    {
      id: 'repo-a',
      productId: productA.id,
      provider: 'github',
      repositorySlug: 'acme/repo-a',
      registeredBy: 'founder-1'
    },
    productA
  );
  const repoB = createRegisteredRepository(
    {
      id: 'repo-b',
      productId: productB.id,
      provider: 'github',
      repositorySlug: 'acme/repo-b',
      registeredBy: 'founder-1'
    },
    productB
  );

  it('creates a DRAFT initiative under an active product and rejects legacy/cross-product/archived creation', () => {
    const initiative = createInitiative(
      {
        id: 'init-1',
        productId: productA.id,
        name: 'Auth Redesign',
        slug: 'auth-redesign',
        createdAt: t0,
        createdBy: 'founder-1'
      },
      { product: productA }
    );

    expect(initiative.lifecycleState).toBe('DRAFT');
    expect(initiative.productId).toBe(productA.id);

    const initiativeWithRepoContext = createInitiative(
      {
        id: 'init-with-repo',
        productId: productA.id,
        name: 'With Repo Context',
        slug: 'with-repo-context',
        createdAt: t0,
        createdBy: 'founder-1'
      },
      { product: productA, selectedRepository: repoA }
    );
    expect(initiativeWithRepoContext.selectedRepositoryId).toBe(repoA.id);

    expect(() =>
      createInitiative({
        id: LEGACY_INITIATIVE_ID,
        productId: productA.id,
        name: 'Spoofed',
        slug: 'spoofed',
        createdBy: 'founder-1'
      })
    ).toThrow(LegacyScopeAssignmentError);

    expect(() =>
      createInitiative(
        {
          id: 'init-2',
          productId: productB.id,
          name: 'Mismatch',
          slug: 'mismatch',
          createdBy: 'founder-1'
        },
        { product: productA }
      )
    ).toThrow(CrossScopeOwnershipError);

    const archivedProduct = archiveProduct(productA, { archivedBy: 'founder-1' });
    expect(() =>
      createInitiative(
        {
          id: 'init-3',
          productId: productA.id,
          name: 'Blocked',
          slug: 'blocked',
          createdBy: 'founder-1'
        },
        { product: archivedProduct }
      )
    ).toThrow(ArchivedScopeMutationError);
  });

  it('enforces full initiative lifecycle transition matrix and archived immutability', () => {
    const draft = createInitiative({
      id: 'init-1',
      productId: productA.id,
      name: 'Init 1',
      slug: 'init-1',
      createdBy: 'founder-1'
    });

    // Disallowed: DRAFT -> COMPLETED, DRAFT -> DRAFT
    expect(() => transitionInitiativeLifecycle(draft, { toState: 'COMPLETED' })).toThrow(
      InvalidInitiativeLifecycleTransitionError
    );
    expect(() => transitionInitiativeLifecycle(draft, { toState: 'DRAFT' })).toThrow(
      InvalidInitiativeLifecycleTransitionError
    );

    // Allowed: DRAFT -> ACTIVE -> COMPLETED -> ARCHIVED
    const active = transitionInitiativeLifecycle(draft, {
      toState: 'ACTIVE',
      owningProduct: productA
    });
    expect(active.lifecycleState).toBe('ACTIVE');

    // Disallowed: ACTIVE -> DRAFT
    expect(() => transitionInitiativeLifecycle(active, { toState: 'DRAFT' })).toThrow(
      InvalidInitiativeLifecycleTransitionError
    );

    const completed = transitionInitiativeLifecycle(active, { toState: 'COMPLETED' });
    expect(completed.lifecycleState).toBe('COMPLETED');

    // Disallowed: COMPLETED -> ACTIVE
    expect(() => transitionInitiativeLifecycle(completed, { toState: 'ACTIVE' })).toThrow(
      InvalidInitiativeLifecycleTransitionError
    );

    const archived = archiveInitiative(completed, {
      archivedBy: 'founder-1',
      rationale: 'Done'
    });
    expect(archived.lifecycleState).toBe('ARCHIVED');

    // Disallowed: any transition out of ARCHIVED, rename, or repo selection
    expect(() => transitionInitiativeLifecycle(archived, { toState: 'ACTIVE' })).toThrow(
      InvalidInitiativeLifecycleTransitionError
    );
    expect(() => renameInitiative(archived, { name: 'New' })).toThrow(ArchivedScopeMutationError);
    expect(() => selectInitiativeRepository(archived, repoA)).toThrow(ArchivedScopeMutationError);
  });

  it('enforces same-product active repository selection and pre-compilation gate', () => {
    const draft = createInitiative({
      id: 'init-1',
      productId: productA.id,
      name: 'Init 1',
      slug: 'init-1',
      createdBy: 'founder-1'
    });

    // Cross-product repository selection fails
    expect(() => selectInitiativeRepository(draft, repoB)).toThrow(RepositoryProductMismatchError);

    // Archived repository selection fails
    const archivedRepoA = archiveRegisteredRepository(repoA, { archivedBy: 'founder-1' });
    expect(() => selectInitiativeRepository(draft, archivedRepoA)).toThrow(
      ArchivedScopeMutationError
    );

    // DRAFT initiative cannot compile even with repo selected
    const draftWithRepo = selectInitiativeRepository(draft, repoA);
    expect(() => assertInitiativeReadyForCompilation(draftWithRepo, productA, repoA)).toThrow(
      InvalidInitiativeLifecycleTransitionError
    );

    // ACTIVE initiative without repo cannot compile
    const activeNoRepo = transitionInitiativeLifecycle(draft, {
      toState: 'ACTIVE',
      owningProduct: productA
    });
    expect(() => assertInitiativeReadyForCompilation(activeNoRepo, productA)).toThrow(
      ImplementationRepositoryRequiredError
    );

    // ACTIVE initiative with same-product active repo passes compilation gate
    const activeWithRepo = selectInitiativeRepository(activeNoRepo, repoA);
    expect(() =>
      assertInitiativeReadyForCompilation(activeWithRepo, productA, repoA)
    ).not.toThrow();

    // Clearing target repository removes selectedRepositoryId and blocks compilation again
    const cleared = clearInitiativeRepository(activeWithRepo);
    expect(cleared.selectedRepositoryId).toBeUndefined();
    expect(() => assertInitiativeReadyForCompilation(cleared, productA, repoA)).toThrow(
      ImplementationRepositoryRequiredError
    );

    // Archived product blocks compilation
    const archivedProductA = archiveProduct(productA, { archivedBy: 'founder-1' });
    expect(() =>
      assertInitiativeReadyForCompilation(activeWithRepo, archivedProductA, repoA)
    ).toThrow(ArchivedScopeMutationError);

    // Archived repository blocks compilation
    expect(() =>
      assertInitiativeReadyForCompilation(activeWithRepo, productA, archivedRepoA)
    ).toThrow(ArchivedScopeMutationError);
  });

  it('creates legacy initiative container as ARCHIVED and read-only', () => {
    const legacy = createLegacyInitiative();
    expect(legacy.id).toBe(LEGACY_INITIATIVE_ID);
    expect(legacy.isLegacy).toBe(true);
    expect(legacy.lifecycleState).toBe('ARCHIVED');
    expect(() => renameInitiative(legacy, { name: 'Changed' })).toThrow(ArchivedScopeMutationError);
  });
});
