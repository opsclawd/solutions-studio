import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FounderWorkflowStatusResponseDto } from '@solutions-studio/contracts';
import { WorkflowStatusBanner } from '../../src/features/workflow/components/WorkflowStatusBanner';
import {
  JobRecoveryDrawer,
  dispatchJobRecoveryAction,
  type JobRecoveryDispatchDeps
} from '../../src/features/workflow/components/JobRecoveryDrawer';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn()
  })
}));

describe('WorkflowStatusBanner and JobRecoveryDrawer', () => {
  it('renders fail-closed scope alert when scopeError is present', () => {
    const html = renderToStaticMarkup(
      <WorkflowStatusBanner scopeError="Cross-scope ownership violation" />
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('Scope Blocked (Fail-Closed)');
    expect(html).toContain('Cross-scope ownership violation');
    expect(html).toContain('Return to Product Overview');
  });

  it('renders stage stepper, target badge, blockers, and next actions', () => {
    const status: FounderWorkflowStatusResponseDto = {
      productId: 'prod-1',
      productName: 'Alpha',
      productLifecycleState: 'ACTIVE',
      isLegacyProduct: false,
      currentStage: 'epic-compilation',
      completedStages: ['product-setup', 'knowledge'],
      policy: {
        status: 'approved',
        approvedExceptionCount: 0,
        pendingExceptionCount: 0
      },
      targetEvidence: {
        classification: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'acme/alpha',
        seedEvidenceVerified: false
      },
      design: {
        designBranchMode: 'design-brief-return',
        productDesignSystemCount: 0,
        initiativeDesignPackageCount: 0,
        approvedDesignPackageCount: 0,
        waitingForDesign: true,
        unverifiedExternalAssetCount: 0,
        exportBlockedByDesignAssets: false
      },
      discoveryRoadmap: {
        openBlockingFindingsCount: 0,
        pendingDecisionProposalsCount: 0,
        hasApprovedRoadmap: false
      },
      epicDelivery: {
        candidateId: 'cand-1',
        approved: false,
        hasVerifiedBatchManifest: false
      },
      activeJobs: [],
      staleSignals: [],
      blockers: [
        {
          code: 'WAITING_FOR_DESIGN',
          severity: 'blocking',
          message: 'Waiting for design package',
          affectedStage: 'epic-compilation',
          actionLabel: 'Import Design',
          actionHref: '/knowledge?productId=prod-1&section=design'
        }
      ],
      nextActions: [
        {
          id: 'import-design',
          label: 'Import Design Package',
          reason: 'Supply design revision',
          href: '/knowledge?productId=prod-1&section=design',
          stage: 'epic-compilation',
          priority: 'primary'
        }
      ],
      evaluatedAt: '2026-12-24T00:00:00.000Z' as FounderWorkflowStatusResponseDto['evaluatedAt']
    };

    const html = renderToStaticMarkup(<WorkflowStatusBanner status={status} />);
    expect(html).toContain('Greenfield Planning-Only');
    expect(html).toContain('Waiting for design package');
    expect(html).toContain('Import Design Package');
  });

  it('renders kind-aware recovery buttons for failed, waiting, and cancelled jobs', () => {
    const html = renderToStaticMarkup(
      <JobRecoveryDrawer
        productId="prod-1"
        initiativeId="init-1"
        jobs={[
          {
            jobId: 'job-epic-fail',
            kind: 'epic-compilation',
            status: 'failed',
            progress: { completedStages: 2, totalStages: 7 },
            initiativeId: 'init-1',
            candidateId: 'cand-1',
            canCancel: true,
            canRetry: true,
            canResume: false,
            recoveryMode: 'epic-retry'
          },
          {
            jobId: 'job-disc-cancel',
            kind: 'discovery',
            status: 'cancelled',
            progress: { completedStages: 1, totalStages: 4 },
            initiativeId: 'init-1',
            canCancel: false,
            canRetry: false,
            canResume: false,
            recoveryMode: 'start-new-run'
          }
        ]}
      />
    );
    expect(html).toContain('job-epic-fail');
    expect(html).toContain('Retry');
    expect(html).toContain('Cancel');
    expect(html).toContain('job-disc-cancel');
    expect(html).toContain('Start New Run');
  });

  it('dispatches kind-aware recovery actions for epic-retry, epic-refresh-resume, job-resume, and cancel', async () => {
    const makeDeps = (): JobRecoveryDispatchDeps => ({
      retryEpicCompilation: vi.fn().mockResolvedValue({}),
      cancelEpicCompilation: vi.fn().mockResolvedValue({}),
      resumeBackgroundJob: vi.fn().mockResolvedValue({}),
      cancelBackgroundJob: vi.fn().mockResolvedValue({}),
      navigate: vi.fn(),
      onSelectJobId: vi.fn(),
      onRecovered: vi.fn()
    });

    // 1. epic-retry
    const retryDeps = makeDeps();
    await dispatchJobRecoveryAction(
      'retry',
      'prod-1',
      'init-1',
      {
        jobId: 'job-epic-fail',
        kind: 'epic-compilation',
        status: 'failed',
        progress: { completedStages: 2, totalStages: 7 },
        initiativeId: 'init-1',
        candidateId: 'cand-1',
        canCancel: true,
        canRetry: true,
        canResume: false,
        recoveryMode: 'epic-retry'
      },
      retryDeps
    );
    expect(retryDeps.retryEpicCompilation).toHaveBeenCalledWith(
      'prod-1',
      'init-1',
      'cand-1',
      expect.objectContaining({ rationale: expect.any(String) })
    );
    expect(retryDeps.onRecovered).toHaveBeenCalledTimes(1);

    // 2. epic-refresh-resume (waiting-for-design -> stage=design)
    const refreshDeps = makeDeps();
    await dispatchJobRecoveryAction(
      'resume',
      'prod-1',
      'init-1',
      {
        jobId: 'job-wait-design',
        kind: 'epic-compilation',
        status: 'waiting-for-design',
        progress: { completedStages: 2, totalStages: 7 },
        initiativeId: 'init-1',
        candidateId: 'cand-2',
        canCancel: true,
        canRetry: false,
        canResume: true,
        recoveryMode: 'epic-refresh-resume'
      },
      refreshDeps
    );
    expect(refreshDeps.onSelectJobId).toHaveBeenCalledWith('job-wait-design');
    expect(refreshDeps.navigate).toHaveBeenCalledWith(
      '/epic?productId=prod-1&initiativeId=init-1&candidateId=cand-2&jobId=job-wait-design&stage=design'
    );
    expect(refreshDeps.resumeBackgroundJob).not.toHaveBeenCalled();

    // 3. job-resume (non-epic discovery job)
    const resumeDeps = makeDeps();
    await dispatchJobRecoveryAction(
      'resume',
      'prod-1',
      'init-1',
      {
        jobId: 'job-disc-wait',
        kind: 'discovery',
        status: 'waiting-for-decision',
        progress: { completedStages: 1, totalStages: 4 },
        initiativeId: 'init-1',
        canCancel: true,
        canRetry: false,
        canResume: true,
        recoveryMode: 'job-resume'
      },
      resumeDeps
    );
    expect(resumeDeps.resumeBackgroundJob).toHaveBeenCalledWith(
      'prod-1',
      'job-disc-wait',
      expect.objectContaining({ rationale: expect.any(String) }),
      'init-1'
    );
    expect(resumeDeps.onRecovered).toHaveBeenCalledTimes(1);

    // 4. cancel (epic-compilation vs non-epic)
    const cancelEpicDeps = makeDeps();
    await dispatchJobRecoveryAction(
      'cancel',
      'prod-1',
      'init-1',
      {
        jobId: 'job-epic-run',
        kind: 'epic-compilation',
        status: 'running',
        progress: { completedStages: 3, totalStages: 7 },
        initiativeId: 'init-1',
        candidateId: 'cand-3',
        canCancel: true,
        canRetry: false,
        canResume: false,
        recoveryMode: 'none'
      },
      cancelEpicDeps
    );
    expect(cancelEpicDeps.cancelEpicCompilation).toHaveBeenCalledWith(
      'prod-1',
      'init-1',
      'cand-3',
      expect.objectContaining({ reason: expect.any(String) })
    );
    expect(cancelEpicDeps.cancelBackgroundJob).not.toHaveBeenCalled();

    const cancelNonEpicDeps = makeDeps();
    await dispatchJobRecoveryAction(
      'cancel',
      'prod-1',
      'init-1',
      {
        jobId: 'job-disc-run',
        kind: 'discovery',
        status: 'running',
        progress: { completedStages: 1, totalStages: 4 },
        initiativeId: 'init-1',
        canCancel: true,
        canRetry: false,
        canResume: false,
        recoveryMode: 'none'
      },
      cancelNonEpicDeps
    );
    expect(cancelNonEpicDeps.cancelBackgroundJob).toHaveBeenCalledWith(
      'prod-1',
      'job-disc-run',
      expect.objectContaining({ reason: expect.any(String) }),
      'init-1'
    );
  });
});
