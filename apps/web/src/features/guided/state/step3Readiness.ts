import type {
  EpicCompilationCandidateDetailResponseDto,
  EpicCompilationLifecycleStatusDto
} from '@solutions-studio/contracts';
import { deriveStep3BlockerItems } from './step3Blockers';

export interface Step3ReadinessState {
  readonly canApproveAndGenerate: boolean;
  readonly disabledHint?: string;
  readonly needsPrepare: boolean;
  readonly needsResume: boolean;
  readonly needsRetry: boolean;
  readonly isAllApproved: boolean;
}

const AUTO_REFRESHABLE_SPEC_REASONS = new Set([
  'DECISION_REVISIONS_CHANGED',
  'CONFIRMED_DESIGN_OBSERVATIONS_CHANGED'
]);

export const PAUSED_LIFECYCLE_STATUSES = new Set<EpicCompilationLifecycleStatusDto>([
  'waiting-for-decision',
  'waiting-for-design',
  'waiting-for-bootstrap-evidence'
]);

export function isAutoRefreshableBehavioralSpecStaleness(
  detail?: EpicCompilationCandidateDetailResponseDto
): boolean {
  const spec = detail?.latestBehavioralSpec;
  const staleness = detail?.behavioralSpecStaleness;
  if (!spec || spec.status === 'APPROVED' || !staleness?.isStale) {
    return false;
  }
  if (staleness.reasons.length === 0) {
    return false;
  }
  const allReasonsAutoRefreshable = staleness.reasons.every((r) =>
    AUTO_REFRESHABLE_SPEC_REASONS.has(r.code)
  );
  if (!allReasonsAutoRefreshable) {
    return false;
  }
  const blockers = detail.behavioralSpecReadiness?.blockers ?? [];
  return blockers.every((b) => b.code === 'STALE_SPEC_INPUTS');
}

export function deriveStep3ReadinessState(params: {
  readonly detail?: EpicCompilationCandidateDetailResponseDto;
  readonly isInFlight: boolean;
  readonly isReadOnly: boolean;
  readonly hasAttachedDesigns: boolean;
  readonly allScreensConfirmed: boolean;
}): Step3ReadinessState {
  const { detail, isInFlight, isReadOnly, hasAttachedDesigns, allScreensConfirmed } = params;

  if (isReadOnly) {
    return {
      canApproveAndGenerate: false,
      disabledHint: 'This product is archived or legacy and is read-only.',
      needsPrepare: false,
      needsResume: false,
      needsRetry: false,
      isAllApproved: false
    };
  }

  if (!detail) {
    return {
      canApproveAndGenerate: false,
      disabledHint: 'Select an epic or prepare a plan to continue.',
      needsPrepare: true,
      needsResume: false,
      needsRetry: false,
      isAllApproved: false
    };
  }

  const lifecycle = detail.candidate.lifecycleStatus;
  if (isInFlight || lifecycle === 'queued' || lifecycle === 'running') {
    return {
      canApproveAndGenerate: false,
      disabledHint: 'Planning is still running. Please wait a moment.',
      needsPrepare: false,
      needsResume: false,
      needsRetry: false,
      isAllApproved: false
    };
  }

  if (lifecycle === 'failed') {
    return {
      canApproveAndGenerate: false,
      disabledHint: 'Planning hit an issue. Retry the plan to continue.',
      needsPrepare: false,
      needsResume: false,
      needsRetry: true,
      isAllApproved: false
    };
  }

  if (PAUSED_LIFECYCLE_STATUSES.has(lifecycle)) {
    return {
      canApproveAndGenerate: false,
      disabledHint: 'Planning is paused waiting for input. Resume the plan to continue.',
      needsPrepare: false,
      needsResume: true,
      needsRetry: false,
      isAllApproved: false
    };
  }

  const spec = detail.latestBehavioralSpec;
  const foundation = detail.latestArchitectureFoundation;
  const solution = detail.latestSharedSolutionDesign;
  const visualContract = detail.latestVisualIntentContract;

  if (!spec || !foundation || !solution) {
    return {
      canApproveAndGenerate: false,
      disabledHint: 'Click "Prepare Plan" to finish all planning stages first.',
      needsPrepare: true,
      needsResume: false,
      needsRetry: false,
      isAllApproved: false
    };
  }

  if (spec.status !== 'APPROVED') {
    const autoRefreshable = isAutoRefreshableBehavioralSpecStaleness(detail);
    if (detail.behavioralSpecStaleness?.isStale && !autoRefreshable) {
      return {
        canApproveAndGenerate: false,
        disabledHint:
          'Your scope plan needs a quick refresh before approval. Click "Prepare Plan".',
        needsPrepare: true,
        needsResume: false,
        needsRetry: false,
        isAllApproved: false
      };
    }
    if (detail.behavioralSpecReadiness?.isReadyForApproval === false && !autoRefreshable) {
      const firstBlocker = detail.behavioralSpecReadiness.blockers[0]?.message;
      return {
        canApproveAndGenerate: false,
        disabledHint:
          firstBlocker ?? 'Resolve remaining scope blockers in Advanced View before approving.',
        needsPrepare: false,
        needsResume: false,
        needsRetry: false,
        isAllApproved: false
      };
    }
  }

  if (foundation.status !== 'APPROVED') {
    if (detail.architectureFoundationStaleness?.isStale) {
      return {
        canApproveAndGenerate: false,
        disabledHint: 'Technical foundation is out of date. Click "Prepare Plan" to refresh it.',
        needsPrepare: true,
        needsResume: false,
        needsRetry: false,
        isAllApproved: false
      };
    }
    if (detail.architectureFoundationReadiness?.isReadyForApproval === false) {
      const firstBlocker = detail.architectureFoundationReadiness.blockers[0];
      return {
        canApproveAndGenerate: false,
        disabledHint:
          firstBlocker ??
          'Technical foundation has unresolved blockers. Open in Advanced View to review.',
        needsPrepare: false,
        needsResume: false,
        needsRetry: false,
        isAllApproved: false
      };
    }
  }

  if (solution.status !== 'APPROVED') {
    const blockers = deriveStep3BlockerItems(detail);
    if (blockers.length > 0) {
      return {
        canApproveAndGenerate: false,
        disabledHint: `Resolve ${blockers.length} Action Needed ${blockers.length === 1 ? 'item' : 'items'} above before continuing.`,
        needsPrepare: false,
        needsResume: false,
        needsRetry: false,
        isAllApproved: false
      };
    }
    if (detail.sharedSolutionDesignStaleness?.isStale) {
      return {
        canApproveAndGenerate: false,
        disabledHint: 'Solution plan is out of date. Click "Prepare Plan" to refresh it.',
        needsPrepare: true,
        needsResume: false,
        needsRetry: false,
        isAllApproved: false
      };
    }
    if (detail.sharedSolutionDesignReadiness?.isReadyForApproval === false) {
      const firstBlocker = detail.sharedSolutionDesignReadiness.blockers[0];
      return {
        canApproveAndGenerate: false,
        disabledHint: firstBlocker
          ? `${firstBlocker} Open in Advanced View to resolve.`
          : 'Solution plan has unresolved technical blockers. Open in Advanced View to resolve.',
        needsPrepare: false,
        needsResume: false,
        needsRetry: false,
        isAllApproved: false
      };
    }
  }

  if (hasAttachedDesigns && visualContract?.status !== 'APPROVED') {
    const visualReport = detail.visualIntentContractLiveReport;
    const contractReady =
      Boolean(visualReport?.exists) &&
      !visualReport?.isStale &&
      (visualReport?.openFindingsCount ?? 0) === 0 &&
      (visualReport?.readinessBlockerMessages.length ?? 0) === 0;
    const screensReady =
      allScreensConfirmed &&
      (visualReport?.openFindingsCount ?? 0) === 0 &&
      (visualReport?.readinessBlockerMessages.length ?? 0) === 0;

    if (!contractReady && !screensReady) {
      return {
        canApproveAndGenerate: false,
        disabledHint:
          visualReport?.readinessBlockerMessages[0] ??
          'Confirm your attached UI design screens above before continuing.',
        needsPrepare: false,
        needsResume: false,
        needsRetry: false,
        isAllApproved: false
      };
    }
  }

  const isAllApproved =
    spec.status === 'APPROVED' &&
    foundation.status === 'APPROVED' &&
    solution.status === 'APPROVED' &&
    (!hasAttachedDesigns || !visualContract || visualContract.status === 'APPROVED');

  return {
    canApproveAndGenerate: true,
    needsPrepare: false,
    needsResume: false,
    needsRetry: false,
    isAllApproved
  };
}
