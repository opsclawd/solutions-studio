import {
  createEpicCompilationCandidateId,
  createInitiativeId,
  createProductId,
  EpicCompilationCandidateNotFoundError,
  now as nowInstant,
  type ArchitectureFoundationReadinessReport,
  type ArchitectureFoundationStalenessReport,
  type AuthenticatedActor,
  type EpicArchitectureFoundationRevision,
  type GreenfieldSeedEvidence
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import {
  evaluateArchitectureFoundationLiveReports,
  loadArchitectureFoundationLiveInputs
} from './resolveArchitectureFoundationLiveState.js';

export interface GetEpicArchitectureFoundationResult {
  readonly latestRevision?: EpicArchitectureFoundationRevision;
  readonly revisions: readonly EpicArchitectureFoundationRevision[];
  readonly readiness?: ArchitectureFoundationReadinessReport;
  readonly staleness?: ArchitectureFoundationStalenessReport;
  readonly latestSeedEvidence?: GreenfieldSeedEvidence;
}

export class GetEpicArchitectureFoundationUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
    private readonly jobRepo?: IBackgroundJobRepository
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly initiativeId: string;
    readonly candidateId: string;
    readonly actor: AuthenticatedActor;
  }): Promise<GetEpicArchitectureFoundationResult> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    const revisions = await this.epicCompilationRepo.listArchitectureFoundationRevisions(
      candidate.id,
      productId
    );
    const latestRevision = revisions[0];
    const latestSeedEvidence = await this.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
      candidateId: candidate.id,
      productId,
      ...(candidate.inputManifest.target.repositoryId
        ? { repositoryId: candidate.inputManifest.target.repositoryId }
        : {})
    });

    if (!latestRevision) {
      return {
        revisions,
        ...(latestSeedEvidence ? { latestSeedEvidence } : {})
      };
    }

    const live = await loadArchitectureFoundationLiveInputs({
      candidate,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      ...(this.architecturePolicyRepo
        ? { architecturePolicyRepo: this.architecturePolicyRepo }
        : {}),
      ...(this.jobRepo ? { jobRepo: this.jobRepo } : {}),
      now: nowInstant()
    });
    const reports = evaluateArchitectureFoundationLiveReports({
      revision: latestRevision,
      live
    });

    const projectedLatest =
      reports.staleness.isStale && latestRevision.status !== 'SUPERSEDED'
        ? Object.freeze({
            ...latestRevision,
            status: 'STALE' as const,
            staleReasons: reports.staleness.reasons.map((r) => r.message)
          })
        : latestRevision;

    return {
      latestRevision: projectedLatest,
      revisions,
      readiness: reports.readiness,
      staleness: reports.staleness,
      ...(latestSeedEvidence ? { latestSeedEvidence } : {})
    };
  }
}
