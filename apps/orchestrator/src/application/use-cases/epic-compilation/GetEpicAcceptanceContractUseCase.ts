import {
  EpicAcceptanceContractNotFoundError,
  EpicCompilationCandidateNotFoundError,
  evaluateEpicCandidateApprovalStatus,
  now as nowInstant,
  type AuthenticatedActor,
  type CandidateDigestManifest,
  type EpicAcceptanceContractRevision,
  type EpicAcceptanceContractRevisionId,
  type EpicCandidateApprovalEvaluation,
  type EpicCandidateApprovalRecord,
  type EpicCompilationCandidateId,
  type EpicCompilationReadinessReport,
  type InitiativeId,
  type ProductId
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import {
  buildLiveCandidateDigestManifest,
  loadLiveEpicAcceptanceInputs,
  resolveAcceptanceContractLiveState
} from './resolveAcceptanceContractLiveState.js';
import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';

export interface GetEpicAcceptanceContractOutput {
  readonly latestAcceptanceContract?: EpicAcceptanceContractRevision;
  readonly revisions: readonly EpicAcceptanceContractRevision[];
  readonly liveReport?: {
    readonly exists: boolean;
    readonly isValid: boolean;
    readonly isStale: boolean;
    readonly staleReasons: readonly string[];
    readonly validationErrors: readonly string[];
    readonly missingTerminalDeps: boolean;
    readonly finalIntegrationStoryInvalid: boolean;
    readonly uncoveredVisualRequirementsCount: number;
  };
  readonly readiness: EpicCompilationReadinessReport;
  readonly candidateDigest?: string;
  readonly digestManifest?: CandidateDigestManifest;
  readonly approvalEvaluation: EpicCandidateApprovalEvaluation;
  readonly approvalHistory: readonly EpicCandidateApprovalRecord[];
}

export class GetEpicAcceptanceContractUseCase {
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
    readonly revisionId?: EpicAcceptanceContractRevisionId;
    readonly actor: AuthenticatedActor;
  }): Promise<GetEpicAcceptanceContractOutput> {
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const now = nowInstant();
    const [revisions, approvalHistory, live, readiness] = await Promise.all([
      this.epicCompilationRepo.listAcceptanceContractRevisions(candidate.id, candidate.productId),
      this.epicCompilationRepo.listCandidateApprovals(candidate.id, candidate.productId),
      loadLiveEpicAcceptanceInputs({
        candidate,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        architecturePolicyRepo: this.architecturePolicyRepo,
        now
      }),
      evaluateLiveCandidateReadiness({
        candidate,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        architecturePolicyRepo: this.architecturePolicyRepo,
        requireWholeEpicArtifacts: true,
        now
      })
    ]);

    const target = input.revisionId
      ? revisions.find((r) => r.id === input.revisionId)
      : revisions[0];

    if (input.revisionId && !target) {
      throw new EpicAcceptanceContractNotFoundError(input.revisionId, input.productId);
    }

    let liveReport: GetEpicAcceptanceContractOutput['liveReport'];
    let candidateDigest: string | undefined;
    let digestManifest: CandidateDigestManifest | undefined;

    if (target) {
      const state = resolveAcceptanceContractLiveState({ contract: target, live });
      liveReport = {
        exists: true,
        isValid: state.validation.isValid,
        isStale: state.staleness.isStale,
        staleReasons: state.staleness.reasons,
        validationErrors: state.validation.issues.map((i) => i.message),
        missingTerminalDeps: state.validation.issues.some(
          (i) => i.code === 'FINAL_INTEGRATION_MISSING_TERMINAL_DEPENDENCY'
        ),
        finalIntegrationStoryInvalid: state.validation.issues.some(
          (i) =>
            i.code.startsWith('FINAL_STORY_') ||
            i.code.startsWith('FINAL_INTEGRATION_') ||
            i.code === 'COMBINED_STORY_GRAPH_INVALID'
        ),
        uncoveredVisualRequirementsCount:
          state.validation.uncoveredVisualScreens.length +
          state.validation.uncoveredVisualStates.length
      };
      const digestResult = buildLiveCandidateDigestManifest({
        live,
        acceptanceContract: target
      });
      if (digestResult) {
        candidateDigest = digestResult.candidateDigest;
        digestManifest = digestResult.manifest;
      }
    }

    const approvalEvaluation = evaluateEpicCandidateApprovalStatus({
      candidate,
      liveReadiness: readiness,
      liveCandidateDigest: candidateDigest,
      latestApproval: approvalHistory[0],
      evaluatedAt: now
    });

    return {
      ...(target ? { latestAcceptanceContract: target } : {}),
      revisions,
      ...(liveReport ? { liveReport } : {}),
      readiness,
      ...(candidateDigest ? { candidateDigest } : {}),
      ...(digestManifest ? { digestManifest } : {}),
      approvalEvaluation,
      approvalHistory
    };
  }
}
