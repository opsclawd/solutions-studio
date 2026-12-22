import { DomainError, EmptyIdentifierError } from '../requirements/errors.js';

export type ArchitecturePolicyId = string & {
  readonly __brand: 'ArchitecturePolicyId';
};
export type ArchitecturePolicyRevisionId = string & {
  readonly __brand: 'ArchitecturePolicyRevisionId';
};
export type ArchitecturePolicyExceptionId = string & {
  readonly __brand: 'ArchitecturePolicyExceptionId';
};

// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

function assertValidArchitecturePolicyId(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EmptyIdentifierError(name);
  }
  const trimmed = value.trim();
  if (CONTROL_CHAR_REGEX.test(trimmed)) {
    throw new DomainError(`Identifier for '${name}' must not contain ASCII control characters`);
  }
  return trimmed;
}

export function createArchitecturePolicyId(value: string): ArchitecturePolicyId {
  return assertValidArchitecturePolicyId(value, 'ArchitecturePolicyId') as ArchitecturePolicyId;
}

export function createArchitecturePolicyRevisionId(value: string): ArchitecturePolicyRevisionId {
  return assertValidArchitecturePolicyId(
    value,
    'ArchitecturePolicyRevisionId'
  ) as ArchitecturePolicyRevisionId;
}

export function createArchitecturePolicyExceptionId(value: string): ArchitecturePolicyExceptionId {
  return assertValidArchitecturePolicyId(
    value,
    'ArchitecturePolicyExceptionId'
  ) as ArchitecturePolicyExceptionId;
}
