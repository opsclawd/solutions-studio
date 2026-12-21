import { DomainError, EmptyIdentifierError } from '../requirements/errors.js';

export type DiscoverySessionId = string & { readonly __brand: 'DiscoverySessionId' };

// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

export function createDiscoverySessionId(value: string): DiscoverySessionId {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EmptyIdentifierError('DiscoverySessionId');
  }
  const trimmed = value.trim();
  if (CONTROL_CHAR_REGEX.test(trimmed)) {
    throw new DomainError(
      "Identifier for 'DiscoverySessionId' must not contain ASCII control characters"
    );
  }
  return trimmed as DiscoverySessionId;
}
