import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  approveArchitecturePolicyException,
  approveArchitecturePolicyRevision,
  archiveProductArchitecturePolicy,
  ArchitecturePolicyInvalidStateError,
  createActorId,
  createAuthenticatedActor,
  createClarificationProposal,
  createClarificationProposalId,
  createArchitecturePolicyException,
  createArchitecturePolicyExceptionId,
  createArchitecturePolicyId,
  createArchitecturePolicyRevision,
  createArchitecturePolicyRevisionId,
  createInitiative,
  createInitiativeId,
  createInstant,
  createProduct,
  createProductArchitecturePolicy,
  createProductId,
  createProductScope,
  createRegisteredRepository,
  createRegisteredRepositoryId,
  getArchitecturePolicyProfileTemplate,
  IdempotencyConflictError,
  markArchitecturePolicyRevisionArchived,
  supersedeArchitecturePolicyRevision,
  type ProductId
} from '@solutions-studio/domain';
import type { IArchitecturePolicyRepository } from '../../../src/application/ports/persistence/IArchitecturePolicyRepository.js';
import { FilesystemArchitecturePolicyRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemArchitecturePolicyRepository.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { PostgresArchitecturePolicyRepository } from '../../../src/infrastructure/persistence/postgres/PostgresArchitecturePolicyRepository.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';

const NOW = createInstant('2026-12-22T12:00:00.000Z');
const FOUNDER = createAuthenticatedActor({
  id: createActorId('founder-1'),
  name: 'Founder',
  actorType: 'human',
  capabilities: ['product:manage', 'policy-constraint:author', 'candidate:approve']
});

describe('ArchitecturePolicyRepository contract (Postgres + Filesystem)', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function setupPostgres() {
    const db = new PGliteDatabaseClient();
    await new SchemaMigrationRunner({ db }).migrate();
    const reqRepo = new PostgresRequirementsRepository({
      db,
      objectStore: new InMemoryObjectStore()
    });
    const policyRepo = new PostgresArchitecturePolicyRepository(db);
    return { db, reqRepo, policyRepo };
  }

  async function setupFilesystem() {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'archpol-repo-'));
    cleanups.push(async () => {
      await fs.rm(tmpDir, { recursive: true, force: true });
    });
    const policyRepo = new FilesystemArchitecturePolicyRepository(tmpDir);
    return { tmpDir, policyRepo };
  }

  function runContractSuite(
    label: string,
    createRepo: () => Promise<{
      repo: IArchitecturePolicyRepository;
      productId: ProductId;
      repoId: string;
      initId: string;
      reload?: () => Promise<IArchitecturePolicyRepository>;
    }>
  ) {
    it(`${label}: persists policies, revisions, exceptions, single-active constraint, and idempotency`, async () => {
      const { repo, productId, repoId, reload } = await createRepo();
      const template = getArchitecturePolicyProfileTemplate(
        'clean-architecture-pragmatic-ddd-modular-monolith'
      );

      const pol1 = createProductArchitecturePolicy({
        id: createArchitecturePolicyId('archpol-1'),
        productId,
        slug: 'pol-1',
        name: 'Policy One',
        createdBy: FOUNDER.id,
        createdAt: NOW
      });
      const rev1 = createArchitecturePolicyRevision({
        id: createArchitecturePolicyRevisionId('archpolrev-1'),
        policyId: pol1.id,
        productId,
        revisionNumber: 1,
        profileKind: template.profileKind,
        specification: template.defaultSpecification,
        rationale: 'Initial',
        createdBy: FOUNDER.id,
        createdAt: NOW
      });

      const createRes = await repo.createPolicyWithInitialRevision({
        policy: { ...pol1, latestRevisionNumber: 1 },
        revision: rev1,
        idempotency: {
          operation: 'create-policy',
          idempotencyKey: 'k-create',
          requestDigest: 'a'.repeat(64)
        }
      });
      expect(createRes.replayed).toBe(false);

      // Idempotent replay
      const createReplay = await repo.createPolicyWithInitialRevision({
        policy: { ...pol1, latestRevisionNumber: 1 },
        revision: rev1,
        idempotency: {
          operation: 'create-policy',
          idempotencyKey: 'k-create',
          requestDigest: 'a'.repeat(64)
        }
      });
      expect(createReplay.replayed).toBe(true);
      expect(createReplay.policy.id).toBe(pol1.id);

      // Conflicting idempotency digest
      await expect(
        repo.createPolicyWithInitialRevision({
          policy: { ...pol1, latestRevisionNumber: 1 },
          revision: rev1,
          idempotency: {
            operation: 'create-policy',
            idempotencyKey: 'k-create',
            requestDigest: 'b'.repeat(64)
          }
        })
      ).rejects.toThrow(IdempotencyConflictError);

      // Single active policy per product enforced
      const pol2 = createProductArchitecturePolicy({
        id: createArchitecturePolicyId('archpol-2'),
        productId,
        slug: 'pol-2',
        name: 'Policy Two',
        createdBy: FOUNDER.id,
        createdAt: NOW
      });
      const rev2Pol2 = createArchitecturePolicyRevision({
        id: createArchitecturePolicyRevisionId('archpolrev-2-pol2'),
        policyId: pol2.id,
        productId,
        revisionNumber: 1,
        profileKind: template.profileKind,
        specification: template.defaultSpecification,
        rationale: 'Duplicate active',
        createdBy: FOUNDER.id,
        createdAt: NOW
      });
      await expect(
        repo.createPolicyWithInitialRevision({
          policy: { ...pol2, latestRevisionNumber: 1 },
          revision: rev2Pol2
        })
      ).rejects.toThrow(ArchitecturePolicyInvalidStateError);

      // Approve v1, create v2, approve v2 (supersedes v1)
      const approvedV1 = approveArchitecturePolicyRevision(
        { ...pol1, latestRevisionNumber: 1 },
        rev1,
        { actor: FOUNDER, rationale: 'Approve v1', approvedAt: NOW }
      );
      await repo.approveRevisionAtomic({
        policy: approvedV1.policy,
        approvedRevision: approvedV1.revision,
        idempotency: {
          operation: 'approve-revision',
          idempotencyKey: 'k-app-1',
          requestDigest: 'c'.repeat(64)
        }
      });

      const rev2 = createArchitecturePolicyRevision({
        id: createArchitecturePolicyRevisionId('archpolrev-2'),
        policyId: pol1.id,
        productId,
        revisionNumber: 2,
        supersedesRevisionId: rev1.id,
        profileKind: template.profileKind,
        specification: template.defaultSpecification,
        rationale: 'v2',
        createdBy: FOUNDER.id,
        createdAt: NOW
      });
      await repo.saveRevision({
        policy: { ...approvedV1.policy, latestRevisionNumber: 2 },
        revision: rev2
      });

      const approvedV2 = approveArchitecturePolicyRevision(
        { ...approvedV1.policy, latestRevisionNumber: 2 },
        rev2,
        { actor: FOUNDER, rationale: 'Approve v2', approvedAt: NOW }
      );
      await repo.approveRevisionAtomic({
        policy: approvedV2.policy,
        approvedRevision: approvedV2.revision,
        supersededRevision: supersedeArchitecturePolicyRevision(approvedV1.revision)
      });

      // Exception lifecycle
      const exc = createArchitecturePolicyException({
        id: createArchitecturePolicyExceptionId('archpolexc-1'),
        policyId: pol1.id,
        productId,
        basePolicyRevisionId: rev2.id,
        basePolicyDigest: rev2.policyDigest,
        scopeKind: 'repository',
        repositoryId: createRegisteredRepositoryId(repoId),
        overrides: [
          {
            ruleKey: 'domain-purity',
            overrideKind: 'relax-rule',
            statement: 'Allow shared logger',
            rationale: 'Legacy adapter',
            materiality: 'advisory'
          }
        ],
        applicabilityNotes: 'Repo 1',
        rationale: 'Scoped exception',
        createdBy: FOUNDER.id,
        createdAt: NOW
      });
      await repo.saveException({ exception: exc });

      const approvedExc = approveArchitecturePolicyException(exc, {
        actor: FOUNDER,
        rationale: 'Approve exc',
        approvedAt: NOW
      });
      await repo.updateExceptionAtomic({ exception: approvedExc });

      // Archive policy
      const archivedPolicy = archiveProductArchitecturePolicy(approvedV2.policy, {
        actor: FOUNDER,
        rationale: 'Done',
        archivedAt: NOW
      });
      await repo.archivePolicyAtomic({
        policy: archivedPolicy,
        archivedRevisions: [markArchitecturePolicyRevisionArchived(approvedV2.revision)]
      });

      const reloaded = reload ? await reload() : repo;
      const fetchedPol = await reloaded.findPolicyById(productId, pol1.id);
      expect(fetchedPol?.lifecycleState).toBe('ARCHIVED');
      const revs = await reloaded.listRevisionsForPolicy(productId, pol1.id);
      expect(revs.map((r) => r.status)).toEqual(['SUPERSEDED', 'ARCHIVED']);
      const excs = await reloaded.listExceptionsForPolicy(productId, pol1.id);
      expect(excs).toHaveLength(1);
      expect(excs[0]?.status).toBe('APPROVED');
    });
  }

  runContractSuite('Postgres', async () => {
    const { reqRepo, policyRepo } = await setupPostgres();
    const productId = createProductId('prod-pg-1');
    const repoId = 'regrepo-pg-1';
    const initId = 'init-pg-1';
    await reqRepo.saveProduct(
      createProduct({
        id: productId,
        name: 'PG Product',
        slug: 'pg-product',
        createdAt: NOW,
        createdBy: FOUNDER.id
      })
    );
    await reqRepo.saveRegisteredRepository(
      createRegisteredRepository({
        id: repoId,
        productId,
        provider: 'github',
        repositorySlug: 'acme/pg-repo',
        defaultBranch: 'main',
        visibility: 'private',
        registeredAt: NOW,
        registeredBy: FOUNDER.id
      })
    );
    await reqRepo.saveInitiative(
      createInitiative({
        id: createInitiativeId(initId),
        productId,
        name: 'Init PG',
        slug: 'init-pg',
        lifecycleState: 'ACTIVE',
        createdAt: NOW,
        createdBy: FOUNDER.id
      })
    );
    return { repo: policyRepo, productId, repoId, initId };
  });

  runContractSuite('Filesystem', async () => {
    const { tmpDir, policyRepo } = await setupFilesystem();
    return {
      repo: policyRepo,
      productId: createProductId('prod-fs-1'),
      repoId: 'regrepo-fs-1',
      initId: 'init-fs-1',
      reload: async () => new FilesystemArchitecturePolicyRepository(tmpDir)
    };
  });

  it('PostgresRequirementsRepository round-trips architecture-policy-anchored ClarificationProposal', async () => {
    const { reqRepo } = await setupPostgres();
    const productId = createProductId('prod-clar-1');
    await reqRepo.saveProduct(
      createProduct({
        id: productId,
        name: 'Clar Product',
        slug: 'clar-product',
        createdAt: NOW,
        createdBy: FOUNDER.id
      })
    );

    const proposal = createClarificationProposal({
      id: createClarificationProposalId('clarprop-arch-1'),
      scope: createProductScope(productId),
      inputDigest: '1'.repeat(64),
      groupKey: '3'.repeat(64),
      authorityClass: 'material-product-decision',
      requiresFounderDecision: true,
      findingIds: [],
      affectedArchitecturePolicyIds: [createArchitecturePolicyId('archpol-1')],
      architecturePolicyContext: {
        policyId: createArchitecturePolicyId('archpol-1'),
        policyRevisionId: createArchitecturePolicyRevisionId('archpolrev-1'),
        policyDigest: '2'.repeat(64)
      },
      architecturePolicyEvidence: [
        {
          kind: 'architecture-policy-revision',
          refId: 'archpolrev-1',
          digest: '2'.repeat(64),
          summary: 'Conflict detected'
        }
      ],
      affectedScopeSummary: 'Product policy',
      question: 'Keep base policy?',
      whyMaterial: 'Conflict',
      alternatives: [
        { id: 'keep', label: 'Keep', description: 'Keep base', tradeoffs: ['None'] },
        { id: 'revise', label: 'Revise', description: 'New rev', tradeoffs: ['Recompile'] }
      ],
      recommendedAlternativeId: 'keep',
      recommendationRationale: 'Consistent',
      recommendationTradeoffs: ['None'],
      evidence: [],
      establishedFacts: [
        {
          statement: 'Policy conflict exists',
          evidence: [],
          architecturePolicyEvidence: [
            {
              kind: 'architecture-policy-revision',
              refId: 'archpolrev-1',
              digest: '2'.repeat(64),
              summary: 'Conflict detected'
            }
          ]
        }
      ],
      isDesignRelated: false,
      designReferences: [],
      createdBy: FOUNDER.id,
      createdAt: NOW,
      updatedAt: NOW
    });

    await reqRepo.saveClarificationProposal(proposal);
    const loaded = await reqRepo.getClarificationProposal(
      proposal.id,
      createProductScope(productId)
    );
    expect(loaded).toBeDefined();
    expect(loaded?.affectedArchitecturePolicyIds).toEqual(['archpol-1']);
    expect(loaded?.architecturePolicyContext?.policyRevisionId).toBe('archpolrev-1');
    expect(loaded?.architecturePolicyEvidence).toHaveLength(1);
  });
});
