import type {
  FounderWorkflowStageDto,
  FounderWorkflowStatusResponseDto
} from '@solutions-studio/contracts';
import type { GuidedStepParam } from '../../workflow/routes';

export type GuidedStepStatus = 'completed' | 'current' | 'upcoming' | 'needs-attention';

export interface GuidedStepDefinition {
  readonly step: GuidedStepParam;
  readonly number: number;
  readonly title: string;
  readonly subtitle: string;
  readonly description: string;
}

export interface GuidedStepState extends GuidedStepDefinition {
  readonly status: GuidedStepStatus;
  readonly statusMessage?: string;
}

export interface GuidedNextActionSummary {
  readonly title: string;
  readonly description: string;
  readonly targetStep: GuidedStepParam;
  readonly ctaLabel: string;
  readonly isAttentionRequired: boolean;
}

export interface GuidedWorkflowState {
  readonly steps: readonly GuidedStepState[];
  readonly recommendedStep: GuidedStepParam;
  readonly nextActionSummary: GuidedNextActionSummary;
}

export const GUIDED_STEP_DEFINITIONS: readonly GuidedStepDefinition[] = [
  {
    step: '1',
    number: 1,
    title: 'Upload & Setup',
    subtitle: 'What are you building?',
    description:
      'Choose your product, connect your repository or project folder, and upload background notes.'
  },
  {
    step: '2',
    number: 2,
    title: 'Clarify & Approve',
    subtitle: 'Confirm requirements',
    description:
      'Answer open questions and approve the core requirements so everyone agrees on what to build.'
  },
  {
    step: '3',
    number: 3,
    title: 'Scope & Design',
    subtitle: 'Confirm plan & design',
    description:
      'Review the implementation plan, scope, and any design choices before breaking work into stories.'
  },
  {
    step: '4',
    number: 4,
    title: 'Review Stories',
    subtitle: 'Check work breakdown',
    description:
      'Inspect the generated user stories and acceptance criteria, then approve them for delivery.'
  },
  {
    step: '5',
    number: 5,
    title: 'Export & Build',
    subtitle: 'Ship to GitHub',
    description:
      'Export your approved stories and handoff package to GitHub so engineering can start building.'
  }
];

function mapStageToGuidedStep(stage: FounderWorkflowStageDto): GuidedStepParam {
  switch (stage) {
    case 'product-setup':
    case 'knowledge':
      return '1';
    case 'discovery':
      return '2';
    case 'roadmap':
    case 'epic-compilation':
      return '3';
    case 'review-approval':
      return '4';
    case 'delivery':
      return '5';
  }
}

function hasBlockingSignalForStages(
  status: FounderWorkflowStatusResponseDto,
  stages: readonly FounderWorkflowStageDto[]
): boolean {
  const stageSet = new Set(stages);
  const hasBlocker = status.blockers.some(
    (b) => b.severity === 'blocking' && stageSet.has(b.affectedStage)
  );
  const hasStale = status.staleSignals.some((s) => stageSet.has(s.affectedStage));
  return hasBlocker || hasStale;
}

function getAttentionReasonForStep(
  step: GuidedStepParam,
  status: FounderWorkflowStatusResponseDto
): string | undefined {
  switch (step) {
    case '1': {
      if (status.policy.status === 'missing') {
        return 'Your workspace needs an approved setup policy before continuing.';
      }
      if (status.policy.status === 'unapproved') {
        return 'Your workspace setup policy is waiting for approval.';
      }
      if (status.policy.status === 'stale') {
        return 'Your workspace setup policy needs a quick refresh.';
      }
      if (status.targetEvidence.classification === 'unknown-target') {
        return 'Your target repository could not be verified. Check your repository connection.';
      }
      if (hasBlockingSignalForStages(status, ['product-setup', 'knowledge'])) {
        return 'There is a setup or background knowledge item that needs your attention.';
      }
      return undefined;
    }
    case '2': {
      const openFindings = status.discoveryRoadmap.openBlockingFindingsCount;
      if (openFindings > 0) {
        return openFindings === 1
          ? 'There is 1 open question to resolve before locking requirements.'
          : `There are ${openFindings} open questions to resolve before locking requirements.`;
      }
      const pendingDecisions = status.discoveryRoadmap.pendingDecisionProposalsCount;
      if (pendingDecisions > 0) {
        return pendingDecisions === 1
          ? 'You have 1 pending requirement decision to review.'
          : `You have ${pendingDecisions} pending requirement decisions to review.`;
      }
      if (hasBlockingSignalForStages(status, ['discovery'])) {
        return 'Requirements clarification has an item that needs your attention.';
      }
      return undefined;
    }
    case '3': {
      if (status.design.waitingForDesign) {
        return 'Design input is needed before the plan can move forward.';
      }
      const hasFailedBuildJob = status.activeJobs.some(
        (job) =>
          job.status === 'failed' &&
          (job.kind === 'epic-compilation' || job.kind === 'roadmap-planning')
      );
      if (hasFailedBuildJob) {
        return 'Generating your plan ran into an issue and needs a retry.';
      }
      if (hasBlockingSignalForStages(status, ['roadmap', 'epic-compilation'])) {
        return 'Your plan or design has an item that needs your attention.';
      }
      return undefined;
    }
    case '4': {
      if (hasBlockingSignalForStages(status, ['review-approval'])) {
        return 'Story review has an item that needs your attention before approval.';
      }
      return undefined;
    }
    case '5': {
      if (status.design.exportBlockedByDesignAssets) {
        return 'GitHub export is paused until your design assets are verified.';
      }
      if (
        status.epicDelivery.latestExportStatus === 'failed' ||
        status.epicDelivery.latestExportStatus === 'partial'
      ) {
        return 'Your last GitHub export did not finish cleanly. Review and retry the export.';
      }
      if (hasBlockingSignalForStages(status, ['delivery'])) {
        return 'Delivery has an item that needs your attention before shipping.';
      }
      return undefined;
    }
  }
}

function isStepCompleted(
  step: GuidedStepParam,
  completedStages: ReadonlySet<FounderWorkflowStageDto>,
  currentStepNumber: number
): boolean {
  switch (step) {
    case '1':
      return (
        (completedStages.has('product-setup') && completedStages.has('knowledge')) ||
        currentStepNumber > 1
      );
    case '2':
      return completedStages.has('discovery') || currentStepNumber > 2;
    case '3':
      return (
        (completedStages.has('roadmap') && completedStages.has('epic-compilation')) ||
        currentStepNumber > 3
      );
    case '4':
      return completedStages.has('review-approval') || currentStepNumber > 4;
    case '5':
      return completedStages.has('delivery');
  }
}

function getDefaultCurrentAction(
  step: GuidedStepParam,
  status: FounderWorkflowStatusResponseDto
): Omit<GuidedNextActionSummary, 'targetStep' | 'isAttentionRequired'> {
  switch (step) {
    case '1':
      return {
        title: 'Finish setting up your product',
        description:
          'Confirm your workspace setup, connect your repository, and add any background context.',
        ctaLabel: 'Continue Upload & Setup'
      };
    case '2':
      return {
        title: 'Clarify and confirm requirements',
        description: 'Review the discovery questions and approve what your product needs to do.',
        ctaLabel: 'Go to Clarify & Approve'
      };
    case '3':
      return {
        title: 'Review your plan and design',
        description:
          'Check the proposed scope and design direction before generating your work breakdown.',
        ctaLabel: 'Go to Scope & Design'
      };
    case '4':
      return {
        title: status.epicDelivery.approved
          ? 'Stories approved — ready for export'
          : 'Review and approve your stories',
        description: status.epicDelivery.approved
          ? 'Your work breakdown is approved. Move to Export & Build to ship it to GitHub.'
          : 'Read through the generated stories and approve the breakdown when it looks right.',
        ctaLabel: 'Go to Review Stories'
      };
    case '5':
      return {
        title: 'Export your work to GitHub',
        description:
          'Send your approved stories and handoff details to GitHub so your team can start building.',
        ctaLabel: 'Go to Export & Build'
      };
  }
}

export function deriveGuidedStepState(
  status?: FounderWorkflowStatusResponseDto
): GuidedWorkflowState {
  if (!status) {
    const steps: GuidedStepState[] = GUIDED_STEP_DEFINITIONS.map((def) => ({
      ...def,
      status: def.step === '1' ? 'current' : 'upcoming'
    }));
    return {
      steps,
      recommendedStep: '1',
      nextActionSummary: {
        title: 'Select or create a product to get started',
        description:
          'Choose an existing product from the switcher above or create one in Product Overview.',
        targetStep: '1',
        ctaLabel: 'Go to Upload & Setup',
        isAttentionRequired: false
      }
    };
  }

  const completedSet = new Set<FounderWorkflowStageDto>(status.completedStages);
  const currentStep = mapStageToGuidedStep(status.currentStage);
  const currentStepNumber = Number(currentStep);

  const steps: GuidedStepState[] = GUIDED_STEP_DEFINITIONS.map((def) => {
    const attentionReason = getAttentionReasonForStep(def.step, status);
    if (attentionReason) {
      return {
        ...def,
        status: 'needs-attention',
        statusMessage: attentionReason
      };
    }

    if (isStepCompleted(def.step, completedSet, currentStepNumber)) {
      return {
        ...def,
        status: 'completed'
      };
    }

    if (def.step === currentStep) {
      return {
        ...def,
        status: 'current'
      };
    }

    return {
      ...def,
      status: 'upcoming'
    };
  });

  const allCompleted = steps.every((s) => s.status === 'completed');
  if (allCompleted) {
    return {
      steps,
      recommendedStep: '5',
      nextActionSummary: {
        title: 'Everything is exported and ready to build',
        description: 'Your setup, requirements, plan, stories, and GitHub export are all complete.',
        targetStep: '5',
        ctaLabel: 'View Export & Build',
        isAttentionRequired: false
      }
    };
  }

  const earliestAttention = steps.find(
    (s) => s.status === 'needs-attention' && s.number <= currentStepNumber
  );
  if (earliestAttention) {
    return {
      steps,
      recommendedStep: earliestAttention.step,
      nextActionSummary: {
        title: `Action needed in ${earliestAttention.title}`,
        description:
          earliestAttention.statusMessage ?? 'Please review this step before moving forward.',
        targetStep: earliestAttention.step,
        ctaLabel: `Fix in ${earliestAttention.title}`,
        isAttentionRequired: true
      }
    };
  }

  const currentStepState = steps.find((s) => s.step === currentStep);
  const defaultAction = getDefaultCurrentAction(currentStep, status);
  return {
    steps,
    recommendedStep: currentStep,
    nextActionSummary: {
      ...defaultAction,
      targetStep: currentStep,
      isAttentionRequired: currentStepState?.status === 'needs-attention'
    }
  };
}
