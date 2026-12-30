import React, { useState } from 'react';
import type { EpicStorySetRevisionDto, StorySetLiveReportDto } from '@solutions-studio/contracts';
import { approveEpicStorySet, compileEpicStorySet } from '../api/epicCompilationApi';
import { useAsyncOperationState } from '../../shared/asyncOperations';
import { AsyncOperationProgressBanner } from '../../shared/AsyncOperationProgressBanner';

export interface StorySetPanelProps {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly latestStorySet?: EpicStorySetRevisionDto;
  readonly liveReport?: StorySetLiveReportDto;
  readonly onUpdated?: () => void | Promise<void>;
}

export function StorySetPanel({
  productId,
  initiativeId,
  candidateId,
  latestStorySet,
  liveReport,
  onUpdated
}: StorySetPanelProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const asyncOp = useAsyncOperationState();

  const handleCompile = async (forceRecompile = false) => {
    setBusy(true);
    setError(null);
    try {
      await asyncOp.execute(
        'Decomposing and compiling whole-epic story set...',
        ({ onTick, signal }) =>
          compileEpicStorySet(
            productId,
            initiativeId,
            candidateId,
            { forceRecompile },
            { onTick, signal }
          )
      );
      await onUpdated?.();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to compile story set');
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async () => {
    if (!latestStorySet) return;
    setBusy(true);
    setError(null);
    try {
      await approveEpicStorySet(productId, initiativeId, candidateId, latestStorySet.id, {
        expectedStorySetContentDigest: latestStorySet.storySetContentDigest
      });
      await onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve story set');
    } finally {
      setBusy(false);
    }
  };

  const isStale = Boolean(liveReport?.isStale || latestStorySet?.status === 'STALE');
  const canApprove =
    Boolean(latestStorySet) &&
    latestStorySet!.status === 'READY_FOR_APPROVAL' &&
    !isStale &&
    Boolean(latestStorySet!.validationReport.isValid);

  return (
    <div
      className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-3"
      data-testid="story-set-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">
            Whole-Epic Story Set &amp; Decomposition
          </h4>
          {latestStorySet ? (
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-600">
              <span className="px-2 py-0.5 rounded bg-white border border-slate-300 font-medium">
                v{latestStorySet.revisionNumber} · {latestStorySet.status}
              </span>
              <span
                className={`px-2 py-0.5 rounded font-medium ${
                  latestStorySet.promotionStatus === 'promoted'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {latestStorySet.promotionStatus}
              </span>
              <span>Strategy: {latestStorySet.decompositionPlan.strategy}</span>
              <span>
                Coverage: {latestStorySet.coverageReport.coveragePercentage}% (
                {latestStorySet.coverageReport.assignedRequirementRevisionIds.length}/
                {latestStorySet.coverageReport.inScopeRequirementRevisionIds.length})
              </span>
              {latestStorySet.executionOrder && latestStorySet.executionOrder.length > 0 && (
                <span data-testid="story-set-execution-order" className="font-mono">
                  Order: {latestStorySet.executionOrder.join(' → ')}
                </span>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500 mt-1">No story set compiled yet.</p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleCompile(Boolean(latestStorySet))}
            className="px-3 py-1.5 rounded text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {latestStorySet ? 'Recompile Story Set' : 'Compile Story Set'}
          </button>
          {latestStorySet && latestStorySet.status !== 'APPROVED' && (
            <button
              type="button"
              disabled={busy || !canApprove}
              onClick={handleApprove}
              className="px-3 py-1.5 rounded text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              Approve &amp; Promote Story Set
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

      {isStale && (
        <div className="p-2 rounded bg-amber-50 border border-amber-200 text-xs text-amber-800">
          <strong>Stale:</strong>{' '}
          {(liveReport?.staleReasons ?? latestStorySet?.staleReasons ?? []).join('; ') ||
            'Upstream inputs changed'}
        </div>
      )}

      {latestStorySet && !latestStorySet.validationReport.isValid && (
        <div className="p-2 rounded bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
          <div className="font-semibold">Validation Blockers (cannot approve or promote):</div>
          <ul className="list-disc pl-4 space-y-0.5">
            {latestStorySet.validationReport.issues.map((issue, idx) => (
              <li key={`${issue.code}-${idx}`}>
                <span className="font-mono">[{issue.code}]</span> {issue.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {latestStorySet && (
        <div className="space-y-2">
          {latestStorySet.decompositionPlan.slices.map((slice) => {
            const staged = latestStorySet.stagedStories.find((s) => s.sliceKey === slice.sliceKey);
            return (
              <div
                key={slice.sliceKey}
                className="p-3 rounded bg-white border border-slate-200 text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-slate-900">
                    {slice.title}{' '}
                    <span className="font-mono text-slate-500">({slice.storyId})</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                      {slice.sliceKind}
                    </span>
                    {staged && (
                      <span
                        className={`px-1.5 py-0.5 rounded ${
                          staged.status === 'generated'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {staged.status}
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-slate-700">{slice.objective}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-slate-600">
                  <div>
                    <span className="font-medium">In Scope:</span> {slice.inScope.join('; ')}
                  </div>
                  <div>
                    <span className="font-medium">Out of Scope:</span> {slice.outOfScope.join('; ')}
                  </div>
                </div>
                <div className="text-slate-600">
                  <span className="font-medium">Requirements:</span>{' '}
                  {slice.requirementRevisionIds.join(', ')}
                  {slice.prerequisiteStoryIds.length > 0 && (
                    <span className="ml-3">
                      <span className="font-medium">Prerequisites:</span>{' '}
                      {slice.prerequisiteStoryIds.join(', ')}
                    </span>
                  )}
                </div>
                {slice.architectureTraceability && (
                  <div className="text-slate-500">
                    <span className="font-medium">Architecture:</span> policy{' '}
                    {slice.architectureTraceability.policyRevisionId}
                    {slice.architectureTraceability.boundedContextKey
                      ? ` · context ${slice.architectureTraceability.boundedContextKey}`
                      : ''}
                    {slice.architectureTraceability.layerScope.length > 0
                      ? ` · layers [${slice.architectureTraceability.layerScope.join(', ')}]`
                      : ''}
                  </div>
                )}
                {slice.uiDesignRefs && (
                  <div className="text-slate-500">
                    <span className="font-medium">UI Refs:</span>{' '}
                    {slice.uiDesignRefs.screenRefs
                      .map((sr) => `${sr.screenId} (${sr.coveredStates.join(', ')})`)
                      .join('; ')}
                  </div>
                )}
                {staged?.story?.richSpecification && (
                  <div
                    className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center gap-2 text-[11px] text-slate-600"
                    data-testid={`story-rich-ac-${slice.storyId}`}
                  >
                    <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">
                      Behavioral AC: {staged.story.richSpecification.behavioralAc.length}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                      Negative Cases: {staged.story.richSpecification.negativeCases.length}
                    </span>
                    {staged.story.richSpecification.architectureAc && (
                      <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700">
                        Arch: {staged.story.richSpecification.architectureAc.policyRevisionId} (
                        {
                          staged.story.richSpecification.architectureAc.verificationCommandsOrTests
                            .length
                        }{' '}
                        checks)
                      </span>
                    )}
                    {staged.story.richSpecification.visualAc && (
                      <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700">
                        Visual: {staged.story.richSpecification.visualAc.screenTargets.length}{' '}
                        screens ·{' '}
                        {staged.story.richSpecification.visualAc.visualVerificationChecks.length}{' '}
                        checks
                      </span>
                    )}
                    {staged.normativeContentHash && (
                      <span className="font-mono text-slate-400">
                        hash:{staged.normativeContentHash.slice(0, 8)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
