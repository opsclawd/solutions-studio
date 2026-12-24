import type { ActorId, Instant } from '../requirements/ids.js';
import { createActorId, isValidInstant } from '../requirements/ids.js';
import type { RegisteredRepositoryId, RepositorySnapshotId } from '../product/ids.js';
import { createRegisteredRepositoryId, createRepositorySnapshotId } from '../product/ids.js';
import type { RegisteredRepository } from '../product/RegisteredRepository.js';
import type { RepositoryContextSnapshot } from '../product/RepositoryContextSnapshot.js';
import type { ArchitectureTargetMode } from '../architecture-policy/ArchitecturePolicy.js';
import type { GreenfieldSeedEvidenceId } from './ids.js';
import { createGreenfieldSeedEvidenceId } from './ids.js';
import { InvalidEpicCompilationTargetError } from './errors.js';

const SHA1_40_REGEX = /^[0-9a-f]{40}$/;
const SHA256_64_REGEX = /^[0-9a-f]{64}$/;
const SLUG_REGEX = /^[a-z0-9][a-z0-9._-]{0,119}$/;

export const EPIC_COMPILATION_TARGET_MODES = [
  'registered-execution',
  'greenfield-planning-only'
] as const;
export type EpicCompilationTargetMode = (typeof EPIC_COMPILATION_TARGET_MODES)[number];

export const REGISTERED_TARGET_STATUSES = [
  'pinned-verified',
  'blocked-stale',
  'blocked-unknown'
] as const;
export type RegisteredTargetStatus = (typeof REGISTERED_TARGET_STATUSES)[number];

export const GREENFIELD_TARGET_STATUSES = [
  'prospective-unseeded',
  'registered-unseeded',
  'seeded-pending-revalidation'
] as const;
export type GreenfieldTargetStatus = (typeof GREENFIELD_TARGET_STATUSES)[number];

export const EPIC_ARCHITECTURE_ORIGINS = ['brownfield', 'greenfield-seeded'] as const;
export type EpicArchitectureOrigin = (typeof EPIC_ARCHITECTURE_ORIGINS)[number];

export interface GreenfieldSeedEvidenceRef {
  readonly seedEvidenceId: GreenfieldSeedEvidenceId;
  readonly seedEvidenceDigest: string;
  readonly repositoryId: RegisteredRepositoryId;
  readonly repositorySnapshotId: RepositorySnapshotId;
  readonly commitSha: string;
  readonly manifestDigest: string;
  readonly attestedBy: ActorId;
  readonly attestedAt: Instant;
  readonly verificationSummary: string;
}

export interface VerifiedGreenfieldSeedEvidenceRef {
  readonly seedEvidenceId: GreenfieldSeedEvidenceId;
  readonly seedEvidenceDigest: string;
  readonly repositoryId: RegisteredRepositoryId;
  readonly repositorySnapshotId: RepositorySnapshotId;
  readonly commitSha: string;
  readonly manifestDigest: string;
  readonly attestedBy: ActorId;
  readonly attestedAt: Instant;
  readonly verificationSummary: string;
}

export type RegisteredExecutionTarget = {
  readonly mode: 'registered-execution';
  readonly targetStatus: RegisteredTargetStatus;
  readonly architectureOrigin?: EpicArchitectureOrigin;
  readonly repositoryId: RegisteredRepositoryId;
  readonly repositorySlug: string;
  readonly branch?: string;
  readonly commitSha?: string;
  readonly repositorySnapshotId?: RepositorySnapshotId;
  readonly repositorySnapshotManifestDigest?: string;
  readonly verifiedSeedEvidenceRef?: VerifiedGreenfieldSeedEvidenceRef;
  readonly blockingReason?: string;
};

export type GreenfieldPlanningTarget = {
  readonly mode: 'greenfield-planning-only';
  readonly targetStatus: GreenfieldTargetStatus;
  readonly prospectiveRepositorySlug: string;
  readonly repositoryId?: RegisteredRepositoryId;
  readonly seedEvidenceRef?: GreenfieldSeedEvidenceRef;
};

export type EpicCompilationTarget = RegisteredExecutionTarget | GreenfieldPlanningTarget;

function assertSha1(value: unknown, field: string): string {
  if (typeof value !== 'string' || !SHA1_40_REGEX.test(value.trim())) {
    throw new InvalidEpicCompilationTargetError(
      `${field} must be a 40-char lowercase hex commit SHA`
    );
  }
  return value.trim();
}

function assertSha256(value: unknown, field: string): string {
  if (typeof value !== 'string' || !SHA256_64_REGEX.test(value.trim())) {
    throw new InvalidEpicCompilationTargetError(
      `${field} must be a 64-char lowercase SHA-256 hex digest`
    );
  }
  return value.trim();
}

export function validateProspectiveRepositorySlug(slug: string): string {
  const trimmed = slug.trim();
  if (!SLUG_REGEX.test(trimmed)) {
    throw new InvalidEpicCompilationTargetError(
      `prospectiveRepositorySlug '${slug}' must match ${SLUG_REGEX.source}`
    );
  }
  return trimmed;
}

export function createGreenfieldSeedEvidenceRef(input: {
  readonly seedEvidenceId: GreenfieldSeedEvidenceId | string;
  readonly seedEvidenceDigest: string;
  readonly repositoryId: RegisteredRepositoryId | string;
  readonly repositorySnapshotId: RepositorySnapshotId | string;
  readonly commitSha: string;
  readonly manifestDigest: string;
  readonly attestedBy: ActorId | string;
  readonly attestedAt: Instant;
  readonly verificationSummary: string;
}): GreenfieldSeedEvidenceRef {
  if (!isValidInstant(input.attestedAt)) {
    throw new InvalidEpicCompilationTargetError(
      'seedEvidenceRef.attestedAt must be a valid Instant'
    );
  }
  const summary = input.verificationSummary.trim();
  if (!summary) {
    throw new InvalidEpicCompilationTargetError(
      'seedEvidenceRef.verificationSummary must be non-empty'
    );
  }
  return Object.freeze({
    seedEvidenceId: createGreenfieldSeedEvidenceId(input.seedEvidenceId),
    seedEvidenceDigest: assertSha256(
      input.seedEvidenceDigest,
      'seedEvidenceRef.seedEvidenceDigest'
    ),
    repositoryId: createRegisteredRepositoryId(input.repositoryId),
    repositorySnapshotId: createRepositorySnapshotId(input.repositorySnapshotId),
    commitSha: assertSha1(input.commitSha, 'seedEvidenceRef.commitSha'),
    manifestDigest: assertSha256(input.manifestDigest, 'seedEvidenceRef.manifestDigest'),
    attestedBy: createActorId(input.attestedBy),
    attestedAt: input.attestedAt,
    verificationSummary: summary.slice(0, 400)
  });
}

export function createVerifiedGreenfieldSeedEvidenceRef(input: {
  readonly seedEvidenceId: GreenfieldSeedEvidenceId | string;
  readonly seedEvidenceDigest: string;
  readonly repositoryId: RegisteredRepositoryId | string;
  readonly repositorySnapshotId: RepositorySnapshotId | string;
  readonly commitSha: string;
  readonly manifestDigest: string;
  readonly attestedBy: ActorId | string;
  readonly attestedAt: Instant;
  readonly verificationSummary: string;
}): VerifiedGreenfieldSeedEvidenceRef {
  return createGreenfieldSeedEvidenceRef(input);
}

/**
 * Returns the architecture target mode ('greenfield' | 'brownfield') for policy
 * applicability and planning mode selection, preserving 'greenfield' across
 * transition from planning-only to greenfield-seeded registered execution.
 */
export function getTargetArchitectureMode(target: EpicCompilationTarget): ArchitectureTargetMode {
  if (target.mode === 'greenfield-planning-only') {
    return 'greenfield';
  }
  return target.architectureOrigin === 'greenfield-seeded' ? 'greenfield' : 'brownfield';
}

/**
 * Validates and freezes an EpicCompilationTarget, enforcing strict separation
 * between registered execution targets and greenfield planning-only targets.
 */
export function createEpicCompilationTarget(target: EpicCompilationTarget): EpicCompilationTarget {
  if (target.mode === 'registered-execution') {
    const repositoryId = createRegisteredRepositoryId(target.repositoryId);
    const repositorySlug = target.repositorySlug.trim();
    if (!repositorySlug) {
      throw new InvalidEpicCompilationTargetError('repositorySlug must be non-empty');
    }

    const architectureOrigin = target.architectureOrigin;
    if (
      architectureOrigin !== undefined &&
      !EPIC_ARCHITECTURE_ORIGINS.includes(architectureOrigin)
    ) {
      throw new InvalidEpicCompilationTargetError(
        `Invalid architectureOrigin '${String(architectureOrigin)}'`
      );
    }

    if (architectureOrigin === 'greenfield-seeded' && !target.verifiedSeedEvidenceRef) {
      throw new InvalidEpicCompilationTargetError(
        "registered-execution target with architectureOrigin 'greenfield-seeded' requires verifiedSeedEvidenceRef"
      );
    }
    if (
      architectureOrigin !== 'greenfield-seeded' &&
      target.verifiedSeedEvidenceRef !== undefined
    ) {
      throw new InvalidEpicCompilationTargetError(
        "registered-execution target without architectureOrigin 'greenfield-seeded' must not carry verifiedSeedEvidenceRef"
      );
    }

    const verifiedSeedEvidenceRef = target.verifiedSeedEvidenceRef
      ? createVerifiedGreenfieldSeedEvidenceRef(target.verifiedSeedEvidenceRef)
      : undefined;

    if (target.targetStatus === 'pinned-verified') {
      if (
        !target.commitSha ||
        !target.repositorySnapshotId ||
        !target.repositorySnapshotManifestDigest
      ) {
        throw new InvalidEpicCompilationTargetError(
          'pinned-verified registered-execution target requires commitSha, repositorySnapshotId, and repositorySnapshotManifestDigest'
        );
      }
      const commitSha = assertSha1(target.commitSha, 'commitSha');
      const repositorySnapshotId = createRepositorySnapshotId(target.repositorySnapshotId);
      const repositorySnapshotManifestDigest = assertSha256(
        target.repositorySnapshotManifestDigest,
        'repositorySnapshotManifestDigest'
      );

      if (verifiedSeedEvidenceRef) {
        if (
          verifiedSeedEvidenceRef.repositoryId !== repositoryId ||
          verifiedSeedEvidenceRef.repositorySnapshotId !== repositorySnapshotId ||
          verifiedSeedEvidenceRef.commitSha !== commitSha ||
          verifiedSeedEvidenceRef.manifestDigest !== repositorySnapshotManifestDigest
        ) {
          throw new InvalidEpicCompilationTargetError(
            'verifiedSeedEvidenceRef must match pinned-verified target repositoryId, repositorySnapshotId, commitSha, and repositorySnapshotManifestDigest'
          );
        }
      }

      return Object.freeze({
        mode: 'registered-execution',
        targetStatus: 'pinned-verified',
        ...(architectureOrigin ? { architectureOrigin } : {}),
        repositoryId,
        repositorySlug,
        ...(target.branch ? { branch: target.branch.trim() } : {}),
        commitSha,
        repositorySnapshotId,
        repositorySnapshotManifestDigest,
        ...(verifiedSeedEvidenceRef ? { verifiedSeedEvidenceRef } : {})
      });
    }

    return Object.freeze({
      mode: 'registered-execution',
      targetStatus: target.targetStatus,
      ...(architectureOrigin ? { architectureOrigin } : {}),
      repositoryId,
      repositorySlug,
      ...(target.branch ? { branch: target.branch.trim() } : {}),
      ...(target.commitSha ? { commitSha: assertSha1(target.commitSha, 'commitSha') } : {}),
      ...(target.repositorySnapshotId
        ? { repositorySnapshotId: createRepositorySnapshotId(target.repositorySnapshotId) }
        : {}),
      ...(target.repositorySnapshotManifestDigest
        ? {
            repositorySnapshotManifestDigest: assertSha256(
              target.repositorySnapshotManifestDigest,
              'repositorySnapshotManifestDigest'
            )
          }
        : {}),
      ...(verifiedSeedEvidenceRef ? { verifiedSeedEvidenceRef } : {}),
      ...(target.blockingReason ? { blockingReason: target.blockingReason.trim() } : {})
    });
  }

  const prospectiveRepositorySlug = validateProspectiveRepositorySlug(
    target.prospectiveRepositorySlug
  );
  const repositoryId =
    target.repositoryId !== undefined
      ? createRegisteredRepositoryId(target.repositoryId)
      : undefined;

  if (
    (target.targetStatus === 'prospective-unseeded' ||
      target.targetStatus === 'registered-unseeded') &&
    target.seedEvidenceRef !== undefined
  ) {
    throw new InvalidEpicCompilationTargetError(
      `Unseeded greenfield target (${target.targetStatus}) must not contain fabricated seedEvidenceRef`
    );
  }

  if (target.targetStatus === 'registered-unseeded' && !repositoryId) {
    throw new InvalidEpicCompilationTargetError(
      'registered-unseeded greenfield target requires repositoryId'
    );
  }

  if (target.targetStatus === 'seeded-pending-revalidation' && !target.seedEvidenceRef) {
    throw new InvalidEpicCompilationTargetError(
      'seeded-pending-revalidation greenfield target requires seedEvidenceRef'
    );
  }

  return Object.freeze({
    mode: 'greenfield-planning-only',
    targetStatus: target.targetStatus,
    prospectiveRepositorySlug,
    ...(repositoryId ? { repositoryId } : {}),
    ...(target.seedEvidenceRef
      ? { seedEvidenceRef: createGreenfieldSeedEvidenceRef(target.seedEvidenceRef) }
      : {})
  });
}

/**
 * Resolves a brownfield RegisteredRepository + optional latest snapshot into a
 * deterministic RegisteredExecutionTarget. Missing/pending/failed/archived/stale
 * repositories are ALWAYS classified as blocked-unknown or blocked-stale and
 * never coerced to greenfield.
 */
export function resolveRegisteredExecutionTarget(input: {
  readonly repository: RegisteredRepository;
  readonly latestSnapshot?: RepositoryContextSnapshot;
}): RegisteredExecutionTarget {
  const { repository, latestSnapshot } = input;
  const branch = repository.defaultBranch;

  if (repository.status !== 'ACTIVE') {
    return createEpicCompilationTarget({
      mode: 'registered-execution',
      targetStatus: 'blocked-unknown',
      repositoryId: repository.id,
      repositorySlug: repository.repositorySlug,
      ...(branch ? { branch } : {}),
      blockingReason: `Repository '${repository.repositorySlug}' has status '${repository.status}' (must be ACTIVE)`
    }) as RegisteredExecutionTarget;
  }

  if (repository.refreshStatus === 'STALE') {
    return createEpicCompilationTarget({
      mode: 'registered-execution',
      targetStatus: 'blocked-stale',
      repositoryId: repository.id,
      repositorySlug: repository.repositorySlug,
      ...(branch ? { branch } : {}),
      ...(latestSnapshot ? { commitSha: latestSnapshot.commitSha } : {}),
      ...(latestSnapshot ? { repositorySnapshotId: latestSnapshot.id } : {}),
      ...(latestSnapshot
        ? { repositorySnapshotManifestDigest: latestSnapshot.manifestDigest }
        : {}),
      blockingReason: `Repository '${repository.repositorySlug}' refreshStatus is STALE; refresh required`
    }) as RegisteredExecutionTarget;
  }

  if (repository.refreshStatus !== 'VERIFIED' || !latestSnapshot) {
    return createEpicCompilationTarget({
      mode: 'registered-execution',
      targetStatus: 'blocked-unknown',
      repositoryId: repository.id,
      repositorySlug: repository.repositorySlug,
      ...(branch ? { branch } : {}),
      blockingReason: `Repository '${repository.repositorySlug}' lacks a verified snapshot (refreshStatus='${repository.refreshStatus}')`
    }) as RegisteredExecutionTarget;
  }

  if (
    repository.lastObservedCommitSha &&
    repository.lastObservedCommitSha !== latestSnapshot.commitSha
  ) {
    return createEpicCompilationTarget({
      mode: 'registered-execution',
      targetStatus: 'blocked-stale',
      repositoryId: repository.id,
      repositorySlug: repository.repositorySlug,
      ...(branch ? { branch } : {}),
      commitSha: latestSnapshot.commitSha,
      repositorySnapshotId: latestSnapshot.id,
      repositorySnapshotManifestDigest: latestSnapshot.manifestDigest,
      blockingReason: `Repository '${repository.repositorySlug}' observed commit '${repository.lastObservedCommitSha}' differs from latest snapshot '${latestSnapshot.commitSha}'`
    }) as RegisteredExecutionTarget;
  }

  return createEpicCompilationTarget({
    mode: 'registered-execution',
    targetStatus: 'pinned-verified',
    repositoryId: repository.id,
    repositorySlug: repository.repositorySlug,
    ...(branch ? { branch } : {}),
    commitSha: latestSnapshot.commitSha,
    repositorySnapshotId: latestSnapshot.id,
    repositorySnapshotManifestDigest: latestSnapshot.manifestDigest
  }) as RegisteredExecutionTarget;
}
