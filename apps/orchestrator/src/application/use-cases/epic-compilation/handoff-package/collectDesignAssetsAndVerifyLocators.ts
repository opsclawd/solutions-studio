import {
  checkDesignMarkupInertness,
  evaluateDesignBranchPolicy,
  isSensitiveAssetPath,
  validateSafePackagePath,
  type DesignArtifactRevision,
  type EpicCompilationCandidate,
  type EpicVisualIntentContractRevision,
  type ExternalDesignAssetVerificationOutcome,
  type ExternalDesignAssetLocator,
  type HandoffExcludedItem,
  type HandoffPackageBlocker,
  type InitiativeScope
} from '@solutions-studio/domain';
import type { IExternalArtifactVerifierPort } from '../../../ports/epic-compilation/IExternalArtifactVerifierPort.js';
import type { IObjectStore } from '../../../ports/persistence/IObjectStore.js';
import type { IRequirementsRepository } from '../../../ports/persistence/IRequirementsRepository.js';
import { sha256Buffer, type AssembledPackageBinaryEntry } from './types.js';

export async function collectDesignAssetsAndVerifyLocators(params: {
  readonly candidate: EpicCompilationCandidate;
  readonly scope: InitiativeScope;
  readonly visualIntentContract?: EpicVisualIntentContractRevision;
  readonly externalLocators: readonly ExternalDesignAssetLocator[];
  readonly requirementsRepo: IRequirementsRepository;
  readonly objectStore?: IObjectStore;
  readonly externalArtifactVerifier?: IExternalArtifactVerifierPort;
  readonly allowedArtifactRepositories?: readonly string[];
  readonly allowedArtifactOrigins?: readonly string[];
  readonly blockers: HandoffPackageBlocker[];
  readonly excludedItems: HandoffExcludedItem[];
  readonly externalDesignVerifications: ExternalDesignAssetVerificationOutcome[];
}): Promise<{
  readonly binaryEntries: AssembledPackageBinaryEntry[];
  readonly packagePathByAssetKey: Map<string, string>;
  readonly designRevisions: DesignArtifactRevision[];
}> {
  const { candidate, scope, blockers, excludedItems, externalDesignVerifications } = params;
  const binaryEntries: AssembledPackageBinaryEntry[] = [];
  const packagePathByAssetKey = new Map<string, string>();
  const designRevisions: DesignArtifactRevision[] = [];

  const designConfig = candidate.inputManifest.designBranch;
  const designPolicy = evaluateDesignBranchPolicy(
    designConfig ?? { mode: 'no-design', required: false }
  );
  const designRequired = designPolicy.requiresExternalLocatorsForPackage;
  const pinnedDesignRevisionIds: Array<{
    readonly prefix: 'system' | 'initiative';
    readonly revisionId: string;
  }> = [];
  if (designConfig?.productDesignSystemRevisionId) {
    pinnedDesignRevisionIds.push({
      prefix: 'system',
      revisionId: designConfig.productDesignSystemRevisionId
    });
  }
  if (designConfig?.initiativeDesignPackageRevisionId) {
    pinnedDesignRevisionIds.push({
      prefix: 'initiative',
      revisionId: designConfig.initiativeDesignPackageRevisionId
    });
  }

  const locatorByKey = new Map(
    params.externalLocators.map((loc) => [`${loc.designRevisionId}:${loc.assetRelativePath}`, loc])
  );
  const allowedRepos = new Set<string>(params.allowedArtifactRepositories ?? []);
  if (candidate.inputManifest.target.mode === 'registered-execution') {
    allowedRepos.add(candidate.inputManifest.target.repositorySlug);
  }

  if (
    designRequired &&
    (!params.visualIntentContract || params.visualIntentContract.status !== 'APPROVED')
  ) {
    blockers.push({
      code: 'VISUAL_INTENT_CONTRACT_NOT_APPROVED',
      message: 'Approved visual intent contract is required when design is required'
    });
  }

  for (const item of pinnedDesignRevisionIds) {
    const rev = await params.requirementsRepo.getDesignArtifactRevision(item.revisionId, scope);
    if (!rev) {
      if (designRequired) {
        blockers.push({
          code: 'MISSING_DESIGN_ARTIFACT_REVISION',
          message: `Pinned design artifact revision '${item.revisionId}' not found`,
          refId: item.revisionId
        });
      }
      continue;
    }
    if (rev.visualIntentStatus !== 'APPROVED_VISUAL_INTENT') {
      excludedItems.push({
        itemRef: `design-revision:${rev.id}`,
        category: 'design-asset',
        reason: `Unapproved design revision (status=${rev.visualIntentStatus}) excluded`
      });
      if (designRequired) {
        blockers.push({
          code: 'UNAPPROVED_DESIGN_REVISION',
          message: `Design revision '${rev.id}' is not approved (${rev.visualIntentStatus})`,
          refId: rev.id
        });
      }
      continue;
    }
    designRevisions.push(rev);

    for (const asset of rev.assets) {
      if (isSensitiveAssetPath(asset.relativePath)) {
        excludedItems.push({
          itemRef: `design-asset:${rev.id}:${asset.relativePath}`,
          category: 'design-asset',
          reason: 'Sensitive design asset path excluded by default'
        });
        if (designRequired) {
          blockers.push({
            code: 'SENSITIVE_DESIGN_ASSET_EXCLUDED',
            message: `Sensitive design asset path '${asset.relativePath}' cannot be included in export`,
            refId: asset.relativePath
          });
        }
        continue;
      }

      const rawBytes = params.objectStore
        ? await params.objectStore.getObject(asset.objectKey)
        : undefined;
      if (!rawBytes) {
        if (designRequired) {
          blockers.push({
            code: 'MISSING_DESIGN_ASSET_BYTES',
            message: `Approved design asset bytes missing in object store for '${asset.relativePath}' (${asset.objectKey})`,
            refId: asset.relativePath
          });
        }
        continue;
      }

      const actualHash = sha256Buffer(rawBytes);
      if (actualHash !== asset.contentHash) {
        blockers.push({
          code: 'DESIGN_ASSET_HASH_MISMATCH',
          message: `Design asset '${asset.relativePath}' hash mismatch: expected '${asset.contentHash}', got '${actualHash}'`,
          refId: asset.relativePath
        });
        continue;
      }

      if (asset.mimeType === 'text/html' || asset.mimeType === 'text/css') {
        const inertCheck = checkDesignMarkupInertness(rawBytes.toString('utf8'), asset.mimeType);
        if (!inertCheck.safe) {
          blockers.push({
            code: 'UNSAFE_DESIGN_HTML_OR_CSS',
            message: `Unsafe ${asset.mimeType} content in '${asset.relativePath}': ${inertCheck.reasons.join('; ')}`,
            refId: asset.relativePath
          });
          continue;
        }
      }

      const pkgPath = validateSafePackagePath(`design/${item.prefix}/${asset.relativePath}`);
      packagePathByAssetKey.set(`${rev.id}:${asset.relativePath}`, pkgPath);
      binaryEntries.push({
        path: pkgPath,
        category: 'design-asset',
        mimeType: asset.mimeType,
        disclosureClassification: 'approved-design-asset',
        data: rawBytes,
        sha256: actualHash,
        byteCount: rawBytes.byteLength
      });

      const shouldTrackExternalLocator = designPolicy.isDesignActive;
      if (shouldTrackExternalLocator) {
        const locator = locatorByKey.get(`${rev.id}:${asset.relativePath}`);
        if (!locator) {
          const outcome: ExternalDesignAssetVerificationOutcome = {
            assetRelativePath: asset.relativePath,
            designArtifactId: rev.designArtifactId,
            designRevisionId: rev.id,
            expectedContentHash: asset.contentHash,
            status: 'missing_locator',
            message: `No external execution-accessible locator pinned for '${asset.relativePath}'`
          };
          externalDesignVerifications.push(outcome);
          if (designRequired) {
            blockers.push({
              code: 'REQUIRED_EXTERNAL_VISUAL_LOCATOR_MISSING',
              message: outcome.message,
              refId: asset.relativePath
            });
          }
        } else if (params.externalArtifactVerifier) {
          const outcome = await params.externalArtifactVerifier.verifyDesignAssetLocator({
            locator,
            expectedMimeType: asset.mimeType,
            allowedRepositorySlugs: [...allowedRepos],
            allowedArtifactOrigins: params.allowedArtifactOrigins ?? []
          });
          externalDesignVerifications.push(outcome);
          if (outcome.status !== 'verified') {
            blockers.push({
              code:
                outcome.status === 'hash_mismatch'
                  ? 'EXTERNAL_VISUAL_ASSET_HASH_MISMATCH'
                  : outcome.status === 'unauthorized_location'
                    ? 'EXTERNAL_VISUAL_LOCATOR_UNSAFE_OR_MUTABLE'
                    : 'EXTERNAL_VISUAL_ASSET_UNAVAILABLE',
              message: outcome.message,
              refId: asset.relativePath
            });
          }
        } else {
          const outcome: ExternalDesignAssetVerificationOutcome = {
            assetRelativePath: asset.relativePath,
            designArtifactId: rev.designArtifactId,
            designRevisionId: rev.id,
            expectedContentHash: asset.contentHash,
            status: 'inaccessible',
            locatorRef: locator.id,
            target: locator.target,
            message: `External artifact verifier is unavailable to verify '${asset.relativePath}'`
          };
          externalDesignVerifications.push(outcome);
          blockers.push({
            code: 'EXTERNAL_VISUAL_VERIFIER_UNAVAILABLE',
            message: outcome.message,
            refId: asset.relativePath
          });
        }
      }
    }
  }

  return { binaryEntries, packagePathByAssetKey, designRevisions };
}
