import type { z } from 'zod';
import type {
  GenerationMetadata,
  IGenerationGateway
} from '../ports/generation/IGenerationGateway.js';
import { OperationalLogger, type IOperationalLogger } from '../ports/observability/index.js';
import {
  StructuredGenerationExhaustedError,
  type StructuredGenerationFailureStage
} from './StructuredGenerationErrors.js';
import { extractJsonPayload } from './extractJsonPayload.js';

export type StructuredSemanticValidationResult<TValidated> =
  | { readonly ok: true; readonly value: TValidated }
  | {
      readonly ok: false;
      readonly errors: readonly string[];
      readonly retryable?: boolean;
      readonly cause?: Error;
    };

export interface StructuredGenerationOptions<TSchemaOutput, TValidated = TSchemaOutput> {
  readonly operation: string;
  readonly prompt: string;
  readonly systemPrompt?: string;
  readonly temperature?: number;
  readonly repairTemperature?: number;
  readonly timeoutMs?: number;
  readonly schema: z.ZodType<TSchemaOutput, z.ZodTypeDef, unknown>;
  readonly validateSemantic?: (
    parsed: TSchemaOutput,
    context: {
      readonly rawText: string;
      readonly metadata?: GenerationMetadata;
      readonly attempt: number;
    }
  ) => StructuredSemanticValidationResult<TValidated>;
  readonly maxRepairAttempts?: number;
  readonly repairPromptHeader?: string;
  readonly repairHints?: readonly string[];
  readonly bypassPredicate?: (rawText: string) => boolean;
  readonly maxPreviousOutputChars?: number;
}

export type StructuredGenerationRunResult<TValidated> =
  | {
      readonly status: 'ok';
      readonly data: TValidated;
      readonly rawText: string;
      readonly metadata?: GenerationMetadata;
      readonly attempts: number;
      readonly repairAttempts: number;
      readonly durationMs: number;
    }
  | {
      readonly status: 'bypassed';
      readonly rawText: string;
      readonly metadata?: GenerationMetadata;
      readonly attempts: number;
      readonly repairAttempts: 0;
      readonly durationMs: number;
    };

const DEFAULT_MAX_REPAIR_ATTEMPTS = 1;
const DEFAULT_REPAIR_TEMPERATURE = 0;
const DEFAULT_MAX_PREVIOUS_OUTPUT_CHARS = 2000;
const MAX_ZOD_ISSUES_IN_ERROR = 12;

function formatZodIssues(issues: readonly z.ZodIssue[]): readonly string[] {
  const formatted = issues.slice(0, MAX_ZOD_ISSUES_IN_ERROR).map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : '<root>';
    return `${path}: ${issue.message}`;
  });
  if (issues.length > MAX_ZOD_ISSUES_IN_ERROR) {
    formatted.push(
      `... and ${issues.length - MAX_ZOD_ISSUES_IN_ERROR} more schema validation issue(s)`
    );
  }
  return formatted;
}

function buildRepairPrompt(params: {
  readonly originalPrompt: string;
  readonly errors: readonly string[];
  readonly previousOutput: string;
  readonly maxPreviousOutputChars: number;
  readonly repairPromptHeader?: string;
  readonly repairHints?: readonly string[];
}): string {
  const sections: string[] = [];

  if (params.repairPromptHeader) {
    sections.push(params.repairPromptHeader);
  }

  sections.push(
    '--- REPAIR REQUIRED ---\nYour previous response could not be accepted because it failed validation.'
  );
  sections.push(`Validation error:\n${params.errors.map((err) => `- ${err}`).join('\n')}`);

  if (params.repairHints && params.repairHints.length > 0) {
    sections.push(`Repair hints:\n${params.repairHints.map((hint) => `- ${hint}`).join('\n')}`);
  }

  const truncatedPrevious = params.previousOutput.slice(0, params.maxPreviousOutputChars);
  sections.push(`Previous invalid output (truncated):\n${truncatedPrevious}`);
  sections.push(
    'Return ONLY a single valid raw JSON object with no markdown fences, commentary, or extra text.'
  );
  sections.push(`Original request:\n${params.originalPrompt}`);

  return sections.join('\n\n');
}

/**
 * Shared application service for structured-JSON LLM generation with
 * markdown-fence extraction, Zod schema validation, optional semantic
 * validation, bounded error-guided repair retries, and observability logging.
 */
export class StructuredGenerationRunner {
  constructor(
    private readonly generationGateway: IGenerationGateway,
    private readonly operationalLogger?: IOperationalLogger
  ) {}

  async run<TSchemaOutput, TValidated = TSchemaOutput>(
    options: StructuredGenerationOptions<TSchemaOutput, TValidated>
  ): Promise<StructuredGenerationRunResult<TValidated>> {
    const start = Date.now();
    const maxRepairAttempts = Math.max(0, options.maxRepairAttempts ?? DEFAULT_MAX_REPAIR_ATTEMPTS);
    const maxAttempts = 1 + maxRepairAttempts;
    const repairTemperature = options.repairTemperature ?? DEFAULT_REPAIR_TEMPERATURE;
    const maxPreviousOutputChars =
      options.maxPreviousOutputChars ?? DEFAULT_MAX_PREVIOUS_OUTPUT_CHARS;
    const promptLengthBytes = Buffer.byteLength(options.prompt, 'utf8');

    let currentPrompt = options.prompt;
    let lastRawText = '';
    let lastMetadata: GenerationMetadata | undefined;
    let lastErrors: readonly string[] = [];
    let lastStage: StructuredGenerationFailureStage = 'json-parse';
    let lastCause: Error | undefined;
    let attemptsExecuted = 0;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const isRepair = attempt > 0;
      let generation;
      try {
        generation = await this.generationGateway.generate({
          prompt: currentPrompt,
          systemPrompt: options.systemPrompt,
          temperature: isRepair ? repairTemperature : options.temperature,
          timeoutMs: options.timeoutMs
        });
      } catch (err) {
        const durationMs = Date.now() - start;
        this.emitCompletionLog({
          operation: options.operation,
          metadata: lastMetadata,
          durationMs,
          attemptCount: attemptsExecuted + 1,
          repairAttempts: attempt,
          status: 'failed',
          promptLengthBytes,
          failureStage: 'non-retryable',
          errorType: err instanceof Error ? err.name : 'UnknownError',
          level: 'error'
        });
        throw err;
      }

      attemptsExecuted = attempt + 1;
      lastRawText = generation.text;
      lastMetadata = generation.metadata;

      if (attempt === 0 && options.bypassPredicate?.(generation.text)) {
        const durationMs = Date.now() - start;
        this.emitCompletionLog({
          operation: options.operation,
          metadata: generation.metadata,
          durationMs,
          attemptCount: 1,
          repairAttempts: 0,
          status: 'bypassed',
          promptLengthBytes
        });
        return {
          status: 'bypassed',
          rawText: generation.text,
          metadata: generation.metadata,
          attempts: 1,
          repairAttempts: 0,
          durationMs
        };
      }

      const extracted = extractJsonPayload(generation.text);
      if (!extracted.ok) {
        lastStage = 'json-parse';
        lastErrors = [extracted.error];
        lastCause = undefined;
      } else {
        const schemaResult = options.schema.safeParse(extracted.value);
        if (!schemaResult.success) {
          lastStage = 'schema-validation';
          lastErrors = formatZodIssues(schemaResult.error.issues);
          lastCause = schemaResult.error;
        } else if (options.validateSemantic) {
          const semanticResult = options.validateSemantic(schemaResult.data, {
            rawText: generation.text,
            metadata: generation.metadata,
            attempt
          });
          if (semanticResult.ok) {
            const durationMs = Date.now() - start;
            this.emitCompletionLog({
              operation: options.operation,
              metadata: generation.metadata,
              durationMs,
              attemptCount: attemptsExecuted,
              repairAttempts: attempt,
              status: isRepair ? 'repaired' : 'success',
              promptLengthBytes
            });
            return {
              status: 'ok',
              data: semanticResult.value,
              rawText: generation.text,
              metadata: generation.metadata,
              attempts: attemptsExecuted,
              repairAttempts: attempt,
              durationMs
            };
          }

          if (semanticResult.retryable === false) {
            const durationMs = Date.now() - start;
            const errorToThrow =
              semanticResult.cause ??
              new StructuredGenerationExhaustedError({
                operation: options.operation,
                attempts: attemptsExecuted,
                repairAttempts: attempt,
                failureStage: 'non-retryable',
                errors: semanticResult.errors,
                lastRawText: generation.text.slice(0, maxPreviousOutputChars),
                lastCause: semanticResult.cause
              });
            this.emitCompletionLog({
              operation: options.operation,
              metadata: generation.metadata,
              durationMs,
              attemptCount: attemptsExecuted,
              repairAttempts: attempt,
              status: 'failed',
              promptLengthBytes,
              failureStage: 'non-retryable',
              errorType: errorToThrow.name,
              level: 'error'
            });
            throw errorToThrow;
          }

          lastStage = 'semantic-validation';
          lastErrors = semanticResult.errors;
          lastCause = semanticResult.cause;
        } else {
          const durationMs = Date.now() - start;
          this.emitCompletionLog({
            operation: options.operation,
            metadata: generation.metadata,
            durationMs,
            attemptCount: attemptsExecuted,
            repairAttempts: attempt,
            status: isRepair ? 'repaired' : 'success',
            promptLengthBytes
          });
          return {
            status: 'ok',
            data: schemaResult.data as unknown as TValidated,
            rawText: generation.text,
            metadata: generation.metadata,
            attempts: attemptsExecuted,
            repairAttempts: attempt,
            durationMs
          };
        }
      }

      if (attempt < maxRepairAttempts) {
        currentPrompt = buildRepairPrompt({
          originalPrompt: options.prompt,
          errors: lastErrors,
          previousOutput: lastRawText,
          maxPreviousOutputChars,
          repairPromptHeader: options.repairPromptHeader,
          repairHints: options.repairHints
        });
      }
    }

    const durationMs = Date.now() - start;
    const exhaustedError = new StructuredGenerationExhaustedError({
      operation: options.operation,
      attempts: attemptsExecuted,
      repairAttempts: Math.max(0, attemptsExecuted - 1),
      failureStage: lastStage,
      errors: lastErrors,
      lastRawText: lastRawText.slice(0, maxPreviousOutputChars),
      lastCause
    });

    this.emitCompletionLog({
      operation: options.operation,
      metadata: lastMetadata,
      durationMs,
      attemptCount: attemptsExecuted,
      repairAttempts: Math.max(0, attemptsExecuted - 1),
      status: 'failed',
      promptLengthBytes,
      failureStage: lastStage,
      errorType: exhaustedError.name,
      level: 'error'
    });

    throw exhaustedError;
  }

  private emitCompletionLog(params: {
    readonly operation: string;
    readonly metadata?: GenerationMetadata;
    readonly durationMs: number;
    readonly attemptCount: number;
    readonly repairAttempts: number;
    readonly status: 'success' | 'repaired' | 'bypassed' | 'failed';
    readonly promptLengthBytes: number;
    readonly failureStage?: StructuredGenerationFailureStage;
    readonly errorType?: string;
    readonly level?: 'info' | 'warn' | 'error';
  }): void {
    const logger = this.operationalLogger ?? OperationalLogger;
    const details: Record<string, unknown> = {
      operation: params.operation,
      provider: params.metadata?.provider ?? 'default',
      model: params.metadata?.model ?? 'default',
      durationMs: params.durationMs,
      attemptCount: params.attemptCount,
      repairAttempts: params.repairAttempts,
      status: params.status,
      promptLengthBytes: params.promptLengthBytes
    };

    if (params.failureStage) {
      details.failureStage = params.failureStage;
    }
    if (params.errorType) {
      details.errorType = params.errorType;
    }

    logger.log(
      'generation.call.completed',
      details,
      params.level ? { level: params.level } : undefined
    );
  }
}
