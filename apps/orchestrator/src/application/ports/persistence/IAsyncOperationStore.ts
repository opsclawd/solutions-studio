export type AsyncOperationStatus = 'running' | 'succeeded' | 'failed';

export interface AsyncOperationRecord {
  readonly operationId: string;
  readonly productId: string;
  readonly kind: string;
  readonly status: AsyncOperationStatus;
  readonly startedAt: string;
  readonly finishedAt?: string;
  readonly expiresAt: string;
  readonly error?: string;
  readonly result?: unknown;
}

export interface CompleteAsyncOperationParams {
  readonly operationId: string;
  readonly finishedAt: string;
  readonly expiresAt: string;
  readonly result?: unknown;
}

export interface FailAsyncOperationParams {
  readonly operationId: string;
  readonly finishedAt: string;
  readonly expiresAt: string;
  readonly error: string;
}

export interface IAsyncOperationStore {
  create(record: AsyncOperationRecord): Promise<void>;
  complete(params: CompleteAsyncOperationParams): Promise<void>;
  fail(params: FailAsyncOperationParams): Promise<void>;
  get(
    operationId: string,
    productId: string,
    now?: Date
  ): Promise<AsyncOperationRecord | undefined>;
  purgeExpired(now?: Date): Promise<number>;
}
