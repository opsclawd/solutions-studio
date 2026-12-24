import React, { useState } from 'react';
import type {
  AcceptanceContractLiveReportDto,
  CandidateDigestManifestDto,
  EpicAcceptanceContractRevisionDto,
  EpicCandidateApprovalEvaluationDto,
  EpicCandidateApprovalRecordDto,
  EpicCompilationCandidateDto
} from '@solutions-studio/contracts';
import {
  approveEpicCandidate,
  compileEpicAcceptanceContract,
  downloadPlanningOnlyEpicSpecMarkdown,
  revokeEpicCandidateApproval
} from '../api/epicCompilationApi';

interface EpicAcceptanceContractPanelProps {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidate: EpicCompilationCandidateDto;
  readonly latestAcceptanceContract?: EpicAcceptanceContractRevisionDto;
  readonly liveReport?: AcceptanceContractLiveReportDto;
  readonly candidateDigestManifest?: CandidateDigestManifestDto;
  readonly approvalEvaluation?: EpicCandidateApprovalEvaluationDto;
  readonly approvalHistory?: readonly EpicCandidateApprovalRecordDto[];
  readonly onUpdated: () => void | Promise<void>;
}

export const EpicAcceptanceContractPanel: React.FC<EpicAcceptanceContractPanelProps> = ({
  productId,
  initiativeId,
  candidate,
  latestAcceptanceContract,
  liveReport,
  candidateDigestManifest,
  approvalEvaluation,
  approvalHistory = [],
  onUpdated
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloadedMarkdown, setDownloadedMarkdown] = useState<string | null>(null);
  const [rationale, setRationale] = useState('');
  const [confirmSeedAttestation, setConfirmSeedAttestation] = useState(false);
  const [seedAttestationNote, setSeedAttestationNote] = useState('');
  const [revokeRationale, setRevokeRationale] = useState('');

  const readiness = candidate.readiness;
  const isGreenfieldSeeded =
    candidate.inputManifest.target.mode === 'registered-execution' &&
    candidate.inputManifest.target.architectureOrigin === 'greenfield-seeded';

  async function handleCompile(forceRecompile = false) {
    setBusy(true);
    setError(null);
    try {
      await compileEpicAcceptanceContract(productId, initiativeId, candidate.id, {
        forceRecompile
      });
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to compile acceptance contract');
    } finally {
      setBusy(false);
    }
  }

  async function handleDownloadPlanningSpec() {
    setBusy(true);
    setError(null);
    try {
      const md = await downloadPlanningOnlyEpicSpecMarkdown(productId, initiativeId, candidate.id);
      setDownloadedMarkdown(md);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download planning specification');
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove(e: React.FormEvent) {
    e.preventDefault();
    if (!latestAcceptanceContract || !candidate.candidateDigest) return;
    setBusy(true);
    setError(null);
    try {
      await approveEpicCandidate(productId, initiativeId, candidate.id, {
        expectedCandidateVersion: candidate.version,
        expectedCandidateDigest: candidate.candidateDigest,
        expectedAcceptanceContractRevisionId: latestAcceptanceContract.id,
        expectedAcceptanceContractDigest: latestAcceptanceContract.acceptanceContractDigest,
        rationale: rationale.trim(),
        ...(isGreenfieldSeeded
          ? {
              confirmSeedEvidenceAttestation: confirmSeedAttestation,
              ...(seedAttestationNote.trim()
                ? { seedAttestationNote: seedAttestationNote.trim() }
                : {})
            }
          : {})
      });
      setRationale('');
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve candidate');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke() {
    if (!revokeRationale.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await revokeEpicCandidateApproval(productId, initiativeId, candidate.id, {
        rationale: revokeRationale.trim()
      });
      setRevokeRationale('');
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke approval');
    } finally {
      setBusy(false);
    }
  }

  const readinessBadgeClass =
    readiness.status === 'execution-ready'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
      : readiness.status === 'planning-only'
        ? 'bg-amber-100 text-amber-800 border-amber-300'
        : 'bg-rose-100 text-rose-800 border-rose-300';

  return (
    <div
      className="p-4 rounded-lg border border-slate-200 bg-white space-y-4"
      data-testid="epic-acceptance-contract-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Epic Acceptance Contract, Integration Story &amp; Readiness
          </h3>
          <p className="text-xs text-slate-500">
            Whole-epic readiness, final integration story, exact candidate digest, and founder
            approval.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${readinessBadgeClass}`}
            data-testid="whole-epic-readiness-status"
          >
            {readiness.status}
          </span>
          {approvalEvaluation && (
            <span
              className="px-2.5 py-0.5 rounded-full text-xs font-semibold border bg-slate-100 text-slate-800 border-slate-300"
              data-testid="candidate-approval-disposition"
            >
              {approvalEvaluation.disposition}
            </span>
          )}
        </div>
      </div>

      {error && (
        <div
          className="p-2.5 rounded bg-rose-50 border border-rose-200 text-xs text-rose-800"
          role="alert"
        >
          {error}
        </div>
      )}

      {approvalEvaluation?.disposition === 'STALE_APPROVAL' && (
        <div
          className="p-3 rounded bg-amber-50 border border-amber-300 text-xs text-amber-900"
          data-testid="stale-approval-banner"
        >
          <strong>Approval Stale:</strong> Upstream inputs, policy, seed evidence, or acceptance
          contract changed since approval. Re-verify and re-approve before export.
          {approvalEvaluation.staleReasons.length > 0 && (
            <ul className="list-disc pl-4 mt-1 space-y-0.5">
              {approvalEvaluation.staleReasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {readiness.blockers.length > 0 && (
        <div className="p-3 rounded bg-slate-50 border border-slate-200 text-xs space-y-1">
          <div className="font-semibold text-slate-800">
            Readiness Blockers ({readiness.blockers.length})
          </div>
          <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
            {readiness.blockers.map((b, idx) => (
              <li key={`${b.code}-${idx}`}>
                <code className="font-mono text-[11px]">{b.code}</code>: {b.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => handleCompile(false)}
          className="px-3 py-1.5 rounded text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
          data-testid="compile-acceptance-contract-btn"
        >
          {latestAcceptanceContract
            ? 'Verify / Re-evaluate Contract'
            : 'Compile Acceptance Contract'}
        </button>
        {latestAcceptanceContract && (
          <button
            type="button"
            disabled={busy}
            onClick={() => handleCompile(true)}
            className="px-3 py-1.5 rounded text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Force Recompile
          </button>
        )}
        <button
          type="button"
          disabled={busy || !readiness.isPlanningDownloadable || !latestAcceptanceContract}
          onClick={handleDownloadPlanningSpec}
          className="px-3 py-1.5 rounded text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          data-testid="download-planning-spec-btn"
        >
          Download Planning Spec (Markdown)
        </button>
      </div>

      {downloadedMarkdown && (
        <div
          className="p-3 rounded bg-slate-50 border border-slate-200 text-xs"
          data-testid="planning-spec-markdown-preview"
        >
          <div className="font-semibold mb-1">Planning Specification Preview</div>
          <pre className="whitespace-pre-wrap font-mono text-[11px] max-h-64 overflow-auto">
            {downloadedMarkdown}
          </pre>
        </div>
      )}

      {latestAcceptanceContract && (
        <div className="space-y-3 text-xs">
          <div className="p-3 rounded bg-slate-50 border border-slate-200 space-y-1">
            <div>
              <strong>Contract Revision:</strong> <code>{latestAcceptanceContract.id}</code> (rev{' '}
              {latestAcceptanceContract.revisionNumber}, status {latestAcceptanceContract.status})
            </div>
            <div>
              <strong>Contract Digest:</strong>{' '}
              <code className="font-mono text-[11px]">
                {latestAcceptanceContract.acceptanceContractDigest}
              </code>
            </div>
            {candidate.candidateDigest && (
              <div>
                <strong>Exact Candidate Digest:</strong>{' '}
                <code className="font-mono text-[11px]" data-testid="exact-candidate-digest">
                  {candidate.candidateDigest}
                </code>
              </div>
            )}
            {liveReport && (
              <div>
                <strong>Live Validation:</strong> {liveReport.isValid ? 'Valid' : 'Invalid'} |{' '}
                {liveReport.isStale ? 'Stale' : 'Fresh'}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 rounded border border-slate-200">
              <h4 className="font-semibold text-slate-800 mb-1">
                Measurable Outcomes ({latestAcceptanceContract.measurableOutcomes.length})
              </h4>
              <ul className="list-disc pl-4 space-y-1 text-slate-700">
                {latestAcceptanceContract.measurableOutcomes.map((o) => (
                  <li key={o.outcomeId}>
                    <strong>{o.title}</strong> ({o.category}): {o.measurableTarget}
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-3 rounded border border-slate-200">
              <h4 className="font-semibold text-slate-800 mb-1">Final Integration Story</h4>
              <div className="space-y-1 text-slate-700">
                <div>
                  <strong>ID:</strong>{' '}
                  <code>{latestAcceptanceContract.finalIntegrationStory.story.id}</code>
                </div>
                <div>
                  <strong>Title:</strong>{' '}
                  {latestAcceptanceContract.finalIntegrationStory.story.title}
                </div>
                <div>
                  <strong>Terminal Dependencies:</strong>{' '}
                  {latestAcceptanceContract.finalIntegrationStory.terminalPrerequisiteStoryIds.join(
                    ', '
                  ) || 'None'}
                </div>
                <div>
                  <strong>Combined Order:</strong>{' '}
                  {latestAcceptanceContract.finalIntegrationStory.combinedExecutionOrder.join(
                    ' → '
                  )}
                </div>
              </div>
            </div>
          </div>

          {latestAcceptanceContract.architectureVerification.seedEvidenceBinding && (
            <div className="p-3 rounded border border-slate-200 bg-slate-50 space-y-1">
              <h4 className="font-semibold text-slate-800">
                Greenfield Seed Evidence Binding (Observed Facts vs Operator Attestations)
              </h4>
              <div>
                <strong>Observed Facts:</strong>{' '}
                {latestAcceptanceContract.architectureVerification.seedEvidenceBinding.observedRepositoryFacts.join(
                  '; '
                )}
              </div>
              <div>
                <strong>Operator Attestations:</strong>{' '}
                {latestAcceptanceContract.architectureVerification.seedEvidenceBinding.operatorAttestations.join(
                  '; '
                )}
              </div>
            </div>
          )}

          <div className="p-3 rounded border border-slate-200">
            <h4 className="font-semibold text-slate-800 mb-1">Visual Fidelity Verification</h4>
            {latestAcceptanceContract.visualVerification.applicable ? (
              <div className="text-slate-700 space-y-1">
                <div>
                  <strong>Visual Intent Contract:</strong>{' '}
                  <code>
                    {latestAcceptanceContract.visualVerification.visualIntentContractRevisionId}
                  </code>
                </div>
                <div>
                  <strong>Approved Asset Hashes:</strong>{' '}
                  {latestAcceptanceContract.visualVerification.approvedAssetHashes.length}
                </div>
                <div>
                  <strong>Protocol:</strong>{' '}
                  {latestAcceptanceContract.visualVerification.screenshotComparisonProtocol}
                </div>
              </div>
            ) : (
              <div className="text-slate-600">
                Not required: {latestAcceptanceContract.visualVerification.rationale}
              </div>
            )}
          </div>

          {candidateDigestManifest && (
            <details className="p-3 rounded border border-slate-200 bg-slate-50">
              <summary className="cursor-pointer font-semibold text-slate-800">
                Candidate Digest Manifest (schema v{candidateDigestManifest.schemaVersion})
              </summary>
              <pre className="mt-2 whitespace-pre-wrap font-mono text-[11px] max-h-48 overflow-auto">
                {JSON.stringify(candidateDigestManifest, null, 2)}
              </pre>
            </details>
          )}
        </div>
      )}

      {readiness.canApproveForExecution &&
        latestAcceptanceContract &&
        candidate.candidateDigest &&
        approvalEvaluation?.disposition !== 'APPROVED' && (
          <form
            onSubmit={handleApprove}
            className="p-3 rounded border border-emerald-200 bg-emerald-50 space-y-2 text-xs"
            data-testid="founder-approve-candidate-form"
          >
            <h4 className="font-semibold text-emerald-900">Founder Execution Readiness Approval</h4>
            <textarea
              value={rationale}
              onChange={(e) => setRationale(e.target.value)}
              placeholder="Enter approval rationale binding this exact candidate digest..."
              rows={2}
              required
              className="w-full p-2 rounded border border-emerald-300 bg-white text-slate-900"
              data-testid="approve-candidate-rationale-input"
            />
            {isGreenfieldSeeded && (
              <div className="space-y-1">
                <label className="flex items-center gap-2 text-emerald-900 font-medium">
                  <input
                    type="checkbox"
                    checked={confirmSeedAttestation}
                    onChange={(e) => setConfirmSeedAttestation(e.target.checked)}
                    required
                  />
                  Confirm operator greenfield seed evidence attestation
                </label>
                <input
                  type="text"
                  value={seedAttestationNote}
                  onChange={(e) => setSeedAttestationNote(e.target.value)}
                  placeholder="Optional seed attestation confirmation note"
                  className="w-full p-1.5 rounded border border-emerald-300 bg-white text-slate-900"
                />
              </div>
            )}
            <button
              type="submit"
              disabled={busy || !rationale.trim()}
              className="px-3 py-1.5 rounded text-xs font-semibold bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50"
              data-testid="approve-candidate-submit-btn"
            >
              Approve Exact Candidate Revision
            </button>
          </form>
        )}

      {approvalEvaluation?.disposition === 'APPROVED' && (
        <div className="p-3 rounded border border-emerald-300 bg-emerald-50 space-y-2 text-xs">
          <div className="font-semibold text-emerald-900">
            Approved for Execution (v{approvalEvaluation.activeApproval?.candidateVersion},{' '}
            <code>{approvalEvaluation.activeApproval?.candidateDigest.slice(0, 12)}...</code>)
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={revokeRationale}
              onChange={(e) => setRevokeRationale(e.target.value)}
              placeholder="Revocation rationale..."
              className="flex-1 p-1.5 rounded border border-slate-300 bg-white"
            />
            <button
              type="button"
              disabled={busy || !revokeRationale.trim()}
              onClick={handleRevoke}
              className="px-3 py-1.5 rounded text-xs font-medium bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50"
            >
              Revoke Approval
            </button>
          </div>
        </div>
      )}

      {approvalHistory.length > 0 && (
        <div className="text-xs space-y-1">
          <div className="font-semibold text-slate-800">Approval Audit History</div>
          <ul className="space-y-1">
            {approvalHistory.map((a) => (
              <li
                key={a.id}
                className="p-2 rounded border border-slate-200 bg-slate-50 flex justify-between"
              >
                <span>
                  <strong>{a.status}</strong> by {a.actor.name} — {a.rationale}
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {a.candidateDigest.slice(0, 12)}...
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
