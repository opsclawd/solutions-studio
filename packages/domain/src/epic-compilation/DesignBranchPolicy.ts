import type { EpicDesignBranchMode } from './EpicCompilationManifest.js';

export interface DesignBranchPolicyInput {
  readonly mode: EpicDesignBranchMode;
  readonly required: boolean;
  readonly productDesignSystemRevisionId?: string | undefined;
  readonly initiativeDesignPackageRevisionId?: string | undefined;
}

export interface DesignBranchPolicyContext {
  /** True when an applicable (non-skipped) Visual Intent Contract revision exists. */
  readonly hasVisualIntentContract?: boolean | undefined;
  /** True when live design artifact revisions were resolved for the candidate. */
  readonly hasLiveDesignRevisions?: boolean | undefined;
}

export interface DesignBranchPolicy {
  /** Design branch is active (governs UI visibility, UI applicability, stage activation, and locator tracking). */
  readonly isDesignActive: boolean;
  /** True when mode === 'design-brief-return' and initiativeDesignPackageRevisionId is not yet attached. */
  readonly isWaitingForDesignReturn: boolean;
  /** True when either productDesignSystemRevisionId or initiativeDesignPackageRevisionId is pinned. */
  readonly hasPinnedDesignRevisions: boolean;
  /** True when an approved/valid Visual Intent Contract is required for readiness/validation. */
  readonly requiresVisualIntentContract: boolean;
  /** True when missing external locators or missing/unapproved design revisions hard-block handoff package assembly. */
  readonly requiresExternalLocatorsForPackage: boolean;
  /** True when SDLC batch manifest generation requires an approved VIC, designLineage, and verified external locators. */
  readonly requiresExternalLocatorsForSdlc: boolean;
}

/**
 * Evaluates canonical design-branch policy booleans from manifest configuration
 * and optional candidate context.
 */
export function evaluateDesignBranchPolicy(
  designBranch: DesignBranchPolicyInput,
  context?: DesignBranchPolicyContext
): DesignBranchPolicy {
  const hasPinnedDesignRevisions =
    Boolean(designBranch.productDesignSystemRevisionId) ||
    Boolean(designBranch.initiativeDesignPackageRevisionId);
  const hasLiveDesignRevisions = Boolean(context?.hasLiveDesignRevisions);
  const hasVisualIntentContract = Boolean(context?.hasVisualIntentContract);

  const isWaitingForDesignReturn =
    designBranch.mode === 'design-brief-return' && !designBranch.initiativeDesignPackageRevisionId;

  const isDesignActive =
    designBranch.mode !== 'no-design' ||
    designBranch.required ||
    hasPinnedDesignRevisions ||
    hasLiveDesignRevisions ||
    hasVisualIntentContract;

  const requiresVisualIntentContract =
    !isWaitingForDesignReturn && (designBranch.required || designBranch.mode !== 'no-design');

  const requiresExternalLocatorsForPackage = Boolean(designBranch.required);

  const requiresExternalLocatorsForSdlc =
    designBranch.required || designBranch.mode !== 'no-design' || hasVisualIntentContract;

  return Object.freeze({
    isDesignActive,
    isWaitingForDesignReturn,
    hasPinnedDesignRevisions,
    requiresVisualIntentContract,
    requiresExternalLocatorsForPackage,
    requiresExternalLocatorsForSdlc
  });
}
