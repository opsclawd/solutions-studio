import { createHash } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import type {
  ISqlValidatorGateway,
  SqlValidationResult
} from '../../application/ports/validation/ISqlValidatorGateway.js';

const MAX_VALIDATION_CACHE_ENTRIES = 128;

export class PGliteSqlValidatorAdapter implements ISqlValidatorGateway {
  private readonly validationCache = new Map<string, SqlValidationResult>();
  private readonly inFlightValidations = new Map<string, Promise<SqlValidationResult>>();

  async validate(sqlCode: string): Promise<SqlValidationResult> {
    const trimmed = sqlCode.trim();
    if (!trimmed) {
      return {
        isValid: false,
        errorMessage: 'SQL script cannot be empty.'
      };
    }

    const cacheKey = createHash('sha256').update(trimmed).digest('hex');
    const cached = this.validationCache.get(cacheKey);
    if (cached) {
      // Refresh LRU recency
      this.validationCache.delete(cacheKey);
      this.validationCache.set(cacheKey, cached);
      return cached;
    }

    const existingInFlight = this.inFlightValidations.get(cacheKey);
    if (existingInFlight) {
      return existingInFlight;
    }

    const promise = this.runPGliteValidation(trimmed)
      .then((result) => {
        if (this.validationCache.size >= MAX_VALIDATION_CACHE_ENTRIES) {
          const oldestKey = this.validationCache.keys().next().value;
          if (oldestKey !== undefined) {
            this.validationCache.delete(oldestKey);
          }
        }
        this.validationCache.set(cacheKey, result);
        return result;
      })
      .finally(() => {
        if (this.inFlightValidations.get(cacheKey) === promise) {
          this.inFlightValidations.delete(cacheKey);
        }
      });

    this.inFlightValidations.set(cacheKey, promise);
    return promise;
  }

  private async runPGliteValidation(trimmed: string): Promise<SqlValidationResult> {
    let db: PGlite | undefined;
    try {
      db = new PGlite();
      await db.exec(trimmed);
      return { isValid: true };
    } catch (err: unknown) {
      const error = err as {
        message?: string;
        line?: number;
        position?: number | string;
        detail?: string;
        hint?: string;
      };

      const message = error.message ?? String(err);
      const positionNum =
        typeof error.position === 'number'
          ? error.position
          : typeof error.position === 'string'
            ? parseInt(error.position, 10)
            : undefined;

      let calculatedLine: number | undefined;
      if (positionNum && positionNum > 0) {
        calculatedLine = trimmed.slice(0, positionNum - 1).split('\n').length;
      }

      return {
        isValid: false,
        errorMessage: message,
        errorDetails: {
          message,
          line: calculatedLine ?? (typeof error.line === 'number' ? error.line : undefined),
          position: positionNum
        }
      };
    } finally {
      if (db) {
        try {
          await db.close();
        } catch {
          // Ignore close errors
        }
      }
    }
  }
}
