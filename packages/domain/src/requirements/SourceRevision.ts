import type { ActorId, SourceId, SourceRevisionId, Instant } from './ids.js';
import { now } from './ids.js';
import { DomainError, InvalidRevisionNumberError } from './errors.js';
import type { PlanningScope } from '../product/Scope.js';
import { scopesEqual, validatePlanningScope } from '../product/Scope.js';
import { CrossScopeOwnershipError } from '../product/errors.js';
import type { BinaryEvidenceDescriptor } from '../product/DesignEvidence.js';
import { createBinaryEvidenceDescriptor } from '../product/DesignEvidence.js';
import {
  SOURCE_INTAKE_METHODS,
  normalizeKnowledgeMimeType,
  validateSafeSourceFilename,
  type KnowledgeSourceMimeType,
  type SourceIntakeMethod
} from './Source.js';

export interface SourceRevision {
  readonly id: SourceRevisionId;
  readonly sourceId: SourceId;
  readonly revision: number;
  readonly contentHash: string;
  readonly capturedAt: Instant;
  readonly verifiedAt?: Instant;
  readonly supersedes?: SourceRevisionId;
  readonly scope?: PlanningScope;
  readonly binaryEvidence?: BinaryEvidenceDescriptor;
  readonly originalFilename?: string;
  readonly mimeType?: KnowledgeSourceMimeType;
  readonly byteCount?: number;
  readonly intakeMethod?: SourceIntakeMethod;
  readonly capturedBy?: ActorId;
}

export function createSourceRevision(params: {
  id: SourceRevisionId;
  sourceId: SourceId;
  revision: number;
  contentHash: string;
  capturedAt?: Instant;
  verifiedAt?: Instant;
  supersedes?: SourceRevisionId;
  scope?: PlanningScope;
  binaryEvidence?: BinaryEvidenceDescriptor;
  originalFilename?: string;
  mimeType?: KnowledgeSourceMimeType;
  byteCount?: number;
  intakeMethod?: SourceIntakeMethod;
  capturedBy?: ActorId;
}): SourceRevision {
  if (!Number.isInteger(params.revision) || params.revision < 1) {
    throw new InvalidRevisionNumberError(params.revision);
  }

  if (typeof params.contentHash !== 'string' || params.contentHash.trim().length === 0) {
    throw new DomainError('SourceRevision contentHash must be a non-empty string');
  }

  const capturedAt = params.capturedAt ?? now();
  const scope = params.scope !== undefined ? validatePlanningScope(params.scope) : undefined;
  const binaryEvidence =
    params.binaryEvidence !== undefined
      ? createBinaryEvidenceDescriptor(params.binaryEvidence)
      : undefined;
  const originalFilename =
    params.originalFilename !== undefined
      ? validateSafeSourceFilename(params.originalFilename)
      : undefined;
  const mimeType =
    params.mimeType !== undefined
      ? normalizeKnowledgeMimeType(params.mimeType, originalFilename)
      : undefined;
  if (params.byteCount !== undefined) {
    if (!Number.isInteger(params.byteCount) || params.byteCount < 1) {
      throw new DomainError(
        `SourceRevision byteCount must be a positive integer, received: ${params.byteCount}`
      );
    }
  }
  if (params.intakeMethod !== undefined && !SOURCE_INTAKE_METHODS.includes(params.intakeMethod)) {
    throw new DomainError(`Invalid SourceIntakeMethod: '${String(params.intakeMethod)}'`);
  }

  return Object.freeze({
    id: params.id,
    sourceId: params.sourceId,
    revision: params.revision,
    contentHash: params.contentHash.trim(),
    capturedAt,
    ...(params.verifiedAt !== undefined ? { verifiedAt: params.verifiedAt } : {}),
    ...(params.supersedes !== undefined ? { supersedes: params.supersedes } : {}),
    ...(scope !== undefined ? { scope } : {}),
    ...(binaryEvidence !== undefined ? { binaryEvidence } : {}),
    ...(originalFilename !== undefined ? { originalFilename } : {}),
    ...(mimeType !== undefined ? { mimeType } : {}),
    ...(params.byteCount !== undefined ? { byteCount: params.byteCount } : {}),
    ...(params.intakeMethod !== undefined ? { intakeMethod: params.intakeMethod } : {}),
    ...(params.capturedBy !== undefined ? { capturedBy: params.capturedBy } : {})
  });
}

export function reviseSource(
  previous: SourceRevision,
  changes: {
    id: SourceRevisionId;
    contentHash: string;
    capturedAt?: Instant;
    verifiedAt?: Instant;
    scope?: PlanningScope;
    binaryEvidence?: BinaryEvidenceDescriptor;
    originalFilename?: string;
    mimeType?: KnowledgeSourceMimeType;
    byteCount?: number;
    intakeMethod?: SourceIntakeMethod;
    capturedBy?: ActorId;
  }
): SourceRevision {
  if (changes.id === previous.id) {
    throw new DomainError(
      `Successor revision ID cannot be identical to previous revision ID: '${changes.id}'`
    );
  }

  if (changes.scope !== undefined) {
    const validatedNext = validatePlanningScope(changes.scope);
    if (previous.scope === undefined || !scopesEqual(previous.scope, validatedNext)) {
      throw new CrossScopeOwnershipError(
        `Cannot change owning scope when revising SourceRevision '${previous.id}'`
      );
    }
  }

  return createSourceRevision({
    id: changes.id,
    sourceId: previous.sourceId,
    revision: previous.revision + 1,
    contentHash: changes.contentHash,
    capturedAt: changes.capturedAt,
    verifiedAt: changes.verifiedAt,
    supersedes: previous.id,
    ...(previous.scope !== undefined ? { scope: previous.scope } : {}),
    ...(changes.binaryEvidence !== undefined
      ? { binaryEvidence: changes.binaryEvidence }
      : previous.binaryEvidence !== undefined
        ? { binaryEvidence: previous.binaryEvidence }
        : {}),
    ...(changes.originalFilename !== undefined
      ? { originalFilename: changes.originalFilename }
      : {}),
    ...(changes.mimeType !== undefined ? { mimeType: changes.mimeType } : {}),
    ...(changes.byteCount !== undefined ? { byteCount: changes.byteCount } : {}),
    ...(changes.intakeMethod !== undefined ? { intakeMethod: changes.intakeMethod } : {}),
    ...(changes.capturedBy !== undefined ? { capturedBy: changes.capturedBy } : {})
  });
}
