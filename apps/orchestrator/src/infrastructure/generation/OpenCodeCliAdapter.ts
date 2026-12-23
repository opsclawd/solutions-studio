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
  MalformedOutputError,
  GenerationGatewayError
} from '../../application/ports/generation/GenerationErrors.js';
import {
  classifyCliFailureMessage,
  probeCliExecutableHealth,
  sanitizeAndTruncateCliText
} from './CliAdapterUtils.js';

export interface OpenCodeCliAdapterOptions {
  executablePath?: string;
  defaultTimeoutMs?: number;
  cwd?: string;
  model?: string;
}

interface OpenCodeEvent {
  type?: string;
  model?: string;
  message?: string;
  error?: string | { message?: string; data?: { message?: string } };
  part?: {
    type?: string;
    text?: string;
    model?: string;
    tokens?: {
      total?: number;
      input?: number;
      output?: number;
      reasoning?: number;
    };
  };
  tokens?: {
    total?: number;
    input?: number;
    output?: number;
    reasoning?: number;
  };
}

export class OpenCodeCliAdapter implements IGenerationGateway {
  readonly capabilities = Object.freeze({ supportsImageInput: false as const });
  private readonly executablePath: string;
  private readonly defaultTimeoutMs: number;
  private readonly cwd?: string;
  private readonly model?: string;

  constructor(options?: OpenCodeCliAdapterOptions) {
    this.executablePath = options?.executablePath ?? process.env.OPENCODE_BIN_PATH ?? 'opencode';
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

    const args = ['run', '--format', 'json', '--pure'];
    if (this.model) {
      args.push('-m', this.model);
    }
    args.push(promptText);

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
          const combined = `${stderrData}\n${stdoutData}`.trim();
          const classified = classifyCliFailureMessage('opencode', combined, {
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
          const extracted = this.parseOpenCodeOutput(stdoutData);
          if (!extracted.text.trim()) {
            return reject(
              new MalformedOutputError(
                'opencode produced empty text output',
                sanitizeAndTruncateCliText(stdoutData)
              )
            );
          }

          resolve({
            text: extracted.text,
            metadata: {
              provider: 'opencode-cli',
              model: extracted.model ?? this.model,
              tokens: extracted.tokens
            }
          });
        } catch (err) {
          if (err instanceof GenerationGatewayError) {
            return reject(err);
          }
          reject(
            new MalformedOutputError(
              `Failed to parse opencode output: ${(err as Error).message}`,
              sanitizeAndTruncateCliText(stdoutData),
              err
            )
          );
        }
      });
    });
  }

  private extractErrorEventMessage(parsed: OpenCodeEvent): string {
    if (typeof parsed.error === 'string' && parsed.error.trim()) {
      return parsed.error;
    }
    if (parsed.error && typeof parsed.error === 'object') {
      if (typeof parsed.error.data?.message === 'string' && parsed.error.data.message.trim()) {
        return parsed.error.data.message;
      }
      if (typeof parsed.error.message === 'string' && parsed.error.message.trim()) {
        return parsed.error.message;
      }
    }
    if (typeof parsed.message === 'string' && parsed.message.trim()) {
      return parsed.message;
    }
    if (typeof parsed.part?.text === 'string' && parsed.part.text.trim()) {
      return parsed.part.text;
    }
    return 'opencode reported an error event';
  }

  private parseOpenCodeOutput(rawOutput: string): {
    text: string;
    model?: string;
    tokens?: {
      input?: number;
      output?: number;
      thinking?: number;
      total?: number;
    };
  } {
    const lines = rawOutput.split('\n');
    let collectedText = '';
    let structuredEventsDetected = false;
    let detectedModel: string | undefined;
    let errorEventMessage: string | undefined;
    let totalTokens:
      | {
          input?: number;
          output?: number;
          thinking?: number;
          total?: number;
        }
      | undefined;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) {
        continue;
      }

      try {
        const parsed = JSON.parse(trimmed) as OpenCodeEvent;
        structuredEventsDetected = true;
        if (parsed.model) {
          detectedModel = parsed.model;
        } else if (parsed.part?.model) {
          detectedModel = parsed.part.model;
        }
        if (parsed.type === 'error') {
          errorEventMessage = this.extractErrorEventMessage(parsed);
        }
        if (parsed.type === 'text' && parsed.part?.text) {
          collectedText += parsed.part.text;
        }

        const tok = parsed.tokens || parsed.part?.tokens;
        if (tok) {
          totalTokens = {
            input: tok.input,
            output: tok.output,
            thinking: tok.reasoning,
            total: tok.total
          };
        }
      } catch {
        // Skip unparseable NDJSON lines
      }
    }

    if (errorEventMessage) {
      const classified = classifyCliFailureMessage('opencode', errorEventMessage);
      if (classified) {
        throw classified;
      }
      throw new MalformedOutputError(
        sanitizeAndTruncateCliText(errorEventMessage),
        sanitizeAndTruncateCliText(rawOutput)
      );
    }

    if (structuredEventsDetected) {
      const cleaned = this.stripThinkingBlocks(collectedText);
      if (!cleaned) {
        throw new MalformedOutputError(
          'Structured NDJSON events were detected but no usable text event was produced',
          sanitizeAndTruncateCliText(rawOutput)
        );
      }
      return {
        text: cleaned,
        model: detectedModel,
        tokens: totalTokens
      };
    }

    throw new MalformedOutputError(
      'No structured NDJSON events detected in opencode output',
      sanitizeAndTruncateCliText(rawOutput)
    );
  }

  private stripThinkingBlocks(text: string): string {
    return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  }

  async checkHealth(): Promise<GenerationHealthReport> {
    return probeCliExecutableHealth({
      provider: 'opencode',
      executablePath: this.executablePath,
      model: this.model,
      cwd: this.cwd
    });
  }
}
