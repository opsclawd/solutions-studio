'use client';

import React, { useState } from 'react';
import type { RequirementRevisionDto } from '@solutions-studio/contracts';
import {
  isRequirementApproveReady,
  type Step2RequirementCardItem
} from '../state/step2ClarifyApprove';

export interface Step2RequirementCardProps {
  readonly item: Step2RequirementCardItem;
  readonly disabled?: boolean;
  readonly busy?: boolean;
  readonly onApprove: (revision: RequirementRevisionDto) => Promise<void> | void;
  readonly onAdjust: (
    revision: RequirementRevisionDto,
    input: { readonly statement: string; readonly rationale: string }
  ) => Promise<boolean> | boolean;
  readonly onReject: (
    revision: RequirementRevisionDto,
    rationale: string
  ) => Promise<boolean> | boolean;
}

const PRIORITY_BADGE_CLASSES = {
  attention: 'bg-amber-100 text-amber-900 border-amber-200',
  core: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  suggested: 'bg-slate-100 text-slate-700 border-slate-200'
} as const;

const STATUS_BADGE_CLASSES = {
  approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-800 border-rose-200',
  pending: 'bg-slate-100 text-slate-700 border-slate-200'
} as const;

export function Step2RequirementCard({
  item,
  disabled = false,
  busy = false,
  onApprove,
  onAdjust,
  onReject
}: Step2RequirementCardProps) {
  const { revision, openFindings, presentation } = item;
  const [isEditing, setIsEditing] = useState(false);
  const [draftStatement, setDraftStatement] = useState(revision.statement);
  const [adjustRationale, setAdjustRationale] = useState(
    'Updated requirement wording in Guided Clarify & Approve'
  );
  const [isConfirmingReject, setIsConfirmingReject] = useState(false);
  const [rejectRationale, setRejectRationale] = useState(
    'Removed requirement in Guided Clarify & Approve'
  );
  const [showDetails, setShowDetails] = useState(false);

  const canApprove = isRequirementApproveReady(revision);
  const canAdjust = revision.reviewState === 'PENDING' || revision.reviewState === 'ACCEPTED';
  const canReject = revision.reviewState === 'PENDING';
  const isActionDisabled = disabled || busy;

  async function handleSaveAdjust() {
    const succeeded = await onAdjust(revision, {
      statement: draftStatement.trim(),
      rationale: adjustRationale.trim()
    });
    if (succeeded) {
      setIsEditing(false);
    }
  }

  async function handleConfirmReject() {
    const succeeded = await onReject(revision, rejectRationale.trim());
    if (succeeded) {
      setIsConfirmingReject(false);
    }
  }

  return (
    <article
      data-testid={`step2-requirement-card-${revision.id}`}
      className="rounded-lg border border-slate-200 bg-white p-4 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h5 className="text-sm font-semibold text-slate-900">{presentation.title}</h5>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                PRIORITY_BADGE_CLASSES[presentation.priorityBadge.tone]
              }`}
            >
              {presentation.priorityBadge.label}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                STATUS_BADGE_CLASSES[presentation.statusBadge.tone]
              }`}
            >
              {presentation.statusBadge.label}
            </span>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">{revision.statement}</p>
        </div>
      </div>

      {openFindings.length > 0 && (
        <div className="rounded-md border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900">
          {openFindings.length} open {openFindings.length === 1 ? 'note' : 'notes'} to review:{' '}
          {openFindings[0]?.impact ?? 'Please verify this requirement wording before approving.'}
        </div>
      )}

      {!isEditing && !isConfirmingReject && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {canApprove && (
              <button
                type="button"
                disabled={isActionDisabled}
                data-testid={`step2-req-approve-${revision.id}`}
                onClick={() => void onApprove(revision)}
                className="px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                Approve
              </button>
            )}
            {canAdjust && (
              <button
                type="button"
                disabled={isActionDisabled}
                data-testid={`step2-req-adjust-${revision.id}`}
                onClick={() => {
                  setDraftStatement(revision.statement);
                  setIsEditing(true);
                }}
                className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-50"
              >
                Adjust
              </button>
            )}
            {canReject && (
              <button
                type="button"
                disabled={isActionDisabled}
                data-testid={`step2-req-reject-${revision.id}`}
                onClick={() => setIsConfirmingReject(true)}
                className="px-3 py-1.5 rounded-md border border-rose-200 bg-rose-50 text-rose-700 text-xs font-medium hover:bg-rose-100 disabled:opacity-50"
              >
                Remove / Reject
              </button>
            )}
          </div>

          <button
            type="button"
            aria-expanded={showDetails}
            data-testid={`step2-req-details-toggle-${revision.id}`}
            onClick={() => setShowDetails((prev) => !prev)}
            className="text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            {showDetails ? 'Hide details' : 'Details'}
          </button>
        </div>
      )}

      {isEditing && (
        <div
          data-testid={`step2-req-adjust-form-${revision.id}`}
          className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2.5"
        >
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Requirement statement</span>
            <textarea
              rows={3}
              disabled={isActionDisabled}
              data-testid={`step2-req-adjust-statement-${revision.id}`}
              value={draftStatement}
              onChange={(e) => setDraftStatement(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Reason for change</span>
            <input
              type="text"
              disabled={isActionDisabled}
              data-testid={`step2-req-adjust-rationale-${revision.id}`}
              value={adjustRationale}
              onChange={(e) => setAdjustRationale(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={isActionDisabled}
              onClick={() => setIsEditing(false)}
              className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                isActionDisabled ||
                draftStatement.trim().length === 0 ||
                adjustRationale.trim().length === 0
              }
              data-testid={`step2-req-adjust-save-${revision.id}`}
              onClick={() => void handleSaveAdjust()}
              className="px-3 py-1.5 rounded-md bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              Save Changes
            </button>
          </div>
        </div>
      )}

      {isConfirmingReject && (
        <div
          data-testid={`step2-req-reject-form-${revision.id}`}
          className="rounded-md border border-rose-200 bg-rose-50/70 p-3 space-y-2.5"
        >
          <label className="block">
            <span className="text-xs font-medium text-rose-900">
              Reason for removing this requirement
            </span>
            <input
              type="text"
              disabled={isActionDisabled}
              data-testid={`step2-req-reject-rationale-${revision.id}`}
              value={rejectRationale}
              onChange={(e) => setRejectRationale(e.target.value)}
              className="mt-1 w-full rounded-md border border-rose-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-rose-500 focus:outline-none"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={isActionDisabled}
              onClick={() => setIsConfirmingReject(false)}
              className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isActionDisabled || rejectRationale.trim().length === 0}
              data-testid={`step2-req-reject-confirm-${revision.id}`}
              onClick={() => void handleConfirmReject()}
              className="px-3 py-1.5 rounded-md bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 disabled:opacity-50"
            >
              Confirm Remove
            </button>
          </div>
        </div>
      )}

      {showDetails && (
        <div
          data-testid={`step2-req-details-${revision.id}`}
          className="rounded-md border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 space-y-1 font-mono"
        >
          <div>Requirement ID: {revision.requirementId}</div>
          <div>Revision ID: {revision.id}</div>
          <div>Revision Number: {revision.revision}</div>
          <div>
            State: {revision.reviewState} / {revision.resolutionState}
          </div>
          <div>Origin: {revision.origin}</div>
          {revision.supersedes && <div>Supersedes: {revision.supersedes}</div>}
          {revision.evidence.length > 0 && (
            <div>
              Evidence:{' '}
              {revision.evidence.map((ev) => `${ev.sourceRevisionId}:${ev.locator}`).join(', ')}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
