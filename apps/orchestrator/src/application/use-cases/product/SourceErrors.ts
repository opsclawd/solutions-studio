export {
  EmptySourceContentError,
  UnsafeSourceFilenameError,
  UnsupportedSourceFormatError
} from '@solutions-studio/domain';
import { ProductApplicationError } from './ProductErrors.js';

export class UnknownSourceError extends ProductApplicationError {
  constructor(
    public readonly sourceId: string,
    public readonly productId?: string
  ) {
    super(
      productId
        ? `Unknown source '${sourceId}' for product '${productId}'`
        : `Unknown source: '${sourceId}'`
    );
  }
}

export class SourceContentTooLargeError extends ProductApplicationError {
  constructor(
    public readonly actualBytes: number,
    public readonly maxBytes: number
  ) {
    super(`Source content size (${actualBytes} bytes) exceeds maximum limit of ${maxBytes} bytes`);
  }
}

export class SourceLimitExceededError extends ProductApplicationError {
  constructor(
    public readonly limitKind: 'sources-per-product' | 'revisions-per-source',
    public readonly currentCount: number,
    public readonly maxCount: number
  ) {
    super(
      limitKind === 'sources-per-product'
        ? `Product source limit reached (${currentCount}/${maxCount} sources)`
        : `Source revision limit reached (${currentCount}/${maxCount} revisions)`
    );
  }
}
