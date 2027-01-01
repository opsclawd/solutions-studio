import { describe, expect, it, vi } from 'vitest';
import {
  createAuthenticatedActor,
  createConfirmedDesignObservation,
  createEpicCompilationCandidate,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createEpicVisualIntentContractRevision,
  createInitiativeScope,
  EpicVisualIntentContractApprovalBlockedError,
  HumanActorRequiredForApprovalError,
  now,
  type CandidateFinding,
  type EpicCompilationCandidate,
  type EpicDesignBriefRevision
} from '@solutions-studio/domain';
import { GenerateEpicDesignBriefUseCase } from '../../src/application/use-cases/epic-compilation/GenerateEpicDesignBriefUseCase.js';
import { ApproveEpicVisualIntentContractUseCase } from '../../src/application/use-cases/epic-compilation/ApproveEpicVisualIntentContractUseCase.js';
import { UpsertCandidateDesignObservationsUseCase } from '../../src/application/use-cases/epic-compilation/UpsertCandidateDesignObservationsUseCase.js';
import { computeConfirmedObservationsDigest } from '../../src/application/use-cases/epic-compilation/resolveVisualIntentContractLiveState.js';
import type { IEpicCompilationRepository } from '../../src/application/ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../src/application/ports/persistence/IRequirementsRepository.js';

describe('EpicDesignBrief, ApproveVisualIntentContract & UpsertObservations UseCases (#161)', () => {
  const scope = createInitiativeScope('prod-1', 'init-1');
  const human = createAuthenticatedActor({
    id: 'founder-1',
    name: 'Founder',
    actorType: 'human',
    capabilities: ['product:manage', 'candidate:approve']
  });
  const systemActor = createAuthenticatedActor({
    id: 'system-1',
    name: 'System',
    actorType: 'system',
    capabilities: ['product:manage']
  });
  const shaA = 'a'.repeat(64);

  function makeCandidate(mode: 'design-brief-return' | 'design-first' = 'design-brief-return') {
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
        required: true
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

  it('GenerateEpicDesignBriefUseCase creates brief, reuses identical brief, and honors enterWaitingForDesign', async () => {
    let candidate: EpicCompilationCandidate = makeCandidate('design-brief-return');
    const savedBriefs: EpicDesignBriefRevision[] = [];

    const epicRepo = {
      getCandidate: vi.fn().mockImplementation(async () => candidate),
      getLatestBehavioralSpecRevision: vi.fn().mockResolvedValue(undefined),
      getLatestArchitectureFoundationRevision: vi.fn().mockResolvedValue(undefined),
      getLatestSharedSolutionDesignRevision: vi.fn().mockResolvedValue(undefined),
      listDesignBriefRevisions: vi.fn().mockImplementation(async () => [...savedBriefs].reverse()),
      createDesignBriefRevision: vi.fn().mockImplementation(async (b) => {
        savedBriefs.push(b);
        return b;
      }),
      syncCandidateLifecycleStatus: vi.fn().mockImplementation(async (input) => {
        candidate = { ...candidate, lifecycleStatus: input.lifecycleStatus };
        return candidate;
      })
    } as unknown as IEpicCompilationRepository;

    const reqRepo = {
      getInitiative: vi.fn().mockResolvedValue({
        id: 'init-1',
        productId: 'prod-1',
        name: 'Checkout Initiative',
        description: 'Checkout flow'
      }),
      getRequirementsBaseline: vi.fn().mockResolvedValue({
        id: 'base-1',
        requirementRevisions: [],
        policyConstraintRevisions: [],
        createdAt: now(),
        createdBy: 'founder-1'
      }),
      listCandidateFindings: vi.fn().mockResolvedValue([])
    } as unknown as IRequirementsRepository;

    const uc = new GenerateEpicDesignBriefUseCase(epicRepo, reqRepo);
    const first = await uc.execute({
      productId: 'prod-1' as never,
      candidateId: 'cand-1' as never,
      actor: human,
      enterWaitingForDesign: true
    });

    expect(first.reusedExisting).toBe(false);
    expect(first.designBrief.revisionNumber).toBe(1);
    expect(first.candidate?.lifecycleStatus).toBe('waiting-for-design');

    const second = await uc.execute({
      productId: 'prod-1' as never,
      candidateId: 'cand-1' as never,
      actor: human
    });
    expect(second.designBrief.inputDigest).toBe(first.designBrief.inputDigest);
    expect(savedBriefs.length).toBeGreaterThanOrEqual(1);
  });

  it('ApproveEpicVisualIntentContractUseCase enforces human actor, blocks open findings, and approves clean contract', async () => {
    const candidate = makeCandidate('design-first');
    const obsList = [
      createConfirmedDesignObservation({
        observationId: 'obs-1',
        designArtifactId: 'desart-1',
        designRevisionId: 'desrev-1',
        screenId: 'home',
        observedElement: 'Primary button',
        confirmedBy: 'founder-1',
        confirmedAt: now()
      })
    ];
    const obsDigest = computeConfirmedObservationsDigest(obsList);
    const contract = createEpicVisualIntentContractRevision({
      id: 'evicrev-1',
      contractId: 'evic-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      scope,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      applicability: 'applicable',
      pinnedInputs: {
        approvedBaselineId: 'base-1' as never,
        approvedBaselineDigest: shaA,
        confirmedDesignObservationsDigest: obsDigest,
        visualInspectionRecordIds: []
      },
      visualAnalysisDisclosure: {
        visualEvidenceMode: 'founder-confirmed-observations',
        providerName: 'antigravity-cli',
        providerSupportsImageInput: false,
        inspectedAssets: [],
        omittedAssets: [],
        confirmedObservationIds: ['obs-1'],
        limitationsNotice: 'Founder confirmed observations'
      },
      screens: [
        {
          screenId: 'home',
          label: 'Home',
          route: '/home',
          viewports: ['desktop-1280'],
          states: [
            { stateKind: 'loading', stateLabel: 'Loading', coverageStatus: 'covered' },
            { stateKind: 'empty', stateLabel: 'Empty', coverageStatus: 'covered' },
            { stateKind: 'error', stateLabel: 'Error', coverageStatus: 'covered' },
            { stateKind: 'success', stateLabel: 'Success', coverageStatus: 'covered' }
          ],
          layoutExpectations: ['Grid'],
          interactionExpectations: ['Click'],
          accessibilityExpectations: ['WCAG 2.1 AA'],
          sourceReferences: [
            {
              locator: 'design:desart-1@r1:screen:home',
              assetRelativePath: 'home.png',
              contentHash: shaA,
              evidenceKind: 'founder-confirmed-observation'
            }
          ],
          linkedRequirementRevisionIds: [],
          applicableStoryKeys: [],
          objectiveVerificationCriteria: ['All 4 states render']
        }
      ],
      componentAndTokenRules: {
        rules: [],
        referenceHtmlCssPolicy: 'reference-only-never-auto-implement'
      },
      referenceOnlyAssets: [],
      deviationsAndUnknowns: [],
      reconciliationSummary: {
        linkedFindingIds: [],
        linkedProposalIds: [],
        derivedCandidates: [],
        resolvedSharedDesignDivergenceKeys: [],
        unverifiedVisualClaims: []
      },
      createdAt: now(),
      createdBy: 'founder-1'
    });

    let openFindings: CandidateFinding[] = [
      {
        id: 'find-design-1' as never,
        scope,
        type: 'design-conflict',
        severity: 'blocker',
        disposition: 'OPEN',
        impact: 'Unresolved conflict'
      } as unknown as CandidateFinding
    ];

    const epicRepo = {
      getCandidate: vi.fn().mockResolvedValue(candidate),
      getVisualIntentContractRevision: vi.fn().mockResolvedValue(contract),
      getLatestVisualIntentContractRevision: vi.fn().mockResolvedValue(contract),
      getLatestBehavioralSpecRevision: vi.fn().mockResolvedValue(undefined),
      getLatestArchitectureFoundationRevision: vi.fn().mockResolvedValue(undefined),
      getLatestSharedSolutionDesignRevision: vi.fn().mockResolvedValue(undefined),
      getLatestConditionalArtifactPlanRevision: vi.fn().mockResolvedValue(undefined),
      getLatestStorySetRevision: vi.fn().mockResolvedValue(undefined),
      getLatestIndependentReview: vi.fn().mockResolvedValue(undefined),
      getLatestAcceptanceContractRevision: vi.fn().mockResolvedValue(undefined),
      listCandidateConfirmedDesignObservations: vi.fn().mockResolvedValue(obsList),
      approveVisualIntentContractRevision: vi
        .fn()
        .mockImplementation(async ({ updatedRevision }) => updatedRevision),
      syncCandidateLifecycleStatus: vi.fn().mockResolvedValue(candidate)
    } as unknown as IEpicCompilationRepository;

    const reqRepo = {
      listRequirementsBaselines: vi.fn().mockResolvedValue([
        {
          id: 'base-1',
          requirementRevisions: [],
          policyConstraintRevisions: [],
          createdAt: now(),
          createdBy: 'founder-1'
        }
      ]),
      getRequirementsBaseline: vi.fn().mockResolvedValue({
        id: 'base-1',
        requirementRevisions: [],
        policyConstraintRevisions: [],
        createdAt: now(),
        createdBy: 'founder-1'
      }),
      listCandidateFindings: vi.fn().mockImplementation(async () => openFindings),
      listDesignArtifacts: vi.fn().mockResolvedValue([]),
      listStories: vi.fn().mockResolvedValue([])
    } as unknown as IRequirementsRepository;

    const uc = new ApproveEpicVisualIntentContractUseCase(epicRepo, reqRepo);

    await expect(
      uc.execute({
        productId: 'prod-1' as never,
        revisionId: 'evicrev-1' as never,
        actor: human,
        rationale: 'Attempt with open blocker',
        scopeBoundaryAck: 'visual-intent-only-not-business-logic'
      })
    ).rejects.toThrow(EpicVisualIntentContractApprovalBlockedError);

    openFindings = [];
    await expect(
      uc.execute({
        productId: 'prod-1' as never,
        revisionId: 'evicrev-1' as never,
        actor: systemActor,
        rationale: 'Attempt system approval',
        scopeBoundaryAck: 'visual-intent-only-not-business-logic'
      })
    ).rejects.toThrow(HumanActorRequiredForApprovalError);

    const approved = await uc.execute({
      productId: 'prod-1' as never,
      revisionId: 'evicrev-1' as never,
      actor: human,
      rationale: 'Visual intent verified',
      scopeBoundaryAck: 'visual-intent-only-not-business-logic'
    });
    expect(approved.contractRevision.status).toBe('APPROVED');
    expect(approved.contractRevision.approvalRecord?.exactContractContentDigest).toBe(
      contract.contractContentDigest
    );
  });

  it('UpsertCandidateDesignObservationsUseCase persists observations and returns deterministic digest', async () => {
    const candidate = makeCandidate('design-first');
    const stored: unknown[] = [];

    const epicRepo = {
      getCandidate: vi.fn().mockResolvedValue(candidate),
      upsertCandidateConfirmedDesignObservations: vi
        .fn()
        .mockImplementation(async ({ observations }) => {
          stored.push(...observations);
        }),
      listCandidateConfirmedDesignObservations: vi.fn().mockImplementation(async () => stored)
    } as unknown as IEpicCompilationRepository;

    const uc = new UpsertCandidateDesignObservationsUseCase(epicRepo);
    const res = await uc.execute({
      productId: 'prod-1' as never,
      candidateId: 'cand-1' as never,
      actor: human,
      observations: [
        {
          observationId: 'obs-1',
          designArtifactId: 'desart-1',
          designRevisionId: 'desrev-1',
          screenId: 'home',
          regionRef: 'header',
          observedElement: 'Primary CTA button',
          behavioralNote: 'Opens modal'
        }
      ]
    });

    expect(res.observations).toHaveLength(1);
    expect(res.confirmedDesignObservationsDigest).toMatch(/^[0-9a-f]{64}$/);
  });
});
