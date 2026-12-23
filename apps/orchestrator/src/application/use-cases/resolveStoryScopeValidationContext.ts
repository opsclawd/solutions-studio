import {
  isLegacyScope,
  now as nowInstant,
  resolveEffectiveArchitecturePolicy,
  type ArchitecturePolicyException,
  type ArchitecturePolicyRevision,
  type EpicArchitectureFoundationRevision,
  type EpicCompilationCandidate,
  type EpicVisualIntentContractRevision,
  type InitiativeScope,
  type Instant,
  type RequirementsBaselineId,
  type StoryId
} from '@solutions-studio/domain';
import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';

export interface StoryScopeValidationContext {
  readonly candidate?: EpicCompilationCandidate;
  readonly architecturePolicy?: ArchitecturePolicyRevision;
  readonly appliedPolicyExceptions: readonly ArchitecturePolicyException[];
  readonly architectureFoundation?: EpicArchitectureFoundationRevision;
  readonly visualIntentContract?: EpicVisualIntentContractRevision;
  readonly excludedOperatorSeedTaskIds: readonly string[];
  readonly nonExecutableDependencyIds: readonly string[];
}

export async function resolveStoryScopeValidationContext(params: {
  readonly baselineId: RequirementsBaselineId;
  readonly scope?: InitiativeScope;
  readonly epicCompilationRepo?: IEpicCompilationRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
}): Promise<StoryScopeValidationContext> {
  const { baselineId, scope, epicCompilationRepo, architecturePolicyRepo } = params;
  if (!scope || isLegacyScope(scope)) {
    return {
      appliedPolicyExceptions: [],
      excludedOperatorSeedTaskIds: [],
      nonExecutableDependencyIds: []
    };
  }

  let candidate: EpicCompilationCandidate | undefined;
  let architectureFoundation: EpicArchitectureFoundationRevision | undefined;
  let visualIntentContract: EpicVisualIntentContractRevision | undefined;
  const excludedOperatorSeedTaskIds = new Set<string>();
  const nonExecutableDependencyIds = new Set<string>();

  if (epicCompilationRepo) {
    const candidates = await epicCompilationRepo.listCandidates(
      scope.productId,
      scope.initiativeId
    );
    const matching = candidates.filter((c) => c.inputManifest.approvedBaselineId === baselineId);
    const pool = matching.length > 0 ? matching : candidates;
    candidate = [...pool].sort((a, b) => b.version - a.version)[0];

    if (candidate) {
      const [foundation, visualContract, storySet] = await Promise.all([
        epicCompilationRepo.getLatestArchitectureFoundationRevision(candidate.id, scope.productId),
        epicCompilationRepo.getLatestVisualIntentContractRevision(candidate.id, scope.productId),
        epicCompilationRepo.getLatestStorySetRevision(candidate.id, scope.productId)
      ]);
      architectureFoundation = foundation;
      visualIntentContract = visualContract;

      for (const item of foundation?.bootstrapSpecification?.checklistItems ?? []) {
        excludedOperatorSeedTaskIds.add(item.stepId);
        nonExecutableDependencyIds.add(item.stepId);
      }
      for (const id of storySet?.decompositionPlan?.excludedOperatorSeedTaskIds ?? []) {
        excludedOperatorSeedTaskIds.add(id);
        nonExecutableDependencyIds.add(id);
      }
    }
  }

  let architecturePolicy: ArchitecturePolicyRevision | undefined;
  let appliedPolicyExceptions: readonly ArchitecturePolicyException[] = [];

  if (architecturePolicyRepo) {
    const activePolicy = await architecturePolicyRepo.findActivePolicyForProduct(scope.productId);
    if (activePolicy) {
      const [revisions, exceptions] = await Promise.all([
        architecturePolicyRepo.listRevisionsForPolicy(scope.productId, activePolicy.id),
        architecturePolicyRepo.listExceptionsForPolicy(scope.productId, activePolicy.id)
      ]);
      const targetMode =
        candidate?.inputManifest.target.mode === 'registered-execution'
          ? 'brownfield'
          : 'greenfield';
      const resolved = resolveEffectiveArchitecturePolicy({
        productId: scope.productId,
        initiativeId: scope.initiativeId,
        target: {
          mode: targetMode,
          ...(candidate?.inputManifest.target.mode === 'registered-execution'
            ? { repositoryId: candidate.inputManifest.target.repositoryId }
            : {})
        },
        policy: activePolicy,
        revisions,
        exceptions,
        now: nowInstant()
      });
      if (resolved.status === 'resolved' && resolved.basePolicy) {
        architecturePolicy = revisions.find((r) => r.id === resolved.basePolicy?.policyRevisionId);
        const appliedIds = new Set(resolved.appliedExceptions.map((e) => e.exceptionId));
        appliedPolicyExceptions = exceptions.filter((e) => appliedIds.has(e.id));
      }
    }
  }

  return {
    candidate,
    architecturePolicy,
    appliedPolicyExceptions,
    architectureFoundation,
    visualIntentContract,
    excludedOperatorSeedTaskIds: [...excludedOperatorSeedTaskIds],
    nonExecutableDependencyIds: [...nonExecutableDependencyIds]
  };
}

export async function invalidateApprovedCandidatesForStoryEdit(params: {
  readonly storyId: StoryId;
  readonly scope?: InitiativeScope;
  readonly staleReason: string;
  readonly now?: Instant;
  readonly epicCompilationRepo?: IEpicCompilationRepository;
}): Promise<void> {
  const { storyId, scope, staleReason, epicCompilationRepo } = params;
  if (!epicCompilationRepo || !scope || isLegacyScope(scope)) {
    return;
  }

  const candidates = await epicCompilationRepo.listCandidates(scope.productId, scope.initiativeId);
  const timestamp = params.now ?? nowInstant();

  for (const candidate of candidates) {
    if (candidate.approvalStatus !== 'approved') {
      continue;
    }
    const storySet = await epicCompilationRepo.getLatestStorySetRevision(
      candidate.id,
      scope.productId
    );
    if (!storySet) {
      continue;
    }
    const referencesStory =
      storySet.promotedStoryIds?.includes(storyId) ||
      storySet.promotedStorySnapshots?.some((s) => s.storyId === storyId) ||
      storySet.stagedStories.some((s) => s.storyId === storyId);
    if (!referencesStory) {
      continue;
    }
    await epicCompilationRepo.invalidateCandidateApproval({
      candidateId: candidate.id,
      productId: scope.productId,
      staleReason,
      now: timestamp
    });
  }
}
