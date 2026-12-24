import cp from 'node:child_process';
import { runCoreNoDesignScenario } from './founder-mvp/runCoreNoDesignScenario.js';
import { runDesignArtifactScenario } from './founder-mvp/runDesignArtifactScenario.js';
import { runArchitecturePolicyScenarios } from './founder-mvp/runArchitecturePolicyScenarios.js';
import { runLegacyAndPriorGatesScenario } from './founder-mvp/runLegacyAndPriorGatesScenario.js';
import type { FounderMvpExitGateOptions, FounderMvpExitGateResult } from './founder-mvp/types.js';

export type {
  FounderMvpExitGateAdapter,
  FounderMvpExitGateOptions,
  FounderMvpExitGateResult,
  CoreNoDesignOutcome,
  DesignArtifactOutcome,
  ArchitecturePolicyOutcome,
  LegacyAndPriorGatesOutcome
} from './founder-mvp/types.js';

function resolveHeadCommitSha(): string {
  try {
    return cp.execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown-commit-sha';
  }
}

export async function runFounderMvpExitGate(
  options: FounderMvpExitGateOptions
): Promise<FounderMvpExitGateResult> {
  const startedAt = Date.now();
  const log = options.silent ? undefined : (options.log ?? ((msg: string) => console.log(msg)));
  const candidateSha = options.candidateSha ?? resolveHeadCommitSha();

  const coreNoDesignOutcome = await runCoreNoDesignScenario(options.adapter, log);
  const designArtifactOutcome = await runDesignArtifactScenario(options.adapter, log);
  const architecturePolicyOutcome = await runArchitecturePolicyScenarios(options.adapter, log);
  const legacyAndPriorGatesOutcome = await runLegacyAndPriorGatesScenario(options.adapter, log);

  const success =
    coreNoDesignOutcome.passed &&
    designArtifactOutcome.passed &&
    architecturePolicyOutcome.passed &&
    legacyAndPriorGatesOutcome.passed;

  return {
    success,
    evidenceClass: 'FIXTURE_ONLY',
    humanPilotCompleted: false,
    founderSignOffClaimed: false,
    realExternalMutationOccurred: false,
    candidateSha,
    durationMs: Date.now() - startedAt,
    executedAt: new Date().toISOString(),
    coreNoDesignOutcome,
    designArtifactOutcome,
    architecturePolicyOutcome,
    legacyAndPriorGatesOutcome,
    syntheticFixtureNotices: [
      '[SYNTHETIC FIXTURE] All approvals were executed with TestAuthenticator human fixture personas, not real founder sign-off.',
      '[SYNTHETIC FIXTURE] Visual inspection used FixtureVisualInspectionGateway (providerMode: fixture) and fixture-confirmed observations.',
      '[SYNTHETIC FIXTURE] Greenfield seed evidence used simulated FakeRepositoryReader commits and synthetic gate attestations.',
      '[SYNTHETIC FIXTURE] GitHub exports used FakeBacklogExportGateway with ALLOW_REAL_BACKLOG_MUTATION=false (zero live repository mutations).'
    ],
    limitations: [
      'Real LLM generation provider (agy/opencode) quality and latency are not evaluated by this deterministic fixture gate.',
      'Real visual-capable provider inspection and real downstream SDLC execution-agent asset access require human-operated smoke verification.',
      'Real greenfield repository onboarding, non-vacuous test/boundary-checker execution, and CI branch protection require human operator verification.',
      'Passing this technical exit gate does NOT close the human-operated product pilot (#153) or constitute actual founder sign-off.'
    ]
  };
}
