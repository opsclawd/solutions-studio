import { DomainError, EmptyIdentifierError } from '../requirements/errors.js';
import type { EngineeringDecisionId } from '../requirements/ids.js';
import { createEngineeringDecisionId } from '../requirements/ids.js';
import { sha256Hex } from '../roadmap/sha256.js';

export type EpicCompilationCandidateId = string & {
  readonly __brand: 'EpicCompilationCandidateId';
};
export type EpicCompilationStageOutputId = string & {
  readonly __brand: 'EpicCompilationStageOutputId';
};
export type EpicBehavioralSpecId = string & {
  readonly __brand: 'EpicBehavioralSpecId';
};
export type EpicBehavioralSpecRevisionId = string & {
  readonly __brand: 'EpicBehavioralSpecRevisionId';
};
export type EpicArchitectureFoundationId = string & {
  readonly __brand: 'EpicArchitectureFoundationId';
};
export type EpicArchitectureFoundationRevisionId = string & {
  readonly __brand: 'EpicArchitectureFoundationRevisionId';
};
export type GreenfieldSeedEvidenceId = string & {
  readonly __brand: 'GreenfieldSeedEvidenceId';
};
export type EpicSharedSolutionDesignId = string & {
  readonly __brand: 'EpicSharedSolutionDesignId';
};
export type EpicSharedSolutionDesignRevisionId = string & {
  readonly __brand: 'EpicSharedSolutionDesignRevisionId';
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

export function createEpicBehavioralSpecId(value: string): EpicBehavioralSpecId {
  return assertValidEpicCompilationId(value, 'EpicBehavioralSpecId') as EpicBehavioralSpecId;
}

export function createEpicBehavioralSpecRevisionId(value: string): EpicBehavioralSpecRevisionId {
  return assertValidEpicCompilationId(
    value,
    'EpicBehavioralSpecRevisionId'
  ) as EpicBehavioralSpecRevisionId;
}

export function createEpicArchitectureFoundationId(value: string): EpicArchitectureFoundationId {
  return assertValidEpicCompilationId(
    value,
    'EpicArchitectureFoundationId'
  ) as EpicArchitectureFoundationId;
}

export function createEpicArchitectureFoundationRevisionId(
  value: string
): EpicArchitectureFoundationRevisionId {
  return assertValidEpicCompilationId(
    value,
    'EpicArchitectureFoundationRevisionId'
  ) as EpicArchitectureFoundationRevisionId;
}

export function createGreenfieldSeedEvidenceId(value: string): GreenfieldSeedEvidenceId {
  return assertValidEpicCompilationId(
    value,
    'GreenfieldSeedEvidenceId'
  ) as GreenfieldSeedEvidenceId;
}

export function createEpicSharedSolutionDesignId(value: string): EpicSharedSolutionDesignId {
  return assertValidEpicCompilationId(
    value,
    'EpicSharedSolutionDesignId'
  ) as EpicSharedSolutionDesignId;
}

export function createEpicSharedSolutionDesignRevisionId(
  value: string
): EpicSharedSolutionDesignRevisionId {
  return assertValidEpicCompilationId(
    value,
    'EpicSharedSolutionDesignRevisionId'
  ) as EpicSharedSolutionDesignRevisionId;
}

export function deriveSharedSolutionDesignEngineeringDecisionId(
  candidateId: EpicCompilationCandidateId | string,
  decisionKey: string
): EngineeringDecisionId {
  const validCandidate = assertValidEpicCompilationId(candidateId, 'EpicCompilationCandidateId');
  const validKey = assertValidEpicCompilationId(decisionKey, 'decisionKey');
  const hash = sha256Hex(`shared-solution-design-decision:${validCandidate}:${validKey}`);
  return createEngineeringDecisionId(`ssd-eng-${hash.slice(0, 24)}`);
}
