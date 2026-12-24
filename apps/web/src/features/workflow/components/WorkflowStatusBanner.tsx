'use client';

import React from 'react';
import Link from 'next/link';
import type {
  FounderWorkflowStageDto,
  FounderWorkflowStatusResponseDto,
  TargetEvidenceClassificationDto
} from '@solutions-studio/contracts';

const STAGE_LABELS: readonly { readonly key: FounderWorkflowStageDto; readonly label: string }[] = [
  { key: 'product-setup', label: '1. Setup & Policy' },
  { key: 'knowledge', label: '2. Knowledge' },
  { key: 'discovery', label: '3. Discovery' },
  { key: 'roadmap', label: '4. Roadmap / Direct' },
  { key: 'epic-compilation', label: '5. Epic Compile' },
  { key: 'review-approval', label: '6. Review & Approve' },
  { key: 'delivery', label: '7. Delivery' }
];

function formatTargetBadge(classification: TargetEvidenceClassificationDto): {
  readonly label: string;
  readonly className: string;
} {
  switch (classification) {
    case 'greenfield-seeded':
      return {
        label: 'Greenfield Seeded & Verified',
        className: 'bg-emerald-50 text-emerald-800 border-emerald-200'
      };
    case 'greenfield-planning-only':
      return {
        label: 'Greenfield Planning-Only',
        className: 'bg-amber-50 text-amber-800 border-amber-200'
      };
    case 'brownfield-grounded':
      return {
        label: 'Brownfield Grounded',
        className: 'bg-indigo-50 text-indigo-800 border-indigo-200'
      };
    case 'unknown-target':
      return {
        label: 'Unknown Target — Snapshot Unavailable',
        className: 'bg-rose-50 text-rose-800 border-rose-200'
      };
  }
}

export interface WorkflowStatusBannerProps {
  readonly status?: FounderWorkflowStatusResponseDto;
  readonly loading?: boolean;
  readonly scopeError?: string;
  readonly onClearScope?: () => void;
}

export function WorkflowStatusBanner({
  status,
  loading,
  scopeError,
  onClearScope
}: WorkflowStatusBannerProps) {
  if (scopeError) {
    return (
      <section
        role="alert"
        data-testid="workflow-scope-error"
        className="mx-auto max-w-7xl px-4 sm:px-6 pt-4"
      >
        <div className="rounded-lg border border-rose-300 bg-rose-50 p-4 text-rose-900 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Scope Blocked (Fail-Closed)</p>
            <p className="text-xs mt-1">{scopeError}</p>
          </div>
          <Link
            href="/"
            onClick={onClearScope}
            className="px-3 py-1.5 rounded bg-rose-700 text-white text-xs font-medium hover:bg-rose-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
          >
            Return to Product Overview
          </Link>
        </div>
      </section>
    );
  }

  if (loading && !status) {
    return (
      <section
        aria-live="polite"
        data-testid="workflow-status-loading"
        className="mx-auto max-w-7xl px-4 sm:px-6 pt-3"
      >
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs text-slate-500">
          Loading founder workflow status…
        </div>
      </section>
    );
  }

  if (!status) {
    return null;
  }

  const targetBadge = formatTargetBadge(status.targetEvidence.classification);
  const completedSet = new Set(status.completedStages);

  return (
    <section
      aria-label="Founder workflow status"
      aria-live="polite"
      data-testid="workflow-status-banner"
      className="mx-auto max-w-7xl px-4 sm:px-6 pt-3"
    >
      <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Workflow stages">
            {STAGE_LABELS.map((stage) => {
              const isCurrent = status.currentStage === stage.key;
              const isDone = completedSet.has(stage.key);
              return (
                <span
                  key={stage.key}
                  data-testid={`workflow-stage-${stage.key}`}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                    isCurrent
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : isDone
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  {stage.label}
                </span>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span
              data-testid="workflow-policy-badge"
              className={`px-2 py-0.5 rounded border font-medium ${
                status.policy.status === 'approved'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              Policy: {status.policy.status}
              {status.policy.profileId ? ` (${status.policy.profileId})` : ''}
            </span>
            <span
              data-testid="workflow-target-badge"
              className={`px-2 py-0.5 rounded border font-medium ${targetBadge.className}`}
            >
              {targetBadge.label}
            </span>
            {status.design.designBranchMode && (
              <span
                data-testid="workflow-design-badge"
                className="px-2 py-0.5 rounded border bg-slate-50 text-slate-700 border-slate-200 font-medium"
              >
                Design: {status.design.designBranchMode}
              </span>
            )}
          </div>
        </div>

        {(status.staleSignals.length > 0 || status.blockers.length > 0) && (
          <div className="space-y-1.5" data-testid="workflow-blockers-and-stale">
            {status.staleSignals.map((sig) => (
              <div
                key={sig.code}
                className="flex flex-wrap items-center justify-between gap-2 rounded bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-xs text-amber-900"
              >
                <span>
                  <strong>Stale ({sig.code}):</strong> {sig.message}
                </span>
                {sig.remediationHref && (
                  <Link
                    href={sig.remediationHref}
                    className="font-semibold underline hover:text-amber-700"
                  >
                    Remediate
                  </Link>
                )}
              </div>
            ))}
            {status.blockers.map((blk) => (
              <div
                key={blk.code}
                className={`flex flex-wrap items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs ${
                  blk.severity === 'blocking'
                    ? 'bg-rose-50 border-rose-200 text-rose-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <span>
                  <strong>{blk.severity === 'blocking' ? 'Blocked' : 'Attention'}:</strong>{' '}
                  {blk.message}
                </span>
                {blk.actionHref && blk.actionLabel && (
                  <Link href={blk.actionHref} className="font-semibold underline hover:opacity-80">
                    {blk.actionLabel}
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}

        {status.nextActions.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-2 pt-1"
            data-testid="workflow-next-actions"
          >
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Next:
            </span>
            {status.nextActions.slice(0, 3).map((action) => (
              <Link
                key={action.id}
                href={action.href}
                title={action.reason}
                className={`px-2.5 py-1 rounded text-xs font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                  action.priority === 'primary'
                    ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                    : 'bg-slate-100 text-slate-800 hover:bg-slate-200 border border-slate-300'
                }`}
              >
                {action.label}
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
