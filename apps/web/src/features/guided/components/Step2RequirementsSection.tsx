'use client';

import React, { useState } from 'react';
import type { CandidateFindingDto, RequirementRevisionDto } from '@solutions-studio/contracts';
import {
  deriveStep2RequirementsState,
  type Step2RequirementFilter
} from '../state/step2ClarifyApprove';
import { Step2RequirementCard } from './Step2RequirementCard';

export interface Step2RequirementsSectionProps {
  readonly revisions: readonly RequirementRevisionDto[];
  readonly findings: readonly CandidateFindingDto[];
  readonly filter: Step2RequirementFilter;
  readonly onFilterChange: (filter: Step2RequirementFilter) => void;
  readonly disabled?: boolean;
  readonly busyRevisionId?: string;
  readonly bulkBusy?: boolean;
  readonly errorMessage?: string;
  readonly onApprove: (revision: RequirementRevisionDto) => Promise<void> | void;
  readonly onBulkApproveReady: (
    revisions: readonly RequirementRevisionDto[],
    rationale: string
  ) => Promise<void> | void;
  readonly onAdjust: (
    revision: RequirementRevisionDto,
    input: { readonly statement: string; readonly rationale: string }
  ) => Promise<boolean> | boolean;
  readonly onReject: (
    revision: RequirementRevisionDto,
    rationale: string
  ) => Promise<boolean> | boolean;
}

export function Step2RequirementsSection({
  revisions,
  findings,
  filter,
  onFilterChange,
  disabled = false,
  busyRevisionId,
  bulkBusy = false,
  errorMessage,
  onApprove,
  onBulkApproveReady,
  onAdjust,
  onReject
}: Step2RequirementsSectionProps) {
  const [bulkRationale, setBulkRationale] = useState(
    'Approved ready requirements in Guided Step 2'
  );
  const requirementsState = deriveStep2RequirementsState(revisions, findings, filter);

  const filterTabs: readonly {
    readonly id: Step2RequirementFilter;
    readonly label: string;
    readonly count: number;
  }[] = [
    { id: 'needs-review', label: 'Needs Review', count: requirementsState.counts.needsReview },
    { id: 'approved', label: 'Approved', count: requirementsState.counts.approved },
    { id: 'all', label: 'All', count: requirementsState.counts.all }
  ];

  const isBulkDisabled =
    disabled ||
    bulkBusy ||
    requirementsState.readyToApprove.length === 0 ||
    bulkRationale.trim().length === 0;

  return (
    <section
      data-testid="step2-requirements-section"
      aria-label="Requirements to Approve"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">Requirements to Approve</h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Review each requirement, adjust wording if needed, and approve what belongs in scope.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter requirements"
          className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5"
        >
          {filterTabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`step2-req-filter-${tab.id}`}
                onClick={() => onFilterChange(tab.id)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            );
          })}
        </div>
      </div>

      {requirementsState.readyToApprove.length > 0 && (
        <div
          data-testid="step2-bulk-approve-bar"
          className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 flex flex-wrap items-end justify-between gap-3"
        >
          <label className="flex-1 min-w-[220px]">
            <span className="block text-[11px] font-semibold text-emerald-900">
              Approval note (saved with your sign-off)
            </span>
            <input
              type="text"
              disabled={disabled || bulkBusy}
              data-testid="step2-bulk-approve-rationale"
              value={bulkRationale}
              onChange={(e) => setBulkRationale(e.target.value)}
              placeholder="Enter approval rationale"
              className="mt-1 w-full rounded-md border border-emerald-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </label>
          <button
            type="button"
            disabled={isBulkDisabled}
            data-testid="step2-approve-all-ready-btn"
            onClick={() =>
              void onBulkApproveReady(requirementsState.readyToApprove, bulkRationale.trim())
            }
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 shrink-0"
          >
            {bulkBusy
              ? 'Approving…'
              : `Approve All Ready (${requirementsState.readyToApprove.length})`}
          </button>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          data-testid="step2-requirements-error"
          className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
        >
          {errorMessage}
        </div>
      )}

      {requirementsState.groups.length === 0 ? (
        <div
          data-testid="step2-requirements-empty"
          className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-600"
        >
          {filter === 'needs-review'
            ? requirementsState.counts.approved > 0
              ? 'All requirements have been reviewed. Switch to Approved or All to inspect them.'
              : 'No requirements need review yet.'
            : filter === 'approved'
              ? 'No requirements have been approved yet.'
              : 'No requirements have been compiled for this scope yet.'}
        </div>
      ) : (
        <div className="space-y-5">
          {requirementsState.groups.map((group) => (
            <div key={group.category} className="space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  {group.label}
                </h4>
                <span className="text-[11px] font-medium text-slate-500">
                  {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              <div className="space-y-2.5">
                {group.items.map((item) => (
                  <Step2RequirementCard
                    key={item.revision.id}
                    item={item}
                    disabled={disabled || bulkBusy}
                    busy={busyRevisionId === item.revision.id}
                    onApprove={onApprove}
                    onAdjust={onAdjust}
                    onReject={onReject}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
