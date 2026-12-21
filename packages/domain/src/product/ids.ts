import { DomainError, EmptyIdentifierError } from '../requirements/errors.js';

export type ProductId = string & { readonly __brand: 'ProductId' };
export type InitiativeId = string & { readonly __brand: 'InitiativeId' };
export type RegisteredRepositoryId = string & { readonly __brand: 'RegisteredRepositoryId' };
export type RepositorySnapshotId = string & { readonly __brand: 'RepositorySnapshotId' };
export type DesignArtifactId = string & { readonly __brand: 'DesignArtifactId' };
export type DesignArtifactRevisionId = string & { readonly __brand: 'DesignArtifactRevisionId' };
export type ContextManifestId = string & { readonly __brand: 'ContextManifestId' };

// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

function assertValidIdentifier(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EmptyIdentifierError(name);
  }
  const trimmed = value.trim();
  if (CONTROL_CHAR_REGEX.test(trimmed)) {
    throw new DomainError(`Identifier for '${name}' must not contain ASCII control characters`);
  }
  return trimmed;
}

export function createProductId(value: string): ProductId {
  return assertValidIdentifier(value, 'ProductId') as ProductId;
}

export function createInitiativeId(value: string): InitiativeId {
  return assertValidIdentifier(value, 'InitiativeId') as InitiativeId;
}

export function createRegisteredRepositoryId(value: string): RegisteredRepositoryId {
  return assertValidIdentifier(value, 'RegisteredRepositoryId') as RegisteredRepositoryId;
}

export function createRepositorySnapshotId(value: string): RepositorySnapshotId {
  return assertValidIdentifier(value, 'RepositorySnapshotId') as RepositorySnapshotId;
}

export function createDesignArtifactId(value: string): DesignArtifactId {
  return assertValidIdentifier(value, 'DesignArtifactId') as DesignArtifactId;
}

export function createDesignArtifactRevisionId(value: string): DesignArtifactRevisionId {
  return assertValidIdentifier(value, 'DesignArtifactRevisionId') as DesignArtifactRevisionId;
}

export function createContextManifestId(value: string): ContextManifestId {
  return assertValidIdentifier(value, 'ContextManifestId') as ContextManifestId;
}
