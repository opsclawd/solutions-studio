import { describe, it, expect } from 'vitest';
import {
  CrossScopeOwnershipError,
  InvalidScopeError,
  LEGACY_INITIATIVE_SCOPE,
  LEGACY_PRODUCT_ID,
  LEGACY_PRODUCT_SCOPE,
  LegacyScopeAssignmentError,
  archiveProduct,
  assertExportMappingScopeMatchesInitiative,
  assertFindingScopeMatchesRevisions,
  assertProjectionScopeMatchesBaseline,
  assertSourceVisibleToScope,
  assertStoryScopeMatchesBaseline,
  createActorId,
  createAuthorityBundle,
  createBacklogExportMapping,
  createCandidateFinding,
  createEngineeringDecision,
  createEvidenceLocator,
  createEvidenceReference,
  createInitiative,
  createInitiativeScope,
  createInstant,
  createPolicyConstraintId,
  createPolicyConstraintRevision,
  createProduct,
  createProductScope,
  createRegisteredRepository,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  createSource,
  createSourceId,
  createSourceRevision,
  createSourceRevisionId,
  createStory,
  isLegacyScope,
  resolveInitiativeScope,
  resolveProductScope,
  resolveRecordScope,
  reviseRequirement,
  reviseSource,
  validateLegacyScopeMigration
} from '../../../src/index.js';

describe('Scope ownership, cross-scope invariants, and legacy compatibility', () => {
  const t0 = createInstant('2026-01-01T00:00:00.000Z');
  const scopeA = createProductScope('prod-a');
  const scopeA1 = createInitiativeScope('prod-a', 'init-1');
  const scopeA2 = createInitiativeScope('prod-a', 'init-2');
  const scopeB1 = createInitiativeScope('prod-b', 'init-1');

  const sha = 'a'.repeat(64);
  const srcRevId = createSourceRevisionId('src-1@r1');
  const evidence = [createEvidenceReference(srcRevId, createEvidenceLocator('sec:1'))];

  it('validates ProductScope and InitiativeScope and rejects mixing legacy/non-legacy', () => {
    expect(isLegacyScope(LEGACY_PRODUCT_SCOPE)).toBe(true);
    expect(isLegacyScope(LEGACY_INITIATIVE_SCOPE)).toBe(true);
    expect(isLegacyScope(scopeA)).toBe(false);
    expect(isLegacyScope(scopeA1)).toBe(false);

    expect(() => createProductScope(LEGACY_PRODUCT_ID)).toThrow(LegacyScopeAssignmentError);
    expect(() => createProductScope('prod-a', { isLegacy: true })).toThrow(InvalidScopeError);
    expect(() => createInitiativeScope(LEGACY_PRODUCT_ID, 'init-1')).toThrow(
      CrossScopeOwnershipError
    );
    expect(() => createInitiativeScope('prod-a', 'init-1', { isLegacy: true })).toThrow(
      InvalidScopeError
    );
  });

  it('resolves unscoped existing entities to explicit legacy scopes while preserving IDs and lineage', () => {
    const unscopedSource = createSource({ id: createSourceId('src-legacy'), sourceType: 'sop' });
    expect(unscopedSource.scope).toBeUndefined();
    expect(resolveRecordScope(unscopedSource.scope, 'product')).toEqual(LEGACY_PRODUCT_SCOPE);

    const unscopedSrcRev1 = createSourceRevision({
      id: srcRevId,
      sourceId: unscopedSource.id,
      revision: 1,
      contentHash: 'hash1',
      capturedAt: t0
    });
    const unscopedSrcRev2 = reviseSource(unscopedSrcRev1, {
      id: createSourceRevisionId('src-1@r2'),
      contentHash: 'hash2',
      capturedAt: t0
    });
    expect(unscopedSrcRev2.supersedes).toBe(srcRevId);
    expect(unscopedSrcRev2.scope).toBeUndefined();

    const unscopedReq1 = createRequirementRevision({
      id: createRequirementRevisionId('req-1@r1'),
      requirementId: createRequirementId('req-1'),
      revision: 1,
      statement: 'Legacy requirement',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence
    });
    expect(resolveInitiativeScope(unscopedReq1.scope)).toEqual(LEGACY_INITIATIVE_SCOPE);

    const unscopedBaseline = createRequirementsBaseline({
      id: createRequirementsBaselineId('bl-legacy'),
      requirements: [unscopedReq1],
      createdAt: t0,
      createdBy: createReviewerId('rev-1')
    });
    expect(unscopedBaseline.id).toBe('bl-legacy');
    expect(resolveInitiativeScope(unscopedBaseline.scope)).toEqual(LEGACY_INITIATIVE_SCOPE);

    const unscopedFinding = createCandidateFinding({
      id: 'find-1' as never,
      type: 'contradiction',
      discoveredBy: 'heuristic'
    });
    expect(resolveInitiativeScope(unscopedFinding.scope)).toEqual(LEGACY_INITIATIVE_SCOPE);

    const unscopedDecision = createEngineeringDecision({
      id: 'dec-1' as never,
      baselineId: unscopedBaseline.id,
      statement: 'Use Postgres',
      rationale: 'Durable',
      createdAt: t0,
      createdBy: 'arch-1'
    });
    expect(resolveInitiativeScope(unscopedDecision.scope)).toEqual(LEGACY_INITIATIVE_SCOPE);

    const unscopedStory = createStory({
      id: 'story-1',
      baselineId: unscopedBaseline.id,
      title: 'Legacy Story',
      narrative: { role: 'user', feature: 'login', benefit: 'access' },
      requirementRevisionIds: [unscopedReq1.id],
      scenarios: [
        {
          title: 'S1',
          requirementRevisionIds: [unscopedReq1.id],
          steps: [{ keyword: 'Given', text: 'a user' }]
        }
      ],
      gherkinText: 'Feature: Login',
      createdAt: t0
    });
    expect(resolveInitiativeScope(unscopedStory.scope)).toEqual(LEGACY_INITIATIVE_SCOPE);

    const unscopedMapping = createBacklogExportMapping({
      id: 'map-1',
      storyId: unscopedStory.id,
      baselineId: unscopedBaseline.id,
      provider: 'github',
      externalContainer: 'acme/app',
      externalWorkItemId: '42',
      exportContentHash: sha,
      exportedAt: t0,
      exportedBy: 'founder-1'
    });
    expect(resolveInitiativeScope(unscopedMapping.scope)).toEqual(LEGACY_INITIATIVE_SCOPE);
  });

  it('preserves scope across revisions and rejects scope changes on revise', () => {
    const rev1 = createSourceRevision({
      id: createSourceRevisionId('s@r1'),
      sourceId: createSourceId('s'),
      revision: 1,
      contentHash: 'h1',
      capturedAt: t0,
      scope: scopeA
    });
    const rev2 = reviseSource(rev1, {
      id: createSourceRevisionId('s@r2'),
      contentHash: 'h2',
      capturedAt: t0
    });
    expect(rev2.scope).toEqual(scopeA);

    expect(() =>
      reviseSource(rev1, {
        id: createSourceRevisionId('s@r3'),
        contentHash: 'h3',
        scope: createProductScope('prod-b')
      })
    ).toThrow(CrossScopeOwnershipError);

    const req1 = createRequirementRevision({
      id: createRequirementRevisionId('r1@r1'),
      requirementId: createRequirementId('r1'),
      revision: 1,
      statement: 'Req 1',
      category: 'business-rule',
      origin: 'EXPLICIT',
      evidence,
      scope: scopeA1
    });
    const req2 = reviseRequirement(req1, {
      id: createRequirementRevisionId('r1@r2'),
      statement: 'Req 1 updated'
    });
    expect(req2.scope).toEqual(scopeA1);

    expect(() =>
      reviseRequirement(req1, {
        id: createRequirementRevisionId('r1@r3'),
        scope: scopeA2
      })
    ).toThrow(CrossScopeOwnershipError);
  });

  it('enforces baseline and authority bundle scope consistency (product-wide policy allowed, cross-initiative/cross-product/legacy-mixed rejected)', () => {
    const reqA1 = createRequirementRevision({
      id: createRequirementRevisionId('rA1@r1'),
      requirementId: createRequirementId('rA1'),
      revision: 1,
      statement: 'Req A1',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence,
      scope: scopeA1
    });
    const reqA2 = createRequirementRevision({
      id: createRequirementRevisionId('rA2@r1'),
      requirementId: createRequirementId('rA2'),
      revision: 1,
      statement: 'Req A2',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence,
      scope: scopeA2
    });
    const reqB1 = createRequirementRevision({
      id: createRequirementRevisionId('rB1@r1'),
      requirementId: createRequirementId('rB1'),
      revision: 1,
      statement: 'Req B1',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence,
      scope: scopeB1
    });
    const reqLegacy = createRequirementRevision({
      id: createRequirementRevisionId('rLeg@r1'),
      requirementId: createRequirementId('rLeg'),
      revision: 1,
      statement: 'Req Legacy',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence
    });

    const prodAPolicy = createPolicyConstraintRevision({
      policyConstraintId: createPolicyConstraintId('pol-a'),
      revision: 1,
      statement: 'Product A security policy',
      authorityReference: 'SEC-001',
      createdAt: t0,
      createdBy: 'ciso',
      scope: scopeA
    });
    const prodBPolicy = createPolicyConstraintRevision({
      policyConstraintId: createPolicyConstraintId('pol-b'),
      revision: 1,
      statement: 'Product B security policy',
      authorityReference: 'SEC-002',
      createdAt: t0,
      createdBy: 'ciso',
      scope: createProductScope('prod-b')
    });

    // Valid: initiative A1 requirement + product A policy constraint
    const baselineA1 = createRequirementsBaseline({
      id: createRequirementsBaselineId('bl-a1'),
      requirements: [reqA1],
      policyConstraints: [prodAPolicy],
      createdAt: t0,
      createdBy: createReviewerId('rev-1'),
      scope: scopeA1
    });
    expect(baselineA1.scope).toEqual(scopeA1);

    const bundle = createAuthorityBundle({
      baseline: baselineA1,
      requirements: [reqA1],
      policyConstraints: [prodAPolicy]
    });
    expect(bundle.baseline.scope).toEqual(scopeA1);

    // Valid: omitted params.scope infers and persists scope from scoped member requirements
    const baselineInferredA1 = createRequirementsBaseline({
      id: createRequirementsBaselineId('bl-a1-inferred'),
      requirements: [reqA1],
      policyConstraints: [prodAPolicy],
      createdAt: t0,
      createdBy: createReviewerId('rev-1')
    });
    expect(baselineInferredA1.scope).toEqual(scopeA1);

    const inferredBundle = createAuthorityBundle({
      baseline: baselineInferredA1,
      requirements: [reqA1],
      policyConstraints: [prodAPolicy]
    });
    expect(inferredBundle.baseline.scope).toEqual(scopeA1);

    // Invalid: cross-initiative requirement
    expect(() =>
      createRequirementsBaseline({
        id: createRequirementsBaselineId('bl-bad-1'),
        requirements: [reqA1, reqA2],
        createdAt: t0,
        createdBy: createReviewerId('rev-1'),
        scope: scopeA1
      })
    ).toThrow(CrossScopeOwnershipError);

    // Invalid: cross-product requirement
    expect(() =>
      createRequirementsBaseline({
        id: createRequirementsBaselineId('bl-bad-2'),
        requirements: [reqB1],
        createdAt: t0,
        createdBy: createReviewerId('rev-1'),
        scope: scopeA1
      })
    ).toThrow(CrossScopeOwnershipError);

    // Invalid: legacy requirement in non-legacy baseline
    expect(() =>
      createRequirementsBaseline({
        id: createRequirementsBaselineId('bl-bad-3'),
        requirements: [reqLegacy],
        createdAt: t0,
        createdBy: createReviewerId('rev-1'),
        scope: scopeA1
      })
    ).toThrow(CrossScopeOwnershipError);

    // Invalid: cross-product policy constraint
    expect(() =>
      createRequirementsBaseline({
        id: createRequirementsBaselineId('bl-bad-4'),
        requirements: [reqA1],
        policyConstraints: [prodBPolicy],
        createdAt: t0,
        createdBy: createReviewerId('rev-1'),
        scope: scopeA1
      })
    ).toThrow(CrossScopeOwnershipError);
  });

  it('enforces ScopeInvariants helpers across sources, projections, stories, findings, and export mappings', () => {
    expect(() => assertSourceVisibleToScope(scopeA, scopeA1)).not.toThrow();
    expect(() => assertSourceVisibleToScope(scopeA1, scopeA1)).not.toThrow();
    expect(() => assertSourceVisibleToScope(scopeA1, scopeA2)).toThrow(CrossScopeOwnershipError);
    expect(() => assertSourceVisibleToScope(scopeA1, scopeA)).toThrow(CrossScopeOwnershipError);
    expect(() => assertSourceVisibleToScope(scopeA, scopeB1)).toThrow(CrossScopeOwnershipError);

    expect(() => assertProjectionScopeMatchesBaseline(scopeA1, scopeA1)).not.toThrow();
    expect(() => assertProjectionScopeMatchesBaseline(scopeA2, scopeA1)).toThrow(
      CrossScopeOwnershipError
    );

    expect(() => assertStoryScopeMatchesBaseline(scopeA1, scopeA1)).not.toThrow();
    expect(() => assertStoryScopeMatchesBaseline(scopeB1, scopeA1)).toThrow(
      CrossScopeOwnershipError
    );

    expect(() => assertFindingScopeMatchesRevisions(scopeA1, [scopeA1])).not.toThrow();
    expect(() => assertFindingScopeMatchesRevisions(scopeA1, [scopeA2])).toThrow(
      CrossScopeOwnershipError
    );

    const init = createInitiative({
      id: 'init-1',
      productId: 'prod-a',
      name: 'Init 1',
      slug: 'init-1',
      createdBy: 'founder-1'
    });
    const repoB = createRegisteredRepository({
      id: 'repo-b',
      productId: 'prod-b',
      provider: 'github',
      repositorySlug: 'acme/b',
      registeredBy: 'founder-1'
    });
    expect(() => assertExportMappingScopeMatchesInitiative(scopeA1, init)).not.toThrow();
    expect(() => assertExportMappingScopeMatchesInitiative(scopeA2, init)).toThrow(
      CrossScopeOwnershipError
    );
    expect(() => assertExportMappingScopeMatchesInitiative(scopeA1, init, repoB)).toThrow(
      CrossScopeOwnershipError
    );
  });

  it('validates explicit legacy scope migration plans and rejects silent/invalid migrations', () => {
    const prodA = createProduct({
      id: 'prod-a',
      name: 'Product A',
      slug: 'product-a',
      createdAt: t0,
      createdBy: 'founder-1'
    });
    const initA1 = createInitiative({
      id: 'init-1',
      productId: 'prod-a',
      name: 'Init 1',
      slug: 'init-1',
      createdAt: t0,
      createdBy: 'founder-1'
    });

    const validPlan = validateLegacyScopeMigration({
      sourceScope: LEGACY_INITIATIVE_SCOPE,
      targetProduct: prodA,
      targetInitiative: initA1,
      preservedEntityIds: ['req-1', 'bl-1'],
      migratedBy: createActorId('operator-1'),
      migratedAt: t0,
      rationale: 'Assign pre-MVP records to Product A / Init 1'
    });
    expect(validPlan.preservedEntityIds).toEqual(['req-1', 'bl-1']);

    // Non-legacy source rejected
    expect(() =>
      validateLegacyScopeMigration({
        sourceScope: scopeA1,
        targetProduct: prodA,
        targetInitiative: initA1,
        preservedEntityIds: ['req-1'],
        migratedBy: createActorId('operator-1'),
        migratedAt: t0,
        rationale: 'Invalid'
      })
    ).toThrow(LegacyScopeAssignmentError);

    // Archived target product rejected
    const archivedProdA = archiveProduct(prodA, { archivedBy: 'founder-1' });
    expect(() =>
      validateLegacyScopeMigration({
        sourceScope: LEGACY_PRODUCT_SCOPE,
        targetProduct: archivedProdA,
        preservedEntityIds: ['src-1'],
        migratedBy: createActorId('operator-1'),
        migratedAt: t0,
        rationale: 'Invalid'
      })
    ).toThrow(LegacyScopeAssignmentError);

    // Missing rationale rejected
    expect(() =>
      validateLegacyScopeMigration({
        sourceScope: LEGACY_PRODUCT_SCOPE,
        targetProduct: prodA,
        preservedEntityIds: ['src-1'],
        migratedBy: createActorId('operator-1'),
        migratedAt: t0,
        rationale: '   '
      })
    ).toThrow(LegacyScopeAssignmentError);

    // Cross-product target initiative rejected
    const initB1 = createInitiative({
      id: 'init-b1',
      productId: 'prod-b',
      name: 'Init B1',
      slug: 'init-b1',
      createdBy: 'founder-1'
    });
    expect(() =>
      validateLegacyScopeMigration({
        sourceScope: LEGACY_INITIATIVE_SCOPE,
        targetProduct: prodA,
        targetInitiative: initB1,
        preservedEntityIds: ['req-1'],
        migratedBy: createActorId('operator-1'),
        migratedAt: t0,
        rationale: 'Mismatch'
      })
    ).toThrow(CrossScopeOwnershipError);

    expect(resolveProductScope(undefined)).toEqual(LEGACY_PRODUCT_SCOPE);
  });
});
