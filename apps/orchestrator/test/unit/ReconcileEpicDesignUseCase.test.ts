import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  createAuthenticatedActor,
  createEpicCompilationCandidate,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createInitiativeScope,
  now,
  type CandidateFinding,
  type DesignArtifactRevision,
  type EpicVisualIntentContractRevision
} from '@solutions-studio/domain';
import { ReconcileEpicDesignUseCase } from '../../src/application/use-cases/epic-compilation/ReconcileEpicDesignUseCase.js';
import type { IEpicCompilationRepository } from '../../src/application/ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../src/application/ports/persistence/IRequirementsRepository.js';
import { AntigravityCliAdapter } from '../../src/infrastructure/generation/AntigravityCliAdapter.js';
import { FixtureVisualInspectionGateway } from '../../src/infrastructure/generation/FixtureVisualInspectionGateway.js';

describe('ReconcileEpicDesignUseCase (#161)', () => {
  const scope = createInitiativeScope('prod-1', 'init-1');
  const human = createAuthenticatedActor({
    id: 'founder-1',
    name: 'Founder',
    actorType: 'human',
    capabilities: ['product:manage']
  });
  const shaA = 'a'.repeat(64);
  const shaB = 'b'.repeat(64);
  const pngBytes = Buffer.from('png-bytes');
  const pngHash = createHash('sha256').update(pngBytes).digest('hex');

  function makeCandidate(mode: 'no-design' | 'design-first') {
    const manifest = createEpicCompilationInputManifest({
      productId: 'prod-1',
      initiativeId: 'init-1',
      originKind: 'direct-epic',
      target: createEpicCompilationTarget({
        mode: 'greenfield-planning-only',
        targetStatus: 'prospective-unseeded',
        prospectiveRepositorySlug: 'my-org-app'
      }),
      approvedBaselineId: 'base-1' as never,
      approvedBaselineDigest: shaA,
      designBranch: {
        mode,
        required: mode !== 'no-design',
        ...(mode === 'design-first'
          ? {
              initiativeDesignPackageRevisionId: 'desrev-1' as never,
              initiativeDesignPackageDigest: shaB
            }
          : {})
      }
    });
    return createEpicCompilationCandidate({
      id: 'cand-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateVersion: 1,
      jobId: 'job-1',
      readiness: {
        status: 'planning-only',
        isExecutionReady: false,
        isPlanningOnly: true,
        isPlanningDownloadable: true,
        canApproveForExecution: false,
        blockers: [],
        evaluatedAt: now()
      },
      inputManifest: manifest,
      createdBy: 'founder-1',
      createdAt: now()
    });
  }

  it('produces skipped-no-design contract in no-design mode', async () => {
    const candidate = makeCandidate('no-design');
    let savedContract: EpicVisualIntentContractRevision | undefined;

    const epicRepo = {
      getCandidate: vi.fn().mockResolvedValue(candidate),
      getLatestBehavioralSpecRevision: vi.fn().mockResolvedValue(undefined),
      getLatestArchitectureFoundationRevision: vi.fn().mockResolvedValue(undefined),
      getLatestSharedSolutionDesignRevision: vi.fn().mockResolvedValue(undefined),
      getLatestDesignBriefRevision: vi.fn().mockResolvedValue(undefined),
      listCandidateConfirmedDesignObservations: vi.fn().mockResolvedValue([]),
      listVisualIntentContractRevisions: vi.fn().mockResolvedValue([]),
      createVisualIntentContractRevision: vi.fn().mockImplementation(async (c) => {
        savedContract = c;
        return c;
      })
    } as unknown as IEpicCompilationRepository;

    const reqRepo = {
      getRequirementsBaseline: vi.fn().mockResolvedValue({
        id: 'base-1',
        requirementRevisions: [],
        policyConstraintRevisions: [],
        createdAt: now(),
        createdBy: 'founder-1'
      }),
      listRequirementsBaselines: vi.fn().mockResolvedValue([]),
      listCandidateFindings: vi.fn().mockResolvedValue([]),
      listClarificationProposals: vi.fn().mockResolvedValue([])
    } as unknown as IRequirementsRepository;

    const uc = new ReconcileEpicDesignUseCase(epicRepo, reqRepo, new AntigravityCliAdapter());
    const result = await uc.execute({
      productId: 'prod-1' as never,
      candidateId: 'cand-1' as never,
      actor: human
    });

    expect(savedContract?.applicability).toBe('skipped-no-design');
    expect(result.contractRevision.status).toBe('READY_FOR_APPROVAL');
  });

  it('blocks design with destructive control and missing states, and deduplicates findings on retry', async () => {
    const candidate = makeCandidate('design-first');
    const savedFindings: CandidateFinding[] = [];
    const designRev: DesignArtifactRevision = {
      id: 'desrev-1' as never,
      designArtifactId: 'desart-1' as never,
      scope,
      revision: 1,
      assets: [
        {
          assetId: 'asset-1',
          relativePath: 'screens/settings.png',
          assetRole: 'screenshot',
          mimeType: 'image/png',
          byteCount: pngBytes.byteLength,
          contentHash: pngHash,
          objectKey: 'design/prod-1/settings.png'
        }
      ],
      screens: [
        {
          screenId: 'settings',
          label: 'Settings',
          route: '/settings',
          state: 'success',
          interactionNotes: 'Delete account button purges user workspace',
          assetPaths: ['screens/settings.png']
        }
      ],
      manifestDigest: shaB,
      visualIntentStatus: 'PROPOSED_REFERENCE',
      authorityClassification: 'proposed-visual-reference',
      createdAt: now(),
      createdBy: 'founder-1' as never
    } as unknown as DesignArtifactRevision;

    const epicRepo = {
      getCandidate: vi.fn().mockResolvedValue(candidate),
      getLatestBehavioralSpecRevision: vi.fn().mockResolvedValue(undefined),
      getLatestArchitectureFoundationRevision: vi.fn().mockResolvedValue(undefined),
      getLatestSharedSolutionDesignRevision: vi.fn().mockResolvedValue(undefined),
      getLatestDesignBriefRevision: vi.fn().mockResolvedValue(undefined),
      listCandidateConfirmedDesignObservations: vi.fn().mockResolvedValue([]),
      listVisualIntentContractRevisions: vi.fn().mockResolvedValue([]),
      recordVisualInspection: vi.fn().mockImplementation(async (r) => r),
      createVisualIntentContractRevision: vi.fn().mockImplementation(async (c) => c)
    } as unknown as IEpicCompilationRepository;

    const reqRepo = {
      getRequirementsBaseline: vi.fn().mockResolvedValue({
        id: 'base-1',
        requirementRevisions: [],
        policyConstraintRevisions: [],
        createdAt: now(),
        createdBy: 'founder-1'
      }),
      listRequirementsBaselines: vi.fn().mockResolvedValue([]),
      listCandidateFindings: vi.fn().mockImplementation(async () => savedFindings),
      saveCandidateFinding: vi.fn().mockImplementation(async (f) => {
        savedFindings.push(f);
      }),
      listClarificationProposals: vi.fn().mockResolvedValue([]),
      listDesignArtifacts: vi.fn().mockResolvedValue([]),
      getDesignArtifact: vi.fn().mockResolvedValue({ id: 'desart-1', lifecycleState: 'ACTIVE' }),
      getDesignArtifactRevision: vi.fn().mockResolvedValue(designRev),
      findScopedBinaryObjectByKey: vi.fn().mockResolvedValue({ id: 'bin-1' }),
      getScopedBinaryObjectContent: vi.fn().mockResolvedValue({
        record: { id: 'bin-1' },
        content: pngBytes
      })
    } as unknown as IRequirementsRepository;

    const uc = new ReconcileEpicDesignUseCase(
      epicRepo,
      reqRepo,
      new FixtureVisualInspectionGateway()
    );

    const first = await uc.execute({
      productId: 'prod-1' as never,
      candidateId: 'cand-1' as never,
      actor: human,
      visualTransmissionConsent: {
        consentedAssetHashes: [pngHash],
        providerName: 'fixture-visual-gateway',
        disclosureSummary: 'Fixture consent'
      }
    });

    expect(first.contractRevision.status).toBe('PENDING_DECISIONS');
    expect(first.newFindingsCount).toBe(2); // missing-states + destructive-action
    expect(first.visualInspectionRecord?.providerMode).toBe('fixture');

    const second = await uc.execute({
      productId: 'prod-1' as never,
      candidateId: 'cand-1' as never,
      actor: human,
      forceReconcile: true
    });
    expect(second.newFindingsCount).toBe(0);
    expect(savedFindings).toHaveLength(2);
  });

  it('reuses APPROVED non-stale contract idempotently, flags unsafe/missing assetPaths, and emits DesignProposalReference', async () => {
    const candidate = makeCandidate('design-first');
    const savedFindings: CandidateFinding[] = [];
    const savedProposals: unknown[] = [];
    const designRev: DesignArtifactRevision = {
      id: 'desrev-1' as never,
      designArtifactId: 'desart-1' as never,
      scope,
      revision: 1,
      assets: [
        {
          assetId: 'asset-html',
          relativePath: 'ref/page.html',
          assetRole: 'reference-html',
          mimeType: 'text/html',
          byteCount: 32,
          contentHash: shaA,
          objectKey: 'design/prod-1/page.html'
        }
      ],
      screens: [
        {
          screenId: 'dashboard',
          label: 'Dashboard',
          route: '/dashboard',
          state: 'loading empty error success',
          assetPaths: ['screens/missing.png']
        }
      ],
      manifestDigest: shaB,
      visualIntentStatus: 'PROPOSED_REFERENCE',
      authorityClassification: 'proposed-visual-reference',
      createdAt: now(),
      createdBy: 'founder-1' as never
    } as unknown as DesignArtifactRevision;

    let existingRevisions: EpicVisualIntentContractRevision[] = [];

    const epicRepo = {
      getCandidate: vi.fn().mockResolvedValue(candidate),
      getLatestBehavioralSpecRevision: vi.fn().mockResolvedValue(undefined),
      getLatestArchitectureFoundationRevision: vi.fn().mockResolvedValue(undefined),
      getLatestSharedSolutionDesignRevision: vi.fn().mockResolvedValue(undefined),
      getLatestDesignBriefRevision: vi.fn().mockResolvedValue(undefined),
      listCandidateConfirmedDesignObservations: vi.fn().mockResolvedValue([]),
      listVisualIntentContractRevisions: vi.fn().mockImplementation(async () => existingRevisions),
      createVisualIntentContractRevision: vi.fn().mockImplementation(async (c) => {
        existingRevisions = [c, ...existingRevisions];
        return c;
      })
    } as unknown as IEpicCompilationRepository;

    const reqRepo = {
      getRequirementsBaseline: vi.fn().mockResolvedValue({
        id: 'base-1',
        requirementRevisions: ['reqrev-1'],
        policyConstraintRevisions: [],
        createdAt: now(),
        createdBy: 'founder-1'
      }),
      getRequirementRevision: vi.fn().mockResolvedValue({
        id: 'reqrev-1',
        statement: 'Dashboard shows summary',
        evidence: [{ sourceRevisionId: 'srcrev-1', locator: 'sec#1' }]
      }),
      listRequirementsBaselines: vi.fn().mockResolvedValue([]),
      listCandidateFindings: vi.fn().mockImplementation(async () => savedFindings),
      saveCandidateFinding: vi.fn().mockImplementation(async (f) => {
        savedFindings.push(f);
      }),
      listClarificationProposals: vi.fn().mockImplementation(async () => savedProposals),
      saveClarificationProposal: vi.fn().mockImplementation(async (p) => {
        savedProposals.push(p);
      }),
      listDesignArtifacts: vi.fn().mockResolvedValue([]),
      getDesignArtifact: vi.fn().mockResolvedValue({ id: 'desart-1', lifecycleState: 'ACTIVE' }),
      getDesignArtifactRevision: vi.fn().mockResolvedValue(designRev),
      findScopedBinaryObjectByKey: vi.fn().mockResolvedValue({ id: 'bin-html' }),
      getScopedBinaryObjectContent: vi.fn().mockResolvedValue({
        record: { id: 'bin-html' },
        content: Buffer.from('<script>alert(1)</script>')
      })
    } as unknown as IRequirementsRepository;

    const uc = new ReconcileEpicDesignUseCase(epicRepo, reqRepo, new AntigravityCliAdapter());
    const first = await uc.execute({
      productId: 'prod-1' as never,
      candidateId: 'cand-1' as never,
      actor: human
    });

    expect(first.contractRevision.status).toBe('PENDING_DECISIONS');
    expect(first.newFindingsCount).toBeGreaterThanOrEqual(2);
    expect(first.newProposalsCount).toBeGreaterThanOrEqual(2);
    expect(
      (savedProposals[0] as { designReferences?: Array<{ screenId?: string }> }).designReferences
        ?.length
    ).toBeGreaterThan(0);

    // Mark existing contract as APPROVED and verify idempotent reuse
    existingRevisions = [{ ...first.contractRevision, status: 'APPROVED' }];
    const reused = await uc.execute({
      productId: 'prod-1' as never,
      candidateId: 'cand-1' as never,
      actor: human
    });
    expect(reused.reusedExisting).toBe(true);
    expect(reused.contractRevision.status).toBe('APPROVED');
  });
});
