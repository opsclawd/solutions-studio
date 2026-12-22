import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  createActorId,
  createBackgroundJob,
  createBackgroundJobId,
  createEvidenceLocator,
  createEvidenceReference,
  createFeatureEvidenceItem,
  createFeatureId,
  createFeatureInventoryItem,
  createFeatureRevision,
  createFeatureRevisionId,
  createInstant,
  createJobAttemptId,
  createJobInputManifest,
  createProduct,
  createProductId,
  createProductScope,
  createRegisteredRepository,
  createRegisteredRepositoryId,
  createRepositoryContextSnapshot,
  createRepositorySnapshotId,
  createSourceId,
  createSourceRevisionId,
  type RepositoryContextSnapshot
} from '@solutions-studio/domain';
import type { IGenerationGateway } from '../../../src/application/ports/generation/IGenerationGateway.js';
import { CapabilityBacklogAlignmentStagePipeline } from '../../../src/application/jobs/CapabilityBacklogAlignmentStagePipeline.js';
import { MalformedAlignmentOutputError } from '../../../src/application/use-cases/roadmap/CapabilityAlignmentErrors.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresFeatureInventoryRepository } from '../../../src/infrastructure/persistence/postgres/PostgresFeatureInventoryRepository.js';
import { PostgresCapabilityAlignmentRepository } from '../../../src/infrastructure/persistence/postgres/PostgresCapabilityAlignmentRepository.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { DeterministicFallbackGateway } from '../../../src/infrastructure/generation/DeterministicFallbackGateway.js';

const sha = (v: string) => crypto.createHash('sha256').update(v, 'utf8').digest('hex');
const T0 = createInstant('2026-12-22T00:00:00.000Z');
const ACTOR = createActorId('founder-1');
const PROD_ID = createProductId('prod-align');
const SCOPE = createProductScope(PROD_ID);
const REPO_ID = createRegisteredRepositoryId('REPO-1');
const SNAP_ID = createRepositorySnapshotId('SNAP-1');
const COMMIT_SHA = 'd'.repeat(40);
const ISSUES_HASH = sha('issues-snap');
const PRS_HASH = sha('prs-snap');

async function setupPipelineEnv(options?: {
  readonly completeness?: 'complete' | 'partial';
  readonly issuesAvailable?: boolean;
  readonly issuesTruncated?: boolean;
  readonly refreshStatus?: 'VERIFIED' | 'FAILED';
  readonly gateway?: IGenerationGateway;
}) {
  const db = new PGliteDatabaseClient();
  await new SchemaMigrationRunner({ db }).migrate();
  const reqRepo = new PostgresRequirementsRepository({
    db,
    objectStore: new InMemoryObjectStore()
  });
  const jobRepo = new PostgresBackgroundJobRepository(db);
  const featRepo = new PostgresFeatureInventoryRepository(db);
  const alignRepo = new PostgresCapabilityAlignmentRepository(db);

  await reqRepo.saveProduct(
    createProduct({
      id: PROD_ID,
      name: 'Alignment Product',
      slug: 'alignment-product',
      createdBy: ACTOR,
      createdAt: T0
    })
  );

  const repo = createRegisteredRepository({
    id: REPO_ID,
    productId: PROD_ID,
    provider: 'github',
    repositorySlug: 'acme/platform',
    defaultBranch: 'main',
    refreshStatus: options?.refreshStatus ?? 'VERIFIED',
    registeredBy: ACTOR,
    registeredAt: T0
  });
  await reqRepo.saveRegisteredRepository(repo);

  const completeness = options?.completeness ?? 'complete';
  const issuesAvailable = options?.issuesAvailable ?? true;
  const issuesTruncated = options?.issuesTruncated ?? false;

  const snapshot: RepositoryContextSnapshot = createRepositoryContextSnapshot({
    id: SNAP_ID,
    productId: PROD_ID,
    repositoryId: REPO_ID,
    provider: 'github',
    repositorySlug: 'acme/platform',
    branch: 'main',
    commitSha: COMMIT_SHA,
    sequenceNumber: 1,
    capturedAt: T0,
    capturedBy: ACTOR,
    manifestDigest: sha('manifest'),
    manifest: {
      commitSha: COMMIT_SHA,
      selectionPolicyVersion: '1',
      treeEntryCount: 3,
      treeTruncated: completeness === 'partial' && issuesAvailable && !issuesTruncated,
      omittedSecretPathCount: 0,
      collectedFiles: [
        {
          path: 'README.md',
          blobSha: '1'.repeat(40),
          contentHash: sha('readme'),
          byteCount: 100,
          lineCount: 10,
          category: 'readme',
          untrusted: true
        },
        {
          path: 'src/billing/invoices.ts',
          blobSha: '2'.repeat(40),
          contentHash: sha('invoices'),
          byteCount: 200,
          lineCount: 40,
          category: 'source',
          untrusted: true
        }
      ],
      omissions:
        completeness === 'partial'
          ? [
              {
                scope: issuesAvailable && !issuesTruncated ? 'tree' : 'issues',
                reason: issuesAvailable ? 'tree_truncated' : 'tracker_unavailable',
                detail: 'Omitted during collection'
              }
            ]
          : [],
      totalBytesRead: 300,
      bounds: {
        maxTreeEntries: 1000,
        maxFiles: 100,
        maxFileBytes: 100000,
        maxTotalBytes: 1000000,
        maxTrackerItems: 100
      },
      completeness,
      mutableMetadata: {
        capturedAt: T0,
        issues: {
          available: issuesAvailable,
          itemCount: issuesAvailable ? 2 : 0,
          truncated: issuesTruncated,
          ...(issuesAvailable ? { snapshotHash: ISSUES_HASH } : {}),
          capturedAt: T0,
          ...(!issuesAvailable ? { unavailableReason: 'GitHub API 503' } : {}),
          items: issuesAvailable
            ? [
                {
                  number: 101,
                  title: 'Add SSO SAML login',
                  state: 'open',
                  labels: ['auth'],
                  htmlUrl: 'https://github.com/acme/platform/issues/101',
                  updatedAt: T0,
                  untrusted: true
                },
                {
                  number: 102,
                  title: 'Dark mode dashboard',
                  state: 'closed',
                  labels: ['ui'],
                  htmlUrl: 'https://github.com/acme/platform/issues/102',
                  updatedAt: T0,
                  untrusted: true
                }
              ]
            : []
        },
        pullRequests: {
          available: true,
          itemCount: 0,
          truncated: false,
          snapshotHash: PRS_HASH,
          capturedAt: T0,
          items: []
        }
      },
      modelMetadata: { analysisMode: 'deterministic_fallback' }
    },
    capabilityMap: {
      entries: [
        {
          id: 'CAP-BILLING',
          name: 'Invoice Billing',
          summary: 'Partial invoice generation in src/billing/invoices.ts',
          classification: 'observed_implementation',
          authorityNotice: 'untrusted_repository_evidence',
          citations: [
            {
              kind: 'file',
              path: 'src/billing/invoices.ts',
              contentHash: sha('invoices'),
              locator: 'L1-L40',
              fileCategory: 'source'
            }
          ]
        }
      ],
      contradictions: [],
      evidenceGaps: []
    },
    designEvidence: {
      status: 'missing',
      authorityDistinction: 'observed_repository_convention',
      designDocs: [],
      tokensAndThemes: [],
      componentLibraries: [],
      uiRoutes: [],
      visualAndInteractionTests: [],
      contradictions: [],
      missingSignals: ['No design tokens observed']
    }
  });
  await reqRepo.saveRepositoryContextSnapshot(snapshot);

  const seedFeature = async (id: string, title: string, outcome: string) => {
    const fId = createFeatureId(id);
    const revId = createFeatureRevisionId(`FREV-${id}`);
    const ev = createFeatureEvidenceItem({
      sourceId: createSourceId('SRC-1'),
      evidenceRef: createEvidenceReference(
        createSourceRevisionId('SREV-1'),
        createEvidenceLocator('L1-L2')
      ),
      sourceWording: outcome
    });
    const rev = createFeatureRevision({
      id: revId,
      featureId: fId,
      productId: PROD_ID,
      revisionNumber: 1,
      revisionOrigin: 'ai-extracted',
      authority: 'ai-advisory',
      title,
      conciseOutcome: outcome,
      targetUsers: [],
      confidence: 'high',
      unknowns: [],
      evidence: [ev],
      contentDigest: sha(`${id}:${title}`),
      createdBy: ACTOR,
      createdByActorType: 'human',
      createdAt: T0
    });
    const item = createFeatureInventoryItem({
      id: fId,
      scope: SCOPE,
      stableKey: `feat-${id.toLowerCase()}`,
      initialRevision: rev
    });
    await featRepo.createFeatureWithRevision(item, rev);
  };

  const pipeline = new CapabilityBacklogAlignmentStagePipeline(
    reqRepo,
    featRepo,
    alignRepo,
    options?.gateway ?? new DeterministicFallbackGateway()
  );

  const runAllStages = async (jobId = 'JOB-ALIGN-1') => {
    const job = createBackgroundJob({
      id: createBackgroundJobId(jobId),
      kind: 'roadmap-planning',
      scope: SCOPE,
      inputManifest: createJobInputManifest({
        operationType: 'roadmap-planning',
        scope: SCOPE,
        inputDigest: sha(jobId),
        parametersSummary: 'Capability alignment',
        roadmapConfig: {
          operation: 'capability-backlog-alignment',
          repositoryId: REPO_ID
        }
      }),
      createdBy: ACTOR,
      createdAt: T0,
      totalStages: 4
    });
    await jobRepo.createJobWithIdempotency(job);
    const attemptId = createJobAttemptId('ATT-1');
    const ac = new AbortController();
    for (const stage of pipeline.stages) {
      await pipeline.executeStage(stage, {
        job,
        attemptId,
        completedCheckpoints: [],
        signal: ac.signal,
        reportProgress: async () => {},
        assertActive: () => {}
      });
    }
  };

  return { db, alignRepo, seedFeature, runAllStages };
}

describe('CapabilityBacklogAlignmentStagePipeline', () => {
  it('downgrades doc-only and closed-issue claims to unknown with disagreements, links duplicate open issues, and supports partial/new', async () => {
    const fakeGateway: IGenerationGateway = {
      generate: async () => ({
        text: JSON.stringify({
          alignments: [
            {
              featureId: 'FEAT-DOC',
              classification: 'implemented',
              confidence: 'high',
              rationale: 'README claims doc feature is implemented',
              citations: [{ kind: 'file', path: 'README.md' }]
            },
            {
              featureId: 'FEAT-DARK',
              classification: 'implemented',
              confidence: 'high',
              rationale: 'Closed issue #102',
              citations: [{ kind: 'issue', number: 102 }]
            },
            {
              featureId: 'FEAT-BILL',
              classification: 'partial',
              confidence: 'medium',
              rationale: 'Partial billing in invoices.ts',
              gaps: ['Missing tax calculation'],
              suggestedDelta: 'Add tax calculation to invoices.ts',
              citations: [{ kind: 'capability-entry', entryId: 'CAP-BILLING' }]
            },
            {
              featureId: 'FEAT-SSO',
              classification: 'planned',
              confidence: 'medium',
              rationale: 'Tracked in open issue #101',
              citations: [{ kind: 'issue', number: 101 }]
            },
            {
              featureId: 'FEAT-NEW',
              classification: 'new',
              confidence: 'medium',
              rationale: 'Not found in complete snapshot',
              suggestedDelta: 'Build webhook relay'
            }
          ]
        }),
        metadata: { provider: 'mock', model: 'mock-1' }
      })
    };

    const { db, alignRepo, seedFeature, runAllStages } = await setupPipelineEnv({
      completeness: 'complete',
      gateway: fakeGateway
    });
    try {
      await seedFeature('FEAT-DOC', 'Doc Claimed Feature', 'Feature claimed in README');
      await seedFeature('FEAT-DARK', 'Dark mode dashboard', 'Enable dark mode dashboard');
      await seedFeature('FEAT-BILL', 'Invoice Billing', 'Generate invoices with tax');
      await seedFeature('FEAT-SSO', 'Add SSO SAML login', 'Support SSO SAML login');
      await seedFeature('FEAT-NEW', 'Webhook Relay', 'Deliver outbound webhooks');

      await runAllStages();

      const alignments = await alignRepo.listAlignments(PROD_ID);
      expect(alignments).toHaveLength(5);

      const getRev = async (featId: string) => {
        const rec = alignments.find((a) => a.featureId === featId)!;
        return (await alignRepo.getAlignmentRevision(PROD_ID, rec.activeRevisionId))!;
      };

      const docRev = await getRev('FEAT-DOC');
      expect(docRev.classification).toBe('unknown');
      expect(docRev.disagreements.some((d) => d.kind === 'doc-vs-code')).toBe(true);

      const darkRev = await getRev('FEAT-DARK');
      expect(darkRev.classification).toBe('unknown');
      expect(darkRev.disagreements.some((d) => d.kind === 'closed-issue-vs-code')).toBe(true);

      const billRev = await getRev('FEAT-BILL');
      expect(billRev.classification).toBe('partial');
      expect(billRev.gaps).toContain('Missing tax calculation');
      expect(billRev.suggestedDelta).toContain('tax calculation');

      const ssoRev = await getRev('FEAT-SSO');
      expect(ssoRev.classification).toBe('planned');

      const newRev = await getRev('FEAT-NEW');
      expect(newRev.classification).toBe('new');

      const overlaps = await alignRepo.listTrackerOverlapLinks(PROD_ID, {
        featureId: createFeatureId('FEAT-SSO')
      });
      expect(overlaps.some((o) => o.trackerNumber === 101 && o.status === 'open')).toBe(true);
    } finally {
      await db.close();
    }
  });

  it('emits unknown rather than fabricated new on partial tracker omissions or inaccessible repo', async () => {
    const fakeGateway: IGenerationGateway = {
      generate: async () => ({
        text: JSON.stringify({
          alignments: [
            {
              featureId: 'FEAT-NEW',
              classification: 'new',
              confidence: 'high',
              rationale: 'No issues found',
              suggestedDelta: 'Build it'
            }
          ]
        })
      })
    };

    const partialTracker = await setupPipelineEnv({
      completeness: 'partial',
      issuesAvailable: false,
      gateway: fakeGateway
    });
    try {
      await partialTracker.seedFeature('FEAT-NEW', 'Webhook Relay', 'Deliver webhooks');
      await partialTracker.runAllStages('JOB-PARTIAL-TRACKER');
      const [rec] = await partialTracker.alignRepo.listAlignments(PROD_ID);
      const rev = await partialTracker.alignRepo.getAlignmentRevision(
        PROD_ID,
        rec.activeRevisionId
      );
      expect(rev?.classification).toBe('unknown');
      expect(rev?.snapshotAvailability).toBe('partial');
      expect(rev?.uncertaintyReasons.some((r) => r.includes('Issues metadata unavailable'))).toBe(
        true
      );
    } finally {
      await partialTracker.db.close();
    }

    const inaccessibleRepo = await setupPipelineEnv({
      refreshStatus: 'FAILED'
    });
    try {
      await inaccessibleRepo.seedFeature('FEAT-INACC', 'Some Feature', 'Some outcome');
      await inaccessibleRepo.runAllStages('JOB-INACC');
      const [rec] = await inaccessibleRepo.alignRepo.listAlignments(PROD_ID);
      const rev = await inaccessibleRepo.alignRepo.getAlignmentRevision(
        PROD_ID,
        rec.activeRevisionId
      );
      expect(rev?.classification).toBe('unknown');
      expect(rev?.snapshotAvailability).toBe('inaccessible');
    } finally {
      await inaccessibleRepo.db.close();
    }
  });

  it('throws MalformedAlignmentOutputError on invalid model JSON', async () => {
    const badGateway: IGenerationGateway = {
      generate: async () => ({ text: 'not valid json {{{' })
    };
    const { db, seedFeature, runAllStages } = await setupPipelineEnv({ gateway: badGateway });
    try {
      await seedFeature('FEAT-BAD', 'Bad Output', 'Test malformed output');
      await expect(runAllStages('JOB-BAD')).rejects.toThrow(MalformedAlignmentOutputError);
    } finally {
      await db.close();
    }
  });
});
