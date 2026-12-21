import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { composeOrchestratorHttpServer } from '../../../src/http/composition.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemObjectStore } from '../../../src/infrastructure/persistence/object-store/FilesystemObjectStore.js';
import { TestAuthenticator } from '../../../src/infrastructure/identity/TestAuthenticator.js';
import type { FetchLike } from '../../../src/infrastructure/repository/GitHubRepositoryReaderAdapter.js';

const SHA_1 = '1111111111111111111111111111111111111111';
const SHA_2 = '2222222222222222222222222222222222222222';

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers }
  });
}

describe('HTTP API: Read-only Repository Registration & Initiative Selection', () => {
  let tempDir: string;
  let server: FastifyInstance;
  let mockMode: 'ok' | 'sha2' | 'rate_limit' | 'identity_mismatch' | 'denied';

  beforeEach(async () => {
    mockMode = 'ok';
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'http-repos-test-'));
    const repo = new FilesystemRequirementsRepository({
      baseDir: tempDir,
      objectStore: new FilesystemObjectStore({ baseDir: path.join(tempDir, 'blobs') })
    });

    const fetchImpl: FetchLike = async (input) => {
      const url = String(input);
      if (mockMode === 'rate_limit') {
        return jsonResponse({ message: 'rate limit' }, 429, { 'retry-after': '30' });
      }
      if (mockMode === 'denied') {
        return jsonResponse({ message: 'forbidden' }, 403);
      }
      if (url.includes('/repos/acme/alpha')) {
        if (url.includes('/commits/')) {
          return jsonResponse({ sha: mockMode === 'sha2' ? SHA_2 : SHA_1 });
        }
        return jsonResponse({
          id: mockMode === 'identity_mismatch' ? 9999 : 1001,
          full_name: 'acme/alpha',
          default_branch: 'main',
          private: false
        });
      }
      return jsonResponse({ message: 'Not Found' }, 404);
    };

    const composed = composeOrchestratorHttpServer({
      repository: repo,
      storeDir: tempDir,
      provider: 'fake',
      authenticator: new TestAuthenticator(),
      repositoryReaderOptions: {
        github: {
          allowedRepositories: 'acme/*,partner/unreachable',
          fetchImpl
        }
      }
    });
    server = composed.app;
  });

  afterEach(async () => {
    await server.close().catch(() => {});
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  });

  it('registers, lists, gets, verifies (including failure/identity mismatch), and archives repositories', async () => {
    const prodRes = await server.inject({
      method: 'POST',
      url: '/api/products',
      headers: { 'x-test-actor': 'operator-1' },
      payload: { name: 'Alpha', slug: 'alpha' }
    });
    expect(prodRes.statusCode).toBe(201);
    const product = prodRes.json();

    // Viewer cannot register (403)
    const forbiddenRes = await server.inject({
      method: 'POST',
      url: `/api/products/${product.id}/repositories`,
      headers: { authorization: 'Bearer test:viewer' },
      payload: { provider: 'github', repositorySlug: 'acme/alpha' }
    });
    expect(forbiddenRes.statusCode).toBe(403);

    // Non-allowlisted repository rejected (403 REPOSITORY_NOT_ALLOWLISTED)
    const notAllowedRes = await server.inject({
      method: 'POST',
      url: `/api/products/${product.id}/repositories`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { provider: 'github', repositorySlug: 'evil/repo' }
    });
    expect(notAllowedRes.statusCode).toBe(403);
    expect(notAllowedRes.json().code).toBe('REPOSITORY_NOT_ALLOWLISTED');

    // Unsupported provider rejected (400 UNSUPPORTED_REPOSITORY_PROVIDER)
    const unsupportedRes = await server.inject({
      method: 'POST',
      url: `/api/products/${product.id}/repositories`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { provider: 'gitlab', repositorySlug: 'acme/alpha' }
    });
    expect(unsupportedRes.statusCode).toBe(400);
    expect(unsupportedRes.json().code).toBe('UNSUPPORTED_REPOSITORY_PROVIDER');

    // Unreachable allowlisted repo rejected (404 REPOSITORY_NOT_FOUND)
    const missingRes = await server.inject({
      method: 'POST',
      url: `/api/products/${product.id}/repositories`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { provider: 'github', repositorySlug: 'partner/unreachable' }
    });
    expect(missingRes.statusCode).toBe(404);
    expect(missingRes.json().code).toBe('REPOSITORY_NOT_FOUND');

    // Valid registration
    const regRes = await server.inject({
      method: 'POST',
      url: `/api/products/${product.id}/repositories`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { provider: 'github', repositorySlug: 'acme/alpha' }
    });
    expect(regRes.statusCode).toBe(201);
    const { repository, verification } = regRes.json();
    expect(repository.accessMode).toBe('read-only');
    expect(repository.externalRepositoryId).toBe('1001');
    expect(repository.refreshStatus).toBe('VERIFIED');
    expect(repository.lastVerifiedCommitSha).toBe(SHA_1);
    expect(verification.commitSha).toBe(SHA_1);

    // Duplicate active registration rejected (409)
    const dupRes = await server.inject({
      method: 'POST',
      url: `/api/products/${product.id}/repositories`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { provider: 'github', repositorySlug: 'Acme/Alpha' }
    });
    expect(dupRes.statusCode).toBe(409);
    expect(dupRes.json().code).toBe('DUPLICATE_REGISTERED_REPOSITORY');

    // List & Get
    const listRes = await server.inject({
      method: 'GET',
      url: `/api/products/${product.id}/repositories`,
      headers: { 'x-test-actor': 'operator-1' }
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().repositories).toHaveLength(1);

    const getRes = await server.inject({
      method: 'GET',
      url: `/api/products/${product.id}/repositories/${repository.id}`,
      headers: { 'x-test-actor': 'operator-1' }
    });
    expect(getRes.statusCode).toBe(200);
    expect(getRes.json().id).toBe(repository.id);

    // Rate limit during verify records FAILED refresh status
    mockMode = 'rate_limit';
    const rateLimitVerify = await server.inject({
      method: 'POST',
      url: `/api/products/${product.id}/repositories/${repository.id}/verify`,
      headers: { 'x-test-actor': 'operator-1' }
    });
    expect(rateLimitVerify.statusCode).toBe(429);
    expect(rateLimitVerify.json().code).toBe('REPOSITORY_RATE_LIMITED');

    const afterFail = await server.inject({
      method: 'GET',
      url: `/api/products/${product.id}/repositories/${repository.id}`,
      headers: { 'x-test-actor': 'operator-1' }
    });
    expect(afterFail.json().refreshStatus).toBe('FAILED');
    expect(afterFail.json().lastRefreshErrorCode).toBe('REPOSITORY_RATE_LIMITED');

    // Identity mismatch during verify fails closed (409)
    mockMode = 'identity_mismatch';
    const mismatchVerify = await server.inject({
      method: 'POST',
      url: `/api/products/${product.id}/repositories/${repository.id}/verify`,
      headers: { 'x-test-actor': 'operator-1' }
    });
    expect(mismatchVerify.statusCode).toBe(409);
    expect(mismatchVerify.json().code).toBe('REPOSITORY_IDENTITY_MISMATCH');

    // Recovery verify updates commitSha to SHA_2
    mockMode = 'sha2';
    const okVerify = await server.inject({
      method: 'POST',
      url: `/api/products/${product.id}/repositories/${repository.id}/verify`,
      headers: { 'x-test-actor': 'operator-1' }
    });
    expect(okVerify.statusCode).toBe(200);
    expect(okVerify.json().repository.refreshStatus).toBe('VERIFIED');
    expect(okVerify.json().repository.lastVerifiedCommitSha).toBe(SHA_2);

    // Remove (archive)
    const delRes = await server.inject({
      method: 'DELETE',
      url: `/api/products/${product.id}/repositories/${repository.id}`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { rationale: 'No longer needed' }
    });
    expect(delRes.statusCode).toBe(200);
    expect(delRes.json().status).toBe('ARCHIVED');

    // Hidden from default list, visible with includeArchived=true
    const listDefault = await server.inject({
      method: 'GET',
      url: `/api/products/${product.id}/repositories`,
      headers: { 'x-test-actor': 'operator-1' }
    });
    expect(listDefault.json().repositories).toHaveLength(0);

    const listAll = await server.inject({
      method: 'GET',
      url: `/api/products/${product.id}/repositories?includeArchived=true`,
      headers: { 'x-test-actor': 'operator-1' }
    });
    expect(listAll.json().repositories).toHaveLength(1);
  });

  it('enforces product-scoped repository isolation and single target selection per initiative', async () => {
    const prodARes = await server.inject({
      method: 'POST',
      url: '/api/products',
      headers: { 'x-test-actor': 'operator-1' },
      payload: { name: 'Product A', slug: 'product-a' }
    });
    const prodBRes = await server.inject({
      method: 'POST',
      url: '/api/products',
      headers: { 'x-test-actor': 'operator-1' },
      payload: { name: 'Product B', slug: 'product-b' }
    });
    const prodA = prodARes.json();
    const prodB = prodBRes.json();

    const repoARes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA.id}/repositories`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { provider: 'github', repositorySlug: 'acme/alpha' }
    });
    const repoA = repoARes.json().repository;

    const initBRes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodB.id}/initiatives`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { name: 'Init B', slug: 'init-b' }
    });
    const initB = initBRes.json();

    // Cross-product GET/VERIFY/DELETE rejected with 403 CROSS_SCOPE_OWNERSHIP_VIOLATION
    const crossGet = await server.inject({
      method: 'GET',
      url: `/api/products/${prodB.id}/repositories/${repoA.id}`,
      headers: { 'x-test-actor': 'operator-1' }
    });
    expect(crossGet.statusCode).toBe(403);
    expect(crossGet.json().code).toBe('CROSS_SCOPE_OWNERSHIP_VIOLATION');

    // Cross-product initiative selection rejected (403 REPOSITORY_PRODUCT_MISMATCH)
    const crossSelect = await server.inject({
      method: 'PUT',
      url: `/api/products/${prodB.id}/initiatives/${initB.id}/repository`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { repositoryId: repoA.id }
    });
    expect(crossSelect.statusCode).toBe(403);
    expect(crossSelect.json().code).toBe('REPOSITORY_PRODUCT_MISMATCH');

    // Cross-product selectedRepositoryId during initiative creation rejected
    const crossCreateInit = await server.inject({
      method: 'POST',
      url: `/api/products/${prodB.id}/initiatives`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { name: 'Bad Init', slug: 'bad-init', selectedRepositoryId: repoA.id }
    });
    expect(crossCreateInit.statusCode).toBe(403);
    expect(crossCreateInit.json().code).toBe('REPOSITORY_PRODUCT_MISMATCH');

    // Same-product initiative selection & clearing succeeds
    const initARes = await server.inject({
      method: 'POST',
      url: `/api/products/${prodA.id}/initiatives`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { name: 'Init A', slug: 'init-a' }
    });
    const initA = initARes.json();

    const selectRes = await server.inject({
      method: 'PUT',
      url: `/api/products/${prodA.id}/initiatives/${initA.id}/repository`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { repositoryId: repoA.id }
    });
    expect(selectRes.statusCode).toBe(200);
    expect(selectRes.json().selectedRepositoryId).toBe(repoA.id);

    const clearRes = await server.inject({
      method: 'PUT',
      url: `/api/products/${prodA.id}/initiatives/${initA.id}/repository`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { repositoryId: null }
    });
    expect(clearRes.statusCode).toBe(200);
    expect(clearRes.json().selectedRepositoryId).toBeUndefined();

    // Selecting archived repository rejected (409 ARCHIVED_SCOPE_MUTATION)
    await server.inject({
      method: 'DELETE',
      url: `/api/products/${prodA.id}/repositories/${repoA.id}`,
      headers: { 'x-test-actor': 'operator-1' }
    });
    const selectArchived = await server.inject({
      method: 'PUT',
      url: `/api/products/${prodA.id}/initiatives/${initA.id}/repository`,
      headers: { 'x-test-actor': 'operator-1' },
      payload: { repositoryId: repoA.id }
    });
    expect(selectArchived.statusCode).toBe(409);
    expect(selectArchived.json().code).toBe('ARCHIVED_SCOPE_MUTATION');
  });
});
