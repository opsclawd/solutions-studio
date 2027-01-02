import { describe, expect, it } from 'vitest';
import type { EpicCompilationCandidateDetailResponseDto } from '@solutions-studio/contracts';
import { EPIC_COMPILATION_BLOCKER_CODES, createInstant } from '@solutions-studio/domain';
import {
  deriveEpicPipelineStepperState,
  resolveEpicBlockerAction
} from '../../src/features/epic/state/epicPipelineStepper';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const DIGEST_A = 'a'.repeat(64);

function makeDetail(
  overrides: Partial<EpicCompilationCandidateDetailResponseDto> = {}
): EpicCompilationCandidateDetailResponseDto {
  const base: EpicCompilationCandidateDetailResponseDto = {
    candidate: {
      id: 'cand-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateVersion: 1,
      jobId: 'job-1',
      originKind: 'roadmap-epic',
      lifecycleStatus: 'waiting-for-decision',
      inputManifest: {
        productId: 'prod-1',
        initiativeId: 'init-1',
        originKind: 'roadmap-epic',
        approvedBaselineId: 'base-1',
        approvedBaselineDigest: DIGEST_A,
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        target: {
          mode: 'registered-execution',
          targetStatus: 'pinned-verified',
          repositoryId: 'repo-1',
          repositorySlug: 'acme/repo',
          repositorySnapshotId: 'snap-1',
          commitSha: '1234567890abcdef1234567890abcdef12345678',
          snapshotManifestDigest: DIGEST_A
        },
        designBranch: { mode: 'no-design', required: false },
        inputDigest: DIGEST_A,
        stageInputDigests: {
          'behavioral-spec': DIGEST_A,
          'architecture-foundation': DIGEST_A,
          'shared-solution-design': DIGEST_A,
          'conditional-artifacts': DIGEST_A,
          'story-decomposition': DIGEST_A,
          'independent-review': DIGEST_A,
          'assemble-handoff-candidate': DIGEST_A
        }
      } as EpicCompilationCandidateDetailResponseDto['candidate']['inputManifest'],
      stages: [
        {
          stageKey: 'compile-epic-scope-spec',
          stageOrder: 0,
          status: 'waiting-for-decision',
          summary: 'Awaiting founder decisions',
          resultRefs: [],
          stageInputDigest: DIGEST_A,
          updatedAt: NOW
        },
        {
          stageKey: 'resolve-architecture-and-foundation',
          stageOrder: 1,
          status: 'pending',
          summary: 'Pending',
          resultRefs: [],
          stageInputDigest: DIGEST_A,
          updatedAt: NOW
        }
      ],
      readiness: {
        status: 'blocked',
        isExecutionReady: false,
        isPlanningOnly: false,
        isPlanningDownloadable: false,
        canApproveForExecution: false,
        blockers: [
          {
            code: 'WAITING_FOR_DECISION',
            message: '2 open founder proposals block compilation'
          }
        ],
        evaluatedAt: NOW
      },
      approvalStatus: 'unapproved',
      candidateDigest: DIGEST_A,
      createdAt: NOW,
      updatedAt: NOW,
      version: 1,
      createdBy: 'founder-1'
    } as EpicCompilationCandidateDetailResponseDto['candidate'],
    job: {
      id: 'job-1',
      productId: 'prod-1',
      kind: 'epic-compilation',
      status: 'waiting-for-decision',
      createdAt: NOW,
      updatedAt: NOW,
      createdBy: 'founder-1'
    } as unknown as EpicCompilationCandidateDetailResponseDto['job'],
    attempts: []
  };
  return { ...base, ...overrides };
}

describe('epicPipelineStepper', () => {
  it('maps every EpicCompilationBlockerCode to a concrete scroll or external action', () => {
    for (const code of EPIC_COMPILATION_BLOCKER_CODES) {
      const action = resolveEpicBlockerAction(
        { code, message: `Blocker ${code}` },
        {
          productId: 'prod-1',
          initiativeId: 'init-1',
          sessionId: 'sess-1',
          hasInlineDecisionQueue: true
        }
      );
      expect(action.label.length).toBeGreaterThan(0);
      if (action.kind === 'scroll') {
        expect(action.targetAnchorId).toBeTruthy();
        expect(action.targetStageFilter).toBeTruthy();
      } else {
        expect(action.externalUrl).toContain('productId=prod-1');
      }
    }
  });

  it('prioritizes open Founder Decisions and inline Resume when decisions clear', () => {
    const detail = makeDetail();
    const openState = deriveEpicPipelineStepperState(detail, {
      sessionId: 'sess-1',
      actionableCount: 2,
      totalCount: 2,
      isDecisionQueueClear: false
    });
    expect(openState.nextRequiredAction.title).toBe('Founder Decisions Required');
    expect(openState.nextRequiredAction.targetAnchorId).toBe('epic-inline-decision-queue');
    expect(openState.steps[0].id).toBe('decisions');
    expect(openState.steps[0].badge).toBe('2');

    const clearedState = deriveEpicPipelineStepperState(detail, {
      sessionId: 'sess-1',
      actionableCount: 0,
      totalCount: 2,
      isDecisionQueueClear: true
    });
    expect(clearedState.nextRequiredAction.title).toContain('Decisions Cleared');
    expect(clearedState.nextRequiredAction.targetAnchorId).toBe('epic-inline-decision-queue');
  });

  it('routes to Delivery & Export when candidate is approved and blockers are empty', () => {
    const base = makeDetail();
    const approvedDetail = makeDetail({
      candidate: {
        ...base.candidate,
        lifecycleStatus: 'compiled-ready',
        approvalStatus: 'approved',
        readiness: {
          ...base.candidate.readiness,
          status: 'execution-ready',
          isExecutionReady: true,
          canApproveForExecution: true,
          blockers: []
        }
      }
    });
    const state = deriveEpicPipelineStepperState(approvedDetail);
    expect(state.nextRequiredAction.title).toBe('Ready for Delivery & Export');
    expect(state.nextRequiredAction.targetAnchorId).toBe('epic-panel-handoff-package');
    expect(state.nextRequiredAction.targetStageFilter).toBe('delivery');
  });
});
