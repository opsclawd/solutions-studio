import {
  ArchitecturePolicyInvalidStateError,
  IdempotencyConflictError,
  type ArchitecturePolicyException,
  type ArchitecturePolicyExceptionId,
  type ArchitecturePolicyId,
  type ArchitecturePolicyRevision,
  type ArchitecturePolicyRevisionId,
  type ProductArchitecturePolicy,
  type ProductId
} from '@solutions-studio/domain';
import type {
  ArchitecturePolicyIdempotencySpec,
  IArchitecturePolicyRepository
} from '../../../application/ports/persistence/IArchitecturePolicyRepository.js';
import type { ISqlDatabaseClient } from '../../../application/ports/persistence/ISqlDatabaseClient.js';

interface PayloadRow {
  readonly payload_json: unknown;
}

interface IdempotencyRow {
  readonly request_digest: string;
  readonly response_json: unknown;
}

function parsePayload<T>(raw: unknown): T {
  if (typeof raw === 'string') {
    return JSON.parse(raw) as T;
  }
  return raw as T;
}

function isUniqueViolationError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const err = error as { code?: unknown; cause?: unknown };
  if (err.code === '23505') {
    return true;
  }
  if (
    err.cause &&
    typeof err.cause === 'object' &&
    (err.cause as { code?: unknown }).code === '23505'
  ) {
    return true;
  }
  return false;
}

export class PostgresArchitecturePolicyRepository implements IArchitecturePolicyRepository {
  constructor(private readonly db: ISqlDatabaseClient) {}

  private async checkIdempotency<T>(
    client: ISqlDatabaseClient,
    productId: ProductId,
    spec: ArchitecturePolicyIdempotencySpec | undefined
  ): Promise<T | undefined> {
    if (!spec) {
      return undefined;
    }
    const existing = await client.query<IdempotencyRow>(
      `SELECT request_digest, response_json
       FROM architecture_policy_idempotency
       WHERE product_id = $1 AND operation = $2 AND idempotency_key = $3;`,
      [productId, spec.operation, spec.idempotencyKey]
    );
    if (existing.rows.length === 0) {
      return undefined;
    }
    const row = existing.rows[0]!;
    if (row.request_digest !== spec.requestDigest) {
      throw new IdempotencyConflictError(spec.idempotencyKey, spec.operation);
    }
    return parsePayload<T>(row.response_json);
  }

  private async recordIdempotency(
    client: ISqlDatabaseClient,
    productId: ProductId,
    spec: ArchitecturePolicyIdempotencySpec | undefined,
    response: unknown
  ): Promise<void> {
    if (!spec) {
      return;
    }
    await client.query(
      `INSERT INTO architecture_policy_idempotency (
        product_id, operation, idempotency_key, request_digest, response_json, created_at
      ) VALUES ($1, $2, $3, $4, $5::jsonb, $6);`,
      [
        productId,
        spec.operation,
        spec.idempotencyKey,
        spec.requestDigest,
        JSON.stringify(response),
        new Date().toISOString()
      ]
    );
  }

  async findPolicyById(
    productId: ProductId,
    policyId: ArchitecturePolicyId
  ): Promise<ProductArchitecturePolicy | undefined> {
    const result = await this.db.query<PayloadRow>(
      `SELECT payload_json
       FROM product_architecture_policies
       WHERE product_id = $1 AND id = $2;`,
      [productId, policyId]
    );
    return result.rows[0]
      ? parsePayload<ProductArchitecturePolicy>(result.rows[0].payload_json)
      : undefined;
  }

  async findActivePolicyForProduct(
    productId: ProductId
  ): Promise<ProductArchitecturePolicy | undefined> {
    const result = await this.db.query<PayloadRow>(
      `SELECT payload_json
       FROM product_architecture_policies
       WHERE product_id = $1 AND lifecycle_state = 'ACTIVE'
       LIMIT 1;`,
      [productId]
    );
    return result.rows[0]
      ? parsePayload<ProductArchitecturePolicy>(result.rows[0].payload_json)
      : undefined;
  }

  async listPoliciesForProduct(
    productId: ProductId,
    options?: { readonly includeArchived?: boolean }
  ): Promise<readonly ProductArchitecturePolicy[]> {
    const includeArchived = options?.includeArchived ?? true;
    const result = await this.db.query<PayloadRow>(
      includeArchived
        ? `SELECT payload_json
           FROM product_architecture_policies
           WHERE product_id = $1
           ORDER BY updated_at DESC, id ASC;`
        : `SELECT payload_json
           FROM product_architecture_policies
           WHERE product_id = $1 AND lifecycle_state = 'ACTIVE'
           ORDER BY updated_at DESC, id ASC;`,
      [productId]
    );
    return result.rows.map((r) => parsePayload<ProductArchitecturePolicy>(r.payload_json));
  }

  async listRevisionsForPolicy(
    productId: ProductId,
    policyId: ArchitecturePolicyId
  ): Promise<readonly ArchitecturePolicyRevision[]> {
    const result = await this.db.query<PayloadRow>(
      `SELECT payload_json
       FROM architecture_policy_revisions
       WHERE product_id = $1 AND policy_id = $2
       ORDER BY revision_number ASC;`,
      [productId, policyId]
    );
    return result.rows.map((r) => parsePayload<ArchitecturePolicyRevision>(r.payload_json));
  }

  async findRevisionById(
    productId: ProductId,
    policyId: ArchitecturePolicyId,
    revisionId: ArchitecturePolicyRevisionId
  ): Promise<ArchitecturePolicyRevision | undefined> {
    const result = await this.db.query<PayloadRow>(
      `SELECT payload_json
       FROM architecture_policy_revisions
       WHERE product_id = $1 AND policy_id = $2 AND id = $3;`,
      [productId, policyId, revisionId]
    );
    return result.rows[0]
      ? parsePayload<ArchitecturePolicyRevision>(result.rows[0].payload_json)
      : undefined;
  }

  async listExceptionsForPolicy(
    productId: ProductId,
    policyId: ArchitecturePolicyId
  ): Promise<readonly ArchitecturePolicyException[]> {
    const result = await this.db.query<PayloadRow>(
      `SELECT payload_json
       FROM architecture_policy_exceptions
       WHERE product_id = $1 AND policy_id = $2
       ORDER BY created_at ASC, id ASC;`,
      [productId, policyId]
    );
    return result.rows.map((r) => parsePayload<ArchitecturePolicyException>(r.payload_json));
  }

  async listExceptionsForProduct(
    productId: ProductId
  ): Promise<readonly ArchitecturePolicyException[]> {
    const result = await this.db.query<PayloadRow>(
      `SELECT payload_json
       FROM architecture_policy_exceptions
       WHERE product_id = $1
       ORDER BY created_at ASC, id ASC;`,
      [productId]
    );
    return result.rows.map((r) => parsePayload<ArchitecturePolicyException>(r.payload_json));
  }

  async findExceptionById(
    productId: ProductId,
    policyId: ArchitecturePolicyId,
    exceptionId: ArchitecturePolicyExceptionId
  ): Promise<ArchitecturePolicyException | undefined> {
    const result = await this.db.query<PayloadRow>(
      `SELECT payload_json
       FROM architecture_policy_exceptions
       WHERE product_id = $1 AND policy_id = $2 AND id = $3;`,
      [productId, policyId, exceptionId]
    );
    return result.rows[0]
      ? parsePayload<ArchitecturePolicyException>(result.rows[0].payload_json)
      : undefined;
  }

  private async upsertPolicy(
    client: ISqlDatabaseClient,
    policy: ProductArchitecturePolicy
  ): Promise<void> {
    await client.query(
      `INSERT INTO product_architecture_policies (
        id, product_id, slug, name, lifecycle_state,
        active_approved_revision_id, latest_revision_number,
        created_by, created_at, updated_at,
        archived_at, archived_by, archive_rationale, payload_json
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $7,
        $8, $9, $10,
        $11, $12, $13, $14::jsonb
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        lifecycle_state = EXCLUDED.lifecycle_state,
        active_approved_revision_id = EXCLUDED.active_approved_revision_id,
        latest_revision_number = EXCLUDED.latest_revision_number,
        updated_at = EXCLUDED.updated_at,
        archived_at = EXCLUDED.archived_at,
        archived_by = EXCLUDED.archived_by,
        archive_rationale = EXCLUDED.archive_rationale,
        payload_json = EXCLUDED.payload_json;`,
      [
        policy.id,
        policy.productId,
        policy.slug,
        policy.name,
        policy.lifecycleState,
        policy.activeApprovedRevisionId ?? null,
        policy.latestRevisionNumber,
        policy.createdBy,
        policy.createdAt,
        policy.updatedAt,
        policy.archivedAt ?? null,
        policy.archivedBy ?? null,
        policy.archiveRationale ?? null,
        JSON.stringify(policy)
      ]
    );
  }

  private async upsertRevision(
    client: ISqlDatabaseClient,
    revision: ArchitecturePolicyRevision
  ): Promise<void> {
    await client.query(
      `INSERT INTO architecture_policy_revisions (
        id, policy_id, product_id, revision_number, supersedes_revision_id,
        profile_kind, status, authority_classification, policy_digest,
        created_by, created_at, payload_json
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9,
        $10, $11, $12::jsonb
      )
      ON CONFLICT (id) DO UPDATE SET
        status = EXCLUDED.status,
        authority_classification = EXCLUDED.authority_classification,
        payload_json = EXCLUDED.payload_json;`,
      [
        revision.id,
        revision.policyId,
        revision.productId,
        revision.revisionNumber,
        revision.supersedesRevisionId ?? null,
        revision.profileKind,
        revision.status,
        revision.authorityClassification,
        revision.policyDigest,
        revision.createdBy,
        revision.createdAt,
        JSON.stringify(revision)
      ]
    );
  }

  private async upsertException(
    client: ISqlDatabaseClient,
    exception: ArchitecturePolicyException
  ): Promise<void> {
    await client.query(
      `INSERT INTO architecture_policy_exceptions (
        id, policy_id, product_id, base_policy_revision_id, base_policy_digest,
        scope_kind, repository_id, initiative_id,
        compatible_with_repository_exception_ids, supersedes_repository_rule_keys,
        status, exception_digest, expires_at, created_by, created_at, payload_json
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8,
        $9::jsonb, $10::jsonb,
        $11, $12, $13, $14, $15, $16::jsonb
      )
      ON CONFLICT (id) DO UPDATE SET
        status = EXCLUDED.status,
        payload_json = EXCLUDED.payload_json;`,
      [
        exception.id,
        exception.policyId,
        exception.productId,
        exception.basePolicyRevisionId,
        exception.basePolicyDigest,
        exception.scopeKind,
        exception.repositoryId ?? null,
        exception.initiativeId ?? null,
        exception.compatibleWithRepositoryExceptionIds
          ? JSON.stringify(exception.compatibleWithRepositoryExceptionIds)
          : null,
        exception.supersedesRepositoryRuleKeys
          ? JSON.stringify(exception.supersedesRepositoryRuleKeys)
          : null,
        exception.status,
        exception.exceptionDigest,
        exception.expiresAt ?? null,
        exception.createdBy,
        exception.createdAt,
        JSON.stringify(exception)
      ]
    );
  }

  async createPolicyWithInitialRevision(input: {
    readonly policy: ProductArchitecturePolicy;
    readonly revision: ArchitecturePolicyRevision;
    readonly idempotency?: ArchitecturePolicyIdempotencySpec;
  }): Promise<{
    readonly policy: ProductArchitecturePolicy;
    readonly revision: ArchitecturePolicyRevision;
    readonly replayed: boolean;
  }> {
    return this.db.transaction(async (client) => {
      const replayed = await this.checkIdempotency<{
        readonly policy: ProductArchitecturePolicy;
        readonly revision: ArchitecturePolicyRevision;
      }>(client, input.policy.productId, input.idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }

      try {
        await this.upsertPolicy(client, input.policy);
      } catch (err) {
        if (isUniqueViolationError(err)) {
          throw new ArchitecturePolicyInvalidStateError(
            `Product '${input.policy.productId}' already has an ACTIVE architecture policy; archive it before creating a new one.`
          );
        }
        throw err;
      }
      await this.upsertRevision(client, input.revision);
      const result = { policy: input.policy, revision: input.revision };
      await this.recordIdempotency(client, input.policy.productId, input.idempotency, result);
      return { ...result, replayed: false };
    });
  }

  async saveRevision(input: {
    readonly policy: ProductArchitecturePolicy;
    readonly revision: ArchitecturePolicyRevision;
    readonly idempotency?: ArchitecturePolicyIdempotencySpec;
  }): Promise<{
    readonly policy: ProductArchitecturePolicy;
    readonly revision: ArchitecturePolicyRevision;
    readonly replayed: boolean;
  }> {
    return this.db.transaction(async (client) => {
      const replayed = await this.checkIdempotency<{
        readonly policy: ProductArchitecturePolicy;
        readonly revision: ArchitecturePolicyRevision;
      }>(client, input.policy.productId, input.idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }
      await this.upsertPolicy(client, input.policy);
      await this.upsertRevision(client, input.revision);
      const result = { policy: input.policy, revision: input.revision };
      await this.recordIdempotency(client, input.policy.productId, input.idempotency, result);
      return { ...result, replayed: false };
    });
  }

  async approveRevisionAtomic(input: {
    readonly policy: ProductArchitecturePolicy;
    readonly approvedRevision: ArchitecturePolicyRevision;
    readonly supersededRevision?: ArchitecturePolicyRevision;
    readonly idempotency?: ArchitecturePolicyIdempotencySpec;
  }): Promise<{
    readonly policy: ProductArchitecturePolicy;
    readonly revision: ArchitecturePolicyRevision;
    readonly replayed: boolean;
  }> {
    return this.db.transaction(async (client) => {
      const replayed = await this.checkIdempotency<{
        readonly policy: ProductArchitecturePolicy;
        readonly revision: ArchitecturePolicyRevision;
      }>(client, input.policy.productId, input.idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }
      if (input.supersededRevision) {
        await this.upsertRevision(client, input.supersededRevision);
      }
      await this.upsertRevision(client, input.approvedRevision);
      await this.upsertPolicy(client, input.policy);
      const result = { policy: input.policy, revision: input.approvedRevision };
      await this.recordIdempotency(client, input.policy.productId, input.idempotency, result);
      return { ...result, replayed: false };
    });
  }

  async archivePolicyAtomic(input: {
    readonly policy: ProductArchitecturePolicy;
    readonly archivedRevisions: readonly ArchitecturePolicyRevision[];
    readonly idempotency?: ArchitecturePolicyIdempotencySpec;
  }): Promise<{
    readonly policy: ProductArchitecturePolicy;
    readonly replayed: boolean;
  }> {
    return this.db.transaction(async (client) => {
      const replayed = await this.checkIdempotency<{
        readonly policy: ProductArchitecturePolicy;
      }>(client, input.policy.productId, input.idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }
      for (const rev of input.archivedRevisions) {
        await this.upsertRevision(client, rev);
      }
      await this.upsertPolicy(client, input.policy);
      const result = { policy: input.policy };
      await this.recordIdempotency(client, input.policy.productId, input.idempotency, result);
      return { ...result, replayed: false };
    });
  }

  async saveException(input: {
    readonly exception: ArchitecturePolicyException;
    readonly idempotency?: ArchitecturePolicyIdempotencySpec;
  }): Promise<{
    readonly exception: ArchitecturePolicyException;
    readonly replayed: boolean;
  }> {
    return this.db.transaction(async (client) => {
      const replayed = await this.checkIdempotency<{
        readonly exception: ArchitecturePolicyException;
      }>(client, input.exception.productId, input.idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }
      await this.upsertException(client, input.exception);
      const result = { exception: input.exception };
      await this.recordIdempotency(client, input.exception.productId, input.idempotency, result);
      return { ...result, replayed: false };
    });
  }

  async updateExceptionAtomic(input: {
    readonly exception: ArchitecturePolicyException;
    readonly idempotency?: ArchitecturePolicyIdempotencySpec;
  }): Promise<{
    readonly exception: ArchitecturePolicyException;
    readonly replayed: boolean;
  }> {
    return this.saveException(input);
  }

  async findIdempotencyRecord<T>(
    productId: ProductId,
    spec: ArchitecturePolicyIdempotencySpec
  ): Promise<T | undefined> {
    return this.checkIdempotency<T>(this.db, productId, spec);
  }

  async saveIdempotencyRecord(
    productId: ProductId,
    spec: ArchitecturePolicyIdempotencySpec,
    response: unknown
  ): Promise<void> {
    await this.db.transaction(async (client) => {
      const existing = await this.checkIdempotency<unknown>(client, productId, spec);
      if (existing !== undefined) {
        return;
      }
      await this.recordIdempotency(client, productId, spec, response);
    });
  }
}
