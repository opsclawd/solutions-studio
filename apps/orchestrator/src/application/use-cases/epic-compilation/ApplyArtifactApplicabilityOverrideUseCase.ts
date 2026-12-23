import {
  EpicCompilationCandidateNotFoundError,
  EpicConditionalArtifactPlanValidationError,
  HumanActorRequiredForApprovalError,
  now as nowInstant,
  type AuthenticatedActor,
  type ConditionalArtifactKind,
  type EpicCompilationCandidateId,
  type InitiativeId,
  type ProductId
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type {
  CompileEpicConditionalArtifactsOutput,
  CompileEpicConditionalArtifactsUseCase
} from './CompileEpicConditionalArtifactsUseCase.js';

export interface ApplyArtifactApplicabilityOverrideInput {
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly actor: AuthenticatedActor;
  readonly overrides: readonly {
    readonly artifactKind: ConditionalArtifactKind;
    readonly decision: 'include' | 'skip';
    readonly rationale: string;
  }[];
}

export class ApplyArtifactApplicabilityOverrideUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly compileUseCase: CompileEpicConditionalArtifactsUseCase,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(
    input: ApplyArtifactApplicabilityOverrideInput
  ): Promise<CompileEpicConditionalArtifactsOutput> {
    this.authz.authorize(input.actor, 'product:manage');
    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        'apply founder override to EpicConditionalArtifactPlanRevision'
      );
    }

    if (!input.overrides || input.overrides.length === 0) {
      throw new EpicConditionalArtifactPlanValidationError(
        'At least one founder override must be provided'
      );
    }

    for (const override of input.overrides) {
      if (!override.rationale || override.rationale.trim().length === 0) {
        throw new EpicConditionalArtifactPlanValidationError(
          `Founder override for '${override.artifactKind}' requires a non-empty rationale`
        );
      }
    }

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const now = nowInstant();
    return this.compileUseCase.execute({
      productId: input.productId,
      initiativeId: candidate.initiativeId,
      candidateId: input.candidateId,
      actor: input.actor,
      forceRecompile: true,
      overrides: input.overrides.map((o) => ({
        artifactKind: o.artifactKind,
        decision: o.decision,
        rationale: o.rationale.trim(),
        actorId: input.actor.id,
        overriddenAt: now
      }))
    });
  }
}
