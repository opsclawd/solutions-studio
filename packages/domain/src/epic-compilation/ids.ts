import { DomainError, EmptyIdentifierError } from '../requirements/errors.js';

export type EpicCompilationCandidateId = string & {
  readonly __brand: 'EpicCompilationCandidateId';
};
export type EpicCompilationStageOutputId = string & {
  readonly __brand: 'EpicCompilationStageOutputId';
};

// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

function assertValidEpicCompilationId(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EmptyIdentifierError(name);
  }
  const trimmed = value.trim();
  if (CONTROL_CHAR_REGEX.test(trimmed)) {
    throw new DomainError(`Identifier for '${name}' must not contain ASCII control characters`);
  }
  return trimmed;
}

export function createEpicCompilationCandidateId(value: string): EpicCompilationCandidateId {
  return assertValidEpicCompilationId(
    value,
    'EpicCompilationCandidateId'
  ) as EpicCompilationCandidateId;
}

export function createEpicCompilationStageOutputId(value: string): EpicCompilationStageOutputId {
  return assertValidEpicCompilationId(
    value,
    'EpicCompilationStageOutputId'
  ) as EpicCompilationStageOutputId;
}
