import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { apiClient, setActiveRequestScope } from '../../src/features/review/api/client';
import {
  listProducts,
  createProduct,
  renameProduct,
  archiveProduct,
  createInitiative,
  archiveInitiative
} from '../../src/features/products/api/productsApi';

describe('Products API & Scope Header Propagation', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    setActiveRequestScope(undefined);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    setActiveRequestScope(undefined);
  });

  it('propagates X-Product-Id and X-Initiative-Id headers when active scope is set', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true })
    } as Response);

    setActiveRequestScope({ productId: 'PROD-1', initiativeId: 'INIT-1' });
    await apiClient('/api/requirements/review-state', { baseUrl: 'http://test-server' });

    const [, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    const headers = new Headers(init.headers);
    expect(headers.get('X-Product-Id')).toBe('PROD-1');
    expect(headers.get('X-Initiative-Id')).toBe('INIT-1');

    setActiveRequestScope(undefined);
    await apiClient('/api/requirements/review-state', { baseUrl: 'http://test-server' });
    const [, init2] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[1];
    const headers2 = new Headers(init2.headers);
    expect(headers2.get('X-Product-Id')).toBeNull();
    expect(headers2.get('X-Initiative-Id')).toBeNull();
  });

  it('calls product and initiative management endpoints with parsed DTOs', async () => {
    const sampleProduct = {
      id: 'PROD-1',
      name: 'Alpha',
      slug: 'alpha',
      lifecycleState: 'ACTIVE',
      isLegacy: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      createdBy: 'operator-1',
      updatedAt: '2026-01-01T00:00:00.000Z'
    };
    const sampleInitiative = {
      id: 'INIT-1',
      productId: 'PROD-1',
      name: 'Init 1',
      slug: 'init-1',
      lifecycleState: 'ACTIVE',
      isLegacy: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      createdBy: 'operator-1',
      updatedAt: '2026-01-01T00:00:00.000Z'
    };

    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ products: [sampleProduct] })
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => sampleProduct
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ...sampleProduct, name: 'Alpha 2' })
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ...sampleProduct, lifecycleState: 'ARCHIVED' })
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => sampleInitiative
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ...sampleInitiative, lifecycleState: 'ARCHIVED' })
      } as Response);

    const listed = await listProducts();
    expect(listed.products).toHaveLength(1);

    const created = await createProduct({ name: 'Alpha', slug: 'alpha' });
    expect(created.id).toBe('PROD-1');

    const renamed = await renameProduct('PROD-1', { name: 'Alpha 2' });
    expect(renamed.name).toBe('Alpha 2');

    const archived = await archiveProduct('PROD-1', { rationale: 'Done' });
    expect(archived.lifecycleState).toBe('ARCHIVED');

    const init = await createInitiative('PROD-1', { name: 'Init 1', slug: 'init-1' });
    expect(init.id).toBe('INIT-1');

    const archivedInit = await archiveInitiative('PROD-1', 'INIT-1', { rationale: 'Done' });
    expect(archivedInit.lifecycleState).toBe('ARCHIVED');
  });
});
