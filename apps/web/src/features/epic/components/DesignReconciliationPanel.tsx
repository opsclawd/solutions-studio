import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type {
  ConfirmedDesignObservationDto,
  DesignArtifactSummaryDto,
  DesignPackageAssetEntryDto,
  DesignScreenMetadataDto,
  EpicDesignBranchConfigDto,
  EpicDesignBriefRevisionDto,
  EpicVisualIntentContractRevisionDto,
  VisualIntentContractLiveReportDto
} from '@solutions-studio/contracts';
import { evaluateDesignBranchPolicy } from '@solutions-studio/domain';
import { getDesignArtifact, listDesignArtifacts } from '../../knowledge/api/designArtifactsApi';
import { apiClient } from '../../review/api/client';
import { AsyncOperationProgressBanner } from '../../shared/AsyncOperationProgressBanner';
import { useAsyncOperationState } from '../../shared/asyncOperations';
import { createNonOverlappingPoller } from '../../shared/useNonOverlappingPolling';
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
import {
  buildPrepopulatedScreenRows,
  buildVisualTransmissionConsentInput,
  isImageDesignAsset,
  resolveAssetInspectionStatus,
  resolveContractPinnedRevisionId,
  resolvePinnedDesignPackageTarget,
  type AssetInspectionStatus,
  type PrepopulatedScreenRow
} from '../state/designReconciliationHelpers';
import { useDesignAssetThumbnails } from '../state/useDesignAssetThumbnails';

export interface PinnedDesignPackageState {
  readonly artifactId: string;
  readonly revisionId: string;
  readonly assets: readonly DesignPackageAssetEntryDto[];
  readonly screens: readonly DesignScreenMetadataDto[];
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
  readonly initialPinnedPackage?: PinnedDesignPackageState | null;
}

function statusBadgeClassName(status: AssetInspectionStatus): string {
  switch (status.kind) {
    case 'inspected':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'omitted':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'pending':
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export function DesignReconciliationPanel({
  productId,
  initiativeId,
  candidateId,
  designBranch,
  latestDesignBrief,
  latestVisualIntentContract,
  liveReport,
  onUpdated,
  initialPinnedPackage = null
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
  const [showCustomObservationForm, setShowCustomObservationForm] = useState(false);
  const [rowDrafts, setRowDrafts] = useState<
    Record<string, { readonly observedElement: string; readonly behavioralNote: string }>
  >({});
  const [savedObservationsById, setSavedObservationsById] = useState<
    Record<string, ConfirmedDesignObservationDto>
  >({});
  const [approvalRationale, setApprovalRationale] = useState('');
  const [availableDesigns, setAvailableDesigns] = useState<readonly DesignArtifactSummaryDto[]>([]);
  const [pinnedPackage, setPinnedPackage] = useState<PinnedDesignPackageState | null>(
    initialPinnedPackage
  );
  const [selectedConsentAssetIds, setSelectedConsentAssetIds] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [lightboxAsset, setLightboxAsset] = useState<{
    readonly asset: DesignPackageAssetEntryDto;
    readonly url: string;
  } | null>(null);
  const [visualProviderName, setVisualProviderName] = useState<string>('antigravity-cli');
  const reconcileProgress = useAsyncOperationState();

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

  const branchInitPkgRevisionId = designBranch.initiativeDesignPackageRevisionId;
  const branchProdSysRevisionId = designBranch.productDesignSystemRevisionId;
  const contractInitPkgRevisionId =
    latestVisualIntentContract?.pinnedInputs.initiativeDesignPackage?.revisionId;
  const contractInitPkgArtifactId =
    latestVisualIntentContract?.pinnedInputs.initiativeDesignPackage?.artifactId;
  const contractProdSysRevisionId =
    latestVisualIntentContract?.pinnedInputs.productDesignSystem?.revisionId;
  const contractProdSysArtifactId =
    latestVisualIntentContract?.pinnedInputs.productDesignSystem?.artifactId;

  useEffect(() => {
    let cancelled = false;
    const { pinnedRevId, pinnedArtifactId } = resolvePinnedDesignPackageTarget({
      designBranch,
      latestVisualIntentContract,
      availableDesigns
    });

    if (!pinnedArtifactId && !pinnedRevId) {
      if (!initialPinnedPackage) {
        setPinnedPackage(null);
      }
      return;
    }

    const loadPinnedPackage = async () => {
      if (pinnedArtifactId) {
        const res = await getDesignArtifact(productId, pinnedArtifactId, initiativeId);
        if (cancelled) return;
        const targetRev = pinnedRevId
          ? res.revisions.find((r) => r.id === pinnedRevId)
          : res.revisions[res.revisions.length - 1];
        if (!targetRev) {
          setPinnedPackage(null);
          return;
        }
        setPinnedPackage({
          artifactId: pinnedArtifactId,
          revisionId: targetRev.id,
          assets: targetRev.assets,
          screens: targetRev.screens ?? []
        });
        return;
      }

      if (pinnedRevId && availableDesigns.length > 0) {
        for (const design of availableDesigns) {
          try {
            const res = await getDesignArtifact(productId, design.id, initiativeId);
            if (cancelled) return;
            const targetRev = res.revisions.find((r) => r.id === pinnedRevId);
            if (targetRev) {
              setPinnedPackage({
                artifactId: design.id,
                revisionId: targetRev.id,
                assets: targetRev.assets,
                screens: targetRev.screens ?? []
              });
              return;
            }
          } catch {
            // Continue checking remaining artifacts
          }
        }
      }

      if (!cancelled) {
        setPinnedPackage(null);
      }
    };

    loadPinnedPackage().catch(() => {
      if (!cancelled) {
        setPinnedPackage(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    availableDesigns,
    branchInitPkgRevisionId,
    branchProdSysRevisionId,
    contractInitPkgArtifactId,
    contractInitPkgRevisionId,
    contractProdSysArtifactId,
    contractProdSysRevisionId,
    initiativeId,
    initialPinnedPackage,
    productId
  ]);

  const screenshotAssets = useMemo(
    () => (pinnedPackage?.assets ?? []).filter(isImageDesignAsset),
    [pinnedPackage?.assets]
  );

  const screenshotSignature = useMemo(
    () =>
      `${pinnedPackage?.revisionId ?? 'none'}::${screenshotAssets
        .map((a) => `${a.assetId}:${a.contentHash}`)
        .join('|')}`,
    [pinnedPackage?.revisionId, screenshotAssets]
  );

  // Fail-closed: reset consent selections whenever the pinned revision or asset hashes change.
  useEffect(() => {
    setSelectedConsentAssetIds(new Set());
    setLightboxAsset(null);
  }, [screenshotSignature]);

  const thumbnails = useDesignAssetThumbnails({
    productId,
    initiativeId,
    artifactId: pinnedPackage?.artifactId,
    revisionId: pinnedPackage?.revisionId,
    assets: screenshotAssets
  });

  const contractPinnedRevisionId = resolveContractPinnedRevisionId(latestVisualIntentContract);
  const disclosure = latestVisualIntentContract?.visualAnalysisDisclosure;

  const prepopulatedRows: readonly PrepopulatedScreenRow[] = useMemo(
    () =>
      buildPrepopulatedScreenRows({
        assets: screenshotAssets,
        screensMetadata: pinnedPackage?.screens,
        reconciledScreens: latestVisualIntentContract?.screens
      }),
    [latestVisualIntentContract?.screens, pinnedPackage?.screens, screenshotAssets]
  );

  const allScreenshotsConsented =
    screenshotAssets.length > 0 && selectedConsentAssetIds.size === screenshotAssets.length;
  const anyScreenshotConsented = selectedConsentAssetIds.size > 0;

  const handleToggleAllConsent = (checked: boolean) => {
    if (checked) {
      setSelectedConsentAssetIds(new Set(screenshotAssets.map((a) => a.assetId)));
    } else {
      setSelectedConsentAssetIds(new Set());
    }
  };

  const handleToggleAssetConsent = (assetId: string, checked: boolean) => {
    setSelectedConsentAssetIds((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(assetId);
      } else {
        next.delete(assetId);
      }
      return next;
    });
  };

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

  const resolveObservationArtifactIds = () => {
    const artifactId =
      pinnedPackage?.artifactId ??
      latestVisualIntentContract?.pinnedInputs.initiativeDesignPackage?.artifactId ??
      latestVisualIntentContract?.pinnedInputs.productDesignSystem?.artifactId ??
      'design-artifact';
    const revisionId =
      pinnedPackage?.revisionId ??
      designBranch.initiativeDesignPackageRevisionId ??
      designBranch.productDesignSystemRevisionId ??
      contractPinnedRevisionId ??
      'design-revision';
    return { artifactId, revisionId };
  };

  const handleSavePrepopulatedRow = async (row: PrepopulatedScreenRow) => {
    const draft = rowDrafts[row.screenId];
    const observedElement = draft?.observedElement.trim() ?? '';
    const behavioralNote = draft?.behavioralNote.trim() ?? '';
    if (!observedElement) return;

    setBusy(true);
    setError(null);
    try {
      const { artifactId, revisionId } = resolveObservationArtifactIds();
      const res = await upsertCandidateDesignObservations(productId, initiativeId, candidateId, {
        observations: [
          {
            observationId: row.observationId,
            designArtifactId: artifactId,
            designRevisionId: revisionId,
            screenId: row.screenId,
            observedElement,
            ...(behavioralNote ? { behavioralNote } : {})
          }
        ]
      });
      setSavedObservationsById((prev) => {
        const next = { ...prev };
        for (const obs of res.observations) {
          next[obs.observationId] = obs;
        }
        return next;
      });
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save design observation');
    } finally {
      setBusy(false);
    }
  };

  const handleAddObservation = async () => {
    if (!obsScreenId.trim() || !obsElement.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const { artifactId, revisionId } = resolveObservationArtifactIds();
      const res = await upsertCandidateDesignObservations(productId, initiativeId, candidateId, {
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
      setSavedObservationsById((prev) => {
        const next = { ...prev };
        for (const obs of res.observations) {
          next[obs.observationId] = obs;
        }
        return next;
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
    setBusy(true);
    setError(null);
    const consentInput = buildVisualTransmissionConsentInput({
      assets: screenshotAssets,
      selectedAssetIds: selectedConsentAssetIds,
      providerName: visualProviderName
    });
    const statusLabel = consentInput
      ? `Inspecting ${consentInput.consentedAssetHashes.length} screenshot(s) with ${visualProviderName} multimodal vision...`
      : 'Reconciling design metadata and observations...';

    try {
      await reconcileProgress.execute(statusLabel, async ({ onTick, signal }) => {
        const startedMs = Date.now();
        const startedJob = await startAsyncReconcileEpicDesign(
          productId,
          initiativeId,
          candidateId,
          {
            forceReconcile: true,
            ...(consentInput ? { visualTransmissionConsent: consentInput } : {})
          }
        );

        await new Promise<void>((resolve, reject) => {
          let settled = false;
          const tickTimer = setInterval(() => {
            if (!settled) {
              onTick(Math.floor((Date.now() - startedMs) / 1000));
            }
          }, 1000);

          let poller: ReturnType<typeof createNonOverlappingPoller> | null = null;
          const cleanup = () => {
            poller?.stop();
            clearInterval(tickTimer);
            signal.removeEventListener('abort', handleAbort);
          };
          const handleAbort = () => {
            if (settled) return;
            settled = true;
            cleanup();
            reject(new DOMException('Operation aborted', 'AbortError'));
          };

          if (signal.aborted) {
            handleAbort();
            return;
          }
          signal.addEventListener('abort', handleAbort, { once: true });

          poller = createNonOverlappingPoller({
            initialDelayMs: 400,
            intervalMs: 2000,
            retryIntervalMs: 2500,
            maxConsecutiveErrors: 3,
            poll: async () => {
              if (settled) return false;
              const job = await getAsyncDesignReconciliationJob(
                productId,
                initiativeId,
                candidateId,
                startedJob.jobId
              );
              if (settled) return false;
              if (job.status === 'succeeded') {
                settled = true;
                cleanup();
                resolve();
                return false;
              }
              if (job.status === 'failed') {
                settled = true;
                cleanup();
                reject(new Error(job.error ?? 'Failed to reconcile design'));
                return false;
              }
              return true;
            },
            onError: (pollErr, consecutiveErrors) => {
              if (!settled && consecutiveErrors >= 3) {
                settled = true;
                cleanup();
                reject(
                  pollErr instanceof Error
                    ? pollErr
                    : new Error('Lost connection while polling job')
                );
              }
            }
          });
        });

        await onUpdated();
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : 'Failed to start design reconciliation');
      }
    } finally {
      setBusy(false);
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
              className="p-3 rounded-lg bg-indigo-50/70 border border-indigo-200 space-y-2.5"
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
              <p
                data-testid="design-reconciliation-guidance-inspection"
                className="text-xs text-indigo-900"
              >
                Checking a screenshot authorizes sending{' '}
                <strong>only the checked image files</strong> (verified by SHA-256 hash) to{' '}
                <span className="font-mono">{visualProviderName}</span> when you click{' '}
                <strong>Inspect Images &amp; Reconcile</strong>. Unchecked screenshots stay local
                and are never transmitted (recorded as{' '}
                <span className="font-mono">consent-not-granted</span>). Limits: up to 6 images per
                request, 2 MiB each, 8 MiB total.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {screenshotAssets.map((asset) => {
                  const thumb = thumbnails[asset.assetId];
                  const isSelected = selectedConsentAssetIds.has(asset.assetId);
                  const inspectionStatus = resolveAssetInspectionStatus({
                    asset,
                    disclosure,
                    activePinnedRevisionId: pinnedPackage?.revisionId,
                    contractPinnedRevisionId
                  });

                  return (
                    <div
                      key={asset.assetId}
                      data-testid={`design-asset-card-${asset.assetId}`}
                      className="flex items-start gap-2.5 p-2 rounded border border-indigo-100 bg-white/90"
                    >
                      <div className="w-20 h-16 shrink-0 rounded border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                        {thumb?.status === 'loaded' && thumb.url ? (
                          <button
                            type="button"
                            onClick={() => setLightboxAsset({ asset, url: thumb.url! })}
                            title="Click to enlarge screenshot"
                            className="w-full h-full cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            <img
                              src={thumb.url}
                              alt={asset.relativePath}
                              data-testid={`design-asset-thumbnail-${asset.assetId}`}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ) : thumb?.status === 'error' ? (
                          <span
                            data-testid={`design-asset-thumbnail-fallback-${asset.assetId}`}
                            className="text-[10px] text-slate-500 text-center px-1"
                          >
                            Preview unavailable
                          </span>
                        ) : (
                          <span
                            data-testid={`design-asset-thumbnail-loading-${asset.assetId}`}
                            className="text-[10px] text-slate-400 text-center px-1 animate-pulse"
                          >
                            Loading...
                          </span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <label className="flex items-start gap-1.5 text-xs text-slate-900 cursor-pointer min-w-0">
                            <input
                              type="checkbox"
                              data-testid={`design-asset-consent-${asset.assetId}`}
                              checked={isSelected}
                              onChange={(e) =>
                                handleToggleAssetConsent(asset.assetId, e.target.checked)
                              }
                              className="mt-0.5 shrink-0"
                            />
                            <span className="font-mono text-[11px] break-all">
                              {asset.relativePath}
                            </span>
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span>{Math.max(1, Math.round(asset.byteCount / 1024))} KB</span>
                          <span>·</span>
                          <span className="font-mono">{asset.contentHash.slice(0, 10)}</span>
                          {asset.imageDimensions && (
                            <>
                              <span>·</span>
                              <span>
                                {asset.imageDimensions.width}×{asset.imageDimensions.height}
                              </span>
                            </>
                          )}
                        </div>

                        <div>
                          <span
                            data-testid={`design-asset-status-${asset.assetId}`}
                            className={`inline-block px-1.5 py-0.5 text-[10px] font-medium rounded border ${statusBadgeClassName(
                              inspectionStatus
                            )}`}
                          >
                            {inspectionStatus.label}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <label className="flex items-start gap-2 text-xs text-indigo-950 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  data-testid="visual-transmission-consent-checkbox"
                  checked={allScreenshotsConsented}
                  onChange={(e) => handleToggleAllConsent(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Select all {screenshotAssets.length} screenshot(s) for transmission to{' '}
                  <span className="font-mono">{visualProviderName}</span> (
                  {selectedConsentAssetIds.size} of {screenshotAssets.length} selected).
                </span>
              </label>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-medium text-slate-700 block">
                Confirmed Design Observations
              </span>
              <span
                data-testid="design-reconciliation-guidance-observations"
                className="text-[11px] text-slate-600 block"
              >
                AI inspects pixel layout and visible UI elements only for consented screenshots. Use
                Confirmed Design Observations below to confirm, supplement, or correct key UI
                elements, missing states (loading, empty, error), or intended behavior—optional when
                AI inspected all screenshots, and recommended for unconsented screenshots or
                text-only providers.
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
                : anyScreenshotConsented
                  ? 'Inspect Images & Reconcile'
                  : 'Reconcile Design'}
            </button>
          </div>

          <AsyncOperationProgressBanner
            statusMessage={reconcileProgress.statusMessage}
            elapsedSeconds={reconcileProgress.elapsedSeconds}
            testId="design-reconciliation-progress"
          />

          {prepopulatedRows.length > 0 ? (
            <div className="space-y-2">
              {prepopulatedRows.map((row) => {
                const thumb = thumbnails[row.asset.assetId];
                const draft = rowDrafts[row.screenId] ?? {
                  observedElement: '',
                  behavioralNote: ''
                };
                const inspectionStatus = resolveAssetInspectionStatus({
                  asset: row.asset,
                  disclosure,
                  activePinnedRevisionId: pinnedPackage?.revisionId,
                  contractPinnedRevisionId
                });
                const isSavedInSession =
                  Boolean(pinnedPackage?.revisionId) &&
                  savedObservationsById[row.observationId]?.designRevisionId ===
                    pinnedPackage?.revisionId;
                const isConfirmedInContract =
                  Boolean(pinnedPackage?.revisionId) &&
                  contractPinnedRevisionId === pinnedPackage?.revisionId &&
                  Boolean(disclosure?.confirmedObservationIds.includes(row.observationId));
                const isSaved = isSavedInSession || isConfirmedInContract;

                return (
                  <div
                    key={row.observationId}
                    data-testid={`design-observation-row-${row.screenId}`}
                    className="p-2.5 rounded border border-slate-200 bg-slate-50/70 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-10 h-8 shrink-0 rounded border border-slate-200 bg-white overflow-hidden flex items-center justify-center">
                          {thumb?.status === 'loaded' && thumb.url ? (
                            <img
                              src={thumb.url}
                              alt={row.asset.relativePath}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-[9px] text-slate-400">IMG</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-1.5 py-0.5 text-[11px] font-mono rounded bg-slate-200 text-slate-800">
                              {row.screenId}
                            </span>
                            <span className="text-xs font-medium text-slate-900">{row.label}</span>
                            {row.route && (
                              <span className="text-[11px] font-mono text-slate-500">
                                {row.route}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 truncate">
                            {row.asset.relativePath}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-medium rounded border ${statusBadgeClassName(
                            inspectionStatus
                          )}`}
                        >
                          {inspectionStatus.label}
                        </span>
                        {isSaved && (
                          <span
                            data-testid={`design-observation-saved-${row.screenId}`}
                            className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-emerald-100 text-emerald-800 border border-emerald-200"
                          >
                            Saved
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      <input
                        type="text"
                        data-testid={`design-observation-element-${row.screenId}`}
                        value={draft.observedElement}
                        onChange={(e) =>
                          setRowDrafts((prev) => ({
                            ...prev,
                            [row.screenId]: {
                              observedElement: e.target.value,
                              behavioralNote: prev[row.screenId]?.behavioralNote ?? ''
                            }
                          }))
                        }
                        placeholder="Observed UI element"
                        className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          data-testid={`design-observation-note-${row.screenId}`}
                          value={draft.behavioralNote}
                          onChange={(e) =>
                            setRowDrafts((prev) => ({
                              ...prev,
                              [row.screenId]: {
                                observedElement: prev[row.screenId]?.observedElement ?? '',
                                behavioralNote: e.target.value
                              }
                            }))
                          }
                          placeholder="Behavioral note (optional)"
                          className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                        />
                        <button
                          type="button"
                          data-testid={`design-observation-save-${row.screenId}`}
                          disabled={busy || !draft.observedElement.trim()}
                          onClick={() => handleSavePrepopulatedRow(row)}
                          className="px-2.5 py-1 text-xs rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              <div>
                <button
                  type="button"
                  data-testid="design-observation-add-custom-toggle"
                  onClick={() => setShowCustomObservationForm((prev) => !prev)}
                  className="text-xs text-indigo-700 hover:underline"
                >
                  {showCustomObservationForm
                    ? 'Hide custom screen observation'
                    : '+ Add observation for another screen'}
                </button>
              </div>
            </div>
          ) : null}

          {(prepopulatedRows.length === 0 || showCustomObservationForm) && (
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
          )}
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

      {lightboxAsset && (
        <div
          data-testid="design-asset-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${lightboxAsset.asset.relativePath}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4"
          onClick={() => setLightboxAsset(null)}
        >
          <div
            className="max-w-4xl max-h-[90vh] w-full bg-white rounded-lg shadow-xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-2 border-b border-slate-200 bg-slate-50">
              <div className="text-xs font-mono text-slate-800 truncate">
                {lightboxAsset.asset.relativePath}
                {lightboxAsset.asset.imageDimensions
                  ? ` (${lightboxAsset.asset.imageDimensions.width}×${lightboxAsset.asset.imageDimensions.height})`
                  : ''}
              </div>
              <button
                type="button"
                data-testid="design-asset-lightbox-close"
                onClick={() => setLightboxAsset(null)}
                className="px-2 py-1 text-xs rounded border border-slate-300 text-slate-700 hover:bg-slate-100"
              >
                Close
              </button>
            </div>
            <div className="p-4 overflow-auto flex items-center justify-center bg-slate-100">
              <img
                src={lightboxAsset.url}
                alt={lightboxAsset.asset.relativePath}
                className="max-w-full max-h-[75vh] object-contain rounded border border-slate-200 bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
