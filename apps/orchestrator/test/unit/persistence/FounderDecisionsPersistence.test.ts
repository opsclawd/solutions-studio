import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import {
  applyFounderDecisionToProposal,
  createActorId,
  createCandidateFinding,
  createClarificationProposal,
  createClarificationProposalId,
  createDecisionBulkBatchId,
  createDiscoverySessionId,
  createEvidenceLocator,
  createEvidenceReference,
  createFindingId,
  createFounderDecisionId,
  createFounderDecisionRecord,
  createInitiative,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createProduct,
  createProductId,
  createSourceId,
  createSourceRevisionId,
  resolveFinding
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../../../src/application/ports/persistence/IRequirementsRepository.js';
import { OptimisticConcurrencyConflictError } from '../../../src/application/use-cases/ReconciliationErrors.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { BackupService } from '../../../src/infrastructure/persistence/backup/BackupService.js';
import { RestoreService } from '../../../src/infrastructure/persistence/backup/RestoreService.js';

const NOW = createInstant('2026-12-21T12:00:00Z');
const LATER = createInstant('2026-12-21T13:00:00Z');
const SCOPE_A = createInitiativeScope('prod-1', 'init-1');
const SCOPE_B = createInitiativeScope('prod-1', 'init-2');
const SESSION_1 = createDiscoverySessionId('sess-1');
const ACTOR = createActorId('founder-1');
const EV = createEvidenceReference(createSourceRevisionId('srev-1'), createEvidenceLocator('#L10'));

function buildProposal(id: string, findingIds = [createFindingId('find-1')], scope = SCOPE_A) {
  return createClarificationProposal({
    id: createClarificationProposalId(id),
    scope,
    sessionId: SESSION_1,
    inputDigest: '1'.repeat(64),
    groupKey: 'a'.repeat(64),
    authorityClass: 'material-product-decision',
    requiresFounderDecision: true,
    findingIds,
    affectedRequirementRevisionIds: [],
    affectedScopeSummary: 'Scope summary',
    question: `Question for ${id}?`,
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

async function seedScope(repo: IRequirementsRepository): Promise<void> {
  await repo.saveProduct(
    createProduct({
      id: createProductId('prod-1'),
      slug: 'prod-1',
      name: 'Product 1',
      createdBy: ACTOR,
      createdAt: NOW,
      updatedAt: NOW
    })
  );
  await repo.saveInitiative(
    createInitiative({
      id: createInitiativeId('init-1'),
      productId: createProductId('prod-1'),
      slug: 'init-1',
      name: 'Init 1',
      createdBy: ACTOR,
      createdAt: NOW,
      updatedAt: NOW
    })
  );
  await repo.saveInitiative(
    createInitiative({
      id: createInitiativeId('init-2'),
      productId: createProductId('prod-1'),
      slug: 'init-2',
      name: 'Init 2',
      createdBy: ACTOR,
      createdAt: NOW,
      updatedAt: NOW
    })
  );
}

describe.each(['postgres', 'filesystem'] as const)(
  'FounderDecisions persistence contract (%s)',
  (adapter) => {
    let tempDir: string;
    let pglite: PGlite;
    let db: PGliteDatabaseClient;
    let repo: IRequirementsRepository;

    beforeEach(async () => {
      tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `founder-dec-${adapter}-`));
      if (adapter === 'postgres') {
        pglite = new PGlite();
        db = new PGliteDatabaseClient(pglite);
        await new SchemaMigrationRunner({ db }).migrate();
        repo = new PostgresRequirementsRepository({
          db,
          objectStore: new InMemoryObjectStore()
        });
      } else {
        repo = new FilesystemRequirementsRepository({ baseDir: tempDir });
      }
      await seedScope(repo);
    });

    afterEach(async () => {
      if (adapter === 'postgres') {
        await db.close();
        await pglite.close();
      }
      await fs.rm(tempDir, { recursive: true, force: true });
    });

    it('records defer -> modify decisions, transitions findings, enforces OCC and scope isolation', async () => {
      const f1 = createCandidateFinding({
        id: createFindingId('find-1'),
        type: 'contradiction',
        severity: 'blocker',
        impact: 'Ambiguous cart behavior',
        affectedRequirementRevisions: [],
        evidence: [EV],
        discoveredBy: 'heuristic',
        disposition: 'OPEN',
        scope: SCOPE_A
      });
      await repo.saveCandidateFinding(f1);

      const prop = buildProposal('prop-1', [f1.id]);
      await repo.saveClarificationProposal(prop);

      const dec1Id = createFounderDecisionId('dec-1');
      const deferredProp = applyFounderDecisionToProposal(prop, {
        action: 'defer',
        decisionId: dec1Id,
        rationale: 'Deferring until legal review',
        actorId: ACTOR,
        decidedAt: LATER
      });
      const dec1 = createFounderDecisionRecord({
        id: dec1Id,
        decisionRevision: 1,
        proposalId: prop.id,
        proposalVersionBefore: 1,
        proposalVersionAfter: 2,
        proposalInputDigest: prop.inputDigest,
        scope: SCOPE_A,
        sessionId: SESSION_1,
        action: 'defer',
        authorityClass: 'material-product-decision',
        decisionContent: 'Deferred pending legal review',
        rationale: 'Deferring until legal review',
        actorId: ACTOR,
        actorName: 'Alice Founder',
        actorType: 'human',
        decidedAt: LATER,
        findingIds: prop.findingIds,
        affectedRequirementRevisionIds: prop.affectedRequirementRevisionIds,
        evidence: prop.evidence,
        designReferences: prop.designReferences,
        recordedAssumptions: prop.explicitAssumptions,
        isAcceptedAssumption: false
      });

      await repo.recordFounderDecision({
        proposal: deferredProp,
        expectedProposalVersion: 1,
        decision: dec1,
        findingTransitions: []
      });

      // Stale expectedVersion=1 throws OptimisticConcurrencyConflictError
      await expect(
        repo.recordFounderDecision({
          proposal: deferredProp,
          expectedProposalVersion: 1,
          decision: dec1,
          findingTransitions: []
        })
      ).rejects.toThrow(OptimisticConcurrencyConflictError);

      // Modify with founder evidence and finding resolution
      const dec2Id = createFounderDecisionId('dec-2');
      const founderRevId = createSourceRevisionId('srev-founder-1');
      const modifiedProp = applyFounderDecisionToProposal(deferredProp, {
        action: 'modify',
        decisionId: dec2Id,
        rationale: 'Resolved with masked cart totals',
        modifiedDecisionContent: 'Mask cart totals until sign-in',
        founderEvidenceSourceRevisionId: founderRevId,
        actorId: ACTOR,
        decidedAt: LATER
      });
      const dec2 = createFounderDecisionRecord({
        id: dec2Id,
        decisionRevision: 2,
        supersedesDecisionId: dec1Id,
        proposalId: prop.id,
        proposalVersionBefore: 2,
        proposalVersionAfter: 3,
        proposalInputDigest: prop.inputDigest,
        scope: SCOPE_A,
        sessionId: SESSION_1,
        action: 'modify',
        authorityClass: 'material-product-decision',
        decisionContent: 'Mask cart totals until sign-in',
        rationale: 'Resolved with masked cart totals',
        actorId: ACTOR,
        actorName: 'Alice Founder',
        actorType: 'human',
        decidedAt: LATER,
        findingIds: prop.findingIds,
        affectedRequirementRevisionIds: prop.affectedRequirementRevisionIds,
        evidence: prop.evidence,
        designReferences: prop.designReferences,
        recordedAssumptions: prop.explicitAssumptions,
        isAcceptedAssumption: true,
        founderEvidenceSourceId: createSourceId('src-founder-1'),
        founderEvidenceSourceRevisionId: founderRevId,
        founderEvidenceRef: createEvidenceReference(founderRevId, createEvidenceLocator('#L1'))
      });
      const resolvedFinding = resolveFinding(f1, 'Resolved by founder decision');

      await repo.recordFounderDecision({
        proposal: modifiedProp,
        expectedProposalVersion: 2,
        decision: dec2,
        findingTransitions: [
          {
            finding: resolvedFinding,
            expectedPreviousDisposition: 'OPEN',
            reconciliationRecord: {
              id: 'rec-find-1',
              entityType: 'finding',
              entityId: f1.id,
              previousDisposition: 'OPEN',
              newDisposition: 'RESOLVED',
              rationale: 'Resolved by founder decision',
              actorId: ACTOR,
              recordedAt: LATER,
              scope: SCOPE_A
            }
          }
        ]
      });

      const loadedProp = await repo.getClarificationProposal(prop.id, SCOPE_A);
      expect(loadedProp?.status).toBe('ANSWERED');
      expect(loadedProp?.latestDecisionId).toBe(dec2Id);
      expect(loadedProp?.founderEvidenceSourceRevisionId).toBe(founderRevId);

      const loadedFinding = await repo.getCandidateFinding(f1.id, SCOPE_A);
      expect(loadedFinding?.disposition).toBe('RESOLVED');

      const listA = await repo.listFounderDecisionRecords(SCOPE_A, { proposalId: prop.id });
      expect(listA.map((d) => d.id)).toEqual([dec2Id, dec1Id]);

      const listB = await repo.listFounderDecisionRecords(SCOPE_B);
      expect(listB).toHaveLength(0);
      expect(await repo.getFounderDecisionRecord(dec2Id, SCOPE_B)).toBeUndefined();
    });

    it('commits bulk decisions atomically and aborts all on version conflict', async () => {
      const p1 = buildProposal('prop-b1', [createFindingId('find-b1')]);
      const p2 = buildProposal('prop-b2', [createFindingId('find-b1')]);
      const f1 = createCandidateFinding({
        id: createFindingId('find-b1'),
        type: 'contradiction',
        severity: 'blocker',
        impact: 'Shared finding',
        affectedRequirementRevisions: [],
        evidence: [EV],
        discoveredBy: 'heuristic',
        disposition: 'OPEN',
        scope: SCOPE_A
      });
      await repo.saveCandidateFinding(f1);
      await repo.saveClarificationProposal(p1);
      await repo.saveClarificationProposal(p2);

      const batchId = createDecisionBulkBatchId('batch-1');
      const d1Id = createFounderDecisionId('dec-b1');
      const d2Id = createFounderDecisionId('dec-b2');

      const ans1 = applyFounderDecisionToProposal(p1, {
        action: 'approve-recommended',
        decisionId: d1Id,
        rationale: 'Bulk approve',
        actorId: ACTOR,
        decidedAt: LATER
      });
      const ans2 = applyFounderDecisionToProposal(p2, {
        action: 'approve-recommended',
        decisionId: d2Id,
        rationale: 'Bulk approve',
        actorId: ACTOR,
        decidedAt: LATER
      });

      const makeDec = (id: ReturnType<typeof createFounderDecisionId>, prop: typeof p1) =>
        createFounderDecisionRecord({
          id,
          decisionRevision: 1,
          proposalId: prop.id,
          proposalVersionBefore: 1,
          proposalVersionAfter: 2,
          proposalInputDigest: prop.inputDigest,
          scope: SCOPE_A,
          sessionId: SESSION_1,
          action: 'approve-recommended',
          authorityClass: 'material-product-decision',
          selectedAlternativeId: 'a1',
          decisionContent: 'Alt 1: Desc 1',
          rationale: 'Bulk approve',
          actorId: ACTOR,
          actorName: 'Alice Founder',
          actorType: 'human',
          decidedAt: LATER,
          findingIds: prop.findingIds,
          affectedRequirementRevisionIds: [],
          evidence: prop.evidence,
          designReferences: [],
          recordedAssumptions: prop.explicitAssumptions,
          isAcceptedAssumption: true,
          bulkBatchId: batchId
        });

      // Attempt with wrong expectedProposalVersion on p2 -> must abort both p1 and p2
      await expect(
        repo.recordBulkFounderDecisions({
          items: [
            {
              proposal: ans1,
              expectedProposalVersion: 1,
              decision: makeDec(d1Id, p1),
              findingTransitions: []
            },
            {
              proposal: ans2,
              expectedProposalVersion: 99,
              decision: makeDec(d2Id, p2),
              findingTransitions: []
            }
          ],
          deduplicatedFindingTransitions: []
        })
      ).rejects.toThrow(OptimisticConcurrencyConflictError);

      expect((await repo.getClarificationProposal(p1.id, SCOPE_A))?.status).toBe('OPEN');
      expect(await repo.listFounderDecisionRecords(SCOPE_A, { bulkBatchId: batchId })).toHaveLength(
        0
      );

      // Now commit with correct versions
      const resolvedFinding = resolveFinding(f1, 'Resolved in bulk');
      await repo.recordBulkFounderDecisions({
        items: [
          {
            proposal: ans1,
            expectedProposalVersion: 1,
            decision: makeDec(d1Id, p1),
            findingTransitions: []
          },
          {
            proposal: ans2,
            expectedProposalVersion: 1,
            decision: makeDec(d2Id, p2),
            findingTransitions: []
          }
        ],
        deduplicatedFindingTransitions: [
          {
            finding: resolvedFinding,
            expectedPreviousDisposition: 'OPEN',
            reconciliationRecord: {
              id: 'rec-bulk-1',
              entityType: 'finding',
              entityId: f1.id,
              previousDisposition: 'OPEN',
              newDisposition: 'RESOLVED',
              rationale: 'Resolved in bulk',
              actorId: ACTOR,
              recordedAt: LATER,
              scope: SCOPE_A
            }
          }
        ]
      });

      expect((await repo.getClarificationProposal(p1.id, SCOPE_A))?.status).toBe('ANSWERED');
      expect((await repo.getClarificationProposal(p2.id, SCOPE_A))?.status).toBe('ANSWERED');
      expect((await repo.getCandidateFinding(f1.id, SCOPE_A))?.disposition).toBe('RESOLVED');
      expect(
        (await repo.listFounderDecisionRecords(SCOPE_A, { bulkBatchId: batchId })).length
      ).toBe(2);
    });
  }
);

describe('BackupService and RestoreService for founder_decision_records', () => {
  let tempDir: string;
  let pglite: PGlite;
  let db: PGliteDatabaseClient;
  let repo: PostgresRequirementsRepository;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'founder-dec-backup-'));
    pglite = new PGlite();
    db = new PGliteDatabaseClient(pglite);
    await new SchemaMigrationRunner({ db }).migrate();
    repo = new PostgresRequirementsRepository({
      db,
      objectStore: new InMemoryObjectStore()
    });
    await seedScope(repo);
  });

  afterEach(async () => {
    await db.close();
    await pglite.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('backs up and restores founder_decision_records and updated clarification_proposals', async () => {
    const prop = buildProposal('prop-bk-1');
    await repo.saveClarificationProposal(prop);
    const decId = createFounderDecisionId('dec-bk-1');
    const updatedProp = applyFounderDecisionToProposal(prop, {
      action: 'defer',
      decisionId: decId,
      rationale: 'Backup roundtrip defer',
      actorId: ACTOR,
      decidedAt: LATER
    });
    const dec = createFounderDecisionRecord({
      id: decId,
      decisionRevision: 1,
      proposalId: prop.id,
      proposalVersionBefore: 1,
      proposalVersionAfter: 2,
      proposalInputDigest: prop.inputDigest,
      scope: SCOPE_A,
      sessionId: SESSION_1,
      action: 'defer',
      authorityClass: 'material-product-decision',
      decisionContent: 'Deferred',
      rationale: 'Backup roundtrip defer',
      actorId: ACTOR,
      actorName: 'Alice Founder',
      actorType: 'human',
      decidedAt: LATER,
      findingIds: prop.findingIds,
      affectedRequirementRevisionIds: [],
      evidence: prop.evidence,
      designReferences: [],
      recordedAssumptions: prop.explicitAssumptions,
      isAcceptedAssumption: false
    });
    await repo.recordFounderDecision({
      proposal: updatedProp,
      expectedProposalVersion: 1,
      decision: dec,
      findingTransitions: []
    });

    const backupDir = path.join(tempDir, 'backup');
    const backupService = new BackupService({
      db,
      objectStore: new InMemoryObjectStore(),
      targetDir: backupDir
    });
    await backupService.createBackup();

    // Wipe and restore
    const restoreService = new RestoreService({
      db,
      repo,
      objectStore: new InMemoryObjectStore(),
      backupDir
    });
    await restoreService.restore();

    const restoredProp = await repo.getClarificationProposal(prop.id, SCOPE_A);
    expect(restoredProp?.status).toBe('DEFERRED');
    expect(restoredProp?.latestDecisionId).toBe(decId);

    const restoredDec = await repo.getFounderDecisionRecord(decId, SCOPE_A);
    expect(restoredDec?.rationale).toBe('Backup roundtrip defer');
    expect(restoredDec?.actorType).toBe('human');
  });
});
