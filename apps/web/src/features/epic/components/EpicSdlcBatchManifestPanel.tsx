import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  EpicCompilationCandidateDto,
  PreviewSdlcBatchManifestResponseDto,
  SdlcBatchManifestWithFreshnessDto
} from '@solutions-studio/contracts';
import {
  downloadSdlcBatchManifestJson,
  generateSdlcBatchManifest,
  listSdlcBatchManifests,
  previewSdlcBatchManifest
} from '../api/epicCompilationApi';

interface EpicSdlcBatchManifestPanelProps {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidate: EpicCompilationCandidateDto;
  readonly refreshVersion?: number;
  readonly exportCompletedVersion?: number;
  readonly onUpdated?: () => void;
}

export function EpicSdlcBatchManifestPanel({
  productId,
  initiativeId,
  candidate,
  refreshVersion = 0,
  exportCompletedVersion = 0,
  onUpdated
}: EpicSdlcBatchManifestPanelProps) {
  const [preview, setPreview] = useState<PreviewSdlcBatchManifestResponseDto | null>(null);
  const [manifests, setManifests] = useState<readonly SdlcBatchManifestWithFreshnessDto[]>([]);
  const [repoIdOverride, setRepoIdOverride] = useState('');
  const [sourceBranchOverride, setSourceBranchOverride] = useState('');
  const [trackingIssueInput, setTrackingIssueInput] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const buildRequestParams = useCallback(() => {
    const trimmedRepo = repoIdOverride.trim();
    const trimmedBranch = sourceBranchOverride.trim();
    const trimmedTracking = trackingIssueInput.trim();
    if (trimmedTracking && !/^[1-9][0-9]*$/.test(trimmedTracking)) {
      return {
        ok: false as const,
        error: 'Tracking issue # must be a positive integer (e.g. 115).'
      };
    }
    const parsedTracking = trimmedTracking ? Number.parseInt(trimmedTracking, 10) : undefined;
    return {
      ok: true as const,
      params: {
        ...(trimmedRepo ? { repoId: trimmedRepo } : {}),
        ...(trimmedBranch ? { sourceBranch: trimmedBranch } : {}),
        ...(parsedTracking !== undefined ? { trackingIssueNumber: parsedTracking } : {}),
        inspectRemote: true
      }
    };
  }, [repoIdOverride, sourceBranchOverride, trackingIssueInput]);

  const loadManifests = useCallback(async () => {
    try {
      const res = await listSdlcBatchManifests(productId, initiativeId, candidate.id, {
        inspectRemote: true
      });
      setManifests(res.manifests);
    } catch {
      // May be empty or unavailable before export
    }
  }, [productId, initiativeId, candidate.id]);

  const hasLoadedPreviewRef = useRef(false);
  useEffect(() => {
    hasLoadedPreviewRef.current = preview !== null;
  }, [preview]);

  const buildRequestParamsRef = useRef(buildRequestParams);
  useEffect(() => {
    buildRequestParamsRef.current = buildRequestParams;
  }, [buildRequestParams]);

  useEffect(() => {
    setPreview(null);
    setError(null);
    setCopiedId(null);
    void loadManifests();
  }, [candidate.id, loadManifests]);

  const lastHandledRefreshVersionRef = useRef(refreshVersion);
  const lastHandledExportCompletedVersionRef = useRef(exportCompletedVersion);

  useEffect(() => {
    const refreshChanged = refreshVersion !== lastHandledRefreshVersionRef.current;
    const exportCompletedChanged =
      exportCompletedVersion !== lastHandledExportCompletedVersionRef.current;
    lastHandledRefreshVersionRef.current = refreshVersion;
    lastHandledExportCompletedVersionRef.current = exportCompletedVersion;

    if (!refreshChanged && !exportCompletedChanged) return;
    if (refreshVersion === 0 && exportCompletedVersion === 0) return;

    let cancelled = false;
    void loadManifests();

    const shouldPreview =
      exportCompletedChanged ||
      hasLoadedPreviewRef.current ||
      candidate.approvalStatus === 'approved';
    if (shouldPreview) {
      const built = buildRequestParamsRef.current();
      if (built.ok) {
        void previewSdlcBatchManifest(productId, initiativeId, candidate.id, built.params)
          .then((res) => {
            if (cancelled) return;
            setPreview(res);
            setError(null);
          })
          .catch(() => {
            if (cancelled) return;
            if (!exportCompletedChanged) {
              setPreview(null);
            }
          });
      }
    }
    return () => {
      cancelled = true;
    };
  }, [
    refreshVersion,
    exportCompletedVersion,
    productId,
    initiativeId,
    candidate.id,
    candidate.approvalStatus,
    loadManifests
  ]);

  const handlePreview = async () => {
    const built = buildRequestParams();
    if (!built.ok) {
      setError(built.error);
      return;
    }
    setBusyAction('preview');
    setError(null);
    try {
      const res = await previewSdlcBatchManifest(
        productId,
        initiativeId,
        candidate.id,
        built.params
      );
      setPreview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to preview SDLC batch manifest');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerate = async () => {
    const built = buildRequestParams();
    if (!built.ok) {
      setError(built.error);
      return;
    }
    setBusyAction('generate');
    setError(null);
    try {
      await generateSdlcBatchManifest(productId, initiativeId, candidate.id, built.params);
      const [, previewRes] = await Promise.all([
        loadManifests(),
        previewSdlcBatchManifest(productId, initiativeId, candidate.id, built.params)
      ]);
      setPreview(previewRes);
      onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate SDLC batch manifest');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyCommand = async (id: string, command: string) => {
    try {
      await navigator.clipboard.writeText(command);
      setCopiedId(id);
    } catch {
      setError('Clipboard copy failed; select and copy the command manually.');
    }
  };

  const handleDownloadJson = async (manifestId: string, version: number) => {
    setBusyAction(`download-${manifestId}`);
    setError(null);
    try {
      const blob = await downloadSdlcBatchManifestJson(
        productId,
        initiativeId,
        candidate.id,
        manifestId
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `sdlc-batch-manifest-${candidate.id}-v${version}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download SDLC batch manifest JSON');
    } finally {
      setBusyAction(null);
    }
  };

  const latestManifest = manifests[0] ?? null;

  return (
    <section
      aria-label="SDLC Release Batch Manifest"
      className="p-4 rounded-lg bg-white border border-slate-200 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            SDLC Release Batch Manifest &amp; CLI Command
          </h3>
          <p className="text-xs text-slate-600">
            Emits versioned, topologically ordered execution input for the external SDLC CLI.
            Solutions Studio never executes SDLC or repository seeding.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handlePreview()}
            disabled={busyAction !== null}
            className="px-3 py-1.5 text-xs font-medium rounded border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            {busyAction === 'preview' ? 'Checking Readiness…' : 'Preview Batch Manifest'}
          </button>
          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={
              busyAction !== null || (preview !== null && !preview.isReadyForBatchExecution)
            }
            className="px-3 py-1.5 text-xs font-medium rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {busyAction === 'generate' ? 'Generating…' : 'Generate Versioned Manifest'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <label className="block text-xs text-slate-700">
          <span className="font-medium">Optional --repo-id override</span>
          <input
            type="text"
            value={repoIdOverride}
            onChange={(e) => setRepoIdOverride(e.target.value)}
            placeholder="owner/repo (default: verified repo)"
            className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs"
          />
        </label>
        <label className="block text-xs text-slate-700">
          <span className="font-medium">Optional --source-branch override</span>
          <input
            type="text"
            value={sourceBranchOverride}
            onChange={(e) => setSourceBranchOverride(e.target.value)}
            placeholder="main (default: verified branch)"
            className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs"
          />
        </label>
        <label className="block text-xs text-slate-700">
          <span className="font-medium">Optional tracking issue #</span>
          <input
            type="text"
            value={trackingIssueInput}
            onChange={(e) => setTrackingIssueInput(e.target.value)}
            placeholder="e.g. 115 (excluded from batch)"
            className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs"
          />
        </label>
      </div>

      {error && (
        <div
          role="alert"
          className="p-2.5 rounded border border-rose-200 bg-rose-50 text-xs text-rose-800"
        >
          {error}
        </div>
      )}

      {preview && !preview.isReadyForBatchExecution && (
        <div role="status" className="p-3 rounded border border-amber-200 bg-amber-50 space-y-1.5">
          <p className="text-xs font-semibold text-amber-900">
            Batch Manifest Blocked ({preview.blockers.length})
          </p>
          <ul className="list-disc pl-4 space-y-1 text-xs text-amber-900">
            {preview.blockers.map((b, idx) => (
              <li key={`${b.code}-${idx}`}>
                <span className="font-mono font-semibold">{b.code}</span>: {b.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {preview && preview.isReadyForBatchExecution && preview.manifest && preview.batchCommand && (
        <div className="p-3 rounded border border-emerald-200 bg-emerald-50 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-900">
              Ready for External SDLC Batch Execution
            </span>
            <span className="text-[11px] font-mono text-emerald-800">
              digest: {preview.manifestDigest}
            </span>
          </div>

          <div className="p-2.5 rounded bg-slate-900 text-slate-100 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-300">
                CLI ({preview.batchCommand.cliSpecVersion}) — repoId:{' '}
                {preview.batchCommand.repoIdSource}, branch:{' '}
                {preview.batchCommand.sourceBranchSource}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyCommand('preview', preview.batchCommand!.command)}
                className="px-2 py-0.5 text-[11px] rounded bg-slate-700 hover:bg-slate-600 text-white"
              >
                {copiedId === 'preview' ? 'Copied' : 'Copy Command'}
              </button>
            </div>
            <pre className="text-xs font-mono whitespace-pre-wrap break-all">
              {preview.batchCommand.command}
            </pre>
            <p className="text-[11px] text-slate-300">
              {preview.batchCommand.operatorExecutionNotice}
            </p>
          </div>

          <div className="text-xs text-slate-800 space-y-1">
            <div>
              <span className="font-semibold">Ordered Issues:</span>{' '}
              <span className="font-mono">{preview.manifest.orderedIssueNumbers.join(' → ')}</span>{' '}
              (Final integration:{' '}
              <span className="font-mono">
                #{preview.manifest.finalIntegrationIssue.issueNumber}
              </span>
              )
            </div>
            <div className="text-[11px] text-slate-600">
              Target:{' '}
              <span className="font-mono">{preview.manifest.targetRepo.repositorySlug}</span> @{' '}
              <span className="font-mono">
                {preview.manifest.targetRepo.commitSha.slice(0, 12)}
              </span>{' '}
              | Policy:{' '}
              <span className="font-mono">
                {preview.manifest.architectureLineage.policyRevisionId}
              </span>{' '}
              | Design required: {preview.manifest.designLineage.designRequired ? 'yes' : 'no'}
            </div>
          </div>
        </div>
      )}

      {manifests.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-slate-800">
            Persisted Manifest Versions ({manifests.length})
          </h4>
          {latestManifest && latestManifest.freshness.status !== 'current' && (
            <div
              role="status"
              className="p-2.5 rounded border border-amber-300 bg-amber-50 text-xs text-amber-900 space-y-1"
            >
              <p className="font-semibold">
                Latest Manifest v{latestManifest.record.manifestVersion} Freshness:{' '}
                {latestManifest.freshness.status.toUpperCase()}
              </p>
              <ul className="list-disc pl-4 space-y-0.5">
                {latestManifest.freshness.warnings.map((w, idx) => (
                  <li key={`${w.code}-${idx}`}>
                    <span className="font-mono">{w.code}</span>: {w.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-2">
            {manifests.map(({ record, freshness }) => (
              <div
                key={record.id}
                className="p-2.5 rounded border border-slate-200 bg-slate-50 text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">v{record.manifestVersion}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[11px] font-medium ${
                        freshness.status === 'current'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {freshness.status}
                    </span>
                    <span className="font-mono text-[11px] text-slate-600">
                      {record.manifestDigest.slice(0, 16)}…
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyCommand(record.id, record.manifest.command.command)
                      }
                      className="px-2 py-1 text-[11px] rounded border border-slate-300 bg-white hover:bg-slate-100"
                    >
                      {copiedId === record.id ? 'Copied' : 'Copy CLI'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadJson(record.id, record.manifestVersion)}
                      disabled={busyAction !== null}
                      className="px-2 py-1 text-[11px] rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50"
                    >
                      Download JSON
                    </button>
                  </div>
                </div>
                <div className="font-mono text-[11px] text-slate-700 break-all">
                  {record.manifest.command.command}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
