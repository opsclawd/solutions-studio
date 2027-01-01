import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createNonOverlappingPoller } from '../../src/features/shared/useNonOverlappingPolling';

describe('createNonOverlappingPoller', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('never overlaps slow poll requests and stops cleanly when stop() is called', async () => {
    let activeCalls = 0;
    let maxConcurrent = 0;
    let totalCalls = 0;

    const poller = createNonOverlappingPoller({
      initialDelayMs: 100,
      intervalMs: 100,
      poll: async () => {
        totalCalls += 1;
        activeCalls += 1;
        maxConcurrent = Math.max(maxConcurrent, activeCalls);
        await new Promise((resolve) => setTimeout(resolve, 250));
        activeCalls -= 1;
      }
    });

    // Trigger first poll at 100ms
    await vi.advanceTimersByTimeAsync(100);
    expect(totalCalls).toBe(1);
    expect(activeCalls).toBe(1);

    // Advance 200ms while first poll is still in-flight (250ms total): must NOT start a second poll
    await vi.advanceTimersByTimeAsync(200);
    expect(totalCalls).toBe(1);
    expect(maxConcurrent).toBe(1);

    // Finish first poll (+50ms) and wait interval (100ms) -> second poll starts
    await vi.advanceTimersByTimeAsync(150);
    expect(totalCalls).toBe(2);
    expect(maxConcurrent).toBe(1);

    poller.stop();
    expect(poller.isStopped()).toBe(true);

    await vi.advanceTimersByTimeAsync(1000);
    expect(totalCalls).toBe(2);
  });

  it('stops polling when poll returns false or maxConsecutiveErrors is reached', async () => {
    let count = 0;
    const poller1 = createNonOverlappingPoller({
      initialDelayMs: 50,
      intervalMs: 50,
      poll: async () => {
        count += 1;
        return count < 2;
      }
    });

    await vi.advanceTimersByTimeAsync(500);
    expect(count).toBe(2);
    expect(poller1.isStopped()).toBe(true);

    let errorCount = 0;
    const poller2 = createNonOverlappingPoller({
      initialDelayMs: 50,
      intervalMs: 50,
      retryIntervalMs: 50,
      maxConsecutiveErrors: 3,
      poll: async () => {
        throw new Error('network error');
      },
      onError: (_err, n) => {
        errorCount = n;
      }
    });

    await vi.advanceTimersByTimeAsync(500);
    expect(errorCount).toBe(3);
    expect(poller2.isStopped()).toBe(true);
  });
});
