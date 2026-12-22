import {
  createEpicCompilationCandidateId,
  createInitiativeId,
  createProductId,
  EpicCompilationCandidateNotFoundError,
  now as nowInstant,
  type AuthenticatedActor,
  type BackgroundJob,
  type BackgroundJobAttempt,
  type EpicCompilationCandidate,
  type EpicCompilationStageKey
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import {
  BackgroundJobNotFoundError,
  type IBackgroundJobRepository
} from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { GetEngineeringHandoffBundleUseCase } from '../GetEngineeringHandoffBundleUseCase.js';
import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';

export interface EpicCompilationCandidateDetail {
  readonly candidate: EpicCompilationCandidate;
  readonly job: BackgroundJob;
  readonly attempts: readonly BackgroundJobAttempt[];
  readonly invalidatedStages: readonly EpicCompilationStageKey[];
}

export class GetEpicCompilationCandidateUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly jobRepo: IBackgroundJobRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly getEngineeringHandoffBundleUseCase: GetEngineeringHandoffBundleUseCase,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async listCandidates(input: {
    readonly productId: string;
    readonly initiativeId: string;
    readonly actor: AuthenticatedActor;
  }): Promise<readonly EpicCompilationCandidate[]> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    this.authz.authorize(input.actor, 'product:manage');
    return this.epicCompilationRepo.listCandidates(productId, initiativeId);
  }

  async getCandidateDetail(input: {
    readonly productId: string;
    readonly initiativeId: string;
    readonly candidateId: string;
    readonly actor: AuthenticatedActor;
  }): Promise<EpicCompilationCandidateDetail> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    const job = await this.jobRepo.getJob(candidate.jobId, productId);
    if (!job) {
      throw new BackgroundJobNotFoundError(candidate.jobId);
    }

    const attempts = await this.jobRepo.listJobAttempts(job.id, productId);
    const liveReadiness = await evaluateLiveCandidateReadiness({
      candidate,
      requirementsRepo: this.requirementsRepo,
      getEngineeringHandoffBundleUseCase: this.getEngineeringHandoffBundleUseCase,
      now: nowInstant()
    });

    const invalidatedStages = candidate.stages
      .filter((s) => s.status === 'invalidated')
      .map((s) => s.stageKey);

    return {
      candidate: Object.freeze({
        ...candidate,
        readiness: liveReadiness
      }),
      job,
      attempts,
      invalidatedStages
    };
  }
}
