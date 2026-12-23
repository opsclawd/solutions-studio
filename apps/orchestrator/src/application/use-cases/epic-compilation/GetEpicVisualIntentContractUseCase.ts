import type {
  EpicCompilationCandidateId,
  EpicVisualIntentContractRevision,
  ProductId
} from '@solutions-studio/domain';
import { EpicCompilationCandidateNotFoundError } from '@solutions-studio/domain';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { resolveVisualIntentContractLiveState } from './resolveVisualIntentContractLiveState.js';

export class GetEpicVisualIntentContractUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly candidateId: EpicCompilationCandidateId;
  }): Promise<{
    readonly latestRevision?: EpicVisualIntentContractRevision;
    readonly revisions: readonly EpicVisualIntentContractRevision[];
    readonly liveReport?: {
      readonly exists: boolean;
      readonly isApproved: boolean;
      readonly isStale: boolean;
      readonly staleReasons: readonly string[];
      readonly openFindingsCount: number;
      readonly unverifiedVisualClaimsCount: number;
      readonly readinessBlockerMessages: readonly string[];
    };
  }> {
    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const revisions = await this.epicCompilationRepo.listVisualIntentContractRevisions(
      input.candidateId,
      input.productId
    );
    const latest = revisions[0];
    if (!latest) {
      return { revisions };
    }

    const liveState = await resolveVisualIntentContractLiveState({
      candidate,
      contract: latest,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      ...(this.architecturePolicyRepo
        ? { architecturePolicyRepo: this.architecturePolicyRepo }
        : {})
    });

    const displayedLatest =
      liveState.staleness.isStale && latest.status !== 'SUPERSEDED'
        ? Object.freeze({ ...latest, status: 'STALE' as const })
        : latest;

    return {
      latestRevision: displayedLatest,
      revisions,
      liveReport: {
        exists: true,
        isApproved: displayedLatest.status === 'APPROVED',
        isStale: liveState.staleness.isStale,
        staleReasons: liveState.staleness.staleReasons,
        openFindingsCount: liveState.liveInputs.openBlockingFindingsCount,
        unverifiedVisualClaimsCount:
          displayedLatest.reconciliationSummary.unverifiedVisualClaims.length,
        readinessBlockerMessages: liveState.readiness.blockerMessages
      }
    };
  }
}
