import { useCallback, useEffect, useRef, useState } from 'react';
import type { AsyncOperationDto } from '@solutions-studio/contracts';
import { apiClient, type RequestScopeHeaders } from '../review/api/client';
import { createNonOverlappingPoller, formatElapsedDuration } from './useNonOverlappingPolling';

export function isAsyncOperationDto(value: unknown): value is AsyncOperationDto {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.operationId === 'string' &&
    typeof candidate.kind === 'string' &&
    (candidate.status === 'running' ||
      candidate.status === 'succeeded' ||
      candidate.status === 'failed')
  );
}

export function formatAsyncElapsed(totalSeconds: number): string {
  return formatElapsedDuration(totalSeconds * 1000);
}

export async function runAsyncOperationRequest<T>(params: {
  readonly path: string;
  readonly body?: unknown;
  readonly productId?: string;
  readonly baseUrl?: string;
  readonly scope?: RequestScopeHeaders;
  readonly onTick?: (elapsedSeconds: number) => void;
  readonly signal?: AbortSignal;
}): Promise<T> {
  const startedMs = Date.now();
  const initial = await apiClient<T | AsyncOperationDto>(params.path, {
    method: 'POST',
    headers: { 'X-Async-Operation': 'true' },
    body: JSON.stringify(params.body ?? {}),
    ...(params.baseUrl !== undefined ? { baseUrl: params.baseUrl } : {}),
    ...(params.scope
      ? { scope: params.scope }
      : params.productId
        ? { scope: { productId: params.productId } }
        : {})
  });

  if (!isAsyncOperationDto(initial)) {
    return initial;
  }
  if (initial.status === 'succeeded') {
    return initial.result as T;
  }
  if (initial.status === 'failed') {
    throw new Error(initial.error ?? `Async operation '${initial.kind}' failed`);
  }

  const pollPath = params.productId
    ? `/api/products/${encodeURIComponent(params.productId)}/async-operations/${encodeURIComponent(initial.operationId)}`
    : `/api/async-operations/${encodeURIComponent(initial.operationId)}`;

  return new Promise<T>((resolve, reject) => {
    let poller: ReturnType<typeof createNonOverlappingPoller> | null = null;
    let tickTimer: ReturnType<typeof setInterval> | null = null;
    let settled = false;

    const cleanup = () => {
      poller?.stop();
      poller = null;
      if (tickTimer) {
        clearInterval(tickTimer);
        tickTimer = null;
      }
      params.signal?.removeEventListener('abort', handleAbort);
    };

    const handleAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new DOMException('Operation aborted', 'AbortError'));
    };

    if (params.signal?.aborted) {
      handleAbort();
      return;
    }
    params.signal?.addEventListener('abort', handleAbort, { once: true });

    if (params.onTick) {
      tickTimer = setInterval(() => {
        if (!settled) {
          params.onTick?.(Math.floor((Date.now() - startedMs) / 1000));
        }
      }, 1000);
    }

    poller = createNonOverlappingPoller({
      initialDelayMs: 350,
      intervalMs: 2000,
      retryIntervalMs: 2500,
      maxConsecutiveErrors: 3,
      poll: async () => {
        if (settled) return false;
        const op = await apiClient<AsyncOperationDto>(pollPath, {
          method: 'GET',
          ...(params.baseUrl !== undefined ? { baseUrl: params.baseUrl } : {}),
          ...(params.scope
            ? { scope: params.scope }
            : params.productId
              ? { scope: { productId: params.productId } }
              : {})
        });
        if (settled) return false;

        if (op.status === 'succeeded') {
          settled = true;
          cleanup();
          resolve(op.result as T);
          return false;
        }
        if (op.status === 'failed') {
          settled = true;
          cleanup();
          reject(new Error(op.error ?? `Async operation '${op.kind}' failed`));
          return false;
        }
        return true;
      },
      onError: (err, consecutiveErrors) => {
        if (!settled && consecutiveErrors >= 3) {
          settled = true;
          cleanup();
          reject(
            err instanceof Error ? err : new Error('Lost connection while polling async operation')
          );
        }
      }
    });
  });
}

export function useAsyncOperationState() {
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const execute = useCallback(
    async <T>(
      label: string,
      fn: (helpers: {
        readonly onTick: (elapsed: number) => void;
        readonly signal: AbortSignal;
      }) => Promise<T>
    ): Promise<T> => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setStatusMessage(label);
      setElapsedSeconds(0);
      try {
        return await fn({
          onTick: (sec) => setElapsedSeconds(sec),
          signal: controller.signal
        });
      } finally {
        if (abortRef.current === controller) {
          setStatusMessage(null);
          setElapsedSeconds(0);
        }
      }
    },
    []
  );

  return {
    statusMessage,
    elapsedSeconds,
    isRunning: statusMessage !== null,
    execute
  };
}
