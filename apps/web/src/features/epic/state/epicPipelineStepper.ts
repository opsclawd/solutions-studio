import type {
  EpicCompilationBlockerCodeDto,
  EpicCompilationCandidateDetailResponseDto,
  EpicCompilationReadinessBlockerDto
} from '@solutions-studio/contracts';
import { buildScopedWorkflowUrl } from '../../workflow/routes';

export type EpicStageFilterValue =
  'all' | 'spec' | 'architecture' | 'design' | 'stories' | 'approval' | 'delivery';

export type EpicPipelineStepId =
  | 'decisions'
  | 'spec'
  | 'architecture'
  | 'shared-design'
  | 'design-reconciliation'
  | 'conditional-artifacts'
  | 'stories'
  | 'independent-review'
  | 'approval'
  | 'delivery';

export type EpicPipelineStepStatus =
  'completed' | 'action-required' | 'in-progress' | 'stale' | 'skipped' | 'pending';

export interface EpicPipelineStep {
  readonly id: EpicPipelineStepId;
  readonly label: string;
  readonly stageFilter: EpicStageFilterValue;
  readonly anchorId: string;
  readonly status: EpicPipelineStepStatus;
  readonly summary: string;
  readonly badge?: string;
}

export interface EpicNextRequiredAction {
  readonly title: string;
  readonly summary: string;
  readonly ctaLabel: string;
  readonly kind: 'scroll' | 'external';
  readonly targetAnchorId?: string;
  readonly targetStageFilter?: EpicStageFilterValue;
  readonly externalUrl?: string;
}

export interface EpicBlockerResolutionContext {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly sessionId?: string;
  readonly hasInlineDecisionQueue?: boolean;
}

export interface EpicBlockerResolutionAction {
  readonly label: string;
  readonly kind: 'scroll' | 'external';
  readonly targetAnchorId?: string;
  readonly targetStageFilter?: EpicStageFilterValue;
  readonly externalUrl?: string;
}

export interface EpicDecisionQueueStepperState {
  readonly sessionId?: string;
  readonly actionableCount: number;
  readonly totalCount: number;
  readonly isDecisionQueueClear: boolean;
}

export interface EpicPipelineStepperState {
  readonly steps: readonly EpicPipelineStep[];
  readonly nextRequiredAction: EpicNextRequiredAction;
  readonly completedCount: number;
  readonly totalCount: number;
}

type BlockerRule =
  | {
      readonly kind: 'scroll';
      readonly label: string;
      readonly targetAnchorId: string;
      readonly targetStageFilter: EpicStageFilterValue;
    }
  | {
      readonly kind: 'external';
      readonly label: string;
      readonly route: '/products' | '/knowledge' | '/review' | '/discovery';
    };

const BLOCKER_ROUTING_TABLE: Record<EpicCompilationBlockerCodeDto, BlockerRule> = {
  // External scope / repository / policy / knowledge prerequisites
  MISSING_SCOPE_APPROVAL: {
    kind: 'external',
    label: 'Resolve in Review',
    route: '/review'
  },
  STALE_SCOPE_BASELINE: {
    kind: 'external',
    label: 'Refresh Baseline in Review',
    route: '/review'
  },
  STALE_SOURCE_EVIDENCE: {
    kind: 'external',
    label: 'Refresh Sources in Knowledge',
    route: '/knowledge'
  },
  STALE_DESIGN_ARTIFACT: {
    kind: 'external',
    label: 'Update Design in Knowledge',
    route: '/knowledge'
  },
  MISSING_REQUIRED_DESIGN: {
    kind: 'external',
    label: 'Upload Design in Knowledge',
    route: '/knowledge'
  },
  INACCESSIBLE_OR_UNKNOWN_REPOSITORY: {
    kind: 'external',
    label: 'Configure Repo in Products',
    route: '/products'
  },
  STALE_REPOSITORY_SNAPSHOT: {
    kind: 'external',
    label: 'Refresh Repo Snapshot',
    route: '/products'
  },
  MISSING_APPROVED_ARCHITECTURE_POLICY: {
    kind: 'external',
    label: 'Approve Policy in Products',
    route: '/products'
  },
  STALE_ARCHITECTURE_POLICY: {
    kind: 'external',
    label: 'Update Policy in Products',
    route: '/products'
  },
  ARCHITECTURE_POLICY_CONFLICT: {
    kind: 'external',
    label: 'Resolve Policy Conflict',
    route: '/products'
  },
  INVALID_OR_STALE_POLICY_EXCEPTION: {
    kind: 'external',
    label: 'Update Policy Exception',
    route: '/products'
  },
  INAPPLICABLE_ARCHITECTURE_POLICY: {
    kind: 'external',
    label: 'Review Policy in Products',
    route: '/products'
  },

  // Inline Founder Decision Queue
  WAITING_FOR_DECISION: {
    kind: 'scroll',
    label: 'Answer Founder Decisions',
    targetAnchorId: 'epic-inline-decision-queue',
    targetStageFilter: 'all'
  },

  // Stage 1: Behavioral Spec
  BEHAVIORAL_SPEC_UNRESOLVED_FINDINGS: {
    kind: 'scroll',
    label: 'Resolve Spec Findings',
    targetAnchorId: 'epic-panel-behavioral-spec',
    targetStageFilter: 'spec'
  },
  BEHAVIORAL_SPEC_UNACCEPTED_ASSUMPTIONS: {
    kind: 'scroll',
    label: 'Review Spec Assumptions',
    targetAnchorId: 'epic-panel-behavioral-spec',
    targetStageFilter: 'spec'
  },
  BEHAVIORAL_SPEC_STALE: {
    kind: 'scroll',
    label: 'Recompile Behavioral Spec',
    targetAnchorId: 'epic-panel-behavioral-spec',
    targetStageFilter: 'spec'
  },
  BEHAVIORAL_SPEC_NOT_APPROVED: {
    kind: 'scroll',
    label: 'Approve Behavioral Spec',
    targetAnchorId: 'epic-panel-behavioral-spec',
    targetStageFilter: 'spec'
  },

  // Stage 2: Architecture Foundation & Greenfield Seed
  UNSEEDED_GREENFIELD_TARGET: {
    kind: 'scroll',
    label: 'Provide Seed Evidence',
    targetAnchorId: 'epic-panel-architecture-foundation',
    targetStageFilter: 'architecture'
  },
  WAITING_FOR_BOOTSTRAP_EVIDENCE: {
    kind: 'scroll',
    label: 'Record Bootstrap Evidence',
    targetAnchorId: 'epic-panel-architecture-foundation',
    targetStageFilter: 'architecture'
  },
  ARCHITECTURE_FOUNDATION_MISSING: {
    kind: 'scroll',
    label: 'Compile Architecture Foundation',
    targetAnchorId: 'epic-panel-architecture-foundation',
    targetStageFilter: 'architecture'
  },
  ARCHITECTURE_FOUNDATION_NOT_APPROVED: {
    kind: 'scroll',
    label: 'Approve Architecture Foundation',
    targetAnchorId: 'epic-panel-architecture-foundation',
    targetStageFilter: 'architecture'
  },
  ARCHITECTURE_FOUNDATION_STALE: {
    kind: 'scroll',
    label: 'Recompile Architecture Foundation',
    targetAnchorId: 'epic-panel-architecture-foundation',
    targetStageFilter: 'architecture'
  },
  ARCHITECTURE_FOUNDATION_UNRESOLVED_CONFLICTS: {
    kind: 'scroll',
    label: 'Resolve Architecture Conflicts',
    targetAnchorId: 'epic-panel-architecture-foundation',
    targetStageFilter: 'architecture'
  },
  GREENFIELD_SEED_EVIDENCE_UNVERIFIED: {
    kind: 'scroll',
    label: 'Verify Seed Evidence',
    targetAnchorId: 'epic-panel-architecture-foundation',
    targetStageFilter: 'architecture'
  },

  // Stage 3: Shared Solution Design
  SHARED_SOLUTION_DESIGN_MISSING: {
    kind: 'scroll',
    label: 'Compile Shared Design',
    targetAnchorId: 'epic-panel-shared-solution-design',
    targetStageFilter: 'design'
  },
  SHARED_SOLUTION_DESIGN_NOT_APPROVED: {
    kind: 'scroll',
    label: 'Approve Shared Design',
    targetAnchorId: 'epic-panel-shared-solution-design',
    targetStageFilter: 'design'
  },
  SHARED_SOLUTION_DESIGN_STALE: {
    kind: 'scroll',
    label: 'Recompile Shared Design',
    targetAnchorId: 'epic-panel-shared-solution-design',
    targetStageFilter: 'design'
  },
  SHARED_SOLUTION_DESIGN_UNRESOLVED_CONFLICTS: {
    kind: 'scroll',
    label: 'Resolve Design Conflicts',
    targetAnchorId: 'epic-panel-shared-solution-design',
    targetStageFilter: 'design'
  },
  SHARED_SOLUTION_DESIGN_UNACCEPTED_ASSUMPTIONS: {
    kind: 'scroll',
    label: 'Resolve Design Assumptions',
    targetAnchorId: 'epic-panel-shared-solution-design',
    targetStageFilter: 'design'
  },
  SHARED_SOLUTION_DESIGN_INCOMPATIBLE_CONTRACTS: {
    kind: 'scroll',
    label: 'Review Integration Contracts',
    targetAnchorId: 'epic-panel-shared-solution-design',
    targetStageFilter: 'design'
  },

  // Stage 4: Design Reconciliation & Visual Intent
  WAITING_FOR_DESIGN: {
    kind: 'scroll',
    label: 'Reconcile Design',
    targetAnchorId: 'epic-panel-design-reconciliation',
    targetStageFilter: 'design'
  },
  VISUAL_INTENT_CONTRACT_MISSING: {
    kind: 'scroll',
    label: 'Generate Visual Contract',
    targetAnchorId: 'epic-panel-design-reconciliation',
    targetStageFilter: 'design'
  },
  VISUAL_INTENT_CONTRACT_NOT_APPROVED: {
    kind: 'scroll',
    label: 'Approve Visual Contract',
    targetAnchorId: 'epic-panel-design-reconciliation',
    targetStageFilter: 'design'
  },
  VISUAL_INTENT_CONTRACT_STALE: {
    kind: 'scroll',
    label: 'Reconcile Visual Contract',
    targetAnchorId: 'epic-panel-design-reconciliation',
    targetStageFilter: 'design'
  },
  VISUAL_INTENT_CONTRACT_UNRESOLVED_FINDINGS: {
    kind: 'scroll',
    label: 'Resolve Visual Findings',
    targetAnchorId: 'epic-panel-design-reconciliation',
    targetStageFilter: 'design'
  },
  VISUAL_INTENT_UNVERIFIED_VISUAL_CLAIMS: {
    kind: 'scroll',
    label: 'Verify Visual Claims',
    targetAnchorId: 'epic-panel-design-reconciliation',
    targetStageFilter: 'design'
  },

  // Stage 5: Conditional Artifacts
  CONDITIONAL_ARTIFACTS_MISSING: {
    kind: 'scroll',
    label: 'Compile Conditional Artifacts',
    targetAnchorId: 'epic-panel-conditional-artifacts',
    targetStageFilter: 'design'
  },
  CONDITIONAL_ARTIFACTS_NOT_APPROVED: {
    kind: 'scroll',
    label: 'Approve Conditional Artifacts',
    targetAnchorId: 'epic-panel-conditional-artifacts',
    targetStageFilter: 'design'
  },
  CONDITIONAL_ARTIFACTS_STALE: {
    kind: 'scroll',
    label: 'Recompile Conditional Artifacts',
    targetAnchorId: 'epic-panel-conditional-artifacts',
    targetStageFilter: 'design'
  },
  CONDITIONAL_ARTIFACTS_VALIDATION_FAILED: {
    kind: 'scroll',
    label: 'Fix Artifact Validation',
    targetAnchorId: 'epic-panel-conditional-artifacts',
    targetStageFilter: 'design'
  },
  CONDITIONAL_ARTIFACTS_CONFLICT: {
    kind: 'scroll',
    label: 'Resolve Artifact Conflict',
    targetAnchorId: 'epic-panel-conditional-artifacts',
    targetStageFilter: 'design'
  },
  CONDITIONAL_ARTIFACTS_UNRESOLVED_DISCOVERIES: {
    kind: 'scroll',
    label: 'Resolve Artifact Discoveries',
    targetAnchorId: 'epic-panel-conditional-artifacts',
    targetStageFilter: 'design'
  },
  CONDITIONAL_ARTIFACTS_EXTERNAL_DESIGN_INVALID: {
    kind: 'scroll',
    label: 'Pin External Design Assets',
    targetAnchorId: 'epic-panel-handoff-package',
    targetStageFilter: 'delivery'
  },

  // Stage 6: Story Set
  STORY_SET_MISSING: {
    kind: 'scroll',
    label: 'Compile Story Set',
    targetAnchorId: 'epic-panel-story-set',
    targetStageFilter: 'stories'
  },
  STORY_SET_NOT_APPROVED: {
    kind: 'scroll',
    label: 'Approve Story Set',
    targetAnchorId: 'epic-panel-story-set',
    targetStageFilter: 'stories'
  },
  STORY_SET_STALE: {
    kind: 'scroll',
    label: 'Recompile Story Set',
    targetAnchorId: 'epic-panel-story-set',
    targetStageFilter: 'stories'
  },
  STORY_SET_PARTIAL_OR_INVALID: {
    kind: 'scroll',
    label: 'Fix Story Set',
    targetAnchorId: 'epic-panel-story-set',
    targetStageFilter: 'stories'
  },
  STORY_SET_UNCOVERED_REQUIREMENTS: {
    kind: 'scroll',
    label: 'Review Story Coverage',
    targetAnchorId: 'epic-panel-story-set',
    targetStageFilter: 'stories'
  },
  STORY_SET_OVERLAP_OR_OVERSIZED: {
    kind: 'scroll',
    label: 'Review Story Sizing',
    targetAnchorId: 'epic-panel-story-set',
    targetStageFilter: 'stories'
  },
  STORY_SET_GRAPH_INVALID: {
    kind: 'scroll',
    label: 'Fix Story Dependencies',
    targetAnchorId: 'epic-panel-story-set',
    targetStageFilter: 'stories'
  },
  NON_READY_STORIES_PRESENT: {
    kind: 'scroll',
    label: 'Inspect Non-Ready Stories',
    targetAnchorId: 'epic-panel-story-set',
    targetStageFilter: 'stories'
  },
  UNCOVERED_VISUAL_REQUIREMENTS: {
    kind: 'scroll',
    label: 'Review Visual Story Coverage',
    targetAnchorId: 'epic-panel-story-set',
    targetStageFilter: 'stories'
  },

  // Stage 7: Independent Review
  INDEPENDENT_REVIEW_MISSING: {
    kind: 'scroll',
    label: 'Run Independent Review',
    targetAnchorId: 'epic-panel-independent-review',
    targetStageFilter: 'stories'
  },
  INDEPENDENT_REVIEW_STALE: {
    kind: 'scroll',
    label: 'Re-run Independent Review',
    targetAnchorId: 'epic-panel-independent-review',
    targetStageFilter: 'stories'
  },
  INDEPENDENT_REVIEW_BLOCKERS_UNRESOLVED: {
    kind: 'scroll',
    label: 'Resolve Review Blockers',
    targetAnchorId: 'epic-panel-independent-review',
    targetStageFilter: 'stories'
  },
  INDEPENDENT_REVIEW_REMEDIATION_EXHAUSTED: {
    kind: 'scroll',
    label: 'Resolve Review Escalations',
    targetAnchorId: 'epic-panel-independent-review',
    targetStageFilter: 'stories'
  },
  INDEPENDENT_REVIEW_ESCALATED_DECISIONS: {
    kind: 'scroll',
    label: 'Resolve Escalated Decisions',
    targetAnchorId: 'epic-panel-independent-review',
    targetStageFilter: 'stories'
  },

  // Stage 8: Acceptance & Approval
  ACCEPTANCE_CONTRACT_MISSING: {
    kind: 'scroll',
    label: 'Compile Acceptance Contract',
    targetAnchorId: 'epic-panel-acceptance-contract',
    targetStageFilter: 'approval'
  },
  ACCEPTANCE_CONTRACT_STALE: {
    kind: 'scroll',
    label: 'Recompile Acceptance Contract',
    targetAnchorId: 'epic-panel-acceptance-contract',
    targetStageFilter: 'approval'
  },
  ACCEPTANCE_CONTRACT_INVALID: {
    kind: 'scroll',
    label: 'Fix Acceptance Contract',
    targetAnchorId: 'epic-panel-acceptance-contract',
    targetStageFilter: 'approval'
  },
  FINAL_INTEGRATION_STORY_INVALID: {
    kind: 'scroll',
    label: 'Review Integration Story',
    targetAnchorId: 'epic-panel-acceptance-contract',
    targetStageFilter: 'approval'
  },
  FINAL_INTEGRATION_STORY_MISSING_TERMINAL_DEPS: {
    kind: 'scroll',
    label: 'Review Integration Dependencies',
    targetAnchorId: 'epic-panel-acceptance-contract',
    targetStageFilter: 'approval'
  },
  CANDIDATE_DIGEST_MISMATCH: {
    kind: 'scroll',
    label: 'Refresh Acceptance Contract',
    targetAnchorId: 'epic-panel-acceptance-contract',
    targetStageFilter: 'approval'
  },

  // Stage 9: Handoff & Delivery
  HANDOFF_BUNDLE_NOT_READY: {
    kind: 'scroll',
    label: 'Prepare Handoff Package',
    targetAnchorId: 'epic-panel-handoff-package',
    targetStageFilter: 'delivery'
  },
  INCOMPLETE_STAGES: {
    kind: 'scroll',
    label: 'Inspect Stage Checkpoints',
    targetAnchorId: 'epic-stage-navigator',
    targetStageFilter: 'all'
  }
};

export function resolveEpicBlockerAction(
  blocker: Pick<EpicCompilationReadinessBlockerDto, 'code' | 'message'>,
  context: EpicBlockerResolutionContext
): EpicBlockerResolutionAction {
  if (
    blocker.code === 'WAITING_FOR_DECISION' &&
    context.hasInlineDecisionQueue === false &&
    context.productId &&
    context.initiativeId
  ) {
    return {
      label: 'Open Founder Decision Queue',
      kind: 'external',
      externalUrl: buildScopedWorkflowUrl('/discovery', {
        productId: context.productId,
        initiativeId: context.initiativeId,
        sessionId: context.sessionId
      })
    };
  }

  const rule = BLOCKER_ROUTING_TABLE[blocker.code];
  if (rule.kind === 'external') {
    if (rule.route === '/products') {
      const qs = context.productId ? `?productId=${encodeURIComponent(context.productId)}` : '';
      return {
        label: rule.label,
        kind: 'external',
        externalUrl: `/products${qs}`
      };
    }
    return {
      label: rule.label,
      kind: 'external',
      externalUrl: buildScopedWorkflowUrl(rule.route, {
        productId: context.productId,
        initiativeId: context.initiativeId,
        sessionId: context.sessionId
      })
    };
  }

  return {
    label: rule.label,
    kind: 'scroll',
    targetAnchorId: rule.targetAnchorId,
    targetStageFilter: rule.targetStageFilter
  };
}

function mapStageStatus(
  stageStatus: string | undefined,
  opts: {
    readonly isApproved?: boolean;
    readonly isStale?: boolean;
    readonly isBlocked?: boolean;
  }
): EpicPipelineStepStatus {
  if (opts.isStale) return 'stale';
  if (opts.isApproved) return 'completed';
  if (opts.isBlocked) return 'action-required';
  if (stageStatus === 'completed') return 'completed';
  if (stageStatus === 'skipped') return 'skipped';
  if (stageStatus === 'running') return 'in-progress';
  if (
    stageStatus === 'waiting-for-decision' ||
    stageStatus === 'waiting-for-design' ||
    stageStatus === 'waiting-for-bootstrap-evidence' ||
    stageStatus === 'failed'
  ) {
    return 'action-required';
  }
  if (stageStatus === 'invalidated') return 'stale';
  return 'pending';
}

export function deriveEpicPipelineStepperState(
  detail: EpicCompilationCandidateDetailResponseDto,
  decisionQueueState?: EpicDecisionQueueStepperState,
  context?: EpicBlockerResolutionContext
): EpicPipelineStepperState {
  const { candidate } = detail;
  const stageByKey = new Map(candidate.stages.map((s) => [s.stageKey, s]));
  const hasInlineQueue = Boolean(decisionQueueState?.sessionId);
  const actionableDecisions = decisionQueueState?.actionableCount ?? 0;

  const steps: EpicPipelineStep[] = [];

  if (
    actionableDecisions > 0 ||
    (decisionQueueState && decisionQueueState.totalCount > 0) ||
    candidate.lifecycleStatus === 'waiting-for-decision'
  ) {
    steps.push({
      id: 'decisions',
      label: 'Founder Decisions',
      stageFilter: 'all',
      anchorId: 'epic-inline-decision-queue',
      status:
        actionableDecisions > 0
          ? 'action-required'
          : candidate.lifecycleStatus === 'waiting-for-decision'
            ? 'action-required'
            : 'completed',
      summary:
        actionableDecisions > 0
          ? `${actionableDecisions} open proposal(s) awaiting decision`
          : candidate.lifecycleStatus === 'waiting-for-decision'
            ? 'Decisions cleared — ready to Refresh & Resume'
            : 'All proposals answered',
      ...(actionableDecisions > 0 ? { badge: `${actionableDecisions}` } : {})
    });
  }

  // 1. Behavioral Spec
  const spec = detail.latestBehavioralSpec;
  const specStage = stageByKey.get('compile-epic-scope-spec');
  const specStatus = mapStageStatus(specStage?.status, {
    isApproved: spec?.status === 'APPROVED',
    isStale: Boolean(detail.behavioralSpecStaleness?.isStale),
    isBlocked:
      Boolean(spec && !detail.behavioralSpecReadiness?.isReadyForApproval) ||
      (spec?.status !== 'APPROVED' && Boolean(spec))
  });
  steps.push({
    id: 'spec',
    label: 'Behavioral Spec',
    stageFilter: 'spec',
    anchorId: 'epic-panel-behavioral-spec',
    status: specStatus,
    summary: spec
      ? `Rev ${spec.revisionNumber} · ${spec.status}`
      : (specStage?.summary ?? 'Pending compilation')
  });

  // 2. Architecture Foundation
  const arch = detail.latestArchitectureFoundation;
  const archStage = stageByKey.get('resolve-architecture-and-foundation');
  const archStatus = mapStageStatus(archStage?.status, {
    isApproved: arch?.status === 'APPROVED',
    isStale: Boolean(detail.architectureFoundationStaleness?.isStale),
    isBlocked: Boolean(arch && arch.status !== 'APPROVED')
  });
  steps.push({
    id: 'architecture',
    label: 'Architecture',
    stageFilter: 'architecture',
    anchorId: 'epic-panel-architecture-foundation',
    status: archStatus,
    summary: arch
      ? `Rev ${arch.revisionNumber} · ${arch.status}`
      : (archStage?.summary ?? 'Pending compilation')
  });

  // 3. Shared Solution Design
  const ssd = detail.latestSharedSolutionDesign;
  const ssdStage = stageByKey.get('compile-shared-design-and-artifacts');
  const ssdStatus = mapStageStatus(ssdStage?.status, {
    isApproved: ssd?.status === 'APPROVED',
    isStale: Boolean(detail.sharedSolutionDesignStaleness?.isStale),
    isBlocked: Boolean(ssd && ssd.status !== 'APPROVED')
  });
  steps.push({
    id: 'shared-design',
    label: 'Shared Design',
    stageFilter: 'design',
    anchorId: 'epic-panel-shared-solution-design',
    status: ssdStatus,
    summary: ssd
      ? `Rev ${ssd.revisionNumber} · ${ssd.status}`
      : (ssdStage?.summary ?? 'Pending compilation')
  });

  // 4. Design Reconciliation
  const vic = detail.latestVisualIntentContract;
  const drStage = stageByKey.get('resolve-design-branch');
  const drStatus = mapStageStatus(drStage?.status, {
    isApproved: vic?.status === 'APPROVED',
    isStale: Boolean(detail.visualIntentContractLiveReport?.isStale),
    isBlocked: Boolean(vic && vic.status !== 'APPROVED')
  });
  steps.push({
    id: 'design-reconciliation',
    label: 'Design & Visual',
    stageFilter: 'design',
    anchorId: 'epic-panel-design-reconciliation',
    status: drStatus,
    summary: vic
      ? `Rev ${vic.revisionNumber} · ${vic.status}`
      : (drStage?.summary ?? 'Pending reconciliation')
  });

  // 5. Conditional Artifacts
  const cap = detail.latestConditionalArtifactPlan;
  const capStage = stageByKey.get('compile-shared-design-and-artifacts');
  const capStatus = mapStageStatus(capStage?.status, {
    isApproved: cap?.status === 'APPROVED',
    isStale: Boolean(detail.conditionalArtifactPlanLiveReport?.isStale),
    isBlocked: Boolean(cap && cap.status !== 'APPROVED')
  });
  steps.push({
    id: 'conditional-artifacts',
    label: 'Conditional Artifacts',
    stageFilter: 'design',
    anchorId: 'epic-panel-conditional-artifacts',
    status: capStatus,
    summary: cap
      ? `Rev ${cap.revisionNumber} · ${cap.status}`
      : (capStage?.summary ?? 'Pending compilation')
  });

  // 6. Story Set
  const storySet = detail.latestStorySet;
  const storyStage = stageByKey.get('decompose-and-verify-story-set');
  const storyStatus = mapStageStatus(storyStage?.status, {
    isApproved: storySet?.status === 'APPROVED',
    isStale: Boolean(detail.storySetLiveReport?.isStale),
    isBlocked: Boolean(storySet && storySet.status !== 'APPROVED')
  });
  steps.push({
    id: 'stories',
    label: 'Story Set',
    stageFilter: 'stories',
    anchorId: 'epic-panel-story-set',
    status: storyStatus,
    summary: storySet
      ? `Rev ${storySet.revisionNumber} · ${storySet.status}`
      : (storyStage?.summary ?? 'Pending compilation')
  });

  // 7. Independent Review
  const review = detail.latestIndependentReview;
  const reviewStage = stageByKey.get('decompose-and-verify-story-set');
  const reviewPassed = review?.status === 'PASSED' || reviewStage?.status === 'completed';
  const reviewStatus = mapStageStatus(reviewStage?.status, {
    isApproved: reviewPassed,
    isStale: Boolean(detail.independentReviewLiveReport?.isStale),
    isBlocked: Boolean(review && !reviewPassed)
  });
  steps.push({
    id: 'independent-review',
    label: 'Independent Review',
    stageFilter: 'stories',
    anchorId: 'epic-panel-independent-review',
    status: reviewStatus,
    summary: review ? review.status : (reviewStage?.summary ?? 'Pending review')
  });

  // 8. Acceptance & Approval
  const acceptance = detail.latestAcceptanceContract;
  const candidateApproved = candidate.approvalStatus === 'approved';
  const acceptanceStatus = mapStageStatus(stageByKey.get('assemble-handoff-candidate')?.status, {
    isApproved: candidateApproved,
    isStale:
      candidate.approvalStatus === 'stale' || Boolean(detail.acceptanceContractLiveReport?.isStale),
    isBlocked: Boolean(acceptance && !candidateApproved)
  });
  steps.push({
    id: 'approval',
    label: 'Acceptance & Approval',
    stageFilter: 'approval',
    anchorId: 'epic-panel-acceptance-contract',
    status: acceptanceStatus,
    summary: candidateApproved
      ? 'Candidate Approved'
      : acceptance
        ? `Contract Rev ${acceptance.revisionNumber} · ${candidate.approvalStatus}`
        : 'Pending acceptance contract'
  });

  // 9. Delivery & Export
  const deliveryStatus: EpicPipelineStepStatus = candidateApproved ? 'action-required' : 'pending';
  steps.push({
    id: 'delivery',
    label: 'Handoff & Export',
    stageFilter: 'delivery',
    anchorId: 'epic-panel-handoff-package',
    status: deliveryStatus,
    summary: candidateApproved
      ? 'Ready for Handoff Package, GitHub Export, and SDLC Manifest'
      : 'Unlocks after candidate approval'
  });

  // Derive Next Required Action
  let nextRequiredAction: EpicNextRequiredAction;

  if (actionableDecisions > 0) {
    nextRequiredAction = {
      title: 'Founder Decisions Required',
      summary: `${actionableDecisions} open clarification proposal(s) are blocking epic compilation.`,
      ctaLabel: 'Answer Decisions',
      kind: 'scroll',
      targetAnchorId: 'epic-inline-decision-queue',
      targetStageFilter: 'all'
    };
  } else if (
    candidate.lifecycleStatus === 'waiting-for-decision' &&
    decisionQueueState?.isDecisionQueueClear
  ) {
    nextRequiredAction = {
      title: 'Decisions Cleared — Resume Compilation',
      summary: 'All blocking founder proposals are answered. Click Refresh & Resume to continue.',
      ctaLabel: 'Go to Resume Action',
      kind: 'scroll',
      targetAnchorId: 'epic-inline-decision-queue',
      targetStageFilter: 'all'
    };
  } else if (candidate.lifecycleStatus === 'queued' || candidate.lifecycleStatus === 'running') {
    nextRequiredAction = {
      title: 'Compilation In Progress',
      summary: `Job ${detail.job.id} is ${detail.job.status}. Downstream panels will refresh automatically.`,
      ctaLabel: 'View Stage Checkpoints',
      kind: 'scroll',
      targetAnchorId: 'epic-stage-navigator',
      targetStageFilter: 'all'
    };
  } else if (candidate.readiness.blockers.length > 0) {
    const primaryBlocker = candidate.readiness.blockers[0];
    const resolved = resolveEpicBlockerAction(primaryBlocker, {
      ...context,
      sessionId: decisionQueueState?.sessionId,
      hasInlineDecisionQueue: hasInlineQueue
    });
    nextRequiredAction = {
      title: `Blocker: ${primaryBlocker.code}`,
      summary: primaryBlocker.message,
      ctaLabel: resolved.label,
      kind: resolved.kind,
      ...(resolved.targetAnchorId ? { targetAnchorId: resolved.targetAnchorId } : {}),
      ...(resolved.targetStageFilter ? { targetStageFilter: resolved.targetStageFilter } : {}),
      ...(resolved.externalUrl ? { externalUrl: resolved.externalUrl } : {})
    };
  } else if (candidateApproved) {
    nextRequiredAction = {
      title: 'Ready for Delivery & Export',
      summary:
        'Candidate is approved. Render the handoff package, export to GitHub, or generate an SDLC batch manifest.',
      ctaLabel: 'Go to Delivery & Export',
      kind: 'scroll',
      targetAnchorId: 'epic-panel-handoff-package',
      targetStageFilter: 'delivery'
    };
  } else {
    const firstActionStep =
      steps.find((s) => s.status === 'action-required' || s.status === 'stale') ??
      steps.find((s) => s.status === 'pending');
    nextRequiredAction = firstActionStep
      ? {
          title: `Next Stage: ${firstActionStep.label}`,
          summary: firstActionStep.summary,
          ctaLabel: `Go to ${firstActionStep.label}`,
          kind: 'scroll',
          targetAnchorId: firstActionStep.anchorId,
          targetStageFilter: firstActionStep.stageFilter
        }
      : {
          title: 'Epic Pipeline Ready',
          summary: 'All pipeline stages are complete.',
          ctaLabel: 'View Approval',
          kind: 'scroll',
          targetAnchorId: 'epic-panel-acceptance-contract',
          targetStageFilter: 'approval'
        };
  }

  const completedCount = steps.filter(
    (s) => s.status === 'completed' || s.status === 'skipped'
  ).length;

  return {
    steps,
    nextRequiredAction,
    completedCount,
    totalCount: steps.length
  };
}
