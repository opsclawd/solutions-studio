import type { ActorId, Instant } from '../requirements/ids.js';
import type { ActorType } from '../identity/AuthenticatedActor.js';
import type { ProductId } from '../product/ids.js';
import { createProductId } from '../product/ids.js';
import type { FeatureExtractionRunId, FeatureId, FeatureOverlapId } from './ids.js';
import { createFeatureExtractionRunId, createFeatureId, createFeatureOverlapId } from './ids.js';
import {
  assertHumanActorForFeatureApproval,
  type FeatureEvidenceItem,
  MAX_FEATURE_RATIONALE_LENGTH,
  createFeatureEvidenceItem
} from './FeatureInventory.js';
import { InvalidFeatureOverlapError } from './errors.js';

export const FEATURE_OVERLAP_KINDS = [
  'exact-duplicate',
  'near-duplicate',
  'partial-overlap',
  'conflicting-intent'
] as const;
export type FeatureOverlapKind = (typeof FEATURE_OVERLAP_KINDS)[number];

export const FEATURE_OVERLAP_STATUSES = [
  'open',
  'confirmed-duplicate',
  'merged',
  'kept-separate',
  'conflict-acknowledged',
  'dismissed'
] as const;
export type FeatureOverlapStatus = (typeof FEATURE_OVERLAP_STATUSES)[number];

export const FEATURE_OVERLAP_DETECTION_SOURCES = [
  'deterministic-lexical',
  'ai-semantic',
  'hybrid',
  'founder-flagged'
] as const;
export type FeatureOverlapDetectionSource = (typeof FEATURE_OVERLAP_DETECTION_SOURCES)[number];

export interface FeatureOverlapCandidate {
  readonly id: FeatureOverlapId;
  readonly productId: ProductId;
  readonly sourceFeatureId: FeatureId;
  readonly targetFeatureId: FeatureId;
  readonly relationshipKind: FeatureOverlapKind;
  readonly status: FeatureOverlapStatus;
  readonly detectionSource: FeatureOverlapDetectionSource;
  readonly similarityScore?: number;
  readonly rationale: string;
  readonly evidence: readonly FeatureEvidenceItem[];
  readonly extractionRunId?: FeatureExtractionRunId;
  readonly detectedAt: Instant;
  readonly resolvedBy?: ActorId;
  readonly resolvedAt?: Instant;
  readonly resolutionRationale?: string;
}

export function canonicalizeFeaturePair(
  left: FeatureId,
  right: FeatureId
): readonly [FeatureId, FeatureId] {
  const a = createFeatureId(left);
  const b = createFeatureId(right);
  if (a === b) {
    throw new InvalidFeatureOverlapError(
      `FeatureOverlapCandidate cannot reference the same featureId '${a}' on both sides`
    );
  }
  return a <= b ? [a, b] : [b, a];
}

export interface CreateFeatureOverlapCandidateParams {
  readonly id: FeatureOverlapId;
  readonly productId: ProductId;
  readonly sourceFeatureId: FeatureId;
  readonly targetFeatureId: FeatureId;
  readonly relationshipKind: FeatureOverlapKind;
  readonly detectionSource: FeatureOverlapDetectionSource;
  readonly similarityScore?: number;
  readonly rationale: string;
  readonly evidence: readonly FeatureEvidenceItem[];
  readonly extractionRunId?: FeatureExtractionRunId;
  readonly detectedAt: Instant;
}

export function createFeatureOverlapCandidate(
  params: CreateFeatureOverlapCandidateParams
): FeatureOverlapCandidate {
  const [sourceFeatureId, targetFeatureId] = canonicalizeFeaturePair(
    params.sourceFeatureId,
    params.targetFeatureId
  );

  const rationale = params.rationale.trim();
  if (rationale.length === 0 || rationale.length > MAX_FEATURE_RATIONALE_LENGTH) {
    throw new InvalidFeatureOverlapError(
      `FeatureOverlapCandidate rationale must be 1..${MAX_FEATURE_RATIONALE_LENGTH} characters`
    );
  }

  if (
    params.similarityScore !== undefined &&
    (Number.isNaN(params.similarityScore) ||
      params.similarityScore < 0 ||
      params.similarityScore > 1)
  ) {
    throw new InvalidFeatureOverlapError(
      `similarityScore must be between 0 and 1, received ${params.similarityScore}`
    );
  }

  return Object.freeze({
    id: createFeatureOverlapId(params.id),
    productId: createProductId(params.productId),
    sourceFeatureId,
    targetFeatureId,
    relationshipKind: params.relationshipKind,
    status: 'open',
    detectionSource: params.detectionSource,
    ...(params.similarityScore !== undefined
      ? { similarityScore: Number(params.similarityScore.toFixed(4)) }
      : {}),
    rationale,
    evidence: Object.freeze(params.evidence.map(createFeatureEvidenceItem)),
    ...(params.extractionRunId
      ? { extractionRunId: createFeatureExtractionRunId(params.extractionRunId) }
      : {}),
    detectedAt: params.detectedAt
  });
}

export interface ResolveFeatureOverlapParams {
  readonly status: Exclude<FeatureOverlapStatus, 'open'>;
  readonly actorId: ActorId;
  readonly actorType: ActorType;
  readonly now: Instant;
  readonly rationale?: string;
}

const FOUNDER_APPROVAL_REQUIRED_OVERLAP_STATUSES = new Set<FeatureOverlapStatus>([
  'confirmed-duplicate',
  'merged',
  'conflict-acknowledged'
]);

export function resolveFeatureOverlapCandidate(
  overlap: FeatureOverlapCandidate,
  params: ResolveFeatureOverlapParams
): FeatureOverlapCandidate {
  if (FOUNDER_APPROVAL_REQUIRED_OVERLAP_STATUSES.has(params.status)) {
    assertHumanActorForFeatureApproval(params.actorType, `resolve overlap as '${params.status}'`);
  }

  if (params.status === 'merged' && overlap.relationshipKind === 'conflicting-intent') {
    throw new InvalidFeatureOverlapError(
      `Cannot merge conflicting-intent overlap '${overlap.id}' directly; acknowledge conflict or edit features explicitly`
    );
  }

  const resolutionRationale =
    params.rationale !== undefined && params.rationale.trim().length > 0
      ? params.rationale.trim()
      : undefined;
  if (resolutionRationale && resolutionRationale.length > MAX_FEATURE_RATIONALE_LENGTH) {
    throw new InvalidFeatureOverlapError(
      `resolutionRationale must not exceed ${MAX_FEATURE_RATIONALE_LENGTH} characters`
    );
  }

  return Object.freeze({
    ...overlap,
    status: params.status,
    resolvedBy: params.actorId,
    resolvedAt: params.now,
    ...(resolutionRationale ? { resolutionRationale } : {})
  });
}
