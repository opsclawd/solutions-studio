import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  approveRoadmapRevision,
  createActorId,
  createBackgroundJob,
  createBackgroundJobId,
  createCapabilityAlignmentRunId,
  createEvidenceLocator,
  createFeatureAlignmentId,
  createFeatureAlignmentRecord,
  createFeatureAlignmentRevision,
  createFeatureAlignmentRevisionId,
  createFeatureDependencyEdge,
  createFeatureDependencyEdgeId,
  createFeatureDependencyEdgeRevision,
  createFeatureDependencyEdgeRevisionId,
  createFeatureId,
  createFeatureInventoryItem,
  createFeaturePriorityId,
  createFeaturePriorityRecord,
  createFeaturePriorityRevision,
  createFeaturePriorityRevisionId,
  createFeatureRevision,
  createFeatureRevisionId,
  createInitiative,
  createInstant,
  createJobInputManifest,
  createProduct,
  createProductId,
  createProductScope,
  createRegisteredRepository,
  createRegisteredRepositoryId,
  createRoadmapRevisionId,
  createSourceId,
  createSourceRevisionId
} from '@solutions-studio/domain';
import { RoadmapGenerationStagePipeline } from '../../../src/application/jobs/RoadmapGenerationStagePipeline.js';
import type { IGenerationGateway } from '../../../src/application/ports/generation/IGenerationGateway.js';
import { MalformedRoadmapGenerationOutputError } from '../../../src/application/use-cases/roadmap/RoadmapGenerationErrors.js';
import { DeterministicFallbackGateway } from '../../../src/infrastructure/generation/DeterministicFallbackGateway.js';
import { FilesystemCapabilityAlignmentRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemCapabilityAlignmentRepository.js';
import { FilesystemFeatureInventoryRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemFeatureInventoryRepository.js';
import { FilesystemFeaturePrioritizationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemFeaturePrioritizationRepository.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemRoadmapRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRoadmapRepository.js';

const DIGEST = 'e'.repeat(64);
const NOW = createInstant('2026-01-01T00:00:00.000Z');
const PRODUCT_ID = createProductId('prod-roadmap-pipe');
const SCOPE = createProductScope(PRODUCT_ID);
const ACTOR_ID = createActorId('founder-1');

describe('RoadmapGenerationStagePipeline', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function setupFixture() {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'roadmap-pipe-'));
    cleanups.push(() => fs.rm(tmpDir, { recursive: true, force: true }));

    const reqRepo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
    const featRepo = new FilesystemFeatureInventoryRepository(tmpDir);
    const alignRepo = new FilesystemCapabilityAlignmentRepository(tmpDir);
    const prioRepo = new FilesystemFeaturePrioritizationRepository(tmpDir);
    const roadmapRepo = new FilesystemRoadmapRepository(tmpDir);

    const product = createProduct({
      id: PRODUCT_ID,
      name: 'Studio',
      slug: 'studio',
      createdBy: ACTOR_ID,
      createdAt: NOW
    });
    await reqRepo.saveProduct(product);

    const repoApi = createRegisteredRepository({
      id: createRegisteredRepositoryId('repo-api'),
      productId: PRODUCT_ID,
      provider: 'github',
      repositorySlug: 'org/api',
      status: 'ACTIVE',
      registeredBy: ACTOR_ID,
      registeredAt: NOW
    });
    const repoWeb = createRegisteredRepository({
      id: createRegisteredRepositoryId('repo-web'),
      productId: PRODUCT_ID,
      provider: 'github',
      repositorySlug: 'org/web',
      status: 'ACTIVE',
      registeredBy: ACTOR_ID,
      registeredAt: NOW
    });
    await reqRepo.saveRegisteredRepository(repoApi);
    await reqRepo.saveRegisteredRepository(repoWeb);

    const existingInit = createInitiative({
      id: 'init-existing-api',
      productId: PRODUCT_ID,
      name: 'API Foundation',
      slug: 'org-api-foundation',
      lifecycleState: 'DRAFT',
      selectedRepositoryId: repoApi.id,
      createdBy: ACTOR_ID,
      createdAt: NOW
    });
    await reqRepo.saveInitiative(existingInit);

    const addFeature = async (
      id: string,
      title: string,
      lifecycleState: 'accepted' | 'deferred',
      repoIds: string[]
    ) => {
      const fid = createFeatureId(id);
      const revId = createFeatureRevisionId(`frev-${id}`);
      const rev = createFeatureRevision({
        id: revId,
        featureId: fid,
        productId: PRODUCT_ID,
        revisionNumber: 1,
        revisionOrigin: 'founder-authored',
        authority: 'founder-approved',
        title,
        conciseOutcome: `Deliver ${title}`,
        targetUsers: ['Founders'],
        confidence: 'high',
        unknowns: [],
        evidence: [
          {
            sourceId: createSourceId('src-1'),
            evidenceRef: {
              sourceRevisionId: createSourceRevisionId('srev-1'),
              locator: createEvidenceLocator('section:1')
            },
            sourceWording: 'Auth foundation'
          }
        ],
        contentDigest: DIGEST,
        createdBy: ACTOR_ID,
        createdByActorType: 'human',
        createdAt: NOW
      });
      const item = createFeatureInventoryItem({
        id: fid,
        scope: SCOPE,
        stableKey: id,
        initialRevision: rev,
        lifecycleState
      });
      await featRepo.createFeatureWithRevision(item, rev);

      for (const rid of repoIds) {
        const aid = createFeatureAlignmentId(`align-${id}-${rid}`);
        const arevId = createFeatureAlignmentRevisionId(`farev-${id}-${rid}`);
        const arev = createFeatureAlignmentRevision({
          id: arevId,
          alignmentId: aid,
          featureId: fid,
          productId: PRODUCT_ID,
          revisionNumber: 1,
          revisionOrigin: 'ai-aligned',
          authority: 'ai-advisory',
          alignmentRunId: createCapabilityAlignmentRunId(`arun-${rid}`),
          classification: 'new',
          confidence: 'high',
          rationale: `Requires new implementation in ${rid}.`,
          suggestedDelta: `Implement new capability in ${rid}.`,
          alignedFeatureRevisionId: revId,
          alignedFeatureContentDigest: DIGEST,
          repositoryId: createRegisteredRepositoryId(rid),
          snapshotAvailability: 'complete',
          contentDigest: DIGEST,
          createdBy: ACTOR_ID,
          createdByActorType: 'system',
          createdAt: NOW
        });
        const arec = createFeatureAlignmentRecord({
          id: aid,
          scope: SCOPE,
          featureId: fid,
          repositoryId: createRegisteredRepositoryId(rid),
          initialRevision: arev,
          createdBy: ACTOR_ID,
          createdAt: NOW
        });
        await alignRepo.createAlignmentWithRevision(arec, arev);
      }

      const pid = createFeaturePriorityId(`fp-${id}`);
      const prevId = createFeaturePriorityRevisionId(`fprev-${id}`);
      const prev = createFeaturePriorityRevision({
        id: prevId,
        priorityId: pid,
        featureId: fid,
        productId: PRODUCT_ID,
        revisionNumber: 1,
        revisionOrigin: 'ai-recommended',
        authority: 'ai-advisory',
        priorityTier: lifecycleState === 'deferred' ? 'deferred' : 'high',
        ...(lifecycleState === 'deferred' ? {} : { proposedRank: 1 }),
        qualitativeEffort: 'm',
        uncertaintyLevel: 'low',
        confidence: 'medium',
        rationale: `Priority for ${title}.`,
        scoringDimensions: {
          businessGoalAlignment: {
            level: 'strong',
            citedGoalIds: [],
            sourceEvidenceRefs: [],
            rationale: 'Aligned.'
          },
          customerNeed: { level: 'high', evidenceRefs: [], rationale: 'Needed.' },
          riskProfile: { level: 'low', rationale: 'Low risk.' },
          strategicValue: { level: 'high', rationale: 'High value.' },
          capabilityGapImpact: { summary: 'New build.' },
          explicitConstraints: []
        },
        missingEvidence: ['Test fixture priority'],
        explicitAssumptions: [],
        pinnedFeatureRevisionId: revId,
        pinnedFeatureContentDigest: DIGEST,
        contentDigest: DIGEST,
        createdBy: ACTOR_ID,
        createdByActorType: 'system',
        createdAt: NOW
      });
      const prec = createFeaturePriorityRecord({
        id: pid,
        scope: SCOPE,
        activeRevision: prev
      });
      await prioRepo.saveFeaturePriority(prec, prev);
    };

    await addFeature('feat-auth', 'Shared Auth Foundation', 'accepted', ['repo-api']);
    await addFeature('feat-ui', 'Dashboard UI', 'accepted', ['repo-web']);
    await addFeature('feat-deferred', 'Legacy Export', 'deferred', ['repo-api']);

    const edgeRevId = createFeatureDependencyEdgeRevisionId('erev-1');
    const edgeId = createFeatureDependencyEdgeId('edge-auth-ui');
    const edgeRev = createFeatureDependencyEdgeRevision({
      id: edgeRevId,
      edgeId,
      productId: PRODUCT_ID,
      revisionNumber: 1,
      revisionOrigin: 'ai-proposed',
      authority: 'ai-advisory',
      status: 'accepted',
      edgeType: 'hard-prerequisite',
      rationale: 'UI needs Auth API.',
      evidence: [],
      missingEvidence: ['Test fixture prerequisite'],
      confidence: 'high',
      contentDigest: DIGEST,
      createdBy: ACTOR_ID,
      createdByActorType: 'human',
      createdAt: NOW
    });
    const edge = createFeatureDependencyEdge({
      id: edgeId,
      scope: SCOPE,
      prerequisiteFeatureId: createFeatureId('feat-auth'),
      dependentFeatureId: createFeatureId('feat-ui'),
      edgeType: 'hard-prerequisite',
      activeRevision: edgeRev
    });
    await prioRepo.saveDependencyEdge(edge, edgeRev);

    return { reqRepo, featRepo, alignRepo, prioRepo, roadmapRepo, existingInit };
  }

  async function runPipeline(
    pipeline: RoadmapGenerationStagePipeline,
    jobId: string,
    forceRegenerate = false
  ) {
    const job = createBackgroundJob({
      id: createBackgroundJobId(jobId),
      kind: 'roadmap-planning',
      scope: SCOPE,
      totalStages: 4,
      inputManifest: createJobInputManifest({
        operationType: 'roadmap-planning',
        scope: SCOPE,
        inputDigest: DIGEST,
        parametersSummary: 'Test roadmap generation',
        roadmapConfig: {
          operation: 'roadmap-generation',
          forceRegenerate
        }
      }),
      createdBy: ACTOR_ID,
      createdAt: NOW
    });

    const controller = new AbortController();
    for (const stage of pipeline.stages) {
      await pipeline.executeStage(stage, {
        job,
        attemptId: 'att-1' as never,
        completedCheckpoints: [],
        signal: controller.signal,
        reportProgress: async () => {},
        assertActive: async () => {}
      });
    }
  }

  it('generates coherent single-repo epics, preserves existing InitiativeId, flags cross-repo deps, and supports idempotency & regeneration', async () => {
    const { reqRepo, featRepo, alignRepo, prioRepo, roadmapRepo, existingInit } =
      await setupFixture();
    const pipeline = new RoadmapGenerationStagePipeline(
      reqRepo,
      featRepo,
      alignRepo,
      prioRepo,
      roadmapRepo,
      new DeterministicFallbackGateway()
    );

    await runPipeline(pipeline, 'job-1', false);

    const roadmap1 = await roadmapRepo.getProductRoadmap(PRODUCT_ID);
    expect(roadmap1).toBeDefined();
    expect(roadmap1!.authority).toBe('ai-advisory');

    const rev1 = await roadmapRepo.getRoadmapRevision(PRODUCT_ID, roadmap1!.activeRevisionId);
    expect(rev1).toBeDefined();
    expect(rev1!.epics).toHaveLength(2);
    expect(rev1!.unassignedFeatures.map((u) => u.featureId)).toEqual(['feat-deferred']);
    expect(rev1!.epicDependencies).toHaveLength(1);
    expect(rev1!.epicDependencies[0]!.isCrossRepository).toBe(true);
    expect(rev1!.epicDependencies[0]!.canShareExecutionBatch).toBe(false);

    const apiEpic = rev1!.epics.find((e) => e.targetRepositoryId === 'repo-api');
    expect(apiEpic?.initiativeId).toBe(existingInit.id);
    expect(apiEpic?.initiativeBinding).toBe('existing-initiative');

    // Existing initiative in initiatives table must NOT be mutated
    const storedInit = await reqRepo.getInitiative(existingInit.id, PRODUCT_ID);
    expect(storedInit?.lifecycleState).toBe('DRAFT');

    // Approve R1 -> appends R2
    const { roadmap: roadmapApproved, approvedRevision: rev2 } = approveRoadmapRevision(
      roadmap1!,
      rev1!,
      {
        approvedRevisionId: createRoadmapRevisionId('rrev-approved-2'),
        approvedBy: ACTOR_ID,
        approvedByName: 'Founder',
        actorType: 'human',
        approvedAt: NOW
      }
    );
    await roadmapRepo.appendRoadmapRevision({
      roadmap: roadmapApproved,
      newRevision: rev2,
      expectedVersion: roadmap1!.version
    });

    // Idempotent run (forceRegenerate: false) should NOT append a 3rd revision
    await runPipeline(pipeline, 'job-2', false);
    expect(await roadmapRepo.listRoadmapRevisions(PRODUCT_ID)).toHaveLength(2);

    // Forced regeneration (forceRegenerate: true) appends R3 as pendingRevisionId without mutating approved R2
    await runPipeline(pipeline, 'job-3', true);
    const revsAfter = await roadmapRepo.listRoadmapRevisions(PRODUCT_ID);
    expect(revsAfter).toHaveLength(3);
    const roadmapAfter = await roadmapRepo.getProductRoadmap(PRODUCT_ID);
    expect(roadmapAfter!.approvedRevisionId).toBe(rev2.id);
    expect(roadmapAfter!.activeRevisionId).toBe(rev2.id);
    expect(roadmapAfter!.pendingRevisionId).toBe(revsAfter[0]!.id);
  });

  it('marks generation run failed when LLM returns malformed JSON', async () => {
    const { reqRepo, featRepo, alignRepo, prioRepo, roadmapRepo } = await setupFixture();
    const badGateway: IGenerationGateway = {
      async generate() {
        return { text: 'not-valid-json' };
      }
    };
    const pipeline = new RoadmapGenerationStagePipeline(
      reqRepo,
      featRepo,
      alignRepo,
      prioRepo,
      roadmapRepo,
      badGateway
    );

    await expect(runPipeline(pipeline, 'job-bad', false)).rejects.toThrow(
      MalformedRoadmapGenerationOutputError
    );
    const runs = await roadmapRepo.listGenerationRuns(PRODUCT_ID);
    expect(runs).toHaveLength(1);
    expect(runs[0]!.status).toBe('failed');
  });

  it('blocks mixed-repo executable epics with cross-repo-epic-split-required and rejects invalid enum strings', async () => {
    const { reqRepo, featRepo, alignRepo, prioRepo, roadmapRepo } = await setupFixture();
    const mixedGateway: IGenerationGateway = {
      async generate() {
        return {
          text: JSON.stringify({
            epics: [
              {
                epicKey: 'mixed-epic',
                title: 'Mixed Repo Epic',
                outcome: 'Deliver mixed work',
                rationale: 'Grouped together by LLM',
                epicKind: 'feature-delivery',
                targetRepositoryId: 'repo-api',
                releaseWave: 1,
                riskLevel: 'medium',
                featureMappings: [
                  { featureId: 'feat-auth', roleInEpic: 'primary' },
                  { featureId: 'feat-ui', roleInEpic: 'supporting' }
                ]
              }
            ],
            unassignedFeatures: [],
            epicDependencies: []
          })
        };
      }
    };
    const pipeline = new RoadmapGenerationStagePipeline(
      reqRepo,
      featRepo,
      alignRepo,
      prioRepo,
      roadmapRepo,
      mixedGateway
    );

    await runPipeline(pipeline, 'job-mixed', false);
    const roadmap = await roadmapRepo.getProductRoadmap(PRODUCT_ID);
    const rev = await roadmapRepo.getRoadmapRevision(PRODUCT_ID, roadmap!.activeRevisionId);
    expect(rev!.epics).toHaveLength(1);
    expect(rev!.epics[0]!.executability).toBe('blocked-cross-repo');
    expect(rev!.epics[0]!.targetRepositoryId).toBeUndefined();
    expect(rev!.conflicts.some((c) => c.kind === 'cross-repo-epic-split-required')).toBe(true);

    const badEnumGateway: IGenerationGateway = {
      async generate() {
        return {
          text: JSON.stringify({
            epics: [
              {
                epicKey: 'bad-enum',
                title: 'Bad Enum Epic',
                outcome: 'Outcome',
                rationale: 'Rationale',
                epicKind: 'not-a-valid-kind',
                targetRepositoryId: 'repo-api',
                featureMappings: [{ featureId: 'feat-auth' }]
              }
            ]
          })
        };
      }
    };
    const badEnumPipeline = new RoadmapGenerationStagePipeline(
      reqRepo,
      featRepo,
      alignRepo,
      prioRepo,
      roadmapRepo,
      badEnumGateway
    );
    await expect(runPipeline(badEnumPipeline, 'job-bad-enum', true)).rejects.toThrow(
      MalformedRoadmapGenerationOutputError
    );
  });
});
