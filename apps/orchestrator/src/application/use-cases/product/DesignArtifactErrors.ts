export {
  ArchivedDesignArtifactMutationError,
  CompanionDesignSourceMutationError,
  DesignMimeMismatchError,
  DesignPackageLimitExceededError,
  DesignPackageValidationError,
  UnsafeDesignContentError,
  UnsafeDesignPathError,
  UnsupportedDesignAssetFormatError
} from '@solutions-studio/domain';
import { ProductApplicationError } from './ProductErrors.js';

export class UnknownDesignArtifactError extends ProductApplicationError {
  constructor(
    public readonly designArtifactId: string,
    public readonly productId?: string
  ) {
    super(
      productId
        ? `Unknown design artifact '${designArtifactId}' for product '${productId}'`
        : `Unknown design artifact: '${designArtifactId}'`
    );
  }
}

export class UnknownDesignArtifactRevisionError extends ProductApplicationError {
  constructor(
    public readonly revisionId: string,
    public readonly designArtifactId?: string
  ) {
    super(
      designArtifactId
        ? `Unknown design artifact revision '${revisionId}' for artifact '${designArtifactId}'`
        : `Unknown design artifact revision: '${revisionId}'`
    );
  }
}

export class UnknownDesignAssetError extends ProductApplicationError {
  constructor(
    public readonly assetId: string,
    public readonly revisionId?: string
  ) {
    super(
      revisionId
        ? `Unknown design asset '${assetId}' in revision '${revisionId}'`
        : `Unknown design asset: '${assetId}'`
    );
  }
}
