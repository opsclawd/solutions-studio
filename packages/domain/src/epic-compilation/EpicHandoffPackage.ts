import type { ArchitecturePolicyExceptionRef } from './EpicCompilationManifest.js';
import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
import type { ActorId, Instant, RequirementsBaselineId } from '../requirements/ids.js';
import type { InitiativeId, ProductId } from '../product/ids.js';
import { sha256Hex } from '../roadmap/sha256.js';
import type {
  ApprovedSourceExcerptId,
  EpicAcceptanceContractRevisionId,
  EpicArchitectureFoundationRevisionId,
  EpicBehavioralSpecRevisionId,
  EpicCompilationCandidateId,
  EpicConditionalArtifactPlanRevisionId,
  EpicHandoffPackageId,
  EpicIndependentReviewId,
  EpicSharedSolutionDesignRevisionId,
  EpicStorySetRevisionId,
  EpicVisualIntentContractRevisionId
} from './ids.js';
import type { ExternalDesignLocatorTarget } from './EpicHandoffDisclosure.js';
import type { SecretScanFinding } from './EpicHandoffPackageSecurity.js';
import { assertUniqueSafePackagePaths } from './EpicHandoffPackageSecurity.js';

export const HANDOFF_PACKAGE_KINDS = [
  'executable-handoff-package',
  'planning-only-specification'
] as const;
export type HandoffPackageKind = (typeof HANDOFF_PACKAGE_KINDS)[number];

export const HANDOFF_DISCLOSURE_CLASSIFICATIONS = [
  'normative-public',
  'approved-design-asset',
  'approved-source-excerpt',
  'planning-only'
] as const;
export type HandoffDisclosureClassification = (typeof HANDOFF_DISCLOSURE_CLASSIFICATIONS)[number];

export const HANDOFF_ENTRY_CATEGORIES = [
  'manifest',
  'readme',
  'specification',
  'architecture',
  'shared-design',
  'conditional-artifact',
  'design-contract',
  'design-asset',
  'story',
  'provenance'
] as const;
export type HandoffEntryCategory = (typeof HANDOFF_ENTRY_CATEGORIES)[number];

export interface HandoffPackageEntry {
  readonly path: string;
  readonly category: HandoffEntryCategory;
  readonly mimeType: string;
  readonly byteCount: number;
  readonly sha256: string;
  readonly disclosureClassification: HandoffDisclosureClassification;
}

export interface HandoffExcludedItem {
  readonly itemRef: string;
  readonly category: 'raw-source' | 'design-asset' | 'conditional-artifact' | 'secret-finding';
  readonly reason: string;
}

export interface ExternalDesignAssetVerificationOutcome {
  readonly assetRelativePath: string;
  readonly designArtifactId: string;
  readonly designRevisionId: string;
  readonly expectedContentHash: string;
  readonly status:
    | 'missing_locator'
    | 'verified'
    | 'not_found'
    | 'inaccessible'
    | 'unauthorized_location'
    | 'hash_mismatch'
    | 'unsafe_content'
    | 'size_exceeded';
  readonly locatorRef?: string;
  readonly target?: ExternalDesignLocatorTarget;
  readonly observedContentHash?: string;
  readonly observedByteCount?: number;
  readonly message: string;
}

export interface HandoffPackageBlocker {
  readonly code: string;
  readonly message: string;
  readonly refId?: string;
}

export interface HandoffStoryManifestEntry {
  readonly order: number;
  readonly storyId: string;
  readonly title: string;
  readonly packagePath: string;
  readonly normativeContentHash: string;
  readonly prerequisiteStoryIds: readonly string[];
  readonly isFinalIntegrationStory: boolean;
}

export interface HandoffSourceProvenanceRef {
  readonly sourceId: string;
  readonly sourceRevisionId: string;
  readonly title?: string;
  readonly category?: string;
  readonly contentHash?: string;
  readonly locator?: string;
  readonly rawContentIncluded: false;
}

export interface HandoffPinnedExternalLocatorManifestEntry {
  readonly designArtifactId: string;
  readonly designRevisionId: string;
  readonly assetRelativePath: string;
  readonly packagePath: string;
  readonly expectedContentHash: string;
  readonly locatorRef: string;
  readonly target: ExternalDesignLocatorTarget;
  readonly verificationStatus: 'verified';
}

export interface EpicHandoffPackageManifest {
  readonly schemaVersion: 'epic-handoff-package/v1';
  readonly packageKind: HandoffPackageKind;
  readonly isExportReady: boolean;
  readonly executableBatchManifestEligible: boolean;
  readonly watermark?: string;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly candidateVersion: number;
  readonly candidateDigest: string;
  readonly approvalRef?: {
    readonly approvalId: string;
    readonly approvedAt: Instant;
    readonly approvedByActorId: ActorId;
    readonly candidateDigest: string;
  };
  readonly targetRepo: {
    readonly mode: string;
    readonly repositoryId?: string;
    readonly repositorySlug?: string;
    readonly defaultBranch?: string;
    readonly commitSha?: string;
    readonly snapshotId?: string;
    readonly seedEvidenceId?: string;
  };
  readonly baselineRef: {
    readonly approvedBaselineId: RequirementsBaselineId;
    readonly approvedBaselineDigest: string;
    readonly lockedAt?: Instant;
  };
  readonly contextManifestRef?: string;
  readonly stageRevisionRefs: {
    readonly behavioralSpecRevisionId?: EpicBehavioralSpecRevisionId;
    readonly architectureFoundationRevisionId?: EpicArchitectureFoundationRevisionId;
    readonly architecturePolicyRevisionId?: string;
    readonly effectivePolicyDigest?: string;
    readonly appliedPolicyExceptionRefs: readonly ArchitecturePolicyExceptionRef[];
    readonly sharedSolutionDesignRevisionId?: EpicSharedSolutionDesignRevisionId;
    readonly visualIntentContractRevisionId?: EpicVisualIntentContractRevisionId;
    readonly conditionalArtifactPlanRevisionId?: EpicConditionalArtifactPlanRevisionId;
    readonly storySetRevisionId?: EpicStorySetRevisionId;
    readonly independentReviewId?: EpicIndependentReviewId;
    readonly acceptanceContractRevisionId?: EpicAcceptanceContractRevisionId;
  };
  readonly sourceProvenanceRefs: readonly HandoffSourceProvenanceRef[];
  readonly approvedSourceExcerptIds: readonly ApprovedSourceExcerptId[];
  readonly externalDesignAssetLocators: readonly HandoffPinnedExternalLocatorManifestEntry[];
  readonly storyManifest: readonly HandoffStoryManifestEntry[];
  readonly operatorSeedPrerequisites: readonly string[];
  readonly excludedItemCount: number;
  readonly entries: readonly HandoffPackageEntry[];
}

export interface EpicHandoffPackageRecord {
  readonly id: EpicHandoffPackageId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly candidateVersion: number;
  readonly packageVersion: number;
  readonly packageKind: HandoffPackageKind;
  readonly isExportReady: boolean;
  readonly packageDigest: string;
  readonly archiveObjectKey: string;
  readonly archiveSha256: string;
  readonly archiveByteCount: number;
  readonly disclosurePreviewDigest: string;
  readonly manifest: EpicHandoffPackageManifest;
  readonly renderedAt: Instant;
  readonly renderedBy: ActorId;
}

export interface HandoffDisclosurePreview {
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly candidateVersion: number;
  readonly candidateDigest: string;
  readonly packageKind: HandoffPackageKind;
  readonly isExportReady: boolean;
  readonly isPlanningDownloadable: boolean;
  readonly disclosurePreviewDigest: string;
  readonly includedEntries: readonly HandoffPackageEntry[];
  readonly excludedItems: readonly HandoffExcludedItem[];
  readonly secretFindings: readonly SecretScanFinding[];
  readonly externalDesignVerifications: readonly ExternalDesignAssetVerificationOutcome[];
  readonly blockers: readonly HandoffPackageBlocker[];
}

export function computeEpicHandoffPackageDigest(manifest: EpicHandoffPackageManifest): string {
  assertUniqueSafePackagePaths(manifest.entries.map((e) => e.path));
  return sha256Hex(canonicalJsonStringify(manifest));
}

export function computeDisclosurePreviewDigest(input: {
  readonly candidateId: string;
  readonly candidateDigest: string;
  readonly packageKind: HandoffPackageKind;
  readonly isExportReady: boolean;
  readonly includedEntries: readonly HandoffPackageEntry[];
  readonly excludedItems: readonly HandoffExcludedItem[];
  readonly externalDesignVerifications: readonly ExternalDesignAssetVerificationOutcome[];
  readonly blockers: readonly HandoffPackageBlocker[];
}): string {
  const normalized = {
    candidateId: input.candidateId,
    candidateDigest: input.candidateDigest,
    packageKind: input.packageKind,
    isExportReady: input.isExportReady,
    includedEntries: [...input.includedEntries].sort((a, b) => a.path.localeCompare(b.path)),
    excludedItems: [...input.excludedItems].sort((a, b) => a.itemRef.localeCompare(b.itemRef)),
    externalDesignVerifications: [...input.externalDesignVerifications].sort((a, b) =>
      a.assetRelativePath.localeCompare(b.assetRelativePath)
    ),
    blockers: [...input.blockers].sort((a, b) => a.code.localeCompare(b.code))
  };
  return sha256Hex(canonicalJsonStringify(normalized));
}
