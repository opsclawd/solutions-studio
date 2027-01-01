'use client';

import React, { useMemo, useState } from 'react';
import type { RequirementRevisionDto } from '@solutions-studio/contracts';
import { getOriginBadge, getReviewStateBadge, getResolutionStateBadge } from './badges';

export type RequirementGroupBy = 'flat' | 'reviewState' | 'category' | 'origin';

export interface RequirementListProps {
  revisions: readonly RequirementRevisionDto[];
  selectedRequirementId?: string;
  onSelect: (requirementId: string) => void;
  onAcceptGroup?: (revisionIds: readonly string[], rationale: string) => Promise<void>;
}

export function RequirementList({
  revisions,
  selectedRequirementId,
  onSelect,
  onAcceptGroup
}: RequirementListProps) {
  const [groupBy, setGroupBy] = useState<RequirementGroupBy>('flat');
  const [groupRationale, setGroupRationale] = useState(
    'Routine requirement group confirmed by founder'
  );
  const [acceptingGroupKey, setAcceptingGroupKey] = useState<string | null>(null);

  const isPendingEligible = (r: RequirementRevisionDto) =>
    r.reviewState === 'PENDING' &&
    r.resolutionState !== 'CONFLICTED' &&
    r.resolutionState !== 'SUPERSEDED';

  const totalPendingEligibleCount = useMemo(
    () => revisions.filter(isPendingEligible).length,
    [revisions]
  );

  const grouped = useMemo(() => {
    if (groupBy === 'flat') {
      return [['ALL', revisions] as const];
    }
    const map = new Map<string, RequirementRevisionDto[]>();
    for (const rev of revisions) {
      const key =
        groupBy === 'reviewState'
          ? rev.reviewState
          : groupBy === 'category'
            ? rev.category
            : rev.origin;
      const bucket = map.get(key) ?? [];
      bucket.push(rev);
      map.set(key, bucket);
    }
    return Array.from(map.entries());
  }, [revisions, groupBy]);

  if (revisions.length === 0) {
    return (
      <div
        data-testid="requirement-list-empty"
        className="p-6 text-center text-gray-500 text-xs italic bg-white rounded-lg border border-gray-200"
      >
        No requirements found in current view.
      </div>
    );
  }

  const handleAcceptGroup = async (groupKey: string, items: readonly RequirementRevisionDto[]) => {
    if (!onAcceptGroup || !groupRationale.trim()) return;
    const pendingEligibleIds = items.filter(isPendingEligible).map((r) => r.id);
    if (pendingEligibleIds.length === 0) return;
    setAcceptingGroupKey(groupKey);
    try {
      await onAcceptGroup(pendingEligibleIds, groupRationale.trim());
    } finally {
      setAcceptingGroupKey(null);
    }
  };

  return (
    <div data-testid="requirement-list" className="space-y-3">
      {onAcceptGroup && (
        <div className="bg-white rounded-xl border border-gray-200 p-3 space-y-2 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-gray-600">Group By:</span>
            <div className="flex flex-wrap gap-1">
              {(['flat', 'reviewState', 'category', 'origin'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  data-testid={`group-by-${mode}`}
                  onClick={() => setGroupBy(mode)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                    groupBy === mode
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {mode === 'flat'
                    ? 'Flat'
                    : mode === 'reviewState'
                      ? 'State'
                      : mode === 'category'
                        ? 'Category'
                        : 'Origin'}
                </button>
              ))}
            </div>
          </div>
          {(groupBy !== 'flat' || totalPendingEligibleCount > 0) && (
            <input
              type="text"
              data-testid="group-accept-rationale"
              value={groupRationale}
              onChange={(e) => setGroupRationale(e.target.value)}
              placeholder="Acceptance rationale for routine group..."
              className="w-full rounded border border-gray-300 px-2 py-1 text-[11px]"
            />
          )}
        </div>
      )}

      {grouped.map(([groupKey, items]) => {
        const pendingEligibleCount = items.filter(isPendingEligible).length;

        return (
          <div
            key={groupKey}
            className="divide-y divide-gray-100 bg-white rounded-xl border border-gray-200 overflow-hidden shadow-xs"
          >
            {(groupBy !== 'flat' || (onAcceptGroup && pendingEligibleCount > 0)) && (
              <div className="px-4 py-2 bg-gray-50 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-gray-700">
                  {groupBy === 'flat' ? 'All Requirements' : groupKey} ({items.length})
                </span>
                {onAcceptGroup && pendingEligibleCount > 0 && (
                  <button
                    type="button"
                    data-testid={`accept-group-${groupKey}`}
                    disabled={acceptingGroupKey === groupKey || !groupRationale.trim()}
                    onClick={() => handleAcceptGroup(groupKey, items)}
                    className="px-2 py-0.5 bg-emerald-600 text-white rounded text-[11px] font-semibold hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {acceptingGroupKey === groupKey
                      ? 'Accepting...'
                      : `Accept ${pendingEligibleCount} Clear`}
                  </button>
                )}
              </div>
            )}

            {items.map((rev) => {
              const isSelected = rev.requirementId === selectedRequirementId;
              const originBadge = getOriginBadge(rev.origin);
              const reviewBadge = getReviewStateBadge(rev.reviewState);
              const resolutionBadge = getResolutionStateBadge(rev.resolutionState);

              return (
                <div
                  key={rev.requirementId}
                  data-testid="requirement-row"
                  data-requirement-id={rev.requirementId}
                  data-revision-id={rev.id}
                  onClick={() => onSelect(rev.requirementId)}
                  className={`p-4 cursor-pointer transition flex flex-col gap-2 ${
                    isSelected
                      ? 'bg-blue-50/70 border-l-4 border-blue-600 pl-3'
                      : 'hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        data-testid="req-row-id"
                        className="font-mono font-bold text-xs text-gray-900"
                      >
                        {rev.requirementId}
                      </span>
                      <span
                        data-testid="req-row-revision-badge"
                        className="font-mono text-[10px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200"
                      >
                        {rev.id}
                      </span>
                    </div>
                    <span
                      data-testid="req-row-review-badge"
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${reviewBadge.className}`}
                    >
                      {reviewBadge.label}
                    </span>
                  </div>

                  <p
                    data-testid="req-row-statement"
                    className="text-xs text-gray-700 line-clamp-2 leading-relaxed"
                  >
                    {rev.statement}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span
                      data-testid="req-row-origin-badge"
                      className={`px-1.5 py-0.2 rounded border text-[9px] font-medium ${originBadge.className}`}
                    >
                      {originBadge.label}
                    </span>
                    <span
                      data-testid="req-row-resolution-badge"
                      className={`px-1.5 py-0.2 rounded border text-[9px] font-medium ${resolutionBadge.className}`}
                    >
                      {resolutionBadge.label}
                    </span>
                    <span className="text-[10px] text-gray-400 ml-auto font-mono">
                      {rev.category}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
