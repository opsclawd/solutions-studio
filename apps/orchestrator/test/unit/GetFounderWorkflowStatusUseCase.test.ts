import { describe, expect, it, vi } from 'vitest';
import {
  CrossScopeOwnershipError,
  EpicCompilationCandidateNotFoundError,
  createActorId,
  createBackgroundJob,
  createEpicCompilationCandidate,
  createEpicCompilationInputManifest,
  createInitiative,
  createInitiativeScope,
  createInstant,
  createProduct,
  createRegisteredRepository
} from './workflowStatusTestHelpers.js';
import {
  GetFounderWorkflowStatusUseCase,
  type GetFounderWorkflowStatusDeps
} from '../../src/application/use-cases/product/GetFounderWorkflowStatusUseCase.js';
import {
  UnknownInitiativeError,
  UnknownProductError
} from '../../src/application/use-cases/product/ProductErrors.js';
import { DiscoverySessionNotFoundError } from '../../src/application/ports/persistence/IBackgroundJobRepository.js';

const NOW = createInstant('2026-12-24T00:00:00.000Z');

function makeBaseDeps(
  overrides: Partial<GetFounderWorkflowStatusDeps> = {}
): GetFounderWorkflowStatusDeps {
  const product = createProduct({
    id: 'prod-1',
    name: 'Product 1',
    slug: 'product-1',
    createdBy: 'founder-1',
    createdAt: NOW
  });
  const initiative = createInitiative({
    id: 'init-1',
    productId: 'prod-1',
    name: 'Initiative 1',
    slug: 'init-1',
    createdBy: 'founder-1',
    createdAt: NOW
  });

  return {
    requirementsRepo: {
      getProduct: vi.fn().mockResolvedValue(product),
      getInitiative: vi.fn().mockResolvedValue(initiative),
      listSourcesInProduct: vi.fn().mockResolvedValue([]),
      listRegisteredRepositories: vi.fn().mockResolvedValue([]),
      getLatestRepositoryContextSnapshot: vi.fn().mockResolvedValue(undefined),
      listDesignArtifacts: vi.fn().mockResolvedValue([]),
      listCandidateFindings: vi.fn().mockResolvedValue([]),
      listClarificationProposals: vi.fn().mockResolvedValue([]),
      listRequirementsBaselines: vi.fn().mockResolvedValue([])
    } as unknown as GetFounderWorkflowStatusDeps['requirementsRepo'],
    architecturePolicyRepo: {
      findActivePolicyForProduct: vi.fn().mockResolvedValue(undefined),
      listPoliciesForProduct: vi.fn().mockResolvedValue([]),
      listRevisionsForPolicy: vi.fn().mockResolvedValue([]),
      listExceptionsForProduct: vi.fn().mockResolvedValue([])
    } as unknown as GetFounderWorkflowStatusDeps['architecturePolicyRepo'],
    roadmapRepo: {
      getProductRoadmap: vi.fn().mockResolvedValue(undefined),
      getLatestInitiativeSelection: vi.fn().mockResolvedValue(undefined)
    } as unknown as GetFounderWorkflowStatusDeps['roadmapRepo'],
    backgroundJobRepo: {
      getDiscoverySession: vi.fn().mockResolvedValue(undefined),
      listDiscoverySessions: vi.fn().mockResolvedValue([]),
      listJobs: vi.fn().mockResolvedValue([])
    } as unknown as GetFounderWorkflowStatusDeps['backgroundJobRepo'],
    epicCompilationRepo: {
      getCandidate: vi.fn().mockResolvedValue(undefined),
      getCandidateByJobId: vi.fn().mockResolvedValue(undefined),
      listCandidates: vi.fn().mockResolvedValue([]),
      getLatestGreenfieldSeedEvidence: vi.fn().mockResolvedValue(undefined),
      listExternalDesignAssetLocators: vi.fn().mockResolvedValue([]),
      listVisualInspectionRecords: vi.fn().mockResolvedValue([]),
      listEpicExportRuns: vi.fn().mockResolvedValue([]),
      listSdlcBatchManifests: vi.fn().mockResolvedValue([])
    } as unknown as GetFounderWorkflowStatusDeps['epicCompilationRepo'],
    ...overrides
  };
}

describe('GetFounderWorkflowStatusUseCase', () => {
  it('throws UnknownProductError when product does not exist', async () => {
    const deps = makeBaseDeps();
    vi.mocked(deps.requirementsRepo.getProduct).mockResolvedValue(undefined);
    const useCase = new GetFounderWorkflowStatusUseCase(deps);

    await expect(useCase.execute({ productId: 'prod-missing' })).rejects.toThrow(
      UnknownProductError
    );
  });

  it('throws UnknownInitiativeError when initiative does not exist', async () => {
    const deps = makeBaseDeps();
    vi.mocked(deps.requirementsRepo.getInitiative).mockResolvedValue(undefined);
    const useCase = new GetFounderWorkflowStatusUseCase(deps);

    await expect(
      useCase.execute({ productId: 'prod-1', initiativeId: 'init-missing' })
    ).rejects.toThrow(UnknownInitiativeError);
  });

  it('fails closed on cross-initiative candidateId and sessionId', async () => {
    const deps = makeBaseDeps();
    const otherCandidate = createEpicCompilationCandidate({
      id: 'cand-other',
      productId: 'prod-1',
      initiativeId: 'init-other',
      candidateVersion: 1,
      jobId: 'job-other',
      inputManifest: createEpicCompilationInputManifest({
        productId: 'prod-1',
        initiativeId: 'init-other',
        originKind: 'direct-epic',
        target: {
          mode: 'greenfield-planning-only',
          targetStatus: 'prospective-unseeded',
          prospectiveRepositorySlug: 'acme-svc'
        },
        designBranch: { mode: 'no-design', required: false }
      }),
      readiness: {
        status: 'planning-only',
        isExecutionReady: false,
        isPlanningOnly: true,
        isPlanningDownloadable: true,
        canApproveForExecution: false,
        blockers: [],
        evaluatedAt: NOW
      },
      createdBy: createActorId('founder-1'),
      createdAt: NOW
    });
    vi.mocked(deps.epicCompilationRepo!.getCandidate).mockResolvedValue(otherCandidate);

    const useCase = new GetFounderWorkflowStatusUseCase(deps);
    await expect(
      useCase.execute({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: 'cand-other'
      })
    ).rejects.toThrow(CrossScopeOwnershipError);

    vi.mocked(deps.epicCompilationRepo!.getCandidate).mockResolvedValue(undefined);
    await expect(
      useCase.execute({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: 'cand-missing'
      })
    ).rejects.toThrow(EpicCompilationCandidateNotFoundError);

    await expect(
      useCase.execute({
        productId: 'prod-1',
        initiativeId: 'init-1',
        sessionId: 'sess-missing'
      })
    ).rejects.toThrow(DiscoverySessionNotFoundError);
  });

  it('classifies unknown-target when registered repository has no snapshot', async () => {
    const repo = createRegisteredRepository({
      id: 'repo-1',
      productId: 'prod-1',
      provider: 'github',
      repositorySlug: 'acme/app',
      registeredBy: 'founder-1',
      registeredAt: NOW
    });
    const initWithRepo = createInitiative({
      id: 'init-1',
      productId: 'prod-1',
      name: 'Initiative 1',
      slug: 'init-1',
      selectedRepositoryId: 'repo-1',
      createdBy: 'founder-1',
      createdAt: NOW
    });
    const deps = makeBaseDeps();
    vi.mocked(deps.requirementsRepo.getInitiative).mockResolvedValue(initWithRepo);
    vi.mocked(deps.requirementsRepo.listRegisteredRepositories).mockResolvedValue([repo]);
    vi.mocked(deps.requirementsRepo.getLatestRepositoryContextSnapshot).mockResolvedValue(
      undefined
    );

    const useCase = new GetFounderWorkflowStatusUseCase(deps);
    const result = await useCase.execute({ productId: 'prod-1', initiativeId: 'init-1' });

    expect(result.targetEvidence.classification).toBe('unknown-target');
    expect(result.blockers.some((b) => b.code === 'UNKNOWN_TARGET_SNAPSHOT')).toBe(true);
  });

  it('classifies kind-aware job recovery modes accurately', async () => {
    const deps = makeBaseDeps();
    const candidate = createEpicCompilationCandidate({
      id: 'cand-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateVersion: 1,
      jobId: 'job-epic-failed',
      inputManifest: createEpicCompilationInputManifest({
        productId: 'prod-1',
        initiativeId: 'init-1',
        originKind: 'direct-epic',
        target: {
          mode: 'greenfield-planning-only',
          targetStatus: 'prospective-unseeded',
          prospectiveRepositorySlug: 'acme-svc'
        },
        designBranch: { mode: 'no-design', required: false }
      }),
      readiness: {
        status: 'planning-only',
        isExecutionReady: false,
        isPlanningOnly: true,
        isPlanningDownloadable: true,
        canApproveForExecution: false,
        blockers: [],
        evaluatedAt: NOW
      },
      createdBy: createActorId('founder-1'),
      createdAt: NOW
    });

    const failedEpicJob = createBackgroundJob({
      id: 'job-epic-failed',
      kind: 'epic-compilation',
      status: 'failed',
      scope: createInitiativeScope('prod-1', 'init-1'),
      totalStages: 7,
      now: NOW
    });
    const cancelledDiscoveryJob = createBackgroundJob({
      id: 'job-disc-cancelled',
      kind: 'discovery',
      status: 'cancelled',
      scope: createInitiativeScope('prod-1', 'init-1'),
      totalStages: 4,
      now: NOW
    });

    vi.mocked(deps.epicCompilationRepo!.listCandidates).mockResolvedValue([candidate]);
    vi.mocked(deps.backgroundJobRepo!.listJobs).mockResolvedValue([
      failedEpicJob,
      cancelledDiscoveryJob
    ]);

    const useCase = new GetFounderWorkflowStatusUseCase(deps);
    const result = await useCase.execute({ productId: 'prod-1', initiativeId: 'init-1' });

    const epicSummary = result.activeJobs.find((j) => j.jobId === 'job-epic-failed');
    const discSummary = result.activeJobs.find((j) => j.jobId === 'job-disc-cancelled');

    expect(epicSummary?.recoveryMode).toBe('epic-retry');
    expect(epicSummary?.canRetry).toBe(true);
    expect(epicSummary?.candidateId).toBe('cand-1');

    expect(discSummary?.recoveryMode).toBe('start-new-run');
    expect(discSummary?.canCancel).toBe(false);
    expect(discSummary?.canRetry).toBe(false);
    expect(discSummary?.canResume).toBe(false);
  });

  it('marks policy as stale when activeApprovedRevisionId is dangling instead of falling back', async () => {
    const deps = makeBaseDeps();
    vi.mocked(deps.architecturePolicyRepo!.findActivePolicyForProduct).mockResolvedValue({
      id: 'pol-1',
      productId: 'prod-1',
      name: 'Main Policy',
      activeApprovedRevisionId: 'rev-missing',
      createdBy: createActorId('founder-1'),
      createdAt: NOW,
      updatedAt: NOW
    } as never);
    vi.mocked(deps.architecturePolicyRepo!.listRevisionsForPolicy).mockResolvedValue([
      {
        id: 'rev-other-approved',
        policyId: 'pol-1',
        productId: 'prod-1',
        revisionNumber: 1,
        status: 'APPROVED',
        profileKind: 'lightweight-layered',
        policyDigest: 'b'.repeat(64)
      } as never
    ]);

    const useCase = new GetFounderWorkflowStatusUseCase(deps);
    const result = await useCase.execute({ productId: 'prod-1' });

    expect(result.policy.status).toBe('stale');
    expect(result.staleSignals.some((s) => s.code === 'STALE_ARCHITECTURE_POLICY')).toBe(true);
  });
});
