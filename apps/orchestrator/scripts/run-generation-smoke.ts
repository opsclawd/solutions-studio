import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  createActorId,
  createEvidenceLocator,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaselineId,
  createReviewerId,
  createSourceRevisionId,
  now
} from '@solutions-studio/domain';
import {
  CliExecutionTimeoutError,
  ExecutableNotFoundError,
  GenerationGatewayError
} from '../src/application/ports/generation/GenerationErrors.js';
import { composeOrchestratorHttpServer } from '../src/http/composition.js';
import { mapErrorToResponse } from '../src/http/errorMapper.js';
import type { ProviderType } from '../src/infrastructure/generation/GatewayFactory.js';
import { TestAuthenticator } from '../src/infrastructure/identity/TestAuthenticator.js';
import { SensitiveDataSanitizer } from '../src/infrastructure/observability/SensitiveDataSanitizer.js';
import { FilesystemRequirementsRepository } from '../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { resolveSecretFileVariables } from '../src/infrastructure/config/secretFileLoader.js';

export interface GenerationSmokeOptions {
  readonly provider?: ProviderType;
  readonly model?: string;
  readonly timeoutMs?: number;
  readonly agyBinPath?: string;
  readonly opencodeBinPath?: string;
  readonly serverUrl?: string;
  readonly authToken?: string;
  readonly baselineId?: string;
  readonly json?: boolean;
}

export interface GenerationSmokeReport {
  readonly ok: true;
  readonly mode: 'in-process' | 'http';
  readonly provider: string;
  readonly model: string;
  readonly artifactType: 'process-diagram';
  readonly projectionId: string;
  readonly contentHash: string;
  readonly repairsNeeded: number;
  readonly attemptCount: number;
  readonly durationMs: number;
  readonly artifact: string;
}

export function parseSmokeArgs(args: string[]): GenerationSmokeOptions {
  let provider: ProviderType | undefined;
  let model: string | undefined;
  let timeoutMs: number | undefined;
  let agyBinPath: string | undefined;
  let opencodeBinPath: string | undefined;
  let serverUrl: string | undefined;
  let authToken: string | undefined;
  let baselineId: string | undefined;
  let json = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: tsx scripts/run-generation-smoke.ts [options]\n' +
          'Options:\n' +
          '  --provider <agy|opencode|fake|fixture-replay>  Override GENERATION_PROVIDER\n' +
          '  --model <name>                                 Override GENERATION_MODEL\n' +
          '  --timeout-ms <ms>                              Override GENERATION_TIMEOUT_MS\n' +
          '  --agy-bin <path>                               Override AGY_BIN_PATH\n' +
          '  --opencode-bin <path>                          Override OPENCODE_BIN_PATH\n' +
          '  --server-url <url>                             Verify a running orchestrator HTTP server\n' +
          '  --auth-token <token>                           Bearer token for --server-url\n' +
          '  --baseline-id <id>                             Existing baseline ID when using --server-url\n' +
          '  --json                                         Emit machine-readable JSON report\n'
      );
      process.exit(0);
    } else if (arg === '--provider') {
      const val = args[++i];
      if (!['fake', 'agy', 'opencode', 'fixture-replay'].includes(val)) {
        throw new Error(`Invalid --provider: '${val}'`);
      }
      provider = val as ProviderType;
    } else if (arg === '--model') {
      model = args[++i];
    } else if (arg === '--timeout-ms') {
      const parsed = Number(args[++i]);
      if (!Number.isInteger(parsed) || parsed < 1000 || parsed > 600_000) {
        throw new Error('Invalid --timeout-ms (must be integer 1000..600000)');
      }
      timeoutMs = parsed;
    } else if (arg === '--agy-bin') {
      agyBinPath = args[++i];
    } else if (arg === '--opencode-bin') {
      opencodeBinPath = args[++i];
    } else if (arg === '--server-url') {
      serverUrl = args[++i];
    } else if (arg === '--auth-token') {
      authToken = args[++i];
    } else if (arg === '--baseline-id') {
      baselineId = args[++i];
    } else if (arg === '--json') {
      json = true;
    } else {
      throw new Error(`Unknown option: '${arg}'`);
    }
  }

  return {
    provider,
    model,
    timeoutMs,
    agyBinPath,
    opencodeBinPath,
    serverUrl,
    authToken,
    baselineId,
    json
  };
}

async function runHttpSmoke(options: GenerationSmokeOptions): Promise<GenerationSmokeReport> {
  const start = Date.now();
  const baseUrl = options.serverUrl!.replace(/\/+$/, '');
  const headers: Record<string, string> = {
    'content-type': 'application/json'
  };
  if (options.authToken) {
    headers.authorization = `Bearer ${options.authToken}`;
  }

  const readyRes = await fetch(`${baseUrl}/api/health/ready`, { headers });
  const readyBody = (await readyRes.json()) as {
    status?: string;
    dependencies?: {
      generation?: {
        status?: string;
        provider?: string;
        model?: string;
        available?: boolean;
        error?: string;
      };
    };
  };

  const genHealth = readyBody.dependencies?.generation;
  if (!readyRes.ok || genHealth?.status === 'unhealthy' || genHealth?.available === false) {
    throw new Error(
      `Server generation readiness check failed (${readyRes.status}): ${genHealth?.error ?? 'unavailable'}`
    );
  }

  const baselineId = options.baselineId;
  if (!baselineId) {
    throw new Error(
      'When using --server-url, pass --baseline-id <id> to project a non-sensitive baseline.'
    );
  }

  const projRes = await fetch(
    `${baseUrl}/api/baselines/${encodeURIComponent(baselineId)}/projections`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        artifactType: 'process-diagram'
      })
    }
  );

  if (!projRes.ok) {
    const errBody = await projRes.json().catch(() => ({}));
    throw new Error(`HTTP projection failed (${projRes.status}): ${JSON.stringify(errBody)}`);
  }

  const projBody = (await projRes.json()) as {
    projectionId: string;
    content: string;
    metadata: {
      configuredExecution: { provider: string; model?: string };
      measuredVerification: {
        repairsNeeded: number;
        attemptCount: number;
        contentHash: string;
      };
    };
  };

  return {
    ok: true,
    mode: 'http',
    provider: projBody.metadata.configuredExecution.provider,
    model: projBody.metadata.configuredExecution.model ?? genHealth?.model ?? 'default',
    artifactType: 'process-diagram',
    projectionId: projBody.projectionId,
    contentHash: projBody.metadata.measuredVerification.contentHash,
    repairsNeeded: projBody.metadata.measuredVerification.repairsNeeded,
    attemptCount: projBody.metadata.measuredVerification.attemptCount,
    durationMs: Date.now() - start,
    artifact: projBody.content
  };
}

export async function runGenerationSmoke(
  options: GenerationSmokeOptions = {}
): Promise<GenerationSmokeReport> {
  if (options.serverUrl) {
    return runHttpSmoke(options);
  }

  const start = Date.now();
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'generation-smoke-'));
  let composed: ReturnType<typeof composeOrchestratorHttpServer> | undefined;

  try {
    composed = composeOrchestratorHttpServer({
      storeDir: tempDir,
      repository: new FilesystemRequirementsRepository({ baseDir: tempDir }),
      authenticator: new TestAuthenticator(),
      provider: options.provider,
      modelName: options.model,
      timeoutMs: options.timeoutMs,
      agyBinPath: options.agyBinPath,
      opencodeBinPath: options.opencodeBinPath
    });

    if (composed.generationGateway.checkHealth) {
      const health = await composed.generationGateway.checkHealth();
      if (!health.available || health.status === 'unhealthy') {
        const errorText = health.error ?? 'unavailable';
        if (/not found or cannot be spawned|ENOENT|EACCES/i.test(errorText)) {
          const matched = errorText.match(/Executable '([^']+)'/);
          const executableName =
            matched?.[1] ?? options.agyBinPath ?? options.opencodeBinPath ?? health.provider;
          throw new ExecutableNotFoundError(executableName);
        }
        if (/Timeout probing executable/i.test(errorText)) {
          throw new CliExecutionTimeoutError(3000);
        }
        throw new GenerationGatewayError(
          `Generation provider '${health.provider}' is not ready: ${errorText}`
        );
      }
    }

    // Seed a synthetic, non-sensitive 2-requirement baseline fixture
    const timestamp = now();
    const actor = createActorId('smoke-operator');
    const reviewer = createReviewerId('smoke-operator');
    const sourceRevId = createSourceRevisionId('SRC-SMOKE-001');
    const req1Id = createRequirementId('REQ-SMOKE-001');
    const req2Id = createRequirementId('REQ-SMOKE-002');
    const rev1Id = createRequirementRevisionId('REQ-SMOKE-001-R1');
    const rev2Id = createRequirementRevisionId('REQ-SMOKE-002-R1');
    const baselineId = createRequirementsBaselineId('BASE-SMOKE-001');

    await composed.repository.saveRequirementRevision(
      createRequirementRevision({
        id: rev1Id,
        requirementId: req1Id,
        revision: 1,
        statement: 'The system must validate incoming request payloads before processing.',
        category: 'business-rule',
        origin: 'EXPLICIT',
        reviewState: 'ACCEPTED',
        resolutionState: 'CLEAR',
        evidence: [
          {
            sourceRevisionId: sourceRevId,
            locator: createEvidenceLocator('smoke://fixture#L1')
          }
        ],
        rationale: 'Synthetic non-sensitive smoke requirement 1.',
        actorId: actor
      })
    );

    await composed.repository.saveRequirementRevision(
      createRequirementRevision({
        id: rev2Id,
        requirementId: req2Id,
        revision: 1,
        statement: 'The system must record an immutable audit event after processing completes.',
        category: 'business-rule',
        origin: 'EXPLICIT',
        reviewState: 'ACCEPTED',
        resolutionState: 'CLEAR',
        evidence: [
          {
            sourceRevisionId: sourceRevId,
            locator: createEvidenceLocator('smoke://fixture#L2')
          }
        ],
        rationale: 'Synthetic non-sensitive smoke requirement 2.',
        actorId: actor
      })
    );

    await composed.repository.saveRequirementsBaseline({
      id: baselineId,
      requirementRevisions: [rev1Id, rev2Id],
      policyConstraintRevisions: [],
      createdBy: reviewer,
      createdAt: timestamp
    });

    const result = await composed.projectBaselineUseCase.project({
      baselineId,
      artifactType: 'process-diagram'
    });

    return {
      ok: true,
      mode: 'in-process',
      provider: result.metadata.configuredExecution.provider,
      model: result.metadata.configuredExecution.model ?? composed.model ?? 'default',
      artifactType: 'process-diagram',
      projectionId: result.projectionId,
      contentHash: result.metadata.measuredVerification.contentHash,
      repairsNeeded: result.metadata.measuredVerification.repairsNeeded,
      attemptCount: result.metadata.measuredVerification.attemptCount,
      durationMs: Date.now() - start,
      artifact: result.content
    };
  } finally {
    if (composed) {
      await composed.app.close().catch(() => {});
    }
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function main() {
  resolveSecretFileVariables();
  const options = parseSmokeArgs(process.argv.slice(2));
  const report = await runGenerationSmoke(options);

  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log('=== Generation Smoke Check PASSED ===');
  console.log(`Mode:          ${report.mode}`);
  console.log(`Provider:      ${report.provider}`);
  console.log(`Model:         ${report.model}`);
  console.log(`Artifact Type: ${report.artifactType}`);
  console.log(`Projection ID: ${report.projectionId}`);
  console.log(`Content Hash:  ${report.contentHash}`);
  console.log(`Repairs:       ${report.repairsNeeded} (attempts: ${report.attemptCount})`);
  console.log(`Duration:      ${report.durationMs}ms`);
  console.log('\n--- Validated Synthetic Artifact ---');
  console.log(report.artifact);
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  (import.meta.url === `file://${path.resolve(process.argv[1])}` ||
    process.argv[1].endsWith('run-generation-smoke.ts') ||
    process.argv[1].endsWith('run-generation-smoke.js'));

if (isDirectRun) {
  main().catch((err) => {
    const mapped = mapErrorToResponse(err);
    const code = mapped.statusCode === 500 && err instanceof Error ? err.name : mapped.body.code;
    const message = SensitiveDataSanitizer.sanitizeString(
      err instanceof Error ? err.message : String(err)
    );
    console.error(`\nGeneration smoke check FAILED [${code}]: ${message}`);
    if (mapped.body.details && typeof mapped.body.details === 'object') {
      const remediation = (mapped.body.details as { remediation?: string }).remediation;
      if (remediation) {
        console.error(`Remediation: ${remediation}`);
      }
    }
    process.exit(1);
  });
}
