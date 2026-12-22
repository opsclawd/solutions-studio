import type { ActorId, Instant, SourceId } from '../requirements/ids.js';
import type { EvidenceReference } from '../requirements/EvidenceReference.js';
import { createEvidenceReference } from '../requirements/EvidenceReference.js';
import { InvalidRevisionNumberError } from '../requirements/errors.js';
import type { ActorType } from '../identity/AuthenticatedActor.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type { ContextManifestId, ProductId } from '../product/ids.js';
import type { ProductScope } from '../product/Scope.js';
import { createProductScope, isLegacyScope } from '../product/Scope.js';
import { LegacyScopeAssignmentError } from '../product/errors.js';
import type { BackgroundJobId } from '../jobs/ids.js';
import type { FeatureExtractionRunId, FeatureId, FeatureRevisionId } from './ids.js';
import { createFeatureExtractionRunId, createFeatureId, createFeatureRevisionId } from './ids.js';
import {
  FeatureArchivedMutationError,
  FeatureLifecycleTransitionError,
  InvalidFeatureInventoryError,
  UngroundedSourcePriorityError
} from './errors.js';

const SHA256_LOWERCASE_REGEX = /^[0-9a-f]{64}$/;

export const FEATURE_LIFECYCLE_STATES = ['proposed', 'accepted', 'deferred', 'rejected'] as const;
export type FeatureLifecycleState = (typeof FEATURE_LIFECYCLE_STATES)[number];

export const FEATURE_AUTHORITIES = ['ai-advisory', 'founder-approved'] as const;
export type FeatureAuthority = (typeof FEATURE_AUTHORITIES)[number];

export const FEATURE_REVISION_ORIGINS = [
  'ai-extracted',
  'founder-authored',
  'founder-edited',
  'founder-merged'
] as const;
export type FeatureRevisionOrigin = (typeof FEATURE_REVISION_ORIGINS)[number];

export const FEATURE_CONFIDENCE_LEVELS = ['high', 'medium', 'low'] as const;
export type FeatureConfidenceLevel = (typeof FEATURE_CONFIDENCE_LEVELS)[number];

export const FEATURE_EXTRACTION_RUN_STATUSES = [
  'queued',
  'running',
  'succeeded',
  'failed',
  'cancelled'
] as const;
export type FeatureExtractionRunStatus = (typeof FEATURE_EXTRACTION_RUN_STATUSES)[number];

export const MAX_FEATURE_TITLE_LENGTH = 200;
export const MAX_FEATURE_OUTCOME_LENGTH = 1000;
export const MAX_FEATURE_STABLE_KEY_LENGTH = 128;
export const MAX_FEATURE_GROUP_LENGTH = 120;
export const MAX_FEATURE_PRIORITY_LABEL_LENGTH = 120;
export const MAX_FEATURE_EXCERPT_LENGTH = 1000;
export const MAX_FEATURE_TARGET_USER_LENGTH = 120;
export const MAX_FEATURE_UNKNOWN_LENGTH = 500;
export const MAX_FEATURE_CHANGE_SUMMARY_LENGTH = 500;
export const MAX_FEATURE_RATIONALE_LENGTH = 1000;

export interface FeatureSourcePriority {
  readonly statedLabel: string;
  readonly evidenceRef: EvidenceReference;
  readonly sourceExcerpt: string;
}

export interface FeatureEvidenceItem {
  readonly sourceId: SourceId;
  readonly evidenceRef: EvidenceReference;
  readonly sourceWording: string;
}

export interface FeatureRevision {
  readonly id: FeatureRevisionId;
  readonly featureId: FeatureId;
  readonly productId: ProductId;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: FeatureRevisionId;
  readonly revisionOrigin: FeatureRevisionOrigin;
  readonly authority: FeatureAuthority;
  readonly title: string;
  readonly conciseOutcome: string;
  readonly targetUsers: readonly string[];
  readonly proposedGroup?: string;
  readonly sourcePriority?: FeatureSourcePriority;
  readonly confidence: FeatureConfidenceLevel;
  readonly unknowns: readonly string[];
  readonly evidence: readonly FeatureEvidenceItem[];
  readonly extractionRunId?: FeatureExtractionRunId;
  readonly contextManifestId?: ContextManifestId;
  readonly contentDigest: string;
  readonly createdBy: ActorId;
  readonly createdByActorType: ActorType;
  readonly createdAt: Instant;
  readonly changeSummary?: string;
}

export interface FeatureInventoryItem {
  readonly id: FeatureId;
  readonly scope: ProductScope;
  readonly stableKey: string;
  readonly activeRevisionId: FeatureRevisionId;
  readonly pendingRevisionId?: FeatureRevisionId;
  readonly latestRevisionNumber: number;
  readonly lifecycleState: FeatureLifecycleState;
  readonly authority: FeatureAuthority;
  readonly approvedBy?: ActorId;
  readonly approvedByName?: string;
  readonly approvedAt?: Instant;
  readonly approvedRevisionId?: FeatureRevisionId;
  readonly archived: boolean;
  readonly archivedAt?: Instant;
  readonly archivedBy?: ActorId;
  readonly archiveRationale?: string;
  readonly version: number;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedBy: ActorId;
  readonly updatedAt: Instant;
}

export interface FeatureExtractionSummary {
  readonly createdCount: number;
  readonly updatedCount: number;
  readonly pendingProposalCount: number;
  readonly unchangedCount: number;
  readonly overlapCount: number;
  readonly conflictCount: number;
}

export interface FeatureExtractionModelRuntime {
  readonly providerId?: string;
  readonly modelId?: string;
}

export interface FeatureExtractionRun {
  readonly id: FeatureExtractionRunId;
  readonly productId: ProductId;
  readonly backgroundJobId: BackgroundJobId;
  readonly contextManifestId: ContextManifestId;
  readonly contextManifestHash: string;
  readonly inputDigest: string;
  readonly status: FeatureExtractionRunStatus;
  readonly chunkCount: number;
  readonly processedChunks: number;
  readonly omissionDisclosures: readonly string[];
  readonly incompleteEvidenceWarnings: readonly string[];
  readonly summary: FeatureExtractionSummary;
  readonly modelRuntime?: FeatureExtractionModelRuntime;
  readonly extractorVersion: string;
  readonly promptVersion: string;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
  readonly completedAt?: Instant;
  readonly errorMessage?: string;
}

export function assertNonLegacyProductScope(
  scope: ProductScope,
  context = 'Feature inventory operation'
): ProductScope {
  const validated = createProductScope(scope.productId, {
    ...(scope.isLegacy !== undefined ? { isLegacy: scope.isLegacy } : {})
  });
  if (isLegacyScope(validated)) {
    throw new LegacyScopeAssignmentError(
      `${context}: feature inventory items must belong to a non-legacy product scope`
    );
  }
  return validated;
}

export function assertHumanActorForFeatureApproval(
  actorType: ActorType,
  action: string
): asserts actorType is 'human' {
  if (actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      `Feature inventory action '${action}' requires an authenticated human actor (received '${actorType}')`
    );
  }
}

function normalizeBoundedString(
  value: string,
  fieldName: string,
  maxLength: number,
  allowEmpty = false
): string {
  if (typeof value !== 'string') {
    throw new InvalidFeatureInventoryError(`${fieldName} must be a string`);
  }
  const trimmed = value.trim();
  if (!allowEmpty && trimmed.length === 0) {
    throw new InvalidFeatureInventoryError(`${fieldName} must be non-empty`);
  }
  if (trimmed.length > maxLength) {
    throw new InvalidFeatureInventoryError(
      `${fieldName} must not exceed ${maxLength} characters (received ${trimmed.length})`
    );
  }
  return trimmed;
}

function normalizeBoundedStringList(
  values: readonly string[],
  fieldName: string,
  maxLength: number
): readonly string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    const trimmed = normalizeBoundedString(raw, fieldName, maxLength);
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return Object.freeze(result);
}

export function createFeatureSourcePriority(input: FeatureSourcePriority): FeatureSourcePriority {
  const statedLabel = normalizeBoundedString(
    input.statedLabel,
    'sourcePriority.statedLabel',
    MAX_FEATURE_PRIORITY_LABEL_LENGTH
  );
  const sourceExcerpt = normalizeBoundedString(
    input.sourceExcerpt,
    'sourcePriority.sourceExcerpt',
    MAX_FEATURE_EXCERPT_LENGTH
  );
  if (!input.evidenceRef?.sourceRevisionId || !input.evidenceRef?.locator) {
    throw new UngroundedSourcePriorityError(
      'Feature sourcePriority must include a valid evidenceRef (sourceRevisionId + locator)'
    );
  }
  return Object.freeze({
    statedLabel,
    evidenceRef: createEvidenceReference(
      input.evidenceRef.sourceRevisionId,
      input.evidenceRef.locator
    ),
    sourceExcerpt
  });
}

export function createFeatureEvidenceItem(input: FeatureEvidenceItem): FeatureEvidenceItem {
  const sourceWording = normalizeBoundedString(
    input.sourceWording,
    'evidence.sourceWording',
    MAX_FEATURE_EXCERPT_LENGTH
  );
  if (!input.sourceId) {
    throw new InvalidFeatureInventoryError('FeatureEvidenceItem requires sourceId');
  }
  if (!input.evidenceRef?.sourceRevisionId || !input.evidenceRef?.locator) {
    throw new InvalidFeatureInventoryError(
      'FeatureEvidenceItem requires evidenceRef (sourceRevisionId + locator)'
    );
  }
  return Object.freeze({
    sourceId: input.sourceId,
    evidenceRef: createEvidenceReference(
      input.evidenceRef.sourceRevisionId,
      input.evidenceRef.locator
    ),
    sourceWording
  });
}

export interface FeatureRevisionDigestFields {
  readonly title: string;
  readonly conciseOutcome: string;
  readonly targetUsers: readonly string[];
  readonly proposedGroup?: string;
  readonly sourcePriority?: FeatureSourcePriority;
  readonly confidence: FeatureConfidenceLevel;
  readonly unknowns: readonly string[];
  readonly evidence: readonly FeatureEvidenceItem[];
}

/**
 * Builds a deterministic canonical string representation of semantic revision fields
 * for SHA-256 content-digest computation in the application layer.
 */
export function buildFeatureRevisionDigestInput(fields: FeatureRevisionDigestFields): string {
  const normalizedTargetUsers = [...fields.targetUsers]
    .map((u) => u.trim())
    .filter((u) => u.length > 0)
    .sort();
  const normalizedUnknowns = [...fields.unknowns]
    .map((u) => u.trim())
    .filter((u) => u.length > 0)
    .sort();
  const normalizedEvidence = [...fields.evidence]
    .map((e) => ({
      sourceId: e.sourceId,
      sourceRevisionId: e.evidenceRef.sourceRevisionId,
      locator: e.evidenceRef.locator,
      sourceWording: e.sourceWording.trim()
    }))
    .sort((a, b) => {
      const keyA = `${a.sourceId}|${a.sourceRevisionId}|${a.locator}|${a.sourceWording}`;
      const keyB = `${b.sourceId}|${b.sourceRevisionId}|${b.locator}|${b.sourceWording}`;
      return keyA.localeCompare(keyB);
    });

  return JSON.stringify({
    title: fields.title.trim(),
    conciseOutcome: fields.conciseOutcome.trim(),
    targetUsers: normalizedTargetUsers,
    proposedGroup: fields.proposedGroup?.trim() ?? null,
    sourcePriority: fields.sourcePriority
      ? {
          statedLabel: fields.sourcePriority.statedLabel.trim(),
          sourceRevisionId: fields.sourcePriority.evidenceRef.sourceRevisionId,
          locator: fields.sourcePriority.evidenceRef.locator,
          sourceExcerpt: fields.sourcePriority.sourceExcerpt.trim()
        }
      : null,
    confidence: fields.confidence,
    unknowns: normalizedUnknowns,
    evidence: normalizedEvidence
  });
}

export interface CreateFeatureRevisionParams {
  readonly id: FeatureRevisionId;
  readonly featureId: FeatureId;
  readonly productId: ProductId;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: FeatureRevisionId;
  readonly revisionOrigin: FeatureRevisionOrigin;
  readonly authority: FeatureAuthority;
  readonly title: string;
  readonly conciseOutcome: string;
  readonly targetUsers: readonly string[];
  readonly proposedGroup?: string;
  readonly sourcePriority?: FeatureSourcePriority;
  readonly confidence: FeatureConfidenceLevel;
  readonly unknowns: readonly string[];
  readonly evidence: readonly FeatureEvidenceItem[];
  readonly extractionRunId?: FeatureExtractionRunId;
  readonly contextManifestId?: ContextManifestId;
  readonly contentDigest: string;
  readonly createdBy: ActorId;
  readonly createdByActorType: ActorType;
  readonly createdAt: Instant;
  readonly changeSummary?: string;
}

export function createFeatureRevision(params: CreateFeatureRevisionParams): FeatureRevision {
  if (!Number.isInteger(params.revisionNumber) || params.revisionNumber < 1) {
    throw new InvalidRevisionNumberError(params.revisionNumber);
  }
  if (!SHA256_LOWERCASE_REGEX.test(params.contentDigest)) {
    throw new InvalidFeatureInventoryError(
      'FeatureRevision contentDigest must be a lowercase 64-char SHA-256 hex digest'
    );
  }
  if (params.revisionOrigin === 'ai-extracted' && params.authority !== 'ai-advisory') {
    throw new InvalidFeatureInventoryError(
      'AI-extracted feature revisions must carry ai-advisory authority'
    );
  }
  if (params.authority === 'founder-approved') {
    assertHumanActorForFeatureApproval(
      params.createdByActorType,
      'create founder-approved revision'
    );
  }

  const title = normalizeBoundedString(params.title, 'title', MAX_FEATURE_TITLE_LENGTH);
  const conciseOutcome = normalizeBoundedString(
    params.conciseOutcome,
    'conciseOutcome',
    MAX_FEATURE_OUTCOME_LENGTH
  );
  const targetUsers = normalizeBoundedStringList(
    params.targetUsers,
    'targetUsers',
    MAX_FEATURE_TARGET_USER_LENGTH
  );
  const unknowns = normalizeBoundedStringList(
    params.unknowns,
    'unknowns',
    MAX_FEATURE_UNKNOWN_LENGTH
  );
  const proposedGroup =
    params.proposedGroup !== undefined && params.proposedGroup.trim().length > 0
      ? normalizeBoundedString(params.proposedGroup, 'proposedGroup', MAX_FEATURE_GROUP_LENGTH)
      : undefined;
  const sourcePriority = params.sourcePriority
    ? createFeatureSourcePriority(params.sourcePriority)
    : undefined;
  const evidence = Object.freeze(params.evidence.map(createFeatureEvidenceItem));
  const changeSummary =
    params.changeSummary !== undefined && params.changeSummary.trim().length > 0
      ? normalizeBoundedString(
          params.changeSummary,
          'changeSummary',
          MAX_FEATURE_CHANGE_SUMMARY_LENGTH
        )
      : undefined;

  return Object.freeze({
    id: createFeatureRevisionId(params.id),
    featureId: createFeatureId(params.featureId),
    productId: params.productId,
    revisionNumber: params.revisionNumber,
    ...(params.supersedesRevisionId
      ? { supersedesRevisionId: createFeatureRevisionId(params.supersedesRevisionId) }
      : {}),
    revisionOrigin: params.revisionOrigin,
    authority: params.authority,
    title,
    conciseOutcome,
    targetUsers,
    ...(proposedGroup ? { proposedGroup } : {}),
    ...(sourcePriority ? { sourcePriority } : {}),
    confidence: params.confidence,
    unknowns,
    evidence,
    ...(params.extractionRunId
      ? { extractionRunId: createFeatureExtractionRunId(params.extractionRunId) }
      : {}),
    ...(params.contextManifestId ? { contextManifestId: params.contextManifestId } : {}),
    contentDigest: params.contentDigest,
    createdBy: params.createdBy,
    createdByActorType: params.createdByActorType,
    createdAt: params.createdAt,
    ...(changeSummary ? { changeSummary } : {})
  });
}

export interface CreateFeatureInventoryItemParams {
  readonly id: FeatureId;
  readonly scope: ProductScope;
  readonly stableKey: string;
  readonly initialRevision: FeatureRevision;
  readonly lifecycleState?: FeatureLifecycleState;
  readonly approvedByName?: string;
}

export function createFeatureInventoryItem(
  params: CreateFeatureInventoryItemParams
): FeatureInventoryItem {
  const scope = assertNonLegacyProductScope(params.scope, 'createFeatureInventoryItem');
  const stableKey = normalizeBoundedString(
    params.stableKey,
    'stableKey',
    MAX_FEATURE_STABLE_KEY_LENGTH
  );

  if (params.initialRevision.featureId !== params.id) {
    throw new InvalidFeatureInventoryError(
      `Initial revision featureId '${params.initialRevision.featureId}' does not match item id '${params.id}'`
    );
  }
  if (params.initialRevision.productId !== scope.productId) {
    throw new InvalidFeatureInventoryError(
      `Initial revision productId '${params.initialRevision.productId}' does not match scope productId '${scope.productId}'`
    );
  }
  if (params.initialRevision.revisionNumber !== 1) {
    throw new InvalidFeatureInventoryError('Initial feature revision must have revisionNumber = 1');
  }

  const lifecycleState: FeatureLifecycleState = params.lifecycleState ?? 'proposed';
  if (params.initialRevision.revisionOrigin === 'ai-extracted' && lifecycleState !== 'proposed') {
    throw new InvalidFeatureInventoryError(
      'AI-extracted features must start in proposed lifecycleState'
    );
  }

  let authority: FeatureAuthority = params.initialRevision.authority;
  if (lifecycleState !== 'proposed') {
    assertHumanActorForFeatureApproval(
      params.initialRevision.createdByActorType,
      `create feature in '${lifecycleState}' state`
    );
    authority = 'founder-approved';
  }

  return Object.freeze({
    id: createFeatureId(params.id),
    scope,
    stableKey,
    activeRevisionId: params.initialRevision.id,
    latestRevisionNumber: 1,
    lifecycleState,
    authority,
    ...(lifecycleState !== 'proposed'
      ? {
          approvedBy: params.initialRevision.createdBy,
          ...(params.approvedByName ? { approvedByName: params.approvedByName.trim() } : {}),
          approvedAt: params.initialRevision.createdAt,
          ...(lifecycleState === 'accepted'
            ? { approvedRevisionId: params.initialRevision.id }
            : {})
        }
      : {}),
    archived: false,
    version: 1,
    createdBy: params.initialRevision.createdBy,
    createdAt: params.initialRevision.createdAt,
    updatedBy: params.initialRevision.createdBy,
    updatedAt: params.initialRevision.createdAt
  });
}

export function applyFounderEdit(
  item: FeatureInventoryItem,
  newRevision: FeatureRevision,
  actorType: ActorType
): FeatureInventoryItem {
  if (item.archived) {
    throw new FeatureArchivedMutationError(item.id, 'edit');
  }
  if (newRevision.featureId !== item.id || newRevision.productId !== item.scope.productId) {
    throw new InvalidFeatureInventoryError(
      'Edit revision must belong to the same featureId and productId'
    );
  }
  if (newRevision.revisionNumber !== item.latestRevisionNumber + 1) {
    throw new InvalidFeatureInventoryError(
      `Expected revisionNumber ${item.latestRevisionNumber + 1}, received ${newRevision.revisionNumber}`
    );
  }
  if (newRevision.revisionOrigin === 'ai-extracted') {
    throw new InvalidFeatureInventoryError('Founder edit cannot use ai-extracted origin');
  }
  if (item.lifecycleState === 'accepted') {
    assertHumanActorForFeatureApproval(actorType, 'edit accepted feature');
  }

  const nextAuthority: FeatureAuthority =
    item.lifecycleState !== 'proposed' || newRevision.authority === 'founder-approved'
      ? 'founder-approved'
      : 'ai-advisory';

  return Object.freeze({
    ...item,
    activeRevisionId: newRevision.id,
    pendingRevisionId: undefined,
    latestRevisionNumber: newRevision.revisionNumber,
    authority: nextAuthority,
    ...(item.lifecycleState === 'accepted' ? { approvedRevisionId: newRevision.id } : {}),
    version: item.version + 1,
    updatedBy: newRevision.createdBy,
    updatedAt: newRevision.createdAt
  });
}

export function applyAiReextractionRevision(
  item: FeatureInventoryItem,
  newRevision: FeatureRevision,
  activeRevisionOrigin: FeatureRevisionOrigin
): FeatureInventoryItem {
  if (newRevision.featureId !== item.id || newRevision.productId !== item.scope.productId) {
    throw new InvalidFeatureInventoryError(
      'Re-extraction revision must belong to the same featureId and productId'
    );
  }
  if (newRevision.revisionOrigin !== 'ai-extracted' || newRevision.authority !== 'ai-advisory') {
    throw new InvalidFeatureInventoryError(
      'Re-extraction revision must have ai-extracted origin and ai-advisory authority'
    );
  }
  if (newRevision.revisionNumber !== item.latestRevisionNumber + 1) {
    throw new InvalidFeatureInventoryError(
      `Expected revisionNumber ${item.latestRevisionNumber + 1}, received ${newRevision.revisionNumber}`
    );
  }

  const canAdvanceDirectly =
    !item.archived &&
    item.lifecycleState === 'proposed' &&
    item.authority === 'ai-advisory' &&
    activeRevisionOrigin === 'ai-extracted';

  if (canAdvanceDirectly) {
    return Object.freeze({
      ...item,
      activeRevisionId: newRevision.id,
      pendingRevisionId: undefined,
      latestRevisionNumber: newRevision.revisionNumber,
      version: item.version + 1,
      updatedBy: newRevision.createdBy,
      updatedAt: newRevision.createdAt
    });
  }

  // Non-destructive: attach as pending proposal without overwriting accepted/decided/edited state
  return Object.freeze({
    ...item,
    pendingRevisionId: newRevision.id,
    latestRevisionNumber: newRevision.revisionNumber,
    version: item.version + 1,
    updatedBy: newRevision.createdBy,
    updatedAt: newRevision.createdAt
  });
}

export interface TransitionFeatureLifecycleParams {
  readonly targetState: FeatureLifecycleState;
  readonly actorId: ActorId;
  readonly actorName?: string;
  readonly actorType: ActorType;
  readonly now: Instant;
}

export function transitionFeatureLifecycle(
  item: FeatureInventoryItem,
  params: TransitionFeatureLifecycleParams
): FeatureInventoryItem {
  if (item.archived) {
    throw new FeatureArchivedMutationError(item.id, `transition to '${params.targetState}'`);
  }

  if (params.targetState === 'proposed') {
    if (item.lifecycleState === 'proposed') {
      throw new FeatureLifecycleTransitionError(
        item.id,
        item.lifecycleState,
        params.targetState,
        `Feature '${item.id}' is already in 'proposed' state`
      );
    }
    assertHumanActorForFeatureApproval(params.actorType, 'revert feature lifecycle to proposed');
    return Object.freeze({
      ...item,
      lifecycleState: 'proposed',
      authority: 'ai-advisory',
      approvedBy: undefined,
      approvedByName: undefined,
      approvedAt: undefined,
      approvedRevisionId: undefined,
      version: item.version + 1,
      updatedBy: params.actorId,
      updatedAt: params.now
    });
  }

  assertHumanActorForFeatureApproval(
    params.actorType,
    `transition feature to '${params.targetState}'`
  );

  return Object.freeze({
    ...item,
    lifecycleState: params.targetState,
    authority: 'founder-approved',
    approvedBy: params.actorId,
    ...(params.actorName ? { approvedByName: params.actorName.trim() } : {}),
    approvedAt: params.now,
    approvedRevisionId:
      params.targetState === 'accepted' ? item.activeRevisionId : item.approvedRevisionId,
    version: item.version + 1,
    updatedBy: params.actorId,
    updatedAt: params.now
  });
}

export function applyPendingFeatureRevision(
  item: FeatureInventoryItem,
  pendingRevision: FeatureRevision,
  params: {
    readonly actorId: ActorId;
    readonly actorName?: string;
    readonly actorType: ActorType;
    readonly now: Instant;
  }
): FeatureInventoryItem {
  if (item.archived) {
    throw new FeatureArchivedMutationError(item.id, 'apply-pending-revision');
  }
  assertHumanActorForFeatureApproval(params.actorType, 'apply pending feature revision');
  if (!item.pendingRevisionId || item.pendingRevisionId !== pendingRevision.id) {
    throw new InvalidFeatureInventoryError(
      `Feature '${item.id}' does not have matching pending revision '${pendingRevision.id}'`
    );
  }

  return Object.freeze({
    ...item,
    activeRevisionId: pendingRevision.id,
    pendingRevisionId: undefined,
    ...(item.lifecycleState === 'accepted' ? { approvedRevisionId: pendingRevision.id } : {}),
    version: item.version + 1,
    updatedBy: params.actorId,
    updatedAt: params.now
  });
}

export function dismissPendingFeatureRevision(
  item: FeatureInventoryItem,
  params: {
    readonly actorId: ActorId;
    readonly actorType: ActorType;
    readonly now: Instant;
  }
): FeatureInventoryItem {
  if (item.archived) {
    throw new FeatureArchivedMutationError(item.id, 'dismiss-pending-revision');
  }
  assertHumanActorForFeatureApproval(params.actorType, 'dismiss pending feature revision');
  if (!item.pendingRevisionId) {
    throw new InvalidFeatureInventoryError(
      `Feature '${item.id}' has no pending revision to dismiss`
    );
  }

  return Object.freeze({
    ...item,
    pendingRevisionId: undefined,
    version: item.version + 1,
    updatedBy: params.actorId,
    updatedAt: params.now
  });
}

export function archiveFeatureInventoryItem(
  item: FeatureInventoryItem,
  params: {
    readonly actorId: ActorId;
    readonly now: Instant;
    readonly rationale?: string;
  }
): FeatureInventoryItem {
  if (item.archived) {
    throw new FeatureArchivedMutationError(item.id, 'archive');
  }
  const archiveRationale =
    params.rationale !== undefined && params.rationale.trim().length > 0
      ? normalizeBoundedString(params.rationale, 'archiveRationale', MAX_FEATURE_RATIONALE_LENGTH)
      : undefined;

  return Object.freeze({
    ...item,
    archived: true,
    archivedAt: params.now,
    archivedBy: params.actorId,
    ...(archiveRationale ? { archiveRationale } : {}),
    version: item.version + 1,
    updatedBy: params.actorId,
    updatedAt: params.now
  });
}

export function unarchiveFeatureInventoryItem(
  item: FeatureInventoryItem,
  params: {
    readonly actorId: ActorId;
    readonly now: Instant;
  }
): FeatureInventoryItem {
  if (!item.archived) {
    throw new InvalidFeatureInventoryError(`Feature '${item.id}' is not archived`);
  }

  return Object.freeze({
    ...item,
    archived: false,
    archivedAt: undefined,
    archivedBy: undefined,
    archiveRationale: undefined,
    version: item.version + 1,
    updatedBy: params.actorId,
    updatedAt: params.now
  });
}
