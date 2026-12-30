import { createHash } from 'node:crypto';
import type {
  DesignPackageAssetEntry,
  PlanningScope,
  VisualInspectedAssetRef,
  VisualOmittedAssetRef,
  VisualTransmissionConsent
} from '@solutions-studio/domain';
import {
  VisualInspectionBoundsExceededError,
  VisualInspectionConsentRequiredError
} from '@solutions-studio/domain';
import type {
  IGenerationGateway,
  VisualImageAttachment,
  VisualImageMimeType,
  VisualInspectionResult
} from '../../ports/generation/IGenerationGateway.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';

export const VISUAL_INSPECTION_HARD_MAX_IMAGES = 6;
export const VISUAL_INSPECTION_HARD_MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const VISUAL_INSPECTION_HARD_MAX_TOTAL_BYTES = 8 * 1024 * 1024;
export const ALLOWED_VISUAL_IMAGE_MIME_TYPES: ReadonlySet<VisualImageMimeType> = new Set([
  'image/png',
  'image/jpeg',
  'image/webp'
]);

export interface GuardedVisualInspectionOutcome {
  readonly providerName: string;
  readonly providerSupportsImageInput: boolean;
  readonly providerMode?: 'live' | 'fixture';
  readonly inspectedAssets: readonly VisualInspectedAssetRef[];
  readonly omittedAssets: readonly VisualOmittedAssetRef[];
  readonly inspectionResult?: VisualInspectionResult;
  readonly consentUsed?: VisualTransmissionConsent;
}

export class VisualInspectionGuard {
  constructor(
    private readonly gateway: IGenerationGateway,
    private readonly requirementsRepo: IRequirementsRepository
  ) {}

  async inspectDesignImages(params: {
    readonly scope: PlanningScope;
    readonly assets: readonly DesignPackageAssetEntry[];
    readonly prompt: string;
    readonly systemPrompt?: string;
    readonly consent?: VisualTransmissionConsent;
    readonly providerNameHint?: string;
  }): Promise<GuardedVisualInspectionOutcome> {
    const providerName =
      params.providerNameHint?.trim() ||
      this.gateway.capabilities?.providerName?.trim() ||
      (this.gateway.capabilities?.mode === 'fixture'
        ? 'fixture-visual-gateway'
        : 'generation-gateway');
    const caps = this.gateway.capabilities;
    const supportsImage = Boolean(caps?.supportsImageInput === true && this.gateway.inspectVisuals);

    const imageAssets = params.assets.filter((a) =>
      ALLOWED_VISUAL_IMAGE_MIME_TYPES.has(a.mimeType as VisualImageMimeType)
    );
    const nonImageAssets = params.assets.filter(
      (a) =>
        (a.assetRole === 'screenshot' || a.assetRole === 'raster-asset') &&
        !ALLOWED_VISUAL_IMAGE_MIME_TYPES.has(a.mimeType as VisualImageMimeType)
    );

    const omittedAssets: VisualOmittedAssetRef[] = nonImageAssets.map((a) => ({
      assetId: a.assetId,
      relativePath: a.relativePath,
      reason: 'non-image-asset'
    }));

    if (imageAssets.length === 0) {
      return {
        providerName,
        providerSupportsImageInput: supportsImage,
        ...(supportsImage && caps?.mode ? { providerMode: caps.mode } : {}),
        inspectedAssets: [],
        omittedAssets
      };
    }

    if (!supportsImage) {
      for (const img of imageAssets) {
        omittedAssets.push({
          assetId: img.assetId,
          relativePath: img.relativePath,
          reason: 'provider-unsupported'
        });
      }
      return {
        providerName,
        providerSupportsImageInput: false,
        inspectedAssets: [],
        omittedAssets
      };
    }

    if (!params.consent) {
      for (const img of imageAssets) {
        omittedAssets.push({
          assetId: img.assetId,
          relativePath: img.relativePath,
          reason: 'consent-not-granted'
        });
      }
      return {
        providerName,
        providerSupportsImageInput: true,
        inspectedAssets: [],
        omittedAssets
      };
    }

    const consent = params.consent;
    if (consent.actorType !== 'human') {
      throw new VisualInspectionConsentRequiredError(
        `Visual transmission consent requires human actor, got '${consent.actorType}'`
      );
    }
    if (consent.providerName.trim() !== providerName) {
      for (const img of imageAssets) {
        omittedAssets.push({
          assetId: img.assetId,
          relativePath: img.relativePath,
          reason: 'consent-not-granted'
        });
      }
      return {
        providerName,
        providerSupportsImageInput: true,
        inspectedAssets: [],
        omittedAssets
      };
    }

    const maxImages = Math.min(
      VISUAL_INSPECTION_HARD_MAX_IMAGES,
      caps?.maxImagesPerRequest ?? VISUAL_INSPECTION_HARD_MAX_IMAGES
    );
    const maxImageBytes = Math.min(
      VISUAL_INSPECTION_HARD_MAX_IMAGE_BYTES,
      caps?.maxImageBytes ?? VISUAL_INSPECTION_HARD_MAX_IMAGE_BYTES
    );
    const maxTotalBytes = Math.min(
      VISUAL_INSPECTION_HARD_MAX_TOTAL_BYTES,
      caps?.maxTotalImageBytes ?? VISUAL_INSPECTION_HARD_MAX_TOTAL_BYTES
    );
    const allowedMimes = new Set<VisualImageMimeType>(
      caps?.supportedImageMimeTypes ?? ['image/png', 'image/jpeg', 'image/webp']
    );

    const consentedSet = new Set(consent.consentedAssetHashes);
    const attachments: VisualImageAttachment[] = [];
    const inspectedAssets: VisualInspectedAssetRef[] = [];
    let totalBytes = 0;

    for (const img of imageAssets) {
      const mime = img.mimeType as VisualImageMimeType;
      if (!allowedMimes.has(mime)) {
        omittedAssets.push({
          assetId: img.assetId,
          relativePath: img.relativePath,
          reason: 'provider-unsupported'
        });
        continue;
      }
      if (!consentedSet.has(img.contentHash)) {
        omittedAssets.push({
          assetId: img.assetId,
          relativePath: img.relativePath,
          reason: 'consent-not-granted'
        });
        continue;
      }
      if (attachments.length >= maxImages) {
        omittedAssets.push({
          assetId: img.assetId,
          relativePath: img.relativePath,
          reason: 'image-count-limit-exceeded'
        });
        continue;
      }
      if (img.byteCount > maxImageBytes) {
        omittedAssets.push({
          assetId: img.assetId,
          relativePath: img.relativePath,
          reason: 'image-size-limit-exceeded'
        });
        continue;
      }
      if (totalBytes + img.byteCount > maxTotalBytes) {
        omittedAssets.push({
          assetId: img.assetId,
          relativePath: img.relativePath,
          reason: 'image-size-limit-exceeded'
        });
        continue;
      }

      const record = await this.requirementsRepo.findScopedBinaryObjectByKey(
        img.objectKey,
        params.scope
      );
      if (!record) {
        throw new VisualInspectionBoundsExceededError(
          `Scoped binary object '${img.objectKey}' not found for visual inspection`
        );
      }
      const loaded = await this.requirementsRepo.getScopedBinaryObjectContent(
        record.id,
        params.scope
      );
      if (!loaded) {
        throw new VisualInspectionBoundsExceededError(
          `Scoped binary object content '${record.id}' missing for visual inspection`
        );
      }

      if (loaded.content.byteLength > maxImageBytes) {
        omittedAssets.push({
          assetId: img.assetId,
          relativePath: img.relativePath,
          reason: 'image-size-limit-exceeded'
        });
        continue;
      }

      const actualHash = createHash('sha256').update(loaded.content).digest('hex');
      if (actualHash !== img.contentHash) {
        throw new VisualInspectionBoundsExceededError(
          `SHA-256 mismatch for design asset '${img.relativePath}': expected '${img.contentHash}', got '${actualHash}'`
        );
      }

      totalBytes += loaded.content.byteLength;
      attachments.push({
        assetId: img.assetId,
        relativePath: img.relativePath,
        mimeType: mime,
        contentHash: img.contentHash,
        byteCount: loaded.content.byteLength,
        bytes: loaded.content
      });
      inspectedAssets.push({
        assetId: img.assetId,
        relativePath: img.relativePath,
        contentHash: img.contentHash,
        mimeType: mime,
        byteCount: loaded.content.byteLength
      });
    }

    if (attachments.length === 0) {
      return {
        providerName,
        providerSupportsImageInput: true,
        inspectedAssets: [],
        omittedAssets
      };
    }

    const result = await this.gateway.inspectVisuals!({
      prompt: params.prompt,
      ...(params.systemPrompt ? { systemPrompt: params.systemPrompt } : {}),
      images: attachments,
      consentId: consent.consentId
    });

    return {
      providerName: result.providerName,
      providerSupportsImageInput: true,
      providerMode: result.providerMode,
      inspectedAssets,
      omittedAssets,
      inspectionResult: result,
      consentUsed: consent
    };
  }
}
