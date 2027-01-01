import React, { useState } from 'react';
import type {
  EpicSharedSolutionDesignRevisionDto,
  SharedSolutionDesignReadinessReportDto,
  SharedSolutionDesignStalenessReportDto
} from '@solutions-studio/contracts';
import {
  approveEpicSharedSolutionDesign,
  compileEpicSharedSolutionDesign,
  resolveSharedSolutionDesignAssumption,
  resolveSharedSolutionDesignConflict,
  transitionSharedSolutionDesignDecision
} from '../api/epicCompilationApi';
import { useAsyncOperationState } from '../../shared/asyncOperations';
import { AsyncOperationProgressBanner } from '../../shared/AsyncOperationProgressBanner';

export interface SharedSolutionDesignPanelProps {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly latestDesign?: EpicSharedSolutionDesignRevisionDto;
  readonly readiness?: SharedSolutionDesignReadinessReportDto;
  readonly staleness?: SharedSolutionDesignStalenessReportDto;
  readonly onUpdated: () => Promise<void> | void;
  readonly onOpenDecisionQueue?: () => void;
}

export function SharedSolutionDesignPanel({
  productId,
  initiativeId,
  candidateId,
  latestDesign,
  readiness,
  staleness,
  onUpdated,
  onOpenDecisionQueue
}: SharedSolutionDesignPanelProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [approvalRationale, setApprovalRationale] = useState('');
  const [blockerRationales, setBlockerRationales] = useState<Record<string, string>>({});
  const [resolvingKey, setResolvingKey] = useState<string | null>(null);
  const asyncOp = useAsyncOperationState();

  async function handleCompile(forceRecompile = false) {
    setBusy(true);
    setError(null);
    try {
      await asyncOp.execute('Compiling shared solution design...', ({ onTick, signal }) =>
        compileEpicSharedSolutionDesign(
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
      setError(err instanceof Error ? err.message : 'Failed to compile shared solution design');
    } finally {
      setBusy(false);
    }
  }

  async function handleTransitionDecision(
    decisionKey: string,
    targetState: 'ACCEPTED' | 'REJECTED'
  ) {
    if (!latestDesign) return;
    setBusy(true);
    setError(null);
    try {
      await transitionSharedSolutionDesignDecision(
        productId,
        initiativeId,
        candidateId,
        latestDesign.id,
        decisionKey,
        {
          targetState,
          rationale: `${targetState} via Shared Solution Design workspace`
        }
      );
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to transition engineering decision');
    } finally {
      setBusy(false);
    }
  }

  async function handleResolveBlocker(
    kind: 'assumption' | 'conflict',
    itemKey: string,
    action: 'verify' | 'accept' | 'dismiss'
  ) {
    if (!latestDesign) return;
    const stateKey = `${kind}:${itemKey}`;
    const rationale = (blockerRationales[stateKey] ?? '').trim();
    if (!rationale) {
      setError(`Enter a rationale before choosing '${action}' for ${itemKey}.`);
      return;
    }
    setBusy(true);
    setResolvingKey(stateKey);
    setError(null);
    try {
      if (kind === 'assumption') {
        await resolveSharedSolutionDesignAssumption(
          productId,
          initiativeId,
          candidateId,
          latestDesign.id,
          itemKey,
          { action, rationale }
        );
      } else {
        await resolveSharedSolutionDesignConflict(
          productId,
          initiativeId,
          candidateId,
          latestDesign.id,
          itemKey,
          { action, rationale }
        );
      }
      setBlockerRationales((prev) => {
        const next = { ...prev };
        delete next[stateKey];
        return next;
      });
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${action} ${kind} '${itemKey}'`);
    } finally {
      setBusy(false);
      setResolvingKey(null);
    }
  }

  async function handleApprove() {
    if (!latestDesign || !approvalRationale.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await approveEpicSharedSolutionDesign(productId, initiativeId, candidateId, latestDesign.id, {
        rationale: approvalRationale.trim()
      });
      setApprovalRationale('');
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve shared solution design');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="p-4 rounded-lg bg-white border border-slate-200 space-y-4"
      data-testid="shared-solution-design-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Shared Solution Design &amp; Contracts
          </h3>
          <p className="text-xs text-slate-600">
            Repository-aware boundaries, integration contracts, UI constraints, and engineering
            decisions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleCompile(Boolean(latestDesign))}
            className="px-3 py-1.5 text-xs font-medium rounded bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {latestDesign ? 'Recompile Shared Design' : 'Compile Shared Design'}
          </button>
        </div>
      </div>

      <AsyncOperationProgressBanner
        statusMessage={asyncOp.statusMessage}
        elapsedSeconds={asyncOp.elapsedSeconds}
      />

      {error && (
        <div className="p-2.5 rounded bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {!latestDesign && (
        <p className="text-xs text-slate-500">
          Shared solution design has not been compiled yet for this candidate.
        </p>
      )}

      {latestDesign && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-slate-100 font-medium text-slate-800">
              Rev {latestDesign.revisionNumber} · {latestDesign.status}
            </span>
            <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800">
              Policy: {latestDesign.pinnedInputs.policyId} v
              {latestDesign.pinnedInputs.policyRevisionNumber}
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800">
              Foundation: {latestDesign.pinnedInputs.architectureFoundationModelingProfile}
            </span>
            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800">
              Target:{' '}
              {latestDesign.pinnedInputs.targetContext.kind === 'repository-snapshot'
                ? latestDesign.pinnedInputs.targetContext.commitSha.slice(0, 7)
                : latestDesign.pinnedInputs.targetContext.prospectiveRepositorySlug}
            </span>
          </div>

          {staleness?.isStale && (
            <div className="p-2.5 rounded bg-amber-50 border border-amber-200 text-amber-900">
              <strong>Stale Shared Design:</strong> {staleness.reasons.join(', ')}
            </div>
          )}

          {readiness && !readiness.isReadyForApproval && (
            <div className="p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-900">
              <strong>Approval Blocked:</strong>
              <ul className="list-disc pl-4 mt-1 space-y-0.5">
                {readiness.blockers.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h4 className="font-semibold text-slate-800 mb-1">Shared Boundaries</h4>
            <div className="space-y-1.5">
              {latestDesign.sharedBoundaries.map((b) => (
                <div key={b.boundaryKey} className="p-2 rounded border border-slate-200">
                  <div className="font-medium text-slate-900">
                    {b.name} ({b.boundaryKey})
                  </div>
                  <div className="text-slate-600">{b.responsibility}</div>
                  {b.observedRepoRefs.length > 0 && (
                    <div className="text-slate-500 mt-1">
                      Observed: {b.observedRepoRefs.map((r) => r.path).join(', ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <h4 className="font-semibold text-slate-800 mb-1">Integration Contracts</h4>
            <div className="space-y-1.5">
              {latestDesign.integrationContracts.map((c) => (
                <div key={c.contractKey} className="p-2 rounded border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-900">
                      {c.contractKey} [{c.kind}]
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[11px] ${
                        c.compatibilityStatus === 'compatible'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {c.compatibilityStatus}
                    </span>
                  </div>
                  <div className="text-slate-600">{c.contractSummary}</div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h4 className="font-semibold text-slate-800">UI Design Constraints</h4>
              <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-800">
                Owner: {latestDesign.uiDesignConstraints.implementationOwner}
              </span>
              {latestDesign.uiDesignConstraints.externalReferenceArtifacts.length > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                  External HTML/CSS: Reference Only
                </span>
              )}
            </div>
            {latestDesign.uiDesignConstraints.applicable ? (
              <div className="p-2 rounded border border-slate-200 space-y-1">
                <div>
                  Tokens/Themes:{' '}
                  {latestDesign.uiDesignConstraints.observedTokensAndThemes
                    .map((t) => t.path)
                    .join(', ') || 'None'}
                </div>
                <div>
                  Component Libraries:{' '}
                  {latestDesign.uiDesignConstraints.observedComponentLibraries
                    .map((l) => l.name)
                    .join(', ') || 'None'}
                </div>
                <div>
                  Routes:{' '}
                  {latestDesign.uiDesignConstraints.observedRoutes.map((r) => r.path).join(', ') ||
                    'None'}
                </div>
                {latestDesign.uiDesignConstraints.divergences.length > 0 && (
                  <div className="text-rose-700">
                    Divergences:{' '}
                    {latestDesign.uiDesignConstraints.divergences
                      .map((d) => `${d.divergenceKey} (${d.resolutionStatus})`)
                      .join(', ')}
                  </div>
                )}
              </div>
            ) : (
              <div className="text-slate-500">
                Not applicable: {latestDesign.uiDesignConstraints.notApplicableRationale}
              </div>
            )}
          </div>

          {latestDesign.designDecisions.length > 0 && (
            <div>
              <h4 className="font-semibold text-slate-800 mb-1">
                Engineering &amp; Material Decisions
              </h4>
              <div className="space-y-1.5">
                {latestDesign.designDecisions.map((d) => (
                  <div
                    key={d.decisionKey}
                    className="p-2 rounded border border-slate-200 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-medium text-slate-900">
                        {d.title} ({d.decisionClass})
                      </div>
                      <div className="text-slate-600">
                        {d.proposedChoice} · Status: {d.status}
                      </div>
                    </div>
                    {!d.requiresFounderDecision &&
                      d.decisionClass === 'engineering-default' &&
                      d.status === 'proposed' && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleTransitionDecision(d.decisionKey, 'ACCEPTED')}
                            className="px-2 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleTransitionDecision(d.decisionKey, 'REJECTED')}
                            className="px-2 py-1 rounded bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    {d.requiresFounderDecision &&
                      d.status !== 'resolved-by-founder' &&
                      onOpenDecisionQueue && (
                        <button
                          type="button"
                          onClick={onOpenDecisionQueue}
                          data-testid={`ssd-decision-queue-btn-${d.decisionKey}`}
                          className="px-2 py-1 rounded border border-indigo-300 bg-indigo-50 text-indigo-700 font-medium hover:bg-indigo-100"
                        >
                          Open Founder Decision Queue →
                        </button>
                      )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {latestDesign.architectureConflicts.length > 0 && (
            <div data-testid="ssd-architecture-conflicts">
              <h4 className="font-semibold text-slate-800 mb-1">Architecture Conflicts</h4>
              <div className="space-y-2">
                {latestDesign.architectureConflicts.map((c) => {
                  const stateKey = `conflict:${c.conflictKey}`;
                  const rationaleValue = blockerRationales[stateKey] ?? '';
                  const isOpen = c.resolutionStatus === 'open';
                  const canResolve = isOpen && latestDesign.status !== 'APPROVED';
                  return (
                    <div
                      key={c.conflictKey}
                      data-testid={`ssd-conflict-${c.conflictKey}`}
                      className={`p-2.5 rounded border space-y-2 ${
                        c.materiality === 'material' && isOpen
                          ? 'border-rose-200 bg-rose-50/40'
                          : 'border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-medium text-slate-900">
                            {c.conflictKey} [{c.conflictType}]
                          </span>
                          <div className="text-slate-700 mt-0.5">{c.description}</div>
                        </div>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[11px] ${
                            c.materiality === 'material' && isOpen
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {c.materiality} · {c.resolutionStatus}
                        </span>
                      </div>
                      {canResolve && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/70">
                          <input
                            type="text"
                            aria-label={`Rationale for conflict ${c.conflictKey}`}
                            data-testid={`ssd-conflict-rationale-${c.conflictKey}`}
                            value={rationaleValue}
                            onChange={(e) =>
                              setBlockerRationales((prev) => ({
                                ...prev,
                                [stateKey]: e.target.value
                              }))
                            }
                            placeholder="Resolution rationale (required)..."
                            className="flex-1 min-w-[180px] px-2 py-1 rounded border border-slate-300 bg-white text-xs"
                          />
                          <button
                            type="button"
                            disabled={busy || !rationaleValue.trim()}
                            data-testid={`ssd-conflict-verify-${c.conflictKey}`}
                            onClick={() =>
                              handleResolveBlocker('conflict', c.conflictKey, 'verify')
                            }
                            className="px-2 py-1 rounded bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50"
                          >
                            {resolvingKey === stateKey ? 'Saving…' : 'Verify'}
                          </button>
                          <button
                            type="button"
                            disabled={busy || !rationaleValue.trim()}
                            data-testid={`ssd-conflict-accept-${c.conflictKey}`}
                            onClick={() =>
                              handleResolveBlocker('conflict', c.conflictKey, 'accept')
                            }
                            className="px-2 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            disabled={busy || !rationaleValue.trim()}
                            data-testid={`ssd-conflict-dismiss-${c.conflictKey}`}
                            onClick={() =>
                              handleResolveBlocker('conflict', c.conflictKey, 'dismiss')
                            }
                            className="px-2 py-1 rounded bg-slate-600 text-white hover:bg-slate-700 disabled:opacity-50"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {latestDesign.assumptions.length > 0 && (
            <div data-testid="ssd-assumptions">
              <h4 className="font-semibold text-slate-800 mb-1">Assumptions</h4>
              <div className="space-y-2">
                {latestDesign.assumptions.map((a) => {
                  const stateKey = `assumption:${a.assumptionKey}`;
                  const rationaleValue = blockerRationales[stateKey] ?? '';
                  const isUnverified = a.status === 'unverified';
                  const canResolve = isUnverified && latestDesign.status !== 'APPROVED';
                  return (
                    <div
                      key={a.assumptionKey}
                      data-testid={`ssd-assumption-${a.assumptionKey}`}
                      className={`p-2.5 rounded border space-y-2 ${
                        a.materiality === 'material' && isUnverified
                          ? 'border-rose-200 bg-rose-50/40'
                          : 'border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-slate-900">{a.statement}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[11px] ${
                            a.materiality === 'material' && isUnverified
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {a.materiality} · {a.status}
                        </span>
                      </div>
                      {a.rationale && <div className="text-slate-600">{a.rationale}</div>}
                      {canResolve && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/70">
                          <input
                            type="text"
                            aria-label={`Rationale for assumption ${a.assumptionKey}`}
                            data-testid={`ssd-assumption-rationale-${a.assumptionKey}`}
                            value={rationaleValue}
                            onChange={(e) =>
                              setBlockerRationales((prev) => ({
                                ...prev,
                                [stateKey]: e.target.value
                              }))
                            }
                            placeholder="Resolution rationale (required)..."
                            className="flex-1 min-w-[180px] px-2 py-1 rounded border border-slate-300 bg-white text-xs"
                          />
                          <button
                            type="button"
                            disabled={busy || !rationaleValue.trim()}
                            data-testid={`ssd-assumption-verify-${a.assumptionKey}`}
                            onClick={() =>
                              handleResolveBlocker('assumption', a.assumptionKey, 'verify')
                            }
                            className="px-2 py-1 rounded bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50"
                          >
                            {resolvingKey === stateKey ? 'Saving…' : 'Verify'}
                          </button>
                          <button
                            type="button"
                            disabled={busy || !rationaleValue.trim()}
                            data-testid={`ssd-assumption-accept-${a.assumptionKey}`}
                            onClick={() =>
                              handleResolveBlocker('assumption', a.assumptionKey, 'accept')
                            }
                            className="px-2 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            disabled={busy || !rationaleValue.trim()}
                            data-testid={`ssd-assumption-dismiss-${a.assumptionKey}`}
                            onClick={() =>
                              handleResolveBlocker('assumption', a.assumptionKey, 'dismiss')
                            }
                            className="px-2 py-1 rounded bg-slate-600 text-white hover:bg-slate-700 disabled:opacity-50"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {latestDesign.status !== 'APPROVED' && (
            <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={approvalRationale}
                onChange={(e) => setApprovalRationale(e.target.value)}
                placeholder="Human approval rationale..."
                className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded border border-slate-300 text-xs"
              />
              <button
                type="button"
                disabled={busy || !approvalRationale.trim() || !readiness?.isReadyForApproval}
                onClick={handleApprove}
                className="px-3 py-1.5 rounded bg-emerald-700 text-white font-medium hover:bg-emerald-800 disabled:opacity-50"
              >
                Approve Shared Design
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
