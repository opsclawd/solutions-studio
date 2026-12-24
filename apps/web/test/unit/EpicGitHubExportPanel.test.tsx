import React from 'react';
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
});
