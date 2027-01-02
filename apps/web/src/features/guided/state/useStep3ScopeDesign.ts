'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  EpicCompilationCandidateDetailResponseDto,
  FounderWorkflowStatusResponseDto,
  InitiativeDto,
  ProductDto,
  RoadmapEpicDto
} from '@solutions-studio/contracts';
import { startEpicCompilation } from '../../epic/api/epicCompilationApi';
import {
  buildPrepopulatedScreenRows,
  type PrepopulatedScreenRow
} from '../../epic/state/designReconciliationHelpers';
import { setActiveRequestScope } from '../../review/api/client';
import { startRoadmapGeneration } from '../../roadmap/api/roadmapApi';
import type { DirectEpicCreatedResult } from '../../roadmap/components/DirectEpicModal';
import { approveAndGenerateStep3Stories } from './step3ApprovalRunner';
import { confirmStep3DesignScreen, resolveStep3BlockerAction } from './step3BlockerActions';
import { EMPTY_STEP3_DATA, fetchStep3Data, type Step3LoadedData } from './step3DataLoader';
import {
  buildStep3StartCompilationInput,
  prepareOrResumeStep3Plan,
  selectRoadmapEpicAndStart,
  startDirectEpicAndCompile
} from './step3PlanActions';
import { useStep3Polling } from './step3Polling';
import {
  deriveStep3BlockerItems,
  deriveStep3PlanningStages,
  deriveStep3ReadinessState,
  extractStep3TechnicalDetails,
  type Step3BlockerItem
} from './step3ScopeDesign';

export interface UseStep3ScopeDesignParams {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly sessionId?: string;
  readonly candidateId?: string;
  readonly baselineId?: string;
  readonly products: readonly ProductDto[];
  readonly initiatives: readonly InitiativeDto[];
  readonly workflowStatus?: FounderWorkflowStatusResponseDto;
  readonly onStateChanged: () => Promise<void> | void;
  readonly onScopeSelected: (initiativeId: string, candidateId?: string) => void;
  readonly onAdvanceToStep4: (candidateId: string, initiativeId?: string) => void;
}

export function useStep3ScopeDesign(params: UseStep3ScopeDesignParams) {
  const {
    productId,
    initiativeId,
    sessionId,
    candidateId,
    baselineId,
    products,
    initiatives,
    workflowStatus,
    onStateChanged,
    onScopeSelected,
    onAdvanceToStep4
  } = params;

  const [data, setData] = useState<Step3LoadedData>(EMPTY_STEP3_DATA);
  const [resolvedCandidateId, setResolvedCandidateId] = useState<string | undefined>(candidateId);

  const {
    roadmapRevision,
    selections,
    repositories,
    detail,
    proposals,
    designArtifactId,
    designRevisionId,
    designAssets,
    screensMetadata,
    confirmedScreens
  } = data;

  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | undefined>(undefined);
  const [actionError, setActionError] = useState<string | undefined>(undefined);
  const [busyKey, setBusyKey] = useState<string | undefined>(undefined);
  const [roadmapJob, setRoadmapJob] = useState<
    { readonly id: string; readonly status: string } | undefined
  >(undefined);
  const [showDirectEpicModal, setShowDirectEpicModal] = useState(false);
  const [showEpicPickerOverride, setShowEpicPickerOverride] = useState(false);
  const [pollingHalted, setPollingHalted] = useState(false);

  const loadSeqRef = useRef(0);
  const initialScopeRef = useRef({ initiativeId, baselineId, sessionId });

  useEffect(() => {
    setResolvedCandidateId(candidateId);
  }, [candidateId]);

  const effectiveInitiativeId = initiativeId ?? workflowStatus?.initiativeId;
  const activeSessionId = sessionId ?? workflowStatus?.discoveryRoadmap.latestSessionId;
  const activeCandidateId =
    resolvedCandidateId ?? candidateId ?? workflowStatus?.epicDelivery.candidateId;

  const activeProduct = useMemo(
    () => products.find((p) => p.id === productId),
    [products, productId]
  );
  const isReadOnly = Boolean(
    activeProduct && (activeProduct.lifecycleState === 'ARCHIVED' || activeProduct.isLegacy)
  );
  const activeRepos = useMemo(
    () => repositories.filter((r) => r.status === 'ACTIVE'),
    [repositories]
  );

  useEffect(() => {
    setActiveRequestScope(
      productId && effectiveInitiativeId
        ? { productId, initiativeId: effectiveInitiativeId }
        : productId
          ? { productId }
          : undefined
    );
  }, [productId, effectiveInitiativeId]);

  const loadStep3Data = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    if (!productId) {
      setData(EMPTY_STEP3_DATA);
      return;
    }

    setLoading(true);
    setLoadError(undefined);
    setPollingHalted(false);
    try {
      const loaded = await fetchStep3Data({
        productId,
        initiativeId: effectiveInitiativeId,
        candidateId: activeCandidateId,
        sessionId: activeSessionId
      });
      if (seq !== loadSeqRef.current) return;
      if (loaded.resolvedCandidateId) setResolvedCandidateId(loaded.resolvedCandidateId);
      setData(loaded);
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setLoadError(err instanceof Error ? err.message : 'Unable to load Step 3 planning data.');
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [productId, effectiveInitiativeId, activeCandidateId, activeSessionId]);

  useEffect(() => {
    void loadStep3Data();
    return () => {
      loadSeqRef.current += 1;
    };
  }, [loadStep3Data]);

  const isCompilationInFlight =
    !pollingHalted &&
    Boolean(
      detail &&
      (detail.candidate.lifecycleStatus === 'queued' ||
        detail.candidate.lifecycleStatus === 'running' ||
        detail.job.status === 'queued' ||
        detail.job.status === 'running')
    );
  const isRoadmapJobActive =
    !pollingHalted &&
    Boolean(roadmapJob && (roadmapJob.status === 'queued' || roadmapJob.status === 'running'));

  const updateDetail = useCallback(
    (nextDetail: EpicCompilationCandidateDetailResponseDto | undefined) => {
      setData((prev) => ({ ...prev, detail: nextDetail }));
    },
    []
  );

  const { compilationElapsedSeconds, roadmapElapsedSeconds } = useStep3Polling({
    productId,
    initiativeId: effectiveInitiativeId,
    candidateId: activeCandidateId,
    roadmapJobId: roadmapJob?.id,
    isRoadmapJobActive,
    isCompilationInFlight,
    onRoadmapJobUpdate: setRoadmapJob,
    onDetailUpdate: updateDetail,
    onSettled: loadStep3Data,
    onPollingError: (msg) => {
      setPollingHalted(true);
      setActionError(msg);
    }
  });

  const screenRows: readonly PrepopulatedScreenRow[] = useMemo(
    () =>
      buildPrepopulatedScreenRows({
        assets: designAssets,
        screensMetadata,
        reconciledScreens: detail?.latestVisualIntentContract?.screens
      }),
    [designAssets, screensMetadata, detail?.latestVisualIntentContract?.screens]
  );

  const hasAttachedDesigns = screenRows.length > 0;
  const allScreensConfirmed =
    !hasAttachedDesigns ||
    screenRows.every(
      (row) => confirmedScreens.has(row.screenId) || confirmedScreens.has(row.observationId)
    );

  const stages = useMemo(
    () => deriveStep3PlanningStages(detail, hasAttachedDesigns),
    [detail, hasAttachedDesigns]
  );
  const blockerItems = useMemo(() => deriveStep3BlockerItems(detail), [detail]);
  const readiness = useMemo(
    () =>
      deriveStep3ReadinessState({
        detail,
        isInFlight: isCompilationInFlight || busyKey === 'prepare' || busyKey === 'approve',
        isReadOnly,
        hasAttachedDesigns,
        allScreensConfirmed
      }),
    [detail, isCompilationInFlight, busyKey, isReadOnly, hasAttachedDesigns, allScreensConfirmed]
  );
  const technicalDetails = useMemo(
    () =>
      extractStep3TechnicalDetails(detail, {
        artifactId: designArtifactId,
        revisionId: designRevisionId
      }),
    [detail, designArtifactId, designRevisionId]
  );

  const buildStartCompilationInput = useCallback(
    (opts: {
      readonly targetInitiativeId: string;
      readonly targetMode: 'registered-execution' | 'greenfield-planning-only';
      readonly targetRepositoryId?: string;
      readonly selectionId?: string;
      readonly initiativeSlug?: string;
    }) =>
      buildStep3StartCompilationInput({
        ...opts,
        initialScope: initialScopeRef.current,
        initiatives,
        activeRepos,
        productSlug: activeProduct?.slug,
        hasAttachedDesigns
      }),
    [initiatives, activeRepos, activeProduct?.slug, hasAttachedDesigns]
  );

  const runBusyAction = async (
    key: string,
    fallbackError: string,
    action: () => Promise<void>,
    opts?: { readonly resetPolling?: boolean }
  ) => {
    setActionError(undefined);
    if (opts?.resetPolling) setPollingHalted(false);
    setBusyKey(key);
    try {
      await action();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : fallbackError);
    } finally {
      setBusyKey(undefined);
    }
  };

  const handleGenerateFeaturePlan = () => {
    if (!productId || isReadOnly) return;
    return runBusyAction(
      'generate-roadmap',
      'Failed to generate feature plan.',
      async () => {
        const res = await startRoadmapGeneration(productId, {});
        setRoadmapJob({ id: res.jobId, status: res.status });
      },
      { resetPolling: true }
    );
  };

  const handleSelectRoadmapEpic = (epic: RoadmapEpicDto) => {
    if (!productId || !roadmapRevision || isReadOnly) return;
    return runBusyAction(`epic:${epic.id}`, 'Unable to select this epic.', async () => {
      const started = await selectRoadmapEpicAndStart({
        productId,
        roadmapRevision,
        selections,
        epic,
        buildStartInput: buildStartCompilationInput
      });
      setShowEpicPickerOverride(false);
      setResolvedCandidateId(started.candidateId);
      onScopeSelected(started.initiativeId, started.candidateId);
      await onStateChanged();
    });
  };

  const handleDirectEpicCreated = (result: DirectEpicCreatedResult) => {
    if (!productId) return;
    setShowDirectEpicModal(false);
    setShowEpicPickerOverride(false);
    return runBusyAction('direct-epic', 'Failed to start direct feature plan.', async () => {
      const nextCandidateId = await startDirectEpicAndCompile({
        productId,
        initiativeId: result.initiative.id,
        initiativeSlug: result.initiative.slug,
        selectedRepositoryId: result.initiative.selectedRepositoryId,
        mode: result.mode,
        buildStartInput: buildStartCompilationInput
      });
      setResolvedCandidateId(nextCandidateId);
      onScopeSelected(result.initiative.id, nextCandidateId);
      await onStateChanged();
    });
  };

  const handlePrepareOrResumePlan = () => {
    if (!productId || !effectiveInitiativeId || isReadOnly) return;
    return runBusyAction(
      'prepare',
      'Unable to prepare plan.',
      async () => {
        if (!activeCandidateId || !detail) {
          const started = await startEpicCompilation(
            productId,
            effectiveInitiativeId,
            buildStartCompilationInput({
              targetInitiativeId: effectiveInitiativeId,
              targetMode:
                activeRepos.length > 0 ? 'registered-execution' : 'greenfield-planning-only'
            })
          );
          setResolvedCandidateId(started.candidate.id);
          onScopeSelected(effectiveInitiativeId, started.candidate.id);
          await loadStep3Data();
          return;
        }
        await prepareOrResumeStep3Plan({
          productId,
          initiativeId: effectiveInitiativeId,
          candidateId: activeCandidateId,
          detail,
          readiness,
          hasAttachedDesigns
        });
        await loadStep3Data();
        await onStateChanged();
      },
      { resetPolling: true }
    );
  };

  const handleResolveBlocker = (
    item: Step3BlockerItem,
    action: 'accept' | 'verify' | 'dismiss',
    customNote?: string
  ) => {
    if (
      !productId ||
      !effectiveInitiativeId ||
      !activeCandidateId ||
      !detail?.latestSharedSolutionDesign
    ) {
      return;
    }
    const revisionId = detail.latestSharedSolutionDesign.id;
    return runBusyAction(item.id, 'Unable to save your decision.', async () => {
      await resolveStep3BlockerAction({
        productId,
        initiativeId: effectiveInitiativeId,
        candidateId: activeCandidateId,
        revisionId,
        sessionId: activeSessionId,
        proposals,
        item,
        action,
        customNote
      });
      await loadStep3Data();
      await onStateChanged();
    });
  };

  const handleConfirmDesignScreen = (
    row: PrepopulatedScreenRow,
    matched: boolean,
    note?: string
  ) => {
    if (!productId || !effectiveInitiativeId || !activeCandidateId) return;
    return runBusyAction(
      `screen:${row.screenId}`,
      'Unable to save screen confirmation.',
      async () => {
        await confirmStep3DesignScreen({
          productId,
          initiativeId: effectiveInitiativeId,
          candidateId: activeCandidateId,
          designArtifactId,
          designRevisionId,
          detail,
          row,
          matched,
          note
        });
        setData((prev) => ({
          ...prev,
          confirmedScreens: new Set([...prev.confirmedScreens, row.screenId, row.observationId])
        }));
        await loadStep3Data();
        await onStateChanged();
      }
    );
  };

  const handleApproveAndGenerateStories = async () => {
    if (!productId || !effectiveInitiativeId || !activeCandidateId || !detail) return;
    setActionError(undefined);
    setBusyKey('approve');
    try {
      const result = await approveAndGenerateStep3Stories({
        productId,
        initiativeId: effectiveInitiativeId,
        candidateId: activeCandidateId,
        initialDetail: detail
      });
      updateDetail(result.updatedDetail);
      if (!result.completed) {
        setActionError(result.blockerMessage);
        return;
      }
      await onStateChanged();
      onAdvanceToStep4(activeCandidateId, effectiveInitiativeId);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to approve design and generate stories.'
      );
      try {
        await loadStep3Data();
        await onStateChanged();
      } catch {
        // Preserve primary actionError if secondary refresh fails
      }
    } finally {
      setBusyKey(undefined);
    }
  };

  return {
    effectiveInitiativeId,
    activeSessionId,
    activeCandidateId,
    isReadOnly,
    roadmapRevision,
    repositories,
    detail,
    proposals,
    designArtifactId,
    designRevisionId,
    screenRows,
    confirmedScreens,
    hasAttachedDesigns,
    stages,
    blockerItems,
    readiness,
    technicalDetails,
    loading,
    loadError,
    actionError,
    busyKey,
    isCompilationInFlight,
    compilationElapsedSeconds,
    isRoadmapJobActive,
    roadmapElapsedSeconds,
    showDirectEpicModal,
    setShowDirectEpicModal,
    showEpicPickerOverride,
    setShowEpicPickerOverride,
    loadStep3Data,
    handleGenerateFeaturePlan,
    handleSelectRoadmapEpic,
    handleDirectEpicCreated,
    handlePrepareOrResumePlan,
    handleResolveBlocker,
    handleConfirmDesignScreen,
    handleApproveAndGenerateStories
  };
}
