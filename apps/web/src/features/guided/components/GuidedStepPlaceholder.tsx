'use client';

import React from 'react';
import Link from 'next/link';
import { buildAdvancedUrlFromGuidedStep, type ScopedWorkflowParams } from '../../workflow/routes';
import type { GuidedStepState } from '../state/guidedSteps';

export interface GuidedStepPlaceholderProps {
  readonly stepState: GuidedStepState;
  readonly scope: ScopedWorkflowParams;
  readonly onSwitchToAdvanced: () => void;
}

const STEP_CHECKLIST: Record<GuidedStepState['step'], readonly string[]> = {
  '1': [
    'Select or create your product workspace',
    'Connect your GitHub repository or starter project',
    'Upload product notes, briefs, or existing docs'
  ],
  '2': [
    'Answer clarifying questions about your product goals',
    'Resolve any open requirement conflicts',
    'Approve the core requirements baseline'
  ],
  '3': [
    'Review the proposed roadmap and epic scope',
    'Confirm architecture and design direction',
    'Verify any visual or design assets'
  ],
  '4': [
    'Read through the generated user stories',
    'Check acceptance criteria and story breakdown',
    'Approve the story set for delivery'
  ],
  '5': [
    'Confirm your target GitHub repository and branch',
    'Export approved stories and handoff package',
    'Track export completion and next build steps'
  ]
};

export function GuidedStepPlaceholder({
  stepState,
  scope,
  onSwitchToAdvanced
}: GuidedStepPlaceholderProps) {
  const advancedHref = buildAdvancedUrlFromGuidedStep(stepState.step, scope);
  const checklist = STEP_CHECKLIST[stepState.step];

  return (
    <section
      data-testid={`guided-step-panel-${stepState.step}`}
      aria-labelledby={`guided-step-heading-${stepState.step}`}
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            Step {stepState.number} of 5 · {stepState.subtitle}
          </p>
          <h2
            id={`guided-step-heading-${stepState.step}`}
            className="text-xl font-bold text-slate-900 mt-1"
          >
            {stepState.title}
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">{stepState.description}</p>
        </div>

        <Link
          href={advancedHref}
          data-testid="guided-step-advanced-link"
          onClick={onSwitchToAdvanced}
          className="inline-flex items-center px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 shrink-0"
        >
          Open in Advanced View →
        </Link>
      </div>

      {stepState.statusMessage && (
        <div
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {stepState.statusMessage}
        </div>
      )}

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
          What happens in this step
        </h3>
        <ul className="space-y-1.5 text-sm text-slate-700 list-disc list-inside">
          {checklist.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>

      <p className="text-xs text-slate-500">
        Interactive guided controls for this step are being rolled out. You can use{' '}
        <span className="font-medium text-slate-700">Open in Advanced View</span> anytime to
        complete this step with full controls.
      </p>
    </section>
  );
}
