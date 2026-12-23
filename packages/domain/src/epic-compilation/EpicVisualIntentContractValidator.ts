import type {
  EpicVisualIntentContractRevision,
  VisualAnalysisDisclosure,
  VisualIntentPinnedInputs
} from './EpicVisualIntentContract.js';
import { EpicVisualIntentContractValidationError } from './errors.js';

const SHA256_64_REGEX = /^[0-9a-f]{64}$/;
const PIXEL_PERFECT_FORBIDDEN_REGEX =
  /\b(pixel[- ]?perfect|pixel\s+similarity|(?:\d{2,3}(?:\.\d+)?)\s*%\s*pixel)\b/i;

export interface VisualIntentContractValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

export function validateVisualAnalysisDisclosure(
  disclosure: VisualAnalysisDisclosure,
  pinnedInputs: VisualIntentPinnedInputs
): readonly string[] {
  const errors: string[] = [];

  if (!disclosure.providerName.trim()) {
    errors.push('visualAnalysisDisclosure.providerName must be non-empty');
  }
  if (!disclosure.limitationsNotice.trim()) {
    errors.push('visualAnalysisDisclosure.limitationsNotice must be non-empty');
  }

  if (!disclosure.providerSupportsImageInput) {
    if (disclosure.inspectedAssets.length > 0) {
      errors.push(
        'visualAnalysisDisclosure.inspectedAssets must be empty when providerSupportsImageInput is false'
      );
    }
    if (
      disclosure.visualEvidenceMode === 'provider-visual-inspection' ||
      disclosure.visualEvidenceMode === 'hybrid-provider-and-confirmed-observations'
    ) {
      errors.push(
        `visualAnalysisDisclosure.visualEvidenceMode '${disclosure.visualEvidenceMode}' is forbidden when providerSupportsImageInput is false`
      );
    }
  }

  if (disclosure.inspectedAssets.length > 0) {
    if (!disclosure.consentRecordRef || disclosure.consentRecordRef.trim().length === 0) {
      errors.push(
        'visualAnalysisDisclosure.consentRecordRef is required when inspectedAssets is non-empty'
      );
    }
    if (!disclosure.providerMode) {
      errors.push(
        'visualAnalysisDisclosure.providerMode is required when inspectedAssets is non-empty'
      );
    }
    if (pinnedInputs.visualInspectionRecordIds.length === 0) {
      errors.push(
        'pinnedInputs.visualInspectionRecordIds must be non-empty when inspectedAssets is non-empty'
      );
    }
  }

  switch (disclosure.visualEvidenceMode) {
    case 'provider-visual-inspection':
      if (!disclosure.providerSupportsImageInput) {
        errors.push('provider-visual-inspection requires providerSupportsImageInput === true');
      }
      if (disclosure.inspectedAssets.length === 0) {
        errors.push('provider-visual-inspection requires at least one inspectedAsset');
      }
      if (!disclosure.consentRecordRef) {
        errors.push('provider-visual-inspection requires consentRecordRef');
      }
      if (!disclosure.providerMode) {
        errors.push('provider-visual-inspection requires providerMode');
      }
      break;
    case 'founder-confirmed-observations':
      if (disclosure.confirmedObservationIds.length === 0) {
        errors.push('founder-confirmed-observations requires at least one confirmedObservationId');
      }
      break;
    case 'hybrid-provider-and-confirmed-observations':
      if (!disclosure.providerSupportsImageInput) {
        errors.push(
          'hybrid-provider-and-confirmed-observations requires providerSupportsImageInput === true'
        );
      }
      if (disclosure.inspectedAssets.length === 0) {
        errors.push(
          'hybrid-provider-and-confirmed-observations requires at least one inspectedAsset'
        );
      }
      if (!disclosure.consentRecordRef) {
        errors.push('hybrid-provider-and-confirmed-observations requires consentRecordRef');
      }
      if (!disclosure.providerMode) {
        errors.push('hybrid-provider-and-confirmed-observations requires providerMode');
      }
      if (disclosure.confirmedObservationIds.length === 0) {
        errors.push(
          'hybrid-provider-and-confirmed-observations requires at least one confirmedObservationId'
        );
      }
      break;
    case 'metadata-and-text-only':
      if (disclosure.inspectedAssets.length > 0) {
        errors.push('metadata-and-text-only requires inspectedAssets to be empty');
      }
      break;
  }

  return Object.freeze(errors);
}

export function validateVisualIntentContract(
  contract: EpicVisualIntentContractRevision
): VisualIntentContractValidationResult {
  const errors: string[] = [];

  errors.push(
    ...validateVisualAnalysisDisclosure(contract.visualAnalysisDisclosure, contract.pinnedInputs)
  );

  if (
    contract.componentAndTokenRules.referenceHtmlCssPolicy !== 'reference-only-never-auto-implement'
  ) {
    errors.push(
      "componentAndTokenRules.referenceHtmlCssPolicy must be 'reference-only-never-auto-implement'"
    );
  }

  for (const refAsset of contract.referenceOnlyAssets) {
    if (!refAsset.inertOnly || !refAsset.autoImplementForbidden) {
      errors.push(
        `Reference-only asset '${refAsset.relativePath}' must have inertOnly=true and autoImplementForbidden=true`
      );
    }
    if (!SHA256_64_REGEX.test(refAsset.contentHash)) {
      errors.push(`Reference-only asset '${refAsset.relativePath}' has invalid contentHash`);
    }
  }

  if (contract.applicability === 'skipped-no-design') {
    if (!contract.applicabilityRationale?.trim()) {
      errors.push('applicabilityRationale is required when applicability is skipped-no-design');
    }
  } else {
    if (contract.screens.length === 0) {
      errors.push('Applicable visual intent contract must contain at least one screen spec');
    }
    for (const screen of contract.screens) {
      if (screen.sourceReferences.length === 0) {
        errors.push(`Screen '${screen.screenId}' must include at least one sourceReference`);
      }
      for (const ref of screen.sourceReferences) {
        if (!ref.locator.trim()) {
          errors.push(`Screen '${screen.screenId}' has sourceReference with empty locator`);
        }
        if (!SHA256_64_REGEX.test(ref.contentHash)) {
          errors.push(
            `Screen '${screen.screenId}' sourceReference '${ref.locator}' has invalid SHA-256 contentHash`
          );
        }
      }
      if (screen.objectiveVerificationCriteria.length === 0) {
        errors.push(`Screen '${screen.screenId}' must include objectiveVerificationCriteria`);
      }
      for (const criterion of screen.objectiveVerificationCriteria) {
        if (PIXEL_PERFECT_FORBIDDEN_REGEX.test(criterion)) {
          errors.push(
            `Screen '${screen.screenId}' objectiveVerificationCriteria must not promise pixel-perfect or pixel-similarity thresholds: '${criterion}'`
          );
        }
      }
    }
  }

  if (contract.status === 'APPROVED') {
    if (!contract.approvalRecord) {
      errors.push('APPROVED visual intent contract must include approvalRecord');
    } else if (
      contract.approvalRecord.exactRevisionId !== contract.id ||
      contract.approvalRecord.exactContractContentDigest !== contract.contractContentDigest
    ) {
      errors.push('approvalRecord does not match contract revision id or contractContentDigest');
    }
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors)
  });
}

export function assertValidVisualIntentContract(contract: EpicVisualIntentContractRevision): void {
  const result = validateVisualIntentContract(contract);
  if (!result.valid) {
    throw new EpicVisualIntentContractValidationError(result.errors.join('; '));
  }
}

export interface VisualIntentLiveInputs {
  readonly approvedBaselineId: string;
  readonly approvedBaselineDigest: string;
  readonly behavioralSpecRevisionId?: string;
  readonly behavioralSpecDigest?: string;
  readonly policyRevisionId?: string;
  readonly effectivePolicyDigest?: string;
  readonly productDesignSystemRevisionId?: string;
  readonly productDesignSystemManifestDigest?: string;
  readonly productDesignSystemActive?: boolean;
  readonly initiativeDesignPackageRevisionId?: string;
  readonly initiativeDesignPackageManifestDigest?: string;
  readonly initiativeDesignPackageActive?: boolean;
  readonly confirmedDesignObservationsDigest: string;
  readonly openBlockingFindingsCount: number;
}

export interface VisualIntentStalenessEvaluation {
  readonly isStale: boolean;
  readonly staleReasons: readonly string[];
}

export function evaluateVisualIntentContractStaleness(
  contract: EpicVisualIntentContractRevision,
  live: VisualIntentLiveInputs
): VisualIntentStalenessEvaluation {
  const reasons: string[] = [];

  if (contract.status === 'STALE' || contract.status === 'SUPERSEDED') {
    reasons.push(`Contract revision status is '${contract.status}'`);
  }

  const pinned = contract.pinnedInputs;
  if (
    pinned.approvedBaselineId !== live.approvedBaselineId ||
    pinned.approvedBaselineDigest !== live.approvedBaselineDigest
  ) {
    reasons.push(
      `Approved baseline changed from '${pinned.approvedBaselineId}' to '${live.approvedBaselineId}'`
    );
  }

  if (
    pinned.behavioralSpecRevisionId &&
    live.behavioralSpecRevisionId &&
    (pinned.behavioralSpecRevisionId !== live.behavioralSpecRevisionId ||
      pinned.behavioralSpecDigest !== live.behavioralSpecDigest)
  ) {
    reasons.push('Pinned behavioral specification revision or digest changed');
  }

  if (
    pinned.architecturePolicyRef &&
    live.policyRevisionId &&
    (pinned.architecturePolicyRef.policyRevisionId !== live.policyRevisionId ||
      (pinned.architecturePolicyRef.effectivePolicyDigest ??
        pinned.architecturePolicyRef.policyDigest) !== live.effectivePolicyDigest)
  ) {
    reasons.push('Pinned architecture policy revision or digest changed');
  }

  if (pinned.productDesignSystem) {
    if (live.productDesignSystemActive === false) {
      reasons.push(
        `Pinned product design system '${pinned.productDesignSystem.revisionId}' is archived or superseded`
      );
    } else if (
      live.productDesignSystemRevisionId &&
      (pinned.productDesignSystem.revisionId !== live.productDesignSystemRevisionId ||
        pinned.productDesignSystem.manifestDigest !== live.productDesignSystemManifestDigest)
    ) {
      reasons.push('Pinned product design system revision changed');
    }
  } else if (live.productDesignSystemRevisionId && contract.applicability === 'applicable') {
    reasons.push('A new product design system revision is active');
  }

  if (pinned.initiativeDesignPackage) {
    if (live.initiativeDesignPackageActive === false) {
      reasons.push(
        `Pinned initiative design package '${pinned.initiativeDesignPackage.revisionId}' is archived or superseded`
      );
    } else if (
      live.initiativeDesignPackageRevisionId &&
      (pinned.initiativeDesignPackage.revisionId !== live.initiativeDesignPackageRevisionId ||
        pinned.initiativeDesignPackage.manifestDigest !==
          live.initiativeDesignPackageManifestDigest)
    ) {
      reasons.push(
        `Initiative design package changed from '${pinned.initiativeDesignPackage.revisionId}' to '${live.initiativeDesignPackageRevisionId}'`
      );
    }
  } else if (live.initiativeDesignPackageRevisionId && contract.applicability === 'applicable') {
    reasons.push('A new initiative design package revision was attached');
  }

  if (pinned.confirmedDesignObservationsDigest !== live.confirmedDesignObservationsDigest) {
    reasons.push('Confirmed design observations changed since contract compilation');
  }

  return Object.freeze({
    isStale: reasons.length > 0,
    staleReasons: Object.freeze(reasons)
  });
}

export interface VisualIntentReadinessEvaluation {
  readonly isReady: boolean;
  readonly blockerMessages: readonly string[];
}

export function evaluateVisualIntentContractReadiness(
  contract: EpicVisualIntentContractRevision,
  live: VisualIntentLiveInputs
): VisualIntentReadinessEvaluation {
  const blockers: string[] = [];
  const validation = validateVisualIntentContract(contract);
  if (!validation.valid) {
    blockers.push(...validation.errors);
  }
  const staleness = evaluateVisualIntentContractStaleness(contract, live);
  if (staleness.isStale) {
    blockers.push(...staleness.staleReasons);
  }
  if (live.openBlockingFindingsCount > 0) {
    blockers.push(`${live.openBlockingFindingsCount} open blocking design finding(s)`);
  }
  if (contract.reconciliationSummary.unverifiedVisualClaims.length > 0) {
    blockers.push(
      `${contract.reconciliationSummary.unverifiedVisualClaims.length} unverified visual claim(s)`
    );
  }
  const unresolvedDeviations = contract.deviationsAndUnknowns.filter(
    (d) => d.resolutionStatus === 'unresolved'
  );
  if (unresolvedDeviations.length > 0) {
    blockers.push(`${unresolvedDeviations.length} unresolved deviation(s)/unknown(s)`);
  }
  if (contract.status !== 'APPROVED') {
    blockers.push(`Visual intent contract status is '${contract.status}', expected 'APPROVED'`);
  }

  return Object.freeze({
    isReady: blockers.length === 0,
    blockerMessages: Object.freeze(blockers)
  });
}
