import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EpicCompilationCandidateDto } from '@solutions-studio/contracts';
import { createInstant } from '@solutions-studio/domain';
import { EpicSdlcBatchManifestPanel } from '../../src/features/epic/components/EpicSdlcBatchManifestPanel';
import {
  generateSdlcBatchManifest,
  listSdlcBatchManifests,
  previewSdlcBatchManifest
} from '../../src/features/epic/api/epicCompilationApi';
import { setAuthToken } from '../../src/features/auth/tokenStore';
import { getOrchestratorBaseUrl } from '../../src/features/review/api/config';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const DIGEST_C = 'c'.repeat(64);

function makeCandidate(): EpicCompilationCandidateDto {
  return {
    id: 'cand-150',
    productId: 'prod-150',
    initiativeId: 'init-150',
    candidateVersion: 1,
    jobId: 'job-150',
    originKind: 'roadmap-epic',
    lifecycleStatus: 'compiled-ready',
    inputManifest: {
      productId: 'prod-150',
      initiativeId: 'init-150',
      originKind: 'roadmap-epic',
      approvedBaselineId: 'base-150',
      approvedBaselineDigest: DIGEST_A,
      pinnedSourceRevisions: [],
      pinnedDecisionRevisions: [],
      target: {
        mode: 'registered-execution',
        targetStatus: 'pinned-verified',
        repositoryId: 'repo-1',
        repositorySlug: 'opsclawd/solutions-studio',
        repositorySnapshotId: 'snap-1',
        commitSha: '1234567890abcdef1234567890abcdef12345678',
        repositorySnapshotManifestDigest: DIGEST_A,
        branch: 'main',
        architectureOrigin: 'brownfield'
      },
      designBranch: {
        mode: 'no-design',
        required: false
      },
      inputDigest: DIGEST_A,
      stageInputDigests: {}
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
    candidateDigest: DIGEST_B,
    createdAt: NOW,
    createdBy: 'actor-1',
    updatedAt: NOW,
    version: 1
  };
}

describe('EpicSdlcBatchManifestPanel & API client', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setAuthToken(null);
  });

  it('renders panel controls, override inputs, and operator notice', () => {
    const html = renderToStaticMarkup(
      <EpicSdlcBatchManifestPanel
        productId="prod-150"
        initiativeId="init-150"
        candidate={makeCandidate()}
      />
    );

    expect(html).toContain('SDLC Release Batch Manifest');
    expect(html).toContain('Preview Batch Manifest');
    expect(html).toContain('Generate Versioned Manifest');
    expect(html).toContain('Optional --repo-id override');
    expect(html).toContain('Optional --source-branch override');
    expect(html).toContain('Solutions Studio never executes SDLC or repository seeding');
  });

  it('calls preview, generate, and list batch manifest endpoints with product scope header', async () => {
    setAuthToken('test-token');
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/batch-manifest/preview')) {
        return new Response(
          JSON.stringify({
            productId: 'prod-150',
            initiativeId: 'init-150',
            candidateId: 'cand-150',
            candidateVersion: 1,
            candidateDigest: DIGEST_B,
            handoffPackageDigest: DIGEST_C,
            isReadyForBatchExecution: false,
            blockers: [
              {
                code: 'PARTIAL_EXPORT',
                message: 'Story STORY-1 has not been exported to GitHub'
              }
            ],
            warnings: []
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/batch-manifest/generate')) {
        return new Response(
          JSON.stringify({
            code: 'SDLC_BATCH_MANIFEST_BLOCKED',
            message: 'Blocked'
          }),
          { status: 422, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ manifests: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    });

    vi.stubGlobal('fetch', fetchMock);

    const preview = await previewSdlcBatchManifest('prod-150', 'init-150', 'cand-150', {
      repoId: 'opsclawd/solutions-studio',
      sourceBranch: 'main'
    });
    expect(preview.isReadyForBatchExecution).toBe(false);
    expect(preview.blockers[0]?.code).toBe('PARTIAL_EXPORT');

    const listed = await listSdlcBatchManifests('prod-150', 'init-150', 'cand-150', {
      inspectRemote: true
    });
    expect(listed.manifests).toEqual([]);

    await expect(
      generateSdlcBatchManifest('prod-150', 'init-150', 'cand-150', {})
    ).rejects.toThrow();

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `${getOrchestratorBaseUrl()}/api/products/prod-150/initiatives/init-150/epic-compilation/candidates/cand-150/batch-manifest/preview`
    );
  });
});
