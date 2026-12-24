import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
import type { ExportStalenessClassification, StalenessCause } from '../backlog/ExportStaleness.js';
import type { InitiativeScope } from '../product/Scope.js';
import { resolveInitiativeScope } from '../product/Scope.js';
import { sha256Hex } from '../roadmap/sha256.js';
import { DomainError } from '../requirements/errors.js';

export type EpicExportRunId = string & { readonly __brand: 'EpicExportRunId' };

export function createEpicExportRunId(value: string): EpicExportRunId {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainError('EpicExportRunId must be a non-empty string');
  }
  return value.trim() as EpicExportRunId;
}

export const EPIC_EXPORT_BLOCKER_CODES = [
  'UNAUTHORIZED_ACTOR',
  'CAPABILITY_MISSING',
  'CANDIDATE_NOT_FOUND',
  'CANDIDATE_NOT_APPROVED',
  'CANDIDATE_APPROVAL_STALE',
  'CANDIDATE_DIGEST_MISMATCH',
  'DISCLOSURE_DIGEST_MISMATCH',
  'CONFLICT_PREVIEW_DIGEST_MISMATCH',
  'CONFLICT_ACKNOWLEDGMENT_REQUIRED',
  'UPDATE_RATIONALE_REQUIRED',
  'TARGET_REPOSITORY_MISMATCH',
  'UNSEEDED_GREENFIELD_TARGET',
  'GREENFIELD_SEED_EVIDENCE_INVALID',
  'ARCHITECTURE_POLICY_BLOCKED',
  'DESIGN_ASSET_VERIFICATION_FAILED',
  'HANDOFF_PACKAGE_BLOCKED',
  'SDLC_RENDER_BLOCKED',
  'EXPORT_CREDENTIALS_UNCONFIGURED',
  'REAL_MUTATION_FORBIDDEN',
  'TARGET_PERMISSION_DENIED',
  'REMOTE_INSPECTION_FAILED',
  'UNMAPPED_PREREQUISITE_STORY'
] as const;

export type EpicExportBlockerCode = (typeof EPIC_EXPORT_BLOCKER_CODES)[number];

export interface EpicExportBlocker {
  readonly code: EpicExportBlockerCode;
  readonly message: string;
  readonly entityId?: string;
}

export type EpicExportOperationMode = 'initial-or-resume' | 'authorized-update';

export type EpicExportRunStatus = 'blocked' | 'completed' | 'partial' | 'failed';

export type EpicExportStoryItemStatus =
  | 'created'
  | 'updated'
  | 'reconciled'
  | 'unchanged'
  | 'skipped-stale'
  | 'skipped-conflicted'
  | 'blocked-unmapped-prereq'
  | 'failed';

export interface EpicExportStoryItemResult {
  readonly storyId: string;
  readonly isFinalIntegrationStory: boolean;
  readonly status: EpicExportStoryItemStatus;
  readonly stalenessClassification: ExportStalenessClassification;
  readonly externalWorkItemId?: string;
  readonly externalUrl?: string;
  readonly exportVersion?: number;
  readonly exportMarker: string;
  readonly renderedContentHash?: string;
  readonly retryable: boolean;
  readonly reason?: string;
  readonly causes?: readonly StalenessCause[];
}

export interface EpicExportRun {
  readonly id: EpicExportRunId;
  readonly scope: InitiativeScope;
  readonly candidateId: string;
  readonly candidateVersion: number;
  readonly candidateDigest: string;
  readonly handoffPackageDigest: string;
  readonly disclosurePreviewDigest: string;
  readonly conflictPreviewDigest?: string;
  readonly operationMode: EpicExportOperationMode;
  readonly status: EpicExportRunStatus;
  readonly targetRepositoryId?: string;
  readonly targetContainer: string;
  readonly targetCommitSha?: string;
  readonly seedEvidenceId?: string;
  readonly seedEvidenceDigest?: string;
  readonly authorizedBy: string;
  readonly authorizedAt: string;
  readonly updateRationale?: string;
  readonly acknowledgeExternalConflicts: boolean;
  readonly allRequiredMappingsVerified: boolean;
  readonly blockers: readonly EpicExportBlocker[];
  readonly items: readonly EpicExportStoryItemResult[];
  readonly createdCount: number;
  readonly updatedCount: number;
  readonly reconciledCount: number;
  readonly unchangedCount: number;
  readonly skippedCount: number;
  readonly blockedCount: number;
  readonly failedCount: number;
}

export interface CreateEpicExportRunParams {
  readonly id: EpicExportRunId | string;
  readonly scope: InitiativeScope;
  readonly candidateId: string;
  readonly candidateVersion: number;
  readonly candidateDigest: string;
  readonly handoffPackageDigest: string;
  readonly disclosurePreviewDigest: string;
  readonly conflictPreviewDigest?: string;
  readonly operationMode: EpicExportOperationMode;
  readonly status: EpicExportRunStatus;
  readonly targetRepositoryId?: string;
  readonly targetContainer: string;
  readonly targetCommitSha?: string;
  readonly seedEvidenceId?: string;
  readonly seedEvidenceDigest?: string;
  readonly authorizedBy: string;
  readonly authorizedAt: string;
  readonly updateRationale?: string;
  readonly acknowledgeExternalConflicts?: boolean;
  readonly allRequiredMappingsVerified: boolean;
  readonly blockers?: readonly EpicExportBlocker[];
  readonly items?: readonly EpicExportStoryItemResult[];
}

export function createEpicExportRun(params: CreateEpicExportRunParams): EpicExportRun {
  const id = createEpicExportRunId(params.id);
  const scope = resolveInitiativeScope(params.scope);
  if (!params.candidateId?.trim()) {
    throw new DomainError('EpicExportRun.candidateId must be non-empty');
  }
  if (!Number.isInteger(params.candidateVersion) || params.candidateVersion < 1) {
    throw new DomainError('EpicExportRun.candidateVersion must be an integer >= 1');
  }
  if (!params.targetContainer?.trim()) {
    throw new DomainError('EpicExportRun.targetContainer must be non-empty');
  }
  if (!params.authorizedBy?.trim()) {
    throw new DomainError('EpicExportRun.authorizedBy must be non-empty');
  }
  if (!params.authorizedAt?.trim()) {
    throw new DomainError('EpicExportRun.authorizedAt must be non-empty');
  }

  const blockers = Object.freeze(
    (params.blockers ?? []).map((b) =>
      Object.freeze({
        code: b.code,
        message: b.message,
        ...(b.entityId !== undefined ? { entityId: b.entityId } : {})
      })
    )
  );

  const items = Object.freeze(
    (params.items ?? []).map((item) =>
      Object.freeze({
        ...item,
        ...(item.causes !== undefined ? { causes: Object.freeze([...item.causes]) } : {})
      })
    )
  );

  const createdCount = items.filter((i) => i.status === 'created').length;
  const updatedCount = items.filter((i) => i.status === 'updated').length;
  const reconciledCount = items.filter((i) => i.status === 'reconciled').length;
  const unchangedCount = items.filter((i) => i.status === 'unchanged').length;
  const skippedCount = items.filter(
    (i) => i.status === 'skipped-stale' || i.status === 'skipped-conflicted'
  ).length;
  const blockedCount = items.filter((i) => i.status === 'blocked-unmapped-prereq').length;
  const failedCount = items.filter((i) => i.status === 'failed').length;

  return Object.freeze({
    id,
    scope,
    candidateId: params.candidateId.trim(),
    candidateVersion: params.candidateVersion,
    candidateDigest: params.candidateDigest,
    handoffPackageDigest: params.handoffPackageDigest,
    disclosurePreviewDigest: params.disclosurePreviewDigest,
    ...(params.conflictPreviewDigest !== undefined
      ? { conflictPreviewDigest: params.conflictPreviewDigest }
      : {}),
    operationMode: params.operationMode,
    status: params.status,
    ...(params.targetRepositoryId !== undefined
      ? { targetRepositoryId: params.targetRepositoryId }
      : {}),
    targetContainer: params.targetContainer.trim(),
    ...(params.targetCommitSha !== undefined ? { targetCommitSha: params.targetCommitSha } : {}),
    ...(params.seedEvidenceId !== undefined ? { seedEvidenceId: params.seedEvidenceId } : {}),
    ...(params.seedEvidenceDigest !== undefined
      ? { seedEvidenceDigest: params.seedEvidenceDigest }
      : {}),
    authorizedBy: params.authorizedBy.trim(),
    authorizedAt: params.authorizedAt.trim(),
    ...(params.updateRationale !== undefined ? { updateRationale: params.updateRationale } : {}),
    acknowledgeExternalConflicts: params.acknowledgeExternalConflicts ?? false,
    allRequiredMappingsVerified: params.allRequiredMappingsVerified,
    blockers,
    items,
    createdCount,
    updatedCount,
    reconciledCount,
    unchangedCount,
    skippedCount,
    blockedCount,
    failedCount
  });
}

export function computeConflictPreviewDigest(
  stories: readonly {
    readonly storyId: string;
    readonly classification: ExportStalenessClassification;
    readonly causes: readonly StalenessCause[];
    readonly externalWorkItemId?: string;
  }[]
): string {
  const normalized = [...stories]
    .sort((a, b) => a.storyId.localeCompare(b.storyId))
    .map((s) => ({
      storyId: s.storyId,
      classification: s.classification,
      externalWorkItemId: s.externalWorkItemId ?? null,
      causes: [...s.causes]
        .map((c) => ({
          category: c.category,
          entityId: c.entityId,
          exportedRevision: c.exportedRevision ?? null,
          currentRevision: c.currentRevision ?? null
        }))
        .sort((a, b) => `${a.category}:${a.entityId}`.localeCompare(`${b.category}:${b.entityId}`))
    }));
  return sha256Hex(canonicalJsonStringify({ stories: normalized }));
}
