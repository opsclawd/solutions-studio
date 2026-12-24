'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { WorkflowActiveJobSummaryDto } from '@solutions-studio/contracts';
import { cancelEpicCompilation, retryEpicCompilation } from '../../epic/api/epicCompilationApi';
import { cancelBackgroundJob, resumeBackgroundJob } from '../../discovery/api/discoveryApi';
import { buildScopedWorkflowUrl } from '../routes';

export interface JobRecoveryDrawerProps {
  readonly productId: string;
  readonly initiativeId?: string;
  readonly selectedJobId?: string;
  readonly jobs: readonly WorkflowActiveJobSummaryDto[];
  readonly onSelectJobId?: (jobId: string) => void;
  readonly onRecovered?: () => void;
}

export type JobRecoveryActionKind = 'retry' | 'resume' | 'cancel';

export interface JobRecoveryDispatchDeps {
  readonly retryEpicCompilation: typeof retryEpicCompilation;
  readonly cancelEpicCompilation: typeof cancelEpicCompilation;
  readonly resumeBackgroundJob: typeof resumeBackgroundJob;
  readonly cancelBackgroundJob: typeof cancelBackgroundJob;
  readonly navigate: (href: string) => void;
  readonly onSelectJobId?: (jobId: string) => void;
  readonly onRecovered?: () => void;
}

export async function dispatchJobRecoveryAction(
  action: JobRecoveryActionKind,
  productId: string,
  initiativeId: string | undefined,
  job: WorkflowActiveJobSummaryDto,
  deps: JobRecoveryDispatchDeps
): Promise<void> {
  if (action === 'retry') {
    if (!job.initiativeId || !job.candidateId) return;
    await deps.retryEpicCompilation(productId, job.initiativeId, job.candidateId, {
      rationale: 'Founder retry from unified workflow recovery drawer'
    });
    deps.onRecovered?.();
    return;
  }

  if (action === 'resume') {
    if (job.recoveryMode === 'epic-refresh-resume' && job.initiativeId && job.candidateId) {
      const targetStage = job.status === 'waiting-for-design' ? 'design' : 'architecture';
      deps.onSelectJobId?.(job.jobId);
      deps.navigate(
        buildScopedWorkflowUrl('/epic', {
          productId,
          initiativeId: job.initiativeId,
          candidateId: job.candidateId,
          jobId: job.jobId,
          stage: targetStage
        })
      );
      return;
    }
    await deps.resumeBackgroundJob(
      productId,
      job.jobId,
      { rationale: 'Founder resume from unified workflow recovery drawer' },
      job.initiativeId ?? initiativeId
    );
    deps.onRecovered?.();
    return;
  }

  if (job.kind === 'epic-compilation' && job.initiativeId && job.candidateId) {
    await deps.cancelEpicCompilation(productId, job.initiativeId, job.candidateId, {
      reason: 'Founder cancelled from unified workflow recovery drawer'
    });
  } else {
    await deps.cancelBackgroundJob(
      productId,
      job.jobId,
      { reason: 'Founder cancelled from unified workflow recovery drawer' },
      job.initiativeId ?? initiativeId
    );
  }
  deps.onRecovered?.();
}

export function JobRecoveryDrawer({
  productId,
  initiativeId,
  selectedJobId,
  jobs,
  onSelectJobId,
  onRecovered
}: JobRecoveryDrawerProps) {
  const router = useRouter();
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (jobs.length === 0) {
    return null;
  }

  const dispatchDeps: JobRecoveryDispatchDeps = {
    retryEpicCompilation,
    cancelEpicCompilation,
    resumeBackgroundJob,
    cancelBackgroundJob,
    navigate: (href) => router.push(href),
    onSelectJobId,
    onRecovered
  };

  async function handleAction(action: JobRecoveryActionKind, job: WorkflowActiveJobSummaryDto) {
    if (action === 'resume' && job.recoveryMode === 'epic-refresh-resume') {
      await dispatchJobRecoveryAction('resume', productId, initiativeId, job, dispatchDeps);
      return;
    }
    setBusyJobId(job.jobId);
    setError(null);
    try {
      await dispatchJobRecoveryAction(action, productId, initiativeId, job, dispatchDeps);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${action} background job`);
    } finally {
      setBusyJobId(null);
    }
  }

  return (
    <section
      aria-label="Active and recoverable jobs"
      data-testid="job-recovery-drawer"
      className="mx-auto max-w-7xl px-4 sm:px-6 pt-2"
    >
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
          <span>Active &amp; Recoverable Jobs ({jobs.length})</span>
        </div>

        {error && (
          <div
            role="alert"
            className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded px-2 py-1"
          >
            {error}
          </div>
        )}

        <div className="space-y-1.5">
          {jobs.map((job) => {
            const isSelected = selectedJobId === job.jobId;
            const isBusy = busyJobId === job.jobId;
            const newRunHref = buildScopedWorkflowUrl(
              job.kind === 'epic-compilation' ? '/epic' : '/discovery',
              {
                productId,
                initiativeId: job.initiativeId ?? initiativeId,
                candidateId: job.candidateId,
                sessionId: job.sessionId
              }
            );

            return (
              <div
                key={job.jobId}
                data-testid={`recovery-job-${job.jobId}`}
                className={`flex flex-wrap items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs bg-white ${
                  isSelected ? 'border-indigo-400 ring-1 ring-indigo-300' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectJobId?.(job.jobId)}
                    className="font-mono text-[11px] font-semibold text-indigo-700 hover:underline"
                  >
                    {job.jobId}
                  </button>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                    {job.kind}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded font-medium ${
                      job.status === 'failed'
                        ? 'bg-rose-100 text-rose-800'
                        : job.status === 'cancelled'
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {job.status}
                  </span>
                  <span className="text-slate-500">
                    {job.progress.completedStages}/{job.progress.totalStages} stages
                    {job.progress.currentStage ? ` (${job.progress.currentStage})` : ''}
                  </span>
                  {job.failure?.message && (
                    <span className="text-rose-700 truncate max-w-md" title={job.failure.message}>
                      {job.failure.message}
                    </span>
                  )}
                  {job.waitingReason && (
                    <span className="text-amber-800 truncate max-w-md" title={job.waitingReason}>
                      {job.waitingReason}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {job.canRetry && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAction('retry', job)}
                      className="px-2 py-1 rounded bg-indigo-600 text-white font-medium hover:bg-indigo-700 disabled:opacity-50"
                    >
                      Retry
                    </button>
                  )}
                  {job.canResume && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAction('resume', job)}
                      className="px-2 py-1 rounded bg-emerald-600 text-white font-medium hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {job.recoveryMode === 'epic-refresh-resume'
                        ? 'Supply Input & Resume'
                        : 'Resume'}
                    </button>
                  )}
                  {job.recoveryMode === 'start-new-run' && (
                    <Link
                      href={newRunHref}
                      className="px-2 py-1 rounded bg-slate-800 text-white font-medium hover:bg-slate-900"
                    >
                      Start New Run
                    </Link>
                  )}
                  {job.canCancel && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAction('cancel', job)}
                      className="px-2 py-1 rounded border border-rose-300 text-rose-700 font-medium hover:bg-rose-50 disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
