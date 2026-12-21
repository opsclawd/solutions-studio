import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import type { FastifyInstance } from 'fastify';
import { composeOrchestratorHttpServer } from '../../../src/http/composition.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemObjectStore } from '../../../src/infrastructure/persistence/object-store/FilesystemObjectStore.js';
import { TestAuthenticator } from '../../../src/infrastructure/identity/TestAuthenticator.js';
import { buildMinimalPng } from '../product/DesignPackageValidator.test.js';

const REVIEWER_HEADERS = {
  authorization: 'Bearer test:reviewer'
};

const VIEWER_HEADERS = {
  authorization: 'Bearer test:viewer'
};

const AGENT_HEADERS = {
  authorization: 'Bearer test:agent'
};

describe('HTTP API: Design Artifacts & Packages', () => {
  let tempDir: string;
  let repo: FilesystemRequirementsRepository;
  let server: FastifyInstance;

  async function buildApp(limits?: { maxTotalBytesPerPackage?: number; maxFileBytes?: number }) {
    const composed = composeOrchestratorHttpServer({
      repository: repo,
      storeDir: tempDir,
      provider: 'fake',
      authenticator: new TestAuthenticator({ allowAnonymousFallback: false }),
      designIntakeLimits: limits
    });
    server = composed.app;
    return composed.app;
  }

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'http-design-test-'));
    repo = new FilesystemRequirementsRepository({
      baseDir: tempDir,
      objectStore: new FilesystemObjectStore({ baseDir: path.join(tempDir, 'blobs') })
    });
    await buildApp();
  });

  afterEach(async () => {
    await server.close().catch(() => {});
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  });

  async function createProductAndInitiative() {
    const prodRes = await server.inject({
      method: 'POST',
      url: '/api/products',
      headers: REVIEWER_HEADERS,
      payload: { name: 'Design Product', slug: 'design-product' }
    });
    expect(prodRes.statusCode).toBe(201);
    const productId = prodRes.json().id as string;

    const initRes = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/initiatives`,
      headers: REVIEWER_HEADERS,
      payload: { name: 'Checkout', slug: 'checkout' }
    });
    expect(initRes.statusCode).toBe(201);
    const initiativeId = initRes.json().id as string;

    return { productId, initiativeId };
  }

  it('supports multipart & JSON intake, safe inert serving, approval, companion guard, and no-design path', async () => {
    const { productId, initiativeId } = await createProductAndInitiative();

    // No-design path
    const emptyCtx = await server.inject({
      method: 'GET',
      url: `/api/products/${productId}/design-context?initiativeId=${initiativeId}`,
      headers: VIEWER_HEADERS
    });
    expect(emptyCtx.statusCode).toBe(200);
    expect(emptyCtx.json().hasDesignArtifacts).toBe(false);

    // Unauthenticated rejected
    const unauth = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts`,
      payload: {}
    });
    expect(unauth.statusCode).toBe(401);

    // Viewer rejected
    const viewerForbidden = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts`,
      headers: VIEWER_HEADERS,
      payload: {
        artifactKind: 'product-design-system',
        title: 'Sys',
        sourceTool: 'claude-design',
        files: [{ relativePath: 'DESIGN.md', textContent: '# Design' }]
      }
    });
    expect(viewerForbidden.statusCode).toBe(403);

    // Multipart upload for product-design-system
    const formData = new FormData();
    formData.set(
      'metadata',
      JSON.stringify({
        artifactKind: 'product-design-system',
        title: 'Studio System',
        sourceTool: 'claude-design'
      })
    );
    formData.set('designRulesMarkdown', '# Studio Tokens\nPrimary: #111');
    const mpReq = new Request('http://localhost/upload', { method: 'POST', body: formData });
    const mpBuf = Buffer.from(await mpReq.arrayBuffer());

    const sysRes = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts`,
      headers: {
        ...REVIEWER_HEADERS,
        'content-type': mpReq.headers.get('content-type')!
      },
      payload: mpBuf
    });
    expect(sysRes.statusCode).toBe(201);
    const sysArtifactId = sysRes.json().artifact.id as string;
    const sysRev1Id = sysRes.json().revision.id as string;
    const companionSourceId = sysRes.json().artifact.companionSourceId as string;

    // Companion source direct mutation returns 409
    const companionMutRes = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/sources/${companionSourceId}/revisions`,
      headers: REVIEWER_HEADERS,
      payload: { content: 'direct edit' }
    });
    expect(companionMutRes.statusCode).toBe(409);
    expect(companionMutRes.json().code).toBe('COMPANION_DESIGN_SOURCE_MUTATION_FORBIDDEN');

    // JSON+base64 intake for initiative-design-package with PNG + inert HTML
    const pngBytes = buildMinimalPng(200, 100);
    const htmlContent = '<main><h1>Checkout</h1></main>';
    const pkgRes = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts`,
      headers: REVIEWER_HEADERS,
      payload: {
        artifactKind: 'initiative-design-package',
        initiativeId,
        title: 'Checkout Package',
        sourceTool: 'google-stitch',
        pinnedProductDesignSystem: {
          designArtifactId: sysArtifactId,
          revisionId: sysRev1Id
        },
        screens: [
          {
            screenId: 'checkout-main',
            label: 'Checkout Main',
            assetPaths: ['screens/checkout.png', 'ref/checkout.html']
          }
        ],
        files: [
          {
            relativePath: 'screens/checkout.png',
            contentBase64: Buffer.from(pngBytes).toString('base64')
          },
          {
            relativePath: 'ref/checkout.html',
            textContent: htmlContent
          }
        ]
      }
    });
    expect(pkgRes.statusCode).toBe(201);
    const pkgId = pkgRes.json().artifact.id as string;
    const pkgRevId = pkgRes.json().revision.id as string;
    const assets = pkgRes.json().revision.assets as { assetId: string; relativePath: string }[];
    const htmlAsset = assets.find((a) => a.relativePath === 'ref/checkout.html')!;
    const pngAsset = assets.find((a) => a.relativePath === 'screens/checkout.png')!;

    // Inline HTML preview must be served as text/plain with nosniff + CSP sandbox
    const inlineHtmlRes = await server.inject({
      method: 'GET',
      url: `/api/products/${productId}/design-artifacts/${pkgId}/revisions/${pkgRevId}/assets/${htmlAsset.assetId}/content?disposition=inline`,
      headers: VIEWER_HEADERS
    });
    expect(inlineHtmlRes.statusCode).toBe(200);
    expect(inlineHtmlRes.headers['content-type']).toContain('text/plain');
    expect(inlineHtmlRes.headers['x-content-type-options']).toBe('nosniff');
    expect(inlineHtmlRes.headers['content-security-policy']).toContain('sandbox');
    expect(inlineHtmlRes.body).toBe(htmlContent);

    // Attachment PNG download returns exact bytes
    const downloadPngRes = await server.inject({
      method: 'GET',
      url: `/api/products/${productId}/design-artifacts/${pkgId}/revisions/${pkgRevId}/assets/${pngAsset.assetId}/content?disposition=attachment`,
      headers: VIEWER_HEADERS
    });
    expect(downloadPngRes.statusCode).toBe(200);
    expect(downloadPngRes.headers['content-type']).toBe('image/png');
    expect(downloadPngRes.headers['content-disposition']).toContain('attachment');
    expect(Buffer.compare(downloadPngRes.rawPayload, Buffer.from(pngBytes))).toBe(0);

    // Agent actor cannot approve visual intent
    const agentApprove = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts/${pkgId}/revisions/${pkgRevId}/approve-visual-intent`,
      headers: AGENT_HEADERS,
      payload: { rationale: 'Agent approval attempt' }
    });
    expect(agentApprove.statusCode).toBe(403);
    expect(['FORBIDDEN', 'HUMAN_ACTOR_REQUIRED']).toContain(agentApprove.json().code);

    // Human founder approves visual intent
    const humanApprove = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts/${pkgId}/revisions/${pkgRevId}/approve-visual-intent`,
      headers: REVIEWER_HEADERS,
      payload: { rationale: 'Looks accurate' }
    });
    expect(humanApprove.statusCode).toBe(200);
    expect(humanApprove.json().revision.visualIntentStatus).toBe('APPROVED_VISUAL_INTENT');

    // Design context endpoint returns bundled rules, metadata-only binary refs, and disclosure
    const ctxRes = await server.inject({
      method: 'GET',
      url: `/api/products/${productId}/design-context?initiativeId=${initiativeId}`,
      headers: VIEWER_HEADERS
    });
    expect(ctxRes.statusCode).toBe(200);
    expect(ctxRes.json().hasDesignArtifacts).toBe(true);
    expect(ctxRes.json().referencedBinaryAssets).toHaveLength(1);
    expect(ctxRes.json().visualInspectionDisclosure.imageAnalysisSupported).toBe(false);
  });

  it('rejects oversize JSON payloads with 413', async () => {
    await server.close();
    await buildApp({ maxTotalBytesPerPackage: 100, maxFileBytes: 100 });
    const { productId } = await createProductAndInitiative();

    const res = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts`,
      headers: REVIEWER_HEADERS,
      payload: {
        artifactKind: 'product-design-system',
        title: 'Big',
        sourceTool: 'manual',
        files: [{ relativePath: 'DESIGN.md', textContent: 'x'.repeat(200) }]
      }
    });
    expect(res.statusCode).toBe(413);
  });

  it('rejects oversize multipart/form-data payloads with 413', async () => {
    await server.close();
    await buildApp({ maxTotalBytesPerPackage: 100, maxFileBytes: 100 });
    const { productId } = await createProductAndInitiative();

    const boundary = '----oversizeboundary123';
    const oversizedBody =
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="artifactKind"\r\n\r\nproduct-design-system\r\n` +
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="title"\r\n\r\nBig Multipart\r\n` +
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="sourceTool"\r\n\r\nmanual\r\n` +
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="designRulesMarkdown"\r\n\r\n${'x'.repeat(70000)}\r\n` +
      `--${boundary}--\r\n`;

    const res = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts`,
      headers: {
        ...REVIEWER_HEADERS,
        'content-type': `multipart/form-data; boundary=${boundary}`
      },
      payload: oversizedBody
    });
    expect(res.statusCode).toBe(413);
  });

  it('returns 400 on malformed multipart/form-data and accepts multipart assetRoles', async () => {
    const { productId } = await createProductAndInitiative();

    const malformed = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts`,
      headers: {
        ...REVIEWER_HEADERS,
        'content-type': 'multipart/form-data; boundary=missing-end'
      },
      payload: 'not-a-valid-multipart-body'
    });
    expect(malformed.statusCode).toBe(400);
    expect(malformed.json().code).toBe('DESIGN_PACKAGE_VALIDATION_ERROR');

    const boundary = '----validboundary456';
    const validMultipart =
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="artifactKind"\r\n\r\nproduct-design-system\r\n` +
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="title"\r\n\r\nMultipart System\r\n` +
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="sourceTool"\r\n\r\nmanual\r\n` +
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="assetRoles"\r\n\r\n{"tokens.json":"screen-manifest"}\r\n` +
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="files"; filename="tokens.json"\r\n` +
      `Content-Type: application/json\r\n\r\n{"color":"blue"}\r\n` +
      `--${boundary}--\r\n`;

    const ok = await server.inject({
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts`,
      headers: {
        ...REVIEWER_HEADERS,
        'content-type': `multipart/form-data; boundary=${boundary}`
      },
      payload: validMultipart
    });
    expect(ok.statusCode).toBe(201);
    expect(ok.json().revision.assets[0].assetRole).toBe('screen-manifest');

    const missingInitiativeForPin = await server.inject({
      method: 'GET',
      url: `/api/products/${productId}/design-context?initiativeDesignPackageRevisionId=desrev-123`,
      headers: VIEWER_HEADERS
    });
    expect(missingInitiativeForPin.statusCode).toBe(400);
  });
});
