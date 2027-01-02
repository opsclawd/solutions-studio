'use client';

import React, { useState } from 'react';
import type {
  EpicBehavioralSpecReadinessReportDto,
  EpicBehavioralSpecRevisionDto,
  EpicBehavioralSpecStalenessReportDto
} from '@solutions-studio/contracts';
import { approveEpicBehavioralSpec, compileEpicBehavioralSpec } from '../api/epicCompilationApi';
import { useAsyncOperationState } from '../../shared/asyncOperations';
import { AsyncOperationProgressBanner } from '../../shared/AsyncOperationProgressBanner';

export interface BehavioralSpecPanelProps {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly latestSpec?: EpicBehavioralSpecRevisionDto;
  readonly readiness?: EpicBehavioralSpecReadinessReportDto;
  readonly staleness?: EpicBehavioralSpecStalenessReportDto;
  readonly onUpdated: () => Promise<void>;
  readonly onOpenDecisionQueue?: () => void;
}

export function BehavioralSpecPanel({
  productId,
  initiativeId,
  candidateId,
  latestSpec,
  readiness,
  staleness,
  onUpdated,
  onOpenDecisionQueue
}: BehavioralSpecPanelProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [approvalRationale, setApprovalRationale] = useState(
    'Verified behavioral specification and baseline alignment'
  );
  const asyncOp = useAsyncOperationState();

  async function handleCompile(forceRecompile = false) {
    setBusy(true);
    setError(undefined);
    try {
      await asyncOp.execute('Compiling epic behavioral specification...', ({ onTick, signal }) =>
        compileEpicBehavioralSpec(
          productId,
          initiativeId,
          candidateId,
          { forceRecompile },
          { onTick, signal }
        )
      );
      await onUpdated();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to compile behavioral specification');
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove() {
    if (!latestSpec) return;
    setBusy(true);
    setError(undefined);
    try {
      await approveEpicBehavioralSpec(productId, initiativeId, candidateId, latestSpec.id, {
        rationale: approvalRationale.trim() || 'Approved by founder'
      });
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve behavioral specification');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      data-testid="behavioral-spec-panel"
      className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-slate-900">
              Epic Behavioral Specification
            </h3>
            {latestSpec && (
              <>
                <span
                  data-testid="behavioral-spec-status"
                  className={`px-2 py-0.5 rounded text-xs font-semibold ${
                    latestSpec.status === 'APPROVED'
                      ? 'bg-emerald-100 text-emerald-800'
                      : latestSpec.status === 'STALE'
                        ? 'bg-orange-100 text-orange-800'
                        : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {latestSpec.status}
                </span>
                <span
                  data-testid="behavioral-spec-authority"
                  className="px-2 py-0.5 rounded text-xs font-medium bg-slate-200 text-slate-800"
                >
                  {latestSpec.authorityClassification}
                </span>
                <span className="px-2 py-0.5 rounded text-xs font-medium bg-indigo-100 text-indigo-800">
                  rev {latestSpec.revisionNumber}
                </span>
              </>
            )}
          </div>
          {latestSpec && (
            <p className="text-xs text-slate-600 mt-1">
              Mode: <strong>{latestSpec.planningMode}</strong> | Baseline:{' '}
              <strong>{latestSpec.baselineResolution.mode}</strong>
              {latestSpec.baselineResolution.pinnedBaselineId
                ? ` (${latestSpec.baselineResolution.pinnedBaselineId})`
                : ''}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="compile-behavioral-spec-btn"
            onClick={() => void handleCompile(Boolean(latestSpec))}
            disabled={busy}
            className="px-3 py-1.5 rounded bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            {latestSpec ? 'Recompile Spec' : 'Compile Behavioral Spec'}
          </button>
          {latestSpec && latestSpec.status !== 'APPROVED' && (
            <>
              <input
                aria-label="Spec Approval Rationale"
                type="text"
                value={approvalRationale}
                onChange={(e) => setApprovalRationale(e.target.value)}
                className="rounded border border-slate-300 px-2 py-1 text-xs bg-white"
              />
              <button
                type="button"
                data-testid="approve-behavioral-spec-btn"
                onClick={() => void handleApprove()}
                disabled={busy}
                className="px-3 py-1.5 rounded bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-50"
              >
                Approve Spec
              </button>
            </>
          )}
        </div>
      </div>

      <AsyncOperationProgressBanner
        statusMessage={asyncOp.statusMessage}
        elapsedSeconds={asyncOp.elapsedSeconds}
      />

      {error && (
        <div
          role="alert"
          data-testid="behavioral-spec-error"
          className="p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-800 text-xs"
        >
          {error}
        </div>
      )}

      {!latestSpec && (
        <p className="text-xs text-slate-600">
          No behavioral specification revision has been compiled yet for this candidate.
        </p>
      )}

      {latestSpec && (
        <div className="space-y-4">
          {staleness?.isStale && (
            <div
              data-testid="behavioral-spec-staleness-banner"
              className="p-2.5 rounded bg-orange-50 border border-orange-200 text-orange-900 text-xs space-y-1"
            >
              <strong>Stale Inputs Detected:</strong>
              <ul className="list-disc pl-4">
                {staleness.reasons.map((r, i) => (
                  <li key={`${r.code}-${i}`}>
                    {r.code}: {r.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {readiness && !readiness.isReadyForApproval && (
            <div
              data-testid="behavioral-spec-readiness-blockers"
              className="p-2.5 rounded bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1"
            >
              <div className="flex items-center justify-between">
                <strong>Approval Readiness Blockers:</strong>
                {onOpenDecisionQueue ? (
                  <button
                    type="button"
                    onClick={onOpenDecisionQueue}
                    className="underline font-medium text-indigo-700"
                  >
                    Open Founder Decision Queue
                  </button>
                ) : (
                  <a
                    href={`/discovery?productId=${encodeURIComponent(productId)}&initiativeId=${encodeURIComponent(initiativeId)}`}
                    className="underline font-medium text-indigo-700"
                  >
                    Open Founder Decision Queue
                  </a>
                )}
              </div>
              <ul className="list-disc pl-4">
                {readiness.blockers.map((b, i) => (
                  <li key={`${b.code}-${i}`}>
                    <strong>{b.code}:</strong> {b.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded bg-white border border-slate-200 space-y-1">
              <div className="font-semibold text-slate-800">Target Grounding</div>
              {latestSpec.targetContext.mode === 'greenfield-planning-only' ? (
                <>
                  <div>
                    Prospective Repo:{' '}
                    <code>{latestSpec.targetContext.prospectiveRepositorySlug}</code> (
                    {latestSpec.targetContext.hasObservedImplementation
                      ? 'seeded-pending-revalidation'
                      : 'no-observed-implementation'}
                    )
                  </div>
                  <ul className="list-disc pl-4 text-slate-600">
                    {latestSpec.targetContext.statedLimitations.map((lim, i) => (
                      <li key={i}>{lim}</li>
                    ))}
                  </ul>
                </>
              ) : (
                <div>
                  Repo: <code>{latestSpec.targetContext.repositorySlug}</code> | Snapshot:{' '}
                  <code>{latestSpec.targetContext.repositorySnapshotId}</code> (
                  <code>{latestSpec.targetContext.commitSha.slice(0, 8)}</code>)
                </div>
              )}
            </div>

            <div className="p-3 rounded bg-white border border-slate-200 space-y-1">
              <div className="font-semibold text-slate-800">
                UI Context ({latestSpec.uiContext.uiApplicability})
              </div>
              {latestSpec.uiContext.uiApplicability === 'not-applicable' ? (
                <div className="text-slate-600">{latestSpec.uiContext.notApplicableRationale}</div>
              ) : (
                <>
                  <div>
                    Design Refs: {latestSpec.uiContext.designReferences.length} | Interactions:{' '}
                    {latestSpec.uiContext.knownInteractions.length} | Unresolved Gaps:{' '}
                    {latestSpec.uiContext.unresolvedBehavioralGaps.length}
                  </div>
                  {latestSpec.uiContext.visualInspectionDisclosure && (
                    <div className="text-slate-500">
                      {latestSpec.uiContext.visualInspectionDisclosure.notice}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-800">
              Specification Sections ({latestSpec.sections.length}/10)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {latestSpec.sections.map((section) => (
                <div
                  key={section.sectionKey}
                  data-testid={`spec-section-${section.sectionKey}`}
                  className="p-2.5 rounded bg-white border border-slate-200 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">{section.title}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px]">
                      {section.applicability}
                    </span>
                  </div>
                  <p className="text-slate-600">{section.summary}</p>
                  {section.clauses.length > 0 && (
                    <ul className="space-y-1 pt-1 border-t border-slate-100">
                      {section.clauses.map((c) => (
                        <li key={c.clauseId} className="text-slate-700">
                          <span className="font-mono text-[10px] px-1 rounded bg-slate-100 mr-1">
                            {c.behaviorChangeKind}
                          </span>
                          <span className="font-mono text-[10px] px-1 rounded bg-indigo-50 text-indigo-700 mr-1">
                            {c.authorityStatus}
                          </span>
                          {c.statement}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
