import type { ActorType } from '../identity/AuthenticatedActor.js';
import type { BackgroundJob } from '../jobs/BackgroundJob.js';
import type { ContextManifest } from '../product/ContextManifest.js';
import type {
  DesignArtifact,
  DesignArtifactRevision,
  VisualIntentStatus
} from '../product/DesignArtifact.js';
import type { Initiative } from '../product/Initiative.js';
import type { Product } from '../product/Product.js';
import { isLegacyScope } from '../product/Scope.js';
import type {
  ContextManifestId,
  DesignArtifactId,
  DesignArtifactRevisionId
} from '../product/ids.js';
import {
  isBlockingCandidateFinding,
  type CandidateFinding
} from '../requirements/CandidateFinding.js';
import type { PolicyConstraintRevision } from '../requirements/PolicyConstraintRevision.js';
import type { RequirementRevision } from '../requirements/RequirementRevision.js';
import {
  validateBaselineMembership,
  validatePolicyConstraintBaselineMembership,
  type BaselinePinnedDesignRevision,
  type RequirementsBaseline
} from '../requirements/RequirementsBaseline.js';
import type { Source } from '../requirements/Source.js';
import type { SourceRevision } from '../requirements/SourceRevision.js';
import {
  now,
  type ActorId,
  type FindingId,
  type Instant,
  type PolicyConstraintId,
  type PolicyConstraintRevisionId,
  type RequirementId,
  type RequirementRevisionId,
  type RequirementsBaselineId,
  type ReviewerId,
  type SourceRevisionId
} from '../requirements/ids.js';
import {
  isBlockingClarificationProposal,
  type ClarificationProposal,
  type NonDecisionRemediationPath
} from './ClarificationProposal.js';
import type { ConfirmedDesignObservation } from './ConfirmedDesignObservation.js';
import type { DiscoverySession } from './DiscoverySession.js';
import {
  evaluateDecisionQueueReadiness,
  type FounderDecisionAction,
  type FounderDecisionRecord
} from './FounderDecision.js';
import {
  detectConflictingFounderDecisions,
  type DiscoveryReconciliationRun
} from './IterativeReconciliation.js';
import type { ClarificationProposalId, DiscoverySessionId, FounderDecisionId } from './ids.js';

export const DISCOVERY_READINESS_RULE_IDS = [
  'authenticated-human-authority',
  'scope-active-and-valid',
  'no-in-flight-discovery-job',
  'valid-candidate-revisions',
  'valid-scoped-evidence',
  'no-unresolved-blocking-findings',
  'no-unresolved-material-decisions',
  'no-conflicting-or-unreconciled-decisions',
  'design-evidence-valid'
] as const;

export type DiscoveryReadinessRuleId = (typeof DISCOVERY_READINESS_RULE_IDS)[number];

export const DISCOVERY_READINESS_ADVISORY_RULE_IDS = [
  'advisory-findings-present',
  'accepted-assumptions-present',
  'no-design-path-active',
  'proposed-visual-intent-unapproved',
  'successor-baseline-required'
] as const;

export type DiscoveryReadinessAdvisoryRuleId =
  (typeof DISCOVERY_READINESS_ADVISORY_RULE_IDS)[number];

export const DISCOVERY_READINESS_STATUSES = ['ready', 'ready-with-advisories', 'blocked'] as const;

export type DiscoveryReadinessStatus = (typeof DISCOVERY_READINESS_STATUSES)[number];

export const DESIGN_MODES = ['design-first', 'no-design'] as const;

export type DesignMode = (typeof DESIGN_MODES)[number];

export const DISCOVERY_READINESS_CATEGORIES = [
  'authority',
  'scope',
  'job',
  'requirements',
  'evidence',
  'findings',
  'decisions',
  'design',
  'staleness'
] as const;

export type DiscoveryReadinessCategory = (typeof DISCOVERY_READINESS_CATEGORIES)[number];

export const RECOMMENDED_BASELINE_ACTIONS = [
  'freeze-initial',
  'freeze-successor',
  'blocked'
] as const;

export type RecommendedBaselineAction = (typeof RECOMMENDED_BASELINE_ACTIONS)[number];

export interface DiscoveryReadinessBlocker {
  readonly ruleId: DiscoveryReadinessRuleId;
  readonly code: string;
  readonly message: string;
  readonly affectedIds: readonly string[];
  readonly category: DiscoveryReadinessCategory;
}

export interface DiscoveryReadinessAdvisory {
  readonly ruleId: DiscoveryReadinessAdvisoryRuleId;
  readonly code: string;
  readonly message: string;
  readonly affectedIds: readonly string[];
  readonly category: DiscoveryReadinessCategory;
}

export interface AcceptedAssumptionSummary {
  readonly sourceKind: 'requirement' | 'founder-decision';
  readonly id: string;
  readonly summary: string;
  readonly requirementId?: RequirementId;
  readonly proposalId?: ClarificationProposalId;
  readonly actorId?: ActorId;
}

export interface DesignSourceSummary {
  readonly designArtifactId: DesignArtifactId;
  readonly designRevisionId: DesignArtifactRevisionId;
  readonly title: string;
  readonly applicability: string;
  readonly revisionNumber: number;
  readonly manifestDigest: string;
  readonly visualIntentStatus: VisualIntentStatus;
  readonly screenCount: number;
  readonly isArchived: boolean;
  readonly isSuperseded: boolean;
}

export interface DesignReviewSummary {
  readonly designMode: DesignMode;
  readonly requireDesignArtifacts: boolean;
  readonly selectedDesignSources: readonly DesignSourceSummary[];
  readonly confirmedObservationsCount: number;
  readonly confirmedObservationIds: readonly string[];
  readonly unresolvedDesignFindingIds: readonly FindingId[];
  readonly unresolvedDesignProposalIds: readonly ClarificationProposalId[];
}

export interface DiscoveryInputReferences {
  readonly featureIntentSourceRevisionId?: SourceRevisionId;
  readonly featureIntentDigest: string;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly repositorySnapshotId?: string;
  readonly repositoryCommitSha?: string;
  readonly referencedSourceRevisionIds: readonly SourceRevisionId[];
  readonly pinnedDesignRevisions: readonly BaselinePinnedDesignRevision[];
}

export interface ActiveFounderDecisionRef {
  readonly decisionId: FounderDecisionId;
  readonly proposalId: ClarificationProposalId;
  readonly action: FounderDecisionAction;
  readonly actorId: ActorId;
  readonly actorName: string;
  readonly decidedAt: Instant;
}

export interface LatestFrozenBaselineRef {
  readonly baselineId: RequirementsBaselineId;
  readonly createdBy: ReviewerId;
  readonly createdAt: Instant;
  readonly supersedesBaselineId?: RequirementsBaselineId;
  readonly pinnedDesignRevisionsCount: number;
}

export interface DiscoveryApprovalReferences {
  readonly activeFounderDecisions: readonly ActiveFounderDecisionRef[];
  readonly acceptedRequirementRevisionCount: number;
  readonly latestFrozenBaseline?: LatestFrozenBaselineRef;
}

export interface DiscoveryReadinessActorContext {
  readonly actorId: ActorId;
  readonly actorType: ActorType;
  readonly hasBaselineCreateCapability: boolean;
}

export interface ReadinessRequirementAuditRecord {
  readonly entityType: 'requirement';
  readonly entityId: RequirementId;
  readonly requirementRevisionId: RequirementRevisionId;
  readonly newReviewState: string;
}

export interface ReadinessFindingAuditRecord {
  readonly entityType: 'finding';
  readonly entityId: FindingId;
  readonly newDisposition: string;
  readonly rationale?: string;
}

export type ReadinessReconciliationAuditRecord =
  ReadinessRequirementAuditRecord | ReadinessFindingAuditRecord;

export interface DiscoveryReadinessEvaluationContext {
  readonly actor?: DiscoveryReadinessActorContext;
  readonly product: Product;
  readonly initiative: Initiative;
  readonly session: DiscoverySession;
  readonly latestJob?: BackgroundJob;
  readonly candidateRequirementRevisions: readonly RequirementRevision[];
  readonly latestRequirementRevisionIdByRequirementId?:
    | ReadonlyMap<RequirementId, RequirementRevisionId>
    | Readonly<Record<string, RequirementRevisionId>>;
  readonly candidatePolicyConstraintRevisions?: readonly PolicyConstraintRevision[];
  readonly latestPolicyConstraintRevisionIdByConstraintId?:
    | ReadonlyMap<PolicyConstraintId, PolicyConstraintRevisionId>
    | Readonly<Record<string, PolicyConstraintRevisionId>>;
  readonly reconciliationRecords?: readonly ReadinessReconciliationAuditRecord[];
  readonly candidateFindings: readonly CandidateFinding[];
  readonly clarificationProposals: readonly ClarificationProposal[];
  readonly remediationPaths: readonly NonDecisionRemediationPath[];
  readonly founderDecisions: readonly FounderDecisionRecord[];
  readonly reconciliationRuns?: readonly DiscoveryReconciliationRun[];
  readonly contextManifest?: ContextManifest;
  readonly sources?: readonly Source[];
  readonly sourceRevisions?: readonly SourceRevision[];
  readonly designArtifacts?: readonly DesignArtifact[];
  readonly designRevisions?: readonly DesignArtifactRevision[];
  readonly confirmedDesignObservations?: readonly ConfirmedDesignObservation[];
  readonly requireDesignArtifacts?: boolean;
  readonly existingBaselines?: readonly RequirementsBaseline[];
  readonly repositorySnapshot?: {
    readonly id: string;
    readonly commitSha?: string;
  };
}

export interface DiscoveryReadinessReport {
  readonly sessionId: DiscoverySessionId;
  readonly productId: string;
  readonly initiativeId: string;
  readonly status: DiscoveryReadinessStatus;
  readonly isReady: boolean;
  readonly evaluatedAt: Instant;
  readonly readinessInputDigest: string;
  readonly passedRules: readonly DiscoveryReadinessRuleId[];
  readonly blockers: readonly DiscoveryReadinessBlocker[];
  readonly advisories: readonly DiscoveryReadinessAdvisory[];
  readonly designSummary: DesignReviewSummary;
  readonly acceptedAssumptions: readonly AcceptedAssumptionSummary[];
  readonly inputReferences: DiscoveryInputReferences;
  readonly approvalReferences: DiscoveryApprovalReferences;
  readonly recommendedBaselineAction: RecommendedBaselineAction;
}

// Pure-TypeScript SHA-256 implementation so packages/domain remains free of node/npm deps.
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

function encodeUtf8(input: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i++) {
    let codePoint = input.charCodeAt(i);
    if (codePoint >= 0xd800 && codePoint <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        codePoint = 0x10000 + ((codePoint - 0xd800) << 10) + (next - 0xdc00);
        i++;
      }
    }
    if (codePoint < 0x80) {
      bytes.push(codePoint);
    } else if (codePoint < 0x800) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint < 0x10000) {
      bytes.push(
        0xe0 | (codePoint >> 12),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f)
      );
    } else {
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f)
      );
    }
  }
  return new Uint8Array(bytes);
}

function sha256HexPure(input: string): string {
  const msg = encodeUtf8(input);
  const bitLen = msg.length * 8;
  const paddedLen = Math.ceil((msg.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(msg);
  padded[msg.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, '0')).join('');
}

export interface DiscoveryReadinessDigestInput {
  readonly productId: string;
  readonly initiativeId: string;
  readonly sessionId: DiscoverySessionId;
  readonly candidateRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly candidatePolicyConstraintRevisionIds: readonly PolicyConstraintRevisionId[];
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly pinnedDesignRevisions: readonly BaselinePinnedDesignRevision[];
  readonly activeAcceptedFounderDecisionIds: readonly FounderDecisionId[];
  readonly acceptedAssumptions: readonly AcceptedAssumptionSummary[];
  readonly predecessorBaselineId?: RequirementsBaselineId;
}

export function computeDiscoveryReadinessDigest(input: DiscoveryReadinessDigestInput): string {
  const canonical = {
    productId: input.productId,
    initiativeId: input.initiativeId,
    sessionId: input.sessionId,
    candidateRequirementRevisionIds: [...input.candidateRequirementRevisionIds].sort(),
    candidatePolicyConstraintRevisionIds: [...input.candidatePolicyConstraintRevisionIds].sort(),
    contextManifestId: input.contextManifestId ?? null,
    contextManifestHash: input.contextManifestHash ?? null,
    pinnedDesignRevisions: [...input.pinnedDesignRevisions]
      .map((p) => ({
        designArtifactId: p.designArtifactId,
        designRevisionId: p.designRevisionId,
        revisionNumber: p.revisionNumber,
        manifestDigest: p.manifestDigest,
        visualIntentStatus: p.visualIntentStatus
      }))
      .sort((a, b) =>
        `${a.designArtifactId}:${a.designRevisionId}`.localeCompare(
          `${b.designArtifactId}:${b.designRevisionId}`
        )
      ),
    activeAcceptedFounderDecisionIds: [...input.activeAcceptedFounderDecisionIds].sort(),
    acceptedAssumptionRefs: input.acceptedAssumptions
      .map((a) => `${a.sourceKind}:${a.id}:${a.summary}`)
      .sort(),
    predecessorBaselineId: input.predecessorBaselineId ?? null
  };
  return sha256HexPure(JSON.stringify(canonical));
}

function getLatestRevisionId<TKey extends string, TVal extends string>(
  mapOrRecord: ReadonlyMap<TKey, TVal> | Readonly<Record<string, TVal>> | undefined,
  key: TKey
): TVal | undefined {
  if (!mapOrRecord) return undefined;
  if (mapOrRecord instanceof Map) {
    return mapOrRecord.get(key);
  }
  return (mapOrRecord as Readonly<Record<string, TVal>>)[key];
}

export function isDesignDerivedFinding(finding: CandidateFinding): boolean {
  if (finding.type === 'design-conflict' || finding.type === 'design-interaction-ambiguity') {
    return true;
  }
  return finding.evidence.some((e) => e.locator.startsWith('design:'));
}

export function isDesignDerivedProposal(proposal: ClarificationProposal): boolean {
  if (proposal.designReferences && proposal.designReferences.length > 0) {
    return true;
  }
  return proposal.evidence.some((e) => e.locator.startsWith('design:'));
}

function resolveActiveFounderDecisions(
  decisions: readonly FounderDecisionRecord[]
): readonly FounderDecisionRecord[] {
  const supersededIds = new Set<FounderDecisionId>();
  for (const d of decisions) {
    if (d.supersedesDecisionId) {
      supersededIds.add(d.supersedesDecisionId);
    }
  }
  return decisions.filter((d) => !supersededIds.has(d.id));
}

export function evaluateDiscoveryReadiness(
  context: DiscoveryReadinessEvaluationContext,
  evaluatedAt: Instant = now()
): DiscoveryReadinessReport {
  const blockers: DiscoveryReadinessBlocker[] = [];
  const advisories: DiscoveryReadinessAdvisory[] = [];
  const passedRules: DiscoveryReadinessRuleId[] = [];

  const {
    actor,
    product,
    initiative,
    session,
    latestJob,
    candidateRequirementRevisions,
    candidatePolicyConstraintRevisions = [],
    reconciliationRecords = [],
    candidateFindings,
    clarificationProposals,
    remediationPaths,
    founderDecisions,
    reconciliationRuns = [],
    contextManifest,
    sources = [],
    sourceRevisions = [],
    designArtifacts = [],
    designRevisions = [],
    confirmedDesignObservations = [],
    requireDesignArtifacts = false,
    existingBaselines = [],
    repositorySnapshot
  } = context;

  // 1. authenticated-human-authority
  if (actor !== undefined) {
    if (actor.actorType !== 'human') {
      blockers.push({
        ruleId: 'authenticated-human-authority',
        code: 'HUMAN_ACTOR_REQUIRED',
        message: `Baseline approval requires an authenticated human actor (received '${actor.actorType}').`,
        affectedIds: [actor.actorId],
        category: 'authority'
      });
    } else if (!actor.hasBaselineCreateCapability) {
      blockers.push({
        ruleId: 'authenticated-human-authority',
        code: 'MISSING_BASELINE_CREATE_CAPABILITY',
        message: `Actor '${actor.actorId}' lacks 'baseline:create' capability.`,
        affectedIds: [actor.actorId],
        category: 'authority'
      });
    } else {
      passedRules.push('authenticated-human-authority');
    }
  } else {
    passedRules.push('authenticated-human-authority');
  }

  // 2. scope-active-and-valid
  if (
    isLegacyScope(session.scope) ||
    !('initiativeId' in session.scope) ||
    product.id !== session.scope.productId ||
    initiative.id !== session.scope.initiativeId ||
    initiative.productId !== product.id ||
    product.lifecycleState !== 'ACTIVE' ||
    initiative.lifecycleState !== 'ACTIVE'
  ) {
    blockers.push({
      ruleId: 'scope-active-and-valid',
      code: 'SCOPE_INACTIVE_OR_INVALID',
      message: `Discovery readiness requires active non-legacy product and initiative scope (product=${product.lifecycleState}, initiative=${initiative.lifecycleState}).`,
      affectedIds: [product.id, initiative.id, session.id],
      category: 'scope'
    });
  } else {
    passedRules.push('scope-active-and-valid');
  }

  // 3. no-in-flight-discovery-job
  if (
    latestJob &&
    (latestJob.status === 'queued' ||
      latestJob.status === 'running' ||
      latestJob.status === 'waiting-for-decision' ||
      latestJob.status === 'failed')
  ) {
    blockers.push({
      ruleId: 'no-in-flight-discovery-job',
      code:
        latestJob.status === 'failed' ? 'LATEST_DISCOVERY_JOB_FAILED' : 'DISCOVERY_JOB_IN_FLIGHT',
      message:
        latestJob.status === 'failed'
          ? `Latest discovery job '${latestJob.id}' failed and must be resumed or re-run before freezing.`
          : `Discovery job '${latestJob.id}' is currently '${latestJob.status}' and must finish before freezing.`,
      affectedIds: [latestJob.id],
      category: 'job'
    });
  } else {
    passedRules.push('no-in-flight-discovery-job');
  }

  // 4. valid-candidate-revisions
  const candidateReqViolations: string[] = [];
  const invalidReqIds: string[] = [];
  if (candidateRequirementRevisions.length === 0) {
    candidateReqViolations.push('At least one accepted requirement revision is required.');
  } else {
    for (const rev of candidateRequirementRevisions) {
      if (
        !rev.scope ||
        rev.scope.productId !== product.id ||
        rev.scope.initiativeId !== initiative.id
      ) {
        invalidReqIds.push(rev.id);
        candidateReqViolations.push(`Revision '${rev.id}' is outside initiative scope.`);
      }
      const latestId = getLatestRevisionId(
        context.latestRequirementRevisionIdByRequirementId,
        rev.requirementId
      );
      if (latestId && latestId !== rev.id) {
        invalidReqIds.push(rev.id);
        candidateReqViolations.push(`Revision '${rev.id}' is stale (latest is '${latestId}').`);
      }
    }

    const membershipViolations = validateBaselineMembership(candidateRequirementRevisions);
    for (const v of membershipViolations) {
      invalidReqIds.push(v.revisionId);
      candidateReqViolations.push(`${v.revisionId}: ${v.reasons.join('; ')}`);
    }

    // Check human acceptance audit history when reconciliation records are supplied
    if (context.reconciliationRecords !== undefined) {
      const reqRecords = reconciliationRecords.filter(
        (r): r is ReadinessRequirementAuditRecord => r.entityType === 'requirement'
      );
      for (const rev of candidateRequirementRevisions) {
        const hasAcceptanceAudit = reqRecords.some(
          (r) =>
            r.entityId === rev.requirementId &&
            r.newReviewState === 'ACCEPTED' &&
            r.requirementRevisionId === rev.id
        );
        if (!hasAcceptanceAudit) {
          invalidReqIds.push(rev.id);
          candidateReqViolations.push(
            `Revision '${rev.id}' lacks human acceptance reconciliation audit record.`
          );
        }
      }
    }

    const policyViolations = validatePolicyConstraintBaselineMembership(
      candidatePolicyConstraintRevisions
    );
    for (const v of policyViolations) {
      invalidReqIds.push(v.revisionId);
      candidateReqViolations.push(`${v.revisionId}: ${v.reasons.join('; ')}`);
    }

    for (const pol of candidatePolicyConstraintRevisions) {
      const latestPolId = getLatestRevisionId(
        context.latestPolicyConstraintRevisionIdByConstraintId,
        pol.policyConstraintId
      );
      if (latestPolId && latestPolId !== pol.id) {
        invalidReqIds.push(pol.id);
        candidateReqViolations.push(
          `Policy constraint revision '${pol.id}' is stale (latest is '${latestPolId}').`
        );
      }
    }
  }

  if (candidateReqViolations.length > 0) {
    blockers.push({
      ruleId: 'valid-candidate-revisions',
      code: 'INVALID_CANDIDATE_REVISIONS',
      message: candidateReqViolations.join(' '),
      affectedIds: [...new Set(invalidReqIds)],
      category: 'requirements'
    });
  } else {
    passedRules.push('valid-candidate-revisions');
  }

  // 5. valid-scoped-evidence
  const evidenceViolations: string[] = [];
  const invalidEvidenceIds: string[] = [];
  const sourceById = new Map(sources.map((s) => [s.id, s]));
  const sourceRevisionById = new Map(sourceRevisions.map((sr) => [sr.id, sr]));
  const latestSourceRevBySourceId = new Map<string, SourceRevision>();
  for (const sr of sourceRevisions) {
    const prev = latestSourceRevBySourceId.get(sr.sourceId);
    if (!prev || sr.revision > prev.revision) {
      latestSourceRevBySourceId.set(sr.sourceId, sr);
    }
  }

  if (contextManifest) {
    for (const entry of contextManifest.sources) {
      const src = sourceById.get(entry.sourceId);
      if (src && src.lifecycleState === 'ARCHIVED') {
        invalidEvidenceIds.push(entry.revisionId);
        evidenceViolations.push(
          `Pinned source '${entry.sourceId}' in context manifest '${contextManifest.id}' is archived.`
        );
      }
      const latestSr = latestSourceRevBySourceId.get(entry.sourceId);
      if (latestSr && latestSr.id !== entry.revisionId) {
        invalidEvidenceIds.push(entry.revisionId);
        evidenceViolations.push(
          `Pinned source revision '${entry.revisionId}' in context manifest '${contextManifest.id}' is superseded by '${latestSr.id}'.`
        );
      }
    }
  }

  const referencedSourceRevisionIds = new Set<SourceRevisionId>();
  if (session.featureIntentSourceRevisionId) {
    referencedSourceRevisionIds.add(session.featureIntentSourceRevisionId);
  }
  for (const rev of candidateRequirementRevisions) {
    for (const ev of rev.evidence) {
      referencedSourceRevisionIds.add(ev.sourceRevisionId);
      if (context.sourceRevisions !== undefined) {
        const sr = sourceRevisionById.get(ev.sourceRevisionId);
        if (!sr) {
          invalidEvidenceIds.push(ev.sourceRevisionId);
          evidenceViolations.push(
            `Evidence source revision '${ev.sourceRevisionId}' referenced by '${rev.id}' was not found in scope.`
          );
        } else {
          const src = sourceById.get(sr.sourceId);
          if (src && src.lifecycleState === 'ARCHIVED') {
            invalidEvidenceIds.push(sr.id);
            evidenceViolations.push(
              `Evidence source '${src.id}' referenced by '${rev.id}' is archived.`
            );
          }
          const latestSr = latestSourceRevBySourceId.get(sr.sourceId);
          if (latestSr && latestSr.id !== sr.id) {
            invalidEvidenceIds.push(sr.id);
            evidenceViolations.push(
              `Evidence source revision '${sr.id}' referenced by '${rev.id}' is superseded by '${latestSr.id}'.`
            );
          }
        }
      }
    }
  }

  if (evidenceViolations.length > 0) {
    blockers.push({
      ruleId: 'valid-scoped-evidence',
      code: 'STALE_OR_MISSING_EVIDENCE',
      message: evidenceViolations.join(' '),
      affectedIds: [...new Set(invalidEvidenceIds)],
      category: 'evidence'
    });
  } else {
    passedRules.push('valid-scoped-evidence');
  }

  // 6. no-unresolved-blocking-findings
  const candidateRevisionIdSet = new Set(candidateRequirementRevisions.map((r) => r.id));
  const relevantFindings = candidateFindings.filter(
    (f) =>
      f.affectedRequirementRevisions.length === 0 ||
      f.affectedRequirementRevisions.some((revId) => candidateRevisionIdSet.has(revId))
  );
  const openBlockingFindings = relevantFindings.filter((f) => isBlockingCandidateFinding(f));
  const openAdvisoryFindings = relevantFindings.filter(
    (f) => f.disposition === 'OPEN' && f.severity === 'advisory'
  );
  const unresolvedDesignFindingIds = openBlockingFindings
    .filter((f) => isDesignDerivedFinding(f))
    .map((f) => f.id);

  const unauditedDispositions: FindingId[] = [];
  if (context.reconciliationRecords !== undefined) {
    const findingRecords = reconciliationRecords.filter(
      (r): r is ReadinessFindingAuditRecord => r.entityType === 'finding'
    );
    for (const f of relevantFindings) {
      if (f.disposition !== 'OPEN') {
        const matching = findingRecords.filter((r) => r.entityId === f.id);
        const latest = matching.length > 0 ? matching[matching.length - 1] : undefined;
        if (
          !latest ||
          latest.newDisposition !== f.disposition ||
          !latest.rationale ||
          latest.rationale.trim() !== (f.rationale ?? '').trim()
        ) {
          unauditedDispositions.push(f.id);
        }
      }
    }
  }

  if (openBlockingFindings.length > 0 || unauditedDispositions.length > 0) {
    const hasDesignBlocker = unresolvedDesignFindingIds.length > 0;
    const msgs: string[] = [];
    if (openBlockingFindings.length > 0) {
      msgs.push(
        `${openBlockingFindings.length} open blocking finding(s) remain unresolved (${openBlockingFindings.map((f) => f.id).join(', ')}).`
      );
    }
    if (unauditedDispositions.length > 0) {
      msgs.push(
        `${unauditedDispositions.length} finding disposition(s) lack audit records (${unauditedDispositions.join(', ')}).`
      );
    }
    blockers.push({
      ruleId: 'no-unresolved-blocking-findings',
      code: hasDesignBlocker
        ? 'UNRESOLVED_DESIGN_OR_BLOCKING_FINDINGS'
        : 'UNRESOLVED_BLOCKING_FINDINGS',
      message: msgs.join(' '),
      affectedIds: [
        ...new Set([...openBlockingFindings.map((f) => f.id), ...unauditedDispositions])
      ],
      category: hasDesignBlocker ? 'design' : 'findings'
    });
  } else {
    passedRules.push('no-unresolved-blocking-findings');
  }

  // 7. no-unresolved-material-decisions
  const queueReadiness = evaluateDecisionQueueReadiness(clarificationProposals, remediationPaths);
  const unresolvedDesignProposalIds = clarificationProposals
    .filter((p) => isBlockingClarificationProposal(p) && isDesignDerivedProposal(p))
    .map((p) => p.id);

  if (!queueReadiness.isDecisionQueueClear) {
    blockers.push({
      ruleId: 'no-unresolved-material-decisions',
      code: 'UNRESOLVED_MATERIAL_DECISIONS',
      message: queueReadiness.blockingReasons.join(' '),
      affectedIds: [
        ...queueReadiness.blockingProposalIds,
        ...remediationPaths.filter((r) => r.status === 'OPEN').map((r) => r.id)
      ],
      category: unresolvedDesignProposalIds.length > 0 ? 'design' : 'decisions'
    });
  } else {
    passedRules.push('no-unresolved-material-decisions');
  }

  // 8. no-conflicting-or-unreconciled-decisions
  const activeDecisions = resolveActiveFounderDecisions(founderDecisions);
  const activeAcceptedDecisions = activeDecisions.filter(
    (d) => d.action !== 'reject' && d.action !== 'defer'
  );
  const conflicts = detectConflictingFounderDecisions(activeDecisions, clarificationProposals);

  const latestCompletedRun = [...reconciliationRuns]
    .filter((r) => r.status === 'completed')
    .sort((a, b) => (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt))[0];

  const reconciledDecisionIds = new Set<FounderDecisionId>();
  if (latestCompletedRun) {
    for (const run of reconciliationRuns) {
      if (run.status === 'completed') {
        for (const id of run.decisionIds) {
          reconciledDecisionIds.add(id);
        }
      }
    }
  }

  const unreconciledDecisionIds: FounderDecisionId[] = [];
  for (const decision of activeAcceptedDecisions) {
    const inCompletedRun = reconciledDecisionIds.has(decision.id);
    const decidedAfterLatestRun =
      latestCompletedRun !== undefined &&
      decision.decidedAt > (latestCompletedRun.completedAt ?? latestCompletedRun.createdAt);
    const missingFounderEvidenceInTargets =
      decision.founderEvidenceSourceRevisionId !== undefined &&
      candidateRequirementRevisions.length > 0 &&
      !candidateRequirementRevisions.some((rev) =>
        rev.evidence.some((ev) => ev.sourceRevisionId === decision.founderEvidenceSourceRevisionId)
      );
    if (!inCompletedRun || decidedAfterLatestRun || missingFounderEvidenceInTargets) {
      unreconciledDecisionIds.push(decision.id);
    }
  }

  if (conflicts.length > 0 || unreconciledDecisionIds.length > 0) {
    const msgs: string[] = [];
    if (conflicts.length > 0) {
      msgs.push(`${conflicts.length} conflicting founder decision pair(s) detected.`);
    }
    if (unreconciledDecisionIds.length > 0) {
      msgs.push(
        `${unreconciledDecisionIds.length} accepted founder decision(s) have not been reconciled into canonical requirement revisions (${unreconciledDecisionIds.join(', ')}).`
      );
    }
    blockers.push({
      ruleId: 'no-conflicting-or-unreconciled-decisions',
      code: conflicts.length > 0 ? 'CONFLICTING_FOUNDER_DECISIONS' : 'UNRECONCILED_DECISIONS',
      message: msgs.join(' '),
      affectedIds: [
        ...new Set([...conflicts.flatMap((c) => c.decisionIds), ...unreconciledDecisionIds])
      ],
      category: 'decisions'
    });
  } else {
    passedRules.push('no-conflicting-or-unreconciled-decisions');
  }

  // 9. design-evidence-valid & designSummary
  const pinnedDesignSources: DesignSourceSummary[] = [];
  const pinnedDesignRevisions: BaselinePinnedDesignRevision[] = [];
  const designArtifactById = new Map(designArtifacts.map((a) => [a.id, a]));
  const designRevisionById = new Map(designRevisions.map((r) => [r.id, r]));
  const latestDesignRevByArtifactId = new Map<string, DesignArtifactRevision>();
  for (const dr of designRevisions) {
    const prev = latestDesignRevByArtifactId.get(dr.designArtifactId);
    if (!prev || dr.revision > prev.revision) {
      latestDesignRevByArtifactId.set(dr.designArtifactId, dr);
    }
  }

  const designBlockers: string[] = [];
  const invalidDesignIds: string[] = [];

  const pinnedRefs = contextManifest?.designContext.pinnedArtifacts ?? [];
  for (const pin of pinnedRefs) {
    const artifact = designArtifactById.get(pin.designArtifactId);
    const revision = designRevisionById.get(pin.revisionId);
    const latestRev = latestDesignRevByArtifactId.get(pin.designArtifactId);
    const isArchived = artifact?.lifecycleState === 'ARCHIVED';
    const isSuperseded = latestRev !== undefined && latestRev.id !== pin.revisionId;

    if (!artifact || !revision) {
      invalidDesignIds.push(pin.revisionId);
      designBlockers.push(`Pinned design revision '${pin.revisionId}' is missing in scope.`);
    } else {
      if (isArchived) {
        invalidDesignIds.push(pin.revisionId);
        designBlockers.push(`Pinned design artifact '${artifact.title}' is archived.`);
      }
      if (isSuperseded) {
        invalidDesignIds.push(pin.revisionId);
        designBlockers.push(
          `Pinned design revision '${pin.revisionId}' for '${artifact.title}' is superseded by '${latestRev.id}'.`
        );
      }
    }

    pinnedDesignSources.push({
      designArtifactId: pin.designArtifactId,
      designRevisionId: pin.revisionId,
      title: artifact?.title ?? pin.designArtifactId,
      applicability: pin.applicability,
      revisionNumber: pin.revisionNumber,
      manifestDigest: pin.manifestDigest,
      visualIntentStatus: revision?.visualIntentStatus ?? pin.visualIntentStatus,
      screenCount: revision?.screens.length ?? 0,
      isArchived,
      isSuperseded
    });

    pinnedDesignRevisions.push({
      designArtifactId: pin.designArtifactId,
      designRevisionId: pin.revisionId,
      revisionNumber: pin.revisionNumber,
      manifestDigest: pin.manifestDigest,
      visualIntentStatus: revision?.visualIntentStatus ?? pin.visualIntentStatus
    });
  }

  const isDesignFirst =
    pinnedRefs.length > 0 || confirmedDesignObservations.length > 0 || requireDesignArtifacts;
  const designMode: DesignMode = isDesignFirst ? 'design-first' : 'no-design';

  if (requireDesignArtifacts && pinnedRefs.length === 0) {
    designBlockers.push('Design artifacts are required for this session but none are pinned.');
  }
  if (unresolvedDesignFindingIds.length > 0) {
    invalidDesignIds.push(...unresolvedDesignFindingIds);
    designBlockers.push(
      `Unresolved material design-derived finding(s): ${unresolvedDesignFindingIds.join(', ')}.`
    );
  }
  if (unresolvedDesignProposalIds.length > 0) {
    invalidDesignIds.push(...unresolvedDesignProposalIds);
    designBlockers.push(
      `Unresolved design-derived decision proposal(s): ${unresolvedDesignProposalIds.join(', ')}.`
    );
  }

  if (designBlockers.length > 0) {
    blockers.push({
      ruleId: 'design-evidence-valid',
      code: 'DESIGN_EVIDENCE_BLOCKED',
      message: designBlockers.join(' '),
      affectedIds: [...new Set(invalidDesignIds)],
      category: 'design'
    });
  } else {
    passedRules.push('design-evidence-valid');
  }

  // Accepted assumptions extraction
  const acceptedAssumptions: AcceptedAssumptionSummary[] = [];
  for (const rev of candidateRequirementRevisions) {
    if (rev.origin === 'ASSUMED') {
      acceptedAssumptions.push({
        sourceKind: 'requirement',
        id: rev.id,
        summary: rev.statement,
        requirementId: rev.requirementId
      });
    }
  }
  for (const d of activeAcceptedDecisions) {
    if (d.isAcceptedAssumption || d.recordedAssumptions.length > 0) {
      acceptedAssumptions.push({
        sourceKind: 'founder-decision',
        id: d.id,
        summary:
          d.recordedAssumptions.length > 0 ? d.recordedAssumptions.join('; ') : d.decisionContent,
        proposalId: d.proposalId,
        actorId: d.actorId
      });
    }
  }

  // Advisory rules (visible, non-blocking)
  if (openAdvisoryFindings.length > 0) {
    advisories.push({
      ruleId: 'advisory-findings-present',
      code: 'OPEN_ADVISORY_FINDINGS',
      message: `${openAdvisoryFindings.length} non-blocking advisory finding(s) remain open for founder awareness.`,
      affectedIds: openAdvisoryFindings.map((f) => f.id),
      category: 'findings'
    });
  }

  if (acceptedAssumptions.length > 0) {
    advisories.push({
      ruleId: 'accepted-assumptions-present',
      code: 'ACCEPTED_ASSUMPTIONS_PRESENT',
      message: `${acceptedAssumptions.length} accepted assumption(s) will be recorded in the baseline without direct source evidence.`,
      affectedIds: acceptedAssumptions.map((a) => a.id),
      category: 'requirements'
    });
  }

  if (designMode === 'no-design') {
    advisories.push({
      ruleId: 'no-design-path-active',
      code: 'NO_DESIGN_PATH_ACTIVE',
      message: 'Ordinary no-design discovery path active; no external design artifacts pinned.',
      affectedIds: [],
      category: 'design'
    });
  } else {
    const unapprovedProposed = pinnedDesignSources.filter(
      (d) => d.visualIntentStatus === 'PROPOSED_REFERENCE'
    );
    if (unapprovedProposed.length > 0) {
      advisories.push({
        ruleId: 'proposed-visual-intent-unapproved',
        code: 'PROPOSED_VISUAL_INTENT_UNAPPROVED',
        message: `${unapprovedProposed.length} pinned design source(s) remain in PROPOSED_REFERENCE status (not yet promoted to APPROVED_VISUAL_INTENT).`,
        affectedIds: unapprovedProposed.map((d) => d.designRevisionId),
        category: 'design'
      });
    }
  }

  const sortedBaselines = [...existingBaselines].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  const latestFrozenBaseline = sortedBaselines[0];
  if (latestFrozenBaseline) {
    advisories.push({
      ruleId: 'successor-baseline-required',
      code: 'SUCCESSOR_BASELINE_REQUIRED',
      message: `Existing baseline '${latestFrozenBaseline.id}' is in scope; freezing will create a successor baseline superseding '${latestFrozenBaseline.id}' while preserving history.`,
      affectedIds: [latestFrozenBaseline.id],
      category: 'scope'
    });
  }

  const isReady = blockers.length === 0;
  const status: DiscoveryReadinessStatus = !isReady
    ? 'blocked'
    : advisories.length > 0
      ? 'ready-with-advisories'
      : 'ready';

  const recommendedBaselineAction: RecommendedBaselineAction = !isReady
    ? 'blocked'
    : latestFrozenBaseline
      ? 'freeze-successor'
      : 'freeze-initial';

  const readinessInputDigest = computeDiscoveryReadinessDigest({
    productId: product.id,
    initiativeId: initiative.id,
    sessionId: session.id,
    candidateRequirementRevisionIds: candidateRequirementRevisions.map((r) => r.id),
    candidatePolicyConstraintRevisionIds: candidatePolicyConstraintRevisions.map((p) => p.id),
    contextManifestId: contextManifest?.id ?? session.contextManifestId,
    contextManifestHash: contextManifest?.contextHash ?? session.contextManifestHash,
    pinnedDesignRevisions,
    activeAcceptedFounderDecisionIds: activeAcceptedDecisions.map((d) => d.id),
    acceptedAssumptions,
    predecessorBaselineId: latestFrozenBaseline?.id
  });

  return Object.freeze({
    sessionId: session.id,
    productId: product.id,
    initiativeId: initiative.id,
    status,
    isReady,
    evaluatedAt,
    readinessInputDigest,
    passedRules: Object.freeze(passedRules),
    blockers: Object.freeze(blockers),
    advisories: Object.freeze(advisories),
    designSummary: Object.freeze({
      designMode,
      requireDesignArtifacts,
      selectedDesignSources: Object.freeze(pinnedDesignSources),
      confirmedObservationsCount: confirmedDesignObservations.length,
      confirmedObservationIds: Object.freeze(
        confirmedDesignObservations.map((o) => o.observationId)
      ),
      unresolvedDesignFindingIds: Object.freeze(unresolvedDesignFindingIds),
      unresolvedDesignProposalIds: Object.freeze(unresolvedDesignProposalIds)
    }),
    acceptedAssumptions: Object.freeze(acceptedAssumptions),
    inputReferences: Object.freeze({
      ...(session.featureIntentSourceRevisionId
        ? { featureIntentSourceRevisionId: session.featureIntentSourceRevisionId }
        : {}),
      featureIntentDigest: session.featureIntentDigest,
      ...((contextManifest?.id ?? session.contextManifestId)
        ? { contextManifestId: contextManifest?.id ?? session.contextManifestId }
        : {}),
      ...((contextManifest?.contextHash ?? session.contextManifestHash)
        ? { contextManifestHash: contextManifest?.contextHash ?? session.contextManifestHash }
        : {}),
      ...(repositorySnapshot
        ? {
            repositorySnapshotId: repositorySnapshot.id,
            ...(repositorySnapshot.commitSha
              ? { repositoryCommitSha: repositorySnapshot.commitSha }
              : {})
          }
        : {}),
      referencedSourceRevisionIds: Object.freeze([...referencedSourceRevisionIds].sort()),
      pinnedDesignRevisions: Object.freeze(pinnedDesignRevisions)
    }),
    approvalReferences: Object.freeze({
      activeFounderDecisions: Object.freeze(
        activeDecisions.map((d) => ({
          decisionId: d.id,
          proposalId: d.proposalId,
          action: d.action,
          actorId: d.actorId,
          actorName: d.actorName,
          decidedAt: d.decidedAt
        }))
      ),
      acceptedRequirementRevisionCount: candidateRequirementRevisions.filter(
        (r) => r.reviewState === 'ACCEPTED'
      ).length,
      ...(latestFrozenBaseline
        ? {
            latestFrozenBaseline: Object.freeze({
              baselineId: latestFrozenBaseline.id,
              createdBy: latestFrozenBaseline.createdBy,
              createdAt: latestFrozenBaseline.createdAt,
              ...(latestFrozenBaseline.supersedesBaselineId
                ? { supersedesBaselineId: latestFrozenBaseline.supersedesBaselineId }
                : {}),
              pinnedDesignRevisionsCount: latestFrozenBaseline.pinnedDesignRevisions?.length ?? 0
            })
          }
        : {})
    }),
    recommendedBaselineAction
  });
}
