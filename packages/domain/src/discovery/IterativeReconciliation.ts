import type {
  ActorId,
  FindingId,
  Instant,
  RequirementId,
  RequirementRevisionId
} from '../requirements/ids.js';
import type { RequirementReviewState } from '../requirements/RequirementReviewState.js';
import type { RequirementResolutionState } from '../requirements/RequirementResolutionState.js';
import { DomainError } from '../requirements/errors.js';
import type { InitiativeScope } from '../product/Scope.js';
import { createInitiativeScope, isLegacyScope } from '../product/Scope.js';
import { LegacyScopeAssignmentError } from '../product/errors.js';
import type { ContextManifestId } from '../product/ids.js';
import { createContextManifestId } from '../product/ids.js';
import type { BackgroundJobId } from '../jobs/ids.js';
import type {
  ClarificationProposalId,
  DiscoveryReconciliationRunId,
  DiscoverySessionId,
  FounderDecisionId
} from './ids.js';
import {
  createDiscoveryReconciliationRunId,
  createDiscoverySessionId,
  createFounderDecisionId
} from './ids.js';
import type { ClarificationProposal, DesignProposalReference } from './ClarificationProposal.js';
import type { FounderDecisionRecord } from './FounderDecision.js';
import type { DiscoveryStalenessReport } from './StaleArtifactEvaluation.js';

const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;

export const DISCOVERY_RECONCILIATION_RUN_STATUSES = ['running', 'completed', 'failed'] as const;
export type DiscoveryReconciliationRunStatus =
  (typeof DISCOVERY_RECONCILIATION_RUN_STATUSES)[number];

export interface ChangedRequirementEntry {
  readonly requirementId: RequirementId;
  readonly previousRevisionId?: RequirementRevisionId;
  readonly newRevisionId: RequirementRevisionId;
  readonly action: 'revised' | 'added' | 'preserved';
  readonly reviewState: RequirementReviewState;
  readonly resolutionState: RequirementResolutionState;
  readonly decisionIds: readonly FounderDecisionId[];
  readonly designReferences: readonly DesignProposalReference[];
}

export interface ChangedRequirementsSummary {
  readonly revised: readonly ChangedRequirementEntry[];
  readonly added: readonly ChangedRequirementEntry[];
  readonly preservedAccepted: readonly RequirementRevisionId[];
}

export interface DiscoveryReconciliationRun {
  readonly id: DiscoveryReconciliationRunId;
  readonly scope: InitiativeScope;
  readonly sessionId: DiscoverySessionId;
  readonly idempotencyKey?: string;
  readonly inputDigest: string;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly decisionIds: readonly FounderDecisionId[];
  readonly changedRequirements: ChangedRequirementsSummary;
  readonly staleArtifacts: DiscoveryStalenessReport;
  readonly status: DiscoveryReconciliationRunStatus;
  readonly jobId?: BackgroundJobId;
  readonly actorId: ActorId;
  readonly createdAt: Instant;
  readonly completedAt?: Instant;
}

export interface CreateDiscoveryReconciliationRunParams {
  readonly id: DiscoveryReconciliationRunId;
  readonly scope: InitiativeScope;
  readonly sessionId: DiscoverySessionId;
  readonly idempotencyKey?: string;
  readonly inputDigest: string;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly decisionIds: readonly FounderDecisionId[];
  readonly changedRequirements: ChangedRequirementsSummary;
  readonly staleArtifacts: DiscoveryStalenessReport;
  readonly status: DiscoveryReconciliationRunStatus;
  readonly jobId?: BackgroundJobId;
  readonly actorId: ActorId;
  readonly createdAt: Instant;
  readonly completedAt?: Instant;
}

export function createDiscoveryReconciliationRun(
  params: CreateDiscoveryReconciliationRunParams
): DiscoveryReconciliationRun {
  const id = createDiscoveryReconciliationRunId(params.id);
  const scope = createInitiativeScope(params.scope.productId, params.scope.initiativeId, {
    isLegacy: params.scope.isLegacy
  });
  if (isLegacyScope(scope)) {
    throw new LegacyScopeAssignmentError(
      'DiscoveryReconciliationRun requires a non-legacy InitiativeScope'
    );
  }
  const sessionId = createDiscoverySessionId(params.sessionId);

  if (!SHA256_HEX_REGEX.test(params.inputDigest)) {
    throw new DomainError(
      'DiscoveryReconciliationRun.inputDigest must be a 64-character lowercase hex SHA-256 digest'
    );
  }

  const hasManifestId = params.contextManifestId !== undefined;
  const hasManifestHash = params.contextManifestHash !== undefined;
  if (hasManifestId !== hasManifestHash) {
    throw new DomainError(
      'DiscoveryReconciliationRun requires contextManifestId and contextManifestHash to both be provided or both omitted'
    );
  }
  const contextManifestId = hasManifestId
    ? createContextManifestId(params.contextManifestId!)
    : undefined;
  const contextManifestHash = hasManifestHash
    ? (() => {
        if (!SHA256_HEX_REGEX.test(params.contextManifestHash!)) {
          throw new DomainError(
            'DiscoveryReconciliationRun.contextManifestHash must be a 64-character lowercase hex SHA-256 digest'
          );
        }
        return params.contextManifestHash!;
      })()
    : undefined;

  if (!DISCOVERY_RECONCILIATION_RUN_STATUSES.includes(params.status)) {
    throw new DomainError(`Invalid DiscoveryReconciliationRunStatus: '${String(params.status)}'`);
  }

  const idempotencyKey =
    params.idempotencyKey !== undefined && params.idempotencyKey.trim().length > 0
      ? params.idempotencyKey.trim()
      : undefined;

  return Object.freeze({
    id,
    scope,
    sessionId,
    ...(idempotencyKey !== undefined ? { idempotencyKey } : {}),
    inputDigest: params.inputDigest,
    ...(contextManifestId !== undefined && contextManifestHash !== undefined
      ? { contextManifestId, contextManifestHash }
      : {}),
    decisionIds: Object.freeze(params.decisionIds.map((d) => createFounderDecisionId(d))),
    changedRequirements: Object.freeze({
      revised: Object.freeze([...params.changedRequirements.revised]),
      added: Object.freeze([...params.changedRequirements.added]),
      preservedAccepted: Object.freeze([...params.changedRequirements.preservedAccepted])
    }),
    staleArtifacts: Object.freeze({ ...params.staleArtifacts }),
    status: params.status,
    ...(params.jobId !== undefined ? { jobId: params.jobId } : {}),
    actorId: params.actorId,
    createdAt: params.createdAt,
    ...(params.completedAt !== undefined ? { completedAt: params.completedAt } : {})
  });
}

export interface DecisionConflictDetail {
  readonly proposalIds: readonly ClarificationProposalId[];
  readonly decisionIds: readonly FounderDecisionId[];
  readonly reason: string;
}

export function detectConflictingFounderDecisions(
  decisions: readonly FounderDecisionRecord[],
  proposals: readonly ClarificationProposal[]
): readonly DecisionConflictDetail[] {
  const supersededDecisionIds = new Set<FounderDecisionId>();
  for (const d of decisions) {
    if (d.supersedesDecisionId !== undefined) {
      supersededDecisionIds.add(d.supersedesDecisionId);
    }
  }

  const activeDecisions = decisions.filter((d) => !supersededDecisionIds.has(d.id));
  const proposalMap = new Map<ClarificationProposalId, ClarificationProposal>();
  for (const p of proposals) {
    proposalMap.set(p.id, p);
  }

  const conflicts: DecisionConflictDetail[] = [];
  const activeByProposal = new Map<ClarificationProposalId, FounderDecisionRecord[]>();
  for (const d of activeDecisions) {
    const list = activeByProposal.get(d.proposalId) ?? [];
    list.push(d);
    activeByProposal.set(d.proposalId, list);
  }

  for (const [proposalId, list] of activeByProposal.entries()) {
    if (list.length > 1) {
      conflicts.push(
        Object.freeze({
          proposalIds: Object.freeze([proposalId]),
          decisionIds: Object.freeze(list.map((d) => d.id)),
          reason: `Multiple un-superseded active decisions exist for proposal '${proposalId}'`
        })
      );
    }
  }

  for (let i = 0; i < activeDecisions.length; i += 1) {
    const a = activeDecisions[i];
    const propA = proposalMap.get(a.proposalId);
    if (propA && (propA.status === 'STALE' || propA.status === 'SUPERSEDED')) {
      continue;
    }
    for (let j = i + 1; j < activeDecisions.length; j += 1) {
      const b = activeDecisions[j];
      if (a.proposalId === b.proposalId) {
        continue;
      }
      const propB = proposalMap.get(b.proposalId);
      if (propB && (propB.status === 'STALE' || propB.status === 'SUPERSEDED')) {
        continue;
      }

      const sharedFindings = a.findingIds.filter((fId: FindingId) => b.findingIds.includes(fId));
      const aAccepted =
        a.action === 'approve-recommended' ||
        a.action === 'select-alternative' ||
        a.action === 'modify';
      const bAccepted =
        b.action === 'approve-recommended' ||
        b.action === 'select-alternative' ||
        b.action === 'modify';

      if (sharedFindings.length > 0 && aAccepted !== bAccepted) {
        conflicts.push(
          Object.freeze({
            proposalIds: Object.freeze([a.proposalId, b.proposalId]),
            decisionIds: Object.freeze([a.id, b.id]),
            reason: `Conflicting dispositions on shared finding(s) (${sharedFindings.join(', ')}): '${a.action}' vs '${b.action}'`
          })
        );
      } else if (
        sharedFindings.length > 0 &&
        aAccepted &&
        bAccepted &&
        a.decisionContent.trim() !== b.decisionContent.trim()
      ) {
        const sharedReqs = a.affectedRequirementRevisionIds.filter((r) =>
          b.affectedRequirementRevisionIds.includes(r)
        );
        if (sharedReqs.length > 0) {
          conflicts.push(
            Object.freeze({
              proposalIds: Object.freeze([a.proposalId, b.proposalId]),
              decisionIds: Object.freeze([a.id, b.id]),
              reason: `Contradictory accepted decisions targeting overlapping finding(s) (${sharedFindings.join(', ')}) and requirement(s) (${sharedReqs.join(', ')})`
            })
          );
        }
      }
    }
  }

  return Object.freeze(conflicts);
}
