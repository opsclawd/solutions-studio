import type {
  ArchitecturePolicyException,
  ArchitecturePolicyExceptionId,
  ArchitecturePolicyId,
  ArchitecturePolicyRevision,
  ArchitecturePolicyRevisionId,
  ProductArchitecturePolicy,
  ProductId
} from '@solutions-studio/domain';

export interface ArchitecturePolicyIdempotencySpec {
  readonly operation: string;
  readonly idempotencyKey: string;
  readonly requestDigest: string;
}

export interface IArchitecturePolicyRepository {
  findPolicyById(
    productId: ProductId,
    policyId: ArchitecturePolicyId
  ): Promise<ProductArchitecturePolicy | undefined>;

  findActivePolicyForProduct(productId: ProductId): Promise<ProductArchitecturePolicy | undefined>;

  listPoliciesForProduct(
    productId: ProductId,
    options?: { readonly includeArchived?: boolean }
  ): Promise<readonly ProductArchitecturePolicy[]>;

  listRevisionsForPolicy(
    productId: ProductId,
    policyId: ArchitecturePolicyId
  ): Promise<readonly ArchitecturePolicyRevision[]>;

  findRevisionById(
    productId: ProductId,
    policyId: ArchitecturePolicyId,
    revisionId: ArchitecturePolicyRevisionId
  ): Promise<ArchitecturePolicyRevision | undefined>;

  listExceptionsForPolicy(
    productId: ProductId,
    policyId: ArchitecturePolicyId
  ): Promise<readonly ArchitecturePolicyException[]>;

  listExceptionsForProduct(productId: ProductId): Promise<readonly ArchitecturePolicyException[]>;

  findExceptionById(
    productId: ProductId,
    policyId: ArchitecturePolicyId,
    exceptionId: ArchitecturePolicyExceptionId
  ): Promise<ArchitecturePolicyException | undefined>;

  createPolicyWithInitialRevision(input: {
    readonly policy: ProductArchitecturePolicy;
    readonly revision: ArchitecturePolicyRevision;
    readonly idempotency?: ArchitecturePolicyIdempotencySpec;
  }): Promise<{
    readonly policy: ProductArchitecturePolicy;
    readonly revision: ArchitecturePolicyRevision;
    readonly replayed: boolean;
  }>;

  saveRevision(input: {
    readonly policy: ProductArchitecturePolicy;
    readonly revision: ArchitecturePolicyRevision;
    readonly idempotency?: ArchitecturePolicyIdempotencySpec;
  }): Promise<{
    readonly policy: ProductArchitecturePolicy;
    readonly revision: ArchitecturePolicyRevision;
    readonly replayed: boolean;
  }>;

  approveRevisionAtomic(input: {
    readonly policy: ProductArchitecturePolicy;
    readonly approvedRevision: ArchitecturePolicyRevision;
    readonly supersededRevision?: ArchitecturePolicyRevision;
    readonly idempotency?: ArchitecturePolicyIdempotencySpec;
  }): Promise<{
    readonly policy: ProductArchitecturePolicy;
    readonly revision: ArchitecturePolicyRevision;
    readonly replayed: boolean;
  }>;

  archivePolicyAtomic(input: {
    readonly policy: ProductArchitecturePolicy;
    readonly archivedRevisions: readonly ArchitecturePolicyRevision[];
    readonly idempotency?: ArchitecturePolicyIdempotencySpec;
  }): Promise<{
    readonly policy: ProductArchitecturePolicy;
    readonly replayed: boolean;
  }>;

  saveException(input: {
    readonly exception: ArchitecturePolicyException;
    readonly idempotency?: ArchitecturePolicyIdempotencySpec;
  }): Promise<{
    readonly exception: ArchitecturePolicyException;
    readonly replayed: boolean;
  }>;

  updateExceptionAtomic(input: {
    readonly exception: ArchitecturePolicyException;
    readonly idempotency?: ArchitecturePolicyIdempotencySpec;
  }): Promise<{
    readonly exception: ArchitecturePolicyException;
    readonly replayed: boolean;
  }>;

  findIdempotencyRecord<T>(
    productId: ProductId,
    spec: ArchitecturePolicyIdempotencySpec
  ): Promise<T | undefined>;

  saveIdempotencyRecord(
    productId: ProductId,
    spec: ArchitecturePolicyIdempotencySpec,
    response: unknown
  ): Promise<void>;
}
