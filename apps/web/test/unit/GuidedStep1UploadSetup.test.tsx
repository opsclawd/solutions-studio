import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ArchitecturePolicyProfileTemplateDto,
  ArchitecturePolicyRevisionDto,
  ProductArchitecturePolicyDto,
  ProductDto,
  SourceSummaryDto
} from '@solutions-studio/contracts';
import { createInstant } from '@solutions-studio/domain';

const mockCreateProduct = vi.fn();
const mockCreateInitiative = vi.fn();
const mockListSources = vi.fn();
const mockCreateSource = vi.fn();
const mockListDesignArtifacts = vi.fn();
const mockListRepositories = vi.fn();
const mockListRepositorySnapshots = vi.fn();
const mockListArchitecturePolicyProfiles = vi.fn();
const mockListProductArchitecturePolicies = vi.fn();
const mockGetArchitecturePolicyDetail = vi.fn();
const mockCreateArchitecturePolicy = vi.fn();
const mockApproveArchitecturePolicyRevision = vi.fn();
const mockStartDiscoverySession = vi.fn();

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

vi.mock('../../src/features/products/api/productsApi', () => ({
  createProduct: (...args: unknown[]) => mockCreateProduct(...args),
  createInitiative: (...args: unknown[]) => mockCreateInitiative(...args)
}));

vi.mock('../../src/features/knowledge/api/sourcesApi', () => ({
  listSources: (...args: unknown[]) => mockListSources(...args),
  createSource: (...args: unknown[]) => mockCreateSource(...args)
}));

vi.mock('../../src/features/knowledge/api/designArtifactsApi', () => ({
  listDesignArtifacts: (...args: unknown[]) => mockListDesignArtifacts(...args),
  getDesignArtifact: vi.fn(),
  importDesignArtifactMultipart: vi.fn(),
  fetchDesignAssetPreviewBlob: vi.fn()
}));

vi.mock('../../src/features/products/api/repositoriesApi', () => ({
  listRepositories: (...args: unknown[]) => mockListRepositories(...args),
  registerRepository: vi.fn(),
  selectInitiativeRepository: vi.fn()
}));

vi.mock('../../src/features/products/api/repositorySnapshotsApi', () => ({
  listRepositorySnapshots: (...args: unknown[]) => mockListRepositorySnapshots(...args),
  getRepositorySnapshot: vi.fn(),
  refreshRepositorySnapshot: vi.fn()
}));

vi.mock('../../src/features/products/api/architecturePoliciesApi', () => ({
  listArchitecturePolicyProfiles: (...args: unknown[]) =>
    mockListArchitecturePolicyProfiles(...args),
  listProductArchitecturePolicies: (...args: unknown[]) =>
    mockListProductArchitecturePolicies(...args),
  getArchitecturePolicyDetail: (...args: unknown[]) => mockGetArchitecturePolicyDetail(...args),
  createArchitecturePolicy: (...args: unknown[]) => mockCreateArchitecturePolicy(...args),
  createArchitecturePolicyRevision: vi.fn(),
  approveArchitecturePolicyRevision: (...args: unknown[]) =>
    mockApproveArchitecturePolicyRevision(...args)
}));

vi.mock('../../src/features/discovery/api/discoveryApi', () => ({
  startDiscoverySession: (...args: unknown[]) => mockStartDiscoverySession(...args)
}));

import { GuidedStep1UploadSetup } from '../../src/features/guided/components/GuidedStep1UploadSetup';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const DIGEST = 'a'.repeat(64);

const SAMPLE_PRODUCT: ProductDto = {
  id: 'prod-1',
  slug: 'mealprep-concierge',
  name: 'MealPrep Concierge',
  description: 'Weekly meal planning app',
  lifecycleState: 'ACTIVE',
  isLegacy: false,
  createdBy: 'founder-1',
  createdAt: NOW,
  updatedAt: NOW
};

const SAMPLE_PROFILE: ArchitecturePolicyProfileTemplateDto = {
  profileKind: 'lightweight-layered',
  name: 'Lightweight Layered',
  summary: 'Simple layered structure',
  recommendedFor: 'New apps',
  authorityClassification: 'suggested-template-proposal',
  defaultRationale: 'Default',
  defaultSpecification: {
    applicability: { targetModes: ['greenfield'], scopeSummary: 'Default' },
    decisions: {
      deploymentTopology: 'modular-monolith',
      architecturalLayering: 'lightweight-layered',
      domainModelingIntensity: 'pragmatic-ddd'
    },
    normativeRules: [
      {
        key: 'r1',
        category: 'dependency-direction',
        statement: 'Keep handlers thin',
        rationale: 'Clarity',
        materiality: 'material'
      }
    ],
    dependencyDirection: {
      summary: 'Inward',
      allowedDirections: ['app -> domain'],
      forbiddenDirections: ['domain -> app']
    },
    allowedCrossModuleInteractions: {
      summary: 'Public API',
      allowedPatterns: ['exports'],
      forbiddenPatterns: ['internals']
    },
    domainPurity: {
      summary: 'Pure domain',
      pureModules: ['domain'],
      prohibitedDependenciesInDomain: ['http']
    },
    compositionRoot: {
      summary: 'Root',
      assemblyRules: ['Wire at startup']
    },
    testAndValidationObligations: {
      summary: 'Unit tests',
      requiredChecks: ['Unit tests'],
      boundaryVerificationRequired: true
    },
    explicitNonGoals: []
  }
};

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
  get options() {
    return this.children.filter(
      (c): c is FakeElement => c instanceof FakeElement && c.tagName === 'OPTION'
    );
  }
  constructor(name = 'div') {
    this.nodeName = name.toUpperCase();
    this.tagName = name.toUpperCase();
  }
  setAttribute(k: string, v: string) {
    this.attributes.set(k, String(v));
  }
  getAttribute(k: string) {
    return this.attributes.get(k) ?? null;
  }
  removeAttribute(k: string) {
    this.attributes.delete(k);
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

function collectText(root: FakeElement | { nodeType: number; textContent: string }): string {
  if (!(root instanceof FakeElement)) {
    return root.textContent ?? '';
  }
  return [root.textContent, ...root.children.map((c) => collectText(c))].filter(Boolean).join(' ');
}

function getReactProps(el: FakeElement): Record<string, unknown> {
  const key = Object.keys(el).find((k) => k.startsWith('__reactProps$'));
  return key ? ((el as unknown as Record<string, Record<string, unknown>>)[key] ?? {}) : {};
}

describe('GuidedStep1UploadSetup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockListArchitecturePolicyProfiles.mockResolvedValue({ profiles: [SAMPLE_PROFILE] });
    mockListSources.mockResolvedValue({ sources: [] });
    mockListDesignArtifacts.mockResolvedValue({ artifacts: [] });
    mockListRepositories.mockResolvedValue({ repositories: [] });
    mockListRepositorySnapshots.mockResolvedValue({ snapshots: [] });
    mockListProductArchitecturePolicies.mockResolvedValue({ policies: [] });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders QuickStart card when no productId is set and disables CTA with hint', () => {
    const html = renderToStaticMarkup(
      React.createElement(GuidedStep1UploadSetup, {
        products: [SAMPLE_PRODUCT],
        initiatives: [],
        onProjectSelected: vi.fn(),
        onSetupChanged: vi.fn(),
        onAdvanceToStep2: vi.fn(),
        onSwitchToAdvanced: vi.fn()
      })
    );

    expect(html).toContain('data-testid="project-quickstart-card"');
    expect(html).toContain('data-testid="step1-item-sources"');
    expect(html).toContain('data-testid="step1-item-designs"');
    expect(html).toContain('data-testid="step1-item-repository"');
    expect(html).toContain('data-testid="step1-item-stack"');
    expect(html).toContain('data-testid="step1-analyze-disabled-hint"');
    expect(html).toContain('Start a new project or resume an existing one');
    expect(html).not.toContain('data-testid="step1-technical-details"');
  });

  it('toggles stack chips, saves & approves Architecture Policy, and toggles technical details', async () => {
    const doc = setupFakeDom();
    const createdPolicy: ProductArchitecturePolicyDto = {
      id: 'pol-1',
      productId: 'prod-1',
      slug: 'stack-preferences',
      name: 'Tech Stack Preferences',
      lifecycleState: 'ACTIVE',
      latestRevisionNumber: 1,
      createdBy: 'founder-1',
      createdAt: NOW,
      updatedAt: NOW
    };
    const createdRevision: ArchitecturePolicyRevisionDto = {
      id: 'rev-1',
      policyId: 'pol-1',
      productId: 'prod-1',
      revisionNumber: 1,
      profileKind: 'lightweight-layered',
      status: 'DRAFT',
      authorityClassification: 'founder-approved-policy',
      specification: SAMPLE_PROFILE.defaultSpecification,
      rationale: 'Saved',
      policyDigest: DIGEST,
      createdBy: 'founder-1',
      createdAt: NOW
    };
    mockCreateArchitecturePolicy.mockResolvedValue({
      policy: createdPolicy,
      revision: createdRevision,
      replayed: false
    });
    mockApproveArchitecturePolicyRevision.mockResolvedValue({
      policy: { ...createdPolicy, activeApprovedRevisionId: 'rev-1' },
      revision: { ...createdRevision, status: 'APPROVED' },
      replayed: false
    });

    const container = doc.createElement('div');
    const root = ReactDOM.createRoot(container as unknown as HTMLElement);
    const onSetupChanged = vi.fn();

    await act(async () => {
      root.render(
        React.createElement(GuidedStep1UploadSetup, {
          productId: 'prod-1',
          initiativeId: 'init-1',
          products: [SAMPLE_PRODUCT],
          initiatives: [],
          onProjectSelected: vi.fn(),
          onSetupChanged,
          onAdvanceToStep2: vi.fn(),
          onSwitchToAdvanced: vi.fn()
        })
      );
    });

    const chipBtn = findByTestId(container, 'step1-stack-chip-nextjs-tailwind');
    const saveBtn = findByTestId(container, 'step1-stack-save-btn');
    const techToggle = findByTestId(container, 'step1-toggle-technical-details');
    expect(chipBtn).not.toBeNull();
    expect(saveBtn).not.toBeNull();
    expect(findByTestId(container, 'step1-technical-details')).toBeNull();

    await act(async () => {
      (getReactProps(chipBtn!).onClick as () => void)();
    });

    await act(async () => {
      await (getReactProps(saveBtn!).onClick as () => Promise<void>)();
    });

    expect(mockCreateArchitecturePolicy).toHaveBeenCalledWith(
      'prod-1',
      expect.objectContaining({
        slug: 'stack-preferences',
        specification: expect.objectContaining({
          decisions: expect.objectContaining({
            stackConstraints: expect.objectContaining({
              frameworks: ['Next.js', 'Tailwind CSS']
            })
          })
        })
      })
    );
    expect(mockApproveArchitecturePolicyRevision).toHaveBeenCalledWith(
      'prod-1',
      'pol-1',
      'rev-1',
      expect.objectContaining({ expectedPolicyDigest: DIGEST })
    );
    expect(onSetupChanged).toHaveBeenCalled();

    await act(async () => {
      (getReactProps(techToggle!).onClick as () => void)();
    });
    expect(findByTestId(container, 'step1-technical-details')).not.toBeNull();

    await act(async () => {
      root.unmount();
    });
  });

  it('enables Analyze CTA when source exists, advances to Step 2 on success, and surfaces errors on failure', async () => {
    const doc = setupFakeDom();
    const source: SourceSummaryDto = {
      id: 'src-1',
      sourceType: 'knowledge-document',
      scope: { kind: 'initiative', productId: 'prod-1', initiativeId: 'init-1' },
      title: 'Product Brief',
      category: 'feature-intent',
      lifecycleState: 'ACTIVE',
      revisionCount: 1,
      createdAt: NOW,
      updatedAt: NOW
    };
    mockListSources.mockResolvedValue({ sources: [source] });
    mockStartDiscoverySession.mockResolvedValueOnce({
      session: { id: 'sess-99' },
      job: { id: 'job-77' }
    });

    const container = doc.createElement('div');
    const root = ReactDOM.createRoot(container as unknown as HTMLElement);
    const onAdvanceToStep2 = vi.fn();
    const onSetupChanged = vi.fn();

    await act(async () => {
      root.render(
        React.createElement(GuidedStep1UploadSetup, {
          productId: 'prod-1',
          initiativeId: 'init-1',
          products: [SAMPLE_PRODUCT],
          initiatives: [],
          onProjectSelected: vi.fn(),
          onSetupChanged,
          onAdvanceToStep2,
          onSwitchToAdvanced: vi.fn()
        })
      );
    });

    const ctaBtn = findByTestId(container, 'step1-analyze-cta');
    expect(ctaBtn).not.toBeNull();
    expect(ctaBtn!.getAttribute('disabled')).toBeNull();

    await act(async () => {
      await (getReactProps(ctaBtn!).onClick as () => Promise<void>)();
    });

    expect(mockStartDiscoverySession).toHaveBeenCalledWith(
      'prod-1',
      expect.objectContaining({
        initiativeId: 'init-1',
        requiredSourceIds: ['src-1']
      })
    );
    expect(onAdvanceToStep2).toHaveBeenCalledWith('sess-99', 'job-77');

    // Error handling case
    mockStartDiscoverySession.mockRejectedValueOnce(new Error('Discovery service unavailable'));
    await act(async () => {
      await (getReactProps(ctaBtn!).onClick as () => Promise<void>)();
    });

    const errBanner = findByTestId(container, 'step1-analyze-error');
    expect(errBanner).not.toBeNull();
    expect(collectText(errBanner!)).toContain('Discovery service unavailable');

    await act(async () => {
      root.unmount();
    });
  });

  it('refreshes parent state when policy creation succeeds but approval fails', async () => {
    const doc = setupFakeDom();
    const createdPolicy = {
      id: 'pol-1',
      productId: 'prod-1',
      slug: 'stack-preferences',
      name: 'Tech Stack Preferences',
      profileKind: 'lightweight-layered' as const,
      lifecycleState: 'ACTIVE' as const,
      latestRevisionNumber: 1,
      createdAt: NOW,
      updatedAt: NOW
    };
    const createdRevision = {
      id: 'rev-1',
      policyId: 'pol-1',
      productId: 'prod-1',
      revisionNumber: 1,
      profileKind: 'lightweight-layered' as const,
      status: 'DRAFT' as const,
      authorityClassification: 'founder-approved-policy' as const,
      specification: SAMPLE_PROFILE.defaultSpecification,
      rationale: 'Saved',
      policyDigest: DIGEST,
      createdBy: 'founder-1',
      createdAt: NOW
    };
    mockCreateArchitecturePolicy.mockResolvedValueOnce({
      policy: createdPolicy,
      revision: createdRevision,
      replayed: false
    });
    mockApproveArchitecturePolicyRevision.mockRejectedValueOnce(
      new Error('Transient approval error')
    );

    const container = doc.createElement('div');
    const root = ReactDOM.createRoot(container as unknown as HTMLElement);
    const onSetupChanged = vi.fn();

    await act(async () => {
      root.render(
        React.createElement(GuidedStep1UploadSetup, {
          productId: 'prod-1',
          initiativeId: 'init-1',
          products: [SAMPLE_PRODUCT],
          initiatives: [],
          onProjectSelected: vi.fn(),
          onSetupChanged,
          onAdvanceToStep2: vi.fn(),
          onSwitchToAdvanced: vi.fn()
        })
      );
    });

    const chipBtn = findByTestId(container, 'step1-stack-chip-nextjs-tailwind');
    const saveBtn = findByTestId(container, 'step1-stack-save-btn');
    expect(chipBtn).not.toBeNull();
    expect(saveBtn).not.toBeNull();

    await act(async () => {
      (getReactProps(chipBtn!).onClick as () => void)();
    });

    await act(async () => {
      await (getReactProps(saveBtn!).onClick as () => Promise<void>)();
    });

    expect(mockCreateArchitecturePolicy).toHaveBeenCalledTimes(1);
    expect(mockApproveArchitecturePolicyRevision).toHaveBeenCalledTimes(1);
    expect(onSetupChanged).toHaveBeenCalledTimes(1);
    expect(collectText(container)).toContain('Transient approval error');

    await act(async () => {
      root.unmount();
    });
  });
});
