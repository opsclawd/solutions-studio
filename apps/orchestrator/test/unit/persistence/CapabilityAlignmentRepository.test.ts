import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyAiRealignmentRevision,
  applyFounderAlignmentReview,
  createActorId,
  createBackgroundJob,
  createBackgroundJobId,
  createCapabilityAlignmentRunId,
  createEvidenceLocator,
  createEvidenceReference,
  createFeatureAlignmentId,
  createFeatureAlignmentRecord,
  createFeatureAlignmentRevision,
  createFeatureAlignmentRevisionId,
  createFeatureEvidenceItem,
  createFeatureId,
  createFeatureInventoryItem,
  createFeatureRevision,
  createFeatureRevisionId,
  createFeatureTrackerOverlapLink,
  createInstant,
  createJobInputManifest,
  createProduct,
  createProductId,
  createProductScope,
  createRegisteredRepositoryId,
  createRepositorySnapshotId,
  createSourceId,
  createSourceRevisionId,
  createTrackerOverlapLinkId,
  resolveFeatureTrackerOverlapLink,
  type CapabilityAlignmentRun
} from '@solutions-studio/domain';
import {
  CapabilityAlignmentConcurrencyError,
  type ICapabilityAlignmentRepository
} from '../../../src/application/ports/persistence/ICapabilityAlignmentRepository.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresFeatureInventoryRepository } from '../../../src/infrastructure/persistence/postgres/PostgresFeatureInventoryRepository.js';
import { PostgresCapabilityAlignmentRepository } from '../../../src/infrastructure/persistence/postgres/PostgresCapabilityAlignmentRepository.js';
import { FilesystemCapabilityAlignmentRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemCapabilityAlignmentRepository.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';

const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const COMMIT_SHA = 'c'.repeat(40);
const T0 = createInstant('2026-12-22T00:00:00.000Z');
const T1 = createInstant('2026-12-22T00:05:00.000Z');
const ACTOR = createActorId('founder-1');
const SYS = createActorId('system-capability-alignment');
const PROD_1 = createProductId('prod-1');
const PROD_2 = createProductId('prod-2');
const SCOPE_1 = createProductScope(PROD_1);
const REPO_1 = createRegisteredRepositoryId('REPO-1');
const REPO_2 = createRegisteredRepositoryId('REPO-2');
const SNAP_1 = createRepositorySnapshotId('SNAP-1');
const FEAT_1 = createFeatureId('FEAT-1');
const FREV_1 = createFeatureRevisionId('FREV-1');

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
});

async function createPostgresFixture(): Promise<{
  readonly repo: ICapabilityAlignmentRepository;
  readonly seedBase: () => Promise<void>;
  readonly close: () => Promise<void>;
}> {
  const db = new PGliteDatabaseClient();
  const runner = new SchemaMigrationRunner({ db });
  await runner.migrate();
  const reqRepo = new PostgresRequirementsRepository({
    db,
    objectStore: new InMemoryObjectStore()
  });
  const jobRepo = new PostgresBackgroundJobRepository(db);
  const featRepo = new PostgresFeatureInventoryRepository(db);
  const repo = new PostgresCapabilityAlignmentRepository(db);

  const seedBase = async () => {
    await reqRepo.saveProduct(
      createProduct({
        id: PROD_1,
        name: 'Product One',
        slug: 'product-one',
        createdBy: ACTOR,
        createdAt: T0
      })
    );
    await reqRepo.saveProduct(
      createProduct({
        id: PROD_2,
        name: 'Product Two',
        slug: 'product-two',
        createdBy: ACTOR,
        createdAt: T0
      })
    );
    await jobRepo.createJobWithIdempotency(
      createBackgroundJob({
        id: createBackgroundJobId('JOB-1'),
        kind: 'roadmap-planning',
        scope: SCOPE_1,
        inputManifest: createJobInputManifest({
          operationType: 'roadmap-planning',
          scope: SCOPE_1,
          inputDigest: DIGEST_A,
          parametersSummary: 'align',
          roadmapConfig: { operation: 'capability-backlog-alignment' }
        }),
        createdBy: ACTOR,
        createdAt: T0,
        totalStages: 4
      })
    );
    const ev = createFeatureEvidenceItem({
      sourceId: createSourceId('SRC-1'),
      evidenceRef: createEvidenceReference(
        createSourceRevisionId('SREV-1'),
        createEvidenceLocator('L1-L2')
      ),
      sourceWording: 'Support SSO login'
    });
    const fRev = createFeatureRevision({
      id: FREV_1,
      featureId: FEAT_1,
      productId: PROD_1,
      revisionNumber: 1,
      revisionOrigin: 'ai-extracted',
      authority: 'ai-advisory',
      title: 'SSO Login',
      conciseOutcome: 'Allow SSO login',
      targetUsers: [],
      confidence: 'high',
      unknowns: [],
      evidence: [ev],
      contentDigest: DIGEST_A,
      createdBy: SYS,
      createdByActorType: 'system',
      createdAt: T0
    });
    const fItem = createFeatureInventoryItem({
      id: FEAT_1,
      scope: SCOPE_1,
      stableKey: 'feat-sso-login',
      initialRevision: fRev
    });
    await featRepo.createFeatureWithRevision(fItem, fRev);
  };

  return { repo, seedBase, close: () => db.close() };
}

async function createFilesystemFixture(): Promise<{
  readonly repo: ICapabilityAlignmentRepository;
  readonly seedBase: () => Promise<void>;
  readonly close: () => Promise<void>;
}> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cap-align-fs-'));
  tempDirs.push(dir);
  return {
    repo: new FilesystemCapabilityAlignmentRepository(dir),
    seedBase: async () => {},
    close: async () => {}
  };
}

describe.each([
  { name: 'PostgresCapabilityAlignmentRepository', setup: createPostgresFixture },
  { name: 'FilesystemCapabilityAlignmentRepository', setup: createFilesystemFixture }
])('$name contract suite', ({ setup }) => {
  it('persists alignment runs, multi-repo records/revisions, optimistic concurrency, and repo-scoped tracker overlaps', async () => {
    const { repo, seedBase, close } = await setup();
    try {
      await seedBase();

      const run: CapabilityAlignmentRun = {
        id: createCapabilityAlignmentRunId('ALNRUN-1'),
        productId: PROD_1,
        backgroundJobId: createBackgroundJobId('JOB-1'),
        requestedRepositoryId: REPO_1,
        forceRealign: false,
        resolvedRepositoryId: REPO_1,
        resolvedRepositorySnapshotId: SNAP_1,
        snapshotAvailability: 'complete',
        inputDigest: DIGEST_A,
        status: 'succeeded',
        summary: {
          alignedCount: 1,
          pendingProposalCount: 0,
          unchangedCount: 0,
          overlapCount: 2,
          disagreementCount: 0,
          unknownCount: 0
        },
        modelMetadata: { analysisMode: 'deterministic_fallback' },
        uncertaintyDisclosures: [],
        createdBy: ACTOR,
        createdAt: T0,
        updatedAt: T0,
        completedAt: T0
      };
      await repo.createAlignmentRun(run);
      expect((await repo.findSucceededAlignmentRunByInputDigest(PROD_1, DIGEST_A))?.id).toBe(
        run.id
      );

      const rev1 = createFeatureAlignmentRevision({
        id: createFeatureAlignmentRevisionId('ALNREV-1'),
        alignmentId: createFeatureAlignmentId('ALN-1'),
        featureId: FEAT_1,
        productId: PROD_1,
        revisionNumber: 1,
        revisionOrigin: 'ai-aligned',
        authority: 'ai-advisory',
        classification: 'implemented',
        confidence: 'high',
        rationale: 'Implemented in src/auth.ts',
        citations: [
          {
            kind: 'file',
            path: 'src/auth.ts',
            contentHash: DIGEST_A,
            locator: 'L1-L20',
            fileCategory: 'source'
          }
        ],
        alignedFeatureRevisionId: FREV_1,
        alignedFeatureContentDigest: DIGEST_A,
        repositoryId: REPO_1,
        repositorySnapshotId: SNAP_1,
        pinnedCommitSha: COMMIT_SHA,
        snapshotAvailability: 'complete',
        alignmentRunId: run.id,
        contentDigest: DIGEST_A,
        createdBy: SYS,
        createdByActorType: 'system',
        createdAt: T0
      });
      const rec1 = createFeatureAlignmentRecord({
        id: createFeatureAlignmentId('ALN-1'),
        scope: SCOPE_1,
        featureId: FEAT_1,
        repositoryId: REPO_1,
        initialRevision: rev1,
        createdBy: SYS,
        createdAt: T0
      });
      await repo.createAlignmentWithRevision(rec1, rev1);

      // Second repo alignment for same feature must not collide
      const revRepo2 = createFeatureAlignmentRevision({
        id: createFeatureAlignmentRevisionId('ALNREV-R2'),
        alignmentId: createFeatureAlignmentId('ALN-2'),
        featureId: FEAT_1,
        productId: PROD_1,
        revisionNumber: 1,
        revisionOrigin: 'ai-aligned',
        authority: 'ai-advisory',
        classification: 'unknown',
        confidence: 'low',
        rationale: 'No snapshot for repo 2',
        uncertaintyReasons: ['Missing snapshot'],
        alignedFeatureRevisionId: FREV_1,
        alignedFeatureContentDigest: DIGEST_A,
        repositoryId: REPO_2,
        snapshotAvailability: 'no-snapshot',
        contentDigest: DIGEST_B,
        createdBy: SYS,
        createdByActorType: 'system',
        createdAt: T0
      });
      const rec2 = createFeatureAlignmentRecord({
        id: createFeatureAlignmentId('ALN-2'),
        scope: SCOPE_1,
        featureId: FEAT_1,
        repositoryId: REPO_2,
        initialRevision: revRepo2,
        createdBy: SYS,
        createdAt: T0
      });
      await repo.createAlignmentWithRevision(rec2, revRepo2);

      const forFeature = await repo.listAlignmentsForFeature(PROD_1, FEAT_1);
      expect(forFeature).toHaveLength(2);
      expect(await repo.listAlignmentsForFeature(PROD_2, FEAT_1)).toHaveLength(0);

      // Optimistic concurrency check
      const approved = applyFounderAlignmentReview(rec1, {
        action: 'approve',
        actorId: ACTOR,
        actorType: 'human',
        now: T1
      });
      await repo.updateAlignmentRecord(approved, 1);
      await expect(repo.updateAlignmentRecord(approved, 1)).rejects.toThrow(
        CapabilityAlignmentConcurrencyError
      );

      // Non-destructive AI re-alignment attaches pendingRevisionId
      const rev2 = createFeatureAlignmentRevision({
        id: createFeatureAlignmentRevisionId('ALNREV-2'),
        alignmentId: rec1.id,
        featureId: FEAT_1,
        productId: PROD_1,
        revisionNumber: 2,
        supersedesRevisionId: rev1.id,
        revisionOrigin: 'ai-aligned',
        authority: 'ai-advisory',
        classification: 'partial',
        confidence: 'medium',
        rationale: 'Gap found',
        gaps: ['Missing SAML'],
        suggestedDelta: 'Add SAML',
        citations: rev1.citations,
        alignedFeatureRevisionId: FREV_1,
        alignedFeatureContentDigest: DIGEST_A,
        repositoryId: REPO_1,
        repositorySnapshotId: SNAP_1,
        snapshotAvailability: 'complete',
        contentDigest: DIGEST_B,
        createdBy: SYS,
        createdByActorType: 'system',
        createdAt: T1
      });
      const withPending = applyAiRealignmentRevision(approved, rev2, { actorId: SYS, now: T1 });
      await repo.appendAlignmentRevisionAndUpdateRecord(withPending, rev2, 2);
      expect((await repo.getAlignment(PROD_1, rec1.id))?.pendingRevisionId).toBe(rev2.id);

      // Repo-scoped tracker overlap links with same issue #42 across REPO_1 and REPO_2
      const link1 = createFeatureTrackerOverlapLink({
        id: createTrackerOverlapLinkId('OVLP-1'),
        scope: SCOPE_1,
        featureId: FEAT_1,
        repositoryId: REPO_1,
        alignmentId: rec1.id,
        trackerKind: 'issue',
        trackerNumber: 42,
        trackerTitle: 'SSO Login',
        trackerState: 'open',
        trackerUrl: 'https://github.com/acme/repo1/issues/42',
        relationshipKind: 'possible-duplicate',
        detectionSource: 'deterministic',
        similarityScore: 0.9,
        ambiguous: false,
        rationale: 'Exact match in repo1',
        now: T0
      });
      const link2 = createFeatureTrackerOverlapLink({
        id: createTrackerOverlapLinkId('OVLP-2'),
        scope: SCOPE_1,
        featureId: FEAT_1,
        repositoryId: REPO_2,
        alignmentId: rec2.id,
        trackerKind: 'issue',
        trackerNumber: 42,
        trackerTitle: 'SSO Login',
        trackerState: 'open',
        trackerUrl: 'https://github.com/acme/repo2/issues/42',
        relationshipKind: 'possible-duplicate',
        detectionSource: 'deterministic',
        similarityScore: 0.9,
        ambiguous: true,
        rationale: 'Exact match in repo2',
        now: T0
      });
      await repo.upsertTrackerOverlapLink(link1);
      await repo.upsertTrackerOverlapLink(link2);

      const repo1Overlaps = await repo.listTrackerOverlapLinks(PROD_1, { repositoryId: REPO_1 });
      const repo2Overlaps = await repo.listTrackerOverlapLinks(PROD_1, { repositoryId: REPO_2 });
      expect(repo1Overlaps).toHaveLength(1);
      expect(repo2Overlaps).toHaveLength(1);

      const resolved = resolveFeatureTrackerOverlapLink(link1, {
        resolution: 'confirmed-overlap',
        actorId: ACTOR,
        actorType: 'human',
        rationale: 'Confirmed',
        now: T1
      });
      await repo.updateTrackerOverlapLink(resolved, 1);
      expect((await repo.getTrackerOverlapLink(PROD_1, link1.id))?.status).toBe(
        'confirmed-overlap'
      );
    } finally {
      await close();
    }
  });
});
