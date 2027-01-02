'use client';

import React from 'react';
import type { GuidedStepParam } from '../../workflow/routes';
import type { GuidedStepState, GuidedStepStatus } from '../state/guidedSteps';

export interface GuidedStepperProps {
  readonly steps: readonly GuidedStepState[];
  readonly activeStep: GuidedStepParam;
  readonly onSelectStep: (step: GuidedStepParam) => void;
}

const STATUS_BADGE: Record<
  GuidedStepStatus,
  { readonly label: string; readonly className: string; readonly dotClass: string }
> = {
  completed: {
    label: 'Done',
    className: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-600 text-white'
  },
  current: {
    label: 'Current',
    className: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    dotClass: 'bg-indigo-600 text-white'
  },
  'needs-attention': {
    label: 'Needs attention',
    className: 'bg-amber-100 text-amber-900 border-amber-300',
    dotClass: 'bg-amber-500 text-white'
  },
  upcoming: {
    label: 'Upcoming',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-200 text-slate-700'
  }
};

export function GuidedStepper({ steps, activeStep, onSelectStep }: GuidedStepperProps) {
  return (
    <nav aria-label="Guided workflow steps" data-testid="guided-stepper">
      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {steps.map((step) => {
          const isSelected = step.step === activeStep;
          const badge = STATUS_BADGE[step.status];

          return (
            <li key={step.step}>
              <button
                type="button"
                data-testid={`guided-step-${step.step}`}
                aria-current={isSelected ? 'step' : undefined}
                onClick={() => onSelectStep(step.step)}
                className={`w-full h-full text-left rounded-xl border p-3.5 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                  isSelected
                    ? 'border-indigo-600 bg-indigo-50/70 shadow-sm ring-1 ring-indigo-600/20'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${badge.dotClass}`}
                  >
                    {step.status === 'completed' ? '✓' : step.number}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-900">{step.title}</div>
                <div className="text-xs text-slate-600 mt-0.5">{step.subtitle}</div>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
