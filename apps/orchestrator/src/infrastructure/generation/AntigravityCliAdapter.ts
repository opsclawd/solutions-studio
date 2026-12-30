import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type {
  GenerationGatewayCapabilities,
  IGenerationGateway,
  GenerationRequest,
  GenerationResult,
  GenerationHealthReport,
  VisualImageMimeType,
  VisualInspectionRequest,
  VisualInspectionResult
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

interface RawVisualInspectionPayload {
  readonly summary?: unknown;
  readonly observations?: readonly {
    readonly observationKey?: unknown;
    readonly screenId?: unknown;
    readonly assetRelativePath?: unknown;
    readonly assetContentHash?: unknown;
    readonly observedElements?: unknown;
    readonly potentialIssues?: unknown;
  }[];
}

function mimeToExt(mimeType: VisualImageMimeType): string {
  switch (mimeType) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/webp':
      return 'webp';
    case 'image/png':
    default:
      return 'png';
  }
}

function asNonEmptyStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim())
    .filter(Boolean);
}

function parseVisualInspectionJson(rawText: string): RawVisualInspectionPayload {
  const trimmed = rawText.trim();
  let candidate = trimmed;
  if (trimmed.startsWith('```')) {
    const firstNewline = trimmed.indexOf('\n');
    const lastFence = trimmed.lastIndexOf('```');
    if (firstNewline !== -1 && lastFence > firstNewline) {
      candidate = trimmed.slice(firstNewline + 1, lastFence).trim();
    }
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace === -1 || lastBrace <= firstBrace) {
      throw new MalformedOutputError(
        'agy visual inspection output contains no JSON object',
        sanitizeAndTruncateCliText(rawText)
      );
    }
    parsed = JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new MalformedOutputError(
      'agy visual inspection output must be a JSON object',
      sanitizeAndTruncateCliText(rawText)
    );
  }
  return parsed as RawVisualInspectionPayload;
}

export class AntigravityCliAdapter implements IGenerationGateway {
  readonly capabilities: GenerationGatewayCapabilities = Object.freeze({
    supportsImageInput: true,
    providerName: 'antigravity-cli',
    maxImagesPerRequest: 6,
    maxImageBytes: 2 * 1024 * 1024,
    maxTotalImageBytes: 8 * 1024 * 1024,
    supportedImageMimeTypes: ['image/png', 'image/jpeg', 'image/webp'] as const,
    mode: 'live'
  });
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

    return this.runCli(args, timeoutMs);
  }

  async inspectVisuals(request: VisualInspectionRequest): Promise<VisualInspectionResult> {
    const timeoutMs = request.timeoutMs ?? Math.max(this.defaultTimeoutMs, 240_000);
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'solutions-studio-visual-'));
    try {
      const stagedFiles: {
        readonly filePath: string;
        readonly relativePath: string;
        readonly contentHash: string;
        readonly mimeType: VisualImageMimeType;
        readonly byteCount: number;
      }[] = [];

      for (let idx = 0; idx < request.images.length; idx++) {
        const img = request.images[idx]!;
        const fileName = `img-${idx + 1}.${mimeToExt(img.mimeType)}`;
        const filePath = path.join(tmpDir, fileName);
        await fs.writeFile(filePath, img.bytes, { mode: 0o600 });
        stagedFiles.push({
          filePath,
          relativePath: img.relativePath,
          contentHash: img.contentHash,
          mimeType: img.mimeType,
          byteCount: img.byteCount
        });
      }

      const systemInstruction =
        request.systemPrompt ??
        'You are a multimodal UI design visual inspector. Use ONLY the read_file tool to inspect the attached screenshot image files listed below. Do NOT run shell commands, do NOT edit files, and do NOT read files outside the listed image paths.';

      const basePrompt = [
        systemInstruction,
        '',
        `ConsentId: ${request.consentId}`,
        `Task: ${request.prompt}`,
        '',
        'Attached image files (call read_file on EVERY filePath below to inspect its pixels):',
        JSON.stringify(
          stagedFiles.map((f) => ({
            filePath: f.filePath,
            assetRelativePath: f.relativePath,
            assetContentHash: f.contentHash,
            mimeType: f.mimeType
          })),
          null,
          2
        ),
        '',
        'Return ONLY a single raw JSON object (no markdown fences, no commentary) matching this exact schema:',
        '{',
        '  "summary": "concise overall visual summary across all inspected screenshots",',
        '  "observations": [',
        '    {',
        '      "observationKey": "obs-1",',
        '      "screenId": "short-kebab-case-screen-id",',
        '      "assetRelativePath": "<exact assetRelativePath from list above>",',
        '      "assetContentHash": "<exact assetContentHash from list above>",',
        '      "observedElements": ["concrete visual UI elements, navigation, cards, controls, labels, badges, and states visible in the screenshot"],',
        '      "potentialIssues": ["any missing states (loading/empty/error), destructive controls without confirmation, accessibility/contrast issues, or layout ambiguities"]',
        '    }',
        '  ]',
        '}',
        'Include exactly one observation object per attached image file above.'
      ].join('\n');

      const buildArgs = (promptText: string) => {
        const args = [
          '--add-dir',
          tmpDir,
          '--output-format',
          'json',
          '--dangerously-skip-permissions'
        ];
        if (this.model) {
          args.push('--model', this.model);
        }
        args.push('-p', promptText);
        return args;
      };

      let cliResult = await this.runCli(buildArgs(basePrompt), timeoutMs);
      let parsed: RawVisualInspectionPayload;
      try {
        parsed = parseVisualInspectionJson(cliResult.text);
      } catch (firstErr) {
        const repairPrompt = [
          basePrompt,
          '',
          '--- REPAIR REQUIRED ---',
          `Your previous response was not valid JSON (${firstErr instanceof Error ? firstErr.message : String(firstErr)}).`,
          'Return ONLY raw JSON matching the exact schema above without markdown fences or prose.',
          `Previous response (truncated): ${cliResult.text.slice(0, 1500)}`
        ].join('\n');
        cliResult = await this.runCli(buildArgs(repairPrompt), timeoutMs);
        parsed = parseVisualInspectionJson(cliResult.text);
      }

      const rawObs = Array.isArray(parsed.observations) ? parsed.observations : [];
      const observations = stagedFiles.map((staged, idx) => {
        const matched =
          rawObs.find(
            (o) =>
              o &&
              typeof o === 'object' &&
              (o.assetRelativePath === staged.relativePath ||
                o.assetContentHash === staged.contentHash)
          ) ?? rawObs[idx];

        const rawScreenId =
          matched && typeof matched.screenId === 'string' ? matched.screenId.trim() : '';
        const observedElements =
          matched && typeof matched === 'object' ? asNonEmptyStrings(matched.observedElements) : [];
        const potentialIssues =
          matched && typeof matched === 'object' ? asNonEmptyStrings(matched.potentialIssues) : [];

        return {
          observationKey:
            matched && typeof matched.observationKey === 'string' && matched.observationKey.trim()
              ? matched.observationKey.trim()
              : `agy-vis-obs-${idx + 1}`,
          ...(rawScreenId ? { screenId: rawScreenId } : {}),
          assetRelativePath: staged.relativePath,
          assetContentHash: staged.contentHash,
          observedElements:
            observedElements.length > 0
              ? observedElements
              : [`Visually inspected '${staged.relativePath}' (${staged.mimeType})`],
          potentialIssues
        };
      });

      const summary =
        typeof parsed.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim()
          : `Live agy multimodal visual inspection of ${stagedFiles.length} image(s) under consent '${request.consentId}'.`;

      return {
        providerName: 'antigravity-cli',
        providerMode: 'live',
        summary,
        observations,
        metadata: cliResult.metadata
      };
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  }

  private runCli(args: readonly string[], timeoutMs: number): Promise<GenerationResult> {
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
