import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type { AuthenticatedActor } from '../identity/AuthenticatedActor.js';
import { LegacyScopeAssignmentError } from '../product/errors.js';
import type { InitiativeId, ProductId, RegisteredRepositoryId } from '../product/ids.js';
import {
  createInitiativeId,
  createProductId,
  createRegisteredRepositoryId
} from '../product/ids.js';
import { isReservedLegacyProductId } from '../product/Scope.js';
import type { ActorId, Instant } from '../requirements/ids.js';
import { createActorId, createInstant, now } from '../requirements/ids.js';
import { sha256Hex } from '../roadmap/sha256.js';
import type {
  ArchitectureNormativeRuleCategory,
  ArchitectureRuleMateriality
} from './ArchitecturePolicy.js';
import {
  ARCHITECTURE_NORMATIVE_RULE_CATEGORIES,
  ARCHITECTURE_RULE_MATERIALITIES,
  canonicalJsonStringify
} from './ArchitecturePolicy.js';
import type { ArchitectureStackConstraints } from './ArchitecturePolicyProfiles.js';
import {
  ArchitecturePolicyCompatibilityError,
  ArchitecturePolicyImmutabilityError,
  ArchitecturePolicyInvalidStateError
} from './errors.js';
import type {
  ArchitecturePolicyExceptionId,
  ArchitecturePolicyId,
  ArchitecturePolicyRevisionId
} from './ids.js';
import {
  createArchitecturePolicyExceptionId,
  createArchitecturePolicyId,
  createArchitecturePolicyRevisionId
} from './ids.js';

export const ARCHITECTURE_EXCEPTION_SCOPE_KINDS = ['repository', 'initiative'] as const;
export type ArchitectureExceptionScopeKind = (typeof ARCHITECTURE_EXCEPTION_SCOPE_KINDS)[number];

export const ARCHITECTURE_EXCEPTION_OVERRIDE_KINDS = [
  'relax-rule',
  'replace-rule',
  'add-rule',
  'stack-override'
] as const;
export type ArchitectureExceptionOverrideKind =
  (typeof ARCHITECTURE_EXCEPTION_OVERRIDE_KINDS)[number];

export const ARCHITECTURE_EXCEPTION_STATUSES = [
  'DRAFT',
  'APPROVED',
  'REVOKED',
  'SUPERSEDED',
  'STALE'
] as const;
export type ArchitectureExceptionStatus = (typeof ARCHITECTURE_EXCEPTION_STATUSES)[number];

export interface ArchitecturePolicyOverrideItem {
  readonly ruleKey: string;
  readonly overrideKind: ArchitectureExceptionOverrideKind;
  readonly category?: ArchitectureNormativeRuleCategory;
  readonly statement: string;
  readonly rationale: string;
  readonly materiality: ArchitectureRuleMateriality;
  readonly stackConstraintsOverride?: ArchitectureStackConstraints;
}

export interface ArchitecturePolicyExceptionApprovalRecord {
  readonly actorId: ActorId;
  readonly actorName: string;
  readonly actorType: 'human';
  readonly approvedAt: Instant;
  readonly rationale: string;
  readonly pinnedExceptionDigest: string;
}

export interface ArchitecturePolicyException {
  readonly id: ArchitecturePolicyExceptionId;
  readonly policyId: ArchitecturePolicyId;
  readonly productId: ProductId;
  readonly basePolicyRevisionId: ArchitecturePolicyRevisionId;
  readonly basePolicyDigest: string;
  readonly scopeKind: ArchitectureExceptionScopeKind;
  readonly repositoryId?: RegisteredRepositoryId;
  readonly initiativeId?: InitiativeId;
  readonly overrides: readonly ArchitecturePolicyOverrideItem[];
  readonly compatibleWithRepositoryExceptionIds?: readonly ArchitecturePolicyExceptionId[];
  readonly supersedesRepositoryRuleKeys?: readonly string[];
  readonly applicabilityNotes: string;
  readonly rationale: string;
  readonly expiresAt?: Instant;
  readonly reviewCondition?: string;
  readonly status: ArchitectureExceptionStatus;
  readonly exceptionDigest: string;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly approval?: ArchitecturePolicyExceptionApprovalRecord;
  readonly revokedAt?: Instant;
  readonly revokedBy?: ActorId;
  readonly revokeRationale?: string;
}

const SHA256_REGEX = /^[a-f0-9]{64}$/;
const PROTECTED_RULE_KEY_PREFIXES = [
  'security.',
  'authority.',
  'human-approval.',
  'untrusted-evidence.',
  'scope-isolation.'
] as const;

const PROTECTED_STATEMENT_PATTERNS = [
  /\bbypass\s+(human\s+)?approval\b/i,
  /\bauto-?approve\b/i,
  /\buntrusted\s+(doc|document|evidence)\s+(can|may)\s+approve\b/i,
  /\bcross-?product\s+access\b/i,
  /\bdisable\s+auth(orization|entication)?\b/i
] as const;

function assertNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ArchitecturePolicyInvalidStateError(`${label} must be a non-empty string`);
  }
  return value.trim();
}

function assertGuardrailsForOverride(item: ArchitecturePolicyOverrideItem): void {
  const keyLower = item.ruleKey.toLowerCase();
  if (item.category === 'security-authority') {
    throw new ArchitecturePolicyCompatibilityError(
      `Architecture policy exceptions cannot override or add rules in protected category 'security-authority' (ruleKey='${item.ruleKey}')`
    );
  }
  if (PROTECTED_RULE_KEY_PREFIXES.some((prefix) => keyLower.startsWith(prefix))) {
    throw new ArchitecturePolicyCompatibilityError(
      `Architecture policy exceptions cannot override protected security/authority rule '${item.ruleKey}'`
    );
  }
  for (const pattern of PROTECTED_STATEMENT_PATTERNS) {
    if (pattern.test(item.statement) || pattern.test(item.rationale)) {
      throw new ArchitecturePolicyCompatibilityError(
        `Architecture policy exception '${item.ruleKey}' cannot weaken security, human approval, or scope-isolation invariants`
      );
    }
  }
}

function normalizeOverrideItems(
  overrides: readonly ArchitecturePolicyOverrideItem[]
): readonly ArchitecturePolicyOverrideItem[] {
  if (!Array.isArray(overrides) || overrides.length === 0) {
    throw new ArchitecturePolicyInvalidStateError(
      'Architecture policy exception must include at least one override item'
    );
  }
  const seenKeys = new Set<string>();
  const normalized: ArchitecturePolicyOverrideItem[] = [];

  for (const item of overrides) {
    const ruleKey = assertNonEmptyString(item.ruleKey, 'override.ruleKey');
    if (seenKeys.has(ruleKey)) {
      throw new ArchitecturePolicyInvalidStateError(
        `Duplicate override ruleKey '${ruleKey}' within the same exception`
      );
    }
    seenKeys.add(ruleKey);

    if (!ARCHITECTURE_EXCEPTION_OVERRIDE_KINDS.includes(item.overrideKind)) {
      throw new ArchitecturePolicyInvalidStateError(
        `Invalid overrideKind '${String(item.overrideKind)}'`
      );
    }
    if (!ARCHITECTURE_RULE_MATERIALITIES.includes(item.materiality)) {
      throw new ArchitecturePolicyInvalidStateError(
        `Invalid override materiality '${String(item.materiality)}'`
      );
    }
    if (
      item.category !== undefined &&
      !ARCHITECTURE_NORMATIVE_RULE_CATEGORIES.includes(item.category)
    ) {
      throw new ArchitecturePolicyInvalidStateError(
        `Invalid override category '${String(item.category)}'`
      );
    }
    if (item.overrideKind === 'add-rule' && item.category === undefined) {
      throw new ArchitecturePolicyInvalidStateError(
        `Override '${ruleKey}' with overrideKind='add-rule' requires category`
      );
    }
    if (item.overrideKind === 'stack-override' && item.stackConstraintsOverride === undefined) {
      throw new ArchitecturePolicyInvalidStateError(
        `Override '${ruleKey}' with overrideKind='stack-override' requires stackConstraintsOverride`
      );
    }

    const statement = assertNonEmptyString(item.statement, `overrides[${ruleKey}].statement`);
    const rationale = assertNonEmptyString(item.rationale, `overrides[${ruleKey}].rationale`);

    const normalizedItem: ArchitecturePolicyOverrideItem = Object.freeze({
      ruleKey,
      overrideKind: item.overrideKind,
      ...(item.category !== undefined ? { category: item.category } : {}),
      statement,
      rationale,
      materiality: item.materiality,
      ...(item.stackConstraintsOverride !== undefined
        ? {
            stackConstraintsOverride: Object.freeze({
              ...(item.stackConstraintsOverride.languages !== undefined
                ? {
                    languages: Object.freeze(
                      item.stackConstraintsOverride.languages.map((s: string) =>
                        assertNonEmptyString(s, 'stackConstraintsOverride.language')
                      )
                    )
                  }
                : {}),
              ...(item.stackConstraintsOverride.frameworks !== undefined
                ? {
                    frameworks: Object.freeze(
                      item.stackConstraintsOverride.frameworks.map((s: string) =>
                        assertNonEmptyString(s, 'stackConstraintsOverride.framework')
                      )
                    )
                  }
                : {}),
              ...(item.stackConstraintsOverride.runtimeConstraints !== undefined
                ? {
                    runtimeConstraints: Object.freeze(
                      item.stackConstraintsOverride.runtimeConstraints.map((s: string) =>
                        assertNonEmptyString(s, 'stackConstraintsOverride.runtimeConstraint')
                      )
                    )
                  }
                : {}),
              ...(item.stackConstraintsOverride.storageConstraints !== undefined
                ? {
                    storageConstraints: Object.freeze(
                      item.stackConstraintsOverride.storageConstraints.map((s: string) =>
                        assertNonEmptyString(s, 'stackConstraintsOverride.storageConstraint')
                      )
                    )
                  }
                : {}),
              ...(item.stackConstraintsOverride.notes !== undefined &&
              item.stackConstraintsOverride.notes.trim().length > 0
                ? { notes: item.stackConstraintsOverride.notes.trim() }
                : {})
            })
          }
        : {})
    });

    assertGuardrailsForOverride(normalizedItem);
    normalized.push(normalizedItem);
  }

  return Object.freeze(normalized);
}

export function computeArchitecturePolicyExceptionDigest(input: {
  readonly policyId: ArchitecturePolicyId;
  readonly productId: ProductId;
  readonly basePolicyRevisionId: ArchitecturePolicyRevisionId;
  readonly basePolicyDigest: string;
  readonly scopeKind: ArchitectureExceptionScopeKind;
  readonly repositoryId?: RegisteredRepositoryId;
  readonly initiativeId?: InitiativeId;
  readonly overrides: readonly ArchitecturePolicyOverrideItem[];
  readonly compatibleWithRepositoryExceptionIds?: readonly ArchitecturePolicyExceptionId[];
  readonly supersedesRepositoryRuleKeys?: readonly string[];
  readonly expiresAt?: Instant;
}): string {
  return sha256Hex(
    canonicalJsonStringify({
      policyId: input.policyId,
      productId: input.productId,
      basePolicyRevisionId: input.basePolicyRevisionId,
      basePolicyDigest: input.basePolicyDigest,
      scopeKind: input.scopeKind,
      repositoryId: input.repositoryId,
      initiativeId: input.initiativeId,
      overrides: input.overrides,
      compatibleWithRepositoryExceptionIds: input.compatibleWithRepositoryExceptionIds,
      supersedesRepositoryRuleKeys: input.supersedesRepositoryRuleKeys,
      expiresAt: input.expiresAt
    })
  );
}

export interface CreateArchitecturePolicyExceptionParams {
  readonly id: ArchitecturePolicyExceptionId | string;
  readonly policyId: ArchitecturePolicyId | string;
  readonly productId: ProductId | string;
  readonly basePolicyRevisionId: ArchitecturePolicyRevisionId | string;
  readonly basePolicyDigest: string;
  readonly scopeKind: ArchitectureExceptionScopeKind;
  readonly repositoryId?: RegisteredRepositoryId | string;
  readonly initiativeId?: InitiativeId | string;
  readonly overrides: readonly ArchitecturePolicyOverrideItem[];
  readonly compatibleWithRepositoryExceptionIds?: readonly (
    ArchitecturePolicyExceptionId | string
  )[];
  readonly supersedesRepositoryRuleKeys?: readonly string[];
  readonly applicabilityNotes: string;
  readonly rationale: string;
  readonly expiresAt?: Instant | string;
  readonly reviewCondition?: string;
  readonly createdBy: ActorId | string;
  readonly createdAt?: Instant;
}

export function createArchitecturePolicyException(
  params: CreateArchitecturePolicyExceptionParams
): ArchitecturePolicyException {
  const id = createArchitecturePolicyExceptionId(params.id);
  const policyId = createArchitecturePolicyId(params.policyId);
  const productId = createProductId(params.productId);
  if (isReservedLegacyProductId(productId)) {
    throw new LegacyScopeAssignmentError(
      `Architecture policy exceptions cannot be scoped to legacy product '${productId}'`
    );
  }
  const basePolicyRevisionId = createArchitecturePolicyRevisionId(params.basePolicyRevisionId);
  const basePolicyDigest = assertNonEmptyString(params.basePolicyDigest, 'basePolicyDigest');
  if (!SHA256_REGEX.test(basePolicyDigest)) {
    throw new ArchitecturePolicyInvalidStateError(
      'basePolicyDigest must be a 64-character lowercase SHA-256 hex string'
    );
  }

  if (!ARCHITECTURE_EXCEPTION_SCOPE_KINDS.includes(params.scopeKind)) {
    throw new ArchitecturePolicyInvalidStateError(
      `Invalid exception scopeKind '${String(params.scopeKind)}'`
    );
  }

  const repositoryId =
    params.repositoryId !== undefined
      ? createRegisteredRepositoryId(params.repositoryId)
      : undefined;
  const initiativeId =
    params.initiativeId !== undefined ? createInitiativeId(params.initiativeId) : undefined;

  if (params.scopeKind === 'repository') {
    if (!repositoryId) {
      throw new ArchitecturePolicyInvalidStateError(
        "Repository-scoped exception requires 'repositoryId'"
      );
    }
    if (initiativeId !== undefined) {
      throw new ArchitecturePolicyCompatibilityError(
        "Repository-scoped exception must not specify 'initiativeId'"
      );
    }
    if (
      (params.compatibleWithRepositoryExceptionIds &&
        params.compatibleWithRepositoryExceptionIds.length > 0) ||
      (params.supersedesRepositoryRuleKeys && params.supersedesRepositoryRuleKeys.length > 0)
    ) {
      throw new ArchitecturePolicyCompatibilityError(
        'Repository-scoped exceptions cannot declare compatibleWithRepositoryExceptionIds or supersedesRepositoryRuleKeys'
      );
    }
  } else {
    if (!initiativeId) {
      throw new ArchitecturePolicyInvalidStateError(
        "Initiative-scoped exception requires 'initiativeId'"
      );
    }
  }

  const compatibleWithRepositoryExceptionIds =
    params.compatibleWithRepositoryExceptionIds &&
    params.compatibleWithRepositoryExceptionIds.length > 0
      ? Object.freeze(
          params.compatibleWithRepositoryExceptionIds.map((eid) =>
            createArchitecturePolicyExceptionId(eid)
          )
        )
      : undefined;

  const supersedesRepositoryRuleKeys =
    params.supersedesRepositoryRuleKeys && params.supersedesRepositoryRuleKeys.length > 0
      ? Object.freeze(
          params.supersedesRepositoryRuleKeys.map((key) =>
            assertNonEmptyString(key, 'supersedesRepositoryRuleKey')
          )
        )
      : undefined;

  const overrides = normalizeOverrideItems(params.overrides);
  const applicabilityNotes = assertNonEmptyString(
    params.applicabilityNotes,
    'exception.applicabilityNotes'
  );
  const rationale = assertNonEmptyString(params.rationale, 'exception.rationale');
  const expiresAt = params.expiresAt ? createInstant(params.expiresAt) : undefined;
  const reviewCondition =
    params.reviewCondition && params.reviewCondition.trim().length > 0
      ? params.reviewCondition.trim()
      : undefined;
  const createdBy = createActorId(params.createdBy);
  const createdAt = params.createdAt ? createInstant(params.createdAt) : now();

  const exceptionDigest = computeArchitecturePolicyExceptionDigest({
    policyId,
    productId,
    basePolicyRevisionId,
    basePolicyDigest,
    scopeKind: params.scopeKind,
    repositoryId,
    initiativeId,
    overrides,
    compatibleWithRepositoryExceptionIds,
    supersedesRepositoryRuleKeys,
    expiresAt
  });

  return Object.freeze({
    id,
    policyId,
    productId,
    basePolicyRevisionId,
    basePolicyDigest,
    scopeKind: params.scopeKind,
    ...(repositoryId ? { repositoryId } : {}),
    ...(initiativeId ? { initiativeId } : {}),
    overrides,
    ...(compatibleWithRepositoryExceptionIds ? { compatibleWithRepositoryExceptionIds } : {}),
    ...(supersedesRepositoryRuleKeys ? { supersedesRepositoryRuleKeys } : {}),
    applicabilityNotes,
    rationale,
    ...(expiresAt ? { expiresAt } : {}),
    ...(reviewCondition ? { reviewCondition } : {}),
    status: 'DRAFT',
    exceptionDigest,
    createdBy,
    createdAt
  });
}

export function approveArchitecturePolicyException(
  exception: ArchitecturePolicyException,
  params: {
    readonly actor: AuthenticatedActor;
    readonly rationale: string;
    readonly expectedExceptionDigest?: string;
    readonly approvedAt?: Instant;
  }
): ArchitecturePolicyException {
  if (params.actor.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      'Approving a scoped architecture policy exception requires an authenticated human actor.'
    );
  }
  if (exception.status !== 'DRAFT') {
    throw new ArchitecturePolicyImmutabilityError(
      `Only DRAFT exceptions can be approved; exception '${exception.id}' is '${exception.status}'`
    );
  }
  const rationale = assertNonEmptyString(params.rationale, 'exceptionApproval.rationale');
  if (
    params.expectedExceptionDigest !== undefined &&
    params.expectedExceptionDigest !== exception.exceptionDigest
  ) {
    throw new ArchitecturePolicyImmutabilityError(
      `Expected exceptionDigest '${params.expectedExceptionDigest}' does not match '${exception.exceptionDigest}'`
    );
  }

  const approvedAt = params.approvedAt ? createInstant(params.approvedAt) : now();
  return Object.freeze({
    ...exception,
    status: 'APPROVED',
    approval: Object.freeze({
      actorId: params.actor.id,
      actorName: params.actor.name,
      actorType: 'human',
      approvedAt,
      rationale,
      pinnedExceptionDigest: exception.exceptionDigest
    })
  });
}

export function revokeArchitecturePolicyException(
  exception: ArchitecturePolicyException,
  params: {
    readonly actor: AuthenticatedActor;
    readonly rationale: string;
    readonly revokedAt?: Instant;
  }
): ArchitecturePolicyException {
  if (params.actor.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      'Revoking a scoped architecture policy exception requires an authenticated human actor.'
    );
  }
  if (exception.status === 'REVOKED') {
    throw new ArchitecturePolicyInvalidStateError(`Exception '${exception.id}' is already REVOKED`);
  }
  const rationale = assertNonEmptyString(params.rationale, 'exceptionRevoke.rationale');
  const revokedAt = params.revokedAt ? createInstant(params.revokedAt) : now();

  return Object.freeze({
    ...exception,
    status: 'REVOKED',
    revokedAt,
    revokedBy: params.actor.id,
    revokeRationale: rationale
  });
}

export function markArchitecturePolicyExceptionStale(
  exception: ArchitecturePolicyException
): ArchitecturePolicyException {
  if (exception.status === 'STALE' || exception.status === 'REVOKED') {
    return exception;
  }
  return Object.freeze({
    ...exception,
    status: 'STALE'
  });
}
