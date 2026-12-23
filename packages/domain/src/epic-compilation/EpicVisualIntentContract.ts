import type { AuthenticatedActor } from '../identity/AuthenticatedActor.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type {
  ActorId,
  FindingId,
  Instant,
  RequirementRevisionId,
  RequirementsBaselineId
} from '../requirements/ids.js';
import {
  createActorId,
  createRequirementsBaselineId,
  isValidInstant
} from '../requirements/ids.js';
import type {
  ContextManifestId,
  DesignArtifactId,
  DesignArtifactRevisionId,
  InitiativeId,
  ProductId,
  RegisteredRepositoryId,
  RepositorySnapshotId
} from '../product/ids.js';
import {
  createDesignArtifactId,
  createDesignArtifactRevisionId,
  createInitiativeId,
  createProductId
} from '../product/ids.js';
import type { InitiativeScope } from '../product/Scope.js';
import { isLegacyScope, validatePlanningScope } from '../product/Scope.js';
import { LegacyScopeAssignmentError } from '../product/errors.js';
import type { ClarificationProposalId, FounderDecisionId } from '../discovery/ids.js';
import { sha256Hex } from '../roadmap/sha256.js';
import type {
  EpicArchitectureFoundationRevisionId,
  EpicBehavioralSpecRevisionId,
  EpicCompilationCandidateId,
  EpicDesignBriefRevisionId,
  EpicSharedSolutionDesignRevisionId,
  EpicVisualIntentContractId,
  EpicVisualIntentContractRevisionId,
  VisualInspectionRecordId,
  VisualTransmissionConsentId
} from './ids.js';
import {
  createEpicCompilationCandidateId,
  createEpicVisualIntentContractId,
  createEpicVisualIntentContractRevisionId,
  createVisualInspectionRecordId,
  createVisualTransmissionConsentId
} from './ids.js';
import type { ArchitecturePolicyRef } from './EpicCompilationManifest.js';
import {
  EpicVisualIntentContractApprovalBlockedError,
  EpicVisualIntentContractAuthorityViolationError,
  EpicVisualIntentContractValidationError,
  VisualInspectionConsentRequiredError
} from './errors.js';

const SHA256_64_REGEX = /^[0-9a-f]{64}$/;

export const EPIC_VISUAL_INTENT_CONTRACT_STATUSES = [
  'DRAFT',
  'PENDING_DECISIONS',
  'READY_FOR_APPROVAL',
  'APPROVED',
  'STALE',
  'SUPERSEDED'
] as const;
export type EpicVisualIntentContractStatus = (typeof EPIC_VISUAL_INTENT_CONTRACT_STATUSES)[number];

export const VISUAL_INTENT_AUTHORITY_CLASSIFICATIONS = [
  'proposed-visual-intent-contract',
  'founder-approved-visual-intent-contract',
  'superseded-visual-intent-contract'
] as const;
export type VisualIntentAuthorityClassification =
  (typeof VISUAL_INTENT_AUTHORITY_CLASSIFICATIONS)[number];

export const VISUAL_INTENT_APPLICABILITY_VALUES = ['applicable', 'skipped-no-design'] as const;
export type VisualIntentApplicability = (typeof VISUAL_INTENT_APPLICABILITY_VALUES)[number];

export const VISUAL_EVIDENCE_MODES = [
  'provider-visual-inspection',
  'founder-confirmed-observations',
  'hybrid-provider-and-confirmed-observations',
  'metadata-and-text-only'
] as const;
export type VisualEvidenceMode = (typeof VISUAL_EVIDENCE_MODES)[number];

export const VISUAL_PROVIDER_MODES = ['live', 'fixture'] as const;
export type VisualProviderMode = (typeof VISUAL_PROVIDER_MODES)[number];

export const VISUAL_ASSET_OMISSION_REASONS = [
  'provider-unsupported',
  'consent-not-granted',
  'image-size-limit-exceeded',
  'image-count-limit-exceeded',
  'non-image-asset'
] as const;
export type VisualAssetOmissionReason = (typeof VISUAL_ASSET_OMISSION_REASONS)[number];

export const VISUAL_STATE_COVERAGE_STATUSES = ['covered', 'missing', 'not-applicable'] as const;
export type VisualStateCoverageStatus = (typeof VISUAL_STATE_COVERAGE_STATUSES)[number];

export interface VisualTransmissionConsent {
  readonly consentId: VisualTransmissionConsentId;
  readonly actorType: 'human';
  readonly actorId: ActorId;
  readonly designRevisionId: DesignArtifactRevisionId;
  readonly consentedAssetHashes: readonly string[];
  readonly providerName: string;
  readonly disclosureSummary: string;
  readonly consentedAt: Instant;
}

export interface VisualInspectedAssetRef {
  readonly assetId: string;
  readonly relativePath: string;
  readonly contentHash: string;
  readonly mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly byteCount: number;
}

export interface VisualOmittedAssetRef {
  readonly assetId: string;
  readonly relativePath: string;
  readonly reason: VisualAssetOmissionReason;
}

export interface VisualInspectionObservation {
  readonly observationKey: string;
  readonly screenId?: string;
  readonly assetRelativePath: string;
  readonly assetContentHash: string;
  readonly observedElements: readonly string[];
  readonly potentialIssues: readonly string[];
}

export interface VisualInspectionRecord {
  readonly id: VisualInspectionRecordId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly designRevisionId: DesignArtifactRevisionId;
  readonly providerName: string;
  readonly providerMode: VisualProviderMode;
  readonly consent: VisualTransmissionConsent;
  readonly inspectedAssets: readonly VisualInspectedAssetRef[];
  readonly omittedAssets: readonly VisualOmittedAssetRef[];
  readonly observations: readonly VisualInspectionObservation[];
  readonly summary: string;
  readonly createdAt: Instant;
  readonly createdBy: ActorId;
}

export interface VisualAnalysisDisclosure {
  readonly visualEvidenceMode: VisualEvidenceMode;
  readonly providerName: string;
  readonly providerSupportsImageInput: boolean;
  readonly providerMode?: VisualProviderMode;
  readonly consentRecordRef?: VisualTransmissionConsentId;
  readonly inspectedAssets: readonly VisualInspectedAssetRef[];
  readonly omittedAssets: readonly VisualOmittedAssetRef[];
  readonly confirmedObservationIds: readonly string[];
  readonly limitationsNotice: string;
}

export interface VisualIntentScreenStateSpec {
  readonly stateKind: 'loading' | 'empty' | 'error' | 'success' | 'custom';
  readonly stateLabel: string;
  readonly coverageStatus: VisualStateCoverageStatus;
  readonly notes?: string;
}

export interface VisualIntentSourceReference {
  readonly locator: string;
  readonly assetRelativePath: string;
  readonly contentHash: string;
  readonly evidenceKind:
    | 'screen-metadata'
    | 'provider-visual-inspection'
    | 'founder-confirmed-observation'
    | 'design-rules';
}

export interface VisualIntentScreenSpec {
  readonly screenId: string;
  readonly label: string;
  readonly route: string;
  readonly viewports: readonly string[];
  readonly states: readonly VisualIntentScreenStateSpec[];
  readonly layoutExpectations: readonly string[];
  readonly interactionExpectations: readonly string[];
  readonly accessibilityExpectations: readonly string[];
  readonly sourceReferences: readonly VisualIntentSourceReference[];
  readonly linkedRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly applicableStoryKeys: readonly string[];
  readonly objectiveVerificationCriteria: readonly string[];
}

export interface VisualIntentComponentTokenRule {
  readonly ruleKey: string;
  readonly source:
    'product-design-system' | 'initiative-design-package' | 'observed-repository-convention';
  readonly normative: boolean;
  readonly rule: string;
  readonly tokensOrComponents: readonly string[];
}

export interface VisualIntentComponentAndTokenRules {
  readonly rules: readonly VisualIntentComponentTokenRule[];
  readonly referenceHtmlCssPolicy: 'reference-only-never-auto-implement';
}

export interface VisualIntentReferenceOnlyAsset {
  readonly assetId: string;
  readonly relativePath: string;
  readonly assetRole: 'reference-html' | 'reference-css';
  readonly contentHash: string;
  readonly inertOnly: true;
  readonly autoImplementForbidden: true;
}

export interface VisualIntentDeviation {
  readonly deviationKey: string;
  readonly category: 'deviation' | 'unknown';
  readonly description: string;
  readonly resolutionStatus: 'unresolved' | 'resolved-by-decision' | 'accepted-unknown';
  readonly decisionId?: FounderDecisionId;
  readonly rationale?: string;
}

export interface VisualIntentDerivedCandidateRef {
  readonly requirementId: string;
  readonly evidenceBasis: 'design-observed-element' | 'design-inferred-behavior';
  readonly locator: string;
}

export interface VisualIntentReconciliationSummary {
  readonly linkedFindingIds: readonly FindingId[];
  readonly linkedProposalIds: readonly ClarificationProposalId[];
  readonly derivedCandidates: readonly VisualIntentDerivedCandidateRef[];
  readonly resolvedSharedDesignDivergenceKeys: readonly string[];
  readonly unverifiedVisualClaims: readonly string[];
}

export interface VisualIntentPinnedInputs {
  readonly approvedBaselineId: RequirementsBaselineId;
  readonly approvedBaselineDigest: string;
  readonly behavioralSpecRevisionId?: EpicBehavioralSpecRevisionId;
  readonly behavioralSpecDigest?: string;
  readonly architecturePolicyRef?: ArchitecturePolicyRef;
  readonly architectureFoundationRevisionId?: EpicArchitectureFoundationRevisionId;
  readonly sharedSolutionDesignRevisionId?: EpicSharedSolutionDesignRevisionId;
  readonly repositorySnapshot?: {
    readonly repositoryId: RegisteredRepositoryId;
    readonly snapshotId: RepositorySnapshotId;
    readonly commitSha: string;
  };
  readonly productDesignSystem?: {
    readonly artifactId: DesignArtifactId;
    readonly revisionId: DesignArtifactRevisionId;
    readonly revisionNumber: number;
    readonly manifestDigest: string;
  };
  readonly initiativeDesignPackage?: {
    readonly artifactId: DesignArtifactId;
    readonly revisionId: DesignArtifactRevisionId;
    readonly revisionNumber: number;
    readonly manifestDigest: string;
  };
  readonly designBriefRevisionId?: EpicDesignBriefRevisionId;
  readonly designBriefDigest?: string;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly confirmedDesignObservationsDigest: string;
  readonly visualInspectionRecordIds: readonly VisualInspectionRecordId[];
}

export interface VisualIntentApprovalRecord {
  readonly actorId: ActorId;
  readonly actorType: 'human';
  readonly exactRevisionId: EpicVisualIntentContractRevisionId;
  readonly exactContractContentDigest: string;
  readonly rationale: string;
  readonly scopeBoundaryAck: 'visual-intent-only-not-business-logic';
  readonly approvedAt: Instant;
}

export interface EpicVisualIntentContractRevision {
  readonly id: EpicVisualIntentContractRevisionId;
  readonly contractId: EpicVisualIntentContractId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly scope: InitiativeScope;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: EpicVisualIntentContractRevisionId;
  readonly status: EpicVisualIntentContractStatus;
  readonly authorityClassification: VisualIntentAuthorityClassification;
  readonly applicability: VisualIntentApplicability;
  readonly applicabilityRationale?: string;
  readonly pinnedInputs: VisualIntentPinnedInputs;
  readonly visualAnalysisDisclosure: VisualAnalysisDisclosure;
  readonly screens: readonly VisualIntentScreenSpec[];
  readonly componentAndTokenRules: VisualIntentComponentAndTokenRules;
  readonly referenceOnlyAssets: readonly VisualIntentReferenceOnlyAsset[];
  readonly deviationsAndUnknowns: readonly VisualIntentDeviation[];
  readonly reconciliationSummary: VisualIntentReconciliationSummary;
  readonly inputDigest: string;
  readonly screensDigest: string;
  readonly contractContentDigest: string;
  readonly downstreamBundleDigest: string;
  readonly approvalRecord?: VisualIntentApprovalRecord;
  readonly createdAt: Instant;
  readonly createdBy: ActorId;
}

export function createVisualTransmissionConsent(input: {
  readonly consentId: VisualTransmissionConsentId | string;
  readonly actor: AuthenticatedActor;
  readonly designRevisionId: DesignArtifactRevisionId | string;
  readonly consentedAssetHashes: readonly string[];
  readonly providerName: string;
  readonly disclosureSummary: string;
  readonly consentedAt: Instant | string;
}): VisualTransmissionConsent {
  if (input.actor.actorType !== 'human') {
    throw new VisualInspectionConsentRequiredError(
      `Visual transmission consent requires a human actor, got '${input.actor.actorType}'`
    );
  }
  if (!isValidInstant(input.consentedAt)) {
    throw new EpicVisualIntentContractValidationError(
      `Invalid consentedAt instant: '${input.consentedAt}'`
    );
  }
  if (input.consentedAssetHashes.length === 0) {
    throw new VisualInspectionConsentRequiredError(
      'Visual transmission consent must specify at least one asset SHA-256 hash'
    );
  }
  for (const hash of input.consentedAssetHashes) {
    if (!SHA256_64_REGEX.test(hash)) {
      throw new EpicVisualIntentContractValidationError(
        `Invalid consentedAssetHash '${hash}': expected 64-char SHA-256 hex`
      );
    }
  }
  const providerName = input.providerName.trim();
  const disclosureSummary = input.disclosureSummary.trim();
  if (!providerName || !disclosureSummary) {
    throw new VisualInspectionConsentRequiredError(
      'Visual transmission consent requires non-empty providerName and disclosureSummary'
    );
  }

  return Object.freeze({
    consentId: createVisualTransmissionConsentId(input.consentId),
    actorType: 'human',
    actorId: input.actor.id,
    designRevisionId: createDesignArtifactRevisionId(input.designRevisionId),
    consentedAssetHashes: Object.freeze([...new Set(input.consentedAssetHashes)].sort()),
    providerName,
    disclosureSummary,
    consentedAt: input.consentedAt as Instant
  });
}

export function createVisualInspectionRecord(input: {
  readonly id: VisualInspectionRecordId | string;
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly candidateId: EpicCompilationCandidateId | string;
  readonly designRevisionId: DesignArtifactRevisionId | string;
  readonly providerName: string;
  readonly providerMode: VisualProviderMode;
  readonly consent: VisualTransmissionConsent;
  readonly inspectedAssets: readonly VisualInspectedAssetRef[];
  readonly omittedAssets: readonly VisualOmittedAssetRef[];
  readonly observations: readonly VisualInspectionObservation[];
  readonly summary: string;
  readonly createdAt: Instant | string;
  readonly createdBy: ActorId | string;
}): VisualInspectionRecord {
  if (!VISUAL_PROVIDER_MODES.includes(input.providerMode)) {
    throw new EpicVisualIntentContractValidationError(
      `Invalid providerMode '${String(input.providerMode)}'`
    );
  }
  if (!isValidInstant(input.createdAt)) {
    throw new EpicVisualIntentContractValidationError(`Invalid createdAt '${input.createdAt}'`);
  }
  return Object.freeze({
    id: createVisualInspectionRecordId(input.id),
    productId: createProductId(input.productId),
    initiativeId: createInitiativeId(input.initiativeId),
    candidateId: createEpicCompilationCandidateId(input.candidateId),
    designRevisionId: createDesignArtifactRevisionId(input.designRevisionId),
    providerName: input.providerName.trim(),
    providerMode: input.providerMode,
    consent: input.consent,
    inspectedAssets: Object.freeze(input.inspectedAssets.map((a) => Object.freeze({ ...a }))),
    omittedAssets: Object.freeze(input.omittedAssets.map((a) => Object.freeze({ ...a }))),
    observations: Object.freeze(
      input.observations.map((o) =>
        Object.freeze({
          ...o,
          observedElements: Object.freeze([...o.observedElements]),
          potentialIssues: Object.freeze([...o.potentialIssues])
        })
      )
    ),
    summary: input.summary.trim(),
    createdAt: input.createdAt as Instant,
    createdBy: createActorId(input.createdBy)
  });
}

export interface CreateEpicVisualIntentContractRevisionInput {
  readonly id: EpicVisualIntentContractRevisionId | string;
  readonly contractId: EpicVisualIntentContractId | string;
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly candidateId: EpicCompilationCandidateId | string;
  readonly scope: InitiativeScope;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: EpicVisualIntentContractRevisionId | string;
  readonly status: EpicVisualIntentContractStatus;
  readonly authorityClassification?: VisualIntentAuthorityClassification;
  readonly applicability: VisualIntentApplicability;
  readonly applicabilityRationale?: string;
  readonly pinnedInputs: VisualIntentPinnedInputs;
  readonly visualAnalysisDisclosure: VisualAnalysisDisclosure;
  readonly screens: readonly VisualIntentScreenSpec[];
  readonly componentAndTokenRules: VisualIntentComponentAndTokenRules;
  readonly referenceOnlyAssets: readonly VisualIntentReferenceOnlyAsset[];
  readonly deviationsAndUnknowns: readonly VisualIntentDeviation[];
  readonly reconciliationSummary: VisualIntentReconciliationSummary;
  readonly approvalRecord?: VisualIntentApprovalRecord;
  readonly createdAt: Instant | string;
  readonly createdBy: ActorId | string;
}

export function createEpicVisualIntentContractRevision(
  input: CreateEpicVisualIntentContractRevisionInput
): EpicVisualIntentContractRevision {
  const id = createEpicVisualIntentContractRevisionId(input.id);
  const contractId = createEpicVisualIntentContractId(input.contractId);
  const productId = createProductId(input.productId);
  const initiativeId = createInitiativeId(input.initiativeId);
  const candidateId = createEpicCompilationCandidateId(input.candidateId);

  if (isLegacyScope(input.scope)) {
    throw new LegacyScopeAssignmentError('EpicVisualIntentContractRevision');
  }
  const scope = validatePlanningScope(input.scope) as InitiativeScope;
  if (
    scope.kind !== 'initiative' ||
    scope.productId !== productId ||
    scope.initiativeId !== initiativeId
  ) {
    throw new EpicVisualIntentContractValidationError(
      'EpicVisualIntentContractRevision scope must match its productId and initiativeId'
    );
  }
  if (!Number.isInteger(input.revisionNumber) || input.revisionNumber < 1) {
    throw new EpicVisualIntentContractValidationError(
      `Invalid visual intent contract revisionNumber: ${input.revisionNumber}`
    );
  }
  if (!EPIC_VISUAL_INTENT_CONTRACT_STATUSES.includes(input.status)) {
    throw new EpicVisualIntentContractValidationError(`Invalid status '${input.status}'`);
  }
  if (!VISUAL_INTENT_APPLICABILITY_VALUES.includes(input.applicability)) {
    throw new EpicVisualIntentContractValidationError(
      `Invalid applicability '${input.applicability}'`
    );
  }
  if (!isValidInstant(input.createdAt)) {
    throw new EpicVisualIntentContractValidationError(`Invalid createdAt '${input.createdAt}'`);
  }

  const baselineId = createRequirementsBaselineId(input.pinnedInputs.approvedBaselineId);
  if (!SHA256_64_REGEX.test(input.pinnedInputs.approvedBaselineDigest)) {
    throw new EpicVisualIntentContractValidationError(
      'pinnedInputs.approvedBaselineDigest must be a 64-char SHA-256 hex digest'
    );
  }
  if (!SHA256_64_REGEX.test(input.pinnedInputs.confirmedDesignObservationsDigest)) {
    throw new EpicVisualIntentContractValidationError(
      'pinnedInputs.confirmedDesignObservationsDigest must be a 64-char SHA-256 hex digest'
    );
  }

  const pinnedInputs: VisualIntentPinnedInputs = Object.freeze({
    ...input.pinnedInputs,
    approvedBaselineId: baselineId,
    ...(input.pinnedInputs.productDesignSystem
      ? {
          productDesignSystem: Object.freeze({
            artifactId: createDesignArtifactId(input.pinnedInputs.productDesignSystem.artifactId),
            revisionId: createDesignArtifactRevisionId(
              input.pinnedInputs.productDesignSystem.revisionId
            ),
            revisionNumber: input.pinnedInputs.productDesignSystem.revisionNumber,
            manifestDigest: input.pinnedInputs.productDesignSystem.manifestDigest
          })
        }
      : {}),
    ...(input.pinnedInputs.initiativeDesignPackage
      ? {
          initiativeDesignPackage: Object.freeze({
            artifactId: createDesignArtifactId(
              input.pinnedInputs.initiativeDesignPackage.artifactId
            ),
            revisionId: createDesignArtifactRevisionId(
              input.pinnedInputs.initiativeDesignPackage.revisionId
            ),
            revisionNumber: input.pinnedInputs.initiativeDesignPackage.revisionNumber,
            manifestDigest: input.pinnedInputs.initiativeDesignPackage.manifestDigest
          })
        }
      : {}),
    visualInspectionRecordIds: Object.freeze([...input.pinnedInputs.visualInspectionRecordIds])
  });

  const visualAnalysisDisclosure: VisualAnalysisDisclosure = Object.freeze({
    ...input.visualAnalysisDisclosure,
    inspectedAssets: Object.freeze(
      input.visualAnalysisDisclosure.inspectedAssets.map((a) => Object.freeze({ ...a }))
    ),
    omittedAssets: Object.freeze(
      input.visualAnalysisDisclosure.omittedAssets.map((a) => Object.freeze({ ...a }))
    ),
    confirmedObservationIds: Object.freeze([
      ...input.visualAnalysisDisclosure.confirmedObservationIds
    ])
  });

  const screens = Object.freeze(
    input.screens.map((s) =>
      Object.freeze({
        ...s,
        viewports: Object.freeze([...s.viewports]),
        states: Object.freeze(s.states.map((st) => Object.freeze({ ...st }))),
        layoutExpectations: Object.freeze([...s.layoutExpectations]),
        interactionExpectations: Object.freeze([...s.interactionExpectations]),
        accessibilityExpectations: Object.freeze([...s.accessibilityExpectations]),
        sourceReferences: Object.freeze(s.sourceReferences.map((r) => Object.freeze({ ...r }))),
        linkedRequirementRevisionIds: Object.freeze([...s.linkedRequirementRevisionIds]),
        applicableStoryKeys: Object.freeze([...s.applicableStoryKeys]),
        objectiveVerificationCriteria: Object.freeze([...s.objectiveVerificationCriteria])
      })
    )
  );

  const componentAndTokenRules: VisualIntentComponentAndTokenRules = Object.freeze({
    rules: Object.freeze(
      input.componentAndTokenRules.rules.map((r) =>
        Object.freeze({ ...r, tokensOrComponents: Object.freeze([...r.tokensOrComponents]) })
      )
    ),
    referenceHtmlCssPolicy: input.componentAndTokenRules.referenceHtmlCssPolicy
  });

  const referenceOnlyAssets = Object.freeze(
    input.referenceOnlyAssets.map((a) => Object.freeze({ ...a }))
  );
  const deviationsAndUnknowns = Object.freeze(
    input.deviationsAndUnknowns.map((d) => Object.freeze({ ...d }))
  );
  const reconciliationSummary: VisualIntentReconciliationSummary = Object.freeze({
    linkedFindingIds: Object.freeze([...input.reconciliationSummary.linkedFindingIds]),
    linkedProposalIds: Object.freeze([...input.reconciliationSummary.linkedProposalIds]),
    derivedCandidates: Object.freeze(
      input.reconciliationSummary.derivedCandidates.map((c) => Object.freeze({ ...c }))
    ),
    resolvedSharedDesignDivergenceKeys: Object.freeze([
      ...input.reconciliationSummary.resolvedSharedDesignDivergenceKeys
    ]),
    unverifiedVisualClaims: Object.freeze([...input.reconciliationSummary.unverifiedVisualClaims])
  });

  const inputDigest = sha256Hex(JSON.stringify(pinnedInputs));
  const screensDigest = sha256Hex(JSON.stringify(screens));
  const contractContentDigest = sha256Hex(
    JSON.stringify({
      applicability: input.applicability,
      applicabilityRationale: input.applicabilityRationale ?? null,
      pinnedInputs,
      visualAnalysisDisclosure,
      screens,
      componentAndTokenRules,
      referenceOnlyAssets,
      deviationsAndUnknowns,
      reconciliationSummary
    })
  );
  const downstreamBundleDigest = sha256Hex(
    JSON.stringify({
      contractContentDigest,
      screensDigest,
      referenceOnlyAssets: referenceOnlyAssets.map((a) => ({
        relativePath: a.relativePath,
        contentHash: a.contentHash
      }))
    })
  );

  const authorityClassification: VisualIntentAuthorityClassification =
    input.authorityClassification ??
    (input.status === 'APPROVED'
      ? 'founder-approved-visual-intent-contract'
      : input.status === 'SUPERSEDED'
        ? 'superseded-visual-intent-contract'
        : 'proposed-visual-intent-contract');

  return Object.freeze({
    id,
    contractId,
    productId,
    initiativeId,
    candidateId,
    scope,
    revisionNumber: input.revisionNumber,
    ...(input.supersedesRevisionId
      ? {
          supersedesRevisionId: createEpicVisualIntentContractRevisionId(input.supersedesRevisionId)
        }
      : {}),
    status: input.status,
    authorityClassification,
    applicability: input.applicability,
    ...(input.applicabilityRationale?.trim()
      ? { applicabilityRationale: input.applicabilityRationale.trim() }
      : {}),
    pinnedInputs,
    visualAnalysisDisclosure,
    screens,
    componentAndTokenRules,
    referenceOnlyAssets,
    deviationsAndUnknowns,
    reconciliationSummary,
    inputDigest,
    screensDigest,
    contractContentDigest,
    downstreamBundleDigest,
    ...(input.approvalRecord ? { approvalRecord: Object.freeze({ ...input.approvalRecord }) } : {}),
    createdAt: input.createdAt as Instant,
    createdBy: createActorId(input.createdBy)
  });
}

export function approveEpicVisualIntentContractRevision(params: {
  readonly revision: EpicVisualIntentContractRevision;
  readonly actor: AuthenticatedActor;
  readonly rationale: string;
  readonly scopeBoundaryAck: 'visual-intent-only-not-business-logic';
  readonly approvedAt: Instant | string;
}): EpicVisualIntentContractRevision {
  if (params.actor.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      `Epic visual intent contract approval requires a human actor, got '${params.actor.actorType}'`
    );
  }
  if (params.scopeBoundaryAck !== 'visual-intent-only-not-business-logic') {
    throw new EpicVisualIntentContractAuthorityViolationError(
      'Approval must acknowledge scopeBoundaryAck = "visual-intent-only-not-business-logic"'
    );
  }
  const rationale = params.rationale.trim();
  if (!rationale) {
    throw new EpicVisualIntentContractApprovalBlockedError(params.revision.id, [
      'Approval rationale must be non-empty'
    ]);
  }
  if (!isValidInstant(params.approvedAt)) {
    throw new EpicVisualIntentContractValidationError(
      `Invalid approvedAt instant: '${params.approvedAt}'`
    );
  }
  if (params.revision.status !== 'READY_FOR_APPROVAL') {
    throw new EpicVisualIntentContractApprovalBlockedError(params.revision.id, [
      `Contract revision status is '${params.revision.status}', expected 'READY_FOR_APPROVAL'`
    ]);
  }
  if (params.revision.reconciliationSummary.unverifiedVisualClaims.length > 0) {
    throw new EpicVisualIntentContractApprovalBlockedError(params.revision.id, [
      `Contract has ${params.revision.reconciliationSummary.unverifiedVisualClaims.length} unverified visual claim(s)`
    ]);
  }
  const unresolvedDeviations = params.revision.deviationsAndUnknowns.filter(
    (d) => d.resolutionStatus === 'unresolved'
  );
  if (unresolvedDeviations.length > 0) {
    throw new EpicVisualIntentContractApprovalBlockedError(params.revision.id, [
      `Contract has ${unresolvedDeviations.length} unresolved deviation(s)/unknown(s)`
    ]);
  }

  const approvalRecord: VisualIntentApprovalRecord = Object.freeze({
    actorId: params.actor.id,
    actorType: 'human',
    exactRevisionId: params.revision.id,
    exactContractContentDigest: params.revision.contractContentDigest,
    rationale,
    scopeBoundaryAck: 'visual-intent-only-not-business-logic',
    approvedAt: params.approvedAt as Instant
  });

  return Object.freeze({
    ...params.revision,
    status: 'APPROVED',
    authorityClassification: 'founder-approved-visual-intent-contract',
    approvalRecord
  });
}
