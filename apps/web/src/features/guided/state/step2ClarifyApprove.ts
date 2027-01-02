import type {
  CandidateFindingDto,
  ClarificationProposalDto,
  DecisionQueueReadinessSummaryDto,
  RequirementCategoryDto,
  RequirementRevisionDto,
  RequirementsBaselineDto
} from '@solutions-studio/contracts';

export const REQUIREMENT_THEME_ORDER: readonly RequirementCategoryDto[] = [
  'actors-permissions',
  'business-rule',
  'lifecycle-state',
  'data-constraint',
  'integration',
  'failure-behavior',
  'exception',
  'nfr'
];

export const REQUIREMENT_THEME_LABELS: Readonly<Record<RequirementCategoryDto, string>> = {
  'actors-permissions': 'Users & Permissions',
  'business-rule': 'Business Rules',
  'lifecycle-state': 'Workflow & States',
  'data-constraint': 'Data Rules',
  integration: 'Integrations',
  'failure-behavior': 'Error Handling',
  exception: 'Edge Cases',
  nfr: 'Quality & Performance'
};

export type Step2RequirementFilter = 'needs-review' | 'approved' | 'all';

export interface Step2QuestionsState {
  readonly openQuestions: readonly ClarificationProposalDto[];
  readonly remainingCount: number;
  readonly blockingCount: number;
  readonly countBadgeLabel: string;
  readonly allAnswered: boolean;
}

const ACTIONABLE_PROPOSAL_STATUSES = new Set<ClarificationProposalDto['status']>([
  'OPEN',
  'DEFERRED',
  'REJECTED'
]);

export function deriveStep2QuestionsState(
  proposals: readonly ClarificationProposalDto[],
  decisionReadiness?: DecisionQueueReadinessSummaryDto
): Step2QuestionsState {
  const openQuestions = proposals
    .filter((proposal) => ACTIONABLE_PROPOSAL_STATUSES.has(proposal.status))
    .slice()
    .sort((a, b) => {
      const rankA = a.priorityRank ?? Number.MAX_SAFE_INTEGER;
      const rankB = b.priorityRank ?? Number.MAX_SAFE_INTEGER;
      return rankA - rankB;
    });

  const remainingCount = openQuestions.length;
  const blockingCount = decisionReadiness
    ? decisionReadiness.blockingProposalIds.length
    : remainingCount;
  const countBadgeLabel =
    remainingCount === 0
      ? 'All questions answered ✓'
      : `${remainingCount} ${remainingCount === 1 ? 'question' : 'questions'} remaining`;

  return {
    openQuestions,
    remainingCount,
    blockingCount,
    countBadgeLabel,
    allAnswered: remainingCount === 0
  };
}

export interface RequirementCardPresentation {
  readonly title: string;
  readonly priorityBadge: {
    readonly label: 'Needs Attention' | 'Core' | 'Suggested';
    readonly tone: 'attention' | 'core' | 'suggested';
  };
  readonly statusBadge: {
    readonly label: 'Needs Review' | 'Approved' | 'Removed';
    readonly tone: 'pending' | 'approved' | 'rejected';
  };
}

function toPlainTitle(statement: string): string {
  const normalized = statement.trim().replace(/\s+/g, ' ');
  if (!normalized) return 'Untitled Requirement';
  const firstBreak = normalized.search(/[.!?\n]/);
  const candidate = firstBreak > 0 ? normalized.slice(0, firstBreak).trim() : normalized;
  if (candidate.length <= 72) return candidate;
  return `${candidate.slice(0, 69).trimEnd()}…`;
}

export function deriveRequirementCardPresentation(
  revision: RequirementRevisionDto,
  openFindings: readonly CandidateFindingDto[]
): RequirementCardPresentation {
  const title = toPlainTitle(revision.statement);

  const needsAttention = revision.resolutionState === 'CONFLICTED' || openFindings.length > 0;
  const priorityBadge: RequirementCardPresentation['priorityBadge'] = needsAttention
    ? { label: 'Needs Attention', tone: 'attention' }
    : revision.origin === 'EXPLICIT'
      ? { label: 'Core', tone: 'core' }
      : { label: 'Suggested', tone: 'suggested' };

  const statusBadge: RequirementCardPresentation['statusBadge'] =
    revision.reviewState === 'ACCEPTED' && revision.resolutionState === 'CLEAR'
      ? { label: 'Approved', tone: 'approved' }
      : revision.reviewState === 'REJECTED'
        ? { label: 'Removed', tone: 'rejected' }
        : { label: 'Needs Review', tone: 'pending' };

  return {
    title,
    priorityBadge,
    statusBadge
  };
}

export function isRequirementApproveReady(revision: RequirementRevisionDto): boolean {
  const isApprovableState =
    revision.reviewState === 'PENDING' ||
    (revision.reviewState === 'ACCEPTED' && revision.resolutionState !== 'CLEAR');
  return (
    isApprovableState &&
    revision.resolutionState !== 'CONFLICTED' &&
    revision.resolutionState !== 'SUPERSEDED'
  );
}

export function isRequirementApprovedEligible(revision: RequirementRevisionDto): boolean {
  return revision.reviewState === 'ACCEPTED' && revision.resolutionState === 'CLEAR';
}

export function isRequirementNeedsReview(revision: RequirementRevisionDto): boolean {
  return (
    revision.reviewState === 'PENDING' ||
    (revision.reviewState === 'ACCEPTED' && revision.resolutionState !== 'CLEAR')
  );
}

export interface Step2RequirementCardItem {
  readonly revision: RequirementRevisionDto;
  readonly openFindings: readonly CandidateFindingDto[];
  readonly presentation: RequirementCardPresentation;
}

export interface Step2RequirementThemeGroup {
  readonly category: RequirementCategoryDto;
  readonly label: string;
  readonly items: readonly Step2RequirementCardItem[];
}

export interface Step2RequirementsState {
  readonly counts: {
    readonly needsReview: number;
    readonly approved: number;
    readonly all: number;
  };
  readonly groups: readonly Step2RequirementThemeGroup[];
  readonly readyToApprove: readonly RequirementRevisionDto[];
  readonly approvedEligible: readonly RequirementRevisionDto[];
}

export function deriveStep2RequirementsState(
  revisions: readonly RequirementRevisionDto[],
  findings: readonly CandidateFindingDto[],
  filter: Step2RequirementFilter
): Step2RequirementsState {
  const openFindingsByRevision = new Map<string, CandidateFindingDto[]>();
  for (const finding of findings) {
    if (finding.disposition !== 'OPEN') continue;
    for (const revId of finding.affectedRequirementRevisions) {
      const existing = openFindingsByRevision.get(revId);
      if (existing) {
        existing.push(finding);
      } else {
        openFindingsByRevision.set(revId, [finding]);
      }
    }
  }

  const approvedEligible = revisions.filter(isRequirementApprovedEligible);
  const needsReviewRevisions = revisions.filter(isRequirementNeedsReview);
  const readyToApprove = revisions.filter(isRequirementApproveReady);

  const filtered =
    filter === 'approved'
      ? approvedEligible
      : filter === 'needs-review'
        ? needsReviewRevisions
        : revisions;

  const byCategory = new Map<RequirementCategoryDto, Step2RequirementCardItem[]>();
  for (const revision of filtered) {
    const openFindings = openFindingsByRevision.get(revision.id) ?? [];
    const item: Step2RequirementCardItem = {
      revision,
      openFindings,
      presentation: deriveRequirementCardPresentation(revision, openFindings)
    };
    const bucket = byCategory.get(revision.category);
    if (bucket) {
      bucket.push(item);
    } else {
      byCategory.set(revision.category, [item]);
    }
  }

  const groups: Step2RequirementThemeGroup[] = [];
  for (const category of REQUIREMENT_THEME_ORDER) {
    const items = byCategory.get(category);
    if (items && items.length > 0) {
      groups.push({
        category,
        label: REQUIREMENT_THEME_LABELS[category],
        items
      });
    }
  }

  return {
    counts: {
      needsReview: needsReviewRevisions.length,
      approved: approvedEligible.length,
      all: revisions.length
    },
    groups,
    readyToApprove,
    approvedEligible
  };
}

export function resolveCurrentBaseline(
  baselines: readonly RequirementsBaselineDto[],
  baselineId?: string
): RequirementsBaselineDto | undefined {
  if (baselineId) {
    return baselines.find((baseline) => baseline.id === baselineId);
  }
  if (baselines.length === 0) return undefined;
  return baselines.slice().sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
}

export interface Step2ReadinessInput {
  readonly isReadOnly: boolean;
  readonly hasScope: boolean;
  readonly hasActiveJob: boolean;
  readonly blockingQuestionsCount: number;
  readonly approvedEligible: readonly RequirementRevisionDto[];
  readonly needsReviewCount: number;
  readonly currentBaseline?: RequirementsBaselineDto;
}

export interface Step2ReadinessState {
  readonly canLockAndContinue: boolean;
  readonly disabledHint?: string;
  readonly pendingNote?: string;
  readonly needsBaselineUpdate: boolean;
  readonly sortedApprovedRevisionIds: readonly string[];
}

export function deriveStep2ReadinessState(input: Step2ReadinessInput): Step2ReadinessState {
  const sortedApprovedRevisionIds = input.approvedEligible
    .map((rev) => rev.id)
    .slice()
    .sort();

  const currentBaselineIds = input.currentBaseline
    ? input.currentBaseline.requirementRevisions.slice().sort()
    : [];

  const needsBaselineUpdate =
    !input.currentBaseline ||
    sortedApprovedRevisionIds.length !== currentBaselineIds.length ||
    sortedApprovedRevisionIds.some((id, index) => id !== currentBaselineIds[index]);

  const canLockAndContinue =
    !input.isReadOnly &&
    input.hasScope &&
    !input.hasActiveJob &&
    input.blockingQuestionsCount === 0 &&
    sortedApprovedRevisionIds.length > 0;

  let disabledHint: string | undefined;
  if (input.isReadOnly) {
    disabledHint = 'This product is archived or legacy and cannot be modified.';
  } else if (!input.hasScope) {
    disabledHint = 'Select an initiative to review and lock requirements';
  } else if (input.hasActiveJob) {
    disabledHint = 'Discovery analysis is still running. Wait for it to finish to continue.';
  } else if (input.blockingQuestionsCount > 0 && sortedApprovedRevisionIds.length === 0) {
    const qLabel = `${input.blockingQuestionsCount} ${
      input.blockingQuestionsCount === 1 ? 'question' : 'questions'
    }`;
    const rLabel =
      input.needsReviewCount > 0
        ? `${input.needsReviewCount} ${
            input.needsReviewCount === 1 ? 'requirement' : 'requirements'
          }`
        : 'at least 1 requirement';
    disabledHint = `Answer ${qLabel} and approve ${rLabel} to continue`;
  } else if (input.blockingQuestionsCount > 0) {
    disabledHint = `Answer ${input.blockingQuestionsCount} ${
      input.blockingQuestionsCount === 1 ? 'question' : 'questions'
    } to continue`;
  } else if (sortedApprovedRevisionIds.length === 0) {
    disabledHint = 'Approve at least 1 requirement to continue';
  }

  const pendingNote =
    canLockAndContinue && input.needsReviewCount > 0
      ? `${input.needsReviewCount} ${
          input.needsReviewCount === 1 ? 'requirement still needs' : 'requirements still need'
        } review — only approved requirements will be locked.`
      : undefined;

  return {
    canLockAndContinue,
    disabledHint,
    pendingNote,
    needsBaselineUpdate,
    sortedApprovedRevisionIds
  };
}
