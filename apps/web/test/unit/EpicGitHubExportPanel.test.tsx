import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EpicCompilationCandidateDto } from '@solutions-studio/contracts';
import { createInstant } from '@solutions-studio/domain';
import { EpicGitHubExportPanel } from '../../src/features/epic/components/EpicGitHubExportPanel';
import {
  executeEpicExport,
  getEpicExportStaleness,
  listEpicExportRuns,
  previewEpicExport
} from '../../src/features/epic/api/epicCompilationApi';
import { setAuthToken } from '../../src/features/auth/tokenStore';
import { getOrchestratorBaseUrl } from '../../src/features/review/api/config';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const DIGEST_C = 'c'.repeat(64);

function makeCandidate(): EpicCompilationCandidateDto {
  return {
    id: 'cand-149',
    productId: 'prod-149',
    initiativeId: 'init-149',
    candidateVersion: 1,
    jobId: 'job-149',
    originKind: 'roadmap-epic',
    lifecycleStatus: 'compiled-ready',
    inputManifest: {
      productId: 'prod-149',
      initiativeId: 'init-149',
      originKind: 'roadmap-epic',
      approvedBaselineId: 'base-149',
      approvedBaselineDigest: DIGEST_A,
      pinnedSourceRevisions: [],
      pinnedDecisionRevisions: [],
      target: {
        mode: 'registered-execution',
        targetStatus: 'pinned-verified',
        repositoryId: 'repo-1',
        repositorySlug: 'acme/repo',
        repositorySnapshotId: 'snap-1',
        commitSha: '1234567890abcdef1234567890abcdef12345678',
        repositorySnapshotManifestDigest: DIGEST_A
      },
      designBranch: { mode: 'no-design', required: false },
      inputDigest: DIGEST_A,
      stageInputDigests: {
        'behavioral-spec': DIGEST_A,
        'architecture-foundation': DIGEST_A,
        'shared-solution-design': DIGEST_A,
        'conditional-artifacts': DIGEST_A,
        'story-decomposition': DIGEST_A,
        'independent-review': DIGEST_A,
        'assemble-handoff-candidate': DIGEST_A
      }
    } as EpicCompilationCandidateDto['inputManifest'],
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
    approvalStatus: 'approved',
    candidateDigest: DIGEST_A,
    createdAt: NOW,
    updatedAt: NOW,
    version: 1,
    createdBy: 'actor-founder'
  };
}

describe('EpicGitHubExportPanel & epic export API (#149)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setAuthToken(null);
  });

  it('renders authorized GitHub issue export controls', () => {
    const html = renderToStaticMarkup(
      <EpicGitHubExportPanel
        productId="prod-149"
        initiativeId="init-149"
        candidate={makeCandidate()}
      />
    );
    expect(html).toContain('Authorized GitHub Issue Export');
    expect(html).toContain('Preview Epic Export');
    expect(html).toContain('Check Remote Staleness');
  });

  it('calls preview, execute, runs, and staleness endpoints with scoped product header', async () => {
    setAuthToken('test-jwt');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true })
    });
    vi.stubGlobal('fetch', fetchMock);
    const base = getOrchestratorBaseUrl();

    await previewEpicExport('prod-149', 'init-149', 'cand-149', {});
    expect(fetchMock).toHaveBeenCalledWith(
      `${base}/api/products/prod-149/initiatives/init-149/epic-compilation/candidates/cand-149/export/preview`,
      expect.objectContaining({ method: 'POST' })
    );

    await executeEpicExport('prod-149', 'init-149', 'cand-149', {
      expectedCandidateDigest: DIGEST_A,
      expectedDisclosurePreviewDigest: DIGEST_B,
      operationMode: 'authorized-update',
      updateRationale: 'Sync after approved revision',
      expectedConflictPreviewDigest: DIGEST_C,
      acknowledgeExternalConflicts: true
    });
    expect(fetchMock).toHaveBeenCalledWith(
      `${base}/api/products/prod-149/initiatives/init-149/epic-compilation/candidates/cand-149/export/execute`,
      expect.objectContaining({ method: 'POST' })
    );

    await listEpicExportRuns('prod-149', 'init-149', 'cand-149');
    expect(fetchMock).toHaveBeenCalledWith(
      `${base}/api/products/prod-149/initiatives/init-149/epic-compilation/candidates/cand-149/export/runs`,
      expect.objectContaining({ method: 'GET' })
    );

    await getEpicExportStaleness('prod-149', 'init-149', 'cand-149', { inspectRemote: true });
    expect(fetchMock).toHaveBeenCalledWith(
      `${base}/api/products/prod-149/initiatives/init-149/epic-compilation/candidates/cand-149/export/staleness?inspectRemote=true`,
      expect.objectContaining({ method: 'GET' })
    );
  });

  it('renders post-export Generate v1 Batch Manifest CTA, copies CLI command, and notifies parent callbacks', async () => {
    class FakeElement {
      nodeType = 1;
      nodeName: string;
      tagName: string;
      textContent = '';
      style: Record<string, string> = {};
      attributes = new Map<string, string>();
      children: (FakeElement | { nodeType: number; textContent: string })[] = [];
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
    const findByTestId = (root: FakeElement, id: string): FakeElement | null => {
      if (root.getAttribute('data-testid') === id) return root;
      for (const child of root.children) {
        if (child instanceof FakeElement) {
          const found = findByTestId(child, id);
          if (found) return found;
        }
      }
      return null;
    };
    const getText = (node: FakeElement | { nodeType: number; textContent: string }): string => {
      if (!(node instanceof FakeElement)) return node.textContent;
      if (node.children.length === 0) return node.textContent;
      return node.children.map(getText).join('');
    };
    const getReactProps = (el: FakeElement): Record<string, unknown> | undefined => {
      const key = Object.keys(el).find((k) => k.startsWith('__reactProps$'));
      return key ? (el as unknown as Record<string, Record<string, unknown>>)[key] : undefined;
    };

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
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('window', {
      addEventListener: () => {},
      removeEventListener: () => {},
      document: doc,
      HTMLIFrameElement: class extends FakeElement {}
    });
    vi.stubGlobal('document', doc);
    vi.stubGlobal('HTMLElement', FakeElement);
    vi.stubGlobal('Element', FakeElement);
    vi.stubGlobal('navigator', { clipboard: { writeText: writeTextMock } });
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);

    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/export/runs')) {
        return new Response(
          JSON.stringify({
            runs: [
              {
                id: 'run-1',
                status: 'completed',
                allRequiredMappingsVerified: true,
                createdCount: 2,
                updatedCount: 0,
                reconciledCount: 0,
                unchangedCount: 0,
                skippedCount: 0,
                blockedCount: 0,
                failedCount: 0,
                items: []
              }
            ]
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/batch-manifest/generate')) {
        return new Response(
          JSON.stringify({
            record: {
              id: 'man-1',
              manifestVersion: 1,
              manifest: {
                command: {
                  command: 'ai-sdlc batch --manifest manifest-v1.json'
                }
              }
            }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const onUpdated = vi.fn();
    const onExportCompleted = vi.fn();
    const container = new FakeElement('div');
    (container as unknown as { ownerDocument: unknown }).ownerDocument = doc;
    const root = ReactDOM.createRoot(container as unknown as Element);

    await act(async () => {
      root.render(
        <EpicGitHubExportPanel
          productId="prod-149"
          initiativeId="init-149"
          candidate={makeCandidate()}
          onUpdated={onUpdated}
          onExportCompleted={onExportCompleted}
        />
      );
    });

    const ctaBanner = findByTestId(container, 'post-export-batch-manifest-cta');
    expect(ctaBanner).not.toBeNull();

    const generateBtn = findByTestId(container, 'post-export-generate-copy-manifest-btn');
    expect(generateBtn).not.toBeNull();
    const onClick = getReactProps(generateBtn!)?.onClick as (() => void) | undefined;
    expect(typeof onClick).toBe('function');

    await act(async () => {
      onClick?.();
    });

    expect(writeTextMock).toHaveBeenCalledWith('ai-sdlc batch --manifest manifest-v1.json');
    expect(onUpdated).toHaveBeenCalledTimes(1);
    expect(onExportCompleted).toHaveBeenCalledTimes(1);

    const commandBox = findByTestId(container, 'post-export-generated-manifest-command');
    expect(commandBox).not.toBeNull();
    expect(getText(commandBox!)).toContain('ai-sdlc batch --manifest manifest-v1.json');
    expect(getText(commandBox!)).toContain('Generated v1 and copied CLI command to clipboard');

    await act(async () => {
      root.unmount();
    });
  });
});
