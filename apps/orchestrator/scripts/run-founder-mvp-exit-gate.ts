#!/usr/bin/env tsx
import cp from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  runFounderMvpExitGate,
  type FounderMvpExitGateResult
} from '../src/application/harness/runFounderMvpExitGate.js';
import { createFounderMvpExitGateAdapter } from '../test/harness/createFounderMvpExitGateAdapter.js';

export interface FounderMvpCliArgs {
  readonly provider: 'fake' | 'agy' | 'opencode';
  readonly model?: string;
  readonly candidateSha?: string;
  readonly runs: number;
  readonly outputJson?: string;
  readonly outputMarkdown?: string;
  readonly silent: boolean;
}

export function parseArgs(args: string[]): FounderMvpCliArgs {
  let provider: 'fake' | 'agy' | 'opencode' =
    (process.env.GENERATION_PROVIDER as 'fake' | 'agy' | 'opencode') ?? 'fake';
  let model: string | undefined = process.env.MODEL_NAME;
  let candidateSha: string | undefined = process.env.CANDIDATE_SHA;
  let runs = 1;
  let outputJson: string | undefined;
  let outputMarkdown: string | undefined;
  let silent = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--provider' && i + 1 < args.length) {
      const val = args[++i];
      if (val === 'fake' || val === 'agy' || val === 'opencode') {
        provider = val;
      } else {
        throw new Error(`Invalid provider '${val}'. Must be fake, agy, or opencode.`);
      }
    } else if (arg === '--model' && i + 1 < args.length) {
      model = args[++i];
    } else if (arg === '--candidate-sha' && i + 1 < args.length) {
      candidateSha = args[++i];
    } else if (arg === '--runs' && i + 1 < args.length) {
      const parsed = parseInt(args[++i] ?? '', 10);
      if (Number.isNaN(parsed) || parsed < 1) {
        throw new Error(`--runs must be a positive integer, got '${args[i]}'`);
      }
      runs = parsed;
    } else if ((arg === '--output' || arg === '--json') && i + 1 < args.length) {
      outputJson = path.resolve(process.cwd(), args[++i]!);
    } else if ((arg === '--output-markdown' || arg === '--report') && i + 1 < args.length) {
      outputMarkdown = path.resolve(process.cwd(), args[++i]!);
    } else if (arg === '--silent') {
      silent = true;
    } else if (arg === '--help' || arg === '-h') {
      console.log(`
Usage: tsx scripts/run-founder-mvp-exit-gate.ts [options]

Options:
  --provider <fake|agy|opencode>   Generation provider (default: fake)
  --model <modelName>              Model name (required when provider != fake)
  --candidate-sha <commitSha>      Candidate commit SHA to bind validation run to
  --runs <count>                   Number of independent validation runs (default: 1)
  --output <jsonPath>              Path to write JSON summary report
  --output-markdown <mdPath>       Path to write Markdown summary report
  --silent                         Suppress standard output logging
`);
      process.exit(0);
    }
  }

  if (provider !== 'fake') {
    throw new Error(
      `Unsupported provider '${provider}' for fixture exit gate CLI. Only 'fake' is supported here; use 'pnpm smoke:generation' for real-provider verification.`
    );
  }

  return {
    provider,
    model,
    candidateSha,
    runs,
    outputJson,
    outputMarkdown,
    silent
  };
}

export interface FounderMvpRunSummary {
  readonly runIndex: number;
  readonly runId: string;
  readonly durationMs: number;
  readonly success: boolean;
  readonly result?: FounderMvpExitGateResult;
  readonly error?: string;
}

export function generateFounderMvpMarkdownReport(
  args: FounderMvpCliArgs,
  summaries: readonly FounderMvpRunSummary[],
  totalDurationMs: number,
  candidateSha: string
): string {
  const allPassed = summaries.length > 0 && summaries.every((s) => s.success);
  const statusLabel = allPassed ? 'TECHNICAL_FIXTURE_GATE_PASSED' : 'TECHNICAL_FIXTURE_GATE_FAILED';

  const rows = summaries.map((s) => {
    if (!s.result) {
      return `| Run ${s.runIndex} | ${s.runId} | FAIL | ${(s.durationMs / 1000).toFixed(1)}s | ${s.error ?? 'Failed'} |`;
    }
    const r = s.result;
    return `| Run ${s.runIndex} | ${s.runId} | PASS | ${(s.durationMs / 1000).toFixed(1)}s | Migrations=${r.coreNoDesignOutcome.migrationsApplied}, IdempotentRetryCalls=${r.coreNoDesignOutcome.idempotentRetryProviderCalls}, Design=${r.designArtifactOutcome.passed}, ArchPolicy=${r.architecturePolicyOutcome.passed}, Phase1-4=${r.legacyAndPriorGatesOutcome.passed} |`;
  });

  return `# Founder MVP Cumulative Technical Exit Gate Report

- **Status:** \`${statusLabel}\`
- **Evidence Class:** \`FIXTURE_ONLY\` (SYNTHETIC FIXTURE)
- **Human Pilot Completed:** \`false\` (Passing this technical exit gate does NOT close the human pilot #153)
- **Founder Sign-Off Claimed:** \`false\` (No actual founder sign-off is claimed by this automated report)
- **Real External Mutation Occurred:** \`false\`
- **Candidate SHA:** \`${candidateSha}\`
- **Provider:** \`${args.provider}\`${args.model ? ` (\`${args.model}\`)` : ''}
- **Total Duration:** ${(totalDurationMs / 1000).toFixed(1)}s

## Synthetic Fixture & Anti-Fabrication Notice

All approvals, visual inspections (\`FixtureVisualInspectionGateway\`, \`providerMode: fixture\`), greenfield seed evidence (\`FakeRepositoryReader\`), and GitHub backlog exports (\`FakeBacklogExportGateway\`) in this run are **SYNTHETIC FIXTURE** artifacts. They verify deterministic technical invariants and fail-closed boundaries only.

## Run Summary

| Run | Run ID | Outcome | Duration | Witness |
| --- | --- | --- | --- | --- |
${rows.join('\n')}

## Limitations & Human Pilot Boundary

- Real generation provider (\`agy\`/\`opencode\`) quality and latency are NOT evaluated by fixture runs.
- Real visual-capable provider inspection and real downstream SDLC execution-agent asset access require human-operated smoke verification.
- Real greenfield repository onboarding, non-vacuous test/boundary-checker execution, and CI branch protection require human operator verification.
- Actual human pilot execution (#153) and founder sign-off remain **AWAITING_HUMAN_PILOT**.
`;
}

function resolveHeadSha(): string {
  return cp.execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const headSha = resolveHeadSha();
  if (args.candidateSha && args.candidateSha !== headSha) {
    throw new Error(
      `Candidate SHA mismatch: --candidate-sha '${args.candidateSha}' does not match HEAD '${headSha}'`
    );
  }
  const candidateSha = args.candidateSha ?? headSha;

  const summaries: FounderMvpRunSummary[] = [];
  const totalStart = Date.now();

  for (let i = 1; i <= args.runs; i++) {
    const runStart = Date.now();
    const runId = `founder-mvp-run-${i}-${Date.now()}`;
    try {
      const result = await runFounderMvpExitGate({
        adapter: createFounderMvpExitGateAdapter(),
        candidateSha,
        silent: args.silent
      });
      summaries.push({
        runIndex: i,
        runId,
        durationMs: Date.now() - runStart,
        success: result.success,
        result
      });
    } catch (err) {
      summaries.push({
        runIndex: i,
        runId,
        durationMs: Date.now() - runStart,
        success: false,
        error: err instanceof Error ? err.message : String(err)
      });
    }
  }

  const totalDurationMs = Date.now() - totalStart;
  const allPassed = summaries.every((s) => s.success);

  if (args.outputJson) {
    await fs.mkdir(path.dirname(args.outputJson), { recursive: true });
    await fs.writeFile(
      args.outputJson,
      JSON.stringify(
        {
          evidenceClass: 'FIXTURE_ONLY',
          humanPilotCompleted: false,
          founderSignOffClaimed: false,
          realExternalMutationOccurred: false,
          candidateSha,
          allPassed,
          totalDurationMs,
          summaries
        },
        null,
        2
      ),
      'utf8'
    );
  }

  if (args.outputMarkdown) {
    await fs.mkdir(path.dirname(args.outputMarkdown), { recursive: true });
    await fs.writeFile(
      args.outputMarkdown,
      generateFounderMvpMarkdownReport(args, summaries, totalDurationMs, candidateSha),
      'utf8'
    );
  }

  if (!args.silent) {
    console.log(
      `Founder MVP Exit Gate (${candidateSha}): ${allPassed ? 'PASSED (FIXTURE_ONLY)' : 'FAILED'} in ${(totalDurationMs / 1000).toFixed(1)}s`
    );
  }

  if (!allPassed) {
    process.exitCode = 1;
  }
}

const isEntrypoint =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
