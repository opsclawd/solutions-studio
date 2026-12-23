import type { ActorId, Instant, RequirementsBaselineId } from '../requirements/ids.js';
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
import { sha256Hex } from '../roadmap/sha256.js';
import type {
  EpicArchitectureFoundationRevisionId,
  EpicBehavioralSpecRevisionId,
  EpicCompilationCandidateId,
  EpicDesignBriefId,
  EpicDesignBriefRevisionId,
  EpicSharedSolutionDesignRevisionId
} from './ids.js';
import {
  createEpicCompilationCandidateId,
  createEpicDesignBriefId,
  createEpicDesignBriefRevisionId
} from './ids.js';
import type { ArchitecturePolicyRef, PinnedSourceRevisionRef } from './EpicCompilationManifest.js';
import { EpicDesignBriefValidationError } from './errors.js';
import { renderDesignBriefMarkdown } from './EpicDesignBriefMarkdown.js';

const SHA256_64_REGEX = /^[0-9a-f]{64}$/;

export const EPIC_DESIGN_BRIEF_STATUSES = ['ACTIVE', 'SUPERSEDED', 'STALE'] as const;
export type EpicDesignBriefStatus = (typeof EPIC_DESIGN_BRIEF_STATUSES)[number];

export const DESIGN_BRIEF_KNOWN_STATE_KINDS = [
  'loading',
  'empty',
  'error',
  'success',
  'custom'
] as const;
export type DesignBriefKnownStateKind = (typeof DESIGN_BRIEF_KNOWN_STATE_KINDS)[number];

export interface DesignBriefActorEntry {
  readonly actorKey: string;
  readonly label: string;
  readonly permissionsSummary: string;
  readonly sourceRequirementIds: readonly string[];
}

export interface DesignBriefJourneyEntry {
  readonly journeyKey: string;
  readonly title: string;
  readonly actors: readonly string[];
  readonly steps: readonly string[];
  readonly sourceRequirementIds: readonly string[];
}

export interface DesignBriefScreenRouteEntry {
  readonly screenKey: string;
  readonly label: string;
  readonly route: string;
  readonly purpose: string;
  readonly primaryActors: readonly string[];
  readonly linkedRequirementIds: readonly string[];
}

export interface DesignBriefKnownStateEntry {
  readonly screenKey: string;
  readonly stateKind: DesignBriefKnownStateKind;
  readonly stateLabel: string;
  readonly behaviorSummary: string;
  readonly recoveryOrCta?: string;
}

export interface DesignBriefInteractionEntry {
  readonly interactionKey: string;
  readonly screenKey: string;
  readonly trigger: string;
  readonly expectedOutcome: string;
  readonly isDestructive: boolean;
  readonly authorizationRule?: string;
}

export interface DesignBriefResponsiveExpectation {
  readonly breakpoint: string;
  readonly viewportRange: string;
  readonly layoutExpectation: string;
}

export interface DesignBriefAccessibilityExpectation {
  readonly standard: string;
  readonly requirement: string;
  readonly verificationHint: string;
}

export interface DesignBriefDesignSystemConstraint {
  readonly constraintKey: string;
  readonly source: 'product-design-system' | 'architecture-policy';
  readonly rule: string;
  readonly tokensOrComponents: readonly string[];
}

export interface DesignBriefObservedRepoUiConvention {
  readonly conventionKey: string;
  readonly authority: 'observed-repository-convention';
  readonly observation: string;
  readonly evidencePaths: readonly string[];
}

export interface DesignBriefBusinessPolicyBoundary {
  readonly boundaryKey: string;
  readonly category: 'business-logic' | 'policy' | 'reference-artifact-boundary';
  readonly statement: string;
  readonly sourceRefs: readonly string[];
}

export interface DesignBriefAssumptionEntry {
  readonly assumptionKey: string;
  readonly statement: string;
  readonly impactIfWrong: string;
}

export interface DesignBriefUnresolvedDecisionEntry {
  readonly decisionKey: string;
  readonly title: string;
  readonly question: string;
  readonly blocking: boolean;
}

export interface DesignBriefDisclosurePreview {
  readonly includedSections: readonly string[];
  readonly includedRevisions: readonly string[];
  readonly omittedItems: readonly string[];
  readonly containsCredentials: false;
  readonly safeForExternalManualTransfer: true;
  readonly transferNotice: string;
}

export interface DesignBriefPinnedInputs {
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
  readonly pinnedSourceRevisions: readonly PinnedSourceRevisionRef[];
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
}

export interface EpicDesignBriefRevision {
  readonly id: EpicDesignBriefRevisionId;
  readonly briefId: EpicDesignBriefId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly scope: InitiativeScope;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: EpicDesignBriefRevisionId;
  readonly status: EpicDesignBriefStatus;
  readonly title: string;
  readonly summary: string;
  readonly pinnedInputs: DesignBriefPinnedInputs;
  readonly actors: readonly DesignBriefActorEntry[];
  readonly journeys: readonly DesignBriefJourneyEntry[];
  readonly screensAndRoutes: readonly DesignBriefScreenRouteEntry[];
  readonly knownStates: readonly DesignBriefKnownStateEntry[];
  readonly interactions: readonly DesignBriefInteractionEntry[];
  readonly responsiveExpectations: readonly DesignBriefResponsiveExpectation[];
  readonly accessibilityExpectations: readonly DesignBriefAccessibilityExpectation[];
  readonly productDesignSystemConstraints: readonly DesignBriefDesignSystemConstraint[];
  readonly repositoryUiConventions: readonly DesignBriefObservedRepoUiConvention[];
  readonly businessAndPolicyBoundaries: readonly DesignBriefBusinessPolicyBoundary[];
  readonly assumptions: readonly DesignBriefAssumptionEntry[];
  readonly unresolvedDecisions: readonly DesignBriefUnresolvedDecisionEntry[];
  readonly disclosurePreview: DesignBriefDisclosurePreview;
  readonly briefMarkdown: string;
  readonly inputDigest: string;
  readonly briefContentDigest: string;
  readonly createdAt: Instant;
  readonly createdBy: ActorId;
}

export interface CreateEpicDesignBriefRevisionInput {
  readonly id: EpicDesignBriefRevisionId | string;
  readonly briefId: EpicDesignBriefId | string;
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly candidateId: EpicCompilationCandidateId | string;
  readonly scope: InitiativeScope;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: EpicDesignBriefRevisionId | string;
  readonly status?: EpicDesignBriefStatus;
  readonly title: string;
  readonly summary: string;
  readonly pinnedInputs: DesignBriefPinnedInputs;
  readonly actors: readonly DesignBriefActorEntry[];
  readonly journeys: readonly DesignBriefJourneyEntry[];
  readonly screensAndRoutes: readonly DesignBriefScreenRouteEntry[];
  readonly knownStates: readonly DesignBriefKnownStateEntry[];
  readonly interactions: readonly DesignBriefInteractionEntry[];
  readonly responsiveExpectations: readonly DesignBriefResponsiveExpectation[];
  readonly accessibilityExpectations: readonly DesignBriefAccessibilityExpectation[];
  readonly productDesignSystemConstraints: readonly DesignBriefDesignSystemConstraint[];
  readonly repositoryUiConventions: readonly DesignBriefObservedRepoUiConvention[];
  readonly businessAndPolicyBoundaries: readonly DesignBriefBusinessPolicyBoundary[];
  readonly assumptions: readonly DesignBriefAssumptionEntry[];
  readonly unresolvedDecisions: readonly DesignBriefUnresolvedDecisionEntry[];
  readonly disclosurePreview: Omit<
    DesignBriefDisclosurePreview,
    'containsCredentials' | 'safeForExternalManualTransfer'
  >;
  readonly createdAt: Instant | string;
  readonly createdBy: ActorId | string;
}

const DEFAULT_BOUNDARY_STATEMENTS: readonly DesignBriefBusinessPolicyBoundary[] = Object.freeze([
  Object.freeze({
    boundaryKey: 'boundary-visual-not-business-logic',
    category: 'reference-artifact-boundary',
    statement:
      'Visual intent and external design artifacts do NOT establish canonical business logic, permissions, or persistence contracts.',
    sourceRefs: Object.freeze(['epic-compilation:visual-intent-boundary'])
  }),
  Object.freeze({
    boundaryKey: 'boundary-reference-html-inert',
    category: 'reference-artifact-boundary',
    statement:
      'Any generated HTML/CSS exported from an external design tool is reference-only and is never automatically executed or copied into production.',
    sourceRefs: Object.freeze(['epic-compilation:reference-html-policy'])
  })
]);

export function createEpicDesignBriefRevision(
  input: CreateEpicDesignBriefRevisionInput
): EpicDesignBriefRevision {
  const id = createEpicDesignBriefRevisionId(input.id);
  const briefId = createEpicDesignBriefId(input.briefId);
  const productId = createProductId(input.productId);
  const initiativeId = createInitiativeId(input.initiativeId);
  const candidateId = createEpicCompilationCandidateId(input.candidateId);

  if (isLegacyScope(input.scope)) {
    throw new LegacyScopeAssignmentError('EpicDesignBriefRevision');
  }
  const scope = validatePlanningScope(input.scope) as InitiativeScope;
  if (
    scope.kind !== 'initiative' ||
    scope.productId !== productId ||
    scope.initiativeId !== initiativeId
  ) {
    throw new EpicDesignBriefValidationError(
      'EpicDesignBriefRevision scope must match its productId and initiativeId'
    );
  }

  if (!Number.isInteger(input.revisionNumber) || input.revisionNumber < 1) {
    throw new EpicDesignBriefValidationError(
      `Invalid design brief revisionNumber: ${input.revisionNumber}`
    );
  }

  const status = input.status ?? 'ACTIVE';
  if (!EPIC_DESIGN_BRIEF_STATUSES.includes(status)) {
    throw new EpicDesignBriefValidationError(`Invalid design brief status: '${status}'`);
  }

  const title = input.title.trim();
  const summary = input.summary.trim();
  if (!title || !summary) {
    throw new EpicDesignBriefValidationError('Design brief title and summary must be non-empty');
  }

  if (!isValidInstant(input.createdAt)) {
    throw new EpicDesignBriefValidationError(`Invalid createdAt instant: '${input.createdAt}'`);
  }
  const createdBy = createActorId(input.createdBy);

  const baselineId = createRequirementsBaselineId(input.pinnedInputs.approvedBaselineId);
  if (!SHA256_64_REGEX.test(input.pinnedInputs.approvedBaselineDigest)) {
    throw new EpicDesignBriefValidationError(
      'pinnedInputs.approvedBaselineDigest must be a 64-char SHA-256 hex digest'
    );
  }

  const pinnedInputs: DesignBriefPinnedInputs = Object.freeze({
    approvedBaselineId: baselineId,
    approvedBaselineDigest: input.pinnedInputs.approvedBaselineDigest,
    ...(input.pinnedInputs.behavioralSpecRevisionId
      ? { behavioralSpecRevisionId: input.pinnedInputs.behavioralSpecRevisionId }
      : {}),
    ...(input.pinnedInputs.behavioralSpecDigest
      ? { behavioralSpecDigest: input.pinnedInputs.behavioralSpecDigest }
      : {}),
    ...(input.pinnedInputs.architecturePolicyRef
      ? { architecturePolicyRef: input.pinnedInputs.architecturePolicyRef }
      : {}),
    ...(input.pinnedInputs.architectureFoundationRevisionId
      ? { architectureFoundationRevisionId: input.pinnedInputs.architectureFoundationRevisionId }
      : {}),
    ...(input.pinnedInputs.sharedSolutionDesignRevisionId
      ? { sharedSolutionDesignRevisionId: input.pinnedInputs.sharedSolutionDesignRevisionId }
      : {}),
    ...(input.pinnedInputs.repositorySnapshot
      ? { repositorySnapshot: Object.freeze({ ...input.pinnedInputs.repositorySnapshot }) }
      : {}),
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
    pinnedSourceRevisions: Object.freeze(
      [...input.pinnedInputs.pinnedSourceRevisions].map((r) => Object.freeze({ ...r }))
    ),
    ...(input.pinnedInputs.contextManifestId
      ? { contextManifestId: input.pinnedInputs.contextManifestId }
      : {}),
    ...(input.pinnedInputs.contextManifestHash
      ? { contextManifestHash: input.pinnedInputs.contextManifestHash }
      : {})
  });

  const existingKeys = new Set(input.businessAndPolicyBoundaries.map((b) => b.boundaryKey));
  const boundaries = [
    ...input.businessAndPolicyBoundaries.map((b) =>
      Object.freeze({ ...b, sourceRefs: Object.freeze([...b.sourceRefs]) })
    ),
    ...DEFAULT_BOUNDARY_STATEMENTS.filter((d) => !existingKeys.has(d.boundaryKey))
  ];

  const disclosurePreview: DesignBriefDisclosurePreview = Object.freeze({
    includedSections: Object.freeze([...input.disclosurePreview.includedSections]),
    includedRevisions: Object.freeze([...input.disclosurePreview.includedRevisions]),
    omittedItems: Object.freeze([...input.disclosurePreview.omittedItems]),
    containsCredentials: false,
    safeForExternalManualTransfer: true,
    transferNotice:
      input.disclosurePreview.transferNotice.trim() ||
      'Manual export only. Review included/omitted items before sharing with an external design tool.'
  });

  const inputDigest = sha256Hex(JSON.stringify(pinnedInputs));

  const partial = {
    id,
    briefId,
    productId,
    initiativeId,
    candidateId,
    scope,
    revisionNumber: input.revisionNumber,
    ...(input.supersedesRevisionId
      ? { supersedesRevisionId: createEpicDesignBriefRevisionId(input.supersedesRevisionId) }
      : {}),
    status,
    title,
    summary,
    pinnedInputs,
    actors: Object.freeze(
      input.actors.map((a) =>
        Object.freeze({ ...a, sourceRequirementIds: Object.freeze([...a.sourceRequirementIds]) })
      )
    ),
    journeys: Object.freeze(
      input.journeys.map((j) =>
        Object.freeze({
          ...j,
          actors: Object.freeze([...j.actors]),
          steps: Object.freeze([...j.steps]),
          sourceRequirementIds: Object.freeze([...j.sourceRequirementIds])
        })
      )
    ),
    screensAndRoutes: Object.freeze(
      input.screensAndRoutes.map((s) =>
        Object.freeze({
          ...s,
          primaryActors: Object.freeze([...s.primaryActors]),
          linkedRequirementIds: Object.freeze([...s.linkedRequirementIds])
        })
      )
    ),
    knownStates: Object.freeze(input.knownStates.map((st) => Object.freeze({ ...st }))),
    interactions: Object.freeze(input.interactions.map((i) => Object.freeze({ ...i }))),
    responsiveExpectations: Object.freeze(
      input.responsiveExpectations.map((r) => Object.freeze({ ...r }))
    ),
    accessibilityExpectations: Object.freeze(
      input.accessibilityExpectations.map((a) => Object.freeze({ ...a }))
    ),
    productDesignSystemConstraints: Object.freeze(
      input.productDesignSystemConstraints.map((c) =>
        Object.freeze({
          ...c,
          tokensOrComponents: Object.freeze([...c.tokensOrComponents])
        })
      )
    ),
    repositoryUiConventions: Object.freeze(
      input.repositoryUiConventions.map((c) =>
        Object.freeze({
          ...c,
          authority: 'observed-repository-convention' as const,
          evidencePaths: Object.freeze([...c.evidencePaths])
        })
      )
    ),
    businessAndPolicyBoundaries: Object.freeze(boundaries),
    assumptions: Object.freeze(input.assumptions.map((a) => Object.freeze({ ...a }))),
    unresolvedDecisions: Object.freeze(
      input.unresolvedDecisions.map((d) => Object.freeze({ ...d }))
    ),
    disclosurePreview,
    inputDigest,
    createdAt: input.createdAt as Instant,
    createdBy
  };

  const briefMarkdown = renderDesignBriefMarkdown(partial);
  const briefContentDigest = sha256Hex(
    JSON.stringify({
      ...partial,
      id: undefined,
      briefId: undefined,
      revisionNumber: undefined,
      supersedesRevisionId: undefined,
      status: undefined,
      createdAt: undefined,
      createdBy: undefined,
      briefMarkdown
    })
  );

  return Object.freeze({
    ...partial,
    briefMarkdown,
    briefContentDigest
  });
}
