import type { ActorId, Instant } from '../requirements/ids.js';
import { createActorId, isValidInstant, now } from '../requirements/ids.js';
import type { ActorType } from '../identity/AuthenticatedActor.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type { InitiativeId, ProductId, RegisteredRepositoryId } from '../product/ids.js';
import {
  createInitiativeId,
  createProductId,
  createRegisteredRepositoryId
} from '../product/ids.js';
import type { RegisteredRepository } from '../product/RegisteredRepository.js';
import { assertNonLegacyProductScope } from './FeatureInventory.js';
import type {
  FeatureAlignmentRevisionId,
  FeatureId,
  FeaturePriorityRevisionId,
  FeatureRevisionId,
  InitiativeSelectionId,
  RoadmapApprovalAuditId,
  RoadmapEpicId,
  RoadmapId,
  RoadmapRevisionId
} from './ids.js';
import {
  createFeatureAlignmentRevisionId,
  createFeatureId,
  createFeaturePriorityRevisionId,
  createFeatureRevisionId,
  createInitiativeSelectionId,
  createRoadmapApprovalAuditId,
  createRoadmapEpicId,
  createRoadmapId,
  createRoadmapRevisionId
} from './ids.js';
import {
  InvalidRoadmapError,
  InvalidRoadmapTargetRepositoryError,
  RoadmapEpicNotExecutableError,
  RoadmapEpicNotFoundError,
  RoadmapRevisionNotApprovedError
} from './errors.js';
import type { RoadmapFeatureRole, RoadmapRevision } from './Roadmap.js';
import { ROADMAP_FEATURE_ROLES } from './Roadmap.js';

const SHA256_LOWERCASE_REGEX = /^[0-9a-f]{64}$/;

export const INITIATIVE_SELECTION_ORIGIN_KINDS = ['roadmap-epic', 'direct-epic'] as const;
export type InitiativeSelectionOriginKind = (typeof INITIATIVE_SELECTION_ORIGIN_KINDS)[number];

export interface PinnedInitiativeFeatureReference {
  readonly featureId: FeatureId;
  readonly featureRevisionId: FeatureRevisionId;
  readonly featureContentDigest: string;
  readonly roleInEpic: RoadmapFeatureRole;
  readonly priorityRevisionId?: FeaturePriorityRevisionId;
  readonly alignmentRevisionId?: FeatureAlignmentRevisionId;
}

export interface InitiativeSelectionRecord {
  readonly id: InitiativeSelectionId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly originKind: InitiativeSelectionOriginKind;
  readonly targetRepositoryId: RegisteredRepositoryId;
  readonly targetRepositorySlug: string;
  readonly roadmapId?: RoadmapId;
  readonly roadmapRevisionId?: RoadmapRevisionId;
  readonly roadmapRevisionNumber?: number;
  readonly roadmapContentDigest?: string;
  readonly roadmapGraphDigest?: string;
  readonly roadmapApprovalAuditId?: RoadmapApprovalAuditId;
  readonly roadmapEpicId?: RoadmapEpicId;
  readonly roadmapEpicKey?: string;
  readonly roadmapEpicTitle?: string;
  readonly roadmapEpicOutcome?: string;
  readonly founderIntentSummary?: string;
  readonly pinnedFeatureRefs: readonly PinnedInitiativeFeatureReference[];
  readonly selectedBy: ActorId;
  readonly selectedByName?: string;
  readonly selectedByActorType: ActorType;
  readonly selectedAt: Instant;
  readonly rationale?: string;
}

function assertSha256(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || !SHA256_LOWERCASE_REGEX.test(value.trim())) {
    throw new InvalidRoadmapError(`${fieldName} must be a lowercase 64-char SHA-256 hex digest`);
  }
  return value.trim();
}

function assertActiveRepositoryForProduct(
  repository: RegisteredRepository,
  productId: ProductId,
  epicId?: string
): void {
  if (repository.productId !== productId) {
    throw new InvalidRoadmapTargetRepositoryError(
      `Repository '${repository.id}' belongs to product '${repository.productId}', expected '${productId}'`,
      epicId,
      repository.id
    );
  }
  if (repository.status !== 'ACTIVE') {
    throw new InvalidRoadmapTargetRepositoryError(
      `Repository '${repository.id}' must be ACTIVE, got '${repository.status}'`,
      epicId,
      repository.id
    );
  }
}

function buildPinnedFeatureRefs(
  refs: readonly {
    readonly featureId: FeatureId | string;
    readonly featureRevisionId: FeatureRevisionId | string;
    readonly featureContentDigest: string;
    readonly roleInEpic: RoadmapFeatureRole;
    readonly priorityRevisionId?: FeaturePriorityRevisionId | string;
    readonly alignmentRevisionId?: FeatureAlignmentRevisionId | string;
  }[]
): readonly PinnedInitiativeFeatureReference[] {
  const seen = new Set<FeatureId>();
  const out: PinnedInitiativeFeatureReference[] = [];
  for (const ref of refs) {
    const featureId = createFeatureId(ref.featureId);
    if (seen.has(featureId)) {
      throw new InvalidRoadmapError(`Duplicate pinned feature '${featureId}' in selection`);
    }
    seen.add(featureId);
    if (!ROADMAP_FEATURE_ROLES.includes(ref.roleInEpic)) {
      throw new InvalidRoadmapError(`Invalid roleInEpic '${String(ref.roleInEpic)}'`);
    }
    out.push(
      Object.freeze({
        featureId,
        featureRevisionId: createFeatureRevisionId(ref.featureRevisionId),
        featureContentDigest: assertSha256(ref.featureContentDigest, 'featureContentDigest'),
        roleInEpic: ref.roleInEpic,
        ...(ref.priorityRevisionId !== undefined
          ? { priorityRevisionId: createFeaturePriorityRevisionId(ref.priorityRevisionId) }
          : {}),
        ...(ref.alignmentRevisionId !== undefined
          ? { alignmentRevisionId: createFeatureAlignmentRevisionId(ref.alignmentRevisionId) }
          : {})
      })
    );
  }
  return Object.freeze(out);
}

export function createRoadmapEpicSelectionRecord(params: {
  readonly id: InitiativeSelectionId | string;
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly revision: RoadmapRevision;
  readonly epicId: RoadmapEpicId | string;
  readonly targetRepository: RegisteredRepository;
  readonly roadmapApprovalAuditId?: RoadmapApprovalAuditId | string;
  readonly selectedBy: ActorId | string;
  readonly selectedByName?: string;
  readonly selectedByActorType: ActorType;
  readonly selectedAt?: Instant;
  readonly rationale?: string;
}): InitiativeSelectionRecord {
  if (params.selectedByActorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(params.selectedByActorType);
  }
  const productId = createProductId(params.productId);
  assertNonLegacyProductScope({ kind: 'product', productId });

  if (params.revision.productId !== productId) {
    throw new InvalidRoadmapError(
      `RoadmapRevision '${params.revision.id}' belongs to product '${params.revision.productId}', expected '${productId}'`
    );
  }
  if (params.revision.authority !== 'founder-approved') {
    throw new RoadmapRevisionNotApprovedError(
      `Cannot select epic from unapproved RoadmapRevision '${params.revision.id}' (authority='${params.revision.authority}')`,
      params.revision.id
    );
  }

  const epicId = createRoadmapEpicId(params.epicId);
  const epic = params.revision.epics.find((e) => e.id === epicId);
  if (!epic) {
    throw new RoadmapEpicNotFoundError(
      `Epic '${epicId}' not found in RoadmapRevision '${params.revision.id}'`,
      params.revision.id,
      epicId
    );
  }
  if (epic.executability !== 'executable') {
    throw new RoadmapEpicNotExecutableError(
      `Epic '${epic.id}' is not executable (executability='${epic.executability}')`,
      epic.id,
      epic.executability
    );
  }
  if (!epic.targetRepositoryId || epic.targetRepositoryId !== params.targetRepository.id) {
    throw new InvalidRoadmapTargetRepositoryError(
      `Epic '${epic.id}' targetRepositoryId '${epic.targetRepositoryId ?? 'none'}' does not match provided repository '${params.targetRepository.id}'`,
      epic.id,
      params.targetRepository.id
    );
  }
  assertActiveRepositoryForProduct(params.targetRepository, productId, epic.id);

  const selectedAt = params.selectedAt ?? now();
  if (!isValidInstant(selectedAt)) {
    throw new InvalidRoadmapError(`Invalid selectedAt instant: '${String(selectedAt)}'`);
  }

  const pinnedFeatureRefs = buildPinnedFeatureRefs(
    epic.featureMappings.map((m) => ({
      featureId: m.featureId,
      featureRevisionId: m.featureRevisionId,
      featureContentDigest: m.featureContentDigest,
      roleInEpic: m.roleInEpic,
      ...(params.revision.pinnedPriorityRevisionMap[m.featureId] !== undefined
        ? { priorityRevisionId: params.revision.pinnedPriorityRevisionMap[m.featureId] }
        : {}),
      ...(params.revision.pinnedAlignmentRevisionMap?.[m.featureId] !== undefined
        ? { alignmentRevisionId: params.revision.pinnedAlignmentRevisionMap[m.featureId] }
        : {})
    }))
  );

  const rationale =
    params.rationale !== undefined && params.rationale.trim().length > 0
      ? params.rationale.trim()
      : undefined;

  return Object.freeze({
    id: createInitiativeSelectionId(params.id),
    productId,
    initiativeId: createInitiativeId(params.initiativeId),
    originKind: 'roadmap-epic',
    targetRepositoryId: params.targetRepository.id,
    targetRepositorySlug: params.targetRepository.repositorySlug,
    roadmapId: params.revision.roadmapId,
    roadmapRevisionId: params.revision.id,
    roadmapRevisionNumber: params.revision.revisionNumber,
    roadmapContentDigest: params.revision.contentDigest,
    roadmapGraphDigest: params.revision.graphDigest,
    ...(params.roadmapApprovalAuditId !== undefined
      ? { roadmapApprovalAuditId: createRoadmapApprovalAuditId(params.roadmapApprovalAuditId) }
      : {}),
    roadmapEpicId: epic.id,
    roadmapEpicKey: epic.epicKey,
    roadmapEpicTitle: epic.title,
    roadmapEpicOutcome: epic.outcome,
    pinnedFeatureRefs,
    selectedBy: createActorId(params.selectedBy),
    ...(params.selectedByName !== undefined && params.selectedByName.trim().length > 0
      ? { selectedByName: params.selectedByName.trim() }
      : {}),
    selectedByActorType: params.selectedByActorType,
    selectedAt,
    ...(rationale !== undefined ? { rationale } : {})
  });
}

export function createDirectEpicSelectionRecord(params: {
  readonly id: InitiativeSelectionId | string;
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly targetRepository: RegisteredRepository;
  readonly founderIntentSummary: string;
  readonly pinnedFeatureRefs?: readonly {
    readonly featureId: FeatureId | string;
    readonly featureRevisionId: FeatureRevisionId | string;
    readonly featureContentDigest: string;
    readonly roleInEpic: RoadmapFeatureRole;
    readonly priorityRevisionId?: FeaturePriorityRevisionId | string;
    readonly alignmentRevisionId?: FeatureAlignmentRevisionId | string;
  }[];
  readonly selectedBy: ActorId | string;
  readonly selectedByName?: string;
  readonly selectedByActorType: ActorType;
  readonly selectedAt?: Instant;
  readonly rationale?: string;
}): InitiativeSelectionRecord {
  if (params.selectedByActorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(params.selectedByActorType);
  }
  const productId = createProductId(params.productId);
  assertNonLegacyProductScope({ kind: 'product', productId });
  assertActiveRepositoryForProduct(params.targetRepository, productId);

  if (
    typeof params.founderIntentSummary !== 'string' ||
    params.founderIntentSummary.trim().length === 0
  ) {
    throw new InvalidRoadmapError('founderIntentSummary must be a non-empty string');
  }
  const founderIntentSummary = params.founderIntentSummary.trim();
  if (founderIntentSummary.length > 4000) {
    throw new InvalidRoadmapError('founderIntentSummary must not exceed 4000 characters');
  }

  const selectedAt = params.selectedAt ?? now();
  if (!isValidInstant(selectedAt)) {
    throw new InvalidRoadmapError(`Invalid selectedAt instant: '${String(selectedAt)}'`);
  }

  const rationale =
    params.rationale !== undefined && params.rationale.trim().length > 0
      ? params.rationale.trim()
      : undefined;

  return Object.freeze({
    id: createInitiativeSelectionId(params.id),
    productId,
    initiativeId: createInitiativeId(params.initiativeId),
    originKind: 'direct-epic',
    targetRepositoryId: params.targetRepository.id,
    targetRepositorySlug: params.targetRepository.repositorySlug,
    founderIntentSummary,
    pinnedFeatureRefs: buildPinnedFeatureRefs(params.pinnedFeatureRefs ?? []),
    selectedBy: createActorId(params.selectedBy),
    ...(params.selectedByName !== undefined && params.selectedByName.trim().length > 0
      ? { selectedByName: params.selectedByName.trim() }
      : {}),
    selectedByActorType: params.selectedByActorType,
    selectedAt,
    ...(rationale !== undefined ? { rationale } : {})
  });
}

export function reconstructInitiativeSelectionRecord(params: {
  readonly id: InitiativeSelectionId | string;
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly originKind: InitiativeSelectionOriginKind;
  readonly targetRepositoryId: RegisteredRepositoryId | string;
  readonly targetRepositorySlug: string;
  readonly roadmapId?: RoadmapId | string;
  readonly roadmapRevisionId?: RoadmapRevisionId | string;
  readonly roadmapRevisionNumber?: number;
  readonly roadmapContentDigest?: string;
  readonly roadmapGraphDigest?: string;
  readonly roadmapApprovalAuditId?: RoadmapApprovalAuditId | string;
  readonly roadmapEpicId?: RoadmapEpicId | string;
  readonly roadmapEpicKey?: string;
  readonly roadmapEpicTitle?: string;
  readonly roadmapEpicOutcome?: string;
  readonly founderIntentSummary?: string;
  readonly pinnedFeatureRefs: readonly PinnedInitiativeFeatureReference[];
  readonly selectedBy: ActorId | string;
  readonly selectedByName?: string;
  readonly selectedByActorType: ActorType;
  readonly selectedAt: Instant;
  readonly rationale?: string;
}): InitiativeSelectionRecord {
  if (!INITIATIVE_SELECTION_ORIGIN_KINDS.includes(params.originKind)) {
    throw new InvalidRoadmapError(`Invalid originKind '${String(params.originKind)}'`);
  }
  return Object.freeze({
    id: createInitiativeSelectionId(params.id),
    productId: createProductId(params.productId),
    initiativeId: createInitiativeId(params.initiativeId),
    originKind: params.originKind,
    targetRepositoryId: createRegisteredRepositoryId(params.targetRepositoryId),
    targetRepositorySlug: params.targetRepositorySlug,
    ...(params.roadmapId !== undefined ? { roadmapId: createRoadmapId(params.roadmapId) } : {}),
    ...(params.roadmapRevisionId !== undefined
      ? { roadmapRevisionId: createRoadmapRevisionId(params.roadmapRevisionId) }
      : {}),
    ...(params.roadmapRevisionNumber !== undefined
      ? { roadmapRevisionNumber: params.roadmapRevisionNumber }
      : {}),
    ...(params.roadmapContentDigest !== undefined
      ? { roadmapContentDigest: params.roadmapContentDigest }
      : {}),
    ...(params.roadmapGraphDigest !== undefined
      ? { roadmapGraphDigest: params.roadmapGraphDigest }
      : {}),
    ...(params.roadmapApprovalAuditId !== undefined
      ? { roadmapApprovalAuditId: createRoadmapApprovalAuditId(params.roadmapApprovalAuditId) }
      : {}),
    ...(params.roadmapEpicId !== undefined
      ? { roadmapEpicId: createRoadmapEpicId(params.roadmapEpicId) }
      : {}),
    ...(params.roadmapEpicKey !== undefined ? { roadmapEpicKey: params.roadmapEpicKey } : {}),
    ...(params.roadmapEpicTitle !== undefined ? { roadmapEpicTitle: params.roadmapEpicTitle } : {}),
    ...(params.roadmapEpicOutcome !== undefined
      ? { roadmapEpicOutcome: params.roadmapEpicOutcome }
      : {}),
    ...(params.founderIntentSummary !== undefined
      ? { founderIntentSummary: params.founderIntentSummary }
      : {}),
    pinnedFeatureRefs: buildPinnedFeatureRefs(params.pinnedFeatureRefs),
    selectedBy: createActorId(params.selectedBy),
    ...(params.selectedByName !== undefined ? { selectedByName: params.selectedByName } : {}),
    selectedByActorType: params.selectedByActorType,
    selectedAt: params.selectedAt,
    ...(params.rationale !== undefined ? { rationale: params.rationale } : {})
  });
}
