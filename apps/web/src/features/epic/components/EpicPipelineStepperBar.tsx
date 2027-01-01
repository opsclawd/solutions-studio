'use client';

import React from 'react';
import Link from 'next/link';
import type {
  EpicPipelineStepStatus,
  EpicPipelineStepperState,
  EpicStageFilterValue
} from '../state/epicPipelineStepper';

export interface EpicPipelineStepperBarProps {
  readonly state: EpicPipelineStepperState;
  readonly onNavigateToAnchor: (anchorId: string, stageFilter: EpicStageFilterValue) => void;
}

const STEP_PILL_STYLES: Record<EpicPipelineStepStatus, string> = {
  completed: 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100',
  'action-required': 'bg-amber-50 text-amber-900 border-amber-400 hover:bg-amber-100 font-semibold',
  'in-progress': 'bg-blue-50 text-blue-800 border-blue-300 hover:bg-blue-100',
  stale: 'bg-orange-50 text-orange-900 border-orange-300 hover:bg-orange-100',
  skipped: 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200',
  pending: 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
};

const STEP_STATUS_ICON: Record<EpicPipelineStepStatus, string> = {
  completed: '✓',
  'action-required': '!',
  'in-progress': '…',
  stale: '↻',
  skipped: '–',
  pending: '○'
};

export function EpicPipelineStepperBar({ state, onNavigateToAnchor }: EpicPipelineStepperBarProps) {
  const { nextRequiredAction, steps, completedCount, totalCount } = state;

  return (
    <div
      data-testid="epic-pipeline-stepper"
      className="sticky top-0 z-30 rounded-lg border border-indigo-200 bg-white/95 backdrop-blur shadow-sm p-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[11px] font-semibold uppercase tracking-wide">
              Next Required Action
            </span>
            <span className="text-xs text-slate-500">
              {completedCount}/{totalCount} stages complete
            </span>
          </div>
          <div
            data-testid="epic-next-action-title"
            className="text-sm font-semibold text-slate-900 mt-1 truncate"
          >
            {nextRequiredAction.title}
          </div>
          <p className="text-xs text-slate-600 line-clamp-2">{nextRequiredAction.summary}</p>
        </div>

        <div className="shrink-0">
          {nextRequiredAction.kind === 'external' && nextRequiredAction.externalUrl ? (
            <Link
              href={nextRequiredAction.externalUrl}
              data-testid="epic-next-action-cta"
              className="inline-flex items-center px-3 py-1.5 rounded bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
            >
              {nextRequiredAction.ctaLabel} →
            </Link>
          ) : (
            <button
              type="button"
              data-testid="epic-next-action-cta"
              onClick={() => {
                if (nextRequiredAction.targetAnchorId) {
                  onNavigateToAnchor(
                    nextRequiredAction.targetAnchorId,
                    nextRequiredAction.targetStageFilter ?? 'all'
                  );
                }
              }}
              className="inline-flex items-center px-3 py-1.5 rounded bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
            >
              {nextRequiredAction.ctaLabel} →
            </button>
          )}
        </div>
      </div>

      <nav
        aria-label="Epic compilation pipeline steps"
        className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100"
      >
        {steps.map((step) => (
          <button
            key={step.id}
            type="button"
            title={`${step.label}: ${step.summary}`}
            data-testid={`epic-stepper-pill-${step.id}`}
            onClick={() => onNavigateToAnchor(step.anchorId, step.stageFilter)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] transition ${
              STEP_PILL_STYLES[step.status]
            }`}
          >
            <span aria-hidden="true">{STEP_STATUS_ICON[step.status]}</span>
            <span>{step.label}</span>
            {step.badge && (
              <span className="ml-0.5 px-1 rounded-full bg-amber-600 text-white text-[10px]">
                {step.badge}
              </span>
            )}
          </button>
        ))}
      </nav>
    </div>
  );
}
