'use client';

import React, { useEffect, useState } from 'react';
import type { BackgroundJobAttemptDto, BackgroundJobDto } from '@solutions-studio/contracts';

export interface JobProgressPanelProps {
  readonly job: BackgroundJobDto;
  readonly attempts: readonly BackgroundJobAttemptDto[];
  readonly busyAction?: boolean;
  readonly onCancel?: (jobId: string, reason?: string) => Promise<void>;
  readonly onResume?: (jobId: string, rationale: string) => Promise<void>;
}

export function formatElapsedDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}

const STATUS_BADGE_CLASS: Record<BackgroundJobDto['status'], string> = {
  queued: 'bg-slate-100 text-slate-700 border-slate-300',
  running: 'bg-blue-100 text-blue-800 border-blue-300',
  'waiting-for-decision': 'bg-amber-100 text-amber-800 border-amber-300',
  'waiting-for-design': 'bg-amber-100 text-amber-800 border-amber-300',
  'waiting-for-bootstrap-evidence': 'bg-amber-100 text-amber-800 border-amber-300',
  succeeded: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  failed: 'bg-rose-100 text-rose-800 border-rose-300',
  cancelled: 'bg-gray-200 text-gray-700 border-gray-300'
};

export function JobProgressPanel({
  job,
  attempts,
  busyAction = false,
  onCancel,
  onResume
}: JobProgressPanelProps) {
  const [resumeRationale, setResumeRationale] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const isActive = job.status === 'queued' || job.status === 'running';

  useEffect(() => {
    if (!isActive) return;
    setNowMs(Date.now());
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [isActive]);

  const startIso = job.startedAt ?? job.createdAt;
  const startMs = Date.parse(startIso);
  const endMs = !isActive && job.completedAt ? Date.parse(job.completedAt) : nowMs;
  const elapsedLabel =
    Number.isFinite(startMs) && Number.isFinite(endMs)
      ? formatElapsedDuration(Math.max(0, endMs - startMs))
      : undefined;

  const updatedMs = Date.parse(job.updatedAt);
  const heartbeatAgeLabel =
    isActive && Number.isFinite(updatedMs)
      ? formatElapsedDuration(Math.max(0, nowMs - updatedMs))
      : undefined;

  const canCancel =
    job.status === 'queued' || job.status === 'running' || job.status === 'waiting-for-decision';
  const canResume = job.status === 'waiting-for-decision' || job.status === 'failed';

  return (
    <div
      data-testid="job-progress-panel"
      className="bg-white border border-gray-200 rounded-xl p-5 space-y-4 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-gray-500" data-testid="job-id">
              {job.id}
            </span>
            <span
              data-testid="job-status-badge"
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-semibold rounded border ${STATUS_BADGE_CLASS[job.status]}`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="inline-block w-2 h-2 rounded-full bg-blue-600 animate-pulse"
                />
              )}
              {job.status}
            </span>
            {elapsedLabel && (
              <span
                data-testid="job-elapsed-timer"
                className="text-xs font-mono text-gray-600 bg-gray-100 px-2 py-0.5 rounded"
              >
                {isActive ? `Elapsed: ${elapsedLabel}` : `Duration: ${elapsedLabel}`}
              </span>
            )}
          </div>
          <p className="text-sm font-semibold text-gray-900 mt-1">
            {job.progress.currentStageLabel}
          </p>
          <p className="text-xs text-gray-600">{job.progress.message}</p>
        </div>

        <div className="text-right text-xs text-gray-500 space-y-0.5">
          <div>
            Attempts: <strong className="text-gray-800">{job.attemptCount}</strong> /{' '}
            {job.maxAttempts}
          </div>
          {job.currentAttemptId && (
            <div className="font-mono text-[11px]">Attempt: {job.currentAttemptId}</div>
          )}
          {heartbeatAgeLabel !== undefined && (
            <div data-testid="job-heartbeat-age" className="text-[11px] text-blue-700">
              Heartbeat: {heartbeatAgeLabel} ago
            </div>
          )}
        </div>
      </div>

      <div>
        <div className="flex justify-between text-xs text-gray-600 mb-1">
          <span>
            Stage {job.progress.completedStages} of {job.progress.totalStages}
          </span>
          <span data-testid="job-progress-percent">{job.progress.percent}%</span>
        </div>
        <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-indigo-600 transition-all duration-300"
            style={{ width: `${job.progress.percent}%` }}
          />
        </div>
      </div>

      {job.status === 'waiting-for-decision' && (
        <div
          data-testid="job-waiting-banner"
          className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900"
        >
          <strong>Waiting for Founder Decision:</strong>{' '}
          {job.waitingReason ?? 'Human founder confirmation required to continue.'}
        </div>
      )}

      {job.failure && (
        <div
          data-testid="job-failure-banner"
          className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-900 space-y-1"
        >
          <div>
            <strong>
              Failure ({job.failure.category} · {job.failure.code}):
            </strong>{' '}
            {job.failure.message}
          </div>
          {job.failure.retryable && job.nextEligibleAt && (
            <div className="text-rose-700">
              Retry scheduled after {new Date(job.nextEligibleAt).toLocaleTimeString()}
            </div>
          )}
        </div>
      )}

      {job.checkpoints.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-gray-700 uppercase tracking-wide mb-2">
            Committed Checkpoints ({job.checkpoints.length})
          </h4>
          <ul className="space-y-1.5" data-testid="job-checkpoints-list">
            {job.checkpoints.map((cp) => (
              <li
                key={cp.stageKey}
                className="flex items-start justify-between gap-3 text-xs bg-gray-50 border border-gray-100 rounded-lg px-3 py-2"
              >
                <div>
                  <span className="font-mono font-semibold text-gray-800">{cp.stageKey}</span>
                  <span className="ml-2 text-emerald-700 font-medium">({cp.status})</span>
                  <p className="text-gray-600 mt-0.5">{cp.summary}</p>
                </div>
                <span className="font-mono text-[11px] text-gray-400 shrink-0">
                  {cp.outputDigest.slice(0, 10)}…
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {job.resultRefs.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-gray-700 uppercase tracking-wide mb-2">
            Canonical Result References ({job.resultRefs.length})
          </h4>
          <div className="flex flex-wrap gap-2" data-testid="job-result-refs">
            {job.resultRefs.map((ref) => (
              <span
                key={`${ref.kind}:${ref.id}`}
                className="px-2.5 py-1 bg-indigo-50 text-indigo-800 border border-indigo-200 rounded text-xs font-mono"
              >
                {ref.kind}: {ref.id}
              </span>
            ))}
          </div>
        </div>
      )}

      {attempts.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-gray-700 uppercase tracking-wide mb-1.5">
            Attempt History ({attempts.length})
          </h4>
          <div className="space-y-1">
            {attempts.map((att) => (
              <div
                key={att.attemptId}
                className="text-xs text-gray-600 flex items-center justify-between bg-gray-50 px-2.5 py-1.5 rounded"
              >
                <span>
                  #{att.attemptNumber} · <span className="font-mono">{att.workerId}</span>
                </span>
                <span className="font-semibold text-gray-800">{att.outcome}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {(canCancel || canResume) && (
        <div className="pt-3 border-t border-gray-100 flex flex-wrap gap-3 items-end">
          {canResume && onResume && (
            <form
              className="flex-1 min-w-[260px] flex items-end gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!resumeRationale.trim()) return;
                await onResume(job.id, resumeRationale.trim());
                setResumeRationale('');
              }}
            >
              <div className="flex-1">
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Resume Rationale (Founder Authority)
                </label>
                <input
                  type="text"
                  value={resumeRationale}
                  onChange={(e) => setResumeRationale(e.target.value)}
                  placeholder="Enter decision rationale to resume..."
                  data-testid="job-resume-rationale"
                  className="w-full px-3 py-1.5 text-xs border border-gray-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={busyAction || !resumeRationale.trim()}
                data-testid="job-resume-button"
                className="px-3 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                Resume Job
              </button>
            </form>
          )}

          {canCancel && onCancel && (
            <div className="flex items-end gap-2">
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Optional cancel reason"
                data-testid="job-cancel-reason"
                className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg"
              />
              <button
                type="button"
                disabled={busyAction}
                data-testid="job-cancel-button"
                onClick={() => onCancel(job.id, cancelReason.trim() || undefined)}
                className="px-3 py-1.5 bg-rose-600 text-white text-xs font-semibold rounded-lg hover:bg-rose-700 disabled:opacity-50"
              >
                Cancel Job
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
