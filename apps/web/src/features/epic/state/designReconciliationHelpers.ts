import type {
  DesignArtifactSummaryDto,
  DesignPackageAssetEntryDto,
  DesignScreenMetadataDto,
  EpicDesignBranchConfigDto,
  EpicVisualIntentContractRevisionDto,
  VisualAnalysisDisclosureDto,
  VisualTransmissionConsentInputDto
} from '@solutions-studio/contracts';
import type { VisualAssetOmissionReason } from '@solutions-studio/domain';

const SCREEN_ID_ALLOWED_CHARS = /[^A-Za-z0-9._:-]/g;
const OBSERVATION_ID_ALLOWED_CHARS = /[^A-Za-z0-9._-]/g;
const MAX_SCREEN_ID_LENGTH = 128;
const MAX_OBSERVATION_ID_LENGTH = 64;

export interface PrepopulatedScreenRow {
  readonly asset: DesignPackageAssetEntryDto;
  readonly screenId: string;
  readonly label: string;
  readonly observationId: string;
  readonly route?: string;
  readonly viewport?: string;
  readonly state?: string;
}

export interface AssetInspectionStatus {
  readonly kind: 'inspected' | 'omitted' | 'pending';
  readonly label: string;
  readonly reason?: VisualAssetOmissionReason;
}

export function isImageDesignAsset(asset: DesignPackageAssetEntryDto): boolean {
  return (
    asset.mimeType === 'image/png' ||
    asset.mimeType === 'image/jpeg' ||
    asset.mimeType === 'image/webp'
  );
}

function getBasename(relativePath: string): string {
  const parts = relativePath.split(/[\\/]/);
  return parts[parts.length - 1] ?? relativePath;
}

export function normalizeScreenIdFromPath(relativePath: string, fallbackIndex: number): string {
  const base = getBasename(relativePath);
  const withoutExt = base.replace(/\.[^.]+$/, '');
  const normalized = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SCREEN_ID_LENGTH);
  return normalized || `screen-${fallbackIndex + 1}`;
}

function sanitizeScreenId(
  rawScreenId: string,
  fallbackIndex: number,
  usedScreenIds?: Set<string>
): string {
  const cleaned = rawScreenId
    .trim()
    .replace(SCREEN_ID_ALLOWED_CHARS, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SCREEN_ID_LENGTH);
  const base = cleaned || `screen-${fallbackIndex + 1}`;

  if (!usedScreenIds) {
    return base;
  }
  if (!usedScreenIds.has(base)) {
    usedScreenIds.add(base);
    return base;
  }

  let counter = 2;
  while (true) {
    const suffix = `-${counter}`;
    const candidate = `${base.slice(0, MAX_SCREEN_ID_LENGTH - suffix.length)}${suffix}`;
    if (!usedScreenIds.has(candidate)) {
      usedScreenIds.add(candidate);
      return candidate;
    }
    counter += 1;
  }
}

export function buildDeterministicObservationId(
  screenId: string,
  fallbackIndex: number,
  usedIds?: Set<string>
): string {
  const cleanedBody = screenId
    .trim()
    .replace(OBSERVATION_ID_ALLOWED_CHARS, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  const rawBase = cleanedBody ? `obs-${cleanedBody}` : `obs-screen-${fallbackIndex + 1}`;
  const base = rawBase.slice(0, MAX_OBSERVATION_ID_LENGTH);

  if (!usedIds) {
    return base;
  }
  if (!usedIds.has(base)) {
    usedIds.add(base);
    return base;
  }

  let counter = 2;
  while (true) {
    const suffix = `-${counter}`;
    const candidate = `${base.slice(0, MAX_OBSERVATION_ID_LENGTH - suffix.length)}${suffix}`;
    if (!usedIds.has(candidate)) {
      usedIds.add(candidate);
      return candidate;
    }
    counter += 1;
  }
}

export function buildPrepopulatedScreenRows(params: {
  readonly assets: readonly DesignPackageAssetEntryDto[];
  readonly screensMetadata?: readonly DesignScreenMetadataDto[];
  readonly reconciledScreens?: readonly EpicVisualIntentContractRevisionDto['screens'][number][];
}): readonly PrepopulatedScreenRow[] {
  const screenshotAssets = params.assets.filter(isImageDesignAsset);
  const screensMetadata = params.screensMetadata ?? [];
  const reconciledScreens = params.reconciledScreens ?? [];
  const usedScreenIds = new Set<string>();
  const usedObservationIds = new Set<string>();

  return screenshotAssets.map((asset, index) => {
    const assetBasename = getBasename(asset.relativePath);
    const metaMatch =
      screensMetadata.find((screen) => screen.assetPaths.some((p) => p === asset.relativePath)) ??
      screensMetadata.find((screen) =>
        screen.assetPaths.some((p) => getBasename(p) === assetBasename)
      );

    const reconciledMatch = metaMatch
      ? undefined
      : reconciledScreens.find((screen) =>
          screen.sourceReferences.some(
            (ref) =>
              ref.assetRelativePath === asset.relativePath || ref.contentHash === asset.contentHash
          )
        );

    const candidateMetaScreenId = metaMatch?.screenId
      ? sanitizeScreenId(metaMatch.screenId, index)
      : undefined;
    const useMetaMatch = Boolean(
      candidateMetaScreenId && !usedScreenIds.has(candidateMetaScreenId)
    );

    const candidateReconciledScreenId =
      !useMetaMatch && reconciledMatch?.screenId
        ? sanitizeScreenId(reconciledMatch.screenId, index)
        : undefined;
    const useReconciledMatch = Boolean(
      candidateReconciledScreenId && !usedScreenIds.has(candidateReconciledScreenId)
    );

    const rawScreenId = useMetaMatch
      ? metaMatch!.screenId
      : useReconciledMatch
        ? reconciledMatch!.screenId
        : normalizeScreenIdFromPath(asset.relativePath, index);
    const screenId = sanitizeScreenId(rawScreenId, index, usedScreenIds);
    const label = useMetaMatch
      ? metaMatch!.label
      : useReconciledMatch
        ? reconciledMatch!.label
        : screenId;
    const observationId = buildDeterministicObservationId(screenId, index, usedObservationIds);
    const route = useMetaMatch
      ? metaMatch?.route
      : useReconciledMatch
        ? reconciledMatch?.route
        : undefined;
    const viewport = useMetaMatch ? metaMatch?.viewport : undefined;
    const state = useMetaMatch ? metaMatch?.state : undefined;

    return {
      asset,
      screenId,
      label,
      observationId,
      ...(route ? { route } : {}),
      ...(viewport ? { viewport } : {}),
      ...(state ? { state } : {})
    };
  });
}

export function resolveContractPinnedRevisionId(
  contract?: EpicVisualIntentContractRevisionDto
): string | undefined {
  return (
    contract?.pinnedInputs.initiativeDesignPackage?.revisionId ??
    contract?.pinnedInputs.productDesignSystem?.revisionId
  );
}

export function humanReadableOmissionLabel(reason: VisualAssetOmissionReason): string {
  switch (reason) {
    case 'consent-not-granted':
      return 'Omitted (consent not granted)';
    case 'provider-unsupported':
      return 'Omitted (provider unsupported)';
    case 'image-count-limit-exceeded':
      return 'Omitted (image limit exceeded)';
    case 'image-size-limit-exceeded':
      return 'Omitted (size limit exceeded)';
    case 'non-image-asset':
      return 'Omitted (non-image asset)';
  }
}

export function resolveAssetInspectionStatus(params: {
  readonly asset: DesignPackageAssetEntryDto;
  readonly disclosure?: VisualAnalysisDisclosureDto;
  readonly activePinnedRevisionId?: string;
  readonly contractPinnedRevisionId?: string;
}): AssetInspectionStatus {
  const { asset, disclosure, activePinnedRevisionId, contractPinnedRevisionId } = params;

  if (
    !disclosure ||
    !activePinnedRevisionId ||
    contractPinnedRevisionId !== activePinnedRevisionId
  ) {
    return { kind: 'pending', label: 'Not yet inspected' };
  }

  if (disclosure.inspectedAssets.some((item) => item.contentHash === asset.contentHash)) {
    return { kind: 'inspected', label: 'Inspected' };
  }

  const omitted = disclosure.omittedAssets.find(
    (item) => item.assetId === asset.assetId || item.relativePath === asset.relativePath
  );
  if (omitted) {
    return {
      kind: 'omitted',
      reason: omitted.reason,
      label: humanReadableOmissionLabel(omitted.reason)
    };
  }

  return { kind: 'pending', label: 'Not yet inspected' };
}

export function buildVisualTransmissionConsentInput(params: {
  readonly assets: readonly DesignPackageAssetEntryDto[];
  readonly selectedAssetIds: ReadonlySet<string>;
  readonly providerName: string;
}): VisualTransmissionConsentInputDto | undefined {
  const selectedAssets = params.assets.filter((asset) =>
    params.selectedAssetIds.has(asset.assetId)
  );
  if (selectedAssets.length === 0) {
    return undefined;
  }

  const seenHashes = new Set<string>();
  const consentedAssetHashes: string[] = [];
  for (const asset of selectedAssets) {
    if (!seenHashes.has(asset.contentHash)) {
      seenHashes.add(asset.contentHash);
      consentedAssetHashes.push(asset.contentHash);
    }
  }

  return {
    consentedAssetHashes,
    providerName: params.providerName,
    disclosureSummary: `Founder authorized transmitting ${selectedAssets.length} screenshot(s) (${selectedAssets.map((a) => a.relativePath).join(', ')}) to ${params.providerName} for multimodal visual inspection.`
  };
}

export function resolvePinnedDesignPackageTarget(params: {
  readonly designBranch: EpicDesignBranchConfigDto;
  readonly latestVisualIntentContract?: EpicVisualIntentContractRevisionDto;
  readonly availableDesigns: readonly DesignArtifactSummaryDto[];
}): { readonly pinnedRevId?: string; readonly pinnedArtifactId?: string } {
  const { designBranch, latestVisualIntentContract, availableDesigns } = params;
  const pinnedRevId =
    designBranch.initiativeDesignPackageRevisionId ??
    designBranch.productDesignSystemRevisionId ??
    latestVisualIntentContract?.pinnedInputs.initiativeDesignPackage?.revisionId ??
    latestVisualIntentContract?.pinnedInputs.productDesignSystem?.revisionId;

  const contractInitPkg = latestVisualIntentContract?.pinnedInputs.initiativeDesignPackage;
  const contractProdSys = latestVisualIntentContract?.pinnedInputs.productDesignSystem;

  let pinnedArtifactId: string | undefined;
  if (pinnedRevId && contractInitPkg?.revisionId === pinnedRevId) {
    pinnedArtifactId = contractInitPkg.artifactId;
  } else if (pinnedRevId && contractProdSys?.revisionId === pinnedRevId) {
    pinnedArtifactId = contractProdSys.artifactId;
  } else if (pinnedRevId) {
    pinnedArtifactId = availableDesigns.find(
      (d) => d.activeRevisionId === pinnedRevId || d.approvedRevisionId === pinnedRevId
    )?.id;
  } else {
    pinnedArtifactId = contractInitPkg?.artifactId ?? contractProdSys?.artifactId;
  }

  return { pinnedRevId, pinnedArtifactId };
}
