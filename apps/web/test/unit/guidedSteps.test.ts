import { describe, expect, it } from 'vitest';
import type { FounderWorkflowStatusResponseDto } from '@solutions-studio/contracts';
import { deriveGuidedStepState } from '@/features/guided/state/guidedSteps';

function makeBaseStatus(
  overrides: Partial<FounderWorkflowStatusResponseDto> = {}
): FounderWorkflowStatusResponseDto {
  return {
    productId: 'prod-1',
    productName: 'Acme App',
    productLifecycleState: 'ACTIVE',
    isLegacyProduct: false,
    initiativeId: 'init-1',
    initiativeName: 'MVP Launch',
    initiativeLifecycleState: 'ACTIVE',
    currentStage: 'discovery',
    completedStages: ['product-setup', 'knowledge'],
    policy: {
      status: 'approved',
      approvedExceptionCount: 0,
      pendingExceptionCount: 0
    },
    targetEvidence: {
      classification: 'brownfield-grounded',
      seedEvidenceVerified: true
    },
    design: {
      productDesignSystemCount: 1,
      initiativeDesignPackageCount: 1,
      approvedDesignPackageCount: 1,
      waitingForDesign: false,
      unverifiedExternalAssetCount: 0,
      exportBlockedByDesignAssets: false
    },
    discoveryRoadmap: {
      openBlockingFindingsCount: 0,
      pendingDecisionProposalsCount: 0,
      hasApprovedRoadmap: false
    },
    epicDelivery: {
      approved: false,
      hasVerifiedBatchManifest: false
    },
    activeJobs: [],
    staleSignals: [],
    blockers: [],
    nextActions: [],
    evaluatedAt: '2027-01-02T00:00:00Z' as FounderWorkflowStatusResponseDto['evaluatedAt'],
    ...overrides
  };
}

describe('deriveGuidedStepState', () => {
  it('defaults to Step 1 current when workflow status is undefined', () => {
    const state = deriveGuidedStepState(undefined);
    expect(state.recommendedStep).toBe('1');
    expect(state.steps.map((s) => s.status)).toEqual([
      'current',
      'upcoming',
      'upcoming',
      'upcoming',
      'upcoming'
    ]);
    expect(state.nextActionSummary.targetStep).toBe('1');
    expect(state.nextActionSummary.isAttentionRequired).toBe(false);
  });

  it('flags Step 1 needs-attention when policy is missing/unapproved or target is unknown', () => {
    const state = deriveGuidedStepState(
      makeBaseStatus({
        currentStage: 'discovery',
        policy: { status: 'missing', approvedExceptionCount: 0, pendingExceptionCount: 0 }
      })
    );
    expect(state.steps[0]?.status).toBe('needs-attention');
    expect(state.recommendedStep).toBe('1');
    expect(state.nextActionSummary.isAttentionRequired).toBe(true);

    const unknownTargetState = deriveGuidedStepState(
      makeBaseStatus({
        targetEvidence: { classification: 'unknown-target', seedEvidenceVerified: false }
      })
    );
    expect(unknownTargetState.steps[0]?.status).toBe('needs-attention');
  });

  it('flags Step 2 needs-attention when open findings or pending decisions exist', () => {
    const state = deriveGuidedStepState(
      makeBaseStatus({
        currentStage: 'discovery',
        discoveryRoadmap: {
          openBlockingFindingsCount: 2,
          pendingDecisionProposalsCount: 0,
          hasApprovedRoadmap: false
        }
      })
    );
    expect(state.steps[0]?.status).toBe('completed');
    expect(state.steps[1]?.status).toBe('needs-attention');
    expect(state.recommendedStep).toBe('2');
    expect(state.nextActionSummary.description).toContain('2 open questions');
  });

  it('flags Step 3 needs-attention when waiting for design', () => {
    const state = deriveGuidedStepState(
      makeBaseStatus({
        currentStage: 'epic-compilation',
        completedStages: ['product-setup', 'knowledge', 'discovery', 'roadmap'],
        design: {
          productDesignSystemCount: 1,
          initiativeDesignPackageCount: 1,
          approvedDesignPackageCount: 0,
          waitingForDesign: true,
          unverifiedExternalAssetCount: 0,
          exportBlockedByDesignAssets: false
        }
      })
    );
    expect(state.steps[2]?.status).toBe('needs-attention');
    expect(state.recommendedStep).toBe('3');
  });

  it('focuses Step 4 during review-approval', () => {
    const state = deriveGuidedStepState(
      makeBaseStatus({
        currentStage: 'review-approval',
        completedStages: ['product-setup', 'knowledge', 'discovery', 'roadmap', 'epic-compilation'],
        epicDelivery: {
          candidateId: 'cand-1',
          approved: false,
          hasVerifiedBatchManifest: false
        }
      })
    );
    expect(state.steps.slice(0, 3).map((s) => s.status)).toEqual([
      'completed',
      'completed',
      'completed'
    ]);
    expect(state.steps[3]?.status).toBe('current');
    expect(state.steps[4]?.status).toBe('upcoming');
    expect(state.recommendedStep).toBe('4');
  });

  it('flags Step 5 needs-attention when export is blocked by design assets or failed', () => {
    const state = deriveGuidedStepState(
      makeBaseStatus({
        currentStage: 'delivery',
        completedStages: [
          'product-setup',
          'knowledge',
          'discovery',
          'roadmap',
          'epic-compilation',
          'review-approval'
        ],
        design: {
          productDesignSystemCount: 1,
          initiativeDesignPackageCount: 1,
          approvedDesignPackageCount: 1,
          waitingForDesign: false,
          unverifiedExternalAssetCount: 2,
          exportBlockedByDesignAssets: true
        }
      })
    );
    expect(state.steps[4]?.status).toBe('needs-attention');
    expect(state.recommendedStep).toBe('5');
  });

  it('marks all 5 steps completed when all workflow stages are completed', () => {
    const state = deriveGuidedStepState(
      makeBaseStatus({
        currentStage: 'delivery',
        completedStages: [
          'product-setup',
          'knowledge',
          'discovery',
          'roadmap',
          'epic-compilation',
          'review-approval',
          'delivery'
        ],
        epicDelivery: {
          candidateId: 'cand-1',
          approved: true,
          latestExportStatus: 'succeeded',
          hasVerifiedBatchManifest: true
        }
      })
    );
    expect(state.steps.every((s) => s.status === 'completed')).toBe(true);
    expect(state.recommendedStep).toBe('5');
    expect(state.nextActionSummary.isAttentionRequired).toBe(false);
  });

  it('keeps nextActionSummary in plain English without low-level jargon', () => {
    const state = deriveGuidedStepState(makeBaseStatus());
    const combined =
      `${state.nextActionSummary.title} ${state.nextActionSummary.description}`.toLowerCase();
    expect(combined).not.toContain('digest');
    expect(combined).not.toContain('provenance');
    expect(combined).not.toContain('manifest');
    expect(combined).not.toContain('sha');
  });
});
