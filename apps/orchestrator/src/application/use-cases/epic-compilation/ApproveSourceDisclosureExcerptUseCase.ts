import { randomUUID } from 'node:crypto';
import {
  createApprovedSourceDisclosureExcerpt,
  EpicCompilationCandidateNotFoundError,
  HandoffPackageSensitiveDataError,
  HumanActorRequiredForApprovalError,
  now as nowInstant,
  type ApprovedSourceDisclosureExcerpt,
  type AuthenticatedActor,
  type EpicCompilationCandidateId,
  type InitiativeId,
  type ProductId
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';

export class ApproveSourceDisclosureExcerptUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly sourceId: string;
    readonly sourceRevisionId: string;
    readonly locator: string;
    readonly excerptText: string;
    readonly rationale: string;
    readonly actor: AuthenticatedActor;
  }): Promise<{ readonly excerpt: ApprovedSourceDisclosureExcerpt }> {
    this.authz.authorize(input.actor, 'backlog:export');
    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Actor '${input.actor.id}' of type '${input.actor.actorType}' cannot approve source disclosure excerpts`
      );
    }

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const pinnedMatch = candidate.inputManifest.pinnedSourceRevisions.find(
      (s) => s.sourceId === input.sourceId && s.revisionId === input.sourceRevisionId
    );
    if (!pinnedMatch) {
      throw new HandoffPackageSensitiveDataError(
        `source-revision:${input.sourceRevisionId}`,
        'Source revision is not pinned in this candidate manifest'
      );
    }

    const scope = {
      kind: 'initiative' as const,
      productId: input.productId,
      initiativeId: input.initiativeId
    };
    const rev = await this.requirementsRepo.getSourceRevision(pinnedMatch.revisionId, scope);
    if (!rev) {
      throw new HandoffPackageSensitiveDataError(
        `source-revision:${input.sourceRevisionId}`,
        'Pinned source revision not found in product/initiative scope'
      );
    }

    const excerpt = createApprovedSourceDisclosureExcerpt({
      id: `ase-${randomUUID()}`,
      productId: input.productId,
      initiativeId: input.initiativeId,
      candidateId: input.candidateId,
      sourceId: input.sourceId,
      sourceRevisionId: input.sourceRevisionId,
      locator: input.locator,
      excerptText: input.excerptText,
      rationale: input.rationale,
      approvedBy: {
        id: input.actor.id,
        name: input.actor.name,
        actorType: 'human'
      },
      approvedAt: nowInstant()
    });

    const saved = await this.epicCompilationRepo.saveApprovedSourceDisclosureExcerpt(excerpt);
    return { excerpt: saved };
  }

  async list(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly actor: AuthenticatedActor;
  }): Promise<{ readonly excerpts: readonly ApprovedSourceDisclosureExcerpt[] }> {
    this.authz.authorize(input.actor, 'backlog:export');

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const excerpts = await this.epicCompilationRepo.listApprovedSourceDisclosureExcerpts(
      input.candidateId,
      input.productId
    );
    return { excerpts };
  }
}
