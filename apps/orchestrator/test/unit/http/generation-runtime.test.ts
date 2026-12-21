import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  createActorId,
  createEvidenceLocator,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaselineId,
  createReviewerId,
  createSourceRevisionId,
  createProduct,
  createInitiative,
  createInitiativeScope,
  now
} from '@solutions-studio/domain';
import { composeOrchestratorHttpServer } from '../../../src/http/composition.js';
import { mapErrorToResponse } from '../../../src/http/errorMapper.js';
import { parseArgs } from '../../../scripts/run-http-server.js';
import {
  AuthenticationOrConfigError,
  CliExecutionTimeoutError,
  ExecutableNotFoundError,
  GenerationQuotaExceededError,
  MalformedOutputError,
  NonZeroExitError
} from '../../../src/application/ports/generation/GenerationErrors.js';
import type { IGenerationGateway } from '../../../src/application/ports/generation/IGenerationGateway.js';
import { FakeMermaidLinterGateway } from '../../fakes/FakeMermaidLinterGateway.js';

describe('HTTP Generation Runtime Configuration, Provenance & Error Mapping', () => {
  let tempDir: string;
  const savedEnv: Record<string, string | undefined> = {};

  const envKeys = [
    'NODE_ENV',
    'AUTH_PROVIDER',
    'GENERATION_PROVIDER',
    'GENERATION_MODEL',
    'GENERATION_TIMEOUT_MS',
    'AGY_BIN_PATH',
    'OPENCODE_BIN_PATH',
    'ALLOW_FIXTURE_GENERATION_PROVIDER'
  ];

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'http-gen-runtime-'));
    for (const k of envKeys) {
      savedEnv[k] = process.env[k];
    }
  });

  afterEach(async () => {
    for (const k of envKeys) {
      if (savedEnv[k] === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = savedEnv[k];
      }
    }
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('configures real provider and model from env vars without source edits and records them on projections', async () => {
    const mockAgy = path.join(tempDir, 'mock-agy.sh');
    await fs.writeFile(
      mockAgy,
      `#!/bin/sh
if [ "$1" = "--version" ]; then
  echo "agy 1.0.0"
  exit 0
fi
cat << 'EOF'
{"status":"SUCCESS","response":"graph TD; Start-->Done;","model":"gemini-3.8-flash-high","duration_seconds":0.1}
EOF
exit 0
`,
      { mode: 0o755 }
    );

    process.env.NODE_ENV = 'development';
    process.env.AUTH_PROVIDER = 'test';
    process.env.GENERATION_PROVIDER = 'agy';
    process.env.GENERATION_MODEL = 'gemini-3.8-flash-high';
    process.env.AGY_BIN_PATH = mockAgy;

    const composed = composeOrchestratorHttpServer({
      storeDir: tempDir,
      linterGateway: new FakeMermaidLinterGateway()
    });

    try {
      expect(composed.provider).toBe('agy');
      expect(composed.model).toBe('gemini-3.8-flash-high');

      // Seed active product and initiative scope
      const product = createProduct({
        id: 'PROD-GEN-1',
        name: 'Gen Product 1',
        slug: 'gen-product-1',
        createdBy: 'test-user'
      });
      await composed.repository.saveProduct(product);
      const initiative = createInitiative({
        id: 'INIT-GEN-1',
        productId: product.id,
        name: 'Gen Initiative 1',
        slug: 'gen-initiative-1',
        createdBy: 'test-user'
      });
      await composed.repository.saveInitiative(initiative);
      const scope = createInitiativeScope(product.id, initiative.id);

      // Seed a baseline
      const ts = now();
      const actor = createActorId('test-user');
      const reviewer = createReviewerId('test-user');
      const revId = createRequirementRevisionId('REQ-1-R1');
      const baselineId = createRequirementsBaselineId('BASE-1');

      await composed.repository.saveRequirementRevision(
        createRequirementRevision({
          id: revId,
          requirementId: createRequirementId('REQ-1'),
          revision: 1,
          statement: 'Validate incoming requests.',
          category: 'business-rule',
          origin: 'EXPLICIT',
          reviewState: 'ACCEPTED',
          resolutionState: 'CLEAR',
          evidence: [
            {
              sourceRevisionId: createSourceRevisionId('SRC-1'),
              locator: createEvidenceLocator('test://1')
            }
          ],
          actorId: actor,
          scope
        })
      );

      await composed.repository.saveRequirementsBaseline({
        id: baselineId,
        requirementRevisions: [revId],
        policyConstraintRevisions: [],
        createdBy: reviewer,
        createdAt: ts,
        scope
      });

      const res = await composed.app.inject({
        method: 'POST',
        url: `/api/baselines/${baselineId}/projections`,
        headers: {
          authorization: 'Bearer test:agent',
          'x-product-id': product.id,
          'x-initiative-id': initiative.id
        },
        payload: { artifactType: 'process-diagram' }
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.metadata.configuredExecution.provider).toBe('agy');
      expect(body.metadata.configuredExecution.model).toBe('gemini-3.8-flash-high');

      const readyRes = await composed.app.inject({
        method: 'GET',
        url: '/api/health/ready'
      });
      expect(readyRes.statusCode).toBe(200);
      const readyBody = readyRes.json();
      expect(readyBody.dependencies.generation.provider).toBe('agy');
      expect(readyBody.dependencies.generation.model).toBe('gemini-3.8-flash-high');
      expect(readyBody.dependencies.generation.mode).toBe('live');
      expect(readyBody.dependencies.generation.available).toBe(true);
    } finally {
      await composed.app.close();
    }
  });

  it('fails closed in live mode when fake provider is requested without explicit opt-in', () => {
    process.env.NODE_ENV = 'development';
    process.env.GENERATION_PROVIDER = 'fake';
    delete process.env.ALLOW_FIXTURE_GENERATION_PROVIDER;

    expect(() =>
      composeOrchestratorHttpServer({
        storeDir: tempDir
      })
    ).toThrow(AuthenticationOrConfigError);
  });

  it('reports 503 on /api/health/ready when configured real provider executable is missing', async () => {
    process.env.NODE_ENV = 'development';
    process.env.AUTH_PROVIDER = 'test';
    process.env.GENERATION_PROVIDER = 'agy';
    process.env.AGY_BIN_PATH = '/tmp/definitely-missing-agy-binary-999';

    const composed = composeOrchestratorHttpServer({
      storeDir: tempDir,
      linterGateway: new FakeMermaidLinterGateway()
    });

    try {
      const readyRes = await composed.app.inject({
        method: 'GET',
        url: '/api/health/ready'
      });
      expect(readyRes.statusCode).toBe(503);
      const readyBody = readyRes.json();
      expect(readyBody.status).toBe('unhealthy');
      expect(readyBody.dependencies.generation.available).toBe(false);
      expect(readyBody.dependencies.generation.status).toBe('unhealthy');
    } finally {
      await composed.app.close();
    }
  });

  it('maps all GenerationGatewayError subclasses to typed HTTP responses without secret or raw output leakage', () => {
    const execErr = mapErrorToResponse(new ExecutableNotFoundError('/usr/bin/agy'));
    expect(execErr.statusCode).toBe(503);
    expect(execErr.body.code).toBe('GENERATION_EXECUTABLE_NOT_FOUND');

    const authErr = mapErrorToResponse(
      new AuthenticationOrConfigError('Invalid API key sk-secretkey1234567890')
    );
    expect(authErr.statusCode).toBe(502);
    expect(authErr.body.code).toBe('GENERATION_AUTH_OR_CONFIG_ERROR');
    expect(authErr.body.message).not.toContain('sk-secretkey1234567890');
    expect(authErr.body.message).toContain('[REDACTED_KEY]');

    const quotaErr = mapErrorToResponse(
      new GenerationQuotaExceededError('429 rate limit', 60, 'agy')
    );
    expect(quotaErr.statusCode).toBe(429);
    expect(quotaErr.body.code).toBe('GENERATION_QUOTA_EXCEEDED');
    expect(quotaErr.body.details).toMatchObject({ retryAfterSeconds: 60, provider: 'agy' });

    const timeoutErr = mapErrorToResponse(new CliExecutionTimeoutError(90_000));
    expect(timeoutErr.statusCode).toBe(504);
    expect(timeoutErr.body.code).toBe('GENERATION_TIMEOUT');

    const malformedErr = mapErrorToResponse(
      new MalformedOutputError('Bad JSON', 'RAW_SENSITIVE_STDOUT_PAYLOAD')
    );
    expect(malformedErr.statusCode).toBe(502);
    expect(malformedErr.body.code).toBe('GENERATION_MALFORMED_OUTPUT');
    expect(JSON.stringify(malformedErr.body)).not.toContain('RAW_SENSITIVE_STDOUT_PAYLOAD');

    const nonZeroErr = mapErrorToResponse(
      new NonZeroExitError(2, 'stderrBearer secret', 'RAW_STDOUT_SECRET')
    );
    expect(nonZeroErr.statusCode).toBe(502);
    expect(nonZeroErr.body.code).toBe('GENERATION_PROVIDER_ERROR');
    expect(JSON.stringify(nonZeroErr.body)).not.toContain('RAW_STDOUT_SECRET');
  });

  it('sanitizes GenerationGatewayError before logging in Fastify 5xx handler', async () => {
    const failingGateway: IGenerationGateway = {
      async generate() {
        throw new NonZeroExitError(1, 'Bearer top-secret-token-xyz', 'raw-sensitive-stdout');
      }
    };

    const composed = composeOrchestratorHttpServer({
      storeDir: tempDir,
      generationGateway: failingGateway,
      linterGateway: new FakeMermaidLinterGateway()
    });

    const loggedErrors: unknown[] = [];
    composed.app.addHook('onRequest', async (req) => {
      req.log.error = ((err: unknown) => {
        loggedErrors.push(err);
      }) as typeof req.log.error;
    });

    try {
      const product = createProduct({
        id: 'PROD-GEN-2',
        name: 'Gen Product 2',
        slug: 'gen-product-2',
        createdBy: 'test-user'
      });
      await composed.repository.saveProduct(product);
      const initiative = createInitiative({
        id: 'INIT-GEN-2',
        productId: product.id,
        name: 'Gen Initiative 2',
        slug: 'gen-initiative-2',
        createdBy: 'test-user'
      });
      await composed.repository.saveInitiative(initiative);
      const scope = createInitiativeScope(product.id, initiative.id);

      const ts = now();
      const actor = createActorId('test-user');
      const reviewer = createReviewerId('test-user');
      const revId = createRequirementRevisionId('REQ-2-R1');
      const baselineId = createRequirementsBaselineId('BASE-2');

      await composed.repository.saveRequirementRevision(
        createRequirementRevision({
          id: revId,
          requirementId: createRequirementId('REQ-2'),
          revision: 1,
          statement: 'Log safely.',
          category: 'business-rule',
          origin: 'EXPLICIT',
          reviewState: 'ACCEPTED',
          resolutionState: 'CLEAR',
          evidence: [
            {
              sourceRevisionId: createSourceRevisionId('SRC-2'),
              locator: createEvidenceLocator('test://2')
            }
          ],
          actorId: actor,
          scope
        })
      );

      await composed.repository.saveRequirementsBaseline({
        id: baselineId,
        requirementRevisions: [revId],
        policyConstraintRevisions: [],
        createdBy: reviewer,
        createdAt: ts,
        scope
      });

      const res = await composed.app.inject({
        method: 'POST',
        url: `/api/baselines/${baselineId}/projections`,
        headers: {
          authorization: 'Bearer test:agent',
          'x-product-id': product.id,
          'x-initiative-id': initiative.id
        },
        payload: { artifactType: 'process-diagram' }
      });

      expect(res.statusCode).toBe(502);
      expect(res.json().code).toBe('GENERATION_PROVIDER_ERROR');
      expect(loggedErrors.length).toBe(1);
      const serializedLog = JSON.stringify(loggedErrors[0]);
      expect(serializedLog).not.toContain('top-secret-token-xyz');
      expect(serializedLog).not.toContain('raw-sensitive-stdout');
    } finally {
      await composed.app.close();
    }
  });

  it('run-http-server parseArgs parses --model, --timeout-ms, --agy-bin, and --opencode-bin', () => {
    const parsed = parseArgs([
      '--port',
      '4000',
      '--provider',
      'opencode',
      '--model',
      'minimax-coding-plan/MiniMax-M3',
      '--timeout-ms',
      '120000',
      '--agy-bin',
      '/opt/agy',
      '--opencode-bin',
      '/opt/opencode'
    ]);

    expect(parsed).toEqual({
      port: 4000,
      host: '0.0.0.0',
      storeDir: undefined,
      provider: 'opencode',
      modelName: 'minimax-coding-plan/MiniMax-M3',
      timeoutMs: 120_000,
      agyBinPath: '/opt/agy',
      opencodeBinPath: '/opt/opencode'
    });
  });
});
