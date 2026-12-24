import {
  createEpicBehavioralSpecRevisionId,
  createEpicCompilationCandidateId,
  createInitiativeId,
  createProductId,
  EpicBehavioralSpecNotFoundError,
  EpicCompilationCandidateNotFoundError,
  type AuthenticatedActor,
  type EpicBehavioralSpecReadinessReport,
  type EpicBehavioralSpecRevision,
  type EpicBehavioralSpecStalenessReport
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import {
  evaluateBehavioralSpecLiveReports,
  loadBehavioralSpecLiveInputs
} from './resolveBehavioralSpecLiveState.js';

export interface GetEpicBehavioralSpecOutput {
  readonly latestRevision?: EpicBehavioralSpecRevision;
  readonly revisions: readonly EpicBehavioralSpecRevision[];
  readonly readiness?: EpicBehavioralSpecReadinessReport;
  readonly staleness?: EpicBehavioralSpecStalenessReport;
}

export class GetEpicBehavioralSpecUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly jobRepo: IBackgroundJobRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async getForCandidate(input: {
    readonly productId: string;
    readonly initiativeId: string;
    readonly candidateId: string;
    readonly actor: AuthenticatedActor;
  }): Promise<GetEpicBehavioralSpecOutput> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    const revisions = await this.epicCompilationRepo.listBehavioralSpecRevisions(
      candidateId,
      productId
    );
    const latestRevision = revisions[0];
    if (!latestRevision) {
      return { revisions: [] };
    }

    const live = await loadBehavioralSpecLiveInputs({
      candidate,
      requirementsRepo: this.requirementsRepo,
      jobRepo: this.jobRepo,
      epicCompilationRepo: this.epicCompilationRepo
    });
    const reports = evaluateBehavioralSpecLiveReports({
      spec: latestRevision,
      live
    });

    const displayedLatest =
      reports.staleness.isStale && latestRevision.status !== 'SUPERSEDED'
        ? Object.freeze({ ...latestRevision, status: 'STALE' as const })
        : latestRevision;

    return {
      latestRevision: displayedLatest,
      revisions,
      readiness: reports.readiness,
      staleness: reports.staleness
    };
  }

  async getRevision(input: {
    readonly productId: string;
    readonly initiativeId: string;
    readonly candidateId: string;
    readonly revisionId: string;
    readonly actor: AuthenticatedActor;
  }): Promise<{
    readonly revision: EpicBehavioralSpecRevision;
    readonly readiness: EpicBehavioralSpecReadinessReport;
    readonly staleness: EpicBehavioralSpecStalenessReport;
  }> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    const revisionId = createEpicBehavioralSpecRevisionId(input.revisionId);
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    const revision = await this.epicCompilationRepo.getBehavioralSpecRevision(
      revisionId,
      productId
    );
    if (
      !revision ||
      revision.candidateId !== candidateId ||
      revision.initiativeId !== initiativeId
    ) {
      throw new EpicBehavioralSpecNotFoundError(revisionId, productId);
    }

    const live = await loadBehavioralSpecLiveInputs({
      candidate,
      requirementsRepo: this.requirementsRepo,
      jobRepo: this.jobRepo,
      epicCompilationRepo: this.epicCompilationRepo
    });
    const reports = evaluateBehavioralSpecLiveReports({
      spec: revision,
      live
    });

    return {
      revision:
        reports.staleness.isStale && revision.status !== 'SUPERSEDED'
          ? Object.freeze({ ...revision, status: 'STALE' as const })
          : revision,
      readiness: reports.readiness,
      staleness: reports.staleness
    };
  }
}
