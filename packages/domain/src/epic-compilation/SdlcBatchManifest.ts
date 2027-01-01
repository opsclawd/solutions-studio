import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
import type {
  BacklogExportMapping,
  EpicExportDesignAssetRef
} from '../backlog/BacklogExportMapping.js';
import type { BaselineExportStalenessReport } from '../backlog/ExportStaleness.js';
import type { InitiativeId, ProductId } from '../product/ids.js';
import type { ActorId, Instant, RequirementsBaselineId } from '../requirements/ids.js';
import type { StoryDependencyGraph } from '../requirements/StoryDependencyGraph.js';
import { sha256Hex } from '../roadmap/sha256.js';
import { evaluateDesignBranchPolicy } from './DesignBranchPolicy.js';
import type { EpicCompilationCandidate } from './EpicCompilationCandidate.js';
import type { ArchitecturePolicyExceptionRef } from './EpicCompilationManifest.js';
import type { EpicExportRunId } from './EpicExportRun.js';
import type { EpicHandoffPackageManifest } from './EpicHandoffPackage.js';
import {
  buildSdlcBatchCommand,
  parseStrictGitHubIssueNumber,
  type SdlcBatchCommand,
  type SdlcCommandInputSource
} from './SdlcBatchCommand.js';
import { InvalidSdlcBatchCommandInputError } from './errors.js';
import type {
  EpicCompilationCandidateId,
  EpicHandoffPackageId,
  SdlcBatchManifestId
} from './ids.js';

export const SDLC_BATCH_MANIFEST_SCHEMA_VERSION = 'sdlc-batch-manifest/v1' as const;

export const SDLC_BATCH_MANIFEST_BLOCKER_CODES = [
  'CANDIDATE_NOT_APPROVED',
  'CANDIDATE_APPROVAL_STALE',
  'PLANNING_ONLY_TARGET_FORBIDDEN',
  'TARGET_NOT_VERIFIED',
  'TARGET_REPOSITORY_DRIFT',
  'TARGET_REPOSITORY_MISMATCH',
  'ARCHITECTURE_POLICY_BLOCKED',
  'UNSEEDED_GREENFIELD_TARGET',
  'GREENFIELD_SEED_EVIDENCE_INVALID',
  'DESIGN_ASSET_VERIFICATION_FAILED',
  'HANDOFF_PACKAGE_NOT_EXPORT_READY',
  'PARTIAL_EXPORT',
  'STALE_EXPORT',
  'CONFLICTED_EXPORT',
  'REMOTE_INSPECTION_FAILED',
  'MALFORMED_GITHUB_ISSUE_ID',
  'DUPLICATE_GITHUB_ISSUE_ID',
  'MISSING_DEPENDENCY_MAPPING',
  'INVALID_TOPOLOGICAL_ORDER',
  'FINAL_INTEGRATION_ISSUE_INVALID',
  'FORBIDDEN_NON_EXECUTABLE_ISSUE',
  'INVALID_COMMAND_INPUT'
] as const;

export type SdlcBatchManifestBlockerCode = (typeof SDLC_BATCH_MANIFEST_BLOCKER_CODES)[number];

export interface SdlcBatchManifestBlocker {
  readonly code: SdlcBatchManifestBlockerCode;
  readonly message: string;
  readonly entityId?: string;
}

export interface SdlcBatchManifestWarning {
  readonly code: string;
  readonly message: string;
  readonly entityId?: string;
}

export interface SdlcBatchManifestIssueEntry {
  readonly order: number;
  readonly storyId: string;
  readonly title: string;
  readonly issueNumber: number;
  readonly externalUrl?: string;
  readonly exportVersion: number;
  readonly renderedContentHash: string;
  readonly directPrerequisiteStoryIds: readonly string[];
  readonly directPrerequisiteIssueNumbers: readonly number[];
  readonly isFinalIntegrationStory: boolean;
}

export interface SdlcBatchManifestTargetRepo {
  readonly repositoryId: string;
  readonly owner: string;
  readonly repo: string;
  readonly repositorySlug: string;
  readonly verifiedBranch?: string;
  readonly commitSha: string;
  readonly repositorySnapshotId: string;
  readonly repositorySnapshotManifestDigest: string;
  readonly architectureOrigin: string;
}

export interface SdlcBatchManifestArchitectureLineage {
  readonly policyRevisionId: string;
  readonly effectivePolicyDigest: string;
  readonly appliedPolicyExceptionRefs: readonly ArchitecturePolicyExceptionRef[];
  readonly architectureFoundationRevisionId: string;
  readonly architectureFoundationContentDigest: string;
  readonly seedEvidenceId?: string;
  readonly seedEvidenceDigest?: string;
  readonly seedCommitSha?: string;
}

export interface SdlcBatchManifestDesignLineage {
  readonly designRequired: boolean;
  readonly visualIntentContractRevisionId?: string;
  readonly visualIntentContractDigest?: string;
  readonly productDesignSystemRevisionId?: string;
  readonly productDesignSystemDigest?: string;
  readonly initiativeDesignPackageRevisionId?: string;
  readonly initiativeDesignPackageDigest?: string;
  readonly externalDesignAssetRefs: readonly EpicExportDesignAssetRef[];
}

export interface SdlcBatchManifest {
  readonly schemaVersion: typeof SDLC_BATCH_MANIFEST_SCHEMA_VERSION;
  readonly candidateId: EpicCompilationCandidateId;
  readonly candidateVersion: number;
  readonly candidateDigest: string;
  readonly handoffPackageDigest: string;
  readonly baselineRef: {
    readonly approvedBaselineId: RequirementsBaselineId;
    readonly approvedBaselineDigest: string;
  };
  readonly targetRepo: SdlcBatchManifestTargetRepo;
  readonly architectureLineage: SdlcBatchManifestArchitectureLineage;
  readonly designLineage: SdlcBatchManifestDesignLineage;
  readonly orderedIssueNumbers: readonly number[];
  readonly issues: readonly SdlcBatchManifestIssueEntry[];
  readonly directDependencyMap: Readonly<Record<string, readonly number[]>>;
  readonly finalIntegrationIssue: {
    readonly storyId: string;
    readonly issueNumber: number;
    readonly externalUrl?: string;
  };
  readonly command: SdlcBatchCommand;
}

export interface SdlcBatchManifestRecord {
  readonly id: SdlcBatchManifestId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly candidateVersion: number;
  readonly manifestVersion: number;
  readonly manifestDigest: string;
  readonly handoffPackageId?: EpicHandoffPackageId;
  readonly handoffPackageVersion?: number;
  readonly latestExportRunId?: EpicExportRunId;
  readonly excludedTrackingIssueNumber?: number;
  readonly excludedHumanGateOrTrackerIssueNumbers?: readonly number[];
  readonly manifest: SdlcBatchManifest;
  readonly createdAt: Instant;
  readonly createdBy: ActorId;
}

export type SdlcBatchManifestFreshnessStatus = 'current' | 'stale' | 'superseded';

export interface SdlcBatchManifestFreshness {
  readonly status: SdlcBatchManifestFreshnessStatus;
  readonly warnings: readonly SdlcBatchManifestWarning[];
}

export interface LiveRepositoryVerificationState {
  readonly exists: boolean;
  readonly status?: string;
  readonly refreshStatus?: string;
  readonly repositorySlug?: string;
  readonly defaultBranch?: string;
  readonly lastObservedCommitSha?: string;
  readonly lastVerifiedCommitSha?: string;
  readonly latestSnapshotId?: string;
  readonly latestSnapshotCommitSha?: string;
}

export interface ValidateAndBuildSdlcBatchManifestInput {
  readonly candidate: EpicCompilationCandidate;
  readonly handoffPackageDigest: string;
  readonly handoffManifest: EpicHandoffPackageManifest;
  readonly liveRepository?: LiveRepositoryVerificationState;
  readonly architectureFoundationRevisionId?: string;
  readonly architectureFoundationContentDigest?: string;
  readonly seedEvidence?: {
    readonly id: string;
    readonly evidenceDigest: string;
    readonly commitSha: string;
    readonly isValid: boolean;
    readonly failureReason?: string;
  };
  readonly visualIntentContractRevisionId?: string;
  readonly visualIntentContractDigest?: string;
  readonly dependencyGraph: StoryDependencyGraph;
  readonly mappings: readonly BacklogExportMapping[];
  readonly stalenessReport: BaselineExportStalenessReport;
  readonly excludedOperatorSeedTaskIds?: readonly string[];
  readonly excludedTrackingIssueNumber?: number;
  readonly excludedHumanGateOrTrackerIssueNumbers?: readonly number[];
  readonly repoIdOverride?: string;
  readonly sourceBranchOverride?: string;
  readonly preflightBlockers?: readonly SdlcBatchManifestBlocker[];
}

export type ValidateAndBuildSdlcBatchManifestResult =
  | {
      readonly isReadyForBatchExecution: true;
      readonly manifest: SdlcBatchManifest;
      readonly manifestDigest: string;
      readonly warnings: readonly SdlcBatchManifestWarning[];
    }
  | {
      readonly isReadyForBatchExecution: false;
      readonly blockers: readonly SdlcBatchManifestBlocker[];
      readonly warnings: readonly SdlcBatchManifestWarning[];
    };

export function computeSdlcBatchManifestDigest(manifest: SdlcBatchManifest): string {
  return sha256Hex(canonicalJsonStringify(manifest));
}

function makeBlocker(
  code: SdlcBatchManifestBlockerCode,
  message: string,
  entityId?: string
): SdlcBatchManifestBlocker {
  return Object.freeze({
    code,
    message,
    ...(entityId !== undefined ? { entityId } : {})
  });
}

function normalizeDesignAssetRefs(
  refs: readonly EpicExportDesignAssetRef[]
): readonly EpicExportDesignAssetRef[] {
  return Object.freeze(
    [...refs]
      .map((r) =>
        Object.freeze({
          designArtifactId: r.designArtifactId,
          designRevisionId: r.designRevisionId,
          assetRelativePath: r.assetRelativePath,
          contentHash: r.contentHash,
          locatorRef: r.locatorRef
        })
      )
      .sort((a, b) => a.assetRelativePath.localeCompare(b.assetRelativePath))
  );
}

function designAssetRefsMatch(
  expected: readonly EpicExportDesignAssetRef[],
  actual: readonly EpicExportDesignAssetRef[]
): boolean {
  if (expected.length !== actual.length) {
    return false;
  }
  const normExpected = normalizeDesignAssetRefs(expected);
  const normActual = normalizeDesignAssetRefs(actual);
  for (let i = 0; i < normExpected.length; i++) {
    const a = normExpected[i]!;
    const b = normActual[i]!;
    if (
      a.designArtifactId !== b.designArtifactId ||
      a.designRevisionId !== b.designRevisionId ||
      a.assetRelativePath !== b.assetRelativePath ||
      a.contentHash !== b.contentHash ||
      a.locatorRef !== b.locatorRef
    ) {
      return false;
    }
  }
  return true;
}

function validateTargetAndRepo(
  input: ValidateAndBuildSdlcBatchManifestInput,
  blockers: SdlcBatchManifestBlocker[]
):
  | {
      owner: string;
      repo: string;
      repositoryId: string;
      repositorySlug: string;
      verifiedBranch?: string;
      commitSha: string;
      repositorySnapshotId: string;
      repositorySnapshotManifestDigest: string;
      architectureOrigin: string;
    }
  | undefined {
  const { candidate, liveRepository } = input;
  const target = candidate.inputManifest.target;

  if (target.mode === 'greenfield-planning-only') {
    blockers.push(
      makeBlocker(
        'PLANNING_ONLY_TARGET_FORBIDDEN',
        'Planning-only epic compilation targets cannot emit an SDLC release batch manifest or CLI command',
        candidate.id
      )
    );
    return undefined;
  }

  if (target.targetStatus !== 'pinned-verified') {
    blockers.push(
      makeBlocker(
        'TARGET_NOT_VERIFIED',
        `Target repository '${target.repositorySlug}' is not pinned-verified (status: ${target.targetStatus})`,
        target.repositoryId
      )
    );
  }

  const slugParts = target.repositorySlug.split('/');
  if (slugParts.length !== 2 || !slugParts[0]?.trim() || !slugParts[1]?.trim()) {
    blockers.push(
      makeBlocker(
        'TARGET_REPOSITORY_MISMATCH',
        `Target repository slug '${target.repositorySlug}' must be in 'owner/repo' format`,
        target.repositoryId
      )
    );
    return undefined;
  }

  if (liveRepository) {
    if (
      !liveRepository.exists ||
      liveRepository.status !== 'ACTIVE' ||
      liveRepository.refreshStatus !== 'VERIFIED'
    ) {
      blockers.push(
        makeBlocker(
          'TARGET_NOT_VERIFIED',
          `Live registered repository '${target.repositorySlug}' is not ACTIVE and VERIFIED`,
          target.repositoryId
        )
      );
    } else if (
      (liveRepository.lastObservedCommitSha !== undefined &&
        liveRepository.lastObservedCommitSha !== target.commitSha) ||
      (liveRepository.lastVerifiedCommitSha !== undefined &&
        liveRepository.lastVerifiedCommitSha !== target.commitSha) ||
      (liveRepository.latestSnapshotCommitSha !== undefined &&
        liveRepository.latestSnapshotCommitSha !== target.commitSha) ||
      (liveRepository.latestSnapshotId !== undefined &&
        liveRepository.latestSnapshotId !== target.repositorySnapshotId)
    ) {
      blockers.push(
        makeBlocker(
          'TARGET_REPOSITORY_DRIFT',
          `Target repository '${target.repositorySlug}' commit SHA or snapshot drifted from pinned commit '${target.commitSha}'`,
          target.repositoryId
        )
      );
    }
  }

  if (
    !target.commitSha ||
    !target.repositorySnapshotId ||
    !target.repositorySnapshotManifestDigest
  ) {
    blockers.push(
      makeBlocker(
        'TARGET_NOT_VERIFIED',
        `Target repository '${target.repositorySlug}' is missing pinned commit SHA or snapshot`,
        target.repositoryId
      )
    );
    return undefined;
  }

  const verifiedBranch = target.branch ?? liveRepository?.defaultBranch;

  return {
    repositoryId: target.repositoryId,
    owner: slugParts[0],
    repo: slugParts[1],
    repositorySlug: target.repositorySlug,
    ...(verifiedBranch !== undefined ? { verifiedBranch } : {}),
    commitSha: target.commitSha,
    repositorySnapshotId: target.repositorySnapshotId,
    repositorySnapshotManifestDigest: target.repositorySnapshotManifestDigest,
    architectureOrigin: target.architectureOrigin ?? 'brownfield'
  };
}

function validateArchitectureAndDesign(
  input: ValidateAndBuildSdlcBatchManifestInput,
  blockers: SdlcBatchManifestBlocker[]
): {
  architectureLineage?: SdlcBatchManifestArchitectureLineage;
  designLineage?: SdlcBatchManifestDesignLineage;
} {
  const { candidate, handoffManifest } = input;
  const target = candidate.inputManifest.target;
  const policyRef = candidate.inputManifest.architecturePolicyRef;

  if (
    !policyRef?.policyRevisionId ||
    !(policyRef.effectivePolicyDigest ?? policyRef.policyDigest) ||
    !input.architectureFoundationRevisionId ||
    !input.architectureFoundationContentDigest
  ) {
    blockers.push(
      makeBlocker(
        'ARCHITECTURE_POLICY_BLOCKED',
        'Approved architecture policy revision, effective policy digest, and architecture foundation digest are required for batch manifest generation',
        candidate.id
      )
    );
  }

  let seedCommitSha: string | undefined;
  let seedEvidenceId: string | undefined;
  let seedEvidenceDigest: string | undefined;

  if (target.mode === 'registered-execution' && target.architectureOrigin === 'greenfield-seeded') {
    if (!input.seedEvidence) {
      blockers.push(
        makeBlocker(
          'UNSEEDED_GREENFIELD_TARGET',
          'Greenfield-seeded target requires verified seed evidence before batch manifest generation',
          target.repositoryId
        )
      );
    } else if (!input.seedEvidence.isValid || input.seedEvidence.commitSha !== target.commitSha) {
      blockers.push(
        makeBlocker(
          'GREENFIELD_SEED_EVIDENCE_INVALID',
          input.seedEvidence.failureReason ??
            `Greenfield seed evidence commit SHA '${input.seedEvidence.commitSha}' does not match pinned target commit '${target.commitSha}'`,
          input.seedEvidence.id
        )
      );
    } else {
      seedEvidenceId = input.seedEvidence.id;
      seedEvidenceDigest = input.seedEvidence.evidenceDigest;
      seedCommitSha = input.seedEvidence.commitSha;
    }
  }

  const designBranch = candidate.inputManifest.designBranch;
  const designPolicy = evaluateDesignBranchPolicy(designBranch, {
    hasVisualIntentContract: input.visualIntentContractRevisionId !== undefined
  });
  const designRequired = designPolicy.requiresExternalLocatorsForSdlc;

  const expectedAssets = normalizeDesignAssetRefs(
    handoffManifest.externalDesignAssetLocators.map((loc) => ({
      designArtifactId: loc.designArtifactId,
      designRevisionId: loc.designRevisionId,
      assetRelativePath: loc.assetRelativePath,
      contentHash: loc.expectedContentHash,
      locatorRef: loc.locatorRef
    }))
  );

  if (designRequired) {
    if (
      !input.visualIntentContractRevisionId ||
      !input.visualIntentContractDigest ||
      expectedAssets.length === 0
    ) {
      blockers.push(
        makeBlocker(
          'DESIGN_ASSET_VERIFICATION_FAILED',
          'UI epic requires an approved visual intent contract and verified external design asset locators',
          candidate.id
        )
      );
    }
  }

  const architectureLineage: SdlcBatchManifestArchitectureLineage | undefined =
    policyRef?.policyRevisionId &&
    (policyRef.effectivePolicyDigest ?? policyRef.policyDigest) &&
    input.architectureFoundationRevisionId &&
    input.architectureFoundationContentDigest
      ? Object.freeze({
          policyRevisionId: policyRef.policyRevisionId,
          effectivePolicyDigest: policyRef.effectivePolicyDigest ?? policyRef.policyDigest,
          appliedPolicyExceptionRefs: Object.freeze(
            (policyRef.approvedExceptionRefs ?? []).map((ex) =>
              Object.freeze({
                exceptionId: ex.exceptionId,
                exceptionDigest: ex.exceptionDigest
              })
            )
          ),
          architectureFoundationRevisionId: input.architectureFoundationRevisionId,
          architectureFoundationContentDigest: input.architectureFoundationContentDigest,
          ...(seedEvidenceId !== undefined ? { seedEvidenceId } : {}),
          ...(seedEvidenceDigest !== undefined ? { seedEvidenceDigest } : {}),
          ...(seedCommitSha !== undefined ? { seedCommitSha } : {})
        })
      : undefined;

  const designLineage: SdlcBatchManifestDesignLineage = Object.freeze({
    designRequired,
    ...(designRequired && input.visualIntentContractRevisionId !== undefined
      ? { visualIntentContractRevisionId: input.visualIntentContractRevisionId }
      : {}),
    ...(designRequired && input.visualIntentContractDigest !== undefined
      ? { visualIntentContractDigest: input.visualIntentContractDigest }
      : {}),
    ...(designRequired && designBranch.productDesignSystemRevisionId !== undefined
      ? { productDesignSystemRevisionId: designBranch.productDesignSystemRevisionId }
      : {}),
    ...(designRequired && designBranch.productDesignSystemDigest !== undefined
      ? { productDesignSystemDigest: designBranch.productDesignSystemDigest }
      : {}),
    ...(designRequired && designBranch.initiativeDesignPackageRevisionId !== undefined
      ? { initiativeDesignPackageRevisionId: designBranch.initiativeDesignPackageRevisionId }
      : {}),
    ...(designRequired && designBranch.initiativeDesignPackageDigest !== undefined
      ? { initiativeDesignPackageDigest: designBranch.initiativeDesignPackageDigest }
      : {}),
    externalDesignAssetRefs: designRequired ? expectedAssets : Object.freeze([])
  });

  return { architectureLineage, designLineage };
}

export function validateAndBuildSdlcBatchManifest(
  input: ValidateAndBuildSdlcBatchManifestInput
): ValidateAndBuildSdlcBatchManifestResult {
  const blockers: SdlcBatchManifestBlocker[] = [...(input.preflightBlockers ?? [])];
  const warnings: SdlcBatchManifestWarning[] = [];
  const { candidate, handoffManifest, dependencyGraph, mappings, stalenessReport } = input;

  if (candidate.approvalStatus !== 'approved') {
    blockers.push(
      makeBlocker(
        candidate.approvalStatus === 'stale'
          ? 'CANDIDATE_APPROVAL_STALE'
          : 'CANDIDATE_NOT_APPROVED',
        `Epic compilation candidate '${candidate.id}' must be approved (status: ${candidate.approvalStatus})`,
        candidate.id
      )
    );
  }

  if (!handoffManifest.isExportReady || !handoffManifest.executableBatchManifestEligible) {
    blockers.push(
      makeBlocker(
        'HANDOFF_PACKAGE_NOT_EXPORT_READY',
        'Epic handoff package is not export-ready or not eligible for executable batch manifest generation',
        candidate.id
      )
    );
  }

  const targetRepo = validateTargetAndRepo(input, blockers);
  const { architectureLineage, designLineage } = validateArchitectureAndDesign(input, blockers);

  if (!dependencyGraph.validation.isValid) {
    blockers.push(
      makeBlocker(
        'INVALID_TOPOLOGICAL_ORDER',
        `Story dependency graph is invalid: ${dependencyGraph.validation.errors.join('; ')}`,
        candidate.id
      )
    );
  }

  const excludedSeedIds = new Set(input.excludedOperatorSeedTaskIds ?? []);
  const forbiddenIssueNumbers = new Set<number>([
    ...(input.excludedTrackingIssueNumber !== undefined ? [input.excludedTrackingIssueNumber] : []),
    ...(input.excludedHumanGateOrTrackerIssueNumbers ?? [])
  ]);

  const storyEntriesFromHandoff = handoffManifest.storyManifest;
  if (storyEntriesFromHandoff.length === 0) {
    blockers.push(
      makeBlocker(
        'FINAL_INTEGRATION_ISSUE_INVALID',
        'Handoff package contains no executable implementation stories',
        candidate.id
      )
    );
  }

  const finalStories = storyEntriesFromHandoff.filter((s) => s.isFinalIntegrationStory);
  if (finalStories.length !== 1) {
    blockers.push(
      makeBlocker(
        'FINAL_INTEGRATION_ISSUE_INVALID',
        `Expected exactly 1 final integration story, found ${finalStories.length}`,
        candidate.id
      )
    );
  } else {
    const lastStory = storyEntriesFromHandoff[storyEntriesFromHandoff.length - 1];
    if (!lastStory || lastStory.storyId !== finalStories[0]!.storyId) {
      blockers.push(
        makeBlocker(
          'FINAL_INTEGRATION_ISSUE_INVALID',
          `Final integration story '${finalStories[0]!.storyId}' must be the terminal story in topological order`,
          finalStories[0]!.storyId
        )
      );
    }
  }

  const approvedBaselineId =
    candidate.inputManifest.approvedBaselineId ?? handoffManifest.baselineRef.approvedBaselineId;
  const mappingPriority = (m: BacklogExportMapping): number => {
    const repoMatch = targetRepo !== undefined && m.externalContainer === targetRepo.repositorySlug;
    const providerMatch = m.provider === 'github-issues';
    const baselineMatch = approvedBaselineId !== undefined && m.baselineId === approvedBaselineId;
    if (providerMatch && repoMatch && baselineMatch) return 4;
    if (providerMatch && repoMatch) return 3;
    if (baselineMatch) return 2;
    return 1;
  };
  const mappingByStoryId = new Map<string, BacklogExportMapping>();
  for (const mapping of mappings) {
    const existing = mappingByStoryId.get(mapping.storyId);
    if (!existing) {
      mappingByStoryId.set(mapping.storyId, mapping);
      continue;
    }
    const newPrio = mappingPriority(mapping);
    const oldPrio = mappingPriority(existing);
    if (
      newPrio > oldPrio ||
      (newPrio === oldPrio &&
        (mapping.exportVersion > existing.exportVersion ||
          (mapping.exportVersion === existing.exportVersion &&
            mapping.exportedAt > existing.exportedAt)))
    ) {
      mappingByStoryId.set(mapping.storyId, mapping);
    }
  }

  const stalenessByStoryId = new Map<string, (typeof stalenessReport.stories)[number]>(
    stalenessReport.stories.map((s) => [s.storyId, s])
  );

  // Validate story mappings, staleness, repo match, issue IDs, and duplicates
  const storyIdToIssueNumber = new Map<string, number>();
  const issueNumberToStoryId = new Map<number, string>();

  for (const storyEntry of storyEntriesFromHandoff) {
    if (excludedSeedIds.has(storyEntry.storyId)) {
      blockers.push(
        makeBlocker(
          'FORBIDDEN_NON_EXECUTABLE_ISSUE',
          `Operator bootstrap/seed checklist task '${storyEntry.storyId}' must never become an SDLC batch issue`,
          storyEntry.storyId
        )
      );
      continue;
    }

    const staleness = stalenessByStoryId.get(storyEntry.storyId);
    const mapping = mappingByStoryId.get(storyEntry.storyId);

    if (!mapping || staleness?.classification === 'UNEXPORTED') {
      blockers.push(
        makeBlocker(
          'PARTIAL_EXPORT',
          `Story '${storyEntry.storyId}' has not been exported to GitHub`,
          storyEntry.storyId
        )
      );
      continue;
    }

    if (staleness?.classification === 'CONFLICTED') {
      blockers.push(
        makeBlocker(
          'CONFLICTED_EXPORT',
          `Exported GitHub issue for story '${storyEntry.storyId}' is conflicted (${staleness.causes.map((c) => c.message).join('; ')})`,
          storyEntry.storyId
        )
      );
    } else if (
      staleness &&
      (staleness.classification === 'STALE' || staleness.classification === 'IMPACTED')
    ) {
      blockers.push(
        makeBlocker(
          'STALE_EXPORT',
          `Exported GitHub issue for story '${storyEntry.storyId}' is ${staleness.classification.toLowerCase()} (${staleness.causes.map((c) => c.message).join('; ')})`,
          storyEntry.storyId
        )
      );
    }

    if (mapping.provider !== 'github-issues') {
      blockers.push(
        makeBlocker(
          'TARGET_REPOSITORY_MISMATCH',
          `Export mapping for story '${storyEntry.storyId}' has provider '${mapping.provider}', expected 'github-issues'`,
          storyEntry.storyId
        )
      );
    }

    if (targetRepo && mapping.externalContainer !== targetRepo.repositorySlug) {
      blockers.push(
        makeBlocker(
          'TARGET_REPOSITORY_MISMATCH',
          `Export mapping for story '${storyEntry.storyId}' targets '${mapping.externalContainer}', expected '${targetRepo.repositorySlug}'`,
          storyEntry.storyId
        )
      );
    }

    if (!mapping.epicExportLineage) {
      blockers.push(
        makeBlocker(
          'STALE_EXPORT',
          `Export mapping for story '${storyEntry.storyId}' is missing epic export lineage (re-export via #149 epic export required)`,
          storyEntry.storyId
        )
      );
    } else if (mapping.epicExportLineage.handoffPackageDigest !== input.handoffPackageDigest) {
      blockers.push(
        makeBlocker(
          'STALE_EXPORT',
          `Export mapping for story '${storyEntry.storyId}' is bound to handoff package digest '${mapping.epicExportLineage.handoffPackageDigest}', expected '${input.handoffPackageDigest}'`,
          storyEntry.storyId
        )
      );
    }

    if (designLineage?.designRequired) {
      const mappingDesignRefs = mapping.epicExportLineage?.designAssetRefs ?? [];
      if (!designAssetRefsMatch(designLineage.externalDesignAssetRefs, mappingDesignRefs)) {
        blockers.push(
          makeBlocker(
            'DESIGN_ASSET_VERIFICATION_FAILED',
            `Export mapping for story '${storyEntry.storyId}' has missing or mismatched verified design asset references`,
            storyEntry.storyId
          )
        );
      }
    }

    let issueNumber: number;
    try {
      issueNumber = parseStrictGitHubIssueNumber(mapping.externalWorkItemId);
    } catch (err) {
      blockers.push(
        makeBlocker(
          'MALFORMED_GITHUB_ISSUE_ID',
          err instanceof Error
            ? err.message
            : `Malformed GitHub issue ID '${mapping.externalWorkItemId}' for story '${storyEntry.storyId}'`,
          storyEntry.storyId
        )
      );
      continue;
    }

    if (forbiddenIssueNumbers.has(issueNumber)) {
      blockers.push(
        makeBlocker(
          'FORBIDDEN_NON_EXECUTABLE_ISSUE',
          `GitHub issue #${issueNumber} is a parent tracking or human-gate issue and cannot be included in the executable SDLC batch`,
          storyEntry.storyId
        )
      );
      continue;
    }

    const existingOwner = issueNumberToStoryId.get(issueNumber);
    if (existingOwner !== undefined) {
      blockers.push(
        makeBlocker(
          'DUPLICATE_GITHUB_ISSUE_ID',
          `GitHub issue #${issueNumber} is mapped to multiple stories ('${existingOwner}' and '${storyEntry.storyId}')`,
          storyEntry.storyId
        )
      );
      continue;
    }

    issueNumberToStoryId.set(issueNumber, storyEntry.storyId);
    storyIdToIssueNumber.set(storyEntry.storyId, issueNumber);
  }

  // Validate topological order and direct dependencies
  const storyOrderIndex = new Map<string, number>();
  storyEntriesFromHandoff.forEach((s, idx) => storyOrderIndex.set(s.storyId, idx));

  const issues: SdlcBatchManifestIssueEntry[] = [];
  const orderedIssueNumbers: number[] = [];
  const directDependencyMap: Record<string, readonly number[]> = {};

  for (let idx = 0; idx < storyEntriesFromHandoff.length; idx++) {
    const storyEntry = storyEntriesFromHandoff[idx]!;
    const issueNumber = storyIdToIssueNumber.get(storyEntry.storyId);
    const mapping = mappingByStoryId.get(storyEntry.storyId);

    const directPrerequisiteIssueNumbers: number[] = [];
    for (const prereqStoryId of storyEntry.prerequisiteStoryIds) {
      if (excludedSeedIds.has(prereqStoryId)) {
        blockers.push(
          makeBlocker(
            'FORBIDDEN_NON_EXECUTABLE_ISSUE',
            `Story '${storyEntry.storyId}' depends on excluded operator seed task '${prereqStoryId}'`,
            storyEntry.storyId
          )
        );
        continue;
      }

      const prereqOrder = storyOrderIndex.get(prereqStoryId);
      if (prereqOrder === undefined) {
        blockers.push(
          makeBlocker(
            'MISSING_DEPENDENCY_MAPPING',
            `Prerequisite story '${prereqStoryId}' for '${storyEntry.storyId}' is missing from the epic handoff manifest`,
            storyEntry.storyId
          )
        );
        continue;
      }

      if (prereqOrder >= idx) {
        blockers.push(
          makeBlocker(
            'INVALID_TOPOLOGICAL_ORDER',
            `Prerequisite story '${prereqStoryId}' appears at or after dependent story '${storyEntry.storyId}'`,
            storyEntry.storyId
          )
        );
      }

      const prereqIssueNum = storyIdToIssueNumber.get(prereqStoryId);
      if (prereqIssueNum === undefined) {
        blockers.push(
          makeBlocker(
            'MISSING_DEPENDENCY_MAPPING',
            `Prerequisite story '${prereqStoryId}' for '${storyEntry.storyId}' has no valid exported GitHub issue number`,
            storyEntry.storyId
          )
        );
        continue;
      }

      directPrerequisiteIssueNumbers.push(prereqIssueNum);
    }

    if (issueNumber !== undefined && mapping) {
      orderedIssueNumbers.push(issueNumber);
      const frozenPrereqNums = Object.freeze(directPrerequisiteIssueNumbers);
      directDependencyMap[String(issueNumber)] = frozenPrereqNums;
      issues.push(
        Object.freeze({
          order: idx + 1,
          storyId: storyEntry.storyId,
          title: storyEntry.title,
          issueNumber,
          ...(mapping.externalUrl !== undefined ? { externalUrl: mapping.externalUrl } : {}),
          exportVersion: mapping.exportVersion,
          renderedContentHash:
            mapping.epicExportLineage?.renderedContentHash ?? mapping.exportContentHash,
          directPrerequisiteStoryIds: Object.freeze([...storyEntry.prerequisiteStoryIds]),
          directPrerequisiteIssueNumbers: frozenPrereqNums,
          isFinalIntegrationStory: storyEntry.isFinalIntegrationStory
        })
      );
    }
  }

  // Build CLI command if no structural blockers so far
  let command: SdlcBatchCommand | undefined;
  if (blockers.length === 0 && targetRepo) {
    const repoIdSource: SdlcCommandInputSource =
      input.repoIdOverride !== undefined ? 'operator-override' : 'verified-repository';
    const repoIdValue = input.repoIdOverride ?? targetRepo.repositorySlug;

    const sourceBranchSource: SdlcCommandInputSource =
      input.sourceBranchOverride !== undefined ? 'operator-override' : 'verified-repository';
    const sourceBranchValue = input.sourceBranchOverride ?? targetRepo.verifiedBranch;

    if (!sourceBranchValue) {
      blockers.push(
        makeBlocker(
          'INVALID_COMMAND_INPUT',
          'Source branch is neither verified on the registered repository nor supplied by the operator',
          targetRepo.repositoryId
        )
      );
    } else {
      try {
        command = buildSdlcBatchCommand({
          repoId: repoIdValue,
          repoIdSource,
          sourceBranch: sourceBranchValue,
          sourceBranchSource,
          issueNumbers: orderedIssueNumbers
        });
      } catch (err) {
        if (err instanceof InvalidSdlcBatchCommandInputError) {
          blockers.push(makeBlocker('INVALID_COMMAND_INPUT', err.message));
        } else {
          throw err;
        }
      }
    }
  }

  if (
    blockers.length > 0 ||
    !targetRepo ||
    !architectureLineage ||
    !designLineage ||
    !command ||
    finalStories.length !== 1
  ) {
    return {
      isReadyForBatchExecution: false,
      blockers: Object.freeze(blockers),
      warnings: Object.freeze(warnings)
    };
  }

  const finalStory = finalStories[0]!;
  const finalIssueEntry = issues.find((i) => i.storyId === finalStory.storyId)!;

  const manifest: SdlcBatchManifest = Object.freeze({
    schemaVersion: SDLC_BATCH_MANIFEST_SCHEMA_VERSION,
    candidateId: candidate.id,
    candidateVersion: candidate.candidateVersion,
    candidateDigest: candidate.candidateDigest ?? handoffManifest.candidateDigest,
    handoffPackageDigest: input.handoffPackageDigest,
    baselineRef: Object.freeze({
      approvedBaselineId:
        candidate.inputManifest.approvedBaselineId ??
        handoffManifest.baselineRef.approvedBaselineId,
      approvedBaselineDigest:
        candidate.inputManifest.approvedBaselineDigest ??
        handoffManifest.baselineRef.approvedBaselineDigest
    }),
    targetRepo: Object.freeze(targetRepo),
    architectureLineage,
    designLineage,
    orderedIssueNumbers: Object.freeze(orderedIssueNumbers),
    issues: Object.freeze(issues),
    directDependencyMap: Object.freeze(directDependencyMap),
    finalIntegrationIssue: Object.freeze({
      storyId: finalIssueEntry.storyId,
      issueNumber: finalIssueEntry.issueNumber,
      ...(finalIssueEntry.externalUrl !== undefined
        ? { externalUrl: finalIssueEntry.externalUrl }
        : {})
    }),
    command
  });

  const manifestDigest = computeSdlcBatchManifestDigest(manifest);

  return {
    isReadyForBatchExecution: true,
    manifest,
    manifestDigest,
    warnings: Object.freeze(warnings)
  };
}

export interface EvaluateSdlcBatchManifestFreshnessInput {
  readonly currentCandidateDigest?: string;
  readonly currentHandoffPackageDigest?: string;
  readonly currentTargetCommitSha?: string;
  readonly repositoryStatus?: string;
  readonly repositoryRefreshStatus?: string;
  readonly currentEffectivePolicyDigest?: string;
  readonly currentSeedEvidenceDigest?: string;
  readonly currentVisualIntentContractDigest?: string;
  readonly stalenessReport?: BaselineExportStalenessReport;
}

export function evaluateSdlcBatchManifestFreshness(
  record: SdlcBatchManifestRecord,
  live: EvaluateSdlcBatchManifestFreshnessInput
): SdlcBatchManifestFreshness {
  const warnings: SdlcBatchManifestWarning[] = [];
  let superseded = false;
  let stale = false;

  const { manifest } = record;

  if (live.currentCandidateDigest && live.currentCandidateDigest !== manifest.candidateDigest) {
    superseded = true;
    warnings.push(
      Object.freeze({
        code: 'CANDIDATE_DIGEST_SUPERSEDED',
        message: `Candidate digest changed from '${manifest.candidateDigest}' to '${live.currentCandidateDigest}'`,
        entityId: manifest.candidateId
      })
    );
  }

  if (
    live.currentHandoffPackageDigest &&
    live.currentHandoffPackageDigest !== manifest.handoffPackageDigest
  ) {
    superseded = true;
    warnings.push(
      Object.freeze({
        code: 'HANDOFF_PACKAGE_SUPERSEDED',
        message: `Handoff package digest changed from '${manifest.handoffPackageDigest}' to '${live.currentHandoffPackageDigest}'`,
        entityId: manifest.candidateId
      })
    );
  }

  if (
    live.currentTargetCommitSha &&
    live.currentTargetCommitSha !== manifest.targetRepo.commitSha
  ) {
    stale = true;
    warnings.push(
      Object.freeze({
        code: 'TARGET_COMMIT_SHA_DRIFT',
        message: `Target repository commit SHA drifted from '${manifest.targetRepo.commitSha}' to '${live.currentTargetCommitSha}'`,
        entityId: manifest.targetRepo.repositoryId
      })
    );
  }

  if (
    (live.repositoryStatus !== undefined && live.repositoryStatus !== 'ACTIVE') ||
    (live.repositoryRefreshStatus !== undefined && live.repositoryRefreshStatus !== 'VERIFIED')
  ) {
    stale = true;
    warnings.push(
      Object.freeze({
        code: 'TARGET_REPOSITORY_UNVERIFIED',
        message: `Target repository '${manifest.targetRepo.repositorySlug}' is no longer ACTIVE/VERIFIED`,
        entityId: manifest.targetRepo.repositoryId
      })
    );
  }

  if (
    live.currentEffectivePolicyDigest &&
    live.currentEffectivePolicyDigest !== manifest.architectureLineage.effectivePolicyDigest
  ) {
    stale = true;
    warnings.push(
      Object.freeze({
        code: 'ARCHITECTURE_POLICY_CHANGED',
        message: 'Effective architecture policy digest changed after manifest generation',
        entityId: manifest.architectureLineage.policyRevisionId
      })
    );
  }

  if (
    manifest.architectureLineage.seedEvidenceDigest &&
    live.currentSeedEvidenceDigest &&
    live.currentSeedEvidenceDigest !== manifest.architectureLineage.seedEvidenceDigest
  ) {
    stale = true;
    warnings.push(
      Object.freeze({
        code: 'GREENFIELD_SEED_EVIDENCE_CHANGED',
        message: 'Greenfield seed evidence digest changed after manifest generation',
        entityId: manifest.architectureLineage.seedEvidenceId
      })
    );
  }

  if (
    manifest.designLineage.designRequired &&
    manifest.designLineage.visualIntentContractDigest &&
    live.currentVisualIntentContractDigest &&
    live.currentVisualIntentContractDigest !== manifest.designLineage.visualIntentContractDigest
  ) {
    stale = true;
    warnings.push(
      Object.freeze({
        code: 'DESIGN_CONTRACT_CHANGED',
        message: 'Visual intent contract digest changed after manifest generation',
        entityId: manifest.designLineage.visualIntentContractRevisionId
      })
    );
  }

  if (live.stalenessReport) {
    const reportByStoryId = new Map<string, (typeof live.stalenessReport.stories)[number]>(
      live.stalenessReport.stories.map((s) => [s.storyId, s])
    );
    for (const issue of manifest.issues) {
      const storyReport = reportByStoryId.get(issue.storyId);
      if (!storyReport || storyReport.classification !== 'CURRENT') {
        stale = true;
        warnings.push(
          Object.freeze({
            code: `EXPORT_MAPPING_${storyReport?.classification ?? 'MISSING'}`,
            message: `GitHub issue #${issue.issueNumber} (${issue.storyId}) is ${storyReport?.classification ?? 'missing'} since manifest generation`,
            entityId: issue.storyId
          })
        );
      }
    }
  }

  const status: SdlcBatchManifestFreshnessStatus = superseded
    ? 'superseded'
    : stale
      ? 'stale'
      : 'current';

  return Object.freeze({
    status,
    warnings: Object.freeze(warnings)
  });
}
