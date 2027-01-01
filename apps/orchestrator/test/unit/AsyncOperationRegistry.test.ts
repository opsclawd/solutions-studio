import { describe, expect, it } from 'vitest';
import { sanitizeAsyncOperationPayload } from '../../src/application/ports/observability/RedactionUtils.js';
import { AsyncOperationRegistry } from '../../src/http/asyncOperationRegistry.js';

describe('AsyncOperationRegistry', () => {
  it('starts an async operation, records succeeded result, and enforces product isolation', async () => {
    const registry = new AsyncOperationRegistry();
    let resolveWork!: (val: { readonly ok: boolean }) => void;
    const workPromise = new Promise<{ readonly ok: boolean }>((resolve) => {
      resolveWork = resolve;
    });

    const started = await registry.start({
      productId: 'prod-1',
      kind: 'epic.shared-solution-design.compile',
      run: () => workPromise
    });

    expect(started.status).toBe('running');
    expect(started.productId).toBe('prod-1');
    expect(started.kind).toBe('epic.shared-solution-design.compile');

    // Cross-product read is blocked
    expect(await registry.get(started.operationId, 'prod-2')).toBeUndefined();
    expect((await registry.get(started.operationId, 'prod-1'))?.status).toBe('running');

    resolveWork({ ok: true });
    await new Promise((r) => setTimeout(r, 20));

    const completed = await registry.get(started.operationId, 'prod-1');
    expect(completed?.status).toBe('succeeded');
    expect(completed?.finishedAt).toBeTruthy();
    expect(completed?.result).toEqual({ ok: true });
  });

  it('captures failure error message cleanly and redacts secrets without unhandled rejection', async () => {
    const registry = new AsyncOperationRegistry();
    const started = await registry.start({
      productId: 'prod-1',
      kind: 'epic.story-set.compile',
      run: async () => {
        throw new Error(
          'Upstream failed with Bearer secret-token-12345 and sk-1234567890abcdef1234'
        );
      }
    });

    await new Promise((r) => setTimeout(r, 20));

    const failed = await registry.get(started.operationId, 'prod-1');
    expect(failed?.status).toBe('failed');
    expect(failed?.error).toContain('Bearer [REDACTED]');
    expect(failed?.error).toContain('[REDACTED_KEY]');
    expect(failed?.error).not.toContain('secret-token-12345');
    expect(failed?.finishedAt).toBeTruthy();
  });

  it('redacts sensitive credential fields in persisted result payloads while preserving benign emails', async () => {
    const registry = new AsyncOperationRegistry();
    const started = await registry.start({
      productId: 'prod-1',
      kind: 'repository.snapshot.capture',
      run: async () => ({
        authorEmail: 'founder@example.com',
        authorization: 'Bearer top-secret',
        nested: {
          apiKey: 'AIzaSyDummyKey12345678901234567890',
          url: 'https://user:supersecret@github.com/org/repo.git'
        }
      })
    });

    await new Promise((r) => setTimeout(r, 20));

    const completed = await registry.get(started.operationId, 'prod-1');
    expect(completed?.status).toBe('succeeded');
    expect(completed?.result).toEqual({
      authorEmail: 'founder@example.com',
      authorization: '[REDACTED]',
      nested: {
        apiKey: '[REDACTED]',
        url: 'https://user:[REDACTED]@github.com/org/repo.git'
      }
    });
  });

  it('evicts oldest entries beyond maxEntries bound', async () => {
    const registry = new AsyncOperationRegistry(2);
    const op1 = await registry.start({ productId: 'prod-1', kind: 'k1', run: async () => 1 });
    const op2 = await registry.start({ productId: 'prod-1', kind: 'k2', run: async () => 2 });
    const op3 = await registry.start({ productId: 'prod-1', kind: 'k3', run: async () => 3 });

    expect(await registry.get(op1.operationId, 'prod-1')).toBeUndefined();
    expect(await registry.get(op2.operationId, 'prod-1')).toBeDefined();
    expect(await registry.get(op3.operationId, 'prod-1')).toBeDefined();
  });

  it('expires operations after TTL and purges expired entries', async () => {
    let nowMs = Date.parse('2027-01-01T00:00:00.000Z');
    const registry = new AsyncOperationRegistry({
      ttlMs: 1000,
      clock: () => new Date(nowMs)
    });

    const op = await registry.start({
      productId: 'prod-1',
      kind: 'k1',
      run: async () => ({ done: true })
    });
    await new Promise((r) => setTimeout(r, 20));
    expect((await registry.get(op.operationId, 'prod-1'))?.status).toBe('succeeded');

    nowMs += 2000;
    expect(await registry.purgeExpired()).toBe(1);
    expect(await registry.get(op.operationId, 'prod-1')).toBeUndefined();
  });

  it('preserves shared non-circular references while replacing true cycles with [CIRCULAR]', () => {
    const sharedObj = { id: '1', token: 'secret-value' };
    const sharedArr = ['alpha', 'Bearer secret-token-12345'];
    const dagPayload = {
      first: sharedObj,
      second: sharedObj,
      itemsA: sharedArr,
      itemsB: sharedArr
    };

    expect(sanitizeAsyncOperationPayload(dagPayload)).toEqual({
      first: { id: '1', token: '[REDACTED]' },
      second: { id: '1', token: '[REDACTED]' },
      itemsA: ['alpha', 'Bearer [REDACTED]'],
      itemsB: ['alpha', 'Bearer [REDACTED]']
    });

    const cyclic: Record<string, unknown> = { name: 'root' };
    cyclic.self = cyclic;

    expect(sanitizeAsyncOperationPayload(cyclic)).toEqual({
      name: 'root',
      self: '[CIRCULAR]'
    });
  });
});
