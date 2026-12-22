import type { ActorId, Instant } from '../requirements/ids.js';
import { createActorId, isValidInstant, now } from '../requirements/ids.js';
import type { EvidenceReference } from '../requirements/EvidenceReference.js';
import { createEvidenceReference } from '../requirements/EvidenceReference.js';
import { InvalidRevisionNumberError } from '../requirements/errors.js';
import type { ActorType } from '../identity/AuthenticatedActor.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type {
  ContextManifestId,
  InitiativeId,
  ProductId,
  RegisteredRepositoryId
} from '../product/ids.js';
import {
  createContextManifestId,
  createInitiativeId,
  createProductId,
  createRegisteredRepositoryId
} from '../product/ids.js';
import type { ProductScope } from '../product/Scope.js';
import { isReservedLegacyInitiativeId } from '../product/Scope.js';
import { LegacyScopeAssignmentError } from '../product/errors.js';
import type { BackgroundJobId } from '../jobs/ids.js';
import { createBackgroundJobId } from '../jobs/ids.js';
import type { ClarificationProposalId } from '../discovery/ids.js';
import { createClarificationProposalId } from '../discovery/ids.js';
import { assertNonLegacyProductScope } from './FeatureInventory.js';
import { assertNoUnsupportedFinancialOrScheduleClaims } from './PriorityFabricationGuard.js';
import { sha256Hex } from './sha256.js';
import type {
  BusinessGoalId,
  CapabilityAlignmentRunId,
  CrossRepoFlagId,
  FeatureAlignmentRevisionId,
  FeatureDependencyEdgeId,
  FeatureDependencyEdgeRevisionId,
  FeatureId,
  FeaturePriorityRevisionId,
  FeatureRevisionId,
  RoadmapApprovalAuditId,
  RoadmapConflictId,
  RoadmapEpicDependencyId,
  RoadmapEpicId,
  RoadmapGenerationRunId,
  RoadmapId,
  RoadmapRevisionId
} from './ids.js';
import {
  createBusinessGoalId,
  createCapabilityAlignmentRunId,
  createCrossRepoFlagId,
  createFeatureAlignmentRevisionId,
  createFeatureDependencyEdgeId,
  createFeatureDependencyEdgeRevisionId,
  createFeatureId,
  createFeaturePriorityRevisionId,
  createFeatureRevisionId,
  createRoadmapApprovalAuditId,
  createRoadmapConflictId,
  createRoadmapEpicDependencyId,
  createRoadmapEpicId,
  createRoadmapGenerationRunId,
  createRoadmapId,
  createRoadmapRevisionId
} from './ids.js';
import {
  InvalidRoadmapError,
  InvalidRoadmapTargetRepositoryError,
  RoadmapApprovalBlockedError,
  RoadmapRevisionImmutabilityError
} from './errors.js';

const SHA256_LOWERCASE_REGEX = /^[0-9a-f]{64}$/;
const EPIC_KEY_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const ROADMAP_AUTHORITIES = ['ai-advisory', 'founder-approved'] as const;
export type RoadmapAuthority = (typeof ROADMAP_AUTHORITIES)[number];

export const ROADMAP_REVISION_ORIGINS = [
  'ai-generated',
  'founder-revised',
  'founder-approved'
] as const;
export type RoadmapRevisionOrigin = (typeof ROADMAP_REVISION_ORIGINS)[number];

export const ROADMAP_GENERATION_RUN_STATUSES = [
  'queued',
  'running',
  'succeeded',
  'failed',
  'cancelled'
] as const;
export type RoadmapGenerationRunStatus = (typeof ROADMAP_GENERATION_RUN_STATUSES)[number];

export const ROADMAP_EPIC_KINDS = [
  'shared-foundation',
  'feature-delivery',
  'enabling-platform',
  'hardening-or-compliance'
] as const;
export type RoadmapEpicKind = (typeof ROADMAP_EPIC_KINDS)[number];

export const ROADMAP_EPIC_EXECUTABILITIES = [
  'executable',
  'blocked-missing-repo',
  'blocked-cross-repo'
] as const;
export type RoadmapEpicExecutability = (typeof ROADMAP_EPIC_EXECUTABILITIES)[number];

export const ROADMAP_INITIATIVE_BINDINGS = [
  'existing-initiative',
  'proposed-new-initiative'
] as const;
export type RoadmapInitiativeBinding = (typeof ROADMAP_INITIATIVE_BINDINGS)[number];

export const ROADMAP_RISK_LEVELS = ['low', 'medium', 'high'] as const;
export type RoadmapRiskLevel = (typeof ROADMAP_RISK_LEVELS)[number];

export const ROADMAP_FEATURE_ROLES = ['primary', 'supporting', 'foundation'] as const;
export type RoadmapFeatureRole = (typeof ROADMAP_FEATURE_ROLES)[number];

export const ROADMAP_UNASSIGNED_REASON_KINDS = [
  'deferred-in-inventory',
  'deferred-by-priority',
  'cross-repo-split-required',
  'missing-target-repository',
  'insufficient-evidence',
  'unmapped-by-proposal'
] as const;
export type RoadmapUnassignedReasonKind = (typeof ROADMAP_UNASSIGNED_REASON_KINDS)[number];

export const ROADMAP_EPIC_DEPENDENCY_KINDS = [
  'hard-prerequisite',
  'shared-foundation',
  'enabling-capability',
  'data-or-contract',
  'policy-or-compliance'
] as const;
export type RoadmapEpicDependencyKind = (typeof ROADMAP_EPIC_DEPENDENCY_KINDS)[number];

export const CROSS_REPO_FLAG_KINDS = [
  'multi-repo-feature-split-required',
  'cross-repo-epic-dependency',
  'ambiguous-repository-target'
] as const;
export type CrossRepoFlagKind = (typeof CROSS_REPO_FLAG_KINDS)[number];

export const ROADMAP_CONFLICT_KINDS = [
  'multi-repo-feature-split-required',
  'unassigned-prerequisite-dependency',
  'feature-induced-epic-cycle',
  'epic-dependency-cycle',
  'sequence-order-inversion',
  'missing-target-repository',
  'cross-repo-epic-split-required'
] as const;
export type RoadmapConflictKind = (typeof ROADMAP_CONFLICT_KINDS)[number];

export const ROADMAP_CONFLICT_SEVERITIES = ['blocking', 'warning'] as const;
export type RoadmapConflictSeverity = (typeof ROADMAP_CONFLICT_SEVERITIES)[number];

export const MAX_EPIC_TITLE_LENGTH = 200;
export const MAX_EPIC_OUTCOME_LENGTH = 2000;
export const MAX_EPIC_RATIONALE_LENGTH = 3000;
export const MAX_EPIC_RISK_SUMMARY_LENGTH = 1500;
export const MAX_UNASSIGNED_RATIONALE_LENGTH = 1500;
export const MAX_ROADMAP_CHANGE_SUMMARY_LENGTH = 500;

export interface RoadmapEpicFeatureMapping {
  readonly featureId: FeatureId;
  readonly featureRevisionId: FeatureRevisionId;
  readonly featureContentDigest: string;
  readonly roleInEpic: RoadmapFeatureRole;
  readonly rationale: string;
}

export interface RoadmapEpic {
  readonly id: RoadmapEpicId;
  readonly initiativeId: InitiativeId;
  readonly initiativeBinding: RoadmapInitiativeBinding;
  readonly epicKey: string;
  readonly title: string;
  readonly outcome: string;
  readonly rationale: string;
  readonly epicKind: RoadmapEpicKind;
  readonly executability: RoadmapEpicExecutability;
  readonly targetRepositoryId?: RegisteredRepositoryId;
  readonly targetRepositorySlug?: string;
  readonly sequenceOrder: number;
  readonly releaseWave: number;
  readonly riskLevel: RoadmapRiskLevel;
  readonly riskSummary: string;
  readonly featureMappings: readonly RoadmapEpicFeatureMapping[];
  readonly sourceEvidenceRefs: readonly EvidenceReference[];
}

export interface RoadmapUnassignedFeature {
  readonly featureId: FeatureId;
  readonly featureRevisionId: FeatureRevisionId;
  readonly featureContentDigest: string;
  readonly reasonKind: RoadmapUnassignedReasonKind;
  readonly rationale: string;
  readonly blockingConflictId?: RoadmapConflictId;
}

export interface RoadmapEpicDependency {
  readonly id: RoadmapEpicDependencyId;
  readonly prerequisiteEpicId: RoadmapEpicId;
  readonly dependentEpicId: RoadmapEpicId;
  readonly kind: RoadmapEpicDependencyKind;
  readonly isCrossRepository: boolean;
  readonly canShareExecutionBatch: boolean;
  readonly rationale: string;
  readonly derivedFromFeatureEdgeIds: readonly FeatureDependencyEdgeId[];
  readonly derivedFromFeatureEdgeRevisionIds: readonly FeatureDependencyEdgeRevisionId[];
}

export interface CrossRepoWorkFlag {
  readonly id: CrossRepoFlagId;
  readonly kind: CrossRepoFlagKind;
  readonly featureId?: FeatureId;
  readonly epicIds: readonly RoadmapEpicId[];
  readonly repositoryIds: readonly RegisteredRepositoryId[];
  readonly summary: string;
  readonly remediationGuidance: string;
}

export interface RoadmapConflict {
  readonly id: RoadmapConflictId;
  readonly kind: RoadmapConflictKind;
  readonly severity: RoadmapConflictSeverity;
  readonly message: string;
  readonly affectedEpicIds: readonly RoadmapEpicId[];
  readonly affectedFeatureIds: readonly FeatureId[];
  readonly affectedEdgeIds: readonly FeatureDependencyEdgeId[];
  readonly cyclePath?: readonly string[];
  readonly remediationOptions: readonly string[];
  readonly clarificationProposalId?: ClarificationProposalId;
}

export interface RoadmapCoverageSummary {
  readonly totalInputFeatures: number;
  readonly acceptedFeatureCount: number;
  readonly deferredFeatureCount: number;
  readonly assignedAcceptedFeatureCount: number;
  readonly unassignedAcceptedFeatureCount: number;
  readonly deferredVisibleCount: number;
  readonly epicCount: number;
  readonly executableEpicCount: number;
  readonly blockedEpicCount: number;
  readonly crossRepoDependencyCount: number;
  readonly blockingConflictCount: number;
}

export interface RoadmapRevision {
  readonly id: RoadmapRevisionId;
  readonly roadmapId: RoadmapId;
  readonly productId: ProductId;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: RoadmapRevisionId;
  readonly revisionOrigin: RoadmapRevisionOrigin;
  readonly authority: RoadmapAuthority;
  readonly generationRunId?: RoadmapGenerationRunId;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly inputDigest: string;
  readonly contentDigest: string;
  readonly graphDigest: string;
  readonly pinnedPriorityRevisionMap: Readonly<Record<string, FeaturePriorityRevisionId>>;
  readonly pinnedDependencyEdgeRevisionMap: Readonly<
    Record<string, FeatureDependencyEdgeRevisionId>
  >;
  readonly pinnedAlignmentRevisionMap?: Readonly<Record<string, FeatureAlignmentRevisionId>>;
  readonly epics: readonly RoadmapEpic[];
  readonly unassignedFeatures: readonly RoadmapUnassignedFeature[];
  readonly epicDependencies: readonly RoadmapEpicDependency[];
  readonly crossRepoFlags: readonly CrossRepoWorkFlag[];
  readonly conflicts: readonly RoadmapConflict[];
  readonly coverageSummary: RoadmapCoverageSummary;
  readonly createdBy: ActorId;
  readonly createdByActorType: ActorType;
  readonly createdAt: Instant;
  readonly changeSummary?: string;
}

export interface ProductRoadmap {
  readonly id: RoadmapId;
  readonly scope: ProductScope;
  readonly productId: ProductId;
  readonly activeRevisionId: RoadmapRevisionId;
  readonly approvedRevisionId?: RoadmapRevisionId;
  readonly pendingRevisionId?: RoadmapRevisionId;
  readonly latestAiRevisionId?: RoadmapRevisionId;
  readonly latestRevisionNumber: number;
  readonly authority: RoadmapAuthority;
  readonly approvedBy?: ActorId;
  readonly approvedByName?: string;
  readonly approvedAt?: Instant;
  readonly version: number;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedBy: ActorId;
  readonly updatedAt: Instant;
}

export interface RoadmapGenerationRun {
  readonly id: RoadmapGenerationRunId;
  readonly productId: ProductId;
  readonly backgroundJobId?: BackgroundJobId;
  readonly contextManifestId: ContextManifestId;
  readonly contextManifestHash: string;
  readonly pinnedFeatureRevisionMap: Readonly<Record<string, FeatureRevisionId>>;
  readonly pinnedPriorityRevisionMap: Readonly<Record<string, FeaturePriorityRevisionId>>;
  readonly pinnedDependencyEdgeRevisionMap: Readonly<
    Record<string, FeatureDependencyEdgeRevisionId>
  >;
  readonly pinnedAlignmentRunIds: readonly CapabilityAlignmentRunId[];
  readonly pinnedAlignmentRevisionMap: Readonly<Record<string, FeatureAlignmentRevisionId>>;
  readonly pinnedGoalIds: readonly BusinessGoalId[];
  readonly pinnedRepositoryIds: readonly RegisteredRepositoryId[];
  readonly pinnedExistingInitiativeIds: readonly InitiativeId[];
  readonly inputDigest: string;
  readonly status: RoadmapGenerationRunStatus;
  readonly summary: string;
  readonly modelProvider?: string;
  readonly modelId?: string;
  readonly omissionDisclosures: readonly string[];
  readonly missingEvidenceDisclosures: readonly string[];
  readonly emittedProposalIds: readonly ClarificationProposalId[];
  readonly producedRevisionId?: RoadmapRevisionId;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
  readonly completedAt?: Instant;
}

function assertSha256(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || !SHA256_LOWERCASE_REGEX.test(value.trim())) {
    throw new InvalidRoadmapError(`${fieldName} must be a lowercase 64-char SHA-256 hex digest`);
  }
  return value.trim();
}

function assertNonEmptyText(value: unknown, fieldName: string, maxLength: number): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new InvalidRoadmapError(`${fieldName} must be a non-empty string`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new InvalidRoadmapError(`${fieldName} must not exceed ${maxLength} characters`);
  }
  return trimmed;
}

function normalizeStringArray(values: readonly string[], fieldName: string): readonly string[] {
  const out: string[] = [];
  for (const v of values) {
    if (typeof v !== 'string' || v.trim().length === 0) {
      throw new InvalidRoadmapError(`${fieldName} entries must be non-empty strings`);
    }
    out.push(v.trim());
  }
  return Object.freeze(out);
}

function freezeSortedStringRecord<T extends string>(
  record: Readonly<Record<string, T>> | undefined,
  validateValue: (v: string) => T
): Readonly<Record<string, T>> {
  const out: Record<string, T> = {};
  if (!record) {
    return Object.freeze(out);
  }
  for (const key of Object.keys(record).sort()) {
    const val = record[key];
    if (val !== undefined) {
      out[key] = validateValue(val);
    }
  }
  return Object.freeze(out);
}

export function normalizeEpicKey(raw: string): string {
  const trimmed = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!EPIC_KEY_REGEX.test(trimmed)) {
    throw new InvalidRoadmapError(`Invalid epicKey '${raw}': must normalize to [a-z0-9-]+`);
  }
  return trimmed;
}

export function createRoadmapEpic(params: {
  readonly id: RoadmapEpicId | string;
  readonly initiativeId: InitiativeId | string;
  readonly initiativeBinding: RoadmapInitiativeBinding;
  readonly epicKey: string;
  readonly title: string;
  readonly outcome: string;
  readonly rationale: string;
  readonly epicKind: RoadmapEpicKind;
  readonly executability: RoadmapEpicExecutability;
  readonly targetRepositoryId?: RegisteredRepositoryId | string;
  readonly targetRepositorySlug?: string;
  readonly sequenceOrder: number;
  readonly releaseWave: number;
  readonly riskLevel: RoadmapRiskLevel;
  readonly riskSummary: string;
  readonly featureMappings: readonly {
    readonly featureId: FeatureId | string;
    readonly featureRevisionId: FeatureRevisionId | string;
    readonly featureContentDigest: string;
    readonly roleInEpic: RoadmapFeatureRole;
    readonly rationale: string;
  }[];
  readonly sourceEvidenceRefs?: readonly EvidenceReference[];
}): RoadmapEpic {
  const id = createRoadmapEpicId(params.id);
  const initiativeId = createInitiativeId(params.initiativeId);
  if (isReservedLegacyInitiativeId(initiativeId)) {
    throw new LegacyScopeAssignmentError(
      'RoadmapEpic cannot reference reserved legacy initiative identifier'
    );
  }
  if (!ROADMAP_INITIATIVE_BINDINGS.includes(params.initiativeBinding)) {
    throw new InvalidRoadmapError(
      `Invalid initiativeBinding: '${String(params.initiativeBinding)}'`
    );
  }
  const epicKey = normalizeEpicKey(params.epicKey);
  const title = assertNonEmptyText(params.title, 'epic.title', MAX_EPIC_TITLE_LENGTH);
  const outcome = assertNonEmptyText(params.outcome, 'epic.outcome', MAX_EPIC_OUTCOME_LENGTH);
  const rationale = assertNonEmptyText(
    params.rationale,
    'epic.rationale',
    MAX_EPIC_RATIONALE_LENGTH
  );
  const riskSummary = assertNonEmptyText(
    params.riskSummary,
    'epic.riskSummary',
    MAX_EPIC_RISK_SUMMARY_LENGTH
  );

  assertNoUnsupportedFinancialOrScheduleClaims(outcome, 'epic.outcome');
  assertNoUnsupportedFinancialOrScheduleClaims(rationale, 'epic.rationale');
  assertNoUnsupportedFinancialOrScheduleClaims(riskSummary, 'epic.riskSummary');

  if (!ROADMAP_EPIC_KINDS.includes(params.epicKind)) {
    throw new InvalidRoadmapError(`Invalid epicKind: '${String(params.epicKind)}'`);
  }
  if (!ROADMAP_EPIC_EXECUTABILITIES.includes(params.executability)) {
    throw new InvalidRoadmapError(`Invalid executability: '${String(params.executability)}'`);
  }
  if (!ROADMAP_RISK_LEVELS.includes(params.riskLevel)) {
    throw new InvalidRoadmapError(`Invalid riskLevel: '${String(params.riskLevel)}'`);
  }
  if (!Number.isInteger(params.sequenceOrder) || params.sequenceOrder < 1) {
    throw new InvalidRoadmapError('epic.sequenceOrder must be an integer >= 1');
  }
  if (!Number.isInteger(params.releaseWave) || params.releaseWave < 1) {
    throw new InvalidRoadmapError('epic.releaseWave must be an integer >= 1');
  }

  let targetRepositoryId: RegisteredRepositoryId | undefined;
  let targetRepositorySlug: string | undefined;

  if (params.executability === 'executable') {
    if (!params.targetRepositoryId || !params.targetRepositorySlug) {
      throw new InvalidRoadmapTargetRepositoryError(
        `Executable epic '${id}' must specify both targetRepositoryId and targetRepositorySlug`,
        id
      );
    }
    targetRepositoryId = createRegisteredRepositoryId(params.targetRepositoryId);
    targetRepositorySlug = assertNonEmptyText(
      params.targetRepositorySlug,
      'epic.targetRepositorySlug',
      200
    );
  } else if (params.targetRepositoryId !== undefined || params.targetRepositorySlug !== undefined) {
    throw new InvalidRoadmapTargetRepositoryError(
      `Non-executable epic '${id}' (${params.executability}) must not carry targetRepositoryId or targetRepositorySlug`,
      id,
      params.targetRepositoryId
    );
  }

  if (params.featureMappings.length === 0) {
    throw new InvalidRoadmapError(`RoadmapEpic '${id}' must contain at least one featureMapping`);
  }

  const seenFeatures = new Set<FeatureId>();
  const featureMappings: RoadmapEpicFeatureMapping[] = [];
  for (const mapping of params.featureMappings) {
    const featureId = createFeatureId(mapping.featureId);
    if (seenFeatures.has(featureId)) {
      throw new InvalidRoadmapError(
        `Duplicate featureId '${featureId}' within RoadmapEpic '${id}'`
      );
    }
    seenFeatures.add(featureId);
    if (!ROADMAP_FEATURE_ROLES.includes(mapping.roleInEpic)) {
      throw new InvalidRoadmapError(`Invalid roleInEpic: '${String(mapping.roleInEpic)}'`);
    }
    const mappingRationale = assertNonEmptyText(
      mapping.rationale,
      'featureMapping.rationale',
      MAX_EPIC_RATIONALE_LENGTH
    );
    assertNoUnsupportedFinancialOrScheduleClaims(mappingRationale, 'featureMapping.rationale');
    featureMappings.push(
      Object.freeze({
        featureId,
        featureRevisionId: createFeatureRevisionId(mapping.featureRevisionId),
        featureContentDigest: assertSha256(
          mapping.featureContentDigest,
          'featureMapping.featureContentDigest'
        ),
        roleInEpic: mapping.roleInEpic,
        rationale: mappingRationale
      })
    );
  }

  const sourceEvidenceRefs = Object.freeze(
    (params.sourceEvidenceRefs ?? []).map((ref) =>
      createEvidenceReference(ref.sourceRevisionId, ref.locator)
    )
  );

  return Object.freeze({
    id,
    initiativeId,
    initiativeBinding: params.initiativeBinding,
    epicKey,
    title,
    outcome,
    rationale,
    epicKind: params.epicKind,
    executability: params.executability,
    ...(targetRepositoryId !== undefined ? { targetRepositoryId } : {}),
    ...(targetRepositorySlug !== undefined ? { targetRepositorySlug } : {}),
    sequenceOrder: params.sequenceOrder,
    releaseWave: params.releaseWave,
    riskLevel: params.riskLevel,
    riskSummary,
    featureMappings: Object.freeze(featureMappings),
    sourceEvidenceRefs
  });
}

export function createRoadmapUnassignedFeature(params: {
  readonly featureId: FeatureId | string;
  readonly featureRevisionId: FeatureRevisionId | string;
  readonly featureContentDigest: string;
  readonly reasonKind: RoadmapUnassignedReasonKind;
  readonly rationale: string;
  readonly blockingConflictId?: RoadmapConflictId | string;
}): RoadmapUnassignedFeature {
  if (!ROADMAP_UNASSIGNED_REASON_KINDS.includes(params.reasonKind)) {
    throw new InvalidRoadmapError(`Invalid unassigned reasonKind: '${String(params.reasonKind)}'`);
  }
  const rationale = assertNonEmptyText(
    params.rationale,
    'unassignedFeature.rationale',
    MAX_UNASSIGNED_RATIONALE_LENGTH
  );
  assertNoUnsupportedFinancialOrScheduleClaims(rationale, 'unassignedFeature.rationale');

  return Object.freeze({
    featureId: createFeatureId(params.featureId),
    featureRevisionId: createFeatureRevisionId(params.featureRevisionId),
    featureContentDigest: assertSha256(
      params.featureContentDigest,
      'unassignedFeature.featureContentDigest'
    ),
    reasonKind: params.reasonKind,
    rationale,
    ...(params.blockingConflictId !== undefined
      ? { blockingConflictId: createRoadmapConflictId(params.blockingConflictId) }
      : {})
  });
}

export function createRoadmapEpicDependency(params: {
  readonly id: RoadmapEpicDependencyId | string;
  readonly prerequisiteEpicId: RoadmapEpicId | string;
  readonly dependentEpicId: RoadmapEpicId | string;
  readonly kind: RoadmapEpicDependencyKind;
  readonly isCrossRepository: boolean;
  readonly canShareExecutionBatch: boolean;
  readonly rationale: string;
  readonly derivedFromFeatureEdgeIds?: readonly (FeatureDependencyEdgeId | string)[];
  readonly derivedFromFeatureEdgeRevisionIds?: readonly (
    FeatureDependencyEdgeRevisionId | string
  )[];
}): RoadmapEpicDependency {
  const id = createRoadmapEpicDependencyId(params.id);
  const prerequisiteEpicId = createRoadmapEpicId(params.prerequisiteEpicId);
  const dependentEpicId = createRoadmapEpicId(params.dependentEpicId);
  if (prerequisiteEpicId === dependentEpicId) {
    throw new InvalidRoadmapError(
      `RoadmapEpicDependency '${id}' cannot reference the same epic '${prerequisiteEpicId}'`
    );
  }
  if (!ROADMAP_EPIC_DEPENDENCY_KINDS.includes(params.kind)) {
    throw new InvalidRoadmapError(`Invalid epicDependency kind: '${String(params.kind)}'`);
  }
  if (params.isCrossRepository && params.canShareExecutionBatch) {
    throw new InvalidRoadmapError(
      `Cross-repository epic dependency '${id}' cannot have canShareExecutionBatch=true`
    );
  }
  const rationale = assertNonEmptyText(
    params.rationale,
    'epicDependency.rationale',
    MAX_EPIC_RATIONALE_LENGTH
  );
  assertNoUnsupportedFinancialOrScheduleClaims(rationale, 'epicDependency.rationale');

  return Object.freeze({
    id,
    prerequisiteEpicId,
    dependentEpicId,
    kind: params.kind,
    isCrossRepository: params.isCrossRepository,
    canShareExecutionBatch: params.canShareExecutionBatch,
    rationale,
    derivedFromFeatureEdgeIds: Object.freeze(
      (params.derivedFromFeatureEdgeIds ?? []).map((eid) => createFeatureDependencyEdgeId(eid))
    ),
    derivedFromFeatureEdgeRevisionIds: Object.freeze(
      (params.derivedFromFeatureEdgeRevisionIds ?? []).map((rid) =>
        createFeatureDependencyEdgeRevisionId(rid)
      )
    )
  });
}

export function createCrossRepoWorkFlag(params: {
  readonly id: CrossRepoFlagId | string;
  readonly kind: CrossRepoFlagKind;
  readonly featureId?: FeatureId | string;
  readonly epicIds?: readonly (RoadmapEpicId | string)[];
  readonly repositoryIds?: readonly (RegisteredRepositoryId | string)[];
  readonly summary: string;
  readonly remediationGuidance: string;
}): CrossRepoWorkFlag {
  if (!CROSS_REPO_FLAG_KINDS.includes(params.kind)) {
    throw new InvalidRoadmapError(`Invalid crossRepoFlag kind: '${String(params.kind)}'`);
  }
  const summary = assertNonEmptyText(params.summary, 'crossRepoFlag.summary', 1500);
  const remediationGuidance = assertNonEmptyText(
    params.remediationGuidance,
    'crossRepoFlag.remediationGuidance',
    1500
  );
  return Object.freeze({
    id: createCrossRepoFlagId(params.id),
    kind: params.kind,
    ...(params.featureId !== undefined ? { featureId: createFeatureId(params.featureId) } : {}),
    epicIds: Object.freeze((params.epicIds ?? []).map((id) => createRoadmapEpicId(id))),
    repositoryIds: Object.freeze(
      (params.repositoryIds ?? []).map((id) => createRegisteredRepositoryId(id))
    ),
    summary,
    remediationGuidance
  });
}

export function createRoadmapConflict(params: {
  readonly id: RoadmapConflictId | string;
  readonly kind: RoadmapConflictKind;
  readonly severity: RoadmapConflictSeverity;
  readonly message: string;
  readonly affectedEpicIds?: readonly (RoadmapEpicId | string)[];
  readonly affectedFeatureIds?: readonly (FeatureId | string)[];
  readonly affectedEdgeIds?: readonly (FeatureDependencyEdgeId | string)[];
  readonly cyclePath?: readonly string[];
  readonly remediationOptions: readonly string[];
  readonly clarificationProposalId?: ClarificationProposalId | string;
}): RoadmapConflict {
  if (!ROADMAP_CONFLICT_KINDS.includes(params.kind)) {
    throw new InvalidRoadmapError(`Invalid roadmapConflict kind: '${String(params.kind)}'`);
  }
  if (!ROADMAP_CONFLICT_SEVERITIES.includes(params.severity)) {
    throw new InvalidRoadmapError(`Invalid roadmapConflict severity: '${String(params.severity)}'`);
  }
  const message = assertNonEmptyText(params.message, 'roadmapConflict.message', 2000);
  const remediationOptions = normalizeStringArray(
    params.remediationOptions,
    'roadmapConflict.remediationOptions'
  );
  if (remediationOptions.length === 0) {
    throw new InvalidRoadmapError('roadmapConflict.remediationOptions must not be empty');
  }

  return Object.freeze({
    id: createRoadmapConflictId(params.id),
    kind: params.kind,
    severity: params.severity,
    message,
    affectedEpicIds: Object.freeze(
      (params.affectedEpicIds ?? []).map((id) => createRoadmapEpicId(id))
    ),
    affectedFeatureIds: Object.freeze(
      (params.affectedFeatureIds ?? []).map((id) => createFeatureId(id))
    ),
    affectedEdgeIds: Object.freeze(
      (params.affectedEdgeIds ?? []).map((id) => createFeatureDependencyEdgeId(id))
    ),
    ...(params.cyclePath
      ? { cyclePath: normalizeStringArray(params.cyclePath, 'roadmapConflict.cyclePath') }
      : {}),
    remediationOptions,
    ...(params.clarificationProposalId !== undefined
      ? { clarificationProposalId: createClarificationProposalId(params.clarificationProposalId) }
      : {})
  });
}

export function buildRoadmapRevisionContentDigest(params: {
  readonly epics: readonly RoadmapEpic[];
  readonly unassignedFeatures: readonly RoadmapUnassignedFeature[];
  readonly epicDependencies: readonly RoadmapEpicDependency[];
  readonly crossRepoFlags: readonly CrossRepoWorkFlag[];
  readonly conflicts: readonly RoadmapConflict[];
}): string {
  const canonical = JSON.stringify({
    epics: [...params.epics]
      .sort((a, b) => a.sequenceOrder - b.sequenceOrder || a.id.localeCompare(b.id))
      .map((e) => ({
        id: e.id,
        initiativeId: e.initiativeId,
        initiativeBinding: e.initiativeBinding,
        epicKey: e.epicKey,
        title: e.title,
        outcome: e.outcome,
        rationale: e.rationale,
        epicKind: e.epicKind,
        executability: e.executability,
        targetRepositoryId: e.targetRepositoryId ?? null,
        targetRepositorySlug: e.targetRepositorySlug ?? null,
        sequenceOrder: e.sequenceOrder,
        releaseWave: e.releaseWave,
        riskLevel: e.riskLevel,
        riskSummary: e.riskSummary,
        featureMappings: [...e.featureMappings]
          .sort((a, b) => a.featureId.localeCompare(b.featureId))
          .map((m) => ({
            featureId: m.featureId,
            featureRevisionId: m.featureRevisionId,
            featureContentDigest: m.featureContentDigest,
            roleInEpic: m.roleInEpic,
            rationale: m.rationale
          }))
      })),
    unassignedFeatures: [...params.unassignedFeatures]
      .sort((a, b) => a.featureId.localeCompare(b.featureId))
      .map((u) => ({
        featureId: u.featureId,
        featureRevisionId: u.featureRevisionId,
        featureContentDigest: u.featureContentDigest,
        reasonKind: u.reasonKind,
        rationale: u.rationale
      })),
    epicDependencies: [...params.epicDependencies]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((d) => ({
        prerequisiteEpicId: d.prerequisiteEpicId,
        dependentEpicId: d.dependentEpicId,
        kind: d.kind,
        isCrossRepository: d.isCrossRepository,
        canShareExecutionBatch: d.canShareExecutionBatch,
        derivedFromFeatureEdgeIds: [...d.derivedFromFeatureEdgeIds].sort(),
        derivedFromFeatureEdgeRevisionIds: [...d.derivedFromFeatureEdgeRevisionIds].sort()
      })),
    crossRepoFlags: [...params.crossRepoFlags]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((f) => ({
        kind: f.kind,
        featureId: f.featureId ?? null,
        epicIds: [...f.epicIds].sort(),
        repositoryIds: [...f.repositoryIds].sort()
      })),
    conflicts: [...params.conflicts]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((c) => ({
        kind: c.kind,
        severity: c.severity,
        affectedEpicIds: [...c.affectedEpicIds].sort(),
        affectedFeatureIds: [...c.affectedFeatureIds].sort(),
        affectedEdgeIds: [...c.affectedEdgeIds].sort()
      }))
  });
  return sha256Hex(canonical);
}

export function createRoadmapRevision(params: {
  readonly id: RoadmapRevisionId | string;
  readonly roadmapId: RoadmapId | string;
  readonly productId: ProductId | string;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: RoadmapRevisionId | string;
  readonly revisionOrigin: RoadmapRevisionOrigin;
  readonly authority: RoadmapAuthority;
  readonly generationRunId?: RoadmapGenerationRunId | string;
  readonly contextManifestId?: ContextManifestId | string;
  readonly contextManifestHash?: string;
  readonly inputDigest: string;
  readonly contentDigest?: string;
  readonly graphDigest: string;
  readonly pinnedPriorityRevisionMap: Readonly<Record<string, FeaturePriorityRevisionId>>;
  readonly pinnedDependencyEdgeRevisionMap: Readonly<
    Record<string, FeatureDependencyEdgeRevisionId>
  >;
  readonly pinnedAlignmentRevisionMap?: Readonly<Record<string, FeatureAlignmentRevisionId>>;
  readonly epics: readonly RoadmapEpic[];
  readonly unassignedFeatures: readonly RoadmapUnassignedFeature[];
  readonly epicDependencies: readonly RoadmapEpicDependency[];
  readonly crossRepoFlags: readonly CrossRepoWorkFlag[];
  readonly conflicts: readonly RoadmapConflict[];
  readonly coverageSummary: RoadmapCoverageSummary;
  readonly createdBy: ActorId | string;
  readonly createdByActorType: ActorType;
  readonly createdAt?: Instant;
  readonly changeSummary?: string;
}): RoadmapRevision {
  const id = createRoadmapRevisionId(params.id);
  const roadmapId = createRoadmapId(params.roadmapId);
  const productId = createProductId(params.productId);
  assertNonLegacyProductScope({ kind: 'product', productId });

  if (!Number.isInteger(params.revisionNumber) || params.revisionNumber < 1) {
    throw new InvalidRevisionNumberError(params.revisionNumber);
  }
  if (params.revisionNumber === 1 && params.supersedesRevisionId !== undefined) {
    throw new InvalidRoadmapError(
      'RoadmapRevision revisionNumber 1 must not specify supersedesRevisionId'
    );
  }
  if (params.revisionNumber > 1 && params.supersedesRevisionId === undefined) {
    throw new InvalidRoadmapError(
      `RoadmapRevision revisionNumber ${params.revisionNumber} must specify supersedesRevisionId`
    );
  }

  if (!ROADMAP_REVISION_ORIGINS.includes(params.revisionOrigin)) {
    throw new InvalidRoadmapError(`Invalid revisionOrigin: '${String(params.revisionOrigin)}'`);
  }
  if (!ROADMAP_AUTHORITIES.includes(params.authority)) {
    throw new InvalidRoadmapError(`Invalid authority: '${String(params.authority)}'`);
  }

  if (params.revisionOrigin === 'ai-generated' && params.authority !== 'ai-advisory') {
    throw new InvalidRoadmapError("ai-generated RoadmapRevision must have authority 'ai-advisory'");
  }
  if (params.revisionOrigin === 'founder-approved' && params.authority !== 'founder-approved') {
    throw new InvalidRoadmapError(
      "founder-approved RoadmapRevision must have authority 'founder-approved'"
    );
  }
  if (params.authority === 'founder-approved' && params.createdByActorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(params.createdByActorType);
  }

  // Enforce uniqueness of initiativeId, epicKey, and sequenceOrder across all epics in revision
  const seenInitiatives = new Set<InitiativeId>();
  const seenEpicKeys = new Set<string>();
  const seenSequences = new Set<number>();
  const seenEpicIds = new Set<RoadmapEpicId>();
  const blockingConflictByEpic = new Map<RoadmapEpicId, number>();

  for (const conflict of params.conflicts) {
    if (conflict.severity === 'blocking') {
      for (const eid of conflict.affectedEpicIds) {
        blockingConflictByEpic.set(eid, (blockingConflictByEpic.get(eid) ?? 0) + 1);
      }
    }
  }

  for (const epic of params.epics) {
    if (seenEpicIds.has(epic.id)) {
      throw new InvalidRoadmapError(
        `Duplicate epic id '${epic.id}' within RoadmapRevision '${id}'`
      );
    }
    seenEpicIds.add(epic.id);
    if (seenInitiatives.has(epic.initiativeId)) {
      throw new InvalidRoadmapError(
        `Duplicate initiativeId '${epic.initiativeId}' within RoadmapRevision '${id}'`
      );
    }
    seenInitiatives.add(epic.initiativeId);
    if (seenEpicKeys.has(epic.epicKey)) {
      throw new InvalidRoadmapError(
        `Duplicate epicKey '${epic.epicKey}' within RoadmapRevision '${id}'`
      );
    }
    seenEpicKeys.add(epic.epicKey);
    if (seenSequences.has(epic.sequenceOrder)) {
      throw new InvalidRoadmapError(
        `Duplicate sequenceOrder ${epic.sequenceOrder} within RoadmapRevision '${id}'`
      );
    }
    seenSequences.add(epic.sequenceOrder);

    if (epic.executability !== 'executable' && (blockingConflictByEpic.get(epic.id) ?? 0) === 0) {
      throw new InvalidRoadmapError(
        `Non-executable epic '${epic.id}' (${epic.executability}) must have at least one linked blocking RoadmapConflict`
      );
    }
  }

  const inputDigest = assertSha256(params.inputDigest, 'inputDigest');
  const graphDigest = assertSha256(params.graphDigest, 'graphDigest');
  const computedContentDigest = buildRoadmapRevisionContentDigest({
    epics: params.epics,
    unassignedFeatures: params.unassignedFeatures,
    epicDependencies: params.epicDependencies,
    crossRepoFlags: params.crossRepoFlags,
    conflicts: params.conflicts
  });
  const contentDigest =
    params.contentDigest !== undefined
      ? assertSha256(params.contentDigest, 'contentDigest')
      : computedContentDigest;

  if (params.contextManifestHash !== undefined) {
    assertSha256(params.contextManifestHash, 'contextManifestHash');
  }

  const createdAt = params.createdAt ?? now();
  if (!isValidInstant(createdAt)) {
    throw new InvalidRoadmapError(`Invalid createdAt instant: '${String(createdAt)}'`);
  }

  const changeSummary =
    params.changeSummary !== undefined
      ? assertNonEmptyText(params.changeSummary, 'changeSummary', MAX_ROADMAP_CHANGE_SUMMARY_LENGTH)
      : undefined;

  return Object.freeze({
    id,
    roadmapId,
    productId,
    revisionNumber: params.revisionNumber,
    ...(params.supersedesRevisionId !== undefined
      ? { supersedesRevisionId: createRoadmapRevisionId(params.supersedesRevisionId) }
      : {}),
    revisionOrigin: params.revisionOrigin,
    authority: params.authority,
    ...(params.generationRunId !== undefined
      ? { generationRunId: createRoadmapGenerationRunId(params.generationRunId) }
      : {}),
    ...(params.contextManifestId !== undefined
      ? { contextManifestId: createContextManifestId(params.contextManifestId) }
      : {}),
    ...(params.contextManifestHash !== undefined
      ? { contextManifestHash: params.contextManifestHash }
      : {}),
    inputDigest,
    contentDigest,
    graphDigest,
    pinnedPriorityRevisionMap: freezeSortedStringRecord(
      params.pinnedPriorityRevisionMap,
      createFeaturePriorityRevisionId
    ),
    pinnedDependencyEdgeRevisionMap: freezeSortedStringRecord(
      params.pinnedDependencyEdgeRevisionMap,
      createFeatureDependencyEdgeRevisionId
    ),
    ...(params.pinnedAlignmentRevisionMap !== undefined
      ? {
          pinnedAlignmentRevisionMap: freezeSortedStringRecord(
            params.pinnedAlignmentRevisionMap,
            createFeatureAlignmentRevisionId
          )
        }
      : {}),
    epics: Object.freeze([...params.epics]),
    unassignedFeatures: Object.freeze([...params.unassignedFeatures]),
    epicDependencies: Object.freeze([...params.epicDependencies]),
    crossRepoFlags: Object.freeze([...params.crossRepoFlags]),
    conflicts: Object.freeze([...params.conflicts]),
    coverageSummary: Object.freeze({ ...params.coverageSummary }),
    createdBy: createActorId(params.createdBy),
    createdByActorType: params.createdByActorType,
    createdAt,
    ...(changeSummary !== undefined ? { changeSummary } : {})
  });
}

export function createProductRoadmap(params: {
  readonly id: RoadmapId | string;
  readonly productId: ProductId | string;
  readonly initialRevision: RoadmapRevision;
  readonly version?: number;
  readonly createdBy?: ActorId | string;
  readonly createdAt?: Instant;
}): ProductRoadmap {
  const id = createRoadmapId(params.id);
  const productId = createProductId(params.productId);
  const scope = assertNonLegacyProductScope({ kind: 'product', productId });

  if (params.initialRevision.roadmapId !== id || params.initialRevision.productId !== productId) {
    throw new InvalidRoadmapError(
      'initialRevision roadmapId and productId must match ProductRoadmap'
    );
  }
  const version = params.version ?? 1;
  if (!Number.isInteger(version) || version < 1) {
    throw new InvalidRoadmapError('ProductRoadmap version must be an integer >= 1');
  }
  const createdBy = createActorId(params.createdBy ?? params.initialRevision.createdBy);
  const createdAt = params.createdAt ?? params.initialRevision.createdAt;
  const isApproved = params.initialRevision.authority === 'founder-approved';

  return Object.freeze({
    id,
    scope,
    productId,
    activeRevisionId: params.initialRevision.id,
    ...(isApproved ? { approvedRevisionId: params.initialRevision.id } : {}),
    ...(!isApproved ? { pendingRevisionId: params.initialRevision.id } : {}),
    ...(params.initialRevision.revisionOrigin === 'ai-generated'
      ? { latestAiRevisionId: params.initialRevision.id }
      : {}),
    latestRevisionNumber: params.initialRevision.revisionNumber,
    authority: params.initialRevision.authority,
    ...(isApproved
      ? {
          approvedBy: params.initialRevision.createdBy,
          approvedAt: params.initialRevision.createdAt
        }
      : {}),
    version,
    createdBy,
    createdAt,
    updatedBy: params.initialRevision.createdBy,
    updatedAt: params.initialRevision.createdAt
  });
}

export function applyAiGeneratedRoadmapRevision(
  roadmap: ProductRoadmap,
  newRevision: RoadmapRevision
): ProductRoadmap {
  if (newRevision.roadmapId !== roadmap.id || newRevision.productId !== roadmap.productId) {
    throw new InvalidRoadmapError('newRevision does not belong to target ProductRoadmap');
  }
  if (newRevision.revisionOrigin !== 'ai-generated' || newRevision.authority !== 'ai-advisory') {
    throw new InvalidRoadmapError(
      'applyAiGeneratedRoadmapRevision requires ai-generated / ai-advisory revision'
    );
  }
  if (newRevision.revisionNumber !== roadmap.latestRevisionNumber + 1) {
    throw new RoadmapRevisionImmutabilityError(
      `Expected revisionNumber ${roadmap.latestRevisionNumber + 1}, got ${newRevision.revisionNumber}`
    );
  }

  // Never overwrite approvedRevisionId; keep activeRevisionId pointing to approvedRevisionId when one exists
  return Object.freeze({
    ...roadmap,
    activeRevisionId: roadmap.approvedRevisionId ?? newRevision.id,
    pendingRevisionId: newRevision.id,
    latestAiRevisionId: newRevision.id,
    latestRevisionNumber: newRevision.revisionNumber,
    version: roadmap.version + 1,
    updatedBy: newRevision.createdBy,
    updatedAt: newRevision.createdAt
  });
}

export function approveRoadmapRevision(
  roadmap: ProductRoadmap,
  sourceRevision: RoadmapRevision,
  params: {
    readonly approvedRevisionId: RoadmapRevisionId | string;
    readonly approvedBy: ActorId | string;
    readonly approvedByName?: string;
    readonly actorType: ActorType;
    readonly approvedAt?: Instant;
    readonly changeSummary?: string;
  }
): { readonly roadmap: ProductRoadmap; readonly approvedRevision: RoadmapRevision } {
  if (params.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(params.actorType);
  }
  if (sourceRevision.roadmapId !== roadmap.id || sourceRevision.productId !== roadmap.productId) {
    throw new InvalidRoadmapError('sourceRevision does not belong to target ProductRoadmap');
  }

  const blockingConflictIds = sourceRevision.conflicts
    .filter((c) => c.severity === 'blocking')
    .map((c) => c.id);
  const nonExecutableEpicIds = sourceRevision.epics
    .filter((e) => e.executability !== 'executable')
    .map((e) => e.id);

  if (blockingConflictIds.length > 0 || nonExecutableEpicIds.length > 0) {
    throw new RoadmapApprovalBlockedError(
      `Cannot approve RoadmapRevision '${sourceRevision.id}': ${blockingConflictIds.length} blocking conflict(s), ${nonExecutableEpicIds.length} non-executable epic(s)`,
      blockingConflictIds,
      nonExecutableEpicIds
    );
  }

  const approvedBy = createActorId(params.approvedBy);
  const approvedAt = params.approvedAt ?? now();

  // Strictly append-only: sourceRevision is never mutated; we append a complete immutable successor revision
  const approvedRevision = createRoadmapRevision({
    id: params.approvedRevisionId,
    roadmapId: roadmap.id,
    productId: roadmap.productId,
    revisionNumber: roadmap.latestRevisionNumber + 1,
    supersedesRevisionId: sourceRevision.id,
    revisionOrigin: 'founder-approved',
    authority: 'founder-approved',
    ...(sourceRevision.generationRunId !== undefined
      ? { generationRunId: sourceRevision.generationRunId }
      : {}),
    ...(sourceRevision.contextManifestId !== undefined
      ? { contextManifestId: sourceRevision.contextManifestId }
      : {}),
    ...(sourceRevision.contextManifestHash !== undefined
      ? { contextManifestHash: sourceRevision.contextManifestHash }
      : {}),
    inputDigest: sourceRevision.inputDigest,
    contentDigest: sourceRevision.contentDigest,
    graphDigest: sourceRevision.graphDigest,
    pinnedPriorityRevisionMap: sourceRevision.pinnedPriorityRevisionMap,
    pinnedDependencyEdgeRevisionMap: sourceRevision.pinnedDependencyEdgeRevisionMap,
    ...(sourceRevision.pinnedAlignmentRevisionMap !== undefined
      ? { pinnedAlignmentRevisionMap: sourceRevision.pinnedAlignmentRevisionMap }
      : {}),
    epics: sourceRevision.epics,
    unassignedFeatures: sourceRevision.unassignedFeatures,
    epicDependencies: sourceRevision.epicDependencies,
    crossRepoFlags: sourceRevision.crossRepoFlags,
    conflicts: sourceRevision.conflicts,
    coverageSummary: sourceRevision.coverageSummary,
    createdBy: approvedBy,
    createdByActorType: 'human',
    createdAt: approvedAt,
    changeSummary:
      params.changeSummary ?? `Founder approved roadmap revision ${sourceRevision.revisionNumber}`
  });

  const updatedRoadmap: ProductRoadmap = Object.freeze({
    id: roadmap.id,
    scope: roadmap.scope,
    productId: roadmap.productId,
    activeRevisionId: approvedRevision.id,
    approvedRevisionId: approvedRevision.id,
    ...(roadmap.latestAiRevisionId !== undefined
      ? { latestAiRevisionId: roadmap.latestAiRevisionId }
      : {}),
    latestRevisionNumber: approvedRevision.revisionNumber,
    authority: 'founder-approved',
    approvedBy,
    ...(params.approvedByName !== undefined
      ? { approvedByName: params.approvedByName.trim() }
      : {}),
    approvedAt,
    version: roadmap.version + 1,
    createdBy: roadmap.createdBy,
    createdAt: roadmap.createdAt,
    updatedBy: approvedBy,
    updatedAt: approvedAt
  });

  return { roadmap: updatedRoadmap, approvedRevision };
}

export function createRoadmapGenerationRun(params: {
  readonly id: RoadmapGenerationRunId | string;
  readonly productId: ProductId | string;
  readonly backgroundJobId?: BackgroundJobId | string;
  readonly contextManifestId: ContextManifestId | string;
  readonly contextManifestHash: string;
  readonly pinnedFeatureRevisionMap: Readonly<Record<string, FeatureRevisionId>>;
  readonly pinnedPriorityRevisionMap: Readonly<Record<string, FeaturePriorityRevisionId>>;
  readonly pinnedDependencyEdgeRevisionMap: Readonly<
    Record<string, FeatureDependencyEdgeRevisionId>
  >;
  readonly pinnedAlignmentRunIds?: readonly (CapabilityAlignmentRunId | string)[];
  readonly pinnedAlignmentRevisionMap?: Readonly<Record<string, FeatureAlignmentRevisionId>>;
  readonly pinnedGoalIds?: readonly (BusinessGoalId | string)[];
  readonly pinnedRepositoryIds?: readonly (RegisteredRepositoryId | string)[];
  readonly pinnedExistingInitiativeIds?: readonly (InitiativeId | string)[];
  readonly inputDigest: string;
  readonly status: RoadmapGenerationRunStatus;
  readonly summary: string;
  readonly modelProvider?: string;
  readonly modelId?: string;
  readonly omissionDisclosures?: readonly string[];
  readonly missingEvidenceDisclosures?: readonly string[];
  readonly emittedProposalIds?: readonly (ClarificationProposalId | string)[];
  readonly producedRevisionId?: RoadmapRevisionId | string;
  readonly createdBy: ActorId | string;
  readonly createdAt?: Instant;
  readonly updatedAt?: Instant;
  readonly completedAt?: Instant;
}): RoadmapGenerationRun {
  const productId = createProductId(params.productId);
  assertNonLegacyProductScope({ kind: 'product', productId });

  if (!ROADMAP_GENERATION_RUN_STATUSES.includes(params.status)) {
    throw new InvalidRoadmapError(`Invalid generation run status: '${String(params.status)}'`);
  }

  const createdAt = params.createdAt ?? now();
  const updatedAt = params.updatedAt ?? createdAt;
  const alignmentRunSet = new Set(
    (params.pinnedAlignmentRunIds ?? []).map((id) => createCapabilityAlignmentRunId(id))
  );

  return Object.freeze({
    id: createRoadmapGenerationRunId(params.id),
    productId,
    ...(params.backgroundJobId !== undefined
      ? { backgroundJobId: createBackgroundJobId(params.backgroundJobId) }
      : {}),
    contextManifestId: createContextManifestId(params.contextManifestId),
    contextManifestHash: assertSha256(params.contextManifestHash, 'contextManifestHash'),
    pinnedFeatureRevisionMap: freezeSortedStringRecord(
      params.pinnedFeatureRevisionMap,
      createFeatureRevisionId
    ),
    pinnedPriorityRevisionMap: freezeSortedStringRecord(
      params.pinnedPriorityRevisionMap,
      createFeaturePriorityRevisionId
    ),
    pinnedDependencyEdgeRevisionMap: freezeSortedStringRecord(
      params.pinnedDependencyEdgeRevisionMap,
      createFeatureDependencyEdgeRevisionId
    ),
    pinnedAlignmentRunIds: Object.freeze([...alignmentRunSet].sort()),
    pinnedAlignmentRevisionMap: freezeSortedStringRecord(
      params.pinnedAlignmentRevisionMap,
      createFeatureAlignmentRevisionId
    ),
    pinnedGoalIds: Object.freeze(
      (params.pinnedGoalIds ?? []).map((id) => createBusinessGoalId(id))
    ),
    pinnedRepositoryIds: Object.freeze(
      (params.pinnedRepositoryIds ?? []).map((id) => createRegisteredRepositoryId(id))
    ),
    pinnedExistingInitiativeIds: Object.freeze(
      (params.pinnedExistingInitiativeIds ?? []).map((id) => createInitiativeId(id))
    ),
    inputDigest: assertSha256(params.inputDigest, 'inputDigest'),
    status: params.status,
    summary: assertNonEmptyText(params.summary, 'run.summary', 2000),
    ...(params.modelProvider !== undefined ? { modelProvider: params.modelProvider } : {}),
    ...(params.modelId !== undefined ? { modelId: params.modelId } : {}),
    omissionDisclosures: normalizeStringArray(
      params.omissionDisclosures ?? [],
      'omissionDisclosures'
    ),
    missingEvidenceDisclosures: normalizeStringArray(
      params.missingEvidenceDisclosures ?? [],
      'missingEvidenceDisclosures'
    ),
    emittedProposalIds: Object.freeze(
      (params.emittedProposalIds ?? []).map((id) => createClarificationProposalId(id))
    ),
    ...(params.producedRevisionId !== undefined
      ? { producedRevisionId: createRoadmapRevisionId(params.producedRevisionId) }
      : {}),
    createdBy: createActorId(params.createdBy),
    createdAt,
    updatedAt,
    ...(params.completedAt !== undefined ? { completedAt: params.completedAt } : {})
  });
}

export interface RoadmapApprovalAuditRecord {
  readonly id: RoadmapApprovalAuditId;
  readonly productId: ProductId;
  readonly roadmapId: RoadmapId;
  readonly sourceRevisionId: RoadmapRevisionId;
  readonly approvedRevisionId: RoadmapRevisionId;
  readonly revisionNumber: number;
  readonly inputDigest: string;
  readonly contentDigest: string;
  readonly graphDigest: string;
  readonly approvedBy: ActorId;
  readonly approvedByName?: string;
  readonly actorType: ActorType;
  readonly approvedAt: Instant;
  readonly rationale?: string;
  readonly stalenessCheckedAt: Instant;
  readonly blockingConflictCount: number;
  readonly executableEpicCount: number;
  readonly deferredFeatureCount: number;
}

export function createRoadmapApprovalAuditRecord(params: {
  readonly id: RoadmapApprovalAuditId | string;
  readonly productId: ProductId | string;
  readonly roadmapId: RoadmapId | string;
  readonly sourceRevisionId: RoadmapRevisionId | string;
  readonly approvedRevisionId: RoadmapRevisionId | string;
  readonly revisionNumber: number;
  readonly inputDigest: string;
  readonly contentDigest: string;
  readonly graphDigest: string;
  readonly approvedBy: ActorId | string;
  readonly approvedByName?: string;
  readonly actorType: ActorType;
  readonly approvedAt?: Instant;
  readonly rationale?: string;
  readonly stalenessCheckedAt?: Instant;
  readonly blockingConflictCount: number;
  readonly executableEpicCount: number;
  readonly deferredFeatureCount: number;
}): RoadmapApprovalAuditRecord {
  if (params.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(params.actorType);
  }
  const productId = createProductId(params.productId);
  assertNonLegacyProductScope({ kind: 'product', productId });

  if (!Number.isInteger(params.revisionNumber) || params.revisionNumber < 1) {
    throw new InvalidRevisionNumberError(params.revisionNumber);
  }
  if (params.blockingConflictCount !== 0) {
    throw new RoadmapApprovalBlockedError(
      `RoadmapApprovalAuditRecord requires blockingConflictCount === 0, got ${params.blockingConflictCount}`
    );
  }
  if (!Number.isInteger(params.executableEpicCount) || params.executableEpicCount < 0) {
    throw new InvalidRoadmapError('executableEpicCount must be a non-negative integer');
  }
  if (!Number.isInteger(params.deferredFeatureCount) || params.deferredFeatureCount < 0) {
    throw new InvalidRoadmapError('deferredFeatureCount must be a non-negative integer');
  }

  const approvedAt = params.approvedAt ?? now();
  const stalenessCheckedAt = params.stalenessCheckedAt ?? approvedAt;
  if (!isValidInstant(approvedAt) || !isValidInstant(stalenessCheckedAt)) {
    throw new InvalidRoadmapError('approvedAt and stalenessCheckedAt must be valid instants');
  }

  const rationale =
    params.rationale !== undefined && params.rationale.trim().length > 0
      ? assertNonEmptyText(params.rationale, 'rationale', MAX_ROADMAP_CHANGE_SUMMARY_LENGTH)
      : undefined;

  return Object.freeze({
    id: createRoadmapApprovalAuditId(params.id),
    productId,
    roadmapId: createRoadmapId(params.roadmapId),
    sourceRevisionId: createRoadmapRevisionId(params.sourceRevisionId),
    approvedRevisionId: createRoadmapRevisionId(params.approvedRevisionId),
    revisionNumber: params.revisionNumber,
    inputDigest: assertSha256(params.inputDigest, 'inputDigest'),
    contentDigest: assertSha256(params.contentDigest, 'contentDigest'),
    graphDigest: assertSha256(params.graphDigest, 'graphDigest'),
    approvedBy: createActorId(params.approvedBy),
    ...(params.approvedByName !== undefined && params.approvedByName.trim().length > 0
      ? { approvedByName: params.approvedByName.trim() }
      : {}),
    actorType: params.actorType,
    approvedAt,
    ...(rationale !== undefined ? { rationale } : {}),
    stalenessCheckedAt,
    blockingConflictCount: 0,
    executableEpicCount: params.executableEpicCount,
    deferredFeatureCount: params.deferredFeatureCount
  });
}
