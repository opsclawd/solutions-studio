import type { InitiativeId, ProductId, RegisteredRepositoryId } from '../product/ids.js';
import type { ActorId, Instant } from '../requirements/ids.js';
import { sha256Hex } from '../roadmap/sha256.js';
import type {
  ArchitectureCompositionRoot,
  ArchitectureCrossModuleInteractions,
  ArchitectureDependencyDirection,
  ArchitectureDomainPurity,
  ArchitectureNormativeRuleCategory,
  ArchitectureObservedEvidenceRef,
  ArchitecturePolicyApplicability,
  ArchitecturePolicyProfileKind,
  ArchitecturePolicyRevision,
  ArchitectureRuleMateriality,
  ArchitectureTargetMode,
  ArchitectureTestAndValidationObligations,
  ProductArchitecturePolicy
} from './ArchitecturePolicy.js';
import { canonicalJsonStringify } from './ArchitecturePolicy.js';
import type { ArchitecturePolicyException } from './ArchitecturePolicyException.js';
import type {
  ArchitectureComposableDecisions,
  ArchitectureStackConstraints
} from './ArchitecturePolicyProfiles.js';
import type {
  ArchitecturePolicyExceptionId,
  ArchitecturePolicyId,
  ArchitecturePolicyRevisionId
} from './ids.js';

export const EFFECTIVE_ARCHITECTURE_POLICY_BLOCKER_CODES = [
  'MISSING_APPROVED_ARCHITECTURE_POLICY',
  'INAPPLICABLE_ARCHITECTURE_POLICY',
  'INVALID_OR_STALE_POLICY_EXCEPTION',
  'ARCHITECTURE_POLICY_CONFLICT'
] as const;

export type EffectiveArchitecturePolicyBlockerCode =
  (typeof EFFECTIVE_ARCHITECTURE_POLICY_BLOCKER_CODES)[number];

export interface EffectiveArchitecturePolicyBlocker {
  readonly code: EffectiveArchitecturePolicyBlockerCode;
  readonly message: string;
  readonly policyId?: ArchitecturePolicyId;
  readonly policyRevisionId?: ArchitecturePolicyRevisionId;
  readonly exceptionIds?: readonly ArchitecturePolicyExceptionId[];
  readonly conflictingRuleKeys?: readonly string[];
}

export interface ResolvedArchitectureRuleProvenance {
  readonly sourceKind: 'base-policy' | 'repository-exception' | 'initiative-exception';
  readonly sourceId: string;
  readonly overrideKind?: 'relax-rule' | 'replace-rule' | 'add-rule';
  readonly previousSourceKind?: 'base-policy' | 'repository-exception';
  readonly previousSourceId?: string;
  readonly relaxedFromStatement?: string;
}

export interface ResolvedArchitectureNormativeRule {
  readonly key: string;
  readonly category: ArchitectureNormativeRuleCategory;
  readonly statement: string;
  readonly rationale: string;
  readonly materiality: ArchitectureRuleMateriality;
  readonly provenance: ResolvedArchitectureRuleProvenance;
}

export interface ResolvedStackConstraintsProvenanceEntry {
  readonly sourceKind: 'base-policy' | 'repository-exception' | 'initiative-exception';
  readonly sourceId: string;
  readonly fieldsApplied: readonly (
    'languages' | 'frameworks' | 'runtimeConstraints' | 'storageConstraints' | 'notes'
  )[];
}

export interface ResolvedStackConstraints {
  readonly effective: ArchitectureStackConstraints;
  readonly provenance: readonly ResolvedStackConstraintsProvenanceEntry[];
}

export interface AppliedArchitecturePolicyExceptionSummary {
  readonly exceptionId: ArchitecturePolicyExceptionId;
  readonly scopeKind: 'repository' | 'initiative';
  readonly exceptionDigest: string;
  readonly approvedBy: ActorId;
  readonly approvedAt: Instant;
  readonly expiresAt?: Instant;
}

export interface ResolvedEffectiveArchitecturePolicy {
  readonly status: 'resolved' | 'missing-approval' | 'blocked';
  readonly productId: ProductId;
  readonly initiativeId?: InitiativeId;
  readonly repositoryId?: RegisteredRepositoryId;
  readonly targetMode?: ArchitectureTargetMode;
  readonly evaluatedAt: Instant;
  readonly basePolicy?: {
    readonly policyId: ArchitecturePolicyId;
    readonly policyRevisionId: ArchitecturePolicyRevisionId;
    readonly revisionNumber: number;
    readonly policyDigest: string;
    readonly profileKind: ArchitecturePolicyProfileKind;
    readonly authorityClassification: 'founder-approved-policy';
    readonly approvedBy: ActorId;
    readonly approvedAt: Instant;
    readonly applicability: ArchitecturePolicyApplicability;
  };
  readonly appliedExceptions: readonly AppliedArchitecturePolicyExceptionSummary[];
  readonly effectiveDecisions?: ArchitectureComposableDecisions;
  readonly resolvedStackConstraints?: ResolvedStackConstraints;
  readonly effectiveNormativeRules?: readonly ResolvedArchitectureNormativeRule[];
  readonly dependencyDirection?: ArchitectureDependencyDirection;
  readonly allowedCrossModuleInteractions?: ArchitectureCrossModuleInteractions;
  readonly domainPurity?: ArchitectureDomainPurity;
  readonly compositionRoot?: ArchitectureCompositionRoot;
  readonly testAndValidationObligations?: ArchitectureTestAndValidationObligations;
  readonly explicitNonGoals?: readonly string[];
  readonly observedEvidence?: ArchitectureObservedEvidenceRef;
  readonly effectivePolicyDigest?: string;
  readonly blockers: readonly EffectiveArchitecturePolicyBlocker[];
}

export interface ResolveEffectiveArchitecturePolicyInput {
  readonly productId: ProductId;
  readonly target: {
    readonly mode?: ArchitectureTargetMode;
    readonly repositoryId?: RegisteredRepositoryId;
  };
  readonly initiativeId?: InitiativeId;
  readonly policy: ProductArchitecturePolicy | undefined;
  readonly revisions: readonly ArchitecturePolicyRevision[];
  readonly exceptions: readonly ArchitecturePolicyException[];
  readonly now: Instant;
}

function mergeStackConstraints(
  base: ArchitectureStackConstraints | undefined,
  override: ArchitectureStackConstraints
): {
  readonly merged: ArchitectureStackConstraints;
  readonly fieldsApplied: readonly (
    'languages' | 'frameworks' | 'runtimeConstraints' | 'storageConstraints' | 'notes'
  )[];
} {
  const fieldsApplied: (
    'languages' | 'frameworks' | 'runtimeConstraints' | 'storageConstraints' | 'notes'
  )[] = [];
  if (override.languages !== undefined) fieldsApplied.push('languages');
  if (override.frameworks !== undefined) fieldsApplied.push('frameworks');
  if (override.runtimeConstraints !== undefined) fieldsApplied.push('runtimeConstraints');
  if (override.storageConstraints !== undefined) fieldsApplied.push('storageConstraints');
  if (override.notes !== undefined) fieldsApplied.push('notes');

  const merged: ArchitectureStackConstraints = Object.freeze({
    ...(override.languages !== undefined
      ? { languages: override.languages }
      : base?.languages !== undefined
        ? { languages: base.languages }
        : {}),
    ...(override.frameworks !== undefined
      ? { frameworks: override.frameworks }
      : base?.frameworks !== undefined
        ? { frameworks: base.frameworks }
        : {}),
    ...(override.runtimeConstraints !== undefined
      ? { runtimeConstraints: override.runtimeConstraints }
      : base?.runtimeConstraints !== undefined
        ? { runtimeConstraints: base.runtimeConstraints }
        : {}),
    ...(override.storageConstraints !== undefined
      ? { storageConstraints: override.storageConstraints }
      : base?.storageConstraints !== undefined
        ? { storageConstraints: base.storageConstraints }
        : {}),
    ...(override.notes !== undefined
      ? { notes: override.notes }
      : base?.notes !== undefined
        ? { notes: base.notes }
        : {})
  });

  return { merged, fieldsApplied: Object.freeze(fieldsApplied) };
}

function stackConstraintsConflict(
  a: ArchitectureStackConstraints,
  b: ArchitectureStackConstraints
): boolean {
  return (
    (a.languages !== undefined && b.languages !== undefined) ||
    (a.frameworks !== undefined && b.frameworks !== undefined) ||
    (a.runtimeConstraints !== undefined && b.runtimeConstraints !== undefined) ||
    (a.storageConstraints !== undefined && b.storageConstraints !== undefined)
  );
}

export function resolveEffectiveArchitecturePolicy(
  input: ResolveEffectiveArchitecturePolicyInput
): ResolvedEffectiveArchitecturePolicy {
  const { productId, target, initiativeId, policy, revisions, exceptions, now } = input;

  if (!policy || policy.productId !== productId || policy.lifecycleState !== 'ACTIVE') {
    return Object.freeze({
      status: 'missing-approval',
      productId,
      ...(initiativeId ? { initiativeId } : {}),
      ...(target.repositoryId ? { repositoryId: target.repositoryId } : {}),
      ...(target.mode ? { targetMode: target.mode } : {}),
      evaluatedAt: now,
      appliedExceptions: Object.freeze([]),
      blockers: Object.freeze([
        Object.freeze({
          code: 'MISSING_APPROVED_ARCHITECTURE_POLICY',
          message:
            'No active approved product architecture policy exists for this product. Select and approve a policy before compilation.'
        })
      ])
    });
  }

  const activeRevision = policy.activeApprovedRevisionId
    ? revisions.find(
        (rev) =>
          rev.id === policy.activeApprovedRevisionId &&
          rev.policyId === policy.id &&
          rev.productId === productId &&
          rev.status === 'APPROVED' &&
          rev.approval?.actorType === 'human'
      )
    : undefined;

  if (!activeRevision || !activeRevision.approval) {
    return Object.freeze({
      status: 'missing-approval',
      productId,
      ...(initiativeId ? { initiativeId } : {}),
      ...(target.repositoryId ? { repositoryId: target.repositoryId } : {}),
      ...(target.mode ? { targetMode: target.mode } : {}),
      evaluatedAt: now,
      appliedExceptions: Object.freeze([]),
      blockers: Object.freeze([
        Object.freeze({
          code: 'MISSING_APPROVED_ARCHITECTURE_POLICY',
          message: `Product architecture policy '${policy.id}' has no active founder-approved revision.`,
          policyId: policy.id
        })
      ])
    });
  }

  const basePolicySummary = Object.freeze({
    policyId: policy.id,
    policyRevisionId: activeRevision.id,
    revisionNumber: activeRevision.revisionNumber,
    policyDigest: activeRevision.policyDigest,
    profileKind: activeRevision.profileKind,
    authorityClassification: 'founder-approved-policy' as const,
    approvedBy: activeRevision.approval.actorId,
    approvedAt: activeRevision.approval.approvedAt,
    applicability: activeRevision.specification.applicability
  });

  const blockers: EffectiveArchitecturePolicyBlocker[] = [];

  // Applicability check
  const { applicability } = activeRevision.specification;
  if (target.mode !== undefined && !applicability.targetModes.includes(target.mode)) {
    blockers.push(
      Object.freeze({
        code: 'INAPPLICABLE_ARCHITECTURE_POLICY',
        message: `Approved architecture policy revision '${activeRevision.id}' applies only to [${applicability.targetModes.join(', ')}] and is inapplicable to target mode '${target.mode}'.`,
        policyId: policy.id,
        policyRevisionId: activeRevision.id
      })
    );
  }
  if (
    applicability.appliesToRepositoryIds !== undefined &&
    applicability.appliesToRepositoryIds.length > 0
  ) {
    if (
      target.repositoryId === undefined ||
      !applicability.appliesToRepositoryIds.includes(target.repositoryId)
    ) {
      blockers.push(
        Object.freeze({
          code: 'INAPPLICABLE_ARCHITECTURE_POLICY',
          message: `Approved architecture policy revision '${activeRevision.id}' is scoped to specific repositories and does not apply to repository '${target.repositoryId ?? 'none'}'.`,
          policyId: policy.id,
          policyRevisionId: activeRevision.id
        })
      );
    }
  }

  // Filter exceptions belonging to this product/policy and matching target scope
  const scopedExceptions = exceptions.filter((exc) => {
    if (exc.productId !== productId || exc.policyId !== policy.id) {
      return false;
    }
    if (exc.scopeKind === 'repository') {
      return target.repositoryId !== undefined && exc.repositoryId === target.repositoryId;
    }
    // initiative scope
    if (initiativeId === undefined || exc.initiativeId !== initiativeId) {
      return false;
    }
    if (exc.repositoryId !== undefined && exc.repositoryId !== target.repositoryId) {
      return false;
    }
    return true;
  });

  const validRepoExceptions: ArchitecturePolicyException[] = [];
  const validInitExceptions: ArchitecturePolicyException[] = [];

  for (const exc of scopedExceptions) {
    if (exc.status !== 'APPROVED' || !exc.approval || exc.approval.actorType !== 'human') {
      if (exc.status === 'STALE') {
        blockers.push(
          Object.freeze({
            code: 'INVALID_OR_STALE_POLICY_EXCEPTION',
            message: `Scoped architecture policy exception '${exc.id}' is STALE and cannot be applied.`,
            policyId: policy.id,
            policyRevisionId: activeRevision.id,
            exceptionIds: Object.freeze([exc.id])
          })
        );
      }
      continue;
    }

    if (
      exc.basePolicyRevisionId !== activeRevision.id ||
      exc.basePolicyDigest !== activeRevision.policyDigest
    ) {
      blockers.push(
        Object.freeze({
          code: 'INVALID_OR_STALE_POLICY_EXCEPTION',
          message: `Approved exception '${exc.id}' is pinned to policy revision '${exc.basePolicyRevisionId}' (${exc.basePolicyDigest.slice(0, 8)}), which no longer matches active revision '${activeRevision.id}' (${activeRevision.policyDigest.slice(0, 8)}).`,
          policyId: policy.id,
          policyRevisionId: activeRevision.id,
          exceptionIds: Object.freeze([exc.id])
        })
      );
      continue;
    }

    if (exc.expiresAt !== undefined && exc.expiresAt <= now) {
      blockers.push(
        Object.freeze({
          code: 'INVALID_OR_STALE_POLICY_EXCEPTION',
          message: `Approved exception '${exc.id}' expired at '${exc.expiresAt}' and must be renewed or revoked before compilation.`,
          policyId: policy.id,
          policyRevisionId: activeRevision.id,
          exceptionIds: Object.freeze([exc.id])
        })
      );
      continue;
    }

    if (exc.scopeKind === 'repository') {
      validRepoExceptions.push(exc);
    } else {
      validInitExceptions.push(exc);
    }
  }

  // Deterministic ordering
  validRepoExceptions.sort((a, b) => a.id.localeCompare(b.id));
  validInitExceptions.sort((a, b) => a.id.localeCompare(b.id));

  // Build rule map from base policy
  const ruleMap = new Map<string, ResolvedArchitectureNormativeRule>();
  const ruleOrder: string[] = [];
  for (const baseRule of activeRevision.specification.normativeRules) {
    ruleOrder.push(baseRule.key);
    ruleMap.set(
      baseRule.key,
      Object.freeze({
        key: baseRule.key,
        category: baseRule.category,
        statement: baseRule.statement,
        rationale: baseRule.rationale,
        materiality: baseRule.materiality,
        provenance: Object.freeze({
          sourceKind: 'base-policy',
          sourceId: activeRevision.id
        })
      })
    );
  }

  let effectiveStack: ArchitectureStackConstraints | undefined =
    activeRevision.specification.decisions.stackConstraints;
  const stackProvenance: ResolvedStackConstraintsProvenanceEntry[] = [];
  if (effectiveStack !== undefined) {
    const fields: (
      'languages' | 'frameworks' | 'runtimeConstraints' | 'storageConstraints' | 'notes'
    )[] = [];
    if (effectiveStack.languages !== undefined) fields.push('languages');
    if (effectiveStack.frameworks !== undefined) fields.push('frameworks');
    if (effectiveStack.runtimeConstraints !== undefined) fields.push('runtimeConstraints');
    if (effectiveStack.storageConstraints !== undefined) fields.push('storageConstraints');
    if (effectiveStack.notes !== undefined) fields.push('notes');
    stackProvenance.push(
      Object.freeze({
        sourceKind: 'base-policy',
        sourceId: activeRevision.id,
        fieldsApplied: Object.freeze(fields)
      })
    );
  }

  // Track same-scope collisions and repository-layer winners for cross-scope compatibility
  const repoRuleOwners = new Map<string, ArchitecturePolicyException>();
  const repoStackOwners: ArchitecturePolicyException[] = [];

  for (const repoExc of validRepoExceptions) {
    for (const item of repoExc.overrides) {
      if (item.overrideKind === 'stack-override' && item.stackConstraintsOverride) {
        const conflictingPrev = repoStackOwners.find((prev) =>
          prev.overrides.some(
            (o) =>
              o.overrideKind === 'stack-override' &&
              o.stackConstraintsOverride !== undefined &&
              stackConstraintsConflict(o.stackConstraintsOverride, item.stackConstraintsOverride!)
          )
        );
        if (conflictingPrev) {
          blockers.push(
            Object.freeze({
              code: 'ARCHITECTURE_POLICY_CONFLICT',
              message: `Repository-scoped exceptions '${conflictingPrev.id}' and '${repoExc.id}' have conflicting stack overrides.`,
              policyId: policy.id,
              policyRevisionId: activeRevision.id,
              exceptionIds: Object.freeze([conflictingPrev.id, repoExc.id]),
              conflictingRuleKeys: Object.freeze([item.ruleKey])
            })
          );
          continue;
        }
        repoStackOwners.push(repoExc);
        const { merged, fieldsApplied } = mergeStackConstraints(
          effectiveStack,
          item.stackConstraintsOverride
        );
        effectiveStack = merged;
        stackProvenance.push(
          Object.freeze({
            sourceKind: 'repository-exception',
            sourceId: repoExc.id,
            fieldsApplied
          })
        );
        continue;
      }

      const existingRepoOwner = repoRuleOwners.get(item.ruleKey);
      if (existingRepoOwner) {
        blockers.push(
          Object.freeze({
            code: 'ARCHITECTURE_POLICY_CONFLICT',
            message: `Repository-scoped exceptions '${existingRepoOwner.id}' and '${repoExc.id}' both target rule '${item.ruleKey}'.`,
            policyId: policy.id,
            policyRevisionId: activeRevision.id,
            exceptionIds: Object.freeze([existingRepoOwner.id, repoExc.id]),
            conflictingRuleKeys: Object.freeze([item.ruleKey])
          })
        );
        continue;
      }
      repoRuleOwners.set(item.ruleKey, repoExc);

      const prior = ruleMap.get(item.ruleKey);
      if (item.overrideKind === 'add-rule') {
        if (prior) {
          blockers.push(
            Object.freeze({
              code: 'ARCHITECTURE_POLICY_CONFLICT',
              message: `Repository exception '${repoExc.id}' attempts to add rule '${item.ruleKey}', which already exists in the base policy.`,
              policyId: policy.id,
              policyRevisionId: activeRevision.id,
              exceptionIds: Object.freeze([repoExc.id]),
              conflictingRuleKeys: Object.freeze([item.ruleKey])
            })
          );
          continue;
        }
        ruleOrder.push(item.ruleKey);
        ruleMap.set(
          item.ruleKey,
          Object.freeze({
            key: item.ruleKey,
            category: item.category!,
            statement: item.statement,
            rationale: item.rationale,
            materiality: item.materiality,
            provenance: Object.freeze({
              sourceKind: 'repository-exception',
              sourceId: repoExc.id,
              overrideKind: 'add-rule'
            })
          })
        );
      } else {
        if (!prior) {
          blockers.push(
            Object.freeze({
              code: 'ARCHITECTURE_POLICY_CONFLICT',
              message: `Repository exception '${repoExc.id}' targets unknown rule '${item.ruleKey}'.`,
              policyId: policy.id,
              policyRevisionId: activeRevision.id,
              exceptionIds: Object.freeze([repoExc.id]),
              conflictingRuleKeys: Object.freeze([item.ruleKey])
            })
          );
          continue;
        }
        const ruleOverrideKind: 'relax-rule' | 'replace-rule' =
          item.overrideKind === 'relax-rule' ? 'relax-rule' : 'replace-rule';
        ruleMap.set(
          item.ruleKey,
          Object.freeze({
            key: item.ruleKey,
            category: item.category ?? prior.category,
            statement: item.statement,
            rationale: item.rationale,
            materiality: item.materiality,
            provenance: Object.freeze({
              sourceKind: 'repository-exception',
              sourceId: repoExc.id,
              overrideKind: ruleOverrideKind,
              previousSourceKind: 'base-policy',
              previousSourceId: activeRevision.id,
              ...(ruleOverrideKind === 'relax-rule'
                ? { relaxedFromStatement: prior.statement }
                : {})
            })
          })
        );
      }
    }
  }

  // Initiative-scoped layer
  const initRuleOwners = new Map<string, ArchitecturePolicyException>();
  const initStackOwners: ArchitecturePolicyException[] = [];

  for (const initExc of validInitExceptions) {
    for (const item of initExc.overrides) {
      if (item.overrideKind === 'stack-override' && item.stackConstraintsOverride) {
        const conflictingInit = initStackOwners.find((prev) =>
          prev.overrides.some(
            (o) =>
              o.overrideKind === 'stack-override' &&
              o.stackConstraintsOverride !== undefined &&
              stackConstraintsConflict(o.stackConstraintsOverride, item.stackConstraintsOverride!)
          )
        );
        if (conflictingInit) {
          blockers.push(
            Object.freeze({
              code: 'ARCHITECTURE_POLICY_CONFLICT',
              message: `Initiative-scoped exceptions '${conflictingInit.id}' and '${initExc.id}' have conflicting stack overrides.`,
              policyId: policy.id,
              policyRevisionId: activeRevision.id,
              exceptionIds: Object.freeze([conflictingInit.id, initExc.id]),
              conflictingRuleKeys: Object.freeze([item.ruleKey])
            })
          );
          continue;
        }

        const conflictingRepos = repoStackOwners.filter((repoExc) =>
          repoExc.overrides.some(
            (o) =>
              o.overrideKind === 'stack-override' &&
              o.stackConstraintsOverride !== undefined &&
              stackConstraintsConflict(o.stackConstraintsOverride, item.stackConstraintsOverride!)
          )
        );
        const incompatibleRepos = conflictingRepos.filter(
          (repoExc) =>
            initExc.compatibleWithRepositoryExceptionIds?.includes(repoExc.id) !== true &&
            initExc.supersedesRepositoryRuleKeys?.includes(item.ruleKey) !== true
        );
        if (incompatibleRepos.length > 0) {
          for (const incompatibleRepo of incompatibleRepos) {
            blockers.push(
              Object.freeze({
                code: 'ARCHITECTURE_POLICY_CONFLICT',
                message: `Initiative exception '${initExc.id}' conflicts with repository exception '${incompatibleRepo.id}' on stack override '${item.ruleKey}' without an explicit compatibility declaration.`,
                policyId: policy.id,
                policyRevisionId: activeRevision.id,
                exceptionIds: Object.freeze([incompatibleRepo.id, initExc.id]),
                conflictingRuleKeys: Object.freeze([item.ruleKey])
              })
            );
          }
          continue;
        }

        initStackOwners.push(initExc);
        const { merged, fieldsApplied } = mergeStackConstraints(
          effectiveStack,
          item.stackConstraintsOverride
        );
        effectiveStack = merged;
        stackProvenance.push(
          Object.freeze({
            sourceKind: 'initiative-exception',
            sourceId: initExc.id,
            fieldsApplied
          })
        );
        continue;
      }

      const existingInitOwner = initRuleOwners.get(item.ruleKey);
      if (existingInitOwner) {
        blockers.push(
          Object.freeze({
            code: 'ARCHITECTURE_POLICY_CONFLICT',
            message: `Initiative-scoped exceptions '${existingInitOwner.id}' and '${initExc.id}' both target rule '${item.ruleKey}'.`,
            policyId: policy.id,
            policyRevisionId: activeRevision.id,
            exceptionIds: Object.freeze([existingInitOwner.id, initExc.id]),
            conflictingRuleKeys: Object.freeze([item.ruleKey])
          })
        );
        continue;
      }
      initRuleOwners.set(item.ruleKey, initExc);

      const repoOwner = repoRuleOwners.get(item.ruleKey);
      if (repoOwner) {
        const isCompatible =
          initExc.compatibleWithRepositoryExceptionIds?.includes(repoOwner.id) === true ||
          initExc.supersedesRepositoryRuleKeys?.includes(item.ruleKey) === true;
        if (!isCompatible) {
          blockers.push(
            Object.freeze({
              code: 'ARCHITECTURE_POLICY_CONFLICT',
              message: `Initiative exception '${initExc.id}' collides with repository exception '${repoOwner.id}' on rule '${item.ruleKey}' without an explicit compatibility declaration.`,
              policyId: policy.id,
              policyRevisionId: activeRevision.id,
              exceptionIds: Object.freeze([repoOwner.id, initExc.id]),
              conflictingRuleKeys: Object.freeze([item.ruleKey])
            })
          );
          continue;
        }
      }

      const prior = ruleMap.get(item.ruleKey);
      if (item.overrideKind === 'add-rule') {
        if (prior && !repoOwner) {
          blockers.push(
            Object.freeze({
              code: 'ARCHITECTURE_POLICY_CONFLICT',
              message: `Initiative exception '${initExc.id}' attempts to add rule '${item.ruleKey}', which already exists in the base policy.`,
              policyId: policy.id,
              policyRevisionId: activeRevision.id,
              exceptionIds: Object.freeze([initExc.id]),
              conflictingRuleKeys: Object.freeze([item.ruleKey])
            })
          );
          continue;
        }
        if (!prior) {
          ruleOrder.push(item.ruleKey);
        }
        ruleMap.set(
          item.ruleKey,
          Object.freeze({
            key: item.ruleKey,
            category: item.category!,
            statement: item.statement,
            rationale: item.rationale,
            materiality: item.materiality,
            provenance: Object.freeze({
              sourceKind: 'initiative-exception',
              sourceId: initExc.id,
              overrideKind: 'add-rule',
              ...(repoOwner
                ? { previousSourceKind: 'repository-exception', previousSourceId: repoOwner.id }
                : {})
            })
          })
        );
      } else {
        if (!prior) {
          blockers.push(
            Object.freeze({
              code: 'ARCHITECTURE_POLICY_CONFLICT',
              message: `Initiative exception '${initExc.id}' targets unknown rule '${item.ruleKey}'.`,
              policyId: policy.id,
              policyRevisionId: activeRevision.id,
              exceptionIds: Object.freeze([initExc.id]),
              conflictingRuleKeys: Object.freeze([item.ruleKey])
            })
          );
          continue;
        }
        const ruleOverrideKind: 'relax-rule' | 'replace-rule' =
          item.overrideKind === 'relax-rule' ? 'relax-rule' : 'replace-rule';
        ruleMap.set(
          item.ruleKey,
          Object.freeze({
            key: item.ruleKey,
            category: item.category ?? prior.category,
            statement: item.statement,
            rationale: item.rationale,
            materiality: item.materiality,
            provenance: Object.freeze({
              sourceKind: 'initiative-exception',
              sourceId: initExc.id,
              overrideKind: ruleOverrideKind,
              previousSourceKind: repoOwner ? 'repository-exception' : 'base-policy',
              previousSourceId: repoOwner ? repoOwner.id : activeRevision.id,
              ...(ruleOverrideKind === 'relax-rule'
                ? { relaxedFromStatement: prior.statement }
                : {})
            })
          })
        );
      }
    }
  }

  const appliedExceptions: AppliedArchitecturePolicyExceptionSummary[] = [
    ...validRepoExceptions,
    ...validInitExceptions
  ].map((exc) =>
    Object.freeze({
      exceptionId: exc.id,
      scopeKind: exc.scopeKind,
      exceptionDigest: exc.exceptionDigest,
      approvedBy: exc.approval!.actorId,
      approvedAt: exc.approval!.approvedAt,
      ...(exc.expiresAt ? { expiresAt: exc.expiresAt } : {})
    })
  );

  if (blockers.length > 0) {
    return Object.freeze({
      status: 'blocked',
      productId,
      ...(initiativeId ? { initiativeId } : {}),
      ...(target.repositoryId ? { repositoryId: target.repositoryId } : {}),
      ...(target.mode ? { targetMode: target.mode } : {}),
      evaluatedAt: now,
      basePolicy: basePolicySummary,
      appliedExceptions: Object.freeze(appliedExceptions),
      blockers: Object.freeze(blockers)
    });
  }

  const effectiveDecisions: ArchitectureComposableDecisions = Object.freeze({
    deploymentTopology: activeRevision.specification.decisions.deploymentTopology,
    architecturalLayering: activeRevision.specification.decisions.architecturalLayering,
    domainModelingIntensity: activeRevision.specification.decisions.domainModelingIntensity,
    ...(effectiveStack ? { stackConstraints: effectiveStack } : {})
  });

  const resolvedStackConstraints: ResolvedStackConstraints | undefined = effectiveStack
    ? Object.freeze({
        effective: effectiveStack,
        provenance: Object.freeze(stackProvenance)
      })
    : undefined;

  const effectiveNormativeRules = Object.freeze(
    ruleOrder.map((key) => ruleMap.get(key)!).filter(Boolean)
  );

  const effectivePolicyDigest = sha256Hex(
    canonicalJsonStringify({
      basePolicyRevisionId: activeRevision.id,
      basePolicyDigest: activeRevision.policyDigest,
      appliedExceptions: appliedExceptions.map((e) => ({
        exceptionId: e.exceptionId,
        exceptionDigest: e.exceptionDigest
      }))
    })
  );

  return Object.freeze({
    status: 'resolved',
    productId,
    ...(initiativeId ? { initiativeId } : {}),
    ...(target.repositoryId ? { repositoryId: target.repositoryId } : {}),
    ...(target.mode ? { targetMode: target.mode } : {}),
    evaluatedAt: now,
    basePolicy: basePolicySummary,
    appliedExceptions: Object.freeze(appliedExceptions),
    effectiveDecisions,
    ...(resolvedStackConstraints ? { resolvedStackConstraints } : {}),
    effectiveNormativeRules,
    dependencyDirection: activeRevision.specification.dependencyDirection,
    allowedCrossModuleInteractions: activeRevision.specification.allowedCrossModuleInteractions,
    domainPurity: activeRevision.specification.domainPurity,
    compositionRoot: activeRevision.specification.compositionRoot,
    testAndValidationObligations: activeRevision.specification.testAndValidationObligations,
    explicitNonGoals: activeRevision.specification.explicitNonGoals,
    ...(activeRevision.observedEvidence
      ? { observedEvidence: activeRevision.observedEvidence }
      : {}),
    effectivePolicyDigest,
    blockers: Object.freeze([])
  });
}

export interface PinnedArchitecturePolicyRef {
  readonly policyRevisionId: ArchitecturePolicyRevisionId;
  readonly policyDigest: string;
  readonly effectivePolicyDigest?: string;
  readonly approvedExceptionRefs?: readonly {
    readonly exceptionId: ArchitecturePolicyExceptionId;
    readonly exceptionDigest: string;
  }[];
}

export interface ArchitecturePolicyStalenessResult {
  readonly stale: boolean;
  readonly reasons: readonly string[];
}

export function evaluateArchitecturePolicyStaleness(
  pinned: PinnedArchitecturePolicyRef,
  live: ResolvedEffectiveArchitecturePolicy
): ArchitecturePolicyStalenessResult {
  const reasons: string[] = [];

  if (live.status !== 'resolved' || !live.basePolicy) {
    if (live.blockers.length > 0) {
      for (const blocker of live.blockers) {
        reasons.push(`${blocker.code}: ${blocker.message}`);
      }
    } else {
      reasons.push('Approved architecture policy is no longer active or resolved.');
    }
    return Object.freeze({ stale: true, reasons: Object.freeze(reasons) });
  }

  if (
    live.basePolicy.policyRevisionId !== pinned.policyRevisionId ||
    live.basePolicy.policyDigest !== pinned.policyDigest
  ) {
    reasons.push(
      `Active approved architecture policy changed from '${pinned.policyRevisionId}' (${pinned.policyDigest.slice(0, 8)}) to '${live.basePolicy.policyRevisionId}' (${live.basePolicy.policyDigest.slice(0, 8)}).`
    );
  }

  if (
    pinned.effectivePolicyDigest !== undefined &&
    live.effectivePolicyDigest !== undefined &&
    pinned.effectivePolicyDigest !== live.effectivePolicyDigest
  ) {
    reasons.push(
      `Effective architecture policy digest changed from '${pinned.effectivePolicyDigest.slice(0, 8)}' to '${live.effectivePolicyDigest.slice(0, 8)}'.`
    );
  } else if (pinned.approvedExceptionRefs !== undefined) {
    const pinnedSorted = [...pinned.approvedExceptionRefs]
      .sort((a, b) => a.exceptionId.localeCompare(b.exceptionId))
      .map((e) => `${e.exceptionId}:${e.exceptionDigest}`);
    const liveSorted = [...live.appliedExceptions]
      .sort((a, b) => a.exceptionId.localeCompare(b.exceptionId))
      .map((e) => `${e.exceptionId}:${e.exceptionDigest}`);
    if (JSON.stringify(pinnedSorted) !== JSON.stringify(liveSorted)) {
      reasons.push('Applied architecture policy exceptions have changed since pinning.');
    }
  }

  return Object.freeze({
    stale: reasons.length > 0,
    reasons: Object.freeze(reasons)
  });
}
