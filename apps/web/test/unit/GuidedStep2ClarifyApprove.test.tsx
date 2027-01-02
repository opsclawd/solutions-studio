import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ClarificationProposalDto,
  DiscoverySessionDto,
  ProductDto,
  RequirementRevisionDto,
  RequirementsBaselineDto,
  RequirementsReviewStateDto
} from '@solutions-studio/contracts';
import { createInstant } from '@solutions-studio/domain';

const mockListDiscoverySessions = vi.fn();
const mockGetDiscoverySession = vi.fn();
const mockListDiscoveryProposals = vi.fn();
const mockRecordFounderDecision = vi.fn();
const mockGetReviewState = vi.fn();
const mockListBaselines = vi.fn();
const mockCreateBaseline = vi.fn();
const mockAcceptRequirement = vi.fn();
const mockResolveRequirement = vi.fn();
const mockReviseRequirement = vi.fn();
const mockRejectRequirement = vi.fn();
const mockSetActiveRequestScope = vi.fn();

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

vi.mock('../../src/features/discovery/api/discoveryApi', () => ({
  listDiscoverySessions: (...args: unknown[]) => mockListDiscoverySessions(...args),
  getDiscoverySession: (...args: unknown[]) => mockGetDiscoverySession(...args),
  listDiscoveryProposals: (...args: unknown[]) => mockListDiscoveryProposals(...args),
  recordFounderDecision: (...args: unknown[]) => mockRecordFounderDecision(...args)
}));

vi.mock('../../src/features/review/api/reviewStateApi', () => ({
  getReviewState: (...args: unknown[]) => mockGetReviewState(...args)
}));

vi.mock('../../src/features/review/api/baselinesApi', () => ({
  listBaselines: (...args: unknown[]) => mockListBaselines(...args),
  createBaseline: (...args: unknown[]) => mockCreateBaseline(...args)
}));

vi.mock('../../src/features/review/api/mutations', () => ({
  acceptRequirement: (...args: unknown[]) => mockAcceptRequirement(...args),
  resolveRequirement: (...args: unknown[]) => mockResolveRequirement(...args),
  reviseRequirement: (...args: unknown[]) => mockReviseRequirement(...args),
  rejectRequirement: (...args: unknown[]) => mockRejectRequirement(...args)
}));

vi.mock('../../src/features/review/api/client', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    setActiveRequestScope: (...args: unknown[]) => mockSetActiveRequestScope(...args)
  };
});

import { GuidedStep2ClarifyApprove } from '../../src/features/guided/components/GuidedStep2ClarifyApprove';

class FakeElement {
  nodeType = 1;
  nodeName: string;
  tagName: string;
  textContent = '';
  style: Record<string, string> = {};
  attributes = new Map<string, string>();
  children: (FakeElement | { nodeType: number; textContent: string })[] = [];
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
    this.children.push(child);
  }
  removeChild(child: FakeElement) {
    this.children = this.children.filter((c) => c !== child);
  }
  insertBefore(child: FakeElement) {
    this.children.push(child);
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
  click() {
    if (this.disabled) return;
    for (const fn of this.listeners.get('click') ?? []) {
      fn({ preventDefault: () => {}, currentTarget: this, target: this });
    }
  }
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

function findByTestId(root: FakeElement, id: string): FakeElement | null {
  if (root.getAttribute('data-testid') === id) return root;
  for (const child of root.children) {
    if (child instanceof FakeElement) {
      const found = findByTestId(child, id);
      if (found) return found;
    }
  }
  return null;
}

function collectText(node: FakeElement | { nodeType: number; textContent: string }): string {
  if (!(node instanceof FakeElement)) {
    return node.textContent ?? '';
  }
  return [node.textContent, ...node.children.map(collectText)].filter(Boolean).join(' ');
}

function getReactProps(el: FakeElement): Record<string, unknown> {
  const key = Object.keys(el).find((k) => k.startsWith('__reactProps$'));
  return key ? ((el as unknown as Record<string, Record<string, unknown>>)[key] ?? {}) : {};
}

function clickElement(el: FakeElement | null) {
  if (!el || el.disabled) return;
  const props = getReactProps(el);
  if (typeof props.onClick === 'function') {
    (props.onClick as (event: unknown) => void)({
      preventDefault: () => {},
      stopPropagation: () => {},
      currentTarget: el,
      target: el
    });
  } else {
    el.click();
  }
}

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const DIGEST = 'a'.repeat(64);
const GROUP_KEY = 'b'.repeat(64);

const PRODUCT: ProductDto = {
  id: 'prod-1',
  slug: 'mealprep',
  name: 'MealPrep',
  description: 'Weekly meal planning',
  lifecycleState: 'ACTIVE',
  isLegacy: false,
  createdBy: 'founder-1',
  createdAt: NOW,
  updatedAt: NOW
};

const SESSION: DiscoverySessionDto = {
  id: 'sess-1',
  scope: { kind: 'initiative', productId: 'prod-1', initiativeId: 'init-1' },
  title: 'MealPrep Discovery',
  featureIntentSummary: 'Weekly meal planning',
  featureIntentDigest: DIGEST,
  status: 'waiting-for-decision',
  jobIds: [],
  resultRefs: [],
  createdBy: 'founder-1',
  createdAt: NOW,
  updatedAt: NOW,
  version: 1
};

const PROPOSAL: ClarificationProposalDto = {
  id: 'prop-1',
  version: 2,
  scope: { kind: 'initiative', productId: 'prod-1', initiativeId: 'init-1' },
  sessionId: 'sess-1',
  inputDigest: DIGEST,
  groupKey: GROUP_KEY,
  status: 'OPEN',
  authorityClass: 'material-product-decision',
  requiresFounderDecision: true,
  findingIds: ['find-1'],
  affectedRequirementRevisionIds: ['REV-1'],
  affectedScopeSummary: 'Weekly meal swaps',
  question: 'Allow users to swap meals after confirmation?',
  whyMaterial: 'Impacts grocery sync.',
  alternatives: [
    {
      id: 'alt-yes',
      label: 'Allow swaps anytime',
      description: 'Flexible meal swapping',
      tradeoffs: ['Live sync needed']
    },
    {
      id: 'alt-no',
      label: 'Lock after confirm',
      description: 'Immutable weekly plan',
      tradeoffs: ['Less flexible']
    }
  ],
  recommendedAlternativeId: 'alt-yes',
  recommendationRationale: 'Best user experience.',
  recommendationTradeoffs: ['Live sync needed'],
  recommendationStatus: 'proposed',
  evidence: [{ sourceRevisionId: 'SREV-99', locator: 'line:12' }],
  establishedFacts: [
    { statement: 'Users edit plans', evidence: [{ sourceRevisionId: 'srev-1', locator: 'p:1' }] }
  ],
  explicitAssumptions: [],
  isDesignRelated: false,
  designReferences: [],
  createdBy: 'system',
  createdAt: NOW,
  updatedAt: NOW
};

const REV_PENDING: RequirementRevisionDto = {
  id: 'REV-1',
  requirementId: 'REQ-1',
  revision: 1,
  statement: 'Users can swap meals on any day before shopping.',
  category: 'business-rule',
  origin: 'EXPLICIT',
  reviewState: 'PENDING',
  resolutionState: 'UNRESOLVED',
  evidence: [{ sourceRevisionId: 'SREV-1', locator: 'p:1' }]
};

const REV_ACCEPTED_UNRESOLVED: RequirementRevisionDto = {
  id: 'REV-2',
  requirementId: 'REQ-2',
  revision: 1,
  statement: 'Household members can view the shared grocery list.',
  category: 'actors-permissions',
  origin: 'GENERATED_PROPOSAL',
  reviewState: 'ACCEPTED',
  resolutionState: 'UNRESOLVED',
  evidence: []
};

const BASELINE: RequirementsBaselineDto = {
  id: 'base-1',
  requirementRevisions: ['REV-1', 'REV-2'],
  createdAt: NOW,
  createdBy: 'founder-1'
};

function makeReviewState(revisions: readonly RequirementRevisionDto[]): RequirementsReviewStateDto {
  return {
    requirementRevisions: [...revisions],
    findings: [],
    reconciliationHistory: [],
    evidenceExcerpts: [],
    projections: [],
    revisionLineage: []
  };
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('GuidedStep2ClarifyApprove', () => {
  let container: FakeElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    vi.clearAllMocks();
    const doc = setupFakeDom();
    container = doc.createElement('div');
    root = ReactDOM.createRoot(container as unknown as HTMLElement);

    mockGetDiscoverySession.mockResolvedValue({
      session: SESSION,
      attempts: []
    });
    mockListDiscoverySessions.mockResolvedValue({ sessions: [SESSION] });
    mockListDiscoveryProposals.mockResolvedValue({
      proposals: [PROPOSAL],
      decisionReadiness: {
        openCount: 1,
        deferredCount: 0,
        rejectedCount: 0,
        staleCount: 0,
        answeredCount: 0,
        openRemediationCount: 0,
        blockingProposalIds: ['prop-1'],
        isDecisionQueueClear: false,
        blockingReasons: []
      }
    });
    mockGetReviewState.mockResolvedValue(makeReviewState([REV_PENDING, REV_ACCEPTED_UNRESOLVED]));
    mockListBaselines.mockResolvedValue([]);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    vi.unstubAllGlobals();
  });

  it('skips review/baseline calls and shows initiative prompt when initiativeId is missing', async () => {
    mockListDiscoverySessions.mockResolvedValue({ sessions: [] });

    await act(async () => {
      root.render(
        <GuidedStep2ClarifyApprove
          productId="prod-1"
          products={[PRODUCT]}
          onStateChanged={vi.fn()}
          onAdvanceToStep3={vi.fn()}
          onSwitchToAdvanced={vi.fn()}
        />
      );
    });
    await flush();

    expect(mockGetReviewState).not.toHaveBeenCalled();
    expect(mockListBaselines).not.toHaveBeenCalled();
    expect(findByTestId(container, 'step2-missing-initiative')).not.toBeNull();
    const cta = findByTestId(container, 'step2-lock-continue-btn');
    expect(cta?.disabled).toBe(true);
  });

  it('hides technical IDs behind Details disclosure and resolves questions via 1-click', async () => {
    mockRecordFounderDecision.mockResolvedValue({});

    await act(async () => {
      root.render(
        <GuidedStep2ClarifyApprove
          productId="prod-1"
          initiativeId="init-1"
          sessionId="sess-1"
          actorId="founder-1"
          products={[PRODUCT]}
          onStateChanged={vi.fn()}
          onAdvanceToStep3={vi.fn()}
          onSwitchToAdvanced={vi.fn()}
        />
      );
    });
    await flush();

    expect(collectText(container)).toContain('1 question remaining');
    expect(collectText(container)).not.toContain(DIGEST);
    expect(collectText(container)).not.toContain('REV-1');

    // Toggle question Details
    const qDetailsBtn = findByTestId(container, 'step2-question-prop-1-details-toggle');
    await act(async () => {
      clickElement(qDetailsBtn);
    });
    expect(collectText(container)).toContain(DIGEST);

    // Click recommended option
    const recBtn = findByTestId(container, 'step2-question-prop-1-option-alt-yes');
    mockListDiscoveryProposals.mockResolvedValueOnce({
      proposals: [{ ...PROPOSAL, status: 'ANSWERED' }],
      decisionReadiness: {
        openCount: 0,
        deferredCount: 0,
        rejectedCount: 0,
        staleCount: 0,
        answeredCount: 1,
        openRemediationCount: 0,
        blockingProposalIds: [],
        isDecisionQueueClear: true,
        blockingReasons: []
      }
    });

    await act(async () => {
      clickElement(recBtn);
    });
    await flush();

    expect(mockRecordFounderDecision).toHaveBeenCalledWith(
      'prod-1',
      'sess-1',
      'prop-1',
      expect.objectContaining({
        action: 'approve-recommended',
        expectedVersion: 2,
        expectedInputDigest: DIGEST
      }),
      'init-1'
    );
    expect(findByTestId(container, 'step2-questions-all-answered')).not.toBeNull();
  });

  it('handles conditional approve/resolve transitions and bulk approve', async () => {
    mockAcceptRequirement.mockResolvedValue({
      ...REV_PENDING,
      reviewState: 'ACCEPTED',
      resolutionState: 'UNRESOLVED'
    });
    mockResolveRequirement.mockResolvedValue({
      ...REV_PENDING,
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR'
    });

    await act(async () => {
      root.render(
        <GuidedStep2ClarifyApprove
          productId="prod-1"
          initiativeId="init-1"
          sessionId="sess-1"
          actorId="founder-1"
          products={[PRODUCT]}
          onStateChanged={vi.fn()}
          onAdvanceToStep3={vi.fn()}
          onSwitchToAdvanced={vi.fn()}
        />
      );
    });
    await flush();

    expect(findByTestId(container, 'step2-req-reject-REV-1')).not.toBeNull();
    expect(findByTestId(container, 'step2-req-reject-REV-2')).toBeNull();

    const bulkBtn = findByTestId(container, 'step2-approve-all-ready-btn');
    await act(async () => {
      clickElement(bulkBtn);
    });
    await flush();

    expect(mockAcceptRequirement).toHaveBeenCalledTimes(1);
    expect(mockAcceptRequirement).toHaveBeenCalledWith('REV-1', expect.any(Object));
    expect(mockResolveRequirement).toHaveBeenCalledTimes(2);
    expect(mockResolveRequirement).toHaveBeenCalledWith('REV-1', expect.any(Object));
    expect(mockResolveRequirement).toHaveBeenCalledWith('REV-2', expect.any(Object));
  });

  it('supports inline adjust and reject on PENDING revisions', async () => {
    mockReviseRequirement.mockResolvedValue(REV_PENDING);
    mockRejectRequirement.mockResolvedValue({ ...REV_PENDING, reviewState: 'REJECTED' });

    await act(async () => {
      root.render(
        <GuidedStep2ClarifyApprove
          productId="prod-1"
          initiativeId="init-1"
          sessionId="sess-1"
          actorId="founder-1"
          products={[PRODUCT]}
          onStateChanged={vi.fn()}
          onAdvanceToStep3={vi.fn()}
          onSwitchToAdvanced={vi.fn()}
        />
      );
    });
    await flush();

    await act(async () => {
      clickElement(findByTestId(container, 'step2-req-adjust-REV-1'));
    });
    await act(async () => {
      clickElement(findByTestId(container, 'step2-req-adjust-save-REV-1'));
    });
    await flush();

    expect(mockReviseRequirement).toHaveBeenCalledWith(
      'REV-1',
      expect.objectContaining({
        statement: REV_PENDING.statement,
        actorId: 'founder-1'
      })
    );

    await act(async () => {
      clickElement(findByTestId(container, 'step2-req-reject-REV-1'));
    });
    await act(async () => {
      clickElement(findByTestId(container, 'step2-req-reject-confirm-REV-1'));
    });
    await flush();

    expect(mockRejectRequirement).toHaveBeenCalledWith(
      'REV-1',
      expect.objectContaining({ actorId: 'founder-1' })
    );
  });

  it('reuses matching baseline and advances to Step 3 without creating a duplicate', async () => {
    const rev1Clear: RequirementRevisionDto = {
      ...REV_PENDING,
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR'
    };
    const rev2Clear: RequirementRevisionDto = {
      ...REV_ACCEPTED_UNRESOLVED,
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR'
    };
    mockListDiscoveryProposals.mockResolvedValue({
      proposals: [{ ...PROPOSAL, status: 'ANSWERED' }],
      decisionReadiness: {
        openCount: 0,
        deferredCount: 0,
        rejectedCount: 0,
        staleCount: 0,
        answeredCount: 1,
        openRemediationCount: 0,
        blockingProposalIds: [],
        isDecisionQueueClear: true,
        blockingReasons: []
      }
    });
    mockGetReviewState.mockResolvedValue(makeReviewState([rev1Clear, rev2Clear]));
    mockListBaselines.mockResolvedValue([BASELINE]);

    const onAdvanceToStep3 = vi.fn();

    await act(async () => {
      root.render(
        <GuidedStep2ClarifyApprove
          productId="prod-1"
          initiativeId="init-1"
          sessionId="sess-1"
          actorId="founder-1"
          products={[PRODUCT]}
          onStateChanged={vi.fn()}
          onAdvanceToStep3={onAdvanceToStep3}
          onSwitchToAdvanced={vi.fn()}
        />
      );
    });
    await flush();

    const cta = findByTestId(container, 'step2-lock-continue-btn');
    expect(cta?.disabled).toBe(false);

    await act(async () => {
      clickElement(cta);
    });
    await flush();

    expect(mockCreateBaseline).not.toHaveBeenCalled();
    expect(onAdvanceToStep3).toHaveBeenCalledWith('base-1');
  });

  it('creates a superseding baseline when approved revisions differ and advances to Step 3', async () => {
    const rev1Clear: RequirementRevisionDto = {
      ...REV_PENDING,
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR'
    };
    const rev2Clear: RequirementRevisionDto = {
      ...REV_ACCEPTED_UNRESOLVED,
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR'
    };
    mockListDiscoveryProposals.mockResolvedValue({
      proposals: [{ ...PROPOSAL, status: 'ANSWERED' }],
      decisionReadiness: {
        openCount: 0,
        deferredCount: 0,
        rejectedCount: 0,
        staleCount: 0,
        answeredCount: 1,
        openRemediationCount: 0,
        blockingProposalIds: [],
        isDecisionQueueClear: true,
        blockingReasons: []
      }
    });
    mockGetReviewState.mockResolvedValue(makeReviewState([rev1Clear, rev2Clear]));
    mockListBaselines.mockResolvedValue([{ ...BASELINE, requirementRevisions: ['REV-1'] }]);
    mockCreateBaseline.mockResolvedValue({ ...BASELINE, id: 'base-2' });

    const onAdvanceToStep3 = vi.fn();

    await act(async () => {
      root.render(
        <GuidedStep2ClarifyApprove
          productId="prod-1"
          initiativeId="init-1"
          sessionId="sess-1"
          actorId="founder-1"
          products={[PRODUCT]}
          onStateChanged={vi.fn()}
          onAdvanceToStep3={onAdvanceToStep3}
          onSwitchToAdvanced={vi.fn()}
        />
      );
    });
    await flush();

    await act(async () => {
      clickElement(findByTestId(container, 'step2-lock-continue-btn'));
    });
    await flush();

    expect(mockCreateBaseline).toHaveBeenCalledWith(
      expect.objectContaining({
        requirementRevisions: ['REV-1', 'REV-2'],
        supersedesBaselineId: 'base-1',
        supersessionRationale: 'Updated approved requirements baseline in Guided Step 2',
        sessionId: 'sess-1'
      })
    );
    expect(onAdvanceToStep3).toHaveBeenCalledWith('base-2');
  });

  it('keeps inline adjust form open when reviseRequirement fails', async () => {
    mockReviseRequirement.mockRejectedValueOnce(new Error('Transient revise failure'));

    await act(async () => {
      root.render(
        <GuidedStep2ClarifyApprove
          productId="prod-1"
          initiativeId="init-1"
          sessionId="sess-1"
          actorId="founder-1"
          products={[PRODUCT]}
          onStateChanged={vi.fn()}
          onAdvanceToStep3={vi.fn()}
          onSwitchToAdvanced={vi.fn()}
        />
      );
    });
    await flush();

    await act(async () => {
      clickElement(findByTestId(container, 'step2-req-adjust-REV-1'));
    });
    await act(async () => {
      clickElement(findByTestId(container, 'step2-req-adjust-save-REV-1'));
    });
    await flush();

    expect(findByTestId(container, 'step2-req-adjust-save-REV-1')).not.toBeNull();
    expect(collectText(container)).toContain('Transient revise failure');
  });

  it('keeps inline reject form open when rejectRequirement fails', async () => {
    mockRejectRequirement.mockRejectedValueOnce(new Error('Transient reject failure'));

    await act(async () => {
      root.render(
        <GuidedStep2ClarifyApprove
          productId="prod-1"
          initiativeId="init-1"
          sessionId="sess-1"
          actorId="founder-1"
          products={[PRODUCT]}
          onStateChanged={vi.fn()}
          onAdvanceToStep3={vi.fn()}
          onSwitchToAdvanced={vi.fn()}
        />
      );
    });
    await flush();

    await act(async () => {
      clickElement(findByTestId(container, 'step2-req-reject-REV-1'));
    });
    await act(async () => {
      clickElement(findByTestId(container, 'step2-req-reject-confirm-REV-1'));
    });
    await flush();

    expect(findByTestId(container, 'step2-req-reject-confirm-REV-1')).not.toBeNull();
    expect(collectText(container)).toContain('Transient reject failure');
  });

  it('resets bulkBusy when onStateChanged rejects during bulk approve', async () => {
    mockAcceptRequirement.mockResolvedValue({
      ...REV_PENDING,
      reviewState: 'ACCEPTED',
      resolutionState: 'UNRESOLVED'
    });
    mockResolveRequirement.mockResolvedValue({
      ...REV_PENDING,
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR'
    });
    const onStateChanged = vi.fn().mockRejectedValueOnce(new Error('State refresh failed'));

    await act(async () => {
      root.render(
        <GuidedStep2ClarifyApprove
          productId="prod-1"
          initiativeId="init-1"
          sessionId="sess-1"
          actorId="founder-1"
          products={[PRODUCT]}
          onStateChanged={onStateChanged}
          onAdvanceToStep3={vi.fn()}
          onSwitchToAdvanced={vi.fn()}
        />
      );
    });
    await flush();

    const bulkBtn = findByTestId(container, 'step2-approve-all-ready-btn');
    await act(async () => {
      try {
        clickElement(bulkBtn);
        await flush();
      } catch {
        // Ignore unhandled rejection if propagated from click handler
      }
    });
    await flush();

    const refreshedBulkBtn = findByTestId(container, 'step2-approve-all-ready-btn');
    expect(refreshedBulkBtn?.disabled).toBe(false);
  });
});
