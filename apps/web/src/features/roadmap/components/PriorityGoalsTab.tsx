'use client';

import React from 'react';
import type {
  FeatureDependencyEdgeDto,
  FeatureInventoryWithRevisionsDto,
  FeaturePriorityWithRevisionsDto,
  ProductBusinessGoalDto
} from '@solutions-studio/contracts';

export interface PriorityGoalsTabProps {
  readonly goals: readonly ProductBusinessGoalDto[];
  readonly newGoalTitle: string;
  readonly newGoalDesc: string;
  readonly priorities: readonly FeaturePriorityWithRevisionsDto[];
  readonly edges: readonly FeatureDependencyEdgeDto[];
  readonly features: readonly FeatureInventoryWithRevisionsDto[];
  readonly busyMessage: string | undefined;
  readonly onNewGoalTitleChange: (value: string) => void;
  readonly onNewGoalDescChange: (value: string) => void;
  readonly onCreateGoal: (e: React.FormEvent) => void;
  readonly onRunPrioritization: () => void;
  readonly onGenerateRoadmap: () => void;
  readonly onMovePriority: (index: number, direction: -1 | 1) => void;
  readonly onDeferPriority: (featureId: string) => void;
}

export function PriorityGoalsTab({
  goals,
  newGoalTitle,
  newGoalDesc,
  priorities,
  edges,
  features,
  busyMessage,
  onNewGoalTitleChange,
  onNewGoalDescChange,
  onCreateGoal,
  onRunPrioritization,
  onGenerateRoadmap,
  onMovePriority,
  onDeferPriority
}: PriorityGoalsTabProps) {
  return (
    <div className="space-y-6">
      <form
        onSubmit={onCreateGoal}
        className="bg-white border border-gray-200 rounded-xl p-5 space-y-3"
      >
        <h2 className="text-sm font-bold text-gray-900">Business Goals ({goals.length})</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input
            type="text"
            required
            value={newGoalTitle}
            onChange={(e) => onNewGoalTitleChange(e.target.value)}
            placeholder="Goal title"
            className="px-3 py-2 text-sm border border-gray-300 rounded-lg"
          />
          <input
            type="text"
            required
            value={newGoalDesc}
            onChange={(e) => onNewGoalDescChange(e.target.value)}
            placeholder="Goal description"
            className="px-3 py-2 text-sm border border-gray-300 rounded-lg"
          />
        </div>
        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="px-3 py-1.5 bg-gray-800 text-white text-xs font-semibold rounded-lg"
          >
            Add Goal
          </button>
          <button
            type="button"
            data-testid="run-prioritization-btn"
            onClick={onRunPrioritization}
            disabled={!!busyMessage}
            className="px-4 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-50"
          >
            Run Prioritization
          </button>
          <button
            type="button"
            data-testid="generate-roadmap-btn"
            onClick={onGenerateRoadmap}
            disabled={!!busyMessage}
            className="px-4 py-1.5 bg-purple-600 text-white text-xs font-semibold rounded-lg hover:bg-purple-700 disabled:opacity-50"
          >
            Generate Proposed Roadmap
          </button>
        </div>
      </form>

      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-gray-900">
          Prioritized Features ({priorities.length}) · Dependency Edges ({edges.length})
        </h2>
        <div className="divide-y divide-gray-100">
          {[...priorities]
            .sort(
              (a, b) =>
                (a.activeRevision.proposedRank ?? 999) - (b.activeRevision.proposedRank ?? 999)
            )
            .map((p, idx, arr) => {
              const feat = features.find((f) => f.item.id === p.record.featureId);
              return (
                <div
                  key={p.record.id}
                  data-testid={`priority-row-${p.record.featureId}`}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-indigo-700">
                        #{p.activeRevision.proposedRank}
                      </span>
                      <span className="text-sm font-semibold text-gray-900">
                        {feat?.activeRevision.title ?? p.record.featureId}
                      </span>
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-indigo-50 text-indigo-700 uppercase">
                        {p.activeRevision.priorityTier}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 mt-0.5">{p.activeRevision.rationale}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      data-testid={`move-priority-up-${p.record.featureId}`}
                      onClick={() => onMovePriority(idx, -1)}
                      className="px-2 py-1 text-xs border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-40"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === arr.length - 1}
                      data-testid={`move-priority-down-${p.record.featureId}`}
                      onClick={() => onMovePriority(idx, 1)}
                      className="px-2 py-1 text-xs border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-40"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeferPriority(p.record.featureId)}
                      className="px-2 py-1 text-xs bg-gray-100 rounded hover:bg-gray-200"
                    >
                      Defer
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
