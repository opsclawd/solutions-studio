import { describe, expect, it } from 'vitest';
import {
  ConfirmedDesignObservationInputDtoSchema,
  type DesignArtifactSummaryDto,
  type DesignPackageAssetEntryDto,
  type DesignScreenMetadataDto,
  type EpicDesignBranchConfigDto,
  type EpicVisualIntentContractRevisionDto,
  type VisualAnalysisDisclosureDto
} from '@solutions-studio/contracts';
import { createInstant } from '@solutions-studio/domain';
import {
  buildDeterministicObservationId,
  buildPrepopulatedScreenRows,
  buildVisualTransmissionConsentInput,
  normalizeScreenIdFromPath,
  resolveAssetInspectionStatus,
  resolveContractPinnedRevisionId,
  resolvePinnedDesignPackageTarget
} from '../../src/features/epic/state/designReconciliationHelpers';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const HASH_1 = '1'.repeat(64);
const HASH_2 = '2'.repeat(64);
const HASH_3 = '3'.repeat(64);
const DIGEST_A = 'a'.repeat(64);

function makeAsset(
  overrides: Partial<DesignPackageAssetEntryDto> & { assetId: string; relativePath: string }
): DesignPackageAssetEntryDto {
  return {
    assetRole: 'screenshot',
    mimeType: 'image/png',
    byteCount: 2048,
    contentHash: HASH_1,
    objectKey: `obj/${overrides.assetId}`,
    ...overrides
  };
}

describe('designReconciliationHelpers', () => {
  describe('normalizeScreenIdFromPath', () => {
    it('strips directory and extension and normalizes to kebab-case', () => {
      expect(normalizeScreenIdFromPath('screens/Checkout Summary (v2).PNG', 0)).toBe(
        'checkout-summary-v2'
      );
    });

    it('falls back to screen-<index+1> when basename has no alphanumeric characters', () => {
      expect(normalizeScreenIdFromPath('screens/---.png', 2)).toBe('screen-3');
    });
  });

  describe('buildDeterministicObservationId', () => {
    it('replaces colons and invalid characters and strictly matches ConfirmedDesignObservationInputDtoSchema', () => {
      const used = new Set<string>();
      const obsId = buildDeterministicObservationId('checkout:summary', 0, used);
      expect(obsId).toBe('obs-checkout-summary');
      expect(
        ConfirmedDesignObservationInputDtoSchema.shape.observationId.safeParse(obsId).success
      ).toBe(true);
    });

    it('truncates to 64 chars and deduplicates long prefix collisions within 64 chars', () => {
      const used = new Set<string>();
      const longPrefix = 'very-long-screen-identifier-that-exceeds-the-sixty-four-character-limit';
      const first = buildDeterministicObservationId(`${longPrefix}-one`, 0, used);
      const second = buildDeterministicObservationId(`${longPrefix}-two`, 1, used);

      expect(first.length).toBeLessThanOrEqual(64);
      expect(second.length).toBeLessThanOrEqual(64);
      expect(first).not.toBe(second);
      expect(
        ConfirmedDesignObservationInputDtoSchema.shape.observationId.safeParse(first).success
      ).toBe(true);
      expect(
        ConfirmedDesignObservationInputDtoSchema.shape.observationId.safeParse(second).success
      ).toBe(true);
    });
  });

  describe('buildPrepopulatedScreenRows', () => {
    it('prefers screen metadata (exact then basename), then reconciled screens, then filename normalization', () => {
      const assets: DesignPackageAssetEntryDto[] = [
        makeAsset({ assetId: 'a1', relativePath: 'screens/checkout.png', contentHash: HASH_1 }),
        makeAsset({ assetId: 'a2', relativePath: 'nested/order-detail.png', contentHash: HASH_2 }),
        makeAsset({ assetId: 'a3', relativePath: 'assets/Empty State!.webp', contentHash: HASH_3 }),
        makeAsset({
          assetId: 'a4',
          relativePath: 'DESIGN.md',
          mimeType: 'text/markdown',
          assetRole: 'design-rules',
          contentHash: DIGEST_A
        })
      ];

      const screensMetadata: DesignScreenMetadataDto[] = [
        {
          screenId: 'checkout:main',
          label: 'Checkout Main',
          route: '/checkout',
          viewport: 'desktop',
          assetPaths: ['screens/checkout.png']
        }
      ];

      const reconciledScreens = [
        {
          screenId: 'order-detail',
          label: 'Order Detail',
          route: '/orders/:id',
          viewports: ['desktop'],
          states: [],
          layoutExpectations: [],
          interactionExpectations: [],
          accessibilityExpectations: [],
          sourceReferences: [
            {
              locator: 'nested/order-detail.png',
              assetRelativePath: 'nested/order-detail.png',
              contentHash: HASH_2,
              evidenceKind: 'screen-metadata' as const
            }
          ],
          linkedRequirementRevisionIds: [],
          applicableStoryKeys: [],
          objectiveVerificationCriteria: []
        }
      ];

      const rows = buildPrepopulatedScreenRows({
        assets,
        screensMetadata,
        reconciledScreens
      });

      expect(rows).toHaveLength(3);
      expect(rows[0]?.screenId).toBe('checkout:main');
      expect(rows[0]?.label).toBe('Checkout Main');
      expect(rows[0]?.route).toBe('/checkout');
      expect(rows[0]?.observationId).toBe('obs-checkout-main');
      expect(
        ConfirmedDesignObservationInputDtoSchema.shape.observationId.safeParse(
          rows[0]!.observationId
        ).success
      ).toBe(true);
      expect(
        ConfirmedDesignObservationInputDtoSchema.shape.screenId.safeParse(rows[0]!.screenId).success
      ).toBe(true);

      expect(rows[1]?.screenId).toBe('order-detail');
      expect(rows[1]?.label).toBe('Order Detail');
      expect(rows[1]?.observationId).toBe('obs-order-detail');

      expect(rows[2]?.screenId).toBe('empty-state');
      expect(rows[2]?.observationId).toBe('obs-empty-state');
    });

    it('deduplicates duplicate normalized screenIds and observationIds', () => {
      const assets: DesignPackageAssetEntryDto[] = [
        makeAsset({ assetId: 'a1', relativePath: 'v1/home.png', contentHash: HASH_1 }),
        makeAsset({ assetId: 'a2', relativePath: 'v2/home.png', contentHash: HASH_2 })
      ];

      const rows = buildPrepopulatedScreenRows({ assets });
      expect(rows.map((r) => r.screenId)).toEqual(['home', 'home-2']);
      expect(rows.map((r) => r.observationId)).toEqual(['obs-home', 'obs-home-2']);
    });
  });

  describe('resolveAssetInspectionStatus', () => {
    const asset1 = makeAsset({
      assetId: 'asset-1',
      relativePath: 'screens/checkout.png',
      contentHash: HASH_1
    });
    const asset2 = makeAsset({
      assetId: 'asset-2',
      relativePath: 'screens/cart.png',
      contentHash: HASH_2
    });

    const disclosure: VisualAnalysisDisclosureDto = {
      visualEvidenceMode: 'provider-visual-inspection',
      providerName: 'fixture-visual-gateway',
      providerSupportsImageInput: true,
      providerMode: 'fixture',
      consentRecordRef: 'consent-1',
      inspectedAssets: [
        {
          assetId: 'asset-1',
          relativePath: 'screens/checkout.png',
          contentHash: HASH_1,
          mimeType: 'image/png',
          byteCount: 2048
        }
      ],
      omittedAssets: [
        {
          assetId: 'asset-2',
          relativePath: 'screens/cart.png',
          reason: 'consent-not-granted'
        }
      ],
      confirmedObservationIds: [],
      limitationsNotice: 'Fixture notice'
    };

    it('returns pending when contractPinnedRevisionId does not match activePinnedRevisionId', () => {
      expect(
        resolveAssetInspectionStatus({
          asset: asset1,
          disclosure,
          activePinnedRevisionId: 'rev-2',
          contractPinnedRevisionId: 'rev-1'
        })
      ).toEqual({ kind: 'pending', label: 'Not yet inspected' });
    });

    it('requires exact contentHash match for inspected status even when relativePath and assetId match', () => {
      const modifiedBytesSamePath = makeAsset({
        assetId: 'asset-1',
        relativePath: 'screens/checkout.png',
        contentHash: HASH_3
      });

      expect(
        resolveAssetInspectionStatus({
          asset: modifiedBytesSamePath,
          disclosure,
          activePinnedRevisionId: 'rev-1',
          contractPinnedRevisionId: 'rev-1'
        })
      ).toEqual({ kind: 'pending', label: 'Not yet inspected' });
    });

    it('returns inspected for matching hash and omitted for omitted assets within matching revision', () => {
      expect(
        resolveAssetInspectionStatus({
          asset: asset1,
          disclosure,
          activePinnedRevisionId: 'rev-1',
          contractPinnedRevisionId: 'rev-1'
        })
      ).toEqual({ kind: 'inspected', label: 'Inspected' });

      expect(
        resolveAssetInspectionStatus({
          asset: asset2,
          disclosure,
          activePinnedRevisionId: 'rev-1',
          contractPinnedRevisionId: 'rev-1'
        })
      ).toEqual({
        kind: 'omitted',
        reason: 'consent-not-granted',
        label: 'Omitted (consent not granted)'
      });
    });
  });

  describe('buildVisualTransmissionConsentInput', () => {
    const assets = [
      makeAsset({ assetId: 'a1', relativePath: 'screens/one.png', contentHash: HASH_1 }),
      makeAsset({ assetId: 'a2', relativePath: 'screens/two.png', contentHash: HASH_2 })
    ];

    it('returns undefined when no assets are selected (fail-closed)', () => {
      expect(
        buildVisualTransmissionConsentInput({
          assets,
          selectedAssetIds: new Set(),
          providerName: 'antigravity-cli'
        })
      ).toBeUndefined();
    });

    it('includes only explicitly selected asset hashes', () => {
      const consent = buildVisualTransmissionConsentInput({
        assets,
        selectedAssetIds: new Set(['a1']),
        providerName: 'fixture-visual-gateway'
      });

      expect(consent).toBeDefined();
      expect(consent?.consentedAssetHashes).toEqual([HASH_1]);
      expect(consent?.providerName).toBe('fixture-visual-gateway');
      expect(consent?.disclosureSummary).toContain('screens/one.png');
      expect(consent?.disclosureSummary).not.toContain('screens/two.png');
    });
  });

  describe('resolvePinnedDesignPackageTarget', () => {
    it('does not trust stale contract artifactId when active revision changed', () => {
      const designBranch: EpicDesignBranchConfigDto = {
        required: true,
        mode: 'design-brief-return',
        initiativeDesignPackageRevisionId: 'rev-new'
      };
      const contract = {
        pinnedInputs: {
          initiativeDesignPackage: {
            artifactId: 'art-old',
            revisionId: 'rev-old',
            revisionNumber: 1,
            manifestDigest: DIGEST_A
          }
        }
      } as unknown as EpicVisualIntentContractRevisionDto;

      const availableDesigns: DesignArtifactSummaryDto[] = [
        {
          id: 'art-old',
          productId: 'prod-1',
          scope: { kind: 'initiative', productId: 'prod-1', initiativeId: 'init-1' },
          artifactKind: 'initiative-design-package',
          applicability: 'initiative-override',
          title: 'Old Package',
          companionSourceId: 'src-old',
          lifecycleState: 'ACTIVE',
          activeRevisionId: 'rev-old',
          latestRevisionNumber: 1,
          createdAt: NOW,
          createdBy: 'founder-1',
          updatedAt: NOW,
          updatedBy: 'founder-1'
        },
        {
          id: 'art-new',
          productId: 'prod-1',
          scope: { kind: 'initiative', productId: 'prod-1', initiativeId: 'init-1' },
          artifactKind: 'initiative-design-package',
          applicability: 'initiative-override',
          title: 'New Package',
          companionSourceId: 'src-new',
          lifecycleState: 'ACTIVE',
          activeRevisionId: 'rev-new',
          latestRevisionNumber: 1,
          createdAt: NOW,
          createdBy: 'founder-1',
          updatedAt: NOW,
          updatedBy: 'founder-1'
        }
      ];

      expect(resolveContractPinnedRevisionId(contract)).toBe('rev-old');
      expect(
        resolvePinnedDesignPackageTarget({
          designBranch,
          latestVisualIntentContract: contract,
          availableDesigns
        })
      ).toEqual({
        pinnedRevId: 'rev-new',
        pinnedArtifactId: 'art-new'
      });
    });
  });
});
