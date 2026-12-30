'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type {
  BackgroundJobAttemptDto,
  BackgroundJobDto,
  CandidateFindingDto,
  ClarificationProposalDto,
  ContextManifestSummaryDto,
  DecisionQueueReadinessSummaryDto,
  DiscoveryReadinessReportDto,
  DiscoveryReconciliationRunDto,
  DiscoverySessionDto,
  DiscoveryStalenessReportDto,
  FounderDecisionRecordDto,
  NonDecisionRemediationPathDto,
  RequirementRevisionDto,
  RequirementsBaselineDto
} from '@solutions-studio/contracts';
import { FounderWorkflowShell } from '../../workflow/components/FounderWorkflowShell';
import { listContextManifests } from '../../knowledge/api/contextManifestsApi';
import {
  analyzeDiscoverySession,
  cancelBackgroundJob,
  compileDiscoverySession,
  freezeSuccessorBaseline,
  generateDiscoveryProposals,
  getDiscoveryReadiness,
  getDiscoverySession,
  listDiscoverySessions,
  resumeBackgroundJob,
  startDiscoverySession
} from '../api/discoveryApi';
import { FounderDecisionQueue } from './FounderDecisionQueue';
import { JobProgressPanel } from './JobProgressPanel';

export interface DiscoveryWorkspaceProps {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly initialSessionId?: string;
  readonly initialJobId?: string;
}

const SESSION_BADGE_CLASS: Record<DiscoverySessionDto['status'], string> = {
  active: 'bg-blue-100 text-blue-800',
  'waiting-for-decision': 'bg-amber-100 text-amber-800',
  completed: 'bg-emerald-100 text-emerald-800',
  failed: 'bg-rose-100 text-rose-800',
  cancelled: 'bg-gray-200 text-gray-700',
  archived: 'bg-gray-200 text-gray-600'
};

export function DiscoveryWorkspace({
  productId,
  initiativeId,
  initialSessionId,
  initialJobId
}: DiscoveryWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [sessions, setSessions] = useState<readonly DiscoverySessionDto[]>([]);
  const [manifests, setManifests] = useState<readonly ContextManifestSummaryDto[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | undefined>(
    initialSessionId ?? searchParams.get('sessionId') ?? undefined
  );
  const [selectedSession, setSelectedSession] = useState<DiscoverySessionDto | undefined>(
    undefined
  );
  const [latestJob, setLatestJob] = useState<BackgroundJobDto | undefined>(undefined);
  const [attempts, setAttempts] = useState<readonly BackgroundJobAttemptDto[]>([]);
  const [compiledRequirements, setCompiledRequirements] = useState<
    readonly RequirementRevisionDto[]
  >([]);
  const [compiledFindings, setCompiledFindings] = useState<readonly CandidateFindingDto[]>([]);
  const [supersededFindings, setSupersededFindings] = useState<readonly CandidateFindingDto[]>([]);
  const [clarificationProposals, setClarificationProposals] = useState<
    readonly ClarificationProposalDto[]
  >([]);
  const [historicalProposals, setHistoricalProposals] = useState<
    readonly ClarificationProposalDto[]
  >([]);
  const [remediationPaths, setRemediationPaths] = useState<
    readonly NonDecisionRemediationPathDto[]
  >([]);
  const [decisionReadiness, setDecisionReadiness] = useState<
    DecisionQueueReadinessSummaryDto | undefined
  >(undefined);
  const [founderDecisions, setFounderDecisions] = useState<readonly FounderDecisionRecordDto[]>([]);
  const [reconciliationRuns, setReconciliationRuns] = useState<
    readonly DiscoveryReconciliationRunDto[]
  >([]);
  const [staleArtifacts, setStaleArtifacts] = useState<DiscoveryStalenessReportDto | undefined>(
    undefined
  );
  const [readinessReport, setReadinessReport] = useState<DiscoveryReadinessReportDto | undefined>(
    undefined
  );
  const [reconciling, setReconciling] = useState(false);
  const [supersedesBaselineId, setSupersedesBaselineId] = useState('');
  const [supersessionRationale, setSupersessionRationale] = useState('');
  const [freezingSuccessor, setFreezingSuccessor] = useState(false);
  const [frozenSuccessor, setFrozenSuccessor] = useState<RequirementsBaselineDto | null>(null);
  const [analyzingGaps, setAnalyzingGaps] = useState(false);
  const [generatingProposals, setGeneratingProposals] = useState(false);

  const [title, setTitle] = useState('');
  const [featureIntentSummary, setFeatureIntentSummary] = useState('');
  const [contextManifestId, setContextManifestId] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');

  const [loadingList, setLoadingList] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [banner, setBanner] = useState<string | undefined>(undefined);

  const selectSessionInUrl = useCallback(
    (nextSessionId: string) => {
      setSelectedSessionId(nextSessionId);
      const params = new URLSearchParams(searchParams.toString());
      if (productId) params.set('productId', productId);
      if (initiativeId) params.set('initiativeId', initiativeId);
      params.set('sessionId', nextSessionId);
      router.replace(`/discovery?${params.toString()}`, { scroll: false });
    },
    [initiativeId, productId, router, searchParams]
  );

  const loadSessionsAndManifests = useCallback(async () => {
    if (!productId) return;
    setLoadingList(true);
    try {
      const [sessionsRes, manifestsRes] = await Promise.all([
        listDiscoverySessions(productId, { initiativeId }),
        listContextManifests(productId, { initiativeId, limit: 50 }).catch(() => ({ items: [] }))
      ]);
      setSessions(sessionsRes.sessions);
      setManifests(manifestsRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load discovery sessions');
    } finally {
      setLoadingList(false);
    }
  }, [initiativeId, productId]);

  const loadSessionDetail = useCallback(
    async (sessionId: string) => {
      if (!productId) return;
      try {
        const detail = await getDiscoverySession(productId, sessionId, initiativeId);
        setSelectedSession(detail.session);
        setLatestJob(detail.latestJob);
        setAttempts(detail.attempts);
        setCompiledRequirements(detail.compiledRequirements ?? []);
        setCompiledFindings(detail.compiledFindings ?? []);
        setSupersededFindings(detail.supersededFindings ?? []);
        setClarificationProposals(detail.clarificationProposals ?? []);
        setHistoricalProposals(detail.historicalProposals ?? []);
        setRemediationPaths(detail.remediationPaths ?? []);
        setDecisionReadiness(detail.decisionReadiness);
        setFounderDecisions(detail.founderDecisions ?? []);
        setReconciliationRuns(detail.reconciliationRuns ?? []);
        setStaleArtifacts(detail.staleArtifacts);
        if (detail.session.scope.kind === 'initiative') {
          const readiness = await getDiscoveryReadiness(productId, sessionId, {
            initiativeId: detail.session.scope.initiativeId
          }).catch(() => undefined);
          setReadinessReport(readiness);
        } else {
          setReadinessReport(undefined);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load discovery session detail');
      }
    },
    [initiativeId, productId]
  );

  useEffect(() => {
    void loadSessionsAndManifests();
  }, [loadSessionsAndManifests]);

  useEffect(() => {
    if (selectedSessionId && productId) {
      void loadSessionDetail(selectedSessionId);
    } else {
      setSelectedSession(undefined);
      setLatestJob(undefined);
      setAttempts([]);
      setCompiledRequirements([]);
      setCompiledFindings([]);
      setSupersededFindings([]);
    }
  }, [loadSessionDetail, productId, selectedSessionId]);

  // Auto-poll while job or reconciliation run is queued/running
  const hasRunningReconciliation = reconciliationRuns[0]?.status === 'running';
  const isJobActive = latestJob?.status === 'queued' || latestJob?.status === 'running';

  useEffect(() => {
    if (!productId || !selectedSessionId) return;
    if (!isJobActive && !hasRunningReconciliation) {
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      try {
        await Promise.all([loadSessionDetail(selectedSessionId), loadSessionsAndManifests()]);
      } finally {
        if (!cancelled) {
          timer = setTimeout(() => {
            void poll();
          }, 2000);
        }
      }
    };

    timer = setTimeout(() => {
      void poll();
    }, 2000);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [
    hasRunningReconciliation,
    isJobActive,
    loadSessionDetail,
    loadSessionsAndManifests,
    productId,
    selectedSessionId
  ]);

  if (!productId) {
    return (
      <FounderWorkflowShell currentView="discovery">
        <div className="max-w-3xl mx-auto p-8 text-center">
          <h1 className="text-xl font-bold text-gray-900">Discovery Workspace</h1>
          <p className="text-sm text-gray-600 mt-2">
            Select a product workspace first to start or inspect persistent discovery sessions.
          </p>
          <Link
            href="/"
            className="inline-block mt-4 px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700"
          >
            Go to Products
          </Link>
        </div>
      </FounderWorkflowShell>
    );
  }

  const handleStartDiscovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !featureIntentSummary.trim()) return;
    setSubmitting(true);
    setError(undefined);
    setBanner(undefined);
    try {
      const res = await startDiscoverySession(productId, {
        ...(initiativeId ? { initiativeId } : {}),
        title: title.trim(),
        featureIntentSummary: featureIntentSummary.trim(),
        ...(contextManifestId ? { contextManifestId } : {}),
        ...(idempotencyKey.trim() ? { idempotencyKey: idempotencyKey.trim() } : {})
      });
      setBanner(
        res.idempotentReplay
          ? `Idempotent replay: returned existing session ${res.session.id}`
          : `Started discovery session ${res.session.id} (job ${res.job.id})`
      );
      setSelectedSession(res.session);
      setLatestJob(res.job);
      setAttempts([]);
      setCompiledRequirements([]);
      setCompiledFindings([]);
      setSupersededFindings([]);
      selectSessionInUrl(res.session.id);
      await loadSessionsAndManifests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start discovery session');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelJob = async (jobId: string, reason?: string) => {
    setBusyAction(true);
    setError(undefined);
    try {
      await cancelBackgroundJob(productId, jobId, reason ? { reason } : {}, initiativeId);
      if (selectedSessionId) {
        await loadSessionDetail(selectedSessionId);
      }
      await loadSessionsAndManifests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel job');
    } finally {
      setBusyAction(false);
    }
  };

  const handleResumeJob = async (jobId: string, rationale: string) => {
    setBusyAction(true);
    setError(undefined);
    try {
      await resumeBackgroundJob(productId, jobId, { rationale }, initiativeId);
      if (selectedSessionId) {
        await loadSessionDetail(selectedSessionId);
      }
      await loadSessionsAndManifests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resume job');
    } finally {
      setBusyAction(false);
    }
  };

  const handleReconcileDecisions = async () => {
    if (!selectedSession) return;
    setReconciling(true);
    setError(undefined);
    setBanner(undefined);
    try {
      const res = await compileDiscoverySession(
        productId,
        selectedSession.id,
        { reconciliationMode: 'iterative-reconciliation' },
        initiativeId
      );
      setSelectedSession(res.session);
      setLatestJob(res.job);
      setBanner(
        `Queued iterative reconciliation job ${res.job.id}. Progress updates live in the Job Progress panel above.`
      );
      await loadSessionDetail(selectedSession.id);
      await loadSessionsAndManifests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to queue decision reconciliation');
    } finally {
      setReconciling(false);
    }
  };

  const handleFreezeSuccessorBaseline = async () => {
    if (!selectedSession) return;
    if (!supersedesBaselineId.trim() || !supersessionRationale.trim()) {
      setError('Predecessor baseline ID and supersession rationale are required.');
      return;
    }
    const acceptedIds = compiledRequirements
      .filter((r) => r.reviewState === 'ACCEPTED' && r.resolutionState === 'CLEAR')
      .map((r) => r.id);
    if (acceptedIds.length === 0) {
      setError('At least one ACCEPTED and CLEAR requirement revision is required.');
      return;
    }
    setFreezingSuccessor(true);
    setError(undefined);
    try {
      const res = await freezeSuccessorBaseline(
        productId,
        selectedSession.id,
        {
          requirementRevisions: acceptedIds,
          supersedesBaselineId: supersedesBaselineId.trim(),
          supersessionRationale: supersessionRationale.trim()
        },
        initiativeId
      );
      setFrozenSuccessor(res.baseline);
      setStaleArtifacts(res.staleArtifacts);
      await loadSessionDetail(selectedSession.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to freeze successor baseline');
    } finally {
      setFreezingSuccessor(false);
    }
  };

  const handleRecompile = async () => {
    if (!selectedSession) return;
    setBusyAction(true);
    setError(undefined);
    setBanner(undefined);
    try {
      const res = await compileDiscoverySession(productId, selectedSession.id, {}, initiativeId);
      setBanner(
        res.idempotentReplay
          ? `Idempotent replay: reused compile job ${res.job.id}`
          : `Started repeat compilation job ${res.job.id}`
      );
      setSelectedSession(res.session);
      setLatestJob(res.job);
      await loadSessionDetail(selectedSession.id);
      await loadSessionsAndManifests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to re-compile discovery session');
    } finally {
      setBusyAction(false);
    }
  };

  const handleAnalyzeGaps = useCallback(async () => {
    if (!selectedSession || !productId) return;
    setAnalyzingGaps(true);
    setError(undefined);
    try {
      const sessionInitiativeId =
        selectedSession.scope.kind === 'initiative'
          ? selectedSession.scope.initiativeId
          : undefined;
      await analyzeDiscoverySession(productId, selectedSession.id, {}, sessionInitiativeId);
      await loadSessionDetail(selectedSession.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setAnalyzingGaps(false);
    }
  }, [loadSessionDetail, productId, selectedSession]);

  const handleGenerateProposals = useCallback(async () => {
    if (!selectedSession || !productId) return;
    setGeneratingProposals(true);
    setError(undefined);
    try {
      const sessionInitiativeId =
        selectedSession.scope.kind === 'initiative'
          ? selectedSession.scope.initiativeId
          : undefined;
      await generateDiscoveryProposals(productId, selectedSession.id, sessionInitiativeId);
      await loadSessionDetail(selectedSession.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setGeneratingProposals(false);
    }
  }, [loadSessionDetail, productId, selectedSession]);

  return (
    <FounderWorkflowShell
      currentView="discovery"
      productId={productId}
      initiativeId={initiativeId}
      sessionId={selectedSession?.id ?? initialSessionId}
      jobId={latestJob?.id ?? initialJobId}
    >
      <div className="max-w-6xl mx-auto p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Persistent Discovery Sessions</h1>
            <p className="text-sm text-gray-600 mt-0.5">
              Start durable background discovery jobs, monitor checkpoint progress, and recover or
              cancel safely.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadSessionsAndManifests()}
            className="px-3 py-1.5 text-xs font-semibold border border-gray-300 bg-white rounded-lg hover:bg-gray-50"
          >
            Refresh
          </button>
        </div>

        {error && (
          <div
            data-testid="discovery-error-banner"
            className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg"
          >
            {error}
          </div>
        )}

        {banner && (
          <div
            data-testid="discovery-info-banner"
            className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-lg"
          >
            {banner}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left column: Start form + session list */}
          <div className="space-y-6">
            <form
              onSubmit={handleStartDiscovery}
              data-testid="start-discovery-form"
              className="bg-white border border-gray-200 rounded-xl p-5 space-y-3 shadow-sm"
            >
              <h2 className="text-sm font-bold text-gray-900">Start Discovery Session</h2>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Session Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Usage Billing Discovery"
                  data-testid="discovery-title-input"
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Feature Intent Summary
                </label>
                <textarea
                  required
                  rows={3}
                  value={featureIntentSummary}
                  onChange={(e) => setFeatureIntentSummary(e.target.value)}
                  placeholder="Describe the feature goal and scope..."
                  data-testid="discovery-intent-input"
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Pinned Context Manifest (Optional)
                </label>
                <select
                  value={contextManifestId}
                  onChange={(e) => setContextManifestId(e.target.value)}
                  data-testid="discovery-manifest-select"
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white"
                >
                  <option value="">None (scope-only baseline)</option>
                  {manifests.map((m) => (
                    <option key={m.manifest.id} value={m.manifest.id}>
                      {m.manifest.id} ({m.manifest.operationType} · {m.manifest.completeness})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Idempotency Key (Optional)
                </label>
                <input
                  type="text"
                  value={idempotencyKey}
                  onChange={(e) => setIdempotencyKey(e.target.value)}
                  placeholder="e.g. billing-v1"
                  data-testid="discovery-idempotency-input"
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg font-mono"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                data-testid="start-discovery-submit"
                className="w-full py-2 px-4 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                {submitting ? 'Starting…' : 'Start Discovery'}
              </button>
            </form>

            <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-gray-900">Sessions ({sessions.length})</h2>
                {loadingList && <span className="text-xs text-gray-400">Loading…</span>}
              </div>

              {sessions.length === 0 ? (
                <p className="text-xs text-gray-500" data-testid="discovery-empty-state">
                  No discovery sessions yet in this scope.
                </p>
              ) : (
                <ul className="space-y-2" data-testid="discovery-sessions-list">
                  {sessions.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => selectSessionInUrl(s.id)}
                        data-testid={`session-item-${s.id}`}
                        className={`w-full text-left p-3 rounded-lg border transition ${
                          selectedSessionId === s.id
                            ? 'border-indigo-500 bg-indigo-50/50'
                            : 'border-gray-200 hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-gray-900 truncate">
                            {s.title}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold rounded ${SESSION_BADGE_CLASS[s.status]}`}
                          >
                            {s.status}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 font-mono mt-1 truncate">{s.id}</p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Right column: Selected session & JobProgressPanel */}
          <div className="lg:col-span-2 space-y-4">
            {selectedSession ? (
              <>
                <div
                  data-testid="selected-discovery-session"
                  className="bg-white border border-gray-200 rounded-xl p-5 space-y-3 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-gray-900">{selectedSession.title}</h2>
                      <p className="text-xs font-mono text-gray-500" data-testid="session-id">
                        {selectedSession.id}
                      </p>
                    </div>
                    <span
                      data-testid="session-status-badge"
                      className={`px-2.5 py-1 text-xs font-semibold rounded ${SESSION_BADGE_CLASS[selectedSession.status]}`}
                    >
                      {selectedSession.status}
                    </span>
                  </div>

                  <p className="text-sm text-gray-700">{selectedSession.featureIntentSummary}</p>

                  <div className="text-xs text-gray-500 flex flex-wrap gap-4 pt-2 border-t border-gray-100">
                    <span>
                      Intent Digest:{' '}
                      <code className="text-gray-700">
                        {selectedSession.featureIntentDigest.slice(0, 12)}…
                      </code>
                    </span>
                    {selectedSession.featureIntentSourceRevisionId && (
                      <span>
                        Intent Revision:{' '}
                        <code className="text-gray-700" data-testid="intent-source-revision-id">
                          {selectedSession.featureIntentSourceRevisionId}
                        </code>
                      </span>
                    )}
                    {selectedSession.contextManifestId && (
                      <span>
                        Pinned Context:{' '}
                        <code className="text-gray-700" data-testid="session-context-manifest-id">
                          {selectedSession.contextManifestId}
                        </code>
                      </span>
                    )}
                    <span>
                      Jobs:{' '}
                      <strong className="text-gray-700">{selectedSession.jobIds.length}</strong>
                    </span>
                  </div>

                  {selectedSession.scope.kind === 'initiative' && (
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <button
                        type="button"
                        disabled={
                          busyAction ||
                          latestJob?.status === 'queued' ||
                          latestJob?.status === 'running'
                        }
                        onClick={() => void handleRecompile()}
                        data-testid="recompile-discovery-button"
                        className="px-3 py-1.5 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                      >
                        Re-compile Candidates
                      </button>
                      <Link
                        href={`/review?productId=${encodeURIComponent(productId)}&initiativeId=${encodeURIComponent(selectedSession.scope.initiativeId)}&sessionId=${encodeURIComponent(selectedSession.id)}`}
                        data-testid="open-review-workspace-link"
                        className="px-3 py-1.5 text-xs font-semibold border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
                      >
                        Open Review Workspace
                      </Link>
                      {readinessReport && (
                        <span
                          data-testid="discovery-compact-readiness-badge"
                          className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${
                            readinessReport.status === 'ready'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : readinessReport.status === 'ready-with-advisories'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-red-50 text-red-800 border-red-200'
                          }`}
                        >
                          Readiness:{' '}
                          {readinessReport.status === 'ready'
                            ? 'Ready'
                            : readinessReport.status === 'ready-with-advisories'
                              ? 'Ready (Advisories)'
                              : 'Blocked'}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {latestJob && (
                  <JobProgressPanel
                    job={latestJob}
                    attempts={attempts}
                    busyAction={busyAction}
                    onCancel={handleCancelJob}
                    onResume={handleResumeJob}
                  />
                )}

                {selectedSession.scope.kind === 'initiative' && (
                  <div
                    data-testid="compiled-candidates-panel"
                    className="bg-white border border-gray-200 rounded-xl p-5 space-y-3 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-gray-900">
                        Compiled Candidate Requirements ({compiledRequirements.length})
                      </h3>
                      <span className="text-xs text-gray-500">
                        Findings: {compiledFindings.length}
                      </span>
                    </div>

                    {compiledRequirements.length === 0 ? (
                      <p className="text-xs text-gray-500">
                        No compiled candidate requirements yet.
                      </p>
                    ) : (
                      <ul className="space-y-2" data-testid="compiled-requirements-list">
                        {compiledRequirements.map((req) => (
                          <li
                            key={req.id}
                            data-testid={`compiled-req-${req.id}`}
                            className="p-3 border border-gray-200 rounded-lg space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                                {req.category}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold">
                                {req.origin}
                              </span>
                              {req.evidenceBasis && (
                                <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-semibold">
                                  {req.evidenceBasis}
                                </span>
                              )}
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 font-semibold">
                                {req.reviewState} / {req.resolutionState}
                              </span>
                              <span className="font-mono text-gray-400 ml-auto">
                                {req.id} (rev {req.revision})
                              </span>
                            </div>
                            <p className="text-sm text-gray-900">{req.statement}</p>
                            {req.evidence.length > 0 && (
                              <div className="text-[11px] text-gray-500 font-mono">
                                Evidence:{' '}
                                {req.evidence
                                  .map((e) => `${e.sourceRevisionId}:${e.locator}`)
                                  .join(', ')}
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                    <div
                      data-testid="compiled-findings-panel"
                      className="pt-4 border-t border-gray-200 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold uppercase tracking-wide text-gray-700">
                          Cross-Source Findings ({compiledFindings.length})
                        </h4>
                        <button
                          type="button"
                          data-testid="reanalyze-gaps-btn"
                          onClick={handleAnalyzeGaps}
                          disabled={analyzingGaps}
                          className="px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 disabled:opacity-50"
                        >
                          {analyzingGaps ? 'Analyzing...' : 'Re-analyze Gaps'}
                        </button>
                      </div>

                      {compiledFindings.length === 0 ? (
                        <p className="text-xs text-gray-500">No active cross-source findings.</p>
                      ) : (
                        <ul className="space-y-2" data-testid="compiled-findings-list">
                          {compiledFindings.map((finding) => {
                            const isBlocker = (finding.severity ?? 'blocker') === 'blocker';
                            const sourceLabel = finding.analysisSource ?? finding.discoveredBy;
                            return (
                              <li
                                key={finding.id}
                                data-testid={`compiled-finding-${finding.id}`}
                                className={`p-3 border rounded-lg space-y-1.5 ${
                                  isBlocker
                                    ? 'border-red-200 bg-red-50/40'
                                    : 'border-amber-200 bg-amber-50/40'
                                }`}
                              >
                                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                  <span
                                    className={`px-1.5 py-0.5 rounded font-bold ${
                                      isBlocker
                                        ? 'bg-red-100 text-red-800'
                                        : 'bg-amber-100 text-amber-800'
                                    }`}
                                  >
                                    {isBlocker ? 'Material Blocker' : 'Advisory Suggestion'}
                                  </span>
                                  {finding.priorityRank !== undefined && (
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono">
                                      #{finding.priorityRank}
                                    </span>
                                  )}
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                                    {finding.type}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold">
                                    {sourceLabel}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 font-semibold">
                                    {finding.disposition}
                                  </span>
                                  <span className="font-mono text-gray-400 ml-auto">
                                    {finding.id}
                                  </span>
                                </div>
                                {finding.rationale && (
                                  <p className="text-sm text-gray-900">{finding.rationale}</p>
                                )}
                                {finding.impact && (
                                  <p className="text-xs text-gray-700">
                                    <span className="font-semibold">Impact:</span> {finding.impact}
                                  </p>
                                )}
                                {finding.evidence.length > 0 && (
                                  <div className="text-[11px] text-gray-600 font-mono">
                                    Evidence:{' '}
                                    {finding.evidence
                                      .map((e) => `${e.sourceRevisionId}:${e.locator}`)
                                      .join(', ')}
                                  </div>
                                )}
                                {finding.missingEvidence && finding.missingEvidence.length > 0 && (
                                  <div className="text-[11px] text-red-700">
                                    <span className="font-semibold">Missing Evidence:</span>{' '}
                                    {finding.missingEvidence.join('; ')}
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      {supersededFindings.length > 0 && (
                        <details className="text-xs text-gray-500 pt-1">
                          <summary className="cursor-pointer font-medium">
                            Historical superseded findings ({supersededFindings.length})
                          </summary>
                          <ul className="mt-1 space-y-1 pl-3 border-l border-gray-200">
                            {supersededFindings.map((sf) => (
                              <li key={sf.id} className="font-mono text-[11px]">
                                {sf.id} ({sf.type}) → superseded by {sf.supersededByFindingId}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </div>

                    <FounderDecisionQueue
                      key={selectedSession.id}
                      productId={productId}
                      initiativeId={initiativeId}
                      sessionId={selectedSession.id}
                      proposals={clarificationProposals}
                      historicalProposals={historicalProposals}
                      remediationPaths={remediationPaths}
                      decisionReadiness={decisionReadiness}
                      founderDecisions={founderDecisions}
                      generatingProposals={generatingProposals}
                      onGenerateProposals={handleGenerateProposals}
                      onRefreshQueue={() => loadSessionDetail(selectedSession.id)}
                    />

                    <div
                      data-testid="iterative-reconciliation-panel"
                      className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-gray-900">
                            Iterative Decision Reconciliation
                          </h3>
                          <p className="text-xs text-gray-500">
                            Recompile impacted candidates from immutable founder decisions into
                            PENDING requirement revisions.
                          </p>
                        </div>
                        <button
                          type="button"
                          data-testid="reconcile-decisions-btn"
                          disabled={reconciling || isJobActive || hasRunningReconciliation}
                          onClick={handleReconcileDecisions}
                          className="px-3 py-1.5 text-xs font-medium rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                          {reconciling || hasRunningReconciliation || isJobActive
                            ? 'Reconciliation in progress...'
                            : 'Reconcile Decisions'}
                        </button>
                      </div>

                      {reconciliationRuns.length > 0 && (
                        <div className="text-xs space-y-1.5 border-t border-gray-100 pt-2">
                          <div className="font-medium text-gray-700">
                            Latest Run:{' '}
                            <span className="font-mono">{reconciliationRuns[0].id}</span> (
                            {reconciliationRuns[0].status})
                          </div>
                          <div className="flex flex-wrap gap-3 text-gray-600">
                            <span>
                              Revised: {reconciliationRuns[0].changedRequirements.revised.length}
                            </span>
                            <span>
                              Added: {reconciliationRuns[0].changedRequirements.added.length}
                            </span>
                            <span>
                              Preserved Accepted:{' '}
                              {reconciliationRuns[0].changedRequirements.preservedAccepted.length}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    {staleArtifacts && (
                      <div
                        data-testid="stale-artifacts-panel"
                        className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm space-y-2 text-xs"
                      >
                        <h3 className="text-sm font-semibold text-gray-900">
                          Stale Dependent Artifacts & Preserved Exports
                        </h3>
                        {!staleArtifacts.hasStaleArtifacts &&
                        staleArtifacts.preservedExports.length === 0 ? (
                          <p className="text-gray-500">No stale dependent artifacts detected.</p>
                        ) : (
                          <div className="space-y-1.5 text-gray-700">
                            {staleArtifacts.staleBaselines.length > 0 && (
                              <div data-testid="stale-baselines-list">
                                <span className="font-semibold">Stale Baselines:</span>{' '}
                                {staleArtifacts.staleBaselines
                                  .map((b) => `${b.baselineId} (${b.reasons.join(', ')})`)
                                  .join('; ')}
                              </div>
                            )}
                            {staleArtifacts.staleDesignReferences.length > 0 && (
                              <div data-testid="stale-designs-list">
                                <span className="font-semibold">Superseded Design Revisions:</span>{' '}
                                {staleArtifacts.staleDesignReferences
                                  .map((d) => `${d.designRevisionId} (r${d.revisionNumber})`)
                                  .join(', ')}
                              </div>
                            )}
                            {staleArtifacts.preservedExports.length > 0 && (
                              <div data-testid="preserved-exports-list">
                                <span className="font-semibold">Preserved Export Identities:</span>{' '}
                                {staleArtifacts.preservedExports
                                  .map(
                                    (e) =>
                                      `${e.externalWorkItemId} [${e.status}] (baseline: ${e.baselineId})`
                                  )
                                  .join(', ')}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <div
                      data-testid="successor-baseline-panel"
                      className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm space-y-2 text-xs"
                    >
                      <h3 className="text-sm font-semibold text-gray-900">
                        Freeze Successor Baseline
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <input
                          type="text"
                          data-testid="supersedes-baseline-input"
                          placeholder="Predecessor Baseline ID (e.g., BASELINE-1)"
                          value={supersedesBaselineId}
                          onChange={(e) => setSupersedesBaselineId(e.target.value)}
                          className="px-2.5 py-1.5 rounded border border-gray-300 bg-white"
                        />
                        <input
                          type="text"
                          data-testid="supersession-rationale-input"
                          placeholder="Supersession rationale..."
                          value={supersessionRationale}
                          onChange={(e) => setSupersessionRationale(e.target.value)}
                          className="px-2.5 py-1.5 rounded border border-gray-300 bg-white"
                        />
                      </div>
                      <button
                        type="button"
                        data-testid="freeze-successor-btn"
                        disabled={freezingSuccessor}
                        onClick={handleFreezeSuccessorBaseline}
                        className="px-3 py-1.5 text-xs font-medium rounded bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        {freezingSuccessor ? 'Freezing...' : 'Freeze Successor Baseline'}
                      </button>
                      {frozenSuccessor && (
                        <div
                          data-testid="frozen-successor-banner"
                          className="p-2 rounded bg-emerald-50 border border-emerald-200 text-emerald-900"
                        >
                          Frozen successor <span className="font-mono">{frozenSuccessor.id}</span>{' '}
                          superseding{' '}
                          <span className="font-mono">{frozenSuccessor.supersedesBaselineId}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="bg-white border border-dashed border-gray-300 rounded-xl p-10 text-center text-sm text-gray-500">
                Start a new discovery session or select an existing session from the list to view
                durable job progress and checkpoints.
              </div>
            )}
          </div>
        </div>
      </div>
    </FounderWorkflowShell>
  );
}
