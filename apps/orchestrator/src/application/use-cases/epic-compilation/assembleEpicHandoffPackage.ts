import {
  evaluateEpicCandidateApprovalStatus,
  now as nowInstant,
  type EpicCompilationCandidate,
  type ExternalDesignAssetVerificationOutcome,
  type HandoffExcludedItem,
  type HandoffPackageBlocker,
  type HandoffPackageKind,
  type HandoffSourceProvenanceRef,
  type SecretScanFinding
} from '@solutions-studio/domain';
import type { IExternalArtifactVerifierPort } from '../../ports/epic-compilation/IExternalArtifactVerifierPort.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IObjectStore } from '../../ports/persistence/IObjectStore.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { GetEngineeringHandoffBundleUseCase } from '../GetEngineeringHandoffBundleUseCase.js';
import {
  buildLiveCandidateDigestManifest,
  loadLiveEpicAcceptanceInputs
} from './resolveAcceptanceContractLiveState.js';
import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';
import {
  buildHandoffPackageManifestAndDigests,
  scanPackageEntriesForSecrets
} from './handoff-package/buildHandoffPackageManifest.js';
import { collectDesignAssetsAndVerifyLocators } from './handoff-package/collectDesignAssetsAndVerifyLocators.js';
import { renderHandoffPackageEntries } from './handoff-package/renderHandoffPackageEntries.js';
import type {
  AssembledEpicHandoffPackage,
  AssembledPackageBinaryEntry
} from './handoff-package/types.js';

export type { AssembledEpicHandoffPackage, AssembledPackageBinaryEntry };

export async function assembleEpicHandoffPackage(params: {
  readonly candidate: EpicCompilationCandidate;
  readonly requestedPackageKind: HandoffPackageKind;
  readonly epicCompilationRepo: IEpicCompilationRepository;
  readonly requirementsRepo: IRequirementsRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
  readonly objectStore?: IObjectStore;
  readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase;
  readonly externalArtifactVerifier?: IExternalArtifactVerifierPort;
  readonly allowedArtifactRepositories?: readonly string[];
  readonly allowedArtifactOrigins?: readonly string[];
}): Promise<AssembledEpicHandoffPackage> {
  const { candidate } = params;
  const scope = {
    kind: 'initiative' as const,
    productId: candidate.productId,
    initiativeId: candidate.initiativeId
  };
  const now = nowInstant();

  const [readiness, live, latestApproval, externalLocators, approvedExcerpts] = await Promise.all([
    evaluateLiveCandidateReadiness({
      candidate,
      requirementsRepo: params.requirementsRepo,
      epicCompilationRepo: params.epicCompilationRepo,
      architecturePolicyRepo: params.architecturePolicyRepo,
      requireWholeEpicArtifacts: true,
      now
    }),
    loadLiveEpicAcceptanceInputs({
      candidate,
      requirementsRepo: params.requirementsRepo,
      epicCompilationRepo: params.epicCompilationRepo,
      architecturePolicyRepo: params.architecturePolicyRepo,
      now
    }),
    params.epicCompilationRepo.getLatestCandidateApproval(candidate.id, candidate.productId),
    params.epicCompilationRepo.listExternalDesignAssetLocators(candidate.id, candidate.productId),
    params.epicCompilationRepo.listApprovedSourceDisclosureExcerpts(
      candidate.id,
      candidate.productId
    )
  ]);

  const blockers: HandoffPackageBlocker[] = [];
  const excludedItems: HandoffExcludedItem[] = [];
  const secretFindings: SecretScanFinding[] = [];
  const externalDesignVerifications: ExternalDesignAssetVerificationOutcome[] = [];

  for (const b of readiness.blockers) {
    blockers.push({ code: b.code, message: b.message, refId: b.refId });
  }

  const baselineId = live.baseline?.id ?? candidate.inputManifest.approvedBaselineId;
  let handoffBundle: Awaited<ReturnType<GetEngineeringHandoffBundleUseCase['execute']>> | undefined;
  if (baselineId && params.getEngineeringHandoffBundleUseCase) {
    try {
      handoffBundle = await params.getEngineeringHandoffBundleUseCase.execute({
        baselineId,
        scope
      });
      if (!handoffBundle.summary.isHandoffReady) {
        blockers.push({
          code: 'ENGINEERING_HANDOFF_BUNDLE_NOT_READY',
          message: `Engineering handoff bundle is not ready (${handoffBundle.summary.openBlockingFindings} blocking findings, ${handoffBundle.summary.nonReadyStories} non-ready stories)`
        });
      }
      if (handoffBundle.unresolvedRequirements.length > 0) {
        blockers.push({
          code: 'UNRESOLVED_REQUIREMENTS_PRESENT',
          message: `${handoffBundle.unresolvedRequirements.length} unresolved requirement(s) in baseline`
        });
      }
      if (!handoffBundle.dependencyGraph.validation.isValid) {
        blockers.push({
          code: 'DEPENDENCY_GRAPH_INVALID',
          message: handoffBundle.dependencyGraph.validation.errors.join('; ')
        });
      }
    } catch (err) {
      blockers.push({
        code: 'ENGINEERING_HANDOFF_BUNDLE_ERROR',
        message: err instanceof Error ? err.message : String(err)
      });
    }
  }

  const digestResult = live.latestAcceptanceContract
    ? buildLiveCandidateDigestManifest({
        live,
        acceptanceContract: live.latestAcceptanceContract
      })
    : undefined;
  const candidateDigest =
    digestResult?.candidateDigest ?? candidate.candidateDigest ?? '0'.repeat(64);

  if (!live.latestAcceptanceContract || !digestResult) {
    blockers.push({
      code: 'ACCEPTANCE_CONTRACT_MISSING',
      message: 'Compiled epic acceptance contract is required'
    });
  }

  const approvalEval = evaluateEpicCandidateApprovalStatus({
    candidate,
    liveReadiness: readiness,
    liveCandidateDigest: digestResult?.candidateDigest,
    latestApproval,
    evaluatedAt: now
  });

  if (params.requestedPackageKind === 'executable-handoff-package') {
    if (approvalEval.disposition !== 'APPROVED' || !approvalEval.isApprovedForExecution) {
      blockers.push({
        code:
          approvalEval.disposition === 'STALE_APPROVAL'
            ? 'STALE_CANDIDATE_APPROVAL'
            : 'CANDIDATE_NOT_APPROVED',
        message:
          approvalEval.staleReasons.length > 0
            ? approvalEval.staleReasons.join('; ')
            : `Candidate approval disposition is '${approvalEval.disposition}'`
      });
    }
    if (!readiness.isExecutionReady) {
      blockers.push({
        code: 'CANDIDATE_NOT_EXECUTION_READY',
        message: `Candidate readiness is '${readiness.status}'`
      });
    }
  }

  // Architecture policy & foundation check (fail closed when missing/unapproved)
  const isArchitectureRequired =
    Boolean(candidate.inputManifest.architecturePolicyRef) ||
    candidate.inputManifest.target.mode === 'greenfield-planning-only' ||
    Boolean(live.architecturePolicy) ||
    Boolean(live.architectureFoundation);

  if (isArchitectureRequired) {
    if (!live.architecturePolicy || live.architecturePolicy.status !== 'APPROVED') {
      blockers.push({
        code: 'MISSING_REQUIRED_ARCHITECTURE_POLICY',
        message: 'Approved product architecture policy revision is required for handoff package'
      });
    }
    if (!live.architectureFoundation || live.architectureFoundation.status !== 'APPROVED') {
      blockers.push({
        code: 'MISSING_REQUIRED_ARCHITECTURE_FOUNDATION',
        message: 'Approved epic architecture foundation revision is required for handoff package'
      });
    }
  }

  // Verify story normative hashes against acceptance contract pinned inputs
  if (live.latestAcceptanceContract) {
    const expectedByStoryId = new Map<string, string>(
      live.latestAcceptanceContract.pinnedInputs.orderedImplementationStoryHashes.map((h) => [
        h.storyId,
        h.normativeContentHash
      ])
    );
    for (const story of live.implementationStories) {
      const expectedHash = expectedByStoryId.get(story.id);
      if (
        expectedHash &&
        story.normativeContentHash &&
        story.normativeContentHash !== expectedHash
      ) {
        blockers.push({
          code: 'STORY_NORMATIVE_HASH_MISMATCH',
          message: `Story '${story.id}' normativeContentHash '${story.normativeContentHash}' does not match pinned contract hash '${expectedHash}'`,
          refId: story.id
        });
      }
    }
  }

  // Source provenance metadata (raw private source text is excluded by default)
  const sourceProvenanceRefs: HandoffSourceProvenanceRef[] = [];
  for (const pinnedSource of candidate.inputManifest.pinnedSourceRevisions) {
    const src = await params.requirementsRepo.getSource(pinnedSource.sourceId, candidate.productId);
    const srcRev = await params.requirementsRepo.getSourceRevision(pinnedSource.revisionId, scope);
    sourceProvenanceRefs.push({
      sourceId: pinnedSource.sourceId,
      sourceRevisionId: pinnedSource.revisionId,
      title: src?.title,
      category: src?.category,
      contentHash: srcRev?.revision.contentHash ?? pinnedSource.contentHash,
      locator: srcRev?.locatorIndex[0]?.locator,
      rawContentIncluded: false
    });
    excludedItems.push({
      itemRef: `source-revision:${pinnedSource.revisionId}`,
      category: 'raw-source',
      reason:
        'Raw source content is excluded by default; only provenance metadata and explicitly approved excerpts are included.'
    });
  }

  const { binaryEntries, packagePathByAssetKey, designRevisions } =
    await collectDesignAssetsAndVerifyLocators({
      candidate,
      scope,
      visualIntentContract: live.visualIntentContract,
      externalLocators,
      requirementsRepo: params.requirementsRepo,
      objectStore: params.objectStore,
      externalArtifactVerifier: params.externalArtifactVerifier,
      allowedArtifactRepositories: params.allowedArtifactRepositories,
      allowedArtifactOrigins: params.allowedArtifactOrigins,
      blockers,
      excludedItems,
      externalDesignVerifications
    });

  const { textEntries, storyManifest, operatorSeedPrerequisites } =
    await renderHandoffPackageEntries({
      candidate,
      candidateDigest,
      requestedPackageKind: params.requestedPackageKind,
      scope,
      baselineId,
      live,
      handoffBundle,
      designRevisions,
      externalDesignVerifications,
      packagePathByAssetKey,
      sourceProvenanceRefs,
      approvedExcerpts,
      requirementsRepo: params.requirementsRepo,
      blockers
    });

  scanPackageEntriesForSecrets({
    textEntries,
    binaryEntries,
    secretFindings,
    blockers
  });

  const { isExportReady, manifest, finalEntries, packageDigest, disclosurePreviewDigest } =
    buildHandoffPackageManifestAndDigests({
      candidate,
      candidateDigest,
      requestedPackageKind: params.requestedPackageKind,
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
    });

  return {
    candidate,
    candidateDigest,
    liveReadiness: readiness,
    packageKind: params.requestedPackageKind,
    isExportReady,
    isPlanningDownloadable: readiness.isPlanningDownloadable,
    packageDigest,
    disclosurePreviewDigest,
    manifest,
    entries: finalEntries,
    excludedItems,
    secretFindings,
    externalDesignVerifications,
    blockers
  };
}
