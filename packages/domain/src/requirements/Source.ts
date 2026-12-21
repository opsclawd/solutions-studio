import type { ActorId, Instant, SourceId, SourceRevisionId } from './ids.js';
import { now } from './ids.js';
import {
  ArchivedSourceMutationError,
  DomainError,
  EmptySourceContentError,
  InvalidSourceLocatorError,
  UnsafeSourceFilenameError,
  UnsupportedSourceFormatError
} from './errors.js';
import type { PlanningScope } from '../product/Scope.js';
import { validatePlanningScope } from '../product/Scope.js';

export const SOURCE_TYPES = [
  'interview',
  'sop',
  'policy',
  'schema',
  'spreadsheet',
  'knowledge-document',
  'design-system',
  'design-package'
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const TEXT_KNOWLEDGE_SOURCE_TYPES = ['knowledge-document', 'policy'] as const;
export type TextKnowledgeSourceType = (typeof TEXT_KNOWLEDGE_SOURCE_TYPES)[number];

export const SOURCE_CATEGORIES = [
  'business-strategy',
  'feature-intent',
  'customer-feedback',
  'policy',
  'architecture',
  'design',
  'other'
] as const;
export type SourceCategory = (typeof SOURCE_CATEGORIES)[number];

export const SOURCE_INTAKE_METHODS = ['paste', 'upload'] as const;
export type SourceIntakeMethod = (typeof SOURCE_INTAKE_METHODS)[number];

export const SOURCE_LIFECYCLE_STATES = ['ACTIVE', 'ARCHIVED'] as const;
export type SourceLifecycleState = (typeof SOURCE_LIFECYCLE_STATES)[number];

export const SOURCE_REVISION_STATUSES = ['ACTIVE', 'SUPERSEDED', 'ARCHIVED'] as const;
export type SourceRevisionStatus = (typeof SOURCE_REVISION_STATUSES)[number];

export const ALLOWED_KNOWLEDGE_MIME_TYPES = ['text/markdown', 'text/plain'] as const;
export type KnowledgeSourceMimeType = (typeof ALLOWED_KNOWLEDGE_MIME_TYPES)[number];

export const ALLOWED_KNOWLEDGE_EXTENSIONS = ['.md', '.txt'] as const;
export type KnowledgeSourceExtension = (typeof ALLOWED_KNOWLEDGE_EXTENSIONS)[number];

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_ALL_RE = /[\u0000-\u001F\u007F]/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_DISALLOWED_IN_TEXT_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const MAX_SOURCE_TITLE_LENGTH = 200;
const MAX_SOURCE_DESCRIPTION_LENGTH = 2000;
const MAX_SOURCE_FILENAME_LENGTH = 255;

export interface Source {
  readonly id: SourceId;
  readonly sourceType: SourceType;
  readonly scope?: PlanningScope;
  readonly title?: string;
  readonly category?: SourceCategory;
  readonly description?: string;
  readonly lifecycleState?: SourceLifecycleState;
  readonly activeRevisionId?: SourceRevisionId;
  readonly archivedAt?: Instant;
  readonly archivedBy?: ActorId;
  readonly archiveRationale?: string;
  readonly createdAt?: Instant;
  readonly createdBy?: ActorId;
  readonly updatedAt?: Instant;
  readonly updatedBy?: ActorId;
}

export function deriveDefaultSourceTypeForCategory(
  category: SourceCategory
): TextKnowledgeSourceType {
  if (!SOURCE_CATEGORIES.includes(category)) {
    throw new DomainError(`Invalid SourceCategory: '${String(category)}'`);
  }
  return category === 'policy' ? 'policy' : 'knowledge-document';
}

export function validateSafeSourceTitle(title: string): string {
  if (typeof title !== 'string') {
    throw new DomainError('Source title must be a string');
  }
  const trimmed = title.trim();
  if (trimmed.length === 0) {
    throw new DomainError('Source title must be non-empty');
  }
  if (trimmed.length > MAX_SOURCE_TITLE_LENGTH) {
    throw new DomainError(
      `Source title exceeds maximum length of ${MAX_SOURCE_TITLE_LENGTH} characters`
    );
  }
  if (CONTROL_CHARS_ALL_RE.test(trimmed)) {
    throw new DomainError('Source title must not contain control characters');
  }
  return trimmed;
}

export function validateSafeSourceDescription(description?: string): string | undefined {
  if (description === undefined) {
    return undefined;
  }
  if (typeof description !== 'string') {
    throw new DomainError('Source description must be a string');
  }
  const trimmed = description.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  if (trimmed.length > MAX_SOURCE_DESCRIPTION_LENGTH) {
    throw new DomainError(
      `Source description exceeds maximum length of ${MAX_SOURCE_DESCRIPTION_LENGTH} characters`
    );
  }
  if (CONTROL_CHARS_DISALLOWED_IN_TEXT_RE.test(trimmed)) {
    throw new DomainError('Source description must not contain disallowed control characters');
  }
  return trimmed;
}

export function validateSafeSourceFilename(filename: string): string {
  if (typeof filename !== 'string') {
    throw new UnsafeSourceFilenameError(String(filename), 'filename must be a string');
  }
  const trimmed = filename.trim();
  if (trimmed.length === 0) {
    throw new UnsafeSourceFilenameError(filename, 'filename must be non-empty');
  }
  if (trimmed.length > MAX_SOURCE_FILENAME_LENGTH) {
    throw new UnsafeSourceFilenameError(
      trimmed,
      `filename exceeds maximum length of ${MAX_SOURCE_FILENAME_LENGTH} characters`
    );
  }
  if (CONTROL_CHARS_ALL_RE.test(trimmed)) {
    throw new UnsafeSourceFilenameError(
      trimmed,
      'filename contains control characters or null bytes'
    );
  }
  if (trimmed.includes('/') || trimmed.includes('\\')) {
    throw new UnsafeSourceFilenameError(
      trimmed,
      'filename must be a basename without path separators'
    );
  }
  if (trimmed.includes('..')) {
    throw new UnsafeSourceFilenameError(
      trimmed,
      'filename must not contain path traversal segments'
    );
  }
  if (/^[a-zA-Z]:/.test(trimmed)) {
    throw new UnsafeSourceFilenameError(trimmed, 'filename must not contain a drive prefix');
  }

  const lower = trimmed.toLowerCase();
  const matchedExt = ALLOWED_KNOWLEDGE_EXTENSIONS.find((ext) => lower.endsWith(ext));
  if (!matchedExt || trimmed.length <= matchedExt.length) {
    throw new UnsupportedSourceFormatError(
      `Unsupported source filename extension for '${trimmed}'; only .md and .txt files are allowed`
    );
  }
  return trimmed;
}

export function normalizeKnowledgeMimeType(
  mimeType?: string,
  originalFilename?: string
): KnowledgeSourceMimeType {
  if (mimeType !== undefined) {
    if (typeof mimeType !== 'string' || mimeType.trim().length === 0) {
      throw new UnsupportedSourceFormatError('Source MIME type must be a non-empty string');
    }
    const baseType = mimeType.split(';', 1)[0]!.trim().toLowerCase();
    if ((ALLOWED_KNOWLEDGE_MIME_TYPES as readonly string[]).includes(baseType)) {
      return baseType as KnowledgeSourceMimeType;
    }
    throw new UnsupportedSourceFormatError(
      `Unsupported source MIME type '${baseType}'; only text/markdown and text/plain are allowed`
    );
  }

  if (originalFilename !== undefined) {
    const safeFilename = validateSafeSourceFilename(originalFilename);
    return safeFilename.toLowerCase().endsWith('.txt') ? 'text/plain' : 'text/markdown';
  }

  return 'text/markdown';
}

export function validateKnowledgeTextContent(content: string): void {
  if (typeof content !== 'string' || content.trim().length === 0) {
    throw new EmptySourceContentError();
  }
  if (CONTROL_CHARS_DISALLOWED_IN_TEXT_RE.test(content)) {
    throw new UnsupportedSourceFormatError(
      'Source content contains null bytes or disallowed binary control characters'
    );
  }
}

export function validateSourceArchiveRationale(rationale: string): string {
  if (typeof rationale !== 'string') {
    throw new DomainError('Source archive rationale must be a string');
  }
  const trimmed = rationale.trim();
  if (trimmed.length === 0) {
    throw new DomainError('Source archive rationale must be non-empty');
  }
  if (trimmed.length > MAX_SOURCE_DESCRIPTION_LENGTH) {
    throw new DomainError(
      `Source archive rationale exceeds maximum length of ${MAX_SOURCE_DESCRIPTION_LENGTH} characters`
    );
  }
  if (CONTROL_CHARS_DISALLOWED_IN_TEXT_RE.test(trimmed)) {
    throw new DomainError(
      'Source archive rationale must not contain disallowed control characters'
    );
  }
  return trimmed;
}

export function validateSourceLocatorSyntax(locator: string): string {
  if (typeof locator !== 'string') {
    throw new InvalidSourceLocatorError(String(locator), undefined, 'locator must be a string');
  }
  if (locator.trim().length === 0) {
    throw new InvalidSourceLocatorError(locator, undefined, 'locator must be non-empty');
  }
  if (locator !== locator.trim()) {
    throw new InvalidSourceLocatorError(
      locator,
      undefined,
      'locator must not have leading or trailing whitespace'
    );
  }
  if (CONTROL_CHARS_ALL_RE.test(locator)) {
    throw new InvalidSourceLocatorError(
      locator,
      undefined,
      'locator must not contain control characters or null bytes'
    );
  }
  return locator;
}

export function assertSourceActive(
  source: Pick<Source, 'id' | 'lifecycleState'>,
  operation = 'modify'
): void {
  if (source.lifecycleState === 'ARCHIVED') {
    throw new ArchivedSourceMutationError(source.id, operation);
  }
}

export function classifySourceRevisionStatus(
  source: Pick<Source, 'lifecycleState' | 'activeRevisionId'>,
  revisionId: SourceRevisionId,
  fallbackLatestRevisionId?: SourceRevisionId
): SourceRevisionStatus {
  if (source.lifecycleState === 'ARCHIVED') {
    return 'ARCHIVED';
  }
  const effectiveActiveRevisionId = source.activeRevisionId ?? fallbackLatestRevisionId;
  if (effectiveActiveRevisionId !== undefined && revisionId === effectiveActiveRevisionId) {
    return 'ACTIVE';
  }
  return 'SUPERSEDED';
}

export function createSource(params: {
  id: SourceId;
  sourceType: SourceType;
  scope?: PlanningScope;
  title?: string;
  category?: SourceCategory;
  description?: string;
  lifecycleState?: SourceLifecycleState;
  activeRevisionId?: SourceRevisionId;
  archivedAt?: Instant;
  archivedBy?: ActorId;
  archiveRationale?: string;
  createdAt?: Instant;
  createdBy?: ActorId;
  updatedAt?: Instant;
  updatedBy?: ActorId;
}): Source {
  if (!SOURCE_TYPES.includes(params.sourceType)) {
    throw new DomainError(`Invalid SourceType: '${String(params.sourceType)}'`);
  }
  const scope = params.scope !== undefined ? validatePlanningScope(params.scope) : undefined;
  const title = params.title !== undefined ? validateSafeSourceTitle(params.title) : undefined;
  if (params.category !== undefined && !SOURCE_CATEGORIES.includes(params.category)) {
    throw new DomainError(`Invalid SourceCategory: '${String(params.category)}'`);
  }
  const description = validateSafeSourceDescription(params.description);
  const lifecycleState = params.lifecycleState ?? 'ACTIVE';
  if (!SOURCE_LIFECYCLE_STATES.includes(lifecycleState)) {
    throw new DomainError(`Invalid SourceLifecycleState: '${String(lifecycleState)}'`);
  }
  const archiveRationale =
    params.archiveRationale !== undefined
      ? validateSourceArchiveRationale(params.archiveRationale)
      : undefined;

  return Object.freeze({
    id: params.id,
    sourceType: params.sourceType,
    ...(scope !== undefined ? { scope } : {}),
    ...(title !== undefined ? { title } : {}),
    ...(params.category !== undefined ? { category: params.category } : {}),
    ...(description !== undefined ? { description } : {}),
    lifecycleState,
    ...(params.activeRevisionId !== undefined ? { activeRevisionId: params.activeRevisionId } : {}),
    ...(params.archivedAt !== undefined ? { archivedAt: params.archivedAt } : {}),
    ...(params.archivedBy !== undefined ? { archivedBy: params.archivedBy } : {}),
    ...(archiveRationale !== undefined ? { archiveRationale } : {}),
    ...(params.createdAt !== undefined ? { createdAt: params.createdAt } : {}),
    ...(params.createdBy !== undefined ? { createdBy: params.createdBy } : {}),
    ...(params.updatedAt !== undefined ? { updatedAt: params.updatedAt } : {}),
    ...(params.updatedBy !== undefined ? { updatedBy: params.updatedBy } : {})
  });
}

export function updateSourceMetadata(
  source: Source,
  patch: {
    title?: string;
    category?: SourceCategory;
    description?: string;
    updatedAt?: Instant;
    updatedBy?: ActorId;
  }
): Source {
  assertSourceActive(source, 'update metadata');

  const nextTitle = patch.title !== undefined ? validateSafeSourceTitle(patch.title) : source.title;
  if (patch.category !== undefined && !SOURCE_CATEGORIES.includes(patch.category)) {
    throw new DomainError(`Invalid SourceCategory: '${String(patch.category)}'`);
  }
  const nextCategory = patch.category ?? source.category;
  const nextDescription =
    'description' in patch ? validateSafeSourceDescription(patch.description) : source.description;
  const updatedAt = patch.updatedAt ?? now();

  return Object.freeze({
    id: source.id,
    sourceType: source.sourceType,
    ...(source.scope !== undefined ? { scope: source.scope } : {}),
    ...(nextTitle !== undefined ? { title: nextTitle } : {}),
    ...(nextCategory !== undefined ? { category: nextCategory } : {}),
    ...(nextDescription !== undefined ? { description: nextDescription } : {}),
    lifecycleState: source.lifecycleState ?? 'ACTIVE',
    ...(source.activeRevisionId !== undefined ? { activeRevisionId: source.activeRevisionId } : {}),
    ...(source.createdAt !== undefined ? { createdAt: source.createdAt } : {}),
    ...(source.createdBy !== undefined ? { createdBy: source.createdBy } : {}),
    updatedAt,
    ...(patch.updatedBy !== undefined
      ? { updatedBy: patch.updatedBy }
      : source.updatedBy !== undefined
        ? { updatedBy: source.updatedBy }
        : {})
  });
}

export function archiveSourceEntity(
  source: Source,
  params: {
    archivedBy: ActorId;
    archivedAt?: Instant;
    rationale: string;
  }
): Source {
  assertSourceActive(source, 'archive');
  const archiveRationale = validateSourceArchiveRationale(params.rationale);
  const archivedAt = params.archivedAt ?? now();

  return Object.freeze({
    ...source,
    lifecycleState: 'ARCHIVED' as const,
    archivedAt,
    archivedBy: params.archivedBy,
    archiveRationale,
    updatedAt: archivedAt,
    updatedBy: params.archivedBy
  });
}
