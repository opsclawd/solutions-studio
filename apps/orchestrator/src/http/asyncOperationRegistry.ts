import { randomUUID } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import type { AsyncOperationDto } from '@solutions-studio/contracts';

interface MutableAsyncOperationRecord {
  readonly operationId: string;
  readonly productId: string;
  readonly kind: string;
  status: 'running' | 'succeeded' | 'failed';
  readonly startedAt: string;
  finishedAt?: string;
  error?: string;
  result?: unknown;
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

export class AsyncOperationRegistry {
  private readonly records = new Map<string, MutableAsyncOperationRecord>();
  private readonly maxEntries: number;

  constructor(maxEntries = 250) {
    this.maxEntries = maxEntries;
  }

  start<T>(params: {
    readonly productId: string;
    readonly kind: string;
    readonly run: () => Promise<T>;
  }): AsyncOperationDto {
    const operationId = `aop-${randomUUID()}`;
    const record: MutableAsyncOperationRecord = {
      operationId,
      productId: params.productId,
      kind: params.kind,
      status: 'running',
      startedAt: new Date().toISOString()
    };

    this.records.set(operationId, record);
    if (this.records.size > this.maxEntries) {
      const oldestKey = this.records.keys().next().value;
      if (oldestKey) {
        this.records.delete(oldestKey);
      }
    }

    void Promise.resolve()
      .then(() => params.run())
      .then((result) => {
        record.status = 'succeeded';
        record.finishedAt = new Date().toISOString();
        record.result = result;
      })
      .catch((err: unknown) => {
        record.status = 'failed';
        record.finishedAt = new Date().toISOString();
        record.error = err instanceof Error ? err.message : String(err);
        console.error(
          JSON.stringify({
            timestamp: record.finishedAt,
            level: 'error',
            event: 'async_operation.failed',
            operationId: record.operationId,
            productId: record.productId,
            kind: record.kind,
            error: record.error
          })
        );
      });

    return this.toDto(record);
  }

  get(operationId: string, productId: string): AsyncOperationDto | undefined {
    const record = this.records.get(operationId);
    if (!record || record.productId !== productId) {
      return undefined;
    }
    return this.toDto(record);
  }

  private toDto(record: MutableAsyncOperationRecord): AsyncOperationDto {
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
