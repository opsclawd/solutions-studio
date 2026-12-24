import {
  createActorId,
  createInitiativeId,
  createProductId,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  LEGACY_INITIATIVE_SCOPE,
  now as nowInstant
} from '@solutions-studio/domain';
import { MigrateLegacyScopeUseCase } from '../../use-cases/product/MigrateLegacyScopeUseCase.js';
import { runPhase4ExitGate } from '../runPhase4ExitGate.js';
import { bootScenarioServer, createProductAndInitiative } from './harnessHelpers.js';
import type { FounderMvpExitGateAdapter, LegacyAndPriorGatesOutcome } from './types.js';

export async function runLegacyAndPriorGatesScenario(
  adapter: FounderMvpExitGateAdapter,
  log?: (msg: string) => void
): Promise<LegacyAndPriorGatesOutcome> {
  log?.('[Scenario F] Verifying legacy scope migration compatibility...');
  const ctx = await bootScenarioServer(adapter);
  let legacyRecordsMigratedCount = 0;
  let legacyEntityIdsPreserved = false;

  try {
    const { app, composed } = ctx;
    const now = nowInstant();
    const legacyReqId = createRequirementId('req-legacy-1');
    const legacyRevId = createRequirementRevisionId('req-rev-legacy-1');
    const legacyBaselineId = createRequirementsBaselineId('base-legacy-1');

    const legacyRev = createRequirementRevision({
      id: legacyRevId,
      requirementId: legacyReqId,
      revision: 1,
      statement: 'Legacy scope record to be migrated without ID mutation.',
      category: 'business-rule',
      origin: 'ASSUMED',
      rationale: 'Legacy compatibility verification',
      scope: LEGACY_INITIATIVE_SCOPE,
      actorId: createActorId('lead-reviewer'),
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR'
    });
    await composed.repository.saveRequirementRevision(legacyRev);
    await composed.repository.saveRequirementsBaseline(
      createRequirementsBaseline({
        id: legacyBaselineId,
        requirements: [legacyRev],
        scope: LEGACY_INITIATIVE_SCOPE,
        createdAt: now,
        createdBy: createReviewerId('lead-reviewer')
      })
    );

    const target = await createProductAndInitiative(app, {
      productId: 'prod-legacy-target',
      productName: 'Migrated Legacy Product',
      productSlug: 'migrated-legacy-product',
      initiativeId: 'init-legacy-target',
      initiativeName: 'Migrated Legacy Initiative',
      initiativeSlug: 'migrated-legacy-initiative'
    });

    const migrateUseCase = new MigrateLegacyScopeUseCase(composed.repository);
    const migrated = await migrateUseCase.execute({
      targetProductId: target.productId,
      targetInitiativeId: target.initiativeId,
      migrateAll: true,
      migratedBy: 'lead-reviewer',
      rationale: '[SYNTHETIC FIXTURE] Legacy compatibility migration check'
    });

    legacyRecordsMigratedCount =
      migrated.migratedCounts.requirementRevisions +
      migrated.migratedCounts.baselines +
      migrated.migratedCounts.stories;

    const targetScope = {
      kind: 'initiative' as const,
      productId: createProductId(target.productId),
      initiativeId: createInitiativeId(target.initiativeId)
    };
    const loadedRev = await composed.repository.getRequirementRevision(legacyRevId, targetScope);
    const loadedBaseline = await composed.repository.getRequirementsBaseline(
      legacyBaselineId,
      targetScope
    );
    legacyEntityIdsPreserved =
      loadedRev?.id === legacyRevId && loadedBaseline?.id === legacyBaselineId;
  } finally {
    await ctx.close();
  }

  log?.('[Scenario G] Executing prior Phase 1–4 regression exit gates...');
  const phase4Result = await runPhase4ExitGate({
    adapter: adapter.createPhase4Adapter(),
    silent: true,
    cleanup: true
  });

  const phase1Passed = phase4Result.priorPhaseGatesOutcome.phase1Passed;
  const phase2Passed = phase4Result.priorPhaseGatesOutcome.phase2Passed;
  const phase3Passed = phase4Result.priorPhaseGatesOutcome.phase3Passed;
  const phase4Passed = phase4Result.success && phase4Result.pilotReady;

  return {
    passed:
      legacyRecordsMigratedCount >= 2 &&
      legacyEntityIdsPreserved &&
      phase1Passed &&
      phase2Passed &&
      phase3Passed &&
      phase4Passed,
    legacyRecordsMigratedCount,
    legacyEntityIdsPreserved,
    phase1Passed,
    phase2Passed,
    phase3Passed,
    phase4Passed,
    phase4Result
  };
}
