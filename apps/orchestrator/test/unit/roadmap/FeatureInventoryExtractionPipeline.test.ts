import { afterEach, describe, expect, it } from 'vitest';
import {
  createActorId,
  createAuthenticatedActor,
  createInstant,
  createProduct,
  createProductId,
  createProductScope,
  createSourceId,
  HumanActorRequiredForApprovalError,
  type AuthenticatedActor,
  type SourceRevisionId
} from '@solutions-studio/domain';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresFeatureInventoryRepository } from '../../../src/infrastructure/persistence/postgres/PostgresFeatureInventoryRepository.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { DefaultAuthorizationPolicy } from '../../../src/infrastructure/identity/DefaultAuthorizationPolicy.js';
import { DeterministicFallbackGateway } from '../../../src/infrastructure/generation/DeterministicFallbackGateway.js';
import { AssembleProductContextUseCase } from '../../../src/application/use-cases/product/ContextAssemblyUseCases.js';
import { FeatureInventoryExtractionStagePipeline } from '../../../src/application/jobs/FeatureInventoryExtractionStagePipeline.js';
import { BackgroundJobWorker } from '../../../src/application/jobs/BackgroundJobWorker.js';
import {
  ListFeatureExtractionRunsUseCase,
  StartFeatureInventoryExtractionUseCase
} from '../../../src/application/use-cases/roadmap/FeatureInventoryExtractionUseCases.js';
import {
  ArchiveFeatureUseCase,
  CreateManualFeatureUseCase,
  EditFeatureUseCase,
  ListFeatureOverlapsUseCase,
  ListFeaturesUseCase,
  ResolveFeatureEvidenceUseCase,
  ResolveFeatureOverlapUseCase,
  TransitionFeatureLifecycleUseCase
} from '../../../src/application/use-cases/roadmap/FeatureInventoryUseCases.js';
import type { IGenerationGateway } from '../../../src/application/ports/generation/IGenerationGateway.js';
import type { SourceRevisionRecord } from '../../../src/application/ports/persistence/IRequirementsRepository.js';
import { parseAndGroundExtractedBatch } from '../../../src/application/use-cases/roadmap/FeatureExtractionPrompt.js';

const T0 = createInstant('2026-12-21T10:00:00.000Z');
const PROD_1 = createProductId('prod-roadmap-1');
const FOUNDER: AuthenticatedActor = createAuthenticatedActor({
  id: 'founder-1',
  name: 'Alice Founder',
  actorType: 'human',
  capabilities: ['product:manage', 'candidate:approve']
});
const AGENT_ACTOR: AuthenticatedActor = createAuthenticatedActor({
  id: 'agent-1',
  name: 'CI Agent',
  actorType: 'agent',
  capabilities: ['product:manage', 'candidate:approve']
});

const openDbs: PGliteDatabaseClient[] = [];
afterEach(async () => {
  while (openDbs.length > 0) {
    await openDbs.pop()?.close();
  }
});

async function createTestHarness(gateway?: IGenerationGateway) {
  const db = new PGliteDatabaseClient();
  openDbs.push(db);
  await new SchemaMigrationRunner({ db }).migrate();

  const objectStore = new InMemoryObjectStore();
  const reqRepo = new PostgresRequirementsRepository({ db, objectStore });
  const jobRepo = new PostgresBackgroundJobRepository(db);
  const featureRepo = new PostgresFeatureInventoryRepository(db);
  const authz = new DefaultAuthorizationPolicy();

  await reqRepo.saveProduct(
    createProduct({
      id: PROD_1,
      name: 'Roadmap App',
      slug: 'roadmap-app',
      createdBy: createActorId(FOUNDER.id),
      createdAt: T0
    })
  );

  const assembleContext = new AssembleProductContextUseCase(reqRepo);
  const pipeline = new FeatureInventoryExtractionStagePipeline(
    reqRepo,
    featureRepo,
    assembleContext,
    gateway ?? new DeterministicFallbackGateway()
  );

  const worker = new BackgroundJobWorker({
    jobRepository: jobRepo,
    pipelines: new Map([['roadmap-planning', pipeline]]),
    pollIntervalMs: 20,
    baseRetryBackoffMs: 10,
    maxRetryBackoffMs: 50
  });

  const startExtraction = new StartFeatureInventoryExtractionUseCase(reqRepo, jobRepo, authz);
  const listRuns = new ListFeatureExtractionRunsUseCase(reqRepo, featureRepo, authz);
  const listFeatures = new ListFeaturesUseCase(reqRepo, featureRepo, authz);
  const createFeature = new CreateManualFeatureUseCase(reqRepo, featureRepo, authz);
  const editFeature = new EditFeatureUseCase(featureRepo, authz);
  const transitionFeature = new TransitionFeatureLifecycleUseCase(featureRepo, authz);
  const archiveFeature = new ArchiveFeatureUseCase(featureRepo, authz);
  const resolveEvidence = new ResolveFeatureEvidenceUseCase(reqRepo, featureRepo, authz);
  const listOverlaps = new ListFeatureOverlapsUseCase(featureRepo, authz);
  const resolveOverlap = new ResolveFeatureOverlapUseCase(featureRepo, authz);

  return {
    reqRepo,
    jobRepo,
    featureRepo,
    worker,
    startExtraction,
    listRuns,
    listFeatures,
    createFeature,
    editFeature,
    transitionFeature,
    archiveFeature,
    resolveEvidence,
    listOverlaps,
    resolveOverlap
  };
}

async function addMarkdownSource(
  reqRepo: PostgresRequirementsRepository,
  id: string,
  _revId: string,
  content: string
) {
  const sourceId = createSourceId(id);
  const scope = createProductScope(PROD_1);
  const existing = await reqRepo.getSource(sourceId, PROD_1);
  const rev = await reqRepo.captureSourceRevision({
    sourceId,
    sourceType: 'knowledge-document',
    category: 'feature-intent',
    title: `${id}.md`,
    markdownText: content,
    capturedAt: T0,
    actorId: createActorId(FOUNDER.id),
    scope,
    ...(existing?.activeRevisionId ? { supersedesRevisionId: existing.activeRevisionId } : {})
  });
  return { sourceId, sourceRevId: rev.revision.id, locatorIndex: rev.locatorIndex ?? [] };
}

async function runJobToCompletion(
  harness: Awaited<ReturnType<typeof createTestHarness>>,
  jobId: Awaited<ReturnType<StartFeatureInventoryExtractionUseCase['execute']>>['job']['id']
) {
  await harness.worker.start();
  try {
    const deadline = Date.now() + 15_000;
    let lastJob;
    while (Date.now() < deadline) {
      const job = await harness.jobRepo.getJob(jobId, PROD_1);
      lastJob = job;
      if (
        job &&
        (job.status === 'succeeded' || job.status === 'failed' || job.status === 'cancelled')
      ) {
        return job;
      }
      await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error(
      `Timed out waiting for job ${jobId}: ${JSON.stringify({
        status: lastJob?.status,
        attemptCount: lastJob?.attemptCount,
        failure: lastJob?.failure,
        progress: lastJob?.progress
      })}`
    );
  } finally {
    await harness.worker.stop();
  }
}

describe('FeatureInventoryExtractionStagePipeline & UseCases', () => {
  it('extracts multi-doc wish lists with stated-only priority, flags duplicates/conflicts, and resolves evidence links', async () => {
    const harness = await createTestHarness();

    await addMarkdownSource(
      harness.reqRepo,
      'SRC-WISH-1',
      'SREV-WISH-1',
      [
        '# Authentication',
        '- Allow enterprise teams to sign in using OIDC single sign-on. Priority: P1',
        '# Mobile',
        '- Enable offline mode editing for field notes',
        '- Dark mode'
      ].join('\n')
    );

    await addMarkdownSource(
      harness.reqRepo,
      'SRC-WISH-2',
      'SREV-WISH-2',
      [
        '# Security',
        '- Enterprise teams sign in using OIDC single sign-on',
        '- Must never allow offline mode editing for field notes'
      ].join('\n')
    );

    const started = await harness.startExtraction.execute({
      productId: PROD_1,
      actor: FOUNDER,
      request: { idempotencyKey: 'extract-1' }
    });
    const job = await runJobToCompletion(harness, started.job.id);
    expect(job.status, JSON.stringify(job.failure)).toBe('succeeded');

    const features = await harness.listFeatures.execute({
      productId: PROD_1,
      actor: FOUNDER,
      query: {}
    });
    expect(features.length).toBeGreaterThanOrEqual(4);

    // Stated priority preserved only where explicitly stated
    const sso = features.find(
      (f) => f.activeRevision.title.includes('OIDC') && f.activeRevision.sourcePriority
    );
    expect(sso?.activeRevision.sourcePriority?.statedLabel).toBe('P1');
    expect(sso?.activeRevision.proposedGroup).toBe('authentication');

    const sparse = features.find((f) => f.activeRevision.title.includes('Dark mode'));
    expect(sparse?.activeRevision.confidence).toBe('low');
    expect(sparse?.activeRevision.unknowns.length).toBeGreaterThan(0);
    expect(sparse?.activeRevision.sourcePriority).toBeUndefined();

    // Evidence link resolution
    const links = await harness.resolveEvidence.execute({
      productId: PROD_1,
      featureId: sso!.item.id,
      actor: FOUNDER
    });
    expect(links).toHaveLength(1);
    expect(links[0]?.resolved).toBe(true);
    expect(links[0]?.sourceStatus).toBe('ACTIVE');
    expect(links[0]?.matchesPreservedWording).toBe(true);

    // Conflict flagged between offline enable vs never allow offline
    const overlaps = await harness.listOverlaps.execute({
      productId: PROD_1,
      actor: FOUNDER,
      query: {}
    });
    expect(overlaps.some((o) => o.relationshipKind === 'conflicting-intent')).toBe(true);
    expect(overlaps.some((o) => o.relationshipKind === 'near-duplicate')).toBe(true);
  });

  it('strips hallucinated sourcePriority and rejects unresolvable evidence citations', async () => {
    const hallucinatingGateway: IGenerationGateway = {
      async generate(req) {
        const revMatch = /sourceRevisionId="([^"]+)"\s+locator="([^"]+)"/.exec(req.prompt);
        const revId = revMatch?.[1] ?? 'SREV-MISSING';
        const locator = revMatch?.[2] ?? 'L1';
        return {
          text: JSON.stringify({
            features: [
              {
                title: 'Audit log export',
                conciseOutcome: 'Export audit logs to CSV',
                targetUsers: ['Admin'],
                sourcePriority: {
                  statedLabel: 'P0-INVENTED',
                  sourceRevisionId: revId,
                  locator,
                  sourceExcerpt: 'THIS TEXT DOES NOT EXIST IN SOURCE'
                },
                confidence: 'high',
                unknowns: [],
                evidence: [
                  {
                    sourceRevisionId: revId,
                    locator,
                    sourceWording: 'Export audit logs to CSV'
                  }
                ]
              },
              {
                title: 'Cross-product leak',
                conciseOutcome: 'Should be dropped',
                targetUsers: [],
                confidence: 'high',
                unknowns: [],
                evidence: [
                  {
                    sourceRevisionId: 'SREV-OTHER-PRODUCT',
                    locator: 'L1',
                    sourceWording: 'Should be dropped'
                  }
                ]
              }
            ],
            overlaps: [],
            warnings: []
          })
        };
      }
    };

    const harness = await createTestHarness(hallucinatingGateway);
    await addMarkdownSource(
      harness.reqRepo,
      'SRC-A',
      'SREV-A',
      '# Reporting\n- Export audit logs to CSV\n'
    );

    const started = await harness.startExtraction.execute({
      productId: PROD_1,
      actor: FOUNDER,
      request: {}
    });
    const job = await runJobToCompletion(harness, started.job.id);
    expect(job.status, JSON.stringify(job.failure)).toBe('succeeded');

    const features = await harness.listFeatures.execute({
      productId: PROD_1,
      actor: FOUNDER,
      query: {}
    });
    expect(features).toHaveLength(1);
    expect(features[0]?.activeRevision.sourcePriority).toBeUndefined();
    expect(
      features[0]?.activeRevision.unknowns.some((u) =>
        u.includes('Stripped ungrounded sourcePriority')
      )
    ).toBe(true);

    const runs = await harness.listRuns.execute({ productId: PROD_1, actor: FOUNDER });
    expect(runs[0]?.incompleteEvidenceWarnings.length).toBeGreaterThanOrEqual(2);
  });

  it('is idempotent on repeat runs and protects accepted features with pendingRevisionId on source changes', async () => {
    const harness = await createTestHarness();
    await addMarkdownSource(
      harness.reqRepo,
      'SRC-IDEM',
      'SREV-IDEM-1',
      '# Export\n- Allow founders to export feature inventory to CSV\n'
    );

    const run1 = await harness.startExtraction.execute({
      productId: PROD_1,
      actor: FOUNDER,
      request: { idempotencyKey: 'same-key' }
    });
    const job1 = await runJobToCompletion(harness, run1.job.id);
    expect(job1.status).toBe('succeeded');

    // Replay same idempotencyKey
    const replay = await harness.startExtraction.execute({
      productId: PROD_1,
      actor: FOUNDER,
      request: { idempotencyKey: 'same-key' }
    });
    expect(replay.idempotentReplay).toBe(true);
    expect(replay.job.id).toBe(run1.job.id);

    // Replay without idempotencyKey -> inputDigest short-circuit
    const run2 = await harness.startExtraction.execute({
      productId: PROD_1,
      actor: FOUNDER,
      request: {}
    });
    const job2 = await runJobToCompletion(harness, run2.job.id);
    expect(job2.status).toBe('succeeded');
    expect(job2.resultRefs.some((r) => r.label?.includes('Idempotent replay'))).toBe(true);

    // Founder accepts the feature
    const featuresBefore = await harness.listFeatures.execute({
      productId: PROD_1,
      actor: FOUNDER,
      query: {}
    });
    const feat = featuresBefore[0]!;

    // Non-human actor cannot accept
    await expect(
      harness.transitionFeature.execute({
        productId: PROD_1,
        featureId: feat.item.id,
        actor: AGENT_ACTOR,
        request: { expectedVersion: feat.item.version, action: 'accept' }
      })
    ).rejects.toThrow(HumanActorRequiredForApprovalError);

    const accepted = await harness.transitionFeature.execute({
      productId: PROD_1,
      featureId: feat.item.id,
      actor: FOUNDER,
      request: { expectedVersion: feat.item.version, action: 'accept' }
    });
    expect(accepted.item.lifecycleState).toBe('accepted');

    // Update source revision with new priority -> re-extraction must attach pendingRevisionId without overwriting accepted revision
    await addMarkdownSource(
      harness.reqRepo,
      'SRC-IDEM',
      'SREV-IDEM-2',
      '# Export\n- Allow founders to export feature inventory to CSV. Priority: P1\n'
    );

    const run3 = await harness.startExtraction.execute({
      productId: PROD_1,
      actor: FOUNDER,
      request: {}
    });
    const job3 = await runJobToCompletion(harness, run3.job.id);
    expect(job3.status).toBe('succeeded');

    const featuresAfter = await harness.listFeatures.execute({
      productId: PROD_1,
      actor: FOUNDER,
      query: {}
    });
    const updatedFeat = featuresAfter[0]!;
    expect(updatedFeat.item.lifecycleState).toBe('accepted');
    expect(updatedFeat.item.activeRevisionId).toBe(accepted.item.activeRevisionId);
    expect(updatedFeat.item.pendingRevisionId).toBeDefined();
    expect(updatedFeat.pendingRevision?.sourcePriority?.statedLabel).toBe('P1');
  });

  it('handles large multi-chunk inputs and manual create/edit/merge/archive workflows', async () => {
    const harness = await createTestHarness();
    const manySections = Array.from(
      { length: 35 },
      (_, i) =>
        `## Section ${i + 1}\n- Implement capability number ${i + 1} for product managers and founders\n`
    ).join('\n');

    await addMarkdownSource(harness.reqRepo, 'SRC-LARGE', 'SREV-LARGE', manySections);

    const started = await harness.startExtraction.execute({
      productId: PROD_1,
      actor: FOUNDER,
      request: { maxChunkBytes: 1000 }
    });
    const job = await runJobToCompletion(harness, started.job.id);
    expect(job.status, JSON.stringify(job.failure)).toBe('succeeded');

    const runs = await harness.listRuns.execute({ productId: PROD_1, actor: FOUNDER });
    expect(runs[0]?.chunkCount).toBeGreaterThan(1);

    // Manual creation + edit + archive
    const manual1 = await harness.createFeature.execute({
      productId: PROD_1,
      actor: FOUNDER,
      request: {
        title: 'Custom webhook notifications',
        conciseOutcome: 'Send webhook events on roadmap changes',
        targetUsers: ['Developer'],
        confidence: 'high',
        unknowns: [],
        evidence: [],
        lifecycleState: 'proposed'
      }
    });
    const edited = await harness.editFeature.execute({
      productId: PROD_1,
      featureId: manual1.item.id,
      actor: FOUNDER,
      request: {
        expectedVersion: manual1.item.version,
        conciseOutcome: 'Send signed webhook events on roadmap changes',
        changeSummary: 'Added signing requirement'
      }
    });
    expect(edited.item.latestRevisionNumber).toBe(2);

    const archived = await harness.archiveFeature.execute({
      productId: PROD_1,
      featureId: edited.item.id,
      actor: FOUNDER,
      request: { expectedVersion: edited.item.version, archived: true, rationale: 'Deferred' }
    });
    expect(archived.archived).toBe(true);
  }, 30_000);

  it('marks extraction run as failed when LLM returns malformed JSON', async () => {
    const badGateway: IGenerationGateway = {
      async generate() {
        return { text: 'NOT_VALID_JSON{{{' };
      }
    };
    const harness = await createTestHarness(badGateway);
    await addMarkdownSource(
      harness.reqRepo,
      'SRC-BAD',
      'SREV-BAD',
      '# Feature\n- Support SSO authentication\n'
    );

    const started = await harness.startExtraction.execute({
      productId: PROD_1,
      actor: FOUNDER,
      request: { maxChunkBytes: 24000 }
    });
    const job = await runJobToCompletion(harness, started.job.id);
    expect(job.status).toBe('failed');

    const runs = await harness.listRuns.execute({ productId: PROD_1, actor: FOUNDER });
    expect(runs[0]?.status).toBe('failed');
    expect(runs[0]?.errorMessage).toContain('not valid JSON');
  });

  it('rejects fabricated locators when source revision has no locatorIndex', () => {
    const rawText = 'Line one\nLine two';
    const revId = 'SREV-NO-IDX' as unknown as SourceRevisionId;
    const pinnedRevisionsById = new Map([
      [
        revId,
        {
          rawText,
          locatorIndex: [],
          revision: {
            id: revId,
            sourceId: createSourceId('SRC-NO-IDX'),
            productId: PROD_1,
            revisionNumber: 1,
            contentHash: 'hash',
            createdAt: T0,
            createdBy: createActorId('founder-1')
          }
        } as unknown as SourceRevisionRecord
      ]
    ]);

    const result = parseAndGroundExtractedBatch({
      rawText: JSON.stringify({
        features: [
          {
            title: 'Fabricated locator item',
            conciseOutcome: 'Should be dropped because locator is fabricated',
            targetUsers: ['User'],
            confidence: 'low',
            unknowns: [],
            evidence: [
              {
                sourceRevisionId: revId,
                locator: 'L99-L100',
                sourceWording: 'Line one'
              }
            ]
          },
          {
            title: 'Valid fallback locator item',
            conciseOutcome: 'Should be kept because L1-L2 matches rawText line count',
            targetUsers: ['User'],
            confidence: 'medium',
            unknowns: [],
            evidence: [
              {
                sourceRevisionId: revId,
                locator: 'L1-L2',
                sourceWording: 'Line one'
              }
            ]
          }
        ],
        overlaps: [],
        warnings: []
      }),
      pinnedRevisionsById
    });

    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0]?.title).toBe('Valid fallback locator item');
    expect(result.warnings.some((w) => w.includes('L99-L100'))).toBe(true);
  });

  it('drops unknown or cross-product targetExistingFeatureId from AI overlaps with a warning', async () => {
    let sourceRevId = '';
    let locator = 'L1-L2';
    const gatewayWithBadOverlap: IGenerationGateway = {
      async generate() {
        return {
          text: JSON.stringify({
            features: [
              {
                title: 'OIDC SSO Login',
                conciseOutcome: 'Allow enterprise teams to sign in via OIDC',
                targetUsers: ['Enterprise Admin'],
                confidence: 'high',
                unknowns: [],
                evidence: [
                  {
                    sourceRevisionId: sourceRevId,
                    locator,
                    sourceWording: 'Allow enterprise teams to sign in using OIDC'
                  }
                ]
              }
            ],
            overlaps: [
              {
                sourceCandidateIndex: 0,
                targetExistingFeatureId: 'FEAT-DOES-NOT-EXIST',
                relationshipKind: 'near-duplicate',
                similarityScore: 0.85,
                rationale: 'Hallucinated target feature'
              }
            ],
            warnings: []
          })
        };
      }
    };

    const harness = await createTestHarness(gatewayWithBadOverlap);
    const added = await addMarkdownSource(
      harness.reqRepo,
      'SRC-BAD-OVL',
      'SREV-BAD-OVL',
      '# Auth\n- Allow enterprise teams to sign in using OIDC\n'
    );
    sourceRevId = added.sourceRevId;
    locator = added.locatorIndex[0]?.locator ?? 'L1-L2';

    const started = await harness.startExtraction.execute({
      productId: PROD_1,
      actor: FOUNDER,
      request: { maxChunkBytes: 24000 }
    });
    const job = await runJobToCompletion(harness, started.job.id);
    expect(job.status, JSON.stringify(job.failure)).toBe('succeeded');

    const runs = await harness.listRuns.execute({ productId: PROD_1, actor: FOUNDER });
    expect(runs[0]?.status).toBe('succeeded');
    expect(runs[0]?.incompleteEvidenceWarnings.some((w) => w.includes('FEAT-DOES-NOT-EXIST'))).toBe(
      true
    );
    const overlaps = await harness.listOverlaps.execute({
      productId: PROD_1,
      actor: FOUNDER,
      query: {}
    });
    expect(overlaps).toHaveLength(0);
  });

  it('retries Stage 1 without duplicating candidates and resumes Stage 1+ when in-memory state is cleared', async () => {
    let callCount = 0;
    const flakyGateway: IGenerationGateway = {
      async generate(req) {
        callCount += 1;
        if (callCount === 1) {
          throw new Error('ECONNRESET transient network error');
        }
        return new DeterministicFallbackGateway().generate(req);
      }
    };

    const harness = await createTestHarness(flakyGateway);
    await addMarkdownSource(
      harness.reqRepo,
      'SRC-RETRY',
      'SREV-RETRY',
      '# Auth\n- Allow enterprise teams to sign in using OIDC\n'
    );

    const started = await harness.startExtraction.execute({
      productId: PROD_1,
      actor: FOUNDER,
      request: { maxChunkBytes: 24000 }
    });

    // First attempt: Stage 0 succeeds, Stage 1 fails with retryable error and schedules retry
    await harness.worker.runOnce();
    const afterFirstAttempt = await harness.jobRepo.getJob(started.job.id, PROD_1);
    expect(afterFirstAttempt?.status).toBe('queued');
    expect(afterFirstAttempt?.checkpoints.map((c) => c.stageKey)).toEqual([
      'assemble-and-validate-context'
    ]);

    // Simulate process restart by creating a fresh pipeline + worker (empty stateByJobId)
    const freshPipeline = new FeatureInventoryExtractionStagePipeline(
      harness.reqRepo,
      harness.featureRepo,
      new AssembleProductContextUseCase(harness.reqRepo),
      flakyGateway
    );
    const freshWorker = new BackgroundJobWorker({
      jobRepository: harness.jobRepo,
      pipelines: new Map([['roadmap-planning', freshPipeline]]),
      clock: () => new Date(Date.now() + 120_000)
    });

    await freshWorker.runOnce();

    const completedJob = await harness.jobRepo.getJob(started.job.id, PROD_1);
    expect(completedJob?.status, JSON.stringify(completedJob?.failure)).toBe('succeeded');

    const features = await harness.listFeatures.execute({
      productId: PROD_1,
      actor: FOUNDER,
      query: {}
    });
    expect(features).toHaveLength(1);
  });
});
