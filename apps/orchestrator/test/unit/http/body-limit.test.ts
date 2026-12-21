import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FakeGenerationGateway } from '../../fakes/FakeGenerationGateway.js';
import { FakeMermaidLinterGateway } from '../../fakes/FakeMermaidLinterGateway.js';
import { composeOrchestratorHttpServer } from '../../../src/http/composition.js';
import { TestAuthenticator } from '../../../src/infrastructure/identity/TestAuthenticator.js';

describe('HTTP Boundary: Fastify bodyLimit mitigation for oversized payloads', () => {
  let tempDir: string;
  let app: FastifyInstance;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'body-limit-test-'));
    const repo = new FilesystemRequirementsRepository({ baseDir: tempDir });
    const fakeGen = new FakeGenerationGateway();
    const fakeLinter = new FakeMermaidLinterGateway();
    const authenticator = new TestAuthenticator({ allowAnonymousFallback: true });

    const composed = composeOrchestratorHttpServer({
      repository: repo,
      generationGateway: fakeGen,
      linterGateway: fakeLinter,
      authenticator
    });
    app = composed.app;
    await app.ready();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('rejects payloads exceeding Fastify default 1 MiB bodyLimit with 413 before Zod parsing', async () => {
    const oversizedText = 'x'.repeat(1024 * 1024 + 1024);
    const response = await app.inject({
      method: 'POST',
      url: '/api/baselines',
      headers: {
        'content-type': 'application/json'
      },
      payload: JSON.stringify({
        projectId: 'proj-1',
        title: 'Oversized payload test',
        rawRequirements: oversizedText
      })
    });

    expect(response.statusCode).toBe(413);
  });
});
