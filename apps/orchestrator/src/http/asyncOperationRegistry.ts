import { randomUUID } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import type { AsyncOperationDto } from '@solutions-studio/contracts';
import type {
  AsyncOperationRecord,
  CompleteAsyncOperationParams,
  FailAsyncOperationParams,
  IAsyncOperationStore
} from '../application/ports/persistence/IAsyncOperationStore.js';
import {
  redactSecretsText,
  sanitizeAsyncOperationPayload
} from '../application/ports/observability/RedactionUtils.js';

export const DEFAULT_ASYNC_OPERATION_TTL_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_ASYNC_OPERATION_CLEANUP_INTERVAL_MS = 15 * 60 * 1000;

function resolveEnvTtlMs(): number | undefined {
  const raw = process.env.ASYNC_OPERATION_TTL_MS;
  if (!raw) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export class InMemoryAsyncOperationStore implements IAsyncOperationStore {
  private readonly records = new Map<string, AsyncOperationRecord>();

  constructor(private readonly maxEntries = 250) {}

  async create(record: AsyncOperationRecord): Promise<void> {
    this.records.set(record.operationId, record);
    if (this.records.size > this.maxEntries) {
      const oldestKey = this.records.keys().next().value;
      if (oldestKey) {
        this.records.delete(oldestKey);
      }
    }
  }

  async complete(params: CompleteAsyncOperationParams): Promise<void> {
    const existing = this.records.get(params.operationId);
    if (!existing) return;
    this.records.set(params.operationId, {
      operationId: existing.operationId,
      productId: existing.productId,
      kind: existing.kind,
      status: 'succeeded',
      startedAt: existing.startedAt,
      finishedAt: params.finishedAt,
      expiresAt: params.expiresAt,
      ...(params.result !== undefined ? { result: params.result } : {})
    });
  }

  async fail(params: FailAsyncOperationParams): Promise<void> {
    const existing = this.records.get(params.operationId);
    if (!existing) return;
    this.records.set(params.operationId, {
      operationId: existing.operationId,
      productId: existing.productId,
      kind: existing.kind,
      status: 'failed',
      startedAt: existing.startedAt,
      finishedAt: params.finishedAt,
      expiresAt: params.expiresAt,
      error: params.error
    });
  }

  async get(
    operationId: string,
    productId: string,
    now: Date = new Date()
  ): Promise<AsyncOperationRecord | undefined> {
    const record = this.records.get(operationId);
    if (!record || record.productId !== productId) {
      return undefined;
    }
    if (Date.parse(record.expiresAt) <= now.getTime()) {
      this.records.delete(operationId);
      return undefined;
    }
    return record;
  }

  async purgeExpired(now: Date = new Date()): Promise<number> {
    const nowMs = now.getTime();
    let purged = 0;
    for (const [operationId, record] of this.records.entries()) {
      if (Date.parse(record.expiresAt) <= nowMs) {
        this.records.delete(operationId);
        purged += 1;
      }
    }
    return purged;
  }
}

export function isAsyncOperationRequested(request: FastifyRequest): boolean {
  const headerRaw = request.headers['x-async-operation'];
  const headerVal = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw;
  if (typeof headerVal === 'string' && headerVal.trim().toLowerCase() === 'true') {
    return true;
  }

  const query = request.query as Record<string, unknown> | undefined;
  if (query && (query.async === 'true' || query.async === true)) {
    return true;
  }

  const body = request.body as Record<string, unknown> | undefined;
  if (body && body.async === true) {
    return true;
  }

  return false;
}

export interface AsyncOperationRegistryOptions {
  readonly store?: IAsyncOperationStore;
  readonly ttlMs?: number;
  readonly cleanupIntervalMs?: number;
  readonly maxEntries?: number;
  readonly clock?: () => Date;
}

export class AsyncOperationRegistry {
  private readonly store: IAsyncOperationStore;
  private readonly ttlMs: number;
  private readonly cleanupIntervalMs: number;
  private readonly clock: () => Date;
  private cleanupTimer: ReturnType<typeof setInterval> | undefined;

  constructor(optionsOrMaxEntries: AsyncOperationRegistryOptions | number = {}) {
    const options: AsyncOperationRegistryOptions =
      typeof optionsOrMaxEntries === 'number'
        ? { maxEntries: optionsOrMaxEntries }
        : optionsOrMaxEntries;

    this.store = options.store ?? new InMemoryAsyncOperationStore(options.maxEntries ?? 250);
    this.ttlMs = options.ttlMs ?? resolveEnvTtlMs() ?? DEFAULT_ASYNC_OPERATION_TTL_MS;
    this.cleanupIntervalMs =
      options.cleanupIntervalMs ?? DEFAULT_ASYNC_OPERATION_CLEANUP_INTERVAL_MS;
    this.clock = options.clock ?? (() => new Date());
  }

  async start<T>(params: {
    readonly productId: string;
    readonly kind: string;
    readonly run: () => Promise<T>;
  }): Promise<AsyncOperationDto> {
    const operationId = `aop-${randomUUID()}`;
    const now = this.clock();
    const startedAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + this.ttlMs).toISOString();

    const record: AsyncOperationRecord = {
      operationId,
      productId: params.productId,
      kind: params.kind,
      status: 'running',
      startedAt,
      expiresAt
    };

    await this.store.create(record);

    void Promise.resolve()
      .then(() => params.run())
      .then(async (result) => {
        const finishedDate = this.clock();
        const finishedAt = finishedDate.toISOString();
        const nextExpiresAt = new Date(finishedDate.getTime() + this.ttlMs).toISOString();
        const sanitizedResult = sanitizeAsyncOperationPayload(result);
        try {
          await this.store.complete({
            operationId,
            finishedAt,
            expiresAt: nextExpiresAt,
            result: sanitizedResult
          });
        } catch (persistErr) {
          console.error(
            JSON.stringify({
              timestamp: finishedAt,
              level: 'error',
              event: 'async_operation.persist_complete_failed',
              operationId,
              productId: params.productId,
              kind: params.kind,
              error: redactSecretsText(
                persistErr instanceof Error ? persistErr.message : String(persistErr)
              )
            })
          );
        }
      })
      .catch(async (err: unknown) => {
        const finishedDate = this.clock();
        const finishedAt = finishedDate.toISOString();
        const nextExpiresAt = new Date(finishedDate.getTime() + this.ttlMs).toISOString();
        const sanitizedError = redactSecretsText(err instanceof Error ? err.message : String(err));
        console.error(
          JSON.stringify({
            timestamp: finishedAt,
            level: 'error',
            event: 'async_operation.failed',
            operationId,
            productId: params.productId,
            kind: params.kind,
            error: sanitizedError
          })
        );
        try {
          await this.store.fail({
            operationId,
            finishedAt,
            expiresAt: nextExpiresAt,
            error: sanitizedError
          });
        } catch (persistErr) {
          console.error(
            JSON.stringify({
              timestamp: finishedAt,
              level: 'error',
              event: 'async_operation.persist_fail_failed',
              operationId,
              productId: params.productId,
              kind: params.kind,
              error: redactSecretsText(
                persistErr instanceof Error ? persistErr.message : String(persistErr)
              )
            })
          );
        }
      });

    return this.toDto(record);
  }

  async get(operationId: string, productId: string): Promise<AsyncOperationDto | undefined> {
    const record = await this.store.get(operationId, productId, this.clock());
    return record ? this.toDto(record) : undefined;
  }

  async purgeExpired(): Promise<number> {
    return this.store.purgeExpired(this.clock());
  }

  startCleanupTimer(): void {
    if (this.cleanupTimer || this.cleanupIntervalMs <= 0) {
      return;
    }
    this.cleanupTimer = setInterval(() => {
      void this.purgeExpired().catch((err: unknown) => {
        console.error(
          JSON.stringify({
            timestamp: this.clock().toISOString(),
            level: 'error',
            event: 'async_operation.purge_failed',
            error: redactSecretsText(err instanceof Error ? err.message : String(err))
          })
        );
      });
    }, this.cleanupIntervalMs);
    this.cleanupTimer.unref?.();
  }

  stopCleanupTimer(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = undefined;
    }
  }

  private toDto(record: AsyncOperationRecord): AsyncOperationDto {
    return {
      operationId: record.operationId,
      productId: record.productId,
      kind: record.kind,
      status: record.status,
      startedAt: record.startedAt,
      ...(record.finishedAt ? { finishedAt: record.finishedAt } : {}),
      ...(record.error ? { error: record.error } : {}),
      ...(record.status === 'succeeded' && record.result !== undefined
        ? { result: record.result }
        : {})
    };
  }
}
