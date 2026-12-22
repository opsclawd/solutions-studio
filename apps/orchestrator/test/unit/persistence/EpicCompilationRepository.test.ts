import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BEHAVIORAL_SPEC_SECTION_KEYS,
  BEHAVIORAL_SPEC_SECTION_TITLES,
  createBackgroundJob,
  createEpicBehavioralSpecRevision,
  createEpicCompilationCandidate,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createInitiative,
  createInitiativeId,
  createInstant,
  createJobInputManifest,
  createProduct,
  createProductId,
  evaluateEpicCompilationReadiness,
  type BehavioralSpecSection,
  type EpicBehavioralSpecRevision,
  type ProductId
} from '@solutions-studio/domain';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresEpicCompilationRepository } from '../../../src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemEpicCompilationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import type { IEpicCompilationRepository } from '../../../src/application/ports/persistence/IEpicCompilationRepository.js';

const NOW = createInstant('2026-12-22T12:00:00.000Z');
const SHA256_A = '1'.repeat(64);
const SHA256_B = '2'.repeat(64);

function makeSections(): BehavioralSpecSection[] {
  return BEHAVIORAL_SPEC_SECTION_KEYS.map((key) => ({
    sectionKey: key,
    title: BEHAVIORAL_SPEC_SECTION_TITLES[key],
    applicability: 'applicable',
    summary: `Summary for ${key}`,
    clauses: [
      {
        clauseId: `c-${key}`,
        sectionKey: key,
        statement: `Canonical clause for ${key} by founder actor with recovery fallback.`,
        behaviorChangeKind: 'new-planned',
        authorityStatus: 'canonical-approved',
        requirementRevisionIds: ['reqrev-1' as never],
        policyConstraintRevisionIds: [],
        sourceRefs: [],
        observedRepoRefs: [],
        designRefs: [],
        actors: ['founder'],
        failureAndRecoveryPaths: ['Rollback on error']
      }
    ]
  }));
}

function makeSpec(
  id: string,
  revisionNumber: number,
  supersedesRevisionId?: string
): EpicBehavioralSpecRevision {
  return createEpicBehavioralSpecRevision({
    id,
    specId: 'ebspec-1',
    productId: 'prod-1',
    initiativeId: 'init-1',
    candidateId: 'cand-1',
    revisionNumber,
    ...(supersedesRevisionId ? { supersedesRevisionId } : {}),
    status: 'READY_FOR_APPROVAL',
    authorityClassification: 'proposed-specification',
    planningMode: 'greenfield-planning-only',
    targetContext: {
      mode: 'greenfield-planning-only',
      prospectiveRepositorySlug: 'repo-green',
      hasObservedImplementation: false,
      statedLimitations: ['Planning-only spec']
    },
    sections: makeSections(),
    uiContext: {
      uiApplicability: 'not-applicable',
      notApplicableRationale: 'Backend only',
      designReferences: [],
      knownInteractions: [],
      unresolvedBehavioralGaps: []
    },
    assumptions: [],
    linkedFindingIds: [],
    linkedProposalIds: [],
    baselineResolution: {
      mode: 'reused-existing',
      pinnedBaselineId: 'base-1' as never,
      pinnedBaselineDigest: SHA256_A,
      rationale: 'Reusing base-1'
    },
    pinnedInputs: {
      baselineId: 'base-1' as never,
      baselineDigest: SHA256_A,
      pinnedRequirementRevisionIds: ['reqrev-1' as never],
      pinnedPolicyConstraintRevisionIds: [],
      pinnedSourceRevisions: [],
      pinnedDecisionRevisions: [],
      designRevisionIds: [],
      confirmedDesignObservations: []
    },
    createdBy: 'actor-1',
    createdAt: NOW
  });
}

describe('EpicCompilationRepository behavioral spec persistence contract', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function seedCandidate(repo: IEpicCompilationRepository) {
    const productId = createProductId('prod-1');
    const initiativeId = createInitiativeId('init-1');
    const target = createEpicCompilationTarget({
      mode: 'greenfield-planning-only',
      targetStatus: 'prospective-unseeded',
      prospectiveRepositorySlug: 'repo-green'
    });
    const manifest = createEpicCompilationInputManifest({
      productId,
      initiativeId,
      originKind: 'direct-epic',
      target,
      pinnedSourceRevisions: [],
      pinnedDecisionRevisions: [],
      designBranch: { mode: 'no-design', required: false }
    });
    const readiness = evaluateEpicCompilationReadiness({
      inputManifest: manifest,
      evaluatedAt: NOW
    });
    const job = createBackgroundJob({
      id: 'job-1' as never,
      kind: 'epic-compilation',
      scope: { kind: 'initiative', productId, initiativeId },
      inputManifest: createJobInputManifest({
        operationType: 'epic-compilation',
        scope: { kind: 'initiative', productId, initiativeId },
        inputDigest: manifest.inputDigest,
        parametersSummary: 'Test',
        epicCompilationConfig: {
          candidateId: 'cand-1',
          targetMode: 'greenfield-planning-only',
          designBranchMode: 'no-design'
        }
      }),
      totalStages: 7,
      createdBy: 'actor-1' as never,
      createdAt: NOW
    });
    const candidate = createEpicCompilationCandidate({
      id: 'cand-1',
      productId,
      initiativeId,
      candidateVersion: 1,
      jobId: job.id,
      inputManifest: manifest,
      readiness,
      createdBy: 'actor-1',
      createdAt: NOW
    });
    await repo.createCandidateAndJobAtomic({ candidate, job });
  }

  async function runContractTests(repo: IEpicCompilationRepository) {
    await seedCandidate(repo);
    const rev1 = makeSpec('ebsrev-1', 1);
    await repo.createBehavioralSpecRevision(rev1);

    const rev2 = makeSpec('ebsrev-2', 2, 'ebsrev-1');
    await repo.createBehavioralSpecRevision(rev2);

    const latest = await repo.getLatestBehavioralSpecRevision(
      'cand-1' as never,
      'prod-1' as ProductId
    );
    expect(latest?.id).toBe('ebsrev-2');

    const history = await repo.listBehavioralSpecRevisions(
      'cand-1' as never,
      'prod-1' as ProductId
    );
    expect(history).toHaveLength(2);
    expect(history[1]?.status).toBe('SUPERSEDED');
    expect(history[1]?.authorityClassification).toBe('superseded-specification');

    // Cross-product scope isolation
    expect(
      await repo.getBehavioralSpecRevision('ebsrev-2' as never, 'prod-other' as ProductId)
    ).toBeUndefined();

    // Approve rev2 & synchronize candidate baseline pin
    const approved = createEpicBehavioralSpecRevision({
      ...rev2,
      status: 'APPROVED',
      authorityClassification: 'founder-approved-specification',
      approvalRecord: {
        approvedBy: 'actor-1' as never,
        approvedByName: 'Founder',
        actorType: 'human',
        approvedAt: NOW,
        rationale: 'Approved',
        exactSpecRevisionId: rev2.id,
        exactSpecContentDigest: rev2.specContentDigest,
        exactBaselineId: 'base-2' as never,
        exactBaselineDigest: SHA256_B
      }
    });
    await repo.approveBehavioralSpecRevision({
      revisionId: rev2.id,
      productId: 'prod-1' as ProductId,
      updatedRevision: approved
    });

    const fetched = await repo.getBehavioralSpecRevision(rev2.id, 'prod-1' as ProductId);
    expect(fetched?.status).toBe('APPROVED');
    expect(fetched?.approvalRecord?.exactBaselineId).toBe('base-2');

    // Double-approval is rejected atomically by the repository
    await expect(
      repo.approveBehavioralSpecRevision({
        revisionId: rev2.id,
        productId: 'prod-1' as ProductId,
        updatedRevision: approved
      })
    ).rejects.toThrow(/cannot be approved/);

    const syncedCandidate = await repo.updateCandidateBaselinePin({
      candidateId: 'cand-1' as never,
      productId: 'prod-1' as ProductId,
      approvedBaselineId: 'base-2' as never,
      approvedBaselineDigest: SHA256_B,
      now: NOW
    });
    expect(syncedCandidate.inputManifest.approvedBaselineId).toBe('base-2');
    expect(syncedCandidate.inputManifest.approvedBaselineDigest).toBe(SHA256_B);
    expect(syncedCandidate.inputManifest.inputDigest).not.toBe('1'.repeat(64));
    expect(
      syncedCandidate.inputManifest.stageInputDigests['compile-epic-scope-spec']
    ).toBeDefined();

    // Confirmed design observations persistence and scope isolation
    await repo.upsertCandidateConfirmedDesignObservations({
      candidateId: 'cand-1' as never,
      productId: 'prod-1' as ProductId,
      observations: [
        {
          observationId: 'obs-1',
          designArtifactId: 'da-1' as never,
          designRevisionId: 'drev-1' as never,
          screenId: 'scr-1',
          observedElement: 'Button',
          confirmedBy: 'actor-1' as never,
          confirmedAt: NOW
        }
      ]
    });
    const loadedObs = await repo.listCandidateConfirmedDesignObservations(
      'cand-1' as never,
      'prod-1' as ProductId
    );
    expect(loadedObs).toHaveLength(1);
    expect(loadedObs[0]?.observationId).toBe('obs-1');
    expect(
      await repo.listCandidateConfirmedDesignObservations(
        'cand-1' as never,
        'prod-other' as ProductId
      )
    ).toHaveLength(0);
  }

  it('satisfies behavioral spec persistence contract on Postgres (PGlite)', async () => {
    const db = new PGliteDatabaseClient();
    cleanups.push(() => db.close());
    await new SchemaMigrationRunner({ db }).migrate();

    const reqRepo = new PostgresRequirementsRepository({
      db,
      objectStore: new InMemoryObjectStore()
    });
    await reqRepo.saveProduct(
      createProduct({
        id: 'prod-1',
        slug: 'prod-1',
        name: 'Product 1',
        createdBy: 'actor-1',
        createdAt: NOW
      })
    );
    await reqRepo.saveInitiative(
      createInitiative({
        id: 'init-1',
        productId: 'prod-1',
        slug: 'init-1',
        name: 'Initiative 1',
        createdBy: 'actor-1',
        createdAt: NOW
      })
    );

    const jobRepo = new PostgresBackgroundJobRepository(db);
    const repo = new PostgresEpicCompilationRepository(db, jobRepo);
    await runContractTests(repo);
  });

  it('satisfies behavioral spec persistence contract on Filesystem', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-spec-fs-'));
    cleanups.push(() => fs.rm(tmpDir, { recursive: true, force: true }));

    const jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
    const repo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
    await runContractTests(repo);
  });
});
