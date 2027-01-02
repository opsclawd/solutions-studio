import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  EpicCompilationReadinessReportDto,
  GreenfieldSeedEvidenceDto,
  RegisteredRepositoryDto
} from '@solutions-studio/contracts';
import { createInstant } from '@solutions-studio/domain';
import { ArchitectureFoundationPanel } from '../../src/features/epic/components/ArchitectureFoundationPanel';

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

function getAllButtons(root: FakeElement): FakeElement[] {
  const out: FakeElement[] = [];
  if (root.tagName === 'BUTTON') out.push(root);
  for (const child of root.children) {
    if (child instanceof FakeElement) out.push(...getAllButtons(child));
  }
  return out;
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

const READINESS: EpicCompilationReadinessReportDto = {
  status: 'planning-only',
  isExecutionReady: false,
  isPlanningOnly: true,
  isPlanningDownloadable: true,
  canApproveForExecution: false,
  blockers: [],
  evaluatedAt: NOW
};

const REPOS: readonly RegisteredRepositoryDto[] = [
  {
    id: 'repo-1',
    productId: 'prod-1',
    repositorySlug: 'acme/greenfield-app',
    defaultBranch: 'main',
    status: 'ACTIVE',
    provider: 'github',
    accessMode: 'read-only',
    registeredAt: NOW,
    registeredBy: 'actor-founder'
  }
];

describe('ArchitectureFoundationPanel greenfield onboarding UI (#243)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('loads CI check suggestions from snapshot workflows, populates input on pill click, and toggles mutually exclusive branch-protection vs free-tier attestation', async () => {
    const doc = setupFakeDom();
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/repositories/repo-1/snapshots')) {
        return new Response(JSON.stringify({ snapshots: [{ id: 'snap-1' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      if (url.endsWith('/repositories/repo-1/snapshots/snap-1')) {
        return new Response(
          JSON.stringify({
            snapshot: {
              id: 'snap-1',
              manifest: {
                workspaceProfile: {
                  ciWorkflows: [
                    {
                      path: '.github/workflows/ci.yml',
                      provisionsPostgres: false,
                      provisionsPlaywright: false,
                      workflowName: 'CI',
                      jobNames: ['verify'],
                      suggestedCheckNames: ['verify', 'CI / verify']
                    }
                  ]
                }
              }
            }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/seed-evidence') && init?.method === 'POST') {
        return new Response(JSON.stringify({ evidence: { id: 'seed-1' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const onUpdated = vi.fn();
    const container = new FakeElement('div');
    (container as unknown as { ownerDocument: unknown }).ownerDocument = doc;
    const root = ReactDOM.createRoot(container as unknown as Element);

    await act(async () => {
      root.render(
        <ArchitectureFoundationPanel
          productId="prod-1"
          initiativeId="init-1"
          candidateId="cand-1"
          candidateReadiness={READINESS}
          isGreenfieldPlanningOnly={true}
          repositories={REPOS}
          onUpdated={onUpdated}
        />
      );
    });

    const suggestions = findByTestId(container, 'seed-ci-check-suggestions');
    expect(suggestions).not.toBeNull();
    const suggestionButtons = getAllButtons(suggestions!);
    expect(suggestionButtons.map(getText)).toEqual(['verify', 'CI / verify']);

    // Click 'CI / verify' suggestion pill
    await act(async () => {
      (getReactProps(suggestionButtons[1]!)?.onClick as (() => void) | undefined)?.();
    });

    const checkInput = findByTestId(container, 'seed-ci-check-name');
    expect(getReactProps(checkInput!)?.value).toBe('CI / verify');

    // Toggle branch protection configured -> true, then free-tier attestation -> true (mutually exclusive)
    const configuredCb = findByTestId(container, 'seed-branch-protection-configured')!;
    const freeTierCb = findByTestId(container, 'seed-branch-protection-free-tier-attestation')!;

    await act(async () => {
      (
        getReactProps(configuredCb)?.onChange as
          ((e: { target: { checked: boolean } }) => void) | undefined
      )?.({ target: { checked: true } });
    });
    expect(getReactProps(configuredCb)?.checked).toBe(true);
    expect(getReactProps(freeTierCb)?.checked).toBe(false);

    await act(async () => {
      (
        getReactProps(freeTierCb)?.onChange as
          ((e: { target: { checked: boolean } }) => void) | undefined
      )?.({ target: { checked: true } });
    });
    expect(getReactProps(configuredCb)?.checked).toBe(false);
    expect(getReactProps(freeTierCb)?.checked).toBe(true);

    // Submit seed evidence and verify payload carries free-tier attestation mode
    const recordBtn = findByTestId(container, 'seed-step-2-record-evidence')!;
    await act(async () => {
      (getReactProps(recordBtn)?.onClick as (() => void) | undefined)?.();
    });

    const postCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).endsWith('/seed-evidence') &&
        (init as RequestInit | undefined)?.method === 'POST'
    );
    expect(postCall).toBeDefined();
    const sentBody = JSON.parse(String((postCall![1] as RequestInit).body));
    expect(sentBody.ciRequiredCheckName).toBe('CI / verify');
    expect(sentBody.branchProtectionConfigured).toBe(false);
    expect(sentBody.branchProtectionAttestationMode).toBe('private-repo-free-tier-unavailable');
    expect(onUpdated).toHaveBeenCalledTimes(1);

    await act(async () => {
      root.unmount();
    });
  });

  it('displays explicit waiver notice in Verified Seed Evidence banner when free-tier attestation was used', async () => {
    const doc = setupFakeDom();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ snapshots: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      )
    );

    const seedEvidence: GreenfieldSeedEvidenceDto = {
      id: 'seed-free-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      observedFacts: {
        repositoryId: 'repo-1',
        repositorySlug: 'acme/greenfield-app',
        commitSha: '1234567890abcdef1234567890abcdef12345678',
        repositorySnapshotId: 'snap-1',
        manifestDigest: DIGEST_A,
        observedFiles: ['package.json'],
        observedLockfilePresent: true,
        observedTestFilePresent: true,
        observedBoundaryConfigPresent: true
      },
      gateRunEvidence: {
        build: { command: 'pnpm build', passed: true, executedAt: NOW, summary: 'Build passed' },
        lint: { command: 'pnpm lint', passed: true, executedAt: NOW, summary: 'Lint passed' },
        typecheck: {
          command: 'pnpm typecheck',
          passed: true,
          executedAt: NOW,
          summary: 'Typecheck passed'
        },
        test: {
          command: 'pnpm test',
          passed: true,
          executedAt: NOW,
          summary: '4 tests passed',
          executedTestCount: 4
        },
        boundaryCheck: {
          command: 'pnpm boundaries',
          passed: true,
          executedAt: NOW,
          summary: 'Boundaries passed'
        },
        boundaryViolationSmokeTest: {
          deliberateViolationCommand: 'pnpm boundaries --smoke',
          deliberateViolationFailedAsExpected: true,
          restoredSeedPassed: true,
          summary: 'Smoke verified'
        }
      },
      operatorAttestation: {
        attestedBy: 'actor-founder',
        attestedAt: NOW,
        actorType: 'human',
        ciWorkflowConfigured: true,
        ciRequiredCheckName: 'CI / verify',
        branchProtectionConfigured: false,
        branchProtectionAttestationMode: 'private-repo-free-tier-unavailable',
        requiredSdlcLabelsPresent: true,
        cleanWorkingTreeVerified: true,
        repositoryRegisteredInSdlc: true
      },
      evidenceLimitations: 'Branch protection unavailable on GitHub Free private repo',
      recordedAt: NOW,
      seedEvidenceDigest: DIGEST_A
    };

    const container = new FakeElement('div');
    (container as unknown as { ownerDocument: unknown }).ownerDocument = doc;
    const root = ReactDOM.createRoot(container as unknown as Element);

    await act(async () => {
      root.render(
        <ArchitectureFoundationPanel
          productId="prod-1"
          initiativeId="init-1"
          candidateId="cand-1"
          candidateReadiness={READINESS}
          latestSeedEvidence={seedEvidence}
          repositories={REPOS}
          onUpdated={vi.fn()}
        />
      );
    });

    const banner = findByTestId(container, 'verified-seed-evidence-banner');
    expect(banner).not.toBeNull();
    expect(getText(banner!)).toContain('GitHub Free private repo (HTTP 403');

    await act(async () => {
      root.unmount();
    });
  });
});
