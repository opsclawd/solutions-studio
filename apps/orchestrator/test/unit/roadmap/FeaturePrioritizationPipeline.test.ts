import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyFounderPriorityRevision,
  createActorId,
  createBackgroundJob,
  createBackgroundJobId,
  createEvidenceLocator,
  createEvidenceReference,
  createFeatureEvidenceItem,
  createFeatureId,
  createFeatureInventoryItem,
  createFeaturePriorityRevision,
  createFeatureRevision,
  createFeatureRevisionId,
  createIdempotencyKey,
  createInstant,
  createJobAttemptId,
  createJobInputManifest,
  createProduct,
  createProductBusinessGoal,
  createProductId,
  createProductScope,
  createSourceId
} from '@solutions-studio/domain';
import { FeaturePrioritizationStagePipeline } from '../../../src/application/jobs/FeaturePrioritizationStagePipeline.js';
import { MalformedPrioritizationOutputError } from '../../../src/application/use-cases/roadmap/FeaturePrioritizationErrors.js';
import type { IGenerationGateway } from '../../../src/application/ports/generation/IGenerationGateway.js';
import { DeterministicFallbackGateway } from '../../../src/infrastructure/generation/DeterministicFallbackGateway.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemFeatureInventoryRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemFeatureInventoryRepository.js';
import { FilesystemCapabilityAlignmentRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemCapabilityAlignmentRepository.js';
import { FilesystemFeaturePrioritizationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemFeaturePrioritizationRepository.js';

const NOW = createInstant('2026-12-22T00:00:00.000Z');
const PROD = createProductId('prod-pipe-1');
const SCOPE = createProductScope(PROD);
const FOUNDER = createActorId('founder-1');

function sha256(s: string): string {
  return createHash('sha256').update(s, 'utf8').digest('hex');
}

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fp-pipeline-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })));
});

async function seedProductAndFeatures(
  dir: string,
  options?: { readonly markerText?: string; readonly includeGoal?: boolean }
) {
  const reqRepo = new FilesystemRequirementsRepository({ baseDir: dir });
  const featRepo = new FilesystemFeatureInventoryRepository(dir);
  const alignRepo = new FilesystemCapabilityAlignmentRepository(dir);
  const prioRepo = new FilesystemFeaturePrioritizationRepository(dir);

  await reqRepo.saveProduct(
    createProduct({
      id: PROD,
      name: 'Roadmap Studio',
      slug: 'roadmap-studio',
      description: 'Product',
      createdAt: NOW,
      createdBy: FOUNDER
    })
  );

  const srcRev = await reqRepo.captureSourceRevision({
    sourceId: createSourceId('src-strategy-1'),
    sourceType: 'knowledge-document',
    category: 'business-strategy',
    title: '2026 Strategy',
    scope: SCOPE,
    actorId: FOUNDER,
    capturedAt: NOW,
    markdownText: `# Strategy\nFocus on enterprise onboarding. ${options?.markerText ?? ''}`
  });

  if (options?.includeGoal !== false) {
    await prioRepo.saveBusinessGoal(
      createProductBusinessGoal({
        id: 'bgoal-1',
        scope: SCOPE,
        title: 'Enterprise Onboarding',
        description: 'Support SSO and RBAC',
        targetOutcome: 'Zero manual onboarding',
        importance: 'primary',
        rank: 1,
        actorId: FOUNDER,
        actorType: 'human',
        now: NOW
      })
    );
  }

  const evidenceRef = createEvidenceReference(
    srcRev.revision.id,
    createEvidenceLocator('section:1')
  );
  for (const [fId, revId, title] of [
    ['feat-1', 'frev-1', 'SSO Login'],
    ['feat-2', 'frev-2', 'Workspace RBAC']
  ] as const) {
    const rev = createFeatureRevision({
      id: createFeatureRevisionId(revId),
      featureId: createFeatureId(fId),
      productId: PROD,
      revisionNumber: 1,
      revisionOrigin: 'founder-authored',
      authority: 'founder-approved',
      title,
      conciseOutcome: `${title} outcome`,
      targetUsers: ['Admin'],
      confidence: 'high',
      unknowns: [],
      evidence: [
        createFeatureEvidenceItem({
          sourceId: createSourceId('src-strategy-1'),
          evidenceRef,
          sourceWording: title
        })
      ],
      contentDigest: sha256(fId),
      createdBy: FOUNDER,
      createdByActorType: 'human',
      createdAt: NOW
    });
    const item = createFeatureInventoryItem({
      id: createFeatureId(fId),
      scope: SCOPE,
      stableKey: fId,
      initialRevision: rev
    });
    await featRepo.createFeatureWithRevision(item, rev);
  }

  return { reqRepo, featRepo, alignRepo, prioRepo };
}

async function runAllStages(
  pipeline: FeaturePrioritizationStagePipeline,
  jobId = 'job-1',
  forceRepropose = false
) {
  const job = createBackgroundJob({
    id: createBackgroundJobId(jobId),
    kind: 'roadmap-planning',
    scope: SCOPE,
    totalStages: 4,
    idempotencyKey: createIdempotencyKey(`idem-${jobId}`),
    inputManifest: createJobInputManifest({
      operationType: 'roadmap-planning',
      scope: SCOPE,
      inputDigest: sha256(jobId),
      parametersSummary: 'Test prioritization',
      roadmapConfig: {
        operation: 'feature-priority-and-dependency-proposal',
        forceRepropose
      }
    }),
    createdBy: FOUNDER,
    createdAt: NOW
  });

  const controller = new AbortController();
  const ctx = {
    job,
    attemptId: createJobAttemptId(`att-${jobId}`),
    completedCheckpoints: [],
    signal: controller.signal,
    reportProgress: async () => {},
    assertActive: () => {}
  };

  for (const stage of pipeline.stages) {
    await pipeline.executeStage(stage, ctx);
  }
}

describe('FeaturePrioritizationStagePipeline', () => {
  it('runs all 4 stages, persists priorities/edges/decisions, and short-circuits idempotently', async () => {
    const dir = await makeTempDir();
    const { reqRepo, featRepo, alignRepo, prioRepo } = await seedProductAndFeatures(dir, {
      markerText: '@fixture-tradeoff'
    });
    const pipeline = new FeaturePrioritizationStagePipeline(
      reqRepo,
      featRepo,
      alignRepo,
      prioRepo,
      new DeterministicFallbackGateway()
    );

    await runAllStages(pipeline, 'job-1');

    const runs = await prioRepo.listProposalRuns(PROD);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.status).toBe('succeeded');
    expect(runs[0]?.emittedProposalIds.length).toBeGreaterThanOrEqual(1);

    const priorities = await prioRepo.listFeaturePriorities(PROD);
    expect(priorities).toHaveLength(2);
    expect(priorities[0]?.activeRevision.authority).toBe('ai-advisory');

    const edges = await prioRepo.listDependencyEdges(PROD);
    expect(edges).toHaveLength(1);
    expect(edges[0]?.edgeType).toBe('hard-prerequisite');

    const proposals = await reqRepo.listClarificationProposals(SCOPE);
    expect(proposals).toHaveLength(1);
    expect(proposals[0]?.scope.kind).toBe('product');

    // Second run with identical inputs short-circuits without creating a new run
    await runAllStages(pipeline, 'job-2');
    expect(await prioRepo.listProposalRuns(PROD)).toHaveLength(1);
  });

  it('quarantines cycles and strips fabricated financial/schedule claims', async () => {
    const dir = await makeTempDir();
    const { reqRepo, featRepo, alignRepo, prioRepo } = await seedProductAndFeatures(dir, {
      markerText: '@fixture-cycle @fixture-financial'
    });
    const pipeline = new FeaturePrioritizationStagePipeline(
      reqRepo,
      featRepo,
      alignRepo,
      prioRepo,
      new DeterministicFallbackGateway()
    );

    await runAllStages(pipeline, 'job-cycle-fin');

    // Cyclic edges are quarantined (not persisted)
    const edges = await prioRepo.listDependencyEdges(PROD);
    expect(edges).toHaveLength(0);

    // Conflicts recorded for both cycle and unsupported financial assumption
    const conflicts = await prioRepo.listPriorityConflicts(PROD);
    const kinds = conflicts.map((c) => c.conflictKind);
    expect(kinds).toContain('cycle-detected');
    expect(kinds).toContain('unsupported-financial-assumption');

    // Fabricated ARR/ROI text never enters persisted rationale
    const p1 = await prioRepo.getFeaturePriorityByFeatureId(PROD, createFeatureId('feat-1'));
    expect(p1?.activeRevision.rationale).not.toContain('$1.5M ARR');
    expect(p1?.activeRevision.confidence).toBe('low');
  });

  it('attaches pendingRevisionId without overwriting founder-approved priority on re-run', async () => {
    const dir = await makeTempDir();
    const { reqRepo, featRepo, alignRepo, prioRepo } = await seedProductAndFeatures(dir);
    const pipeline = new FeaturePrioritizationStagePipeline(
      reqRepo,
      featRepo,
      alignRepo,
      prioRepo,
      new DeterministicFallbackGateway()
    );

    await runAllStages(pipeline, 'job-initial');
    const p1 = (await prioRepo.getFeaturePriorityByFeatureId(PROD, createFeatureId('feat-1')))!;
    const founderRev = createFeaturePriorityRevision({
      ...p1.activeRevision,
      id: 'fpriorev-founder-1',
      revisionNumber: 2,
      supersedesRevisionId: p1.activeRevision.id,
      revisionOrigin: 'founder-set',
      authority: 'founder-approved',
      priorityTier: 'must-have',
      proposedRank: 1,
      rationale: 'Founder locked rank 1',
      contentDigest: sha256('founder-locked'),
      createdBy: FOUNDER,
      createdByActorType: 'human',
      createdAt: NOW
    });
    const approved = applyFounderPriorityRevision(p1.record, founderRev, 'Founder');
    await prioRepo.updateFeaturePriorityWithRevision({
      record: approved,
      newRevision: founderRev,
      expectedVersion: p1.record.version
    });

    await runAllStages(pipeline, 'job-rerun', true);
    const reloaded = (await prioRepo.getFeaturePriorityByFeatureId(
      PROD,
      createFeatureId('feat-1')
    ))!;
    expect(reloaded.record.authority).toBe('founder-approved');
    expect(reloaded.record.activeRevisionId).toBe('fpriorev-founder-1');
    expect(reloaded.record.pendingRevisionId).toBeDefined();
  });

  it('marks run failed when AI gateway returns malformed JSON', async () => {
    const dir = await makeTempDir();
    const { reqRepo, featRepo, alignRepo, prioRepo } = await seedProductAndFeatures(dir);
    const badGateway: IGenerationGateway = {
      generate: async () => ({ text: 'not valid json {{{' })
    };
    const pipeline = new FeaturePrioritizationStagePipeline(
      reqRepo,
      featRepo,
      alignRepo,
      prioRepo,
      badGateway
    );

    await expect(runAllStages(pipeline, 'job-bad')).rejects.toThrow(
      MalformedPrioritizationOutputError
    );
    const runs = await prioRepo.listProposalRuns(PROD);
    expect(runs[0]?.status).toBe('failed');
  });
});
