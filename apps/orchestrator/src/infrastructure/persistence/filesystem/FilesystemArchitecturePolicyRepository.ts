import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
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

interface IdempotencyRecord<T> {
  readonly requestDigest: string;
  readonly response: T;
}

interface ProductArchitecturePolicyStore {
  readonly policies: ProductArchitecturePolicy[];
  readonly revisions: ArchitecturePolicyRevision[];
  readonly exceptions: ArchitecturePolicyException[];
  readonly idempotency: Record<string, IdempotencyRecord<unknown>>;
}

async function readJson<T>(filePath: string): Promise<T | undefined> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined;
    }
    throw err;
  }
}

async function writeJsonAtomic(filePath: string, value: unknown): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp-${process.pid}-${crypto.randomUUID()}`;
  await fs.writeFile(tmpPath, JSON.stringify(value, null, 2), 'utf8');
  await fs.rename(tmpPath, filePath);
}

function emptyStore(): ProductArchitecturePolicyStore {
  return {
    policies: [],
    revisions: [],
    exceptions: [],
    idempotency: {}
  };
}

function idempotencyCompoundKey(spec: ArchitecturePolicyIdempotencySpec): string {
  return `${spec.operation}::${spec.idempotencyKey}`;
}

export class FilesystemArchitecturePolicyRepository implements IArchitecturePolicyRepository {
  private readonly rootDir: string;
  private mutex: Promise<void> = Promise.resolve();

  constructor(baseDir: string) {
    this.rootDir = path.join(baseDir, 'architecture-policies');
  }

  private productStorePath(productId: ProductId): string {
    return path.join(this.rootDir, `${encodeURIComponent(productId)}.json`);
  }

  private async runExclusive<T>(action: () => Promise<T>): Promise<T> {
    const previous = this.mutex;
    let release!: () => void;
    this.mutex = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await action();
    } finally {
      release();
    }
  }

  private async loadStore(productId: ProductId): Promise<ProductArchitecturePolicyStore> {
    return (
      (await readJson<ProductArchitecturePolicyStore>(this.productStorePath(productId))) ??
      emptyStore()
    );
  }

  private async saveStore(
    productId: ProductId,
    store: ProductArchitecturePolicyStore
  ): Promise<void> {
    await writeJsonAtomic(this.productStorePath(productId), store);
  }

  private checkIdempotency<T>(
    store: ProductArchitecturePolicyStore,
    spec: ArchitecturePolicyIdempotencySpec | undefined
  ): T | undefined {
    if (!spec) {
      return undefined;
    }
    const entry = store.idempotency[idempotencyCompoundKey(spec)];
    if (!entry) {
      return undefined;
    }
    if (entry.requestDigest !== spec.requestDigest) {
      throw new IdempotencyConflictError(spec.idempotencyKey, spec.operation);
    }
    return entry.response as T;
  }

  async findPolicyById(
    productId: ProductId,
    policyId: ArchitecturePolicyId
  ): Promise<ProductArchitecturePolicy | undefined> {
    const store = await this.loadStore(productId);
    return store.policies.find((p) => p.id === policyId);
  }

  async findActivePolicyForProduct(
    productId: ProductId
  ): Promise<ProductArchitecturePolicy | undefined> {
    const store = await this.loadStore(productId);
    return store.policies.find((p) => p.lifecycleState === 'ACTIVE');
  }

  async listPoliciesForProduct(
    productId: ProductId,
    options?: { readonly includeArchived?: boolean }
  ): Promise<readonly ProductArchitecturePolicy[]> {
    const includeArchived = options?.includeArchived ?? true;
    const store = await this.loadStore(productId);
    return store.policies
      .filter((p) => includeArchived || p.lifecycleState === 'ACTIVE')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id));
  }

  async listRevisionsForPolicy(
    productId: ProductId,
    policyId: ArchitecturePolicyId
  ): Promise<readonly ArchitecturePolicyRevision[]> {
    const store = await this.loadStore(productId);
    return store.revisions
      .filter((r) => r.policyId === policyId)
      .sort((a, b) => a.revisionNumber - b.revisionNumber);
  }

  async findRevisionById(
    productId: ProductId,
    policyId: ArchitecturePolicyId,
    revisionId: ArchitecturePolicyRevisionId
  ): Promise<ArchitecturePolicyRevision | undefined> {
    const store = await this.loadStore(productId);
    return store.revisions.find((r) => r.policyId === policyId && r.id === revisionId);
  }

  async listExceptionsForPolicy(
    productId: ProductId,
    policyId: ArchitecturePolicyId
  ): Promise<readonly ArchitecturePolicyException[]> {
    const store = await this.loadStore(productId);
    return store.exceptions
      .filter((e) => e.policyId === policyId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  }

  async listExceptionsForProduct(
    productId: ProductId
  ): Promise<readonly ArchitecturePolicyException[]> {
    const store = await this.loadStore(productId);
    return [...store.exceptions].sort(
      (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)
    );
  }

  async findExceptionById(
    productId: ProductId,
    policyId: ArchitecturePolicyId,
    exceptionId: ArchitecturePolicyExceptionId
  ): Promise<ArchitecturePolicyException | undefined> {
    const store = await this.loadStore(productId);
    return store.exceptions.find((e) => e.policyId === policyId && e.id === exceptionId);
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
    return this.runExclusive(async () => {
      const store = await this.loadStore(input.policy.productId);
      const replayed = this.checkIdempotency<{
        readonly policy: ProductArchitecturePolicy;
        readonly revision: ArchitecturePolicyRevision;
      }>(store, input.idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }

      if (
        input.policy.lifecycleState === 'ACTIVE' &&
        store.policies.some((p) => p.lifecycleState === 'ACTIVE' && p.id !== input.policy.id)
      ) {
        throw new ArchitecturePolicyInvalidStateError(
          `Product '${input.policy.productId}' already has an ACTIVE architecture policy; archive it before creating a new one.`
        );
      }

      const nextPolicies = [
        ...store.policies.filter((p) => p.id !== input.policy.id),
        input.policy
      ];
      const nextRevisions = [
        ...store.revisions.filter((r) => r.id !== input.revision.id),
        input.revision
      ];
      const result = { policy: input.policy, revision: input.revision };
      const nextIdempotency = input.idempotency
        ? {
            ...store.idempotency,
            [idempotencyCompoundKey(input.idempotency)]: {
              requestDigest: input.idempotency.requestDigest,
              response: result
            }
          }
        : store.idempotency;

      await this.saveStore(input.policy.productId, {
        ...store,
        policies: nextPolicies,
        revisions: nextRevisions,
        idempotency: nextIdempotency
      });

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
    return this.runExclusive(async () => {
      const store = await this.loadStore(input.policy.productId);
      const replayed = this.checkIdempotency<{
        readonly policy: ProductArchitecturePolicy;
        readonly revision: ArchitecturePolicyRevision;
      }>(store, input.idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }

      const nextPolicies = [
        ...store.policies.filter((p) => p.id !== input.policy.id),
        input.policy
      ];
      const nextRevisions = [
        ...store.revisions.filter((r) => r.id !== input.revision.id),
        input.revision
      ];
      const result = { policy: input.policy, revision: input.revision };
      const nextIdempotency = input.idempotency
        ? {
            ...store.idempotency,
            [idempotencyCompoundKey(input.idempotency)]: {
              requestDigest: input.idempotency.requestDigest,
              response: result
            }
          }
        : store.idempotency;

      await this.saveStore(input.policy.productId, {
        ...store,
        policies: nextPolicies,
        revisions: nextRevisions,
        idempotency: nextIdempotency
      });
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
    return this.runExclusive(async () => {
      const store = await this.loadStore(input.policy.productId);
      const replayed = this.checkIdempotency<{
        readonly policy: ProductArchitecturePolicy;
        readonly revision: ArchitecturePolicyRevision;
      }>(store, input.idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }

      const replaceIds = new Set([input.approvedRevision.id]);
      if (input.supersededRevision) {
        replaceIds.add(input.supersededRevision.id);
      }

      const nextRevisions = [
        ...store.revisions.filter((r) => !replaceIds.has(r.id)),
        ...(input.supersededRevision ? [input.supersededRevision] : []),
        input.approvedRevision
      ];
      const nextPolicies = [
        ...store.policies.filter((p) => p.id !== input.policy.id),
        input.policy
      ];
      const result = { policy: input.policy, revision: input.approvedRevision };
      const nextIdempotency = input.idempotency
        ? {
            ...store.idempotency,
            [idempotencyCompoundKey(input.idempotency)]: {
              requestDigest: input.idempotency.requestDigest,
              response: result
            }
          }
        : store.idempotency;

      await this.saveStore(input.policy.productId, {
        ...store,
        policies: nextPolicies,
        revisions: nextRevisions,
        idempotency: nextIdempotency
      });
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
    return this.runExclusive(async () => {
      const store = await this.loadStore(input.policy.productId);
      const replayed = this.checkIdempotency<{
        readonly policy: ProductArchitecturePolicy;
      }>(store, input.idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }

      const archivedMap = new Map(input.archivedRevisions.map((r) => [r.id, r]));
      const nextRevisions = store.revisions.map((r) => archivedMap.get(r.id) ?? r);
      const nextPolicies = [
        ...store.policies.filter((p) => p.id !== input.policy.id),
        input.policy
      ];
      const result = { policy: input.policy };
      const nextIdempotency = input.idempotency
        ? {
            ...store.idempotency,
            [idempotencyCompoundKey(input.idempotency)]: {
              requestDigest: input.idempotency.requestDigest,
              response: result
            }
          }
        : store.idempotency;

      await this.saveStore(input.policy.productId, {
        ...store,
        policies: nextPolicies,
        revisions: nextRevisions,
        idempotency: nextIdempotency
      });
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
    return this.runExclusive(async () => {
      const store = await this.loadStore(input.exception.productId);
      const replayed = this.checkIdempotency<{
        readonly exception: ArchitecturePolicyException;
      }>(store, input.idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }

      const nextExceptions = [
        ...store.exceptions.filter((e) => e.id !== input.exception.id),
        input.exception
      ];
      const result = { exception: input.exception };
      const nextIdempotency = input.idempotency
        ? {
            ...store.idempotency,
            [idempotencyCompoundKey(input.idempotency)]: {
              requestDigest: input.idempotency.requestDigest,
              response: result
            }
          }
        : store.idempotency;

      await this.saveStore(input.exception.productId, {
        ...store,
        exceptions: nextExceptions,
        idempotency: nextIdempotency
      });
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
    return this.runExclusive(async () => {
      const store = await this.loadStore(productId);
      return this.checkIdempotency<T>(store, spec);
    });
  }

  async saveIdempotencyRecord(
    productId: ProductId,
    spec: ArchitecturePolicyIdempotencySpec,
    response: unknown
  ): Promise<void> {
    await this.runExclusive(async () => {
      const store = await this.loadStore(productId);
      const existing = this.checkIdempotency<unknown>(store, spec);
      if (existing !== undefined) {
        return;
      }
      await this.saveStore(productId, {
        ...store,
        idempotency: {
          ...store.idempotency,
          [idempotencyCompoundKey(spec)]: {
            requestDigest: spec.requestDigest,
            response
          }
        }
      });
    });
  }
}
