import type {
  GenerationGatewayCapabilities,
  GenerationRequest,
  GenerationResult,
  IGenerationGateway,
  VisualInspectionRequest,
  VisualInspectionResult
} from '../../application/ports/generation/IGenerationGateway.js';

export interface FixtureVisualObservationEntry {
  readonly screenId?: string;
  readonly observedElements: readonly string[];
  readonly potentialIssues: readonly string[];
}

export class FixtureVisualInspectionGateway implements IGenerationGateway {
  readonly capabilities: GenerationGatewayCapabilities = Object.freeze({
    supportsImageInput: true,
    maxImagesPerRequest: 6,
    maxImageBytes: 2 * 1024 * 1024,
    maxTotalImageBytes: 8 * 1024 * 1024,
    supportedImageMimeTypes: ['image/png', 'image/jpeg', 'image/webp'] as const,
    mode: 'fixture'
  });

  private readonly observationsByPath = new Map<string, FixtureVisualObservationEntry>();

  constructor(options?: {
    readonly observationsByPath?: Readonly<Record<string, FixtureVisualObservationEntry>>;
  }) {
    if (options?.observationsByPath) {
      for (const [path, obs] of Object.entries(options.observationsByPath)) {
        this.observationsByPath.set(path, obs);
      }
    }
  }

  async generate(_request: GenerationRequest): Promise<GenerationResult> {
    return {
      text: '{}',
      metadata: {
        provider: 'fixture-visual-gateway',
        model: 'fixture-v1'
      }
    };
  }

  async inspectVisuals(request: VisualInspectionRequest): Promise<VisualInspectionResult> {
    const observations = request.images.map((img, idx) => {
      const configured = this.observationsByPath.get(img.relativePath);
      return {
        observationKey: `fixture-obs-${idx + 1}`,
        ...(configured?.screenId ? { screenId: configured.screenId } : {}),
        assetRelativePath: img.relativePath,
        assetContentHash: img.contentHash,
        observedElements: configured?.observedElements ?? [
          `Fixture inspected visual asset '${img.relativePath}' (${img.mimeType}, ${img.byteCount} bytes)`
        ],
        potentialIssues: configured?.potentialIssues ?? []
      };
    });

    return {
      providerName: 'fixture-visual-gateway',
      providerMode: 'fixture',
      summary: `Deterministic CI fixture visual inspection of ${request.images.length} image(s) under consent '${request.consentId}'.`,
      observations,
      metadata: {
        provider: 'fixture-visual-gateway',
        model: 'fixture-v1'
      }
    };
  }
}
