'use client';

import React from 'react';
import type {
  RegisteredRepositoryDto,
  RoadmapEpicDto,
  RoadmapRevisionDto
} from '@solutions-studio/contracts';
import { AsyncOperationProgressBanner } from '../../shared/AsyncOperationProgressBanner';
import {
  DirectEpicModal,
  type DirectEpicCreatedResult
} from '../../roadmap/components/DirectEpicModal';

export interface Step3EpicPickerSectionProps {
  readonly productId: string;
  readonly effectiveInitiativeId?: string;
  readonly roadmapRevision?: RoadmapRevisionDto;
  readonly repositories: readonly RegisteredRepositoryDto[];
  readonly disabled: boolean;
  readonly busyKey?: string;
  readonly isRoadmapJobActive: boolean;
  readonly roadmapElapsedSeconds: number;
  readonly showDirectEpicModal: boolean;
  readonly onOpenDirectEpicModal: () => void;
  readonly onCloseDirectEpicModal: () => void;
  readonly onGenerateFeaturePlan: () => void;
  readonly onSelectRoadmapEpic: (epic: RoadmapEpicDto) => void;
  readonly onDirectEpicCreated: (result: DirectEpicCreatedResult) => void;
  readonly onPrepareCurrentScope?: () => void;
}

export function Step3EpicPickerSection({
  productId,
  effectiveInitiativeId,
  roadmapRevision,
  repositories,
  disabled,
  busyKey,
  isRoadmapJobActive,
  roadmapElapsedSeconds,
  showDirectEpicModal,
  onOpenDirectEpicModal,
  onCloseDirectEpicModal,
  onGenerateFeaturePlan,
  onSelectRoadmapEpic,
  onDirectEpicCreated,
  onPrepareCurrentScope
}: Step3EpicPickerSectionProps) {
  const epics = roadmapRevision?.epics ?? [];

  return (
    <section data-testid="step3-epic-picker" aria-label="Choose what to ship" className="space-y-4">
      {isRoadmapJobActive && (
        <AsyncOperationProgressBanner
          testId="step3-roadmap-job-progress"
          statusMessage="Generating your feature plan from approved requirements…"
          elapsedSeconds={roadmapElapsedSeconds}
        />
      )}

      {effectiveInitiativeId && onPrepareCurrentScope && (
        <div
          data-testid="step3-current-scope-card"
          className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
              Current Scope Ready
            </p>
            <h3 className="text-base font-bold text-slate-900">
              Prepare plan for your approved requirements
            </h3>
            <p className="text-xs text-slate-700">
              Start background planning directly for the requirements you just locked in Step 2, or
              pick a roadmap epic below.
            </p>
          </div>
          <button
            type="button"
            disabled={disabled || Boolean(busyKey)}
            data-testid="step3-prepare-current-scope-btn"
            onClick={onPrepareCurrentScope}
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 transition shrink-0"
          >
            {busyKey === 'prepare' ? 'Starting Plan…' : 'Prepare Plan for Current Scope'}
          </button>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Choose what to ship</h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Pick an epic from your feature plan, or build a single feature directly.
            </p>
          </div>
          <button
            type="button"
            disabled={disabled || Boolean(busyKey)}
            data-testid="step3-direct-epic-btn"
            onClick={onOpenDirectEpicModal}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 transition"
          >
            Build a Single Feature Directly
          </button>
        </div>

        {epics.length === 0 ? (
          <div
            data-testid="step3-no-roadmap-empty"
            className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center space-y-3"
          >
            <p className="text-sm font-semibold text-slate-900">No feature plan yet</p>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Generate a feature plan to organize your product into clear, shippable epics.
            </p>
            <button
              type="button"
              disabled={disabled || isRoadmapJobActive || busyKey === 'generate-roadmap'}
              data-testid="step3-generate-roadmap-btn"
              onClick={onGenerateFeaturePlan}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 transition"
            >
              {busyKey === 'generate-roadmap' || isRoadmapJobActive
                ? 'Generating Feature Plan…'
                : 'Generate Feature Plan'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {epics.map((epic) => {
              const isExecutable = epic.executability === 'executable';
              const isBusy = busyKey === `epic:${epic.id}`;
              const reqCount = epic.featureMappings.length;

              return (
                <article
                  key={epic.id}
                  data-testid={`step3-epic-card-${epic.id}`}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-bold text-slate-900">{epic.title}</h4>
                      <span className="shrink-0 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                        {reqCount} {reqCount === 1 ? 'requirement' : 'requirements'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{epic.outcome}</p>
                    {!isExecutable && (
                      <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
                        Requires a connected target repository before planning. Use &ldquo;Build a
                        Single Feature Directly&rdquo; or connect a repo in Step 1.
                      </p>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={disabled || !isExecutable || Boolean(busyKey)}
                      data-testid={`step3-select-epic-btn-${epic.id}`}
                      onClick={() => onSelectRoadmapEpic(epic)}
                      className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 transition"
                    >
                      {isBusy ? 'Selecting Epic…' : 'Select This Epic'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {showDirectEpicModal && (
        <DirectEpicModal
          productId={productId}
          repositories={repositories}
          onClose={onCloseDirectEpicModal}
          onCreated={onDirectEpicCreated}
        />
      )}
    </section>
  );
}
