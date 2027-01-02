import type { ConfirmedDesignObservationInputDto } from '@solutions-studio/contracts';
import {
  createConfirmedDesignObservation,
  EpicBehavioralSpecValidationError,
  type now as nowInstant,
  type AuthenticatedActor,
  type BehavioralSpecBaselineResolution,
  type BehavioralSpecPinnedInputs,
  type BehavioralSpecTargetContext,
  type ConfirmedDesignObservation,
  type EpicCompilationCandidate,
  type InitiativeScope,
  type ProductId,
  type SpecDesignEvidenceRef
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../../../ports/persistence/IRequirementsRepository.js';
import type { GetAuthorityBundleUseCase } from '../../GetAuthorityBundleUseCase.js';
import type { loadBehavioralSpecLiveInputs } from '../resolveBehavioralSpecLiveState.js';

export async function validateConfirmedDesignObservations(input: {
  readonly observations?: readonly ConfirmedDesignObservationInputDto[];
  readonly actor: AuthenticatedActor;
  readonly scope: InitiativeScope;
  readonly productId: ProductId;
  readonly now: ReturnType<typeof nowInstant>;
  readonly requirementsRepo: IRequirementsRepository;
}): Promise<ConfirmedDesignObservation[]> {
  const validatedRequestObs: ConfirmedDesignObservation[] = [];
  if (!input.observations || input.observations.length === 0) {
    return validatedRequestObs;
  }

  if (input.actor.actorType !== 'human') {
    throw new EpicBehavioralSpecValidationError(
      'Only an authenticated human actor may supply confirmedDesignObservations'
    );
  }

  for (const obsDto of input.observations) {
    const rev = await input.requirementsRepo.getDesignArtifactRevision(
      obsDto.designRevisionId,
      input.scope
    );
    const prodRev = rev
      ? rev
      : await input.requirementsRepo.getDesignArtifactRevision(obsDto.designRevisionId, {
          kind: 'product',
          productId: input.productId
        });
    if (!prodRev || prodRev.designArtifactId !== obsDto.designArtifactId) {
      throw new EpicBehavioralSpecValidationError(
        `Confirmed observation references unknown design revision '${obsDto.designRevisionId}' for artifact '${obsDto.designArtifactId}'`
      );
    }
    const screen = prodRev.screens.find((s) => s.screenId === obsDto.screenId);
    if (!screen) {
      throw new EpicBehavioralSpecValidationError(
        `Confirmed observation references unknown screen '${obsDto.screenId}' in design revision '${obsDto.designRevisionId}'`
      );
    }
    if (obsDto.regionRef && !(screen.regions ?? []).some((r) => r.regionRef === obsDto.regionRef)) {
      throw new EpicBehavioralSpecValidationError(
        `Confirmed observation references unknown region '${obsDto.regionRef}' on screen '${obsDto.screenId}'`
      );
    }
    validatedRequestObs.push(
      createConfirmedDesignObservation({
        observationId: obsDto.observationId,
        designArtifactId: obsDto.designArtifactId,
        designRevisionId: obsDto.designRevisionId,
        screenId: obsDto.screenId,
        ...(obsDto.regionRef ? { regionRef: obsDto.regionRef } : {}),
        observedElement: obsDto.observedElement,
        ...(obsDto.behavioralNote ? { behavioralNote: obsDto.behavioralNote } : {}),
        confirmedBy: input.actor.id,
        confirmedAt: input.now
      })
    );
  }

  return validatedRequestObs;
}

export async function resolveBehavioralSpecBaselineResolution(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly live: Awaited<ReturnType<typeof loadBehavioralSpecLiveInputs>>;
  readonly scope: InitiativeScope;
  readonly getAuthorityBundleUseCase: GetAuthorityBundleUseCase;
}): Promise<BehavioralSpecBaselineResolution> {
  const pinnedBaselineId = input.candidate.inputManifest.approvedBaselineId;
  const pinnedBaselineDigest = input.candidate.inputManifest.approvedBaselineDigest;

  if (!pinnedBaselineId) {
    return {
      mode: 'pending-baseline',
      rationale:
        'No approved baseline is currently pinned; an immutable baseline must be frozen upon approval.'
    };
  }

  const bundle = await input.getAuthorityBundleUseCase.execute({
    baselineId: pinnedBaselineId,
    scope: input.scope
  });
  const bundleReqIds = new Set(bundle.requirements.map((r) => r.id));
  const liveReqIds = new Set(input.live.acceptedRequirements.map((r) => r.id));
  const bundlePolIds = new Set(bundle.policyConstraints.map((p) => p.id));
  const livePolIds = new Set(input.live.acceptedPolicies.map((p) => p.id));

  const sameReqs =
    bundleReqIds.size === liveReqIds.size && [...bundleReqIds].every((id) => liveReqIds.has(id));
  const samePols =
    bundlePolIds.size === livePolIds.size && [...bundlePolIds].every((id) => livePolIds.has(id));

  if (sameReqs && samePols) {
    return {
      mode: 'reused-existing',
      pinnedBaselineId,
      ...(pinnedBaselineDigest ? { pinnedBaselineDigest } : {}),
      rationale: `Canonical requirements and policies are unchanged; reusing approved baseline '${pinnedBaselineId}'.`
    };
  }

  return {
    mode: 'pending-successor',
    predecessorBaselineId: pinnedBaselineId,
    rationale: `Canonical requirements or policies have evolved beyond baseline '${pinnedBaselineId}'; successor baseline will be frozen upon approval.`
  };
}

export function buildBehavioralSpecTargetContext(candidate: EpicCompilationCandidate): {
  readonly planningMode: 'greenfield-planning-only' | 'brownfield-delta';
  readonly targetContext: BehavioralSpecTargetContext;
} {
  const target = candidate.inputManifest.target;
  const planningMode =
    target.mode === 'greenfield-planning-only' ? 'greenfield-planning-only' : 'brownfield-delta';

  if (target.mode === 'greenfield-planning-only') {
    const hasSeed =
      target.targetStatus === 'seeded-pending-revalidation' && Boolean(target.seedEvidenceRef);
    return {
      planningMode,
      targetContext: {
        mode: 'greenfield-planning-only',
        prospectiveRepositorySlug: target.prospectiveRepositorySlug,
        ...(target.repositoryId ? { repositoryId: target.repositoryId } : {}),
        hasObservedImplementation: hasSeed,
        ...(hasSeed && target.seedEvidenceRef
          ? {
              repositorySnapshotId: target.seedEvidenceRef.repositorySnapshotId,
              commitSha: target.seedEvidenceRef.commitSha,
              repositorySnapshotManifestDigest: target.seedEvidenceRef.manifestDigest,
              seedAttestedBy: target.seedEvidenceRef.attestedBy,
              seedAttestedAt: target.seedEvidenceRef.attestedAt
            }
          : {}),
        statedLimitations: hasSeed
          ? [
              `Seeded greenfield target '${target.prospectiveRepositorySlug}' has seed evidence pending full revalidation.`,
              'Architecture policy and foundation remain deferred to #181/#182; execution remains gated.'
            ]
          : [
              `No observed implementation exists for prospective repository '${target.prospectiveRepositorySlug}'.`,
              'Architecture policy and foundation remain deferred to #181/#182; execution remains gated.'
            ]
      }
    };
  }

  if (
    !target.repositorySnapshotId ||
    !target.commitSha ||
    !target.repositorySnapshotManifestDigest
  ) {
    throw new EpicBehavioralSpecValidationError(
      `Brownfield target '${target.repositorySlug}' is missing a pinned verified repository snapshot`
    );
  }

  return {
    planningMode,
    targetContext: {
      mode: 'brownfield-delta',
      repositoryId: target.repositoryId,
      repositorySlug: target.repositorySlug,
      repositorySnapshotId: target.repositorySnapshotId,
      commitSha: target.commitSha,
      repositorySnapshotManifestDigest: target.repositorySnapshotManifestDigest,
      hasObservedImplementation: true,
      observedCapabilityRefs: []
    }
  };
}

export function buildBehavioralSpecPinnedInputs(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly live: Awaited<ReturnType<typeof loadBehavioralSpecLiveInputs>>;
  readonly targetContext: BehavioralSpecTargetContext;
  readonly confirmedObservations: readonly ConfirmedDesignObservation[];
}): BehavioralSpecPinnedInputs {
  const pinnedBaselineId = input.candidate.inputManifest.approvedBaselineId;
  const pinnedBaselineDigest = input.candidate.inputManifest.approvedBaselineDigest;

  return {
    ...(pinnedBaselineId ? { baselineId: pinnedBaselineId } : {}),
    ...(pinnedBaselineDigest ? { baselineDigest: pinnedBaselineDigest } : {}),
    pinnedRequirementRevisionIds: input.live.acceptedRequirements.map((r) => r.id),
    pinnedPolicyConstraintRevisionIds: input.live.acceptedPolicies.map((p) => p.id),
    pinnedSourceRevisions: input.live.activeSourceRevisions,
    pinnedDecisionRevisions: input.live.decisionRevisions,
    ...(input.candidate.inputManifest.contextManifestId
      ? { contextManifestId: input.candidate.inputManifest.contextManifestId }
      : {}),
    ...(input.candidate.inputManifest.contextManifestHash
      ? { contextManifestDigest: input.candidate.inputManifest.contextManifestHash }
      : {}),
    ...(input.targetContext.hasObservedImplementation
      ? {
          repositorySnapshotId: input.targetContext.repositorySnapshotId,
          commitSha: input.targetContext.commitSha,
          repositorySnapshotManifestDigest: input.targetContext.repositorySnapshotManifestDigest
        }
      : {}),
    designRevisionIds: input.live.liveDesignRevisionIds,
    confirmedDesignObservations: input.confirmedObservations
  };
}

export async function loadDesignReferenceMap(input: {
  readonly liveDesignRevisionIds: readonly string[];
  readonly scope: InitiativeScope;
  readonly productId: ProductId;
  readonly requirementsRepo: IRequirementsRepository;
}): Promise<Map<string, SpecDesignEvidenceRef>> {
  const designRefMap = new Map<string, SpecDesignEvidenceRef>();
  for (const revId of input.liveDesignRevisionIds) {
    const rev =
      (await input.requirementsRepo.getDesignArtifactRevision(revId, input.scope)) ??
      (await input.requirementsRepo.getDesignArtifactRevision(revId, {
        kind: 'product',
        productId: input.productId
      }));
    if (rev) {
      designRefMap.set(rev.id, {
        designArtifactId: rev.designArtifactId,
        designRevisionId: rev.id,
        revisionNumber: rev.revision,
        manifestDigest: rev.manifestDigest,
        visualIntentStatus: rev.visualIntentStatus,
        ...(rev.screens[0]?.screenId ? { screenId: rev.screens[0].screenId } : {}),
        ...(rev.screens[0]?.assetPaths[0] ? { assetPath: rev.screens[0].assetPaths[0] } : {})
      });
    }
  }
  return designRefMap;
}
