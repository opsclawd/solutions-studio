'use client';

import React, { useState } from 'react';
import type { DiscoveryReadinessReportDto } from '@solutions-studio/contracts';

export type ReviewWorkspaceTab =
  'discovery' | 'decisions' | 'byRequirement' | 'all' | 'readiness' | 'projections';

export interface DiscoveryReadinessPanelProps {
  readiness: DiscoveryReadinessReportDto | null;
  loading?: boolean;
  error?: string | null;
  availableBaselines?: readonly string[];
  canFreeze?: boolean;
  isFreezing?: boolean;
  freezeError?: string | null;
  onRefresh: () => void;
  onNavigateToTab: (tab: ReviewWorkspaceTab) => void;
  onSelectBaseline?: (baselineId: string) => void;
  onFreezeBaseline: (params: {
    expectedReadinessDigest: string;
    supersedesBaselineId?: string;
    supersessionRationale?: string;
  }) => Promise<boolean | void>;
}

const CATEGORY_TO_TAB: Record<string, ReviewWorkspaceTab> = {
  decisions: 'decisions',
  findings: 'all',
  requirements: 'byRequirement',
  job: 'discovery',
  evidence: 'discovery',
  design: 'all',
  scope: 'discovery',
  authority: 'readiness',
  staleness: 'readiness'
};

export function DiscoveryReadinessPanel({
  readiness,
  loading = false,
  error = null,
  availableBaselines = [],
  canFreeze = true,
  isFreezing = false,
  freezeError = null,
  onRefresh,
  onNavigateToTab,
  onSelectBaseline,
  onFreezeBaseline
}: DiscoveryReadinessPanelProps) {
  const [confirmExactInput, setConfirmExactInput] = useState(false);
  const [supersessionRationale, setSupersessionRationale] = useState('');

  if (loading && !readiness) {
    return (
      <div
        data-testid="discovery-readiness-loading"
        className="p-8 text-center text-gray-500 bg-white border border-gray-200 rounded-xl"
      >
        Evaluating deterministic discovery readiness...
      </div>
    );
  }

  if (error && !readiness) {
    return (
      <div
        data-testid="discovery-readiness-error"
        className="p-6 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800"
      >
        <p className="font-semibold mb-2">Failed to evaluate discovery readiness</p>
        <p className="text-xs mb-3">{error}</p>
        <button
          type="button"
          onClick={onRefresh}
          className="px-3 py-1.5 bg-red-700 text-white rounded text-xs font-semibold hover:bg-red-800"
        >
          Retry Evaluation
        </button>
      </div>
    );
  }

  if (!readiness) {
    return (
      <div
        data-testid="discovery-readiness-empty"
        className="p-8 text-center text-gray-500 bg-white border border-gray-200 rounded-xl"
      >
        Start or select a discovery session to evaluate baseline readiness.
      </div>
    );
  }

  const latestBaseline = readiness.approvalReferences.latestFrozenBaseline;
  const isSuccessor =
    readiness.recommendedBaselineAction === 'freeze-successor' || Boolean(latestBaseline);
  const statusBadgeClass =
    readiness.status === 'ready'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
      : readiness.status === 'ready-with-advisories'
        ? 'bg-amber-100 text-amber-800 border-amber-300'
        : 'bg-red-100 text-red-800 border-red-300';

  const statusLabel =
    readiness.status === 'ready'
      ? 'READY'
      : readiness.status === 'ready-with-advisories'
        ? 'READY WITH ADVISORIES'
        : 'BLOCKED';

  const handleSubmitFreeze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!readiness.isReady || !confirmExactInput || isFreezing) return;
    const succeeded = await onFreezeBaseline({
      expectedReadinessDigest: readiness.readinessInputDigest,
      ...(latestBaseline
        ? {
            supersedesBaselineId: latestBaseline.baselineId,
            supersessionRationale: supersessionRationale.trim()
          }
        : {})
    });
    if (succeeded !== false) {
      setConfirmExactInput(false);
      setSupersessionRationale('');
    }
  };

  return (
    <div data-testid="discovery-readiness-panel" className="space-y-6">
      {/* Header Summary */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-bold text-gray-900">
                Discovery Readiness & Baseline Gate
              </h2>
              <span
                data-testid="readiness-status-badge"
                className={`px-2.5 py-0.5 rounded-full border text-xs font-bold ${statusBadgeClass}`}
              >
                {statusLabel}
              </span>
              <span
                data-testid="readiness-design-mode-badge"
                className={`px-2 py-0.5 rounded border text-xs font-medium ${
                  readiness.designSummary.designMode === 'design-first'
                    ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                    : 'bg-gray-100 text-gray-700 border-gray-200'
                }`}
              >
                {readiness.designSummary.designMode === 'design-first'
                  ? 'Design-First Path'
                  : 'No-Design Path'}
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Readiness Input Digest:{' '}
              <code
                data-testid="readiness-input-digest"
                className="font-mono bg-gray-100 px-1.5 py-0.5 rounded text-gray-800"
              >
                {readiness.readinessInputDigest}
              </code>
            </p>
          </div>
          <button
            type="button"
            data-testid="refresh-readiness-button"
            onClick={onRefresh}
            className="px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            Re-evaluate Readiness
          </button>
        </div>

        {/* Passed Rules */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {readiness.passedRules.map((rule) => (
            <span
              key={rule}
              data-testid={`passed-rule-${rule}`}
              className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[11px] font-medium"
            >
              ✓ {rule}
            </span>
          ))}
        </div>
      </div>

      {/* Blockers */}
      {readiness.blockers.length > 0 && (
        <div
          data-testid="readiness-blockers-section"
          className="bg-red-50/70 border border-red-200 rounded-xl p-5 space-y-3"
        >
          <h3 className="text-sm font-bold text-red-900">
            Blocking Issues ({readiness.blockers.length}) — Baseline Freeze Disabled
          </h3>
          <div className="space-y-2">
            {readiness.blockers.map((blocker) => {
              const targetTab = CATEGORY_TO_TAB[blocker.category] ?? 'discovery';
              return (
                <div
                  key={`${blocker.ruleId}-${blocker.code}`}
                  data-testid={`readiness-blocker-${blocker.ruleId}`}
                  className="bg-white border border-red-200 rounded-lg p-3 flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-red-800">{blocker.code}</span>
                      <span className="text-[11px] font-mono text-gray-500">{blocker.ruleId}</span>
                    </div>
                    <p className="text-xs text-gray-700 mt-1">{blocker.message}</p>
                    {blocker.affectedIds.length > 0 && (
                      <p className="text-[11px] font-mono text-gray-500 mt-1">
                        Affected: {blocker.affectedIds.join(', ')}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateToTab(targetTab)}
                    className="shrink-0 px-2.5 py-1 bg-red-100 text-red-800 rounded text-xs font-semibold hover:bg-red-200"
                  >
                    Resolve →
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Advisories */}
      {readiness.advisories.length > 0 && (
        <div
          data-testid="readiness-advisories-section"
          className="bg-amber-50/70 border border-amber-200 rounded-xl p-5 space-y-2"
        >
          <h3 className="text-sm font-bold text-amber-900">
            Advisory Warnings ({readiness.advisories.length}) — Non-Blocking
          </h3>
          <div className="space-y-2">
            {readiness.advisories.map((adv) => (
              <div
                key={`${adv.ruleId}-${adv.code}`}
                data-testid={`readiness-advisory-${adv.ruleId}`}
                className="bg-white border border-amber-200 rounded-lg p-3 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="font-bold text-amber-800">{adv.code}</span>
                  <span className="font-mono text-[11px] text-gray-500">{adv.ruleId}</span>
                </div>
                <p className="text-gray-700 mt-1">{adv.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Design Sources & Visual Intent / No-Design Path */}
      <div
        data-testid="readiness-design-summary"
        className="bg-white border border-gray-200 rounded-xl p-5 space-y-3"
      >
        <h3 className="text-sm font-bold text-gray-900">
          Design Sources & Visual Intent ({readiness.designSummary.designMode})
        </h3>
        {readiness.designSummary.designMode === 'no-design' ? (
          <p className="text-xs text-gray-600">
            Ordinary no-design discovery path is active. No external design artifacts or image
            inference are required for baseline readiness.
          </p>
        ) : (
          <div className="space-y-2">
            {readiness.designSummary.selectedDesignSources.map((src) => (
              <div
                key={src.designRevisionId}
                data-testid={`design-source-${src.designRevisionId}`}
                className="border border-gray-200 rounded-lg p-3 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <span className="font-semibold text-gray-900">{src.title}</span>{' '}
                  <span className="font-mono text-gray-500">
                    ({src.designArtifactId} rev {src.revisionNumber})
                  </span>
                  <div className="text-[11px] text-gray-500 font-mono mt-0.5">
                    digest: {src.manifestDigest.slice(0, 16)}... · screens: {src.screenCount}
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${
                    src.visualIntentStatus === 'APPROVED_VISUAL_INTENT'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {src.visualIntentStatus}
                </span>
              </div>
            ))}
            <p className="text-xs text-gray-600">
              Confirmed Design Observations: {readiness.designSummary.confirmedObservationsCount} ·
              Unresolved Design Findings:{' '}
              {readiness.designSummary.unresolvedDesignFindingIds.length}
            </p>
          </div>
        )}
      </div>

      {/* Accepted Assumptions */}
      <div
        data-testid="readiness-accepted-assumptions"
        className="bg-white border border-gray-200 rounded-xl p-5 space-y-2"
      >
        <h3 className="text-sm font-bold text-gray-900">
          Accepted Assumptions ({readiness.acceptedAssumptions.length})
        </h3>
        {readiness.acceptedAssumptions.length === 0 ? (
          <p className="text-xs text-gray-500 italic">No accepted assumptions recorded.</p>
        ) : (
          <ul className="space-y-1.5 text-xs">
            {readiness.acceptedAssumptions.map((a) => (
              <li
                key={`${a.sourceKind}-${a.id}`}
                className="border border-gray-100 bg-gray-50 rounded p-2"
              >
                <span className="font-mono font-semibold text-gray-700">
                  [{a.sourceKind}:{a.id}]
                </span>{' '}
                {a.summary}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Exact Input & Approval References */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          data-testid="readiness-input-references"
          className="bg-white border border-gray-200 rounded-xl p-5 space-y-2 text-xs"
        >
          <h3 className="text-sm font-bold text-gray-900">Exact Input References</h3>
          <div>
            <span className="text-gray-500">Feature Intent Digest:</span>{' '}
            <code className="font-mono text-gray-800">
              {readiness.inputReferences.featureIntentDigest}
            </code>
          </div>
          {readiness.inputReferences.featureIntentSourceRevisionId && (
            <div>
              <span className="text-gray-500">Intent Source Revision:</span>{' '}
              <code className="font-mono text-gray-800">
                {readiness.inputReferences.featureIntentSourceRevisionId}
              </code>
            </div>
          )}
          {readiness.inputReferences.contextManifestId && (
            <div>
              <span className="text-gray-500">Context Manifest:</span>{' '}
              <code className="font-mono text-gray-800">
                {readiness.inputReferences.contextManifestId} (
                {readiness.inputReferences.contextManifestHash?.slice(0, 12)}...)
              </code>
            </div>
          )}
          <div>
            <span className="text-gray-500">Referenced Source Revisions:</span>{' '}
            <span className="font-mono text-gray-800">
              {readiness.inputReferences.referencedSourceRevisionIds.length > 0
                ? readiness.inputReferences.referencedSourceRevisionIds.join(', ')
                : 'None'}
            </span>
          </div>
        </div>

        <div
          data-testid="readiness-approval-references"
          className="bg-white border border-gray-200 rounded-xl p-5 space-y-2 text-xs"
        >
          <h3 className="text-sm font-bold text-gray-900">Exact Approval References</h3>
          <div>
            <span className="text-gray-500">Accepted Requirement Revisions:</span>{' '}
            <strong className="text-gray-900">
              {readiness.approvalReferences.acceptedRequirementRevisionCount}
            </strong>
          </div>
          <div>
            <span className="text-gray-500">Active Founder Decisions:</span>{' '}
            <strong className="text-gray-900">
              {readiness.approvalReferences.activeFounderDecisions.length}
            </strong>
          </div>
          {readiness.approvalReferences.activeFounderDecisions.map((d) => (
            <div
              key={d.decisionId}
              className="font-mono text-[11px] text-gray-700 pl-2 border-l-2 border-gray-200"
            >
              {d.decisionId} · {d.action} by {d.actorName} ({d.actorId})
            </div>
          ))}
          {latestBaseline && (
            <div className="pt-2 border-t border-gray-100">
              <span className="text-gray-500">Latest Frozen Baseline:</span>{' '}
              <code className="font-mono font-bold text-gray-900">{latestBaseline.baselineId}</code>{' '}
              by {latestBaseline.createdBy}
              {latestBaseline.supersedesBaselineId && (
                <span> (supersedes {latestBaseline.supersedesBaselineId})</span>
              )}
            </div>
          )}
          {availableBaselines.length > 0 && onSelectBaseline && (
            <div className="pt-2 flex flex-wrap gap-1.5">
              {availableBaselines.map((bId) => (
                <button
                  key={bId}
                  type="button"
                  data-testid={`historical-baseline-${bId}`}
                  onClick={() => onSelectBaseline(bId)}
                  className="px-2 py-0.5 bg-gray-100 hover:bg-gray-200 rounded font-mono text-[11px] text-gray-800"
                >
                  {bId}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Explicit Baseline Freeze Form */}
      <form
        data-testid="freeze-discovery-baseline-form"
        onSubmit={handleSubmitFreeze}
        className="bg-white border border-gray-200 rounded-xl p-5 space-y-4 shadow-xs"
      >
        <div>
          <h3 className="text-sm font-bold text-gray-900">
            {isSuccessor ? 'Freeze Successor Baseline' : 'Freeze Initial Baseline'}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Freezing creates an immutable baseline bound to exact readiness digest{' '}
            <code className="font-mono">{readiness.readinessInputDigest.slice(0, 16)}...</code>.
          </p>
        </div>

        {freezeError && (
          <div
            data-testid="freeze-baseline-error"
            className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800"
          >
            {freezeError}
          </div>
        )}

        {isSuccessor && latestBaseline && (
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Supersession Rationale (superseding {latestBaseline.baselineId})
            </label>
            <textarea
              data-testid="freeze-supersession-rationale"
              value={supersessionRationale}
              onChange={(e) => setSupersessionRationale(e.target.value)}
              rows={2}
              required
              placeholder="Explain why this successor baseline supersedes the prior frozen baseline..."
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
            />
          </div>
        )}

        <label className="flex items-start gap-2 text-xs text-gray-700 cursor-pointer">
          <input
            type="checkbox"
            data-testid="confirm-exact-baseline-input"
            checked={confirmExactInput}
            onChange={(e) => setConfirmExactInput(e.target.checked)}
            disabled={!readiness.isReady || !canFreeze}
            className="mt-0.5"
          />
          <span>
            I explicitly approve freezing this exact baseline input (digest{' '}
            <code className="font-mono">{readiness.readinessInputDigest.slice(0, 12)}...</code>) as
            an authenticated human founder.
          </span>
        </label>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            data-testid="freeze-discovery-baseline-submit"
            disabled={
              !readiness.isReady ||
              !canFreeze ||
              !confirmExactInput ||
              isFreezing ||
              (isSuccessor && supersessionRationale.trim().length === 0)
            }
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isFreezing
              ? 'Freezing Baseline...'
              : isSuccessor
                ? 'Freeze Successor Baseline'
                : 'Freeze Baseline'}
          </button>
          {!canFreeze && (
            <span className="text-xs text-amber-700">
              Sign in as an authorized human founder to freeze a baseline.
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
