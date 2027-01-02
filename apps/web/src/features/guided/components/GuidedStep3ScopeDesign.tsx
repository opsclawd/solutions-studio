'use client';

import React from 'react';
import Link from 'next/link';
import type {
  FounderWorkflowStatusResponseDto,
  InitiativeDto,
  ProductDto
} from '@solutions-studio/contracts';
import { buildAdvancedUrlFromGuidedStep } from '../../workflow/routes';
import { useStep3ScopeDesign } from '../state/useStep3ScopeDesign';
import { Step3ActionNeededSection } from './Step3ActionNeededSection';
import { Step3EpicPickerSection } from './Step3EpicPickerSection';
import { Step3ProgressSection } from './Step3ProgressSection';
import { Step3TechnicalDetailsDisclosure } from './Step3TechnicalDetailsDisclosure';

export interface GuidedStep3ScopeDesignProps {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly sessionId?: string;
  readonly candidateId?: string;
  readonly baselineId?: string;
  readonly products: readonly ProductDto[];
  readonly initiatives: readonly InitiativeDto[];
  readonly workflowStatus?: FounderWorkflowStatusResponseDto;
  readonly onStateChanged: () => Promise<void> | void;
  readonly onScopeSelected: (initiativeId: string, candidateId?: string) => void;
  readonly onAdvanceToStep4: (candidateId: string, initiativeId?: string) => void;
  readonly onSwitchToAdvanced: () => void;
}

export function GuidedStep3ScopeDesign(props: GuidedStep3ScopeDesignProps) {
  const { productId, onSwitchToAdvanced } = props;
  const state = useStep3ScopeDesign(props);

  const advancedUrl = buildAdvancedUrlFromGuidedStep('3', {
    productId,
    initiativeId: state.effectiveInitiativeId,
    sessionId: state.activeSessionId,
    candidateId: state.activeCandidateId
  });

  const showEpicPicker = Boolean(
    productId && (!state.activeCandidateId || !state.detail || state.showEpicPickerOverride)
  );

  return (
    <section
      data-testid="guided-step-3-scope-design"
      aria-label="Step 3: Scope and Design"
      className="space-y-6"
    >
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
            Step 3 of 5 · Scope &amp; Design
          </p>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">
            Choose what to ship &amp; confirm design
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Pick an epic, track planning progress, and resolve any open design choices before
            generating stories.
          </p>
        </div>
        {state.loading && (
          <span className="text-xs text-slate-500" aria-live="polite">
            Refreshing scope &amp; design…
          </span>
        )}
      </div>

      {!productId && (
        <div
          data-testid="step3-missing-product"
          className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900"
        >
          Select a product in the header or complete Step 1 to choose an epic and confirm design.
        </div>
      )}

      {state.isReadOnly && (
        <div
          data-testid="step3-readonly-banner"
          className="rounded-xl border border-slate-300 bg-slate-100 p-4 text-xs text-slate-700"
        >
          This product is archived or legacy. You can inspect its plan, but edits and approvals are
          disabled.
        </div>
      )}

      {state.loadError && (
        <div
          role="alert"
          data-testid="step3-load-error"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 flex items-center justify-between gap-3"
        >
          <span>{state.loadError}</span>
          <button
            type="button"
            onClick={() => void state.loadStep3Data()}
            className="px-3 py-1 rounded bg-rose-700 text-white font-medium hover:bg-rose-800"
          >
            Retry
          </button>
        </div>
      )}

      {state.actionError && (
        <div
          role="alert"
          data-testid="step3-action-error"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800"
        >
          {state.actionError}
        </div>
      )}

      {productId && showEpicPicker && (
        <Step3EpicPickerSection
          productId={productId}
          effectiveInitiativeId={state.effectiveInitiativeId}
          roadmapRevision={state.roadmapRevision}
          repositories={state.repositories}
          disabled={state.isReadOnly}
          busyKey={state.busyKey}
          isRoadmapJobActive={state.isRoadmapJobActive}
          roadmapElapsedSeconds={state.roadmapElapsedSeconds}
          showDirectEpicModal={state.showDirectEpicModal}
          onOpenDirectEpicModal={() => state.setShowDirectEpicModal(true)}
          onCloseDirectEpicModal={() => state.setShowDirectEpicModal(false)}
          onGenerateFeaturePlan={() => void state.handleGenerateFeaturePlan()}
          onSelectRoadmapEpic={(epic) => void state.handleSelectRoadmapEpic(epic)}
          onDirectEpicCreated={(result) => void state.handleDirectEpicCreated(result)}
          onPrepareCurrentScope={
            state.effectiveInitiativeId ? () => void state.handlePrepareOrResumePlan() : undefined
          }
        />
      )}

      {productId && state.detail && !state.showEpicPickerOverride && (
        <>
          <Step3ProgressSection
            stages={state.stages}
            readiness={state.readiness}
            isCompilationInFlight={state.isCompilationInFlight}
            compilationElapsedSeconds={state.compilationElapsedSeconds}
            disabled={state.isReadOnly}
            busyKey={state.busyKey}
            onPrepareOrResume={() => void state.handlePrepareOrResumePlan()}
            onSwitchEpic={() => state.setShowEpicPickerOverride(true)}
          />

          {state.effectiveInitiativeId && (
            <Step3ActionNeededSection
              productId={productId}
              initiativeId={state.effectiveInitiativeId}
              sessionId={state.activeSessionId}
              blockerItems={state.blockerItems}
              proposals={state.proposals}
              designArtifactId={state.designArtifactId}
              designRevisionId={state.designRevisionId}
              screenRows={state.screenRows}
              confirmedScreens={state.confirmedScreens}
              disabled={state.isReadOnly || state.busyKey === 'approve'}
              busyKey={state.busyKey}
              onResolveBlocker={(item, action, note) =>
                void state.handleResolveBlocker(item, action, note)
              }
              onConfirmDesignScreen={(row, matched, note) =>
                void state.handleConfirmDesignScreen(row, matched, note)
              }
            />
          )}

          <Step3TechnicalDetailsDisclosure
            technicalDetails={state.technicalDetails}
            blockerItems={state.blockerItems}
          />
        </>
      )}

      <section
        data-testid="step3-cta-panel"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-wrap items-center justify-between gap-4"
      >
        <div className="space-y-1">
          {state.readiness.disabledHint ? (
            <p data-testid="step3-cta-disabled-hint" className="text-xs font-medium text-amber-800">
              {state.readiness.disabledHint}
            </p>
          ) : (
            <p className="text-xs font-medium text-emerald-800">
              Design plan is ready. Approve and generate user stories to continue.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={advancedUrl}
            onClick={onSwitchToAdvanced}
            data-testid="step3-advanced-link"
            className="text-xs font-medium text-slate-600 hover:text-indigo-700 underline underline-offset-2"
          >
            Open in Advanced View →
          </Link>
          <button
            type="button"
            disabled={!state.readiness.canApproveAndGenerate || state.busyKey === 'approve'}
            data-testid="step3-approve-generate-btn"
            onClick={() => void state.handleApproveAndGenerateStories()}
            className="px-5 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 transition"
          >
            {state.busyKey === 'approve'
              ? 'Approving & Generating Stories…'
              : 'Approve Design & Generate Stories →'}
          </button>
        </div>
      </section>
    </section>
  );
}
