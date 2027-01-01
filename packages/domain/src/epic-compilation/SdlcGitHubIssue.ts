import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
import type { EngineeringDecision } from '../requirements/EngineeringDecision.js';
import type { PolicyConstraintRevision } from '../requirements/PolicyConstraintRevision.js';
import type { RequirementRevision } from '../requirements/RequirementRevision.js';
import type { RequirementsBaseline } from '../requirements/RequirementsBaseline.js';
import type { Story } from '../requirements/Story.js';
import { sha256Hex } from '../roadmap/sha256.js';
import type { ApprovedSourceDisclosureExcerpt } from './EpicHandoffDisclosure.js';
import type {
  ExternalDesignAssetVerificationOutcome,
  HandoffSourceProvenanceRef
} from './EpicHandoffPackage.js';
import type { SecretScanFinding } from './EpicHandoffPackageSecurity.js';

export const SDLC_ISSUE_RENDERER_VERSION = 'sdlc-github-issue/v1' as const;

export type SdlcGitHubIssueRenderMode = 'executable' | 'preview';

export const SDLC_ISSUE_BLOCKER_CODES = [
  'MISSING_REQUIRED_CONTEXT',
  'INACCESSIBLE_REQUIRED_REFERENCE',
  'UNMAPPED_PREREQUISITE_ISSUE',
  'CROSS_REPO_DEPENDENCY_FORBIDDEN',
  'HUMAN_ONLY_PREREQUISITE_FORBIDDEN',
  'TRACKER_DEPENDENCY_FORBIDDEN',
  'GENERIC_OR_PLACEHOLDER_CONTENT',
  'MISSING_REQUIRED_ARCHITECTURE_CONTENT',
  'UNSEEDED_GREENFIELD_TARGET',
  'MISSING_OR_UNVERIFIED_VISUAL_LOCATOR',
  'SENSITIVE_DATA_DETECTED',
  'SDLC_PARSER_VALIDATION_FAILED'
] as const;

export type SdlcGitHubIssueBlockerCode = (typeof SDLC_ISSUE_BLOCKER_CODES)[number];

export interface SdlcGitHubIssueBlocker {
  readonly code: SdlcGitHubIssueBlockerCode;
  readonly message: string;
  readonly refId?: string;
}

export interface SdlcPrerequisiteInput {
  readonly storyId: string;
  readonly externalWorkItemId?: string;
  readonly externalContainer?: string;
  readonly title?: string;
  readonly dependencyKind?: string;
  readonly rationale?: string;
  readonly isHumanGateOrTracker?: boolean;
}

export interface SdlcEmbeddedContractInput {
  readonly contractKey: string;
  readonly kind?: string;
  readonly direction?: 'produces' | 'consumes' | 'both';
  readonly normativeText: string;
  readonly versioningRule?: string;
  readonly immutableRef?: string;
  readonly sha256?: string;
}

export interface SdlcAppliedExceptionInput {
  readonly exceptionId: string;
  readonly exceptionDigest: string;
  readonly status: string;
  readonly ruleKeys: readonly string[];
  readonly rationale: string;
  readonly expiresAt?: string;
}

export interface SdlcAdrSummaryInput {
  readonly adrKey: string;
  readonly title: string;
  readonly decision: string;
  readonly consequences: string;
}

export interface SdlcStackConstraintInput {
  readonly category: string;
  readonly selection: string;
  readonly constraintText: string;
  readonly applicableLayers: readonly string[];
}

export interface SdlcArchitectureContextInput {
  readonly policyId?: string;
  readonly policyRevisionId?: string;
  readonly policyRevisionNumber?: number;
  readonly policyProfileKind?: string;
  readonly policyDigest?: string;
  readonly effectivePolicyDigest?: string;
  readonly architectureFoundationRevisionId?: string;
  readonly architectureFoundationContentDigest?: string;
  readonly modelingProfile?: string;
  readonly domainModelingStyle?: string;
  readonly dependencyDirectionSummary?: string;
  readonly allowedDirections?: readonly string[];
  readonly forbiddenDirections?: readonly string[];
  readonly domainPuritySummary?: string;
  readonly testObligationsSummary?: string;
  readonly boundaryVerificationRequired?: boolean;
  readonly requiredChecks?: readonly string[];
  readonly appliedExceptions?: readonly SdlcAppliedExceptionInput[];
  readonly relevantAdrs?: readonly SdlcAdrSummaryInput[];
  readonly brownfieldPreservationRules?: readonly string[];
  readonly stackConstraints?: readonly SdlcStackConstraintInput[];
}

export interface SdlcVisualContextInput {
  readonly visualIntentContractRevisionId: string;
  readonly visualIntentContractDigest: string;
  readonly productDesignSystemRevisionId?: string;
  readonly productDesignSystemDigest?: string;
  readonly initiativeDesignPackageRevisionId?: string;
  readonly initiativeDesignPackageDigest?: string;
  readonly componentAndTokenRulesSummary?: string;
  readonly referenceOnlyHtmlCssNotice?: string;
  readonly externalDesignVerifications?: readonly ExternalDesignAssetVerificationOutcome[];
}

export interface SdlcAcceptanceOutcomeInput {
  readonly outcomeId: string;
  readonly title: string;
  readonly measurableTarget: string;
  readonly verificationMethod: string;
}

export interface SdlcAcceptanceJourneyInput {
  readonly journeyId: string;
  readonly title: string;
  readonly expectedEndToEndOutcome: string;
  readonly verificationMethod: string;
}

export interface SdlcGitHubIssueContext {
  readonly targetMode?: string;
  readonly targetCommitSha?: string;
  readonly seedEvidenceId?: string;
  readonly seedEvidenceDigest?: string;
  readonly exportMarker?: string;
  readonly exportVersion?: number;
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly epicSummary?: string;
  readonly candidateId?: string;
  readonly candidateVersion?: number;
  readonly candidateDigest?: string;
  readonly baselineDigest?: string;
  readonly handoffPackageDigest?: string;
  readonly trackingIssueNumber?: number;
  readonly isFinalIntegrationStory?: boolean;
  readonly excludedOperatorSeedTaskIds?: readonly string[];
  readonly humanGateOrTrackerIssueNumbers?: readonly number[];
  readonly architectureContext?: SdlcArchitectureContextInput;
  readonly sharedContracts?: readonly SdlcEmbeddedContractInput[];
  readonly visualContext?: SdlcVisualContextInput;
  readonly approvedSourceExcerpts?: readonly ApprovedSourceDisclosureExcerpt[];
  readonly sourceProvenanceRefs?: readonly HandoffSourceProvenanceRef[];
  readonly acceptanceContractOutcomes?: readonly SdlcAcceptanceOutcomeInput[];
  readonly acceptanceContractJourneys?: readonly SdlcAcceptanceJourneyInput[];
}

export interface SdlcGitHubIssueRenderInput {
  readonly targetContainer: string;
  readonly story: Story;
  readonly baseline: RequirementsBaseline;
  readonly requirements: readonly RequirementRevision[];
  readonly policyConstraints: readonly PolicyConstraintRevision[];
  readonly engineeringDecisions: readonly EngineeringDecision[];
  readonly prerequisites: readonly SdlcPrerequisiteInput[];
  readonly storyContentHash: string;
  readonly sdlcContext: SdlcGitHubIssueContext;
}

export interface SdlcGitHubIssuePrivacyPreview {
  readonly includedSections: readonly string[];
  readonly approvedSourceExcerptIds: readonly string[];
  readonly sourceProvenanceIds: readonly string[];
  readonly verifiedExternalDesignRefs: readonly string[];
  readonly excludedRawPrivateSourcesCount: number;
  readonly secretFindings: readonly SecretScanFinding[];
}

export interface RenderedSdlcGitHubIssue {
  readonly rendererVersion: typeof SDLC_ISSUE_RENDERER_VERSION;
  readonly storyId: string;
  readonly title: string;
  readonly body: string;
  readonly renderedContentHash: string;
  readonly targetContainer: string;
  readonly mappedDependencyIssueNumbers: readonly number[];
  readonly unmappedPrerequisiteStoryIds: readonly string[];
  readonly hasVisualCriteria: boolean;
  readonly isRenderableForExport: boolean;
  readonly blockers: readonly SdlcGitHubIssueBlocker[];
  readonly privacyPreview: SdlcGitHubIssuePrivacyPreview;
}

export interface SdlcGitHubIssueSetRenderResult {
  readonly rendererVersion: typeof SDLC_ISSUE_RENDERER_VERSION;
  readonly targetContainer: string;
  readonly isRenderableForExport: boolean;
  readonly disclosurePreviewDigest: string;
  readonly issues: readonly RenderedSdlcGitHubIssue[];
  readonly blockers: readonly SdlcGitHubIssueBlocker[];
}

export function computeRenderedSdlcIssueDigest(input: {
  readonly rendererVersion: typeof SDLC_ISSUE_RENDERER_VERSION;
  readonly storyId: string;
  readonly targetContainer: string;
  readonly title: string;
  readonly canonicalBodyWithoutHash: string;
}): string {
  return sha256Hex(canonicalJsonStringify(input));
}

export function computeSdlcIssueSetPreviewDigest(input: {
  readonly targetContainer: string;
  readonly isRenderableForExport: boolean;
  readonly issues: readonly {
    readonly storyId: string;
    readonly renderedContentHash: string;
    readonly blockers: readonly SdlcGitHubIssueBlocker[];
  }[];
}): string {
  const normalized = {
    rendererVersion: SDLC_ISSUE_RENDERER_VERSION,
    targetContainer: input.targetContainer,
    isRenderableForExport: input.isRenderableForExport,
    issues: input.issues.map((i) => ({
      storyId: i.storyId,
      renderedContentHash: i.renderedContentHash,
      blockers: [...i.blockers].sort((a, b) => a.code.localeCompare(b.code))
    }))
  };
  return sha256Hex(canonicalJsonStringify(normalized));
}
