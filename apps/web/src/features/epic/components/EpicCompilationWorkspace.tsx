'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  EpicCompilationCandidateDetailResponseDto,
  EpicCompilationCandidateDto,
  EpicDesignBranchModeDto,
  ListClarificationProposalsResponseDto,
  RegisteredRepositoryDto
} from '@solutions-studio/contracts';
import { listRepositories } from '../../products/api/repositoriesApi';
import {
  generateDiscoveryProposals,
  listDiscoveryProposals,
  listDiscoverySessions
} from '../../discovery/api/discoveryApi';
import { FounderDecisionQueue } from '../../discovery/components/FounderDecisionQueue';
import { FounderWorkflowShell } from '../../workflow/components/FounderWorkflowShell';
import { buildScopedWorkflowUrl } from '../../workflow/routes';
import { useNonOverlappingPolling } from '../../shared/useNonOverlappingPolling';
import {
  deriveEpicPipelineStepperState,
  resolveEpicBlockerAction
} from '../state/epicPipelineStepper';
import { EpicPipelineStepperBar } from './EpicPipelineStepperBar';
import {
  cancelEpicCompilation,
  getEpicCompilationCandidateDetail,
  listEpicCompilationCandidates,
  refreshAndResumeEpicCompilation,
  retryEpicCompilation,
  startEpicCompilation
} from '../api/epicCompilationApi';
import { BehavioralSpecPanel } from './BehavioralSpecPanel';
import { ArchitectureFoundationPanel } from './ArchitectureFoundationPanel';
import { SharedSolutionDesignPanel } from './SharedSolutionDesignPanel';
import { DesignReconciliationPanel } from './DesignReconciliationPanel';
import { ConditionalArtifactsPanel } from './ConditionalArtifactsPanel';
import { StorySetPanel } from './StorySetPanel';
import { IndependentReviewPanel } from './IndependentReviewPanel';
import { EpicAcceptanceContractPanel } from './EpicAcceptanceContractPanel';
import { EpicHandoffPackagePanel } from './EpicHandoffPackagePanel';
import { EpicGitHubExportPanel } from './EpicGitHubExportPanel';
import { EpicSdlcBatchManifestPanel } from './EpicSdlcBatchManifestPanel';

export type EpicStageFilter =
  'all' | 'spec' | 'architecture' | 'design' | 'stories' | 'approval' | 'delivery';

function parseEpicStageFilter(raw?: string): EpicStageFilter {
  if (raw === 'export') {
    return 'delivery';
  }
  if (
    raw === 'spec' ||
    raw === 'architecture' ||
    raw === 'design' ||
    raw === 'stories' ||
    raw === 'approval' ||
    raw === 'delivery'
  ) {
    return raw;
  }
  return 'all';
}

export interface EpicCompilationWorkspaceProps {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly initialCandidateId?: string;
  readonly initialJobId?: string;
  readonly initialStage?: string;
  readonly initialMode?: string;
}

const STAGE_BADGE_COLORS: Record<string, string> = {
  completed: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  skipped: 'bg-slate-100 text-slate-700 border-slate-300',
  running: 'bg-blue-100 text-blue-800 border-blue-300',
  'waiting-for-decision': 'bg-amber-100 text-amber-800 border-amber-300',
  'waiting-for-design': 'bg-amber-100 text-amber-800 border-amber-300',
  'waiting-for-bootstrap-evidence': 'bg-amber-100 text-amber-800 border-amber-300',
  invalidated: 'bg-orange-100 text-orange-800 border-orange-300',
  failed: 'bg-rose-100 text-rose-800 border-rose-300',
  pending: 'bg-gray-100 text-gray-700 border-gray-300'
};

export function EpicCompilationWorkspace({
  productId,
  initiativeId,
  initialCandidateId,
  initialJobId,
  initialStage,
  initialMode
}: EpicCompilationWorkspaceProps) {
  const router = useRouter();
  const [candidates, setCandidates] = useState<readonly EpicCompilationCandidateDto[]>([]);
  const [repositories, setRepositories] = useState<readonly RegisteredRepositoryDto[]>([]);
  const [selectedId, setSelectedId] = useState<string | undefined>(initialCandidateId);
  const [stageFilter, setStageFilter] = useState<EpicStageFilter>(
    parseEpicStageFilter(initialStage)
  );
  const [detail, setDetail] = useState<EpicCompilationCandidateDetailResponseDto | undefined>(
    undefined
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [exportCompletedVersion, setExportCompletedVersion] = useState(0);
  const [pendingScrollAnchor, setPendingScrollAnchor] = useState<string | null>(null);
  const [activeDecisionSessionId, setActiveDecisionSessionId] = useState<string | undefined>(
    undefined
  );
  const [decisionQueueData, setDecisionQueueData] = useState<
    ListClarificationProposalsResponseDto | undefined
  >(undefined);
  const [generatingProposals, setGeneratingProposals] = useState(false);

  // Start form state
  const [targetMode, setTargetMode] = useState<'registered-execution' | 'greenfield-planning-only'>(
    initialMode === 'greenfield-planning-only' ? 'greenfield-planning-only' : 'registered-execution'
  );
  const [repositoryId, setRepositoryId] = useState('');
  const [prospectiveSlug, setProspectiveSlug] = useState('');
  const [pauseForBootstrap, setPauseForBootstrap] = useState(false);
  const [designBranchMode, setDesignBranchMode] = useState<EpicDesignBranchModeDto>('no-design');
  const [designBranchModeDirty, setDesignBranchModeDirty] = useState(false);
  const [rationale, setRationale] = useState('Operator refresh and resume');

  useEffect(() => {
    if (!productId) {
      setRepositories([]);
      return;
    }
    listRepositories(productId, { includeArchived: false })
      .then((res) => setRepositories(res.repositories))
      .catch(() => setRepositories([]));
  }, [productId]);

  useEffect(() => {
    if (initialCandidateId) {
      setSelectedId(initialCandidateId);
    }
  }, [initialCandidateId]);

  useEffect(() => {
    setStageFilter(parseEpicStageFilter(initialStage));
  }, [initialStage]);

  const syncEpicUrl = useCallback(
    (nextCandidateId?: string, nextJobId?: string, nextStage?: EpicStageFilter) => {
      if (!productId || !initiativeId) return;
      const effectiveStage = nextStage ?? stageFilter;
      router.replace(
        buildScopedWorkflowUrl('/epic', {
          productId,
          initiativeId,
          candidateId: nextCandidateId,
          jobId: nextJobId,
          stage: effectiveStage === 'all' ? undefined : effectiveStage
        })
      );
    },
    [initiativeId, productId, router, stageFilter]
  );

  const handleSelectStageFilter = useCallback(
    (nextStage: EpicStageFilter) => {
      setStageFilter(nextStage);
      syncEpicUrl(selectedId, initialJobId, nextStage);
    },
    [initialJobId, selectedId, syncEpicUrl]
  );

  const refreshList = useCallback(
    async (
      overrideSelectedId?: string,
      options?: { readonly silent?: boolean }
    ): Promise<EpicCompilationCandidateDetailResponseDto | undefined> => {
      if (!productId || !initiativeId) return undefined;
      if (!options?.silent) {
        setLoading(true);
        setError(undefined);
      }
      try {
        const res = await listEpicCompilationCandidates(productId, initiativeId);
        setCandidates(res.candidates);
        const targetId = overrideSelectedId ?? selectedId ?? res.candidates[0]?.id;
        if (targetId) {
          setSelectedId(targetId);
          const det = await getEpicCompilationCandidateDetail(productId, initiativeId, targetId);
          setDetail(det);
          return det;
        } else {
          setDetail(undefined);
          return undefined;
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load epic compilation candidates');
        return undefined;
      } finally {
        if (!options?.silent) {
          setLoading(false);
        }
      }
    },
    [productId, initiativeId, selectedId]
  );

  useEffect(() => {
    void refreshList();
  }, [refreshList]);

  useEffect(() => {
    const mode = detail?.candidate.inputManifest.designBranch.mode;
    if (mode) {
      setDesignBranchMode(mode);
      setDesignBranchModeDirty(false);
    }
  }, [detail?.candidate.id, detail?.candidate.inputManifest.designBranch.mode]);

  const getCandidateRefreshSignature = useCallback(
    (det: EpicCompilationCandidateDetailResponseDto | undefined): string => {
      if (!det) return '';
      const stageSig = det.candidate.stages.map((s) => `${s.stageKey}:${s.status}`).join(',');
      return [
        det.candidate.id,
        det.candidate.version,
        det.candidate.updatedAt,
        det.candidate.lifecycleStatus,
        det.candidate.approvalStatus,
        det.job.status,
        det.job.attemptCount,
        det.job.currentAttemptId ?? '',
        stageSig
      ].join('|');
    },
    []
  );

  const lastRefreshSignatureRef = useRef<string>('');
  useEffect(() => {
    lastRefreshSignatureRef.current = getCandidateRefreshSignature(detail);
  }, [detail, getCandidateRefreshSignature]);

  const isInFlight =
    detail?.candidate.lifecycleStatus === 'queued' ||
    detail?.candidate.lifecycleStatus === 'running' ||
    detail?.job.status === 'queued' ||
    detail?.job.status === 'running';

  useNonOverlappingPolling({
    enabled: Boolean(isInFlight),
    intervalMs: 2000,
    poll: async () => {
      const prevSig = lastRefreshSignatureRef.current;
      const nextDetail = await refreshList(selectedId, { silent: true });
      if (!nextDetail) return;
      const nextSig = getCandidateRefreshSignature(nextDetail);
      if (nextSig !== prevSig) {
        lastRefreshSignatureRef.current = nextSig;
        setRefreshVersion((v) => v + 1);
      }
    }
  });

  const handleCandidateMutated = useCallback(
    async (overrideSelectedId?: string) => {
      await refreshList(overrideSelectedId ?? detail?.candidate.id);
      setRefreshVersion((v) => v + 1);
    },
    [detail?.candidate.id, refreshList]
  );

  const loadDecisionQueue = useCallback(
    async (preferredSessionId?: string) => {
      if (!productId || !initiativeId) {
        setActiveDecisionSessionId(undefined);
        setDecisionQueueData(undefined);
        return;
      }
      try {
        let sessionId = preferredSessionId ?? detail?.candidate.inputManifest.sessionId;
        if (!sessionId) {
          const sessionsRes = await listDiscoverySessions(productId, { initiativeId });
          const active =
            sessionsRes.sessions.find((s) => s.status !== 'archived') ?? sessionsRes.sessions[0];
          sessionId = active?.id;
        }
        setActiveDecisionSessionId(sessionId);
        if (!sessionId) {
          setDecisionQueueData(undefined);
          return;
        }
        const proposalsRes = await listDiscoveryProposals(productId, sessionId, initiativeId);
        setDecisionQueueData(proposalsRes);
      } catch {
        setDecisionQueueData(undefined);
      }
    },
    [productId, initiativeId, detail?.candidate.inputManifest.sessionId]
  );

  useEffect(() => {
    void loadDecisionQueue();
  }, [loadDecisionQueue, refreshVersion]);

  const navigateToAnchor = useCallback(
    (anchorId: string, targetStage: EpicStageFilter) => {
      if (targetStage !== 'all' && stageFilter !== 'all' && stageFilter !== targetStage) {
        handleSelectStageFilter(targetStage);
      }
      setPendingScrollAnchor(anchorId);
    },
    [handleSelectStageFilter, stageFilter]
  );

  useEffect(() => {
    if (!pendingScrollAnchor) return;
    const rafId = window.requestAnimationFrame(() => {
      const el = document.getElementById(pendingScrollAnchor);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      setPendingScrollAnchor(null);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [pendingScrollAnchor, stageFilter]);

  const actionableDecisionCount = useMemo(
    () =>
      (decisionQueueData?.proposals ?? []).filter(
        (p) => p.status === 'OPEN' || p.status === 'DEFERRED' || p.status === 'REJECTED'
      ).length,
    [decisionQueueData]
  );

  const isInlineDecisionQueueRendered = Boolean(
    productId &&
    initiativeId &&
    detail &&
    (actionableDecisionCount > 0 ||
      detail.candidate.lifecycleStatus === 'waiting-for-decision' ||
      (decisionQueueData && decisionQueueData.proposals.length > 0))
  );

  const stepperState = useMemo(() => {
    if (!detail) return undefined;
    return deriveEpicPipelineStepperState(
      detail,
      {
        sessionId: activeDecisionSessionId,
        actionableCount: actionableDecisionCount,
        totalCount: decisionQueueData?.proposals.length ?? 0,
        isDecisionQueueClear: Boolean(
          decisionQueueData?.decisionReadiness?.isDecisionQueueClear ??
          (activeDecisionSessionId && actionableDecisionCount === 0)
        )
      },
      { productId, initiativeId }
    );
  }, [
    detail,
    activeDecisionSessionId,
    actionableDecisionCount,
    decisionQueueData,
    productId,
    initiativeId
  ]);

  const handleGenerateInlineProposals = useCallback(async () => {
    if (!productId || !initiativeId || !activeDecisionSessionId) return;
    setGeneratingProposals(true);
    try {
      await generateDiscoveryProposals(productId, activeDecisionSessionId, initiativeId);
      await loadDecisionQueue(activeDecisionSessionId);
      await handleCandidateMutated(detail?.candidate.id);
    } finally {
      setGeneratingProposals(false);
    }
  }, [
    productId,
    initiativeId,
    activeDecisionSessionId,
    loadDecisionQueue,
    handleCandidateMutated,
    detail?.candidate.id
  ]);

  async function handleStart(e: React.FormEvent) {
    e.preventDefault();
    if (!productId || !initiativeId) return;
    setError(undefined);
    setLoading(true);
    try {
      const res = await startEpicCompilation(productId, initiativeId, {
        targetMode,
        ...(repositoryId.trim() ? { repositoryId: repositoryId.trim() } : {}),
        ...(prospectiveSlug.trim() ? { prospectiveRepositorySlug: prospectiveSlug.trim() } : {}),
        pauseForBootstrapEvidence: pauseForBootstrap,
        designBranchMode
      });
      setSelectedId(res.candidate.id);
      syncEpicUrl(res.candidate.id, res.candidate.jobId);
      await handleCandidateMutated(res.candidate.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start epic compilation');
    } finally {
      setLoading(false);
    }
  }

  async function handleRefreshResume() {
    if (!productId || !initiativeId || !detail) return;
    setError(undefined);
    setLoading(true);
    try {
      const res = await refreshAndResumeEpicCompilation(
        productId,
        initiativeId,
        detail.candidate.id,
        {
          rationale: rationale.trim() || 'Operator refresh',
          ...(designBranchModeDirty ? { designBranchMode } : {}),
          ...(repositoryId.trim() ? { repositoryId: repositoryId.trim() } : {})
        }
      );
      setDesignBranchModeDirty(false);
      setSelectedId(res.candidate.id);
      syncEpicUrl(res.candidate.id, res.candidate.jobId);
      await handleCandidateMutated(res.candidate.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh and resume');
    } finally {
      setLoading(false);
    }
  }

  async function handleRetry() {
    if (!productId || !initiativeId || !detail) return;
    setError(undefined);
    setLoading(true);
    try {
      const res = await retryEpicCompilation(productId, initiativeId, detail.candidate.id, {
        rationale: rationale.trim() || 'Operator retry'
      });
      setSelectedId(res.candidate.id);
      syncEpicUrl(res.candidate.id, res.candidate.jobId);
      await handleCandidateMutated(res.candidate.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retry');
    } finally {
      setLoading(false);
    }
  }

  async function handleCancel() {
    if (!productId || !initiativeId || !detail) return;
    setError(undefined);
    setLoading(true);
    try {
      await cancelEpicCompilation(productId, initiativeId, detail.candidate.id, {
        reason: 'Cancelled by operator'
      });
      await handleCandidateMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel');
    } finally {
      setLoading(false);
    }
  }

  return (
    <FounderWorkflowShell
      currentView="epic"
      productId={productId}
      initiativeId={initiativeId}
      candidateId={detail?.candidate.id ?? selectedId}
      jobId={detail?.candidate.jobId ?? initialJobId}
    >
      <div className="max-w-6xl mx-auto p-6 space-y-6 text-slate-900">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Epic Compilation Lifecycle</h1>
            <p className="text-sm text-slate-600">
              Orchestrate an initiative into a versioned engineering handoff candidate with durable
              checkpoints.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCandidateMutated()}
            disabled={loading || !productId || !initiativeId}
            className="px-3 py-1.5 rounded border border-slate-300 bg-white text-sm font-medium hover:bg-slate-100 disabled:opacity-50"
          >
            Refresh
          </button>
        </div>

        {(!productId || !initiativeId) && (
          <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-sm">
            Select a product and initiative scope (query params <code>productId</code> and{' '}
            <code>initiativeId</code>) to manage epic compilation.
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm"
          >
            {error}
          </div>
        )}

        {productId && initiativeId && (
          <form
            onSubmit={handleStart}
            className="p-4 rounded-lg bg-white border border-slate-200 shadow-sm space-y-4"
          >
            <h2 className="font-semibold text-base">Start Epic Compilation</h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-700">Target Mode</span>
                <select
                  aria-label="Target Mode"
                  value={targetMode}
                  onChange={(e) =>
                    setTargetMode(
                      e.target.value as 'registered-execution' | 'greenfield-planning-only'
                    )
                  }
                  className="rounded border border-slate-300 px-2.5 py-1.5 bg-white"
                >
                  <option value="registered-execution">Registered Execution</option>
                  <option value="greenfield-planning-only">Greenfield Planning-Only</option>
                </select>
              </label>

              {targetMode === 'registered-execution' ? (
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-slate-700">Repository ID (optional)</span>
                  <select
                    aria-label="Repository ID"
                    data-testid="epic-start-repo-select"
                    value={repositoryId}
                    onChange={(e) => setRepositoryId(e.target.value)}
                    className="rounded border border-slate-300 px-2.5 py-1.5 bg-white"
                  >
                    <option value="">-- Use Initiative Default / None --</option>
                    {repositories
                      .filter((r) => r.status === 'ACTIVE')
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.repositorySlug} ({r.id})
                        </option>
                      ))}
                  </select>
                </label>
              ) : (
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-slate-700">Prospective Repo Slug</span>
                  <input
                    aria-label="Prospective Repo Slug"
                    type="text"
                    value={prospectiveSlug}
                    onChange={(e) => setProspectiveSlug(e.target.value)}
                    placeholder="new-service"
                    className="rounded border border-slate-300 px-2.5 py-1.5"
                  />
                </label>
              )}

              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-700">Design Branch Mode</span>
                <select
                  aria-label="Design Branch Mode"
                  value={designBranchMode}
                  onChange={(e) => {
                    setDesignBranchMode(e.target.value as EpicDesignBranchModeDto);
                    setDesignBranchModeDirty(true);
                  }}
                  className="rounded border border-slate-300 px-2.5 py-1.5 bg-white"
                >
                  <option value="no-design">No Design</option>
                  <option value="design-first">Design First</option>
                  <option value="design-brief-return">Design Brief Return</option>
                </select>
              </label>

              <div className="flex items-end gap-2">
                {targetMode === 'greenfield-planning-only' && (
                  <label className="flex items-center gap-1.5 text-xs text-slate-700 mb-2">
                    <input
                      type="checkbox"
                      checked={pauseForBootstrap}
                      onChange={(e) => setPauseForBootstrap(e.target.checked)}
                    />
                    Pause for bootstrap
                  </label>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className="ml-auto px-4 py-1.5 rounded bg-indigo-600 text-white font-medium hover:bg-indigo-700 disabled:opacity-50"
                >
                  Start Compilation
                </button>
              </div>
            </div>
            <p
              data-testid="epic-target-mode-helper"
              className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded px-3 py-2"
            >
              {targetMode === 'registered-execution' ? (
                <>
                  <strong>Registered Execution:</strong> Compiles execution-ready stories and GitHub
                  export against an active registered repository with a verified snapshot.
                  {repositories.filter((r) => r.status === 'ACTIVE').length === 0 && (
                    <>
                      {' '}
                      No active repositories registered yet —{' '}
                      <Link
                        href={`/products?productId=${encodeURIComponent(productId)}`}
                        className="underline text-indigo-700 hover:text-indigo-900"
                      >
                        register a repository on /products
                      </Link>{' '}
                      or switch to Greenfield Planning-Only.
                    </>
                  )}
                </>
              ) : (
                <>
                  <strong>Greenfield Planning-Only:</strong> Uses a prospective repository slug (
                  <code>owner/repo</code> or <code>new-service</code>) to compile planning-only
                  architecture and stories before external seeding; once seeded and registered,
                  record Greenfield Seed Evidence to transition to Registered Execution.
                </>
              )}
            </p>
          </form>
        )}

        {detail && stepperState && (
          <EpicPipelineStepperBar state={stepperState} onNavigateToAnchor={navigateToAnchor} />
        )}

        {detail && (
          <section
            data-testid="epic-candidate-detail"
            className="p-5 rounded-lg bg-white border border-slate-200 shadow-sm space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold">
                    Candidate v{detail.candidate.candidateVersion}
                  </h2>
                  <span
                    data-testid="candidate-lifecycle-status"
                    className="px-2 py-0.5 rounded text-xs font-semibold bg-indigo-100 text-indigo-800"
                  >
                    {detail.candidate.lifecycleStatus}
                  </span>
                  <span
                    data-testid="candidate-readiness-status"
                    className={`px-2 py-0.5 rounded text-xs font-semibold ${
                      detail.candidate.readiness.status === 'execution-ready'
                        ? 'bg-emerald-100 text-emerald-800'
                        : detail.candidate.readiness.status === 'planning-only'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {detail.candidate.readiness.status}
                  </span>
                  {detail.candidate.approvalStatus === 'stale' && (
                    <span
                      data-testid="candidate-approval-stale-badge"
                      className="px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-900"
                    >
                      approval stale
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  ID: {detail.candidate.id} | Job: {detail.job.id} ({detail.job.status}) | Target:{' '}
                  {detail.candidate.inputManifest.target.mode} (
                  {detail.candidate.inputManifest.target.targetStatus})
                  {detail.candidate.inputManifest.architecturePolicyRef && (
                    <>
                      {' '}
                      | Policy:{' '}
                      <span data-testid="candidate-architecture-policy-ref" className="font-mono">
                        {detail.candidate.inputManifest.architecturePolicyRef.policyRevisionId} (
                        {detail.candidate.inputManifest.architecturePolicyRef.policyDigest.slice(
                          0,
                          8
                        )}
                        {detail.candidate.inputManifest.architecturePolicyRef.approvedExceptionRefs
                          ?.length
                          ? `, ${detail.candidate.inputManifest.architecturePolicyRef.approvedExceptionRefs.length} exc`
                          : ''}
                        )
                      </span>
                    </>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  aria-label="Resume Rationale"
                  type="text"
                  value={rationale}
                  onChange={(e) => setRationale(e.target.value)}
                  className="rounded border border-slate-300 px-2.5 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() => void handleRefreshResume()}
                  disabled={loading}
                  className="px-3 py-1.5 rounded bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50"
                >
                  Refresh & Resume
                </button>
                <button
                  type="button"
                  onClick={() => void handleRetry()}
                  disabled={loading}
                  className="px-3 py-1.5 rounded border border-slate-300 bg-white text-xs font-medium hover:bg-slate-100 disabled:opacity-50"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => void handleCancel()}
                  disabled={loading}
                  className="px-3 py-1.5 rounded border border-rose-300 text-rose-700 bg-white text-xs font-medium hover:bg-rose-50 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>

            {detail.candidate.readiness.blockers.length > 0 && (
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-800">Readiness Blockers</h3>
                <ul className="space-y-1 text-xs">
                  {detail.candidate.readiness.blockers.map((b, idx) => {
                    const action = resolveEpicBlockerAction(b, {
                      productId,
                      initiativeId,
                      sessionId: activeDecisionSessionId,
                      hasInlineDecisionQueue: Boolean(activeDecisionSessionId)
                    });
                    return (
                      <li
                        key={`${b.code}-${idx}`}
                        className="p-2 rounded bg-amber-50 border border-amber-200 text-amber-900 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <strong>{b.code}:</strong> {b.message}
                        </div>
                        {action.kind === 'external' && action.externalUrl ? (
                          <Link
                            href={action.externalUrl}
                            data-testid={`epic-blocker-action-${b.code}`}
                            className="shrink-0 px-2 py-1 rounded bg-white border border-amber-300 text-indigo-700 font-medium hover:bg-amber-100"
                          >
                            {action.label} →
                          </Link>
                        ) : (
                          <button
                            type="button"
                            data-testid={`epic-blocker-action-${b.code}`}
                            onClick={() => {
                              if (action.targetAnchorId) {
                                navigateToAnchor(
                                  action.targetAnchorId,
                                  action.targetStageFilter ?? 'all'
                                );
                              }
                            }}
                            className="shrink-0 px-2 py-1 rounded bg-white border border-amber-300 text-indigo-700 font-medium hover:bg-amber-100"
                          >
                            {action.label} →
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {productId && initiativeId && isInlineDecisionQueueRendered && (
              <section
                id="epic-inline-decision-queue"
                data-testid="epic-inline-decision-queue"
                className="rounded-lg border border-amber-300 bg-amber-50/40 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Inline Founder Decision Queue
                    </h3>
                    <p className="text-xs text-slate-600">
                      {actionableDecisionCount > 0
                        ? `${actionableDecisionCount} open proposal(s) require founder decision before compilation can proceed.`
                        : detail.candidate.lifecycleStatus === 'waiting-for-decision'
                          ? 'All blocking founder proposals are answered. Resume compilation in-place.'
                          : 'All initiative clarification proposals are answered.'}
                    </p>
                  </div>
                  {detail.candidate.lifecycleStatus === 'waiting-for-decision' && (
                    <button
                      type="button"
                      data-testid="epic-inline-resume-btn"
                      disabled={loading}
                      onClick={() => void handleRefreshResume()}
                      className={`px-3 py-1.5 rounded text-xs font-semibold ${
                        actionableDecisionCount === 0
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      } disabled:opacity-50`}
                    >
                      Refresh &amp; Resume Compilation
                    </button>
                  )}
                </div>

                {activeDecisionSessionId && decisionQueueData ? (
                  actionableDecisionCount > 0 ||
                  detail.candidate.lifecycleStatus === 'waiting-for-decision' ? (
                    <FounderDecisionQueue
                      productId={productId}
                      initiativeId={initiativeId}
                      sessionId={activeDecisionSessionId}
                      proposals={decisionQueueData.proposals}
                      historicalProposals={decisionQueueData.historicalProposals ?? []}
                      remediationPaths={decisionQueueData.remediationPaths ?? []}
                      decisionReadiness={decisionQueueData.decisionReadiness}
                      founderDecisions={decisionQueueData.founderDecisions ?? []}
                      generatingProposals={generatingProposals}
                      onGenerateProposals={handleGenerateInlineProposals}
                      onRefreshQueue={async () => {
                        await loadDecisionQueue(activeDecisionSessionId);
                        await handleCandidateMutated(detail.candidate.id);
                      }}
                    />
                  ) : (
                    <details className="rounded border border-slate-200 bg-white p-3 text-xs">
                      <summary className="cursor-pointer font-medium text-slate-700">
                        Show {decisionQueueData.proposals.length} answered proposal(s)
                      </summary>
                      <div className="mt-3">
                        <FounderDecisionQueue
                          productId={productId}
                          initiativeId={initiativeId}
                          sessionId={activeDecisionSessionId}
                          proposals={decisionQueueData.proposals}
                          historicalProposals={decisionQueueData.historicalProposals ?? []}
                          remediationPaths={decisionQueueData.remediationPaths ?? []}
                          decisionReadiness={decisionQueueData.decisionReadiness}
                          founderDecisions={decisionQueueData.founderDecisions ?? []}
                          generatingProposals={generatingProposals}
                          onGenerateProposals={handleGenerateInlineProposals}
                          onRefreshQueue={async () => {
                            await loadDecisionQueue(activeDecisionSessionId);
                            await handleCandidateMutated(detail.candidate.id);
                          }}
                        />
                      </div>
                    </details>
                  )
                ) : (
                  <div className="p-3 rounded bg-white border border-amber-200 text-xs text-slate-700 flex items-center justify-between gap-2">
                    <span>
                      No discovery session found for this initiative yet. Open Discovery to create
                      or inspect founder proposals.
                    </span>
                    <Link
                      href={buildScopedWorkflowUrl('/discovery', { productId, initiativeId })}
                      className="text-indigo-700 font-medium hover:underline"
                    >
                      Open Discovery →
                    </Link>
                  </div>
                )}
              </section>
            )}

            <div>
              <h3 className="text-sm font-semibold text-slate-800 mb-2">Stage Checkpoints</h3>
              <div className="space-y-2">
                {detail.candidate.stages.map((stage) => (
                  <div
                    key={stage.stageKey}
                    data-testid={`stage-row-${stage.stageKey}`}
                    className="flex items-center justify-between p-2.5 rounded border border-slate-200 bg-slate-50 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-800">
                        {stage.stageOrder + 1}. {stage.stageKey}
                      </span>
                      <p className="text-slate-600">{stage.summary}</p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded border font-semibold ${
                        STAGE_BADGE_COLORS[stage.status] ?? 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {stage.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {productId && initiativeId && (
              <>
                <div
                  id="epic-stage-navigator"
                  data-testid="epic-stage-navigator"
                  role="tablist"
                  aria-label="Epic compilation stage sections"
                  onKeyDown={(e) => {
                    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                    const tabs = Array.from(
                      e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')
                    );
                    const idx = tabs.indexOf(e.target as HTMLElement);
                    if (idx === -1 || tabs.length === 0) return;
                    e.preventDefault();
                    const nextIdx =
                      e.key === 'ArrowRight'
                        ? (idx + 1) % tabs.length
                        : (idx - 1 + tabs.length) % tabs.length;
                    tabs[nextIdx].focus();
                    tabs[nextIdx].click();
                  }}
                  className="flex flex-wrap items-center gap-1.5 border-y border-slate-200 py-2.5"
                >
                  {(
                    [
                      ['all', 'All Stages'],
                      ['spec', 'Specification'],
                      ['architecture', 'Architecture & Seed'],
                      ['design', 'Design & Artifacts'],
                      ['stories', 'Stories & Review'],
                      ['approval', 'Approval'],
                      ['delivery', 'Delivery & Export']
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={stageFilter === key}
                      data-testid={`epic-stage-tab-${key}`}
                      onClick={() => handleSelectStageFilter(key)}
                      className={`px-2.5 py-1 rounded text-xs font-medium transition ${
                        stageFilter === key
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {(stageFilter === 'all' || stageFilter === 'spec') && (
                  <div id="epic-panel-behavioral-spec">
                    <BehavioralSpecPanel
                      productId={productId}
                      initiativeId={initiativeId}
                      candidateId={detail.candidate.id}
                      latestSpec={detail.latestBehavioralSpec}
                      readiness={detail.behavioralSpecReadiness}
                      staleness={detail.behavioralSpecStaleness}
                      onUpdated={() => handleCandidateMutated(detail.candidate.id)}
                      onOpenDecisionQueue={
                        isInlineDecisionQueueRendered
                          ? () => navigateToAnchor('epic-inline-decision-queue', 'all')
                          : undefined
                      }
                    />
                  </div>
                )}
                {(stageFilter === 'all' || stageFilter === 'architecture') && (
                  <div id="epic-panel-architecture-foundation">
                    <ArchitectureFoundationPanel
                      productId={productId}
                      initiativeId={initiativeId}
                      candidateId={detail.candidate.id}
                      candidateReadiness={detail.candidate.readiness}
                      isGreenfieldPlanningOnly={
                        detail.candidate.inputManifest.target.mode === 'greenfield-planning-only'
                      }
                      latestFoundation={detail.latestArchitectureFoundation}
                      readiness={detail.architectureFoundationReadiness}
                      staleness={detail.architectureFoundationStaleness}
                      latestSeedEvidence={detail.latestSeedEvidence}
                      repositories={repositories}
                      onUpdated={() => handleCandidateMutated(detail.candidate.id)}
                    />
                  </div>
                )}
                {(stageFilter === 'all' || stageFilter === 'design') && (
                  <>
                    <div id="epic-panel-shared-solution-design">
                      <SharedSolutionDesignPanel
                        productId={productId}
                        initiativeId={initiativeId}
                        candidateId={detail.candidate.id}
                        latestDesign={detail.latestSharedSolutionDesign}
                        readiness={detail.sharedSolutionDesignReadiness}
                        staleness={detail.sharedSolutionDesignStaleness}
                        onUpdated={() => handleCandidateMutated(detail.candidate.id)}
                        onOpenDecisionQueue={
                          isInlineDecisionQueueRendered
                            ? () => navigateToAnchor('epic-inline-decision-queue', 'all')
                            : undefined
                        }
                      />
                    </div>
                    <div id="epic-panel-design-reconciliation">
                      <DesignReconciliationPanel
                        productId={productId}
                        initiativeId={initiativeId}
                        candidateId={detail.candidate.id}
                        designBranch={detail.candidate.inputManifest.designBranch}
                        latestDesignBrief={detail.latestDesignBrief}
                        latestVisualIntentContract={detail.latestVisualIntentContract}
                        liveReport={detail.visualIntentContractLiveReport}
                        onUpdated={() => handleCandidateMutated(detail.candidate.id)}
                      />
                    </div>
                    <div id="epic-panel-conditional-artifacts">
                      <ConditionalArtifactsPanel
                        productId={productId}
                        initiativeId={initiativeId}
                        candidateId={detail.candidate.id}
                        latestPlan={detail.latestConditionalArtifactPlan}
                        liveReport={detail.conditionalArtifactPlanLiveReport}
                        onUpdated={() => handleCandidateMutated(detail.candidate.id)}
                      />
                    </div>
                  </>
                )}
                {(stageFilter === 'all' || stageFilter === 'stories') && (
                  <>
                    <div id="epic-panel-story-set">
                      <StorySetPanel
                        productId={productId}
                        initiativeId={initiativeId}
                        candidateId={detail.candidate.id}
                        latestStorySet={detail.latestStorySet}
                        liveReport={detail.storySetLiveReport}
                        onUpdated={() => handleCandidateMutated(detail.candidate.id)}
                      />
                    </div>
                    <div id="epic-panel-independent-review">
                      <IndependentReviewPanel
                        productId={productId}
                        initiativeId={initiativeId}
                        candidateId={detail.candidate.id}
                        latestReview={detail.latestIndependentReview}
                        liveReport={detail.independentReviewLiveReport}
                        onUpdated={() => handleCandidateMutated(detail.candidate.id)}
                      />
                    </div>
                  </>
                )}
                {(stageFilter === 'all' || stageFilter === 'approval') && (
                  <div id="epic-panel-acceptance-contract">
                    <EpicAcceptanceContractPanel
                      productId={productId}
                      initiativeId={initiativeId}
                      candidate={detail.candidate}
                      latestAcceptanceContract={detail.latestAcceptanceContract}
                      liveReport={detail.acceptanceContractLiveReport}
                      candidateDigestManifest={detail.candidateDigestManifest}
                      approvalEvaluation={detail.approvalEvaluation}
                      approvalHistory={detail.approvalHistory}
                      onUpdated={() => handleCandidateMutated(detail.candidate.id)}
                    />
                  </div>
                )}
                {(stageFilter === 'all' || stageFilter === 'delivery') && (
                  <>
                    <div id="epic-panel-handoff-package">
                      <EpicHandoffPackagePanel
                        productId={productId}
                        initiativeId={initiativeId}
                        candidate={detail.candidate}
                        refreshVersion={refreshVersion}
                        onUpdated={() => handleCandidateMutated(detail.candidate.id)}
                      />
                    </div>
                    <div id="epic-panel-github-export">
                      <EpicGitHubExportPanel
                        productId={productId}
                        initiativeId={initiativeId}
                        candidate={detail.candidate}
                        refreshVersion={refreshVersion}
                        onUpdated={() => handleCandidateMutated(detail.candidate.id)}
                        onExportCompleted={() => setExportCompletedVersion((v) => v + 1)}
                      />
                    </div>
                    <div id="epic-panel-sdlc-batch-manifest">
                      <EpicSdlcBatchManifestPanel
                        productId={productId}
                        initiativeId={initiativeId}
                        candidate={detail.candidate}
                        refreshVersion={refreshVersion}
                        exportCompletedVersion={exportCompletedVersion}
                        onUpdated={() => handleCandidateMutated(detail.candidate.id)}
                      />
                    </div>
                  </>
                )}

                <details
                  data-testid="epic-provenance-disclosure"
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <summary className="cursor-pointer font-semibold text-slate-700">
                    Provenance &amp; Advanced Controls
                  </summary>
                  <div className="mt-2 space-y-2 text-slate-600">
                    <div>
                      <strong>Candidate ID:</strong> <code>{detail.candidate.id}</code> ·{' '}
                      <strong>Job ID:</strong> <code>{detail.candidate.jobId}</code> ·{' '}
                      <strong>Input Digest:</strong>{' '}
                      <code>{detail.candidate.inputManifest.inputDigest.slice(0, 16)}…</code>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <Link
                        href={buildScopedWorkflowUrl('/review', { productId, initiativeId })}
                        className="text-indigo-700 hover:underline font-medium"
                      >
                        Open Contextual Requirements Review →
                      </Link>
                      <Link
                        href={buildScopedWorkflowUrl('/handoff', { productId, initiativeId })}
                        className="text-indigo-700 hover:underline font-medium"
                      >
                        Open Contextual Engineering Handoff →
                      </Link>
                    </div>
                  </div>
                </details>
              </>
            )}
          </section>
        )}

        {candidates.length > 1 && (
          <section className="p-4 rounded-lg bg-white border border-slate-200">
            <h3 className="text-sm font-semibold mb-2">Candidate History</h3>
            <div className="flex flex-wrap gap-2">
              {candidates.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(c.id);
                    syncEpicUrl(c.id, c.jobId);
                  }}
                  className={`px-3 py-1 rounded text-xs border ${
                    c.id === detail?.candidate.id
                      ? 'bg-indigo-50 border-indigo-400 text-indigo-800 font-semibold'
                      : 'bg-white border-slate-300 text-slate-700'
                  }`}
                >
                  v{c.candidateVersion} ({c.lifecycleStatus})
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </FounderWorkflowShell>
  );
}
