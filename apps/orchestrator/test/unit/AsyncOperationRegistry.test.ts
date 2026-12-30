import { describe, expect, it } from 'vitest';
import { AsyncOperationRegistry } from '../../src/http/asyncOperationRegistry.js';

describe('AsyncOperationRegistry', () => {
  it('starts an async operation, records succeeded result, and enforces product isolation', async () => {
    const registry = new AsyncOperationRegistry();
    let resolveWork!: (val: { readonly ok: boolean }) => void;
    const workPromise = new Promise<{ readonly ok: boolean }>((resolve) => {
      resolveWork = resolve;
    });

    const started = registry.start({
      productId: 'prod-1',
      kind: 'epic.shared-solution-design.compile',
      run: () => workPromise
    });

    expect(started.status).toBe('running');
    expect(started.productId).toBe('prod-1');
    expect(started.kind).toBe('epic.shared-solution-design.compile');

    // Cross-product read is blocked
    expect(registry.get(started.operationId, 'prod-2')).toBeUndefined();
    expect(registry.get(started.operationId, 'prod-1')?.status).toBe('running');

    resolveWork({ ok: true });
    await new Promise((r) => setTimeout(r, 20));

    const completed = registry.get(started.operationId, 'prod-1');
    expect(completed?.status).toBe('succeeded');
    expect(completed?.finishedAt).toBeTruthy();
    expect(completed?.result).toEqual({ ok: true });
  });

  it('captures failure error message cleanly without unhandled rejection', async () => {
    const registry = new AsyncOperationRegistry();
    const started = registry.start({
      productId: 'prod-1',
      kind: 'epic.story-set.compile',
      run: async () => {
        throw new Error('Upstream generation timed out');
      }
    });

    await new Promise((r) => setTimeout(r, 20));

    const failed = registry.get(started.operationId, 'prod-1');
    expect(failed?.status).toBe('failed');
    expect(failed?.error).toBe('Upstream generation timed out');
    expect(failed?.finishedAt).toBeTruthy();
  });

  it('evicts oldest entries beyond maxEntries bound', () => {
    const registry = new AsyncOperationRegistry(2);
    const op1 = registry.start({ productId: 'prod-1', kind: 'k1', run: async () => 1 });
    const op2 = registry.start({ productId: 'prod-1', kind: 'k2', run: async () => 2 });
    const op3 = registry.start({ productId: 'prod-1', kind: 'k3', run: async () => 3 });

    expect(registry.get(op1.operationId, 'prod-1')).toBeUndefined();
    expect(registry.get(op2.operationId, 'prod-1')).toBeDefined();
    expect(registry.get(op3.operationId, 'prod-1')).toBeDefined();
  });
});
