import {
  createEpicCompilationCandidateId,
  createInitiativeId,
  createProductId,
  EpicCompilationCandidateNotFoundError,
  now as nowInstant,
  type AuthenticatedActor,
  type BackgroundJob,
  type BackgroundJobAttempt,
  type EpicBehavioralSpecReadinessReport,
  type EpicBehavioralSpecRevision,
  type EpicBehavioralSpecStalenessReport,
  type EpicCompilationCandidate,
  type EpicCompilationStageKey
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import {
  BackgroundJobNotFoundError,
  type IBackgroundJobRepository
} from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { GetEngineeringHandoffBundleUseCase } from '../GetEngineeringHandoffBundleUseCase.js';
import {
  evaluateBehavioralSpecLiveReports,
  loadBehavioralSpecLiveInputs
} from './resolveBehavioralSpecLiveState.js';
import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';

export interface EpicCompilationCandidateDetail {
  readonly candidate: EpicCompilationCandidate;
  readonly job: BackgroundJob;
  readonly attempts: readonly BackgroundJobAttempt[];
  readonly invalidatedStages: readonly EpicCompilationStageKey[];
  readonly latestBehavioralSpec?: EpicBehavioralSpecRevision;
  readonly behavioralSpecReadiness?: EpicBehavioralSpecReadinessReport;
  readonly behavioralSpecStaleness?: EpicBehavioralSpecStalenessReport;
}

export class GetEpicCompilationCandidateUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly jobRepo: IBackgroundJobRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly getEngineeringHandoffBundleUseCase: GetEngineeringHandoffBundleUseCase,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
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
      epicCompilationRepo: this.epicCompilationRepo,
      jobRepo: this.jobRepo,
      architecturePolicyRepo: this.architecturePolicyRepo,
      getEngineeringHandoffBundleUseCase: this.getEngineeringHandoffBundleUseCase,
      now: nowInstant()
    });

    const latestSpec = await this.epicCompilationRepo.getLatestBehavioralSpecRevision(
      candidate.id,
      productId
    );
    let behavioralSpecReadiness: EpicBehavioralSpecReadinessReport | undefined;
    let behavioralSpecStaleness: EpicBehavioralSpecStalenessReport | undefined;
    let displayedLatestSpec: EpicBehavioralSpecRevision | undefined = latestSpec;
    if (latestSpec) {
      const liveSpecInputs = await loadBehavioralSpecLiveInputs({
        candidate,
        requirementsRepo: this.requirementsRepo,
        jobRepo: this.jobRepo,
        epicCompilationRepo: this.epicCompilationRepo
      });
      const reports = evaluateBehavioralSpecLiveReports({
        spec: latestSpec,
        live: liveSpecInputs
      });
      behavioralSpecReadiness = reports.readiness;
      behavioralSpecStaleness = reports.staleness;
      if (reports.staleness.isStale && latestSpec.status !== 'SUPERSEDED') {
        displayedLatestSpec = Object.freeze({ ...latestSpec, status: 'STALE' as const });
      }
    }

    const invalidatedStages = candidate.stages
      .filter((s) => s.status === 'invalidated')
      .map((s) => s.stageKey);

    const policyStaleBlockers = liveReadiness.blockers.filter(
      (b) =>
        b.code === 'STALE_ARCHITECTURE_POLICY' ||
        b.code === 'INVALID_OR_STALE_POLICY_EXCEPTION' ||
        b.code === 'INAPPLICABLE_ARCHITECTURE_POLICY'
    );
    const projectedApprovalStatus =
      candidate.approvalStatus === 'approved' && policyStaleBlockers.length > 0
        ? ('stale' as const)
        : candidate.approvalStatus;
    const projectedStaleReason =
      projectedApprovalStatus === 'stale'
        ? (candidate.approvalStaleReason ?? policyStaleBlockers.map((b) => b.message).join('; '))
        : candidate.approvalStaleReason;

    return {
      candidate: Object.freeze({
        ...candidate,
        approvalStatus: projectedApprovalStatus,
        ...(projectedStaleReason ? { approvalStaleReason: projectedStaleReason } : {}),
        readiness: liveReadiness
      }),
      job,
      attempts,
      invalidatedStages,
      ...(displayedLatestSpec ? { latestBehavioralSpec: displayedLatestSpec } : {}),
      ...(behavioralSpecReadiness ? { behavioralSpecReadiness } : {}),
      ...(behavioralSpecStaleness ? { behavioralSpecStaleness } : {})
    };
  }
}
