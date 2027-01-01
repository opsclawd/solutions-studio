import type {
  AsyncOperationRecord,
  AsyncOperationStatus,
  CompleteAsyncOperationParams,
  FailAsyncOperationParams,
  IAsyncOperationStore
} from '../../../application/ports/persistence/IAsyncOperationStore.js';
import type {
  ISqlDatabaseClient,
  QueryResultRow
} from '../../../application/ports/persistence/ISqlDatabaseClient.js';

interface AsyncOperationRow extends QueryResultRow {
  readonly operation_id: string;
  readonly product_id: string;
  readonly kind: string;
  readonly status: AsyncOperationStatus;
  readonly started_at: Date | string;
  readonly finished_at: Date | string | null;
  readonly expires_at: Date | string;
  readonly error_message: string | null;
  readonly result_json: unknown;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function parseJsonColumn(raw: unknown): unknown {
  if (raw === null || raw === undefined) {
    return undefined;
  }
  if (typeof raw === 'string') {
    return JSON.parse(raw) as unknown;
  }
  return raw;
}

function serializeResultJson(result: unknown): string | null {
  if (result === undefined) {
    return null;
  }
  const serialized = JSON.stringify(result);
  return serialized === undefined ? null : serialized;
}

export class PostgresAsyncOperationStore implements IAsyncOperationStore {
  constructor(private readonly db: ISqlDatabaseClient) {}

  async create(record: AsyncOperationRecord): Promise<void> {
    await this.db.query(
      `INSERT INTO async_operations (
        operation_id,
        product_id,
        kind,
        status,
        started_at,
        finished_at,
        expires_at,
        error_message,
        result_json
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
      [
        record.operationId,
        record.productId,
        record.kind,
        record.status,
        record.startedAt,
        record.finishedAt ?? null,
        record.expiresAt,
        record.error ?? null,
        serializeResultJson(record.result)
      ]
    );
  }

  async complete(params: CompleteAsyncOperationParams): Promise<void> {
    await this.db.query(
      `UPDATE async_operations
       SET status = 'succeeded',
           finished_at = $2,
           expires_at = $3,
           error_message = NULL,
           result_json = $4::jsonb,
           updated_at = NOW()
       WHERE operation_id = $1`,
      [params.operationId, params.finishedAt, params.expiresAt, serializeResultJson(params.result)]
    );
  }

  async fail(params: FailAsyncOperationParams): Promise<void> {
    await this.db.query(
      `UPDATE async_operations
       SET status = 'failed',
           finished_at = $2,
           expires_at = $3,
           error_message = $4,
           result_json = NULL,
           updated_at = NOW()
       WHERE operation_id = $1`,
      [params.operationId, params.finishedAt, params.expiresAt, params.error]
    );
  }

  async get(
    operationId: string,
    productId: string,
    now: Date = new Date()
  ): Promise<AsyncOperationRecord | undefined> {
    const res = await this.db.query<AsyncOperationRow>(
      `SELECT operation_id,
              product_id,
              kind,
              status,
              started_at,
              finished_at,
              expires_at,
              error_message,
              result_json
       FROM async_operations
       WHERE operation_id = $1
         AND product_id = $2
         AND expires_at > $3
       LIMIT 1`,
      [operationId, productId, now.toISOString()]
    );

    const row = res.rows[0];
    if (!row) {
      return undefined;
    }

    const parsedResult = parseJsonColumn(row.result_json);

    return {
      operationId: row.operation_id,
      productId: row.product_id,
      kind: row.kind,
      status: row.status,
      startedAt: toIsoString(row.started_at),
      ...(row.finished_at !== null ? { finishedAt: toIsoString(row.finished_at) } : {}),
      expiresAt: toIsoString(row.expires_at),
      ...(row.error_message !== null ? { error: row.error_message } : {}),
      ...(parsedResult !== undefined ? { result: parsedResult } : {})
    };
  }

  async purgeExpired(now: Date = new Date()): Promise<number> {
    const res = await this.db.query(`DELETE FROM async_operations WHERE expires_at <= $1`, [
      now.toISOString()
    ]);
    return res.rowCount;
  }
}
