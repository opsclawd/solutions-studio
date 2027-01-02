import {
  canonicalJsonStringify,
  computeDisclosurePreviewDigest,
  computeEpicHandoffPackageDigest,
  PLANNING_ONLY_WATERMARK,
  scanTextForSecrets,
  type ApprovedSourceDisclosureExcerpt,
  type EpicCandidateApprovalEvaluation,
  type EpicCompilationCandidate,
  type EpicHandoffPackageManifest,
  type ExternalDesignAssetVerificationOutcome,
  type HandoffDisclosureClassification,
  type HandoffExcludedItem,
  type HandoffPackageBlocker,
  type HandoffPackageEntry,
  type HandoffPackageKind,
  type HandoffPinnedExternalLocatorManifestEntry,
  type HandoffSourceProvenanceRef,
  type HandoffStoryManifestEntry,
  type RequirementsBaseline,
  type SecretScanFinding
} from '@solutions-studio/domain';
import type { loadLiveEpicAcceptanceInputs } from '../resolveAcceptanceContractLiveState.js';
import { isTextBearingMimeType, makeTextEntry, type AssembledPackageBinaryEntry } from './types.js';

export function scanPackageEntriesForSecrets(params: {
  readonly textEntries: readonly AssembledPackageBinaryEntry[];
  readonly binaryEntries: readonly AssembledPackageBinaryEntry[];
  readonly secretFindings: SecretScanFinding[];
  readonly blockers: HandoffPackageBlocker[];
}): void {
  for (const entry of [
    ...params.textEntries,
    ...params.binaryEntries.filter((e) => isTextBearingMimeType(e.mimeType))
  ]) {
    const findings = scanTextForSecrets(entry.data.toString('utf8'), entry.path);
    for (const f of findings) {
      params.secretFindings.push(f);
      params.blockers.push({
        code: 'SENSITIVE_DATA_DETECTED',
        message: `${f.patternKey} at ${f.location}: ${f.message}`,
        refId: f.location
      });
    }
  }
}

export function buildHandoffPackageManifestAndDigests(params: {
  readonly candidate: EpicCompilationCandidate;
  readonly candidateDigest: string;
  readonly requestedPackageKind: HandoffPackageKind;
  readonly baselineId?: RequirementsBaseline['id'];
  readonly live: Awaited<ReturnType<typeof loadLiveEpicAcceptanceInputs>>;
  readonly approvalEval: EpicCandidateApprovalEvaluation;
  readonly textEntries: readonly AssembledPackageBinaryEntry[];
  readonly binaryEntries: readonly AssembledPackageBinaryEntry[];
  readonly packagePathByAssetKey: ReadonlyMap<string, string>;
  readonly externalDesignVerifications: readonly ExternalDesignAssetVerificationOutcome[];
  readonly sourceProvenanceRefs: readonly HandoffSourceProvenanceRef[];
  readonly approvedExcerpts: readonly ApprovedSourceDisclosureExcerpt[];
  readonly storyManifest: readonly HandoffStoryManifestEntry[];
  readonly operatorSeedPrerequisites: readonly string[];
  readonly excludedItems: readonly HandoffExcludedItem[];
  readonly blockers: readonly HandoffPackageBlocker[];
}): {
  readonly isExportReady: boolean;
  readonly manifest: EpicHandoffPackageManifest;
  readonly finalEntries: AssembledPackageBinaryEntry[];
  readonly packageDigest: string;
  readonly disclosurePreviewDigest: string;
} {
  const {
    candidate,
    candidateDigest,
    requestedPackageKind,
    baselineId,
    live,
    approvalEval,
    textEntries,
    binaryEntries,
    packagePathByAssetKey,
    externalDesignVerifications,
    sourceProvenanceRefs,
    approvedExcerpts,
    storyManifest,
    operatorSeedPrerequisites,
    excludedItems,
    blockers
  } = params;

  const allEntriesWithoutManifest = [...textEntries, ...binaryEntries].sort((a, b) =>
    a.path.localeCompare(b.path)
  );
  const manifestEntries: HandoffPackageEntry[] = allEntriesWithoutManifest.map((e) => ({
    path: e.path,
    category: e.category,
    mimeType: e.mimeType,
    byteCount: e.byteCount,
    sha256: e.sha256,
    disclosureClassification: e.disclosureClassification
  }));

  const target = candidate.inputManifest.target;
  const isExportReady =
    requestedPackageKind === 'executable-handoff-package' && blockers.length === 0;

  const pinnedExternalLocators: HandoffPinnedExternalLocatorManifestEntry[] =
    externalDesignVerifications
      .filter((v) => v.status === 'verified' && v.target && v.locatorRef)
      .map((v) => ({
        designArtifactId: v.designArtifactId,
        designRevisionId: v.designRevisionId,
        assetRelativePath: v.assetRelativePath,
        packagePath:
          packagePathByAssetKey.get(`${v.designRevisionId}:${v.assetRelativePath}`) ??
          `design/system/${v.assetRelativePath}`,
        expectedContentHash: v.expectedContentHash,
        locatorRef: v.locatorRef!,
        target: v.target!,
        verificationStatus: 'verified'
      }));

  const manifest: EpicHandoffPackageManifest = {
    schemaVersion: 'epic-handoff-package/v1',
    packageKind: requestedPackageKind,
    isExportReady,
    executableBatchManifestEligible:
      requestedPackageKind === 'executable-handoff-package' && isExportReady,
    ...(requestedPackageKind === 'planning-only-specification'
      ? { watermark: PLANNING_ONLY_WATERMARK }
      : {}),
    productId: candidate.productId,
    initiativeId: candidate.initiativeId,
    candidateId: candidate.id,
    candidateVersion: candidate.candidateVersion,
    candidateDigest,
    ...(approvalEval.activeApproval
      ? {
          approvalRef: {
            approvalId: approvalEval.activeApproval.id,
            approvedAt: approvalEval.activeApproval.decidedAt,
            approvedByActorId: approvalEval.activeApproval.actor.id,
            candidateDigest: approvalEval.activeApproval.candidateDigest
          }
        }
      : {}),
    targetRepo:
      target.mode === 'registered-execution'
        ? {
            mode: target.mode,
            repositoryId: target.repositoryId,
            repositorySlug: target.repositorySlug,
            defaultBranch: target.branch,
            commitSha: target.commitSha,
            snapshotId: target.repositorySnapshotId,
            seedEvidenceId: target.verifiedSeedEvidenceRef?.seedEvidenceId
          }
        : {
            mode: target.mode,
            repositoryId: target.repositoryId,
            repositorySlug: target.prospectiveRepositorySlug,
            seedEvidenceId: target.seedEvidenceRef?.seedEvidenceId
          },
    baselineRef: {
      approvedBaselineId: (baselineId ?? 'baseline-unassigned') as never,
      approvedBaselineDigest: candidate.inputManifest.approvedBaselineDigest ?? '0'.repeat(64)
    },
    contextManifestRef: candidate.inputManifest.contextManifestId,
    stageRevisionRefs: {
      behavioralSpecRevisionId: live.behavioralSpec?.id,
      architectureFoundationRevisionId: live.architectureFoundation?.id,
      architecturePolicyRevisionId: live.architecturePolicy?.id,
      effectivePolicyDigest: live.effectivePolicyDigest,
      appliedPolicyExceptionRefs: live.approvedExceptionRefs,
      sharedSolutionDesignRevisionId: live.sharedSolutionDesign?.id,
      visualIntentContractRevisionId: live.visualIntentContract?.id,
      conditionalArtifactPlanRevisionId: live.conditionalArtifactPlan?.id,
      storySetRevisionId: live.storySet?.id,
      independentReviewId: live.independentReview?.id,
      acceptanceContractRevisionId: live.latestAcceptanceContract?.id
    },
    sourceProvenanceRefs,
    approvedSourceExcerptIds: approvedExcerpts.map((e) => e.id),
    externalDesignAssetLocators: pinnedExternalLocators,
    storyManifest,
    operatorSeedPrerequisites,
    excludedItemCount: excludedItems.length,
    entries: manifestEntries
  };

  const disclosureClass: HandoffDisclosureClassification =
    requestedPackageKind === 'planning-only-specification' ? 'planning-only' : 'normative-public';

  const manifestEntry = makeTextEntry({
    path: 'manifest.json',
    category: 'manifest',
    mimeType: 'application/json',
    disclosureClassification: disclosureClass,
    content: canonicalJsonStringify(manifest)
  });

  const finalEntries = [...allEntriesWithoutManifest, manifestEntry].sort((a, b) =>
    a.path.localeCompare(b.path)
  );
  const packageDigest = computeEpicHandoffPackageDigest(manifest);
  const disclosurePreviewDigest = computeDisclosurePreviewDigest({
    candidateId: candidate.id,
    candidateDigest,
    packageKind: requestedPackageKind,
    isExportReady,
    includedEntries: manifestEntries,
    excludedItems,
    externalDesignVerifications,
    blockers
  });

  return {
    isExportReady,
    manifest,
    finalEntries,
    packageDigest,
    disclosurePreviewDigest
  };
}
