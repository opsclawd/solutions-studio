import { describe, expect, it } from 'vitest';
import { evaluateDesignBranchPolicy, type EpicDesignBranchMode } from '../../../src/index.js';

type PinnedRevisionCase = 'none' | 'productDesignSystemOnly' | 'initiativePackageOnly' | 'both';

function buildPinnedRevisions(kind: PinnedRevisionCase): {
  productDesignSystemRevisionId?: string;
  initiativeDesignPackageRevisionId?: string;
} {
  switch (kind) {
    case 'none':
      return {};
    case 'productDesignSystemOnly':
      return { productDesignSystemRevisionId: 'rev-pds-1' };
    case 'initiativePackageOnly':
      return { initiativeDesignPackageRevisionId: 'rev-idp-1' };
    case 'both':
      return {
        productDesignSystemRevisionId: 'rev-pds-1',
        initiativeDesignPackageRevisionId: 'rev-idp-1'
      };
  }
}

describe('evaluateDesignBranchPolicy', () => {
  const modes: readonly EpicDesignBranchMode[] = [
    'no-design',
    'design-first',
    'design-brief-return'
  ];
  const requiredValues = [false, true] as const;
  const pinnedCases: readonly PinnedRevisionCase[] = [
    'none',
    'productDesignSystemOnly',
    'initiativePackageOnly',
    'both'
  ];

  it('returns a frozen policy object', () => {
    const policy = evaluateDesignBranchPolicy({
      mode: 'no-design',
      required: false
    });
    expect(Object.isFrozen(policy)).toBe(true);
  });

  it('evaluates the full matrix of mode x required x pinned revisions without context', () => {
    for (const mode of modes) {
      for (const required of requiredValues) {
        for (const pinnedCase of pinnedCases) {
          const pinned = buildPinnedRevisions(pinnedCase);
          const policy = evaluateDesignBranchPolicy({
            mode,
            required,
            ...pinned
          });

          const expectedHasPinned = pinnedCase !== 'none';
          const expectedHasInitiative =
            pinnedCase === 'initiativePackageOnly' || pinnedCase === 'both';
          const expectedWaiting = mode === 'design-brief-return' && !expectedHasInitiative;
          const expectedIsDesignActive = mode !== 'no-design' || required || expectedHasPinned;
          const expectedRequiresVic = !expectedWaiting && (required || mode !== 'no-design');
          const expectedRequiresForPackage = required;
          const expectedRequiresForSdlc = required || mode !== 'no-design';

          expect(policy, `mode=${mode}, required=${required}, pinned=${pinnedCase}`).toEqual({
            isDesignActive: expectedIsDesignActive,
            isWaitingForDesignReturn: expectedWaiting,
            hasPinnedDesignRevisions: expectedHasPinned,
            requiresVisualIntentContract: expectedRequiresVic,
            requiresExternalLocatorsForPackage: expectedRequiresForPackage,
            requiresExternalLocatorsForSdlc: expectedRequiresForSdlc
          });
        }
      }
    }
  });

  it('preserves non-required export readiness guardrail for design-first + required=false + pinned revisions', () => {
    const policy = evaluateDesignBranchPolicy({
      mode: 'design-first',
      required: false,
      productDesignSystemRevisionId: 'rev-pds-1',
      initiativeDesignPackageRevisionId: 'rev-idp-1'
    });

    expect(policy).toEqual({
      isDesignActive: true,
      isWaitingForDesignReturn: false,
      hasPinnedDesignRevisions: true,
      requiresVisualIntentContract: true,
      requiresExternalLocatorsForPackage: false,
      requiresExternalLocatorsForSdlc: true
    });
  });

  it('incorporates hasVisualIntentContract and hasLiveDesignRevisions context flags across all modes', () => {
    for (const mode of modes) {
      const withVic = evaluateDesignBranchPolicy(
        { mode, required: false },
        { hasVisualIntentContract: true }
      );
      expect(withVic.isDesignActive).toBe(true);
      expect(withVic.requiresExternalLocatorsForSdlc).toBe(true);

      const withLive = evaluateDesignBranchPolicy(
        { mode, required: false },
        { hasLiveDesignRevisions: true }
      );
      expect(withLive.isDesignActive).toBe(true);
      expect(withLive.requiresExternalLocatorsForSdlc).toBe(mode !== 'no-design');

      const withNeither = evaluateDesignBranchPolicy(
        { mode, required: false },
        { hasVisualIntentContract: false, hasLiveDesignRevisions: false }
      );
      expect(withNeither.isDesignActive).toBe(mode !== 'no-design');
      expect(withNeither.requiresExternalLocatorsForSdlc).toBe(mode !== 'no-design');
    }
  });
});
