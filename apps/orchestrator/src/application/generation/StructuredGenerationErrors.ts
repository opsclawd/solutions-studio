export type StructuredGenerationFailureStage =
  'json-parse' | 'schema-validation' | 'semantic-validation' | 'non-retryable';

export interface StructuredGenerationExhaustedErrorDetails {
  readonly operation: string;
  readonly attempts: number;
  readonly repairAttempts: number;
  readonly failureStage: StructuredGenerationFailureStage;
  readonly errors: readonly string[];
  readonly lastRawText: string;
  readonly lastCause?: Error;
}

export class StructuredGenerationExhaustedError extends Error {
  readonly operation: string;
  readonly attempts: number;
  readonly repairAttempts: number;
  readonly failureStage: StructuredGenerationFailureStage;
  readonly errors: readonly string[];
  readonly lastRawText: string;
  readonly lastCause?: Error;

  constructor(details: StructuredGenerationExhaustedErrorDetails) {
    const summary = details.errors.slice(0, 3).join('; ') || 'Unknown validation failure';
    super(
      `Structured generation failed for '${details.operation}' at stage '${details.failureStage}' after ${details.attempts} attempt(s): ${summary}`
    );
    this.name = 'StructuredGenerationExhaustedError';
    this.operation = details.operation;
    this.attempts = details.attempts;
    this.repairAttempts = details.repairAttempts;
    this.failureStage = details.failureStage;
    this.errors = details.errors;
    this.lastRawText = details.lastRawText;
    this.lastCause = details.lastCause;
  }
}
