import {
  ArchivedScopeMutationError,
  ArchivedSourceAuthorityError,
  CrossScopeOwnershipError,
  DomainError,
  HumanActorRequiredForApprovalError,
  InvalidJobCheckpointError,
  InvalidScopeError,
  JobCancelledError,
  LegacyScopeAssignmentError,
  MAX_JOB_FAILURE_MESSAGE_LENGTH,
  RequiredContextBudgetExceededError,
  RequiredContextUnavailableError,
  StaleJobAttemptError,
  SupersededSourceRevisionError,
  type Instant,
  type JobAttemptId,
  type TypedJobFailure
} from '@solutions-studio/domain';
import {
  FabricatedVisualObservationError,
  IncompleteCompilationContextError,
  InvalidCandidateReferenceError,
  InvalidEvidencelessOriginError,
  MalformedGenerationOutputError,
  UnknownSourceRevisionError,
  UnresolvedLocatorError,
  UnresolvedRequirementKeyError
} from '../use-cases/CompileRequirementsErrors.js';
import {
  ConflictingClarificationProposalError,
  DuplicateClarificationProposalError,
  InvalidProposalReferenceError,
  MalformedClarificationProposalError,
  UncoveredBlockingFindingsError,
  UnsupportedProposalChoiceError
} from '../use-cases/ClarificationProposalErrors.js';
import {
  ContextEvidenceIntegrityError,
  UnknownContextManifestError
} from '../use-cases/product/ContextAssemblyErrors.js';
import { ProviderRateLimitError } from '../ports/backlog/BacklogExportErrors.js';
import {
  AuthenticationOrConfigError,
  CliExecutionTimeoutError,
  GenerationGatewayError,
  GenerationQuotaExceededError
} from '../ports/generation/GenerationErrors.js';
import { redactSensitiveText } from '../ports/observability/RedactionUtils.js';
import {
  RepositoryRateLimitError,
  RepositoryTimeoutError
} from '../ports/repository/RepositoryReaderErrors.js';

export class JobStageTimeoutError extends Error {
  constructor(
    public readonly stageKey: string,
    public readonly timeoutMs: number
  ) {
    super(`Job stage '${stageKey}' timed out after ${timeoutMs}ms`);
    this.name = 'JobStageTimeoutError';
  }
}

export function sanitizeJobMessage(
  raw: string,
  maxLength: number = MAX_JOB_FAILURE_MESSAGE_LENGTH
): string {
  const redacted = redactSensitiveText(raw);
  const singleLine = redacted
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (singleLine.length <= maxLength) {
    return singleLine || 'Background job step failed';
  }
  return singleLine.slice(0, Math.max(0, maxLength - 3)) + '...';
}

function extractRetryAfterSeconds(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') {
    return undefined;
  }
  const obj = error as Record<string, unknown>;
  if (typeof obj.retryAfterSeconds === 'number' && Number.isFinite(obj.retryAfterSeconds)) {
    return Math.max(1, Math.min(Math.ceil(obj.retryAfterSeconds), 3600));
  }
  if (typeof obj.retryAfterMs === 'number' && Number.isFinite(obj.retryAfterMs)) {
    return Math.max(1, Math.min(Math.ceil(obj.retryAfterMs / 1000), 3600));
  }
  return undefined;
}

export function classifyJobFailure(
  error: unknown,
  context: {
    readonly stageKey?: string;
    readonly attemptId?: JobAttemptId;
    readonly occurredAt: Instant;
  }
): TypedJobFailure {
  const rawMessage = error instanceof Error ? error.message : String(error ?? 'Unknown error');
  const message = sanitizeJobMessage(rawMessage);
  const base = {
    message,
    ...(context.stageKey ? { stageKey: context.stageKey } : {}),
    ...(context.attemptId ? { attemptId: context.attemptId } : {}),
    occurredAt: context.occurredAt
  };

  if (error instanceof JobCancelledError) {
    return Object.freeze({
      ...base,
      category: 'cancelled',
      code: 'JOB_CANCELLED',
      retryable: false
    });
  }

  if (error instanceof StaleJobAttemptError) {
    return Object.freeze({
      ...base,
      category: 'stale-ownership',
      code: 'STALE_JOB_ATTEMPT',
      retryable: false
    });
  }

  if (
    error instanceof JobStageTimeoutError ||
    error instanceof CliExecutionTimeoutError ||
    error instanceof RepositoryTimeoutError
  ) {
    return Object.freeze({
      ...base,
      category: 'timeout',
      code: 'STAGE_TIMEOUT',
      retryable: true
    });
  }

  if (
    error instanceof GenerationQuotaExceededError ||
    error instanceof ProviderRateLimitError ||
    error instanceof RepositoryRateLimitError
  ) {
    const retryAfterSeconds = extractRetryAfterSeconds(error) ?? 15;
    return Object.freeze({
      ...base,
      category: 'quota-exceeded',
      code: 'QUOTA_OR_RATE_LIMIT_EXCEEDED',
      retryable: true,
      retryAfterSeconds
    });
  }

  if (
    error instanceof CrossScopeOwnershipError ||
    error instanceof LegacyScopeAssignmentError ||
    error instanceof ArchivedScopeMutationError ||
    error instanceof InvalidScopeError
  ) {
    return Object.freeze({
      ...base,
      category: 'scope-violation',
      code: 'SCOPE_VIOLATION',
      retryable: false
    });
  }

  if (error instanceof InvalidJobCheckpointError) {
    return Object.freeze({
      ...base,
      category: 'checkpoint-corruption',
      code: 'CHECKPOINT_INVALID',
      retryable: false
    });
  }

  if (
    error instanceof MalformedGenerationOutputError ||
    error instanceof MalformedClarificationProposalError
  ) {
    return Object.freeze({
      ...base,
      category: 'validation-error',
      code: 'MALFORMED_GENERATION_OUTPUT',
      retryable: true
    });
  }

  if (
    error instanceof InvalidProposalReferenceError ||
    error instanceof UnsupportedProposalChoiceError ||
    error instanceof DuplicateClarificationProposalError ||
    error instanceof ConflictingClarificationProposalError ||
    error instanceof UncoveredBlockingFindingsError
  ) {
    return Object.freeze({
      ...base,
      category: 'validation-error',
      code: 'INVALID_CLARIFICATION_PROPOSAL',
      retryable: false
    });
  }

  if (error instanceof FabricatedVisualObservationError) {
    return Object.freeze({
      ...base,
      category: 'validation-error',
      code: 'FABRICATED_VISUAL_OBSERVATION',
      retryable: false
    });
  }

  if (
    error instanceof UnknownSourceRevisionError ||
    error instanceof UnresolvedLocatorError ||
    error instanceof InvalidEvidencelessOriginError ||
    error instanceof UnresolvedRequirementKeyError ||
    error instanceof InvalidCandidateReferenceError
  ) {
    return Object.freeze({
      ...base,
      category: 'validation-error',
      code: 'INVALID_CANDIDATE_REFERENCE',
      retryable: false
    });
  }

  if (
    error instanceof IncompleteCompilationContextError ||
    error instanceof RequiredContextUnavailableError ||
    error instanceof RequiredContextBudgetExceededError ||
    error instanceof ContextEvidenceIntegrityError ||
    error instanceof UnknownContextManifestError ||
    error instanceof ArchivedSourceAuthorityError ||
    error instanceof SupersededSourceRevisionError
  ) {
    return Object.freeze({
      ...base,
      category: 'validation-error',
      code: 'INCOMPLETE_COMPILATION_CONTEXT',
      retryable: false
    });
  }

  if (error instanceof HumanActorRequiredForApprovalError) {
    return Object.freeze({
      ...base,
      category: 'validation-error',
      code: 'HUMAN_ACTOR_REQUIRED',
      retryable: false
    });
  }

  if (error instanceof DomainError) {
    return Object.freeze({
      ...base,
      category: 'validation-error',
      code: 'DOMAIN_VALIDATION_ERROR',
      retryable: false
    });
  }

  if (error instanceof AuthenticationOrConfigError) {
    return Object.freeze({
      ...base,
      category: 'provider-error',
      code: 'PROVIDER_AUTH_OR_CONFIG_ERROR',
      retryable: false
    });
  }

  if (error instanceof GenerationGatewayError) {
    return Object.freeze({
      ...base,
      category: 'provider-error',
      code: 'GENERATION_PROVIDER_ERROR',
      retryable: true
    });
  }

  return Object.freeze({
    ...base,
    category: 'internal-error',
    code: 'JOB_EXECUTION_ERROR',
    retryable: true
  });
}
