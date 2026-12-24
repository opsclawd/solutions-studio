import type { ApprovalActor, ApprovalRevocation } from '../governance/GovernanceTypes.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type { InitiativeId, ProductId } from '../product/ids.js';
import { createInitiativeId, createProductId } from '../product/ids.js';
import type { Instant } from '../requirements/ids.js';
import { isValidInstant } from '../requirements/ids.js';
import type { CandidateDigestManifest } from './EpicAcceptanceContract.js';
import type { EpicCompilationCandidate } from './EpicCompilationCandidate.js';
import type { EpicCompilationReadinessReport } from './EpicCompilationReadiness.js';
import { EpicCandidateApprovalBlockedError, EpicCandidateApprovalConflictError } from './errors.js';
import type {
  EpicAcceptanceContractRevisionId,
  EpicCandidateApprovalId,
  EpicCompilationCandidateId,
  GreenfieldSeedEvidenceId
} from './ids.js';
import {
  createEpicAcceptanceContractRevisionId,
  createEpicCandidateApprovalId,
  createEpicCompilationCandidateId,
  createGreenfieldSeedEvidenceId
} from './ids.js';

const SHA256_64_REGEX = /^[0-9a-f]{64}$/;

export const EPIC_CANDIDATE_APPROVAL_RECORD_STATUSES = ['ACTIVE', 'SUPERSEDED', 'REVOKED'] as const;
export type EpicCandidateApprovalRecordStatus =
  (typeof EPIC_CANDIDATE_APPROVAL_RECORD_STATUSES)[number];

export const EPIC_CANDIDATE_APPROVAL_DISPOSITIONS = [
  'APPROVED',
  'UNAPPROVED',
  'STALE_APPROVAL',
  'REVOKED',
  'PLANNING_ONLY',
  'BLOCKED_NOT_READY'
] as const;
export type EpicCandidateApprovalDisposition =
  (typeof EPIC_CANDIDATE_APPROVAL_DISPOSITIONS)[number];

export interface SeedEvidenceConfirmation {
  readonly seedEvidenceId: GreenfieldSeedEvidenceId;
  readonly commitSha: string;
  readonly confirmedAt: Instant;
  readonly attestationNote: string;
}

export interface EpicCandidateApprovalRecord {
  readonly id: EpicCandidateApprovalId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly candidateVersion: number;
  readonly candidateDigest: string;
  readonly digestManifest: CandidateDigestManifest;
  readonly acceptanceContractRevisionId: EpicAcceptanceContractRevisionId;
  readonly acceptanceContractDigest: string;
  readonly seedEvidenceConfirmation?: SeedEvidenceConfirmation;
  readonly actor: ApprovalActor;
  readonly decidedAt: Instant;
  readonly rationale: string;
  readonly status: EpicCandidateApprovalRecordStatus;
  readonly supersedesApprovalId?: EpicCandidateApprovalId;
  readonly revocation?: ApprovalRevocation;
}

export interface EpicCandidateApprovalEvaluation {
  readonly disposition: EpicCandidateApprovalDisposition;
  readonly isApprovedForExecution: boolean;
  readonly staleReasons: readonly string[];
  readonly activeApproval?: EpicCandidateApprovalRecord;
  readonly latestApproval?: EpicCandidateApprovalRecord;
  readonly evaluatedAt: Instant;
}

export function createEpicCandidateApprovalRecord(input: {
  readonly id: EpicCandidateApprovalId | string;
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly candidateId: EpicCompilationCandidateId | string;
  readonly candidateVersion: number;
  readonly candidateDigest: string;
  readonly digestManifest: CandidateDigestManifest;
  readonly acceptanceContractRevisionId: EpicAcceptanceContractRevisionId | string;
  readonly acceptanceContractDigest: string;
  readonly seedEvidenceConfirmation?: SeedEvidenceConfirmation;
  readonly actor: ApprovalActor;
  readonly decidedAt: Instant;
  readonly rationale: string;
  readonly supersedesApprovalId?: EpicCandidateApprovalId | string;
}): EpicCandidateApprovalRecord {
  if (input.actor.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      `Actor '${input.actor.id}' of type '${input.actor.actorType}' cannot approve epic candidates. Only authenticated human actors are permitted.`
    );
  }
  if (!input.rationale || input.rationale.trim().length === 0) {
    throw new EpicCandidateApprovalBlockedError(String(input.candidateId), [
      'Approval rationale must not be empty'
    ]);
  }
  if (!SHA256_64_REGEX.test(input.candidateDigest)) {
    throw new EpicCandidateApprovalBlockedError(String(input.candidateId), [
      `Invalid candidateDigest '${input.candidateDigest}'`
    ]);
  }
  if (!SHA256_64_REGEX.test(input.acceptanceContractDigest)) {
    throw new EpicCandidateApprovalBlockedError(String(input.candidateId), [
      `Invalid acceptanceContractDigest '${input.acceptanceContractDigest}'`
    ]);
  }
  if (!isValidInstant(input.decidedAt)) {
    throw new EpicCandidateApprovalBlockedError(String(input.candidateId), [
      `Invalid decidedAt instant '${input.decidedAt}'`
    ]);
  }

  return Object.freeze({
    id: createEpicCandidateApprovalId(input.id),
    productId: createProductId(input.productId),
    initiativeId: createInitiativeId(input.initiativeId),
    candidateId: createEpicCompilationCandidateId(input.candidateId),
    candidateVersion: input.candidateVersion,
    candidateDigest: input.candidateDigest.toLowerCase(),
    digestManifest: input.digestManifest,
    acceptanceContractRevisionId: createEpicAcceptanceContractRevisionId(
      input.acceptanceContractRevisionId
    ),
    acceptanceContractDigest: input.acceptanceContractDigest.toLowerCase(),
    ...(input.seedEvidenceConfirmation
      ? {
          seedEvidenceConfirmation: Object.freeze({
            ...input.seedEvidenceConfirmation,
            seedEvidenceId: createGreenfieldSeedEvidenceId(
              input.seedEvidenceConfirmation.seedEvidenceId
            )
          })
        }
      : {}),
    actor: Object.freeze({
      id: input.actor.id,
      name: input.actor.name.trim(),
      ...(input.actor.email?.trim() ? { email: input.actor.email.trim() } : {}),
      actorType: 'human' as const
    }),
    decidedAt: input.decidedAt,
    rationale: input.rationale.trim(),
    status: 'ACTIVE' as const,
    ...(input.supersedesApprovalId
      ? { supersedesApprovalId: createEpicCandidateApprovalId(input.supersedesApprovalId) }
      : {})
  });
}

export function supersedeEpicCandidateApprovalRecord(
  existing: EpicCandidateApprovalRecord
): EpicCandidateApprovalRecord {
  if (existing.status !== 'ACTIVE') {
    throw new EpicCandidateApprovalConflictError(
      existing.candidateId,
      `Cannot supersede approval '${existing.id}' in status '${existing.status}'`
    );
  }
  return Object.freeze({
    ...existing,
    status: 'SUPERSEDED' as const
  });
}

export function revokeEpicCandidateApprovalRecord(
  existing: EpicCandidateApprovalRecord,
  revokedBy: ApprovalActor,
  rationale: string,
  revokedAt: Instant
): EpicCandidateApprovalRecord {
  if (existing.status !== 'ACTIVE') {
    throw new EpicCandidateApprovalConflictError(
      existing.candidateId,
      `Cannot revoke approval '${existing.id}' in status '${existing.status}'`
    );
  }
  if (revokedBy.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      `Actor '${revokedBy.id}' of type '${revokedBy.actorType}' cannot revoke epic candidate approvals.`
    );
  }
  if (!rationale || rationale.trim().length === 0) {
    throw new EpicCandidateApprovalBlockedError(existing.candidateId, [
      'Revocation rationale must not be empty'
    ]);
  }
  if (!isValidInstant(revokedAt)) {
    throw new EpicCandidateApprovalBlockedError(existing.candidateId, [
      `Invalid revokedAt instant '${revokedAt}'`
    ]);
  }

  return Object.freeze({
    ...existing,
    status: 'REVOKED' as const,
    revocation: Object.freeze({
      revokedAt,
      revokedBy: Object.freeze({
        id: revokedBy.id,
        name: revokedBy.name.trim(),
        ...(revokedBy.email?.trim() ? { email: revokedBy.email.trim() } : {}),
        actorType: 'human' as const
      }),
      rationale: rationale.trim()
    })
  });
}

export function evaluateEpicCandidateApprovalStatus(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly liveReadiness: EpicCompilationReadinessReport;
  readonly liveCandidateDigest?: string;
  readonly latestApproval?: EpicCandidateApprovalRecord;
  readonly evaluatedAt: Instant;
}): EpicCandidateApprovalEvaluation {
  const { candidate, liveReadiness, liveCandidateDigest, latestApproval, evaluatedAt } = input;
  const staleReasons: string[] = [];

  if (latestApproval && latestApproval.status === 'ACTIVE') {
    if (latestApproval.candidateVersion !== candidate.candidateVersion) {
      staleReasons.push(
        `Approval pinned candidateVersion ${latestApproval.candidateVersion}, current version is ${candidate.candidateVersion}`
      );
    }
    if (!liveCandidateDigest) {
      staleReasons.push('Live candidate digest could not be computed');
    } else if (latestApproval.candidateDigest !== liveCandidateDigest) {
      staleReasons.push(
        `Approval pinned digest '${latestApproval.candidateDigest.slice(0, 12)}...', current live digest is '${liveCandidateDigest.slice(0, 12)}...'`
      );
    }
    if (!liveReadiness.isExecutionReady) {
      for (const blocker of liveReadiness.blockers) {
        staleReasons.push(`${blocker.code}: ${blocker.message}`);
      }
    }

    if (staleReasons.length === 0) {
      return Object.freeze({
        disposition: 'APPROVED',
        isApprovedForExecution: true,
        staleReasons: Object.freeze([]),
        activeApproval: latestApproval,
        latestApproval,
        evaluatedAt
      });
    }

    return Object.freeze({
      disposition: 'STALE_APPROVAL',
      isApprovedForExecution: false,
      staleReasons: Object.freeze(staleReasons),
      latestApproval,
      evaluatedAt
    });
  }

  if (latestApproval && latestApproval.status === 'REVOKED') {
    return Object.freeze({
      disposition: 'REVOKED',
      isApprovedForExecution: false,
      staleReasons: Object.freeze([]),
      latestApproval,
      evaluatedAt
    });
  }

  if (liveReadiness.isPlanningOnly) {
    return Object.freeze({
      disposition: 'PLANNING_ONLY',
      isApprovedForExecution: false,
      staleReasons: Object.freeze([]),
      ...(latestApproval ? { latestApproval } : {}),
      evaluatedAt
    });
  }

  if (!liveReadiness.isExecutionReady) {
    return Object.freeze({
      disposition: 'BLOCKED_NOT_READY',
      isApprovedForExecution: false,
      staleReasons: Object.freeze([]),
      ...(latestApproval ? { latestApproval } : {}),
      evaluatedAt
    });
  }

  return Object.freeze({
    disposition: 'UNAPPROVED',
    isApprovedForExecution: false,
    staleReasons: Object.freeze([]),
    ...(latestApproval ? { latestApproval } : {}),
    evaluatedAt
  });
}
