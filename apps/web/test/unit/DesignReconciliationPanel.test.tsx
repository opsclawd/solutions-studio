import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type {
  EpicDesignBranchConfigDto,
  EpicVisualIntentContractRevisionDto
} from '@solutions-studio/contracts';
import { createInstant } from '@solutions-studio/domain';
import {
  DesignReconciliationPanel,
  type PinnedDesignPackageState
} from '../../src/features/epic/components/DesignReconciliationPanel';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const HASH_1 = '1'.repeat(64);
const HASH_2 = '2'.repeat(64);
const DIGEST_A = 'a'.repeat(64);

const DESIGN_BRANCH: EpicDesignBranchConfigDto = {
  required: true,
  mode: 'design-brief-return',
  initiativeDesignPackageRevisionId: 'rev-1'
};

function makePinnedPackage(): PinnedDesignPackageState {
  return {
    artifactId: 'art-1',
    revisionId: 'rev-1',
    assets: [
      {
        assetId: 'asset-1',
        relativePath: 'screens/checkout.png',
        assetRole: 'screenshot',
        mimeType: 'image/png',
        byteCount: 4096,
        contentHash: HASH_1,
        objectKey: 'obj/1',
        imageDimensions: { width: 1280, height: 800 }
      },
      {
        assetId: 'asset-2',
        relativePath: 'screens/empty-cart.png',
        assetRole: 'screenshot',
        mimeType: 'image/png',
        byteCount: 2048,
        contentHash: HASH_2,
        objectKey: 'obj/2'
      }
    ],
    screens: [
      {
        screenId: 'checkout-main',
        label: 'Checkout Main',
        route: '/checkout',
        assetPaths: ['screens/checkout.png']
      }
    ]
  };
}

function makeContract(): EpicVisualIntentContractRevisionDto {
  return {
    id: 'vic-rev-1',
    contractId: 'vic-1',
    productId: 'prod-1',
    initiativeId: 'init-1',
    candidateId: 'cand-1',
    scope: { kind: 'initiative', productId: 'prod-1', initiativeId: 'init-1' },
    revisionNumber: 1,
    status: 'READY_FOR_APPROVAL',
    authorityClassification: 'proposed-visual-intent-contract',
    applicability: 'applicable',
    pinnedInputs: {
      approvedBaselineId: 'base-1',
      approvedBaselineDigest: DIGEST_A,
      initiativeDesignPackage: {
        artifactId: 'art-1',
        revisionId: 'rev-1',
        revisionNumber: 1,
        manifestDigest: DIGEST_A
      },
      confirmedDesignObservationsDigest: DIGEST_A,
      visualInspectionRecordIds: ['vis-1']
    },
    visualAnalysisDisclosure: {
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
          byteCount: 4096
        }
      ],
      omittedAssets: [
        {
          assetId: 'asset-2',
          relativePath: 'screens/empty-cart.png',
          reason: 'consent-not-granted'
        }
      ],
      confirmedObservationIds: ['obs-checkout-main'],
      limitationsNotice: 'Only consented screenshots were inspected.'
    },
    screens: [],
    componentAndTokenRules: {
      rules: [],
      referenceHtmlCssPolicy: 'reference-only-never-auto-implement'
    },
    referenceOnlyAssets: [],
    deviationsAndUnknowns: [],
    reconciliationSummary: {
      linkedFindingIds: [],
      linkedProposalIds: [],
      derivedCandidates: [],
      resolvedSharedDesignDivergenceKeys: [],
      unverifiedVisualClaims: []
    },
    inputDigest: DIGEST_A,
    screensDigest: DIGEST_A,
    contractContentDigest: DIGEST_A,
    downstreamBundleDigest: DIGEST_A,
    createdAt: NOW,
    createdBy: 'agent-1'
  };
}

describe('DesignReconciliationPanel', () => {
  it('renders per-asset consent cards, inspection badges, plain-English guidance, pre-populated rows, and preserved hooks', () => {
    const html = renderToStaticMarkup(
      <DesignReconciliationPanel
        productId="prod-1"
        initiativeId="init-1"
        candidateId="cand-1"
        designBranch={DESIGN_BRANCH}
        latestVisualIntentContract={makeContract()}
        onUpdated={vi.fn()}
        initialPinnedPackage={makePinnedPackage()}
      />
    );

    expect(html).toContain('data-testid="design-reconciliation-import-link"');
    expect(html).toContain('data-testid="visual-transmission-consent-panel"');
    expect(html).toContain('data-testid="visual-transmission-consent-checkbox"');
    expect(html).toContain('data-testid="design-reconciliation-guidance-inspection"');
    expect(html).toContain('data-testid="design-reconciliation-guidance-observations"');

    // Per-asset cards and inspection status badges
    expect(html).toContain('data-testid="design-asset-card-asset-1"');
    expect(html).toContain('data-testid="design-asset-consent-asset-1"');
    expect(html).toContain('data-testid="design-asset-status-asset-1"');
    expect(html).toContain('Inspected');

    expect(html).toContain('data-testid="design-asset-card-asset-2"');
    expect(html).toContain('Omitted (consent not granted)');

    // Pre-populated per-screen observation rows
    expect(html).toContain('data-testid="design-observation-row-checkout-main"');
    expect(html).toContain('data-testid="design-observation-element-checkout-main"');
    expect(html).toContain('data-testid="design-observation-note-checkout-main"');
    expect(html).toContain('data-testid="design-observation-save-checkout-main"');
    expect(html).toContain('data-testid="design-observation-saved-checkout-main"');

    expect(html).toContain('data-testid="design-observation-row-empty-cart"');

    // Fail-closed defaults: reconcile starts without consent, approval button disabled
    expect(html).toContain('Reconcile Design');
    expect(html).toContain('Approval rationale (visual intent only, not business logic)');
    expect(html).toContain('Approve Visual Intent');
  });

  it('falls back to manual Screen ID input when no screenshots are attached', () => {
    const html = renderToStaticMarkup(
      <DesignReconciliationPanel
        productId="prod-1"
        initiativeId="init-1"
        candidateId="cand-1"
        designBranch={{ required: true, mode: 'design-brief-return' }}
        onUpdated={vi.fn()}
      />
    );

    expect(html).toContain('placeholder="Screen ID"');
    expect(html).toContain('data-testid="design-reconciliation-guidance-observations"');
    expect(html).not.toContain('data-testid="visual-transmission-consent-panel"');
  });
});
