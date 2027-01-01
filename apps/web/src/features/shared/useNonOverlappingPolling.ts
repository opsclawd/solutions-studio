import { useEffect, useRef, useState } from 'react';

export function formatElapsedDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}

export function useElapsedSeconds(active: boolean, startTimeMs?: number): number {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!active) {
      setElapsedSeconds(0);
      return;
    }
    const originMs = startTimeMs ?? Date.now();
    setElapsedSeconds(Math.max(0, Math.floor((Date.now() - originMs) / 1000)));
    const timer = setInterval(() => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - originMs) / 1000)));
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [active, startTimeMs]);

  return elapsedSeconds;
}

export interface NonOverlappingPollerOptions {
  readonly intervalMs?: number;
  readonly initialDelayMs?: number;
  readonly maxConsecutiveErrors?: number;
  readonly retryIntervalMs?: number;
  readonly poll: () => Promise<boolean | void> | boolean | void;
  readonly onError?: (error: unknown, consecutiveErrors: number) => void;
}

export interface NonOverlappingPollerHandle {
  stop: () => void;
  isStopped: () => boolean;
}

/**
 * Schedules a non-overlapping polling loop using recursive setTimeout after
 * each poll() settles, ensuring slow requests never stack or overlap.
 */
export function createNonOverlappingPoller(
  options: NonOverlappingPollerOptions
): NonOverlappingPollerHandle {
  const intervalMs = options.intervalMs ?? 2000;
  const initialDelayMs = options.initialDelayMs ?? intervalMs;
  const retryIntervalMs = options.retryIntervalMs ?? intervalMs;
  const maxConsecutiveErrors = options.maxConsecutiveErrors;

  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let consecutiveErrors = 0;

  const scheduleNext = (delayMs: number) => {
    if (stopped) return;
    timer = setTimeout(() => {
      void tick();
    }, delayMs);
  };

  const tick = async () => {
    if (stopped) return;
    let shouldContinue = true;
    let nextDelay = intervalMs;
    try {
      const result = await options.poll();
      consecutiveErrors = 0;
      if (result === false) {
        shouldContinue = false;
      }
    } catch (error) {
      consecutiveErrors += 1;
      options.onError?.(error, consecutiveErrors);
      if (maxConsecutiveErrors !== undefined && consecutiveErrors >= maxConsecutiveErrors) {
        shouldContinue = false;
      } else {
        nextDelay = retryIntervalMs;
      }
    }

    if (!stopped && shouldContinue) {
      scheduleNext(nextDelay);
    } else {
      stopped = true;
    }
  };

  scheduleNext(initialDelayMs);

  return {
    stop: () => {
      stopped = true;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    },
    isStopped: () => stopped
  };
}

export interface UseNonOverlappingPollingOptions extends NonOverlappingPollerOptions {
  readonly enabled: boolean;
}

export function useNonOverlappingPolling({
  enabled,
  intervalMs = 2000,
  initialDelayMs = intervalMs,
  maxConsecutiveErrors,
  retryIntervalMs,
  poll,
  onError
}: UseNonOverlappingPollingOptions): void {
  const pollRef = useRef(poll);
  const onErrorRef = useRef(onError);
  pollRef.current = poll;
  onErrorRef.current = onError;

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const handle = createNonOverlappingPoller({
      intervalMs,
      initialDelayMs,
      ...(maxConsecutiveErrors !== undefined ? { maxConsecutiveErrors } : {}),
      ...(retryIntervalMs !== undefined ? { retryIntervalMs } : {}),
      poll: () => pollRef.current(),
      onError: (err, count) => onErrorRef.current?.(err, count)
    });
    return () => {
      handle.stop();
    };
  }, [enabled, intervalMs, initialDelayMs, maxConsecutiveErrors, retryIntervalMs]);
}
