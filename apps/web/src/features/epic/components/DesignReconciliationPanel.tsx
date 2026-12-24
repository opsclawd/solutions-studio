import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type {
  DesignArtifactSummaryDto,
  EpicDesignBranchConfigDto,
  EpicDesignBriefRevisionDto,
  EpicVisualIntentContractRevisionDto,
  VisualIntentContractLiveReportDto
} from '@solutions-studio/contracts';
import { listDesignArtifacts } from '../../knowledge/api/designArtifactsApi';
import { buildScopedWorkflowUrl } from '../../workflow/routes';
import {
  approveEpicVisualIntentContract,
  exportEpicDesignBriefMarkdown,
  generateEpicDesignBrief,
  reconcileEpicDesign,
  refreshAndResumeEpicCompilation,
  upsertCandidateDesignObservations
} from '../api/epicCompilationApi';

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

  useEffect(() => {
    listDesignArtifacts(productId)
      .then((res) => setAvailableDesigns(res.artifacts))
      .catch(() => setAvailableDesigns([]));
  }, [productId]);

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
    setBusy(true);
    setError(null);
    try {
      await reconcileEpicDesign(productId, initiativeId, candidateId, { forceReconcile: true });
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reconcile design');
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

      {designBranch.mode !== 'no-design' && (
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

      {designBranch.mode !== 'no-design' && (
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700">
              Founder-Confirmed Screen Observations (Text-Only / Hybrid Evidence)
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={handleReconcile}
              className="px-2.5 py-1 text-xs rounded bg-indigo-600 text-white disabled:opacity-50"
            >
              Reconcile Design
            </button>
          </div>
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
