import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ClarificationProposalDto,
  EpicCompilationCandidateDetailResponseDto,
  ProductDto,
  RoadmapEpicDto,
  RoadmapRevisionDto
} from '@solutions-studio/contracts';
import { createInstant } from '@solutions-studio/domain';

const mockGetProductRoadmap = vi.fn();
const mockListRoadmapSelections = vi.fn();
const mockStartRoadmapGeneration = vi.fn();
const mockApproveRoadmapRevision = vi.fn();
const mockSelectRoadmapEpicInitiative = vi.fn();
const mockGetProductBackgroundJob = vi.fn();
const mockListRepositories = vi.fn();
const mockListDesignArtifacts = vi.fn();
const mockGetDesignArtifact = vi.fn();
const mockListDiscoveryProposals = vi.fn();
const mockRecordFounderDecision = vi.fn();
const mockListEpicCompilationCandidates = vi.fn();
const mockGetEpicCompilationCandidateDetail = vi.fn();
const mockStartEpicCompilation = vi.fn();
const mockCompileEpicBehavioralSpec = vi.fn();
const mockApproveEpicBehavioralSpec = vi.fn();
const mockCompileEpicArchitectureFoundation = vi.fn();
const mockApproveEpicArchitectureFoundation = vi.fn();
const mockReconcileEpicDesign = vi.fn();
const mockApproveEpicVisualIntentContract = vi.fn();
const mockCompileEpicSharedSolutionDesign = vi.fn();
const mockApproveEpicSharedSolutionDesign = vi.fn();
const mockCompileEpicStorySet = vi.fn();
const mockTransitionSharedSolutionDesignDecision = vi.fn();
const mockResolveSharedSolutionDesignAssumption = vi.fn();
const mockResolveSharedSolutionDesignConflict = vi.fn();
const mockUpsertCandidateDesignObservations = vi.fn();

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => React.createElement('a', { href, ...rest }, children)
}));

vi.mock('../../src/features/roadmap/api/roadmapApi', () => ({
  getProductRoadmap: (...args: unknown[]) => mockGetProductRoadmap(...args),
  listRoadmapSelections: (...args: unknown[]) => mockListRoadmapSelections(...args),
  startRoadmapGeneration: (...args: unknown[]) => mockStartRoadmapGeneration(...args),
  approveRoadmapRevision: (...args: unknown[]) => mockApproveRoadmapRevision(...args),
  selectRoadmapEpicInitiative: (...args: unknown[]) => mockSelectRoadmapEpicInitiative(...args),
  getProductBackgroundJob: (...args: unknown[]) => mockGetProductBackgroundJob(...args)
}));

vi.mock('../../src/features/products/api/repositoriesApi', () => ({
  listRepositories: (...args: unknown[]) => mockListRepositories(...args)
}));

vi.mock('../../src/features/knowledge/api/designArtifactsApi', () => ({
  listDesignArtifacts: (...args: unknown[]) => mockListDesignArtifacts(...args),
  getDesignArtifact: (...args: unknown[]) => mockGetDesignArtifact(...args),
  fetchDesignAssetPreviewBlob: vi.fn().mockResolvedValue(new Blob(['img'], { type: 'image/png' }))
}));

vi.mock('../../src/features/discovery/api/discoveryApi', () => ({
  listDiscoveryProposals: (...args: unknown[]) => mockListDiscoveryProposals(...args),
  recordFounderDecision: (...args: unknown[]) => mockRecordFounderDecision(...args)
}));

vi.mock('../../src/features/epic/api/epicCompilationApi', () => ({
  listEpicCompilationCandidates: (...args: unknown[]) => mockListEpicCompilationCandidates(...args),
  getEpicCompilationCandidateDetail: (...args: unknown[]) =>
    mockGetEpicCompilationCandidateDetail(...args),
  startEpicCompilation: (...args: unknown[]) => mockStartEpicCompilation(...args),
  compileEpicBehavioralSpec: (...args: unknown[]) => mockCompileEpicBehavioralSpec(...args),
  approveEpicBehavioralSpec: (...args: unknown[]) => mockApproveEpicBehavioralSpec(...args),
  compileEpicArchitectureFoundation: (...args: unknown[]) =>
    mockCompileEpicArchitectureFoundation(...args),
  approveEpicArchitectureFoundation: (...args: unknown[]) =>
    mockApproveEpicArchitectureFoundation(...args),
  reconcileEpicDesign: (...args: unknown[]) => mockReconcileEpicDesign(...args),
  approveEpicVisualIntentContract: (...args: unknown[]) =>
    mockApproveEpicVisualIntentContract(...args),
  compileEpicSharedSolutionDesign: (...args: unknown[]) =>
    mockCompileEpicSharedSolutionDesign(...args),
  approveEpicSharedSolutionDesign: (...args: unknown[]) =>
    mockApproveEpicSharedSolutionDesign(...args),
  compileEpicConditionalArtifacts: vi.fn(),
  approveEpicConditionalArtifactPlan: vi.fn(),
  compileEpicStorySet: (...args: unknown[]) => mockCompileEpicStorySet(...args),
  refreshAndResumeEpicCompilation: vi.fn(),
  retryEpicCompilation: vi.fn(),
  transitionSharedSolutionDesignDecision: (...args: unknown[]) =>
    mockTransitionSharedSolutionDesignDecision(...args),
  resolveSharedSolutionDesignAssumption: (...args: unknown[]) =>
    mockResolveSharedSolutionDesignAssumption(...args),
  resolveSharedSolutionDesignConflict: (...args: unknown[]) =>
    mockResolveSharedSolutionDesignConflict(...args),
  upsertCandidateDesignObservations: (...args: unknown[]) =>
    mockUpsertCandidateDesignObservations(...args)
}));

import { GuidedStep3ScopeDesign } from '../../src/features/guided/components/GuidedStep3ScopeDesign';
import { ApiError } from '../../src/features/review/api/client';

class FakeElement {
  nodeType = 1;
  nodeName: string;
  tagName: string;
  textContent = '';
  style: Record<string, string> = {};
  attributes = new Map<string, string>();
  children: (FakeElement | { nodeType: number; textContent: string })[] = [];
  parentNode: FakeElement | null = null;
  listeners = new Map<string, ((event: unknown) => void)[]>();
  value = '';
  disabled = false;
  constructor(name = 'div') {
    this.nodeName = name.toUpperCase();
    this.tagName = name.toUpperCase();
  }
  setAttribute(k: string, v: string) {
    this.attributes.set(k, String(v));
    if (k === 'disabled') this.disabled = true;
  }
  getAttribute(k: string) {
    return this.attributes.get(k) ?? null;
  }
  removeAttribute(k: string) {
    this.attributes.delete(k);
    if (k === 'disabled') this.disabled = false;
  }
  appendChild(child: FakeElement | { nodeType: number; textContent: string }) {
    if (child instanceof FakeElement) child.parentNode = this;
    this.children.push(child);
  }
  insertBefore(
    child: FakeElement | { nodeType: number; textContent: string },
    ref: FakeElement | null
  ) {
    if (child instanceof FakeElement) child.parentNode = this;
    if (!ref) {
      this.children.push(child);
      return;
    }
    const idx = this.children.indexOf(ref);
    if (idx >= 0) this.children.splice(idx, 0, child);
    else this.children.push(child);
  }
  removeChild(child: FakeElement) {
    const idx = this.children.indexOf(child);
    if (idx >= 0) {
      child.parentNode = null;
      this.children.splice(idx, 1);
    }
  }
  addEventListener(type: string, fn: (event: unknown) => void) {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }
  removeEventListener(type: string, fn: (event: unknown) => void) {
    const list = this.listeners.get(type) ?? [];
    this.listeners.set(
      type,
      list.filter((f) => f !== fn)
    );
  }
  dispatchEvent(event: {
    type: string;
    target?: unknown;
    currentTarget?: unknown;
    preventDefault?: () => void;
  }) {
    if (this.disabled && event.type === 'click') return false;
    const evt = {
      preventDefault: () => {},
      stopPropagation: () => {},
      ...event,
      target: event.target ?? this,
      currentTarget: this
    };
    const dispatchOnNode = (targetNode: FakeElement) => {
      for (const fn of targetNode.listeners.get(event.type) ?? []) {
        fn({ ...evt, currentTarget: targetNode });
      }
    };
    dispatchOnNode(this);
    let node: FakeElement | null = this.parentNode;
    while (node) {
      dispatchOnNode(node);
      node = node.parentNode;
    }
    return true;
  }
}

function findByTestId(root: FakeElement, testId: string): FakeElement | null {
  if (root.getAttribute('data-testid') === testId) return root;
  for (const child of root.children) {
    if (child instanceof FakeElement) {
      const found = findByTestId(child, testId);
      if (found) return found;
    }
  }
  return null;
}

function collectText(root: FakeElement): string {
  let out = root.textContent || '';
  for (const child of root.children) {
    if (child instanceof FakeElement) out += ' ' + collectText(child);
    else out += ' ' + (child.textContent || '');
  }
  return out;
}

const NOW = createInstant('2027-01-01T12:00:00.000Z');
const DIGEST = 'a'.repeat(64);

const PRODUCT: ProductDto = {
  id: 'prod-1',
  name: 'Meal Planner',
  slug: 'meal-planner',
  lifecycleState: 'ACTIVE',
  isLegacy: false,
  createdAt: NOW,
  updatedAt: NOW
} as ProductDto;

function makeCandidateDetail(
  overrides: Partial<EpicCompilationCandidateDetailResponseDto> = {}
): EpicCompilationCandidateDetailResponseDto {
  return {
    candidate: {
      id: 'cand-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateVersion: 1,
      jobId: 'job-1',
      originKind: 'roadmap-epic',
      lifecycleStatus: 'compiled-ready',
      inputManifest: {
        productId: 'prod-1',
        initiativeId: 'init-1',
        originKind: 'roadmap-epic',
        target: {
          mode: 'registered-execution',
          targetStatus: 'pinned-verified',
          repositoryId: 'repo-1',
          repositorySlug: 'meal-planner',
          defaultBranch: 'main'
        },
        designBranch: { mode: 'no-design', required: false },
        inputDigest: DIGEST,
        stageInputDigests: {}
      },
      stages: [],
      readiness: {
        status: 'execution-ready',
        isExecutionReady: true,
        isPlanningOnly: false,
        isPlanningDownloadable: true,
        canApproveForExecution: true,
        blockers: [],
        evaluatedAt: NOW
      },
      approvalStatus: 'unapproved',
      createdBy: 'user-1',
      createdAt: NOW,
      updatedAt: NOW,
      version: 1
    } as unknown as EpicCompilationCandidateDetailResponseDto['candidate'],
    job: {
      id: 'job-1',
      scope: { kind: 'initiative', productId: 'prod-1', initiativeId: 'init-1' },
      kind: 'epic-compilation',
      status: 'succeeded',
      createdBy: 'user-1',
      createdAt: NOW,
      updatedAt: NOW
    } as unknown as EpicCompilationCandidateDetailResponseDto['job'],
    attempts: [],
    latestBehavioralSpec: {
      id: 'spec-1',
      specId: 'spec-id-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      revisionNumber: 1,
      status: 'DRAFT',
      authorityClassification: 'derived-spec',
      planningMode: 'registered-execution',
      targetContext: {
        mode: 'registered-execution',
        repositoryId: 'repo-1',
        repositorySlug: 'meal-planner',
        defaultBranch: 'main'
      },
      sections: [],
      uiContext: {
        hasDesignArtifacts: false,
        designBranchMode: 'no-design',
        linkedScreens: [],
        knownInteractions: [],
        unresolvedBehavioralGaps: [],
        notApplicableRationale: 'No UI designs'
      },
      assumptions: [],
      linkedFindingIds: [],
      linkedProposalIds: [],
      baselineResolution: {
        mode: 'reused-existing',
        rationale: 'Reused',
        pinnedBaselineId: 'base-1',
        pinnedBaselineDigest: DIGEST
      },
      pinnedInputs: {
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        designRevisionIds: [],
        confirmedDesignObservations: []
      },
      specInputDigest: DIGEST,
      specContentDigest: DIGEST,
      createdBy: 'system',
      createdAt: NOW,
      updatedAt: NOW
    } as unknown as EpicCompilationCandidateDetailResponseDto['latestBehavioralSpec'],
    behavioralSpecReadiness: { isReadyForApproval: true, blockers: [] },
    behavioralSpecStaleness: { isStale: false, reasons: [] },
    latestArchitectureFoundation: {
      id: 'arch-1',
      foundationId: 'arch-id-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      revisionNumber: 2,
      status: 'DRAFT',
      authorityClassification: 'derived-architecture',
      planningMode: 'registered-execution',
      foundationContentDigest: DIGEST
    } as unknown as EpicCompilationCandidateDetailResponseDto['latestArchitectureFoundation'],
    architectureFoundationReadiness: { isReadyForApproval: true, blockers: [] },
    architectureFoundationStaleness: { isStale: false, reasons: [] },
    latestSharedSolutionDesign: {
      id: 'ssd-1',
      designId: 'ssd-id-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      revisionNumber: 3,
      status: 'DRAFT',
      authorityClassification: 'derived-solution-design',
      designDecisions: [],
      assumptions: [],
      architectureConflicts: [],
      contentDigest: DIGEST
    } as unknown as EpicCompilationCandidateDetailResponseDto['latestSharedSolutionDesign'],
    sharedSolutionDesignReadiness: {
      isReadyForApproval: true,
      blockers: [],
      blockingDecisionCount: 0,
      openConflictCount: 0,
      incompatibleContractCount: 0,
      unverifiedAssumptionCount: 0,
      openUiDivergenceCount: 0
    },
    sharedSolutionDesignStaleness: { isStale: false, reasons: [] },
    ...overrides
  };
}

function setupFakeDom() {
  const doc = {
    nodeType: 9,
    nodeName: '#document',
    documentElement: new FakeElement('html'),
    createComment: () => ({ nodeType: 8 }),
    createElement: (name: string) => {
      const el = new FakeElement(name);
      (el as unknown as { ownerDocument: unknown }).ownerDocument = doc;
      return el;
    },
    createTextNode: (text: string) => ({ nodeType: 3, textContent: text }),
    addEventListener: () => {},
    removeEventListener: () => {},
    activeElement: null
  };
  (doc.documentElement as unknown as { ownerDocument: unknown }).ownerDocument = doc;
  vi.stubGlobal('window', {
    addEventListener: () => {},
    removeEventListener: () => {},
    document: doc,
    HTMLIFrameElement: class extends FakeElement {}
  });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('HTMLElement', FakeElement);
  vi.stubGlobal('Element', FakeElement);
  vi.stubGlobal('React', React);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  return doc;
}

describe('GuidedStep3ScopeDesign', () => {
  let container: FakeElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    vi.clearAllMocks();
    const doc = setupFakeDom();
    container = doc.createElement('div');

    mockListRoadmapSelections.mockResolvedValue({ selections: [] });
    mockListRepositories.mockResolvedValue({
      repositories: [
        {
          id: 'repo-1',
          productId: 'prod-1',
          provider: 'github',
          repositorySlug: 'acme/meal-planner',
          defaultBranch: 'main',
          status: 'ACTIVE'
        }
      ]
    });
    mockListDesignArtifacts.mockResolvedValue({ artifacts: [] });
    mockListEpicCompilationCandidates.mockResolvedValue({ candidates: [] });
    mockListDiscoveryProposals.mockResolvedValue({ proposals: [] });
    root = ReactDOM.createRoot(container as unknown as Element);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
  });

  it('shows Generate Feature Plan when no roadmap exists and triggers generation', async () => {
    mockGetProductRoadmap.mockRejectedValue(
      new ApiError({ code: 'ROADMAP_NOT_FOUND', message: 'Not found', statusCode: 404 })
    );
    mockStartRoadmapGeneration.mockResolvedValue({ jobId: 'job-rm-1', status: 'queued' });

    await act(async () => {
      root.render(
        React.createElement(GuidedStep3ScopeDesign, {
          productId: 'prod-1',
          products: [PRODUCT],
          initiatives: [],
          onStateChanged: vi.fn(),
          onScopeSelected: vi.fn(),
          onAdvanceToStep4: vi.fn(),
          onSwitchToAdvanced: vi.fn()
        })
      );
    });

    const genBtn = findByTestId(container, 'step3-generate-roadmap-btn');
    expect(genBtn).not.toBeNull();

    await act(async () => {
      genBtn!.dispatchEvent({ type: 'click' });
    });

    expect(mockStartRoadmapGeneration).toHaveBeenCalledWith('prod-1', {});
  });

  it('approves proposed roadmap revision and passes approvedRevision.id to selectRoadmapEpicInitiative', async () => {
    const epic: RoadmapEpicDto = {
      id: 'epic-1',
      initiativeId: 'init-epic-1',
      initiativeBinding: 'proposed-new-initiative',
      epicKey: 'meal-sync',
      title: 'Weekly Meal Sync',
      outcome: 'Syncs meal plans to grocery lists.',
      rationale: 'Core value',
      epicKind: 'feature-delivery',
      executability: 'executable',
      targetRepositoryId: 'repo-9',
      sequenceOrder: 1,
      releaseWave: 1,
      riskLevel: 'low',
      riskSummary: 'Low risk',
      featureMappings: [
        { featureId: 'feat-1', featureRevisionId: 'frev-1' }
      ] as RoadmapEpicDto['featureMappings'],
      sourceEvidenceRefs: []
    };

    const proposedRevision = {
      id: 'rrev-proposed',
      roadmapId: 'rm-1',
      productId: 'prod-1',
      revisionNumber: 1,
      authority: 'system-proposed',
      contentDigest: DIGEST,
      graphDigest: DIGEST,
      epics: [epic]
    } as unknown as RoadmapRevisionDto;

    mockGetProductRoadmap.mockResolvedValue({ activeRevision: proposedRevision });
    mockApproveRoadmapRevision.mockResolvedValue({
      approvedRevision: { id: 'rrev-approved', contentDigest: 'c'.repeat(64) }
    });
    mockSelectRoadmapEpicInitiative.mockResolvedValue({
      initiative: { id: 'init-new', slug: 'weekly-meal-sync' },
      selection: { id: 'sel-new', targetRepositoryId: 'repo-9' }
    });
    mockStartEpicCompilation.mockResolvedValue({
      candidate: { id: 'cand-new' },
      job: { id: 'job-new', status: 'queued' },
      reusedExisting: false
    });

    const onScopeSelected = vi.fn();

    await act(async () => {
      root.render(
        React.createElement(GuidedStep3ScopeDesign, {
          productId: 'prod-1',
          initiativeId: 'init-step2',
          baselineId: 'base-step2',
          sessionId: 'sess-step2',
          products: [PRODUCT],
          initiatives: [],
          onStateChanged: vi.fn(),
          onScopeSelected,
          onAdvanceToStep4: vi.fn(),
          onSwitchToAdvanced: vi.fn()
        })
      );
    });

    const selectBtn = findByTestId(container, 'step3-select-epic-btn-epic-1');
    expect(selectBtn).not.toBeNull();

    await act(async () => {
      selectBtn!.dispatchEvent({ type: 'click' });
    });

    expect(mockApproveRoadmapRevision).toHaveBeenCalledWith(
      'prod-1',
      'rrev-proposed',
      expect.objectContaining({ expectedContentDigest: DIGEST })
    );
    expect(mockSelectRoadmapEpicInitiative).toHaveBeenCalledWith(
      'prod-1',
      'rrev-approved',
      'epic-1',
      expect.objectContaining({ expectedContentDigest: 'c'.repeat(64) })
    );
    expect(mockStartEpicCompilation).toHaveBeenCalledWith(
      'prod-1',
      'init-new',
      expect.objectContaining({ repositoryId: 'repo-9' })
    );
    expect(mockStartEpicCompilation.mock.calls[0]?.[2]).not.toHaveProperty('approvedBaselineId');
    expect(onScopeSelected).toHaveBeenCalledWith('init-new', 'cand-new');
  });

  it('hides technical details until toggled and resolves assumption/conflict/founder decisions', async () => {
    mockGetProductRoadmap.mockResolvedValue({ activeRevision: undefined });
    const detail = makeCandidateDetail({
      latestSharedSolutionDesign: {
        ...makeCandidateDetail().latestSharedSolutionDesign!,
        designDecisions: [
          {
            decisionKey: 'fd-1',
            title: 'Allow guest checkout',
            decisionClass: 'founder-product',
            proposedChoice: 'Allow guest users',
            alternativesConsidered: [],
            rationale: 'Reduces friction',
            costOrReversibilityNote: 'Low',
            requiresFounderDecision: true,
            status: 'proposed',
            linkedProposalId: 'prop-1',
            linkedEngineeringDecisionId: 'ed-secret-99',
            provenanceKind: 'founder-business-decision'
          }
        ],
        assumptions: [
          {
            assumptionKey: 'assump-1',
            statement: 'Email notifications are enabled',
            groundedInEvidence: false,
            materiality: 'material',
            status: 'unverified',
            rationale: 'Standard flow'
          }
        ]
      } as unknown as EpicCompilationCandidateDetailResponseDto['latestSharedSolutionDesign']
    });

    mockGetEpicCompilationCandidateDetail.mockResolvedValue(detail);
    mockListDiscoveryProposals.mockResolvedValue({
      proposals: [
        {
          id: 'prop-1',
          version: 2,
          inputDigest: DIGEST,
          status: 'OPEN'
        } as unknown as ClarificationProposalDto
      ]
    });
    mockRecordFounderDecision.mockResolvedValue({});
    mockCompileEpicSharedSolutionDesign.mockResolvedValue({});
    mockResolveSharedSolutionDesignAssumption.mockResolvedValue({});

    await act(async () => {
      root.render(
        React.createElement(GuidedStep3ScopeDesign, {
          productId: 'prod-1',
          initiativeId: 'init-1',
          candidateId: 'cand-1',
          sessionId: 'sess-1',
          products: [PRODUCT],
          initiatives: [],
          onStateChanged: vi.fn(),
          onScopeSelected: vi.fn(),
          onAdvanceToStep4: vi.fn(),
          onSwitchToAdvanced: vi.fn()
        })
      );
    });

    expect(collectText(container)).not.toContain('ed-secret-99');
    const toggle = findByTestId(container, 'step3-technical-details-toggle');
    await act(async () => {
      toggle!.dispatchEvent({ type: 'click' });
    });
    expect(collectText(container)).toContain('ed-secret-99');

    const acceptFounderBtn = findByTestId(container, 'step3-blocker-accept-fd-1');
    await act(async () => {
      acceptFounderBtn!.dispatchEvent({ type: 'click' });
    });
    expect(mockRecordFounderDecision).toHaveBeenCalledWith(
      'prod-1',
      'sess-1',
      'prop-1',
      expect.objectContaining({ action: 'approve-recommended' }),
      'init-1'
    );
    expect(mockTransitionSharedSolutionDesignDecision).not.toHaveBeenCalled();

    const acceptAssumpBtn = findByTestId(container, 'step3-blocker-accept-assump-1');
    await act(async () => {
      acceptAssumpBtn!.dispatchEvent({ type: 'click' });
    });
    expect(mockResolveSharedSolutionDesignAssumption).toHaveBeenCalledWith(
      'prod-1',
      'init-1',
      'cand-1',
      'ssd-1',
      'assump-1',
      expect.objectContaining({ action: 'accept' })
    );
  });

  it('unconditionally reconciles design after screen confirmation and handles cascade staleness during CTA', async () => {
    mockGetProductRoadmap.mockResolvedValue({ activeRevision: undefined });
    mockListDesignArtifacts.mockResolvedValue({
      artifacts: [{ id: 'da-1', activeRevisionId: 'drev-1' }]
    });
    mockGetDesignArtifact.mockResolvedValue({
      artifact: { id: 'da-1', activeRevisionId: 'drev-1' },
      revisions: [
        {
          id: 'drev-1',
          assets: [
            {
              assetId: 'asset-1',
              relativePath: 'screens/home.png',
              mimeType: 'image/png',
              contentHash: DIGEST,
              sizeBytes: 100
            }
          ],
          screens: []
        }
      ]
    });

    const initialDetail = makeCandidateDetail({
      behavioralSpecStaleness: {
        isStale: true,
        reasons: [{ code: 'CONFIRMED_DESIGN_OBSERVATIONS_CHANGED', message: 'Obs changed' }]
      },
      behavioralSpecReadiness: {
        isReadyForApproval: false,
        blockers: [{ code: 'STALE_SPEC_INPUTS', message: 'Stale' }]
      }
    });
    const detailAfterConfirm = makeCandidateDetail({
      latestBehavioralSpec: {
        ...initialDetail.latestBehavioralSpec!,
        pinnedInputs: {
          ...initialDetail.latestBehavioralSpec!.pinnedInputs,
          confirmedDesignObservations: [
            {
              observationId: 'obs-home',
              designArtifactId: 'da-1',
              designRevisionId: 'drev-1',
              screenId: 'home',
              observedElement: 'home layout',
              confirmedBy: 'user-1',
              confirmedAt: NOW
            }
          ]
        }
      },
      behavioralSpecStaleness: initialDetail.behavioralSpecStaleness,
      behavioralSpecReadiness: initialDetail.behavioralSpecReadiness
    });
    const freshDetail = makeCandidateDetail();

    mockGetEpicCompilationCandidateDetail
      .mockResolvedValueOnce(initialDetail)
      .mockResolvedValueOnce(detailAfterConfirm)
      .mockResolvedValue(freshDetail);
    mockUpsertCandidateDesignObservations.mockResolvedValue({ observations: [] });
    mockReconcileEpicDesign.mockResolvedValue({});
    mockCompileEpicBehavioralSpec.mockResolvedValue({});
    mockApproveEpicBehavioralSpec.mockResolvedValue({});
    mockApproveEpicArchitectureFoundation.mockResolvedValue({});
    mockApproveEpicSharedSolutionDesign.mockResolvedValue({});
    mockCompileEpicStorySet.mockResolvedValue({});

    const onAdvanceToStep4 = vi.fn();

    await act(async () => {
      root.render(
        React.createElement(GuidedStep3ScopeDesign, {
          productId: 'prod-1',
          initiativeId: 'init-1',
          candidateId: 'cand-1',
          products: [PRODUCT],
          initiatives: [],
          onStateChanged: vi.fn(),
          onScopeSelected: vi.fn(),
          onAdvanceToStep4,
          onSwitchToAdvanced: vi.fn()
        })
      );
    });

    const matchBtn = findByTestId(container, 'step3-design-match-home');
    expect(matchBtn).not.toBeNull();
    await act(async () => {
      matchBtn!.dispatchEvent({ type: 'click' });
    });

    expect(mockUpsertCandidateDesignObservations).toHaveBeenCalled();
    expect(mockReconcileEpicDesign).toHaveBeenCalledWith('prod-1', 'init-1', 'cand-1', {});

    const approveBtn = findByTestId(container, 'step3-approve-generate-btn');
    await act(async () => {
      approveBtn!.dispatchEvent({ type: 'click' });
    });

    expect(mockCompileEpicBehavioralSpec).toHaveBeenCalledWith('prod-1', 'init-1', 'cand-1', {
      forceRecompile: true
    });
    expect(mockApproveEpicBehavioralSpec).toHaveBeenCalled();
    expect(mockApproveEpicArchitectureFoundation).toHaveBeenCalled();
    expect(mockApproveEpicSharedSolutionDesign).toHaveBeenCalled();
    expect(mockCompileEpicStorySet).toHaveBeenCalled();
    expect(onAdvanceToStep4).toHaveBeenCalledWith('cand-1', 'init-1');
  });
});
