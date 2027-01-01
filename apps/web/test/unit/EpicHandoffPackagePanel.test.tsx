import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EpicCompilationCandidateDto } from '@solutions-studio/contracts';
import { createInstant } from '@solutions-studio/domain';
import { EpicHandoffPackagePanel } from '../../src/features/epic/components/EpicHandoffPackagePanel';
import {
  downloadEpicHandoffPackageArchive,
  downloadPlanningOnlyPackageArchive,
  previewSdlcGitHubIssues
} from '../../src/features/epic/api/epicCompilationApi';
import { setAuthToken } from '../../src/features/auth/tokenStore';
import { getOrchestratorBaseUrl } from '../../src/features/review/api/config';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const DIGEST_A = 'a'.repeat(64);

function makeCandidate(isPlanningOnly: boolean): EpicCompilationCandidateDto {
  return {
    id: 'cand-147',
    productId: 'prod-147',
    initiativeId: 'init-147',
    candidateVersion: 1,
    jobId: 'job-147',
    originKind: 'roadmap-epic',
    lifecycleStatus: isPlanningOnly ? 'compiled-planning-only' : 'compiled-ready',
    inputManifest: {
      productId: 'prod-147',
      initiativeId: 'init-147',
      originKind: 'roadmap-epic',
      approvedBaselineId: 'base-147',
      approvedBaselineDigest: DIGEST_A,
      pinnedSourceRevisions: [],
      pinnedDecisionRevisions: [],
      target: isPlanningOnly
        ? {
            mode: 'greenfield-planning-only',
            targetStatus: 'prospective-unseeded',
            prospectiveRepositorySlug: 'greenfield-app'
          }
        : {
            mode: 'registered-execution',
            targetStatus: 'pinned-verified',
            repositoryId: 'repo-1',
            repositorySlug: 'org/repo',
            repositorySnapshotId: 'snap-1',
            commitSha: '1234567890abcdef1234567890abcdef12345678',
            snapshotManifestDigest: DIGEST_A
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
      status: isPlanningOnly ? 'planning-only' : 'execution-ready',
      isExecutionReady: !isPlanningOnly,
      isPlanningOnly,
      isPlanningDownloadable: true,
      canApproveForExecution: !isPlanningOnly,
      blockers: [],
      evaluatedAt: NOW
    },
    approvalStatus: 'unapproved',
    candidateDigest: DIGEST_A,
    createdAt: NOW,
    updatedAt: NOW,
    version: 1,
    createdBy: 'actor-1'
  } as EpicCompilationCandidateDto;
}

describe('EpicHandoffPackagePanel & Authenticated Download API (#147)', () => {
  afterEach(() => {
    setAuthToken(null);
    vi.unstubAllGlobals();
  });

  it('renders planning-only watermarked banner with button download control (not plain anchor href)', () => {
    const html = renderToStaticMarkup(
      React.createElement(EpicHandoffPackagePanel, {
        productId: 'prod-147',
        initiativeId: 'init-147',
        candidate: makeCandidate(true)
      })
    );
    expect(html).toContain('PLANNING-ONLY — NOT EXECUTION-READY');
    expect(html).toContain('data-testid="download-planning-only-bundle-link"');
    expect(html).toContain('<button');
    expect(html).not.toContain('<a data-testid="download-planning-only-bundle-link"');
  });

  it('sends authenticated Authorization and X-Product-Id headers to orchestrator base URL on archive downloads', async () => {
    setAuthToken('secret-jwt-token');
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(new Uint8Array([0x1f, 0x8b, 0x08]), {
          status: 200,
          headers: { 'Content-Type': 'application/gzip' }
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    const baseUrl = getOrchestratorBaseUrl().replace(/\/$/, '');

    const pkgBlob = await downloadEpicHandoffPackageArchive(
      'prod-147',
      'init-147',
      'cand-147',
      'ehp-1'
    );
    expect(pkgBlob.size).toBe(3);

    const planningBlob = await downloadPlanningOnlyPackageArchive(
      'prod-147',
      'init-147',
      'cand-147'
    );
    expect(planningBlob.size).toBe(3);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url1, init1] = fetchMock.mock.calls[0]!;
    expect(url1).toBe(
      `${baseUrl}/api/products/prod-147/initiatives/init-147/epic-compilation/candidates/cand-147/handoff-package/ehp-1/download`
    );
    const headers1 = new Headers(init1.headers);
    expect(headers1.get('Authorization')).toBe('Bearer secret-jwt-token');
    expect(headers1.get('X-Product-Id')).toBe('prod-147');

    const [url2, init2] = fetchMock.mock.calls[1]!;
    expect(url2).toBe(
      `${baseUrl}/api/products/prod-147/initiatives/init-147/epic-compilation/candidates/cand-147/handoff-package/planning-only/download`
    );
    const headers2 = new Headers(init2.headers);
    expect(headers2.get('Authorization')).toBe('Bearer secret-jwt-token');
    expect(headers2.get('X-Product-Id')).toBe('prod-147');
  });

  it('renders SDLC GitHub Issue Preview button and calls preview endpoint with auth headers', async () => {
    const html = renderToStaticMarkup(
      React.createElement(EpicHandoffPackagePanel, {
        productId: 'prod-147',
        initiativeId: 'init-147',
        candidate: makeCandidate(false)
      })
    );
    expect(html).toContain('data-testid="preview-sdlc-issues-button"');
    expect(html).toContain('SDLC GitHub Issue Preview');

    setAuthToken('secret-jwt-token');
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            rendererVersion: 'sdlc-github-issue/v1',
            productId: 'prod-147',
            initiativeId: 'init-147',
            candidateId: 'cand-147',
            candidateVersion: 1,
            candidateDigest: DIGEST_A,
            targetContainer: 'org/repo',
            isRenderableForExport: true,
            disclosurePreviewDigest: DIGEST_A,
            issues: [],
            blockers: []
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const preview = await previewSdlcGitHubIssues('prod-147', 'init-147', 'cand-147', {
      mode: 'preview'
    });
    expect(preview.rendererVersion).toBe('sdlc-github-issue/v1');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url] = fetchMock.mock.calls[0]!;
    expect(url).toContain('/sdlc-issues/preview');
  });

  it('hides external design locator form for no-design and shows it for design-first (required=false) and design-brief-return', () => {
    const noDesignHtml = renderToStaticMarkup(
      React.createElement(EpicHandoffPackagePanel, {
        productId: 'prod-147',
        initiativeId: 'init-147',
        candidate: makeCandidate(false)
      })
    );
    expect(noDesignHtml).not.toContain(
      'Advanced / Custom External Design Locator (manual override)'
    );

    const baseCandidate = makeCandidate(false);
    const designFirstCandidate: EpicCompilationCandidateDto = {
      ...baseCandidate,
      inputManifest: {
        ...baseCandidate.inputManifest,
        designBranch: { mode: 'design-first', required: false }
      }
    };
    const designFirstHtml = renderToStaticMarkup(
      React.createElement(EpicHandoffPackagePanel, {
        productId: 'prod-147',
        initiativeId: 'init-147',
        candidate: designFirstCandidate
      })
    );
    expect(designFirstHtml).toContain(
      'Advanced / Custom External Design Locator (manual override)'
    );

    const designBriefReturnCandidate: EpicCompilationCandidateDto = {
      ...baseCandidate,
      inputManifest: {
        ...baseCandidate.inputManifest,
        designBranch: { mode: 'design-brief-return', required: false }
      }
    };
    const designBriefReturnHtml = renderToStaticMarkup(
      React.createElement(EpicHandoffPackagePanel, {
        productId: 'prod-147',
        initiativeId: 'init-147',
        candidate: designBriefReturnCandidate
      })
    );
    expect(designBriefReturnHtml).toContain(
      'Advanced / Custom External Design Locator (manual override)'
    );
  });
});
