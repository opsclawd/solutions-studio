import type { ApprovalActor } from '../governance/GovernanceTypes.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type { DesignArtifactId, DesignArtifactRevisionId } from '../product/ids.js';
import { createDesignArtifactId, createDesignArtifactRevisionId } from '../product/ids.js';
import type { InitiativeId, ProductId } from '../product/ids.js';
import { createInitiativeId, createProductId } from '../product/ids.js';
import type { Instant, SourceId, SourceRevisionId } from '../requirements/ids.js';
import { createSourceId, createSourceRevisionId, isValidInstant } from '../requirements/ids.js';
import { sha256Hex } from '../roadmap/sha256.js';
import {
  ExternalDesignAssetLocatorValidationError,
  HandoffPackageSensitiveDataError
} from './errors.js';
import {
  isSensitiveAssetPath,
  scanTextForSecrets,
  validateSafePackagePath
} from './EpicHandoffPackageSecurity.js';
import type {
  ApprovedSourceExcerptId,
  EpicCompilationCandidateId,
  ExternalDesignAssetLocatorId
} from './ids.js';
import {
  createApprovedSourceExcerptId,
  createEpicCompilationCandidateId,
  createExternalDesignAssetLocatorId
} from './ids.js';

const SHA256_64_REGEX = /^[0-9a-f]{64}$/;
const GIT_COMMIT_SHA_REGEX = /^[0-9a-f]{40}$/i;
const REPO_SLUG_REGEX = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export const EXTERNAL_DESIGN_LOCATOR_KINDS = ['git-commit-path', 'immutable-artifact-uri'] as const;
export type ExternalDesignLocatorKind = (typeof EXTERNAL_DESIGN_LOCATOR_KINDS)[number];

export interface GitCommitPathDesignLocatorTarget {
  readonly kind: 'git-commit-path';
  readonly provider: 'github';
  readonly repositorySlug: string;
  readonly commitSha: string;
  readonly path: string;
}

export interface ImmutableArtifactUriDesignLocatorTarget {
  readonly kind: 'immutable-artifact-uri';
  readonly provider: 'immutable-http';
  readonly uri: string;
}

export type ExternalDesignLocatorTarget =
  GitCommitPathDesignLocatorTarget | ImmutableArtifactUriDesignLocatorTarget;

export interface ExternalDesignAssetLocator {
  readonly id: ExternalDesignAssetLocatorId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly designArtifactId: DesignArtifactId;
  readonly designRevisionId: DesignArtifactRevisionId;
  readonly assetRelativePath: string;
  readonly expectedContentHash: string;
  readonly target: ExternalDesignLocatorTarget;
  readonly pinnedBy: ApprovalActor;
  readonly pinnedAt: Instant;
}

const FORBIDDEN_SHARE_HOSTS = [
  'drive.google.com',
  'docs.google.com',
  'dropbox.com',
  'www.dropbox.com',
  'figma.com',
  'www.figma.com',
  'notion.so',
  'www.notion.so',
  'onedrive.live.com',
  'sharepoint.com'
];

const MUTABLE_REF_PATH_PATTERNS: readonly RegExp[] = [
  /\/(?:blob|raw|tree)\/(?:main|master|head|latest|develop)\b/i,
  /\/refs\/heads\//i,
  /\?(?:.*&)?(?:token|access_token|secret|sig|signature|auth)=/i
];

export function validateImmutableArtifactUri(rawUri: string): string {
  const trimmed = rawUri.trim();
  if (trimmed.length === 0) {
    throw new ExternalDesignAssetLocatorValidationError('External artifact URI must not be empty');
  }
  if (trimmed.startsWith('file://') || trimmed.startsWith('/') || /^[a-zA-Z]:\\/.test(trimmed)) {
    throw new ExternalDesignAssetLocatorValidationError(
      `Local-only file path '${trimmed}' is forbidden as an external design asset locator`
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ExternalDesignAssetLocatorValidationError(
      `Invalid external artifact URI '${trimmed}'`
    );
  }
  if (parsed.protocol !== 'https:') {
    throw new ExternalDesignAssetLocatorValidationError(
      `External artifact URI '${trimmed}' must use HTTPS`
    );
  }
  if (parsed.username || parsed.password) {
    throw new ExternalDesignAssetLocatorValidationError(
      'External artifact URI must not contain embedded credentials'
    );
  }
  if (parsed.search.length > 0) {
    throw new ExternalDesignAssetLocatorValidationError(
      'External artifact URI must not contain query parameters or signed tokens'
    );
  }
  const hostLower = parsed.hostname.toLowerCase();
  if (
    FORBIDDEN_SHARE_HOSTS.some((h) => hostLower === h || hostLower.endsWith(`.${h}`)) ||
    hostLower === 'localhost' ||
    hostLower === '127.0.0.1' ||
    hostLower === '::1'
  ) {
    throw new ExternalDesignAssetLocatorValidationError(
      `Host '${parsed.hostname}' is forbidden as an immutable external design asset location`
    );
  }
  if (MUTABLE_REF_PATH_PATTERNS.some((p) => p.test(parsed.pathname + parsed.search))) {
    throw new ExternalDesignAssetLocatorValidationError(
      `External artifact URI '${trimmed}' appears to reference a mutable branch or token`
    );
  }
  return parsed.toString();
}

export function createExternalDesignAssetLocator(input: {
  readonly id: ExternalDesignAssetLocatorId | string;
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly candidateId: EpicCompilationCandidateId | string;
  readonly designArtifactId: DesignArtifactId | string;
  readonly designRevisionId: DesignArtifactRevisionId | string;
  readonly assetRelativePath: string;
  readonly expectedContentHash: string;
  readonly target: ExternalDesignLocatorTarget;
  readonly pinnedBy: ApprovalActor;
  readonly pinnedAt: Instant;
}): ExternalDesignAssetLocator {
  if (input.pinnedBy.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      `Actor '${input.pinnedBy.id}' of type '${input.pinnedBy.actorType}' cannot pin external design asset locators`
    );
  }
  if (!isValidInstant(input.pinnedAt)) {
    throw new ExternalDesignAssetLocatorValidationError(
      `Invalid pinnedAt instant '${input.pinnedAt}'`
    );
  }
  const safeAssetPath = validateSafePackagePath(input.assetRelativePath);
  if (isSensitiveAssetPath(safeAssetPath)) {
    throw new ExternalDesignAssetLocatorValidationError(
      `Sensitive asset path '${safeAssetPath}' cannot be pinned for external design handoff`
    );
  }
  if (!SHA256_64_REGEX.test(input.expectedContentHash)) {
    throw new ExternalDesignAssetLocatorValidationError(
      `Invalid expectedContentHash '${input.expectedContentHash}'`
    );
  }

  let normalizedTarget: ExternalDesignLocatorTarget;
  if (input.target.kind === 'git-commit-path') {
    const slug = input.target.repositorySlug.trim();
    if (!REPO_SLUG_REGEX.test(slug)) {
      throw new ExternalDesignAssetLocatorValidationError(
        `Invalid repositorySlug '${input.target.repositorySlug}'`
      );
    }
    const sha = input.target.commitSha.trim().toLowerCase();
    if (!GIT_COMMIT_SHA_REGEX.test(sha)) {
      throw new ExternalDesignAssetLocatorValidationError(
        `External design locator commitSha '${input.target.commitSha}' must be a pinned 40-char hex SHA (mutable branch/tag refs are forbidden)`
      );
    }
    const safeRepoPath = validateSafePackagePath(input.target.path);
    if (isSensitiveAssetPath(safeRepoPath)) {
      throw new ExternalDesignAssetLocatorValidationError(
        `Sensitive repository path '${safeRepoPath}' is forbidden`
      );
    }
    normalizedTarget = Object.freeze({
      kind: 'git-commit-path',
      provider: 'github',
      repositorySlug: slug,
      commitSha: sha,
      path: safeRepoPath
    });
  } else {
    const safeUri = validateImmutableArtifactUri(input.target.uri);
    normalizedTarget = Object.freeze({
      kind: 'immutable-artifact-uri',
      provider: 'immutable-http',
      uri: safeUri
    });
  }

  return Object.freeze({
    id: createExternalDesignAssetLocatorId(input.id),
    productId: createProductId(input.productId),
    initiativeId: createInitiativeId(input.initiativeId),
    candidateId: createEpicCompilationCandidateId(input.candidateId),
    designArtifactId: createDesignArtifactId(input.designArtifactId),
    designRevisionId: createDesignArtifactRevisionId(input.designRevisionId),
    assetRelativePath: safeAssetPath,
    expectedContentHash: input.expectedContentHash,
    target: normalizedTarget,
    pinnedBy: Object.freeze({ ...input.pinnedBy }),
    pinnedAt: input.pinnedAt
  });
}

export function formatExternalDesignLocatorRef(target: ExternalDesignLocatorTarget): string {
  if (target.kind === 'git-commit-path') {
    return `github://${target.repositorySlug}@${target.commitSha}/${target.path}`;
  }
  return target.uri;
}

export interface ApprovedSourceDisclosureExcerpt {
  readonly id: ApprovedSourceExcerptId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly sourceId: SourceId;
  readonly sourceRevisionId: SourceRevisionId;
  readonly locator: string;
  readonly excerptText: string;
  readonly excerptHash: string;
  readonly rationale: string;
  readonly approvedBy: ApprovalActor;
  readonly approvedAt: Instant;
}

export function createApprovedSourceDisclosureExcerpt(input: {
  readonly id: ApprovedSourceExcerptId | string;
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly candidateId: EpicCompilationCandidateId | string;
  readonly sourceId: SourceId | string;
  readonly sourceRevisionId: SourceRevisionId | string;
  readonly locator: string;
  readonly excerptText: string;
  readonly rationale: string;
  readonly approvedBy: ApprovalActor;
  readonly approvedAt: Instant;
}): ApprovedSourceDisclosureExcerpt {
  if (input.approvedBy.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      `Actor '${input.approvedBy.id}' of type '${input.approvedBy.actorType}' cannot approve source disclosure excerpts`
    );
  }
  if (!isValidInstant(input.approvedAt)) {
    throw new HandoffPackageSensitiveDataError(
      'approvedAt',
      `Invalid approvedAt instant '${input.approvedAt}'`
    );
  }
  const trimmedLocator = input.locator.trim();
  const trimmedExcerpt = input.excerptText.trim();
  const trimmedRationale = input.rationale.trim();
  if (trimmedLocator.length === 0) {
    throw new HandoffPackageSensitiveDataError('locator', 'Excerpt locator must not be empty');
  }
  if (trimmedExcerpt.length === 0) {
    throw new HandoffPackageSensitiveDataError('excerptText', 'Excerpt text must not be empty');
  }
  if (trimmedRationale.length === 0) {
    throw new HandoffPackageSensitiveDataError('rationale', 'Approval rationale must not be empty');
  }

  const secretFindings = scanTextForSecrets(trimmedExcerpt, `source-excerpt:${trimmedLocator}`);
  if (secretFindings.length > 0) {
    throw new HandoffPackageSensitiveDataError(
      `source-excerpt:${trimmedLocator}`,
      secretFindings.map((f) => `${f.patternKey}: ${f.message}`).join('; ')
    );
  }

  return Object.freeze({
    id: createApprovedSourceExcerptId(input.id),
    productId: createProductId(input.productId),
    initiativeId: createInitiativeId(input.initiativeId),
    candidateId: createEpicCompilationCandidateId(input.candidateId),
    sourceId: createSourceId(input.sourceId),
    sourceRevisionId: createSourceRevisionId(input.sourceRevisionId),
    locator: trimmedLocator,
    excerptText: trimmedExcerpt,
    excerptHash: sha256Hex(trimmedExcerpt),
    rationale: trimmedRationale,
    approvedBy: Object.freeze({ ...input.approvedBy }),
    approvedAt: input.approvedAt
  });
}
