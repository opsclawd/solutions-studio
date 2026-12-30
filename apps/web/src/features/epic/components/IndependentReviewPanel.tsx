import React, { useState } from 'react';
import type {
  EpicIndependentReviewDto,
  EpicReviewEscalationDispositionDto,
  IndependentReviewLiveReportDto
} from '@solutions-studio/contracts';
import {
  resolveIndependentReviewEscalation,
  runIndependentEpicReview
} from '../api/epicCompilationApi';
import { useAsyncOperationState } from '../../shared/asyncOperations';
import { AsyncOperationProgressBanner } from '../../shared/AsyncOperationProgressBanner';

export interface IndependentReviewPanelProps {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly latestReview?: EpicIndependentReviewDto;
  readonly liveReport?: IndependentReviewLiveReportDto;
  readonly onUpdated?: () => void | Promise<void>;
}

const VISUAL_BADGE_LABELS: Record<string, string> = {
  'deterministic-check': 'Deterministic Check',
  'visual-observation': 'Visual Observation',
  'visual-inference': 'Visual Inference',
  'not-applicable': 'Non-Visual'
};

export function IndependentReviewPanel({
  productId,
  initiativeId,
  candidateId,
  latestReview,
  liveReport,
  onUpdated
}: IndependentReviewPanelProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rationales, setRationales] = useState<Record<string, string>>({});
  const asyncOp = useAsyncOperationState();

  const handleRunReview = async (forceRerun = false) => {
    setBusy(true);
    setError(null);
    try {
      await asyncOp.execute('Running independent whole-epic review...', ({ onTick, signal }) =>
        runIndependentEpicReview(
          productId,
          initiativeId,
          candidateId,
          { forceRerun },
          { onTick, signal }
        )
      );
      await onUpdated?.();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to run independent epic review');
    } finally {
      setBusy(false);
    }
  };

  const handleResolveEscalation = async (
    escalationId: string,
    disposition: EpicReviewEscalationDispositionDto
  ) => {
    if (!latestReview) return;
    const rationale = (rationales[escalationId] ?? '').trim();
    if (!rationale) {
      setError('Rationale is required to resolve an escalation');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await resolveIndependentReviewEscalation(
        productId,
        initiativeId,
        candidateId,
        latestReview.id,
        escalationId,
        { disposition, rationale }
      );
      await onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve escalation');
    } finally {
      setBusy(false);
    }
  };

  const deterministicFindings =
    latestReview?.findings.filter((f) => f.origin === 'deterministic-structural') ?? [];
  const semanticFindings =
    latestReview?.findings.filter((f) => f.origin === 'semantic-review') ?? [];

  return (
    <section
      data-testid="independent-review-panel"
      className="p-4 rounded-lg bg-white border border-slate-200 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Independent Epic Review &amp; Bounded Remediation
          </h3>
          {latestReview ? (
            <p className="text-xs text-slate-600">
              Review #{latestReview.reviewNumber} · Status:{' '}
              <span className="font-semibold" data-testid="independent-review-status">
                {latestReview.status}
              </span>{' '}
              · Convergence: <span className="font-mono">{latestReview.convergenceStatus}</span> ·
              Attempts: {latestReview.reviewAttempts.length} review /{' '}
              {latestReview.remediationAttempts.length} remediation (max{' '}
              {latestReview.maxRemediationAttempts})
            </p>
          ) : (
            <p className="text-xs text-slate-500">No independent epic review recorded yet.</p>
          )}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleRunReview(false)}
            className="px-3 py-1.5 rounded text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            Run Independent Review
          </button>
          {latestReview && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleRunReview(true)}
              className="px-3 py-1.5 rounded text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Force Fresh Rerun
            </button>
          )}
        </div>
      </div>

      <AsyncOperationProgressBanner
        statusMessage={asyncOp.statusMessage}
        elapsedSeconds={asyncOp.elapsedSeconds}
      />

      {error && (
        <div className="p-2 rounded bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {error}
        </div>
      )}

      {liveReport && !liveReport.isPassed && liveReport.blockerMessages.length > 0 && (
        <div className="p-2 rounded bg-amber-50 border border-amber-200 text-xs text-amber-800">
          <span className="font-semibold">Readiness Blockers:</span>{' '}
          {liveReport.blockerMessages.join('; ')}
        </div>
      )}

      {latestReview && (
        <div className="text-xs text-slate-600 space-y-1">
          <div>
            Initial Story Set:{' '}
            <span className="font-mono">{latestReview.initialStorySetRevisionId}</span> → Final
            Verified Story Set:{' '}
            <span className="font-mono">{latestReview.finalStorySetRevisionId}</span>
          </div>
          {latestReview.remediationAttempts.length > 0 && (
            <div>
              Remediation History:{' '}
              {latestReview.remediationAttempts
                .map(
                  (a) =>
                    `#${a.attemptNumber} (${a.sourceStorySetRevisionId} → ${a.targetStorySetRevisionId}, ${a.operations.length} op(s))`
                )
                .join(' · ')}
            </div>
          )}
        </div>
      )}

      {deterministicFindings.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-xs font-semibold text-slate-800">
            Deterministic Structural Findings ({deterministicFindings.length})
          </h4>
          <ul className="space-y-1.5">
            {deterministicFindings.map((f) => (
              <li
                key={f.id}
                data-testid={`finding-${f.id}`}
                className="p-2 rounded border border-slate-200 bg-slate-50 text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 font-medium">
                    Deterministic
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 font-medium">
                    {VISUAL_BADGE_LABELS[f.visualEvidenceMode] ?? f.visualEvidenceMode}
                  </span>
                  <span className="font-mono text-slate-600">{f.ruleCode}</span>
                  <span className="font-semibold text-slate-900">{f.title}</span>
                  <span className="ml-auto text-slate-600">[{f.status}]</span>
                </div>
                <p className="text-slate-700">{f.description}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {semanticFindings.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-xs font-semibold text-slate-800">
            Semantic Review Findings ({semanticFindings.length})
          </h4>
          <ul className="space-y-1.5">
            {semanticFindings.map((f) => (
              <li
                key={f.id}
                data-testid={`finding-${f.id}`}
                className="p-2 rounded border border-slate-200 bg-slate-50 text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-medium">
                    Semantic
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 font-medium">
                    {VISUAL_BADGE_LABELS[f.visualEvidenceMode] ?? f.visualEvidenceMode}
                  </span>
                  <span className="font-mono text-slate-600">{f.ruleCode}</span>
                  <span className="font-semibold text-slate-900">{f.title}</span>
                  <span className="ml-auto text-slate-600">[{f.status}]</span>
                </div>
                <p className="text-slate-700">{f.description}</p>
                {f.evidence.some(
                  (ev) => ev.visualInspectionRecordId || ev.confirmedObservationId
                ) && (
                  <p className="text-slate-500 font-mono">
                    Cited Visual Evidence:{' '}
                    {f.evidence
                      .map((ev) => ev.visualInspectionRecordId ?? ev.confirmedObservationId)
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {latestReview && latestReview.escalations.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-slate-800">
            Founder Escalations ({latestReview.escalations.length})
          </h4>
          {latestReview.escalations.map((esc) => (
            <div
              key={esc.id}
              data-testid={`escalation-${esc.id}`}
              className="p-2.5 rounded border border-amber-200 bg-amber-50/60 text-xs space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">{esc.summary}</span>
                <span className="font-mono text-slate-700">
                  {esc.status}
                  {esc.disposition ? ` (${esc.disposition})` : ''}
                </span>
              </div>
              {esc.status === 'open' && (
                <div className="space-y-1.5">
                  <input
                    type="text"
                    placeholder="Enter founder rationale..."
                    value={rationales[esc.id] ?? ''}
                    onChange={(e) =>
                      setRationales((prev) => ({ ...prev, [esc.id]: e.target.value }))
                    }
                    className="w-full px-2 py-1 rounded border border-slate-300 bg-white text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    {esc.waivableByFounderDecision && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleResolveEscalation(esc.id, 'accepted-by-founder')}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Accept Semantic Judgment
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleResolveEscalation(esc.id, 'requires-upstream-change-and-rerun')
                      }
                      className="px-2.5 py-1 rounded bg-amber-700 text-white text-xs font-medium hover:bg-amber-800 disabled:opacity-50"
                    >
                      Require Upstream Fix &amp; Rerun
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
