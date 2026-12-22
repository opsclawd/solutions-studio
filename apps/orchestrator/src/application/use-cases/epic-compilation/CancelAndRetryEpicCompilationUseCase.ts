import {
  createEpicCompilationCandidateId,
  createInitiativeId,
  createProductId,
  EpicCompilationCandidateNotFoundError,
  EpicCompilationInvalidStateError,
  now as nowInstant,
  type AuthenticatedActor,
  type BackgroundJob,
  type EpicCompilationCandidate
} from '@solutions-studio/domain';
import type { BackgroundJobWorker } from '../../jobs/BackgroundJobWorker.js';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';

export class CancelEpicCompilationUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly jobRepo: IBackgroundJobRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly worker?: BackgroundJobWorker
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly initiativeId: string;
    readonly candidateId: string;
    readonly actor: AuthenticatedActor;
    readonly reason?: string;
  }): Promise<{ readonly candidate: EpicCompilationCandidate; readonly job: BackgroundJob }> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    const now = nowInstant();
    const job = await this.jobRepo.requestJobCancellation({
      jobId: candidate.jobId,
      productId,
      actorId: input.actor.id,
      now,
      ...(input.reason ? { reason: input.reason } : {})
    });

    this.worker?.requestCancel(candidate.jobId, input.reason);

    const updatedCandidate = await this.epicCompilationRepo.syncCandidateLifecycleStatus({
      candidateId: candidate.id,
      productId,
      lifecycleStatus: job.status === 'cancelled' ? 'cancelled' : candidate.lifecycleStatus,
      now
    });

    return { candidate: updatedCandidate, job };
  }
}

export class RetryEpicCompilationUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly jobRepo: IBackgroundJobRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly worker?: BackgroundJobWorker
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly initiativeId: string;
    readonly candidateId: string;
    readonly actor: AuthenticatedActor;
    readonly rationale: string;
    readonly decisionRef?: string;
  }): Promise<{ readonly candidate: EpicCompilationCandidate; readonly job: BackgroundJob }> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    if (candidate.lifecycleStatus === 'cancelled' || candidate.lifecycleStatus === 'superseded') {
      throw new EpicCompilationInvalidStateError(
        `Cannot retry candidate '${candidateId}' in lifecycleStatus '${candidate.lifecycleStatus}'`
      );
    }

    const now = nowInstant();
    const waitingOrFailedStages = candidate.stages
      .filter(
        (s) =>
          s.status === 'failed' ||
          s.status === 'waiting-for-decision' ||
          s.status === 'waiting-for-design' ||
          s.status === 'waiting-for-bootstrap-evidence'
      )
      .map((s) => s.stageKey);

    const job = await this.jobRepo.resumeJob({
      jobId: candidate.jobId,
      productId,
      actorId: input.actor.id,
      now,
      rationale: input.rationale,
      ...(input.decisionRef ? { decisionRef: input.decisionRef } : {}),
      ...(waitingOrFailedStages.length > 0 ? { invalidateStageKeys: waitingOrFailedStages } : {})
    });

    const updatedCandidate = await this.epicCompilationRepo.syncCandidateLifecycleStatus({
      candidateId: candidate.id,
      productId,
      lifecycleStatus: 'queued',
      now
    });

    this.worker?.nudge();

    return { candidate: updatedCandidate, job };
  }
}
