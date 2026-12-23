import {
  createEpicCompilationCandidateId,
  createInitiativeId,
  createProductId,
  EpicCompilationCandidateNotFoundError,
  now as nowInstant,
  type AuthenticatedActor,
  type EpicSharedSolutionDesignRevision,
  type SharedSolutionDesignReadinessReport,
  type SharedSolutionDesignStalenessReport
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import {
  evaluateSharedSolutionDesignLiveReports,
  loadSharedSolutionDesignLiveInputs
} from './resolveSharedSolutionDesignLiveState.js';

export interface GetEpicSharedSolutionDesignInput {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly actor: AuthenticatedActor;
}

export interface GetEpicSharedSolutionDesignResult {
  readonly latestRevision?: EpicSharedSolutionDesignRevision;
  readonly revisions: readonly EpicSharedSolutionDesignRevision[];
  readonly readiness?: SharedSolutionDesignReadinessReport;
  readonly staleness?: SharedSolutionDesignStalenessReport;
}

export class GetEpicSharedSolutionDesignUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async execute(
    input: GetEpicSharedSolutionDesignInput
  ): Promise<GetEpicSharedSolutionDesignResult> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);

    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    const revisions = await this.epicCompilationRepo.listSharedSolutionDesignRevisions(
      candidate.id,
      productId
    );
    const latest = revisions[0];
    if (!latest) {
      return { revisions };
    }

    const now = nowInstant();
    const live = await loadSharedSolutionDesignLiveInputs({
      candidate,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      ...(this.architecturePolicyRepo
        ? { architecturePolicyRepo: this.architecturePolicyRepo }
        : {}),
      now
    });

    const reports = evaluateSharedSolutionDesignLiveReports({
      revision: latest,
      live
    });

    const displayedLatest =
      reports.staleness.isStale && latest.status !== 'SUPERSEDED'
        ? Object.freeze({ ...latest, status: 'STALE' as const })
        : latest;

    return {
      latestRevision: displayedLatest,
      revisions,
      readiness: reports.readiness,
      staleness: reports.staleness
    };
  }
}
