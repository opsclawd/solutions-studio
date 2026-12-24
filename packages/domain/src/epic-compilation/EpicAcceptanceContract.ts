import type {
  ActorId,
  Instant,
  RequirementRevisionId,
  RequirementsBaselineId,
  StoryId
} from '../requirements/ids.js';
import {
  createActorId,
  createRequirementRevisionId,
  createRequirementsBaselineId,
  createStoryId,
  isValidInstant
} from '../requirements/ids.js';
import type { Story, StoryPrerequisiteLink } from '../requirements/Story.js';
import type { StoryDependencyGraph } from '../requirements/StoryDependencyGraph.js';
import type {
  ContextManifestId,
  DesignArtifactId,
  DesignArtifactRevisionId,
  InitiativeId,
  ProductId,
  RepositorySnapshotId
} from '../product/ids.js';
import { createInitiativeId, createProductId } from '../product/ids.js';
import type { InitiativeScope } from '../product/Scope.js';
import { isLegacyScope, validatePlanningScope } from '../product/Scope.js';
import { LegacyScopeAssignmentError } from '../product/errors.js';
import type { ArchitecturePolicyRevisionId } from '../architecture-policy/ids.js';
import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
import { sha256Hex } from '../roadmap/sha256.js';
import type {
  ArchitecturePolicyExceptionRef,
  EpicDesignBranchMode,
  PinnedDecisionRevisionRef,
  PinnedSourceRevisionRef
} from './EpicCompilationManifest.js';
import type { EpicCompilationTarget } from './EpicCompilationTarget.js';
import type {
  EpicAcceptanceContractId,
  EpicAcceptanceContractRevisionId,
  EpicAcceptanceOutcomeId,
  EpicArchitectureFoundationRevisionId,
  EpicBehavioralSpecRevisionId,
  EpicCompilationCandidateId,
  EpicConditionalArtifactPlanRevisionId,
  EpicIndependentReviewId,
  EpicSharedSolutionDesignRevisionId,
  EpicStorySetId,
  EpicStorySetRevisionId,
  EpicVisualIntentContractRevisionId,
  GreenfieldSeedEvidenceId
} from './ids.js';
import {
  createEpicAcceptanceContractId,
  createEpicAcceptanceContractRevisionId,
  createEpicAcceptanceOutcomeId,
  createEpicCompilationCandidateId
} from './ids.js';
import { EpicAcceptanceContractValidationError } from './errors.js';

const SHA256_64_REGEX = /^[0-9a-f]{64}$/;

export const EPIC_ACCEPTANCE_CONTRACT_STATUSES = [
  'DRAFT',
  'READY',
  'FROZEN',
  'STALE',
  'SUPERSEDED'
] as const;
export type EpicAcceptanceContractStatus = (typeof EPIC_ACCEPTANCE_CONTRACT_STATUSES)[number];

export const EPIC_ACCEPTANCE_OUTCOME_CATEGORIES = [
  'business-journey',
  'shared-contract',
  'failure-resilience',
  'regression',
  'architecture-boundary',
  'visual-fidelity'
] as const;
export type EpicAcceptanceOutcomeCategory = (typeof EPIC_ACCEPTANCE_OUTCOME_CATEGORIES)[number];

export const FINAL_INTEGRATION_GENERATION_MODES = [
  'deterministic-compiled',
  'llm-assisted-validated'
] as const;
export type FinalIntegrationGenerationMode = (typeof FINAL_INTEGRATION_GENERATION_MODES)[number];

export interface EpicAcceptanceContractPinnedInputs {
  readonly approvedBaselineId: RequirementsBaselineId;
  readonly approvedBaselineDigest: string;
  readonly inScopeRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly pinnedSourceRevisionIds: readonly string[];
  readonly pinnedDecisionRefs: readonly PinnedDecisionRevisionRef[];
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly compilationTarget: EpicCompilationTarget;
  readonly behavioralSpecRevisionId?: EpicBehavioralSpecRevisionId;
  readonly behavioralSpecDigest?: string;
  readonly architecturePolicyRevisionId?: ArchitecturePolicyRevisionId;
  readonly architecturePolicyDigest?: string;
  readonly effectivePolicyDigest?: string;
  readonly approvedExceptionRefs: readonly ArchitecturePolicyExceptionRef[];
  readonly architectureFoundationRevisionId?: EpicArchitectureFoundationRevisionId;
  readonly architectureFoundationDigest?: string;
  readonly sharedSolutionDesignRevisionId?: EpicSharedSolutionDesignRevisionId;
  readonly sharedSolutionDesignDigest?: string;
  readonly designBranchMode: EpicDesignBranchMode;
  readonly designRequired: boolean;
  readonly visualIntentContractRevisionId?: EpicVisualIntentContractRevisionId;
  readonly visualIntentContractDigest?: string;
  readonly productDesignSystemRevisionId?: DesignArtifactRevisionId;
  readonly productDesignSystemDigest?: string;
  readonly initiativeDesignPackageRevisionId?: DesignArtifactRevisionId;
  readonly initiativeDesignPackageDigest?: string;
  readonly approvedVisualAssetHashes: readonly string[];
  readonly conditionalArtifactPlanRevisionId?: EpicConditionalArtifactPlanRevisionId;
  readonly conditionalArtifactPlanDigest?: string;
  readonly validatedArtifactHashes: readonly string[];
  readonly storySetId: EpicStorySetId;
  readonly storySetRevisionId: EpicStorySetRevisionId;
  readonly storySetContentDigest: string;
  readonly orderedImplementationStoryIds: readonly StoryId[];
  readonly orderedImplementationStoryHashes: readonly {
    readonly storyId: StoryId;
    readonly normativeContentHash: string;
  }[];
  readonly independentReviewId: EpicIndependentReviewId;
  readonly independentReviewDigest: string;
}

export interface EpicMeasurableOutcome {
  readonly outcomeId: EpicAcceptanceOutcomeId;
  readonly category: EpicAcceptanceOutcomeCategory;
  readonly title: string;
  readonly statement: string;
  readonly measurableTarget: string;
  readonly verificationMethod: string;
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
  readonly coveringStoryIds: readonly StoryId[];
}

export interface EpicEndToEndJourneyCheck {
  readonly journeyId: string;
  readonly title: string;
  readonly description: string;
  readonly participatingStoryIds: readonly StoryId[];
  readonly terminalStoryIds: readonly StoryId[];
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
  readonly expectedEndToEndOutcome: string;
  readonly verificationMethod: string;
}

export interface EpicSharedContractCheck {
  readonly contractKey: string;
  readonly producerStoryIds: readonly StoryId[];
  readonly consumerStoryIds: readonly StoryId[];
  readonly verificationStatement: string;
  readonly sharedSolutionDesignRevisionId?: EpicSharedSolutionDesignRevisionId;
  readonly sharedSolutionDesignDigest?: string;
}

export interface EpicFailureRegressionCheck {
  readonly checkId: string;
  readonly category:
    'authorization' | 'validation' | 'error-handling' | 'concurrency' | 'regression';
  readonly trigger: string;
  readonly expectedBehavior: string;
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
  readonly verificationMethod: string;
}

export interface EpicSeedEvidenceBinding {
  readonly seedEvidenceId: GreenfieldSeedEvidenceId;
  readonly commitSha: string;
  readonly repositorySnapshotId: RepositorySnapshotId;
  readonly observedRepositoryFacts: readonly string[];
  readonly operatorAttestations: readonly string[];
  readonly claimsActualGateExecution: false;
}

export interface EpicArchitectureVerificationContract {
  readonly applicable: boolean;
  readonly policyRevisionId?: ArchitecturePolicyRevisionId;
  readonly policyDigest?: string;
  readonly effectivePolicyDigest?: string;
  readonly architectureFoundationRevisionId?: EpicArchitectureFoundationRevisionId;
  readonly architectureFoundationDigest?: string;
  readonly adrKeys: readonly string[];
  readonly approvedExceptionRefs: readonly ArchitecturePolicyExceptionRef[];
  readonly domainInvariants: readonly string[];
  readonly boundaryChecks: readonly string[];
  readonly seedEvidenceBinding?: EpicSeedEvidenceBinding;
  readonly verificationProtocol: string;
}

export interface EpicVisualViewportStateTarget {
  readonly screenId: string;
  readonly route: string;
  readonly viewport: string;
  readonly states: readonly string[];
  readonly assetHashes: readonly string[];
}

export interface EpicVisualStoryScreenMapping {
  readonly storyId: StoryId;
  readonly screenIds: readonly string[];
  readonly coveredStates: readonly string[];
}

export type EpicVisualVerificationContract =
  | {
      readonly applicable: false;
      readonly rationale: string;
    }
  | {
      readonly applicable: true;
      readonly visualIntentContractRevisionId: EpicVisualIntentContractRevisionId;
      readonly visualIntentContractDigest: string;
      readonly productDesignSystemRevisionId?: DesignArtifactRevisionId;
      readonly productDesignSystemDigest?: string;
      readonly initiativeDesignPackageRevisionId?: DesignArtifactRevisionId;
      readonly initiativeDesignPackageDigest?: string;
      readonly approvedAssetHashes: readonly string[];
      readonly screenViewportStateTargets: readonly EpicVisualViewportStateTarget[];
      readonly storyScreenMappings: readonly EpicVisualStoryScreenMapping[];
      readonly screenshotComparisonProtocol: string;
      readonly claimsHumanVisualSignOff: false;
    };

export interface FinalIntegrationStorySpec {
  readonly story: Story;
  readonly terminalPrerequisiteStoryIds: readonly StoryId[];
  readonly prerequisiteLinks: readonly StoryPrerequisiteLink[];
  readonly combinedExecutionOrder: readonly StoryId[];
  readonly normativeContentHash: string;
  readonly generationMode: FinalIntegrationGenerationMode;
}

export interface EpicAcceptanceContractRevision {
  readonly id: EpicAcceptanceContractRevisionId;
  readonly contractId: EpicAcceptanceContractId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly scope: InitiativeScope;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: EpicAcceptanceContractRevisionId;
  readonly idempotencyKey?: string;
  readonly status: EpicAcceptanceContractStatus;
  readonly pinnedInputs: EpicAcceptanceContractPinnedInputs;
  readonly measurableOutcomes: readonly EpicMeasurableOutcome[];
  readonly endToEndJourneys: readonly EpicEndToEndJourneyCheck[];
  readonly sharedContractVerifications: readonly EpicSharedContractCheck[];
  readonly failureAndRegressionChecks: readonly EpicFailureRegressionCheck[];
  readonly architectureVerification: EpicArchitectureVerificationContract;
  readonly visualVerification: EpicVisualVerificationContract;
  readonly finalIntegrationStory: FinalIntegrationStorySpec;
  readonly acceptanceContractDigest: string;
  readonly createdAt: Instant;
  readonly createdBy: ActorId;
}

export interface CandidateDigestManifest {
  readonly schemaVersion: 1;
  readonly scope: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly candidateVersion: number;
  };
  readonly baseline: {
    readonly approvedBaselineId: RequirementsBaselineId;
    readonly approvedBaselineDigest: string;
    readonly inScopeRequirementRevisionIds: readonly RequirementRevisionId[];
  };
  readonly inputSnapshots: {
    readonly inputDigest: string;
    readonly contextManifestId?: ContextManifestId;
    readonly contextManifestHash?: string;
    readonly pinnedSourceRevisions: readonly PinnedSourceRevisionRef[];
    readonly pinnedDecisionRevisions: readonly PinnedDecisionRevisionRef[];
    readonly target: EpicCompilationTarget;
  };
  readonly architecture: {
    readonly policyRevisionId?: ArchitecturePolicyRevisionId;
    readonly policyDigest?: string;
    readonly effectivePolicyDigest?: string;
    readonly approvedExceptionRefs: readonly ArchitecturePolicyExceptionRef[];
    readonly foundationRevisionId?: EpicArchitectureFoundationRevisionId;
    readonly foundationDigest?: string;
    readonly adrKeys: readonly string[];
    readonly seedEvidence?: {
      readonly seedEvidenceId: GreenfieldSeedEvidenceId;
      readonly commitSha: string;
      readonly repositorySnapshotId: RepositorySnapshotId;
      readonly verificationSummary: string;
    };
  };
  readonly design: {
    readonly behavioralSpecRevisionId?: EpicBehavioralSpecRevisionId;
    readonly behavioralSpecDigest?: string;
    readonly sharedSolutionDesignRevisionId?: EpicSharedSolutionDesignRevisionId;
    readonly sharedSolutionDesignDigest?: string;
    readonly designBranchMode: EpicDesignBranchMode;
    readonly designRequired: boolean;
    readonly visualIntentContractRevisionId?: EpicVisualIntentContractRevisionId;
    readonly visualIntentContractDigest?: string;
    readonly productDesignSystemRevisionId?: DesignArtifactRevisionId;
    readonly productDesignSystemDigest?: string;
    readonly productDesignSystemArtifactId?: DesignArtifactId;
    readonly initiativeDesignPackageRevisionId?: DesignArtifactRevisionId;
    readonly initiativeDesignPackageDigest?: string;
    readonly initiativeDesignPackageArtifactId?: DesignArtifactId;
    readonly approvedAssetHashes: readonly string[];
    readonly storyDesignMappings: readonly EpicVisualStoryScreenMapping[];
  };
  readonly artifacts: {
    readonly conditionalArtifactPlanRevisionId?: EpicConditionalArtifactPlanRevisionId;
    readonly conditionalArtifactPlanDigest?: string;
    readonly validatedArtifactHashes: readonly string[];
  };
  readonly storySet: {
    readonly storySetId: EpicStorySetId;
    readonly storySetRevisionId: EpicStorySetRevisionId;
    readonly storySetContentDigest: string;
    readonly orderedImplementationStories: readonly {
      readonly storyId: StoryId;
      readonly normativeContentHash: string;
    }[];
  };
  readonly independentReview: {
    readonly reviewId: EpicIndependentReviewId;
    readonly reviewContentDigest: string;
    readonly finalStorySetRevisionId: EpicStorySetRevisionId;
    readonly status: string;
  };
  readonly acceptanceContract: {
    readonly contractRevisionId: EpicAcceptanceContractRevisionId;
    readonly acceptanceContractDigest: string;
    readonly finalIntegrationStoryId: StoryId;
    readonly finalIntegrationStoryNormativeHash: string;
    readonly combinedExecutionOrder: readonly StoryId[];
  };
}

export function identifyTerminalStoryIds(
  graph: StoryDependencyGraph,
  excludedStoryIds: readonly string[] = []
): readonly StoryId[] {
  const excluded = new Set(excludedStoryIds);
  const terminalIds = graph.nodes
    .filter((node) => !excluded.has(node.storyId) && node.dependents.length === 0)
    .map((node) => node.storyId);
  return Object.freeze(terminalIds);
}

export function computeAcceptanceContractDigest(input: {
  readonly pinnedInputs: EpicAcceptanceContractPinnedInputs;
  readonly measurableOutcomes: readonly EpicMeasurableOutcome[];
  readonly endToEndJourneys: readonly EpicEndToEndJourneyCheck[];
  readonly sharedContractVerifications: readonly EpicSharedContractCheck[];
  readonly failureAndRegressionChecks: readonly EpicFailureRegressionCheck[];
  readonly architectureVerification: EpicArchitectureVerificationContract;
  readonly visualVerification: EpicVisualVerificationContract;
  readonly finalIntegrationStoryNormativeHash: string;
  readonly finalIntegrationCombinedOrder: readonly StoryId[];
}): string {
  return sha256Hex(
    canonicalJsonStringify({
      pinnedInputs: input.pinnedInputs,
      measurableOutcomes: input.measurableOutcomes,
      endToEndJourneys: input.endToEndJourneys,
      sharedContractVerifications: input.sharedContractVerifications,
      failureAndRegressionChecks: input.failureAndRegressionChecks,
      architectureVerification: input.architectureVerification,
      visualVerification: input.visualVerification,
      finalIntegrationStoryNormativeHash: input.finalIntegrationStoryNormativeHash,
      finalIntegrationCombinedOrder: input.finalIntegrationCombinedOrder
    })
  );
}

export function computeExactCandidateDigest(manifest: CandidateDigestManifest): string {
  return sha256Hex(canonicalJsonStringify(manifest));
}

export function createEpicAcceptanceContractRevision(input: {
  readonly id: EpicAcceptanceContractRevisionId | string;
  readonly contractId: EpicAcceptanceContractId | string;
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly candidateId: EpicCompilationCandidateId | string;
  readonly scope: InitiativeScope;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: EpicAcceptanceContractRevisionId | string;
  readonly idempotencyKey?: string;
  readonly status: EpicAcceptanceContractStatus;
  readonly pinnedInputs: EpicAcceptanceContractPinnedInputs;
  readonly measurableOutcomes: readonly EpicMeasurableOutcome[];
  readonly endToEndJourneys: readonly EpicEndToEndJourneyCheck[];
  readonly sharedContractVerifications: readonly EpicSharedContractCheck[];
  readonly failureAndRegressionChecks: readonly EpicFailureRegressionCheck[];
  readonly architectureVerification: EpicArchitectureVerificationContract;
  readonly visualVerification: EpicVisualVerificationContract;
  readonly finalIntegrationStory: FinalIntegrationStorySpec;
  readonly createdAt: Instant;
  readonly createdBy: ActorId | string;
}): EpicAcceptanceContractRevision {
  if (isLegacyScope(input.scope)) {
    throw new LegacyScopeAssignmentError('EpicAcceptanceContractRevision');
  }
  validatePlanningScope(input.scope);

  const productId = createProductId(input.productId);
  const initiativeId = createInitiativeId(input.initiativeId);
  if (input.scope.productId !== productId || input.scope.initiativeId !== initiativeId) {
    throw new EpicAcceptanceContractValidationError(
      'scope productId/initiativeId must match EpicAcceptanceContractRevision scope'
    );
  }

  if (!Number.isInteger(input.revisionNumber) || input.revisionNumber < 1) {
    throw new EpicAcceptanceContractValidationError('revisionNumber must be a positive integer');
  }
  if (!isValidInstant(input.createdAt)) {
    throw new EpicAcceptanceContractValidationError(`Invalid createdAt '${input.createdAt}'`);
  }

  const id = createEpicAcceptanceContractRevisionId(input.id);
  const contractId = createEpicAcceptanceContractId(input.contractId);
  const candidateId = createEpicCompilationCandidateId(input.candidateId);
  const createdBy = createActorId(input.createdBy);

  if (!SHA256_64_REGEX.test(input.finalIntegrationStory.normativeContentHash)) {
    throw new EpicAcceptanceContractValidationError(
      'finalIntegrationStory.normativeContentHash must be a valid 64-character SHA-256 hex string'
    );
  }

  const approvedBaselineId = createRequirementsBaselineId(input.pinnedInputs.approvedBaselineId);
  const inScopeRequirementRevisionIds = input.pinnedInputs.inScopeRequirementRevisionIds.map((r) =>
    createRequirementRevisionId(r)
  );
  const orderedImplementationStoryIds = input.pinnedInputs.orderedImplementationStoryIds.map((s) =>
    createStoryId(s)
  );

  const pinnedInputs: EpicAcceptanceContractPinnedInputs = Object.freeze({
    ...input.pinnedInputs,
    approvedBaselineId,
    inScopeRequirementRevisionIds: Object.freeze(inScopeRequirementRevisionIds),
    orderedImplementationStoryIds: Object.freeze(orderedImplementationStoryIds)
  });

  const measurableOutcomes = Object.freeze(
    input.measurableOutcomes.map((o) =>
      Object.freeze({
        ...o,
        outcomeId: createEpicAcceptanceOutcomeId(o.outcomeId)
      })
    )
  );

  const acceptanceContractDigest = computeAcceptanceContractDigest({
    pinnedInputs,
    measurableOutcomes,
    endToEndJourneys: input.endToEndJourneys,
    sharedContractVerifications: input.sharedContractVerifications,
    failureAndRegressionChecks: input.failureAndRegressionChecks,
    architectureVerification: input.architectureVerification,
    visualVerification: input.visualVerification,
    finalIntegrationStoryNormativeHash: input.finalIntegrationStory.normativeContentHash,
    finalIntegrationCombinedOrder: input.finalIntegrationStory.combinedExecutionOrder
  });

  return Object.freeze({
    id,
    contractId,
    productId,
    initiativeId,
    candidateId,
    scope: input.scope,
    revisionNumber: input.revisionNumber,
    ...(input.supersedesRevisionId
      ? {
          supersedesRevisionId: createEpicAcceptanceContractRevisionId(input.supersedesRevisionId)
        }
      : {}),
    ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
    status: input.status,
    pinnedInputs,
    measurableOutcomes,
    endToEndJourneys: Object.freeze(input.endToEndJourneys),
    sharedContractVerifications: Object.freeze(input.sharedContractVerifications),
    failureAndRegressionChecks: Object.freeze(input.failureAndRegressionChecks),
    architectureVerification: Object.freeze(input.architectureVerification),
    visualVerification: Object.freeze(input.visualVerification),
    finalIntegrationStory: Object.freeze(input.finalIntegrationStory),
    acceptanceContractDigest,
    createdAt: input.createdAt,
    createdBy
  });
}
