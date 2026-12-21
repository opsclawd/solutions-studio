import { DomainError, EmptyIdentifierError } from '../requirements/errors.js';

export type BackgroundJobId = string & { readonly __brand: 'BackgroundJobId' };
export type JobAttemptId = string & { readonly __brand: 'JobAttemptId' };
export type IdempotencyKey = string & { readonly __brand: 'IdempotencyKey' };

// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
const SAFE_IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9._:-]{1,128}$/;

function assertValidJobIdentifier(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EmptyIdentifierError(name);
  }
  const trimmed = value.trim();
  if (CONTROL_CHAR_REGEX.test(trimmed)) {
    throw new DomainError(`Identifier for '${name}' must not contain ASCII control characters`);
  }
  return trimmed;
}

export function createBackgroundJobId(value: string): BackgroundJobId {
  return assertValidJobIdentifier(value, 'BackgroundJobId') as BackgroundJobId;
}

export function createJobAttemptId(value: string): JobAttemptId {
  return assertValidJobIdentifier(value, 'JobAttemptId') as JobAttemptId;
}

export function createIdempotencyKey(value: string): IdempotencyKey {
  const trimmed = assertValidJobIdentifier(value, 'IdempotencyKey');
  if (!SAFE_IDEMPOTENCY_KEY_REGEX.test(trimmed)) {
    throw new DomainError('IdempotencyKey must be 1..128 characters using only [A-Za-z0-9._:-]');
  }
  return trimmed as IdempotencyKey;
}
