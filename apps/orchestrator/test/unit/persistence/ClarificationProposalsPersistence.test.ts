import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import {
  createActorId,
  createClarificationProposal,
  createClarificationProposalId,
  createDiscoverySessionId,
  createEvidenceLocator,
  createEvidenceReference,
  createFindingId,
  createInitiative,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createNonDecisionRemediationPath,
  createProduct,
  createProductId,
  createRemediationPathId,
  createSourceRevisionId,
  markProposalStale,
  resolveRemediationPath,
  supersedeProposal
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../../../src/application/ports/persistence/IRequirementsRepository.js';
import { OptimisticConcurrencyConflictError } from '../../../src/application/use-cases/ReconciliationErrors.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';

const NOW = createInstant('2026-12-21T12:00:00Z');
const LATER = createInstant('2026-12-21T13:00:00Z');
const SCOPE_A = createInitiativeScope('prod-1', 'init-1');
const SCOPE_B = createInitiativeScope('prod-1', 'init-2');
const SCOPE_OTHER_PROD = createInitiativeScope('prod-2', 'init-9');
const SESSION_1 = createDiscoverySessionId('sess-1');
const ACTOR = createActorId('founder-1');
const EV = createEvidenceReference(createSourceRevisionId('srev-1'), createEvidenceLocator('#L10'));

function buildProposal(id: string, scope = SCOPE_A, groupKey = 'a'.repeat(64)) {
  return createClarificationProposal({
    id: createClarificationProposalId(id),
    scope,
    sessionId: SESSION_1,
    inputDigest: '1'.repeat(64),
    groupKey,
    authorityClass: 'material-product-decision',
    requiresFounderDecision: true,
    findingIds: [createFindingId('find-1')],
    affectedRequirementRevisionIds: [],
    affectedScopeSummary: 'Scope summary',
    question: 'Question?',
    whyMaterial: 'Why material',
    alternatives: [
      { id: 'a1', label: 'Alt 1', description: 'Desc 1', tradeoffs: ['T1'] },
      { id: 'a2', label: 'Alt 2', description: 'Desc 2', tradeoffs: ['T2'] }
    ],
    recommendedAlternativeId: 'a1',
    recommendationRationale: 'Rationale',
    recommendationTradeoffs: ['Tradeoff'],
    evidence: [EV],
    establishedFacts: [{ statement: 'Fact', evidence: [EV] }],
    explicitAssumptions: ['Assumption'],
    isDesignRelated: false,
    designReferences: [],
    createdBy: ACTOR,
    createdAt: NOW,
    updatedAt: NOW
  });
}

async function seedProductsAndInitiatives(repo: IRequirementsRepository): Promise<void> {
  await repo.saveProduct(
    createProduct({
      id: createProductId('prod-1'),
      slug: 'prod-1',
      name: 'Prod 1',
      createdAt: NOW,
      createdBy: ACTOR
    })
  );
  await repo.saveProduct(
    createProduct({
      id: createProductId('prod-2'),
      slug: 'prod-2',
      name: 'Prod 2',
      createdAt: NOW,
      createdBy: ACTOR
    })
  );
  await repo.saveInitiative(
    createInitiative({
      id: createInitiativeId('init-1'),
      productId: createProductId('prod-1'),
      slug: 'init-1',
      name: 'Init 1',
      createdAt: NOW,
      createdBy: ACTOR
    })
  );
  await repo.saveInitiative(
    createInitiative({
      id: createInitiativeId('init-2'),
      productId: createProductId('prod-1'),
      slug: 'init-2',
      name: 'Init 2',
      createdAt: NOW,
      createdBy: ACTOR
    })
  );
  await repo.saveInitiative(
    createInitiative({
      id: createInitiativeId('init-9'),
      productId: createProductId('prod-2'),
      slug: 'init-9',
      name: 'Init 9',
      createdAt: NOW,
      createdBy: ACTOR
    })
  );
}

describe.each(['filesystem', 'postgres'] as const)(
  'ClarificationProposals persistence contract (%s)',
  (adapter) => {
    let tempDir: string | undefined;
    let pglite: PGlite | undefined;
    let repo: IRequirementsRepository;

    beforeEach(async () => {
      if (adapter === 'filesystem') {
        tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'prop-fs-'));
        repo = new FilesystemRequirementsRepository({ baseDir: tempDir });
      } else {
        pglite = new PGlite();
        const db = new PGliteDatabaseClient({ pgliteInstance: pglite });
        const runner = new SchemaMigrationRunner({ db });
        await runner.migrate();
        repo = new PostgresRequirementsRepository({
          db,
          objectStore: new InMemoryObjectStore()
        });
      }
      await seedProductsAndInitiatives(repo);
    });

    afterEach(async () => {
      if (tempDir) {
        await fs.rm(tempDir, { recursive: true, force: true });
      }
      if (pglite) {
        await pglite.close();
      }
    });

    it('saves, retrieves, enforces scope isolation, and enforces optimistic concurrency', async () => {
      const p1 = buildProposal('prop-1', SCOPE_A);
      await repo.saveClarificationProposal(p1);

      const loaded = await repo.getClarificationProposal(p1.id, SCOPE_A);
      expect(loaded?.id).toBe('prop-1');
      expect(loaded?.version).toBe(1);

      // Cross-initiative and cross-product isolation
      expect(await repo.getClarificationProposal(p1.id, SCOPE_B)).toBeUndefined();
      expect(await repo.getClarificationProposal(p1.id, SCOPE_OTHER_PROD)).toBeUndefined();
      expect(await repo.listClarificationProposals(SCOPE_B)).toEqual([]);

      // Optimistic concurrency conflict
      const stale = markProposalStale(p1, 'Obsolete', LATER);
      await expect(repo.updateClarificationProposal(stale, 99)).rejects.toThrow(
        OptimisticConcurrencyConflictError
      );

      // Valid update with expectedVersion=1
      await repo.updateClarificationProposal(stale, 1);
      const afterStale = await repo.getClarificationProposal(p1.id, SCOPE_A);
      expect(afterStale?.status).toBe('STALE');
      expect(afterStale?.version).toBe(2);

      // History filtering
      expect(await repo.listClarificationProposals(SCOPE_A)).toHaveLength(0);
      expect(await repo.listClarificationProposals(SCOPE_A, { includeHistory: true })).toHaveLength(
        1
      );
    });

    it('supports ANSWERED with modifiedDecisionContent and SUPERSEDED history', async () => {
      const p1 = buildProposal('prop-1', SCOPE_A, 'a'.repeat(64));
      const p2 = buildProposal('prop-2', SCOPE_A, 'b'.repeat(64));
      await repo.saveClarificationProposal(p1);
      await repo.saveClarificationProposal(p2);

      const answered = createClarificationProposal({
        ...p1,
        version: 2,
        status: 'ANSWERED',
        modifiedDecisionContent: 'Custom founder decision',
        decisionRationale: 'Modified rationale',
        answeredBy: ACTOR,
        answeredAt: LATER,
        updatedAt: LATER
      });
      await repo.updateClarificationProposal(answered, 1);
      const loadedAns = await repo.getClarificationProposal(p1.id, SCOPE_A);
      expect(loadedAns?.status).toBe('ANSWERED');
      expect(loadedAns?.modifiedDecisionContent).toBe('Custom founder decision');

      const sup = supersedeProposal(p2, createClarificationProposalId('prop-3'), LATER);
      await repo.updateClarificationProposal(sup, 1);
      const loadedSup = await repo.getClarificationProposal(p2.id, SCOPE_A);
      expect(loadedSup?.status).toBe('SUPERSEDED');
      expect(loadedSup?.supersededByProposalId).toBe('prop-3');
    });

    it('saves, updates, and resolves NonDecisionRemediationPaths with scope isolation', async () => {
      const rem = createNonDecisionRemediationPath({
        id: createRemediationPathId('rem-1'),
        scope: SCOPE_A,
        sessionId: SESSION_1,
        inputDigest: '1'.repeat(64),
        findingId: createFindingId('find-1'),
        findingStableKey: 'c'.repeat(64),
        remediationKind: 'supply-missing-evidence',
        actionRequired: 'Upload API spec',
        rationale: 'Missing spec',
        missingEvidence: ['API spec'],
        createdBy: ACTOR,
        createdAt: NOW,
        updatedAt: NOW
      });
      await repo.saveClarificationRemediationPath(rem);

      expect(await repo.listClarificationRemediationPaths(SCOPE_A)).toHaveLength(1);
      expect(await repo.listClarificationRemediationPaths(SCOPE_B)).toHaveLength(0);

      const resolved = resolveRemediationPath(rem, 'Spec uploaded', LATER);
      await repo.updateClarificationRemediationPath(resolved);

      expect(await repo.listClarificationRemediationPaths(SCOPE_A)).toHaveLength(0);
      expect(
        await repo.listClarificationRemediationPaths(SCOPE_A, { includeResolved: true })
      ).toHaveLength(1);
    });
  }
);

describe('FilesystemRequirementsRepository proposal/remediation path safety', () => {
  let tempDir: string;
  let fsRepo: FilesystemRequirementsRepository;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'clarification-fs-safety-'));
    fsRepo = new FilesystemRequirementsRepository({ baseDir: tempDir });
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('rejects path traversal identifiers for clarification proposals and remediation paths', async () => {
    await expect(
      fsRepo.getClarificationProposal(createClarificationProposalId('../escape'), SCOPE_A)
    ).rejects.toThrow(/path separators or traversal sequences/);

    await expect(
      fsRepo.getClarificationProposal(createClarificationProposalId('sub/escape'), SCOPE_A)
    ).rejects.toThrow(/path separators or traversal sequences/);

    const badRemediation = createNonDecisionRemediationPath({
      id: createRemediationPathId('../escape'),
      scope: SCOPE_A,
      sessionId: SESSION_1,
      inputDigest: '1'.repeat(64),
      findingId: createFindingId('find-1'),
      findingStableKey: 'c'.repeat(64),
      remediationKind: 'supply-missing-evidence',
      actionRequired: 'Upload API spec',
      rationale: 'Missing spec',
      missingEvidence: ['API spec'],
      createdBy: ACTOR,
      createdAt: NOW,
      updatedAt: NOW
    });

    await expect(fsRepo.saveClarificationRemediationPath(badRemediation)).rejects.toThrow(
      /path separators or traversal sequences/
    );
  });
});
