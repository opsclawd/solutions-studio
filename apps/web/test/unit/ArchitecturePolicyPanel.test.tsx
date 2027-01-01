import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  ArchitecturePolicyRevisionDto,
  ProductArchitecturePolicyDto
} from '@solutions-studio/contracts';
import { createInstant } from '@solutions-studio/domain';
import { ArchitecturePolicyPanel } from '../../src/features/products/components/ArchitecturePolicyPanel';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const DIGEST_A = 'a'.repeat(64);

class FakeElement {
  nodeType = 1;
  nodeName: string;
  tagName: string;
  textContent = '';
  style: Record<string, string> = {};
  attributes = new Map<string, string>();
  children: (FakeElement | { nodeType: number; textContent: string })[] = [];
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
  addEventListener() {}
  removeEventListener() {}
}

function setupFakeDom() {
  const doc = {
    nodeType: 9,
    nodeName: '#document',
    documentElement: new FakeElement('html'),
    createComment: () => ({ nodeType: 8 }),
    createElement: (name: string) => new FakeElement(name),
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

function findFirstForm(root: FakeElement): FakeElement | null {
  if (root.tagName === 'FORM') return root;
  for (const child of root.children) {
    if (child instanceof FakeElement) {
      const found = findFirstForm(child);
      if (found) return found;
    }
  }
  return null;
}

function getText(node: FakeElement | { nodeType: number; textContent: string }): string {
  if (!(node instanceof FakeElement)) return node.textContent;
  if (node.children.length === 0) return node.textContent;
  return node.children.map(getText).join('');
}

function getReactProps(el: FakeElement): Record<string, unknown> | undefined {
  const key = Object.keys(el).find((k) => k.startsWith('__reactProps$'));
  return key ? (el as unknown as Record<string, Record<string, unknown>>)[key] : undefined;
}

const POLICY: ProductArchitecturePolicyDto = {
  id: 'pol-1',
  productId: 'prod-1',
  slug: 'product-arch-policy',
  name: 'Product Architecture Policy',
  lifecycleState: 'ACTIVE',
  activeApprovedRevisionId: 'rev-1',
  latestRevisionNumber: 1,
  createdAt: NOW,
  updatedAt: NOW,
  createdBy: 'actor-founder'
};

const GREENFIELD_REVISION: ArchitecturePolicyRevisionDto = {
  id: 'rev-1',
  policyId: 'pol-1',
  productId: 'prod-1',
  revisionNumber: 1,
  profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
  status: 'APPROVED',
  authorityClassification: 'founder-approved-policy',
  policyDigest: DIGEST_A,
  rationale: 'Initial greenfield policy',
  createdAt: NOW,
  createdBy: 'actor-founder',
  specification: {
    applicability: {
      targetModes: ['greenfield'],
      scopeSummary: 'Greenfield repositories only'
    },
    decisions: {
      deploymentTopology: 'modular-monolith',
      architecturalLayering: 'clean-architecture',
      domainModelingIntensity: 'pragmatic-ddd'
    },
    normativeRules: [
      {
        key: 'arch.layers',
        category: 'layering',
        statement: 'Domain must not import infrastructure',
        rationale: 'Preserve inward dependencies',
        materiality: 'material'
      }
    ],
    conformanceExpectations: []
  }
} as unknown as ArchitecturePolicyRevisionDto;

describe('ArchitecturePolicyPanel greenfield-to-brownfield scope editing (#243)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('displays targetModes, shows greenfield-only guidance, and allows drafting a brownfield-inclusive revision without a custom rule', async () => {
    const doc = setupFakeDom();
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.includes('/architecture-policy-profiles')) {
        return new Response(JSON.stringify({ profiles: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      if (
        (url.endsWith('/architecture-policies') || url.includes('/architecture-policies?')) &&
        (!init?.method || init.method === 'GET')
      ) {
        return new Response(JSON.stringify({ policies: [POLICY] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      if (url.endsWith('/architecture-policies/pol-1')) {
        return new Response(
          JSON.stringify({
            policy: POLICY,
            revisions: [GREENFIELD_REVISION],
            exceptions: []
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/architecture-policies/pol-1/revisions') && init?.method === 'POST') {
        return new Response(JSON.stringify({ revision: GREENFIELD_REVISION }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const container = new FakeElement('div');
    (container as unknown as { ownerDocument: unknown }).ownerDocument = doc;
    const root = ReactDOM.createRoot(container as unknown as Element);

    await act(async () => {
      root.render(
        <ArchitecturePolicyPanel productId="prod-1" repositories={[]} initiatives={[]} />
      );
    });

    // Target modes displayed on revision card and greenfield-only guidance banner shown
    expect(getText(container)).toContain('Target Modes:');
    expect(getText(container)).toContain('greenfield');
    const guidance = findByTestId(container, 'policy-greenfield-scope-guidance');
    expect(guidance).not.toBeNull();

    // Click 'Draft Revision to Allow Brownfield'
    const draftBtn = findByTestId(container, 'draft-allow-brownfield-btn')!;
    await act(async () => {
      (getReactProps(draftBtn)?.onClick as (() => void) | undefined)?.();
    });

    const gfCheckbox = findByTestId(container, 'revision-target-mode-greenfield')!;
    const bfCheckbox = findByTestId(container, 'revision-target-mode-brownfield')!;
    expect(getReactProps(gfCheckbox)?.checked).toBe(true);
    expect(getReactProps(bfCheckbox)?.checked).toBe(true);

    // Submit the form without entering a custom rule statement
    const form = findFirstForm(container)!;
    await act(async () => {
      (
        getReactProps(form)?.onSubmit as ((e: { preventDefault: () => void }) => void) | undefined
      )?.({
        preventDefault: () => {}
      });
    });

    const postCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).endsWith('/architecture-policies/pol-1/revisions') &&
        (init as RequestInit | undefined)?.method === 'POST'
    );
    expect(postCall).toBeDefined();
    const sentBody = JSON.parse(String((postCall![1] as RequestInit).body));
    expect(sentBody.specification.applicability.targetModes).toEqual(['greenfield', 'brownfield']);
    expect(sentBody.specification.applicability.scopeSummary).toBe(
      'Greenfield and seeded brownfield product repositories'
    );
    expect(sentBody.specification.normativeRules).toHaveLength(1);

    await act(async () => {
      root.unmount();
    });
  });
});
