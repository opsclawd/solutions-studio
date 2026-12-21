import type { SourceRevisionId } from '../requirements/ids.js';
import { createSourceRevisionId } from '../requirements/ids.js';
import { DomainError } from '../requirements/errors.js';
import type { DesignArtifactId } from './ids.js';
import { createDesignArtifactId } from './ids.js';
import type { PlanningScope } from './Scope.js';
import {
  validatePlanningScope,
  isLegacyScope,
  resolveProductScope,
  resolveInitiativeScope
} from './Scope.js';
import { CrossScopeOwnershipError, InvalidScopeError } from './errors.js';

export const ALLOWED_DESIGN_EVIDENCE_MIME_TYPES = [
  'text/markdown',
  'text/plain',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/html',
  'text/css',
  'application/json'
] as const;

export type DesignEvidenceMimeType = (typeof ALLOWED_DESIGN_EVIDENCE_MIME_TYPES)[number];

export const DESIGN_ARTIFACT_KINDS = [
  'product-design-system',
  'initiative-design-package'
] as const;

export type DesignArtifactKind = (typeof DESIGN_ARTIFACT_KINDS)[number];

const SHA256_LOWERCASE_REGEX = /^[a-f0-9]{64}$/;
// eslint-disable-next-line no-control-regex
const CONTROL_OR_NULL_REGEX = /[\u0000-\u001F\u007F]/;
const WINDOWS_DRIVE_PREFIX_REGEX = /^[A-Za-z]:/;

function assertSafeRelativePath(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainError(`${fieldName} must be a non-empty relative path`);
  }
  const trimmed = value.trim();
  if (CONTROL_OR_NULL_REGEX.test(trimmed)) {
    throw new DomainError(`${fieldName} must not contain null bytes or control characters`);
  }
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('\\') ||
    WINDOWS_DRIVE_PREFIX_REGEX.test(trimmed)
  ) {
    throw new DomainError(
      `${fieldName} must be a relative path (no leading slash or drive prefix)`
    );
  }
  const segments = trimmed.split(/[/\\]/);
  if (segments.some((seg) => seg === '..' || seg.length === 0)) {
    throw new DomainError(`${fieldName} must not contain '..' traversal or empty path segments`);
  }
  return trimmed;
}

export interface BinaryEvidenceDescriptor {
  readonly objectKey: string;
  readonly originalPath: string;
  readonly mimeType: DesignEvidenceMimeType;
  readonly byteCount: number;
  readonly contentHash: string;
}

export function createBinaryEvidenceDescriptor(params: {
  readonly objectKey: string;
  readonly originalPath: string;
  readonly mimeType: string;
  readonly byteCount: number;
  readonly contentHash: string;
}): BinaryEvidenceDescriptor {
  const objectKey = assertSafeRelativePath(params.objectKey, 'BinaryEvidenceDescriptor.objectKey');
  const originalPath = assertSafeRelativePath(
    params.originalPath,
    'BinaryEvidenceDescriptor.originalPath'
  );

  if (!ALLOWED_DESIGN_EVIDENCE_MIME_TYPES.includes(params.mimeType as DesignEvidenceMimeType)) {
    throw new DomainError(`Unsupported design evidence MIME type: '${String(params.mimeType)}'`);
  }

  if (
    typeof params.byteCount !== 'number' ||
    !Number.isInteger(params.byteCount) ||
    params.byteCount <= 0
  ) {
    throw new DomainError(
      `BinaryEvidenceDescriptor.byteCount must be a positive integer, received: ${String(params.byteCount)}`
    );
  }

  if (typeof params.contentHash !== 'string' || !SHA256_LOWERCASE_REGEX.test(params.contentHash)) {
    throw new DomainError(
      `BinaryEvidenceDescriptor.contentHash must be a 64-character lowercase SHA-256 hex string`
    );
  }

  return Object.freeze({
    objectKey,
    originalPath,
    mimeType: params.mimeType as DesignEvidenceMimeType,
    byteCount: params.byteCount,
    contentHash: params.contentHash
  });
}

export interface DesignEvidenceLocatorMetadata {
  readonly screenId?: string;
  readonly route?: string;
  readonly viewport?: string;
  readonly state?: string;
  readonly regionRef?: string;
}

export interface DesignEvidenceAssociation {
  readonly designArtifactId: DesignArtifactId;
  readonly sourceRevisionId: SourceRevisionId;
  readonly artifactKind: DesignArtifactKind;
  readonly owningScope: PlanningScope;
  readonly contentHash: string;
  readonly productDesignSystemRevisionId?: SourceRevisionId;
  readonly screenId?: string;
  readonly route?: string;
  readonly viewport?: string;
  readonly state?: string;
  readonly regionRef?: string;
}

export function createDesignEvidenceAssociation(params: {
  readonly designArtifactId: DesignArtifactId | string;
  readonly sourceRevisionId: SourceRevisionId | string;
  readonly artifactKind: DesignArtifactKind;
  readonly owningScope: PlanningScope;
  readonly contentHash: string;
  readonly productDesignSystemRevisionId?: SourceRevisionId | string;
  readonly screenId?: string;
  readonly route?: string;
  readonly viewport?: string;
  readonly state?: string;
  readonly regionRef?: string;
}): DesignEvidenceAssociation {
  const designArtifactId = createDesignArtifactId(params.designArtifactId);
  const sourceRevisionId = createSourceRevisionId(params.sourceRevisionId);

  if (!DESIGN_ARTIFACT_KINDS.includes(params.artifactKind)) {
    throw new DomainError(`Invalid DesignArtifactKind: '${String(params.artifactKind)}'`);
  }

  const owningScope = validatePlanningScope(params.owningScope);

  if (params.artifactKind === 'product-design-system' && owningScope.kind !== 'product') {
    throw new InvalidScopeError(
      `'product-design-system' design evidence must have a 'product' owningScope`
    );
  }
  if (params.artifactKind === 'initiative-design-package' && owningScope.kind !== 'initiative') {
    throw new InvalidScopeError(
      `'initiative-design-package' design evidence must have an 'initiative' owningScope`
    );
  }

  if (typeof params.contentHash !== 'string' || !SHA256_LOWERCASE_REGEX.test(params.contentHash)) {
    throw new DomainError(
      `DesignEvidenceAssociation.contentHash must be a 64-character lowercase SHA-256 hex string`
    );
  }

  let productDesignSystemRevisionId: SourceRevisionId | undefined;
  if (params.productDesignSystemRevisionId !== undefined) {
    if (params.artifactKind === 'product-design-system') {
      throw new InvalidScopeError(
        `'product-design-system' cannot pin a parent productDesignSystemRevisionId`
      );
    }
    productDesignSystemRevisionId = createSourceRevisionId(params.productDesignSystemRevisionId);
  }

  const trimOptional = (val: string | undefined): string | undefined => {
    if (val === undefined) return undefined;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  };

  const screenId = trimOptional(params.screenId);
  const route = trimOptional(params.route);
  const viewport = trimOptional(params.viewport);
  const state = trimOptional(params.state);
  const regionRef = trimOptional(params.regionRef);

  return Object.freeze({
    designArtifactId,
    sourceRevisionId,
    artifactKind: params.artifactKind,
    owningScope,
    contentHash: params.contentHash,
    ...(productDesignSystemRevisionId !== undefined ? { productDesignSystemRevisionId } : {}),
    ...(screenId !== undefined ? { screenId } : {}),
    ...(route !== undefined ? { route } : {}),
    ...(viewport !== undefined ? { viewport } : {}),
    ...(state !== undefined ? { state } : {}),
    ...(regionRef !== undefined ? { regionRef } : {})
  });
}

/**
 * Enforces ownership compatibility for external design evidence references:
 * - Cross-product design references are always rejected.
 * - Legacy and non-legacy scopes cannot be mixed.
 * - 'product-design-system' is visible to the same product and any initiative in that product.
 * - 'initiative-design-package' is visible only to the exact same initiative in the same product.
 * - Optional parentDesignSystem must be a 'product-design-system' in the same product.
 */
export function assertDesignEvidenceScopeCompatibility(
  targetScope: PlanningScope,
  designEvidence: DesignEvidenceAssociation,
  parentDesignSystem?: DesignEvidenceAssociation
): void {
  const validatedTarget =
    targetScope.kind === 'product'
      ? resolveProductScope(targetScope)
      : resolveInitiativeScope(targetScope);
  const evidenceScope = validatePlanningScope(designEvidence.owningScope);

  if (isLegacyScope(validatedTarget) !== isLegacyScope(evidenceScope)) {
    throw new CrossScopeOwnershipError(
      `Cannot mix legacy and non-legacy scopes when referencing design artifact '${designEvidence.designArtifactId}'`
    );
  }

  if (validatedTarget.productId !== evidenceScope.productId) {
    throw new CrossScopeOwnershipError(
      `Design artifact '${designEvidence.designArtifactId}' belongs to product '${evidenceScope.productId}' and cannot be referenced by product '${validatedTarget.productId}'`
    );
  }

  if (designEvidence.artifactKind === 'initiative-design-package') {
    if (evidenceScope.kind !== 'initiative') {
      throw new InvalidScopeError(
        `Design artifact '${designEvidence.designArtifactId}' of kind 'initiative-design-package' must have initiative scope`
      );
    }
    if (validatedTarget.kind !== 'initiative') {
      throw new CrossScopeOwnershipError(
        `Initiative design package '${designEvidence.designArtifactId}' cannot be referenced at product scope '${validatedTarget.productId}'`
      );
    }
    if (validatedTarget.initiativeId !== evidenceScope.initiativeId) {
      throw new CrossScopeOwnershipError(
        `Initiative design package '${designEvidence.designArtifactId}' belongs to initiative '${evidenceScope.initiativeId}' and cannot be referenced by initiative '${validatedTarget.initiativeId}'`
      );
    }
  }

  if (parentDesignSystem !== undefined) {
    if (parentDesignSystem.artifactKind !== 'product-design-system') {
      throw new InvalidScopeError(
        `Parent design system reference '${parentDesignSystem.designArtifactId}' must have artifactKind='product-design-system'`
      );
    }
    const parentScope = validatePlanningScope(parentDesignSystem.owningScope);
    if (parentScope.productId !== evidenceScope.productId) {
      throw new CrossScopeOwnershipError(
        `Design artifact '${designEvidence.designArtifactId}' in product '${evidenceScope.productId}' cannot reference parent design system '${parentDesignSystem.designArtifactId}' from product '${parentScope.productId}'`
      );
    }
    if (
      designEvidence.productDesignSystemRevisionId !== undefined &&
      designEvidence.productDesignSystemRevisionId !== parentDesignSystem.sourceRevisionId
    ) {
      throw new CrossScopeOwnershipError(
        `Design artifact '${designEvidence.designArtifactId}' pins productDesignSystemRevisionId '${designEvidence.productDesignSystemRevisionId}', which does not match parent design system revision '${parentDesignSystem.sourceRevisionId}'`
      );
    }
  }
}
