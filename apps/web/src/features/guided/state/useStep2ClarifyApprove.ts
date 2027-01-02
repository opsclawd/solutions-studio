'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BackgroundJobDto,
  CandidateFindingDto,
  ClarificationProposalDto,
  DecisionQueueReadinessSummaryDto,
  DiscoverySessionDto,
  FounderWorkflowStatusResponseDto,
  ProductDto,
  RequirementRevisionDto,
  RequirementsBaselineDto
} from '@solutions-studio/contracts';
import {
  getDiscoverySession,
  listDiscoveryProposals,
  listDiscoverySessions,
  recordFounderDecision
} from '../../discovery/api/discoveryApi';
import { createBaseline, listBaselines } from '../../review/api/baselinesApi';
import { ApiError, setActiveRequestScope } from '../../review/api/client';
import {
  acceptRequirement,
  rejectRequirement,
  resolveRequirement,
  reviseRequirement
} from '../../review/api/mutations';
import { getReviewState } from '../../review/api/reviewStateApi';
import { useNonOverlappingPolling } from '../../shared/useNonOverlappingPolling';
import type { Step2QuestionAnswerPayload } from '../components/Step2QuestionsSection';
import {
  deriveStep2QuestionsState,
  deriveStep2ReadinessState,
  deriveStep2RequirementsState,
  resolveCurrentBaseline,
  type Step2RequirementFilter
} from './step2ClarifyApprove';

export interface UseStep2ClarifyApproveParams {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly sessionId?: string;
  readonly baselineId?: string;
  readonly actorId?: string;
  readonly products: readonly ProductDto[];
  readonly workflowStatus?: FounderWorkflowStatusResponseDto;
  readonly onStateChanged: () => Promise<void> | void;
  readonly onAdvanceToStep3: (baselineId?: string) => void;
}

function getScopeInitiativeId(scope?: DiscoverySessionDto['scope']): string | undefined {
  return scope?.kind === 'initiative' ? scope.initiativeId : undefined;
}

export function useStep2ClarifyApprove({
  productId,
  initiativeId,
  sessionId,
  baselineId,
  actorId,
  products,
  workflowStatus,
  onStateChanged,
  onAdvanceToStep3
}: UseStep2ClarifyApproveParams) {
  const [activeSession, setActiveSession] = useState<DiscoverySessionDto | undefined>(undefined);
  const [latestJob, setLatestJob] = useState<BackgroundJobDto | undefined>(undefined);
  const [proposals, setProposals] = useState<readonly ClarificationProposalDto[]>([]);
  const [decisionReadiness, setDecisionReadiness] = useState<
    DecisionQueueReadinessSummaryDto | undefined
  >(undefined);
  const [revisions, setRevisions] = useState<readonly RequirementRevisionDto[]>([]);
  const [findings, setFindings] = useState<readonly CandidateFindingDto[]>([]);
  const [baselines, setBaselines] = useState<readonly RequirementsBaselineDto[]>([]);
  const [filter, setFilter] = useState<Step2RequirementFilter>('needs-review');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | undefined>(undefined);
  const [busyProposalId, setBusyProposalId] = useState<string | undefined>(undefined);
  const [questionConflict, setQuestionConflict] = useState<string | undefined>(undefined);
  const [questionError, setQuestionError] = useState<string | undefined>(undefined);
  const [busyRevisionId, setBusyRevisionId] = useState<string | undefined>(undefined);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [requirementError, setRequirementError] = useState<string | undefined>(undefined);
  const [locking, setLocking] = useState(false);
  const [lockError, setLockError] = useState<string | undefined>(undefined);
  const [jobElapsedSeconds, setJobElapsedSeconds] = useState(0);

  const loadSeqRef = useRef(0);

  const effectiveInitiativeId =
    initiativeId ?? workflowStatus?.initiativeId ?? getScopeInitiativeId(activeSession?.scope);
  const activeSessionId =
    sessionId ?? activeSession?.id ?? workflowStatus?.discoveryRoadmap.latestSessionId;
  const hasScope = Boolean(productId && effectiveInitiativeId);

  const activeProduct = useMemo(
    () => products.find((p) => p.id === productId),
    [products, productId]
  );
  const isReadOnly = Boolean(
    activeProduct && (activeProduct.lifecycleState === 'ARCHIVED' || activeProduct.isLegacy)
  );

  useEffect(() => {
    setActiveRequestScope(
      productId && effectiveInitiativeId
        ? { productId, initiativeId: effectiveInitiativeId }
        : undefined
    );
  }, [productId, effectiveInitiativeId]);

  const loadStep2Data = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    if (!productId) {
      setActiveSession(undefined);
      setLatestJob(undefined);
      setProposals([]);
      setDecisionReadiness(undefined);
      setRevisions([]);
      setFindings([]);
      setBaselines([]);
      setLoadError(undefined);
      return;
    }

    setLoading(true);
    setLoadError(undefined);
    try {
      let resolvedSessionId = sessionId ?? workflowStatus?.discoveryRoadmap.latestSessionId;
      let resolvedInitiativeId = initiativeId ?? workflowStatus?.initiativeId;

      if (!resolvedSessionId) {
        const sessionsRes = await listDiscoverySessions(
          productId,
          resolvedInitiativeId ? { initiativeId: resolvedInitiativeId } : undefined
        );
        if (seq !== loadSeqRef.current) return;
        const newestSession = sessionsRes.sessions[0];
        resolvedSessionId = newestSession?.id;
        resolvedInitiativeId = resolvedInitiativeId ?? getScopeInitiativeId(newestSession?.scope);
      }

      if (resolvedSessionId) {
        const [sessionDetail, proposalsRes] = await Promise.all([
          getDiscoverySession(productId, resolvedSessionId, resolvedInitiativeId),
          listDiscoveryProposals(productId, resolvedSessionId, resolvedInitiativeId)
        ]);
        if (seq !== loadSeqRef.current) return;
        setActiveSession(sessionDetail.session);
        setLatestJob(sessionDetail.latestJob);
        setProposals(proposalsRes.proposals);
        setDecisionReadiness(proposalsRes.decisionReadiness ?? sessionDetail.decisionReadiness);
        resolvedInitiativeId =
          resolvedInitiativeId ?? getScopeInitiativeId(sessionDetail.session.scope);
      } else {
        setActiveSession(undefined);
        setLatestJob(undefined);
        setProposals([]);
        setDecisionReadiness(undefined);
      }

      if (productId && resolvedInitiativeId) {
        setActiveRequestScope({ productId, initiativeId: resolvedInitiativeId });
        const [reviewState, baselinesList] = await Promise.all([getReviewState(), listBaselines()]);
        if (seq !== loadSeqRef.current) return;
        setRevisions(reviewState.requirementRevisions);
        setFindings(reviewState.findings);
        setBaselines(baselinesList);
      } else {
        setActiveRequestScope(undefined);
        setRevisions([]);
        setFindings([]);
        setBaselines([]);
      }
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load clarification questions and requirements.'
      );
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [
    productId,
    initiativeId,
    sessionId,
    workflowStatus?.initiativeId,
    workflowStatus?.discoveryRoadmap.latestSessionId
  ]);

  useEffect(() => {
    void loadStep2Data();
    return () => {
      loadSeqRef.current += 1;
    };
  }, [loadStep2Data]);

  const hasActiveJob = latestJob?.status === 'queued' || latestJob?.status === 'running';

  useNonOverlappingPolling({
    enabled: Boolean(productId && activeSessionId && hasActiveJob),
    intervalMs: 2000,
    poll: loadStep2Data
  });

  useEffect(() => {
    if (!hasActiveJob) {
      setJobElapsedSeconds(0);
      return;
    }
    const timer = setInterval(() => {
      setJobElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [hasActiveJob]);

  async function approveOrResolveRequirement(
    revision: RequirementRevisionDto,
    rationale: string
  ): Promise<void> {
    const actorPayload = actorId ? { actorId } : {};
    if (revision.reviewState === 'PENDING') {
      const accepted = await acceptRequirement(revision.id, {
        rationale,
        ...actorPayload
      });
      if (accepted.resolutionState !== 'CLEAR') {
        await resolveRequirement(accepted.id, {
          rationale,
          ...actorPayload
        });
      }
      return;
    }
    if (revision.reviewState === 'ACCEPTED' && revision.resolutionState !== 'CLEAR') {
      await resolveRequirement(revision.id, {
        rationale,
        ...actorPayload
      });
    }
  }

  async function handleAnswerProposal(
    proposal: ClarificationProposalDto,
    payload: Step2QuestionAnswerPayload
  ): Promise<void> {
    if (!productId || !activeSessionId) return;
    setBusyProposalId(proposal.id);
    setQuestionConflict(undefined);
    setQuestionError(undefined);
    try {
      await recordFounderDecision(
        productId,
        activeSessionId,
        proposal.id,
        {
          action: payload.action,
          expectedVersion: proposal.version,
          expectedInputDigest: proposal.inputDigest,
          ...(payload.selectedAlternativeId
            ? { selectedAlternativeId: payload.selectedAlternativeId }
            : {}),
          ...(payload.modifiedDecisionContent
            ? { modifiedDecisionContent: payload.modifiedDecisionContent }
            : {}),
          rationale: payload.rationale
        },
        effectiveInitiativeId
      );
      await loadStep2Data();
      await onStateChanged();
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.code === 'CONCURRENCY_CONFLICT' || err.code === 'STALE_CLARIFICATION_PROPOSAL')
      ) {
        setQuestionConflict(
          'This question was updated since it loaded. Refresh to view the latest version.'
        );
      } else {
        setQuestionError(
          err instanceof Error ? err.message : 'Unable to save your decision. Please try again.'
        );
      }
    } finally {
      setBusyProposalId(undefined);
    }
  }

  async function handleApproveRequirement(revision: RequirementRevisionDto): Promise<void> {
    if (!hasScope) return;
    setBusyRevisionId(revision.id);
    setRequirementError(undefined);
    try {
      await approveOrResolveRequirement(
        revision,
        'Approved requirement in Guided Clarify & Approve'
      );
      await loadStep2Data();
      await onStateChanged();
    } catch (err) {
      setRequirementError(
        err instanceof Error ? err.message : 'Unable to approve this requirement.'
      );
    } finally {
      setBusyRevisionId(undefined);
    }
  }

  async function handleBulkApproveReady(
    readyRevisions: readonly RequirementRevisionDto[],
    rationale: string
  ): Promise<void> {
    if (!hasScope || readyRevisions.length === 0) return;
    setBulkBusy(true);
    setRequirementError(undefined);
    try {
      const failures: string[] = [];
      for (const rev of readyRevisions) {
        try {
          await approveOrResolveRequirement(rev, rationale);
        } catch (err) {
          failures.push(err instanceof Error ? err.message : rev.id);
        }
      }
      await loadStep2Data();
      await onStateChanged();
      if (failures.length > 0) {
        setRequirementError(
          `Approved ${readyRevisions.length - failures.length} of ${readyRevisions.length} requirements. ${failures[0]}`
        );
      }
    } catch (err) {
      setRequirementError(
        err instanceof Error ? err.message : 'Unable to approve ready requirements.'
      );
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleAdjustRequirement(
    revision: RequirementRevisionDto,
    input: { readonly statement: string; readonly rationale: string }
  ): Promise<boolean> {
    if (!hasScope) return false;
    setBusyRevisionId(revision.id);
    setRequirementError(undefined);
    try {
      await reviseRequirement(revision.id, {
        statement: input.statement,
        rationale: input.rationale,
        ...(actorId ? { actorId } : {})
      });
      await loadStep2Data();
      await onStateChanged();
      return true;
    } catch (err) {
      setRequirementError(
        err instanceof Error ? err.message : 'Unable to update this requirement.'
      );
      return false;
    } finally {
      setBusyRevisionId(undefined);
    }
  }

  async function handleRejectRequirement(
    revision: RequirementRevisionDto,
    rationale: string
  ): Promise<boolean> {
    if (!hasScope || revision.reviewState !== 'PENDING') return false;
    setBusyRevisionId(revision.id);
    setRequirementError(undefined);
    try {
      await rejectRequirement(revision.id, {
        rationale,
        ...(actorId ? { actorId } : {})
      });
      await loadStep2Data();
      await onStateChanged();
      return true;
    } catch (err) {
      setRequirementError(
        err instanceof Error ? err.message : 'Unable to remove this requirement.'
      );
      return false;
    } finally {
      setBusyRevisionId(undefined);
    }
  }

  const questionsState = deriveStep2QuestionsState(proposals, decisionReadiness);
  const requirementsState = deriveStep2RequirementsState(revisions, findings, filter);
  const currentBaseline = resolveCurrentBaseline(baselines, baselineId);
  const readiness = deriveStep2ReadinessState({
    isReadOnly,
    hasScope,
    hasActiveJob,
    blockingQuestionsCount: questionsState.blockingCount,
    approvedEligible: requirementsState.approvedEligible,
    needsReviewCount: requirementsState.counts.needsReview,
    currentBaseline
  });

  async function handleLockAndContinue(): Promise<void> {
    if (!readiness.canLockAndContinue || !productId || !effectiveInitiativeId) return;
    setLocking(true);
    setLockError(undefined);
    try {
      let lockedBaselineId = currentBaseline?.id;
      if (readiness.needsBaselineUpdate) {
        const created = await createBaseline({
          requirementRevisions: [...readiness.sortedApprovedRevisionIds],
          ...(actorId ? { createdBy: actorId } : {}),
          ...(currentBaseline
            ? {
                supersedesBaselineId: currentBaseline.id,
                supersessionRationale: 'Updated approved requirements baseline in Guided Step 2'
              }
            : {}),
          ...(activeSessionId ? { sessionId: activeSessionId } : {})
        });
        lockedBaselineId = created.id;
      }
      await onStateChanged();
      onAdvanceToStep3(lockedBaselineId);
    } catch (err) {
      setLockError(
        err instanceof Error
          ? err.message
          : 'Unable to lock requirements baseline. Try opening the Advanced View to resolve open findings.'
      );
    } finally {
      setLocking(false);
    }
  }

  return {
    effectiveInitiativeId,
    activeSessionId,
    hasScope,
    isReadOnly,
    hasActiveJob,
    jobElapsedSeconds,
    loading,
    loadError,
    proposals,
    decisionReadiness,
    revisions,
    findings,
    filter,
    setFilter,
    busyProposalId,
    questionConflict,
    questionError,
    busyRevisionId,
    bulkBusy,
    requirementError,
    locking,
    lockError,
    currentBaseline,
    readiness,
    loadStep2Data,
    handleAnswerProposal,
    handleApproveRequirement,
    handleBulkApproveReady,
    handleAdjustRequirement,
    handleRejectRequirement,
    handleLockAndContinue
  };
}
