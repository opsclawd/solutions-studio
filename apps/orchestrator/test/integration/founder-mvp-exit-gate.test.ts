import { describe, expect, it } from 'vitest';
import { runFounderMvpExitGate } from '../../src/application/harness/runFounderMvpExitGate.js';
import { createFounderMvpExitGateAdapter } from '../harness/createFounderMvpExitGateAdapter.js';

describe('Founder MVP 6.6 — Cumulative Technical MVP Exit Gate (#152)', () => {
  it('proves the cumulative E1–E6 technical workflow, scope isolation, design & greenfield amendments, recovery, and Phase 1–4 gates deterministically', async () => {
    const adapter = createFounderMvpExitGateAdapter();
    const result = await runFounderMvpExitGate({
      adapter,
      silent: true,
      cleanup: true
    });

    // Anti-fabrication & fixture metadata invariants
    expect(result.success).toBe(true);
    expect(result.evidenceClass).toBe('FIXTURE_ONLY');
    expect(result.humanPilotCompleted).toBe(false);
    expect(result.founderSignOffClaimed).toBe(false);
    expect(result.realExternalMutationOccurred).toBe(false);
    expect(result.candidateSha).toBeTruthy();
    expect(result.syntheticFixtureNotices.length).toBeGreaterThanOrEqual(4);
    expect(result.limitations.length).toBeGreaterThanOrEqual(4);

    // Scenario A: Core workflow, scope isolation, no-design, recovery & staleness
    const core = result.coreNoDesignOutcome;
    expect(core.passed).toBe(true);
    expect(core.migrationsApplied).toBeGreaterThanOrEqual(37);
    expect(core.schemaVersion).toBeGreaterThanOrEqual(37);
    expect(core.isolatedProductAId).toBe('prod-mvp-a');
    expect(core.isolatedProductBId).toBe('prod-mvp-b');
    expect(core.crossScopeBlockedStatusCodes).toContain(400);
    expect(core.agentApprovalRejected).toBe(true);
    expect(core.unauthenticatedApprovalRejected).toBe(true);
    expect(core.humanFixtureApprovalRecorded).toBe(true);
    expect(core.plantedBlockerRejected).toBe(true);
    expect(core.blockerRemediated).toBe(true);
    expect(core.exportedIssueCount).toBeGreaterThanOrEqual(1);
    expect(core.realExternalMutationOccurred).toBe(false);
    expect(core.manifestId).toBeTruthy();
    expect(core.manifestIssueCount).toBeGreaterThanOrEqual(1);
    expect(core.batchCommand).toContain('releases start');
    expect(core.idempotentRetryProviderCalls).toBe(0);
    expect(core.stalenessDetectedAfterInputMutation).toBe(true);
    expect(core.unconfirmedStaleExportBlocked).toBe(true);
    expect(core.interruptedJobRecovered).toBe(true);
    expect(core.backupRestoreRestartVerified).toBe(true);

    // Scenario B: External design artifact integration
    const design = result.designArtifactOutcome;
    expect(design.passed).toBe(true);
    expect(design.designArtifactId).toBeTruthy();
    expect(design.designRevisionId).toBeTruthy();
    expect(design.unsafeContentRejected).toBe(true);
    expect(design.fixtureVisualInspectionConsentVerified).toBe(true);
    expect(design.fixtureVisualInspectionMode).toBe('fixture');
    expect(design.confirmedDesignObservationsRecorded).toBe(1);
    expect(design.designConflictDetectedAndResolved).toBe(true);
    expect(design.visualAcPresentInStories).toBe(true);
    expect(design.validExternalAssetPreflightPassed).toBe(true);
    expect(design.missingExternalAssetBlocked).toBe(true);
    expect(design.mutatedExternalAssetBlocked).toBe(true);
    expect(design.exportedWithVerifiedAssetRefs).toBe(true);
    expect(design.staleDesignRevisionBlockedExport).toBe(true);

    // Scenarios C, D, E: Greenfield policy & seed lifecycle, lightweight, brownfield
    const arch = result.architecturePolicyOutcome;
    expect(arch.passed).toBe(true);
    expect(arch.greenfieldPolicyId).toBeTruthy();
    expect(arch.greenfieldPlanningOnlyBootstrapDownloaded).toBe(true);
    expect(arch.unseededExportBlocked).toBe(true);
    expect(arch.vacuousTestSeedRejected).toBe(true);
    expect(arch.failedBoundaryViolationSeedRejected).toBe(true);
    expect(arch.agentSeedSubmissionRejected).toBe(true);
    expect(arch.fixtureSeedAcceptedAndResumed).toBe(true);
    expect(arch.foundationToFeatureOrderVerified).toBe(true);
    expect(arch.policyConstraintsPresentInIssuesAndManifest).toBe(true);
    expect(arch.unapprovedExceptionBlocked).toBe(true);
    expect(arch.staleSeedRejectedOnCommitDrift).toBe(true);
    expect(arch.lightweightRegressionPassed).toBe(true);
    expect(arch.brownfieldPreserveExistingPassed).toBe(true);

    // Scenarios F & G: Legacy migration & prior Phase 1-4 gates
    const legacy = result.legacyAndPriorGatesOutcome;
    expect(legacy.passed).toBe(true);
    expect(legacy.legacyRecordsMigratedCount).toBeGreaterThanOrEqual(2);
    expect(legacy.legacyEntityIdsPreserved).toBe(true);
    expect(legacy.phase1Passed).toBe(true);
    expect(legacy.phase2Passed).toBe(true);
    expect(legacy.phase3Passed).toBe(true);
    expect(legacy.phase4Passed).toBe(true);
  }, 180000);
});
