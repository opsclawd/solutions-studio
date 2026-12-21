export class ProductApplicationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = this.constructor.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class UnknownProductError extends ProductApplicationError {
  constructor(public readonly productId: string) {
    super(`Unknown product: '${productId}'`);
  }
}

export class UnknownInitiativeError extends ProductApplicationError {
  constructor(
    public readonly initiativeId: string,
    public readonly productId?: string
  ) {
    super(
      productId
        ? `Unknown initiative '${initiativeId}' for product '${productId}'`
        : `Unknown initiative: '${initiativeId}'`
    );
  }
}

export class DuplicateProductSlugError extends ProductApplicationError {
  constructor(public readonly slug: string) {
    super(`A product with slug '${slug}' already exists`);
  }
}

export class DuplicateInitiativeSlugError extends ProductApplicationError {
  constructor(
    public readonly productId: string,
    public readonly slug: string
  ) {
    super(`An initiative with slug '${slug}' already exists in product '${productId}'`);
  }
}

export class UnknownScopedBinaryObjectError extends ProductApplicationError {
  constructor(public readonly objectId: string) {
    super(`Unknown scoped binary object: '${objectId}'`);
  }
}
