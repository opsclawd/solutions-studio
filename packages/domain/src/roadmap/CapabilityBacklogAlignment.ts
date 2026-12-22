import type { ActorId, Instant } from '../requirements/ids.js';
import { InvalidRevisionNumberError } from '../requirements/errors.js';
import type { ActorType } from '../identity/AuthenticatedActor.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type { ProductId, RegisteredRepositoryId, RepositorySnapshotId } from '../product/ids.js';
import { createRegisteredRepositoryId, createRepositorySnapshotId } from '../product/ids.js';
import type { ProductScope } from '../product/Scope.js';
import { createProductScope } from '../product/Scope.js';
import type {
  CapabilityClassification,
  ContradictionSeverity,
  RepositoryContextSnapshot,
  RepositorySnapshotStalenessObservation,
  SnapshotFileCategory
} from '../product/RepositoryContextSnapshot.js';
import {
  CAPABILITY_CLASSIFICATIONS,
  CONTRADICTION_SEVERITIES,
  evaluateRepositorySnapshotStaleness,
  IMPLEMENTATION_FILE_CATEGORIES,
  SNAPSHOT_FILE_CATEGORIES,
  SNAPSHOT_STALENESS_REASONS
} from '../product/RepositoryContextSnapshot.js';
import type { RepositoryRefreshStatus } from '../product/RegisteredRepository.js';
import type { BackgroundJobId } from '../jobs/ids.js';
import type {
  CapabilityAlignmentRunId,
  FeatureAlignmentId,
  FeatureAlignmentRevisionId,
  FeatureId,
  FeatureRevisionId,
  TrackerOverlapLinkId
} from './ids.js';
import {
  createCapabilityAlignmentRunId,
  createFeatureAlignmentId,
  createFeatureAlignmentRevisionId,
  createFeatureId,
  createFeatureRevisionId,
  createTrackerOverlapLinkId
} from './ids.js';
import { assertNonLegacyProductScope } from './FeatureInventory.js';
import {
  FabricatedAbsenceClassificationError,
  InvalidFeatureAlignmentError,
  InvalidTrackerOverlapError,
  UngroundedAlignmentClassificationError
} from './errors.js';

const SHA256_LOWERCASE_REGEX = /^[0-9a-f]{64}$/;
const COMMIT_SHA_REGEX = /^[a-f0-9]{40}$/;

export const NO_REPOSITORY_KEY = '__NO_REPOSITORY__';

export const FEATURE_ALIGNMENT_CLASSIFICATIONS = [
  'implemented',
  'partial',
  'planned',
  'new',
  'unknown'
] as const;
export type FeatureAlignmentClassification = (typeof FEATURE_ALIGNMENT_CLASSIFICATIONS)[number];

export const ALIGNMENT_AUTHORITIES = ['ai-advisory', 'founder-approved'] as const;
export type AlignmentAuthority = (typeof ALIGNMENT_AUTHORITIES)[number];

export const ALIGNMENT_REVISION_ORIGINS = ['ai-aligned', 'founder-overridden'] as const;
export type AlignmentRevisionOrigin = (typeof ALIGNMENT_REVISION_ORIGINS)[number];

export const ALIGNMENT_RUN_STATUSES = [
  'queued',
  'running',
  'succeeded',
  'failed',
  'cancelled'
] as const;
export type AlignmentRunStatus = (typeof ALIGNMENT_RUN_STATUSES)[number];

export const ALIGNMENT_CONFIDENCE_LEVELS = ['high', 'medium', 'low'] as const;
export type AlignmentConfidenceLevel = (typeof ALIGNMENT_CONFIDENCE_LEVELS)[number];

export const ALIGNMENT_SNAPSHOT_AVAILABILITIES = [
  'complete',
  'partial',
  'inaccessible',
  'no-repository',
  'no-snapshot'
] as const;
export type AlignmentSnapshotAvailability = (typeof ALIGNMENT_SNAPSHOT_AVAILABILITIES)[number];

export const ALIGNMENT_DISAGREEMENT_KINDS = [
  'doc-vs-code',
  'closed-issue-vs-code',
  'capability-contradiction'
] as const;
export type AlignmentDisagreementKind = (typeof ALIGNMENT_DISAGREEMENT_KINDS)[number];

export const TRACKER_OVERLAP_KINDS = [
  'possible-duplicate',
  'partial-overlap',
  'conflicting-work',
  'related-pr',
  'closed-issue-unverified'
] as const;
export type TrackerOverlapKind = (typeof TRACKER_OVERLAP_KINDS)[number];

export const TRACKER_OVERLAP_STATUSES = [
  'open',
  'confirmed-overlap',
  'kept-separate',
  'conflict-acknowledged',
  'dismissed'
] as const;
export type TrackerOverlapStatus = (typeof TRACKER_OVERLAP_STATUSES)[number];

export const TRACKER_OVERLAP_DETECTION_SOURCES = ['deterministic', 'ai', 'hybrid'] as const;
export type TrackerOverlapDetectionSource = (typeof TRACKER_OVERLAP_DETECTION_SOURCES)[number];

export const ALIGNMENT_STALENESS_REASONS = [
  ...SNAPSHOT_STALENESS_REASONS,
  'FEATURE_REVISION_CHANGED',
  'REPOSITORY_REFRESH_FAILED',
  'REPOSITORY_ARCHIVED',
  'REPOSITORY_REMOVED',
  'NEW_SNAPSHOT_AVAILABLE',
  'SNAPSHOT_MISSING'
] as const;
export type AlignmentStalenessReason = (typeof ALIGNMENT_STALENESS_REASONS)[number];

export const MAX_ALIGNMENT_RATIONALE_LENGTH = 2000;
export const MAX_ALIGNMENT_GAP_LENGTH = 500;
export const MAX_ALIGNMENT_DELTA_LENGTH = 1000;
export const MAX_ALIGNMENT_UNCERTAINTY_LENGTH = 500;
export const MAX_ALIGNMENT_CHANGE_SUMMARY_LENGTH = 500;
export const MAX_TRACKER_OVERLAP_RATIONALE_LENGTH = 1000;

const IMPLEMENTATION_CATEGORY_SET = new Set<SnapshotFileCategory>(IMPLEMENTATION_FILE_CATEGORIES);
const FILE_CATEGORY_SET = new Set<SnapshotFileCategory>(SNAPSHOT_FILE_CATEGORIES);

export interface FileAlignmentCitation {
  readonly kind: 'file';
  readonly path: string;
  readonly contentHash: string;
  readonly locator: string;
  readonly startLine?: number;
  readonly endLine?: number;
  readonly fileCategory: SnapshotFileCategory;
}

export interface CapabilityEntryAlignmentCitation {
  readonly kind: 'capability-entry';
  readonly entryId: string;
  readonly name: string;
  readonly capabilityClassification: CapabilityClassification;
  readonly locator?: string;
}

export interface TrackerAlignmentCitation {
  readonly kind: 'issue' | 'pull_request';
  readonly number: number;
  readonly title: string;
  readonly state: string;
  readonly htmlUrl: string;
  readonly trackerSnapshotHash: string;
}

export type AlignmentEvidenceCitation =
  FileAlignmentCitation | CapabilityEntryAlignmentCitation | TrackerAlignmentCitation;

export interface AlignmentDisagreement {
  readonly kind: AlignmentDisagreementKind;
  readonly summary: string;
  readonly claimedCitation?: AlignmentEvidenceCitation;
  readonly observedCitation?: AlignmentEvidenceCitation;
  readonly severity: ContradictionSeverity;
}

export interface FeatureAlignmentRevision {
  readonly id: FeatureAlignmentRevisionId;
  readonly alignmentId: FeatureAlignmentId;
  readonly featureId: FeatureId;
  readonly productId: ProductId;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: FeatureAlignmentRevisionId;
  readonly revisionOrigin: AlignmentRevisionOrigin;
  readonly authority: AlignmentAuthority;
  readonly classification: FeatureAlignmentClassification;
  readonly confidence: AlignmentConfidenceLevel;
  readonly rationale: string;
  readonly gaps: readonly string[];
  readonly suggestedDelta?: string;
  readonly uncertaintyReasons: readonly string[];
  readonly citations: readonly AlignmentEvidenceCitation[];
  readonly disagreements: readonly AlignmentDisagreement[];
  readonly alignedFeatureRevisionId: FeatureRevisionId;
  readonly alignedFeatureContentDigest: string;
  readonly repositoryId?: RegisteredRepositoryId;
  readonly repositorySnapshotId?: RepositorySnapshotId;
  readonly pinnedCommitSha?: string;
  readonly pinnedIssuesSnapshotHash?: string;
  readonly pinnedPullRequestsSnapshotHash?: string;
  readonly snapshotAvailability: AlignmentSnapshotAvailability;
  readonly alignmentRunId?: CapabilityAlignmentRunId;
  readonly contentDigest: string;
  readonly createdBy: ActorId;
  readonly createdByActorType: ActorType;
  readonly createdAt: Instant;
  readonly changeSummary?: string;
}

export interface FeatureAlignmentRecord {
  readonly id: FeatureAlignmentId;
  readonly scope: ProductScope;
  readonly featureId: FeatureId;
  readonly repositoryKey: string;
  readonly repositoryId?: RegisteredRepositoryId;
  readonly activeRevisionId: FeatureAlignmentRevisionId;
  readonly pendingRevisionId?: FeatureAlignmentRevisionId;
  readonly latestRevisionNumber: number;
  readonly authority: AlignmentAuthority;
  readonly approvedBy?: ActorId;
  readonly approvedByName?: string;
  readonly approvedAt?: Instant;
  readonly approvedRevisionId?: FeatureAlignmentRevisionId;
  readonly version: number;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedBy: ActorId;
  readonly updatedAt: Instant;
}

export interface AlignmentRunSummary {
  readonly alignedCount: number;
  readonly pendingProposalCount: number;
  readonly unchangedCount: number;
  readonly overlapCount: number;
  readonly disagreementCount: number;
  readonly unknownCount: number;
}

export interface AlignmentModelMetadata {
  readonly analysisMode: 'generation' | 'deterministic_fallback' | 'structural_only';
  readonly provider?: string;
  readonly model?: string;
}

export interface CapabilityAlignmentRun {
  readonly id: CapabilityAlignmentRunId;
  readonly productId: ProductId;
  readonly backgroundJobId: BackgroundJobId;
  readonly requestedRepositoryId?: RegisteredRepositoryId;
  readonly requestedRepositorySnapshotId?: RepositorySnapshotId;
  readonly requestedFeatureIds?: readonly FeatureId[];
  readonly forceRealign: boolean;
  readonly resolvedRepositoryId?: RegisteredRepositoryId;
  readonly resolvedRepositorySnapshotId?: RepositorySnapshotId;
  readonly snapshotAvailability: AlignmentSnapshotAvailability;
  readonly inputDigest: string;
  readonly status: AlignmentRunStatus;
  readonly summary: AlignmentRunSummary;
  readonly modelMetadata: AlignmentModelMetadata;
  readonly uncertaintyDisclosures: readonly string[];
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
  readonly completedAt?: Instant;
  readonly errorMessage?: string;
}

export interface FeatureTrackerOverlapLink {
  readonly id: TrackerOverlapLinkId;
  readonly scope: ProductScope;
  readonly featureId: FeatureId;
  readonly repositoryId: RegisteredRepositoryId;
  readonly alignmentId: FeatureAlignmentId;
  readonly alignmentRunId?: CapabilityAlignmentRunId;
  readonly trackerKind: 'issue' | 'pull_request';
  readonly trackerNumber: number;
  readonly trackerTitle: string;
  readonly trackerState: string;
  readonly trackerUrl: string;
  readonly trackerSnapshotHash?: string;
  readonly relationshipKind: TrackerOverlapKind;
  readonly detectionSource: TrackerOverlapDetectionSource;
  readonly similarityScore: number;
  readonly ambiguous: boolean;
  readonly rationale: string;
  readonly status: TrackerOverlapStatus;
  readonly resolvedBy?: ActorId;
  readonly resolvedAt?: Instant;
  readonly resolutionRationale?: string;
  readonly version: number;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
}

export interface FeatureAlignmentStaleness {
  readonly isStale: boolean;
  readonly reasons: readonly AlignmentStalenessReason[];
}

export function resolveAlignmentRepositoryKey(
  repositoryId?: RegisteredRepositoryId | string
): string {
  if (repositoryId === undefined || repositoryId.trim().length === 0) {
    return NO_REPOSITORY_KEY;
  }
  return createRegisteredRepositoryId(repositoryId);
}

function normalizeBoundedString(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new InvalidFeatureAlignmentError(`${field} must be a non-empty string`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new InvalidFeatureAlignmentError(
      `${field} exceeds maximum length of ${maxLength} characters`
    );
  }
  return trimmed;
}

function normalizeOptionalBoundedString(
  value: unknown,
  field: string,
  maxLength: number
): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new InvalidFeatureAlignmentError(`${field} must be a string`);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  if (trimmed.length > maxLength) {
    throw new InvalidFeatureAlignmentError(
      `${field} exceeds maximum length of ${maxLength} characters`
    );
  }
  return trimmed;
}

function normalizeStringList(
  values: readonly string[] | undefined,
  field: string,
  maxLength: number
): readonly string[] {
  if (!values || values.length === 0) {
    return Object.freeze([]);
  }
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const item of values) {
    const trimmed = normalizeBoundedString(item, field, maxLength);
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      normalized.push(trimmed);
    }
  }
  return Object.freeze(normalized);
}

function assertSha256(value: unknown, field: string): string {
  if (typeof value !== 'string' || !SHA256_LOWERCASE_REGEX.test(value.trim())) {
    throw new InvalidFeatureAlignmentError(`${field} must be a 64-character lowercase SHA-256 hex`);
  }
  return value.trim();
}

function validateAlignmentCitation(
  citation: AlignmentEvidenceCitation,
  index: number
): AlignmentEvidenceCitation {
  if (citation.kind === 'file') {
    if (!FILE_CATEGORY_SET.has(citation.fileCategory)) {
      throw new InvalidFeatureAlignmentError(
        `citations[${index}].fileCategory '${String(citation.fileCategory)}' is invalid`
      );
    }
    const path = normalizeBoundedString(citation.path, `citations[${index}].path`, 500);
    const contentHash = assertSha256(citation.contentHash, `citations[${index}].contentHash`);
    const locator = normalizeBoundedString(citation.locator, `citations[${index}].locator`, 300);
    return Object.freeze({
      kind: 'file',
      path,
      contentHash,
      locator,
      ...(citation.startLine !== undefined ? { startLine: citation.startLine } : {}),
      ...(citation.endLine !== undefined ? { endLine: citation.endLine } : {}),
      fileCategory: citation.fileCategory
    });
  }

  if (citation.kind === 'capability-entry') {
    if (!CAPABILITY_CLASSIFICATIONS.includes(citation.capabilityClassification)) {
      throw new InvalidFeatureAlignmentError(
        `citations[${index}].capabilityClassification '${String(citation.capabilityClassification)}' is invalid`
      );
    }
    return Object.freeze({
      kind: 'capability-entry',
      entryId: normalizeBoundedString(citation.entryId, `citations[${index}].entryId`, 200),
      name: normalizeBoundedString(citation.name, `citations[${index}].name`, 300),
      capabilityClassification: citation.capabilityClassification,
      ...(citation.locator !== undefined
        ? { locator: normalizeBoundedString(citation.locator, `citations[${index}].locator`, 300) }
        : {})
    });
  }

  if (citation.kind === 'issue' || citation.kind === 'pull_request') {
    if (!Number.isInteger(citation.number) || citation.number < 1) {
      throw new InvalidFeatureAlignmentError(`citations[${index}].number must be >= 1`);
    }
    return Object.freeze({
      kind: citation.kind,
      number: citation.number,
      title: normalizeBoundedString(citation.title, `citations[${index}].title`, 500),
      state: normalizeBoundedString(citation.state, `citations[${index}].state`, 50),
      htmlUrl: normalizeBoundedString(citation.htmlUrl, `citations[${index}].htmlUrl`, 1000),
      trackerSnapshotHash: assertSha256(
        citation.trackerSnapshotHash,
        `citations[${index}].trackerSnapshotHash`
      )
    });
  }

  throw new InvalidFeatureAlignmentError(`citations[${index}] has unsupported kind`);
}

function validateAlignmentDisagreement(
  disagreement: AlignmentDisagreement,
  index: number
): AlignmentDisagreement {
  if (!ALIGNMENT_DISAGREEMENT_KINDS.includes(disagreement.kind)) {
    throw new InvalidFeatureAlignmentError(
      `disagreements[${index}].kind '${String(disagreement.kind)}' is invalid`
    );
  }
  if (!CONTRADICTION_SEVERITIES.includes(disagreement.severity)) {
    throw new InvalidFeatureAlignmentError(
      `disagreements[${index}].severity '${String(disagreement.severity)}' is invalid`
    );
  }
  return Object.freeze({
    kind: disagreement.kind,
    summary: normalizeBoundedString(disagreement.summary, `disagreements[${index}].summary`, 1000),
    ...(disagreement.claimedCitation
      ? { claimedCitation: validateAlignmentCitation(disagreement.claimedCitation, index) }
      : {}),
    ...(disagreement.observedCitation
      ? { observedCitation: validateAlignmentCitation(disagreement.observedCitation, index) }
      : {}),
    severity: disagreement.severity
  });
}

export function hasObservedImplementationEvidence(
  citations: readonly AlignmentEvidenceCitation[]
): boolean {
  return citations.some(
    (c) => c.kind === 'file' && IMPLEMENTATION_CATEGORY_SET.has(c.fileCategory)
  );
}

export function hasGroundedPlannedEvidence(
  citations: readonly AlignmentEvidenceCitation[]
): boolean {
  return citations.some(
    (c) =>
      ((c.kind === 'issue' || c.kind === 'pull_request') && c.state.toLowerCase() !== 'closed') ||
      (c.kind === 'capability-entry' && c.capabilityClassification === 'planned_work')
  );
}

export function assertHumanActorForAlignmentApproval(
  actorType: ActorType,
  operation: string
): void {
  if (actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(operation);
  }
}

export function buildFeatureAlignmentRevisionDigestInput(params: {
  readonly classification: FeatureAlignmentClassification;
  readonly confidence: AlignmentConfidenceLevel;
  readonly rationale: string;
  readonly gaps: readonly string[];
  readonly suggestedDelta?: string;
  readonly uncertaintyReasons: readonly string[];
  readonly citations: readonly AlignmentEvidenceCitation[];
  readonly disagreements: readonly AlignmentDisagreement[];
  readonly alignedFeatureRevisionId: FeatureRevisionId;
  readonly alignedFeatureContentDigest: string;
  readonly repositoryId?: RegisteredRepositoryId;
  readonly repositorySnapshotId?: RepositorySnapshotId;
  readonly pinnedCommitSha?: string;
  readonly pinnedIssuesSnapshotHash?: string;
  readonly pinnedPullRequestsSnapshotHash?: string;
  readonly snapshotAvailability: AlignmentSnapshotAvailability;
}): string {
  return JSON.stringify({
    classification: params.classification,
    confidence: params.confidence,
    rationale: params.rationale,
    gaps: params.gaps,
    suggestedDelta: params.suggestedDelta ?? null,
    uncertaintyReasons: params.uncertaintyReasons,
    citations: params.citations,
    disagreements: params.disagreements,
    alignedFeatureRevisionId: params.alignedFeatureRevisionId,
    alignedFeatureContentDigest: params.alignedFeatureContentDigest,
    repositoryId: params.repositoryId ?? null,
    repositorySnapshotId: params.repositorySnapshotId ?? null,
    pinnedCommitSha: params.pinnedCommitSha ?? null,
    pinnedIssuesSnapshotHash: params.pinnedIssuesSnapshotHash ?? null,
    pinnedPullRequestsSnapshotHash: params.pinnedPullRequestsSnapshotHash ?? null,
    snapshotAvailability: params.snapshotAvailability
  });
}

export interface CreateFeatureAlignmentRevisionParams {
  readonly id: FeatureAlignmentRevisionId | string;
  readonly alignmentId: FeatureAlignmentId | string;
  readonly featureId: FeatureId | string;
  readonly productId: ProductId | string;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: FeatureAlignmentRevisionId | string;
  readonly revisionOrigin: AlignmentRevisionOrigin;
  readonly authority: AlignmentAuthority;
  readonly classification: FeatureAlignmentClassification;
  readonly confidence: AlignmentConfidenceLevel;
  readonly rationale: string;
  readonly gaps?: readonly string[];
  readonly suggestedDelta?: string;
  readonly uncertaintyReasons?: readonly string[];
  readonly citations?: readonly AlignmentEvidenceCitation[];
  readonly disagreements?: readonly AlignmentDisagreement[];
  readonly alignedFeatureRevisionId: FeatureRevisionId | string;
  readonly alignedFeatureContentDigest: string;
  readonly repositoryId?: RegisteredRepositoryId | string;
  readonly repositorySnapshotId?: RepositorySnapshotId | string;
  readonly pinnedCommitSha?: string;
  readonly pinnedIssuesSnapshotHash?: string;
  readonly pinnedPullRequestsSnapshotHash?: string;
  readonly snapshotAvailability: AlignmentSnapshotAvailability;
  readonly alignmentRunId?: CapabilityAlignmentRunId | string;
  readonly contentDigest: string;
  readonly createdBy: ActorId;
  readonly createdByActorType: ActorType;
  readonly createdAt: Instant;
  readonly changeSummary?: string;
}

export function createFeatureAlignmentRevision(
  params: CreateFeatureAlignmentRevisionParams
): FeatureAlignmentRevision {
  if (!Number.isInteger(params.revisionNumber) || params.revisionNumber < 1) {
    throw new InvalidRevisionNumberError(params.revisionNumber);
  }
  if (!ALIGNMENT_REVISION_ORIGINS.includes(params.revisionOrigin)) {
    throw new InvalidFeatureAlignmentError(
      `Invalid revisionOrigin '${String(params.revisionOrigin)}'`
    );
  }
  if (!ALIGNMENT_AUTHORITIES.includes(params.authority)) {
    throw new InvalidFeatureAlignmentError(`Invalid authority '${String(params.authority)}'`);
  }
  if (!FEATURE_ALIGNMENT_CLASSIFICATIONS.includes(params.classification)) {
    throw new InvalidFeatureAlignmentError(
      `Invalid classification '${String(params.classification)}'`
    );
  }
  if (!ALIGNMENT_CONFIDENCE_LEVELS.includes(params.confidence)) {
    throw new InvalidFeatureAlignmentError(`Invalid confidence '${String(params.confidence)}'`);
  }
  if (!ALIGNMENT_SNAPSHOT_AVAILABILITIES.includes(params.snapshotAvailability)) {
    throw new InvalidFeatureAlignmentError(
      `Invalid snapshotAvailability '${String(params.snapshotAvailability)}'`
    );
  }
  if (params.authority === 'founder-approved') {
    assertHumanActorForAlignmentApproval(
      params.createdByActorType,
      'create founder-approved alignment revision'
    );
  }

  const id = createFeatureAlignmentRevisionId(params.id);
  const alignmentId = createFeatureAlignmentId(params.alignmentId);
  const featureId = createFeatureId(params.featureId);
  const scope = createProductScope(params.productId);
  assertNonLegacyProductScope(scope, 'FeatureAlignmentRevision');

  const rationale = normalizeBoundedString(
    params.rationale,
    'rationale',
    MAX_ALIGNMENT_RATIONALE_LENGTH
  );
  const gaps = normalizeStringList(params.gaps, 'gaps', MAX_ALIGNMENT_GAP_LENGTH);
  const suggestedDelta = normalizeOptionalBoundedString(
    params.suggestedDelta,
    'suggestedDelta',
    MAX_ALIGNMENT_DELTA_LENGTH
  );
  const uncertaintyReasons = normalizeStringList(
    params.uncertaintyReasons,
    'uncertaintyReasons',
    MAX_ALIGNMENT_UNCERTAINTY_LENGTH
  );
  const citations = Object.freeze(
    (params.citations ?? []).map((citation, index) => validateAlignmentCitation(citation, index))
  );
  const disagreements = Object.freeze(
    (params.disagreements ?? []).map((d, index) => validateAlignmentDisagreement(d, index))
  );

  // Strict anti-fabrication and conditional invariants for AI-advisory proposals
  if (params.authority === 'ai-advisory') {
    if (params.classification === 'implemented' || params.classification === 'partial') {
      if (!hasObservedImplementationEvidence(citations)) {
        throw new UngroundedAlignmentClassificationError(
          `AI alignment classification '${params.classification}' requires at least one observed implementation file citation (documentation or issue closure alone cannot prove implementation)`
        );
      }
    }
    if (params.classification === 'partial') {
      if (gaps.length === 0 || !suggestedDelta) {
        throw new InvalidFeatureAlignmentError(
          `AI alignment classification 'partial' requires non-empty gaps and suggestedDelta`
        );
      }
    }
    if (params.classification === 'new') {
      if (params.snapshotAvailability !== 'complete') {
        throw new FabricatedAbsenceClassificationError(
          `AI alignment classification 'new' is forbidden when snapshotAvailability is '${params.snapshotAvailability}' (code or tracker omissions prevent claiming absence)`
        );
      }
      if (!suggestedDelta) {
        throw new InvalidFeatureAlignmentError(
          `AI alignment classification 'new' requires a non-empty suggestedDelta`
        );
      }
    }
    if (params.classification === 'planned' && !hasGroundedPlannedEvidence(citations)) {
      throw new UngroundedAlignmentClassificationError(
        `AI alignment classification 'planned' requires at least one open/in-progress tracker citation or planned_work capability citation`
      );
    }
  }

  if (params.classification === 'unknown' && uncertaintyReasons.length === 0) {
    throw new InvalidFeatureAlignmentError(
      `Alignment classification 'unknown' requires non-empty uncertaintyReasons`
    );
  }

  const alignedFeatureRevisionId = createFeatureRevisionId(params.alignedFeatureRevisionId);
  const alignedFeatureContentDigest = assertSha256(
    params.alignedFeatureContentDigest,
    'alignedFeatureContentDigest'
  );
  const repositoryId =
    params.repositoryId !== undefined
      ? createRegisteredRepositoryId(params.repositoryId)
      : undefined;
  const repositorySnapshotId =
    params.repositorySnapshotId !== undefined
      ? createRepositorySnapshotId(params.repositorySnapshotId)
      : undefined;
  const pinnedCommitSha =
    params.pinnedCommitSha !== undefined
      ? (() => {
          const trimmed = params.pinnedCommitSha.trim();
          if (!COMMIT_SHA_REGEX.test(trimmed)) {
            throw new InvalidFeatureAlignmentError(
              'pinnedCommitSha must be a 40-character lowercase hex string'
            );
          }
          return trimmed;
        })()
      : undefined;
  const pinnedIssuesSnapshotHash =
    params.pinnedIssuesSnapshotHash !== undefined
      ? assertSha256(params.pinnedIssuesSnapshotHash, 'pinnedIssuesSnapshotHash')
      : undefined;
  const pinnedPullRequestsSnapshotHash =
    params.pinnedPullRequestsSnapshotHash !== undefined
      ? assertSha256(params.pinnedPullRequestsSnapshotHash, 'pinnedPullRequestsSnapshotHash')
      : undefined;
  const alignmentRunId =
    params.alignmentRunId !== undefined
      ? createCapabilityAlignmentRunId(params.alignmentRunId)
      : undefined;
  const contentDigest = assertSha256(params.contentDigest, 'contentDigest');
  const changeSummary = normalizeOptionalBoundedString(
    params.changeSummary,
    'changeSummary',
    MAX_ALIGNMENT_CHANGE_SUMMARY_LENGTH
  );

  return Object.freeze({
    id,
    alignmentId,
    featureId,
    productId: scope.productId,
    revisionNumber: params.revisionNumber,
    ...(params.supersedesRevisionId !== undefined
      ? { supersedesRevisionId: createFeatureAlignmentRevisionId(params.supersedesRevisionId) }
      : {}),
    revisionOrigin: params.revisionOrigin,
    authority: params.authority,
    classification: params.classification,
    confidence: params.confidence,
    rationale,
    gaps,
    ...(suggestedDelta !== undefined ? { suggestedDelta } : {}),
    uncertaintyReasons,
    citations,
    disagreements,
    alignedFeatureRevisionId,
    alignedFeatureContentDigest,
    ...(repositoryId !== undefined ? { repositoryId } : {}),
    ...(repositorySnapshotId !== undefined ? { repositorySnapshotId } : {}),
    ...(pinnedCommitSha !== undefined ? { pinnedCommitSha } : {}),
    ...(pinnedIssuesSnapshotHash !== undefined ? { pinnedIssuesSnapshotHash } : {}),
    ...(pinnedPullRequestsSnapshotHash !== undefined ? { pinnedPullRequestsSnapshotHash } : {}),
    snapshotAvailability: params.snapshotAvailability,
    ...(alignmentRunId !== undefined ? { alignmentRunId } : {}),
    contentDigest,
    createdBy: params.createdBy,
    createdByActorType: params.createdByActorType,
    createdAt: params.createdAt,
    ...(changeSummary !== undefined ? { changeSummary } : {})
  });
}

export function createFeatureAlignmentRecord(params: {
  readonly id: FeatureAlignmentId | string;
  readonly scope: ProductScope;
  readonly featureId: FeatureId | string;
  readonly repositoryId?: RegisteredRepositoryId | string;
  readonly initialRevision: FeatureAlignmentRevision;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
}): FeatureAlignmentRecord {
  assertNonLegacyProductScope(params.scope, 'FeatureAlignmentRecord');
  const id = createFeatureAlignmentId(params.id);
  const featureId = createFeatureId(params.featureId);
  const repositoryId =
    params.repositoryId !== undefined
      ? createRegisteredRepositoryId(params.repositoryId)
      : undefined;
  const repositoryKey = resolveAlignmentRepositoryKey(repositoryId);

  if (params.initialRevision.alignmentId !== id) {
    throw new InvalidFeatureAlignmentError(
      `Initial revision '${params.initialRevision.id}' does not belong to alignment '${id}'`
    );
  }
  if (params.initialRevision.featureId !== featureId) {
    throw new InvalidFeatureAlignmentError(
      `Initial revision '${params.initialRevision.id}' does not belong to feature '${featureId}'`
    );
  }
  if (params.initialRevision.productId !== params.scope.productId) {
    throw new InvalidFeatureAlignmentError(
      `Initial revision '${params.initialRevision.id}' does not belong to product '${params.scope.productId}'`
    );
  }

  return Object.freeze({
    id,
    scope: params.scope,
    featureId,
    repositoryKey,
    ...(repositoryId !== undefined ? { repositoryId } : {}),
    activeRevisionId: params.initialRevision.id,
    latestRevisionNumber: params.initialRevision.revisionNumber,
    authority: params.initialRevision.authority,
    version: 1,
    createdBy: params.createdBy,
    createdAt: params.createdAt,
    updatedBy: params.createdBy,
    updatedAt: params.createdAt
  });
}

export function applyAiRealignmentRevision(
  record: FeatureAlignmentRecord,
  nextRevision: FeatureAlignmentRevision,
  params: { readonly actorId: ActorId; readonly now: Instant }
): FeatureAlignmentRecord {
  if (nextRevision.alignmentId !== record.id || nextRevision.productId !== record.scope.productId) {
    throw new InvalidFeatureAlignmentError(
      `Revision '${nextRevision.id}' does not belong to alignment '${record.id}'`
    );
  }
  if (nextRevision.revisionNumber <= record.latestRevisionNumber) {
    throw new InvalidRevisionNumberError(nextRevision.revisionNumber);
  }

  const preserveFounderActive = record.authority === 'founder-approved';
  return Object.freeze({
    ...record,
    ...(preserveFounderActive
      ? { pendingRevisionId: nextRevision.id }
      : { activeRevisionId: nextRevision.id, pendingRevisionId: undefined }),
    latestRevisionNumber: nextRevision.revisionNumber,
    version: record.version + 1,
    updatedBy: params.actorId,
    updatedAt: params.now
  });
}

export function applyFounderAlignmentReview(
  record: FeatureAlignmentRecord,
  params: {
    readonly action: 'approve' | 'override';
    readonly overrideRevision?: FeatureAlignmentRevision;
    readonly actorId: ActorId;
    readonly actorName?: string;
    readonly actorType: ActorType;
    readonly now: Instant;
  }
): FeatureAlignmentRecord {
  assertHumanActorForAlignmentApproval(params.actorType, `${params.action} feature alignment`);

  if (params.action === 'override') {
    if (!params.overrideRevision) {
      throw new InvalidFeatureAlignmentError(
        'overrideRevision is required when action is override'
      );
    }
    if (
      params.overrideRevision.alignmentId !== record.id ||
      params.overrideRevision.productId !== record.scope.productId
    ) {
      throw new InvalidFeatureAlignmentError(
        `Override revision '${params.overrideRevision.id}' does not belong to alignment '${record.id}'`
      );
    }
    if (params.overrideRevision.revisionNumber <= record.latestRevisionNumber) {
      throw new InvalidRevisionNumberError(params.overrideRevision.revisionNumber);
    }
    return Object.freeze({
      ...record,
      activeRevisionId: params.overrideRevision.id,
      pendingRevisionId: undefined,
      latestRevisionNumber: params.overrideRevision.revisionNumber,
      authority: 'founder-approved',
      approvedBy: params.actorId,
      ...(params.actorName ? { approvedByName: params.actorName.trim() } : {}),
      approvedAt: params.now,
      approvedRevisionId: params.overrideRevision.id,
      version: record.version + 1,
      updatedBy: params.actorId,
      updatedAt: params.now
    });
  }

  return Object.freeze({
    ...record,
    authority: 'founder-approved',
    approvedBy: params.actorId,
    ...(params.actorName ? { approvedByName: params.actorName.trim() } : {}),
    approvedAt: params.now,
    approvedRevisionId: record.activeRevisionId,
    version: record.version + 1,
    updatedBy: params.actorId,
    updatedAt: params.now
  });
}

export function applyPendingAlignmentRevision(
  record: FeatureAlignmentRecord,
  pendingRevision: FeatureAlignmentRevision,
  params: {
    readonly actorId: ActorId;
    readonly actorName?: string;
    readonly actorType: ActorType;
    readonly now: Instant;
  }
): FeatureAlignmentRecord {
  assertHumanActorForAlignmentApproval(params.actorType, 'apply pending alignment revision');
  if (!record.pendingRevisionId || record.pendingRevisionId !== pendingRevision.id) {
    throw new InvalidFeatureAlignmentError(
      `Alignment '${record.id}' does not have matching pending revision '${pendingRevision.id}'`
    );
  }
  return Object.freeze({
    ...record,
    activeRevisionId: pendingRevision.id,
    pendingRevisionId: undefined,
    authority: 'founder-approved',
    approvedBy: params.actorId,
    ...(params.actorName ? { approvedByName: params.actorName.trim() } : {}),
    approvedAt: params.now,
    approvedRevisionId: pendingRevision.id,
    version: record.version + 1,
    updatedBy: params.actorId,
    updatedAt: params.now
  });
}

export function dismissPendingAlignmentRevision(
  record: FeatureAlignmentRecord,
  params: {
    readonly actorId: ActorId;
    readonly actorType: ActorType;
    readonly now: Instant;
  }
): FeatureAlignmentRecord {
  assertHumanActorForAlignmentApproval(params.actorType, 'dismiss pending alignment revision');
  if (!record.pendingRevisionId) {
    throw new InvalidFeatureAlignmentError(
      `Alignment '${record.id}' has no pending revision to dismiss`
    );
  }
  return Object.freeze({
    ...record,
    pendingRevisionId: undefined,
    version: record.version + 1,
    updatedBy: params.actorId,
    updatedAt: params.now
  });
}

export function createFeatureTrackerOverlapLink(params: {
  readonly id: TrackerOverlapLinkId | string;
  readonly scope: ProductScope;
  readonly featureId: FeatureId | string;
  readonly repositoryId: RegisteredRepositoryId | string;
  readonly alignmentId: FeatureAlignmentId | string;
  readonly alignmentRunId?: CapabilityAlignmentRunId | string;
  readonly trackerKind: 'issue' | 'pull_request';
  readonly trackerNumber: number;
  readonly trackerTitle: string;
  readonly trackerState: string;
  readonly trackerUrl: string;
  readonly trackerSnapshotHash?: string;
  readonly relationshipKind: TrackerOverlapKind;
  readonly detectionSource: TrackerOverlapDetectionSource;
  readonly similarityScore: number;
  readonly ambiguous: boolean;
  readonly rationale: string;
  readonly now: Instant;
}): FeatureTrackerOverlapLink {
  assertNonLegacyProductScope(params.scope, 'FeatureTrackerOverlapLink');
  if (!TRACKER_OVERLAP_KINDS.includes(params.relationshipKind)) {
    throw new InvalidTrackerOverlapError(
      `Invalid relationshipKind '${String(params.relationshipKind)}'`
    );
  }
  if (!TRACKER_OVERLAP_DETECTION_SOURCES.includes(params.detectionSource)) {
    throw new InvalidTrackerOverlapError(
      `Invalid detectionSource '${String(params.detectionSource)}'`
    );
  }
  if (params.trackerKind !== 'issue' && params.trackerKind !== 'pull_request') {
    throw new InvalidTrackerOverlapError(`Invalid trackerKind '${String(params.trackerKind)}'`);
  }
  if (!Number.isInteger(params.trackerNumber) || params.trackerNumber < 1) {
    throw new InvalidTrackerOverlapError('trackerNumber must be an integer >= 1');
  }
  if (
    typeof params.similarityScore !== 'number' ||
    Number.isNaN(params.similarityScore) ||
    params.similarityScore < 0 ||
    params.similarityScore > 1
  ) {
    throw new InvalidTrackerOverlapError('similarityScore must be between 0 and 1');
  }

  return Object.freeze({
    id: createTrackerOverlapLinkId(params.id),
    scope: params.scope,
    featureId: createFeatureId(params.featureId),
    repositoryId: createRegisteredRepositoryId(params.repositoryId),
    alignmentId: createFeatureAlignmentId(params.alignmentId),
    ...(params.alignmentRunId !== undefined
      ? { alignmentRunId: createCapabilityAlignmentRunId(params.alignmentRunId) }
      : {}),
    trackerKind: params.trackerKind,
    trackerNumber: params.trackerNumber,
    trackerTitle: normalizeBoundedString(params.trackerTitle, 'trackerTitle', 500),
    trackerState: normalizeBoundedString(params.trackerState, 'trackerState', 50),
    trackerUrl: normalizeBoundedString(params.trackerUrl, 'trackerUrl', 1000),
    ...(params.trackerSnapshotHash !== undefined
      ? { trackerSnapshotHash: assertSha256(params.trackerSnapshotHash, 'trackerSnapshotHash') }
      : {}),
    relationshipKind: params.relationshipKind,
    detectionSource: params.detectionSource,
    similarityScore: Number(params.similarityScore.toFixed(4)),
    ambiguous: params.ambiguous,
    rationale: normalizeBoundedString(
      params.rationale,
      'rationale',
      MAX_TRACKER_OVERLAP_RATIONALE_LENGTH
    ),
    status: 'open',
    version: 1,
    createdAt: params.now,
    updatedAt: params.now
  });
}

export function resolveFeatureTrackerOverlapLink(
  link: FeatureTrackerOverlapLink,
  params: {
    readonly resolution: Exclude<TrackerOverlapStatus, 'open'>;
    readonly actorId: ActorId;
    readonly actorType: ActorType;
    readonly rationale: string;
    readonly now: Instant;
  }
): FeatureTrackerOverlapLink {
  if (
    !TRACKER_OVERLAP_STATUSES.includes(params.resolution) ||
    (params.resolution as string) === 'open'
  ) {
    throw new InvalidTrackerOverlapError(
      `Invalid overlap resolution '${String(params.resolution)}'`
    );
  }
  if (params.resolution === 'confirmed-overlap' || params.resolution === 'conflict-acknowledged') {
    assertHumanActorForAlignmentApproval(
      params.actorType,
      `resolve tracker overlap as ${params.resolution}`
    );
  }
  const rationale = normalizeBoundedString(
    params.rationale,
    'resolutionRationale',
    MAX_TRACKER_OVERLAP_RATIONALE_LENGTH
  );

  return Object.freeze({
    ...link,
    status: params.resolution,
    resolvedBy: params.actorId,
    resolvedAt: params.now,
    resolutionRationale: rationale,
    version: link.version + 1,
    updatedAt: params.now
  });
}

export interface FeatureAlignmentStalenessObservation {
  readonly currentFeatureRevisionId: FeatureRevisionId;
  readonly currentFeatureContentDigest: string;
  readonly pinnedSnapshot?: RepositoryContextSnapshot;
  readonly snapshotMissing?: boolean;
  readonly repositoryExists: boolean;
  readonly repositoryArchived?: boolean;
  readonly repositoryRefreshStatus?: RepositoryRefreshStatus;
  readonly latestSnapshotId?: RepositorySnapshotId;
  readonly snapshotObservation?: RepositorySnapshotStalenessObservation;
}

export function evaluateFeatureAlignmentStaleness(
  revision: FeatureAlignmentRevision,
  observation: FeatureAlignmentStalenessObservation
): FeatureAlignmentStaleness {
  const reasons: AlignmentStalenessReason[] = [];

  if (
    observation.currentFeatureRevisionId !== revision.alignedFeatureRevisionId ||
    observation.currentFeatureContentDigest !== revision.alignedFeatureContentDigest
  ) {
    reasons.push('FEATURE_REVISION_CHANGED');
  }

  if (revision.repositoryId !== undefined) {
    if (!observation.repositoryExists) {
      reasons.push('REPOSITORY_REMOVED');
    } else {
      if (observation.repositoryArchived) {
        reasons.push('REPOSITORY_ARCHIVED');
      }
      if (observation.repositoryRefreshStatus === 'FAILED') {
        reasons.push('REPOSITORY_REFRESH_FAILED');
      }
    }
  }

  if (revision.repositorySnapshotId !== undefined) {
    if (observation.snapshotMissing || !observation.pinnedSnapshot) {
      reasons.push('SNAPSHOT_MISSING');
    } else {
      const snapshotStaleness = evaluateRepositorySnapshotStaleness(observation.pinnedSnapshot, {
        ...(observation.snapshotObservation ?? {}),
        ...(observation.latestSnapshotId !== undefined
          ? { latestSnapshotId: observation.latestSnapshotId }
          : {}),
        ...(observation.repositoryRefreshStatus !== undefined
          ? { repositoryRefreshStatus: observation.repositoryRefreshStatus }
          : {})
      });
      for (const reason of snapshotStaleness.reasons) {
        if (!reasons.includes(reason)) {
          reasons.push(reason);
        }
      }
    }
  } else if (
    revision.repositoryId !== undefined &&
    observation.latestSnapshotId !== undefined &&
    (revision.snapshotAvailability === 'no-snapshot' ||
      revision.snapshotAvailability === 'inaccessible')
  ) {
    reasons.push('NEW_SNAPSHOT_AVAILABLE');
  }

  return Object.freeze({
    isStale: reasons.length > 0,
    reasons: Object.freeze(reasons)
  });
}
