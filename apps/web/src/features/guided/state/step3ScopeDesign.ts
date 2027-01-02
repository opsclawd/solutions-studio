import type {
  EpicCompilationCandidateDetailResponseDto,
  EpicCompilationLifecycleStatusDto
} from '@solutions-studio/contracts';
import {
  deriveStep3ReadinessState,
  isAutoRefreshableBehavioralSpecStaleness,
  PAUSED_LIFECYCLE_STATUSES,
  type Step3ReadinessState
} from './step3Readiness';
import {
  deriveStep3BlockerItems,
  type Step3BlockerItem,
  type Step3BlockerKind,
  type Step3BlockerTechnicalMeta
} from './step3Blockers';

export {
  deriveStep3BlockerItems,
  deriveStep3ReadinessState,
  isAutoRefreshableBehavioralSpecStaleness,
  type Step3BlockerItem,
  type Step3BlockerKind,
  type Step3BlockerTechnicalMeta,
  type Step3ReadinessState
};

export type Step3PlanningStageId =
  'scope-spec' | 'technical-foundation' | 'design-alignment' | 'solution-plan';

export type Step3PlanningStageStatus =
  'completed' | 'in-progress' | 'action-required' | 'pending' | 'skipped';

export interface Step3PlanningStage {
  readonly id: Step3PlanningStageId;
  readonly stepNumber: number;
  readonly title: string;
  readonly description: string;
  readonly status: Step3PlanningStageStatus;
  readonly statusLabel: string;
}

export interface Step3TechnicalDetails {
  readonly candidateId: string;
  readonly jobId: string;
  readonly lifecycleStatus: EpicCompilationLifecycleStatusDto;
  readonly targetMode: string;
  readonly behavioralSpecRevision?: number;
  readonly behavioralSpecDigest?: string;
  readonly architectureFoundationRevision?: number;
  readonly architectureFoundationDigest?: string;
  readonly visualIntentContractRevision?: number;
  readonly sharedSolutionDesignRevision?: number;
  readonly sharedSolutionDesignDigest?: string;
  readonly engineeringDecisionIds: readonly string[];
  readonly pinnedDesignPackageId?: string;
  readonly pinnedDesignRevisionId?: string;
}

const SLUG_PATTERN = /^[a-z0-9][a-z0-9._-]{0,119}$/;

export function deriveProspectiveRepositorySlug(
  initiativeSlug?: string,
  productSlug?: string
): string {
  const raw = (initiativeSlug || productSlug || '').trim().toLowerCase();
  const sanitized = raw
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[^a-z0-9]+/, '')
    .slice(0, 120);
  if (sanitized && SLUG_PATTERN.test(sanitized)) {
    return sanitized;
  }
  return 'greenfield-app';
}

export function extractHydratedConfirmedScreenKeys(
  detail?: EpicCompilationCandidateDetailResponseDto,
  attachedScreenIds?: readonly string[]
): ReadonlySet<string> {
  const confirmed = new Set<string>();
  if (!detail) {
    return confirmed;
  }

  for (const obs of detail.latestBehavioralSpec?.pinnedInputs.confirmedDesignObservations ?? []) {
    if (obs.screenId) confirmed.add(obs.screenId);
    if (obs.observationId) confirmed.add(obs.observationId);
  }

  const contract = detail.latestVisualIntentContract;
  if (contract) {
    for (const screen of contract.screens) {
      const hasFounderConfirmation = screen.sourceReferences.some(
        (ref) => ref.evidenceKind === 'founder-confirmed-observation'
      );
      if (hasFounderConfirmation) {
        confirmed.add(screen.screenId);
      }
    }

    if (contract.status === 'APPROVED' && !detail.visualIntentContractLiveReport?.isStale) {
      for (const screen of contract.screens) {
        confirmed.add(screen.screenId);
      }
      for (const screenId of attachedScreenIds ?? []) {
        confirmed.add(screenId);
      }
    }
  }

  return confirmed;
}

export function deriveStep3PlanningStages(
  detail?: EpicCompilationCandidateDetailResponseDto,
  hasAttachedDesigns = false
): readonly Step3PlanningStage[] {
  const lifecycle = detail?.candidate.lifecycleStatus;
  const isRunning = lifecycle === 'queued' || lifecycle === 'running';
  const isPaused = lifecycle ? PAUSED_LIFECYCLE_STATUSES.has(lifecycle) : false;
  const isFailed = lifecycle === 'failed';

  const spec = detail?.latestBehavioralSpec;
  const specAutoRefreshable = isAutoRefreshableBehavioralSpecStaleness(detail);
  const specHasBlockingIssues =
    Boolean(spec) &&
    spec?.status !== 'APPROVED' &&
    !specAutoRefreshable &&
    (Boolean(detail?.behavioralSpecStaleness?.isStale) ||
      detail?.behavioralSpecReadiness?.isReadyForApproval === false);

  const scopeStatus: Step3PlanningStageStatus =
    spec?.status === 'APPROVED'
      ? 'completed'
      : specHasBlockingIssues
        ? 'action-required'
        : spec
          ? 'completed'
          : isRunning
            ? 'in-progress'
            : isPaused || isFailed
              ? 'action-required'
              : 'pending';

  const foundation = detail?.latestArchitectureFoundation;
  const foundationHasIssues =
    Boolean(foundation) &&
    foundation?.status !== 'APPROVED' &&
    (Boolean(detail?.architectureFoundationStaleness?.isStale) ||
      detail?.architectureFoundationReadiness?.isReadyForApproval === false);

  const foundationStatus: Step3PlanningStageStatus =
    foundation?.status === 'APPROVED'
      ? 'completed'
      : foundationHasIssues
        ? 'action-required'
        : foundation
          ? 'completed'
          : spec && isRunning
            ? 'in-progress'
            : spec && (isPaused || isFailed)
              ? 'action-required'
              : 'pending';

  const designMode = detail?.candidate.inputManifest.designBranch.mode;
  const visualContract = detail?.latestVisualIntentContract;
  const visualReport = detail?.visualIntentContractLiveReport;
  const designSkipped = !hasAttachedDesigns && designMode === 'no-design';

  let designStatus: Step3PlanningStageStatus;
  let designLabel: string;
  if (designSkipped) {
    designStatus = 'skipped';
    designLabel = 'No UI designs attached';
  } else if (visualContract?.status === 'APPROVED' && !visualReport?.isStale) {
    designStatus = 'completed';
    designLabel = 'Approved';
  } else if (
    visualContract &&
    !visualReport?.isStale &&
    (visualReport?.openFindingsCount ?? 0) === 0 &&
    (visualReport?.readinessBlockerMessages.length ?? 0) === 0
  ) {
    designStatus = 'completed';
    designLabel = 'Ready to approve';
  } else if (visualContract || hasAttachedDesigns || lifecycle === 'waiting-for-design') {
    designStatus = isRunning ? 'in-progress' : 'action-required';
    designLabel = isRunning ? 'Checking designs…' : 'Confirm screens';
  } else {
    designStatus = foundation && isRunning ? 'in-progress' : 'pending';
    designLabel = foundation && isRunning ? 'In progress…' : 'Waiting';
  }

  const solution = detail?.latestSharedSolutionDesign;
  const blockers = deriveStep3BlockerItems(detail);
  const solutionHasIssues =
    Boolean(solution) &&
    solution?.status !== 'APPROVED' &&
    (blockers.length > 0 ||
      Boolean(detail?.sharedSolutionDesignStaleness?.isStale) ||
      detail?.sharedSolutionDesignReadiness?.isReadyForApproval === false);

  const solutionStatus: Step3PlanningStageStatus =
    solution?.status === 'APPROVED'
      ? 'completed'
      : solutionHasIssues
        ? 'action-required'
        : solution
          ? 'completed'
          : foundation && isRunning
            ? 'in-progress'
            : foundation && (isPaused || isFailed)
              ? 'action-required'
              : 'pending';

  const labelFor = (status: Step3PlanningStageStatus, approved: boolean): string => {
    if (approved) return 'Approved';
    switch (status) {
      case 'completed':
        return 'Ready to approve';
      case 'in-progress':
        return 'In progress…';
      case 'action-required':
        return 'Needs your review';
      case 'skipped':
        return 'Skipped';
      case 'pending':
        return 'Waiting';
    }
  };

  return [
    {
      id: 'scope-spec',
      stepNumber: 1,
      title: 'Scope Spec',
      description: 'Turns approved requirements into clear feature behavior.',
      status: scopeStatus,
      statusLabel: labelFor(scopeStatus, spec?.status === 'APPROVED')
    },
    {
      id: 'technical-foundation',
      stepNumber: 2,
      title: 'Technical Foundation',
      description: 'Checks architecture rules and target repository structure.',
      status: foundationStatus,
      statusLabel: labelFor(foundationStatus, foundation?.status === 'APPROVED')
    },
    {
      id: 'design-alignment',
      stepNumber: 3,
      title: 'Design Alignment',
      description: designSkipped
        ? 'No UI screenshots or design packages were attached.'
        : 'Matches attached UI screens with planned feature behavior.',
      status: designStatus,
      statusLabel: designLabel
    },
    {
      id: 'solution-plan',
      stepNumber: 4,
      title: 'Solution Plan',
      description: 'Finalizes technical choices, assumptions, and build constraints.',
      status: solutionStatus,
      statusLabel: labelFor(solutionStatus, solution?.status === 'APPROVED')
    }
  ];
}

export function extractStep3TechnicalDetails(
  detail?: EpicCompilationCandidateDetailResponseDto,
  pinnedPackage?: { readonly artifactId?: string; readonly revisionId?: string }
): Step3TechnicalDetails | undefined {
  if (!detail) {
    return undefined;
  }

  const decisionIds = new Set<string>();
  for (const decision of detail.latestSharedSolutionDesign?.designDecisions ?? []) {
    if (decision.linkedEngineeringDecisionId) {
      decisionIds.add(decision.linkedEngineeringDecisionId);
    }
  }
  for (const ref of detail.latestBehavioralSpec?.pinnedInputs.pinnedDecisionRevisions ?? []) {
    decisionIds.add(ref.id);
  }

  return {
    candidateId: detail.candidate.id,
    jobId: detail.job.id,
    lifecycleStatus: detail.candidate.lifecycleStatus,
    targetMode: detail.candidate.inputManifest.target.mode,
    ...(detail.latestBehavioralSpec
      ? {
          behavioralSpecRevision: detail.latestBehavioralSpec.revisionNumber,
          behavioralSpecDigest: detail.latestBehavioralSpec.specContentDigest
        }
      : {}),
    ...(detail.latestArchitectureFoundation
      ? {
          architectureFoundationRevision: detail.latestArchitectureFoundation.revisionNumber,
          architectureFoundationDigest: detail.latestArchitectureFoundation.foundationContentDigest
        }
      : {}),
    ...(detail.latestVisualIntentContract
      ? {
          visualIntentContractRevision: detail.latestVisualIntentContract.revisionNumber
        }
      : {}),
    ...(detail.latestSharedSolutionDesign
      ? {
          sharedSolutionDesignRevision: detail.latestSharedSolutionDesign.revisionNumber,
          sharedSolutionDesignDigest: detail.latestSharedSolutionDesign.contentDigest
        }
      : {}),
    engineeringDecisionIds: Array.from(decisionIds),
    ...(pinnedPackage?.artifactId ? { pinnedDesignPackageId: pinnedPackage.artifactId } : {}),
    ...(pinnedPackage?.revisionId ? { pinnedDesignRevisionId: pinnedPackage.revisionId } : {})
  };
}
