import {
  computeSelectiveStageInvalidation,
  createConfirmedDesignObservation,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createGreenfieldSeedEvidenceRef,
  createVerifiedGreenfieldSeedEvidenceRef,
  createInitiativeId,
  createJobInputManifest,
  createProductId,
  createRegisteredRepositoryId,
  createRequirementsBaselineId,
  EpicCompilationCandidateNotFoundError,
  EpicCompilationInvalidStateError,
  EpicDesignBriefValidationError,
  evaluateEpicCompilationReadiness,
  InvalidEpicCompilationTargetError,
  InvalidGreenfieldSeedEvidenceError,
  now as nowInstant,
  validateGreenfieldSeedEvidence,
  type ArchitecturePolicyRef,
  type AuthenticatedActor,
  type BackgroundJob,
  type EpicCompilationCandidate,
  type EpicCompilationStageKey,
  type EpicDesignBranchMode
} from '@solutions-studio/domain';
import type { BackgroundJobWorker } from '../../jobs/BackgroundJobWorker.js';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { UnknownRepositoryError } from '../product/RepositoryErrors.js';
import {
  evaluateLiveCandidateReadiness,
  resolveArchitecturePolicyRefForCompilation,
  resolveBaselineAndPinnedRefs,
  resolveDesignBranchConfig,
  resolveExecutionTarget
} from './resolveEpicCompilationInputs.js';
import type { ConfirmedDesignObservationInput } from './UpsertCandidateDesignObservationsUseCase.js';

export interface RefreshAndResumeEpicCompilationInput {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly actor: AuthenticatedActor;
  readonly rationale: string;
  readonly repositoryId?: string;
  readonly seedVerificationSummary?: string;
  readonly transitionGreenfieldToRegistered?: boolean;
  readonly pauseForBootstrapEvidence?: boolean;
  readonly approvedBaselineId?: string;
  readonly designBranchMode?: EpicDesignBranchMode;
  readonly requireDesignArtifacts?: boolean;
  readonly designApplicabilityRationale?: string;
  readonly productDesignSystemRevisionId?: string;
  readonly initiativeDesignPackageRevisionId?: string;
  readonly designBriefRef?: string;
  readonly designBriefRevisionId?: string;
  readonly confirmedDesignObservations?: readonly ConfirmedDesignObservationInput[];
  readonly architecturePolicyRef?: ArchitecturePolicyRef;
  readonly decisionRef?: string;
}

export interface RefreshAndResumeEpicCompilationResult {
  readonly candidate: EpicCompilationCandidate;
  readonly job: BackgroundJob;
  readonly invalidatedStages: readonly EpicCompilationStageKey[];
}

export class RefreshAndResumeEpicCompilationUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly worker?: BackgroundJobWorker,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
    private readonly jobRepo?: IBackgroundJobRepository
  ) {}

  async execute(
    input: RefreshAndResumeEpicCompilationInput
  ): Promise<RefreshAndResumeEpicCompilationResult> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    if (
      candidate.lifecycleStatus === 'cancelled' ||
      candidate.lifecycleStatus === 'superseded' ||
      candidate.lifecycleStatus === 'running'
    ) {
      throw new EpicCompilationInvalidStateError(
        `Cannot refresh and resume candidate '${candidateId}' in lifecycleStatus '${candidate.lifecycleStatus}'`
      );
    }

    const now = nowInstant();
    const prevManifest = candidate.inputManifest;

    const buildGreenfieldSeededRegisteredTarget = (params: {
      readonly repo: NonNullable<
        Awaited<ReturnType<IRequirementsRepository['getRegisteredRepository']>>
      >;
      readonly latestSnapshot: Awaited<
        ReturnType<IRequirementsRepository['getLatestRepositoryContextSnapshot']>
      >;
      readonly latestSeedEvidence: Awaited<
        ReturnType<IEpicCompilationRepository['getLatestGreenfieldSeedEvidence']>
      >;
      readonly seedValidation: { readonly valid: boolean; readonly errors: readonly string[] };
      readonly errorPrefix: string;
    }) => {
      const { repo, latestSnapshot, latestSeedEvidence, seedValidation, errorPrefix } = params;
      if (
        !latestSnapshot ||
        repo.status !== 'ACTIVE' ||
        repo.refreshStatus !== 'VERIFIED' ||
        !latestSeedEvidence ||
        !seedValidation.valid
      ) {
        throw new InvalidGreenfieldSeedEvidenceError(
          `${errorPrefix}: ${seedValidation.errors.join('; ')}`
        );
      }
      return createEpicCompilationTarget({
        mode: 'registered-execution',
        targetStatus: 'pinned-verified',
        architectureOrigin: 'greenfield-seeded',
        repositoryId: repo.id,
        repositorySlug: repo.repositorySlug,
        ...(repo.defaultBranch ? { branch: repo.defaultBranch } : {}),
        commitSha: latestSnapshot.commitSha,
        repositorySnapshotId: latestSnapshot.id,
        repositorySnapshotManifestDigest: latestSnapshot.manifestDigest,
        verifiedSeedEvidenceRef: createVerifiedGreenfieldSeedEvidenceRef({
          seedEvidenceId: latestSeedEvidence.id,
          seedEvidenceDigest: latestSeedEvidence.seedEvidenceDigest,
          repositoryId: repo.id,
          repositorySnapshotId: latestSnapshot.id,
          commitSha: latestSnapshot.commitSha,
          manifestDigest: latestSnapshot.manifestDigest,
          attestedBy: latestSeedEvidence.operatorAttestation.attestedBy,
          attestedAt: latestSeedEvidence.operatorAttestation.attestedAt,
          verificationSummary:
            input.seedVerificationSummary ??
            `Seeded greenfield repository '${repo.repositorySlug}' at commit ${latestSnapshot.commitSha}${
              latestSeedEvidence.operatorAttestation.branchProtectionAttestationMode ===
              'private-repo-free-tier-unavailable'
                ? ' (branch protection attested as private-repo-free-tier-unavailable)'
                : ''
            }`
        })
      });
    };

    // 1. Resolve target (including greenfield -> seeded/registered transition and seeded-greenfield refresh)
    let nextTarget = prevManifest.target;
    if (prevManifest.target.mode === 'greenfield-planning-only') {
      if (input.transitionGreenfieldToRegistered || input.repositoryId) {
        const repoId = input.repositoryId
          ? createRegisteredRepositoryId(input.repositoryId)
          : prevManifest.target.repositoryId;
        if (!repoId) {
          throw new InvalidEpicCompilationTargetError(
            'repositoryId is required to transition greenfield target with seed evidence'
          );
        }
        const repo = await this.requirementsRepo.getRegisteredRepository(repoId, productId);
        if (!repo) {
          throw new UnknownRepositoryError(repoId);
        }
        const latestSnapshot = await this.requirementsRepo.getLatestRepositoryContextSnapshot(
          productId,
          repo.id
        );
        const latestSeedEvidence = await this.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
          candidateId: candidate.id,
          productId,
          repositoryId: repo.id
        });

        const seedValidation =
          latestSeedEvidence && latestSnapshot && repo.refreshStatus === 'VERIFIED'
            ? validateGreenfieldSeedEvidence(latestSeedEvidence, {
                repositoryId: repo.id,
                repositorySnapshotId: latestSnapshot.id,
                commitSha: latestSnapshot.commitSha,
                manifestDigest: latestSnapshot.manifestDigest
              })
            : {
                valid: false,
                errors: ['Missing verified snapshot or persisted GreenfieldSeedEvidence']
              };

        if (input.transitionGreenfieldToRegistered) {
          nextTarget = buildGreenfieldSeededRegisteredTarget({
            repo,
            latestSnapshot,
            latestSeedEvidence,
            seedValidation,
            errorPrefix: `Cannot transition greenfield candidate '${candidateId}' to registered execution`
          });
        } else if (
          latestSnapshot &&
          repo.refreshStatus === 'VERIFIED' &&
          latestSeedEvidence &&
          seedValidation.valid
        ) {
          nextTarget = createEpicCompilationTarget({
            mode: 'greenfield-planning-only',
            targetStatus: 'seeded-pending-revalidation',
            prospectiveRepositorySlug: prevManifest.target.prospectiveRepositorySlug,
            repositoryId: repo.id,
            seedEvidenceRef: createGreenfieldSeedEvidenceRef({
              seedEvidenceId: latestSeedEvidence.id,
              seedEvidenceDigest: latestSeedEvidence.seedEvidenceDigest,
              repositoryId: repo.id,
              repositorySnapshotId: latestSnapshot.id,
              commitSha: latestSnapshot.commitSha,
              manifestDigest: latestSnapshot.manifestDigest,
              attestedBy: latestSeedEvidence.operatorAttestation.attestedBy,
              attestedAt: latestSeedEvidence.operatorAttestation.attestedAt,
              verificationSummary:
                input.seedVerificationSummary ??
                `Seeded repository '${repo.repositorySlug}' at commit ${latestSnapshot.commitSha}${
                  latestSeedEvidence.operatorAttestation.branchProtectionAttestationMode ===
                  'private-repo-free-tier-unavailable'
                    ? ' (branch protection attested as private-repo-free-tier-unavailable)'
                    : ''
                }`
            })
          });
        } else {
          nextTarget = createEpicCompilationTarget({
            mode: 'greenfield-planning-only',
            targetStatus: 'registered-unseeded',
            prospectiveRepositorySlug: prevManifest.target.prospectiveRepositorySlug,
            repositoryId: repo.id
          });
        }
      }
    } else if (prevManifest.target.architectureOrigin === 'greenfield-seeded') {
      const repoId = input.repositoryId
        ? createRegisteredRepositoryId(input.repositoryId)
        : prevManifest.target.repositoryId;
      const repo = await this.requirementsRepo.getRegisteredRepository(repoId, productId);
      if (!repo) {
        throw new UnknownRepositoryError(repoId);
      }
      const latestSnapshot = await this.requirementsRepo.getLatestRepositoryContextSnapshot(
        productId,
        repo.id
      );
      const latestSeedEvidence = await this.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
        candidateId: candidate.id,
        productId,
        repositoryId: repo.id
      });
      const seedValidation =
        latestSeedEvidence && latestSnapshot && repo.refreshStatus === 'VERIFIED'
          ? validateGreenfieldSeedEvidence(latestSeedEvidence, {
              repositoryId: repo.id,
              repositorySnapshotId: latestSnapshot.id,
              commitSha: latestSnapshot.commitSha,
              manifestDigest: latestSnapshot.manifestDigest
            })
          : {
              valid: false,
              errors: ['Missing verified snapshot or persisted GreenfieldSeedEvidence']
            };

      nextTarget = buildGreenfieldSeededRegisteredTarget({
        repo,
        latestSnapshot,
        latestSeedEvidence,
        seedValidation,
        errorPrefix: `Cannot refresh seeded greenfield candidate '${candidateId}'`
      });
    } else {
      const repoId = input.repositoryId
        ? createRegisteredRepositoryId(input.repositoryId)
        : prevManifest.target.repositoryId;
      nextTarget = await resolveExecutionTarget({
        requirementsRepo: this.requirementsRepo,
        productId,
        targetMode: 'registered-execution',
        repositoryId: repoId
      });
    }

    // 2. Resolve baseline & pinned refs (only recompute if baseline changed or requested)
    const baselineId = input.approvedBaselineId
      ? createRequirementsBaselineId(input.approvedBaselineId)
      : prevManifest.approvedBaselineId;
    const baselineData = await resolveBaselineAndPinnedRefs({
      requirementsRepo: this.requirementsRepo,
      productId,
      initiativeId,
      ...(baselineId ? { approvedBaselineId: baselineId } : {})
    });

    // 3. Resolve design branch
    if (input.confirmedDesignObservations && input.confirmedDesignObservations.length > 0) {
      if (input.actor.actorType !== 'human') {
        throw new EpicDesignBriefValidationError(
          'Only an authenticated human actor may supply confirmedDesignObservations'
        );
      }
      const domainObs = input.confirmedDesignObservations.map((o) =>
        createConfirmedDesignObservation({
          observationId: o.observationId,
          designArtifactId: o.designArtifactId,
          designRevisionId: o.designRevisionId,
          screenId: o.screenId,
          ...(o.regionRef ? { regionRef: o.regionRef } : {}),
          observedElement: o.observedElement,
          ...(o.behavioralNote ? { behavioralNote: o.behavioralNote } : {}),
          confirmedBy: input.actor.id,
          confirmedAt: now
        })
      );
      await this.epicCompilationRepo.upsertCandidateConfirmedDesignObservations({
        candidateId: candidate.id,
        productId: candidate.productId,
        observations: domainObs
      });
    }

    const nextDesignMode = input.designBranchMode ?? prevManifest.designBranch.mode;
    const nextDesignBranch = await resolveDesignBranchConfig({
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      candidateId: candidate.id,
      productId,
      initiativeId,
      mode: nextDesignMode,
      ...(input.requireDesignArtifacts !== undefined
        ? { requireDesignArtifacts: input.requireDesignArtifacts }
        : { requireDesignArtifacts: prevManifest.designBranch.required }),
      ...(input.designApplicabilityRationale !== undefined
        ? { applicabilityRationale: input.designApplicabilityRationale }
        : prevManifest.designBranch.applicabilityRationale
          ? { applicabilityRationale: prevManifest.designBranch.applicabilityRationale }
          : {}),
      ...(input.productDesignSystemRevisionId !== undefined
        ? { productDesignSystemRevisionId: input.productDesignSystemRevisionId }
        : prevManifest.designBranch.productDesignSystemRevisionId
          ? {
              productDesignSystemRevisionId: prevManifest.designBranch.productDesignSystemRevisionId
            }
          : {}),
      ...(input.initiativeDesignPackageRevisionId !== undefined
        ? { initiativeDesignPackageRevisionId: input.initiativeDesignPackageRevisionId }
        : prevManifest.designBranch.initiativeDesignPackageRevisionId
          ? {
              initiativeDesignPackageRevisionId:
                prevManifest.designBranch.initiativeDesignPackageRevisionId
            }
          : {}),
      ...(input.designBriefRef !== undefined
        ? { designBriefRef: input.designBriefRef }
        : prevManifest.designBranch.designBriefRef
          ? { designBriefRef: prevManifest.designBranch.designBriefRef }
          : {}),
      ...(input.designBriefRevisionId !== undefined
        ? { designBriefRevisionId: input.designBriefRevisionId }
        : prevManifest.designBranch.designBriefRevisionId
          ? { designBriefRevisionId: prevManifest.designBranch.designBriefRevisionId }
          : {}),
      now
    });

    const nextPauseForBootstrap =
      input.pauseForBootstrapEvidence !== undefined
        ? input.pauseForBootstrapEvidence
        : nextTarget.mode === 'greenfield-planning-only'
          ? prevManifest.pauseForBootstrapEvidence
          : false;

    const resolvedPolicyRef = await resolveArchitecturePolicyRefForCompilation({
      architecturePolicyRepo: this.architecturePolicyRepo,
      productId,
      initiativeId,
      target: nextTarget,
      explicitRef: input.architecturePolicyRef,
      now
    });

    const nextManifest = createEpicCompilationInputManifest({
      productId,
      initiativeId,
      originKind: prevManifest.originKind,
      ...(prevManifest.selectionId ? { selectionId: prevManifest.selectionId } : {}),
      ...(prevManifest.roadmapId ? { roadmapId: prevManifest.roadmapId } : {}),
      ...(prevManifest.roadmapRevisionId
        ? { roadmapRevisionId: prevManifest.roadmapRevisionId }
        : {}),
      ...(prevManifest.roadmapEpicId ? { roadmapEpicId: prevManifest.roadmapEpicId } : {}),
      ...(prevManifest.sessionId ? { sessionId: prevManifest.sessionId } : {}),
      target: nextTarget,
      ...(baselineData.approvedBaselineId
        ? { approvedBaselineId: baselineData.approvedBaselineId }
        : {}),
      ...(baselineData.approvedBaselineDigest
        ? { approvedBaselineDigest: baselineData.approvedBaselineDigest }
        : {}),
      ...(prevManifest.contextManifestId
        ? { contextManifestId: prevManifest.contextManifestId }
        : {}),
      ...(prevManifest.contextManifestHash
        ? { contextManifestHash: prevManifest.contextManifestHash }
        : {}),
      pinnedSourceRevisions: baselineData.pinnedSourceRevisions,
      pinnedDecisionRevisions: baselineData.pinnedDecisionRevisions,
      designBranch: nextDesignBranch,
      ...((resolvedPolicyRef ?? prevManifest.architecturePolicyRef)
        ? {
            architecturePolicyRef: resolvedPolicyRef ?? prevManifest.architecturePolicyRef
          }
        : {}),
      ...(nextPauseForBootstrap !== undefined
        ? { pauseForBootstrapEvidence: nextPauseForBootstrap }
        : {})
    });

    const invalidation = computeSelectiveStageInvalidation(
      prevManifest.stageInputDigests,
      nextManifest.stageInputDigests
    );

    // Ensure waiting stages that didn't have a digest change (e.g., retry after waiting) are also re-run
    const waitingStages = candidate.stages
      .filter(
        (s) =>
          s.status === 'waiting-for-decision' ||
          s.status === 'waiting-for-design' ||
          s.status === 'waiting-for-bootstrap-evidence' ||
          s.status === 'failed'
      )
      .map((s) => s.stageKey);

    const invalidatedSet = new Set<EpicCompilationStageKey>([
      ...invalidation.invalidatedStages,
      ...waitingStages
    ]);
    const invalidatedStages = candidate.stages
      .filter((s) => invalidatedSet.has(s.stageKey))
      .map((s) => s.stageKey);

    const nextReadiness =
      invalidatedStages.length === 0
        ? await evaluateLiveCandidateReadiness({
            candidate: Object.freeze({
              ...candidate,
              inputManifest: nextManifest
            }),
            requirementsRepo: this.requirementsRepo,
            epicCompilationRepo: this.epicCompilationRepo,
            ...(this.jobRepo ? { jobRepo: this.jobRepo } : {}),
            ...(this.architecturePolicyRepo
              ? { architecturePolicyRepo: this.architecturePolicyRepo }
              : {}),
            now
          })
        : evaluateEpicCompilationReadiness({
            inputManifest: nextManifest,
            evaluatedAt: now
          });

    const updatedJobManifest = createJobInputManifest({
      operationType: 'epic-compilation',
      scope: { kind: 'initiative', productId, initiativeId },
      ...(nextManifest.sessionId ? { sessionId: nextManifest.sessionId } : {}),
      inputDigest: nextManifest.inputDigest,
      parametersSummary: `Epic compilation v${candidate.candidateVersion} (${nextTarget.mode}, design=${nextDesignBranch.mode})`,
      epicCompilationConfig: {
        candidateId: candidate.id,
        targetMode: nextTarget.mode,
        designBranchMode: nextDesignBranch.mode,
        ...(nextManifest.approvedBaselineId
          ? { approvedBaselineId: nextManifest.approvedBaselineId }
          : {}),
        stageInputDigests: nextManifest.stageInputDigests
      }
    });

    const result = await this.epicCompilationRepo.applyRefreshAndSelectiveInvalidationAtomic({
      candidateId: candidate.id,
      productId,
      actorId: input.actor.id,
      nextManifest,
      invalidatedStages,
      invalidationReasons: invalidation.invalidationReasons,
      nextReadiness,
      updatedJobManifest,
      rationale: input.rationale,
      ...(input.decisionRef ? { decisionRef: input.decisionRef } : {}),
      now
    });

    this.worker?.nudge();

    return {
      candidate: result.candidate,
      job: result.job,
      invalidatedStages
    };
  }
}
