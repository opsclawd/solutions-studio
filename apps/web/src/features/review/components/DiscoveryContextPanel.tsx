'use client';

import React, { useState } from 'react';
import type {
  BackgroundJobAttemptDto,
  BackgroundJobDto,
  DiscoveryReadinessReportDto,
  DiscoverySessionDto
} from '@solutions-studio/contracts';
import { JobProgressPanel } from '../../discovery/components/JobProgressPanel';

export interface ConfirmedObservationFormInput {
  observationId: string;
  designArtifactId: string;
  designRevisionId: string;
  screenId: string;
  observedElement: string;
  behavioralNote?: string;
}

export interface DiscoveryContextPanelProps {
  sessions: readonly DiscoverySessionDto[];
  activeSession: DiscoverySessionDto | null;
  latestJob: BackgroundJobDto | null;
  jobAttempts: readonly BackgroundJobAttemptDto[];
  readiness: DiscoveryReadinessReportDto | null;
  busy?: boolean;
  error?: string | null;
  onSelectSession: (sessionId: string) => void;
  onStartDiscovery: (input: {
    title: string;
    featureIntent: string;
    pauseForDecisions: boolean;
    requireDesignArtifacts: boolean;
    contextManifestId?: string;
    initiativeDesignPackageRevisionId?: string;
    confirmedDesignObservations?: readonly ConfirmedObservationFormInput[];
    idempotencyKey: string;
  }) => Promise<boolean | void>;
  onReopenScope: (input: {
    featureIntent?: string;
    rationale: string;
    pauseForDecisions: boolean;
    contextManifestId?: string;
    initiativeDesignPackageRevisionId?: string;
    confirmedDesignObservations?: readonly ConfirmedObservationFormInput[];
    idempotencyKey: string;
  }) => Promise<boolean | void>;
  onCancelJob: (jobId: string, reason?: string) => Promise<void>;
  onResumeJob: (jobId: string, rationale: string) => Promise<void>;
  onRefresh: () => void;
}

function generateIdempotencyKey(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function DiscoveryContextPanel({
  sessions,
  activeSession,
  latestJob,
  jobAttempts,
  readiness,
  busy = false,
  error = null,
  onSelectSession,
  onStartDiscovery,
  onReopenScope,
  onCancelJob,
  onResumeJob,
  onRefresh
}: DiscoveryContextPanelProps) {
  const [showNewSessionForm, setShowNewSessionForm] = useState(sessions.length === 0);
  const [showReopenForm, setShowReopenForm] = useState(false);

  const [title, setTitle] = useState('');
  const [featureIntent, setFeatureIntent] = useState('');
  const [pauseForDecisions, setPauseForDecisions] = useState(true);
  const [requireDesignArtifacts, setRequireDesignArtifacts] = useState(false);
  const [startContextManifestId, setStartContextManifestId] = useState('');
  const [startDesignArtifactId, setStartDesignArtifactId] = useState('');
  const [startDesignRevisionId, setStartDesignRevisionId] = useState('');
  const [startScreenId, setStartScreenId] = useState('');
  const [startObservationNote, setStartObservationNote] = useState('');
  const [startKey, setStartKey] = useState(() => generateIdempotencyKey('start'));

  const [reopenIntent, setReopenIntent] = useState('');
  const [reopenRationale, setReopenRationale] = useState('');
  const [reopenPause, setReopenPause] = useState(true);
  const [reopenContextManifestId, setReopenContextManifestId] = useState('');
  const [reopenDesignArtifactId, setReopenDesignArtifactId] = useState('');
  const [reopenDesignRevisionId, setReopenDesignRevisionId] = useState('');
  const [reopenScreenId, setReopenScreenId] = useState('');
  const [reopenObservationNote, setReopenObservationNote] = useState('');
  const [reopenKey, setReopenKey] = useState(() => generateIdempotencyKey('reopen'));

  const buildObservationList = (
    designArtifactId: string,
    designRevisionId: string,
    screenId: string,
    note: string
  ): ConfirmedObservationFormInput[] | undefined => {
    const trimmedNote = note.trim();
    const trimmedArtifact = designArtifactId.trim();
    const trimmedRev = designRevisionId.trim();
    const trimmedScreen = screenId.trim();
    if (!trimmedNote || !trimmedArtifact || !trimmedRev || !trimmedScreen) return undefined;
    return [
      {
        observationId: `obs-${Date.now()}`,
        designArtifactId: trimmedArtifact,
        designRevisionId: trimmedRev,
        screenId: trimmedScreen,
        observedElement: 'founder-confirmed-intent',
        behavioralNote: trimmedNote
      }
    ];
  };

  const handleStartSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !featureIntent.trim() || busy) return;
    const confirmedDesignObservations = buildObservationList(
      startDesignArtifactId,
      startDesignRevisionId,
      startScreenId,
      startObservationNote
    );
    const succeeded = await onStartDiscovery({
      title: title.trim(),
      featureIntent: featureIntent.trim(),
      pauseForDecisions,
      requireDesignArtifacts,
      ...(startContextManifestId.trim()
        ? { contextManifestId: startContextManifestId.trim() }
        : {}),
      ...(startDesignRevisionId.trim()
        ? { initiativeDesignPackageRevisionId: startDesignRevisionId.trim() }
        : {}),
      ...(confirmedDesignObservations ? { confirmedDesignObservations } : {}),
      idempotencyKey: startKey
    });
    if (succeeded !== false) {
      setTitle('');
      setFeatureIntent('');
      setStartContextManifestId('');
      setStartDesignArtifactId('');
      setStartDesignRevisionId('');
      setStartScreenId('');
      setStartObservationNote('');
      setShowNewSessionForm(false);
      setStartKey(generateIdempotencyKey('start'));
    }
  };

  const handleReopenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopenRationale.trim() || busy) return;
    const confirmedDesignObservations = buildObservationList(
      reopenDesignArtifactId,
      reopenDesignRevisionId,
      reopenScreenId,
      reopenObservationNote
    );
    const succeeded = await onReopenScope({
      ...(reopenIntent.trim() ? { featureIntent: reopenIntent.trim() } : {}),
      rationale: reopenRationale.trim(),
      pauseForDecisions: reopenPause,
      ...(reopenContextManifestId.trim()
        ? { contextManifestId: reopenContextManifestId.trim() }
        : {}),
      ...(reopenDesignRevisionId.trim()
        ? { initiativeDesignPackageRevisionId: reopenDesignRevisionId.trim() }
        : {}),
      ...(confirmedDesignObservations ? { confirmedDesignObservations } : {}),
      idempotencyKey: reopenKey
    });
    if (succeeded !== false) {
      setReopenIntent('');
      setReopenRationale('');
      setReopenContextManifestId('');
      setReopenDesignArtifactId('');
      setReopenDesignRevisionId('');
      setReopenScreenId('');
      setReopenObservationNote('');
      setShowReopenForm(false);
      setReopenKey(generateIdempotencyKey('reopen'));
    }
  };

  return (
    <div data-testid="discovery-context-panel" className="space-y-6">
      {/* Session Selector & Actions */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Discovery Session & Progress</h2>
            <p className="text-xs text-gray-500">
              Submit feature intent, track durable background compilation, or reopen scope without
              losing baseline history.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {sessions.length > 0 && (
              <select
                data-testid="discovery-session-selector"
                value={activeSession?.id ?? ''}
                onChange={(e) => onSelectSession(e.target.value)}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium bg-white"
              >
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({s.status})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              data-testid="toggle-new-discovery-button"
              onClick={() => {
                setShowNewSessionForm((prev) => !prev);
                setShowReopenForm(false);
              }}
              className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700"
            >
              {showNewSessionForm ? 'Cancel' : 'New Discovery'}
            </button>
            {activeSession && (
              <button
                type="button"
                data-testid="toggle-reopen-scope-button"
                onClick={() => {
                  setShowReopenForm((prev) => !prev);
                  setShowNewSessionForm(false);
                }}
                className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-semibold hover:bg-amber-700"
              >
                {showReopenForm ? 'Cancel Reopen' : 'Reopen Scope'}
              </button>
            )}
            <button
              type="button"
              onClick={onRefresh}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div
            data-testid="discovery-context-error"
            className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800"
          >
            {error}
          </div>
        )}

        {activeSession && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-gray-100 text-xs">
            <div>
              <span className="text-gray-500">Session:</span>{' '}
              <code className="font-mono text-gray-800">{activeSession.id}</code>
            </div>
            <div>
              <span className="text-gray-500">Status:</span>{' '}
              <span data-testid="active-session-status" className="font-semibold text-gray-900">
                {activeSession.status}
              </span>
            </div>
            <div>
              <span className="text-gray-500">Intent Digest:</span>{' '}
              <code className="font-mono text-gray-800">
                {activeSession.featureIntentDigest.slice(0, 16)}...
              </code>
            </div>
          </div>
        )}
      </div>

      {/* Start Discovery Form */}
      {showNewSessionForm && (
        <form
          data-testid="start-discovery-form"
          onSubmit={handleStartSubmit}
          className="bg-white border border-blue-200 rounded-xl p-5 space-y-4 shadow-xs"
        >
          <h3 className="text-sm font-bold text-gray-900">Start New Discovery Session</h3>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Title</label>
            <input
              type="text"
              data-testid="discovery-title-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="e.g., Founder Checkout & Approval Flow"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Feature Intent</label>
            <textarea
              data-testid="discovery-intent-input"
              value={featureIntent}
              onChange={(e) => setFeatureIntent(e.target.value)}
              rows={4}
              required
              placeholder="Describe the feature intent, constraints, and expected outcomes..."
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Context Manifest ID (optional)
              </label>
              <input
                type="text"
                data-testid="discovery-context-manifest-input"
                value={startContextManifestId}
                onChange={(e) => setStartContextManifestId(e.target.value)}
                placeholder="e.g., cm-..."
                className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Design Package Revision ID (optional)
              </label>
              <input
                type="text"
                data-testid="discovery-design-revision-input"
                value={startDesignRevisionId}
                onChange={(e) => setStartDesignRevisionId(e.target.value)}
                placeholder="e.g., drev-..."
                className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Design Artifact ID (optional, for observation)
              </label>
              <input
                type="text"
                data-testid="discovery-design-artifact-input"
                value={startDesignArtifactId}
                onChange={(e) => setStartDesignArtifactId(e.target.value)}
                placeholder="e.g., dart-..."
                className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Design Screen ID (optional, for observation)
              </label>
              <input
                type="text"
                data-testid="discovery-design-screen-input"
                value={startScreenId}
                onChange={(e) => setStartScreenId(e.target.value)}
                placeholder="e.g., scr-checkout"
                className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Confirmed Design Observation Note (optional)
            </label>
            <input
              type="text"
              data-testid="discovery-confirmed-observation-input"
              value={startObservationNote}
              onChange={(e) => setStartObservationNote(e.target.value)}
              placeholder="Founder-confirmed note (requires Artifact ID, Revision ID, and Screen ID)"
              className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-gray-700">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                data-testid="discovery-pause-for-decisions"
                checked={pauseForDecisions}
                onChange={(e) => setPauseForDecisions(e.target.checked)}
              />
              Pause for material founder decisions
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                data-testid="discovery-require-design"
                checked={requireDesignArtifacts}
                onChange={(e) => setRequireDesignArtifacts(e.target.checked)}
              />
              Require design artifacts (design-first)
            </label>
          </div>
          <button
            type="submit"
            data-testid="start-discovery-submit"
            disabled={busy || !title.trim() || !featureIntent.trim()}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? 'Starting Discovery...' : 'Submit Feature Intent'}
          </button>
        </form>
      )}

      {/* Reopen Scope Form */}
      {showReopenForm && activeSession && (
        <form
          data-testid="reopen-scope-form"
          onSubmit={handleReopenSubmit}
          className="bg-amber-50/60 border border-amber-200 rounded-xl p-5 space-y-4 shadow-xs"
        >
          <div>
            <h3 className="text-sm font-bold text-amber-900">
              Reopen Discovery Scope (Preserves Baseline History)
            </h3>
            <p className="text-xs text-amber-800 mt-0.5">
              Prior baselines and decisions remain immutable. A new compilation job will attach to
              this session.
            </p>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Updated Feature Intent (optional)
            </label>
            <textarea
              data-testid="reopen-intent-input"
              value={reopenIntent}
              onChange={(e) => setReopenIntent(e.target.value)}
              rows={3}
              placeholder="Leave blank to re-compile existing intent, or enter updated feature intent..."
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Reopen Rationale
            </label>
            <input
              type="text"
              data-testid="reopen-rationale-input"
              value={reopenRationale}
              onChange={(e) => setReopenRationale(e.target.value)}
              required
              placeholder="Why is scope being reopened?"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs bg-white"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Context Manifest ID (optional)
              </label>
              <input
                type="text"
                data-testid="reopen-context-manifest-input"
                value={reopenContextManifestId}
                onChange={(e) => setReopenContextManifestId(e.target.value)}
                placeholder="e.g., cm-..."
                className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Design Package Revision ID (optional)
              </label>
              <input
                type="text"
                data-testid="reopen-design-revision-input"
                value={reopenDesignRevisionId}
                onChange={(e) => setReopenDesignRevisionId(e.target.value)}
                placeholder="e.g., drev-..."
                className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs bg-white"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Design Artifact ID (optional, for observation)
              </label>
              <input
                type="text"
                data-testid="reopen-design-artifact-input"
                value={reopenDesignArtifactId}
                onChange={(e) => setReopenDesignArtifactId(e.target.value)}
                placeholder="e.g., dart-..."
                className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Design Screen ID (optional, for observation)
              </label>
              <input
                type="text"
                data-testid="reopen-design-screen-input"
                value={reopenScreenId}
                onChange={(e) => setReopenScreenId(e.target.value)}
                placeholder="e.g., scr-checkout"
                className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs bg-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Confirmed Design Observation Note (optional)
            </label>
            <input
              type="text"
              data-testid="reopen-confirmed-observation-input"
              value={reopenObservationNote}
              onChange={(e) => setReopenObservationNote(e.target.value)}
              placeholder="Founder-confirmed note (requires Artifact ID, Revision ID, and Screen ID)"
              className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs bg-white"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={reopenPause}
              onChange={(e) => setReopenPause(e.target.checked)}
            />
            Pause for material founder decisions
          </label>
          <button
            type="submit"
            data-testid="reopen-scope-submit"
            disabled={busy || !reopenRationale.trim()}
            className="px-4 py-2 bg-amber-600 text-white rounded-lg text-xs font-bold hover:bg-amber-700 disabled:opacity-50"
          >
            {busy ? 'Reopening Scope...' : 'Reopen Scope & Compile'}
          </button>
        </form>
      )}

      {/* Job Progress Panel */}
      {latestJob && (
        <JobProgressPanel
          job={latestJob}
          attempts={jobAttempts}
          busyAction={busy}
          onCancel={onCancelJob}
          onResume={onResumeJob}
        />
      )}

      {/* Design Sources & Visual Intent + Exact Input & Approval References */}
      {readiness && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div
            data-testid="discovery-design-sources-card"
            className="bg-white border border-gray-200 rounded-xl p-5 text-xs space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900">
                Design Sources &amp; Visual Intent
              </h3>
              <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-medium">
                {readiness.designSummary.designMode === 'design-first'
                  ? 'Design-First Path'
                  : 'No-Design Path'}
              </span>
            </div>
            {readiness.designSummary.designMode === 'no-design' ? (
              <p className="text-gray-600">
                Ordinary no-design discovery path is active. No external design artifacts or visual
                intent are required.
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-gray-600">
                  Confirmed Observations: {readiness.designSummary.confirmedObservationsCount} ·
                  Unresolved Design Findings:{' '}
                  {readiness.designSummary.unresolvedDesignFindingIds.length}
                </p>
                {readiness.designSummary.selectedDesignSources.length > 0 ? (
                  <ul className="space-y-1.5">
                    {readiness.designSummary.selectedDesignSources.map((src) => (
                      <li
                        key={src.designRevisionId}
                        className="p-2 bg-gray-50 border border-gray-200 rounded flex items-center justify-between gap-2"
                      >
                        <span className="font-medium text-gray-900">
                          {src.title} (r{src.revisionNumber})
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-mono text-[11px]">
                          {src.visualIntentStatus}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-gray-500">No design sources pinned yet.</p>
                )}
              </div>
            )}
          </div>

          <div
            data-testid="discovery-input-approval-refs-card"
            className="bg-white border border-gray-200 rounded-xl p-5 text-xs space-y-2"
          >
            <h3 className="text-sm font-bold text-gray-900">
              Exact Input &amp; Approval References
            </h3>
            <p className="text-gray-600">
              Readiness Digest:{' '}
              <code className="font-mono text-gray-800">
                {readiness.readinessInputDigest.slice(0, 16)}...
              </code>
            </p>
            <p className="text-gray-600">
              Intent Digest:{' '}
              <code className="font-mono text-gray-800">
                {readiness.inputReferences.featureIntentDigest.slice(0, 16)}...
              </code>
              {readiness.inputReferences.contextManifestId && (
                <>
                  {' '}
                  · Manifest:{' '}
                  <code className="font-mono text-gray-800">
                    {readiness.inputReferences.contextManifestId}
                  </code>
                </>
              )}
            </p>
            <p className="text-gray-600">
              Referenced Source Revisions:{' '}
              {readiness.inputReferences.referencedSourceRevisionIds.length} · Accepted
              Requirements: {readiness.approvalReferences.acceptedRequirementRevisionCount} · Active
              Founder Decisions: {readiness.approvalReferences.activeFounderDecisions.length}
            </p>
            {readiness.approvalReferences.latestFrozenBaseline && (
              <p className="text-gray-600">
                Latest Frozen Baseline:{' '}
                <code className="font-mono text-gray-800">
                  {readiness.approvalReferences.latestFrozenBaseline.baselineId}
                </code>{' '}
                (by {readiness.approvalReferences.latestFrozenBaseline.createdBy})
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
