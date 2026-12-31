import { randomUUID } from 'node:crypto';
import path from 'node:path';
import {
  createExternalDesignAssetLocator,
  EpicCompilationCandidateNotFoundError,
  ExternalDesignAssetLocatorValidationError,
  HumanActorRequiredForApprovalError,
  isSensitiveAssetPath,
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
import type { IRepositoryReaderPort } from '../../ports/repository/IRepositoryReaderPort.js';

export interface PinExternalDesignLocatorInput {
  readonly designArtifactId: string;
  readonly designRevisionId: string;
  readonly assetRelativePath: string;
  readonly expectedContentHash: string;
  readonly target: ExternalDesignLocatorTarget;
}

export interface AutoPinExternalDesignLocatorsResult {
  readonly locators: readonly ExternalDesignAssetLocator[];
  readonly matchedCount: number;
  readonly unmatchedAssets: readonly string[];
  readonly repositorySlug: string;
  readonly commitSha: string;
}

function slugifyBasename(filePath: string): string {
  const ext = path.posix.extname(filePath).toLowerCase();
  const base = path.posix.basename(filePath, path.posix.extname(filePath));
  const slug = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug}${ext}`;
}

export class PinExternalDesignAssetLocatorsUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly repositoryReader?: IRepositoryReaderPort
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

  async autoPinFromTargetRepository(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly actor: AuthenticatedActor;
  }): Promise<AutoPinExternalDesignLocatorsResult> {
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

    const target = candidate.inputManifest.target;
    if (target.mode !== 'registered-execution' || !target.commitSha) {
      throw new ExternalDesignAssetLocatorValidationError(
        'Auto-matching external design assets requires a registered-execution target with a pinned commit SHA'
      );
    }
    if (!this.repositoryReader) {
      throw new ExternalDesignAssetLocatorValidationError(
        'Read-only repository reader is unavailable to inspect the target repository'
      );
    }

    const scope = {
      kind: 'initiative' as const,
      productId: input.productId,
      initiativeId: input.initiativeId
    };
    const designBranch = candidate.inputManifest.designBranch;
    const pinnedRevisionIds = [
      designBranch.productDesignSystemRevisionId,
      designBranch.initiativeDesignPackageRevisionId
    ].filter((id): id is NonNullable<typeof id> => Boolean(id));

    const approvedAssets: Array<{
      readonly designArtifactId: string;
      readonly designRevisionId: string;
      readonly assetRelativePath: string;
      readonly expectedContentHash: string;
    }> = [];
    for (const revisionId of pinnedRevisionIds) {
      const rev = await this.requirementsRepo.getDesignArtifactRevision(revisionId, scope);
      if (!rev || rev.visualIntentStatus !== 'APPROVED_VISUAL_INTENT') {
        continue;
      }
      for (const asset of rev.assets) {
        if (isSensitiveAssetPath(asset.relativePath)) {
          continue;
        }
        approvedAssets.push({
          designArtifactId: rev.designArtifactId,
          designRevisionId: rev.id,
          assetRelativePath: asset.relativePath,
          expectedContentHash: asset.contentHash
        });
      }
    }

    const tree = await this.repositoryReader.listTreeAtCommit({
      repositorySlug: target.repositorySlug,
      commitSha: target.commitSha,
      maxEntries: 5000
    });
    const blobPaths = tree.entries.filter((e) => e.type === 'blob').map((e) => e.path);

    const hashCache = new Map<string, string | null>();
    const readHash = async (repoPath: string): Promise<string | null> => {
      if (hashCache.has(repoPath)) {
        return hashCache.get(repoPath) ?? null;
      }
      const res = await this.repositoryReader!.readBinaryFileAtCommit({
        repositorySlug: target.repositorySlug,
        commitSha: target.commitSha!,
        path: repoPath,
        maxBytes: 5 * 1024 * 1024
      });
      const hash = res.found && res.contentHash ? res.contentHash : null;
      hashCache.set(repoPath, hash);
      return hash;
    };

    const pinnedAt = nowInstant();
    const actorRecord = {
      id: input.actor.id,
      name: input.actor.name,
      actorType: 'human' as const
    };

    const matched: ExternalDesignAssetLocator[] = [];
    const unmatchedAssets: string[] = [];

    for (const asset of approvedAssets) {
      const assetLower = asset.assetRelativePath.toLowerCase();
      const assetBaseLower = path.posix.basename(asset.assetRelativePath).toLowerCase();
      const assetSlug = slugifyBasename(asset.assetRelativePath);
      const assetExt = path.posix.extname(asset.assetRelativePath).toLowerCase();

      const scoredCandidates = blobPaths
        .map((repoPath) => {
          const lower = repoPath.toLowerCase();
          const baseLower = path.posix.basename(repoPath).toLowerCase();
          const repoSlugName = slugifyBasename(repoPath);
          const inDesignDir =
            lower.startsWith('docs/design/') || lower.startsWith('design/') ? 10 : 0;
          let score = 0;
          if (lower === assetLower) {
            score = 100 + inDesignDir;
          } else if (baseLower === assetBaseLower) {
            score = 80 + inDesignDir;
          } else if (repoSlugName === assetSlug) {
            score = 60 + inDesignDir;
          } else if (inDesignDir > 0 && path.posix.extname(lower) === assetExt) {
            score = 20;
          }
          return { repoPath, score };
        })
        .filter((c) => c.score > 0)
        .sort((a, b) => b.score - a.score || a.repoPath.localeCompare(b.repoPath))
        .slice(0, 25);

      let matchedPath: string | undefined;
      for (const cand of scoredCandidates) {
        const observedHash = await readHash(cand.repoPath);
        if (observedHash === asset.expectedContentHash) {
          matchedPath = cand.repoPath;
          break;
        }
      }

      if (!matchedPath) {
        unmatchedAssets.push(asset.assetRelativePath);
        continue;
      }

      matched.push(
        createExternalDesignAssetLocator({
          id: `edl-${randomUUID()}`,
          productId: input.productId,
          initiativeId: input.initiativeId,
          candidateId: input.candidateId,
          designArtifactId: asset.designArtifactId,
          designRevisionId: asset.designRevisionId,
          assetRelativePath: asset.assetRelativePath,
          expectedContentHash: asset.expectedContentHash,
          target: {
            kind: 'git-commit-path',
            provider: 'github',
            repositorySlug: target.repositorySlug,
            commitSha: target.commitSha,
            path: matchedPath
          },
          pinnedBy: actorRecord,
          pinnedAt
        })
      );
    }

    const saved =
      matched.length > 0
        ? await this.epicCompilationRepo.upsertExternalDesignAssetLocators({
            candidateId: input.candidateId,
            productId: input.productId,
            locators: matched
          })
        : await this.epicCompilationRepo.listExternalDesignAssetLocators(
            input.candidateId,
            input.productId
          );

    return {
      locators: saved,
      matchedCount: matched.length,
      unmatchedAssets,
      repositorySlug: target.repositorySlug,
      commitSha: target.commitSha
    };
  }
}
