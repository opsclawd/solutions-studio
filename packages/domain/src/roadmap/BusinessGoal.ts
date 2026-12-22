import type { ActorId, Instant } from '../requirements/ids.js';
import type { EvidenceReference } from '../requirements/EvidenceReference.js';
import { createEvidenceReference } from '../requirements/EvidenceReference.js';
import type { ActorType } from '../identity/AuthenticatedActor.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type { ProductId } from '../product/ids.js';
import type { ProductScope } from '../product/Scope.js';
import { assertNonLegacyProductScope } from './FeatureInventory.js';
import type { BusinessGoalId } from './ids.js';
import { createBusinessGoalId } from './ids.js';
import { InvalidBusinessGoalError } from './errors.js';

export const BUSINESS_GOAL_IMPORTANCES = ['primary', 'secondary', 'supporting'] as const;
export type BusinessGoalImportance = (typeof BUSINESS_GOAL_IMPORTANCES)[number];

export const BUSINESS_GOAL_LIFECYCLE_STATES = ['active', 'archived'] as const;
export type BusinessGoalLifecycleState = (typeof BUSINESS_GOAL_LIFECYCLE_STATES)[number];

export const MAX_BUSINESS_GOAL_TITLE_LENGTH = 200;
export const MAX_BUSINESS_GOAL_DESCRIPTION_LENGTH = 2000;
export const MAX_BUSINESS_GOAL_OUTCOME_LENGTH = 1000;
export const MAX_BUSINESS_GOAL_CONSTRAINT_LENGTH = 500;

export interface ProductBusinessGoal {
  readonly id: BusinessGoalId;
  readonly scope: ProductScope;
  readonly productId: ProductId;
  readonly title: string;
  readonly description: string;
  readonly targetOutcome: string;
  readonly importance: BusinessGoalImportance;
  readonly rank: number;
  readonly explicitConstraints: readonly string[];
  readonly sourceEvidenceRef?: EvidenceReference;
  readonly lifecycleState: BusinessGoalLifecycleState;
  readonly version: number;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedBy: ActorId;
  readonly updatedAt: Instant;
  readonly archivedAt?: Instant;
  readonly archivedBy?: ActorId;
  readonly archiveRationale?: string;
}

export interface CreateProductBusinessGoalParams {
  readonly id: BusinessGoalId | string;
  readonly scope: ProductScope;
  readonly title: string;
  readonly description: string;
  readonly targetOutcome: string;
  readonly importance: BusinessGoalImportance;
  readonly rank: number;
  readonly explicitConstraints?: readonly string[];
  readonly sourceEvidenceRef?: EvidenceReference;
  readonly actorId: ActorId;
  readonly actorType: ActorType;
  readonly now: Instant;
}

export interface UpdateProductBusinessGoalParams {
  readonly title?: string;
  readonly description?: string;
  readonly targetOutcome?: string;
  readonly importance?: BusinessGoalImportance;
  readonly rank?: number;
  readonly explicitConstraints?: readonly string[];
  readonly sourceEvidenceRef?: EvidenceReference | null;
  readonly actorId: ActorId;
  readonly actorType: ActorType;
  readonly now: Instant;
}

export interface ArchiveProductBusinessGoalParams {
  readonly actorId: ActorId;
  readonly actorType: ActorType;
  readonly rationale?: string;
  readonly now: Instant;
}

function requireText(value: unknown, fieldName: string, maxLength: number): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new InvalidBusinessGoalError(`${fieldName} must be a non-empty string`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new InvalidBusinessGoalError(
      `${fieldName} exceeds maximum length of ${maxLength} characters`
    );
  }
  return trimmed;
}

function normalizeConstraints(constraints: readonly string[] | undefined): readonly string[] {
  if (!constraints) {
    return Object.freeze([]);
  }
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const item of constraints) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (trimmed.length === 0) continue;
    if (trimmed.length > MAX_BUSINESS_GOAL_CONSTRAINT_LENGTH) {
      throw new InvalidBusinessGoalError(
        `explicitConstraint exceeds maximum length of ${MAX_BUSINESS_GOAL_CONSTRAINT_LENGTH} characters`
      );
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      normalized.push(trimmed);
    }
  }
  return Object.freeze(normalized);
}

function assertPositiveRank(rank: number): number {
  if (!Number.isInteger(rank) || rank < 1) {
    throw new InvalidBusinessGoalError('BusinessGoal.rank must be an integer >= 1');
  }
  return rank;
}

export function createProductBusinessGoal(
  params: CreateProductBusinessGoalParams
): ProductBusinessGoal {
  if (params.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      `Creating a product business goal requires a human actor, received '${params.actorType}'`
    );
  }

  const id = createBusinessGoalId(params.id);
  const scope = assertNonLegacyProductScope(params.scope);
  const title = requireText(params.title, 'title', MAX_BUSINESS_GOAL_TITLE_LENGTH);
  const description = requireText(
    params.description,
    'description',
    MAX_BUSINESS_GOAL_DESCRIPTION_LENGTH
  );
  const targetOutcome = requireText(
    params.targetOutcome,
    'targetOutcome',
    MAX_BUSINESS_GOAL_OUTCOME_LENGTH
  );

  if (!BUSINESS_GOAL_IMPORTANCES.includes(params.importance)) {
    throw new InvalidBusinessGoalError(
      `Invalid BusinessGoalImportance: '${String(params.importance)}'`
    );
  }

  const rank = assertPositiveRank(params.rank);
  const explicitConstraints = normalizeConstraints(params.explicitConstraints);
  const sourceEvidenceRef =
    params.sourceEvidenceRef !== undefined
      ? createEvidenceReference(
          params.sourceEvidenceRef.sourceRevisionId,
          params.sourceEvidenceRef.locator
        )
      : undefined;

  return Object.freeze({
    id,
    scope,
    productId: scope.productId,
    title,
    description,
    targetOutcome,
    importance: params.importance,
    rank,
    explicitConstraints,
    ...(sourceEvidenceRef !== undefined ? { sourceEvidenceRef } : {}),
    lifecycleState: 'active',
    version: 1,
    createdBy: params.actorId,
    createdAt: params.now,
    updatedBy: params.actorId,
    updatedAt: params.now
  });
}

export function updateProductBusinessGoal(
  goal: ProductBusinessGoal,
  params: UpdateProductBusinessGoalParams
): ProductBusinessGoal {
  if (params.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      `Updating a product business goal requires a human actor, received '${params.actorType}'`
    );
  }
  if (goal.lifecycleState === 'archived') {
    throw new InvalidBusinessGoalError(`Cannot update archived business goal '${goal.id}'`);
  }

  const title =
    params.title !== undefined
      ? requireText(params.title, 'title', MAX_BUSINESS_GOAL_TITLE_LENGTH)
      : goal.title;
  const description =
    params.description !== undefined
      ? requireText(params.description, 'description', MAX_BUSINESS_GOAL_DESCRIPTION_LENGTH)
      : goal.description;
  const targetOutcome =
    params.targetOutcome !== undefined
      ? requireText(params.targetOutcome, 'targetOutcome', MAX_BUSINESS_GOAL_OUTCOME_LENGTH)
      : goal.targetOutcome;
  const importance = params.importance ?? goal.importance;
  if (!BUSINESS_GOAL_IMPORTANCES.includes(importance)) {
    throw new InvalidBusinessGoalError(`Invalid BusinessGoalImportance: '${String(importance)}'`);
  }
  const rank = params.rank !== undefined ? assertPositiveRank(params.rank) : goal.rank;
  const explicitConstraints =
    params.explicitConstraints !== undefined
      ? normalizeConstraints(params.explicitConstraints)
      : goal.explicitConstraints;

  const sourceEvidenceRef =
    params.sourceEvidenceRef === null
      ? undefined
      : params.sourceEvidenceRef !== undefined
        ? createEvidenceReference(
            params.sourceEvidenceRef.sourceRevisionId,
            params.sourceEvidenceRef.locator
          )
        : goal.sourceEvidenceRef;

  return Object.freeze({
    ...goal,
    title,
    description,
    targetOutcome,
    importance,
    rank,
    explicitConstraints,
    ...(sourceEvidenceRef !== undefined ? { sourceEvidenceRef } : { sourceEvidenceRef: undefined }),
    version: goal.version + 1,
    updatedBy: params.actorId,
    updatedAt: params.now
  });
}

export function archiveProductBusinessGoal(
  goal: ProductBusinessGoal,
  params: ArchiveProductBusinessGoalParams
): ProductBusinessGoal {
  if (params.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      `Archiving a product business goal requires a human actor, received '${params.actorType}'`
    );
  }
  if (goal.lifecycleState === 'archived') {
    throw new InvalidBusinessGoalError(`Business goal '${goal.id}' is already archived`);
  }

  const archiveRationale =
    params.rationale !== undefined && params.rationale.trim().length > 0
      ? requireText(params.rationale, 'rationale', MAX_BUSINESS_GOAL_CONSTRAINT_LENGTH)
      : undefined;

  return Object.freeze({
    ...goal,
    lifecycleState: 'archived',
    version: goal.version + 1,
    updatedBy: params.actorId,
    updatedAt: params.now,
    archivedAt: params.now,
    archivedBy: params.actorId,
    ...(archiveRationale !== undefined ? { archiveRationale } : {})
  });
}
