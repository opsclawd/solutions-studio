import type { AuthenticatedActor } from '../identity/AuthenticatedActor.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import { DomainError, InvalidRevisionNumberError } from '../requirements/errors.js';
import type { ActorId, Instant, SourceId, SourceRevisionId } from '../requirements/ids.js';
import {
  createActorId,
  createInstant,
  createSourceId,
  createSourceRevisionId,
  now
} from '../requirements/ids.js';
import type { DesignEvidenceMimeType, DesignArtifactKind } from './DesignEvidence.js';
import { ALLOWED_DESIGN_EVIDENCE_MIME_TYPES, DESIGN_ARTIFACT_KINDS } from './DesignEvidence.js';
import {
  ArchivedDesignArtifactMutationError,
  DesignPackageValidationError,
  InvalidScopeError,
  LegacyScopeAssignmentError,
  UnsafeDesignPathError
} from './errors.js';
import type { DesignArtifactId, DesignArtifactRevisionId, ProductId } from './ids.js';
import { createDesignArtifactId, createDesignArtifactRevisionId, createProductId } from './ids.js';
import type { PlanningScope } from './Scope.js';
import { isLegacyScope, validatePlanningScope } from './Scope.js';
import type {
  DesignEvidenceStatus,
  RepositoryContextSnapshot
} from './RepositoryContextSnapshot.js';

export const DESIGN_APPLICABILITY_VALUES = ['product-default', 'initiative-override'] as const;
export type DesignApplicability = (typeof DESIGN_APPLICABILITY_VALUES)[number];

export const DESIGN_SOURCE_TOOLS = [
  'claude-design',
  'google-stitch',
  'figma-export',
  'manual',
  'other'
] as const;
export type DesignSourceTool = (typeof DESIGN_SOURCE_TOOLS)[number];

export const DESIGN_ASSET_ROLES = [
  'design-rules',
  'screen-manifest',
  'screenshot',
  'reference-html',
  'reference-css',
  'interaction-spec',
  'raster-asset',
  'other-text'
] as const;
export type DesignAssetRole = (typeof DESIGN_ASSET_ROLES)[number];

export const VISUAL_INTENT_STATUSES = [
  'PROPOSED_REFERENCE',
  'APPROVED_VISUAL_INTENT',
  'SUPERSEDED'
] as const;
export type VisualIntentStatus = (typeof VISUAL_INTENT_STATUSES)[number];

export const DESIGN_ARTIFACT_LIFECYCLE_STATES = ['ACTIVE', 'ARCHIVED'] as const;
export type DesignArtifactLifecycleState = (typeof DESIGN_ARTIFACT_LIFECYCLE_STATES)[number];

export const DESIGN_AUTHORITY_CLASSIFICATIONS = [
  'proposed-visual-reference',
  'founder-approved-visual-intent',
  'superseded-visual-reference'
] as const;
export type DesignAuthorityClassification = (typeof DESIGN_AUTHORITY_CLASSIFICATIONS)[number];

export const DESIGN_CONFLICT_CODES = [
  'MULTIPLE_ACTIVE_PRODUCT_DESIGN_SYSTEMS',
  'PINNED_DESIGN_SYSTEM_SUPERSEDED',
  'DECLARED_INITIATIVE_OVERRIDE',
  'UNDECLARED_RULE_OVERLAP_CONFLICT',
  'OVERLAPPING_SCREEN_IDS_CONFLICT',
  'UNAPPROVED_PROPOSED_REFERENCE',
  'REPO_DESIGN_EVIDENCE_COEXISTS',
  'REPO_DESIGN_EVIDENCE_CONTRADICTORY'
] as const;
export type DesignConflictCode = (typeof DESIGN_CONFLICT_CODES)[number];

export const DESIGN_OMISSION_REASONS = [
  'raw-binary-not-inlined',
  'nonapplicable-initiative-scope',
  'superseded-revision',
  'archived-artifact',
  'size-budget-exceeded'
] as const;
export type DesignOmissionReason = (typeof DESIGN_OMISSION_REASONS)[number];

export const DESIGN_STALE_REASONS = [
  'superseded-by-newer-revision',
  'newer-approved-revision-available',
  'artifact-archived',
  'pinned-system-superseded'
] as const;
export type DesignStaleReason = (typeof DESIGN_STALE_REASONS)[number];

const SHA256_LOWERCASE_REGEX = /^[a-f0-9]{64}$/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/;
const WINDOWS_DRIVE_PREFIX_REGEX = /^[A-Za-z]:/;
const MAX_DESIGN_RELATIVE_PATH_LENGTH = 512;
const MAX_DESIGN_TITLE_LENGTH = 200;
const MAX_DESIGN_DESCRIPTION_LENGTH = 2000;

export const TEXT_DESIGN_MIME_TYPES: ReadonlySet<DesignEvidenceMimeType> = new Set([
  'text/markdown',
  'text/plain',
  'text/html',
  'text/css',
  'application/json'
]);

export const IMAGE_DESIGN_MIME_TYPES: ReadonlySet<DesignEvidenceMimeType> = new Set([
  'image/png',
  'image/jpeg',
  'image/webp'
]);

export interface DesignSourceToolAttribution {
  readonly sourceTool: DesignSourceTool;
  readonly toolVersion?: string;
  readonly externalRef?: string;
}

export interface DesignImageDimensions {
  readonly width: number;
  readonly height: number;
}

export interface DesignPackageAssetEntry {
  readonly assetId: string;
  readonly relativePath: string;
  readonly assetRole: DesignAssetRole;
  readonly mimeType: DesignEvidenceMimeType;
  readonly declaredMimeType?: string;
  readonly byteCount: number;
  readonly contentHash: string;
  readonly objectKey: string;
  readonly imageDimensions?: DesignImageDimensions;
}

export interface DesignRegionMetadata {
  readonly regionRef: string;
  readonly label?: string;
  readonly notes?: string;
  readonly assetPath?: string;
}

export interface DesignScreenMetadata {
  readonly screenId: string;
  readonly label: string;
  readonly route?: string;
  readonly viewport?: string;
  readonly state?: string;
  readonly interactionNotes?: string;
  readonly assetPaths: readonly string[];
  readonly regions?: readonly DesignRegionMetadata[];
}

export interface DesignEvidenceLocatorEntry {
  readonly locator: string;
  readonly kind: 'file' | 'screen' | 'region';
  readonly relativePath?: string;
  readonly screenId?: string;
  readonly regionRef?: string;
  readonly contentHash?: string;
}

export interface DesignOverrideDeclaration {
  readonly declaresOverride: boolean;
  readonly rationale?: string;
  readonly overriddenRefs?: readonly string[];
}

export interface PinnedProductDesignSystemRef {
  readonly designArtifactId: DesignArtifactId;
  readonly revisionId: DesignArtifactRevisionId;
  readonly revisionNumber?: number;
  readonly manifestDigest?: string;
}

export interface DesignVisualIntentApproval {
  readonly approvedBy: ActorId;
  readonly approvedByName: string;
  readonly approvedAt: Instant;
  readonly rationale: string;
  readonly exactRevisionId: DesignArtifactRevisionId;
  readonly exactManifestDigest: string;
  readonly scopeBoundaryAck: 'visual-intent-only';
}

export interface DesignVisualInspectionDisclosure {
  readonly imageAnalysisSupported: false;
  readonly visualInspectionStatus: 'metadata-only-not-inspected';
  readonly requiresFounderStructuredObservationForVisualClaims: true;
  readonly notice: string;
}

export const DEFAULT_VISUAL_INSPECTION_DISCLOSURE: DesignVisualInspectionDisclosure = Object.freeze(
  {
    imageAnalysisSupported: false,
    visualInspectionStatus: 'metadata-only-not-inspected',
    requiresFounderStructuredObservationForVisualClaims: true,
    notice:
      'Raster screenshots are stored immutably with verified dimensions and SHA-256 hashes, but automated pixel/image analysis is not performed in MVP. Downstream context relies on structured screen metadata and inert text rules.'
  }
);

export interface DesignArtifact {
  readonly id: DesignArtifactId;
  readonly productId: ProductId;
  readonly scope: PlanningScope;
  readonly artifactKind: DesignArtifactKind;
  readonly applicability: DesignApplicability;
  readonly title: string;
  readonly description?: string;
  readonly companionSourceId: SourceId;
  readonly lifecycleState: DesignArtifactLifecycleState;
  readonly activeRevisionId?: DesignArtifactRevisionId;
  readonly approvedRevisionId?: DesignArtifactRevisionId;
  readonly latestRevisionNumber: number;
  readonly archivedAt?: Instant;
  readonly archivedBy?: ActorId;
  readonly archiveRationale?: string;
  readonly createdAt: Instant;
  readonly createdBy: ActorId;
  readonly updatedAt: Instant;
  readonly updatedBy: ActorId;
}

export interface DesignArtifactRevision {
  readonly id: DesignArtifactRevisionId;
  readonly designArtifactId: DesignArtifactId;
  readonly productId: ProductId;
  readonly scope: PlanningScope;
  readonly artifactKind: DesignArtifactKind;
  readonly revision: number;
  readonly supersedes?: DesignArtifactRevisionId;
  readonly companionSourceRevisionId: SourceRevisionId;
  readonly manifestDigest: string;
  readonly sourceAttribution: DesignSourceToolAttribution;
  readonly pinnedProductDesignSystem?: PinnedProductDesignSystemRef;
  readonly overrideDeclaration?: DesignOverrideDeclaration;
  readonly assets: readonly DesignPackageAssetEntry[];
  readonly screens: readonly DesignScreenMetadata[];
  readonly evidenceLocators: readonly DesignEvidenceLocatorEntry[];
  readonly visualIntentStatus: VisualIntentStatus;
  readonly authorityClassification: DesignAuthorityClassification;
  readonly approvalRecord?: DesignVisualIntentApproval;
  readonly totalByteCount: number;
  readonly createdAt: Instant;
  readonly createdBy: ActorId;
}

export function validateDesignRelativePath(rawPath: string): string {
  if (typeof rawPath !== 'string' || rawPath.trim().length === 0) {
    throw new UnsafeDesignPathError(String(rawPath), 'path must be a non-empty relative path');
  }
  const trimmed = rawPath.trim();
  if (trimmed.length > MAX_DESIGN_RELATIVE_PATH_LENGTH) {
    throw new UnsafeDesignPathError(
      trimmed,
      `path exceeds maximum length of ${MAX_DESIGN_RELATIVE_PATH_LENGTH} characters`
    );
  }
  if (CONTROL_CHARS_REGEX.test(trimmed)) {
    throw new UnsafeDesignPathError(
      trimmed,
      'path must not contain null bytes or control characters'
    );
  }
  if (trimmed.includes('\\')) {
    throw new UnsafeDesignPathError(trimmed, 'path must use forward slashes only (no backslashes)');
  }
  if (trimmed.startsWith('/') || WINDOWS_DRIVE_PREFIX_REGEX.test(trimmed)) {
    throw new UnsafeDesignPathError(
      trimmed,
      'path must be relative without leading slash or drive prefix'
    );
  }
  const segments = trimmed.split('/');
  if (segments.some((seg) => seg.length === 0 || seg === '.' || seg === '..')) {
    throw new UnsafeDesignPathError(
      trimmed,
      'path must not contain empty segments, dot segments, or traversal (..)'
    );
  }
  return trimmed;
}

export function assertUniqueDesignAssetPaths(paths: readonly string[]): void {
  const seen = new Map<string, string>();
  for (const rawPath of paths) {
    const normalized = validateDesignRelativePath(rawPath);
    const key = normalized.toLowerCase();
    const existing = seen.get(key);
    if (existing !== undefined) {
      throw new DesignPackageValidationError(
        `Duplicate asset relativePath in design package (case-insensitive): '${normalized}' conflicts with '${existing}'`
      );
    }
    seen.set(key, normalized);
  }
}

export function buildDesignEvidenceLocators(params: {
  readonly designArtifactId: DesignArtifactId | string;
  readonly revision: number;
  readonly assets: readonly Pick<DesignPackageAssetEntry, 'relativePath' | 'contentHash'>[];
  readonly screens: readonly DesignScreenMetadata[];
}): readonly DesignEvidenceLocatorEntry[] {
  const artifactId = createDesignArtifactId(params.designArtifactId);
  if (!Number.isInteger(params.revision) || params.revision < 1) {
    throw new InvalidRevisionNumberError(params.revision);
  }

  const locators: DesignEvidenceLocatorEntry[] = [];
  const sortedAssets = [...params.assets].sort((a, b) =>
    a.relativePath.localeCompare(b.relativePath)
  );
  for (const asset of sortedAssets) {
    locators.push(
      Object.freeze({
        locator: `design:${artifactId}@r${params.revision}:file:${asset.relativePath}`,
        kind: 'file' as const,
        relativePath: asset.relativePath,
        contentHash: asset.contentHash
      })
    );
  }

  const sortedScreens = [...params.screens].sort((a, b) => a.screenId.localeCompare(b.screenId));
  for (const screen of sortedScreens) {
    locators.push(
      Object.freeze({
        locator: `design:${artifactId}@r${params.revision}:screen:${screen.screenId}`,
        kind: 'screen' as const,
        screenId: screen.screenId
      })
    );
    const sortedRegions = [...(screen.regions ?? [])].sort((a, b) =>
      a.regionRef.localeCompare(b.regionRef)
    );
    for (const region of sortedRegions) {
      locators.push(
        Object.freeze({
          locator: `design:${artifactId}@r${params.revision}:screen:${screen.screenId}#region:${region.regionRef}`,
          kind: 'region' as const,
          screenId: screen.screenId,
          regionRef: region.regionRef,
          ...(region.assetPath !== undefined ? { relativePath: region.assetPath } : {})
        })
      );
    }
  }

  return Object.freeze(locators);
}

function validateTitle(raw: string): string {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw new DesignPackageValidationError('Design artifact title must be non-empty');
  }
  const trimmed = raw.trim();
  if (trimmed.length > MAX_DESIGN_TITLE_LENGTH) {
    throw new DesignPackageValidationError(
      `Design artifact title exceeds maximum length of ${MAX_DESIGN_TITLE_LENGTH} characters`
    );
  }
  if (CONTROL_CHARS_REGEX.test(trimmed)) {
    throw new DesignPackageValidationError(
      'Design artifact title must not contain control characters'
    );
  }
  return trimmed;
}

function validateDescription(raw?: string): string | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (typeof raw !== 'string') {
    throw new DesignPackageValidationError('Design artifact description must be a string');
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  if (trimmed.length > MAX_DESIGN_DESCRIPTION_LENGTH) {
    throw new DesignPackageValidationError(
      `Design artifact description exceeds maximum length of ${MAX_DESIGN_DESCRIPTION_LENGTH} characters`
    );
  }
  return trimmed;
}

export function deriveApplicabilityForArtifactKind(
  artifactKind: DesignArtifactKind
): DesignApplicability {
  return artifactKind === 'product-design-system' ? 'product-default' : 'initiative-override';
}

function assertScopeMatchesArtifactKind(
  scope: PlanningScope,
  artifactKind: DesignArtifactKind
): PlanningScope {
  const validated = validatePlanningScope(scope);
  if (isLegacyScope(validated)) {
    throw new LegacyScopeAssignmentError(
      'Design artifacts cannot be created in legacy unscoped workspaces'
    );
  }
  if (!DESIGN_ARTIFACT_KINDS.includes(artifactKind)) {
    throw new DesignPackageValidationError(
      `Invalid design artifactKind: '${String(artifactKind)}'`
    );
  }
  if (artifactKind === 'product-design-system' && validated.kind !== 'product') {
    throw new InvalidScopeError(
      `'product-design-system' must use product scope, received '${validated.kind}'`
    );
  }
  if (artifactKind === 'initiative-design-package' && validated.kind !== 'initiative') {
    throw new InvalidScopeError(
      `'initiative-design-package' must use initiative scope, received '${validated.kind}'`
    );
  }
  return validated;
}

function validateConditionalDesignGovernance(params: {
  readonly artifactKind: DesignArtifactKind;
  readonly pinnedProductDesignSystem?: PinnedProductDesignSystemRef;
  readonly overrideDeclaration?: DesignOverrideDeclaration;
}): {
  readonly pinnedProductDesignSystem?: PinnedProductDesignSystemRef;
  readonly overrideDeclaration?: DesignOverrideDeclaration;
} {
  if (params.artifactKind === 'product-design-system') {
    if (params.pinnedProductDesignSystem !== undefined) {
      throw new InvalidScopeError(
        `'product-design-system' cannot specify pinnedProductDesignSystem`
      );
    }
    if (params.overrideDeclaration !== undefined) {
      throw new InvalidScopeError(`'product-design-system' cannot specify overrideDeclaration`);
    }
    return {};
  }

  let normalizedPin: PinnedProductDesignSystemRef | undefined;
  if (params.pinnedProductDesignSystem !== undefined) {
    const designArtifactId = createDesignArtifactId(
      params.pinnedProductDesignSystem.designArtifactId
    );
    const revisionId = createDesignArtifactRevisionId(params.pinnedProductDesignSystem.revisionId);
    if (
      params.pinnedProductDesignSystem.manifestDigest !== undefined &&
      !SHA256_LOWERCASE_REGEX.test(params.pinnedProductDesignSystem.manifestDigest)
    ) {
      throw new DesignPackageValidationError(
        'pinnedProductDesignSystem.manifestDigest must be a 64-character lowercase SHA-256 hex string'
      );
    }
    normalizedPin = Object.freeze({
      designArtifactId,
      revisionId,
      ...(params.pinnedProductDesignSystem.revisionNumber !== undefined
        ? { revisionNumber: params.pinnedProductDesignSystem.revisionNumber }
        : {}),
      ...(params.pinnedProductDesignSystem.manifestDigest !== undefined
        ? { manifestDigest: params.pinnedProductDesignSystem.manifestDigest }
        : {})
    });
  }

  let normalizedOverride: DesignOverrideDeclaration | undefined;
  if (params.overrideDeclaration !== undefined) {
    const declaresOverride = params.overrideDeclaration.declaresOverride;
    const rationale = params.overrideDeclaration.rationale?.trim();
    const refs = (params.overrideDeclaration.overriddenRefs ?? [])
      .map((r) => r.trim())
      .filter((r) => r.length > 0);

    if (declaresOverride) {
      if (!rationale || rationale.length === 0) {
        throw new DesignPackageValidationError(
          'overrideDeclaration.rationale is required when declaresOverride is true'
        );
      }
      if (refs.length === 0) {
        throw new DesignPackageValidationError(
          'overrideDeclaration.overriddenRefs must contain at least one overridden rule/path when declaresOverride is true'
        );
      }
      normalizedOverride = Object.freeze({
        declaresOverride: true,
        rationale,
        overriddenRefs: Object.freeze(refs)
      });
    } else {
      if (refs.length > 0) {
        throw new DesignPackageValidationError(
          'overrideDeclaration.overriddenRefs must be empty when declaresOverride is false'
        );
      }
      normalizedOverride = Object.freeze({
        declaresOverride: false,
        ...(rationale ? { rationale } : {})
      });
    }
  }

  return {
    ...(normalizedPin !== undefined ? { pinnedProductDesignSystem: normalizedPin } : {}),
    ...(normalizedOverride !== undefined ? { overrideDeclaration: normalizedOverride } : {})
  };
}

export function deriveAuthorityClassification(
  status: VisualIntentStatus
): DesignAuthorityClassification {
  switch (status) {
    case 'APPROVED_VISUAL_INTENT':
      return 'founder-approved-visual-intent';
    case 'SUPERSEDED':
      return 'superseded-visual-reference';
    case 'PROPOSED_REFERENCE':
    default:
      return 'proposed-visual-reference';
  }
}

export interface CreateDesignArtifactProps {
  readonly id: DesignArtifactId | string;
  readonly scope: PlanningScope;
  readonly artifactKind: DesignArtifactKind;
  readonly title: string;
  readonly description?: string;
  readonly companionSourceId: SourceId | string;
  readonly lifecycleState?: DesignArtifactLifecycleState;
  readonly activeRevisionId?: DesignArtifactRevisionId | string;
  readonly approvedRevisionId?: DesignArtifactRevisionId | string;
  readonly latestRevisionNumber?: number;
  readonly archivedAt?: Instant | string;
  readonly archivedBy?: ActorId | string;
  readonly archiveRationale?: string;
  readonly createdAt?: Instant | string;
  readonly createdBy: ActorId | string;
  readonly updatedAt?: Instant | string;
  readonly updatedBy?: ActorId | string;
}

export function createDesignArtifact(props: CreateDesignArtifactProps): DesignArtifact {
  const id = createDesignArtifactId(props.id);
  const scope = assertScopeMatchesArtifactKind(props.scope, props.artifactKind);
  const productId = createProductId(scope.productId);
  const title = validateTitle(props.title);
  const description = validateDescription(props.description);
  const companionSourceId = createSourceId(props.companionSourceId);
  const lifecycleState: DesignArtifactLifecycleState = props.lifecycleState ?? 'ACTIVE';
  if (!DESIGN_ARTIFACT_LIFECYCLE_STATES.includes(lifecycleState)) {
    throw new DesignPackageValidationError(
      `Invalid design artifact lifecycleState: '${String(lifecycleState)}'`
    );
  }
  const latestRevisionNumber = props.latestRevisionNumber ?? 0;
  if (!Number.isInteger(latestRevisionNumber) || latestRevisionNumber < 0) {
    throw new DesignPackageValidationError(
      `latestRevisionNumber must be a non-negative integer, received: ${String(latestRevisionNumber)}`
    );
  }
  const createdBy = createActorId(props.createdBy);
  const createdAt = props.createdAt !== undefined ? createInstant(props.createdAt) : now();
  const updatedBy = props.updatedBy !== undefined ? createActorId(props.updatedBy) : createdBy;
  const updatedAt = props.updatedAt !== undefined ? createInstant(props.updatedAt) : createdAt;

  return Object.freeze({
    id,
    productId,
    scope,
    artifactKind: props.artifactKind,
    applicability: deriveApplicabilityForArtifactKind(props.artifactKind),
    title,
    ...(description !== undefined ? { description } : {}),
    companionSourceId,
    lifecycleState,
    ...(props.activeRevisionId !== undefined
      ? { activeRevisionId: createDesignArtifactRevisionId(props.activeRevisionId) }
      : {}),
    ...(props.approvedRevisionId !== undefined
      ? { approvedRevisionId: createDesignArtifactRevisionId(props.approvedRevisionId) }
      : {}),
    latestRevisionNumber,
    ...(props.archivedAt !== undefined ? { archivedAt: createInstant(props.archivedAt) } : {}),
    ...(props.archivedBy !== undefined ? { archivedBy: createActorId(props.archivedBy) } : {}),
    ...(props.archiveRationale !== undefined ? { archiveRationale: props.archiveRationale } : {}),
    createdAt,
    createdBy,
    updatedAt,
    updatedBy
  });
}

export interface CreateDesignArtifactRevisionProps {
  readonly id: DesignArtifactRevisionId | string;
  readonly designArtifactId: DesignArtifactId | string;
  readonly scope: PlanningScope;
  readonly artifactKind: DesignArtifactKind;
  readonly revision: number;
  readonly supersedes?: DesignArtifactRevisionId | string;
  readonly companionSourceRevisionId: SourceRevisionId | string;
  readonly manifestDigest: string;
  readonly sourceAttribution: DesignSourceToolAttribution;
  readonly pinnedProductDesignSystem?: PinnedProductDesignSystemRef;
  readonly overrideDeclaration?: DesignOverrideDeclaration;
  readonly assets: readonly DesignPackageAssetEntry[];
  readonly screens: readonly DesignScreenMetadata[];
  readonly evidenceLocators?: readonly DesignEvidenceLocatorEntry[];
  readonly visualIntentStatus?: VisualIntentStatus;
  readonly approvalRecord?: DesignVisualIntentApproval;
  readonly createdAt?: Instant | string;
  readonly createdBy: ActorId | string;
}

export function createDesignArtifactRevision(
  props: CreateDesignArtifactRevisionProps
): DesignArtifactRevision {
  const id = createDesignArtifactRevisionId(props.id);
  const designArtifactId = createDesignArtifactId(props.designArtifactId);
  const scope = assertScopeMatchesArtifactKind(props.scope, props.artifactKind);
  const productId = createProductId(scope.productId);

  if (!Number.isInteger(props.revision) || props.revision < 1) {
    throw new InvalidRevisionNumberError(props.revision);
  }
  if (!SHA256_LOWERCASE_REGEX.test(props.manifestDigest)) {
    throw new DesignPackageValidationError(
      'manifestDigest must be a 64-character lowercase SHA-256 hex string'
    );
  }
  if (!DESIGN_SOURCE_TOOLS.includes(props.sourceAttribution.sourceTool)) {
    throw new DesignPackageValidationError(
      `Unsupported sourceTool: '${String(props.sourceAttribution.sourceTool)}'`
    );
  }
  if (!Array.isArray(props.assets) || props.assets.length === 0) {
    throw new DesignPackageValidationError(
      'Design artifact revision must include at least one asset'
    );
  }

  assertUniqueDesignAssetPaths(props.assets.map((a) => a.relativePath));

  const validatedAssets: DesignPackageAssetEntry[] = props.assets.map((asset) => {
    const relativePath = validateDesignRelativePath(asset.relativePath);
    if (!ALLOWED_DESIGN_EVIDENCE_MIME_TYPES.includes(asset.mimeType)) {
      throw new DesignPackageValidationError(`Unsupported MIME type: '${String(asset.mimeType)}'`);
    }
    if (!DESIGN_ASSET_ROLES.includes(asset.assetRole)) {
      throw new DesignPackageValidationError(`Invalid assetRole: '${String(asset.assetRole)}'`);
    }
    if (!Number.isInteger(asset.byteCount) || asset.byteCount <= 0) {
      throw new DesignPackageValidationError(
        `Asset '${relativePath}' byteCount must be a positive integer`
      );
    }
    if (!SHA256_LOWERCASE_REGEX.test(asset.contentHash)) {
      throw new DesignPackageValidationError(
        `Asset '${relativePath}' contentHash must be a 64-char lowercase SHA-256 hex string`
      );
    }
    if (typeof asset.objectKey !== 'string' || asset.objectKey.trim().length === 0) {
      throw new DesignPackageValidationError(`Asset '${relativePath}' must have an objectKey`);
    }
    return Object.freeze({
      ...asset,
      relativePath,
      ...(asset.imageDimensions !== undefined
        ? { imageDimensions: Object.freeze({ ...asset.imageDimensions }) }
        : {})
    });
  });

  const assetPathSet = new Set(validatedAssets.map((a) => a.relativePath));
  const seenScreenIds = new Set<string>();
  const validatedScreens: DesignScreenMetadata[] = (props.screens ?? []).map((screen) => {
    const screenId = screen.screenId.trim();
    const label = screen.label.trim();
    if (screenId.length === 0 || label.length === 0) {
      throw new DesignPackageValidationError('Each screen must have non-empty screenId and label');
    }
    if (seenScreenIds.has(screenId.toLowerCase())) {
      throw new DesignPackageValidationError(
        `Duplicate screenId '${screenId}' within design package revision`
      );
    }
    seenScreenIds.add(screenId.toLowerCase());
    for (const assetPath of screen.assetPaths) {
      const normalized = validateDesignRelativePath(assetPath);
      if (!assetPathSet.has(normalized)) {
        throw new DesignPackageValidationError(
          `Screen '${screenId}' references unknown assetPath '${normalized}'`
        );
      }
    }
    const validatedRegions = screen.regions?.map((region) => {
      const regionRef = region.regionRef.trim();
      if (regionRef.length === 0) {
        throw new DesignPackageValidationError(
          `Screen '${screenId}' contains region with empty regionRef`
        );
      }
      if (region.assetPath !== undefined) {
        const normalizedRegionAsset = validateDesignRelativePath(region.assetPath);
        if (!assetPathSet.has(normalizedRegionAsset)) {
          throw new DesignPackageValidationError(
            `Screen '${screenId}' region '${regionRef}' references unknown assetPath '${normalizedRegionAsset}'`
          );
        }
      }
      return Object.freeze({
        regionRef,
        ...(region.label?.trim() ? { label: region.label.trim() } : {}),
        ...(region.notes?.trim() ? { notes: region.notes.trim() } : {}),
        ...(region.assetPath !== undefined
          ? { assetPath: validateDesignRelativePath(region.assetPath) }
          : {})
      });
    });
    return Object.freeze({
      screenId,
      label,
      ...(screen.route?.trim() ? { route: screen.route.trim() } : {}),
      ...(screen.viewport?.trim() ? { viewport: screen.viewport.trim() } : {}),
      ...(screen.state?.trim() ? { state: screen.state.trim() } : {}),
      ...(screen.interactionNotes?.trim()
        ? { interactionNotes: screen.interactionNotes.trim() }
        : {}),
      assetPaths: Object.freeze(screen.assetPaths.map((p) => validateDesignRelativePath(p))),
      ...(validatedRegions !== undefined ? { regions: Object.freeze(validatedRegions) } : {})
    });
  });

  const governance = validateConditionalDesignGovernance({
    artifactKind: props.artifactKind,
    pinnedProductDesignSystem: props.pinnedProductDesignSystem,
    overrideDeclaration: props.overrideDeclaration
  });

  const visualIntentStatus: VisualIntentStatus = props.visualIntentStatus ?? 'PROPOSED_REFERENCE';
  if (!VISUAL_INTENT_STATUSES.includes(visualIntentStatus)) {
    throw new DesignPackageValidationError(
      `Invalid visualIntentStatus: '${String(visualIntentStatus)}'`
    );
  }
  if (visualIntentStatus === 'APPROVED_VISUAL_INTENT' && !props.approvalRecord) {
    throw new DesignPackageValidationError(
      'approvalRecord is required when visualIntentStatus is APPROVED_VISUAL_INTENT'
    );
  }

  const evidenceLocators =
    props.evidenceLocators ??
    buildDesignEvidenceLocators({
      designArtifactId,
      revision: props.revision,
      assets: validatedAssets,
      screens: validatedScreens
    });

  const totalByteCount = validatedAssets.reduce((sum, a) => sum + a.byteCount, 0);
  const createdBy = createActorId(props.createdBy);
  const createdAt = props.createdAt !== undefined ? createInstant(props.createdAt) : now();

  return Object.freeze({
    id,
    designArtifactId,
    productId,
    scope,
    artifactKind: props.artifactKind,
    revision: props.revision,
    ...(props.supersedes !== undefined
      ? { supersedes: createDesignArtifactRevisionId(props.supersedes) }
      : {}),
    companionSourceRevisionId: createSourceRevisionId(props.companionSourceRevisionId),
    manifestDigest: props.manifestDigest,
    sourceAttribution: Object.freeze({
      sourceTool: props.sourceAttribution.sourceTool,
      ...(props.sourceAttribution.toolVersion?.trim()
        ? { toolVersion: props.sourceAttribution.toolVersion.trim() }
        : {}),
      ...(props.sourceAttribution.externalRef?.trim()
        ? { externalRef: props.sourceAttribution.externalRef.trim() }
        : {})
    }),
    ...governance,
    assets: Object.freeze(validatedAssets),
    screens: Object.freeze(validatedScreens),
    evidenceLocators: Object.freeze(evidenceLocators),
    visualIntentStatus,
    authorityClassification: deriveAuthorityClassification(visualIntentStatus),
    ...(props.approvalRecord !== undefined
      ? { approvalRecord: Object.freeze({ ...props.approvalRecord }) }
      : {}),
    totalByteCount,
    createdAt,
    createdBy
  });
}

export function approveDesignVisualIntent(params: {
  readonly artifact: DesignArtifact;
  readonly targetRevision: DesignArtifactRevision;
  readonly previouslyApprovedRevision?: DesignArtifactRevision;
  readonly actor: AuthenticatedActor;
  readonly rationale: string;
  readonly approvedAt?: Instant;
}): {
  readonly artifact: DesignArtifact;
  readonly approvedRevision: DesignArtifactRevision;
  readonly supersededRevision?: DesignArtifactRevision;
} {
  if (params.artifact.lifecycleState === 'ARCHIVED') {
    throw new ArchivedDesignArtifactMutationError(params.artifact.id, 'approve visual intent');
  }
  if (params.actor.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      `Actor '${params.actor.id}' of type '${params.actor.actorType}' cannot approve visual intent. Only authenticated human actors are permitted.`
    );
  }
  const rationale = params.rationale?.trim();
  if (!rationale || rationale.length === 0) {
    throw new DesignPackageValidationError('Approval rationale must be non-empty');
  }
  if (params.targetRevision.designArtifactId !== params.artifact.id) {
    throw new DomainError(
      `Revision '${params.targetRevision.id}' does not belong to design artifact '${params.artifact.id}'`
    );
  }

  const timestamp = params.approvedAt ?? now();
  const approvalRecord: DesignVisualIntentApproval = Object.freeze({
    approvedBy: params.actor.id,
    approvedByName: params.actor.name,
    approvedAt: timestamp,
    rationale,
    exactRevisionId: params.targetRevision.id,
    exactManifestDigest: params.targetRevision.manifestDigest,
    scopeBoundaryAck: 'visual-intent-only'
  });

  const approvedRevision: DesignArtifactRevision = Object.freeze({
    ...params.targetRevision,
    visualIntentStatus: 'APPROVED_VISUAL_INTENT',
    authorityClassification: 'founder-approved-visual-intent',
    approvalRecord
  });

  let supersededRevision: DesignArtifactRevision | undefined;
  if (
    params.previouslyApprovedRevision !== undefined &&
    params.previouslyApprovedRevision.id !== params.targetRevision.id &&
    params.previouslyApprovedRevision.visualIntentStatus === 'APPROVED_VISUAL_INTENT'
  ) {
    supersededRevision = Object.freeze({
      ...params.previouslyApprovedRevision,
      visualIntentStatus: 'SUPERSEDED',
      authorityClassification: 'superseded-visual-reference'
    });
  }

  const updatedArtifact: DesignArtifact = Object.freeze({
    ...params.artifact,
    activeRevisionId: params.targetRevision.id,
    approvedRevisionId: params.targetRevision.id,
    updatedAt: timestamp,
    updatedBy: params.actor.id
  });

  return {
    artifact: updatedArtifact,
    approvedRevision,
    ...(supersededRevision !== undefined ? { supersededRevision } : {})
  };
}

export function archiveDesignArtifact(params: {
  readonly artifact: DesignArtifact;
  readonly actorId: ActorId;
  readonly rationale: string;
  readonly archivedAt?: Instant;
}): DesignArtifact {
  if (params.artifact.lifecycleState === 'ARCHIVED') {
    throw new ArchivedDesignArtifactMutationError(params.artifact.id, 'archive');
  }
  const rationale = params.rationale?.trim();
  if (!rationale || rationale.length === 0) {
    throw new DesignPackageValidationError('Archive rationale must be non-empty');
  }
  const timestamp = params.archivedAt ?? now();
  return Object.freeze({
    ...params.artifact,
    lifecycleState: 'ARCHIVED',
    archivedAt: timestamp,
    archivedBy: params.actorId,
    archiveRationale: rationale,
    updatedAt: timestamp,
    updatedBy: params.actorId
  });
}

export interface DesignAlignmentConflict {
  readonly code: DesignConflictCode;
  readonly severity: 'info' | 'warning' | 'conflict';
  readonly message: string;
  readonly designArtifactIds: readonly DesignArtifactId[];
  readonly revisionIds: readonly DesignArtifactRevisionId[];
  readonly overlappingRefs?: readonly string[];
  readonly repositorySnapshotId?: string;
}

function isRuleOrStylesheetAsset(asset: DesignPackageAssetEntry): boolean {
  if (
    asset.assetRole === 'design-rules' ||
    asset.assetRole === 'reference-css' ||
    asset.assetRole === 'screen-manifest'
  ) {
    return true;
  }
  const lower = asset.relativePath.toLowerCase();
  return lower === 'design.md' || lower.endsWith('.css') || lower === 'screen-manifest.json';
}

export function evaluateDesignAlignmentAndConflicts(params: {
  readonly productDesignSystems: readonly {
    readonly artifact: DesignArtifact;
    readonly activeRevision?: DesignArtifactRevision;
  }[];
  readonly initiativePackages: readonly {
    readonly artifact: DesignArtifact;
    readonly activeRevision?: DesignArtifactRevision;
  }[];
  readonly repoSnapshot?: RepositoryContextSnapshot;
}): readonly DesignAlignmentConflict[] {
  const conflicts: DesignAlignmentConflict[] = [];
  const activeSystems = params.productDesignSystems.filter(
    (item) => item.artifact.lifecycleState === 'ACTIVE' && item.activeRevision !== undefined
  );
  const activePackages = params.initiativePackages.filter(
    (item) => item.artifact.lifecycleState === 'ACTIVE' && item.activeRevision !== undefined
  );

  if (activeSystems.length > 1) {
    conflicts.push(
      Object.freeze({
        code: 'MULTIPLE_ACTIVE_PRODUCT_DESIGN_SYSTEMS',
        severity: 'conflict',
        message: `Product has ${activeSystems.length} active product-design-system artifacts; archive or consolidate to a single canonical product design system.`,
        designArtifactIds: activeSystems.map((s) => s.artifact.id),
        revisionIds: activeSystems.map((s) => s.activeRevision!.id)
      })
    );
  }

  for (const item of [...activeSystems, ...activePackages]) {
    const rev = item.activeRevision!;
    if (rev.visualIntentStatus === 'PROPOSED_REFERENCE') {
      conflicts.push(
        Object.freeze({
          code: 'UNAPPROVED_PROPOSED_REFERENCE',
          severity: 'info',
          message: `Design artifact '${item.artifact.title}' revision r${rev.revision} is a proposed visual reference and has not yet been approved by a founder.`,
          designArtifactIds: [item.artifact.id],
          revisionIds: [rev.id]
        })
      );
    }
  }

  const systemRulePaths = new Set<string>();
  const systemById = new Map<DesignArtifactId, (typeof activeSystems)[number]>();
  for (const sys of activeSystems) {
    systemById.set(sys.artifact.id, sys);
    for (const asset of sys.activeRevision!.assets) {
      if (isRuleOrStylesheetAsset(asset)) {
        systemRulePaths.add(asset.relativePath.toLowerCase());
      }
    }
  }

  const screenOwners = new Map<
    string,
    { screenId: string; artifactIds: DesignArtifactId[]; revisionIds: DesignArtifactRevisionId[] }
  >();

  for (const pkg of activePackages) {
    const rev = pkg.activeRevision!;

    if (rev.pinnedProductDesignSystem) {
      const targetSystem = systemById.get(rev.pinnedProductDesignSystem.designArtifactId);
      if (
        targetSystem?.activeRevision &&
        targetSystem.activeRevision.id !== rev.pinnedProductDesignSystem.revisionId
      ) {
        conflicts.push(
          Object.freeze({
            code: 'PINNED_DESIGN_SYSTEM_SUPERSEDED',
            severity: 'warning',
            message: `Initiative package '${pkg.artifact.title}' pins product design system revision '${rev.pinnedProductDesignSystem.revisionId}', which has been superseded by active revision '${targetSystem.activeRevision.id}'.`,
            designArtifactIds: [pkg.artifact.id, targetSystem.artifact.id],
            revisionIds: [rev.id, targetSystem.activeRevision.id]
          })
        );
      }
    }

    const pkgRuleAssets = rev.assets.filter(isRuleOrStylesheetAsset);
    const overlappingRulePaths = pkgRuleAssets
      .map((a) => a.relativePath)
      .filter((p) => systemRulePaths.has(p.toLowerCase()));

    if (rev.overrideDeclaration?.declaresOverride) {
      conflicts.push(
        Object.freeze({
          code: 'DECLARED_INITIATIVE_OVERRIDE',
          severity: 'info',
          message: `Initiative package '${pkg.artifact.title}' declares an explicit override: ${rev.overrideDeclaration.rationale}`,
          designArtifactIds: [pkg.artifact.id],
          revisionIds: [rev.id],
          overlappingRefs: rev.overrideDeclaration.overriddenRefs ?? []
        })
      );
    }

    if (activeSystems.length > 0 && overlappingRulePaths.length > 0) {
      const declaredRefs = new Set(
        (rev.overrideDeclaration?.declaresOverride
          ? (rev.overrideDeclaration.overriddenRefs ?? [])
          : []
        ).map((ref) => ref.trim().toLowerCase())
      );
      const uncoveredOverlappingPaths = overlappingRulePaths.filter(
        (path) => !declaredRefs.has(path.toLowerCase())
      );
      if (uncoveredOverlappingPaths.length > 0) {
        conflicts.push(
          Object.freeze({
            code: 'UNDECLARED_RULE_OVERLAP_CONFLICT',
            severity: 'conflict',
            message: `Initiative package '${pkg.artifact.title}' supplies overlapping design-rule or stylesheet files (${uncoveredOverlappingPaths.join(', ')}) while a product design system is active without an explicit overrideDeclaration.`,
            designArtifactIds: [pkg.artifact.id, ...activeSystems.map((s) => s.artifact.id)],
            revisionIds: [rev.id, ...activeSystems.map((s) => s.activeRevision!.id)],
            overlappingRefs: uncoveredOverlappingPaths
          })
        );
      }
    }

    for (const screen of rev.screens) {
      const key = screen.screenId.toLowerCase();
      const entry = screenOwners.get(key) ?? {
        screenId: screen.screenId,
        artifactIds: [],
        revisionIds: []
      };
      if (!entry.artifactIds.includes(pkg.artifact.id)) {
        entry.artifactIds.push(pkg.artifact.id);
        entry.revisionIds.push(rev.id);
      }
      screenOwners.set(key, entry);
    }
  }

  for (const entry of screenOwners.values()) {
    if (entry.artifactIds.length > 1) {
      conflicts.push(
        Object.freeze({
          code: 'OVERLAPPING_SCREEN_IDS_CONFLICT',
          severity: 'conflict',
          message: `Multiple active initiative design packages define screenId '${entry.screenId}'.`,
          designArtifactIds: entry.artifactIds,
          revisionIds: entry.revisionIds,
          overlappingRefs: [entry.screenId]
        })
      );
    }
  }

  if (params.repoSnapshot) {
    const de = params.repoSnapshot.designEvidence;
    const repoDesignEvidenceCount =
      de.designDocs.length +
      de.tokensAndThemes.length +
      de.componentLibraries.length +
      de.uiRoutes.length +
      de.visualAndInteractionTests.length;
    const status: DesignEvidenceStatus = de.status;
    if (status === 'contradictory') {
      conflicts.push(
        Object.freeze({
          code: 'REPO_DESIGN_EVIDENCE_CONTRADICTORY',
          severity: 'conflict',
          message:
            'Observed repository design evidence is marked contradictory and does not override founder-approved visual intent.',
          designArtifactIds: [],
          revisionIds: [],
          repositorySnapshotId: params.repoSnapshot.id
        })
      );
    } else if (
      repoDesignEvidenceCount > 0 &&
      (activeSystems.length > 0 || activePackages.length > 0)
    ) {
      conflicts.push(
        Object.freeze({
          code: 'REPO_DESIGN_EVIDENCE_COEXISTS',
          severity: 'info',
          message: `Repository snapshot '${params.repoSnapshot.id}' contains ${repoDesignEvidenceCount} observed design token/component file(s). Repository-observed tokens/components are implementation evidence, not automatically approved replacements for imported visual intent.`,
          designArtifactIds: [],
          revisionIds: [],
          repositorySnapshotId: params.repoSnapshot.id
        })
      );
    }
  }

  return Object.freeze(conflicts);
}

export interface DesignContextIncludedTextEvidence {
  readonly designArtifactId: DesignArtifactId;
  readonly revisionId: DesignArtifactRevisionId;
  readonly revisionNumber: number;
  readonly artifactKind: DesignArtifactKind;
  readonly assetId: string;
  readonly relativePath: string;
  readonly assetRole: DesignAssetRole;
  readonly mimeType: DesignEvidenceMimeType;
  readonly contentHash: string;
  readonly locator: string;
  readonly inertText: string;
  readonly truncated: boolean;
  readonly includedByteCount: number;
  readonly originalByteCount: number;
}

export interface DesignContextReferencedBinaryAsset {
  readonly designArtifactId: DesignArtifactId;
  readonly revisionId: DesignArtifactRevisionId;
  readonly revisionNumber: number;
  readonly artifactKind: DesignArtifactKind;
  readonly assetId: string;
  readonly relativePath: string;
  readonly assetRole: DesignAssetRole;
  readonly mimeType: DesignEvidenceMimeType;
  readonly byteCount: number;
  readonly contentHash: string;
  readonly imageDimensions?: DesignImageDimensions;
  readonly locator: string;
  readonly screenIds: readonly string[];
}

export interface DesignContextOmittedAsset {
  readonly designArtifactId: DesignArtifactId;
  readonly revisionId?: DesignArtifactRevisionId;
  readonly relativePath?: string;
  readonly assetId?: string;
  readonly reason: DesignOmissionReason;
  readonly rationale: string;
}

export interface DesignContextStalenessDetail {
  readonly designArtifactId: DesignArtifactId;
  readonly requestedRevisionId: DesignArtifactRevisionId;
  readonly requestedRevisionNumber: number;
  readonly currentActiveRevisionId?: DesignArtifactRevisionId;
  readonly currentApprovedRevisionId?: DesignArtifactRevisionId;
  readonly latestRevisionNumber: number;
  readonly reasons: readonly DesignStaleReason[];
  readonly message: string;
}

export interface DesignContextStalenessReport {
  readonly isStale: boolean;
  readonly staleReasons: readonly DesignStaleReason[];
  readonly details: readonly DesignContextStalenessDetail[];
}

export interface DesignContextBundle {
  readonly productId: ProductId;
  readonly initiativeId?: string;
  readonly hasDesignArtifacts: boolean;
  readonly resolvedArtifacts: readonly {
    readonly artifact: DesignArtifact;
    readonly revision: DesignArtifactRevision;
  }[];
  readonly includedTextEvidence: readonly DesignContextIncludedTextEvidence[];
  readonly referencedBinaryAssets: readonly DesignContextReferencedBinaryAsset[];
  readonly omittedAssets: readonly DesignContextOmittedAsset[];
  readonly conflicts: readonly DesignAlignmentConflict[];
  readonly staleness: DesignContextStalenessReport;
  readonly visualInspectionDisclosure: DesignVisualInspectionDisclosure;
  readonly repositoryObservedDesignEvidence?: {
    readonly snapshotId: string;
    readonly designEvidenceStatus: DesignEvidenceStatus;
    readonly itemCount: number;
    readonly classification: 'observed-repository-evidence';
    readonly nonOverrideNotice: string;
  };
}

const DEFAULT_MAX_TEXT_BYTES_PER_FILE = 64 * 1024;
const DEFAULT_MAX_TOTAL_TEXT_BYTES = 256 * 1024;

function truncateUtf8ToBytes(
  text: string,
  maxBytes: number
): { text: string; byteCount: number; truncated: boolean } {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(text);
  if (bytes.byteLength <= maxBytes) {
    return { text, byteCount: bytes.byteLength, truncated: false };
  }
  const decoder = new TextDecoder('utf-8', { fatal: false });
  let sliceEnd = maxBytes;
  while (sliceEnd > 0 && (bytes[sliceEnd] & 0xc0) === 0x80) {
    sliceEnd--;
  }
  const truncatedText = decoder.decode(bytes.subarray(0, sliceEnd));
  return { text: truncatedText, byteCount: sliceEnd, truncated: true };
}

export function resolveDesignContextBundle(params: {
  readonly productId: ProductId;
  readonly initiativeId?: string;
  readonly artifacts: readonly DesignArtifact[];
  readonly revisionsById: ReadonlyMap<DesignArtifactRevisionId, DesignArtifactRevision>;
  readonly readTextAsset: (
    revision: DesignArtifactRevision,
    asset: DesignPackageAssetEntry
  ) => string | undefined;
  readonly repoSnapshot?: RepositoryContextSnapshot;
  readonly productDesignSystemRevisionId?: DesignArtifactRevisionId;
  readonly initiativeDesignPackageRevisionId?: DesignArtifactRevisionId;
  readonly maxTextBytesPerFile?: number;
  readonly maxTotalTextBytes?: number;
}): DesignContextBundle {
  const maxPerFile = params.maxTextBytesPerFile ?? DEFAULT_MAX_TEXT_BYTES_PER_FILE;
  const maxTotal = params.maxTotalTextBytes ?? DEFAULT_MAX_TOTAL_TEXT_BYTES;

  const omittedAssets: DesignContextOmittedAsset[] = [];
  const staleDetails: DesignContextStalenessDetail[] = [];
  const staleReasonSet = new Set<DesignStaleReason>();

  const selected: { artifact: DesignArtifact; revision: DesignArtifactRevision }[] = [];
  const productSystemsForConflict: {
    artifact: DesignArtifact;
    activeRevision?: DesignArtifactRevision;
  }[] = [];
  const initiativePackagesForConflict: {
    artifact: DesignArtifact;
    activeRevision?: DesignArtifactRevision;
  }[] = [];

  for (const artifact of params.artifacts) {
    if (artifact.artifactKind === 'product-design-system') {
      const requestedPinned =
        params.productDesignSystemRevisionId !== undefined
          ? params.revisionsById.get(params.productDesignSystemRevisionId)
          : undefined;
      if (
        params.productDesignSystemRevisionId !== undefined &&
        requestedPinned?.designArtifactId === artifact.id
      ) {
        selected.push({ artifact, revision: requestedPinned });
        productSystemsForConflict.push({ artifact, activeRevision: requestedPinned });
        continue;
      }
      if (params.productDesignSystemRevisionId !== undefined) {
        // Explicit product system revision requested; omit other product systems
        omittedAssets.push(
          Object.freeze({
            designArtifactId: artifact.id,
            ...(artifact.activeRevisionId ? { revisionId: artifact.activeRevisionId } : {}),
            reason: 'superseded-revision',
            rationale: `Omitted because caller pinned explicit product design system revision '${params.productDesignSystemRevisionId}'.`
          })
        );
        continue;
      }
      if (artifact.lifecycleState === 'ARCHIVED') {
        omittedAssets.push(
          Object.freeze({
            designArtifactId: artifact.id,
            ...(artifact.activeRevisionId ? { revisionId: artifact.activeRevisionId } : {}),
            reason: 'archived-artifact',
            rationale: `Product design system '${artifact.title}' is archived.`
          })
        );
        continue;
      }
      const rev = artifact.activeRevisionId
        ? params.revisionsById.get(artifact.activeRevisionId)
        : undefined;
      if (rev) {
        selected.push({ artifact, revision: rev });
        productSystemsForConflict.push({ artifact, activeRevision: rev });
      }
    } else {
      const isMatchingInitiative =
        params.initiativeId !== undefined &&
        artifact.scope.kind === 'initiative' &&
        artifact.scope.initiativeId === params.initiativeId;

      if (!isMatchingInitiative) {
        omittedAssets.push(
          Object.freeze({
            designArtifactId: artifact.id,
            ...(artifact.activeRevisionId ? { revisionId: artifact.activeRevisionId } : {}),
            reason: 'nonapplicable-initiative-scope',
            rationale: `Initiative design package '${artifact.title}' belongs to a different initiative scope.`
          })
        );
        continue;
      }

      const requestedPinned =
        params.initiativeDesignPackageRevisionId !== undefined
          ? params.revisionsById.get(params.initiativeDesignPackageRevisionId)
          : undefined;
      if (
        params.initiativeDesignPackageRevisionId !== undefined &&
        requestedPinned?.designArtifactId === artifact.id
      ) {
        selected.push({ artifact, revision: requestedPinned });
        initiativePackagesForConflict.push({ artifact, activeRevision: requestedPinned });
        continue;
      }
      if (params.initiativeDesignPackageRevisionId !== undefined) {
        omittedAssets.push(
          Object.freeze({
            designArtifactId: artifact.id,
            ...(artifact.activeRevisionId ? { revisionId: artifact.activeRevisionId } : {}),
            reason: 'superseded-revision',
            rationale: `Omitted because caller pinned explicit initiative design package revision '${params.initiativeDesignPackageRevisionId}'.`
          })
        );
        continue;
      }
      if (artifact.lifecycleState === 'ARCHIVED') {
        omittedAssets.push(
          Object.freeze({
            designArtifactId: artifact.id,
            ...(artifact.activeRevisionId ? { revisionId: artifact.activeRevisionId } : {}),
            reason: 'archived-artifact',
            rationale: `Initiative design package '${artifact.title}' is archived.`
          })
        );
        continue;
      }
      const rev = artifact.activeRevisionId
        ? params.revisionsById.get(artifact.activeRevisionId)
        : undefined;
      if (rev) {
        selected.push({ artifact, revision: rev });
        initiativePackagesForConflict.push({ artifact, activeRevision: rev });
      }
    }
  }

  for (const { artifact, revision } of selected) {
    const reasons: DesignStaleReason[] = [];
    if (artifact.lifecycleState === 'ARCHIVED') {
      reasons.push('artifact-archived');
    }
    if (artifact.activeRevisionId && artifact.activeRevisionId !== revision.id) {
      reasons.push('superseded-by-newer-revision');
    } else if (revision.revision < artifact.latestRevisionNumber) {
      reasons.push('superseded-by-newer-revision');
    }
    if (artifact.approvedRevisionId && artifact.approvedRevisionId !== revision.id) {
      reasons.push('newer-approved-revision-available');
    }
    if (revision.pinnedProductDesignSystem) {
      const pinnedTarget = productSystemsForConflict.find(
        (s) => s.artifact.id === revision.pinnedProductDesignSystem!.designArtifactId
      );
      if (
        pinnedTarget?.activeRevision &&
        pinnedTarget.activeRevision.id !== revision.pinnedProductDesignSystem.revisionId
      ) {
        reasons.push('pinned-system-superseded');
      }
    }
    if (reasons.length > 0) {
      for (const r of reasons) staleReasonSet.add(r);
      staleDetails.push(
        Object.freeze({
          designArtifactId: artifact.id,
          requestedRevisionId: revision.id,
          requestedRevisionNumber: revision.revision,
          ...(artifact.activeRevisionId
            ? { currentActiveRevisionId: artifact.activeRevisionId }
            : {}),
          ...(artifact.approvedRevisionId
            ? { currentApprovedRevisionId: artifact.approvedRevisionId }
            : {}),
          latestRevisionNumber: artifact.latestRevisionNumber,
          reasons: Object.freeze(reasons),
          message: `Design artifact '${artifact.title}' revision r${revision.revision} is stale (${reasons.join(', ')}).`
        })
      );
    }
  }

  const includedTextEvidence: DesignContextIncludedTextEvidence[] = [];
  const referencedBinaryAssets: DesignContextReferencedBinaryAsset[] = [];
  let remainingTextBudget = maxTotal;

  for (const { artifact, revision } of selected) {
    const sortedAssets = [...revision.assets].sort((a, b) =>
      a.relativePath.localeCompare(b.relativePath)
    );
    for (const asset of sortedAssets) {
      const locator = `design:${artifact.id}@r${revision.revision}:file:${asset.relativePath}`;
      if (IMAGE_DESIGN_MIME_TYPES.has(asset.mimeType)) {
        const screenIds = revision.screens
          .filter((s) => s.assetPaths.includes(asset.relativePath))
          .map((s) => s.screenId);
        referencedBinaryAssets.push(
          Object.freeze({
            designArtifactId: artifact.id,
            revisionId: revision.id,
            revisionNumber: revision.revision,
            artifactKind: artifact.artifactKind,
            assetId: asset.assetId,
            relativePath: asset.relativePath,
            assetRole: asset.assetRole,
            mimeType: asset.mimeType,
            byteCount: asset.byteCount,
            contentHash: asset.contentHash,
            ...(asset.imageDimensions ? { imageDimensions: asset.imageDimensions } : {}),
            locator,
            screenIds: Object.freeze(screenIds)
          })
        );
        omittedAssets.push(
          Object.freeze({
            designArtifactId: artifact.id,
            revisionId: revision.id,
            assetId: asset.assetId,
            relativePath: asset.relativePath,
            reason: 'raw-binary-not-inlined',
            rationale:
              'Raster image bytes are never inlined into text prompts; referenced via verified metadata, dimensions, SHA-256 hash, and evidence locator.'
          })
        );
        continue;
      }

      if (TEXT_DESIGN_MIME_TYPES.has(asset.mimeType)) {
        if (remainingTextBudget <= 0) {
          omittedAssets.push(
            Object.freeze({
              designArtifactId: artifact.id,
              revisionId: revision.id,
              assetId: asset.assetId,
              relativePath: asset.relativePath,
              reason: 'size-budget-exceeded',
              rationale: `Total inert text budget (${maxTotal} bytes) exhausted before '${asset.relativePath}'.`
            })
          );
          continue;
        }
        const rawText = params.readTextAsset(revision, asset);
        if (rawText === undefined) {
          continue;
        }
        const budget = Math.min(maxPerFile, remainingTextBudget);
        const { text, byteCount, truncated } = truncateUtf8ToBytes(rawText, budget);
        remainingTextBudget -= byteCount;
        includedTextEvidence.push(
          Object.freeze({
            designArtifactId: artifact.id,
            revisionId: revision.id,
            revisionNumber: revision.revision,
            artifactKind: artifact.artifactKind,
            assetId: asset.assetId,
            relativePath: asset.relativePath,
            assetRole: asset.assetRole,
            mimeType: asset.mimeType,
            contentHash: asset.contentHash,
            locator,
            inertText: text,
            truncated,
            includedByteCount: byteCount,
            originalByteCount: asset.byteCount
          })
        );
      }
    }
  }

  const conflicts = evaluateDesignAlignmentAndConflicts({
    productDesignSystems: productSystemsForConflict,
    initiativePackages: initiativePackagesForConflict,
    repoSnapshot: params.repoSnapshot
  });

  const repoDesignCount = params.repoSnapshot
    ? params.repoSnapshot.designEvidence.designDocs.length +
      params.repoSnapshot.designEvidence.tokensAndThemes.length +
      params.repoSnapshot.designEvidence.componentLibraries.length +
      params.repoSnapshot.designEvidence.uiRoutes.length +
      params.repoSnapshot.designEvidence.visualAndInteractionTests.length
    : 0;

  return Object.freeze({
    productId: params.productId,
    ...(params.initiativeId !== undefined ? { initiativeId: params.initiativeId } : {}),
    hasDesignArtifacts: selected.length > 0,
    resolvedArtifacts: Object.freeze(selected.map((s) => Object.freeze(s))),
    includedTextEvidence: Object.freeze(includedTextEvidence),
    referencedBinaryAssets: Object.freeze(referencedBinaryAssets),
    omittedAssets: Object.freeze(omittedAssets),
    conflicts,
    staleness: Object.freeze({
      isStale: staleDetails.length > 0,
      staleReasons: Object.freeze([...staleReasonSet]),
      details: Object.freeze(staleDetails)
    }),
    visualInspectionDisclosure: DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
    ...(params.repoSnapshot !== undefined
      ? {
          repositoryObservedDesignEvidence: Object.freeze({
            snapshotId: params.repoSnapshot.id,
            designEvidenceStatus: params.repoSnapshot.designEvidence.status,
            itemCount: repoDesignCount,
            classification: 'observed-repository-evidence' as const,
            nonOverrideNotice:
              'Repository-observed design tokens and components are implementation evidence from #125, not automatically approved replacements for founder-approved visual intent.'
          })
        }
      : {})
  });
}
