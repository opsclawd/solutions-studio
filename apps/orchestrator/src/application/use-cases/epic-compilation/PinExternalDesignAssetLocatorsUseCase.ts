import { randomUUID } from 'node:crypto';
import {
  createExternalDesignAssetLocator,
  EpicCompilationCandidateNotFoundError,
  ExternalDesignAssetLocatorValidationError,
  HumanActorRequiredForApprovalError,
  now as nowInstant,
  type AuthenticatedActor,
  type EpicCompilationCandidateId,
  type ExternalDesignAssetLocator,
  type ExternalDesignLocatorTarget,
  type InitiativeId,
  type ProductId
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';

export interface PinExternalDesignLocatorInput {
  readonly designArtifactId: string;
  readonly designRevisionId: string;
  readonly assetRelativePath: string;
  readonly expectedContentHash: string;
  readonly target: ExternalDesignLocatorTarget;
}

export class PinExternalDesignAssetLocatorsUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly locators: readonly PinExternalDesignLocatorInput[];
    readonly actor: AuthenticatedActor;
  }): Promise<{ readonly locators: readonly ExternalDesignAssetLocator[] }> {
    this.authz.authorize(input.actor, 'backlog:export');
    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Actor '${input.actor.id}' of type '${input.actor.actorType}' cannot pin external design asset locators`
      );
    }

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const scope = {
      kind: 'initiative' as const,
      productId: input.productId,
      initiativeId: input.initiativeId
    };
    const pinnedAt = nowInstant();
    const actorRecord = {
      id: input.actor.id,
      name: input.actor.name,
      actorType: 'human' as const
    };

    const validated: ExternalDesignAssetLocator[] = [];
    for (const item of input.locators) {
      const rev = await this.requirementsRepo.getDesignArtifactRevision(
        item.designRevisionId,
        scope
      );
      if (!rev || rev.designArtifactId !== item.designArtifactId) {
        throw new ExternalDesignAssetLocatorValidationError(
          `Design artifact revision '${item.designRevisionId}' not found in product/initiative scope`
        );
      }
      if (rev.visualIntentStatus !== 'APPROVED_VISUAL_INTENT') {
        throw new ExternalDesignAssetLocatorValidationError(
          `Design artifact revision '${item.designRevisionId}' is not approved (${rev.visualIntentStatus})`
        );
      }
      const asset = rev.assets.find((a) => a.relativePath === item.assetRelativePath);
      if (!asset) {
        throw new ExternalDesignAssetLocatorValidationError(
          `Asset '${item.assetRelativePath}' not found in design revision '${item.designRevisionId}'`
        );
      }
      if (asset.contentHash !== item.expectedContentHash) {
        throw new ExternalDesignAssetLocatorValidationError(
          `Expected hash '${item.expectedContentHash}' does not match approved asset hash '${asset.contentHash}'`
        );
      }

      validated.push(
        createExternalDesignAssetLocator({
          id: `edl-${randomUUID()}`,
          productId: input.productId,
          initiativeId: input.initiativeId,
          candidateId: input.candidateId,
          designArtifactId: item.designArtifactId,
          designRevisionId: item.designRevisionId,
          assetRelativePath: item.assetRelativePath,
          expectedContentHash: item.expectedContentHash,
          target: item.target,
          pinnedBy: actorRecord,
          pinnedAt
        })
      );
    }

    const saved = await this.epicCompilationRepo.upsertExternalDesignAssetLocators({
      candidateId: input.candidateId,
      productId: input.productId,
      locators: validated
    });

    return { locators: saved };
  }

  async list(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly actor: AuthenticatedActor;
  }): Promise<{ readonly locators: readonly ExternalDesignAssetLocator[] }> {
    this.authz.authorize(input.actor, 'backlog:export');

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const locators = await this.epicCompilationRepo.listExternalDesignAssetLocators(
      input.candidateId,
      input.productId
    );
    return { locators };
  }
}
