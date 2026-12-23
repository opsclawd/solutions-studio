import { spawn } from 'node:child_process';
import type {
  IGenerationGateway,
  GenerationRequest,
  GenerationResult,
  GenerationHealthReport
} from '../../application/ports/generation/IGenerationGateway.js';
import {
  ExecutableNotFoundError,
  CliExecutionTimeoutError,
  NonZeroExitError,
  MalformedOutputError
} from '../../application/ports/generation/GenerationErrors.js';
import {
  classifyCliFailureMessage,
  probeCliExecutableHealth,
  sanitizeAndTruncateCliText
} from './CliAdapterUtils.js';

export interface AntigravityCliAdapterOptions {
  executablePath?: string;
  defaultTimeoutMs?: number;
  cwd?: string;
  model?: string;
}

interface AgyJsonOutput {
  conversation_id?: string;
  status?: string;
  response?: string;
  duration_seconds?: number;
  num_turns?: number;
  model?: string;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    thinking_tokens?: number;
    cache_read_tokens?: number;
    total_tokens?: number;
  };
  error?: string;
}

export class AntigravityCliAdapter implements IGenerationGateway {
  readonly capabilities = Object.freeze({ supportsImageInput: false as const });
  private readonly executablePath: string;
  private readonly defaultTimeoutMs: number;
  private readonly cwd?: string;
  private readonly model?: string;

  constructor(options?: AntigravityCliAdapterOptions) {
    this.executablePath = options?.executablePath ?? process.env.AGY_BIN_PATH ?? 'agy';
    this.defaultTimeoutMs = options?.defaultTimeoutMs ?? 90_000;
    this.cwd = options?.cwd;
    this.model = options?.model;
  }

  async generate(request: GenerationRequest): Promise<GenerationResult> {
    const timeoutMs = request.timeoutMs ?? this.defaultTimeoutMs;
    const systemInstruction =
      request.systemPrompt ??
      'System: You are an automated artifact generation engine. Output ONLY the raw requested text without using any tools, running commands, or providing conversational commentary.';
    const promptText = `${systemInstruction}\n\n${request.prompt}`;

    const args = ['--output-format', 'json', '--dangerously-skip-permissions'];
    if (this.model) {
      args.push('--model', this.model);
    }
    args.push('-p', promptText);

    return new Promise((resolve, reject) => {
      let stdoutData = '';
      let stderrData = '';
      let timedOut = false;

      const child = spawn(this.executablePath, args, {
        cwd: this.cwd,
        env: { ...process.env }
      });

      child.stdin?.end();

      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
        reject(new CliExecutionTimeoutError(timeoutMs));
      }, timeoutMs);

      child.stdout.on('data', (chunk) => {
        stdoutData += chunk.toString('utf-8');
      });

      child.stderr.on('data', (chunk) => {
        stderrData += chunk.toString('utf-8');
      });

      child.on('error', (err: NodeJS.ErrnoException) => {
        clearTimeout(timer);
        if (err.code === 'ENOENT' || err.code === 'EACCES') {
          reject(new ExecutableNotFoundError(this.executablePath, err));
        } else {
          reject(
            new NonZeroExitError(
              null,
              sanitizeAndTruncateCliText(err.message),
              sanitizeAndTruncateCliText(stdoutData),
              err
            )
          );
        }
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        if (timedOut) return;

        if (code !== 0) {
          const combinedErr = `${stderrData}\n${stdoutData}`.trim();
          const classified = classifyCliFailureMessage('agy', combinedErr, {
            exitCode: code,
            stderr: stderrData,
            stdout: stdoutData
          });
          return reject(
            classified ??
              new NonZeroExitError(
                code,
                sanitizeAndTruncateCliText(stderrData),
                sanitizeAndTruncateCliText(stdoutData)
              )
          );
        }

        try {
          // agy stdout might have leading/trailing newlines or diagnostic lines
          const trimmedStdout = stdoutData.trim();
          if (!trimmedStdout) {
            return reject(new MalformedOutputError('agy produced empty stdout', ''));
          }

          // In case of any leading warnings before the JSON object, extract JSON substring
          const jsonStart = trimmedStdout.indexOf('{');
          const jsonEnd = trimmedStdout.lastIndexOf('}');
          if (jsonStart === -1 || jsonEnd === -1 || jsonEnd <= jsonStart) {
            return reject(
              new MalformedOutputError(
                'agy output contains no JSON object',
                sanitizeAndTruncateCliText(stdoutData)
              )
            );
          }

          const jsonSlice = trimmedStdout.substring(jsonStart, jsonEnd + 1);
          const parsed = JSON.parse(jsonSlice) as AgyJsonOutput;

          if (parsed.status && parsed.status !== 'SUCCESS') {
            const errMsg = parsed.error || `Status was ${parsed.status}`;
            const classified = classifyCliFailureMessage('agy', errMsg);
            if (classified) {
              return reject(classified);
            }
            return reject(
              new MalformedOutputError(
                sanitizeAndTruncateCliText(errMsg),
                sanitizeAndTruncateCliText(stdoutData)
              )
            );
          }

          if (typeof parsed.response !== 'string') {
            return reject(
              new MalformedOutputError(
                'Missing or non-string "response" property in JSON',
                sanitizeAndTruncateCliText(stdoutData)
              )
            );
          }

          resolve({
            text: parsed.response,
            metadata: {
              provider: 'antigravity-cli',
              model: parsed.model ?? this.model,
              durationMs: parsed.duration_seconds
                ? Math.round(parsed.duration_seconds * 1000)
                : undefined,
              tokens: parsed.usage
                ? {
                    input: parsed.usage.input_tokens,
                    output: parsed.usage.output_tokens,
                    thinking: parsed.usage.thinking_tokens,
                    total: parsed.usage.total_tokens
                  }
                : undefined,
              raw: parsed
            }
          });
        } catch (err) {
          reject(
            new MalformedOutputError(
              `Failed to parse agy JSON: ${(err as Error).message}`,
              sanitizeAndTruncateCliText(stdoutData),
              err
            )
          );
        }
      });
    });
  }

  async checkHealth(): Promise<GenerationHealthReport> {
    return probeCliExecutableHealth({
      provider: 'agy',
      executablePath: this.executablePath,
      model: this.model,
      cwd: this.cwd
    });
  }
}
