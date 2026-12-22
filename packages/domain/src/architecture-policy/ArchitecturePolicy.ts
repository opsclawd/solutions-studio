import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type { AuthenticatedActor } from '../identity/AuthenticatedActor.js';
import { ArchivedScopeMutationError, LegacyScopeAssignmentError } from '../product/errors.js';
import type { ProductId, RegisteredRepositoryId, RepositorySnapshotId } from '../product/ids.js';
import {
  createProductId,
  createRegisteredRepositoryId,
  createRepositorySnapshotId
} from '../product/ids.js';
import { isReservedLegacyProductId } from '../product/Scope.js';
import type { SnapshotFileCategory } from '../product/RepositoryContextSnapshot.js';
import type { ActorId, Instant } from '../requirements/ids.js';
import { createActorId, createInstant, now } from '../requirements/ids.js';
import { sha256Hex } from '../roadmap/sha256.js';
import {
  ArchitecturePolicyImmutabilityError,
  ArchitecturePolicyInvalidStateError
} from './errors.js';
import type { ArchitecturePolicyId, ArchitecturePolicyRevisionId } from './ids.js';
import { createArchitecturePolicyId, createArchitecturePolicyRevisionId } from './ids.js';

export const DEPLOYMENT_TOPOLOGIES = [
  'modular-monolith',
  'single-service',
  'multi-service',
  'serverless-functions',
  'library-or-cli',
  'preserve-observed',
  'custom'
] as const;

export type DeploymentTopology = (typeof DEPLOYMENT_TOPOLOGIES)[number];

export const ARCHITECTURAL_LAYERINGS = [
  'clean-architecture',
  'hexagonal',
  'lightweight-layered',
  'vertical-slice',
  'preserve-observed',
  'custom'
] as const;

export type ArchitecturalLayering = (typeof ARCHITECTURAL_LAYERINGS)[number];

export const DOMAIN_MODELING_INTENSITIES = [
  'pragmatic-ddd',
  'rich-tactical-ddd',
  'lightweight-invariants',
  'transaction-script',
  'preserve-observed',
  'custom'
] as const;

export type DomainModelingIntensity = (typeof DOMAIN_MODELING_INTENSITIES)[number];

export interface ArchitectureStackConstraints {
  readonly languages?: readonly string[];
  readonly frameworks?: readonly string[];
  readonly runtimeConstraints?: readonly string[];
  readonly storageConstraints?: readonly string[];
  readonly notes?: string;
}

export interface ArchitectureComposableDecisions {
  readonly deploymentTopology: DeploymentTopology;
  readonly architecturalLayering: ArchitecturalLayering;
  readonly domainModelingIntensity: DomainModelingIntensity;
  readonly stackConstraints?: ArchitectureStackConstraints;
}

export const ARCHITECTURE_POLICY_PROFILE_KINDS = [
  'clean-architecture-pragmatic-ddd-modular-monolith',
  'lightweight-layered',
  'preserve-existing',
  'custom'
] as const;

export type ArchitecturePolicyProfileKind = (typeof ARCHITECTURE_POLICY_PROFILE_KINDS)[number];

export const ARCHITECTURE_POLICY_LIFECYCLE_STATES = ['ACTIVE', 'ARCHIVED'] as const;
export type ArchitecturePolicyLifecycleState =
  (typeof ARCHITECTURE_POLICY_LIFECYCLE_STATES)[number];

export const ARCHITECTURE_POLICY_REVISION_STATUSES = [
  'DRAFT',
  'APPROVED',
  'SUPERSEDED',
  'ARCHIVED'
] as const;
export type ArchitecturePolicyRevisionStatus =
  (typeof ARCHITECTURE_POLICY_REVISION_STATUSES)[number];

export const ARCHITECTURE_POLICY_AUTHORITY_CLASSIFICATIONS = [
  'suggested-template-proposal',
  'observed-repository-convention',
  'founder-approved-policy',
  'founder-approved-exception',
  'superseded-policy',
  'archived-policy'
] as const;

export type ArchitecturePolicyAuthorityClassification =
  (typeof ARCHITECTURE_POLICY_AUTHORITY_CLASSIFICATIONS)[number];

export const ARCHITECTURE_NORMATIVE_RULE_CATEGORIES = [
  'dependency-direction',
  'cross-module-interaction',
  'domain-purity',
  'composition-root',
  'testing-validation',
  'stack-constraint',
  'security-authority',
  'custom'
] as const;

export type ArchitectureNormativeRuleCategory =
  (typeof ARCHITECTURE_NORMATIVE_RULE_CATEGORIES)[number];

export const ARCHITECTURE_RULE_MATERIALITIES = ['material', 'advisory'] as const;
export type ArchitectureRuleMateriality = (typeof ARCHITECTURE_RULE_MATERIALITIES)[number];

export const ARCHITECTURE_TARGET_MODES = ['greenfield', 'brownfield'] as const;
export type ArchitectureTargetMode = (typeof ARCHITECTURE_TARGET_MODES)[number];

export interface ArchitecturePolicyApplicability {
  readonly targetModes: readonly ArchitectureTargetMode[];
  readonly scopeSummary: string;
  readonly appliesToRepositoryIds?: readonly RegisteredRepositoryId[];
}

export interface ArchitectureNormativeRule {
  readonly key: string;
  readonly category: ArchitectureNormativeRuleCategory;
  readonly statement: string;
  readonly rationale: string;
  readonly materiality: ArchitectureRuleMateriality;
}

export interface ArchitectureDependencyDirection {
  readonly summary: string;
  readonly allowedDirections: readonly string[];
  readonly forbiddenDirections: readonly string[];
}

export interface ArchitectureCrossModuleInteractions {
  readonly summary: string;
  readonly allowedPatterns: readonly string[];
  readonly forbiddenPatterns: readonly string[];
}

export interface ArchitectureDomainPurity {
  readonly summary: string;
  readonly pureModules: readonly string[];
  readonly prohibitedDependenciesInDomain: readonly string[];
}

export interface ArchitectureCompositionRoot {
  readonly summary: string;
  readonly assemblyRules: readonly string[];
}

export interface ArchitectureTestAndValidationObligations {
  readonly summary: string;
  readonly requiredChecks: readonly string[];
  readonly boundaryVerificationRequired: boolean;
}

export interface ArchitecturePolicySpecification {
  readonly applicability: ArchitecturePolicyApplicability;
  readonly decisions: ArchitectureComposableDecisions;
  readonly normativeRules: readonly ArchitectureNormativeRule[];
  readonly dependencyDirection: ArchitectureDependencyDirection;
  readonly allowedCrossModuleInteractions: ArchitectureCrossModuleInteractions;
  readonly domainPurity: ArchitectureDomainPurity;
  readonly compositionRoot: ArchitectureCompositionRoot;
  readonly testAndValidationObligations: ArchitectureTestAndValidationObligations;
  readonly explicitNonGoals: readonly string[];
}

export interface ArchitectureObservedEvidenceCitation {
  readonly path: string;
  readonly contentHash: string;
  readonly locator: string;
  readonly fileCategory: SnapshotFileCategory;
}

export interface ArchitectureObservedEvidenceRef {
  readonly authorityClassification: 'observed-repository-convention';
  readonly repositoryId: RegisteredRepositoryId;
  readonly repositorySnapshotId: RepositorySnapshotId;
  readonly commitSha: string;
  readonly manifestDigest: string;
  readonly observedConventionsSummary: string;
  readonly citations: readonly ArchitectureObservedEvidenceCitation[];
}

export interface ArchitecturePolicyApprovalRecord {
  readonly actorId: ActorId;
  readonly actorName: string;
  readonly actorType: 'human';
  readonly approvedAt: Instant;
  readonly rationale: string;
  readonly pinnedPolicyDigest: string;
}

export interface ProductArchitecturePolicy {
  readonly id: ArchitecturePolicyId;
  readonly productId: ProductId;
  readonly slug: string;
  readonly name: string;
  readonly lifecycleState: ArchitecturePolicyLifecycleState;
  readonly activeApprovedRevisionId?: ArchitecturePolicyRevisionId;
  readonly latestRevisionNumber: number;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
  readonly archivedAt?: Instant;
  readonly archivedBy?: ActorId;
  readonly archiveRationale?: string;
}

export interface ArchitecturePolicyRevision {
  readonly id: ArchitecturePolicyRevisionId;
  readonly policyId: ArchitecturePolicyId;
  readonly productId: ProductId;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: ArchitecturePolicyRevisionId;
  readonly profileKind: ArchitecturePolicyProfileKind;
  readonly status: ArchitecturePolicyRevisionStatus;
  readonly authorityClassification: ArchitecturePolicyAuthorityClassification;
  readonly specification: ArchitecturePolicySpecification;
  readonly observedEvidence?: ArchitectureObservedEvidenceRef;
  readonly rationale: string;
  readonly policyDigest: string;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly approval?: ArchitecturePolicyApprovalRecord;
}

const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/;
const SHA256_REGEX = /^[a-f0-9]{64}$/;

function assertNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ArchitecturePolicyInvalidStateError(`${label} must be a non-empty string`);
  }
  return value.trim();
}

function assertNonLegacyProductId(productId: ProductId | string): ProductId {
  const normalized = createProductId(productId);
  if (isReservedLegacyProductId(normalized)) {
    throw new LegacyScopeAssignmentError(
      `Product architecture policies cannot be scoped to reserved legacy product '${normalized}'`
    );
  }
  return normalized;
}

function normalizeStringList(values: readonly string[] | undefined): readonly string[] {
  if (!values) {
    return Object.freeze([]);
  }
  const normalized: string[] = [];
  for (const item of values) {
    const trimmed = assertNonEmptyString(item, 'string list item');
    normalized.push(trimmed);
  }
  return Object.freeze(normalized);
}

export function normalizeArchitecturePolicySpecification(
  spec: ArchitecturePolicySpecification
): ArchitecturePolicySpecification {
  if (!spec || typeof spec !== 'object') {
    throw new ArchitecturePolicyInvalidStateError('Policy specification is required');
  }
  if (!spec.applicability || !Array.isArray(spec.applicability.targetModes)) {
    throw new ArchitecturePolicyInvalidStateError('Policy applicability.targetModes is required');
  }
  if (spec.applicability.targetModes.length === 0) {
    throw new ArchitecturePolicyInvalidStateError(
      'Policy applicability.targetModes must contain at least one target mode'
    );
  }
  const targetModes: ArchitectureTargetMode[] = [];
  for (const mode of spec.applicability.targetModes) {
    if (!ARCHITECTURE_TARGET_MODES.includes(mode)) {
      throw new ArchitecturePolicyInvalidStateError(`Invalid target mode '${String(mode)}'`);
    }
    if (!targetModes.includes(mode)) {
      targetModes.push(mode);
    }
  }
  const scopeSummary = assertNonEmptyString(
    spec.applicability.scopeSummary,
    'applicability.scopeSummary'
  );
  const appliesToRepositoryIds = spec.applicability.appliesToRepositoryIds
    ? Object.freeze(
        spec.applicability.appliesToRepositoryIds.map((id) => createRegisteredRepositoryId(id))
      )
    : undefined;

  if (!spec.decisions) {
    throw new ArchitecturePolicyInvalidStateError('Policy composable decisions are required');
  }
  if (!DEPLOYMENT_TOPOLOGIES.includes(spec.decisions.deploymentTopology)) {
    throw new ArchitecturePolicyInvalidStateError(
      `Invalid deploymentTopology '${String(spec.decisions.deploymentTopology)}'`
    );
  }
  if (!ARCHITECTURAL_LAYERINGS.includes(spec.decisions.architecturalLayering)) {
    throw new ArchitecturePolicyInvalidStateError(
      `Invalid architecturalLayering '${String(spec.decisions.architecturalLayering)}'`
    );
  }
  if (!DOMAIN_MODELING_INTENSITIES.includes(spec.decisions.domainModelingIntensity)) {
    throw new ArchitecturePolicyInvalidStateError(
      `Invalid domainModelingIntensity '${String(spec.decisions.domainModelingIntensity)}'`
    );
  }

  const stackConstraints = spec.decisions.stackConstraints
    ? Object.freeze({
        ...(spec.decisions.stackConstraints.languages !== undefined
          ? { languages: normalizeStringList(spec.decisions.stackConstraints.languages) }
          : {}),
        ...(spec.decisions.stackConstraints.frameworks !== undefined
          ? { frameworks: normalizeStringList(spec.decisions.stackConstraints.frameworks) }
          : {}),
        ...(spec.decisions.stackConstraints.runtimeConstraints !== undefined
          ? {
              runtimeConstraints: normalizeStringList(
                spec.decisions.stackConstraints.runtimeConstraints
              )
            }
          : {}),
        ...(spec.decisions.stackConstraints.storageConstraints !== undefined
          ? {
              storageConstraints: normalizeStringList(
                spec.decisions.stackConstraints.storageConstraints
              )
            }
          : {}),
        ...(spec.decisions.stackConstraints.notes !== undefined &&
        spec.decisions.stackConstraints.notes.trim().length > 0
          ? { notes: spec.decisions.stackConstraints.notes.trim() }
          : {})
      })
    : undefined;

  if (!Array.isArray(spec.normativeRules) || spec.normativeRules.length === 0) {
    throw new ArchitecturePolicyInvalidStateError(
      'Policy specification must include at least one normative rule'
    );
  }

  const seenKeys = new Set<string>();
  const normativeRules: ArchitectureNormativeRule[] = [];
  for (const rule of spec.normativeRules) {
    const key = assertNonEmptyString(rule.key, 'normativeRule.key');
    if (seenKeys.has(key)) {
      throw new ArchitecturePolicyInvalidStateError(`Duplicate normative rule key '${key}'`);
    }
    seenKeys.add(key);
    if (!ARCHITECTURE_NORMATIVE_RULE_CATEGORIES.includes(rule.category)) {
      throw new ArchitecturePolicyInvalidStateError(
        `Invalid normative rule category '${String(rule.category)}'`
      );
    }
    if (!ARCHITECTURE_RULE_MATERIALITIES.includes(rule.materiality)) {
      throw new ArchitecturePolicyInvalidStateError(
        `Invalid normative rule materiality '${String(rule.materiality)}'`
      );
    }
    normativeRules.push(
      Object.freeze({
        key,
        category: rule.category,
        statement: assertNonEmptyString(rule.statement, `normativeRules[${key}].statement`),
        rationale: assertNonEmptyString(rule.rationale, `normativeRules[${key}].rationale`),
        materiality: rule.materiality
      })
    );
  }

  return Object.freeze({
    applicability: Object.freeze({
      targetModes: Object.freeze(targetModes),
      scopeSummary,
      ...(appliesToRepositoryIds ? { appliesToRepositoryIds } : {})
    }),
    decisions: Object.freeze({
      deploymentTopology: spec.decisions.deploymentTopology,
      architecturalLayering: spec.decisions.architecturalLayering,
      domainModelingIntensity: spec.decisions.domainModelingIntensity,
      ...(stackConstraints ? { stackConstraints } : {})
    }),
    normativeRules: Object.freeze(normativeRules),
    dependencyDirection: Object.freeze({
      summary: assertNonEmptyString(
        spec.dependencyDirection?.summary,
        'dependencyDirection.summary'
      ),
      allowedDirections: normalizeStringList(spec.dependencyDirection?.allowedDirections),
      forbiddenDirections: normalizeStringList(spec.dependencyDirection?.forbiddenDirections)
    }),
    allowedCrossModuleInteractions: Object.freeze({
      summary: assertNonEmptyString(
        spec.allowedCrossModuleInteractions?.summary,
        'allowedCrossModuleInteractions.summary'
      ),
      allowedPatterns: normalizeStringList(spec.allowedCrossModuleInteractions?.allowedPatterns),
      forbiddenPatterns: normalizeStringList(spec.allowedCrossModuleInteractions?.forbiddenPatterns)
    }),
    domainPurity: Object.freeze({
      summary: assertNonEmptyString(spec.domainPurity?.summary, 'domainPurity.summary'),
      pureModules: normalizeStringList(spec.domainPurity?.pureModules),
      prohibitedDependenciesInDomain: normalizeStringList(
        spec.domainPurity?.prohibitedDependenciesInDomain
      )
    }),
    compositionRoot: Object.freeze({
      summary: assertNonEmptyString(spec.compositionRoot?.summary, 'compositionRoot.summary'),
      assemblyRules: normalizeStringList(spec.compositionRoot?.assemblyRules)
    }),
    testAndValidationObligations: Object.freeze({
      summary: assertNonEmptyString(
        spec.testAndValidationObligations?.summary,
        'testAndValidationObligations.summary'
      ),
      requiredChecks: normalizeStringList(spec.testAndValidationObligations?.requiredChecks),
      boundaryVerificationRequired: Boolean(
        spec.testAndValidationObligations?.boundaryVerificationRequired
      )
    }),
    explicitNonGoals: normalizeStringList(spec.explicitNonGoals)
  });
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((entry) => canonicalizeValue(entry));
  }
  if (value !== null && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const child = (value as Record<string, unknown>)[key];
      if (child !== undefined) {
        sorted[key] = canonicalizeValue(child);
      }
    }
    return sorted;
  }
  return value;
}

export function canonicalJsonStringify(value: unknown): string {
  return JSON.stringify(canonicalizeValue(value));
}

export function computeArchitecturePolicyDigest(
  specification: ArchitecturePolicySpecification,
  profileKind: ArchitecturePolicyProfileKind
): string {
  const normalized = normalizeArchitecturePolicySpecification(specification);
  const canonical = canonicalJsonStringify({
    profileKind,
    specification: normalized
  });
  return sha256Hex(canonical);
}

function normalizeObservedEvidence(
  evidence: ArchitectureObservedEvidenceRef | undefined
): ArchitectureObservedEvidenceRef | undefined {
  if (!evidence) {
    return undefined;
  }
  if (evidence.authorityClassification !== 'observed-repository-convention') {
    throw new ArchitecturePolicyInvalidStateError(
      `Observed evidence authorityClassification must be 'observed-repository-convention'`
    );
  }
  return Object.freeze({
    authorityClassification: 'observed-repository-convention',
    repositoryId: createRegisteredRepositoryId(evidence.repositoryId),
    repositorySnapshotId: createRepositorySnapshotId(evidence.repositorySnapshotId),
    commitSha: assertNonEmptyString(evidence.commitSha, 'observedEvidence.commitSha'),
    manifestDigest: assertNonEmptyString(
      evidence.manifestDigest,
      'observedEvidence.manifestDigest'
    ),
    observedConventionsSummary: assertNonEmptyString(
      evidence.observedConventionsSummary,
      'observedEvidence.observedConventionsSummary'
    ),
    citations: Object.freeze(
      evidence.citations.map((c) =>
        Object.freeze({
          path: assertNonEmptyString(c.path, 'observedEvidence.citation.path'),
          contentHash: assertNonEmptyString(c.contentHash, 'observedEvidence.citation.contentHash'),
          locator: assertNonEmptyString(c.locator, 'observedEvidence.citation.locator'),
          fileCategory: c.fileCategory
        })
      )
    )
  });
}

export interface CreateProductArchitecturePolicyParams {
  readonly id: ArchitecturePolicyId | string;
  readonly productId: ProductId | string;
  readonly slug: string;
  readonly name: string;
  readonly createdBy: ActorId | string;
  readonly createdAt?: Instant;
}

export function createProductArchitecturePolicy(
  params: CreateProductArchitecturePolicyParams
): ProductArchitecturePolicy {
  const id = createArchitecturePolicyId(params.id);
  const productId = assertNonLegacyProductId(params.productId);
  const slug = assertNonEmptyString(params.slug, 'policy.slug').toLowerCase();
  if (!SLUG_REGEX.test(slug)) {
    throw new ArchitecturePolicyInvalidStateError(
      `Policy slug '${slug}' must match /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/`
    );
  }
  const name = assertNonEmptyString(params.name, 'policy.name');
  const createdBy = createActorId(params.createdBy);
  const createdAt = params.createdAt ? createInstant(params.createdAt) : now();

  return Object.freeze({
    id,
    productId,
    slug,
    name,
    lifecycleState: 'ACTIVE',
    latestRevisionNumber: 0,
    createdBy,
    createdAt,
    updatedAt: createdAt
  });
}

export interface CreateArchitecturePolicyRevisionParams {
  readonly id: ArchitecturePolicyRevisionId | string;
  readonly policyId: ArchitecturePolicyId | string;
  readonly productId: ProductId | string;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: ArchitecturePolicyRevisionId | string;
  readonly profileKind: ArchitecturePolicyProfileKind;
  readonly specification: ArchitecturePolicySpecification;
  readonly observedEvidence?: ArchitectureObservedEvidenceRef;
  readonly rationale: string;
  readonly createdBy: ActorId | string;
  readonly createdAt?: Instant;
}

export function createArchitecturePolicyRevision(
  params: CreateArchitecturePolicyRevisionParams
): ArchitecturePolicyRevision {
  const id = createArchitecturePolicyRevisionId(params.id);
  const policyId = createArchitecturePolicyId(params.policyId);
  const productId = assertNonLegacyProductId(params.productId);
  if (!Number.isInteger(params.revisionNumber) || params.revisionNumber < 1) {
    throw new ArchitecturePolicyInvalidStateError(
      `Policy revisionNumber must be an integer >= 1, got '${params.revisionNumber}'`
    );
  }
  if (!ARCHITECTURE_POLICY_PROFILE_KINDS.includes(params.profileKind)) {
    throw new ArchitecturePolicyInvalidStateError(
      `Invalid profileKind '${String(params.profileKind)}'`
    );
  }
  const specification = normalizeArchitecturePolicySpecification(params.specification);
  const observedEvidence = normalizeObservedEvidence(params.observedEvidence);
  const rationale = assertNonEmptyString(params.rationale, 'revision.rationale');
  const createdBy = createActorId(params.createdBy);
  const createdAt = params.createdAt ? createInstant(params.createdAt) : now();
  const policyDigest = computeArchitecturePolicyDigest(specification, params.profileKind);

  return Object.freeze({
    id,
    policyId,
    productId,
    revisionNumber: params.revisionNumber,
    ...(params.supersedesRevisionId
      ? { supersedesRevisionId: createArchitecturePolicyRevisionId(params.supersedesRevisionId) }
      : {}),
    profileKind: params.profileKind,
    status: 'DRAFT',
    authorityClassification: 'suggested-template-proposal',
    specification,
    ...(observedEvidence ? { observedEvidence } : {}),
    rationale,
    policyDigest,
    createdBy,
    createdAt
  });
}

export function approveArchitecturePolicyRevision(
  policy: ProductArchitecturePolicy,
  revision: ArchitecturePolicyRevision,
  params: {
    readonly actor: AuthenticatedActor;
    readonly rationale: string;
    readonly expectedPolicyDigest?: string;
    readonly approvedAt?: Instant;
  }
): {
  readonly policy: ProductArchitecturePolicy;
  readonly revision: ArchitecturePolicyRevision;
} {
  if (policy.lifecycleState === 'ARCHIVED') {
    throw new ArchivedScopeMutationError('product', policy.id, 'approve architecture policy');
  }
  if (revision.policyId !== policy.id || revision.productId !== policy.productId) {
    throw new ArchitecturePolicyInvalidStateError(
      `Revision '${revision.id}' does not belong to policy '${policy.id}'`
    );
  }
  if (params.actor.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      'Approving a product architecture policy requires an authenticated human actor.'
    );
  }
  if (revision.status !== 'DRAFT') {
    throw new ArchitecturePolicyImmutabilityError(
      `Only DRAFT revisions can be approved; revision '${revision.id}' has status '${revision.status}'`
    );
  }
  const rationale = assertNonEmptyString(params.rationale, 'approval.rationale');
  if (
    params.expectedPolicyDigest !== undefined &&
    params.expectedPolicyDigest !== revision.policyDigest
  ) {
    throw new ArchitecturePolicyImmutabilityError(
      `Expected policyDigest '${params.expectedPolicyDigest}' does not match revision digest '${revision.policyDigest}'`
    );
  }
  if (!SHA256_REGEX.test(revision.policyDigest)) {
    throw new ArchitecturePolicyInvalidStateError('Invalid policyDigest on revision');
  }

  const approvedAt = params.approvedAt ? createInstant(params.approvedAt) : now();
  const approval: ArchitecturePolicyApprovalRecord = Object.freeze({
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorType: 'human',
    approvedAt,
    rationale,
    pinnedPolicyDigest: revision.policyDigest
  });

  const approvedRevision: ArchitecturePolicyRevision = Object.freeze({
    ...revision,
    status: 'APPROVED',
    authorityClassification: 'founder-approved-policy',
    approval
  });

  const updatedPolicy: ProductArchitecturePolicy = Object.freeze({
    ...policy,
    activeApprovedRevisionId: approvedRevision.id,
    latestRevisionNumber: Math.max(policy.latestRevisionNumber, approvedRevision.revisionNumber),
    updatedAt: approvedAt
  });

  return {
    policy: updatedPolicy,
    revision: approvedRevision
  };
}

export function supersedeArchitecturePolicyRevision(
  revision: ArchitecturePolicyRevision
): ArchitecturePolicyRevision {
  if (revision.status !== 'APPROVED') {
    throw new ArchitecturePolicyImmutabilityError(
      `Only APPROVED revisions can be superseded; revision '${revision.id}' is '${revision.status}'`
    );
  }
  return Object.freeze({
    ...revision,
    status: 'SUPERSEDED',
    authorityClassification: 'superseded-policy'
  });
}

export function markArchitecturePolicyRevisionArchived(
  revision: ArchitecturePolicyRevision
): ArchitecturePolicyRevision {
  if (revision.status === 'ARCHIVED') {
    return revision;
  }
  return Object.freeze({
    ...revision,
    status: 'ARCHIVED',
    authorityClassification: 'archived-policy'
  });
}

export function archiveProductArchitecturePolicy(
  policy: ProductArchitecturePolicy,
  params: {
    readonly actor: AuthenticatedActor;
    readonly rationale: string;
    readonly archivedAt?: Instant;
  }
): ProductArchitecturePolicy {
  if (params.actor.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      'Archiving a product architecture policy requires an authenticated human actor.'
    );
  }
  if (policy.lifecycleState === 'ARCHIVED') {
    throw new ArchivedScopeMutationError('product', policy.id, 'archive architecture policy');
  }
  const rationale = assertNonEmptyString(params.rationale, 'archive.rationale');
  const archivedAt = params.archivedAt ? createInstant(params.archivedAt) : now();

  return Object.freeze({
    ...policy,
    lifecycleState: 'ARCHIVED',
    updatedAt: archivedAt,
    archivedAt,
    archivedBy: params.actor.id,
    archiveRationale: rationale
  });
}
