'use client';

import React from 'react';
import Link from 'next/link';
import type { FounderWorkflowStatusResponseDto, ProductDto } from '@solutions-studio/contracts';
import { AsyncOperationProgressBanner } from '../../shared/AsyncOperationProgressBanner';
import { buildAdvancedUrlFromGuidedStep } from '../../workflow/routes';
import { useStep2ClarifyApprove } from '../state/useStep2ClarifyApprove';
import { Step2QuestionsSection } from './Step2QuestionsSection';
import { Step2RequirementsSection } from './Step2RequirementsSection';

export interface GuidedStep2ClarifyApproveProps {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly sessionId?: string;
  readonly baselineId?: string;
  readonly actorId?: string;
  readonly products: readonly ProductDto[];
  readonly workflowStatus?: FounderWorkflowStatusResponseDto;
  readonly onStateChanged: () => Promise<void> | void;
  readonly onAdvanceToStep3: (baselineId?: string) => void;
  readonly onSwitchToAdvanced: () => void;
}

export function GuidedStep2ClarifyApprove(props: GuidedStep2ClarifyApproveProps) {
  const { productId, baselineId, onSwitchToAdvanced } = props;
  const state = useStep2ClarifyApprove(props);

  const advancedUrl = buildAdvancedUrlFromGuidedStep('2', {
    productId,
    initiativeId: state.effectiveInitiativeId,
    sessionId: state.activeSessionId,
    baselineId: state.currentBaseline?.id ?? baselineId
  });

  return (
    <section
      data-testid="guided-step-2-clarify-approve"
      aria-label="Step 2: Clarify and Approve"
      className="space-y-6"
    >
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
            Step 2 of 5 · Clarify &amp; Approve
          </p>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">Confirm what to build</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Answer open questions and approve the requirements that belong in your baseline.
          </p>
        </div>
        {state.loading && (
          <span className="text-xs text-slate-500" aria-live="polite">
            Refreshing questions &amp; requirements…
          </span>
        )}
      </div>

      {!productId && (
        <div
          data-testid="step2-missing-product"
          className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900"
        >
          Select a product in the header or complete Step 1 to review questions and requirements.
        </div>
      )}

      {productId && !state.effectiveInitiativeId && (
        <div
          data-testid="step2-missing-initiative"
          className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900"
        >
          Select an initiative in the header switcher above to load and approve requirements for
          this product.
        </div>
      )}

      {state.hasActiveJob && (
        <AsyncOperationProgressBanner
          testId="step2-analysis-progress"
          statusMessage="Analyzing your sources and preparing questions & requirements…"
          elapsedSeconds={state.jobElapsedSeconds}
        />
      )}

      {state.loadError && (
        <div
          role="alert"
          data-testid="step2-load-error"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 flex items-center justify-between gap-3"
        >
          <span>{state.loadError}</span>
          <button
            type="button"
            onClick={() => void state.loadStep2Data()}
            className="px-3 py-1 rounded bg-rose-700 text-white font-medium hover:bg-rose-800"
          >
            Retry
          </button>
        </div>
      )}

      {productId && (
        <>
          <Step2QuestionsSection
            proposals={state.proposals}
            decisionReadiness={state.decisionReadiness}
            disabled={state.isReadOnly || state.locking}
            busyProposalId={state.busyProposalId}
            conflictMessage={state.questionConflict}
            errorMessage={state.questionError}
            onAnswerProposal={state.handleAnswerProposal}
            onRefresh={() => void state.loadStep2Data()}
          />

          {state.hasScope && (
            <Step2RequirementsSection
              revisions={state.revisions}
              findings={state.findings}
              filter={state.filter}
              onFilterChange={state.setFilter}
              disabled={state.isReadOnly || state.locking}
              busyRevisionId={state.busyRevisionId}
              bulkBusy={state.bulkBusy}
              errorMessage={state.requirementError}
              onApprove={state.handleApproveRequirement}
              onBulkApproveReady={state.handleBulkApproveReady}
              onAdjust={state.handleAdjustRequirement}
              onReject={state.handleRejectRequirement}
            />
          )}
        </>
      )}

      <section
        data-testid="step2-cta-panel"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
      >
        {state.lockError && (
          <div
            role="alert"
            data-testid="step2-lock-error"
            className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
          >
            {state.lockError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            {state.readiness.disabledHint ? (
              <p
                data-testid="step2-cta-disabled-hint"
                className="text-xs font-medium text-amber-800"
              >
                {state.readiness.disabledHint}
              </p>
            ) : (
              <p className="text-xs font-medium text-emerald-800">
                Ready to lock {state.readiness.sortedApprovedRevisionIds.length} approved{' '}
                {state.readiness.sortedApprovedRevisionIds.length === 1
                  ? 'requirement'
                  : 'requirements'}{' '}
                into your baseline.
              </p>
            )}
            {state.readiness.pendingNote && (
              <p data-testid="step2-cta-pending-note" className="text-xs text-slate-600">
                {state.readiness.pendingNote}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={advancedUrl}
              onClick={onSwitchToAdvanced}
              data-testid="step2-advanced-link"
              className="text-xs font-medium text-slate-600 hover:text-indigo-700 underline underline-offset-2"
            >
              Open in Advanced View →
            </Link>
            <button
              type="button"
              disabled={!state.readiness.canLockAndContinue || state.locking}
              data-testid="step2-lock-continue-btn"
              onClick={() => void state.handleLockAndContinue()}
              className="px-5 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 transition"
            >
              {state.locking ? 'Locking Requirements…' : 'Lock Requirements & Continue →'}
            </button>
          </div>
        </div>
      </section>
    </section>
  );
}
