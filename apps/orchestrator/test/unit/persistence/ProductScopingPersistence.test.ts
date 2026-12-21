import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { PGlite } from '@electric-sql/pglite';
import {
  ArchivedScopeMutationError,
  CrossScopeOwnershipError,
  InvalidScopeError,
  LEGACY_INITIATIVE_SCOPE,
  LEGACY_PRODUCT_ID,
  LEGACY_PRODUCT_SCOPE,
  LegacyScopeAssignmentError,
  createActorId,
  createCandidateFinding,
  createEngineeringDecision,
  createEngineeringDecisionId,
  createFindingId,
  createInitiative,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createPolicyConstraintId,
  createPolicyConstraintRevision,
  createPolicyConstraintRevisionId,
  createProduct,
  createProductId,
  createProductScope,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  createSourceId,
  createStoryId
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../../../src/application/ports/persistence/IRequirementsRepository.js';
import type { IObjectStore } from '../../../src/application/ports/persistence/IObjectStore.js';
import {
  CreateProductUseCase,
  ArchiveProductUseCase,
  RenameProductUseCase,
  CreateInitiativeUseCase,
  MigrateLegacyScopeUseCase,
  ScopedBinaryObjectUseCase,
  UnknownScopedBinaryObjectError
} from '../../../src/application/use-cases/product/index.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemObjectStore } from '../../../src/infrastructure/persistence/object-store/FilesystemObjectStore.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { BackupService } from '../../../src/infrastructure/persistence/backup/BackupService.js';
import { RestoreService } from '../../../src/infrastructure/persistence/backup/RestoreService.js';

interface AdapterHarness {
  readonly name: string;
  create(): Promise<{
    repo: IRequirementsRepository;
    objectStore: IObjectStore;
    seedLegacyUnscoped?(): Promise<void>;
    cleanup(): Promise<void>;
  }>;
}

const harnesses: AdapterHarness[] = [
  {
    name: 'FilesystemRequirementsRepository',
    async create() {
      const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fs-scope-test-'));
      const objectStore = new FilesystemObjectStore({ baseDir: path.join(tempDir, 'blobs') });
      const repo = new FilesystemRequirementsRepository({ baseDir: tempDir, objectStore });
      return {
        repo,
        objectStore,
        cleanup: async () => {
          await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
        }
      };
    }
  },
  {
    name: 'PostgresRequirementsRepository',
    async create() {
      const pglite = new PGlite();
      const db = new PGliteDatabaseClient({ pgliteInstance: pglite });
      const runner = new SchemaMigrationRunner({ db });
      await runner.migrate();
      const objectStore = new InMemoryObjectStore();
      const repo = new PostgresRequirementsRepository({ db, objectStore });
      return {
        repo,
        objectStore,
        cleanup: async () => {
          await db.close().catch(() => {});
          await pglite.close().catch(() => {});
        }
      };
    }
  }
];

function sha256Hex(content: Buffer | string): string {
  return crypto.createHash('sha256').update(content).digest('hex');
}

describe.each(harnesses)('Product Scoping Persistence ($name)', (harness) => {
  let repo: IRequirementsRepository;
  let cleanup: () => Promise<void>;

  beforeEach(async () => {
    const created = await harness.create();
    repo = created.repo;
    cleanup = created.cleanup;
  });

  afterEach(async () => {
    await cleanup();
  });

  it('creates, lists, renames, and archives products and initiatives, rejecting archived mutations', async () => {
    const actor = createActorId('operator-1');
    const createProductUc = new CreateProductUseCase(repo);
    const renameProductUc = new RenameProductUseCase(repo);
    const archiveProductUc = new ArchiveProductUseCase(repo);
    const createInitiativeUc = new CreateInitiativeUseCase(repo);

    const prod = await createProductUc.execute({
      name: 'Alpha Studio',
      slug: 'alpha-studio',
      description: 'First product',
      createdBy: actor
    });
    expect(prod.lifecycleState).toBe('ACTIVE');

    const init = await createInitiativeUc.execute({
      productId: prod.id,
      name: 'Core MVP',
      slug: 'core-mvp',
      createdBy: actor
    });
    expect(init.productId).toBe(prod.id);

    const renamed = await renameProductUc.execute({
      productId: prod.id,
      name: 'Alpha Studio Pro',
      description: 'Updated'
    });
    expect(renamed.name).toBe('Alpha Studio Pro');

    const listed = await repo.listProducts();
    expect(listed.some((p) => p.id === prod.id && p.name === 'Alpha Studio Pro')).toBe(true);

    const archived = await archiveProductUc.execute({
      productId: prod.id,
      archivedBy: actor,
      rationale: 'Completed'
    });
    expect(archived.lifecycleState).toBe('ARCHIVED');

    await expect(
      renameProductUc.execute({ productId: prod.id, name: 'Should Fail' })
    ).rejects.toThrow(ArchivedScopeMutationError);

    await expect(
      createInitiativeUc.execute({
        productId: prod.id,
        name: 'Late Initiative',
        slug: 'late-init',
        createdBy: actor
      })
    ).rejects.toThrow(ArchivedScopeMutationError);
  });

  it('isolates two products across requirements, findings, baselines, policy constraints, decisions, stories, and fails closed when scope is omitted', async () => {
    const actor = createActorId('operator-1');
    const reviewer = createReviewerId('reviewer-1');
    const ts = createInstant('2026-01-01T00:00:00.000Z');

    const prodA = createProduct({
      id: createProductId('PROD-A'),
      name: 'Product A',
      slug: 'product-a',
      createdAt: ts,
      createdBy: actor
    });
    const initA = createInitiative({
      id: createInitiativeId('INIT-A'),
      productId: prodA.id,
      name: 'Initiative A',
      slug: 'init-a',
      createdAt: ts,
      createdBy: actor
    });
    const prodB = createProduct({
      id: createProductId('PROD-B'),
      name: 'Product B',
      slug: 'product-b',
      createdAt: ts,
      createdBy: actor
    });
    const initB = createInitiative({
      id: createInitiativeId('INIT-B'),
      productId: prodB.id,
      name: 'Initiative B',
      slug: 'init-b',
      createdAt: ts,
      createdBy: actor
    });

    await repo.saveProduct(prodA);
    await repo.saveInitiative(initA);
    await repo.saveProduct(prodB);
    await repo.saveInitiative(initB);

    const scopeA = createInitiativeScope(prodA.id, initA.id);
    const scopeB = createInitiativeScope(prodB.id, initB.id);

    const srcA = createSourceId('SRC-A');
    const srcRecordA = await repo.captureSourceRevision({
      sourceId: srcA,
      sourceType: 'interview',
      markdownText: '# Spec A\n\nSystem A must isolate records.\n',
      capturedAt: ts,
      actorId: actor,
      scope: scopeA
    });
    const srcRevA = srcRecordA.revision.id;
    const locA = srcRecordA.locatorIndex[0].locator;

    const srcB = createSourceId('SRC-B');
    const srcRecordB = await repo.captureSourceRevision({
      sourceId: srcB,
      sourceType: 'interview',
      markdownText: '# Spec B\n\nSystem B must remain hidden from A.\n',
      capturedAt: ts,
      actorId: actor,
      scope: scopeB
    });
    const srcRevB = srcRecordB.revision.id;
    const locB = srcRecordB.locatorIndex[0].locator;

    const reqRevA = createRequirementRevision({
      id: createRequirementRevisionId('REQ-A-R1'),
      requirementId: createRequirementId('REQ-A'),
      revision: 1,
      statement: 'System A must isolate records',
      category: 'nfr',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence: [{ sourceRevisionId: srcRevA, locator: locA }],
      actorId: actor,
      scope: scopeA
    });
    const reqRevB = createRequirementRevision({
      id: createRequirementRevisionId('REQ-B-R1'),
      requirementId: createRequirementId('REQ-B'),
      revision: 1,
      statement: 'System B must remain hidden from A',
      category: 'nfr',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence: [{ sourceRevisionId: srcRevB, locator: locB }],
      actorId: actor,
      scope: scopeB
    });
    await repo.saveRequirementRevision(reqRevA);
    await repo.saveRequirementRevision(reqRevB);

    const findingA = createCandidateFinding({
      id: createFindingId('FIND-A'),
      type: 'missing-authorization',
      affectedRequirementRevisions: [reqRevA.id],
      evidence: [{ sourceRevisionId: srcRevA, locator: locA }],
      discoveredBy: 'heuristic',
      disposition: 'OPEN',
      scope: scopeA
    });
    const findingB = createCandidateFinding({
      id: createFindingId('FIND-B'),
      type: 'missing-authorization',
      affectedRequirementRevisions: [reqRevB.id],
      evidence: [{ sourceRevisionId: srcRevB, locator: locB }],
      discoveredBy: 'heuristic',
      disposition: 'OPEN',
      scope: scopeB
    });
    await repo.saveCandidateFinding(findingA);
    await repo.saveCandidateFinding(findingB);

    const baseA = createRequirementsBaseline({
      id: createRequirementsBaselineId('BASE-A'),
      requirements: [reqRevA],
      createdAt: ts,
      createdBy: reviewer,
      scope: scopeA
    });
    const baseB = createRequirementsBaseline({
      id: createRequirementsBaselineId('BASE-B'),
      requirements: [reqRevB],
      createdAt: ts,
      createdBy: reviewer,
      scope: scopeB
    });
    await repo.saveRequirementsBaseline(baseA);
    await repo.saveRequirementsBaseline(baseB);

    const pcA = createPolicyConstraintRevision({
      id: createPolicyConstraintRevisionId('PC-A-R1'),
      policyConstraintId: createPolicyConstraintId('PC-A'),
      revision: 1,
      statement: 'Policy statement A',
      authorityReference: 'SEC-001',
      createdBy: actor,
      scope: createProductScope(prodA.id)
    });
    await repo.savePolicyConstraintRevision(pcA);

    const decB = createEngineeringDecision({
      id: createEngineeringDecisionId('DEC-B'),
      baselineId: baseB.id,
      statement: 'Decision B',
      rationale: 'Rationale B',
      requirementRevisionIds: [reqRevB.id],
      createdAt: ts,
      createdBy: actor,
      scope: scopeB
    });
    await repo.saveEngineeringDecision(decB);

    await repo.saveProjectionRecord({
      id: 'PROJ-B',
      baselineId: baseB.id,
      requirementRevisionIds: [reqRevB.id],
      artifactType: 'gherkin_stories',
      content: 'Feature: Story B',
      metadata: {
        baselineId: baseB.id,
        requirementRevisionIds: [reqRevB.id],
        artifactType: 'gherkin_stories',
        declaredProvenance: {
          baselineId: baseB.id,
          requirementRevisionIds: [reqRevB.id]
        },
        configuredExecution: {
          provider: 'fake',
          model: 'test',
          artifactType: 'gherkin_stories'
        },
        measuredVerification: {
          repairsNeeded: 0,
          attemptCount: 1,
          contentHash: 'hash-proj-b',
          verifiedAt: ts
        }
      },
      createdAt: ts,
      scope: scopeB
    });

    await repo.saveStory({
      id: createStoryId('STORY-B'),
      baselineId: baseB.id,
      projectionId: 'PROJ-B',
      title: 'Story B',
      narrative: {
        role: 'operator',
        feature: 'manage isolated workspace',
        benefit: 'data stays isolated'
      },
      requirementRevisionIds: [reqRevB.id],
      scenarios: [
        {
          id: 'SCEN-B-1',
          title: 'Story B scenario',
          requirementRevisionIds: [reqRevB.id],
          steps: [
            { keyword: 'Given', text: 'Product B' },
            { keyword: 'When', text: 'Operator queries' },
            { keyword: 'Then', text: 'Only Product B data returns' }
          ]
        }
      ],
      acceptanceCriteria: ['AC B'],
      gherkinText:
        'Feature: Story B\n  Scenario: Story B scenario\n    Given Product B\n    When Operator queries\n    Then Only Product B data returns',
      metadata: {
        baselineId: baseB.id,
        requirementRevisionIds: [reqRevB.id],
        artifactType: 'gherkin_stories',
        declaredProvenance: {
          baselineId: baseB.id,
          requirementRevisionIds: [reqRevB.id]
        },
        configuredExecution: {
          provider: 'fake',
          model: 'test',
          artifactType: 'gherkin_stories'
        },
        measuredVerification: {
          repairsNeeded: 0,
          attemptCount: 1,
          contentHash: 'hash-proj-b',
          verifiedAt: ts
        }
      },
      createdAt: ts,
      dependencies: [],
      scope: scopeB
    });

    // Cross-product lookups return undefined / empty lists
    expect(await repo.getSourceRevision(srcRevB, scopeA)).toBeUndefined();
    expect(await repo.getRequirementRevision(reqRevB.id, scopeA)).toBeUndefined();
    expect(await repo.getCandidateFinding(findingB.id, scopeA)).toBeUndefined();
    expect(await repo.getRequirementsBaseline(baseB.id, scopeA)).toBeUndefined();
    expect(await repo.getEngineeringDecision(decB.id, scopeA)).toBeUndefined();
    expect(await repo.getStory(createStoryId('STORY-B'), scopeA)).toBeUndefined();
    expect(await repo.listRequirementsBaselines(scopeA)).toHaveLength(1);
    expect(await repo.listStories(baseB.id, scopeA)).toHaveLength(0);
    expect(
      await repo.listPolicyConstraintRevisions(pcA.policyConstraintId, createProductScope(prodB.id))
    ).toHaveLength(0);
    // Product-scoped policy constraint IS visible to Product A's initiative
    expect(await repo.listPolicyConstraintRevisions(pcA.policyConstraintId, scopeA)).toHaveLength(
      1
    );

    // Omitted-scope reads fail closed (only return legacy scope, never Product A or B)
    expect(await repo.listRequirementsBaselines()).toHaveLength(0);
    expect(await repo.getRequirementsBaseline(baseA.id)).toBeUndefined();
    expect(await repo.getRequirementRevision(reqRevB.id)).toBeUndefined();
    expect(await repo.getCandidateFinding(findingA.id)).toBeUndefined();
    expect(await repo.getEngineeringDecision(decB.id)).toBeUndefined();
    expect(await repo.getStory(createStoryId('STORY-B'))).toBeUndefined();
  });

  it('enforces binary object conditional invariants, source visibility, and cross-product isolation', async () => {
    const actor = createActorId('operator-1');
    const ts = createInstant('2026-01-01T00:00:00.000Z');
    const prodA = createProduct({
      id: createProductId('PROD-BIN-A'),
      name: 'Bin A',
      slug: 'bin-a',
      createdAt: ts,
      createdBy: actor
    });
    const initA = createInitiative({
      id: createInitiativeId('INIT-BIN-A'),
      productId: prodA.id,
      name: 'Init Bin A',
      slug: 'init-bin-a',
      createdAt: ts,
      createdBy: actor
    });
    const prodB = createProduct({
      id: createProductId('PROD-BIN-B'),
      name: 'Bin B',
      slug: 'bin-b',
      createdAt: ts,
      createdBy: actor
    });
    const initB = createInitiative({
      id: createInitiativeId('INIT-BIN-B'),
      productId: prodB.id,
      name: 'Init Bin B',
      slug: 'init-bin-b',
      createdAt: ts,
      createdBy: actor
    });
    await repo.saveProduct(prodA);
    await repo.saveInitiative(initA);
    await repo.saveProduct(prodB);
    await repo.saveInitiative(initB);

    const srcRecordBinA = await repo.captureSourceRevision({
      sourceId: createSourceId('SRC-BIN-A'),
      sourceType: 'interview',
      markdownText: '# Design Tokens\n\nLight theme tokens.\n',
      capturedAt: ts,
      actorId: actor,
      scope: createProductScope(prodA.id)
    });
    const srcRevA = srcRecordBinA.revision.id;

    const binUc = new ScopedBinaryObjectUseCase(repo);
    const bytesA = Buffer.from('png-binary-payload-a', 'utf8');
    const savedProductDesign = await binUc.save({
      id: 'BIN-A-1',
      scope: createProductScope(prodA.id),
      objectKey: `products/${prodA.id}/objects/design-system.png`,
      originalPath: 'design/design-system.png',
      mimeType: 'image/png',
      artifactKind: 'product-design-system',
      sourceRevisionId: srcRevA,
      metadata: { theme: 'light' },
      createdAt: ts,
      createdBy: actor,
      content: bytesA
    });
    expect(savedProductDesign.scopeKind).toBe('product');

    // Mismatched artifactKind <-> scopeKind fails closed
    await expect(
      binUc.save({
        id: 'BIN-BAD-1',
        scope: createProductScope(prodA.id),
        objectKey: `products/${prodA.id}/objects/bad.png`,
        originalPath: 'bad.png',
        mimeType: 'image/png',
        artifactKind: 'initiative-design-package',
        createdAt: ts,
        createdBy: actor,
        content: bytesA
      })
    ).rejects.toThrow();

    // Cross-product sourceRevisionId fails closed
    await expect(
      binUc.save({
        id: 'BIN-BAD-2',
        scope: createInitiativeScope(prodB.id, initB.id),
        objectKey: `products/${prodB.id}/initiatives/${initB.id}/screen.png`,
        originalPath: 'screen.png',
        mimeType: 'image/png',
        artifactKind: 'initiative-design-package',
        sourceRevisionId: srcRevA,
        createdAt: ts,
        createdBy: actor,
        content: bytesA
      })
    ).rejects.toThrow(CrossScopeOwnershipError);

    // Reading from Product B fails closed (never exposes Product A binary object)
    expect(
      await repo.getScopedBinaryObject('BIN-A-1', createProductScope(prodB.id))
    ).toBeUndefined();
    expect(
      await repo.getScopedBinaryObjectContent('BIN-A-1', createInitiativeScope(prodB.id, initB.id))
    ).toBeUndefined();
    await expect(binUc.getMetadata('BIN-A-1', createProductScope(prodB.id))).rejects.toThrow(
      UnknownScopedBinaryObjectError
    );
    await expect(
      binUc.getContent('BIN-A-1', createInitiativeScope(prodB.id, initB.id))
    ).rejects.toThrow(UnknownScopedBinaryObjectError);

    // Reading from Product A's initiative succeeds (product-scoped artifact is visible to initiatives in same product)
    const readBack = await binUc.getContent('BIN-A-1', createInitiativeScope(prodA.id, initA.id));
    expect(Buffer.from(readBack.content).toString('utf8')).toBe('png-binary-payload-a');
  });

  it('migrates legacy records with referential closure and rejects partial/empty migrations', async () => {
    const actor = createActorId('operator-1');
    const reviewer = createReviewerId('reviewer-1');
    const ts = createInstant('2026-01-01T00:00:00.000Z');

    const migrateUc = new MigrateLegacyScopeUseCase(repo);

    // Create target active product & initiative
    const targetProd = createProduct({
      id: createProductId('PROD-TARGET'),
      name: 'Target Prod',
      slug: 'target-prod',
      createdAt: ts,
      createdBy: actor
    });
    const targetInit = createInitiative({
      id: createInitiativeId('INIT-TARGET'),
      productId: targetProd.id,
      name: 'Target Init',
      slug: 'target-init',
      createdAt: ts,
      createdBy: actor
    });
    await repo.saveProduct(targetProd);
    await repo.saveInitiative(targetInit);

    // Empty legacy workspace fails cleanly
    await expect(
      migrateUc.execute({
        targetProductId: targetProd.id,
        targetInitiativeId: targetInit.id,
        migratedBy: actor,
        migratedAt: ts,
        rationale: 'Migrate empty check',
        migrateAll: true
      })
    ).rejects.toThrow(LegacyScopeAssignmentError);

    // Seed legacy records (omitted scope -> LEGACY_PRODUCT_SCOPE / LEGACY_INITIATIVE_SCOPE)
    const legacySrcRecord = await repo.captureSourceRevision({
      sourceId: createSourceId('SRC-LEG'),
      sourceType: 'interview',
      markdownText: '# Legacy Spec\n\nLegacy system requirement.\n',
      capturedAt: ts,
      actorId: actor
    });
    const legacySrcRevId = legacySrcRecord.revision.id;
    const legacyLoc = legacySrcRecord.locatorIndex[0].locator;
    const legacyReqRev = createRequirementRevision({
      id: createRequirementRevisionId('REQ-LEG-R1'),
      requirementId: createRequirementId('REQ-LEG'),
      revision: 1,
      statement: 'Legacy system requirement',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence: [{ sourceRevisionId: legacySrcRevId, locator: legacyLoc }],
      actorId: actor
    });
    await repo.saveRequirementRevision(legacyReqRev);
    const legacyBaseline = createRequirementsBaseline({
      id: createRequirementsBaselineId('BASE-LEG'),
      requirements: [legacyReqRev],
      createdAt: ts,
      createdBy: reviewer
    });
    await repo.saveRequirementsBaseline(legacyBaseline);

    // Partial graph missing dependency fails closed
    await expect(
      migrateUc.execute({
        targetProductId: targetProd.id,
        targetInitiativeId: targetInit.id,
        migratedBy: actor,
        migratedAt: ts,
        rationale: 'Partial migration check',
        preservedEntityIds: [legacyBaseline.id]
      })
    ).rejects.toThrow(InvalidScopeError);

    // Full workspace migration moves connected source & initiative entities atomically
    const result = await migrateUc.execute({
      targetProductId: targetProd.id,
      targetInitiativeId: targetInit.id,
      migratedBy: actor,
      migratedAt: ts,
      rationale: 'Full migration',
      migrateAll: true
    });
    expect(result.migratedCounts.baselines).toBe(1);
    expect(result.migratedCounts.requirements).toBe(1);

    const targetScope = createInitiativeScope(targetProd.id, targetInit.id);
    expect(await repo.getRequirementsBaseline(legacyBaseline.id, targetScope)).toBeDefined();
    expect(await repo.getSourceRevision(legacySrcRevId, targetScope)).toBeDefined();
    // Legacy workspace no longer owns the migrated baseline
    expect(
      await repo.getRequirementsBaseline(legacyBaseline.id, LEGACY_INITIATIVE_SCOPE)
    ).toBeUndefined();
  });
});

describe('Postgres BackupService & RestoreService with Product Scoping & Binary Objects', () => {
  it('preserves two-product isolation, legacy workspace, and binary object blobs across backup and restore', async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dr-scope-test-'));
    const pglite = new PGlite();
    const db = new PGliteDatabaseClient({ pgliteInstance: pglite });
    await new SchemaMigrationRunner({ db }).migrate();
    const objectStore = new InMemoryObjectStore();
    const repo = new PostgresRequirementsRepository({ db, objectStore });

    try {
      const actor = createActorId('operator-1');
      const reviewer = createReviewerId('reviewer-1');
      const ts = createInstant('2026-01-01T00:00:00.000Z');

      const prodA = createProduct({
        id: createProductId('PROD-DR-A'),
        name: 'DR A',
        slug: 'dr-a',
        createdAt: ts,
        createdBy: actor
      });
      const initA = createInitiative({
        id: createInitiativeId('INIT-DR-A'),
        productId: prodA.id,
        name: 'DR Init A',
        slug: 'dr-init-a',
        createdAt: ts,
        createdBy: actor
      });
      const prodB = createProduct({
        id: createProductId('PROD-DR-B'),
        name: 'DR B',
        slug: 'dr-b',
        createdAt: ts,
        createdBy: actor
      });
      await repo.saveProduct(prodA);
      await repo.saveInitiative(initA);
      await repo.saveProduct(prodB);

      const scopeA = createInitiativeScope(prodA.id, initA.id);
      const srcRecordA = await repo.captureSourceRevision({
        sourceId: createSourceId('SRC-DR-A'),
        sourceType: 'interview',
        markdownText: '# DR Spec A\n\nDR statement A.\n',
        capturedAt: ts,
        actorId: actor,
        scope: scopeA
      });
      const srcRevA = srcRecordA.revision.id;
      const locA = srcRecordA.locatorIndex[0].locator;
      const reqRevA = createRequirementRevision({
        id: createRequirementRevisionId('REQ-DR-A-R1'),
        requirementId: createRequirementId('REQ-DR-A'),
        revision: 1,
        statement: 'DR statement A',
        category: 'nfr',
        origin: 'EXPLICIT',
        reviewState: 'ACCEPTED',
        resolutionState: 'CLEAR',
        evidence: [{ sourceRevisionId: srcRevA, locator: locA }],
        actorId: actor,
        scope: scopeA
      });
      await repo.saveRequirementRevision(reqRevA);
      const baseA = createRequirementsBaseline({
        id: createRequirementsBaselineId('BASE-DR-A'),
        requirements: [reqRevA],
        createdAt: ts,
        createdBy: reviewer,
        scope: scopeA
      });
      await repo.saveRequirementsBaseline(baseA);

      const binPayload = Buffer.from('binary-design-asset-bytes', 'utf8');
      await repo.saveScopedBinaryObject({
        record: {
          id: 'BIN-DR-A',
          productId: prodA.id,
          scopeKind: 'product',
          objectKey: `products/${prodA.id}/objects/asset.png`,
          originalPath: 'design/asset.png',
          mimeType: 'image/png',
          byteCount: binPayload.byteLength,
          contentHash: sha256Hex(binPayload),
          artifactKind: 'product-design-system',
          metadata: { version: 1 },
          createdAt: ts,
          createdBy: actor
        },
        content: binPayload
      });

      const backupDir = path.join(tempDir, 'backup-1');
      const backupService = new BackupService({ db, objectStore, targetDir: backupDir });
      await backupService.createBackup();

      // Wipe database into a fresh instance to prove full restore
      const pglite2 = new PGlite();
      const db2 = new PGliteDatabaseClient({ pgliteInstance: pglite2 });
      await new SchemaMigrationRunner({ db: db2 }).migrate();
      const objectStore2 = new InMemoryObjectStore();
      const repo2 = new PostgresRequirementsRepository({ db: db2, objectStore: objectStore2 });

      const restoreService = new RestoreService({
        db: db2,
        repo: repo2,
        objectStore: objectStore2,
        backupDir
      });
      const verification = await restoreService.restore();

      expect(verification.verified).toBe(true);
      expect(verification.checksumsVerified).toBe(true);
      expect(verification.verifiedProducts?.length).toBeGreaterThanOrEqual(3); // Legacy + DR A + DR B
      expect(verification.verifiedScopedBinaryObjects).toContain('BIN-DR-A');
      expect(await repo2.getRequirementsBaseline(baseA.id, scopeA)).toBeDefined();
      expect(
        await repo2.getScopedBinaryObject('BIN-DR-A', createProductScope(prodB.id))
      ).toBeUndefined();
      expect(
        Buffer.from(
          (await repo2.getScopedBinaryObjectContent('BIN-DR-A', scopeA))!.content
        ).toString('utf8')
      ).toBe('binary-design-asset-bytes');
      expect((await repo2.getProduct(createProductId(LEGACY_PRODUCT_ID)))?.isLegacy).toBe(true);
      expect(LEGACY_PRODUCT_SCOPE.productId).toBe(LEGACY_PRODUCT_ID);

      await db2.close().catch(() => {});
      await pglite2.close().catch(() => {});
    } finally {
      await db.close().catch(() => {});
      await pglite.close().catch(() => {});
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
  });
});
