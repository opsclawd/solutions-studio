import { DomainError } from '@solutions-studio/domain';

export class UnknownContextManifestError extends DomainError {
  constructor(
    public readonly manifestId: string,
    public readonly productId: string
  ) {
    super(`Context manifest '${manifestId}' was not found in product '${productId}'`);
  }
}

export class ContextEvidenceIntegrityError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}
