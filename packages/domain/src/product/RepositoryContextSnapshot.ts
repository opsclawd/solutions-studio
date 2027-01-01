import type { ActorId, Instant } from '../requirements/ids.js';
import { createActorId, now } from '../requirements/ids.js';
import { DomainError } from '../requirements/errors.js';
import type { ProductId, RegisteredRepositoryId, RepositorySnapshotId } from './ids.js';
import {
  createProductId,
  createRegisteredRepositoryId,
  createRepositorySnapshotId
} from './ids.js';
import { isReservedLegacyProductId } from './Scope.js';
import type { RepositoryProvider, RepositoryRefreshStatus } from './RegisteredRepository.js';
import {
  REPOSITORY_PROVIDERS,
  validateBranchName,
  validateCommitSha,
  validateRepositorySlug
} from './RegisteredRepository.js';
import {
  InvalidSnapshotCitationError,
  LegacyScopeAssignmentError,
  UngroundedCapabilityClaimError
} from './errors.js';

export const SNAPSHOT_FILE_CATEGORIES = [
  'readme',
  'prd',
  'agent_context',
  'adr',
  'design_doc',
  'package_manifest',
  'schema',
  'api',
  'test',
  'source',
  'design_tokens',
  'design_theme',
  'ui_component',
  'ui_route',
  'ui_test',
  'other'
] as const;

export type SnapshotFileCategory = (typeof SNAPSHOT_FILE_CATEGORIES)[number];

export const IMPLEMENTATION_FILE_CATEGORIES: readonly SnapshotFileCategory[] = [
  'schema',
  'api',
  'test',
  'source',
  'design_tokens',
  'design_theme',
  'ui_component',
  'ui_route',
  'ui_test',
  'package_manifest'
] as const;

const IMPLEMENTATION_CATEGORY_SET = new Set<SnapshotFileCategory>(IMPLEMENTATION_FILE_CATEGORIES);

export const SNAPSHOT_OMISSION_SCOPES = ['tree', 'file', 'issues', 'pull_requests'] as const;
export type SnapshotOmissionScope = (typeof SNAPSHOT_OMISSION_SCOPES)[number];

export const SNAPSHOT_OMISSION_REASONS = [
  'too_large',
  'budget_exceeded',
  'binary_or_non_utf8',
  'not_found',
  'secret_path_blocked',
  'unsafe_path',
  'selection_limit_reached',
  'tree_truncated',
  'access_denied',
  'tracker_truncated',
  'tracker_unavailable'
] as const;
export type SnapshotOmissionReason = (typeof SNAPSHOT_OMISSION_REASONS)[number];

export const SNAPSHOT_COMPLETENESS_VALUES = ['complete', 'partial'] as const;
export type SnapshotCompleteness = (typeof SNAPSHOT_COMPLETENESS_VALUES)[number];

export const SNAPSHOT_ANALYSIS_MODES = [
  'generation',
  'deterministic_fallback',
  'structural_only'
] as const;
export type SnapshotAnalysisMode = (typeof SNAPSHOT_ANALYSIS_MODES)[number];

export const CAPABILITY_CLASSIFICATIONS = [
  'observed_implementation',
  'intended_behavior',
  'planned_work',
  'uncertainty'
] as const;
export type CapabilityClassification = (typeof CAPABILITY_CLASSIFICATIONS)[number];

export const CONTRADICTION_SEVERITIES = ['low', 'medium', 'high'] as const;
export type ContradictionSeverity = (typeof CONTRADICTION_SEVERITIES)[number];

export const DESIGN_EVIDENCE_STATUSES = ['present', 'partial', 'missing', 'contradictory'] as const;
export type DesignEvidenceStatus = (typeof DESIGN_EVIDENCE_STATUSES)[number];

export const SNAPSHOT_STALENESS_REASONS = [
  'COMMIT_SHA_CHANGED',
  'ISSUES_METADATA_CHANGED',
  'PULL_REQUESTS_METADATA_CHANGED',
  'SUPERSEDED_BY_NEWER_SNAPSHOT',
  'REPOSITORY_MARKED_STALE'
] as const;
export type RepositorySnapshotStalenessReason = (typeof SNAPSHOT_STALENESS_REASONS)[number];

const SHA256_LOWERCASE_REGEX = /^[a-f0-9]{64}$/;
const GIT_BLOB_SHA_REGEX = /^[a-f0-9]{40}$/;

function assertSha256(value: unknown, label: string): string {
  if (typeof value !== 'string' || !SHA256_LOWERCASE_REGEX.test(value.trim())) {
    throw new DomainError(`${label} must be a 64-character lowercase SHA-256 hex string`);
  }
  return value.trim();
}

function assertNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainError(`${label} must be a non-empty string`);
  }
  return value.trim();
}

function assertNonNegativeInteger(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new DomainError(`${label} must be a non-negative integer`);
  }
  return value;
}

function assertPositiveInteger(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new DomainError(`${label} must be an integer >= 1`);
  }
  return value;
}

export interface SnapshotCollectedFile {
  readonly path: string;
  readonly blobSha: string;
  readonly contentHash: string;
  readonly byteCount: number;
  readonly lineCount: number;
  readonly category: SnapshotFileCategory;
  readonly untrusted: true;
}

export interface SnapshotOmission {
  readonly path?: string;
  readonly scope: SnapshotOmissionScope;
  readonly reason: SnapshotOmissionReason;
  readonly detail?: string;
}

export interface SnapshotCollectionBounds {
  readonly maxTreeEntries: number;
  readonly maxFiles: number;
  readonly maxFileBytes: number;
  readonly maxTotalBytes: number;
  readonly maxTrackerItems: number;
}

export interface SnapshotTrackerItem {
  readonly number: number;
  readonly title: string;
  readonly state: string;
  readonly labels: readonly string[];
  readonly htmlUrl: string;
  readonly updatedAt: Instant;
  readonly draft?: boolean;
  readonly headRef?: string;
  readonly baseRef?: string;
  readonly untrusted: true;
}

export interface SnapshotTrackerSummary {
  readonly available: boolean;
  readonly itemCount: number;
  readonly truncated: boolean;
  readonly snapshotHash?: string;
  readonly capturedAt: Instant;
  readonly unavailableReason?: string;
  readonly items: readonly SnapshotTrackerItem[];
}

export interface SnapshotMutableTrackerMetadata {
  readonly capturedAt: Instant;
  readonly issues: SnapshotTrackerSummary;
  readonly pullRequests: SnapshotTrackerSummary;
}

export interface SnapshotModelTokenUsage {
  readonly input?: number;
  readonly output?: number;
  readonly thinking?: number;
  readonly total?: number;
}

export interface SnapshotModelMetadata {
  readonly analysisMode: SnapshotAnalysisMode;
  readonly provider?: string;
  readonly model?: string;
  readonly durationMs?: number;
  readonly tokens?: SnapshotModelTokenUsage;
  readonly fallbackReason?: string;
}

export interface ObservedCiWorkflowSummary {
  readonly path: string;
  readonly provisionsPostgres: boolean;
  readonly provisionsPlaywright: boolean;
  readonly workflowName?: string;
  readonly jobNames?: readonly string[];
  readonly suggestedCheckNames?: readonly string[];
}

export interface RepositoryWorkspaceProfile {
  readonly topLevelPackages: readonly string[];
  readonly topLevelApps: readonly string[];
  readonly workspaceGlobs: readonly string[];
  readonly rootScripts: Readonly<Record<string, string>>;
  readonly boundaryCheckedRoots: readonly string[];
  readonly ciWorkflows: readonly ObservedCiWorkflowSummary[];
  readonly detectedPlaceholderDomainPaths: readonly string[];
}

export interface RepositorySnapshotManifest {
  readonly commitSha: string;
  readonly selectionPolicyVersion: string;
  readonly treeEntryCount: number;
  readonly treeTruncated: boolean;
  readonly omittedSecretPathCount: number;
  readonly collectedFiles: readonly SnapshotCollectedFile[];
  readonly omissions: readonly SnapshotOmission[];
  readonly totalBytesRead: number;
  readonly bounds: SnapshotCollectionBounds;
  readonly completeness: SnapshotCompleteness;
  readonly mutableMetadata: SnapshotMutableTrackerMetadata;
  readonly modelMetadata: SnapshotModelMetadata;
  readonly workspaceProfile?: RepositoryWorkspaceProfile;
}

export interface FileCapabilityCitation {
  readonly kind: 'file';
  readonly path: string;
  readonly contentHash: string;
  readonly locator: string;
  readonly startLine?: number;
  readonly endLine?: number;
  readonly fileCategory: SnapshotFileCategory;
}

export interface TrackerCapabilityCitation {
  readonly kind: 'issue' | 'pull_request';
  readonly number: number;
  readonly title: string;
  readonly htmlUrl: string;
  readonly trackerSnapshotHash: string;
}

export type CapabilityCitation = FileCapabilityCitation | TrackerCapabilityCitation;

export interface CapabilityMapEntry {
  readonly id: string;
  readonly name: string;
  readonly summary: string;
  readonly classification: CapabilityClassification;
  readonly authorityNotice: 'untrusted_repository_evidence';
  readonly citations: readonly CapabilityCitation[];
  readonly conflictsWith?: readonly string[];
  readonly uncertaintyReason?: string;
}

export interface CapabilityContradiction {
  readonly summary: string;
  readonly claimedCitation: CapabilityCitation;
  readonly observedCitation?: CapabilityCitation;
  readonly severity: ContradictionSeverity;
}

export interface RepositoryCapabilityMap {
  readonly entries: readonly CapabilityMapEntry[];
  readonly contradictions: readonly CapabilityContradiction[];
  readonly evidenceGaps: readonly string[];
}

export interface DesignEvidenceCitation {
  readonly path: string;
  readonly contentHash: string;
  readonly locator: string;
  readonly startLine?: number;
  readonly endLine?: number;
  readonly fileCategory: SnapshotFileCategory;
}

export interface ObservedComponentLibrary {
  readonly name: string;
  readonly version?: string;
  readonly sourceCitation: DesignEvidenceCitation;
  readonly componentCitations: readonly DesignEvidenceCitation[];
}

export interface RepositoryDesignEvidence {
  readonly status: DesignEvidenceStatus;
  readonly authorityDistinction: 'observed_repository_convention';
  readonly designDocs: readonly DesignEvidenceCitation[];
  readonly tokensAndThemes: readonly DesignEvidenceCitation[];
  readonly componentLibraries: readonly ObservedComponentLibrary[];
  readonly uiRoutes: readonly DesignEvidenceCitation[];
  readonly visualAndInteractionTests: readonly DesignEvidenceCitation[];
  readonly contradictions: readonly string[];
  readonly missingSignals: readonly string[];
}

export interface RepositoryContextSnapshot {
  readonly id: RepositorySnapshotId;
  readonly productId: ProductId;
  readonly repositoryId: RegisteredRepositoryId;
  readonly provider: RepositoryProvider;
  readonly repositorySlug: string;
  readonly branch: string;
  readonly commitSha: string;
  readonly sequenceNumber: number;
  readonly previousSnapshotId?: RepositorySnapshotId;
  readonly capturedAt: Instant;
  readonly capturedBy: ActorId;
  readonly manifestDigest: string;
  readonly manifest: RepositorySnapshotManifest;
  readonly capabilityMap: RepositoryCapabilityMap;
  readonly designEvidence: RepositoryDesignEvidence;
}

export interface CreateRepositoryContextSnapshotParams {
  readonly id: RepositorySnapshotId | string;
  readonly productId: ProductId | string;
  readonly repositoryId: RegisteredRepositoryId | string;
  readonly provider: RepositoryProvider;
  readonly repositorySlug: string;
  readonly branch: string;
  readonly commitSha: string;
  readonly sequenceNumber: number;
  readonly previousSnapshotId?: RepositorySnapshotId | string;
  readonly capturedAt?: Instant;
  readonly capturedBy: ActorId | string;
  readonly manifestDigest: string;
  readonly manifest: RepositorySnapshotManifest;
  readonly capabilityMap: RepositoryCapabilityMap;
  readonly designEvidence: RepositoryDesignEvidence;
}

function validateLineRange(
  startLine: number | undefined,
  endLine: number | undefined,
  maxLines: number,
  context: string
): void {
  if (startLine === undefined && endLine === undefined) {
    return;
  }
  if (startLine === undefined || endLine === undefined) {
    throw new InvalidSnapshotCitationError(
      `${context}: startLine and endLine must both be provided when specifying a line range`
    );
  }
  if (!Number.isInteger(startLine) || !Number.isInteger(endLine) || startLine < 1) {
    throw new InvalidSnapshotCitationError(
      `${context}: startLine and endLine must be integers >= 1`
    );
  }
  if (startLine > endLine) {
    throw new InvalidSnapshotCitationError(
      `${context}: startLine (${startLine}) cannot exceed endLine (${endLine})`
    );
  }
  if (endLine > maxLines) {
    throw new InvalidSnapshotCitationError(
      `${context}: endLine (${endLine}) exceeds collected file lineCount (${maxLines})`
    );
  }
}

function validateFileCitationAgainstManifest(
  citation: {
    readonly path: string;
    readonly contentHash: string;
    readonly locator: string;
    readonly startLine?: number;
    readonly endLine?: number;
    readonly fileCategory: SnapshotFileCategory;
  },
  collectedByPath: ReadonlyMap<string, SnapshotCollectedFile>,
  context: string
): void {
  const file = collectedByPath.get(citation.path);
  if (!file) {
    throw new InvalidSnapshotCitationError(
      `${context}: cited file '${citation.path}' is not present in manifest.collectedFiles`
    );
  }
  if (file.contentHash !== citation.contentHash) {
    throw new InvalidSnapshotCitationError(
      `${context}: contentHash mismatch for '${citation.path}' (expected '${file.contentHash}', got '${citation.contentHash}')`
    );
  }
  if (!SNAPSHOT_FILE_CATEGORIES.includes(citation.fileCategory)) {
    throw new InvalidSnapshotCitationError(
      `${context}: invalid fileCategory '${String(citation.fileCategory)}'`
    );
  }
  if (citation.fileCategory !== file.category) {
    throw new InvalidSnapshotCitationError(
      `${context}: fileCategory mismatch for '${citation.path}' (expected '${file.category}', got '${citation.fileCategory}')`
    );
  }
  if (typeof citation.locator !== 'string' || citation.locator.trim().length === 0) {
    throw new InvalidSnapshotCitationError(`${context}: citation locator must be non-empty`);
  }
  validateLineRange(citation.startLine, citation.endLine, Math.max(1, file.lineCount), context);
}

function validateCapabilityCitation(
  citation: CapabilityCitation,
  collectedByPath: ReadonlyMap<string, SnapshotCollectedFile>,
  issuesSummary: SnapshotTrackerSummary,
  prsSummary: SnapshotTrackerSummary,
  context: string
): void {
  if (citation.kind === 'file') {
    validateFileCitationAgainstManifest(citation, collectedByPath, context);
    return;
  }

  const summary = citation.kind === 'issue' ? issuesSummary : prsSummary;
  if (!summary.available || !summary.snapshotHash) {
    throw new InvalidSnapshotCitationError(
      `${context}: cannot cite ${citation.kind} #${citation.number} when tracker metadata is unavailable`
    );
  }
  if (citation.trackerSnapshotHash !== summary.snapshotHash) {
    throw new InvalidSnapshotCitationError(
      `${context}: trackerSnapshotHash mismatch for ${citation.kind} #${citation.number}`
    );
  }
  const matched = summary.items.find((item) => item.number === citation.number);
  if (!matched) {
    throw new InvalidSnapshotCitationError(
      `${context}: ${citation.kind} #${citation.number} is not present in manifest.mutableMetadata`
    );
  }
}

function validateTrackerSummary(
  summary: SnapshotTrackerSummary,
  scope: 'issues' | 'pull_requests',
  omissions: readonly SnapshotOmission[]
): void {
  if (summary.available) {
    assertSha256(summary.snapshotHash, `manifest.mutableMetadata.${scope}.snapshotHash`);
    if (summary.unavailableReason !== undefined) {
      throw new DomainError(
        `manifest.mutableMetadata.${scope}.unavailableReason must be undefined when available=true`
      );
    }
    if (summary.itemCount !== summary.items.length) {
      throw new DomainError(
        `manifest.mutableMetadata.${scope}.itemCount (${summary.itemCount}) must equal items.length (${summary.items.length})`
      );
    }
    if (summary.truncated) {
      const hasOmission = omissions.some(
        (o) => o.scope === scope && o.reason === 'tracker_truncated'
      );
      if (!hasOmission) {
        throw new DomainError(
          `manifest.omissions must include scope='${scope}', reason='tracker_truncated' when truncated=true`
        );
      }
    }
  } else {
    assertNonEmptyString(
      summary.unavailableReason,
      `manifest.mutableMetadata.${scope}.unavailableReason`
    );
    if (summary.items.length !== 0 || summary.itemCount !== 0) {
      throw new DomainError(
        `manifest.mutableMetadata.${scope} must have empty items and itemCount=0 when available=false`
      );
    }
    if (summary.truncated) {
      throw new DomainError(
        `manifest.mutableMetadata.${scope}.truncated must be false when available=false`
      );
    }
    if (summary.snapshotHash !== undefined) {
      throw new DomainError(
        `manifest.mutableMetadata.${scope}.snapshotHash must be undefined when available=false`
      );
    }
    const hasOmission = omissions.some(
      (o) => o.scope === scope && o.reason === 'tracker_unavailable'
    );
    if (!hasOmission) {
      throw new DomainError(
        `manifest.omissions must include scope='${scope}', reason='tracker_unavailable' when available=false`
      );
    }
  }
}

function validateDesignEvidence(
  designEvidence: RepositoryDesignEvidence,
  collectedByPath: ReadonlyMap<string, SnapshotCollectedFile>
): void {
  if (!DESIGN_EVIDENCE_STATUSES.includes(designEvidence.status)) {
    throw new DomainError(`Invalid designEvidence.status: '${String(designEvidence.status)}'`);
  }
  if (designEvidence.authorityDistinction !== 'observed_repository_convention') {
    throw new DomainError(
      `designEvidence.authorityDistinction must be 'observed_repository_convention'`
    );
  }

  for (const c of designEvidence.designDocs) {
    validateFileCitationAgainstManifest(c, collectedByPath, 'designEvidence.designDocs');
  }
  for (const c of designEvidence.tokensAndThemes) {
    validateFileCitationAgainstManifest(c, collectedByPath, 'designEvidence.tokensAndThemes');
  }
  for (const lib of designEvidence.componentLibraries) {
    assertNonEmptyString(lib.name, 'designEvidence.componentLibraries[].name');
    validateFileCitationAgainstManifest(
      lib.sourceCitation,
      collectedByPath,
      `designEvidence.componentLibraries[${lib.name}].sourceCitation`
    );
    for (const cc of lib.componentCitations) {
      validateFileCitationAgainstManifest(
        cc,
        collectedByPath,
        `designEvidence.componentLibraries[${lib.name}].componentCitations`
      );
    }
  }
  for (const c of designEvidence.uiRoutes) {
    validateFileCitationAgainstManifest(c, collectedByPath, 'designEvidence.uiRoutes');
  }
  for (const c of designEvidence.visualAndInteractionTests) {
    validateFileCitationAgainstManifest(
      c,
      collectedByPath,
      'designEvidence.visualAndInteractionTests'
    );
  }

  const hasObservedDesignArtifacts =
    designEvidence.tokensAndThemes.length > 0 ||
    designEvidence.componentLibraries.length > 0 ||
    designEvidence.uiRoutes.length > 0 ||
    designEvidence.visualAndInteractionTests.length > 0;
  const hasAnyDesignSignal = designEvidence.designDocs.length > 0 || hasObservedDesignArtifacts;
  const hasContradictions = designEvidence.contradictions.length > 0;
  const hasMissingSignals = designEvidence.missingSignals.length > 0;

  if (hasContradictions && designEvidence.status !== 'contradictory') {
    throw new DomainError(
      `designEvidence.status must be 'contradictory' when contradictions are present`
    );
  }
  if (!hasContradictions && designEvidence.status === 'contradictory') {
    throw new DomainError(
      `designEvidence.status cannot be 'contradictory' when contradictions is empty`
    );
  }
  if (!hasContradictions && !hasAnyDesignSignal) {
    if (designEvidence.status !== 'missing' || !hasMissingSignals) {
      throw new DomainError(
        `designEvidence.status must be 'missing' with non-empty missingSignals when no design signals exist`
      );
    }
  }
  if (!hasContradictions && hasAnyDesignSignal && hasMissingSignals) {
    if (designEvidence.status !== 'partial') {
      throw new DomainError(
        `designEvidence.status must be 'partial' when design signals exist alongside missingSignals`
      );
    }
  }
  if (!hasContradictions && hasAnyDesignSignal && !hasMissingSignals) {
    if (!hasObservedDesignArtifacts) {
      throw new DomainError(
        `designEvidence.status cannot be 'present' from designDocs alone without observed design artifacts`
      );
    }
    if (designEvidence.status !== 'present') {
      throw new DomainError(
        `designEvidence.status must be 'present' when observed design artifacts exist and missingSignals is empty`
      );
    }
  }
}

export function createRepositoryContextSnapshot(
  params: CreateRepositoryContextSnapshotParams
): RepositoryContextSnapshot {
  const id = createRepositorySnapshotId(params.id);
  const productId = createProductId(params.productId);
  if (isReservedLegacyProductId(productId)) {
    throw new LegacyScopeAssignmentError(
      'Cannot create a repository context snapshot under the reserved legacy product'
    );
  }
  const repositoryId = createRegisteredRepositoryId(params.repositoryId);
  if (!REPOSITORY_PROVIDERS.includes(params.provider)) {
    throw new DomainError(`Invalid RepositoryProvider: '${String(params.provider)}'`);
  }
  const repositorySlug = validateRepositorySlug(params.repositorySlug);
  const branch = validateBranchName(params.branch);
  const commitSha = validateCommitSha(params.commitSha);
  const sequenceNumber = assertPositiveInteger(params.sequenceNumber, 'sequenceNumber');
  const previousSnapshotId =
    params.previousSnapshotId !== undefined
      ? createRepositorySnapshotId(params.previousSnapshotId)
      : undefined;
  const capturedAt = params.capturedAt ?? now();
  const capturedBy = createActorId(params.capturedBy);
  const manifestDigest = assertSha256(params.manifestDigest, 'manifestDigest');

  const manifest = params.manifest;
  if (manifest.commitSha !== commitSha) {
    throw new DomainError(
      `manifest.commitSha ('${manifest.commitSha}') must match snapshot.commitSha ('${commitSha}')`
    );
  }
  assertNonEmptyString(manifest.selectionPolicyVersion, 'manifest.selectionPolicyVersion');
  assertNonNegativeInteger(manifest.treeEntryCount, 'manifest.treeEntryCount');
  assertNonNegativeInteger(manifest.omittedSecretPathCount, 'manifest.omittedSecretPathCount');
  assertNonNegativeInteger(manifest.totalBytesRead, 'manifest.totalBytesRead');

  if (!SNAPSHOT_COMPLETENESS_VALUES.includes(manifest.completeness)) {
    throw new DomainError(`Invalid manifest.completeness: '${String(manifest.completeness)}'`);
  }
  if (!SNAPSHOT_ANALYSIS_MODES.includes(manifest.modelMetadata.analysisMode)) {
    throw new DomainError(
      `Invalid manifest.modelMetadata.analysisMode: '${String(manifest.modelMetadata.analysisMode)}'`
    );
  }

  const collectedByPath = new Map<string, SnapshotCollectedFile>();
  for (const file of manifest.collectedFiles) {
    assertNonEmptyString(file.path, 'manifest.collectedFiles[].path');
    if (typeof file.blobSha !== 'string' || !GIT_BLOB_SHA_REGEX.test(file.blobSha)) {
      throw new DomainError(
        `manifest.collectedFiles['${file.path}'].blobSha must be a 40-char lowercase hex string`
      );
    }
    assertSha256(file.contentHash, `manifest.collectedFiles['${file.path}'].contentHash`);
    assertNonNegativeInteger(file.byteCount, `manifest.collectedFiles['${file.path}'].byteCount`);
    assertNonNegativeInteger(file.lineCount, `manifest.collectedFiles['${file.path}'].lineCount`);
    if (!SNAPSHOT_FILE_CATEGORIES.includes(file.category)) {
      throw new DomainError(`Invalid file category '${String(file.category)}' for '${file.path}'`);
    }
    if (file.untrusted !== true) {
      throw new DomainError(`Collected file '${file.path}' must be marked untrusted: true`);
    }
    if (collectedByPath.has(file.path)) {
      throw new DomainError(`Duplicate collected file path in manifest: '${file.path}'`);
    }
    collectedByPath.set(file.path, file);
  }

  for (const omission of manifest.omissions) {
    if (!SNAPSHOT_OMISSION_SCOPES.includes(omission.scope)) {
      throw new DomainError(`Invalid omission scope: '${String(omission.scope)}'`);
    }
    if (!SNAPSHOT_OMISSION_REASONS.includes(omission.reason)) {
      throw new DomainError(`Invalid omission reason: '${String(omission.reason)}'`);
    }
  }

  if (manifest.treeTruncated) {
    const hasTreeTruncated = manifest.omissions.some(
      (o) => o.scope === 'tree' && o.reason === 'tree_truncated'
    );
    if (!hasTreeTruncated) {
      throw new DomainError(
        `manifest.omissions must include scope='tree', reason='tree_truncated' when treeTruncated=true`
      );
    }
  }

  if (manifest.omittedSecretPathCount > 0) {
    const hasSecretOmission = manifest.omissions.some((o) => o.reason === 'secret_path_blocked');
    if (!hasSecretOmission) {
      throw new DomainError(
        `manifest.omissions must include reason='secret_path_blocked' when omittedSecretPathCount > 0`
      );
    }
  }

  validateTrackerSummary(manifest.mutableMetadata.issues, 'issues', manifest.omissions);
  validateTrackerSummary(
    manifest.mutableMetadata.pullRequests,
    'pull_requests',
    manifest.omissions
  );

  const expectedPartial =
    manifest.treeTruncated ||
    manifest.omittedSecretPathCount > 0 ||
    manifest.omissions.length > 0 ||
    !manifest.mutableMetadata.issues.available ||
    manifest.mutableMetadata.issues.truncated ||
    !manifest.mutableMetadata.pullRequests.available ||
    manifest.mutableMetadata.pullRequests.truncated;

  const expectedCompleteness: SnapshotCompleteness = expectedPartial ? 'partial' : 'complete';
  if (manifest.completeness !== expectedCompleteness) {
    throw new DomainError(
      `manifest.completeness must be '${expectedCompleteness}' given manifest omissions and tracker state`
    );
  }

  const { capabilityMap } = params;
  for (const entry of capabilityMap.entries) {
    assertNonEmptyString(entry.id, 'capabilityMap.entries[].id');
    assertNonEmptyString(entry.name, `capabilityMap.entries['${entry.id}'].name`);
    assertNonEmptyString(entry.summary, `capabilityMap.entries['${entry.id}'].summary`);
    if (!CAPABILITY_CLASSIFICATIONS.includes(entry.classification)) {
      throw new DomainError(
        `Invalid capability classification '${String(entry.classification)}' for '${entry.id}'`
      );
    }
    if (entry.authorityNotice !== 'untrusted_repository_evidence') {
      throw new DomainError(
        `Capability entry '${entry.id}' must have authorityNotice='untrusted_repository_evidence'`
      );
    }
    if (entry.citations.length === 0) {
      throw new InvalidSnapshotCitationError(
        `Capability entry '${entry.id}' must include at least one citation`
      );
    }
    for (const citation of entry.citations) {
      validateCapabilityCitation(
        citation,
        collectedByPath,
        manifest.mutableMetadata.issues,
        manifest.mutableMetadata.pullRequests,
        `capabilityMap.entries['${entry.id}']`
      );
    }
    if (entry.classification === 'observed_implementation') {
      const hasImplementationFile = entry.citations.some(
        (c) => c.kind === 'file' && IMPLEMENTATION_CATEGORY_SET.has(c.fileCategory)
      );
      if (!hasImplementationFile) {
        throw new UngroundedCapabilityClaimError(
          `Capability entry '${entry.id}' is classified as 'observed_implementation' without any implementation file citation`
        );
      }
    }
    if (entry.classification === 'uncertainty') {
      assertNonEmptyString(
        entry.uncertaintyReason,
        `capabilityMap.entries['${entry.id}'].uncertaintyReason`
      );
    }
  }

  for (const contradiction of capabilityMap.contradictions) {
    assertNonEmptyString(contradiction.summary, 'capabilityMap.contradictions[].summary');
    if (!CONTRADICTION_SEVERITIES.includes(contradiction.severity)) {
      throw new DomainError(`Invalid contradiction severity: '${String(contradiction.severity)}'`);
    }
    validateCapabilityCitation(
      contradiction.claimedCitation,
      collectedByPath,
      manifest.mutableMetadata.issues,
      manifest.mutableMetadata.pullRequests,
      'capabilityMap.contradictions[].claimedCitation'
    );
    if (contradiction.observedCitation) {
      validateCapabilityCitation(
        contradiction.observedCitation,
        collectedByPath,
        manifest.mutableMetadata.issues,
        manifest.mutableMetadata.pullRequests,
        'capabilityMap.contradictions[].observedCitation'
      );
    }
  }

  validateDesignEvidence(params.designEvidence, collectedByPath);

  return Object.freeze({
    id,
    productId,
    repositoryId,
    provider: params.provider,
    repositorySlug,
    branch,
    commitSha,
    sequenceNumber,
    ...(previousSnapshotId !== undefined ? { previousSnapshotId } : {}),
    capturedAt,
    capturedBy,
    manifestDigest,
    manifest,
    capabilityMap,
    designEvidence: params.designEvidence
  });
}

export interface RepositorySnapshotStalenessObservation {
  readonly observedCommitSha?: string;
  readonly observedIssuesSnapshotHash?: string;
  readonly observedPullRequestsSnapshotHash?: string;
  readonly latestSnapshotId?: RepositorySnapshotId | string;
  readonly repositoryRefreshStatus?: RepositoryRefreshStatus;
}

export interface RepositorySnapshotStaleness {
  readonly isStale: boolean;
  readonly reasons: readonly RepositorySnapshotStalenessReason[];
}

export function evaluateRepositorySnapshotStaleness(
  snapshot: RepositoryContextSnapshot,
  observation: RepositorySnapshotStalenessObservation
): RepositorySnapshotStaleness {
  const reasons: RepositorySnapshotStalenessReason[] = [];

  if (
    observation.observedCommitSha !== undefined &&
    observation.observedCommitSha !== snapshot.commitSha
  ) {
    reasons.push('COMMIT_SHA_CHANGED');
  }

  const snapshotIssuesHash = snapshot.manifest.mutableMetadata.issues.snapshotHash;
  if (
    observation.observedIssuesSnapshotHash !== undefined &&
    snapshotIssuesHash !== undefined &&
    observation.observedIssuesSnapshotHash !== snapshotIssuesHash
  ) {
    reasons.push('ISSUES_METADATA_CHANGED');
  }

  const snapshotPrsHash = snapshot.manifest.mutableMetadata.pullRequests.snapshotHash;
  if (
    observation.observedPullRequestsSnapshotHash !== undefined &&
    snapshotPrsHash !== undefined &&
    observation.observedPullRequestsSnapshotHash !== snapshotPrsHash
  ) {
    reasons.push('PULL_REQUESTS_METADATA_CHANGED');
  }

  if (observation.latestSnapshotId !== undefined && observation.latestSnapshotId !== snapshot.id) {
    reasons.push('SUPERSEDED_BY_NEWER_SNAPSHOT');
  }

  if (reasons.length === 0 && observation.repositoryRefreshStatus === 'STALE') {
    reasons.push('REPOSITORY_MARKED_STALE');
  }

  return Object.freeze({
    isStale: reasons.length > 0,
    reasons: Object.freeze(reasons)
  });
}
