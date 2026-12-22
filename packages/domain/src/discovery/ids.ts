import { DomainError, EmptyIdentifierError } from '../requirements/errors.js';

export type DiscoverySessionId = string & { readonly __brand: 'DiscoverySessionId' };
export type ClarificationProposalId = string & { readonly __brand: 'ClarificationProposalId' };
export type RemediationPathId = string & { readonly __brand: 'RemediationPathId' };
export type FounderDecisionId = string & { readonly __brand: 'FounderDecisionId' };
export type DecisionBulkBatchId = string & { readonly __brand: 'DecisionBulkBatchId' };
export type DiscoveryReconciliationRunId = string & {
  readonly __brand: 'DiscoveryReconciliationRunId';
};

// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

function assertValidDiscoveryId(value: string, name: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EmptyIdentifierError(name);
  }
  const trimmed = value.trim();
  if (CONTROL_CHAR_REGEX.test(trimmed)) {
    throw new DomainError(`Identifier for '${name}' must not contain ASCII control characters`);
  }
  return trimmed;
}

export function createDiscoverySessionId(value: string): DiscoverySessionId {
  return assertValidDiscoveryId(value, 'DiscoverySessionId') as DiscoverySessionId;
}

export function createClarificationProposalId(value: string): ClarificationProposalId {
  return assertValidDiscoveryId(value, 'ClarificationProposalId') as ClarificationProposalId;
}

export function createRemediationPathId(value: string): RemediationPathId {
  return assertValidDiscoveryId(value, 'RemediationPathId') as RemediationPathId;
}

export function createFounderDecisionId(value: string): FounderDecisionId {
  return assertValidDiscoveryId(value, 'FounderDecisionId') as FounderDecisionId;
}

export function createDecisionBulkBatchId(value: string): DecisionBulkBatchId {
  return assertValidDiscoveryId(value, 'DecisionBulkBatchId') as DecisionBulkBatchId;
}

export function createDiscoveryReconciliationRunId(value: string): DiscoveryReconciliationRunId {
  return assertValidDiscoveryId(
    value,
    'DiscoveryReconciliationRunId'
  ) as DiscoveryReconciliationRunId;
}
