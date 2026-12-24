import { afterEach, describe, expect, it } from 'vitest';
import {
  buildScopedWorkflowUrl,
  parseScopedWorkflowParams
} from '../../src/features/workflow/routes';
import {
  clearPersistedFounderScope,
  loadPersistedFounderScope,
  savePersistedFounderScope
} from '../../src/features/workflow/sessionState';

describe('workflow routes and session state', () => {
  afterEach(() => {
    clearPersistedFounderScope();
  });

  it('builds and parses canonical scoped workflow URLs', () => {
    const url = buildScopedWorkflowUrl('/epic', {
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      jobId: 'job-1',
      stage: 'architecture'
    });
    expect(url).toBe(
      '/epic?productId=prod-1&initiativeId=init-1&candidateId=cand-1&jobId=job-1&stage=architecture'
    );

    const parsed = parseScopedWorkflowParams(new URLSearchParams(url.split('?')[1]));
    expect(parsed.productId).toBe('prod-1');
    expect(parsed.initiativeId).toBe('init-1');
    expect(parsed.candidateId).toBe('cand-1');
    expect(parsed.jobId).toBe('job-1');
    expect(parsed.stage).toBe('architecture');
  });

  it('persists and clears founder scope safely when storage is available', () => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => {
            store.set(k, v);
          },
          removeItem: (k: string) => {
            store.delete(k);
          }
        }
      },
      configurable: true
    });

    savePersistedFounderScope({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      jobId: 'job-1'
    });
    expect(loadPersistedFounderScope()).toEqual({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      jobId: 'job-1'
    });

    clearPersistedFounderScope();
    expect(loadPersistedFounderScope()).toBeUndefined();
  });
});
