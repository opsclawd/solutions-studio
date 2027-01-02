import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  BaselineExportStalenessReportDto,
  EpicCompilationCandidateDto,
  EpicExportRunDto,
  PreviewEpicExportResponseDto
} from '@solutions-studio/contracts';
import {
  executeEpicExport,
  generateSdlcBatchManifest,
  getEpicExportStaleness,
  listEpicExportRuns,
  previewEpicExport
} from '../api/epicCompilationApi';

interface EpicGitHubExportPanelProps {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidate: EpicCompilationCandidateDto;
  readonly refreshVersion?: number;
  readonly onUpdated?: () => void;
  readonly onExportCompleted?: () => void;
}

export function EpicGitHubExportPanel({
  productId,
  initiativeId,
  candidate,
  refreshVersion = 0,
  onUpdated,
  onExportCompleted
}: EpicGitHubExportPanelProps) {
  const [preview, setPreview] = useState<PreviewEpicExportResponseDto | null>(null);
  const [runs, setRuns] = useState<readonly EpicExportRunDto[]>([]);
  const [staleness, setStaleness] = useState<BaselineExportStalenessReportDto | null>(null);
  const [authorizedUpdateMode, setAuthorizedUpdateMode] = useState(false);
  const [updateRationale, setUpdateRationale] = useState('');
  const [acknowledgeConflicts, setAcknowledgeConflicts] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [generatedManifestResult, setGeneratedManifestResult] = useState<{
    readonly version: number;
    readonly command: string;
    readonly copied: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadRuns = useCallback(async () => {
    try {
      const res = await listEpicExportRuns(productId, initiativeId, candidate.id);
      setRuns(res.runs);
    } catch {
      // Runs list may be empty or unavailable before first export
    }
  }, [productId, initiativeId, candidate.id]);

  const hasLoadedPreviewRef = useRef(false);
  useEffect(() => {
    hasLoadedPreviewRef.current = preview !== null;
  }, [preview]);

  useEffect(() => {
    setPreview(null);
    setStaleness(null);
    setGeneratedManifestResult(null);
    setError(null);
    void loadRuns();
  }, [candidate.id, loadRuns]);

  useEffect(() => {
    if (refreshVersion === 0) return;
    let cancelled = false;
    void loadRuns();
    if (hasLoadedPreviewRef.current || candidate.approvalStatus === 'approved') {
      void previewEpicExport(productId, initiativeId, candidate.id, {})
        .then((res) => {
          if (cancelled) return;
          setPreview(res);
          if (res.stalenessReport) {
            setStaleness(res.stalenessReport);
          }
          setError(null);
        })
        .catch(() => {
          if (cancelled) return;
          setPreview(null);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [refreshVersion, productId, initiativeId, candidate.id, candidate.approvalStatus, loadRuns]);

  const handlePreview = async () => {
    setBusyAction('preview');
    setError(null);
    try {
      const res = await previewEpicExport(productId, initiativeId, candidate.id, {});
      setPreview(res);
      if (res.stalenessReport) {
        setStaleness(res.stalenessReport);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to preview epic export');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCheckRemoteStaleness = async () => {
    setBusyAction('staleness');
    setError(null);
    try {
      const res = await getEpicExportStaleness(productId, initiativeId, candidate.id, {
        inspectRemote: true
      });
      setStaleness(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to inspect remote staleness');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExecute = async (isResume = false) => {
    setBusyAction(isResume ? 'resume' : 'execute');
    setError(null);
    try {
      const activePreview = isResume
        ? await previewEpicExport(productId, initiativeId, candidate.id, {})
        : preview;
      if (!activePreview) {
        setError('Run Preview Export before authorizing GitHub mutation.');
        return;
      }
      if (isResume) {
        setPreview(activePreview);
      }

      const run = await executeEpicExport(productId, initiativeId, candidate.id, {
        targetContainer: activePreview.targetContainer,
        expectedCandidateDigest: activePreview.candidateDigest,
        expectedDisclosurePreviewDigest: activePreview.disclosurePreviewDigest,
        operationMode: authorizedUpdateMode ? 'authorized-update' : 'initial-or-resume',
        ...(authorizedUpdateMode
          ? {
              updateRationale: updateRationale.trim(),
              expectedConflictPreviewDigest: activePreview.conflictPreviewDigest,
              acknowledgeExternalConflicts: acknowledgeConflicts
            }
          : {})
      });
      setRuns((prev) => [run, ...prev.filter((r) => r.id !== run.id)]);
      const refreshedPreview = await previewEpicExport(productId, initiativeId, candidate.id, {});
      setPreview(refreshedPreview);
      if (refreshedPreview.stalenessReport) {
        setStaleness(refreshedPreview.stalenessReport);
      }
      onUpdated?.();
      if (run.status === 'completed' && run.allRequiredMappingsVerified) {
        onExportCompleted?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Epic export execution failed');
      await loadRuns();
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateAndCopyManifest = async () => {
    setBusyAction('generate-manifest');
    setError(null);
    try {
      const res = await generateSdlcBatchManifest(productId, initiativeId, candidate.id, {
        inspectRemote: true
      });
      const command = res.record.manifest.command.command;
      let copied = false;
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(command);
          copied = true;
        }
      } catch {
        copied = false;
      }
      setGeneratedManifestResult({
        version: res.record.manifestVersion,
        command,
        copied
      });
      onUpdated?.();
      onExportCompleted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate v1 batch manifest');
    } finally {
      setBusyAction(null);
    }
  };

  const latestRun = runs[0] ?? null;
  const activeStaleness = staleness ?? preview?.stalenessReport ?? null;
  const hasConflicts = (activeStaleness?.conflictedCount ?? 0) > 0;
  const hasStaleOrImpacted =
    (activeStaleness?.staleCount ?? 0) + (activeStaleness?.impactedCount ?? 0) > 0;

  return (
    <section
      className="p-4 rounded-lg bg-white border border-slate-200 space-y-4"
      data-testid="epic-github-export-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Authorized GitHub Issue Export</h3>
          <p className="text-xs text-slate-600">
            Preview exact destination, digests, and remote issue staleness before authorizing
            dependency-ordered GitHub issue creation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePreview}
            disabled={busyAction !== null}
            className="px-3 py-1.5 rounded text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {busyAction === 'preview' ? 'Previewing…' : 'Preview Epic Export'}
          </button>
          <button
            type="button"
            onClick={handleCheckRemoteStaleness}
            disabled={busyAction !== null}
            className="px-3 py-1.5 rounded text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {busyAction === 'staleness' ? 'Inspecting…' : 'Check Remote Staleness'}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded border border-red-200 bg-red-50 text-xs text-red-800"
        >
          {error}
        </div>
      )}

      {latestRun && (
        <div className="p-3 rounded border border-slate-200 bg-slate-50 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold text-slate-800">
              Latest Run: <code>{latestRun.id}</code> —{' '}
              <span
                className={
                  latestRun.status === 'completed'
                    ? 'text-emerald-700'
                    : latestRun.status === 'partial'
                      ? 'text-amber-700'
                      : 'text-red-700'
                }
              >
                {latestRun.status.toUpperCase()}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded font-medium ${
                  latestRun.allRequiredMappingsVerified
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {latestRun.allRequiredMappingsVerified
                  ? 'All Required Mappings Verified'
                  : 'Incomplete / Unverified Mappings'}
              </span>
              {(latestRun.status === 'partial' || latestRun.status === 'failed') && (
                <button
                  type="button"
                  onClick={() => handleExecute(true)}
                  disabled={busyAction !== null}
                  className="px-2.5 py-1 rounded bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  {busyAction === 'resume' ? 'Resuming…' : 'Resume Export'}
                </button>
              )}
            </div>
          </div>
          <div className="text-slate-600">
            Created: {latestRun.createdCount} · Updated: {latestRun.updatedCount} · Reconciled:{' '}
            {latestRun.reconciledCount} · Unchanged: {latestRun.unchangedCount} · Skipped:{' '}
            {latestRun.skippedCount} · Blocked: {latestRun.blockedCount} · Failed:{' '}
            {latestRun.failedCount}
          </div>
          {latestRun.status === 'completed' && latestRun.allRequiredMappingsVerified && (
            <div
              data-testid="post-export-batch-manifest-cta"
              className="p-3 rounded border border-emerald-200 bg-emerald-50 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-emerald-900">
                  <strong>Export Verified:</strong> All GitHub issues are mapped. Generate the
                  versioned SDLC batch manifest and copy its CLI command to continue execution.
                </div>
                <button
                  type="button"
                  data-testid="post-export-generate-copy-manifest-btn"
                  onClick={() => void handleGenerateAndCopyManifest()}
                  disabled={busyAction !== null}
                  className="px-3 py-1.5 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800 disabled:opacity-50"
                >
                  {busyAction === 'generate-manifest'
                    ? 'Generating Manifest…'
                    : generatedManifestResult
                      ? `Generated v${generatedManifestResult.version} & ${generatedManifestResult.copied ? 'Copied CLI Command' : 'Ready Below'}`
                      : 'Generate v1 Batch Manifest & Copy CLI Command'}
                </button>
              </div>
              {generatedManifestResult && (
                <div
                  data-testid="post-export-generated-manifest-command"
                  className="space-y-1 text-[11px] text-emerald-900"
                >
                  <div>
                    {generatedManifestResult.copied
                      ? `Generated v${generatedManifestResult.version} and copied CLI command to clipboard:`
                      : `Generated v${generatedManifestResult.version} (clipboard unavailable — copy command below):`}
                  </div>
                  <pre className="p-2 rounded bg-slate-900 text-slate-100 overflow-x-auto">
                    {generatedManifestResult.command}
                  </pre>
                </div>
              )}
            </div>
          )}
          {latestRun.items.length > 0 && (
            <ul className="space-y-1 pt-1">
              {latestRun.items.map((item) => (
                <li key={item.storyId} className="flex flex-wrap items-center gap-2">
                  <code>{item.storyId}</code>
                  <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200">
                    {item.status}
                  </span>
                  {item.externalWorkItemId && (
                    <span className="text-slate-600">#{item.externalWorkItemId}</span>
                  )}
                  {item.reason && <span className="text-red-700">{item.reason}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {preview && (
        <div className="space-y-3 border-t border-slate-200 pt-3 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 bg-slate-50 p-3 rounded border border-slate-200">
            <div>
              <span className="font-medium text-slate-700">Target Repository:</span>{' '}
              <code>{preview.targetContainer}</code>
            </div>
            <div>
              <span className="font-medium text-slate-700">Candidate Digest:</span>{' '}
              <code>{preview.candidateDigest.slice(0, 12)}…</code>
            </div>
            <div>
              <span className="font-medium text-slate-700">Disclosure Digest:</span>{' '}
              <code>{preview.disclosurePreviewDigest.slice(0, 12)}…</code>
            </div>
            <div>
              <span className="font-medium text-slate-700">Conflict Digest:</span>{' '}
              <code>{preview.conflictPreviewDigest.slice(0, 12)}…</code>
            </div>
            {preview.seedEvidenceId && (
              <div>
                <span className="font-medium text-slate-700">Seed Evidence:</span>{' '}
                <code>{preview.seedEvidenceId}</code>
              </div>
            )}
          </div>

          {preview.blockers.length > 0 && (
            <div className="p-3 rounded border border-red-200 bg-red-50 space-y-1">
              <div className="font-semibold text-red-800">
                Preflight Blockers ({preview.blockers.length})
              </div>
              <ul className="list-disc pl-4 space-y-0.5 text-red-700">
                {preview.blockers.map((b, idx) => (
                  <li key={`${b.code}-${idx}`}>
                    <code>{b.code}</code>: {b.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {activeStaleness && (
            <div className="p-3 rounded border border-slate-200 space-y-2">
              <div className="font-semibold text-slate-800">
                Staleness & Conflict Summary: Current {activeStaleness.currentCount} · Unexported{' '}
                {activeStaleness.unexportedCount} · Stale {activeStaleness.staleCount} · Impacted{' '}
                {activeStaleness.impactedCount} · Conflicted {activeStaleness.conflictedCount ?? 0}
              </div>
              <div className="space-y-1">
                {activeStaleness.stories.map((s) => (
                  <div
                    key={s.storyId}
                    className="flex flex-wrap items-center justify-between gap-2 py-1 border-b border-slate-100 last:border-b-0"
                  >
                    <div>
                      <code>{s.storyId}</code>
                      {s.exportedLineage?.externalWorkItemId && (
                        <span className="ml-2 text-slate-500">
                          (#{s.exportedLineage.externalWorkItemId})
                        </span>
                      )}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-medium ${
                        s.classification === 'CURRENT'
                          ? 'bg-emerald-100 text-emerald-800'
                          : s.classification === 'CONFLICTED'
                            ? 'bg-red-100 text-red-800'
                            : s.classification === 'STALE' || s.classification === 'IMPACTED'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {s.classification}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(hasStaleOrImpacted || hasConflicts) && (
            <div className="p-3 rounded border border-amber-200 bg-amber-50 space-y-2">
              <label className="flex items-center gap-2 font-medium text-amber-900">
                <input
                  type="checkbox"
                  checked={authorizedUpdateMode}
                  onChange={(e) => setAuthorizedUpdateMode(e.target.checked)}
                />
                Authorize explicit update of stale/conflicted issues (`authorized-update`)
              </label>
              {authorizedUpdateMode && (
                <div className="space-y-2 pl-5">
                  <div>
                    <label className="block text-amber-900 mb-1">Update Rationale (required)</label>
                    <input
                      type="text"
                      value={updateRationale}
                      onChange={(e) => setUpdateRationale(e.target.value)}
                      placeholder="Explain why existing GitHub issues should be updated"
                      className="w-full px-2 py-1 rounded border border-amber-300 bg-white text-slate-900"
                    />
                  </div>
                  {hasConflicts && (
                    <label className="flex items-center gap-2 text-red-800 font-medium">
                      <input
                        type="checkbox"
                        checked={acknowledgeConflicts}
                        onChange={(e) => setAcknowledgeConflicts(e.target.checked)}
                      />
                      Acknowledge external GitHub issue edits/conflicts and overwrite
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => handleExecute(false)}
              disabled={
                busyAction !== null ||
                !preview.isReadyToExport ||
                (authorizedUpdateMode && !updateRationale.trim()) ||
                (authorizedUpdateMode && hasConflicts && !acknowledgeConflicts)
              }
              className="px-4 py-2 rounded text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {busyAction === 'execute'
                ? 'Exporting…'
                : authorizedUpdateMode
                  ? 'Authorize & Update GitHub Issues'
                  : 'Authorize & Export to GitHub'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
