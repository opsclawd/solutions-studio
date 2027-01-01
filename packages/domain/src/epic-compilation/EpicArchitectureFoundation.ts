import type {
  ActorId,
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
  ContextManifestId,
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
import { isReservedLegacyProductId } from '../product/Scope.js';
import { LegacyScopeAssignmentError } from '../product/errors.js';
import type { ActorType } from '../identity/AuthenticatedActor.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type {
  ArchitecturePolicyId,
  ArchitecturePolicyProfileKind,
  ArchitecturePolicyRevisionId,
  ArchitectureTargetMode
} from '../architecture-policy/index.js';
import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
import { sha256Hex } from '../roadmap/sha256.js';
import type {
  EpicArchitectureFoundationId,
  EpicArchitectureFoundationRevisionId,
  EpicBehavioralSpecRevisionId,
  EpicCompilationCandidateId,
  GreenfieldSeedEvidenceId
} from './ids.js';
import {
  createEpicArchitectureFoundationId,
  createEpicArchitectureFoundationRevisionId,
  createEpicBehavioralSpecRevisionId,
  createEpicCompilationCandidateId,
  createGreenfieldSeedEvidenceId
} from './ids.js';
import type {
  ArchitecturePolicyExceptionRef,
  PinnedDecisionRevisionRef,
  PinnedSourceRevisionRef
} from './EpicCompilationManifest.js';
import type {
  EpicArchitectureOrigin,
  EpicCompilationTargetMode,
  GreenfieldTargetStatus,
  RegisteredTargetStatus
} from './EpicCompilationTarget.js';
import {
  EpicArchitectureFoundationAuthorityViolationError,
  EpicArchitectureFoundationValidationError,
  InvalidGreenfieldSeedEvidenceError
} from './errors.js';

const SHA1_40_REGEX = /^[0-9a-f]{40}$/;
const SHA256_64_REGEX = /^[0-9a-f]{64}$/;

export const ARCHITECTURE_FOUNDATION_STATUSES = [
  'DRAFT',
  'PENDING_DECISIONS',
  'READY_FOR_APPROVAL',
  'APPROVED',
  'STALE',
  'SUPERSEDED'
] as const;
export type ArchitectureFoundationStatus = (typeof ARCHITECTURE_FOUNDATION_STATUSES)[number];

export const ARCHITECTURE_FOUNDATION_AUTHORITY_CLASSIFICATIONS = [
  'proposed-foundation',
  'founder-approved-foundation',
  'superseded-foundation'
] as const;
export type ArchitectureFoundationAuthorityClassification =
  (typeof ARCHITECTURE_FOUNDATION_AUTHORITY_CLASSIFICATIONS)[number];

export const ARCHITECTURE_FOUNDATION_PLANNING_MODES = [
  'greenfield-foundation',
  'brownfield-delta'
] as const;
export type ArchitectureFoundationPlanningMode =
  (typeof ARCHITECTURE_FOUNDATION_PLANNING_MODES)[number];

export const ARCHITECTURE_FOUNDATION_MODELING_PROFILES = [
  'pragmatic-ddd-clean-architecture',
  'lightweight-crud-layered',
  'brownfield-preserve-existing',
  'custom'
] as const;
export type ArchitectureFoundationModelingProfile =
  (typeof ARCHITECTURE_FOUNDATION_MODELING_PROFILES)[number];

export const FOUNDATION_DOMAIN_MODELING_STYLES = [
  'pragmatic-ddd',
  'lightweight-crud',
  'brownfield-delta',
  'custom'
] as const;
export type FoundationDomainModelingStyle = (typeof FOUNDATION_DOMAIN_MODELING_STYLES)[number];

export const FOUNDATION_LAYER_KINDS = [
  'domain',
  'application',
  'infrastructure',
  'presentation',
  'shared'
] as const;
export type FoundationLayerKind = (typeof FOUNDATION_LAYER_KINDS)[number];

export const REQUIRED_AI_SDLC_LABELS = Object.freeze([
  'ai:in-progress',
  'ai:pr-ready',
  'ai:blocked',
  'ai:failed',
  'ai:needs-human-review',
  'ai:run-issue',
  'sdlc:story'
] as const);

export interface EpicArchitectureFoundationApprovalRecord {
  readonly approvedBy: ActorId;
  readonly actorType: 'human';
  readonly approvedAt: Instant;
  readonly rationale: string;
  readonly pinnedFoundationContentDigest: string;
}

export interface FoundationPinnedTargetContext {
  readonly targetMode: EpicCompilationTargetMode;
  readonly targetStatus: RegisteredTargetStatus | GreenfieldTargetStatus;
  readonly architectureOrigin: 'greenfield' | EpicArchitectureOrigin;
  readonly repoEvidenceState: 'declared-unseeded-empty' | 'verified-snapshot';
  readonly prospectiveRepositorySlug?: string;
  readonly repositoryId?: RegisteredRepositoryId;
  readonly repositorySlug?: string;
  readonly repositorySnapshotId?: RepositorySnapshotId;
  readonly commitSha?: string;
  readonly repositorySnapshotManifestDigest?: string;
  readonly seedEvidenceId?: GreenfieldSeedEvidenceId;
  readonly seedEvidenceDigest?: string;
}

export interface FoundationPinnedInputs {
  readonly policyId: ArchitecturePolicyId | string;
  readonly policyRevisionId: ArchitecturePolicyRevisionId | string;
  readonly policyRevisionNumber: number;
  readonly policyDigest: string;
  readonly effectivePolicyDigest: string;
  readonly policyProfileKind: ArchitecturePolicyProfileKind;
  readonly appliedExceptionRefs: readonly ArchitecturePolicyExceptionRef[];
  readonly approvedBaselineId: RequirementsBaselineId;
  readonly approvedBaselineDigest: string;
  readonly behavioralSpecRevisionId?: EpicBehavioralSpecRevisionId;
  readonly behavioralSpecContentDigest?: string;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly pinnedSourceRevisions: readonly PinnedSourceRevisionRef[];
  readonly pinnedDecisionRevisions: readonly PinnedDecisionRevisionRef[];
  readonly targetContext: FoundationPinnedTargetContext;
}

export interface FoundationTechnologyChoice {
  readonly choiceKey: string;
  readonly category:
    'language' | 'framework' | 'storage' | 'tooling' | 'testing' | 'boundary-check';
  readonly selection: string;
  readonly materiality: 'material' | 'advisory';
  readonly alignedWithPolicy: boolean;
  readonly requiresFounderApproval: boolean;
  readonly rationale: string;
  readonly policyRuleKeys: readonly string[];
}

export interface UbiquitousLanguageEntry {
  readonly term: string;
  readonly definition: string;
  readonly contextKey: string;
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
}

export interface BoundedContextSpec {
  readonly contextKey: string;
  readonly name: string;
  readonly responsibility: string;
  readonly ownership: string;
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
}

export interface ContextInteractionContract {
  readonly contractKey: string;
  readonly fromContextKey: string;
  readonly toContextKey: string;
  readonly mechanism: string;
  readonly contractSummary: string;
  readonly allowedByPolicyRuleKeys: readonly string[];
  readonly forbiddenCouplings: readonly string[];
}

export interface DomainEntitySpec {
  readonly name: string;
  readonly contextKey: string;
  readonly responsibility: string;
  readonly keyAttributes: readonly string[];
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
}

export interface DomainValueObjectSpec {
  readonly name: string;
  readonly contextKey: string;
  readonly purpose: string;
  readonly validationRule: string;
}

export interface DomainAggregateSpec {
  readonly name: string;
  readonly contextKey: string;
  readonly rootEntity: string;
  readonly memberNames: readonly string[];
  readonly transactionBoundary: string;
}

export interface DomainInvariantSpec {
  readonly invariantId: string;
  readonly contextKey: string;
  readonly statement: string;
  readonly enforcementPoint: string;
  readonly testableCondition: string;
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
}

export interface OwnershipAndTransactionBoundarySpec {
  readonly boundaryKey: string;
  readonly contextKey: string;
  readonly owner: string;
  readonly transactionScope: string;
  readonly consistencyRule: string;
}

export interface DomainModelSpec {
  readonly modelingStyle: FoundationDomainModelingStyle;
  readonly entities: readonly DomainEntitySpec[];
  readonly valueObjects: readonly DomainValueObjectSpec[];
  readonly aggregates: readonly DomainAggregateSpec[];
  readonly invariants: readonly DomainInvariantSpec[];
  readonly ownershipAndTransactionBoundaries: readonly OwnershipAndTransactionBoundarySpec[];
}

export interface LayerResponsibilitySpec {
  readonly layer: FoundationLayerKind;
  readonly responsibilities: readonly string[];
  readonly allowedDependencies: readonly FoundationLayerKind[];
  readonly forbiddenDependencies: readonly FoundationLayerKind[];
}

export interface ApplicationPortSpec {
  readonly portName: string;
  readonly direction: 'inbound' | 'outbound';
  readonly contextKey: string;
  readonly purpose: string;
}

export interface CompositionRootSpec {
  readonly rootName: string;
  readonly responsibility: string;
  readonly wiredAdapters: readonly string[];
}

export interface PackageModuleDirectionSpec {
  readonly allowedDirections: readonly string[];
  readonly forbiddenDirections: readonly string[];
}

export interface DependencyRestrictionSpec {
  readonly restrictionKey: string;
  readonly rule: string;
  readonly policyRuleKeys: readonly string[];
  readonly deterministicCheckable: boolean;
}

export interface LayerArchitectureSpec {
  readonly layers: readonly LayerResponsibilitySpec[];
  readonly applicationPorts: readonly ApplicationPortSpec[];
  readonly compositionRoots: readonly CompositionRootSpec[];
  readonly packageModuleDirection: PackageModuleDirectionSpec;
  readonly dependencyRestrictions: readonly DependencyRestrictionSpec[];
}

export interface TestStrategySpec {
  readonly unit: readonly string[];
  readonly contract: readonly string[];
  readonly integration: readonly string[];
  readonly boundaryCheck: readonly string[];
  readonly adversarialAndRegression: readonly string[];
}

export interface AdrDraftSpec {
  readonly adrKey: string;
  readonly title: string;
  readonly status: 'proposed' | 'accepted' | 'superseded';
  readonly context: string;
  readonly decision: string;
  readonly consequences: readonly string[];
  readonly materiality: 'material' | 'advisory';
  readonly policyRuleKeys: readonly string[];
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
  readonly requiresFounderApproval: boolean;
}

export interface ObservedRepoFileRef {
  readonly snapshotId: RepositorySnapshotId;
  readonly commitSha: string;
  readonly filePath: string;
  readonly contentHash?: string;
}

export interface ObservedRepositoryConventionSpec {
  readonly conventionKey: string;
  readonly authorityClassification: 'observed-repository-convention';
  readonly summary: string;
  readonly observedRepoRefs: readonly ObservedRepoFileRef[];
}

export interface BrownfieldPolicyConflictSpec {
  readonly conflictKey: string;
  readonly policyRuleKey: string;
  readonly description: string;
  readonly materiality: 'material' | 'advisory';
  readonly resolutionStatus: 'open' | 'resolved-by-exception' | 'resolved-by-decision';
  readonly linkedDecisionOrExceptionId?: string;
}

export interface BrownfieldUnknownEvidenceFlag {
  readonly flagKey: string;
  readonly reason: string;
  readonly snapshotCompleteness: string;
  readonly missingDetails: readonly string[];
}

export interface BrownfieldDeltaSpec {
  readonly observedSnapshotRef: {
    readonly repositoryId: RegisteredRepositoryId;
    readonly repositorySlug: string;
    readonly snapshotId: RepositorySnapshotId;
    readonly commitSha: string;
    readonly manifestDigest: string;
    readonly completeness: 'complete' | 'partial';
  };
  readonly observedArchitectureSummary: string;
  readonly observedConventions: readonly ObservedRepositoryConventionSpec[];
  readonly observedRepoRefs: readonly ObservedRepoFileRef[];
  readonly deltaChanges: readonly string[];
  readonly policyConflicts: readonly BrownfieldPolicyConflictSpec[];
  readonly unknownEvidenceFlags: readonly BrownfieldUnknownEvidenceFlag[];
}

export interface BootstrapToolingProfile {
  readonly primaryLanguage: string;
  readonly packageManagerOrBuildTool: string;
  readonly boundaryChecker: string;
  readonly linter: string;
  readonly typechecker: string;
  readonly testRunner: string;
  readonly recommendedCommands: {
    readonly build: string;
    readonly lint: string;
    readonly typecheck: string;
    readonly test: string;
    readonly boundaryCheck: string;
  };
  readonly selectionRationale: string;
}

export interface OperatorChecklistItem {
  readonly stepId: string;
  readonly order: number;
  readonly title: string;
  readonly instructions: string;
  readonly onboardingGuideSection: string;
  readonly verificationExpectation: string;
  readonly executionOwner: 'operator-manual-outside-studio';
  readonly executableInSdlcGraph: false;
}

export interface BootstrapSpecification {
  readonly applicable: boolean;
  readonly notApplicableRationale?: string;
  readonly onboardingGuideReference: string;
  readonly planningOnlyDisclaimer: string;
  readonly recommendedTooling?: BootstrapToolingProfile;
  readonly checklistItems: readonly OperatorChecklistItem[];
  readonly evidenceLimitations: string;
}

export interface ExecutableFoundationStoryInput {
  readonly storyKey: string;
  readonly title: string;
  readonly intent: string;
  readonly boundedContextKey: string;
  readonly layerScope: readonly FoundationLayerKind[];
  readonly prerequisites: readonly string[];
  readonly requiredPolicyRuleKeys: readonly string[];
  readonly requiredInvariantIds: readonly string[];
  readonly acceptanceCriteriaSeeds: readonly string[];
  readonly postSeedOnly: true;
}

export interface FoundationWorkPlan {
  readonly operatorPreAdmissionGate: {
    readonly checklistStepIds: readonly string[];
    readonly executableInSdlcGraph: false;
    readonly note: string;
  };
  readonly executableFoundationStories: readonly ExecutableFoundationStoryInput[];
}

export interface EpicArchitectureFoundationRevision {
  readonly id: EpicArchitectureFoundationRevisionId;
  readonly foundationId: EpicArchitectureFoundationId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: EpicArchitectureFoundationRevisionId;
  readonly supersededByRevisionId?: EpicArchitectureFoundationRevisionId;
  readonly status: ArchitectureFoundationStatus;
  readonly authorityClassification: ArchitectureFoundationAuthorityClassification;
  readonly planningMode: ArchitectureFoundationPlanningMode;
  readonly modelingProfile: ArchitectureFoundationModelingProfile;
  readonly pinnedInputs: FoundationPinnedInputs;
  readonly rationaleSummary: string;
  readonly modelingSizingRationale: string;
  readonly technologyChoices: readonly FoundationTechnologyChoice[];
  readonly ubiquitousLanguage: readonly UbiquitousLanguageEntry[];
  readonly boundedContexts: readonly BoundedContextSpec[];
  readonly interactionContracts: readonly ContextInteractionContract[];
  readonly domainModel: DomainModelSpec;
  readonly layerArchitecture: LayerArchitectureSpec;
  readonly testStrategy: TestStrategySpec;
  readonly adrDrafts: readonly AdrDraftSpec[];
  readonly brownfieldDelta?: BrownfieldDeltaSpec;
  readonly bootstrapSpecification: BootstrapSpecification;
  readonly foundationWorkPlan: FoundationWorkPlan;
  readonly staleReasons?: readonly string[];
  readonly approvalRecord?: EpicArchitectureFoundationApprovalRecord;
  readonly foundationInputDigest: string;
  readonly domainModelDigest: string;
  readonly adrBundleDigest: string;
  readonly bootstrapSpecDigest: string;
  readonly foundationContentDigest: string;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
}

export interface GreenfieldSeedObservedFacts {
  readonly repositoryId: RegisteredRepositoryId;
  readonly repositorySlug: string;
  readonly repositorySnapshotId: RepositorySnapshotId;
  readonly commitSha: string;
  readonly manifestDigest: string;
  readonly observedFiles: readonly string[];
  readonly observedLockfilePresent: boolean;
  readonly observedTestFilePresent: boolean;
  readonly observedBoundaryConfigPresent: boolean;
}

export interface GreenfieldSeedGateOutcome {
  readonly command: string;
  readonly passed: boolean;
  readonly executedAt: Instant;
  readonly summary: string;
}

export interface GreenfieldSeedGateRunEvidence {
  readonly build: GreenfieldSeedGateOutcome;
  readonly lint: GreenfieldSeedGateOutcome;
  readonly typecheck: GreenfieldSeedGateOutcome;
  readonly test: GreenfieldSeedGateOutcome & { readonly executedTestCount: number };
  readonly boundaryCheck: GreenfieldSeedGateOutcome;
  readonly boundaryViolationSmokeTest: {
    readonly deliberateViolationCommand: string;
    readonly deliberateViolationFailedAsExpected: boolean;
    readonly restoredSeedPassed: boolean;
    readonly summary: string;
  };
}

export const BRANCH_PROTECTION_ATTESTATION_MODES = [
  'configured',
  'private-repo-free-tier-unavailable'
] as const;

export type BranchProtectionAttestationMode = (typeof BRANCH_PROTECTION_ATTESTATION_MODES)[number];

export interface GreenfieldSeedOperatorAttestation {
  readonly attestedBy: ActorId;
  readonly actorType: 'human';
  readonly attestedAt: Instant;
  readonly ciWorkflowConfigured: boolean;
  readonly ciRequiredCheckName: string;
  readonly branchProtectionConfigured: boolean;
  readonly branchProtectionAttestationMode?: BranchProtectionAttestationMode;
  readonly requiredSdlcLabelsPresent: boolean;
  readonly cleanWorkingTreeVerified: boolean;
  readonly repositoryRegisteredInSdlc: boolean;
  readonly notes?: string;
}

export interface GreenfieldSeedEvidence {
  readonly id: GreenfieldSeedEvidenceId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly observedFacts: GreenfieldSeedObservedFacts;
  readonly gateRunEvidence: GreenfieldSeedGateRunEvidence;
  readonly operatorAttestation: GreenfieldSeedOperatorAttestation;
  readonly evidenceLimitations: string;
  readonly seedEvidenceDigest: string;
  readonly recordedAt: Instant;
}

export function computeFoundationInputDigest(pinnedInputs: FoundationPinnedInputs): string {
  return sha256Hex(canonicalJsonStringify(pinnedInputs));
}

export function computeDomainModelDigest(input: {
  readonly modelingProfile: ArchitectureFoundationModelingProfile;
  readonly modelingSizingRationale: string;
  readonly ubiquitousLanguage: readonly UbiquitousLanguageEntry[];
  readonly boundedContexts: readonly BoundedContextSpec[];
  readonly interactionContracts: readonly ContextInteractionContract[];
  readonly domainModel: DomainModelSpec;
}): string {
  return sha256Hex(canonicalJsonStringify(input));
}

export function computeAdrBundleDigest(adrDrafts: readonly AdrDraftSpec[]): string {
  return sha256Hex(canonicalJsonStringify(adrDrafts));
}

export function computeBootstrapSpecDigest(spec: BootstrapSpecification): string {
  return sha256Hex(canonicalJsonStringify(spec));
}

export function computeFoundationContentDigest(input: {
  readonly planningMode: ArchitectureFoundationPlanningMode;
  readonly modelingProfile: ArchitectureFoundationModelingProfile;
  readonly pinnedInputs: FoundationPinnedInputs;
  readonly rationaleSummary: string;
  readonly modelingSizingRationale: string;
  readonly technologyChoices: readonly FoundationTechnologyChoice[];
  readonly ubiquitousLanguage: readonly UbiquitousLanguageEntry[];
  readonly boundedContexts: readonly BoundedContextSpec[];
  readonly interactionContracts: readonly ContextInteractionContract[];
  readonly domainModel: DomainModelSpec;
  readonly layerArchitecture: LayerArchitectureSpec;
  readonly testStrategy: TestStrategySpec;
  readonly adrDrafts: readonly AdrDraftSpec[];
  readonly brownfieldDelta?: BrownfieldDeltaSpec;
  readonly bootstrapSpecification: BootstrapSpecification;
  readonly foundationWorkPlan: FoundationWorkPlan;
}): string {
  return sha256Hex(canonicalJsonStringify(input));
}

export function computeGreenfieldSeedEvidenceDigest(input: {
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly observedFacts: GreenfieldSeedObservedFacts;
  readonly gateRunEvidence: GreenfieldSeedGateRunEvidence;
  readonly operatorAttestation: GreenfieldSeedOperatorAttestation;
  readonly evidenceLimitations: string;
}): string {
  return sha256Hex(canonicalJsonStringify(input));
}

export interface CreateEpicArchitectureFoundationRevisionParams {
  readonly id: EpicArchitectureFoundationRevisionId | string;
  readonly foundationId: EpicArchitectureFoundationId | string;
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly candidateId: EpicCompilationCandidateId | string;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: EpicArchitectureFoundationRevisionId | string;
  readonly supersededByRevisionId?: EpicArchitectureFoundationRevisionId | string;
  readonly status: ArchitectureFoundationStatus;
  readonly authorityClassification: ArchitectureFoundationAuthorityClassification;
  readonly planningMode: ArchitectureFoundationPlanningMode;
  readonly modelingProfile: ArchitectureFoundationModelingProfile;
  readonly pinnedInputs: FoundationPinnedInputs;
  readonly rationaleSummary: string;
  readonly modelingSizingRationale: string;
  readonly technologyChoices: readonly FoundationTechnologyChoice[];
  readonly ubiquitousLanguage: readonly UbiquitousLanguageEntry[];
  readonly boundedContexts: readonly BoundedContextSpec[];
  readonly interactionContracts: readonly ContextInteractionContract[];
  readonly domainModel: DomainModelSpec;
  readonly layerArchitecture: LayerArchitectureSpec;
  readonly testStrategy: TestStrategySpec;
  readonly adrDrafts: readonly AdrDraftSpec[];
  readonly brownfieldDelta?: BrownfieldDeltaSpec;
  readonly bootstrapSpecification: BootstrapSpecification;
  readonly foundationWorkPlan: FoundationWorkPlan;
  readonly staleReasons?: readonly string[];
  readonly approvalRecord?: {
    readonly approvedBy: ActorId | string;
    readonly actorType: ActorType;
    readonly approvedAt: Instant;
    readonly rationale: string;
    readonly pinnedFoundationContentDigest?: string;
  };
  readonly createdBy: ActorId | string;
  readonly createdAt: Instant;
}

export function createEpicArchitectureFoundationRevision(
  params: CreateEpicArchitectureFoundationRevisionParams
): EpicArchitectureFoundationRevision {
  const productId = createProductId(params.productId);
  if (isReservedLegacyProductId(productId)) {
    throw new LegacyScopeAssignmentError(
      'EpicArchitectureFoundationRevision cannot be assigned to legacy product'
    );
  }
  const initiativeId = createInitiativeId(params.initiativeId);
  const id = createEpicArchitectureFoundationRevisionId(params.id);
  const foundationId = createEpicArchitectureFoundationId(params.foundationId);
  const candidateId = createEpicCompilationCandidateId(params.candidateId);
  const createdBy = createActorId(params.createdBy);

  if (!Number.isInteger(params.revisionNumber) || params.revisionNumber < 1) {
    throw new EpicArchitectureFoundationValidationError(
      'revisionNumber must be a positive integer'
    );
  }
  if (!isValidInstant(params.createdAt)) {
    throw new EpicArchitectureFoundationValidationError('createdAt must be a valid Instant');
  }
  if (!ARCHITECTURE_FOUNDATION_STATUSES.includes(params.status)) {
    throw new EpicArchitectureFoundationValidationError(
      `Invalid foundation status '${String(params.status)}'`
    );
  }
  if (!ARCHITECTURE_FOUNDATION_AUTHORITY_CLASSIFICATIONS.includes(params.authorityClassification)) {
    throw new EpicArchitectureFoundationValidationError(
      `Invalid authorityClassification '${String(params.authorityClassification)}'`
    );
  }
  if (!ARCHITECTURE_FOUNDATION_PLANNING_MODES.includes(params.planningMode)) {
    throw new EpicArchitectureFoundationValidationError(
      `Invalid planningMode '${String(params.planningMode)}'`
    );
  }
  if (!ARCHITECTURE_FOUNDATION_MODELING_PROFILES.includes(params.modelingProfile)) {
    throw new EpicArchitectureFoundationValidationError(
      `Invalid modelingProfile '${String(params.modelingProfile)}'`
    );
  }

  if (params.planningMode === 'brownfield-delta' && !params.brownfieldDelta) {
    throw new EpicArchitectureFoundationValidationError(
      "planningMode 'brownfield-delta' requires brownfieldDelta"
    );
  }
  if (params.planningMode === 'greenfield-foundation' && params.brownfieldDelta !== undefined) {
    throw new EpicArchitectureFoundationValidationError(
      "planningMode 'greenfield-foundation' must not include brownfieldDelta"
    );
  }

  const approvedBaselineId = createRequirementsBaselineId(params.pinnedInputs.approvedBaselineId);
  if (!SHA256_64_REGEX.test(params.pinnedInputs.approvedBaselineDigest)) {
    throw new EpicArchitectureFoundationValidationError(
      'pinnedInputs.approvedBaselineDigest must be a 64-char SHA-256 hex digest'
    );
  }
  if (!SHA256_64_REGEX.test(params.pinnedInputs.policyDigest)) {
    throw new EpicArchitectureFoundationValidationError(
      'pinnedInputs.policyDigest must be a 64-char SHA-256 hex digest'
    );
  }
  if (!SHA256_64_REGEX.test(params.pinnedInputs.effectivePolicyDigest)) {
    throw new EpicArchitectureFoundationValidationError(
      'pinnedInputs.effectivePolicyDigest must be a 64-char SHA-256 hex digest'
    );
  }

  const pinnedInputs: FoundationPinnedInputs = Object.freeze({
    ...params.pinnedInputs,
    approvedBaselineId,
    ...(params.pinnedInputs.behavioralSpecRevisionId
      ? {
          behavioralSpecRevisionId: createEpicBehavioralSpecRevisionId(
            params.pinnedInputs.behavioralSpecRevisionId
          )
        }
      : {}),
    appliedExceptionRefs: Object.freeze([...params.pinnedInputs.appliedExceptionRefs]),
    pinnedSourceRevisions: Object.freeze([...params.pinnedInputs.pinnedSourceRevisions]),
    pinnedDecisionRevisions: Object.freeze([...params.pinnedInputs.pinnedDecisionRevisions]),
    targetContext: Object.freeze({ ...params.pinnedInputs.targetContext })
  });

  const foundationInputDigest = computeFoundationInputDigest(pinnedInputs);
  const domainModelDigest = computeDomainModelDigest({
    modelingProfile: params.modelingProfile,
    modelingSizingRationale: params.modelingSizingRationale,
    ubiquitousLanguage: params.ubiquitousLanguage,
    boundedContexts: params.boundedContexts,
    interactionContracts: params.interactionContracts,
    domainModel: params.domainModel
  });
  const adrBundleDigest = computeAdrBundleDigest(params.adrDrafts);
  const bootstrapSpecDigest = computeBootstrapSpecDigest(params.bootstrapSpecification);
  const foundationContentDigest = computeFoundationContentDigest({
    planningMode: params.planningMode,
    modelingProfile: params.modelingProfile,
    pinnedInputs,
    rationaleSummary: params.rationaleSummary,
    modelingSizingRationale: params.modelingSizingRationale,
    technologyChoices: params.technologyChoices,
    ubiquitousLanguage: params.ubiquitousLanguage,
    boundedContexts: params.boundedContexts,
    interactionContracts: params.interactionContracts,
    domainModel: params.domainModel,
    layerArchitecture: params.layerArchitecture,
    testStrategy: params.testStrategy,
    adrDrafts: params.adrDrafts,
    ...(params.brownfieldDelta ? { brownfieldDelta: params.brownfieldDelta } : {}),
    bootstrapSpecification: params.bootstrapSpecification,
    foundationWorkPlan: params.foundationWorkPlan
  });

  let approvalRecord: EpicArchitectureFoundationApprovalRecord | undefined;
  if (params.approvalRecord !== undefined) {
    if (params.approvalRecord.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError('approve architecture foundation');
    }
    if (!isValidInstant(params.approvalRecord.approvedAt)) {
      throw new EpicArchitectureFoundationValidationError(
        'approvalRecord.approvedAt must be a valid Instant'
      );
    }
    const rationale = params.approvalRecord.rationale.trim();
    if (!rationale) {
      throw new EpicArchitectureFoundationValidationError(
        'approvalRecord.rationale must be non-empty'
      );
    }
    const pinnedDigest =
      params.approvalRecord.pinnedFoundationContentDigest ?? foundationContentDigest;
    if (pinnedDigest !== foundationContentDigest) {
      throw new EpicArchitectureFoundationAuthorityViolationError(
        'approvalRecord.pinnedFoundationContentDigest must match foundationContentDigest'
      );
    }
    approvalRecord = Object.freeze({
      approvedBy: createActorId(params.approvalRecord.approvedBy),
      actorType: 'human',
      approvedAt: params.approvalRecord.approvedAt,
      rationale,
      pinnedFoundationContentDigest: pinnedDigest
    });
  }

  // Conditional lifecycle/approval invariants
  if (params.status === 'APPROVED') {
    if (!approvalRecord || params.authorityClassification !== 'founder-approved-foundation') {
      throw new EpicArchitectureFoundationAuthorityViolationError(
        "status 'APPROVED' requires human approvalRecord and authorityClassification 'founder-approved-foundation'"
      );
    }
  } else if (
    params.status === 'DRAFT' ||
    params.status === 'PENDING_DECISIONS' ||
    params.status === 'READY_FOR_APPROVAL'
  ) {
    if (approvalRecord !== undefined) {
      throw new EpicArchitectureFoundationAuthorityViolationError(
        `status '${params.status}' must not have an approvalRecord`
      );
    }
    if (params.authorityClassification !== 'proposed-foundation') {
      throw new EpicArchitectureFoundationAuthorityViolationError(
        `status '${params.status}' requires authorityClassification 'proposed-foundation'`
      );
    }
  } else if (params.status === 'SUPERSEDED') {
    if (params.authorityClassification !== 'superseded-foundation') {
      throw new EpicArchitectureFoundationAuthorityViolationError(
        "status 'SUPERSEDED' requires authorityClassification 'superseded-foundation'"
      );
    }
  }

  return Object.freeze({
    id,
    foundationId,
    productId,
    initiativeId,
    candidateId,
    revisionNumber: params.revisionNumber,
    ...(params.supersedesRevisionId
      ? {
          supersedesRevisionId: createEpicArchitectureFoundationRevisionId(
            params.supersedesRevisionId
          )
        }
      : {}),
    ...(params.supersededByRevisionId
      ? {
          supersededByRevisionId: createEpicArchitectureFoundationRevisionId(
            params.supersededByRevisionId
          )
        }
      : {}),
    status: params.status,
    authorityClassification: params.authorityClassification,
    planningMode: params.planningMode,
    modelingProfile: params.modelingProfile,
    pinnedInputs,
    rationaleSummary: params.rationaleSummary.trim(),
    modelingSizingRationale: params.modelingSizingRationale.trim(),
    technologyChoices: Object.freeze([...params.technologyChoices]),
    ubiquitousLanguage: Object.freeze([...params.ubiquitousLanguage]),
    boundedContexts: Object.freeze([...params.boundedContexts]),
    interactionContracts: Object.freeze([...params.interactionContracts]),
    domainModel: Object.freeze({
      ...params.domainModel,
      entities: Object.freeze([...params.domainModel.entities]),
      valueObjects: Object.freeze([...params.domainModel.valueObjects]),
      aggregates: Object.freeze([...params.domainModel.aggregates]),
      invariants: Object.freeze([...params.domainModel.invariants]),
      ownershipAndTransactionBoundaries: Object.freeze([
        ...params.domainModel.ownershipAndTransactionBoundaries
      ])
    }),
    layerArchitecture: Object.freeze({
      ...params.layerArchitecture,
      layers: Object.freeze([...params.layerArchitecture.layers]),
      applicationPorts: Object.freeze([...params.layerArchitecture.applicationPorts]),
      compositionRoots: Object.freeze([...params.layerArchitecture.compositionRoots]),
      dependencyRestrictions: Object.freeze([...params.layerArchitecture.dependencyRestrictions])
    }),
    testStrategy: Object.freeze({ ...params.testStrategy }),
    adrDrafts: Object.freeze([...params.adrDrafts]),
    ...(params.brownfieldDelta ? { brownfieldDelta: params.brownfieldDelta } : {}),
    bootstrapSpecification: Object.freeze({
      ...params.bootstrapSpecification,
      checklistItems: Object.freeze([...params.bootstrapSpecification.checklistItems])
    }),
    foundationWorkPlan: Object.freeze({
      operatorPreAdmissionGate: Object.freeze({
        ...params.foundationWorkPlan.operatorPreAdmissionGate,
        checklistStepIds: Object.freeze([
          ...params.foundationWorkPlan.operatorPreAdmissionGate.checklistStepIds
        ])
      }),
      executableFoundationStories: Object.freeze([
        ...params.foundationWorkPlan.executableFoundationStories
      ])
    }),
    ...(params.staleReasons ? { staleReasons: Object.freeze([...params.staleReasons]) } : {}),
    ...(approvalRecord ? { approvalRecord } : {}),
    foundationInputDigest,
    domainModelDigest,
    adrBundleDigest,
    bootstrapSpecDigest,
    foundationContentDigest,
    createdBy,
    createdAt: params.createdAt
  });
}

export interface CreateGreenfieldSeedEvidenceParams {
  readonly id: GreenfieldSeedEvidenceId | string;
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly candidateId: EpicCompilationCandidateId | string;
  readonly observedFacts: {
    readonly repositoryId: RegisteredRepositoryId | string;
    readonly repositorySlug: string;
    readonly repositorySnapshotId: RepositorySnapshotId | string;
    readonly commitSha: string;
    readonly manifestDigest: string;
    readonly observedFiles: readonly string[];
    readonly observedLockfilePresent: boolean;
    readonly observedTestFilePresent: boolean;
    readonly observedBoundaryConfigPresent: boolean;
  };
  readonly gateRunEvidence: GreenfieldSeedGateRunEvidence;
  readonly operatorAttestation: {
    readonly attestedBy: ActorId | string;
    readonly actorType: ActorType;
    readonly attestedAt: Instant;
    readonly ciWorkflowConfigured: boolean;
    readonly ciRequiredCheckName: string;
    readonly branchProtectionConfigured: boolean;
    readonly branchProtectionAttestationMode?: BranchProtectionAttestationMode;
    readonly requiredSdlcLabelsPresent: boolean;
    readonly cleanWorkingTreeVerified: boolean;
    readonly repositoryRegisteredInSdlc: boolean;
    readonly notes?: string;
  };
  readonly evidenceLimitations: string;
  readonly recordedAt: Instant;
}

export function createGreenfieldSeedEvidence(
  params: CreateGreenfieldSeedEvidenceParams
): GreenfieldSeedEvidence {
  const productId = createProductId(params.productId);
  if (isReservedLegacyProductId(productId)) {
    throw new LegacyScopeAssignmentError(
      'GreenfieldSeedEvidence cannot be assigned to legacy product'
    );
  }
  const initiativeId = createInitiativeId(params.initiativeId);
  const candidateId = createEpicCompilationCandidateId(params.candidateId);
  const id = createGreenfieldSeedEvidenceId(params.id);

  if (params.operatorAttestation.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError('attest greenfield repository seed');
  }
  if (
    !isValidInstant(params.operatorAttestation.attestedAt) ||
    !isValidInstant(params.recordedAt)
  ) {
    throw new InvalidGreenfieldSeedEvidenceError(
      'attestedAt and recordedAt must be valid Instants'
    );
  }

  const commitSha = params.observedFacts.commitSha.trim();
  if (!SHA1_40_REGEX.test(commitSha)) {
    throw new InvalidGreenfieldSeedEvidenceError(
      'observedFacts.commitSha must be a 40-char lowercase hex SHA'
    );
  }
  const manifestDigest = params.observedFacts.manifestDigest.trim();
  if (!SHA256_64_REGEX.test(manifestDigest)) {
    throw new InvalidGreenfieldSeedEvidenceError(
      'observedFacts.manifestDigest must be a 64-char SHA-256 hex digest'
    );
  }

  const observedFacts: GreenfieldSeedObservedFacts = Object.freeze({
    repositoryId: createRegisteredRepositoryId(params.observedFacts.repositoryId),
    repositorySlug: params.observedFacts.repositorySlug.trim(),
    repositorySnapshotId: createRepositorySnapshotId(params.observedFacts.repositorySnapshotId),
    commitSha,
    manifestDigest,
    observedFiles: Object.freeze([...params.observedFacts.observedFiles]),
    observedLockfilePresent: params.observedFacts.observedLockfilePresent,
    observedTestFilePresent: params.observedFacts.observedTestFilePresent,
    observedBoundaryConfigPresent: params.observedFacts.observedBoundaryConfigPresent
  });

  const operatorAttestation: GreenfieldSeedOperatorAttestation = Object.freeze({
    attestedBy: createActorId(params.operatorAttestation.attestedBy),
    actorType: 'human',
    attestedAt: params.operatorAttestation.attestedAt,
    ciWorkflowConfigured: params.operatorAttestation.ciWorkflowConfigured,
    ciRequiredCheckName: params.operatorAttestation.ciRequiredCheckName.trim(),
    branchProtectionConfigured: params.operatorAttestation.branchProtectionConfigured,
    ...(params.operatorAttestation.branchProtectionAttestationMode
      ? {
          branchProtectionAttestationMode:
            params.operatorAttestation.branchProtectionAttestationMode
        }
      : {}),
    requiredSdlcLabelsPresent: params.operatorAttestation.requiredSdlcLabelsPresent,
    cleanWorkingTreeVerified: params.operatorAttestation.cleanWorkingTreeVerified,
    repositoryRegisteredInSdlc: params.operatorAttestation.repositoryRegisteredInSdlc,
    ...(params.operatorAttestation.notes ? { notes: params.operatorAttestation.notes.trim() } : {})
  });

  const evidenceLimitations = params.evidenceLimitations.trim();
  if (!evidenceLimitations) {
    throw new InvalidGreenfieldSeedEvidenceError('evidenceLimitations must be non-empty');
  }

  const gateRunEvidence: GreenfieldSeedGateRunEvidence = Object.freeze({
    build: Object.freeze({ ...params.gateRunEvidence.build }),
    lint: Object.freeze({ ...params.gateRunEvidence.lint }),
    typecheck: Object.freeze({ ...params.gateRunEvidence.typecheck }),
    test: Object.freeze({ ...params.gateRunEvidence.test }),
    boundaryCheck: Object.freeze({ ...params.gateRunEvidence.boundaryCheck }),
    boundaryViolationSmokeTest: Object.freeze({
      ...params.gateRunEvidence.boundaryViolationSmokeTest
    })
  });

  const seedEvidenceDigest = computeGreenfieldSeedEvidenceDigest({
    productId,
    initiativeId,
    candidateId,
    observedFacts,
    gateRunEvidence,
    operatorAttestation,
    evidenceLimitations
  });

  return Object.freeze({
    id,
    productId,
    initiativeId,
    candidateId,
    observedFacts,
    gateRunEvidence,
    operatorAttestation,
    evidenceLimitations,
    seedEvidenceDigest,
    recordedAt: params.recordedAt
  });
}

export function resolveArchitectureTargetModeForFoundation(input: {
  readonly targetMode: EpicCompilationTargetMode;
  readonly architectureOrigin?: EpicArchitectureOrigin;
}): ArchitectureTargetMode {
  if (input.targetMode === 'greenfield-planning-only') {
    return 'greenfield';
  }
  return input.architectureOrigin === 'greenfield-seeded' ? 'greenfield' : 'brownfield';
}
