import type {
  AuthenticatedActor,
  EpicCompilationCandidate,
  EpicVisualIntentContractRevision,
  EpicVisualIntentContractRevisionId,
  ProductId
} from '@solutions-studio/domain';
import {
  approveEpicVisualIntentContractRevision,
  EpicCompilationCandidateNotFoundError,
  EpicVisualIntentContractApprovalBlockedError,
  EpicVisualIntentContractNotFoundError,
  now as nowInstant
} from '@solutions-studio/domain';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { resolveVisualIntentContractLiveState } from './resolveVisualIntentContractLiveState.js';

export class ApproveEpicVisualIntentContractUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly revisionId: EpicVisualIntentContractRevisionId;
    readonly actor: AuthenticatedActor;
    readonly rationale: string;
    readonly scopeBoundaryAck: 'visual-intent-only-not-business-logic';
  }): Promise<{
    readonly contractRevision: EpicVisualIntentContractRevision;
    readonly liveReport: {
      readonly exists: boolean;
      readonly isApproved: boolean;
      readonly isStale: boolean;
      readonly staleReasons: readonly string[];
      readonly openFindingsCount: number;
      readonly unverifiedVisualClaimsCount: number;
      readonly readinessBlockerMessages: readonly string[];
    };
    readonly candidate?: EpicCompilationCandidate;
  }> {
    const revision = await this.epicCompilationRepo.getVisualIntentContractRevision(
      input.revisionId,
      input.productId
    );
    if (!revision) {
      throw new EpicVisualIntentContractNotFoundError(input.revisionId, input.productId);
    }

    const candidate = await this.epicCompilationRepo.getCandidate(
      revision.candidateId,
      input.productId
    );
    if (!candidate) {
      throw new EpicCompilationCandidateNotFoundError(revision.candidateId, input.productId);
    }

    const liveState = await resolveVisualIntentContractLiveState({
      candidate,
      contract: revision,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      ...(this.architecturePolicyRepo
        ? { architecturePolicyRepo: this.architecturePolicyRepo }
        : {})
    });

    if (liveState.staleness.isStale) {
      throw new EpicVisualIntentContractApprovalBlockedError(
        revision.id,
        liveState.staleness.staleReasons
      );
    }
    if (liveState.liveInputs.openBlockingFindingsCount > 0) {
      throw new EpicVisualIntentContractApprovalBlockedError(revision.id, [
        `${liveState.liveInputs.openBlockingFindingsCount} open blocking design finding(s) must be resolved first`
      ]);
    }

    const approved = approveEpicVisualIntentContractRevision({
      revision,
      actor: input.actor,
      rationale: input.rationale,
      scopeBoundaryAck: input.scopeBoundaryAck,
      approvedAt: nowInstant()
    });

    const saved = await this.epicCompilationRepo.approveVisualIntentContractRevision({
      revisionId: approved.id,
      productId: input.productId,
      updatedRevision: approved
    });

    const postState = await resolveVisualIntentContractLiveState({
      candidate,
      contract: saved,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      ...(this.architecturePolicyRepo
        ? { architecturePolicyRepo: this.architecturePolicyRepo }
        : {})
    });

    return {
      contractRevision: saved,
      liveReport: {
        exists: true,
        isApproved: saved.status === 'APPROVED',
        isStale: postState.staleness.isStale,
        staleReasons: postState.staleness.staleReasons,
        openFindingsCount: postState.liveInputs.openBlockingFindingsCount,
        unverifiedVisualClaimsCount: saved.reconciliationSummary.unverifiedVisualClaims.length,
        readinessBlockerMessages: postState.readiness.blockerMessages
      },
      candidate
    };
  }
}
