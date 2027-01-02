'use client';

import React from 'react';
import { AsyncOperationProgressBanner } from '../../shared/AsyncOperationProgressBanner';
import type { Step3PlanningStage, Step3ReadinessState } from '../state/step3ScopeDesign';

export interface Step3ProgressSectionProps {
  readonly stages: readonly Step3PlanningStage[];
  readonly readiness: Step3ReadinessState;
  readonly isCompilationInFlight: boolean;
  readonly compilationElapsedSeconds: number;
  readonly disabled: boolean;
  readonly busyKey?: string;
  readonly onPrepareOrResume: () => void;
  readonly onSwitchEpic?: () => void;
}

function stageBadgeClass(status: Step3PlanningStage['status']): string {
  switch (status) {
    case 'completed':
      return 'border-emerald-200 bg-emerald-50 text-emerald-900';
    case 'in-progress':
      return 'border-blue-200 bg-blue-50 text-blue-900';
    case 'action-required':
      return 'border-amber-200 bg-amber-50 text-amber-900';
    case 'skipped':
      return 'border-slate-200 bg-slate-50 text-slate-500';
    case 'pending':
      return 'border-slate-200 bg-white text-slate-700';
  }
}

function stagePillClass(status: Step3PlanningStage['status']): string {
  switch (status) {
    case 'completed':
      return 'bg-emerald-100 text-emerald-800';
    case 'in-progress':
      return 'bg-blue-100 text-blue-800';
    case 'action-required':
      return 'bg-amber-100 text-amber-800';
    case 'skipped':
      return 'bg-slate-200 text-slate-600';
    case 'pending':
      return 'bg-slate-100 text-slate-600';
  }
}

export function Step3ProgressSection({
  stages,
  readiness,
  isCompilationInFlight,
  compilationElapsedSeconds,
  disabled,
  busyKey,
  onPrepareOrResume,
  onSwitchEpic
}: Step3ProgressSectionProps) {
  const showPrepareBtn = readiness.needsPrepare || readiness.needsResume || readiness.needsRetry;
  const prepareLabel = readiness.needsRetry
    ? 'Retry Plan'
    : readiness.needsResume
      ? 'Resume Plan'
      : 'Prepare Plan';

  return (
    <section
      data-testid="step3-progress-section"
      aria-label="Planning Progress"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">Planning Progress</h3>
          <p className="text-xs text-slate-600 mt-0.5">
            We prepare your scope, technical foundation, UI alignment, and solution plan in one
            place.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onSwitchEpic && (
            <button
              type="button"
              disabled={disabled || isCompilationInFlight}
              data-testid="step3-switch-epic-btn"
              onClick={onSwitchEpic}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Change Epic
            </button>
          )}
          {showPrepareBtn && (
            <button
              type="button"
              disabled={disabled || isCompilationInFlight || Boolean(busyKey)}
              data-testid="step3-prepare-plan-btn"
              onClick={onPrepareOrResume}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 transition"
            >
              {busyKey === 'prepare' ? 'Preparing Plan…' : prepareLabel}
            </button>
          )}
        </div>
      </div>

      {isCompilationInFlight && (
        <AsyncOperationProgressBanner
          testId="step3-compilation-progress"
          statusMessage="Preparing your feature plan in the background…"
          elapsedSeconds={compilationElapsedSeconds}
        />
      )}

      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {stages.map((stage) => (
          <li
            key={stage.id}
            data-testid={`step3-stage-${stage.id}`}
            className={`rounded-lg border p-3.5 space-y-2 ${stageBadgeClass(stage.status)}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold">
                {stage.stepNumber}. {stage.title}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${stagePillClass(stage.status)}`}
              >
                {stage.statusLabel}
              </span>
            </div>
            <p className="text-[11px] opacity-85 leading-relaxed">{stage.description}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
