export interface GenerationRequest {
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  timeoutMs?: number;
}

export interface GenerationMetadata {
  provider?: string;
  model?: string;
  durationMs?: number;
  tokens?: {
    input?: number;
    output?: number;
    thinking?: number;
    total?: number;
  };
  raw?: unknown;
}

export interface GenerationResult {
  text: string;
  metadata?: GenerationMetadata;
}

export interface GenerationHealthReport {
  readonly status: 'healthy' | 'unhealthy' | 'degraded';
  readonly provider: string;
  readonly available: boolean;
  readonly model?: string;
  readonly mode?: 'live' | 'fixture';
  readonly auth?: {
    readonly configured: boolean;
    readonly detail?: string;
  };
  readonly latencyMs?: number;
  readonly error?: string;
}

export type VisualImageMimeType = 'image/png' | 'image/jpeg' | 'image/webp';

export interface GenerationGatewayCapabilities {
  readonly supportsImageInput: boolean;
  readonly providerName?: string;
  readonly maxImagesPerRequest?: number;
  readonly maxImageBytes?: number;
  readonly maxTotalImageBytes?: number;
  readonly supportedImageMimeTypes?: readonly VisualImageMimeType[];
  readonly mode?: 'live' | 'fixture';
}

export interface VisualImageAttachment {
  readonly assetId: string;
  readonly relativePath: string;
  readonly mimeType: VisualImageMimeType;
  readonly contentHash: string;
  readonly byteCount: number;
  readonly bytes: Uint8Array;
}

export interface VisualInspectionRequest {
  readonly prompt: string;
  readonly systemPrompt?: string;
  readonly images: readonly VisualImageAttachment[];
  readonly consentId: string;
  readonly timeoutMs?: number;
}

export interface VisualInspectionResult {
  readonly providerName: string;
  readonly providerMode: 'live' | 'fixture';
  readonly summary: string;
  readonly observations: readonly {
    readonly observationKey: string;
    readonly screenId?: string;
    readonly assetRelativePath: string;
    readonly assetContentHash: string;
    readonly observedElements: readonly string[];
    readonly potentialIssues: readonly string[];
  }[];
  readonly metadata?: GenerationMetadata;
}

export interface IGenerationGateway {
  readonly capabilities?: GenerationGatewayCapabilities;
  generate(request: GenerationRequest): Promise<GenerationResult>;
  inspectVisuals?(request: VisualInspectionRequest): Promise<VisualInspectionResult>;
  checkHealth?(): Promise<GenerationHealthReport>;
}
