'use client';

import React from 'react';
import Link from 'next/link';
import type {
  ClarificationProposalDto,
  DecisionQueueReadinessSummaryDto,
  DiscoveryReadinessReportDto,
  DiscoverySessionDetailResponseDto,
  DiscoverySessionDto,
  FounderDecisionRecordDto,
  NonDecisionRemediationPathDto,
  RequirementCategoryDto,
  RequirementOriginDto
} from '@solutions-studio/contracts';
import type { FindingDisposition } from '@solutions-studio/domain';

import { useReviewState } from '../state/useReviewState';
import {
  acceptRequirement,
  rejectRequirement,
  reviseRequirement,
  resolveRequirement,
  dispositionFinding,
  reopenFinding
} from '../api/mutations';
import {
  cancelBackgroundJob,
  freezeDiscoveryBaseline,
  generateDiscoveryProposals,
  getDiscoveryReadiness,
  getDiscoverySession,
  listDiscoveryProposals,
  listDiscoverySessions,
  listFounderDecisions,
  reconcileDiscoverySession,
  reopenDiscoveryScope,
  resumeBackgroundJob,
  startDiscoverySession
} from '../../discovery/api/discoveryApi';
import { ActorIdentity } from './ActorIdentity';
import { useAuth } from '../../auth/AuthContext';
import { ErrorBanner } from './ErrorBanner';
import { RequirementList } from './RequirementList';
import { RequirementDetail } from './RequirementDetail';
import { AllFindingsPanel } from './AllFindingsPanel';
import { ProjectionsPanel } from './ProjectionsPanel';
import { CreateBaselineModal } from './CreateBaselineModal';
import { DiscoveryContextPanel } from './DiscoveryContextPanel';
import { DiscoveryReadinessPanel, type ReviewWorkspaceTab } from './DiscoveryReadinessPanel';
import { FounderDecisionQueue } from '../../discovery/components/FounderDecisionQueue';
import { setActiveRequestScope } from '../api/client';
import { FounderWorkflowShell } from '../../workflow/components/FounderWorkflowShell';

export interface ReviewWorkspaceProps {
  baselineId?: string;
  productId?: string;
  initiativeId?: string;
  sessionId?: string;
  initialTab?: string;
}

const VALID_INTEGRATED_TABS: readonly ReviewWorkspaceTab[] = [
  'discovery',
  'decisions',
  'byRequirement',
  'all',
  'readiness',
  'projections'
];

function parseInitialTab(raw?: string): ReviewWorkspaceTab {
  if (raw && (VALID_INTEGRATED_TABS as readonly string[]).includes(raw)) {
    return raw as ReviewWorkspaceTab;
  }
  return 'byRequirement';
}

export function ReviewWorkspace({
  baselineId,
  productId,
  initiativeId,
  sessionId: initialSessionId,
  initialTab
}: ReviewWorkspaceProps) {
  setActiveRequestScope(productId ? { productId, initiativeId } : undefined);
  React.useEffect(() => {
    setActiveRequestScope(productId ? { productId, initiativeId } : undefined);
  }, [productId, initiativeId]);

  const auth = useAuth();
  const actorId = auth.actor?.id ?? '';

  const {
    status,
    data,
    error,
    mutationError,
    activeBaselineId,
    availableBaselines,
    isCreatingBaseline,
    selectedRequirementId,
    selectedRequirement,
    selectedProjectionId,
    projections,
    findingsView,
    findingsForSelectedRequirement,
    revisionRequirementIndex,
    evidenceByKey,
    historyByEntityId,
    refresh,
    selectBaseline,
    openCreateBaselineModal,
    closeCreateBaselineModal,
    handleCreateBaseline,
    selectRequirement,
    selectProjection,
    setFindingsView,
    clearMutationError,
    handleRequirementMutation,
    handleFindingMutation,
    handleGenerateProjection
  } = useReviewState(baselineId);

  const isIntegratedMode = Boolean(productId && initiativeId);
  const [integratedTab, setIntegratedTab] = React.useState<ReviewWorkspaceTab>(() =>
    parseInitialTab(initialTab)
  );
  const [sessions, setSessions] = React.useState<readonly DiscoverySessionDto[]>([]);
  const [activeSessionId, setActiveSessionId] = React.useState<string | undefined>(
    initialSessionId
  );
  const [sessionDetail, setSessionDetail] =
    React.useState<DiscoverySessionDetailResponseDto | null>(null);
  const [proposals, setProposals] = React.useState<readonly ClarificationProposalDto[]>([]);
  const [historicalProposals, setHistoricalProposals] = React.useState<
    readonly ClarificationProposalDto[]
  >([]);
  const [remediationPaths, setRemediationPaths] = React.useState<
    readonly NonDecisionRemediationPathDto[]
  >([]);
  const [decisionReadiness, setDecisionReadiness] = React.useState<
    DecisionQueueReadinessSummaryDto | undefined
  >(undefined);
  const [founderDecisions, setFounderDecisions] = React.useState<
    readonly FounderDecisionRecordDto[]
  >([]);
  const [readiness, setReadiness] = React.useState<DiscoveryReadinessReportDto | null>(null);
  const [readinessLoading, setReadinessLoading] = React.useState(false);
  const [readinessError, setReadinessError] = React.useState<string | null>(null);
  const [discoveryBusy, setDiscoveryBusy] = React.useState(false);
  const [discoveryError, setDiscoveryError] = React.useState<string | null>(null);
  const [generatingProposals, setGeneratingProposals] = React.useState(false);
  const [reconcilingDecisions, setReconcilingDecisions] = React.useState(false);
  const [isFreezingBaseline, setIsFreezingBaseline] = React.useState(false);
  const [freezeError, setFreezeError] = React.useState<string | null>(null);

  const syncUrlParams = React.useCallback(
    (nextTab: ReviewWorkspaceTab, nextSessionId?: string) => {
      if (typeof window === 'undefined' || !isIntegratedMode) return;
      const url = new URL(window.location.href);
      url.searchParams.set('tab', nextTab);
      if (nextSessionId) {
        url.searchParams.set('sessionId', nextSessionId);
      }
      window.history.replaceState({}, '', url.toString());
    },
    [isIntegratedMode]
  );

  const handleSelectIntegratedTab = React.useCallback(
    (tab: ReviewWorkspaceTab) => {
      setIntegratedTab(tab);
      if (tab === 'byRequirement' || tab === 'all' || tab === 'projections') {
        setFindingsView(tab);
      }
      syncUrlParams(tab, activeSessionId);
    },
    [activeSessionId, setFindingsView, syncUrlParams]
  );

  const loadDiscoveryState = React.useCallback(
    async (targetSessionId?: string) => {
      if (!productId || !initiativeId) return;
      setReadinessLoading(true);
      setReadinessError(null);
      try {
        const listRes = await listDiscoverySessions(productId, { initiativeId });
        setSessions(listRes.sessions);
        const resolvedId =
          targetSessionId ?? activeSessionId ?? initialSessionId ?? listRes.sessions[0]?.id;
        if (!resolvedId) {
          setActiveSessionId(undefined);
          setSessionDetail(null);
          setReadiness(null);
          return;
        }
        setActiveSessionId(resolvedId);
        syncUrlParams(integratedTab, resolvedId);

        const [detail, proposalRes, decisionRes, readinessReport] = await Promise.all([
          getDiscoverySession(productId, resolvedId, initiativeId),
          listDiscoveryProposals(productId, resolvedId, initiativeId).catch(() => null),
          listFounderDecisions(productId, resolvedId, initiativeId).catch(() => null),
          getDiscoveryReadiness(productId, resolvedId, { initiativeId })
        ]);

        setSessionDetail(detail);
        if (proposalRes) {
          setProposals(proposalRes.proposals);
          setHistoricalProposals(proposalRes.historicalProposals);
          setRemediationPaths(proposalRes.remediationPaths);
          setDecisionReadiness(proposalRes.decisionReadiness);
        }
        if (decisionRes) {
          setFounderDecisions(decisionRes.decisions);
        }
        setReadiness(readinessReport);
      } catch (err) {
        setReadinessError(err instanceof Error ? err.message : 'Failed to load discovery state');
      } finally {
        setReadinessLoading(false);
      }
    },
    [productId, initiativeId, activeSessionId, initialSessionId, integratedTab, syncUrlParams]
  );

  React.useEffect(() => {
    if (isIntegratedMode) {
      void loadDiscoveryState();
    }
  }, [isIntegratedMode, productId, initiativeId]);

  React.useEffect(() => {
    if (
      isIntegratedMode &&
      activeSessionId &&
      (integratedTab === 'readiness' || integratedTab === 'byRequirement')
    ) {
      void loadDiscoveryState(activeSessionId);
      void refresh();
    }
  }, [isIntegratedMode, integratedTab]);

  // Auto-poll while background job is queued or running
  React.useEffect(() => {
    const jobStatus = sessionDetail?.latestJob?.status;
    if (
      !isIntegratedMode ||
      !activeSessionId ||
      (jobStatus !== 'queued' && jobStatus !== 'running')
    ) {
      return;
    }
    let cancelled = false;
    let timer: number | null = null;

    const poll = async () => {
      try {
        await Promise.all([loadDiscoveryState(activeSessionId), refresh()]);
      } finally {
        if (!cancelled) {
          timer = window.setTimeout(() => {
            void poll();
          }, 2000);
        }
      }
    };

    timer = window.setTimeout(() => {
      void poll();
    }, 2000);

    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [
    isIntegratedMode,
    activeSessionId,
    sessionDetail?.latestJob?.status,
    loadDiscoveryState,
    refresh
  ]);

  // Cross-panel deep-link navigation handlers
  const handleNavigateToRequirement = (reqId: string) => {
    setFindingsView('byRequirement');
    if (isIntegratedMode) handleSelectIntegratedTab('byRequirement');
    selectRequirement(reqId);
  };

  const handleNavigateToFinding = (_findingId: string) => {
    setFindingsView('all');
    if (isIntegratedMode) handleSelectIntegratedTab('all');
  };

  const handleNavigateToProjection = (projId: string) => {
    setFindingsView('projections');
    if (isIntegratedMode) handleSelectIntegratedTab('projections');
    selectProjection(projId);
  };

  const handleAcceptGroup = async (revisionIds: readonly string[], rationale: string) => {
    for (const revId of revisionIds) {
      const existing = data?.requirementRevisions.find((r) => r.id === revId);
      let acceptedRevisionId = revId;
      await handleRequirementMutation(async () => {
        const accepted = await acceptRequirement(revId, {
          rationale,
          actorId: actorId || undefined
        });
        acceptedRevisionId = accepted.id;
        return accepted;
      });
      if (existing?.resolutionState !== 'CLEAR') {
        await handleRequirementMutation(() =>
          resolveRequirement(acceptedRevisionId, {
            rationale,
            actorId: actorId || undefined
          })
        );
      }
    }
    if (isIntegratedMode) {
      await loadDiscoveryState(activeSessionId);
    }
  };

  const handleStartDiscovery = async (input: {
    title: string;
    featureIntent: string;
    pauseForDecisions: boolean;
    requireDesignArtifacts: boolean;
    contextManifestId?: string;
    initiativeDesignPackageRevisionId?: string;
    confirmedDesignObservations?: readonly {
      observationId: string;
      designArtifactId: string;
      designRevisionId: string;
      screenId: string;
      observedElement: string;
      behavioralNote?: string;
    }[];
    idempotencyKey: string;
  }): Promise<boolean> => {
    if (!productId || !initiativeId) return false;
    setDiscoveryBusy(true);
    setDiscoveryError(null);
    try {
      const res = await startDiscoverySession(productId, {
        initiativeId,
        title: input.title,
        featureIntent: input.featureIntent,
        pauseForDecisions: input.pauseForDecisions,
        requireDesignArtifacts: input.requireDesignArtifacts,
        ...(input.contextManifestId ? { contextManifestId: input.contextManifestId } : {}),
        ...(input.initiativeDesignPackageRevisionId
          ? { initiativeDesignPackageRevisionId: input.initiativeDesignPackageRevisionId }
          : {}),
        ...(input.confirmedDesignObservations && input.confirmedDesignObservations.length > 0
          ? { confirmedDesignObservations: [...input.confirmedDesignObservations] }
          : {}),
        idempotencyKey: input.idempotencyKey
      });
      setActiveSessionId(res.session.id);
      await loadDiscoveryState(res.session.id);
      await refresh();
      return true;
    } catch (err) {
      setDiscoveryError(err instanceof Error ? err.message : 'Failed to start discovery session');
      return false;
    } finally {
      setDiscoveryBusy(false);
    }
  };

  const handleReopenScope = async (input: {
    featureIntent?: string;
    rationale: string;
    pauseForDecisions: boolean;
    contextManifestId?: string;
    initiativeDesignPackageRevisionId?: string;
    confirmedDesignObservations?: readonly {
      observationId: string;
      designArtifactId: string;
      designRevisionId: string;
      screenId: string;
      observedElement: string;
      behavioralNote?: string;
    }[];
    idempotencyKey: string;
  }): Promise<boolean> => {
    if (!productId || !activeSessionId) return false;
    setDiscoveryBusy(true);
    setDiscoveryError(null);
    try {
      await reopenDiscoveryScope(
        productId,
        activeSessionId,
        {
          featureIntent: input.featureIntent,
          rationale: input.rationale,
          pauseForDecisions: input.pauseForDecisions,
          ...(input.contextManifestId ? { contextManifestId: input.contextManifestId } : {}),
          ...(input.initiativeDesignPackageRevisionId
            ? { initiativeDesignPackageRevisionId: input.initiativeDesignPackageRevisionId }
            : {}),
          ...(input.confirmedDesignObservations && input.confirmedDesignObservations.length > 0
            ? { confirmedDesignObservations: [...input.confirmedDesignObservations] }
            : {}),
          idempotencyKey: input.idempotencyKey
        },
        initiativeId
      );
      await loadDiscoveryState(activeSessionId);
      await refresh();
      return true;
    } catch (err) {
      setDiscoveryError(err instanceof Error ? err.message : 'Failed to reopen discovery scope');
      return false;
    } finally {
      setDiscoveryBusy(false);
    }
  };

  const handleCancelJob = async (jobId: string, reason?: string) => {
    if (!productId) return;
    setDiscoveryBusy(true);
    setDiscoveryError(null);
    try {
      await cancelBackgroundJob(productId, jobId, { reason }, initiativeId);
      await loadDiscoveryState(activeSessionId);
    } catch (err) {
      setDiscoveryError(err instanceof Error ? err.message : 'Failed to cancel background job');
    } finally {
      setDiscoveryBusy(false);
    }
  };

  const handleResumeJob = async (jobId: string, rationale: string) => {
    if (!productId) return;
    setDiscoveryBusy(true);
    setDiscoveryError(null);
    try {
      await resumeBackgroundJob(productId, jobId, { rationale }, initiativeId);
      await loadDiscoveryState(activeSessionId);
      await refresh();
    } catch (err) {
      setDiscoveryError(err instanceof Error ? err.message : 'Failed to resume background job');
    } finally {
      setDiscoveryBusy(false);
    }
  };

  const handleGenerateProposals = async () => {
    if (!productId || !activeSessionId) return;
    setGeneratingProposals(true);
    setDiscoveryError(null);
    try {
      await generateDiscoveryProposals(productId, activeSessionId, initiativeId);
      await loadDiscoveryState(activeSessionId);
    } catch (err) {
      setDiscoveryError(
        err instanceof Error ? err.message : 'Failed to generate clarification proposals'
      );
    } finally {
      setGeneratingProposals(false);
    }
  };

  const handleReconcileDecisions = async () => {
    if (!productId || !activeSessionId) return;
    setReconcilingDecisions(true);
    setDiscoveryError(null);
    try {
      await reconcileDiscoverySession(productId, activeSessionId, {}, initiativeId);
      await loadDiscoveryState(activeSessionId);
      await refresh();
    } catch (err) {
      setDiscoveryError(err instanceof Error ? err.message : 'Failed to reconcile decisions');
    } finally {
      setReconcilingDecisions(false);
    }
  };

  const handleFreezeDiscoveryBaseline = async (params: {
    expectedReadinessDigest: string;
    supersedesBaselineId?: string;
    supersessionRationale?: string;
  }): Promise<boolean> => {
    if (!productId || !activeSessionId) return false;
    setIsFreezingBaseline(true);
    setFreezeError(null);
    try {
      const res = await freezeDiscoveryBaseline(
        productId,
        activeSessionId,
        {
          expectedReadinessDigest: params.expectedReadinessDigest,
          confirmExactBaselineInput: true,
          ...(params.supersedesBaselineId
            ? {
                supersedesBaselineId: params.supersedesBaselineId,
                supersessionRationale: params.supersessionRationale
              }
            : {})
        },
        initiativeId
      );
      selectBaseline(res.baseline.id);
      await refresh();
      await loadDiscoveryState(activeSessionId);
      return true;
    } catch (err) {
      setFreezeError(err instanceof Error ? err.message : 'Failed to freeze baseline');
      return false;
    } finally {
      setIsFreezingBaseline(false);
    }
  };

  // Handlers for requirements
  const handleAccept = async (rationale: string) => {
    if (!selectedRequirement) return;
    await handleRequirementMutation(() =>
      acceptRequirement(selectedRequirement.id, {
        rationale,
        actorId: actorId || undefined
      })
    );
  };

  const handleReject = async (rationale: string) => {
    if (!selectedRequirement) return;
    await handleRequirementMutation(() =>
      rejectRequirement(selectedRequirement.id, {
        rationale,
        actorId: actorId || undefined
      })
    );
  };

  const handleResolve = async (rationale: string) => {
    if (!selectedRequirement) return;
    await handleRequirementMutation(() =>
      resolveRequirement(selectedRequirement.id, {
        rationale,
        actorId: actorId || undefined
      })
    );
  };

  const handleRevise = async (changes: {
    statement?: string;
    category?: RequirementCategoryDto;
    origin?: RequirementOriginDto;
    rationale: string;
    affectedActors?: string[];
    dependencies?: string[];
  }) => {
    if (!selectedRequirement) return;
    await handleRequirementMutation(() =>
      reviseRequirement(selectedRequirement.id, {
        ...changes,
        actorId: actorId || undefined
      })
    );
  };

  // Handlers for findings
  const handleFindingDisposition = async (
    findingId: string,
    disposition: FindingDisposition,
    rationale: string
  ) => {
    await handleFindingMutation(() =>
      dispositionFinding(findingId, {
        disposition,
        rationale,
        actorId: actorId || undefined
      })
    );
  };

  const handleFindingReopen = async (findingId: string, rationale?: string) => {
    await handleFindingMutation(() =>
      reopenFinding(findingId, {
        rationale,
        actorId: actorId || undefined
      })
    );
  };

  const historyForSelectedReq = selectedRequirement
    ? (historyByEntityId.get(selectedRequirement.requirementId) ?? [])
    : [];

  const handoffParams = new URLSearchParams();
  if (activeBaselineId) handoffParams.set('baselineId', activeBaselineId);
  if (productId) handoffParams.set('productId', productId);
  if (initiativeId) handoffParams.set('initiativeId', initiativeId);
  const handoffQuery = handoffParams.toString();

  return (
    <FounderWorkflowShell
      currentView="review"
      productId={productId}
      initiativeId={initiativeId}
      baselineId={activeBaselineId}
      actorId={actorId}
      hideStatusBanner
    >
      <div data-testid="review-workspace" className="min-h-screen bg-gray-100 flex flex-col">
        {/* Header Bar */}
        <div className="bg-white border-b border-gray-200 sticky top-0 z-30 shadow-xs">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-black text-sm shadow-xs">
                SS
              </div>
              <div>
                <h1
                  data-testid="workspace-title"
                  className="text-base font-bold text-gray-900 leading-tight"
                >
                  Requirements Review &amp; Reconciliation
                </h1>
                <p className="text-xs text-gray-500">
                  Phase 2.2 — Solutions Studio Reviewer Workspace
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Baseline Selector and Create Successor Baseline */}
              <div className="flex items-center gap-2">
                <label htmlFor="baseline-selector" className="text-xs text-gray-500 font-medium">
                  Baseline:
                </label>
                <select
                  id="baseline-selector"
                  data-testid="baseline-selector"
                  value={activeBaselineId ?? ''}
                  onChange={(e) => selectBaseline(e.target.value)}
                  className="text-xs font-mono font-medium border border-gray-300 rounded-lg px-2 py-1 bg-white text-gray-900 shadow-xs focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                >
                  {Array.from(
                    new Set([
                      ...(availableBaselines ?? []),
                      ...(activeBaselineId ? [activeBaselineId] : [])
                    ])
                  ).map((bId) => (
                    <option key={bId} value={bId}>
                      {bId}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  data-testid="open-create-baseline-modal-btn"
                  onClick={openCreateBaselineModal}
                  className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium transition shadow-xs flex items-center gap-1"
                  title="Create Successor Baseline"
                >
                  + Baseline
                </button>
              </div>

              {/* View Switcher */}
              {isIntegratedMode ? (
                <div className="flex flex-wrap bg-gray-100 p-1 rounded-lg border border-gray-200 text-xs gap-0.5">
                  <button
                    type="button"
                    data-testid="tab-discovery-btn"
                    onClick={() => handleSelectIntegratedTab('discovery')}
                    className={`px-2.5 py-1 rounded-md font-medium transition ${
                      integratedTab === 'discovery'
                        ? 'bg-white text-gray-900 shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Discovery
                  </button>
                  <button
                    type="button"
                    data-testid="tab-decisions-btn"
                    onClick={() => handleSelectIntegratedTab('decisions')}
                    className={`px-2.5 py-1 rounded-md font-medium transition ${
                      integratedTab === 'decisions'
                        ? 'bg-white text-gray-900 shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Decisions ({proposals.filter((p) => p.status === 'OPEN').length})
                  </button>
                  <button
                    type="button"
                    data-testid="view-by-requirement-btn"
                    onClick={() => handleSelectIntegratedTab('byRequirement')}
                    className={`px-2.5 py-1 rounded-md font-medium transition ${
                      integratedTab === 'byRequirement'
                        ? 'bg-white text-gray-900 shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Requirements ({data?.requirementRevisions.length ?? 0})
                  </button>
                  <button
                    type="button"
                    data-testid="view-all-findings-btn"
                    onClick={() => handleSelectIntegratedTab('all')}
                    className={`px-2.5 py-1 rounded-md font-medium transition ${
                      integratedTab === 'all'
                        ? 'bg-white text-gray-900 shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Findings ({data?.findings.length ?? 0})
                  </button>
                  <button
                    type="button"
                    data-testid="tab-readiness-btn"
                    onClick={() => handleSelectIntegratedTab('readiness')}
                    className={`px-2.5 py-1 rounded-md font-medium transition ${
                      integratedTab === 'readiness'
                        ? 'bg-white text-gray-900 shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Readiness
                  </button>
                  <button
                    type="button"
                    data-testid="view-projections-btn"
                    onClick={() => handleSelectIntegratedTab('projections')}
                    className={`px-2.5 py-1 rounded-md font-medium transition ${
                      integratedTab === 'projections'
                        ? 'bg-white text-gray-900 shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Projections ({projections.length})
                  </button>
                </div>
              ) : (
                <div className="flex bg-gray-100 p-1 rounded-lg border border-gray-200 text-xs">
                  <button
                    type="button"
                    data-testid="view-by-requirement-btn"
                    onClick={() => setFindingsView('byRequirement')}
                    className={`px-3 py-1 rounded-md font-medium transition ${
                      findingsView === 'byRequirement'
                        ? 'bg-white text-gray-900 shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Requirements ({data?.requirementRevisions.length ?? 0})
                  </button>
                  <button
                    type="button"
                    data-testid="view-all-findings-btn"
                    onClick={() => setFindingsView('all')}
                    className={`px-3 py-1 rounded-md font-medium transition ${
                      findingsView === 'all'
                        ? 'bg-white text-gray-900 shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    All Findings ({data?.findings.length ?? 0})
                  </button>
                  <button
                    type="button"
                    data-testid="view-projections-btn"
                    onClick={() => setFindingsView('projections')}
                    className={`px-3 py-1 rounded-md font-medium transition ${
                      findingsView === 'projections'
                        ? 'bg-white text-gray-900 shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Projections ({projections.length})
                  </button>
                </div>
              )}

              <Link
                href={`/handoff${handoffQuery ? `?${handoffQuery}` : ''}`}
                data-testid="engineering-handoff-nav-link"
                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-medium transition shadow-xs flex items-center gap-1"
                title="View story dependency graph and engineering handoff bundle"
              >
                <span>Engineering Handoff</span>
                <span>→</span>
              </Link>

              <button
                type="button"
                data-testid="refresh-btn"
                onClick={refresh}
                className="p-1.5 text-gray-500 hover:text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-50"
                title="Refresh State"
              >
                ↻
              </button>

              <ActorIdentity actorId={actorId} />
            </div>
          </div>
        </div>

        {/* Integrated Discovery Readiness Summary Bar */}
        {isIntegratedMode && (
          <div
            data-testid="integrated-readiness-bar"
            className="bg-slate-900 text-white border-b border-slate-800"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-slate-400">Session:</span>
                <span className="font-mono text-slate-200">{activeSessionId ?? 'None'}</span>
                {readiness && (
                  <>
                    <span
                      data-testid="header-readiness-pill"
                      className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                        readiness.status === 'ready'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : readiness.status === 'ready-with-advisories'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-red-500/20 text-red-300 border border-red-500/40'
                      }`}
                    >
                      {readiness.status === 'ready'
                        ? 'Ready'
                        : readiness.status === 'ready-with-advisories'
                          ? 'Ready with Advisories'
                          : `Blocked (${readiness.blockers.length})`}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-medium">
                      {readiness.designSummary.designMode === 'design-first'
                        ? 'Design-First'
                        : 'No-Design Path'}
                    </span>
                    <code className="font-mono text-[11px] text-slate-400">
                      digest:{readiness.readinessInputDigest.slice(0, 12)}
                    </code>
                  </>
                )}
              </div>
              <button
                type="button"
                data-testid="header-freeze-baseline-btn"
                onClick={() => handleSelectIntegratedTab('readiness')}
                className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded font-semibold"
              >
                {readiness?.recommendedBaselineAction === 'freeze-successor'
                  ? 'Freeze Successor Baseline'
                  : 'Freeze Baseline'}
              </button>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
          {/* Stale Source Evidence Banner (non-destructive) */}
          {data?.sourceStaleness?.isStale && (
            <div
              data-testid="review-stale-sources-banner"
              className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 shadow-xs"
            >
              <div className="font-semibold text-amber-900">
                Stale Source Evidence Detected ({data.sourceStaleness.staleReferenceCount} reference
                {data.sourceStaleness.staleReferenceCount === 1 ? '' : 's'})
              </div>
              <p className="mt-1 text-amber-800">
                One or more candidate requirements or findings reference superseded or archived
                source revisions. Approved baselines remain intact and unchanged.
              </p>
              <ul className="mt-2 space-y-1 font-mono text-[11px]">
                {data.sourceStaleness.staleInputs.map((stale) => (
                  <li key={`${stale.sourceId}-${stale.referencedRevisionId}`}>
                    <span className="font-semibold">{stale.sourceTitle ?? stale.sourceId}</span> (
                    {stale.cause}): referenced{' '}
                    <span className="underline">{stale.referencedRevisionId}</span>
                    {stale.activeRevisionId ? ` -> active ${stale.activeRevisionId}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Error Banners */}
          {error && <ErrorBanner error={error} onReload={refresh} />}

          {mutationError && (
            <ErrorBanner
              error={mutationError}
              onDismiss={clearMutationError}
              onReload={async () => {
                clearMutationError();
                await refresh();
              }}
            />
          )}

          {isIntegratedMode && integratedTab === 'discovery' ? (
            <DiscoveryContextPanel
              sessions={sessions}
              activeSession={sessionDetail?.session ?? null}
              latestJob={sessionDetail?.latestJob ?? null}
              jobAttempts={sessionDetail?.attempts ?? []}
              readiness={readiness}
              busy={discoveryBusy}
              error={discoveryError}
              onSelectSession={(sid) => {
                setActiveSessionId(sid);
                void loadDiscoveryState(sid);
              }}
              onStartDiscovery={handleStartDiscovery}
              onReopenScope={handleReopenScope}
              onCancelJob={handleCancelJob}
              onResumeJob={handleResumeJob}
              onRefresh={() => {
                void loadDiscoveryState(activeSessionId);
                void refresh();
              }}
            />
          ) : isIntegratedMode && integratedTab === 'decisions' ? (
            activeSessionId && productId ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between bg-white border border-gray-200 rounded-xl p-4">
                  <div>
                    <h2 className="text-sm font-bold text-gray-900">
                      Founder Decision Queue &amp; Iterative Reconciliation
                    </h2>
                    <p className="text-xs text-gray-500">
                      Resolve material decisions, then reconcile them into canonical requirement
                      revisions.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="reconcile-discovery-decisions-btn"
                    disabled={reconcilingDecisions}
                    onClick={handleReconcileDecisions}
                    className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {reconcilingDecisions ? 'Reconciling...' : 'Reconcile Decisions'}
                  </button>
                </div>
                <FounderDecisionQueue
                  productId={productId}
                  initiativeId={initiativeId}
                  sessionId={activeSessionId}
                  proposals={proposals}
                  historicalProposals={historicalProposals}
                  remediationPaths={remediationPaths}
                  decisionReadiness={decisionReadiness}
                  founderDecisions={founderDecisions}
                  generatingProposals={generatingProposals}
                  onGenerateProposals={handleGenerateProposals}
                  onRefreshQueue={async () => {
                    await loadDiscoveryState(activeSessionId);
                    await refresh();
                  }}
                />
              </div>
            ) : (
              <div className="p-8 text-center text-gray-500 bg-white border border-gray-200 rounded-xl">
                Start or select a discovery session first.
              </div>
            )
          ) : isIntegratedMode && integratedTab === 'readiness' ? (
            <DiscoveryReadinessPanel
              readiness={readiness}
              loading={readinessLoading}
              error={readinessError}
              availableBaselines={availableBaselines}
              canFreeze={Boolean(auth.actor && auth.actor.actorType === 'human')}
              isFreezing={isFreezingBaseline}
              freezeError={freezeError}
              onRefresh={() => {
                void loadDiscoveryState(activeSessionId);
              }}
              onNavigateToTab={handleSelectIntegratedTab}
              onSelectBaseline={(bId) => {
                selectBaseline(bId);
                handleSelectIntegratedTab('byRequirement');
              }}
              onFreezeBaseline={handleFreezeDiscoveryBaseline}
            />
          ) : status === 'loading' && !data ? (
            <div
              data-testid="review-loading"
              className="p-12 text-center text-gray-500 font-medium"
            >
              Loading requirements review state...
            </div>
          ) : findingsView === 'projections' ? (
            <ProjectionsPanel
              baselineId={activeBaselineId}
              projections={projections}
              selectedProjectionId={selectedProjectionId}
              actorId={actorId}
              onSelectProjection={selectProjection}
              onGenerateProjection={handleGenerateProjection}
              onRefreshWorkspace={refresh}
              onNavigateToRequirement={handleNavigateToRequirement}
              onNavigateToFinding={handleNavigateToFinding}
            />
          ) : findingsView === 'all' ? (
            <AllFindingsPanel
              allFindings={data?.findings ?? []}
              lineageIndex={revisionRequirementIndex}
              actorId={actorId}
              onDisposition={handleFindingDisposition}
              onReopen={handleFindingReopen}
              onNavigateToProjection={handleNavigateToProjection}
              onNavigateToRequirement={handleNavigateToRequirement}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Pane: Requirement List */}
              <div className="lg:col-span-4 sticky top-20">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Requirements List
                  </span>
                  <span
                    data-testid="requirements-count"
                    className="text-xs text-gray-400 font-mono"
                  >
                    {data?.requirementRevisions.length ?? 0} total
                  </span>
                </div>
                <RequirementList
                  revisions={data?.requirementRevisions ?? []}
                  selectedRequirementId={selectedRequirementId}
                  onSelect={selectRequirement}
                  onAcceptGroup={isIntegratedMode ? handleAcceptGroup : undefined}
                />
              </div>

              {/* Right Pane: Requirement Detail */}
              <div className="lg:col-span-8">
                {selectedRequirement ? (
                  <RequirementDetail
                    revision={selectedRequirement}
                    baselineId={activeBaselineId}
                    evidenceByKey={evidenceByKey}
                    findings={findingsForSelectedRequirement}
                    historyRecords={historyForSelectedReq}
                    actorId={actorId}
                    onAccept={handleAccept}
                    onReject={handleReject}
                    onResolve={handleResolve}
                    onRevise={handleRevise}
                    onFindingDisposition={handleFindingDisposition}
                    onFindingReopen={handleFindingReopen}
                    onNavigateToProjection={handleNavigateToProjection}
                    onNavigateToRequirement={handleNavigateToRequirement}
                  />
                ) : (
                  <div
                    data-testid="no-requirement-selected"
                    className="bg-white border border-gray-200 rounded-xl p-12 text-center text-gray-500"
                  >
                    Select a requirement from the list to inspect details and perform
                    reconciliation.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Create Successor Baseline Modal */}
          {isCreatingBaseline && (
            <CreateBaselineModal
              currentBaselineId={activeBaselineId}
              requirementRevisions={data?.requirementRevisions ?? []}
              findings={data?.findings ?? []}
              actorId={actorId}
              onSubmit={handleCreateBaseline}
              onCancel={closeCreateBaselineModal}
            />
          )}
        </div>
      </div>
    </FounderWorkflowShell>
  );
}
