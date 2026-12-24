import { describe, expect, it } from 'vitest';
import {
  FounderWorkflowStatusResponseDtoSchema,
  WorkflowActiveJobSummaryDtoSchema
} from '@solutions-studio/contracts';

const NOW = '2026-12-24T00:00:00.000Z';

describe('FounderWorkflowStatusResponseDtoSchema', () => {
  it('parses a valid scoped workflow status payload', () => {
    const parsed = FounderWorkflowStatusResponseDtoSchema.parse({
      productId: 'prod-1',
      productName: 'Test Product',
      productLifecycleState: 'ACTIVE',
      isLegacyProduct: false,
      initiativeId: 'init-1',
      initiativeName: 'Test Initiative',
      initiativeLifecycleState: 'ACTIVE',
      currentStage: 'epic-compilation',
      completedStages: ['product-setup', 'knowledge', 'discovery', 'roadmap'],
      policy: {
        status: 'approved',
        policyId: 'pol-1',
        policyName: 'Default Policy',
        profileId: 'clean-architecture-pragmatic-ddd-modular-monolith',
        activeRevisionId: 'polrev-1',
        activeRevisionDigest: 'a'.repeat(64),
        approvedExceptionCount: 0,
        pendingExceptionCount: 0
      },
      targetEvidence: {
        classification: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'acme/new-service',
        seedEvidenceVerified: false
      },
      design: {
        designBranchMode: 'no-design',
        productDesignSystemCount: 0,
        initiativeDesignPackageCount: 0,
        approvedDesignPackageCount: 0,
        waitingForDesign: false,
        unverifiedExternalAssetCount: 0,
        exportBlockedByDesignAssets: false
      },
      discoveryRoadmap: {
        openBlockingFindingsCount: 0,
        pendingDecisionProposalsCount: 0,
        frozenBaselineId: 'base-1',
        hasApprovedRoadmap: false,
        initiativeMode: 'direct-epic'
      },
      epicDelivery: {
        candidateId: 'cand-1',
        candidateVersion: 1,
        lifecycleStatus: 'compiled-planning-only',
        readinessStatus: 'planning-only',
        approved: false,
        hasVerifiedBatchManifest: false
      },
      activeJobs: [
        {
          jobId: 'job-1',
          kind: 'epic-compilation',
          status: 'failed',
          progress: {
            completedStages: 2,
            totalStages: 7,
            currentStage: 'resolve-architecture-and-foundation'
          },
          initiativeId: 'init-1',
          candidateId: 'cand-1',
          failure: { category: 'transient', message: 'Network timeout', retryable: true },
          canCancel: true,
          canRetry: true,
          canResume: false,
          recoveryMode: 'epic-retry'
        }
      ],
      staleSignals: [],
      blockers: [],
      nextActions: [
        {
          id: 'review-and-approve-epic',
          label: 'Review & Approve Epic Candidate',
          reason: 'Approve compiled stages before export.',
          href: '/epic?productId=prod-1&initiativeId=init-1&candidateId=cand-1&stage=approval',
          stage: 'review-approval',
          priority: 'primary'
        }
      ],
      evaluatedAt: NOW
    });

    expect(parsed.currentStage).toBe('epic-compilation');
    expect(parsed.activeJobs[0]?.recoveryMode).toBe('epic-retry');
  });

  it('rejects epic-retry without candidateId or initiativeId', () => {
    expect(() =>
      WorkflowActiveJobSummaryDtoSchema.parse({
        jobId: 'job-1',
        kind: 'epic-compilation',
        status: 'failed',
        progress: { completedStages: 1, totalStages: 7 },
        canCancel: true,
        canRetry: true,
        canResume: false,
        recoveryMode: 'epic-retry'
      })
    ).toThrow(/requires both initiativeId and candidateId/);
  });

  it('rejects cancelled jobs with canRetry=true or wrong recoveryMode', () => {
    expect(() =>
      WorkflowActiveJobSummaryDtoSchema.parse({
        jobId: 'job-2',
        kind: 'discovery',
        status: 'cancelled',
        progress: { completedStages: 1, totalStages: 4 },
        canCancel: false,
        canRetry: true,
        canResume: false,
        recoveryMode: 'start-new-run'
      })
    ).toThrow(/Cancelled jobs/);
  });
});
