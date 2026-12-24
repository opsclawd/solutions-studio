import {
  EpicCompilationCandidateNotFoundError,
  EpicPlanningSpecBlockedError,
  now as nowInstant,
  renderPlanningOnlyEpicSpecMarkdown,
  type AuthenticatedActor,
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

export class ExportPlanningOnlyEpicSpecUseCase {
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
    readonly actor: AuthenticatedActor;
  }): Promise<{
    readonly filename: string;
    readonly contentType: 'text/markdown; charset=utf-8';
    readonly markdown: string;
    readonly isPlanningOnly: boolean;
    readonly candidateDigest: string;
  }> {
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const now = nowInstant();
    const [readiness, live] = await Promise.all([
      evaluateLiveCandidateReadiness({
        candidate,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        architecturePolicyRepo: this.architecturePolicyRepo,
        requireWholeEpicArtifacts: true,
        now
      }),
      loadLiveEpicAcceptanceInputs({
        candidate,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        architecturePolicyRepo: this.architecturePolicyRepo,
        now
      })
    ]);

    if (!readiness.isPlanningDownloadable) {
      throw new EpicPlanningSpecBlockedError(
        candidate.id,
        readiness.blockers.map((b) => `${b.code}: ${b.message}`)
      );
    }

    if (!live.latestAcceptanceContract) {
      throw new EpicPlanningSpecBlockedError(candidate.id, [
        'ACCEPTANCE_CONTRACT_MISSING: Epic acceptance contract must be compiled before downloading planning specification'
      ]);
    }

    const digestResult = buildLiveCandidateDigestManifest({
      live,
      acceptanceContract: live.latestAcceptanceContract
    });
    if (!digestResult) {
      throw new EpicPlanningSpecBlockedError(candidate.id, [
        'Candidate digest manifest could not be assembled'
      ]);
    }

    const markdown = renderPlanningOnlyEpicSpecMarkdown({
      candidate,
      readiness,
      contract: live.latestAcceptanceContract,
      candidateDigest: digestResult.candidateDigest,
      digestManifest: digestResult.manifest
    });

    return {
      filename: `epic-planning-spec-${candidate.initiativeId}-v${candidate.candidateVersion}.md`,
      contentType: 'text/markdown; charset=utf-8',
      markdown,
      isPlanningOnly: readiness.isPlanningOnly,
      candidateDigest: digestResult.candidateDigest
    };
  }
}
