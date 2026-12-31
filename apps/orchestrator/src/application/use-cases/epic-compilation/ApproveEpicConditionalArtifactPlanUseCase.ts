import {
  approveEpicConditionalArtifactPlanRevision,
  EpicCompilationCandidateNotFoundError,
  EpicConditionalArtifactPlanNotFoundError,
  now as nowInstant,
  resolveCompiledLifecycleStatus,
  type AuthenticatedActor,
  type EpicCompilationCandidate,
  type EpicCompilationCandidateId,
  type EpicConditionalArtifactPlanRevision,
  type EpicConditionalArtifactPlanRevisionId,
  type InitiativeId,
  type ProductId
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import {
  hydrateConditionalArtifactContents,
  type HydratedConditionalArtifactContent
} from './CompileEpicConditionalArtifactsUseCase.js';
import { resolveConditionalArtifactPlanLiveState } from './resolveConditionalArtifactPlanLiveState.js';
import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';

export interface ApproveEpicConditionalArtifactPlanOutput {
  readonly planRevision: EpicConditionalArtifactPlanRevision;
  readonly liveReport: {
    readonly exists: boolean;
    readonly isApproved: boolean;
    readonly isStale: boolean;
    readonly staleReasons: readonly string[];
    readonly validationFailureCount: number;
    readonly conflictCount: number;
    readonly unresolvedDiscoveryCount: number;
    readonly externalDesignInvalidCount: number;
    readonly readinessBlockerMessages: readonly string[];
  };
  readonly hydratedArtifacts: readonly HydratedConditionalArtifactContent[];
  readonly candidate?: EpicCompilationCandidate;
}

export class ApproveEpicConditionalArtifactPlanUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
    private readonly jobRepo?: IBackgroundJobRepository
  ) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly revisionId: EpicConditionalArtifactPlanRevisionId;
    readonly actor: AuthenticatedActor;
  }): Promise<ApproveEpicConditionalArtifactPlanOutput> {
    this.authz.authorize(input.actor, 'product:manage');

    const revision = await this.epicCompilationRepo.getConditionalArtifactPlanRevision(
      input.revisionId,
      input.productId
    );
    if (
      !revision ||
      revision.candidateId !== input.candidateId ||
      revision.initiativeId !== input.initiativeId
    ) {
      throw new EpicConditionalArtifactPlanNotFoundError(input.revisionId, input.productId);
    }

    const candidate = await this.epicCompilationRepo.getCandidate(
      revision.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(revision.candidateId, input.productId);
    }

    const liveState = await resolveConditionalArtifactPlanLiveState({
      candidate,
      plan: revision,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo
    });

    const approved = approveEpicConditionalArtifactPlanRevision({
      plan: revision,
      actor: input.actor,
      approvedAt: nowInstant(),
      readinessBlockers: liveState.readiness.blockers,
      isStale: liveState.staleness.isStale,
      staleReasons: liveState.staleness.reasons
    });

    const saved = await this.epicCompilationRepo.approveConditionalArtifactPlanRevision({
      revisionId: approved.id,
      productId: input.productId,
      updatedRevision: approved
    });

    const postState = await resolveConditionalArtifactPlanLiveState({
      candidate,
      plan: saved,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo
    });

    const hydratedArtifacts = await hydrateConditionalArtifactContents(
      saved,
      this.requirementsRepo
    );

    const syncNow = nowInstant();
    const liveReadiness = await evaluateLiveCandidateReadiness({
      candidate,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      ...(this.jobRepo ? { jobRepo: this.jobRepo } : {}),
      ...(this.architecturePolicyRepo
        ? { architecturePolicyRepo: this.architecturePolicyRepo }
        : {}),
      now: syncNow
    });

    const updatedCandidate = await this.epicCompilationRepo.syncCandidateLifecycleStatus({
      candidateId: candidate.id,
      productId: input.productId,
      lifecycleStatus: resolveCompiledLifecycleStatus(candidate.lifecycleStatus, liveReadiness),
      readiness: liveReadiness,
      now: syncNow
    });

    return {
      planRevision: saved,
      liveReport: {
        exists: true,
        isApproved: saved.status === 'APPROVED',
        isStale: postState.staleness.isStale,
        staleReasons: postState.staleness.reasons,
        validationFailureCount: postState.readiness.validationFailureCount,
        conflictCount: postState.readiness.conflictCount,
        unresolvedDiscoveryCount: postState.readiness.unresolvedDiscoveryCount,
        externalDesignInvalidCount: postState.readiness.externalDesignInvalidCount,
        readinessBlockerMessages: postState.readiness.blockers
      },
      hydratedArtifacts,
      candidate: updatedCandidate
    };
  }
}
