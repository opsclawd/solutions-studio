import {
  buildStoryDependencyGraph,
  computeExactCandidateDigest,
  evaluateAcceptanceContractStaleness,
  evaluateStoryReadiness,
  getTargetArchitectureMode,
  now as nowInstant,
  resolveEffectiveArchitecturePolicy,
  validateEpicAcceptanceContract,
  type AcceptanceContractValidationResult,
  type ArchitecturePolicyException,
  type ArchitecturePolicyExceptionRef,
  type ArchitecturePolicyRevision,
  type CandidateDigestManifest,
  type EpicAcceptanceContractRevision,
  type EpicArchitectureFoundationRevision,
  type EpicBehavioralSpecRevision,
  type EpicCompilationCandidate,
  type EpicConditionalArtifactPlanRevision,
  type EpicIndependentReview,
  type EpicSharedSolutionDesignRevision,
  type EpicStorySetRevision,
  type EpicVisualIntentContractRevision,
  type EpicVisualStoryScreenMapping,
  type Instant,
  type RequirementRevision,
  type RequirementRevisionId,
  type Story,
  type StoryId
} from '@solutions-studio/domain';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { mapStoryRecordToDomainStory } from '../storyMappers.js';

export interface LiveEpicAcceptanceInputs {
  readonly candidate: EpicCompilationCandidate;
  readonly baseline?: Awaited<ReturnType<IRequirementsRepository['getRequirementsBaseline']>>;
  readonly requirementRevisions: readonly RequirementRevision[];
  readonly inScopeRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly implementationStories: readonly Story[];
  readonly excludedOperatorSeedTaskIds: readonly string[];
  readonly architecturePolicy?: ArchitecturePolicyRevision;
  readonly effectivePolicyDigest?: string;
  readonly activePolicyExceptions: readonly ArchitecturePolicyException[];
  readonly approvedExceptionRefs: readonly ArchitecturePolicyExceptionRef[];
  readonly architectureFoundation?: EpicArchitectureFoundationRevision;
  readonly behavioralSpec?: EpicBehavioralSpecRevision;
  readonly sharedSolutionDesign?: EpicSharedSolutionDesignRevision;
  readonly visualIntentContract?: EpicVisualIntentContractRevision;
  readonly productDesignSystemDigest?: string;
  readonly productDesignSystemArtifactId?: string;
  readonly initiativeDesignPackageDigest?: string;
  readonly initiativeDesignPackageArtifactId?: string;
  readonly approvedVisualAssetHashes: readonly string[];
  readonly conditionalArtifactPlan?: EpicConditionalArtifactPlanRevision;
  readonly validatedArtifactHashes: readonly string[];
  readonly storySet?: EpicStorySetRevision;
  readonly independentReview?: EpicIndependentReview;
  readonly latestAcceptanceContract?: EpicAcceptanceContractRevision;
}

export async function loadLiveEpicAcceptanceInputs(params: {
  readonly candidate: EpicCompilationCandidate;
  readonly requirementsRepo: IRequirementsRepository;
  readonly epicCompilationRepo: IEpicCompilationRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
  readonly now?: Instant;
}): Promise<LiveEpicAcceptanceInputs> {
  const { candidate, requirementsRepo, epicCompilationRepo } = params;
  const manifest = candidate.inputManifest;
  const scope = {
    kind: 'initiative' as const,
    productId: candidate.productId,
    initiativeId: candidate.initiativeId
  };

  const [
    baselines,
    behavioralSpec,
    architectureFoundation,
    sharedSolutionDesign,
    visualIntentContract,
    conditionalArtifactPlan,
    storySet,
    independentReview,
    latestAcceptanceContract
  ] = await Promise.all([
    requirementsRepo.listRequirementsBaselines(scope),
    epicCompilationRepo.getLatestBehavioralSpecRevision(candidate.id, candidate.productId),
    epicCompilationRepo.getLatestArchitectureFoundationRevision(candidate.id, candidate.productId),
    epicCompilationRepo.getLatestSharedSolutionDesignRevision(candidate.id, candidate.productId),
    epicCompilationRepo.getLatestVisualIntentContractRevision(candidate.id, candidate.productId),
    epicCompilationRepo.getLatestConditionalArtifactPlanRevision(candidate.id, candidate.productId),
    epicCompilationRepo.getLatestStorySetRevision(candidate.id, candidate.productId),
    epicCompilationRepo.getLatestIndependentReview(candidate.id, candidate.productId),
    epicCompilationRepo.getLatestAcceptanceContractRevision(candidate.id, candidate.productId)
  ]);

  const baseline = manifest.approvedBaselineId
    ? await requirementsRepo.getRequirementsBaseline(manifest.approvedBaselineId, scope)
    : baselines[baselines.length - 1];

  const inScopeRequirementRevisionIds: readonly RequirementRevisionId[] =
    baseline?.requirementRevisions ?? [];

  const requirementRevisions: RequirementRevision[] = [];
  for (const reqRevId of inScopeRequirementRevisionIds) {
    const rev = await requirementsRepo.getRequirementRevision(reqRevId, scope);
    if (rev) {
      requirementRevisions.push(rev);
    }
  }

  const baselineId = baseline?.id ?? manifest.approvedBaselineId;
  const persistedStoryRecords = baselineId
    ? await requirementsRepo.listStories(baselineId, scope)
    : [];
  const persistedStoriesById = new Map<string, Story>(
    persistedStoryRecords.map((r) => [r.id, mapStoryRecordToDomainStory(r)])
  );

  // Use ordered implementation stories from storySet, preferring persisted stories when promoted
  const implementationStories: Story[] = [];
  if (storySet) {
    const orderedIds =
      storySet.decompositionPlan.executionOrder &&
      storySet.decompositionPlan.executionOrder.length > 0
        ? storySet.decompositionPlan.executionOrder
        : storySet.stagedStories.map((s) => s.storyId);
    const stagedById = new Map(storySet.stagedStories.map((s) => [s.storyId, s]));
    const seen = new Set<string>();
    for (const storyId of orderedIds) {
      if (seen.has(storyId)) continue;
      seen.add(storyId);
      const persisted = persistedStoriesById.get(storyId);
      if (persisted) {
        implementationStories.push(persisted);
      } else {
        const staged = stagedById.get(storyId);
        if (staged?.story) {
          implementationStories.push(staged.story);
        }
      }
    }
  }

  let architecturePolicy: ArchitecturePolicyRevision | undefined;
  let effectivePolicyDigest: string | undefined;
  let activePolicyExceptions: readonly ArchitecturePolicyException[] = [];
  let approvedExceptionRefs: readonly ArchitecturePolicyExceptionRef[] = [];

  if (params.architecturePolicyRepo) {
    const activePolicy = await params.architecturePolicyRepo.findActivePolicyForProduct(
      candidate.productId
    );
    if (activePolicy) {
      const [revisions, exceptions] = await Promise.all([
        params.architecturePolicyRepo.listRevisionsForPolicy(candidate.productId, activePolicy.id),
        params.architecturePolicyRepo.listExceptionsForPolicy(candidate.productId, activePolicy.id)
      ]);
      const archMode = getTargetArchitectureMode(manifest.target);
      const resolved = resolveEffectiveArchitecturePolicy({
        productId: candidate.productId,
        initiativeId: candidate.initiativeId,
        target: {
          mode: archMode,
          ...(manifest.target.mode === 'registered-execution'
            ? { repositoryId: manifest.target.repositoryId }
            : {})
        },
        policy: activePolicy,
        revisions,
        exceptions,
        now: params.now ?? nowInstant()
      });
      if (resolved.status === 'resolved' && resolved.basePolicy) {
        architecturePolicy = revisions.find((r) => r.id === resolved.basePolicy?.policyRevisionId);
        const appliedIds = new Set(resolved.appliedExceptions.map((e) => e.exceptionId));
        activePolicyExceptions = exceptions.filter((e) => appliedIds.has(e.id));
        approvedExceptionRefs = resolved.appliedExceptions;
        effectivePolicyDigest = resolved.effectivePolicyDigest;
      }
    }
  }

  let productDesignSystemDigest: string | undefined;
  if (manifest.designBranch.productDesignSystemRevisionId) {
    const rev = await requirementsRepo.getDesignArtifactRevision(
      manifest.designBranch.productDesignSystemRevisionId,
      { kind: 'product', productId: candidate.productId }
    );
    productDesignSystemDigest = rev?.manifestDigest;
  }

  let initiativeDesignPackageDigest: string | undefined;
  if (manifest.designBranch.initiativeDesignPackageRevisionId) {
    const rev = await requirementsRepo.getDesignArtifactRevision(
      manifest.designBranch.initiativeDesignPackageRevisionId,
      scope
    );
    initiativeDesignPackageDigest = rev?.manifestDigest;
  }

  const approvedVisualAssetHashes = new Set<string>();
  if (visualIntentContract) {
    for (const screen of visualIntentContract.screens) {
      for (const ref of screen.sourceReferences) {
        if (ref.contentHash) {
          approvedVisualAssetHashes.add(ref.contentHash);
        }
      }
    }
  }

  const validatedArtifactHashes = new Set<string>();
  if (conditionalArtifactPlan) {
    for (const item of conditionalArtifactPlan.entries) {
      if (item.generatedArtifact?.contentHash) {
        validatedArtifactHashes.add(item.generatedArtifact.contentHash);
      }
    }
  }

  return {
    candidate,
    baseline,
    requirementRevisions,
    inScopeRequirementRevisionIds,
    implementationStories,
    excludedOperatorSeedTaskIds: storySet?.decompositionPlan.excludedOperatorSeedTaskIds ?? [],
    architecturePolicy,
    effectivePolicyDigest,
    activePolicyExceptions,
    approvedExceptionRefs,
    architectureFoundation,
    behavioralSpec,
    sharedSolutionDesign,
    visualIntentContract,
    productDesignSystemDigest,
    initiativeDesignPackageDigest,
    approvedVisualAssetHashes: Array.from(approvedVisualAssetHashes).sort(),
    conditionalArtifactPlan,
    validatedArtifactHashes: Array.from(validatedArtifactHashes).sort(),
    storySet,
    independentReview,
    latestAcceptanceContract
  };
}

export function buildLiveCandidateDigestManifest(input: {
  readonly live: LiveEpicAcceptanceInputs;
  readonly acceptanceContract: EpicAcceptanceContractRevision;
}):
  | {
      readonly manifest: CandidateDigestManifest;
      readonly candidateDigest: string;
    }
  | undefined {
  const { live, acceptanceContract } = input;
  const { candidate } = live;
  const inputManifest = candidate.inputManifest;
  if (
    !inputManifest.approvedBaselineId ||
    !inputManifest.approvedBaselineDigest ||
    !live.storySet ||
    !live.independentReview
  ) {
    return undefined;
  }

  const orderedImplementationStories = live.implementationStories.map((story) => ({
    storyId: story.id,
    normativeContentHash:
      story.normativeContentHash ??
      live.storySet!.stagedStories.find((s) => s.storyId === story.id)?.normativeContentHash ??
      acceptanceContract.pinnedInputs.orderedImplementationStoryHashes.find(
        (h) => h.storyId === story.id
      )?.normativeContentHash ??
      ''
  }));

  const storyDesignMappings: EpicVisualStoryScreenMapping[] = live.storySet.decompositionPlan.slices
    .filter((slice) => slice.uiDesignRefs && slice.uiDesignRefs.screenRefs.length > 0)
    .map((slice) => ({
      storyId: slice.storyId,
      screenIds: slice.uiDesignRefs!.screenRefs.map((r) => r.screenId),
      coveredStates: Array.from(
        new Set(slice.uiDesignRefs!.screenRefs.flatMap((r) => r.coveredStates))
      ).sort()
    }));

  const adrKeys = live.architectureFoundation
    ? live.architectureFoundation.adrDrafts.map((a) => a.adrKey).sort()
    : [];

  const manifest: CandidateDigestManifest = {
    schemaVersion: 1,
    scope: {
      productId: candidate.productId,
      initiativeId: candidate.initiativeId,
      candidateId: candidate.id,
      candidateVersion: candidate.candidateVersion
    },
    baseline: {
      approvedBaselineId: live.baseline?.id ?? inputManifest.approvedBaselineId,
      approvedBaselineDigest: inputManifest.approvedBaselineDigest,
      inScopeRequirementRevisionIds: live.inScopeRequirementRevisionIds
    },
    inputSnapshots: {
      inputDigest: inputManifest.inputDigest,
      ...(inputManifest.contextManifestId
        ? { contextManifestId: inputManifest.contextManifestId }
        : {}),
      ...(inputManifest.contextManifestHash
        ? { contextManifestHash: inputManifest.contextManifestHash }
        : {}),
      pinnedSourceRevisions: inputManifest.pinnedSourceRevisions,
      pinnedDecisionRevisions: inputManifest.pinnedDecisionRevisions,
      target: inputManifest.target
    },
    architecture: {
      ...(live.architecturePolicy
        ? {
            policyRevisionId: live.architecturePolicy.id,
            policyDigest: live.architecturePolicy.policyDigest
          }
        : {}),
      ...(live.effectivePolicyDigest ? { effectivePolicyDigest: live.effectivePolicyDigest } : {}),
      approvedExceptionRefs: live.approvedExceptionRefs,
      ...(live.architectureFoundation
        ? {
            foundationRevisionId: live.architectureFoundation.id,
            foundationDigest: live.architectureFoundation.foundationContentDigest
          }
        : {}),
      adrKeys,
      ...(inputManifest.target.mode === 'registered-execution' &&
      inputManifest.target.verifiedSeedEvidenceRef
        ? {
            seedEvidence: {
              seedEvidenceId: inputManifest.target.verifiedSeedEvidenceRef.seedEvidenceId,
              commitSha: inputManifest.target.verifiedSeedEvidenceRef.commitSha,
              repositorySnapshotId:
                inputManifest.target.verifiedSeedEvidenceRef.repositorySnapshotId,
              verificationSummary: inputManifest.target.verifiedSeedEvidenceRef.verificationSummary
            }
          }
        : {})
    },
    design: {
      ...(live.behavioralSpec
        ? {
            behavioralSpecRevisionId: live.behavioralSpec.id,
            behavioralSpecDigest: live.behavioralSpec.specContentDigest
          }
        : {}),
      ...(live.sharedSolutionDesign
        ? {
            sharedSolutionDesignRevisionId: live.sharedSolutionDesign.id,
            sharedSolutionDesignDigest: live.sharedSolutionDesign.contentDigest
          }
        : {}),
      designBranchMode: inputManifest.designBranch.mode,
      designRequired: inputManifest.designBranch.required,
      ...(live.visualIntentContract
        ? {
            visualIntentContractRevisionId: live.visualIntentContract.id,
            visualIntentContractDigest: live.visualIntentContract.contractContentDigest
          }
        : {}),
      ...(inputManifest.designBranch.productDesignSystemRevisionId
        ? {
            productDesignSystemRevisionId: inputManifest.designBranch.productDesignSystemRevisionId
          }
        : {}),
      ...(live.productDesignSystemDigest
        ? { productDesignSystemDigest: live.productDesignSystemDigest }
        : {}),
      ...(inputManifest.designBranch.initiativeDesignPackageRevisionId
        ? {
            initiativeDesignPackageRevisionId:
              inputManifest.designBranch.initiativeDesignPackageRevisionId
          }
        : {}),
      ...(live.initiativeDesignPackageDigest
        ? { initiativeDesignPackageDigest: live.initiativeDesignPackageDigest }
        : {}),
      approvedAssetHashes: live.approvedVisualAssetHashes,
      storyDesignMappings
    },
    artifacts: {
      ...(live.conditionalArtifactPlan
        ? {
            conditionalArtifactPlanRevisionId: live.conditionalArtifactPlan.id,
            conditionalArtifactPlanDigest: live.conditionalArtifactPlan.planContentDigest
          }
        : {}),
      validatedArtifactHashes: live.validatedArtifactHashes
    },
    storySet: {
      storySetId: live.storySet.storySetId,
      storySetRevisionId: live.storySet.id,
      storySetContentDigest: live.storySet.storySetContentDigest,
      orderedImplementationStories
    },
    independentReview: {
      reviewId: live.independentReview.id,
      reviewContentDigest: live.independentReview.reviewContentDigest,
      finalStorySetRevisionId: live.independentReview.finalStorySetRevisionId,
      status: live.independentReview.status
    },
    acceptanceContract: {
      contractRevisionId: acceptanceContract.id,
      acceptanceContractDigest: acceptanceContract.acceptanceContractDigest,
      finalIntegrationStoryId: acceptanceContract.finalIntegrationStory.story.id,
      finalIntegrationStoryNormativeHash:
        acceptanceContract.finalIntegrationStory.normativeContentHash,
      combinedExecutionOrder: acceptanceContract.finalIntegrationStory.combinedExecutionOrder
    }
  };

  return {
    manifest,
    candidateDigest: computeExactCandidateDigest(manifest)
  };
}

export function resolveAcceptanceContractLiveState(input: {
  readonly contract: EpicAcceptanceContractRevision;
  readonly live: LiveEpicAcceptanceInputs;
}): {
  readonly staleness: { readonly isStale: boolean; readonly reasons: readonly string[] };
  readonly validation: AcceptanceContractValidationResult;
} {
  const { contract, live } = input;
  const manifest = live.candidate.inputManifest;

  const staleness = evaluateAcceptanceContractStaleness({
    contract,
    approvedBaselineId: live.baseline?.id ?? manifest.approvedBaselineId,
    approvedBaselineDigest: manifest.approvedBaselineDigest,
    inScopeRequirementRevisionIds: live.inScopeRequirementRevisionIds,
    pinnedSourceRevisionIds: manifest.pinnedSourceRevisions.map((s) => s.revisionId),
    pinnedDecisionRefs: manifest.pinnedDecisionRevisions,
    contextManifestId: manifest.contextManifestId,
    contextManifestHash: manifest.contextManifestHash,
    compilationTarget: manifest.target,
    behavioralSpecRevisionId: live.behavioralSpec?.id,
    behavioralSpecDigest: live.behavioralSpec?.specContentDigest,
    architecturePolicyRevisionId: live.architecturePolicy?.id,
    architecturePolicyDigest: live.architecturePolicy?.policyDigest,
    effectivePolicyDigest: live.effectivePolicyDigest,
    approvedExceptionRefs: live.approvedExceptionRefs,
    architectureFoundationRevisionId: live.architectureFoundation?.id,
    architectureFoundationDigest: live.architectureFoundation?.foundationContentDigest,
    sharedSolutionDesignRevisionId: live.sharedSolutionDesign?.id,
    sharedSolutionDesignDigest: live.sharedSolutionDesign?.contentDigest,
    designBranchMode: manifest.designBranch.mode,
    visualIntentContractRevisionId: live.visualIntentContract?.id,
    visualIntentContractDigest: live.visualIntentContract?.contractContentDigest,
    productDesignSystemRevisionId: manifest.designBranch.productDesignSystemRevisionId,
    productDesignSystemDigest: live.productDesignSystemDigest,
    initiativeDesignPackageRevisionId: manifest.designBranch.initiativeDesignPackageRevisionId,
    initiativeDesignPackageDigest: live.initiativeDesignPackageDigest,
    approvedVisualAssetHashes: live.approvedVisualAssetHashes,
    conditionalArtifactPlanRevisionId: live.conditionalArtifactPlan?.id,
    conditionalArtifactPlanDigest: live.conditionalArtifactPlan?.planContentDigest,
    storySetRevisionId: live.storySet?.id,
    storySetContentDigest: live.storySet?.storySetContentDigest,
    independentReviewId: live.independentReview?.id,
    independentReviewDigest: live.independentReview?.reviewContentDigest
  });

  const validation = validateEpicAcceptanceContract(contract, {
    baseline: live.baseline,
    requirementRevisions: live.requirementRevisions,
    inScopeRequirementRevisionIds: live.inScopeRequirementRevisionIds,
    implementationStories: live.implementationStories,
    excludedOperatorSeedTaskIds: live.excludedOperatorSeedTaskIds,
    architecturePolicy: live.architecturePolicy,
    effectivePolicyDigest: live.effectivePolicyDigest,
    activePolicyExceptions: live.activePolicyExceptions,
    architectureFoundation: live.architectureFoundation,
    behavioralSpec: live.behavioralSpec,
    sharedSolutionDesign: live.sharedSolutionDesign,
    visualIntentContract: live.visualIntentContract,
    conditionalArtifactPlan: live.conditionalArtifactPlan,
    storySet: live.storySet,
    independentReview: live.independentReview,
    compilationTarget: manifest.target
  });

  return { staleness, validation };
}

export async function computeAcceptanceContractReadinessState(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly epicCompilationRepo: IEpicCompilationRepository;
  readonly requirementsRepo: IRequirementsRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
  readonly now?: Instant;
}): Promise<
  | {
      readonly exists: boolean;
      readonly isValid: boolean;
      readonly isStale: boolean;
      readonly staleReasons?: readonly string[];
      readonly validationErrors?: readonly string[];
      readonly missingTerminalDeps?: boolean;
      readonly finalIntegrationStoryInvalid?: boolean;
      readonly uncoveredVisualRequirementsCount?: number;
    }
  | undefined
> {
  const live = await loadLiveEpicAcceptanceInputs({
    candidate: input.candidate,
    requirementsRepo: input.requirementsRepo,
    epicCompilationRepo: input.epicCompilationRepo,
    architecturePolicyRepo: input.architecturePolicyRepo,
    now: input.now
  });

  if (!live.latestAcceptanceContract) {
    return undefined;
  }

  const state = resolveAcceptanceContractLiveState({
    contract: live.latestAcceptanceContract,
    live
  });

  const missingTerminalDeps = state.validation.issues.some(
    (i) => i.code === 'FINAL_INTEGRATION_MISSING_TERMINAL_DEPENDENCY'
  );
  const finalIntegrationStoryInvalid = state.validation.issues.some(
    (i) =>
      i.code.startsWith('FINAL_STORY_') ||
      i.code.startsWith('FINAL_INTEGRATION_') ||
      i.code === 'COMBINED_STORY_GRAPH_INVALID'
  );
  const uncoveredVisualRequirementsCount =
    state.validation.uncoveredVisualScreens.length + state.validation.uncoveredVisualStates.length;

  return {
    exists: true,
    isValid: state.validation.isValid,
    isStale: state.staleness.isStale,
    staleReasons: state.staleness.reasons,
    validationErrors: state.validation.issues.map((i) => i.message),
    missingTerminalDeps,
    finalIntegrationStoryInvalid,
    uncoveredVisualRequirementsCount
  };
}

export function computeStoryReadinessGraphState(input: {
  readonly live: LiveEpicAcceptanceInputs;
}): {
  readonly isGraphValid: boolean;
  readonly graphErrors?: readonly string[];
  readonly nonReadyStoryIds?: readonly string[];
  readonly uncoveredRequirementIds?: readonly string[];
} {
  const { live } = input;
  const baselineId = live.baseline?.id ?? live.candidate.inputManifest.approvedBaselineId;
  if (!baselineId) {
    return {
      isGraphValid: false,
      graphErrors: ['Approved baseline is missing']
    };
  }

  const stories = live.implementationStories;
  if (stories.length === 0) {
    return {
      isGraphValid: false,
      graphErrors: ['No implementation stories found in epic story set']
    };
  }

  const graph = buildStoryDependencyGraph({
    baselineId,
    stories,
    strict: false,
    requireRationale: true,
    excludedOperatorSeedTaskIds: live.excludedOperatorSeedTaskIds
  });

  const nonReadyStoryIds: StoryId[] = [];
  const coveredReqs = new Set<string>();
  const isUiEpic = Boolean(
    live.visualIntentContract && live.visualIntentContract.applicability === 'applicable'
  );
  const uiStoryIds = new Set(
    (live.storySet?.decompositionPlan.slices ?? [])
      .filter((s) => s.sliceKind === 'ui-capability' || Boolean(s.uiDesignRefs))
      .map((s) => s.storyId)
  );

  for (const story of stories) {
    for (const r of story.requirementRevisionIds) {
      coveredReqs.add(r);
    }
    const storyIsUi =
      isUiEpic &&
      (uiStoryIds.size > 0 ? uiStoryIds.has(story.id) : Boolean(story.richSpecification?.visualAc));
    const report = evaluateStoryReadiness(
      {
        story,
        baseline: live.baseline,
        requirementRevisions: live.requirementRevisions,
        baselineStoryIds: stories.map((s) => s.id),
        baselineStories: stories,
        isUiStory: storyIsUi,
        architecturePolicy: live.architecturePolicy,
        activePolicyExceptions: live.activePolicyExceptions,
        architectureFoundation: live.architectureFoundation,
        visualIntentContract: live.visualIntentContract,
        excludedOperatorSeedTaskIds: live.excludedOperatorSeedTaskIds
      },
      {
        requireRichAcceptanceCriteria: true,
        requireArchitectureAc: Boolean(live.architecturePolicy),
        requireDependencyRationale: true
      }
    );
    if (!report.isReady) {
      nonReadyStoryIds.push(story.id);
    }
  }

  const uncoveredRequirementIds = live.inScopeRequirementRevisionIds.filter(
    (r) => !coveredReqs.has(r)
  );

  return {
    isGraphValid: graph.validation.isValid && !graph.hasCycles,
    ...(graph.validation.errors.length > 0 ? { graphErrors: graph.validation.errors } : {}),
    ...(nonReadyStoryIds.length > 0 ? { nonReadyStoryIds } : {}),
    ...(uncoveredRequirementIds.length > 0 ? { uncoveredRequirementIds } : {})
  };
}
