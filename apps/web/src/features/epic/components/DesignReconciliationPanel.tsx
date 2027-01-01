import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type {
  DesignArtifactSummaryDto,
  DesignPackageAssetEntryDto,
  EpicDesignBranchConfigDto,
  EpicDesignBriefRevisionDto,
  EpicVisualIntentContractRevisionDto,
  VisualIntentContractLiveReportDto
} from '@solutions-studio/contracts';
import { evaluateDesignBranchPolicy } from '@solutions-studio/domain';
import { getDesignArtifact, listDesignArtifacts } from '../../knowledge/api/designArtifactsApi';
import { apiClient } from '../../review/api/client';
import { buildScopedWorkflowUrl } from '../../workflow/routes';
import {
  approveEpicVisualIntentContract,
  exportEpicDesignBriefMarkdown,
  generateEpicDesignBrief,
  getAsyncDesignReconciliationJob,
  refreshAndResumeEpicCompilation,
  startAsyncReconcileEpicDesign,
  upsertCandidateDesignObservations
} from '../api/epicCompilationApi';

function formatElapsedDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return mins > 0 ? `${mins}m ${String(secs).padStart(2, '0')}s` : `${secs}s`;
}

interface DesignReconciliationPanelProps {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly designBranch: EpicDesignBranchConfigDto;
  readonly latestDesignBrief?: EpicDesignBriefRevisionDto;
  readonly latestVisualIntentContract?: EpicVisualIntentContractRevisionDto;
  readonly liveReport?: VisualIntentContractLiveReportDto;
  readonly onUpdated: () => Promise<void> | void;
}

export function DesignReconciliationPanel({
  productId,
  initiativeId,
  candidateId,
  designBranch,
  latestDesignBrief,
  latestVisualIntentContract,
  liveReport,
  onUpdated
}: DesignReconciliationPanelProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [briefMarkdown, setBriefMarkdown] = useState<string | null>(null);
  const [packageRevisionId, setPackageRevisionId] = useState(
    designBranch.initiativeDesignPackageRevisionId ?? ''
  );
  const [skipRationale, setSkipRationale] = useState('No external design needed for this epic');
  const [obsScreenId, setObsScreenId] = useState('');
  const [obsElement, setObsElement] = useState('');
  const [obsNote, setObsNote] = useState('');
  const [approvalRationale, setApprovalRationale] = useState('');
  const [availableDesigns, setAvailableDesigns] = useState<readonly DesignArtifactSummaryDto[]>([]);
  const [screenshotAssets, setScreenshotAssets] = useState<readonly DesignPackageAssetEntryDto[]>(
    []
  );
  const [consentChecked, setConsentChecked] = useState(false);
  const [visualProviderName, setVisualProviderName] = useState<string>('antigravity-cli');
  const [reconcileStatusMsg, setReconcileStatusMsg] = useState<string | null>(null);
  const [reconcileElapsedSec, setReconcileElapsedSec] = useState<number>(0);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const unmountedRef = useRef(false);

  const clearReconcileTimers = () => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (elapsedTimerRef.current) {
      clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
  };

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      clearReconcileTimers();
    };
  }, []);

  useEffect(() => {
    listDesignArtifacts(productId)
      .then((res) => setAvailableDesigns(res.artifacts))
      .catch(() => setAvailableDesigns([]));
  }, [productId]);

  useEffect(() => {
    apiClient<{
      dependencies?: {
        generation?: {
          provider?: string;
          mode?: string;
        };
      };
    }>('/api/health/ready')
      .then((health) => {
        const gen = health.dependencies?.generation;
        if (gen?.mode === 'fixture') {
          setVisualProviderName('fixture-visual-gateway');
        } else if (gen?.provider === 'agy') {
          setVisualProviderName('antigravity-cli');
        }
      })
      .catch(() => {
        // Default to antigravity-cli
      });
  }, []);

  useEffect(() => {
    const pinnedRevId =
      designBranch.initiativeDesignPackageRevisionId ??
      designBranch.productDesignSystemRevisionId ??
      latestVisualIntentContract?.pinnedInputs.initiativeDesignPackage?.revisionId ??
      latestVisualIntentContract?.pinnedInputs.productDesignSystem?.revisionId;
    const pinnedArtifactId =
      latestVisualIntentContract?.pinnedInputs.initiativeDesignPackage?.artifactId ??
      latestVisualIntentContract?.pinnedInputs.productDesignSystem?.artifactId ??
      availableDesigns.find(
        (d) =>
          (pinnedRevId && d.activeRevisionId === pinnedRevId) ||
          (pinnedRevId && d.approvedRevisionId === pinnedRevId)
      )?.id;

    if (!pinnedArtifactId) {
      setScreenshotAssets([]);
      return;
    }

    getDesignArtifact(productId, pinnedArtifactId, initiativeId)
      .then((res) => {
        const targetRev =
          res.revisions.find((r) => r.id === pinnedRevId) ??
          res.revisions[res.revisions.length - 1];
        const images = (targetRev?.assets ?? []).filter(
          (a) =>
            a.mimeType === 'image/png' || a.mimeType === 'image/jpeg' || a.mimeType === 'image/webp'
        );
        setScreenshotAssets(images);
      })
      .catch(() => setScreenshotAssets([]));
  }, [
    availableDesigns,
    designBranch.initiativeDesignPackageRevisionId,
    designBranch.productDesignSystemRevisionId,
    initiativeId,
    latestVisualIntentContract?.pinnedInputs.initiativeDesignPackage?.artifactId,
    latestVisualIntentContract?.pinnedInputs.initiativeDesignPackage?.revisionId,
    latestVisualIntentContract?.pinnedInputs.productDesignSystem?.artifactId,
    latestVisualIntentContract?.pinnedInputs.productDesignSystem?.revisionId,
    productId
  ]);

  const handleGenerateBrief = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await generateEpicDesignBrief(productId, initiativeId, candidateId, {
        forceRegenerate: true
      });
      setBriefMarkdown(res.designBrief.briefMarkdown);
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate design brief');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadBrief = async () => {
    if (!latestDesignBrief) return;
    setBusy(true);
    setError(null);
    try {
      const res = await exportEpicDesignBriefMarkdown(
        productId,
        initiativeId,
        candidateId,
        latestDesignBrief.id
      );
      setBriefMarkdown(res.markdown);
      const blob = new Blob([res.markdown], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.fileName;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export brief markdown');
    } finally {
      setBusy(false);
    }
  };

  const handleAttachAndResume = async () => {
    if (!packageRevisionId.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await refreshAndResumeEpicCompilation(productId, initiativeId, candidateId, {
        rationale: 'Attached external design package revision',
        initiativeDesignPackageRevisionId: packageRevisionId.trim()
      });
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to attach design revision');
    } finally {
      setBusy(false);
    }
  };

  const handleSkipDesign = async () => {
    setBusy(true);
    setError(null);
    try {
      await refreshAndResumeEpicCompilation(productId, initiativeId, candidateId, {
        rationale: skipRationale.trim() || 'Skipped external design',
        designBranchMode: 'no-design',
        designApplicabilityRationale: skipRationale.trim() || 'Skipped external design'
      });
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to skip design branch');
    } finally {
      setBusy(false);
    }
  };

  const handleAddObservation = async () => {
    if (!obsScreenId.trim() || !obsElement.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const artifactId =
        latestVisualIntentContract?.pinnedInputs.initiativeDesignPackage?.artifactId ??
        'design-artifact';
      const revisionId =
        designBranch.initiativeDesignPackageRevisionId ??
        latestVisualIntentContract?.pinnedInputs.initiativeDesignPackage?.revisionId ??
        'design-revision';
      await upsertCandidateDesignObservations(productId, initiativeId, candidateId, {
        observations: [
          {
            observationId: `obs-${Date.now()}`,
            designArtifactId: artifactId,
            designRevisionId: revisionId,
            screenId: obsScreenId.trim(),
            observedElement: obsElement.trim(),
            ...(obsNote.trim() ? { behavioralNote: obsNote.trim() } : {})
          }
        ]
      });
      setObsElement('');
      setObsNote('');
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save design observation');
    } finally {
      setBusy(false);
    }
  };

  const handleReconcile = async () => {
    clearReconcileTimers();
    setBusy(true);
    setError(null);
    setReconcileElapsedSec(0);
    const startedMs = Date.now();
    const useConsent = consentChecked && screenshotAssets.length > 0;
    setReconcileStatusMsg(
      useConsent
        ? `Inspecting ${screenshotAssets.length} screenshot(s) with ${visualProviderName} multimodal vision...`
        : 'Reconciling design metadata and observations...'
    );

    try {
      const startedJob = await startAsyncReconcileEpicDesign(productId, initiativeId, candidateId, {
        forceReconcile: true,
        ...(useConsent
          ? {
              visualTransmissionConsent: {
                consentedAssetHashes: screenshotAssets.map((a) => a.contentHash),
                providerName: visualProviderName,
                disclosureSummary: `Founder authorized transmitting ${screenshotAssets.length} screenshot(s) (${screenshotAssets.map((a) => a.relativePath).join(', ')}) to ${visualProviderName} for multimodal visual inspection.`
              }
            }
          : {})
      });

      elapsedTimerRef.current = setInterval(() => {
        if (!unmountedRef.current) {
          setReconcileElapsedSec(Math.floor((Date.now() - startedMs) / 1000));
        }
      }, 1000);

      let consecutivePollErrors = 0;
      const pollJob = async () => {
        if (unmountedRef.current) return;
        try {
          const job = await getAsyncDesignReconciliationJob(
            productId,
            initiativeId,
            candidateId,
            startedJob.jobId
          );
          consecutivePollErrors = 0;
          if (unmountedRef.current) return;

          if (job.status === 'succeeded') {
            clearReconcileTimers();
            await onUpdated();
            if (!unmountedRef.current) {
              setBusy(false);
              setReconcileStatusMsg(null);
            }
            return;
          }

          if (job.status === 'failed') {
            clearReconcileTimers();
            setError(job.error ?? 'Failed to reconcile design');
            setBusy(false);
            setReconcileStatusMsg(null);
            return;
          }

          pollTimerRef.current = setTimeout(() => {
            void pollJob();
          }, 2000);
        } catch (pollErr) {
          consecutivePollErrors += 1;
          if (consecutivePollErrors >= 3) {
            clearReconcileTimers();
            if (!unmountedRef.current) {
              setError(
                pollErr instanceof Error ? pollErr.message : 'Lost connection while polling job'
              );
              setBusy(false);
              setReconcileStatusMsg(null);
            }
            return;
          }
          pollTimerRef.current = setTimeout(() => {
            void pollJob();
          }, 2500);
        }
      };

      pollTimerRef.current = setTimeout(() => {
        void pollJob();
      }, 400);
    } catch (err) {
      clearReconcileTimers();
      setError(err instanceof Error ? err.message : 'Failed to start design reconciliation');
      setBusy(false);
      setReconcileStatusMsg(null);
    }
  };

  const handleApprove = async () => {
    if (!latestVisualIntentContract || !approvalRationale.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await approveEpicVisualIntentContract(
        productId,
        initiativeId,
        candidateId,
        latestVisualIntentContract.id,
        {
          rationale: approvalRationale.trim(),
          scopeBoundaryAck: 'visual-intent-only-not-business-logic'
        }
      );
      setApprovalRationale('');
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve visual intent contract');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-4 rounded-lg bg-white border border-slate-200 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            External Design Brief &amp; Visual Intent Contract
          </h3>
          <p className="text-xs text-slate-600">
            Branch mode: <span className="font-mono">{designBranch.mode}</span>
            {designBranch.applicabilityRationale ? ` — ${designBranch.applicabilityRationale}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={buildScopedWorkflowUrl('/knowledge', {
              productId,
              initiativeId,
              candidateId,
              section: 'design'
            })}
            data-testid="design-reconciliation-import-link"
            className="px-2.5 py-1 text-xs rounded border border-indigo-300 bg-indigo-50 text-indigo-800 font-medium hover:bg-indigo-100"
          >
            Import / Manage Design Packages
          </Link>
          <button
            type="button"
            disabled={busy}
            onClick={handleGenerateBrief}
            className="px-2.5 py-1 text-xs rounded bg-slate-800 text-white disabled:opacity-50"
          >
            Generate Brief
          </button>
          {latestDesignBrief && (
            <button
              type="button"
              disabled={busy}
              onClick={handleDownloadBrief}
              className="px-2.5 py-1 text-xs rounded border border-slate-300 text-slate-700 disabled:opacity-50"
            >
              Download Markdown (r{latestDesignBrief.revisionNumber})
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-2 text-xs rounded bg-red-50 text-red-700 border border-red-200">
          {error}
        </div>
      )}

      {briefMarkdown && (
        <pre className="p-2 text-xs bg-slate-50 border border-slate-200 rounded max-h-48 overflow-auto whitespace-pre-wrap">
          {briefMarkdown}
        </pre>
      )}

      {evaluateDesignBranchPolicy(designBranch).isDesignActive && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Attach External Design Package Revision ID
            </label>
            {availableDesigns.some((d) => d.activeRevisionId) && (
              <select
                aria-label="Imported Design Package Revision"
                data-testid="design-revision-picker"
                value={packageRevisionId}
                onChange={(e) => setPackageRevisionId(e.target.value)}
                className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white mb-1"
              >
                <option value="">-- Select imported design package revision --</option>
                {availableDesigns
                  .filter((d) => d.activeRevisionId)
                  .map((d) => (
                    <option key={d.id} value={d.activeRevisionId}>
                      {d.title} ({d.artifactKind}) — {d.activeRevisionId}
                    </option>
                  ))}
              </select>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={packageRevisionId}
                onChange={(e) => setPackageRevisionId(e.target.value)}
                placeholder="desrev-..."
                className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded"
              />
              <button
                type="button"
                disabled={busy || !packageRevisionId.trim()}
                onClick={handleAttachAndResume}
                className="px-2.5 py-1 text-xs rounded bg-blue-600 text-white disabled:opacity-50"
              >
                Attach &amp; Resume
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Skip External Design (with rationale)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={skipRationale}
                onChange={(e) => setSkipRationale(e.target.value)}
                className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded"
              />
              <button
                type="button"
                disabled={busy}
                onClick={handleSkipDesign}
                className="px-2.5 py-1 text-xs rounded border border-slate-300 text-slate-700 disabled:opacity-50"
              >
                Skip Design
              </button>
            </div>
          </div>
        </div>
      )}

      {evaluateDesignBranchPolicy(designBranch).isDesignActive && (
        <div className="space-y-3 pt-2 border-t border-slate-100">
          {screenshotAssets.length > 0 && (
            <div
              data-testid="visual-transmission-consent-panel"
              className="p-3 rounded-lg bg-indigo-50/70 border border-indigo-200 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-indigo-950">
                  AI Multimodal Visual Inspection ({screenshotAssets.length} screenshot
                  {screenshotAssets.length === 1 ? '' : 's'})
                </span>
                <span className="text-[11px] font-mono text-indigo-700">
                  Provider: {visualProviderName}
                </span>
              </div>
              <p className="text-xs text-indigo-900">
                Grant explicit consent below to send these uploaded design screenshots to{' '}
                <span className="font-mono">{visualProviderName}</span> so the AI inspects the
                actual image pixels and extracts per-screen visual requirements automatically.
              </p>
              <ul className="text-[11px] font-mono text-indigo-900 bg-white/80 rounded border border-indigo-100 p-2 space-y-0.5">
                {screenshotAssets.map((asset) => (
                  <li key={asset.assetId} className="flex items-center justify-between gap-2">
                    <span>{asset.relativePath}</span>
                    <span className="text-slate-500">
                      {Math.max(1, Math.round(asset.byteCount / 1024))} KB ·{' '}
                      {asset.contentHash.slice(0, 10)}
                    </span>
                  </li>
                ))}
              </ul>
              <label className="flex items-start gap-2 text-xs text-indigo-950 cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="visual-transmission-consent-checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I consent to transmitting these {screenshotAssets.length} screenshot(s) to{' '}
                  <span className="font-mono">{visualProviderName}</span> for visual inspection.
                </span>
              </label>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-medium text-slate-700 block">
                Founder-Confirmed Screen Observations (Optional Supplement / Text-Only Fallback)
              </span>
              <span className="text-[11px] text-slate-500">
                Use AI Visual Inspection above, or manually note key visual elements for specific
                screens below.
              </span>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleReconcile}
              className="shrink-0 px-2.5 py-1 text-xs rounded bg-indigo-600 text-white disabled:opacity-50"
            >
              {busy
                ? 'Reconciling...'
                : consentChecked && screenshotAssets.length > 0
                  ? 'Inspect Images & Reconcile'
                  : 'Reconcile Design'}
            </button>
          </div>
          {reconcileStatusMsg && (
            <div
              data-testid="design-reconciliation-progress"
              className="p-2.5 text-xs rounded bg-blue-50 text-blue-900 border border-blue-200 flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-2">
                <span className="inline-block h-2 w-2 rounded-full bg-blue-600 animate-pulse" />
                <span>{reconcileStatusMsg}</span>
              </span>
              <span className="font-mono text-[11px] text-blue-700 shrink-0">
                Elapsed: {formatElapsedDuration(reconcileElapsedSec)}
              </span>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <input
              type="text"
              value={obsScreenId}
              onChange={(e) => setObsScreenId(e.target.value)}
              placeholder="Screen ID"
              className="px-2 py-1 text-xs border border-slate-300 rounded"
            />
            <input
              type="text"
              value={obsElement}
              onChange={(e) => setObsElement(e.target.value)}
              placeholder="Observed UI element"
              className="px-2 py-1 text-xs border border-slate-300 rounded"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={obsNote}
                onChange={(e) => setObsNote(e.target.value)}
                placeholder="Behavioral note (optional)"
                className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded"
              />
              <button
                type="button"
                disabled={busy || !obsScreenId.trim() || !obsElement.trim()}
                onClick={handleAddObservation}
                className="px-2.5 py-1 text-xs rounded border border-slate-300 text-slate-700 disabled:opacity-50"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      )}

      {latestVisualIntentContract && (
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between text-xs">
            <span>
              <strong>Visual Intent Contract r{latestVisualIntentContract.revisionNumber}</strong>:{' '}
              <span className="font-mono">{latestVisualIntentContract.status}</span> (
              {latestVisualIntentContract.visualAnalysisDisclosure.visualEvidenceMode})
            </span>
            {liveReport && (
              <span className="text-slate-600">
                Open findings: {liveReport.openFindingsCount} | Unverified claims:{' '}
                {liveReport.unverifiedVisualClaimsCount}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600 bg-slate-50 p-2 rounded border border-slate-200">
            {latestVisualIntentContract.visualAnalysisDisclosure.limitationsNotice}
          </p>
          {latestVisualIntentContract.screens.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-800">
                Reconciled Screens ({latestVisualIntentContract.screens.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {latestVisualIntentContract.screens.map((scr) => (
                  <div
                    key={scr.screenId}
                    className="p-2 rounded border border-slate-200 bg-slate-50/70 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{scr.label}</span>
                      <span className="font-mono text-[11px] text-slate-500">{scr.route}</span>
                    </div>
                    {scr.layoutExpectations.length > 0 && (
                      <ul className="list-disc pl-4 text-[11px] text-slate-700 space-y-0.5">
                        {scr.layoutExpectations.slice(0, 5).map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          {latestVisualIntentContract.status === 'READY_FOR_APPROVAL' && (
            <div className="flex gap-2">
              <input
                type="text"
                value={approvalRationale}
                onChange={(e) => setApprovalRationale(e.target.value)}
                placeholder="Approval rationale (visual intent only, not business logic)"
                className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded"
              />
              <button
                type="button"
                disabled={busy || !approvalRationale.trim()}
                onClick={handleApprove}
                className="px-2.5 py-1 text-xs rounded bg-emerald-600 text-white disabled:opacity-50"
              >
                Approve Visual Intent
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
