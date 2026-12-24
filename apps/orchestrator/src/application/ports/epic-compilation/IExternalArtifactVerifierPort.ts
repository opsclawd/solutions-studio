import type {
  ExternalDesignAssetLocator,
  ExternalDesignAssetVerificationOutcome
} from '@solutions-studio/domain';

export interface VerifyExternalDesignLocatorParams {
  readonly locator: ExternalDesignAssetLocator;
  readonly expectedMimeType: string;
  readonly allowedRepositorySlugs: readonly string[];
  readonly allowedArtifactOrigins: readonly string[];
  readonly maxBytes?: number;
}

export interface IExternalArtifactVerifierPort {
  verifyDesignAssetLocator(
    params: VerifyExternalDesignLocatorParams
  ): Promise<ExternalDesignAssetVerificationOutcome>;
}
