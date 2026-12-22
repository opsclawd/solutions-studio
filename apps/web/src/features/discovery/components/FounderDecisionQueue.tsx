'use client';

import React, { useMemo, useState } from 'react';
import type {
  BulkDecisionPreviewResponseDto,
  ClarificationProposalDto,
  DecisionQueueReadinessSummaryDto,
  FounderDecisionActionDto,
  FounderDecisionRecordDto,
  NonDecisionRemediationPathDto
} from '@solutions-studio/contracts';
import {
  bulkApproveFounderDecisions,
  previewBulkFounderDecisions,
  recordFounderDecision,
  reverseFounderDecision
} from '../api/discoveryApi';

export interface FounderDecisionQueueProps {
  readonly productId: string;
  readonly initiativeId?: string;
  readonly sessionId: string;
  readonly proposals: readonly ClarificationProposalDto[];
  readonly historicalProposals: readonly ClarificationProposalDto[];
  readonly remediationPaths: readonly NonDecisionRemediationPathDto[];
  readonly decisionReadiness?: DecisionQueueReadinessSummaryDto;
  readonly founderDecisions: readonly FounderDecisionRecordDto[];
  readonly generatingProposals: boolean;
  readonly onGenerateProposals: () => Promise<void>;
  readonly onRefreshQueue: () => Promise<void>;
}

type QueueFilter = 'all' | 'actionable' | 'answered' | 'historical';

function isActionableStatus(status: ClarificationProposalDto['status']): boolean {
  return status === 'OPEN' || status === 'DEFERRED' || status === 'REJECTED';
}

export function FounderDecisionQueue({
  productId,
  initiativeId,
  sessionId,
  proposals,
  historicalProposals,
  remediationPaths,
  decisionReadiness,
  founderDecisions,
  generatingProposals,
  onGenerateProposals,
  onRefreshQueue
}: FounderDecisionQueueProps) {
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());
  const [rationales, setRationales] = useState<Record<string, string>>({});
  const [selectedAlts, setSelectedAlts] = useState<Record<string, string>>({});
  const [modifyOpenId, setModifyOpenId] = useState<string | undefined>(undefined);
  const [modifyContents, setModifyContents] = useState<Record<string, string>>({});
  const [busyProposalId, setBusyProposalId] = useState<string | undefined>(undefined);
  const [actionError, setActionError] = useState<string | undefined>(undefined);
  const [conflictMessage, setConflictMessage] = useState<string | undefined>(undefined);
  const [successBanner, setSuccessBanner] = useState<string | undefined>(undefined);

  const [bulkPreview, setBulkPreview] = useState<BulkDecisionPreviewResponseDto | undefined>(
    undefined
  );
  const [bulkPreviewLoading, setBulkPreviewLoading] = useState(false);
  const [reverseTargetId, setReverseTargetId] = useState<string | null>(null);
  const [reverseRationale, setReverseRationale] = useState('');
  const [reverseAction, setReverseAction] = useState<'reject' | 'defer' | 'select-alternative'>(
    'reject'
  );
  const [reverseAltId, setReverseAltId] = useState('');

  const handleReverseDecision = async (proposal: ClarificationProposalDto) => {
    if (!proposal.latestDecisionId) {
      return;
    }
    const rationale = reverseRationale.trim();
    if (!rationale) {
      setActionError('Rationale is required when reversing a founder decision.');
      return;
    }
    setBusyProposalId(proposal.id);
    setActionError(undefined);
    setConflictMessage(undefined);
    try {
      await reverseFounderDecision(
        productId,
        sessionId,
        proposal.id,
        {
          action: reverseAction,
          expectedProposalVersion: proposal.version,
          expectedDecisionId: proposal.latestDecisionId,
          ...(reverseAction === 'select-alternative'
            ? { selectedAlternativeId: reverseAltId || proposal.alternatives[0]?.id }
            : {}),
          rationale
        },
        initiativeId
      );
      setReverseTargetId(null);
      setReverseRationale('');
      setSuccessBanner(`Reversed decision on proposal ${proposal.id}`);
      await onRefreshQueue();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to reverse founder decision');
    } finally {
      setBusyProposalId(undefined);
    }
  };
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [bulkRationale, setBulkRationale] = useState('');

  const allProposalsCombined = useMemo(
    () => [...proposals, ...historicalProposals],
    [proposals, historicalProposals]
  );

  const filteredProposals = useMemo(() => {
    if (filter === 'actionable') {
      return proposals.filter((p) => isActionableStatus(p.status));
    }
    if (filter === 'answered') {
      return proposals.filter((p) => p.status === 'ANSWERED');
    }
    if (filter === 'historical') {
      return historicalProposals;
    }
    return proposals;
  }, [filter, historicalProposals, proposals]);

  const actionableProposals = useMemo(
    () => proposals.filter((p) => isActionableStatus(p.status)),
    [proposals]
  );

  const toggleSelect = (proposalId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(proposalId)) {
        next.delete(proposalId);
      } else {
        next.add(proposalId);
      }
      return next;
    });
  };

  const handleApiError = (err: unknown, fallback: string) => {
    const message = err instanceof Error ? err.message : fallback;
    if (
      message.includes('conflict') ||
      message.includes('stale') ||
      message.includes('CONCURRENCY_CONFLICT') ||
      message.includes('STALE_CLARIFICATION_PROPOSAL')
    ) {
      setConflictMessage(message);
    } else {
      setActionError(message);
    }
  };

  const handleSingleDecision = async (
    proposal: ClarificationProposalDto,
    action: FounderDecisionActionDto
  ) => {
    const rationale = (rationales[proposal.id] ?? '').trim();
    if (!rationale) {
      setActionError('A non-empty rationale is required for every founder decision.');
      return;
    }
    const chosenAlt =
      action === 'select-alternative'
        ? (selectedAlts[proposal.id] ??
          proposal.alternatives.find((a) => a.id !== proposal.recommendedAlternativeId)?.id ??
          proposal.recommendedAlternativeId)
        : undefined;
    const modifiedContent =
      action === 'modify' ? (modifyContents[proposal.id] ?? '').trim() : undefined;

    if (action === 'modify' && !modifiedContent) {
      setActionError('Modified decision content is required when modifying a proposal.');
      return;
    }

    setBusyProposalId(proposal.id);
    setActionError(undefined);
    setConflictMessage(undefined);
    setSuccessBanner(undefined);
    try {
      const res = await recordFounderDecision(
        productId,
        sessionId,
        proposal.id,
        {
          action,
          expectedVersion: proposal.version,
          expectedInputDigest: proposal.inputDigest,
          ...(chosenAlt !== undefined ? { selectedAlternativeId: chosenAlt } : {}),
          ...(modifiedContent !== undefined ? { modifiedDecisionContent: modifiedContent } : {}),
          rationale
        },
        initiativeId
      );
      setSuccessBanner(
        `Recorded '${action}' on ${proposal.id} (decision ${res.decision.id}, v${res.decision.proposalVersionBefore}->v${res.decision.proposalVersionAfter}).`
      );
      setModifyOpenId(undefined);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(proposal.id);
        return next;
      });
      await onRefreshQueue();
    } catch (err) {
      handleApiError(err, `Failed to record '${action}' on ${proposal.id}`);
    } finally {
      setBusyProposalId(undefined);
    }
  };

  const buildBulkSelectionItems = () => {
    return actionableProposals
      .filter((p) => selectedIds.has(p.id))
      .map((p) => ({
        proposalId: p.id,
        expectedVersion: p.version,
        expectedInputDigest: p.inputDigest,
        expectedRecommendedAlternativeId: p.recommendedAlternativeId
      }));
  };

  const handleOpenBulkPreview = async () => {
    const items = buildBulkSelectionItems();
    if (items.length === 0) return;
    setBulkPreviewLoading(true);
    setActionError(undefined);
    setConflictMessage(undefined);
    try {
      const preview = await previewBulkFounderDecisions(
        productId,
        sessionId,
        { items },
        initiativeId
      );
      setBulkPreview(preview);
    } catch (err) {
      handleApiError(err, 'Failed to preview bulk approval');
    } finally {
      setBulkPreviewLoading(false);
    }
  };

  const handleConfirmBulkApprove = async () => {
    if (!bulkPreview) return;
    const rationale = bulkRationale.trim();
    if (!rationale) {
      setActionError('Batch rationale is required to confirm bulk approval.');
      return;
    }
    const items = bulkPreview.items.map((i) => ({
      proposalId: i.proposalId,
      expectedVersion: i.version,
      expectedInputDigest: i.inputDigest,
      expectedRecommendedAlternativeId: i.recommendedAlternativeId
    }));
    setBulkSubmitting(true);
    setActionError(undefined);
    setConflictMessage(undefined);
    try {
      const res = await bulkApproveFounderDecisions(
        productId,
        sessionId,
        {
          items,
          rationale,
          previewDigest: bulkPreview.previewDigest
        },
        initiativeId
      );
      setSuccessBanner(
        `Bulk approved ${res.proposals.length} proposal(s) in batch ${res.bulkBatchId}.`
      );
      setBulkPreview(undefined);
      setBulkRationale('');
      setSelectedIds(new Set());
      await onRefreshQueue();
    } catch (err) {
      setBulkPreview(undefined);
      handleApiError(err, 'Bulk approval failed');
    } finally {
      setBulkSubmitting(false);
    }
  };

  return (
    <div
      data-testid="clarification-proposals-section"
      className="pt-4 border-t border-gray-200 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wide text-gray-700">
            Founder Decision Queue ({proposals.length})
          </h4>
          <p className="text-[11px] text-gray-500">
            Review prioritized proposals, inspect evidence &amp; assumptions, and record
            authenticated founder decisions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="refresh-decision-queue-btn"
            onClick={() => void onRefreshQueue()}
            className="px-2.5 py-1 text-xs font-semibold rounded-md bg-white border border-gray-300 hover:bg-gray-50 text-gray-700"
          >
            Refresh Queue
          </button>
          <button
            type="button"
            data-testid="generate-proposals-btn"
            onClick={() => void onGenerateProposals()}
            disabled={generatingProposals}
            className="px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 disabled:opacity-50"
          >
            {generatingProposals ? 'Generating...' : 'Generate Proposals'}
          </button>
        </div>
      </div>

      {decisionReadiness && (
        <div
          data-testid="decision-queue-readiness-banner"
          className={`p-3 rounded-lg border text-xs space-y-1.5 ${
            decisionReadiness.isDecisionQueueClear
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold">
              Readiness:{' '}
              {decisionReadiness.isDecisionQueueClear
                ? 'Ready (No Blocking Material Decisions)'
                : `Blocked (${decisionReadiness.blockingProposalIds.length} blocking proposal(s))`}
            </span>
            <div className="flex flex-wrap gap-2 text-[11px] font-mono">
              <span>Open: {decisionReadiness.openCount}</span>
              <span>Deferred: {decisionReadiness.deferredCount}</span>
              <span>Rejected: {decisionReadiness.rejectedCount}</span>
              <span>Stale: {decisionReadiness.staleCount}</span>
              <span>Answered: {decisionReadiness.answeredCount}</span>
            </div>
          </div>
          {decisionReadiness.blockingReasons.length > 0 && (
            <ul className="list-disc pl-4 text-[11px] space-y-0.5">
              {decisionReadiness.blockingReasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {conflictMessage && (
        <div
          data-testid="decision-queue-conflict-banner"
          className="p-3 rounded-lg border border-red-300 bg-red-50 text-xs text-red-900 flex flex-wrap items-center justify-between gap-2"
        >
          <div>
            <span className="font-bold">Concurrency / Staleness Conflict:</span> {conflictMessage}
          </div>
          <button
            type="button"
            data-testid="conflict-refresh-btn"
            onClick={() => {
              setConflictMessage(undefined);
              void onRefreshQueue();
            }}
            className="px-2.5 py-1 rounded bg-red-700 text-white font-semibold hover:bg-red-800"
          >
            Refresh Queue
          </button>
        </div>
      )}

      {actionError && (
        <div
          data-testid="decision-queue-error"
          className="p-2.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800"
        >
          {actionError}
        </div>
      )}

      {successBanner && (
        <div
          data-testid="decision-queue-success"
          className="p-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800"
        >
          {successBanner}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              ['all', `All Active (${proposals.length})`],
              ['actionable', `Actionable (${actionableProposals.length})`],
              ['answered', `Answered (${proposals.filter((p) => p.status === 'ANSWERED').length})`],
              ['historical', `Stale / Superseded (${historicalProposals.length})`]
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              data-testid={`queue-filter-${key}`}
              onClick={() => setFilter(key)}
              className={`px-2.5 py-1 rounded-md font-medium ${
                filter === key
                  ? 'bg-indigo-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {selectedIds.size > 0 && (
          <div
            data-testid="bulk-approve-bar"
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-xs"
          >
            <span className="font-semibold text-indigo-900">{selectedIds.size} selected</span>
            <button
              type="button"
              data-testid="bulk-preview-btn"
              onClick={() => void handleOpenBulkPreview()}
              disabled={bulkPreviewLoading}
              className="px-2.5 py-1 rounded bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              {bulkPreviewLoading ? 'Loading Preview...' : 'Preview Bulk Approve'}
            </button>
            <button
              type="button"
              data-testid="bulk-clear-selection-btn"
              onClick={() => setSelectedIds(new Set())}
              className="px-2 py-1 rounded bg-white border border-gray-300 text-gray-700 hover:bg-gray-50"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {filteredProposals.length === 0 ? (
        <p className="text-xs text-gray-500">
          No clarification proposals match the selected filter ({allProposalsCombined.length}{' '}
          total).
        </p>
      ) : (
        <ul className="space-y-3" data-testid="clarification-proposals-list">
          {filteredProposals.map((proposal) => {
            const actionable = isActionableStatus(proposal.status);
            const busy = busyProposalId === proposal.id;
            const currentAlt =
              selectedAlts[proposal.id] ??
              proposal.alternatives.find((a) => a.id !== proposal.recommendedAlternativeId)?.id ??
              proposal.recommendedAlternativeId;

            return (
              <li
                key={proposal.id}
                data-testid={`clarification-proposal-${proposal.id}`}
                className="p-3 border border-indigo-200 bg-indigo-50/30 rounded-lg space-y-2.5"
              >
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  {actionable && (
                    <input
                      type="checkbox"
                      aria-label={`Select ${proposal.id} for bulk approval`}
                      data-testid={`bulk-select-${proposal.id}`}
                      checked={selectedIds.has(proposal.id)}
                      onChange={() => toggleSelect(proposal.id)}
                      className="rounded border-gray-300 text-indigo-600"
                    />
                  )}
                  {proposal.priorityRank !== undefined && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-white font-bold">
                      P{proposal.priorityRank}
                    </span>
                  )}
                  <span
                    data-testid={`proposal-status-${proposal.id}`}
                    className={`px-1.5 py-0.5 rounded font-bold ${
                      proposal.status === 'ANSWERED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : proposal.status === 'DEFERRED' || proposal.status === 'REJECTED'
                          ? 'bg-amber-100 text-amber-800'
                          : proposal.status === 'STALE' || proposal.status === 'SUPERSEDED'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-indigo-100 text-indigo-800'
                    }`}
                  >
                    {proposal.status}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                    Recommendation: {proposal.recommendationStatus}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                    {proposal.authorityClass}
                  </span>
                  {proposal.isDesignRelated && proposal.designResolutionImpact && (
                    <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-semibold">
                      Design Impact: {proposal.designResolutionImpact}
                    </span>
                  )}
                  <span className="font-mono text-gray-500 ml-auto">
                    {proposal.id} · v{proposal.version} · {proposal.inputDigest.slice(0, 8)}
                  </span>
                </div>

                {(proposal.status === 'STALE' || proposal.status === 'SUPERSEDED') && (
                  <div
                    data-testid={`stale-proposal-notice-${proposal.id}`}
                    className="p-2 rounded bg-red-50 border border-red-200 text-xs text-red-800"
                  >
                    Refresh Proposals Required:{' '}
                    {proposal.staleReason ?? `Status is ${proposal.status}`}
                  </div>
                )}

                <p className="text-sm font-semibold text-gray-900">{proposal.question}</p>
                <p className="text-xs text-gray-700">
                  <span className="font-semibold">Why Material:</span> {proposal.whyMaterial}
                </p>
                <p className="text-xs text-gray-600">
                  <span className="font-semibold">Affected Scope:</span>{' '}
                  {proposal.affectedScopeSummary}
                </p>

                {proposal.designReferences.length > 0 && (
                  <div className="text-[11px] text-purple-800 font-mono">
                    Design Refs:{' '}
                    {proposal.designReferences
                      .map(
                        (d) =>
                          `${d.designArtifactId}@r${d.revisionNumber}${
                            d.screenId ? `#${d.screenId}` : ''
                          }${d.regionRef ? `/${d.regionRef}` : ''}`
                      )
                      .join(', ')}
                  </div>
                )}

                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-gray-700">Established Facts</div>
                  <ul className="list-disc pl-4 text-xs text-gray-700 space-y-0.5">
                    {proposal.establishedFacts.map((fact, idx) => (
                      <li key={idx}>
                        {fact.statement}{' '}
                        <span className="font-mono text-[10px] text-gray-500">
                          (
                          {fact.evidence
                            .map((e) => `${e.sourceRevisionId}:${e.locator}`)
                            .join(', ')}
                          )
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {proposal.explicitAssumptions.length > 0 && (
                  <div className="space-y-1 p-2 rounded bg-amber-50/70 border border-amber-200">
                    <div className="text-[11px] font-semibold text-amber-900">
                      Explicit Assumptions (Accepted assumptions remain assumptions)
                    </div>
                    <ul className="list-disc pl-4 text-xs text-amber-900 space-y-0.5">
                      {proposal.explicitAssumptions.map((assumption, idx) => (
                        <li key={idx}>{assumption}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-gray-700">
                    Alternatives ({proposal.alternatives.length})
                  </div>
                  <ul className="space-y-1">
                    {proposal.alternatives.map((alt) => {
                      const isRec = alt.id === proposal.recommendedAlternativeId;
                      const isSelected = alt.id === proposal.selectedAlternativeId;
                      return (
                        <li
                          key={alt.id}
                          className={`p-2 rounded border text-xs ${
                            isSelected
                              ? 'border-emerald-400 bg-emerald-50/50'
                              : isRec
                                ? 'border-indigo-300 bg-white'
                                : 'border-gray-200 bg-white/70'
                          }`}
                        >
                          <div className="flex items-center gap-2 font-semibold text-gray-900">
                            <span>{alt.label}</span>
                            {isRec && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px]">
                                Proposed Recommendation
                              </span>
                            )}
                            {isSelected && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px]">
                                Selected
                              </span>
                            )}
                            {alt.designAction && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[10px] font-mono">
                                {alt.designAction}
                              </span>
                            )}
                          </div>
                          <p className="text-gray-700 mt-0.5">{alt.description}</p>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {proposal.status === 'ANSWERED' && (
                  <div
                    data-testid={`answered-summary-${proposal.id}`}
                    className="p-2 rounded bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-0.5"
                  >
                    <div>
                      <span className="font-semibold">Answered by:</span> {proposal.answeredBy} at{' '}
                      {proposal.answeredAt}
                    </div>
                    {proposal.modifiedDecisionContent && (
                      <div>
                        <span className="font-semibold">Modified Decision:</span>{' '}
                        {proposal.modifiedDecisionContent}
                      </div>
                    )}
                    {proposal.founderEvidenceSourceRevisionId && (
                      <div className="font-mono text-[11px]">
                        Founder Evidence: {proposal.founderEvidenceSourceRevisionId}
                      </div>
                    )}
                    {proposal.decisionRationale && (
                      <div>
                        <span className="font-semibold">Rationale:</span>{' '}
                        {proposal.decisionRationale}
                      </div>
                    )}
                    {proposal.latestDecisionId && (
                      <div className="pt-1">
                        {reverseTargetId !== proposal.id ? (
                          <button
                            type="button"
                            data-testid={`open-reverse-btn-${proposal.id}`}
                            disabled={busyProposalId === proposal.id}
                            onClick={() => {
                              setReverseTargetId(proposal.id);
                              setReverseRationale('');
                              setReverseAction('reject');
                              setReverseAltId(proposal.alternatives[0]?.id ?? '');
                            }}
                            className="px-2 py-1 text-[11px] font-medium rounded border border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100"
                          >
                            Reverse Decision
                          </button>
                        ) : (
                          <div
                            data-testid={`reverse-form-${proposal.id}`}
                            className="mt-1 p-2 rounded border border-amber-300 bg-amber-50 space-y-1.5"
                          >
                            <div className="flex flex-wrap gap-1.5 items-center">
                              <select
                                data-testid={`reverse-action-select-${proposal.id}`}
                                value={reverseAction}
                                onChange={(e) =>
                                  setReverseAction(
                                    e.target.value as 'reject' | 'defer' | 'select-alternative'
                                  )
                                }
                                className="px-2 py-1 text-xs rounded border border-gray-300 bg-white"
                              >
                                <option value="reject">Reject (Reopen Blocker)</option>
                                <option value="defer">Defer (Reopen Blocker)</option>
                                <option value="select-alternative">Select Alternative</option>
                              </select>
                              {reverseAction === 'select-alternative' && (
                                <select
                                  data-testid={`reverse-alt-select-${proposal.id}`}
                                  value={reverseAltId}
                                  onChange={(e) => setReverseAltId(e.target.value)}
                                  className="px-2 py-1 text-xs rounded border border-gray-300 bg-white"
                                >
                                  {proposal.alternatives.map((alt) => (
                                    <option key={alt.id} value={alt.id}>
                                      {alt.label}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                            <input
                              type="text"
                              data-testid={`reverse-rationale-input-${proposal.id}`}
                              placeholder="Rationale for reversing this decision..."
                              value={reverseRationale}
                              onChange={(e) => setReverseRationale(e.target.value)}
                              className="w-full px-2 py-1 text-xs rounded border border-gray-300 bg-white"
                            />
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                data-testid={`confirm-reverse-btn-${proposal.id}`}
                                disabled={busyProposalId === proposal.id}
                                onClick={() => handleReverseDecision(proposal)}
                                className="px-2 py-1 text-[11px] font-medium rounded bg-amber-700 text-white hover:bg-amber-800"
                              >
                                Confirm Reversal
                              </button>
                              <button
                                type="button"
                                onClick={() => setReverseTargetId(null)}
                                className="px-2 py-1 text-[11px] rounded border border-gray-300 bg-white text-gray-700"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {actionable && (
                  <div className="pt-2 border-t border-indigo-200/70 space-y-2">
                    <input
                      type="text"
                      data-testid={`rationale-input-${proposal.id}`}
                      placeholder="Required rationale for founder decision..."
                      value={rationales[proposal.id] ?? ''}
                      onChange={(e) =>
                        setRationales((prev) => ({ ...prev, [proposal.id]: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs rounded border border-gray-300 bg-white"
                    />

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        data-testid={`approve-recommended-btn-${proposal.id}`}
                        disabled={busy}
                        onClick={() => void handleSingleDecision(proposal, 'approve-recommended')}
                        className="px-2.5 py-1 text-xs font-semibold rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        Approve Recommended
                      </button>

                      <div className="flex items-center gap-1">
                        <select
                          aria-label={`Select alternative for ${proposal.id}`}
                          data-testid={`select-alt-dropdown-${proposal.id}`}
                          value={currentAlt}
                          onChange={(e) =>
                            setSelectedAlts((prev) => ({ ...prev, [proposal.id]: e.target.value }))
                          }
                          className="px-2 py-1 text-xs rounded border border-gray-300 bg-white"
                        >
                          {proposal.alternatives.map((alt) => (
                            <option key={alt.id} value={alt.id}>
                              {alt.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          data-testid={`select-alt-btn-${proposal.id}`}
                          disabled={busy}
                          onClick={() => void handleSingleDecision(proposal, 'select-alternative')}
                          className="px-2.5 py-1 text-xs font-semibold rounded bg-slate-700 text-white hover:bg-slate-800 disabled:opacity-50"
                        >
                          Select Alternative
                        </button>
                      </div>

                      <button
                        type="button"
                        data-testid={`modify-toggle-btn-${proposal.id}`}
                        disabled={busy}
                        onClick={() =>
                          setModifyOpenId((prev) =>
                            prev === proposal.id ? undefined : proposal.id
                          )
                        }
                        className="px-2.5 py-1 text-xs font-semibold rounded bg-white border border-gray-300 text-gray-800 hover:bg-gray-50 disabled:opacity-50"
                      >
                        Modify
                      </button>

                      <button
                        type="button"
                        data-testid={`defer-btn-${proposal.id}`}
                        disabled={busy}
                        onClick={() => void handleSingleDecision(proposal, 'defer')}
                        className="px-2.5 py-1 text-xs font-semibold rounded bg-amber-100 text-amber-900 hover:bg-amber-200 disabled:opacity-50"
                      >
                        Defer
                      </button>

                      <button
                        type="button"
                        data-testid={`reject-btn-${proposal.id}`}
                        disabled={busy}
                        onClick={() => void handleSingleDecision(proposal, 'reject')}
                        className="px-2.5 py-1 text-xs font-semibold rounded bg-red-100 text-red-900 hover:bg-red-200 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>

                    {modifyOpenId === proposal.id && (
                      <div className="p-2.5 rounded bg-white border border-gray-200 space-y-2">
                        <textarea
                          rows={2}
                          data-testid={`modify-content-input-${proposal.id}`}
                          placeholder="Enter modified founder decision (captured as immutable founder evidence)..."
                          value={modifyContents[proposal.id] ?? ''}
                          onChange={(e) =>
                            setModifyContents((prev) => ({
                              ...prev,
                              [proposal.id]: e.target.value
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs rounded border border-gray-300"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            data-testid={`submit-modify-btn-${proposal.id}`}
                            disabled={busy}
                            onClick={() => void handleSingleDecision(proposal, 'modify')}
                            className="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Submit Modification
                          </button>
                          <button
                            type="button"
                            onClick={() => setModifyOpenId(undefined)}
                            className="px-2.5 py-1 text-xs rounded bg-gray-100 text-gray-700 hover:bg-gray-200"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {remediationPaths.length > 0 && (
        <div className="space-y-2 pt-2" data-testid="remediation-paths-section">
          <h5 className="text-xs font-bold uppercase tracking-wide text-gray-700">
            Non-Decision Remediation Paths ({remediationPaths.length})
          </h5>
          <ul className="space-y-2">
            {remediationPaths.map((rem) => (
              <li
                key={rem.id}
                data-testid={`remediation-path-${rem.id}`}
                className="p-2.5 border border-amber-200 bg-amber-50/40 rounded-lg text-xs space-y-1"
              >
                <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold text-[11px]">
                    {rem.remediationKind}
                  </span>
                  <span className="font-mono text-[11px] text-gray-500">
                    Finding: {rem.findingId}
                  </span>
                </div>
                <p className="font-medium text-gray-900">{rem.actionRequired}</p>
                <p className="text-gray-600">{rem.rationale}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {founderDecisions.length > 0 && (
        <div
          data-testid="decision-audit-history"
          className="pt-3 border-t border-gray-200 space-y-2"
        >
          <h5 className="text-xs font-bold uppercase tracking-wide text-gray-700">
            Decision Audit History ({founderDecisions.length})
          </h5>
          <ul className="space-y-1.5">
            {founderDecisions.map((dec) => (
              <li
                key={dec.id}
                data-testid={`decision-record-${dec.id}`}
                className="p-2.5 rounded border border-gray-200 bg-white text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono font-bold text-slate-800">
                    r{dec.decisionRevision} · {dec.action}
                  </span>
                  <span className="font-semibold text-gray-800">
                    {dec.actorName} ({dec.actorId})
                  </span>
                  {dec.isAcceptedAssumption && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">
                      Assumption preserved
                    </span>
                  )}
                  {dec.bulkBatchId && (
                    <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono">
                      Batch: {dec.bulkBatchId}
                    </span>
                  )}
                  <span className="font-mono text-gray-500 ml-auto">
                    {dec.proposalId} v{dec.proposalVersionBefore}→v{dec.proposalVersionAfter} ·{' '}
                    {dec.proposalInputDigest.slice(0, 8)}
                  </span>
                </div>
                <div className="text-gray-800">{dec.decisionContent}</div>
                <div className="text-gray-600">
                  <span className="font-semibold">Rationale:</span> {dec.rationale}
                </div>
                {dec.founderEvidenceSourceRevisionId && (
                  <div className="font-mono text-[11px] text-emerald-800">
                    Founder Evidence Revision: {dec.founderEvidenceSourceRevisionId}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {bulkPreview && (
        <div
          data-testid="bulk-preview-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900">
                Confirm Bulk Approval ({bulkPreview.items.length} proposals)
              </h3>
              <span className="font-mono text-[11px] text-gray-500">
                digest: {bulkPreview.previewDigest.slice(0, 12)}
              </span>
            </div>

            <div className="p-2.5 rounded bg-slate-50 border border-slate-200 text-xs space-y-1">
              <div>
                <span className="font-semibold">Findings to resolve:</span>{' '}
                {bulkPreview.impactSummary.findingsToResolveCount} ·{' '}
                <span className="font-semibold">Remaining blocking:</span>{' '}
                {bulkPreview.impactSummary.remainingBlockingCount}
              </div>
              <div>
                <span className="font-semibold">Authority classes:</span>{' '}
                {bulkPreview.relatedness.authorityClasses.join(', ')}
              </div>
            </div>

            {bulkPreview.assumptionsSummary.proposalsWithAssumptionsCount > 0 && (
              <div className="p-2.5 rounded bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                <div className="font-semibold">{bulkPreview.assumptionsSummary.notice}</div>
                <ul className="list-disc pl-4">
                  {bulkPreview.assumptionsSummary.assumptionsToPreserve.map((a, idx) => (
                    <li key={idx}>{a}</li>
                  ))}
                </ul>
              </div>
            )}

            <ul className="space-y-2 text-xs">
              {bulkPreview.items.map((item) => (
                <li
                  key={item.proposalId}
                  className={`p-2.5 rounded border ${
                    item.eligible ? 'border-gray-200 bg-white' : 'border-red-300 bg-red-50'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[11px] text-gray-500">
                    <span>
                      {item.proposalId} · v{item.version} · {item.inputDigest.slice(0, 8)}
                    </span>
                    <span>
                      {item.eligible ? 'Eligible' : (item.conflictReason ?? item.staleReason)}
                    </span>
                  </div>
                  <div className="font-semibold text-gray-900 mt-0.5">{item.question}</div>
                  <div className="text-indigo-800 mt-0.5">
                    Recommended: {item.recommendedAlternativeLabel} ({item.recommendedAlternativeId}
                    )
                  </div>
                </li>
              ))}
            </ul>

            <div className="space-y-1">
              <label
                htmlFor="bulk-rationale-input"
                className="block text-xs font-semibold text-gray-700"
              >
                Batch Rationale (required)
              </label>
              <input
                id="bulk-rationale-input"
                data-testid="bulk-rationale-input"
                type="text"
                value={bulkRationale}
                onChange={(e) => setBulkRationale(e.target.value)}
                placeholder="Explain why these recommendations are approved together..."
                className="w-full px-3 py-1.5 text-xs rounded border border-gray-300"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                data-testid="bulk-cancel-btn"
                onClick={() => setBulkPreview(undefined)}
                className="px-3 py-1.5 text-xs font-semibold rounded border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="bulk-confirm-btn"
                disabled={!bulkPreview.eligible || bulkSubmitting}
                onClick={() => void handleConfirmBulkApprove()}
                className="px-3 py-1.5 text-xs font-semibold rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {bulkSubmitting ? 'Approving...' : 'Confirm Bulk Approve'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
