import {
  EpicCandidateApprovalNotFoundError,
  EpicCompilationCandidateNotFoundError,
  evaluateEpicCandidateApprovalStatus,
  HumanActorRequiredForApprovalError,
  now as nowInstant,
  revokeEpicCandidateApprovalRecord,
  type AuthenticatedActor,
  type EpicCandidateApprovalEvaluation,
  type EpicCandidateApprovalRecord,
  type EpicCompilationCandidate,
  type EpicCompilationCandidateId,
  type InitiativeId,
  type ProductId
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import {
  buildLiveCandidateDigestManifest,
  loadLiveEpicAcceptanceInputs
} from './resolveAcceptanceContractLiveState.js';
import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';

export class RevokeEpicCandidateApprovalUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly rationale: string;
    readonly actor: AuthenticatedActor;
  }): Promise<{
    readonly approval: EpicCandidateApprovalRecord;
    readonly approvalEvaluation: EpicCandidateApprovalEvaluation;
    readonly candidate: EpicCompilationCandidate;
  }> {
    this.authz.authorize(input.actor, 'product:manage');

    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Actor '${input.actor.id}' of type '${input.actor.actorType}' cannot revoke epic candidate approvals.`
      );
    }

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const latestApproval = await this.epicCompilationRepo.getLatestCandidateApproval(
      candidate.id,
      candidate.productId
    );
    if (!latestApproval || latestApproval.status !== 'ACTIVE') {
      throw new EpicCandidateApprovalNotFoundError(
        latestApproval?.id ?? candidate.id,
        candidate.productId
      );
    }

    const now = nowInstant();
    const revokedApproval = revokeEpicCandidateApprovalRecord(
      latestApproval,
      {
        id: input.actor.id,
        name: input.actor.name || input.actor.id,
        ...(input.actor.email ? { email: input.actor.email } : {}),
        actorType: 'human'
      },
      input.rationale,
      now
    );

    const persisted = await this.epicCompilationRepo.revokeCandidateApprovalAtomic({
      candidateId: candidate.id,
      productId: candidate.productId,
      revokedApproval,
      staleReason: `Founder approval revoked: ${input.rationale.trim()}`,
      now
    });

    const [readiness, live] = await Promise.all([
      evaluateLiveCandidateReadiness({
        candidate: persisted.candidate,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        architecturePolicyRepo: this.architecturePolicyRepo,
        requireWholeEpicArtifacts: true,
        now
      }),
      loadLiveEpicAcceptanceInputs({
        candidate: persisted.candidate,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        architecturePolicyRepo: this.architecturePolicyRepo,
        now
      })
    ]);

    const digestResult = live.latestAcceptanceContract
      ? buildLiveCandidateDigestManifest({
          live,
          acceptanceContract: live.latestAcceptanceContract
        })
      : undefined;

    const approvalEvaluation = evaluateEpicCandidateApprovalStatus({
      candidate: persisted.candidate,
      liveReadiness: readiness,
      liveCandidateDigest: digestResult?.candidateDigest,
      latestApproval: persisted.approval,
      evaluatedAt: now
    });

    return {
      approval: persisted.approval,
      approvalEvaluation,
      candidate: persisted.candidate
    };
  }
}
