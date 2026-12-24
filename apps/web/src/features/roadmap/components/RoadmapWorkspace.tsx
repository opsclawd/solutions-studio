'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  FeatureDependencyEdgeDto,
  FeatureInventoryWithRevisionsDto,
  FeatureOverlapCandidateDto,
  FeaturePriorityWithRevisionsDto,
  InitiativeDto,
  InitiativeSelectionRecordDto,
  ProductBusinessGoalDto,
  ProductRoadmapDto,
  RegisteredRepositoryDto,
  RoadmapApprovalAuditRecordDto,
  RoadmapEpicDto,
  RoadmapRevisionDto,
  RoadmapStalenessReportDto
} from '@solutions-studio/contracts';
import { getProductDetail } from '../../products/api/productsApi';
import { listRepositories } from '../../products/api/repositoriesApi';
import { FounderWorkflowShell } from '../../workflow/components/FounderWorkflowShell';
import { buildScopedWorkflowUrl } from '../../workflow/routes';
import { ApiError, setActiveRequestScope } from '../../review/api/client';
import {
  approveRoadmapRevision,
  createBusinessGoal,
  createWishListSource,
  deferFeaturePriority,
  editRoadmapRevision,
  getProductBackgroundJob,
  getProductRoadmap,
  getRoadmapStaleness,
  listBusinessGoals,
  listDependencyEdges,
  listFeatureOverlaps,
  listFeaturePriorities,
  listFeatures,
  listRoadmapApprovalAudits,
  listRoadmapRevisions,
  listRoadmapSelections,
  overridePriorityOrder,
  selectRoadmapEpicInitiative,
  startFeatureExtraction,
  startPrioritization,
  startRoadmapGeneration,
  transitionFeatureLifecycle
} from '../api/roadmapApi';
import { DirectEpicModal } from './DirectEpicModal';
import { EpicSelectionModal } from './EpicSelectionModal';
import { PriorityGoalsTab } from './PriorityGoalsTab';
import { ProposedRoadmapTab } from './ProposedRoadmapTab';
import { RoadmapEditModal } from './RoadmapEditModal';
import { RoadmapHistoryTab } from './RoadmapHistoryTab';
import { WishListInventoryTab } from './WishListInventoryTab';

export interface RoadmapWorkspaceProps {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly initialTab?: string;
}

type WorkspaceTab = 'inventory' | 'priorities' | 'roadmap' | 'history';

function ignoreNotFound<T>(promise: Promise<T>, fallback: T): Promise<T> {
  return promise.catch((err: unknown) => {
    if (err instanceof ApiError && (err.statusCode === 404 || err.code.endsWith('_NOT_FOUND'))) {
      return fallback;
    }
    throw err;
  });
}

async function pollJobUntilDone(productId: string, jobId: string): Promise<void> {
  for (let i = 0; i < 60; i++) {
    const { job } = await getProductBackgroundJob(productId, jobId);
    if (job.status === 'succeeded') return;
    if (job.status === 'failed' || job.status === 'cancelled') {
      throw new Error(`Background job ${jobId} ${job.status}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for background job ${jobId}`);
}

export function RoadmapWorkspace({ productId, initiativeId, initialTab }: RoadmapWorkspaceProps) {
  const router = useRouter();
  const [activeTab, setActiveTabState] = useState<WorkspaceTab>(
    initialTab === 'priorities' || initialTab === 'roadmap' || initialTab === 'history'
      ? initialTab
      : 'inventory'
  );
  const setActiveTab = useCallback(
    (tab: WorkspaceTab) => {
      setActiveTabState(tab);
      if (productId) {
        router.replace(buildScopedWorkflowUrl('/roadmap', { productId, initiativeId, tab }));
      }
    },
    [initiativeId, productId, router]
  );
  const [loading, setLoading] = useState(true);
  const [busyMessage, setBusyMessage] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [successMessage, setSuccessMessage] = useState<string | undefined>(undefined);

  // Core product state
  const [repositories, setRepositories] = useState<readonly RegisteredRepositoryDto[]>([]);
  const [initiatives, setInitiatives] = useState<readonly InitiativeDto[]>([]);

  // Tab 1: Wish list & Feature Inventory
  const [wishTitle, setWishTitle] = useState('Founder Wish List');
  const [wishContent, setWishContent] = useState('');
  const [features, setFeatures] = useState<readonly FeatureInventoryWithRevisionsDto[]>([]);
  const [overlaps, setOverlaps] = useState<readonly FeatureOverlapCandidateDto[]>([]);

  // Tab 2: Priorities & Goals
  const [goals, setGoals] = useState<readonly ProductBusinessGoalDto[]>([]);
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalDesc, setNewGoalDesc] = useState('');
  const [priorities, setPriorities] = useState<readonly FeaturePriorityWithRevisionsDto[]>([]);
  const [edges, setEdges] = useState<readonly FeatureDependencyEdgeDto[]>([]);

  // Tab 3 & 4: Roadmap, Staleness, Audits & Selections
  const [roadmap, setRoadmap] = useState<ProductRoadmapDto | undefined>(undefined);
  const [activeRevision, setActiveRevision] = useState<RoadmapRevisionDto | undefined>(undefined);
  const [pendingRevision, setPendingRevision] = useState<RoadmapRevisionDto | undefined>(undefined);
  const [revisions, setRevisions] = useState<readonly RoadmapRevisionDto[]>([]);
  const [staleness, setStaleness] = useState<RoadmapStalenessReportDto | undefined>(undefined);
  const [approvals, setApprovals] = useState<readonly RoadmapApprovalAuditRecordDto[]>([]);
  const [selections, setSelections] = useState<readonly InitiativeSelectionRecordDto[]>([]);

  // Modals & Inline Forms
  const [showDirectEpicModal, setShowDirectEpicModal] = useState(false);
  const [editingRevision, setEditingRevision] = useState<RoadmapRevisionDto | undefined>(undefined);
  const [editEpicsDraft, setEditEpicsDraft] = useState<RoadmapEpicDto[]>([]);
  const [editChangeSummary, setEditChangeSummary] = useState('');

  const [approvalRationale, setApprovalRationale] = useState('');
  const [selectingEpic, setSelectingEpic] = useState<RoadmapEpicDto | undefined>(undefined);
  const [selectionMode, setSelectionMode] = useState<'create' | 'reuse'>('create');
  const [reuseInitiativeId, setReuseInitiativeId] = useState('');
  const [selectionName, setSelectionName] = useState('');
  const [selectionRationale, setSelectionRationale] = useState('');

  const displayRevision = pendingRevision ?? activeRevision;

  const refreshAll = useCallback(async () => {
    if (!productId) {
      setLoading(false);
      return;
    }
    setActiveRequestScope({ productId });
    setLoading(true);
    setError(undefined);
    try {
      const [
        detailRes,
        reposRes,
        featRes,
        overlapRes,
        goalRes,
        prioRes,
        edgeRes,
        revRes,
        auditRes,
        selRes
      ] = await Promise.all([
        getProductDetail(productId),
        listRepositories(productId, { includeArchived: false }),
        ignoreNotFound(listFeatures(productId), { features: [] }),
        ignoreNotFound(listFeatureOverlaps(productId), { overlaps: [] }),
        ignoreNotFound(listBusinessGoals(productId), { goals: [] }),
        ignoreNotFound(listFeaturePriorities(productId), { priorities: [] }),
        ignoreNotFound(listDependencyEdges(productId), { edges: [] }),
        ignoreNotFound(listRoadmapRevisions(productId), { revisions: [] }),
        ignoreNotFound(listRoadmapApprovalAudits(productId), { approvals: [] }),
        ignoreNotFound(listRoadmapSelections(productId), { selections: [] })
      ]);

      setInitiatives(detailRes.initiatives);
      setRepositories(reposRes.repositories);
      setFeatures(featRes.features);
      setOverlaps(overlapRes.overlaps);
      setGoals(goalRes.goals);
      setPriorities(prioRes.priorities);
      setEdges(edgeRes.edges);
      setRevisions(revRes.revisions);
      setApprovals(auditRes.approvals);
      setSelections(selRes.selections);

      try {
        const rm = await getProductRoadmap(productId);
        setRoadmap(rm.roadmap);
        setActiveRevision(rm.activeRevision);
        setPendingRevision(rm.pendingRevision);
        const revForStaleness = rm.pendingRevision ?? rm.activeRevision;
        if (revForStaleness) {
          const st = await getRoadmapStaleness(productId, revForStaleness.id);
          setStaleness(st.staleness);
        }
      } catch (err) {
        if (err instanceof ApiError && err.code === 'ROADMAP_NOT_FOUND') {
          setRoadmap(undefined);
          setActiveRevision(undefined);
          setPendingRevision(undefined);
          setStaleness(undefined);
        } else {
          throw err;
        }
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? `${err.code}: ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Failed to load roadmap workspace'
      );
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleImportWishList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId || !wishContent.trim()) return;
    setError(undefined);
    setSuccessMessage(undefined);
    setBusyMessage('Importing wish list & extracting features...');
    try {
      await createWishListSource(productId, {
        title: wishTitle.trim() || 'Founder Wish List',
        content: wishContent.trim()
      });
      const extractRes = await startFeatureExtraction(productId, {});
      await pollJobUntilDone(productId, extractRes.jobId);
      setWishContent('');
      await refreshAll();
      setSuccessMessage('Wish list imported and feature inventory extracted.');
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    } finally {
      setBusyMessage(undefined);
    }
  };

  const handleFeatureTransition = async (
    feature: FeatureInventoryWithRevisionsDto,
    targetState: 'accepted' | 'deferred'
  ) => {
    if (!productId) return;
    setError(undefined);
    setBusyMessage(`Updating feature '${feature.activeRevision.title}'...`);
    try {
      await transitionFeatureLifecycle(productId, feature.item.id, {
        action: targetState === 'accepted' ? 'accept' : 'defer',
        expectedVersion: feature.item.version
      });
      await refreshAll();
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    } finally {
      setBusyMessage(undefined);
    }
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId || !newGoalTitle.trim() || !newGoalDesc.trim()) return;
    setError(undefined);
    setBusyMessage('Saving business goal...');
    try {
      await createBusinessGoal(productId, {
        title: newGoalTitle.trim(),
        description: newGoalDesc.trim(),
        targetOutcome: newGoalDesc.trim(),
        importance: 'primary',
        rank: goals.length + 1
      });
      setNewGoalTitle('');
      setNewGoalDesc('');
      await refreshAll();
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    } finally {
      setBusyMessage(undefined);
    }
  };

  const handleRunPrioritization = async () => {
    if (!productId) return;
    setError(undefined);
    setBusyMessage('Running feature prioritization...');
    try {
      const res = await startPrioritization(productId, {});
      await pollJobUntilDone(productId, res.jobId);
      await refreshAll();
      setSuccessMessage('Feature prioritization completed.');
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    } finally {
      setBusyMessage(undefined);
    }
  };

  const handleMovePriority = async (index: number, direction: -1 | 1) => {
    if (!productId) return;
    const ordered = [...priorities].sort(
      (a, b) => (a.activeRevision.proposedRank ?? 999) - (b.activeRevision.proposedRank ?? 999)
    );
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= ordered.length) return;
    const swapped = [...ordered];
    const tmp = swapped[index]!;
    swapped[index] = swapped[targetIdx]!;
    swapped[targetIdx] = tmp;

    setError(undefined);
    setBusyMessage('Updating priority order...');
    try {
      await overridePriorityOrder(productId, {
        overrides: swapped.map((p, idx) => ({
          featureId: p.record.featureId,
          priorityTier: p.activeRevision.priorityTier,
          proposedRank: idx + 1,
          expectedVersion: p.record.version,
          rationale: 'Founder priority order adjustment'
        })),
        changeSummary: 'Founder priority order adjustment'
      });
      await refreshAll();
      setSuccessMessage('Priority order updated.');
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    } finally {
      setBusyMessage(undefined);
    }
  };

  const handleDeferPriority = async (featureId: string) => {
    if (!productId) return;
    setError(undefined);
    setBusyMessage('Deferring feature...');
    try {
      await deferFeaturePriority(productId, featureId, {
        rationale: 'Founder deferred feature during priority review'
      });
      await refreshAll();
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    } finally {
      setBusyMessage(undefined);
    }
  };

  const handleGenerateRoadmap = async () => {
    if (!productId) return;
    setError(undefined);
    setSuccessMessage(undefined);
    setBusyMessage('Generating proposed roadmap...');
    try {
      const res = await startRoadmapGeneration(productId, {});
      await pollJobUntilDone(productId, res.jobId);
      await refreshAll();
      setActiveTab('roadmap');
      setSuccessMessage('Proposed roadmap generated (AI advisory).');
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    } finally {
      setBusyMessage(undefined);
    }
  };

  const openEditModal = (rev: RoadmapRevisionDto) => {
    setEditingRevision(rev);
    setEditEpicsDraft([...rev.epics].sort((a, b) => a.sequenceOrder - b.sequenceOrder));
    setEditChangeSummary('Founder updated epic sequence and target repository');
  };

  const handleSaveRoadmapEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId || !editingRevision || !roadmap) return;
    setError(undefined);
    setBusyMessage('Saving founder-revised roadmap...');
    try {
      const normalizedEpics = editEpicsDraft.map((epic, idx) => ({
        ...epic,
        sequenceOrder: idx + 1
      }));
      await editRoadmapRevision(productId, editingRevision.id, {
        epics: normalizedEpics,
        unassignedFeatures: editingRevision.unassignedFeatures,
        epicDependencies: editingRevision.epicDependencies,
        changeSummary: editChangeSummary.trim() || 'Founder revised roadmap',
        expectedVersion: roadmap.version
      });
      setEditingRevision(undefined);
      await refreshAll();
      setSuccessMessage('Saved new immutable founder-revised roadmap revision.');
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    } finally {
      setBusyMessage(undefined);
    }
  };

  const handleApproveRevision = async (rev: RoadmapRevisionDto) => {
    if (!productId) return;
    setError(undefined);
    setBusyMessage(`Approving roadmap revision #${rev.revisionNumber}...`);
    try {
      await approveRoadmapRevision(productId, rev.id, {
        expectedContentDigest: rev.contentDigest,
        expectedGraphDigest: rev.graphDigest,
        ...(approvalRationale.trim() ? { rationale: approvalRationale.trim() } : {}),
        changeSummary: `Founder approved revision ${rev.revisionNumber}`
      });
      setApprovalRationale('');
      await refreshAll();
      setSuccessMessage('Roadmap revision approved and recorded in audit log.');
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    } finally {
      setBusyMessage(undefined);
    }
  };

  const handleSelectEpicSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId || !activeRevision || !selectingEpic) return;
    setError(undefined);
    setBusyMessage(`Selecting epic '${selectingEpic.title}'...`);
    try {
      const res = await selectRoadmapEpicInitiative(
        productId,
        activeRevision.id,
        selectingEpic.id,
        {
          mode: selectionMode,
          ...(selectionMode === 'reuse' && reuseInitiativeId
            ? { existingInitiativeId: reuseInitiativeId }
            : {}),
          ...(selectionMode === 'create' && selectionName.trim()
            ? { name: selectionName.trim() }
            : {}),
          expectedContentDigest: activeRevision.contentDigest,
          ...(selectionRationale.trim() ? { rationale: selectionRationale.trim() } : {})
        }
      );
      setSelectingEpic(undefined);
      setSelectionName('');
      setSelectionRationale('');
      await refreshAll();
      setSuccessMessage(
        `Scoped initiative '${res.initiative.name}' pinned to roadmap revision #${activeRevision.revisionNumber}.`
      );
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    } finally {
      setBusyMessage(undefined);
    }
  };

  if (!productId) {
    return (
      <FounderWorkflowShell currentView="roadmap">
        <div className="max-w-3xl mx-auto p-8 text-center">
          <h1 className="text-xl font-bold text-gray-900">Select a Product Workspace</h1>
          <p className="text-sm text-gray-600 mt-2">
            Open a product from the Products home page to manage its roadmap.
          </p>
          <Link
            href="/"
            className="mt-4 inline-block px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-lg"
          >
            Go to Products
          </Link>
        </div>
      </FounderWorkflowShell>
    );
  }

  return (
    <FounderWorkflowShell currentView="roadmap" productId={productId} initiativeId={initiativeId}>
      <div className="bg-white border-b border-gray-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-gray-900">Roadmap &amp; Initiative Selection</h1>
            {roadmap && (
              <span
                data-testid="roadmap-authority-badge"
                className={`px-2.5 py-0.5 text-[11px] font-bold rounded uppercase ${
                  roadmap.authority === 'founder-approved'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {roadmap.authority === 'founder-approved' ? 'FOUNDER APPROVED' : 'AI ADVISORY'}
              </span>
            )}
          </div>
          {displayRevision && (
            <p className="text-xs text-gray-500 mt-1" data-testid="roadmap-revision-summary">
              Active/Draft Revision #{displayRevision.revisionNumber} (
              {displayRevision.revisionOrigin}) · Content Digest:{' '}
              <code>{displayRevision.contentDigest.slice(0, 12)}...</code>
              {roadmap?.approvedRevisionId && ` · Approved Rev ID: ${roadmap.approvedRevisionId}`}
            </p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            data-testid="roadmap-direct-epic-btn"
            onClick={() => setShowDirectEpicModal(true)}
            className="px-3 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-lg hover:bg-amber-700"
          >
            Direct One-Off Epic
          </button>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Roadmap workspace sections"
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'));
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
        className="bg-white border-b border-gray-200 px-6 flex items-center gap-6 text-xs font-semibold"
      >
        {(
          [
            ['inventory', '1. Wish List & Inventory'],
            ['priorities', '2. Priorities & Goals'],
            ['roadmap', '3. Proposed Roadmap'],
            ['history', '4. History & Approvals']
          ] as const
        ).map(([tabKey, label]) => (
          <button
            key={tabKey}
            type="button"
            role="tab"
            aria-selected={activeTab === tabKey}
            data-testid={`roadmap-tab-${tabKey}`}
            onClick={() => setActiveTab(tabKey)}
            className={`py-3 border-b-2 transition ${
              activeTab === tabKey
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <main className="max-w-6xl w-full mx-auto p-6 space-y-6 flex-1">
        {staleness?.isStale && (
          <div
            data-testid="roadmap-staleness-banner"
            className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs space-y-1"
          >
            <div className="font-bold">Roadmap Revision #{staleness.revisionNumber} is Stale</div>
            <ul className="list-disc list-inside space-y-0.5">
              {staleness.reasons.map((r, idx) => (
                <li key={idx}>
                  [{r.kind}] {r.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        {busyMessage && (
          <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200 text-xs text-indigo-800 font-medium">
            {busyMessage}
          </div>
        )}

        {error && (
          <div
            data-testid="roadmap-error-banner"
            className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
          >
            {error}
          </div>
        )}

        {successMessage && (
          <div
            data-testid="roadmap-success-banner"
            className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800"
          >
            {successMessage}
          </div>
        )}

        {loading ? (
          <div className="p-8 text-center text-xs text-gray-500">Loading roadmap workspace...</div>
        ) : (
          <>
            {activeTab === 'inventory' && (
              <WishListInventoryTab
                wishTitle={wishTitle}
                wishContent={wishContent}
                features={features}
                overlaps={overlaps}
                busyMessage={busyMessage}
                onWishTitleChange={setWishTitle}
                onWishContentChange={setWishContent}
                onImportWishList={handleImportWishList}
                onFeatureTransition={handleFeatureTransition}
                onContinueToPriorities={() => setActiveTab('priorities')}
              />
            )}

            {activeTab === 'priorities' && (
              <PriorityGoalsTab
                goals={goals}
                newGoalTitle={newGoalTitle}
                newGoalDesc={newGoalDesc}
                priorities={priorities}
                edges={edges}
                features={features}
                busyMessage={busyMessage}
                onNewGoalTitleChange={setNewGoalTitle}
                onNewGoalDescChange={setNewGoalDesc}
                onCreateGoal={handleCreateGoal}
                onRunPrioritization={handleRunPrioritization}
                onGenerateRoadmap={handleGenerateRoadmap}
                onMovePriority={handleMovePriority}
                onDeferPriority={handleDeferPriority}
              />
            )}

            {activeTab === 'roadmap' && (
              <ProposedRoadmapTab
                productId={productId}
                displayRevision={displayRevision}
                staleness={staleness}
                selections={selections}
                approvalRationale={approvalRationale}
                busyMessage={busyMessage}
                onApprovalRationaleChange={setApprovalRationale}
                onGenerateRoadmap={handleGenerateRoadmap}
                onOpenEditModal={openEditModal}
                onApproveRevision={handleApproveRevision}
                onOpenSelectEpicModal={(epic) => {
                  setSelectingEpic(epic);
                  setSelectionName(epic.title);
                  setSelectionMode('create');
                }}
              />
            )}

            {activeTab === 'history' && (
              <RoadmapHistoryTab
                productId={productId}
                revisions={revisions}
                approvals={approvals}
                selections={selections}
              />
            )}
          </>
        )}
      </main>

      {editingRevision && (
        <RoadmapEditModal
          editingRevision={editingRevision}
          editEpicsDraft={editEpicsDraft}
          editChangeSummary={editChangeSummary}
          onUpdateEpicsDraft={setEditEpicsDraft}
          onChangeSummaryChange={setEditChangeSummary}
          onClose={() => setEditingRevision(undefined)}
          onSubmit={handleSaveRoadmapEdit}
        />
      )}

      {selectingEpic && (
        <EpicSelectionModal
          selectingEpic={selectingEpic}
          initiatives={initiatives}
          selectionMode={selectionMode}
          reuseInitiativeId={reuseInitiativeId}
          selectionName={selectionName}
          selectionRationale={selectionRationale}
          onSelectionModeChange={setSelectionMode}
          onReuseInitiativeIdChange={setReuseInitiativeId}
          onSelectionNameChange={setSelectionName}
          onSelectionRationaleChange={setSelectionRationale}
          onClose={() => setSelectingEpic(undefined)}
          onSubmit={handleSelectEpicSubmit}
        />
      )}

      {showDirectEpicModal && (
        <DirectEpicModal
          productId={productId}
          repositories={repositories}
          onClose={() => setShowDirectEpicModal(false)}
          onCreated={(res) => {
            setShowDirectEpicModal(false);
            const targetPath = res.mode === 'greenfield-planning-only' ? '/epic' : '/discovery';
            router.push(
              buildScopedWorkflowUrl(targetPath, {
                productId,
                initiativeId: res.initiative.id,
                ...(res.mode === 'greenfield-planning-only'
                  ? { mode: 'greenfield-planning-only' }
                  : {})
              })
            );
          }}
        />
      )}
    </FounderWorkflowShell>
  );
}
