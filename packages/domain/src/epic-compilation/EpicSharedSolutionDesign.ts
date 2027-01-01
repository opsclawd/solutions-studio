import type {
  ActorId,
  EngineeringDecisionId,
  Instant,
  RequirementRevisionId,
  RequirementsBaselineId
} from '../requirements/ids.js';
import {
  createActorId,
  createEngineeringDecisionId,
  createRequirementsBaselineId,
  isValidInstant
} from '../requirements/ids.js';
import type { EngineeringDecisionState } from '../requirements/EngineeringDecision.js';
import type {
  ContextManifestId,
  DesignArtifactRevisionId,
  InitiativeId,
  ProductId,
  RegisteredRepositoryId,
  RepositorySnapshotId
} from '../product/ids.js';
import {
  createInitiativeId,
  createProductId,
  createRegisteredRepositoryId,
  createRepositorySnapshotId
} from '../product/ids.js';
import type { DesignAssetRole } from '../product/DesignArtifact.js';
import type {
  DesignEvidenceCitation,
  SnapshotFileCategory
} from '../product/RepositoryContextSnapshot.js';
import { isReservedLegacyProductId } from '../product/Scope.js';
import { LegacyScopeAssignmentError } from '../product/errors.js';
import type { ActorType } from '../identity/AuthenticatedActor.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type {
  ArchitecturePolicyId,
  ArchitecturePolicyProfileKind,
  ArchitecturePolicyRevisionId
} from '../architecture-policy/index.js';
import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
import { sha256Hex } from '../roadmap/sha256.js';
import type {
  ArchitectureFoundationModelingProfile,
  ArchitectureFoundationPlanningMode
} from './EpicArchitectureFoundation.js';
import type {
  EpicArchitectureFoundationRevisionId,
  EpicBehavioralSpecRevisionId,
  EpicCompilationCandidateId,
  EpicSharedSolutionDesignId,
  EpicSharedSolutionDesignRevisionId
} from './ids.js';
import {
  createEpicArchitectureFoundationRevisionId,
  createEpicBehavioralSpecRevisionId,
  createEpicCompilationCandidateId,
  createEpicSharedSolutionDesignId,
  createEpicSharedSolutionDesignRevisionId
} from './ids.js';
import type {
  ArchitecturePolicyExceptionRef,
  PinnedSourceRevisionRef
} from './EpicCompilationManifest.js';
import {
  EpicSharedSolutionDesignAuthorityViolationError,
  EpicSharedSolutionDesignValidationError
} from './errors.js';

const SHA1_40_REGEX = /^[0-9a-f]{40}$/;
const SHA256_64_REGEX = /^[0-9a-f]{64}$/;

export const SHARED_SOLUTION_DESIGN_STATUSES = [
  'DRAFT',
  'PENDING_DECISIONS',
  'READY_FOR_APPROVAL',
  'APPROVED',
  'STALE',
  'SUPERSEDED'
] as const;
export type SharedSolutionDesignStatus = (typeof SHARED_SOLUTION_DESIGN_STATUSES)[number];

export const SHARED_SOLUTION_DESIGN_AUTHORITY_CLASSIFICATIONS = [
  'proposed-shared-design',
  'founder-approved-shared-design',
  'superseded-shared-design'
] as const;
export type SharedSolutionDesignAuthorityClassification =
  (typeof SHARED_SOLUTION_DESIGN_AUTHORITY_CLASSIFICATIONS)[number];

export const INTEGRATION_CONTRACT_KINDS = [
  'api',
  'event',
  'storage-schema',
  'application-port',
  'ui-client-contract'
] as const;
export type IntegrationContractKind = (typeof INTEGRATION_CONTRACT_KINDS)[number];

export const INTEGRATION_CONTRACT_COMPATIBILITY_STATUSES = [
  'compatible',
  'breaking-change-requires-migration',
  'incompatible-with-existing-contract'
] as const;
export type IntegrationContractCompatibilityStatus =
  (typeof INTEGRATION_CONTRACT_COMPATIBILITY_STATUSES)[number];

export const UI_DESIGN_DIVERGENCE_CATEGORIES = [
  'token-mismatch',
  'component-divergence',
  'route-divergence',
  'accessibility-gap',
  'layout-pattern-divergence',
  'external-html-reference-only'
] as const;
export type UiDesignDivergenceCategory = (typeof UI_DESIGN_DIVERGENCE_CATEGORIES)[number];

export const UI_DESIGN_DIVERGENCE_RESOLUTION_STATUSES = [
  'open',
  'deferred-to-design-reconciliation-161',
  'resolved-by-decision'
] as const;
export type UiDesignDivergenceResolutionStatus =
  (typeof UI_DESIGN_DIVERGENCE_RESOLUTION_STATUSES)[number];

export const SOLUTION_DESIGN_DECISION_CLASSES = [
  'business-material',
  'engineering-material-irreversible',
  'engineering-default'
] as const;
export type SolutionDesignDecisionClass = (typeof SOLUTION_DESIGN_DECISION_CLASSES)[number];

export const SOLUTION_DESIGN_DECISION_STATUSES = [
  'proposed',
  'accepted-engineering-decision',
  'routed-to-founder',
  'resolved-by-founder',
  'rejected'
] as const;
export type SolutionDesignDecisionStatus = (typeof SOLUTION_DESIGN_DECISION_STATUSES)[number];

export const SOLUTION_DESIGN_ASSUMPTION_STATUSES = [
  'unverified',
  'verified',
  'accepted-by-founder',
  'rejected'
] as const;
export type SolutionDesignAssumptionStatus = (typeof SOLUTION_DESIGN_ASSUMPTION_STATUSES)[number];

export const SOLUTION_DESIGN_CONFLICT_TYPES = [
  'policy-violation',
  'foundation-mismatch',
  'accepted-decision-conflict',
  'incompatible-contract',
  'untrusted-doc-authority-claim'
] as const;
export type SolutionDesignConflictType = (typeof SOLUTION_DESIGN_CONFLICT_TYPES)[number];

export const SOLUTION_DESIGN_CONFLICT_RESOLUTION_STATUSES = [
  'open',
  'resolved-by-exception',
  'resolved-by-decision'
] as const;
export type SolutionDesignConflictResolutionStatus =
  (typeof SOLUTION_DESIGN_CONFLICT_RESOLUTION_STATUSES)[number];

export interface ProvenanceResolutionRef {
  readonly kind: 'engineering-decision' | 'policy-exception' | 'founder-decision';
  readonly id: string;
  readonly digest?: string;
}

export interface ObservedRepoCitation {
  readonly path: string;
  readonly contentHash: string;
  readonly locator: string;
  readonly fileCategory: SnapshotFileCategory;
  readonly authorityClassification: 'observed-repository-convention';
}

export interface DesignAlternativeOption {
  readonly option: string;
  readonly pros: readonly string[];
  readonly cons: readonly string[];
}

export interface PinnedEngineeringDecisionRef {
  readonly decisionId: EngineeringDecisionId | string;
  readonly state: EngineeringDecisionState;
  readonly digest: string;
  readonly acceptedBy?: string;
  readonly acceptedAt?: Instant;
}

export interface PinnedPolicyConstraintRef {
  readonly revisionId: string;
  readonly digest: string;
}

export type SharedSolutionDesignTargetContext =
  | {
      readonly kind: 'repository-snapshot';
      readonly repositoryId: RegisteredRepositoryId;
      readonly snapshotId: RepositorySnapshotId;
      readonly commitSha: string;
      readonly manifestDigest: string;
    }
  | {
      readonly kind: 'declared-unseeded-empty';
      readonly prospectiveRepositorySlug: string;
    };

export interface SharedSolutionDesignPinnedInputs {
  readonly approvedBaselineId: RequirementsBaselineId;
  readonly approvedBaselineDigest: string;
  readonly behavioralSpecRevisionId?: EpicBehavioralSpecRevisionId;
  readonly behavioralSpecContentDigest?: string;
  readonly policyId: ArchitecturePolicyId | string;
  readonly policyRevisionId: ArchitecturePolicyRevisionId | string;
  readonly policyRevisionNumber: number;
  readonly policyDigest: string;
  readonly effectivePolicyDigest: string;
  readonly policyProfileKind: ArchitecturePolicyProfileKind;
  readonly appliedExceptionRefs: readonly ArchitecturePolicyExceptionRef[];
  readonly architectureFoundationRevisionId: EpicArchitectureFoundationRevisionId;
  readonly architectureFoundationContentDigest: string;
  readonly architectureFoundationPlanningMode: ArchitectureFoundationPlanningMode;
  readonly architectureFoundationModelingProfile: ArchitectureFoundationModelingProfile;
  readonly pinnedEngineeringDecisions: readonly PinnedEngineeringDecisionRef[];
  readonly pinnedPolicyConstraints: readonly PinnedPolicyConstraintRef[];
  readonly pinnedSourceRevisions: readonly PinnedSourceRevisionRef[];
  readonly targetContext: SharedSolutionDesignTargetContext;
  readonly pinnedDesignArtifacts: {
    readonly productDesignSystemRevisionId?: DesignArtifactRevisionId;
    readonly productDesignSystemDigest?: string;
    readonly initiativeDesignPackageRevisionId?: DesignArtifactRevisionId;
    readonly initiativeDesignPackageDigest?: string;
  };
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
}

export interface SharedBoundaryConstraint {
  readonly boundaryKey: string;
  readonly name: string;
  readonly responsibility: string;
  readonly boundedContextName?: string;
  readonly dependencyDirectionRules: readonly string[];
  readonly allowedCrossContextContracts: readonly string[];
  readonly portsAndCompositionRoots: readonly string[];
  readonly applicableInvariants: readonly string[];
  readonly policyRuleKeys: readonly string[];
  readonly observedRepoRefs: readonly ObservedRepoCitation[];
  readonly rationale: string;
}

export interface SharedIntegrationContract {
  readonly contractKey: string;
  readonly kind: IntegrationContractKind;
  readonly producerBoundary: string;
  readonly consumerBoundaries: readonly string[];
  readonly contractSummary: string;
  readonly versioningAndCompatibilityRule: string;
  readonly compatibilityStatus: IntegrationContractCompatibilityStatus;
  readonly migrationPlanSummary?: string;
  readonly acceptedExceptionOrDecisionRef?: ProvenanceResolutionRef;
  readonly alternativesConsidered: readonly DesignAlternativeOption[];
  readonly rationale: string;
  readonly observedRepoRefs: readonly ObservedRepoCitation[];
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
}

export interface MigrationCompatibilityConstraint {
  readonly constraintKey: string;
  readonly category: string;
  readonly statement: string;
  readonly rationale: string;
  readonly alternativesConsidered: readonly DesignAlternativeOption[];
  readonly reversible: boolean;
  readonly policyRuleKeys: readonly string[];
  readonly observedRepoRefs: readonly ObservedRepoCitation[];
}

export interface SecurityAuthorityConstraint {
  readonly constraintKey: string;
  readonly statement: string;
  readonly enforcementLayer: string;
  readonly policyConstraintRevisionIds: readonly string[];
  readonly policyRuleKeys: readonly string[];
  readonly rationale: string;
}

export interface ExternalReferenceArtifactRef {
  readonly designArtifactRevisionId: DesignArtifactRevisionId;
  readonly role: DesignAssetRole;
  readonly digest: string;
  readonly referenceOnly: true;
  readonly summary: string;
}

export interface UiDesignDivergence {
  readonly divergenceKey: string;
  readonly category: UiDesignDivergenceCategory;
  readonly materiality: 'material' | 'advisory';
  readonly summary: string;
  readonly observedRepoRefs: readonly ObservedRepoCitation[];
  readonly externalDesignRevisionId?: DesignArtifactRevisionId;
  readonly resolutionStatus: UiDesignDivergenceResolutionStatus;
  readonly resolvedByRef?: ProvenanceResolutionRef;
  readonly linkedFindingOrDecisionId?: string;
}

export interface UiDesignConstraintsSpec {
  readonly applicable: boolean;
  readonly notApplicableRationale?: string;
  readonly implementationOwner: 'target-repository';
  readonly observedTokensAndThemes: readonly DesignEvidenceCitation[];
  readonly observedComponentLibraries: readonly {
    readonly name: string;
    readonly version?: string;
    readonly sourceCitation: DesignEvidenceCitation;
  }[];
  readonly observedRoutes: readonly DesignEvidenceCitation[];
  readonly observedAccessibilityAndTestSignals: readonly DesignEvidenceCitation[];
  readonly surfacedDesignContradictions: readonly string[];
  readonly externalReferenceArtifacts: readonly ExternalReferenceArtifactRef[];
  readonly divergences: readonly UiDesignDivergence[];
}

export interface SolutionDesignDecisionItem {
  readonly decisionKey: string;
  readonly title: string;
  readonly decisionClass: SolutionDesignDecisionClass;
  readonly proposedChoice: string;
  readonly alternativesConsidered: readonly DesignAlternativeOption[];
  readonly rationale: string;
  readonly costOrReversibilityNote: string;
  readonly requiresFounderDecision: boolean;
  readonly status: SolutionDesignDecisionStatus;
  readonly linkedEngineeringDecisionId?: EngineeringDecisionId;
  readonly linkedFindingId?: string;
  readonly linkedProposalId?: string;
  readonly provenanceKind:
    'engineering-decision' | 'founder-business-decision' | 'policy-constraint';
}

export interface SolutionDesignAssumption {
  readonly assumptionKey: string;
  readonly statement: string;
  readonly groundedInEvidence: boolean;
  readonly materiality: 'material' | 'advisory';
  readonly status: SolutionDesignAssumptionStatus;
  readonly resolvedByRef?: {
    readonly kind: 'founder-decision' | 'engineering-decision';
    readonly id: string;
    readonly digest?: string;
  };
  readonly rationale: string;
}

export interface SolutionDesignArchitectureConflict {
  readonly conflictKey: string;
  readonly conflictType: SolutionDesignConflictType;
  readonly description: string;
  readonly materiality: 'material' | 'advisory';
  readonly resolutionStatus: SolutionDesignConflictResolutionStatus;
  readonly resolvedByRef?: ProvenanceResolutionRef;
  readonly linkedRefId?: string;
}

export interface UntrustedRepoEvidenceCitation {
  readonly path: string;
  readonly contentHash: string;
  readonly fileCategory: SnapshotFileCategory;
  readonly authorityClassification: 'untrusted-repository-evidence';
  readonly executableInstruction: false;
  readonly summary: string;
}

export interface DownstreamStoryConstraintBundle {
  readonly bundleVersion: 1;
  readonly pinnedRevisions: {
    readonly approvedBaselineId: RequirementsBaselineId;
    readonly approvedBaselineDigest: string;
    readonly policyId: ArchitecturePolicyId | string;
    readonly policyRevisionId: ArchitecturePolicyRevisionId | string;
    readonly policyRevisionNumber: number;
    readonly policyDigest: string;
    readonly effectivePolicyDigest: string;
    readonly policyProfileKind: ArchitecturePolicyProfileKind;
    readonly appliedExceptionRefs: readonly ArchitecturePolicyExceptionRef[];
    readonly architectureFoundationRevisionId: EpicArchitectureFoundationRevisionId;
    readonly architectureFoundationContentDigest: string;
    readonly planningMode: ArchitectureFoundationPlanningMode;
    readonly modelingProfile: ArchitectureFoundationModelingProfile;
    readonly sharedSolutionDesignRevisionId: EpicSharedSolutionDesignRevisionId;
    readonly sharedSolutionDesignContentDigest: string;
    readonly acceptedEngineeringDecisions: readonly {
      readonly decisionId: EngineeringDecisionId | string;
      readonly statement: string;
      readonly rationale: string;
      readonly digest: string;
      readonly acceptedBy?: string;
      readonly acceptedAt?: Instant;
    }[];
    readonly pinnedPolicyConstraints: readonly PinnedPolicyConstraintRef[];
    readonly pinnedDesignArtifacts: SharedSolutionDesignPinnedInputs['pinnedDesignArtifacts'];
    readonly pinnedRepositorySnapshot?: {
      readonly repositoryId: RegisteredRepositoryId;
      readonly snapshotId: RepositorySnapshotId;
      readonly commitSha: string;
      readonly manifestDigest: string;
    };
  };
  readonly normativeArchitectureRules: readonly {
    readonly ruleKey: string;
    readonly category: string;
    readonly statement: string;
    readonly enforcementLayer: string;
    readonly policyRuleKeys: readonly string[];
  }[];
  readonly boundaryAndDependencyRules: readonly {
    readonly boundaryKey: string;
    readonly name: string;
    readonly responsibility: string;
    readonly dependencyDirectionRules: readonly string[];
    readonly applicableInvariants: readonly string[];
    readonly boundedContextName?: string;
    readonly allowedCrossContextContracts: readonly string[];
    readonly portsAndCompositionRoots: readonly string[];
  }[];
  readonly sharedContractRefs: readonly {
    readonly contractKey: string;
    readonly kind: IntegrationContractKind;
    readonly producerBoundary: string;
    readonly consumerBoundaries: readonly string[];
    readonly contractSummary: string;
    readonly versioningAndCompatibilityRule: string;
    readonly compatibilityStatus: IntegrationContractCompatibilityStatus;
    readonly acceptedExceptionOrDecisionRef?: ProvenanceResolutionRef;
  }[];
  readonly securityAndMigrationObligations: readonly {
    readonly obligationKey: string;
    readonly kind: 'security' | 'migration';
    readonly statement: string;
    readonly enforcementLayer: string;
    readonly reversible?: boolean;
  }[];
  readonly uiReuseConstraints: {
    readonly applicable: boolean;
    readonly notApplicableRationale?: string;
    readonly implementationOwner: 'target-repository';
    readonly referenceOnlyExternalHtmlCss: true;
    readonly requiredTokenAndThemeRefs: readonly DesignEvidenceCitation[];
    readonly requiredComponentLibraryRefs: readonly {
      readonly name: string;
      readonly sourceCitation: DesignEvidenceCitation;
    }[];
    readonly observedRouteRefs: readonly DesignEvidenceCitation[];
    readonly accessibilityAndTestSignals: readonly DesignEvidenceCitation[];
    readonly unresolvedDivergenceKeys: readonly string[];
  };
  readonly verificationObligations: readonly {
    readonly obligationKey: string;
    readonly category:
      | 'boundary-direction'
      | 'domain-invariant'
      | 'contract-compatibility'
      | 'security-authority'
      | 'ui-accessibility-reuse';
    readonly targetBoundaryOrContract: string;
    readonly verificationExpectation: string;
    readonly excludesOperatorSeedTasks: true;
  }[];
  readonly deferredToSdlc: readonly string[];
}

export interface SharedSolutionDesignApprovalRecord {
  readonly approvedBy: ActorId;
  readonly actorType: 'human';
  readonly approvedAt: Instant;
  readonly rationale: string;
  readonly pinnedContentDigest: string;
}

export interface EpicSharedSolutionDesignRevision {
  readonly id: EpicSharedSolutionDesignRevisionId;
  readonly designId: EpicSharedSolutionDesignId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: EpicSharedSolutionDesignRevisionId;
  readonly supersededByRevisionId?: EpicSharedSolutionDesignRevisionId;
  readonly status: SharedSolutionDesignStatus;
  readonly authorityClassification: SharedSolutionDesignAuthorityClassification;
  readonly pinnedInputs: SharedSolutionDesignPinnedInputs;
  readonly rationaleSummary: string;
  readonly sharedBoundaries: readonly SharedBoundaryConstraint[];
  readonly integrationContracts: readonly SharedIntegrationContract[];
  readonly migrationConstraints: readonly MigrationCompatibilityConstraint[];
  readonly securityConstraints: readonly SecurityAuthorityConstraint[];
  readonly uiDesignConstraints: UiDesignConstraintsSpec;
  readonly designDecisions: readonly SolutionDesignDecisionItem[];
  readonly assumptions: readonly SolutionDesignAssumption[];
  readonly architectureConflicts: readonly SolutionDesignArchitectureConflict[];
  readonly untrustedEvidenceCitations: readonly UntrustedRepoEvidenceCitation[];
  readonly deferredToSdlc: readonly string[];
  readonly downstreamConstraintBundle: DownstreamStoryConstraintBundle;
  readonly inputDigest: string;
  readonly contractsDigest: string;
  readonly uiConstraintsDigest: string;
  readonly downstreamConstraintBundleDigest: string;
  readonly contentDigest: string;
  readonly approvalRecord?: SharedSolutionDesignApprovalRecord;
  readonly createdAt: Instant;
  readonly createdBy: string;
}

export interface CreateEpicSharedSolutionDesignRevisionParams {
  readonly id: EpicSharedSolutionDesignRevisionId | string;
  readonly designId: EpicSharedSolutionDesignId | string;
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly candidateId: EpicCompilationCandidateId | string;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: EpicSharedSolutionDesignRevisionId | string;
  readonly supersededByRevisionId?: EpicSharedSolutionDesignRevisionId | string;
  readonly status: SharedSolutionDesignStatus;
  readonly authorityClassification?: SharedSolutionDesignAuthorityClassification;
  readonly pinnedInputs: SharedSolutionDesignPinnedInputs;
  readonly rationaleSummary: string;
  readonly sharedBoundaries: readonly SharedBoundaryConstraint[];
  readonly integrationContracts: readonly SharedIntegrationContract[];
  readonly migrationConstraints: readonly MigrationCompatibilityConstraint[];
  readonly securityConstraints: readonly SecurityAuthorityConstraint[];
  readonly uiDesignConstraints: UiDesignConstraintsSpec;
  readonly designDecisions: readonly SolutionDesignDecisionItem[];
  readonly assumptions: readonly SolutionDesignAssumption[];
  readonly architectureConflicts: readonly SolutionDesignArchitectureConflict[];
  readonly untrustedEvidenceCitations: readonly UntrustedRepoEvidenceCitation[];
  readonly deferredToSdlc: readonly string[];
  readonly approvalRecord?: {
    readonly approvedBy: ActorId | string;
    readonly actorType: ActorType;
    readonly approvedAt: Instant;
    readonly rationale: string;
    readonly pinnedContentDigest: string;
  };
  readonly createdAt: Instant;
  readonly createdBy: string;
}

function freezeCitation(c: DesignEvidenceCitation): DesignEvidenceCitation {
  return Object.freeze({
    path: c.path,
    contentHash: c.contentHash,
    locator: c.locator,
    ...(c.startLine !== undefined ? { startLine: c.startLine } : {}),
    ...(c.endLine !== undefined ? { endLine: c.endLine } : {}),
    fileCategory: c.fileCategory
  });
}

function freezeObservedRepoCitation(c: ObservedRepoCitation): ObservedRepoCitation {
  return Object.freeze({
    path: c.path,
    contentHash: c.contentHash,
    locator: c.locator,
    fileCategory: c.fileCategory,
    authorityClassification: 'observed-repository-convention'
  });
}

function freezeAlternatives(
  alts: readonly DesignAlternativeOption[]
): readonly DesignAlternativeOption[] {
  return Object.freeze(
    alts.map((a) =>
      Object.freeze({
        option: a.option,
        pros: Object.freeze([...a.pros]),
        cons: Object.freeze([...a.cons])
      })
    )
  );
}

function freezeProvenanceRef(ref: ProvenanceResolutionRef): ProvenanceResolutionRef {
  return Object.freeze({
    kind: ref.kind,
    id: ref.id,
    ...(ref.digest !== undefined ? { digest: ref.digest } : {})
  });
}

export function computeSharedSolutionDesignInputDigest(
  pinnedInputs: SharedSolutionDesignPinnedInputs
): string {
  return sha256Hex(canonicalJsonStringify(pinnedInputs));
}

export function computeSharedSolutionDesignContractsDigest(input: {
  readonly sharedBoundaries: readonly SharedBoundaryConstraint[];
  readonly integrationContracts: readonly SharedIntegrationContract[];
  readonly migrationConstraints: readonly MigrationCompatibilityConstraint[];
  readonly securityConstraints: readonly SecurityAuthorityConstraint[];
}): string {
  return sha256Hex(canonicalJsonStringify(input));
}

export function computeSharedSolutionDesignUiDigest(
  uiDesignConstraints: UiDesignConstraintsSpec
): string {
  return sha256Hex(canonicalJsonStringify(uiDesignConstraints));
}

export function computeDownstreamConstraintBundleDigest(
  bundle: DownstreamStoryConstraintBundle
): string {
  return sha256Hex(canonicalJsonStringify(bundle));
}

export function computeSharedSolutionDesignContentDigest(input: {
  readonly inputDigest: string;
  readonly rationaleSummary: string;
  readonly contractsDigest: string;
  readonly uiConstraintsDigest: string;
  readonly designDecisions: readonly SolutionDesignDecisionItem[];
  readonly assumptions: readonly SolutionDesignAssumption[];
  readonly architectureConflicts: readonly SolutionDesignArchitectureConflict[];
  readonly untrustedEvidenceCitations: readonly UntrustedRepoEvidenceCitation[];
  readonly deferredToSdlc: readonly string[];
}): string {
  return sha256Hex(canonicalJsonStringify(input));
}

export function buildDownstreamStoryConstraintBundle(input: {
  readonly revisionId: EpicSharedSolutionDesignRevisionId;
  readonly contentDigest: string;
  readonly pinnedInputs: SharedSolutionDesignPinnedInputs;
  readonly sharedBoundaries: readonly SharedBoundaryConstraint[];
  readonly integrationContracts: readonly SharedIntegrationContract[];
  readonly migrationConstraints: readonly MigrationCompatibilityConstraint[];
  readonly securityConstraints: readonly SecurityAuthorityConstraint[];
  readonly uiDesignConstraints: UiDesignConstraintsSpec;
  readonly designDecisions: readonly SolutionDesignDecisionItem[];
  readonly deferredToSdlc: readonly string[];
}): DownstreamStoryConstraintBundle {
  const { pinnedInputs } = input;
  const isLightweight =
    pinnedInputs.architectureFoundationModelingProfile === 'lightweight-crud-layered';

  const acceptedDecisionMap = new Map<string, SolutionDesignDecisionItem>();
  for (const item of input.designDecisions) {
    if (item.linkedEngineeringDecisionId && item.status === 'accepted-engineering-decision') {
      acceptedDecisionMap.set(item.linkedEngineeringDecisionId, item);
    }
  }

  const acceptedEngineeringDecisions = Object.freeze(
    pinnedInputs.pinnedEngineeringDecisions
      .filter((d) => d.state === 'ACCEPTED')
      .map((d) => {
        const linked = acceptedDecisionMap.get(d.decisionId);
        return Object.freeze({
          decisionId: d.decisionId,
          statement: linked?.proposedChoice ?? `Accepted engineering decision '${d.decisionId}'`,
          rationale: linked?.rationale ?? 'Accepted engineering decision',
          digest: d.digest,
          ...(d.acceptedBy ? { acceptedBy: d.acceptedBy } : {}),
          ...(d.acceptedAt ? { acceptedAt: d.acceptedAt } : {})
        });
      })
  );

  const normativeArchitectureRules = Object.freeze([
    ...input.securityConstraints.map((sc) =>
      Object.freeze({
        ruleKey: sc.constraintKey,
        category: 'security-authority',
        statement: sc.statement,
        enforcementLayer: sc.enforcementLayer,
        policyRuleKeys: Object.freeze([...sc.policyRuleKeys])
      })
    ),
    ...input.migrationConstraints.map((mc) =>
      Object.freeze({
        ruleKey: mc.constraintKey,
        category: `migration:${mc.category}`,
        statement: mc.statement,
        enforcementLayer: 'persistence-and-contracts',
        policyRuleKeys: Object.freeze([...mc.policyRuleKeys])
      })
    )
  ]);

  const boundaryAndDependencyRules = Object.freeze(
    input.sharedBoundaries.map((b) =>
      Object.freeze({
        boundaryKey: b.boundaryKey,
        name: b.name,
        responsibility: b.responsibility,
        dependencyDirectionRules: Object.freeze([...b.dependencyDirectionRules]),
        applicableInvariants: Object.freeze([...b.applicableInvariants]),
        ...(!isLightweight && b.boundedContextName
          ? { boundedContextName: b.boundedContextName }
          : {}),
        allowedCrossContextContracts: Object.freeze([...b.allowedCrossContextContracts]),
        portsAndCompositionRoots: isLightweight
          ? Object.freeze([])
          : Object.freeze([...b.portsAndCompositionRoots])
      })
    )
  );

  const sharedContractRefs = Object.freeze(
    input.integrationContracts.map((c) =>
      Object.freeze({
        contractKey: c.contractKey,
        kind: c.kind,
        producerBoundary: c.producerBoundary,
        consumerBoundaries: Object.freeze([...c.consumerBoundaries]),
        contractSummary: c.contractSummary,
        versioningAndCompatibilityRule: c.versioningAndCompatibilityRule,
        compatibilityStatus: c.compatibilityStatus,
        ...(c.acceptedExceptionOrDecisionRef
          ? {
              acceptedExceptionOrDecisionRef: freezeProvenanceRef(c.acceptedExceptionOrDecisionRef)
            }
          : {})
      })
    )
  );

  const securityAndMigrationObligations = Object.freeze([
    ...input.securityConstraints.map((sc) =>
      Object.freeze({
        obligationKey: sc.constraintKey,
        kind: 'security' as const,
        statement: sc.statement,
        enforcementLayer: sc.enforcementLayer
      })
    ),
    ...input.migrationConstraints.map((mc) =>
      Object.freeze({
        obligationKey: mc.constraintKey,
        kind: 'migration' as const,
        statement: mc.statement,
        enforcementLayer: 'persistence-and-contracts',
        reversible: mc.reversible
      })
    )
  ]);

  const verificationObligations: DownstreamStoryConstraintBundle['verificationObligations'][number][] =
    [];

  for (const b of input.sharedBoundaries) {
    if (b.dependencyDirectionRules.length > 0) {
      verificationObligations.push(
        Object.freeze({
          obligationKey: `verify-boundary-${b.boundaryKey}`,
          category: 'boundary-direction',
          targetBoundaryOrContract: b.boundaryKey,
          verificationExpectation: b.dependencyDirectionRules.join('; '),
          excludesOperatorSeedTasks: true
        })
      );
    }
    if (b.applicableInvariants.length > 0) {
      verificationObligations.push(
        Object.freeze({
          obligationKey: `verify-invariants-${b.boundaryKey}`,
          category: 'domain-invariant',
          targetBoundaryOrContract: b.boundaryKey,
          verificationExpectation: b.applicableInvariants.join('; '),
          excludesOperatorSeedTasks: true
        })
      );
    }
  }

  for (const c of input.integrationContracts) {
    verificationObligations.push(
      Object.freeze({
        obligationKey: `verify-contract-${c.contractKey}`,
        category: 'contract-compatibility',
        targetBoundaryOrContract: c.contractKey,
        verificationExpectation: c.versioningAndCompatibilityRule,
        excludesOperatorSeedTasks: true
      })
    );
  }

  for (const sc of input.securityConstraints) {
    verificationObligations.push(
      Object.freeze({
        obligationKey: `verify-security-${sc.constraintKey}`,
        category: 'security-authority',
        targetBoundaryOrContract: sc.enforcementLayer,
        verificationExpectation: sc.statement,
        excludesOperatorSeedTasks: true
      })
    );
  }

  if (input.uiDesignConstraints.applicable) {
    verificationObligations.push(
      Object.freeze({
        obligationKey: 'verify-ui-reuse-and-a11y',
        category: 'ui-accessibility-reuse',
        targetBoundaryOrContract: 'target-repository-ui',
        verificationExpectation:
          'Verify reuse of observed design tokens/components and accessibility conformance without replacing target-repository UI architecture',
        excludesOperatorSeedTasks: true
      })
    );
  }

  return Object.freeze({
    bundleVersion: 1,
    pinnedRevisions: Object.freeze({
      approvedBaselineId: pinnedInputs.approvedBaselineId,
      approvedBaselineDigest: pinnedInputs.approvedBaselineDigest,
      policyId: pinnedInputs.policyId,
      policyRevisionId: pinnedInputs.policyRevisionId,
      policyRevisionNumber: pinnedInputs.policyRevisionNumber,
      policyDigest: pinnedInputs.policyDigest,
      effectivePolicyDigest: pinnedInputs.effectivePolicyDigest,
      policyProfileKind: pinnedInputs.policyProfileKind,
      appliedExceptionRefs: Object.freeze([...pinnedInputs.appliedExceptionRefs]),
      architectureFoundationRevisionId: pinnedInputs.architectureFoundationRevisionId,
      architectureFoundationContentDigest: pinnedInputs.architectureFoundationContentDigest,
      planningMode: pinnedInputs.architectureFoundationPlanningMode,
      modelingProfile: pinnedInputs.architectureFoundationModelingProfile,
      sharedSolutionDesignRevisionId: input.revisionId,
      sharedSolutionDesignContentDigest: input.contentDigest,
      acceptedEngineeringDecisions,
      pinnedPolicyConstraints: Object.freeze([...pinnedInputs.pinnedPolicyConstraints]),
      pinnedDesignArtifacts: Object.freeze({ ...pinnedInputs.pinnedDesignArtifacts }),
      ...(pinnedInputs.targetContext.kind === 'repository-snapshot'
        ? {
            pinnedRepositorySnapshot: Object.freeze({
              repositoryId: pinnedInputs.targetContext.repositoryId,
              snapshotId: pinnedInputs.targetContext.snapshotId,
              commitSha: pinnedInputs.targetContext.commitSha,
              manifestDigest: pinnedInputs.targetContext.manifestDigest
            })
          }
        : {})
    }),
    normativeArchitectureRules,
    boundaryAndDependencyRules,
    sharedContractRefs,
    securityAndMigrationObligations,
    uiReuseConstraints: Object.freeze({
      applicable: input.uiDesignConstraints.applicable,
      ...(input.uiDesignConstraints.notApplicableRationale
        ? { notApplicableRationale: input.uiDesignConstraints.notApplicableRationale }
        : {}),
      implementationOwner: 'target-repository',
      referenceOnlyExternalHtmlCss: true,
      requiredTokenAndThemeRefs: Object.freeze(
        input.uiDesignConstraints.observedTokensAndThemes.map(freezeCitation)
      ),
      requiredComponentLibraryRefs: Object.freeze(
        input.uiDesignConstraints.observedComponentLibraries.map((lib) =>
          Object.freeze({
            name: lib.name,
            sourceCitation: freezeCitation(lib.sourceCitation)
          })
        )
      ),
      observedRouteRefs: Object.freeze(
        input.uiDesignConstraints.observedRoutes.map(freezeCitation)
      ),
      accessibilityAndTestSignals: Object.freeze(
        input.uiDesignConstraints.observedAccessibilityAndTestSignals.map(freezeCitation)
      ),
      unresolvedDivergenceKeys: Object.freeze(
        input.uiDesignConstraints.divergences
          .filter((d) => d.resolutionStatus !== 'resolved-by-decision')
          .map((d) => d.divergenceKey)
      )
    }),
    verificationObligations: Object.freeze(verificationObligations),
    deferredToSdlc: Object.freeze([...input.deferredToSdlc])
  });
}

export function createEpicSharedSolutionDesignRevision(
  params: CreateEpicSharedSolutionDesignRevisionParams
): EpicSharedSolutionDesignRevision {
  const id = createEpicSharedSolutionDesignRevisionId(params.id);
  const designId = createEpicSharedSolutionDesignId(params.designId);
  const productId = createProductId(params.productId);
  const initiativeId = createInitiativeId(params.initiativeId);
  const candidateId = createEpicCompilationCandidateId(params.candidateId);

  if (isReservedLegacyProductId(productId)) {
    throw new LegacyScopeAssignmentError(productId);
  }
  if (!Number.isInteger(params.revisionNumber) || params.revisionNumber < 1) {
    throw new EpicSharedSolutionDesignValidationError(
      'Shared solution design revisionNumber must be an integer >= 1'
    );
  }
  if (!SHARED_SOLUTION_DESIGN_STATUSES.includes(params.status)) {
    throw new EpicSharedSolutionDesignValidationError(
      `Invalid shared solution design status '${String(params.status)}'`
    );
  }
  if (!isValidInstant(params.createdAt)) {
    throw new EpicSharedSolutionDesignValidationError(
      `Invalid createdAt instant '${String(params.createdAt)}'`
    );
  }
  if (!params.createdBy || params.createdBy.trim().length === 0) {
    throw new EpicSharedSolutionDesignValidationError('createdBy must be non-empty');
  }
  if (!params.rationaleSummary || params.rationaleSummary.trim().length === 0) {
    throw new EpicSharedSolutionDesignValidationError('rationaleSummary must be non-empty');
  }

  const authorityClassification: SharedSolutionDesignAuthorityClassification =
    params.authorityClassification ??
    (params.status === 'APPROVED'
      ? 'founder-approved-shared-design'
      : params.status === 'SUPERSEDED'
        ? 'superseded-shared-design'
        : 'proposed-shared-design');

  if (!SHARED_SOLUTION_DESIGN_AUTHORITY_CLASSIFICATIONS.includes(authorityClassification)) {
    throw new EpicSharedSolutionDesignValidationError(
      `Invalid authorityClassification '${String(authorityClassification)}'`
    );
  }

  if (params.uiDesignConstraints.implementationOwner !== 'target-repository') {
    throw new EpicSharedSolutionDesignAuthorityViolationError(
      "uiDesignConstraints.implementationOwner must be 'target-repository'"
    );
  }

  for (const ext of params.uiDesignConstraints.externalReferenceArtifacts) {
    if (ext.referenceOnly !== true) {
      throw new EpicSharedSolutionDesignAuthorityViolationError(
        `External reference artifact '${ext.designArtifactRevisionId}' must have referenceOnly: true`
      );
    }
  }

  for (const untrusted of params.untrustedEvidenceCitations) {
    if (
      untrusted.authorityClassification !== 'untrusted-repository-evidence' ||
      untrusted.executableInstruction !== false
    ) {
      throw new EpicSharedSolutionDesignAuthorityViolationError(
        `Untrusted repository evidence '${untrusted.path}' must have authorityClassification 'untrusted-repository-evidence' and executableInstruction: false`
      );
    }
  }

  const p = params.pinnedInputs;
  if (!SHA256_64_REGEX.test(p.approvedBaselineDigest)) {
    throw new EpicSharedSolutionDesignValidationError(
      'pinnedInputs.approvedBaselineDigest must be a 64-char SHA-256 hex digest'
    );
  }
  if (!SHA256_64_REGEX.test(p.policyDigest) || !SHA256_64_REGEX.test(p.effectivePolicyDigest)) {
    throw new EpicSharedSolutionDesignValidationError(
      'pinnedInputs.policyDigest and effectivePolicyDigest must be 64-char SHA-256 hex digests'
    );
  }
  if (!SHA256_64_REGEX.test(p.architectureFoundationContentDigest)) {
    throw new EpicSharedSolutionDesignValidationError(
      'pinnedInputs.architectureFoundationContentDigest must be a 64-char SHA-256 hex digest'
    );
  }
  if (p.targetContext.kind === 'repository-snapshot') {
    if (!SHA1_40_REGEX.test(p.targetContext.commitSha)) {
      throw new EpicSharedSolutionDesignValidationError(
        'pinnedInputs.targetContext.commitSha must be a 40-char SHA-1 hex digest'
      );
    }
    if (!SHA256_64_REGEX.test(p.targetContext.manifestDigest)) {
      throw new EpicSharedSolutionDesignValidationError(
        'pinnedInputs.targetContext.manifestDigest must be a 64-char SHA-256 hex digest'
      );
    }
  } else if (!p.targetContext.prospectiveRepositorySlug.trim()) {
    throw new EpicSharedSolutionDesignValidationError(
      'pinnedInputs.targetContext.prospectiveRepositorySlug must be non-empty'
    );
  }

  const pinnedInputs: SharedSolutionDesignPinnedInputs = Object.freeze({
    approvedBaselineId: createRequirementsBaselineId(p.approvedBaselineId),
    approvedBaselineDigest: p.approvedBaselineDigest,
    ...(p.behavioralSpecRevisionId
      ? { behavioralSpecRevisionId: createEpicBehavioralSpecRevisionId(p.behavioralSpecRevisionId) }
      : {}),
    ...(p.behavioralSpecContentDigest
      ? { behavioralSpecContentDigest: p.behavioralSpecContentDigest }
      : {}),
    policyId: p.policyId,
    policyRevisionId: p.policyRevisionId,
    policyRevisionNumber: p.policyRevisionNumber,
    policyDigest: p.policyDigest,
    effectivePolicyDigest: p.effectivePolicyDigest,
    policyProfileKind: p.policyProfileKind,
    appliedExceptionRefs: Object.freeze(
      [...p.appliedExceptionRefs]
        .map((e) =>
          Object.freeze({ exceptionId: e.exceptionId, exceptionDigest: e.exceptionDigest })
        )
        .sort((a, b) => String(a.exceptionId).localeCompare(String(b.exceptionId)))
    ),
    architectureFoundationRevisionId: createEpicArchitectureFoundationRevisionId(
      p.architectureFoundationRevisionId
    ),
    architectureFoundationContentDigest: p.architectureFoundationContentDigest,
    architectureFoundationPlanningMode: p.architectureFoundationPlanningMode,
    architectureFoundationModelingProfile: p.architectureFoundationModelingProfile,
    pinnedEngineeringDecisions: Object.freeze(
      [...p.pinnedEngineeringDecisions]
        .map((d) =>
          Object.freeze({
            decisionId: createEngineeringDecisionId(d.decisionId),
            state: d.state,
            digest: d.digest,
            ...(d.acceptedBy ? { acceptedBy: d.acceptedBy } : {}),
            ...(d.acceptedAt ? { acceptedAt: d.acceptedAt } : {})
          })
        )
        .sort((a, b) => a.decisionId.localeCompare(b.decisionId))
    ),
    pinnedPolicyConstraints: Object.freeze(
      [...p.pinnedPolicyConstraints]
        .map((c) => Object.freeze({ revisionId: c.revisionId, digest: c.digest }))
        .sort((a, b) => a.revisionId.localeCompare(b.revisionId))
    ),
    pinnedSourceRevisions: Object.freeze(
      [...p.pinnedSourceRevisions]
        .map((s) =>
          Object.freeze({
            sourceId: s.sourceId,
            revisionId: s.revisionId,
            contentHash: s.contentHash
          })
        )
        .sort((a, b) => a.revisionId.localeCompare(b.revisionId))
    ),
    targetContext:
      p.targetContext.kind === 'repository-snapshot'
        ? Object.freeze({
            kind: 'repository-snapshot' as const,
            repositoryId: createRegisteredRepositoryId(p.targetContext.repositoryId),
            snapshotId: createRepositorySnapshotId(p.targetContext.snapshotId),
            commitSha: p.targetContext.commitSha,
            manifestDigest: p.targetContext.manifestDigest
          })
        : Object.freeze({
            kind: 'declared-unseeded-empty' as const,
            prospectiveRepositorySlug: p.targetContext.prospectiveRepositorySlug.trim()
          }),
    pinnedDesignArtifacts: Object.freeze({ ...p.pinnedDesignArtifacts }),
    ...(p.contextManifestId ? { contextManifestId: p.contextManifestId } : {}),
    ...(p.contextManifestHash ? { contextManifestHash: p.contextManifestHash } : {})
  });

  const sharedBoundaries = Object.freeze(
    params.sharedBoundaries.map((b) =>
      Object.freeze({
        boundaryKey: b.boundaryKey.trim(),
        name: b.name.trim(),
        responsibility: b.responsibility.trim(),
        ...(b.boundedContextName ? { boundedContextName: b.boundedContextName.trim() } : {}),
        dependencyDirectionRules: Object.freeze([...b.dependencyDirectionRules]),
        allowedCrossContextContracts: Object.freeze([...b.allowedCrossContextContracts]),
        portsAndCompositionRoots: Object.freeze([...b.portsAndCompositionRoots]),
        applicableInvariants: Object.freeze([...b.applicableInvariants]),
        policyRuleKeys: Object.freeze([...b.policyRuleKeys]),
        observedRepoRefs: Object.freeze(b.observedRepoRefs.map(freezeObservedRepoCitation)),
        rationale: b.rationale.trim()
      })
    )
  );

  const integrationContracts = Object.freeze(
    params.integrationContracts.map((c) =>
      Object.freeze({
        contractKey: c.contractKey.trim(),
        kind: c.kind,
        producerBoundary: c.producerBoundary.trim(),
        consumerBoundaries: Object.freeze([...c.consumerBoundaries]),
        contractSummary: c.contractSummary.trim(),
        versioningAndCompatibilityRule: c.versioningAndCompatibilityRule.trim(),
        compatibilityStatus: c.compatibilityStatus,
        ...(c.migrationPlanSummary ? { migrationPlanSummary: c.migrationPlanSummary.trim() } : {}),
        ...(c.acceptedExceptionOrDecisionRef
          ? {
              acceptedExceptionOrDecisionRef: freezeProvenanceRef(c.acceptedExceptionOrDecisionRef)
            }
          : {}),
        alternativesConsidered: freezeAlternatives(c.alternativesConsidered),
        rationale: c.rationale.trim(),
        observedRepoRefs: Object.freeze(c.observedRepoRefs.map(freezeObservedRepoCitation)),
        requirementRevisionIds: Object.freeze([...c.requirementRevisionIds])
      })
    )
  );

  const migrationConstraints = Object.freeze(
    params.migrationConstraints.map((m) =>
      Object.freeze({
        constraintKey: m.constraintKey.trim(),
        category: m.category.trim(),
        statement: m.statement.trim(),
        rationale: m.rationale.trim(),
        alternativesConsidered: freezeAlternatives(m.alternativesConsidered),
        reversible: Boolean(m.reversible),
        policyRuleKeys: Object.freeze([...m.policyRuleKeys]),
        observedRepoRefs: Object.freeze(m.observedRepoRefs.map(freezeObservedRepoCitation))
      })
    )
  );

  const securityConstraints = Object.freeze(
    params.securityConstraints.map((s) =>
      Object.freeze({
        constraintKey: s.constraintKey.trim(),
        statement: s.statement.trim(),
        enforcementLayer: s.enforcementLayer.trim(),
        policyConstraintRevisionIds: Object.freeze([...s.policyConstraintRevisionIds]),
        policyRuleKeys: Object.freeze([...s.policyRuleKeys]),
        rationale: s.rationale.trim()
      })
    )
  );

  const uiDesignConstraints: UiDesignConstraintsSpec = Object.freeze({
    applicable: Boolean(params.uiDesignConstraints.applicable),
    ...(params.uiDesignConstraints.notApplicableRationale
      ? { notApplicableRationale: params.uiDesignConstraints.notApplicableRationale.trim() }
      : {}),
    implementationOwner: 'target-repository',
    observedTokensAndThemes: Object.freeze(
      params.uiDesignConstraints.observedTokensAndThemes.map(freezeCitation)
    ),
    observedComponentLibraries: Object.freeze(
      params.uiDesignConstraints.observedComponentLibraries.map((lib) =>
        Object.freeze({
          name: lib.name.trim(),
          ...(lib.version ? { version: lib.version.trim() } : {}),
          sourceCitation: freezeCitation(lib.sourceCitation)
        })
      )
    ),
    observedRoutes: Object.freeze(params.uiDesignConstraints.observedRoutes.map(freezeCitation)),
    observedAccessibilityAndTestSignals: Object.freeze(
      params.uiDesignConstraints.observedAccessibilityAndTestSignals.map(freezeCitation)
    ),
    surfacedDesignContradictions: Object.freeze([
      ...params.uiDesignConstraints.surfacedDesignContradictions
    ]),
    externalReferenceArtifacts: Object.freeze(
      params.uiDesignConstraints.externalReferenceArtifacts.map((ext) =>
        Object.freeze({
          designArtifactRevisionId: ext.designArtifactRevisionId,
          role: ext.role,
          digest: ext.digest,
          referenceOnly: true as const,
          summary: ext.summary.trim()
        })
      )
    ),
    divergences: Object.freeze(
      params.uiDesignConstraints.divergences.map((d) =>
        Object.freeze({
          divergenceKey: d.divergenceKey.trim(),
          category: d.category,
          materiality: d.materiality,
          summary: d.summary.trim(),
          observedRepoRefs: Object.freeze(d.observedRepoRefs.map(freezeObservedRepoCitation)),
          ...(d.externalDesignRevisionId
            ? { externalDesignRevisionId: d.externalDesignRevisionId }
            : {}),
          resolutionStatus: d.resolutionStatus,
          ...(d.resolvedByRef ? { resolvedByRef: freezeProvenanceRef(d.resolvedByRef) } : {}),
          ...(d.linkedFindingOrDecisionId
            ? { linkedFindingOrDecisionId: d.linkedFindingOrDecisionId }
            : {})
        })
      )
    )
  });

  const designDecisions = Object.freeze(
    params.designDecisions.map((d) =>
      Object.freeze({
        decisionKey: d.decisionKey.trim(),
        title: d.title.trim(),
        decisionClass: d.decisionClass,
        proposedChoice: d.proposedChoice.trim(),
        alternativesConsidered: freezeAlternatives(d.alternativesConsidered),
        rationale: d.rationale.trim(),
        costOrReversibilityNote: d.costOrReversibilityNote.trim(),
        requiresFounderDecision: Boolean(d.requiresFounderDecision),
        status: d.status,
        ...(d.linkedEngineeringDecisionId
          ? {
              linkedEngineeringDecisionId: createEngineeringDecisionId(
                d.linkedEngineeringDecisionId
              )
            }
          : {}),
        ...(d.linkedFindingId ? { linkedFindingId: d.linkedFindingId } : {}),
        ...(d.linkedProposalId ? { linkedProposalId: d.linkedProposalId } : {}),
        provenanceKind: d.provenanceKind
      })
    )
  );

  const assumptions = Object.freeze(
    params.assumptions.map((a) =>
      Object.freeze({
        assumptionKey: a.assumptionKey.trim(),
        statement: a.statement.trim(),
        groundedInEvidence: Boolean(a.groundedInEvidence),
        materiality: a.materiality,
        status: a.status,
        ...(a.resolvedByRef
          ? {
              resolvedByRef: Object.freeze({
                kind: a.resolvedByRef.kind,
                id: a.resolvedByRef.id,
                ...(a.resolvedByRef.digest ? { digest: a.resolvedByRef.digest } : {})
              })
            }
          : {}),
        rationale: a.rationale.trim()
      })
    )
  );

  const architectureConflicts = Object.freeze(
    params.architectureConflicts.map((c) =>
      Object.freeze({
        conflictKey: c.conflictKey.trim(),
        conflictType: c.conflictType,
        description: c.description.trim(),
        materiality: c.materiality,
        resolutionStatus: c.resolutionStatus,
        ...(c.resolvedByRef ? { resolvedByRef: freezeProvenanceRef(c.resolvedByRef) } : {}),
        ...(c.linkedRefId ? { linkedRefId: c.linkedRefId } : {})
      })
    )
  );

  const untrustedEvidenceCitations = Object.freeze(
    params.untrustedEvidenceCitations.map((u) =>
      Object.freeze({
        path: u.path,
        contentHash: u.contentHash,
        fileCategory: u.fileCategory,
        authorityClassification: 'untrusted-repository-evidence' as const,
        executableInstruction: false as const,
        summary: u.summary.trim()
      })
    )
  );

  const deferredToSdlc = Object.freeze(params.deferredToSdlc.map((item) => item.trim()));

  const inputDigest = computeSharedSolutionDesignInputDigest(pinnedInputs);
  const contractsDigest = computeSharedSolutionDesignContractsDigest({
    sharedBoundaries,
    integrationContracts,
    migrationConstraints,
    securityConstraints
  });
  const uiConstraintsDigest = computeSharedSolutionDesignUiDigest(uiDesignConstraints);
  const contentDigest = computeSharedSolutionDesignContentDigest({
    inputDigest,
    rationaleSummary: params.rationaleSummary.trim(),
    contractsDigest,
    uiConstraintsDigest,
    designDecisions,
    assumptions,
    architectureConflicts,
    untrustedEvidenceCitations,
    deferredToSdlc
  });

  const downstreamConstraintBundle = buildDownstreamStoryConstraintBundle({
    revisionId: id,
    contentDigest,
    pinnedInputs,
    sharedBoundaries,
    integrationContracts,
    migrationConstraints,
    securityConstraints,
    uiDesignConstraints,
    designDecisions,
    deferredToSdlc
  });
  const downstreamConstraintBundleDigest = computeDownstreamConstraintBundleDigest(
    downstreamConstraintBundle
  );

  let approvalRecord: SharedSolutionDesignApprovalRecord | undefined;
  if (params.approvalRecord) {
    if (params.approvalRecord.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Shared solution design approval requires a human actor, received '${params.approvalRecord.actorType}'`
      );
    }
    if (!isValidInstant(params.approvalRecord.approvedAt)) {
      throw new EpicSharedSolutionDesignValidationError('approvalRecord.approvedAt must be valid');
    }
    if (!params.approvalRecord.rationale.trim()) {
      throw new EpicSharedSolutionDesignValidationError(
        'approvalRecord.rationale must be non-empty'
      );
    }
    if (params.approvalRecord.pinnedContentDigest !== contentDigest) {
      throw new EpicSharedSolutionDesignValidationError(
        'approvalRecord.pinnedContentDigest must match revision contentDigest'
      );
    }
    approvalRecord = Object.freeze({
      approvedBy: createActorId(params.approvalRecord.approvedBy),
      actorType: 'human',
      approvedAt: params.approvalRecord.approvedAt,
      rationale: params.approvalRecord.rationale.trim(),
      pinnedContentDigest: params.approvalRecord.pinnedContentDigest
    });
  }

  if (params.status === 'APPROVED' && !approvalRecord) {
    throw new EpicSharedSolutionDesignValidationError(
      'Shared solution design in APPROVED status requires approvalRecord'
    );
  }

  return Object.freeze({
    id,
    designId,
    productId,
    initiativeId,
    candidateId,
    revisionNumber: params.revisionNumber,
    ...(params.supersedesRevisionId
      ? {
          supersedesRevisionId: createEpicSharedSolutionDesignRevisionId(
            params.supersedesRevisionId
          )
        }
      : {}),
    ...(params.supersededByRevisionId
      ? {
          supersededByRevisionId: createEpicSharedSolutionDesignRevisionId(
            params.supersededByRevisionId
          )
        }
      : {}),
    status: params.status,
    authorityClassification,
    pinnedInputs,
    rationaleSummary: params.rationaleSummary.trim(),
    sharedBoundaries,
    integrationContracts,
    migrationConstraints,
    securityConstraints,
    uiDesignConstraints,
    designDecisions,
    assumptions,
    architectureConflicts,
    untrustedEvidenceCitations,
    deferredToSdlc,
    downstreamConstraintBundle,
    inputDigest,
    contractsDigest,
    uiConstraintsDigest,
    downstreamConstraintBundleDigest,
    contentDigest,
    ...(approvalRecord ? { approvalRecord } : {}),
    createdAt: params.createdAt,
    createdBy: params.createdBy.trim()
  });
}
