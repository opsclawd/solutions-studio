import type { AuthenticatedActor } from '../identity/AuthenticatedActor.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type {
  ActorId,
  FindingId,
  Instant,
  RequirementRevisionId,
  RequirementsBaselineId
} from '../requirements/ids.js';
import {
  createActorId,
  createRequirementsBaselineId,
  isValidInstant
} from '../requirements/ids.js';
import type {
  DesignArtifactRevisionId,
  InitiativeId,
  ProductId,
  RepositorySnapshotId
} from '../product/ids.js';
import {
  createDesignArtifactRevisionId,
  createInitiativeId,
  createProductId,
  createRepositorySnapshotId
} from '../product/ids.js';
import { isLegacyScope, validatePlanningScope } from '../product/Scope.js';
import { LegacyScopeAssignmentError } from '../product/errors.js';
import type { ClarificationProposalId } from '../discovery/ids.js';
import { evaluateDesignBranchPolicy } from './DesignBranchPolicy.js';
import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
import { sha256Hex } from '../roadmap/sha256.js';
import type {
  EpicBehavioralSpecRevisionId,
  EpicCompilationCandidateId,
  EpicConditionalArtifactPlanId,
  EpicConditionalArtifactPlanRevisionId,
  EpicSharedSolutionDesignRevisionId,
  EpicVisualIntentContractRevisionId
} from './ids.js';
import {
  createEpicBehavioralSpecRevisionId,
  createEpicCompilationCandidateId,
  createEpicConditionalArtifactPlanId,
  createEpicConditionalArtifactPlanRevisionId,
  createEpicSharedSolutionDesignRevisionId,
  createEpicVisualIntentContractRevisionId
} from './ids.js';
import type {
  EpicDesignBranchConfig,
  EpicDesignBranchMode,
  PinnedDecisionRevisionRef
} from './EpicCompilationManifest.js';
import type { EpicBehavioralSpecRevision } from './EpicBehavioralSpec.js';
import type { EpicSharedSolutionDesignRevision } from './EpicSharedSolutionDesign.js';
import type { EpicVisualIntentContractRevision } from './EpicVisualIntentContract.js';
import {
  EpicConditionalArtifactPlanApprovalBlockedError,
  EpicConditionalArtifactPlanAuthorityViolationError,
  EpicConditionalArtifactPlanValidationError
} from './errors.js';

const SHA256_64_REGEX = /^[0-9a-f]{64}$/;

export const CONDITIONAL_ARTIFACT_KINDS = [
  'process-diagram',
  'state-diagram',
  'prototype',
  'sql-schema',
  'openapi'
] as const;
export type ConditionalArtifactKind = (typeof CONDITIONAL_ARTIFACT_KINDS)[number];

export const CONDITIONAL_ARTIFACT_APPLICABILITY_STATUSES = [
  'applicable',
  'skipped',
  'satisfied-by-external-design'
] as const;
export type ConditionalArtifactApplicabilityStatus =
  (typeof CONDITIONAL_ARTIFACT_APPLICABILITY_STATUSES)[number];

export const EPIC_CONDITIONAL_ARTIFACT_PLAN_STATUSES = [
  'DRAFT',
  'PENDING_DECISIONS',
  'READY_FOR_APPROVAL',
  'APPROVED',
  'STALE',
  'SUPERSEDED'
] as const;
export type EpicConditionalArtifactPlanStatus =
  (typeof EPIC_CONDITIONAL_ARTIFACT_PLAN_STATUSES)[number];

export const CONDITIONAL_ARTIFACT_PLAN_AUTHORITY_CLASSIFICATIONS = [
  'proposed-artifact-plan',
  'founder-approved-artifact-plan',
  'superseded-artifact-plan'
] as const;
export type ConditionalArtifactPlanAuthorityClassification =
  (typeof CONDITIONAL_ARTIFACT_PLAN_AUTHORITY_CLASSIFICATIONS)[number];

export const CONDITIONAL_ARTIFACT_PROPOSAL_SOURCES = [
  'deterministic-rule',
  'probabilistic-proposal',
  'founder-override'
] as const;
export type ConditionalArtifactProposalSource =
  (typeof CONDITIONAL_ARTIFACT_PROPOSAL_SOURCES)[number];

export const CONDITIONAL_ARTIFACT_VALIDATOR_TYPES = [
  'mermaid',
  'babel-tsx',
  'pglite-sql',
  'openapi-structural'
] as const;
export type ConditionalArtifactValidatorType =
  (typeof CONDITIONAL_ARTIFACT_VALIDATOR_TYPES)[number];

export const CONDITIONAL_ARTIFACT_VALIDATION_STATUSES = [
  'valid',
  'invalid',
  'repair-exhausted'
] as const;
export type ConditionalArtifactValidationStatus =
  (typeof CONDITIONAL_ARTIFACT_VALIDATION_STATUSES)[number];

export const ROUTED_ARTIFACT_DISCOVERY_CATEGORIES = [
  'schema-api-conflict',
  'shared-design-contract-conflict',
  'design-behavior-gap',
  'missing-product-behavior',
  'validation-failure'
] as const;
export type RoutedArtifactDiscoveryCategory = (typeof ROUTED_ARTIFACT_DISCOVERY_CATEGORIES)[number];

export const ROUTED_ARTIFACT_DISCOVERY_MATERIALITIES = ['material', 'non-material'] as const;
export type RoutedArtifactDiscoveryMateriality =
  (typeof ROUTED_ARTIFACT_DISCOVERY_MATERIALITIES)[number];

export interface ConditionalArtifactPinnedInputs {
  readonly approvedBaselineId: RequirementsBaselineId;
  readonly approvedBaselineDigest: string;
  readonly pinnedDecisionRefs: readonly PinnedDecisionRevisionRef[];
  readonly behavioralSpecRevisionId?: EpicBehavioralSpecRevisionId;
  readonly behavioralSpecDigest?: string;
  readonly sharedSolutionDesignRevisionId?: EpicSharedSolutionDesignRevisionId;
  readonly sharedSolutionDesignDigest?: string;
  readonly visualIntentContractRevisionId?: EpicVisualIntentContractRevisionId;
  readonly visualIntentContractDigest?: string;
  readonly designBranchMode: EpicDesignBranchMode;
  readonly designRequired: boolean;
  readonly repositorySnapshotId?: RepositorySnapshotId;
  readonly repositoryCommitSha?: string;
}

export interface ConditionalArtifactFounderOverride {
  readonly decision: 'include' | 'skip';
  readonly rationale: string;
  readonly actorId: ActorId;
  readonly overriddenAt: Instant;
}

export interface ExternalDesignSatisfactionRef {
  readonly visualIntentContractRevisionId: EpicVisualIntentContractRevisionId;
  readonly contractContentDigest: string;
  readonly contractStatus: 'READY_FOR_APPROVAL' | 'APPROVED';
  readonly productDesignSystemRevisionId?: DesignArtifactRevisionId;
  readonly initiativeDesignPackageRevisionId?: DesignArtifactRevisionId;
  readonly coveredScreenIds: readonly string[];
  readonly coveredAssetHashes: readonly string[];
  readonly evidenceKind: 'external-visual-intent-contract';
}

export interface GeneratedConditionalArtifactRef {
  readonly projectionId?: string;
  readonly contentHash?: string;
  readonly validatorType: ConditionalArtifactValidatorType;
  readonly validationStatus: ConditionalArtifactValidationStatus;
  readonly repairsNeeded: number;
  readonly attemptCount: number;
  readonly declaredBaselineId?: RequirementsBaselineId;
  readonly declaredRequirementRevisionIds?: readonly RequirementRevisionId[];
  readonly declaredEngineeringDecisionIds?: readonly string[];
  readonly declaredPolicyConstraintRevisionIds?: readonly string[];
  readonly validationErrors: readonly string[];
}

export interface ConditionalArtifactEntry {
  readonly artifactKind: ConditionalArtifactKind;
  readonly applicability: ConditionalArtifactApplicabilityStatus;
  readonly proposalSource: ConditionalArtifactProposalSource;
  readonly rationale: string;
  readonly evidenceSignals: readonly string[];
  readonly founderOverride?: ConditionalArtifactFounderOverride;
  readonly externalDesignSatisfaction?: ExternalDesignSatisfactionRef;
  readonly generatedArtifact?: GeneratedConditionalArtifactRef;
}

export interface CrossArtifactValidationReport {
  readonly schemaApiCrossValidation: {
    readonly status: 'passed' | 'failed' | 'not-applicable';
    readonly sqlProjectionId?: string;
    readonly openApiProjectionId?: string;
    readonly findingSummaries: readonly string[];
  };
  readonly sharedDesignContractAlignment: {
    readonly status: 'passed' | 'failed' | 'not-applicable';
    readonly checkedContractIds: readonly string[];
    readonly conflictSummaries: readonly string[];
  };
  readonly externalDesignReferenceValidation: {
    readonly status: 'passed' | 'failed' | 'not-applicable';
    readonly missingScreenRefs: readonly string[];
    readonly invalidAssetRefs: readonly string[];
    readonly unresolvedConflictSummaries: readonly string[];
  };
  readonly prototypeSecurityCheck: {
    readonly status: 'passed' | 'failed' | 'not-applicable';
    readonly violationSummaries: readonly string[];
  };
  readonly gherkinScenarioValidation: {
    readonly status: 'passed' | 'failed' | 'not-applicable';
    readonly errorSummaries: readonly string[];
  };
}

export interface RoutedArtifactDiscovery {
  readonly discoveryKey: string;
  readonly findingId: FindingId;
  readonly proposalId?: ClarificationProposalId;
  readonly sourceArtifactKind: ConditionalArtifactKind | 'cross-artifact' | 'external-design';
  readonly category: RoutedArtifactDiscoveryCategory;
  readonly materiality: RoutedArtifactDiscoveryMateriality;
  readonly summary: string;
  readonly routedAt: Instant;
}

export interface EpicConditionalArtifactPlanRevision {
  readonly id: EpicConditionalArtifactPlanRevisionId;
  readonly planId: EpicConditionalArtifactPlanId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: EpicConditionalArtifactPlanRevisionId;
  readonly status: EpicConditionalArtifactPlanStatus;
  readonly authorityClassification: ConditionalArtifactPlanAuthorityClassification;
  readonly pinnedInputs: ConditionalArtifactPinnedInputs;
  readonly entries: readonly ConditionalArtifactEntry[];
  readonly crossArtifactValidation: CrossArtifactValidationReport;
  readonly routedDiscoveries: readonly RoutedArtifactDiscovery[];
  readonly inputDigest: string;
  readonly planContentDigest: string;
  readonly artifactsDigest: string;
  readonly downstreamBundleDigest: string;
  readonly createdAt: Instant;
  readonly createdBy: ActorId;
  readonly approvedAt?: Instant;
  readonly approvedBy?: ActorId;
}

export interface CreateEpicConditionalArtifactPlanRevisionInput {
  readonly id: EpicConditionalArtifactPlanRevisionId | string;
  readonly planId: EpicConditionalArtifactPlanId | string;
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly candidateId: EpicCompilationCandidateId | string;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: EpicConditionalArtifactPlanRevisionId | string;
  readonly status: EpicConditionalArtifactPlanStatus;
  readonly authorityClassification?: ConditionalArtifactPlanAuthorityClassification;
  readonly pinnedInputs: ConditionalArtifactPinnedInputs;
  readonly entries: readonly ConditionalArtifactEntry[];
  readonly crossArtifactValidation: CrossArtifactValidationReport;
  readonly routedDiscoveries?: readonly RoutedArtifactDiscovery[];
  readonly createdAt: Instant;
  readonly createdBy: ActorId | string;
  readonly approvedAt?: Instant;
  readonly approvedBy?: ActorId | string;
}

export interface FounderArtifactOverrideInput {
  readonly artifactKind: ConditionalArtifactKind;
  readonly decision: 'include' | 'skip';
  readonly rationale: string;
  readonly actorId: ActorId;
  readonly overriddenAt: Instant;
}

export interface ClassifyConditionalArtifactApplicabilityInput {
  readonly requirementTexts: readonly {
    readonly revisionId: RequirementRevisionId;
    readonly text: string;
  }[];
  readonly behavioralSpec?: EpicBehavioralSpecRevision;
  readonly sharedSolutionDesign?: EpicSharedSolutionDesignRevision;
  readonly visualIntentContract?: EpicVisualIntentContractRevision;
  readonly designBranch: EpicDesignBranchConfig;
  readonly externalDesignValid?: boolean;
  readonly overrides?: readonly FounderArtifactOverrideInput[];
}

export interface ClassifiedArtifactPlanEntry {
  readonly artifactKind: ConditionalArtifactKind;
  readonly applicability: ConditionalArtifactApplicabilityStatus;
  readonly proposalSource: ConditionalArtifactProposalSource;
  readonly rationale: string;
  readonly evidenceSignals: readonly string[];
  readonly founderOverride?: ConditionalArtifactFounderOverride;
  readonly externalDesignSatisfaction?: ExternalDesignSatisfactionRef;
}

export function validatorTypeForArtifactKind(
  kind: ConditionalArtifactKind
): ConditionalArtifactValidatorType {
  switch (kind) {
    case 'process-diagram':
    case 'state-diagram':
      return 'mermaid';
    case 'prototype':
      return 'babel-tsx';
    case 'sql-schema':
      return 'pglite-sql';
    case 'openapi':
      return 'openapi-structural';
  }
}

export function computeConditionalArtifactInputDigest(
  pinnedInputs: ConditionalArtifactPinnedInputs
): string {
  return sha256Hex(canonicalJsonStringify(pinnedInputs));
}

export function computeConditionalArtifactPlanContentDigest(
  entries: readonly ConditionalArtifactEntry[]
): string {
  const normalized = entries.map((e) => ({
    artifactKind: e.artifactKind,
    applicability: e.applicability,
    proposalSource: e.proposalSource,
    rationale: e.rationale,
    evidenceSignals: e.evidenceSignals,
    founderOverride: e.founderOverride,
    externalDesignSatisfaction: e.externalDesignSatisfaction
  }));
  return sha256Hex(canonicalJsonStringify(normalized));
}

export function computeConditionalArtifactArtifactsDigest(
  entries: readonly ConditionalArtifactEntry[],
  crossArtifactValidation: CrossArtifactValidationReport
): string {
  const normalized = {
    generated: entries.map((e) => ({
      artifactKind: e.artifactKind,
      applicability: e.applicability,
      generatedArtifact: e.generatedArtifact
        ? {
            projectionId: e.generatedArtifact.projectionId,
            contentHash: e.generatedArtifact.contentHash,
            validatorType: e.generatedArtifact.validatorType,
            validationStatus: e.generatedArtifact.validationStatus
          }
        : undefined
    })),
    crossArtifactValidation
  };
  return sha256Hex(canonicalJsonStringify(normalized));
}

export function computeConditionalArtifactDownstreamBundleDigest(
  inputDigest: string,
  planContentDigest: string,
  artifactsDigest: string
): string {
  return sha256Hex(
    canonicalJsonStringify({
      inputDigest,
      planContentDigest,
      artifactsDigest
    })
  );
}

function validateEntryInvariants(entry: ConditionalArtifactEntry): ConditionalArtifactEntry {
  if (!CONDITIONAL_ARTIFACT_KINDS.includes(entry.artifactKind)) {
    throw new EpicConditionalArtifactPlanValidationError(
      `Invalid conditional artifact kind '${String(entry.artifactKind)}'`
    );
  }
  if (!CONDITIONAL_ARTIFACT_APPLICABILITY_STATUSES.includes(entry.applicability)) {
    throw new EpicConditionalArtifactPlanValidationError(
      `Invalid applicability '${String(entry.applicability)}' for '${entry.artifactKind}'`
    );
  }
  if (!entry.rationale || entry.rationale.trim().length === 0) {
    throw new EpicConditionalArtifactPlanValidationError(
      `Entry '${entry.artifactKind}' must include a non-empty rationale`
    );
  }

  if (entry.applicability === 'satisfied-by-external-design') {
    if (entry.artifactKind !== 'prototype') {
      throw new EpicConditionalArtifactPlanValidationError(
        `Only 'prototype' may have applicability 'satisfied-by-external-design', got '${entry.artifactKind}'`
      );
    }
    if (!entry.externalDesignSatisfaction) {
      throw new EpicConditionalArtifactPlanValidationError(
        "Entry 'prototype' with applicability 'satisfied-by-external-design' requires externalDesignSatisfaction"
      );
    }
    if (entry.externalDesignSatisfaction.coveredScreenIds.length === 0) {
      throw new EpicConditionalArtifactPlanValidationError(
        'externalDesignSatisfaction.coveredScreenIds must be non-empty'
      );
    }
    if (!SHA256_64_REGEX.test(entry.externalDesignSatisfaction.contractContentDigest)) {
      throw new EpicConditionalArtifactPlanValidationError(
        'externalDesignSatisfaction.contractContentDigest must be a 64-char hex SHA-256'
      );
    }
    if (entry.generatedArtifact) {
      throw new EpicConditionalArtifactPlanValidationError(
        "Entry with applicability 'satisfied-by-external-design' must not have generatedArtifact"
      );
    }
  } else if (entry.applicability === 'skipped') {
    if (entry.generatedArtifact) {
      throw new EpicConditionalArtifactPlanValidationError(
        `Skipped entry '${entry.artifactKind}' must not have generatedArtifact`
      );
    }
    if (entry.externalDesignSatisfaction) {
      throw new EpicConditionalArtifactPlanValidationError(
        `Skipped entry '${entry.artifactKind}' must not have externalDesignSatisfaction`
      );
    }
  } else {
    // 'applicable'
    if (entry.externalDesignSatisfaction) {
      throw new EpicConditionalArtifactPlanValidationError(
        `Applicable entry '${entry.artifactKind}' must not have externalDesignSatisfaction`
      );
    }
  }

  if (entry.generatedArtifact) {
    const gen = entry.generatedArtifact;
    if (gen.validationStatus === 'valid') {
      if (
        !gen.projectionId ||
        !gen.contentHash ||
        !gen.declaredBaselineId ||
        !gen.declaredRequirementRevisionIds
      ) {
        throw new EpicConditionalArtifactPlanValidationError(
          `Valid generatedArtifact for '${entry.artifactKind}' requires projectionId, contentHash, declaredBaselineId, and declaredRequirementRevisionIds`
        );
      }
    } else {
      if (gen.validationErrors.length === 0) {
        throw new EpicConditionalArtifactPlanValidationError(
          `Non-valid generatedArtifact for '${entry.artifactKind}' (${gen.validationStatus}) requires non-empty validationErrors`
        );
      }
    }
  }

  if (entry.founderOverride && entry.founderOverride.rationale.trim().length === 0) {
    throw new EpicConditionalArtifactPlanValidationError(
      `Founder override for '${entry.artifactKind}' requires a non-empty rationale`
    );
  }

  return Object.freeze({
    ...entry,
    rationale: entry.rationale.trim(),
    evidenceSignals: Object.freeze([...entry.evidenceSignals]),
    ...(entry.founderOverride
      ? {
          founderOverride: Object.freeze({
            ...entry.founderOverride,
            rationale: entry.founderOverride.rationale.trim()
          })
        }
      : {}),
    ...(entry.externalDesignSatisfaction
      ? {
          externalDesignSatisfaction: Object.freeze({
            ...entry.externalDesignSatisfaction,
            visualIntentContractRevisionId: createEpicVisualIntentContractRevisionId(
              entry.externalDesignSatisfaction.visualIntentContractRevisionId
            ),
            ...(entry.externalDesignSatisfaction.productDesignSystemRevisionId
              ? {
                  productDesignSystemRevisionId: createDesignArtifactRevisionId(
                    entry.externalDesignSatisfaction.productDesignSystemRevisionId
                  )
                }
              : {}),
            ...(entry.externalDesignSatisfaction.initiativeDesignPackageRevisionId
              ? {
                  initiativeDesignPackageRevisionId: createDesignArtifactRevisionId(
                    entry.externalDesignSatisfaction.initiativeDesignPackageRevisionId
                  )
                }
              : {}),
            coveredScreenIds: Object.freeze([...entry.externalDesignSatisfaction.coveredScreenIds]),
            coveredAssetHashes: Object.freeze([
              ...entry.externalDesignSatisfaction.coveredAssetHashes
            ])
          })
        }
      : {}),
    ...(entry.generatedArtifact
      ? {
          generatedArtifact: Object.freeze({
            ...entry.generatedArtifact,
            ...(entry.generatedArtifact.declaredBaselineId
              ? {
                  declaredBaselineId: createRequirementsBaselineId(
                    entry.generatedArtifact.declaredBaselineId
                  )
                }
              : {}),
            ...(entry.generatedArtifact.declaredRequirementRevisionIds
              ? {
                  declaredRequirementRevisionIds: Object.freeze([
                    ...entry.generatedArtifact.declaredRequirementRevisionIds
                  ])
                }
              : {}),
            ...(entry.generatedArtifact.declaredEngineeringDecisionIds
              ? {
                  declaredEngineeringDecisionIds: Object.freeze([
                    ...entry.generatedArtifact.declaredEngineeringDecisionIds
                  ])
                }
              : {}),
            ...(entry.generatedArtifact.declaredPolicyConstraintRevisionIds
              ? {
                  declaredPolicyConstraintRevisionIds: Object.freeze([
                    ...entry.generatedArtifact.declaredPolicyConstraintRevisionIds
                  ])
                }
              : {}),
            validationErrors: Object.freeze([...entry.generatedArtifact.validationErrors])
          })
        }
      : {})
  });
}

export function createEpicConditionalArtifactPlanRevision(
  input: CreateEpicConditionalArtifactPlanRevisionInput
): EpicConditionalArtifactPlanRevision {
  const productId = createProductId(input.productId);
  const initiativeId = createInitiativeId(input.initiativeId);
  const scope = { kind: 'initiative' as const, productId, initiativeId };
  if (isLegacyScope(scope)) {
    throw new LegacyScopeAssignmentError('EpicConditionalArtifactPlanRevision');
  }
  validatePlanningScope(scope);

  const id = createEpicConditionalArtifactPlanRevisionId(input.id);
  const planId = createEpicConditionalArtifactPlanId(input.planId);
  const candidateId = createEpicCompilationCandidateId(input.candidateId);

  if (!Number.isInteger(input.revisionNumber) || input.revisionNumber < 1) {
    throw new EpicConditionalArtifactPlanValidationError(
      `revisionNumber must be an integer >= 1, got ${input.revisionNumber}`
    );
  }
  if (!isValidInstant(input.createdAt)) {
    throw new EpicConditionalArtifactPlanValidationError('Invalid createdAt instant');
  }
  if (!SHA256_64_REGEX.test(input.pinnedInputs.approvedBaselineDigest)) {
    throw new EpicConditionalArtifactPlanValidationError(
      'pinnedInputs.approvedBaselineDigest must be a 64-char hex SHA-256'
    );
  }

  const seenKinds = new Set<ConditionalArtifactKind>();
  const validatedEntries = input.entries.map((e) => {
    if (seenKinds.has(e.artifactKind)) {
      throw new EpicConditionalArtifactPlanValidationError(
        `Duplicate conditional artifact entry for '${e.artifactKind}'`
      );
    }
    seenKinds.add(e.artifactKind);
    return validateEntryInvariants(e);
  });

  for (const kind of CONDITIONAL_ARTIFACT_KINDS) {
    if (!seenKinds.has(kind)) {
      throw new EpicConditionalArtifactPlanValidationError(
        `Missing conditional artifact entry for '${kind}'`
      );
    }
  }

  const pinnedInputs: ConditionalArtifactPinnedInputs = Object.freeze({
    ...input.pinnedInputs,
    approvedBaselineId: createRequirementsBaselineId(input.pinnedInputs.approvedBaselineId),
    pinnedDecisionRefs: Object.freeze([...input.pinnedInputs.pinnedDecisionRefs]),
    ...(input.pinnedInputs.behavioralSpecRevisionId
      ? {
          behavioralSpecRevisionId: createEpicBehavioralSpecRevisionId(
            input.pinnedInputs.behavioralSpecRevisionId
          )
        }
      : {}),
    ...(input.pinnedInputs.sharedSolutionDesignRevisionId
      ? {
          sharedSolutionDesignRevisionId: createEpicSharedSolutionDesignRevisionId(
            input.pinnedInputs.sharedSolutionDesignRevisionId
          )
        }
      : {}),
    ...(input.pinnedInputs.visualIntentContractRevisionId
      ? {
          visualIntentContractRevisionId: createEpicVisualIntentContractRevisionId(
            input.pinnedInputs.visualIntentContractRevisionId
          )
        }
      : {}),
    ...(input.pinnedInputs.repositorySnapshotId
      ? {
          repositorySnapshotId: createRepositorySnapshotId(input.pinnedInputs.repositorySnapshotId)
        }
      : {})
  });

  const crossArtifactValidation: CrossArtifactValidationReport = Object.freeze({
    schemaApiCrossValidation: Object.freeze({
      ...input.crossArtifactValidation.schemaApiCrossValidation,
      findingSummaries: Object.freeze([
        ...input.crossArtifactValidation.schemaApiCrossValidation.findingSummaries
      ])
    }),
    sharedDesignContractAlignment: Object.freeze({
      ...input.crossArtifactValidation.sharedDesignContractAlignment,
      checkedContractIds: Object.freeze([
        ...input.crossArtifactValidation.sharedDesignContractAlignment.checkedContractIds
      ]),
      conflictSummaries: Object.freeze([
        ...input.crossArtifactValidation.sharedDesignContractAlignment.conflictSummaries
      ])
    }),
    externalDesignReferenceValidation: Object.freeze({
      ...input.crossArtifactValidation.externalDesignReferenceValidation,
      missingScreenRefs: Object.freeze([
        ...input.crossArtifactValidation.externalDesignReferenceValidation.missingScreenRefs
      ]),
      invalidAssetRefs: Object.freeze([
        ...input.crossArtifactValidation.externalDesignReferenceValidation.invalidAssetRefs
      ]),
      unresolvedConflictSummaries: Object.freeze([
        ...input.crossArtifactValidation.externalDesignReferenceValidation
          .unresolvedConflictSummaries
      ])
    }),
    prototypeSecurityCheck: Object.freeze({
      ...input.crossArtifactValidation.prototypeSecurityCheck,
      violationSummaries: Object.freeze([
        ...input.crossArtifactValidation.prototypeSecurityCheck.violationSummaries
      ])
    }),
    gherkinScenarioValidation: Object.freeze({
      ...input.crossArtifactValidation.gherkinScenarioValidation,
      errorSummaries: Object.freeze([
        ...input.crossArtifactValidation.gherkinScenarioValidation.errorSummaries
      ])
    })
  });

  const routedDiscoveries = Object.freeze(
    (input.routedDiscoveries ?? []).map((d) => Object.freeze({ ...d }))
  );

  const authorityClassification: ConditionalArtifactPlanAuthorityClassification =
    input.authorityClassification ??
    (input.status === 'APPROVED'
      ? 'founder-approved-artifact-plan'
      : input.status === 'SUPERSEDED'
        ? 'superseded-artifact-plan'
        : 'proposed-artifact-plan');

  const inputDigest = computeConditionalArtifactInputDigest(pinnedInputs);
  const planContentDigest = computeConditionalArtifactPlanContentDigest(validatedEntries);
  const artifactsDigest = computeConditionalArtifactArtifactsDigest(
    validatedEntries,
    crossArtifactValidation
  );
  const downstreamBundleDigest = computeConditionalArtifactDownstreamBundleDigest(
    inputDigest,
    planContentDigest,
    artifactsDigest
  );

  return Object.freeze({
    id,
    planId,
    productId,
    initiativeId,
    candidateId,
    revisionNumber: input.revisionNumber,
    ...(input.supersedesRevisionId
      ? {
          supersedesRevisionId: createEpicConditionalArtifactPlanRevisionId(
            input.supersedesRevisionId
          )
        }
      : {}),
    status: input.status,
    authorityClassification,
    pinnedInputs,
    entries: Object.freeze(validatedEntries),
    crossArtifactValidation,
    routedDiscoveries,
    inputDigest,
    planContentDigest,
    artifactsDigest,
    downstreamBundleDigest,
    createdAt: input.createdAt,
    createdBy: createActorId(input.createdBy),
    ...(input.approvedAt ? { approvedAt: input.approvedAt } : {}),
    ...(input.approvedBy ? { approvedBy: createActorId(input.approvedBy) } : {})
  });
}

const PROCESS_SIGNAL_REGEX =
  /\b(workflow|multi-step|step\s*1|step\s*2|sequence|approval\s+flow|handoff|orchestrat|pipeline|cross-actor|escalation\s+path)\b/i;
const STATE_SIGNAL_REGEX =
  /\b(state\s+machine|state\s+transition|lifecycle|status\s+transition|transitions?\s+from|draft\s+to\s+approved|pending\s+to\s+resolved)\b/i;
const SQL_SIGNAL_REGEX =
  /\b(sql|postgres(?:ql)?|database|relational\s+table|schema|column|foreign\s+key|migration|persist(?:s|ed|ing|ence|ent)?|storage\s+table|entity\s+table)\b/i;
const API_SIGNAL_REGEX =
  /\b(openapi|rest\s+(?:api|endpoint)|http\s+endpoint|api\s+endpoint|json\s+payload|webhook|\/api\/|\b(?:GET|POST|PUT|PATCH|DELETE)\s+\/)\b/i;
const UI_SIGNAL_REGEX =
  /\b(ui\b|user\s+interface|screen|dashboard|modal|dialog|form|button|page|panel|workspace|component|sidebar|table\s+view|wireframe)\b/i;

export function classifyConditionalArtifactApplicability(
  input: ClassifyConditionalArtifactApplicabilityInput
): readonly ClassifiedArtifactPlanEntry[] {
  const overrideByKind = new Map<ConditionalArtifactKind, FounderArtifactOverrideInput>();
  for (const override of input.overrides ?? []) {
    if (!override.rationale || override.rationale.trim().length === 0) {
      throw new EpicConditionalArtifactPlanValidationError(
        `Founder override for '${override.artifactKind}' requires a non-empty rationale`
      );
    }
    overrideByKind.set(override.artifactKind, override);
  }

  const reqSignals = input.requirementTexts.map((r) => ({
    id: r.revisionId,
    text: r.text
  }));

  const specSections = input.behavioralSpec?.sections ?? [];
  const sectionText = (keys: readonly string[]) =>
    specSections
      .filter((s) => keys.includes(s.sectionKey))
      .map((s) => `${s.summary}\n${s.clauses.map((c) => c.statement).join('\n')}`)
      .join('\n');
  const journeysText = sectionText(['journeys', 'functional-requirements']);
  const stateSectionText = sectionText([
    'state-data-permission-error-recovery',
    'business-rules',
    'functional-requirements'
  ]);

  const contracts = input.sharedSolutionDesign?.integrationContracts ?? [];
  const storageContracts = contracts.filter((c) => c.kind === 'storage-schema');
  const apiContracts = contracts.filter((c) => c.kind === 'api');
  const uiClientContracts = contracts.filter((c) => c.kind === 'ui-client-contract');
  const migrationConstraints = input.sharedSolutionDesign?.migrationConstraints ?? [];
  const sharedBoundaries = input.sharedSolutionDesign?.sharedBoundaries ?? [];
  const uiConstraintsApplicable =
    input.sharedSolutionDesign?.uiDesignConstraints.applicable ?? false;
  const behavioralUiApplicable = input.behavioralSpec?.uiContext.uiApplicability === 'applicable';

  const buildWithOverride = (
    kind: ConditionalArtifactKind,
    defaultResult: Omit<ClassifiedArtifactPlanEntry, 'artifactKind'>
  ): ClassifiedArtifactPlanEntry => {
    const override = overrideByKind.get(kind);
    if (!override) {
      return Object.freeze({ artifactKind: kind, ...defaultResult });
    }
    return Object.freeze({
      artifactKind: kind,
      applicability: override.decision === 'include' ? 'applicable' : 'skipped',
      proposalSource: 'founder-override',
      rationale: override.rationale.trim(),
      evidenceSignals: Object.freeze([...defaultResult.evidenceSignals]),
      founderOverride: Object.freeze({
        decision: override.decision,
        rationale: override.rationale.trim(),
        actorId: override.actorId,
        overriddenAt: override.overriddenAt
      })
    });
  };

  const results: ClassifiedArtifactPlanEntry[] = [];

  // 1. process-diagram
  {
    const matchingReqs = reqSignals
      .filter((r) => PROCESS_SIGNAL_REGEX.test(r.text))
      .map((r) => r.id);
    const hasSpecJourney = PROCESS_SIGNAL_REGEX.test(journeysText);
    const signals = [
      ...matchingReqs,
      ...(hasSpecJourney && input.behavioralSpec
        ? [`behavioral-spec:${input.behavioralSpec.id}:journeys`]
        : [])
    ];
    results.push(
      buildWithOverride(
        'process-diagram',
        signals.length > 0
          ? {
              applicability: 'applicable',
              proposalSource: 'deterministic-rule',
              rationale:
                'Multi-step workflow or cross-actor process detected in behavioral spec / requirements.',
              evidenceSignals: Object.freeze(signals)
            }
          : {
              applicability: 'skipped',
              proposalSource: 'deterministic-rule',
              rationale:
                'No multi-step workflow or cross-actor process requiring a process diagram.',
              evidenceSignals: Object.freeze([])
            }
      )
    );
  }

  // 2. state-diagram
  {
    const matchingReqs = reqSignals.filter((r) => STATE_SIGNAL_REGEX.test(r.text)).map((r) => r.id);
    const hasSpecState = STATE_SIGNAL_REGEX.test(stateSectionText);
    const signals = [
      ...matchingReqs,
      ...(hasSpecState && input.behavioralSpec
        ? [`behavioral-spec:${input.behavioralSpec.id}:state-data-permission-error-recovery`]
        : [])
    ];
    results.push(
      buildWithOverride(
        'state-diagram',
        signals.length > 0
          ? {
              applicability: 'applicable',
              proposalSource: 'deterministic-rule',
              rationale:
                'Explicit entity lifecycle states or transitions detected in behavioral spec / requirements.',
              evidenceSignals: Object.freeze(signals)
            }
          : {
              applicability: 'skipped',
              proposalSource: 'deterministic-rule',
              rationale: 'No explicit stateful lifecycle transitions requiring a state diagram.',
              evidenceSignals: Object.freeze([])
            }
      )
    );
  }

  // 3. prototype (UI-only / external design satisfaction)
  {
    const matchingUiReqs = reqSignals.filter((r) => UI_SIGNAL_REGEX.test(r.text)).map((r) => r.id);
    const signals = [
      ...matchingUiReqs,
      ...uiClientContracts.map((c) => `contract:${c.contractKey}`),
      ...(uiConstraintsApplicable && input.sharedSolutionDesign
        ? [`shared-design:${input.sharedSolutionDesign.id}:uiDesignConstraints`]
        : []),
      ...(behavioralUiApplicable && input.behavioralSpec
        ? [`behavioral-spec:${input.behavioralSpec.id}:uiContext`]
        : [])
    ];
    const hasUiScope = signals.length > 0;
    const visualContract = input.visualIntentContract;
    const designPolicy = evaluateDesignBranchPolicy(input.designBranch);
    const canSatisfyExternally =
      hasUiScope &&
      designPolicy.isDesignActive &&
      Boolean(input.externalDesignValid) &&
      Boolean(visualContract) &&
      visualContract!.applicability === 'applicable' &&
      (visualContract!.status === 'READY_FOR_APPROVAL' || visualContract!.status === 'APPROVED') &&
      visualContract!.screens.length > 0;

    if (!hasUiScope) {
      results.push(
        buildWithOverride('prototype', {
          applicability: 'skipped',
          proposalSource: 'deterministic-rule',
          rationale: 'No user-facing UI scope detected in epic.',
          evidenceSignals: Object.freeze([])
        })
      );
    } else if (canSatisfyExternally && visualContract) {
      const coveredScreenIds = visualContract.screens.map((s) => s.screenId);
      const coveredAssetHashes = Array.from(
        new Set(
          visualContract.screens
            .flatMap((s) => s.sourceReferences.map((ref) => ref.contentHash))
            .filter((h): h is string => Boolean(h && SHA256_64_REGEX.test(h)))
        )
      );
      results.push(
        buildWithOverride('prototype', {
          applicability: 'satisfied-by-external-design',
          proposalSource: 'deterministic-rule',
          rationale: `Visual-reference need satisfied by external Visual Intent Contract '${visualContract.id}' covering screen(s): ${coveredScreenIds.join(', ')}.`,
          evidenceSignals: Object.freeze([
            ...signals,
            `visual-intent-contract:${visualContract.id}`
          ]),
          externalDesignSatisfaction: Object.freeze({
            visualIntentContractRevisionId: visualContract.id,
            contractContentDigest: visualContract.contractContentDigest,
            contractStatus:
              visualContract.status === 'APPROVED' ? 'APPROVED' : 'READY_FOR_APPROVAL',
            ...(visualContract.pinnedInputs.productDesignSystem?.revisionId
              ? {
                  productDesignSystemRevisionId:
                    visualContract.pinnedInputs.productDesignSystem.revisionId
                }
              : {}),
            ...(visualContract.pinnedInputs.initiativeDesignPackage?.revisionId
              ? {
                  initiativeDesignPackageRevisionId:
                    visualContract.pinnedInputs.initiativeDesignPackage.revisionId
                }
              : {}),
            coveredScreenIds: Object.freeze(coveredScreenIds),
            coveredAssetHashes: Object.freeze(coveredAssetHashes),
            evidenceKind: 'external-visual-intent-contract'
          })
        })
      );
    } else {
      const deferredForInvalidExternalDesign =
        designPolicy.isDesignActive &&
        Boolean(visualContract) &&
        visualContract!.applicability === 'applicable' &&
        !input.externalDesignValid;
      results.push(
        buildWithOverride('prototype', {
          applicability: 'applicable',
          proposalSource: 'deterministic-rule',
          rationale: deferredForInvalidExternalDesign
            ? 'External Visual Intent Contract is attached with validation errors or unresolved gaps; internal prototype generation is deferred pending external design resolution.'
            : 'User-facing UI scope requires an internal validated prototype projection.',
          evidenceSignals: Object.freeze(signals)
        })
      );
    }
  }

  // 4. sql-schema
  {
    const matchingSqlReqs = reqSignals
      .filter((r) => SQL_SIGNAL_REGEX.test(r.text))
      .map((r) => r.id);
    const persistenceBoundaries = sharedBoundaries.filter((b) =>
      SQL_SIGNAL_REGEX.test(`${b.name} ${b.responsibility}`)
    );
    const signals = [
      ...storageContracts.map((c) => `contract:${c.contractKey}`),
      ...migrationConstraints.map((m) => `migration:${m.constraintKey}`),
      ...persistenceBoundaries.map((b) => `boundary:${b.boundaryKey}`),
      ...matchingSqlReqs
    ];
    results.push(
      buildWithOverride(
        'sql-schema',
        signals.length > 0
          ? {
              applicability: 'applicable',
              proposalSource: 'deterministic-rule',
              rationale:
                'Relational data model or persistence schema changes detected in shared solution design / requirements.',
              evidenceSignals: Object.freeze(signals)
            }
          : {
              applicability: 'skipped',
              proposalSource: 'deterministic-rule',
              rationale: 'No relational data model or persistence schema changes in epic scope.',
              evidenceSignals: Object.freeze([])
            }
      )
    );
  }

  // 5. openapi
  {
    const matchingApiReqs = reqSignals
      .filter((r) => API_SIGNAL_REGEX.test(r.text))
      .map((r) => r.id);
    const signals = [...apiContracts.map((c) => `contract:${c.contractKey}`), ...matchingApiReqs];
    results.push(
      buildWithOverride(
        'openapi',
        signals.length > 0
          ? {
              applicability: 'applicable',
              proposalSource: 'deterministic-rule',
              rationale:
                'External or internal HTTP/REST API surface detected in shared solution design / requirements.',
              evidenceSignals: Object.freeze(signals)
            }
          : {
              applicability: 'skipped',
              proposalSource: 'deterministic-rule',
              rationale: 'No external or internal HTTP API surface changes in epic scope.',
              evidenceSignals: Object.freeze([])
            }
      )
    );
  }

  return Object.freeze(results);
}

export interface ApproveConditionalArtifactPlanInput {
  readonly plan: EpicConditionalArtifactPlanRevision;
  readonly actor: AuthenticatedActor;
  readonly approvedAt: Instant;
  readonly readinessBlockers: readonly string[];
  readonly isStale: boolean;
  readonly staleReasons?: readonly string[];
}

export function approveEpicConditionalArtifactPlanRevision(
  input: ApproveConditionalArtifactPlanInput
): EpicConditionalArtifactPlanRevision {
  if (input.actor.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError('approve EpicConditionalArtifactPlanRevision');
  }
  if (!isValidInstant(input.approvedAt)) {
    throw new EpicConditionalArtifactPlanValidationError('Invalid approvedAt instant');
  }
  if (input.plan.status === 'SUPERSEDED') {
    throw new EpicConditionalArtifactPlanAuthorityViolationError(
      `Cannot approve superseded conditional artifact plan '${input.plan.id}'`
    );
  }
  if (input.plan.status === 'APPROVED') {
    throw new EpicConditionalArtifactPlanAuthorityViolationError(
      `Conditional artifact plan '${input.plan.id}' is already approved`
    );
  }

  const reasons: string[] = [];
  if (input.isStale) {
    reasons.push(
      ...(input.staleReasons && input.staleReasons.length > 0
        ? input.staleReasons
        : ['Conditional artifact plan is stale relative to live inputs'])
    );
  }
  reasons.push(...input.readinessBlockers);

  if (reasons.length > 0) {
    throw new EpicConditionalArtifactPlanApprovalBlockedError(input.plan.id, reasons);
  }

  return Object.freeze({
    ...input.plan,
    status: 'APPROVED',
    authorityClassification: 'founder-approved-artifact-plan',
    approvedAt: input.approvedAt,
    approvedBy: createActorId(input.actor.id)
  });
}
