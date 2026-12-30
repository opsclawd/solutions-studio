import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  createAuthenticatedActor,
  createInitiativeScope,
  createVisualTransmissionConsent,
  now,
  VisualInspectionBoundsExceededError,
  type DesignPackageAssetEntry
} from '@solutions-studio/domain';
import { VisualInspectionGuard } from '../../src/application/use-cases/epic-compilation/VisualInspectionGuard.js';
import type { IRequirementsRepository } from '../../src/application/ports/persistence/IRequirementsRepository.js';
import { AntigravityCliAdapter } from '../../src/infrastructure/generation/AntigravityCliAdapter.js';
import { FixtureVisualInspectionGateway } from '../../src/infrastructure/generation/FixtureVisualInspectionGateway.js';
import { OpenCodeCliAdapter } from '../../src/infrastructure/generation/OpenCodeCliAdapter.js';

describe('VisualInspectionGuard (#161)', () => {
  const scope = createInitiativeScope('prod-1', 'init-1');
  const human = createAuthenticatedActor({
    id: 'founder-1',
    name: 'Founder',
    actorType: 'human',
    capabilities: ['product:manage']
  });

  const pngBytes = Buffer.from('fake-png-bytes');
  const pngHash = createHash('sha256').update(pngBytes).digest('hex');

  const sampleAsset: DesignPackageAssetEntry = {
    assetId: 'asset-1',
    relativePath: 'screens/home.png',
    assetRole: 'screenshot',
    mimeType: 'image/png',
    byteCount: pngBytes.byteLength,
    contentHash: pngHash,
    objectKey: 'design/prod-1/home.png'
  };

  function makeRepoMock(bytes: Buffer): IRequirementsRepository {
    return {
      findScopedBinaryObjectByKey: vi.fn().mockResolvedValue({ id: 'bin-1' }),
      getScopedBinaryObjectContent: vi.fn().mockResolvedValue({
        record: { id: 'bin-1' },
        content: bytes
      })
    } as unknown as IRequirementsRepository;
  }

  it('discloses provider-unsupported for text-only OpenCodeCliAdapter without fabricating inspection', async () => {
    const guard = new VisualInspectionGuard(new OpenCodeCliAdapter(), makeRepoMock(pngBytes));
    const outcome = await guard.inspectDesignImages({
      scope,
      assets: [sampleAsset],
      prompt: 'Inspect'
    });

    expect(outcome.providerSupportsImageInput).toBe(false);
    expect(outcome.inspectedAssets).toHaveLength(0);
    expect(outcome.omittedAssets).toEqual([
      { assetId: 'asset-1', relativePath: 'screens/home.png', reason: 'provider-unsupported' }
    ]);
  });

  it('exposes live visual inspection capability on AntigravityCliAdapter and requires explicit human consent', async () => {
    const adapter = new AntigravityCliAdapter();
    expect(adapter.capabilities.supportsImageInput).toBe(true);
    expect(adapter.capabilities.providerName).toBe('antigravity-cli');
    expect(adapter.capabilities.mode).toBe('live');

    const guard = new VisualInspectionGuard(adapter, makeRepoMock(pngBytes));
    const outcome = await guard.inspectDesignImages({
      scope,
      assets: [sampleAsset],
      prompt: 'Inspect'
    });

    expect(outcome.providerSupportsImageInput).toBe(true);
    expect(outcome.providerName).toBe('antigravity-cli');
    expect(outcome.inspectedAssets).toHaveLength(0);
    expect(outcome.omittedAssets).toEqual([
      { assetId: 'asset-1', relativePath: 'screens/home.png', reason: 'consent-not-granted' }
    ]);
  });

  it('blocks transmission when human consent is missing even on capable provider', async () => {
    const guard = new VisualInspectionGuard(
      new FixtureVisualInspectionGateway(),
      makeRepoMock(pngBytes)
    );
    const outcome = await guard.inspectDesignImages({
      scope,
      assets: [sampleAsset],
      prompt: 'Inspect'
    });

    expect(outcome.providerSupportsImageInput).toBe(true);
    expect(outcome.inspectedAssets).toHaveLength(0);
    expect(outcome.omittedAssets).toEqual([
      { assetId: 'asset-1', relativePath: 'screens/home.png', reason: 'consent-not-granted' }
    ]);
  });

  it('fails closed on SHA-256 mismatch from scoped binary object store', async () => {
    const guard = new VisualInspectionGuard(
      new FixtureVisualInspectionGateway(),
      makeRepoMock(Buffer.from('tampered-bytes'))
    );
    const consent = createVisualTransmissionConsent({
      consentId: 'visconsent-1',
      actor: human,
      designRevisionId: 'desrev-1',
      consentedAssetHashes: [pngHash],
      providerName: 'fixture-visual-gateway',
      disclosureSummary: 'Allow inspection',
      consentedAt: now()
    });

    await expect(
      guard.inspectDesignImages({
        scope,
        assets: [sampleAsset],
        prompt: 'Inspect',
        consent
      })
    ).rejects.toThrow(VisualInspectionBoundsExceededError);
  });

  it('inspects bounded consented images via FixtureVisualInspectionGateway and enforces max 6 cap', async () => {
    const assets: DesignPackageAssetEntry[] = Array.from({ length: 8 }, (_, idx) => ({
      assetId: `asset-${idx + 1}`,
      relativePath: `screens/screen-${idx + 1}.png`,
      assetRole: 'screenshot',
      mimeType: 'image/png',
      byteCount: pngBytes.byteLength,
      contentHash: pngHash,
      objectKey: `design/prod-1/screen-${idx + 1}.png`
    }));

    const guard = new VisualInspectionGuard(
      new FixtureVisualInspectionGateway(),
      makeRepoMock(pngBytes)
    );
    const consent = createVisualTransmissionConsent({
      consentId: 'visconsent-2',
      actor: human,
      designRevisionId: 'desrev-1',
      consentedAssetHashes: [pngHash],
      providerName: 'fixture-visual-gateway',
      disclosureSummary: 'Allow fixture inspection',
      consentedAt: now()
    });

    const outcome = await guard.inspectDesignImages({
      scope,
      assets,
      prompt: 'Inspect',
      consent
    });

    expect(outcome.providerMode).toBe('fixture');
    expect(outcome.inspectedAssets).toHaveLength(6);
    expect(outcome.omittedAssets).toHaveLength(2);
    expect(outcome.omittedAssets.every((o) => o.reason === 'image-count-limit-exceeded')).toBe(
      true
    );
  });

  it('blocks transmission with consent-not-granted when consent providerName does not match gateway provider', async () => {
    const guard = new VisualInspectionGuard(
      new FixtureVisualInspectionGateway(),
      makeRepoMock(pngBytes)
    );
    const consent = createVisualTransmissionConsent({
      consentId: 'visconsent-mismatch',
      actor: human,
      designRevisionId: 'desrev-1',
      consentedAssetHashes: [pngHash],
      providerName: 'some-other-provider',
      disclosureSummary: 'Allow inspection for some-other-provider',
      consentedAt: now()
    });

    const outcome = await guard.inspectDesignImages({
      scope,
      assets: [sampleAsset],
      prompt: 'Inspect',
      consent
    });

    expect(outcome.providerSupportsImageInput).toBe(true);
    expect(outcome.inspectedAssets).toHaveLength(0);
    expect(outcome.omittedAssets).toEqual([
      { assetId: 'asset-1', relativePath: 'screens/home.png', reason: 'consent-not-granted' }
    ]);
  });
});
