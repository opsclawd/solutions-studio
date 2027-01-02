import { describe, expect, it } from 'vitest';
import type {
  CandidateFindingDto,
  ClarificationProposalDto,
  DecisionQueueReadinessSummaryDto,
  RequirementRevisionDto,
  RequirementsBaselineDto
} from '@solutions-studio/contracts';
import { createInstant } from '@solutions-studio/domain';
import {
  deriveRequirementCardPresentation,
  deriveStep2QuestionsState,
  deriveStep2ReadinessState,
  deriveStep2RequirementsState,
  isRequirementApproveReady,
  resolveCurrentBaseline
} from '../../src/features/guided/state/step2ClarifyApprove';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const EARLIER = createInstant('2026-12-22T12:00:00.000Z');
const DIGEST = 'a'.repeat(64);
const GROUP_KEY = 'b'.repeat(64);

function makeProposal(overrides: Partial<ClarificationProposalDto> = {}): ClarificationProposalDto {
  return {
    id: 'prop-1',
    version: 1,
    scope: { kind: 'initiative', productId: 'prod-1', initiativeId: 'init-1' },
    inputDigest: DIGEST,
    groupKey: GROUP_KEY,
    status: 'OPEN',
    authorityClass: 'material-product-decision',
    requiresFounderDecision: true,
    findingIds: ['find-1'],
    affectedRequirementRevisionIds: ['rev-1'],
    affectedScopeSummary: 'Meal planning preferences',
    question: 'Should users be able to swap meals after the weekly plan is generated?',
    whyMaterial: 'Changes weekly plan mutability and grocery list sync.',
    alternatives: [
      {
        id: 'alt-allow',
        label: 'Allow meal swaps anytime',
        description: 'Users can swap any meal before shopping.',
        tradeoffs: ['Requires live grocery list recalculation']
      },
      {
        id: 'alt-lock',
        label: 'Lock plan after confirmation',
        description: 'Weekly plan is read-only once confirmed.',
        tradeoffs: ['Less flexible for users']
      }
    ],
    recommendedAlternativeId: 'alt-allow',
    recommendationRationale: 'Founders prioritized flexibility.',
    recommendationTradeoffs: ['Adds grocery sync complexity'],
    recommendationStatus: 'proposed',
    evidence: [],
    establishedFacts: [
      {
        statement: 'Users edit weekly plans',
        evidence: [{ sourceRevisionId: 'srev-1', locator: 'p:1' }]
      }
    ],
    explicitAssumptions: [],
    isDesignRelated: false,
    designReferences: [],
    createdBy: 'system',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides
  };
}

function makeRevision(overrides: Partial<RequirementRevisionDto> = {}): RequirementRevisionDto {
  return {
    id: 'REV-1',
    requirementId: 'REQ-1',
    revision: 1,
    statement: 'Founders can invite household members to view the weekly meal plan.',
    category: 'actors-permissions',
    origin: 'EXPLICIT',
    reviewState: 'PENDING',
    resolutionState: 'CLEAR',
    evidence: [],
    ...overrides
  };
}

function makeFinding(overrides: Partial<CandidateFindingDto> = {}): CandidateFindingDto {
  return {
    id: 'FIND-1',
    type: 'contradiction',
    affectedRequirementRevisions: ['REV-1'],
    evidence: [],
    discoveredBy: 'artifact-validation',
    disposition: 'OPEN',
    impact: 'Clarify whether household members can also edit meals.',
    ...overrides
  };
}

function makeBaseline(overrides: Partial<RequirementsBaselineDto> = {}): RequirementsBaselineDto {
  return {
    id: 'base-1',
    requirementRevisions: ['REV-1'],
    createdAt: NOW,
    createdBy: 'founder-1',
    ...overrides
  };
}

describe('step2ClarifyApprove state helpers', () => {
  it('filters actionable questions, sorts by priorityRank, and formats count badge', () => {
    const p1 = makeProposal({ id: 'prop-1', priorityRank: 2, status: 'OPEN' });
    const p2 = makeProposal({ id: 'prop-2', priorityRank: 1, status: 'DEFERRED' });
    const p3 = makeProposal({ id: 'prop-3', status: 'ANSWERED' });
    const readiness: DecisionQueueReadinessSummaryDto = {
      openCount: 1,
      deferredCount: 1,
      rejectedCount: 0,
      staleCount: 0,
      answeredCount: 1,
      openRemediationCount: 0,
      blockingProposalIds: ['prop-2', 'prop-1'],
      isDecisionQueueClear: false,
      blockingReasons: []
    };

    const state = deriveStep2QuestionsState([p1, p2, p3], readiness);
    expect(state.openQuestions.map((p) => p.id)).toEqual(['prop-2', 'prop-1']);
    expect(state.remainingCount).toBe(2);
    expect(state.blockingCount).toBe(2);
    expect(state.countBadgeLabel).toBe('2 questions remaining');
    expect(state.allAnswered).toBe(false);

    const emptyState = deriveStep2QuestionsState([p3]);
    expect(emptyState.allAnswered).toBe(true);
    expect(emptyState.countBadgeLabel).toBe('All questions answered ✓');
  });

  it('keeps ACCEPTED + UNRESOLVED in Needs Review and excludes CONFLICTED/SUPERSEDED from readyToApprove', () => {
    const pendingClear = makeRevision({
      id: 'REV-1',
      category: 'actors-permissions',
      reviewState: 'PENDING',
      resolutionState: 'CLEAR'
    });
    const acceptedUnresolved = makeRevision({
      id: 'REV-2',
      category: 'business-rule',
      reviewState: 'ACCEPTED',
      resolutionState: 'UNRESOLVED'
    });
    const acceptedClear = makeRevision({
      id: 'REV-3',
      category: 'business-rule',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR'
    });
    const conflicted = makeRevision({
      id: 'REV-4',
      category: 'nfr',
      reviewState: 'PENDING',
      resolutionState: 'CONFLICTED'
    });

    const revisions = [pendingClear, acceptedUnresolved, acceptedClear, conflicted];

    const needsReviewState = deriveStep2RequirementsState(revisions, [], 'needs-review');
    expect(needsReviewState.counts).toEqual({
      needsReview: 3,
      approved: 1,
      all: 4
    });
    expect(needsReviewState.approvedEligible.map((r) => r.id)).toEqual(['REV-3']);
    expect(needsReviewState.readyToApprove.map((r) => r.id)).toEqual(['REV-1', 'REV-2']);
    expect(needsReviewState.groups.map((g) => g.label)).toEqual([
      'Users & Permissions',
      'Business Rules',
      'Quality & Performance'
    ]);

    const approvedState = deriveStep2RequirementsState(revisions, [], 'approved');
    expect(approvedState.groups.flatMap((g) => g.items.map((i) => i.revision.id))).toEqual([
      'REV-3'
    ]);

    expect(isRequirementApproveReady(conflicted)).toBe(false);
    expect(isRequirementApproveReady(acceptedUnresolved)).toBe(true);
  });

  it('derives plain-English priority and status badges', () => {
    const rev = makeRevision({ origin: 'GENERATED_PROPOSAL', reviewState: 'PENDING' });
    const suggested = deriveRequirementCardPresentation(rev, []);
    expect(suggested.priorityBadge.label).toBe('Suggested');
    expect(suggested.statusBadge.label).toBe('Needs Review');

    const attention = deriveRequirementCardPresentation(rev, [makeFinding()]);
    expect(attention.priorityBadge.label).toBe('Needs Attention');

    const approved = deriveRequirementCardPresentation(
      makeRevision({ origin: 'EXPLICIT', reviewState: 'ACCEPTED', resolutionState: 'CLEAR' }),
      []
    );
    expect(approved.priorityBadge.label).toBe('Core');
    expect(approved.statusBadge.label).toBe('Approved');
  });

  it('resolves current baseline by explicit baselineId or latest createdAt', () => {
    const older = makeBaseline({ id: 'base-old', createdAt: EARLIER });
    const newer = makeBaseline({ id: 'base-new', createdAt: NOW });

    expect(resolveCurrentBaseline([older, newer])?.id).toBe('base-new');
    expect(resolveCurrentBaseline([older, newer], 'base-old')?.id).toBe('base-old');
    expect(resolveCurrentBaseline([])).toBeUndefined();
  });

  it('gates CTA readiness with exact plain-English hints and baseline diffing', () => {
    const missingScope = deriveStep2ReadinessState({
      isReadOnly: false,
      hasScope: false,
      hasActiveJob: false,
      blockingQuestionsCount: 0,
      approvedEligible: [],
      needsReviewCount: 0
    });
    expect(missingScope.canLockAndContinue).toBe(false);
    expect(missingScope.disabledHint).toBe('Select an initiative to review and lock requirements');

    const blockedBoth = deriveStep2ReadinessState({
      isReadOnly: false,
      hasScope: true,
      hasActiveJob: false,
      blockingQuestionsCount: 1,
      approvedEligible: [],
      needsReviewCount: 4
    });
    expect(blockedBoth.canLockAndContinue).toBe(false);
    expect(blockedBoth.disabledHint).toBe(
      'Answer 1 question and approve 4 requirements to continue'
    );

    const rev1 = makeRevision({
      id: 'REV-1',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR'
    });
    const baseline = makeBaseline({ id: 'base-1', requirementRevisions: ['REV-1'] });
    const readyNoDiff = deriveStep2ReadinessState({
      isReadOnly: false,
      hasScope: true,
      hasActiveJob: false,
      blockingQuestionsCount: 0,
      approvedEligible: [rev1],
      needsReviewCount: 0,
      currentBaseline: baseline
    });
    expect(readyNoDiff.canLockAndContinue).toBe(true);
    expect(readyNoDiff.needsBaselineUpdate).toBe(false);

    const rev2 = makeRevision({
      id: 'REV-2',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR'
    });
    const readyWithDiff = deriveStep2ReadinessState({
      isReadOnly: false,
      hasScope: true,
      hasActiveJob: false,
      blockingQuestionsCount: 0,
      approvedEligible: [rev1, rev2],
      needsReviewCount: 1,
      currentBaseline: baseline
    });
    expect(readyWithDiff.canLockAndContinue).toBe(true);
    expect(readyWithDiff.needsBaselineUpdate).toBe(true);
    expect(readyWithDiff.pendingNote).toContain('1 requirement still needs review');
  });
});
