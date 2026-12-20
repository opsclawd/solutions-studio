import fs from 'node:fs';
import path from 'node:path';
import { composeOrchestratorHttpServerAsync } from '../src/http/composition.js';
import type { ProviderType } from '../src/infrastructure/generation/GatewayFactory.js';

export function resolveSecretFileVariables(): void {
  for (const [key, value] of Object.entries(process.env)) {
    if (key.endsWith('_FILE') && value) {
      const targetVar = key.slice(0, -5);
      if (!process.env[targetVar] && fs.existsSync(value)) {
        try {
          process.env[targetVar] = fs.readFileSync(value, 'utf8').trim();
        } catch {
          // Ignore read errors or allow downstream verification
        }
      }
    }
  }
}

export interface HttpServerArgs {
  readonly port: number;
  readonly host: string;
  readonly storeDir?: string;
  readonly provider?: ProviderType;
  readonly modelName?: string;
  readonly timeoutMs?: number;
  readonly agyBinPath?: string;
  readonly opencodeBinPath?: string;
}

export function parseArgs(args: string[]): HttpServerArgs {
  let port = Number(process.env.PORT) || 3000;
  let host = process.env.HOST || '0.0.0.0';
  let storeDir: string | undefined = undefined;
  let provider: ProviderType | undefined = undefined;
  let modelName: string | undefined = undefined;
  let timeoutMs: number | undefined = undefined;
  let agyBinPath: string | undefined = undefined;
  let opencodeBinPath: string | undefined = undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: tsx scripts/run-http-server.ts [--port <number>] [--host <string>] [--store <path>] [--provider <agy|opencode|fake|fixture-replay>] [--model <name>] [--timeout-ms <ms>] [--agy-bin <path>] [--opencode-bin <path>]\n' +
          'Env: GENERATION_PROVIDER, GENERATION_MODEL, GENERATION_TIMEOUT_MS, AGY_BIN_PATH, OPENCODE_BIN_PATH, ALLOW_FIXTURE_GENERATION_PROVIDER.\n' +
          'Note: Recommended port is 4000 when running alongside Next.js web app (PORT=4000 or --port 4000).'
      );
      process.exit(0);
    } else if (arg === '--port') {
      const val = args[++i];
      const parsed = Number(val);
      if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65535) {
        throw new Error(`Invalid port: '${val}'`);
      }
      port = parsed;
    } else if (arg === '--host') {
      host = args[++i];
    } else if (arg === '--store') {
      storeDir = path.resolve(process.cwd(), args[++i]);
    } else if (arg === '--provider') {
      const val = args[++i];
      if (!['fake', 'agy', 'opencode', 'fixture-replay'].includes(val)) {
        throw new Error(`Invalid provider: '${val}'`);
      }
      provider = val as ProviderType;
    } else if (arg === '--model') {
      const val = args[++i];
      if (!val || val.trim().length === 0) {
        throw new Error('Invalid --model: value must be non-empty');
      }
      modelName = val.trim();
    } else if (arg === '--timeout-ms') {
      const val = args[++i];
      const parsed = Number(val);
      if (!Number.isInteger(parsed) || parsed < 1000 || parsed > 600_000) {
        throw new Error(`Invalid --timeout-ms: '${val}' (must be 1000..600000)`);
      }
      timeoutMs = parsed;
    } else if (arg === '--agy-bin') {
      const val = args[++i];
      if (!val || val.trim().length === 0) {
        throw new Error('Invalid --agy-bin: value must be non-empty');
      }
      agyBinPath = val.trim();
    } else if (arg === '--opencode-bin') {
      const val = args[++i];
      if (!val || val.trim().length === 0) {
        throw new Error('Invalid --opencode-bin: value must be non-empty');
      }
      opencodeBinPath = val.trim();
    } else {
      throw new Error(`Unknown option: '${arg}'`);
    }
  }

  return {
    port,
    host,
    storeDir,
    provider,
    modelName,
    timeoutMs,
    agyBinPath,
    opencodeBinPath
  };
}

export async function main() {
  resolveSecretFileVariables();
  const cliArgs = parseArgs(process.argv.slice(2));
  const server = await composeOrchestratorHttpServerAsync({
    storeDir: cliArgs.storeDir,
    provider: cliArgs.provider,
    modelName: cliArgs.modelName,
    timeoutMs: cliArgs.timeoutMs,
    agyBinPath: cliArgs.agyBinPath,
    opencodeBinPath: cliArgs.opencodeBinPath,
    fastifyOptions: {
      logger: true
    }
  });

  const address = await server.app.listen({
    port: cliArgs.port,
    host: cliArgs.host
  });

  console.log(`Orchestrator HTTP server listening on ${address}`);
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  (import.meta.url === `file://${path.resolve(process.argv[1])}` ||
    process.argv[1].endsWith('run-http-server.ts') ||
    process.argv[1].endsWith('run-http-server.js'));

if (isDirectRun) {
  main().catch((err) => {
    console.error('\nFatal error running orchestrator HTTP server:', err);
    process.exit(1);
  });
}
