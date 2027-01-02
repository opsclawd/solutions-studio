import { z } from 'zod';
import {
  CAPABILITY_CLASSIFICATIONS,
  CONTRADICTION_SEVERITIES,
  DESIGN_EVIDENCE_STATUSES,
  SNAPSHOT_ANALYSIS_MODES,
  SNAPSHOT_COMPLETENESS_VALUES,
  SNAPSHOT_FILE_CATEGORIES,
  SNAPSHOT_OMISSION_REASONS,
  SNAPSHOT_OMISSION_SCOPES,
  SNAPSHOT_STALENESS_REASONS,
  isReservedLegacyProductId,
  isValidInstant
} from '@solutions-studio/domain';
import {
  BranchNameSchema,
  CommitShaSchema,
  RegisteredRepositoryDtoSchema,
  RepositoryProviderSchema,
  RepositorySlugSchema
} from './schemas.js';

const NonEmptyIdentifierSchema = z.string().trim().min(1);
const Sha256Schema = z.string().regex(/^[a-f0-9]{64}$/);
const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});

export const SnapshotFileCategorySchema = z.enum(SNAPSHOT_FILE_CATEGORIES);
export const SnapshotOmissionScopeSchema = z.enum(SNAPSHOT_OMISSION_SCOPES);
export const SnapshotOmissionReasonSchema = z.enum(SNAPSHOT_OMISSION_REASONS);
export const SnapshotCompletenessSchema = z.enum(SNAPSHOT_COMPLETENESS_VALUES);
export const SnapshotAnalysisModeSchema = z.enum(SNAPSHOT_ANALYSIS_MODES);
export const CapabilityClassificationSchema = z.enum(CAPABILITY_CLASSIFICATIONS);
export const ContradictionSeveritySchema = z.enum(CONTRADICTION_SEVERITIES);
export const DesignEvidenceStatusSchema = z.enum(DESIGN_EVIDENCE_STATUSES);
export const SnapshotStalenessReasonSchema = z.enum(SNAPSHOT_STALENESS_REASONS);

export const SnapshotCollectedFileDtoSchema = z.object({
  path: z.string().min(1),
  blobSha: CommitShaSchema,
  contentHash: Sha256Schema,
  byteCount: z.number().int().nonnegative(),
  lineCount: z.number().int().nonnegative(),
  category: SnapshotFileCategorySchema,
  untrusted: z.literal(true)
});

export const SnapshotOmissionDtoSchema = z.object({
  path: z.string().min(1).optional(),
  scope: SnapshotOmissionScopeSchema,
  reason: SnapshotOmissionReasonSchema,
  detail: z.string().min(1).optional()
});

export const SnapshotCollectionBoundsDtoSchema = z.object({
  maxTreeEntries: z.number().int().positive(),
  maxFiles: z.number().int().positive(),
  maxFileBytes: z.number().int().positive(),
  maxTotalBytes: z.number().int().positive(),
  maxTrackerItems: z.number().int().positive()
});

export const SnapshotTrackerItemDtoSchema = z.object({
  number: z.number().int().positive(),
  title: z.string().min(1),
  state: z.string().min(1),
  labels: z.array(z.string()),
  htmlUrl: z.string().min(1),
  updatedAt: InstantDtoSchema,
  draft: z.boolean().optional(),
  headRef: z.string().min(1).optional(),
  baseRef: z.string().min(1).optional(),
  untrusted: z.literal(true)
});

export const SnapshotTrackerSummaryDtoSchema = z.object({
  available: z.boolean(),
  itemCount: z.number().int().nonnegative(),
  truncated: z.boolean(),
  snapshotHash: Sha256Schema.optional(),
  capturedAt: InstantDtoSchema,
  unavailableReason: z.string().min(1).optional(),
  items: z.array(SnapshotTrackerItemDtoSchema)
});

export const SnapshotMutableTrackerMetadataDtoSchema = z.object({
  capturedAt: InstantDtoSchema,
  issues: SnapshotTrackerSummaryDtoSchema,
  pullRequests: SnapshotTrackerSummaryDtoSchema
});

export const SnapshotModelTokenUsageDtoSchema = z.object({
  input: z.number().int().nonnegative().optional(),
  output: z.number().int().nonnegative().optional(),
  thinking: z.number().int().nonnegative().optional(),
  total: z.number().int().nonnegative().optional()
});

export const SnapshotModelMetadataDtoSchema = z.object({
  analysisMode: SnapshotAnalysisModeSchema,
  provider: z.string().min(1).optional(),
  model: z.string().min(1).optional(),
  durationMs: z.number().nonnegative().optional(),
  tokens: SnapshotModelTokenUsageDtoSchema.optional(),
  fallbackReason: z.string().min(1).optional()
});

export const ObservedCiWorkflowSummaryDtoSchema = z.object({
  path: z.string().min(1),
  provisionsPostgres: z.boolean(),
  provisionsPlaywright: z.boolean(),
  workflowName: z.string().min(1).optional(),
  jobNames: z.array(z.string().min(1)).optional(),
  suggestedCheckNames: z.array(z.string().min(1)).optional()
});

export const RepositoryWorkspaceProfileDtoSchema = z.object({
  topLevelPackages: z.array(z.string().min(1)),
  topLevelApps: z.array(z.string().min(1)),
  workspaceGlobs: z.array(z.string().min(1)),
  rootScripts: z.record(z.string(), z.string()),
  boundaryCheckedRoots: z.array(z.string().min(1)),
  ciWorkflows: z.array(ObservedCiWorkflowSummaryDtoSchema),
  detectedPlaceholderDomainPaths: z.array(z.string().min(1))
});

export const RepositorySnapshotManifestDtoSchema = z.object({
  commitSha: CommitShaSchema,
  selectionPolicyVersion: z.string().min(1),
  treeEntryCount: z.number().int().nonnegative(),
  treeTruncated: z.boolean(),
  omittedSecretPathCount: z.number().int().nonnegative(),
  collectedFiles: z.array(SnapshotCollectedFileDtoSchema),
  omissions: z.array(SnapshotOmissionDtoSchema),
  totalBytesRead: z.number().int().nonnegative(),
  bounds: SnapshotCollectionBoundsDtoSchema,
  completeness: SnapshotCompletenessSchema,
  mutableMetadata: SnapshotMutableTrackerMetadataDtoSchema,
  modelMetadata: SnapshotModelMetadataDtoSchema,
  workspaceProfile: RepositoryWorkspaceProfileDtoSchema.optional()
});

export const FileCapabilityCitationDtoSchema = z.object({
  kind: z.literal('file'),
  path: z.string().min(1),
  contentHash: Sha256Schema,
  locator: z.string().min(1),
  startLine: z.number().int().positive().optional(),
  endLine: z.number().int().positive().optional(),
  fileCategory: SnapshotFileCategorySchema
});

export const TrackerCapabilityCitationDtoSchema = z.object({
  kind: z.enum(['issue', 'pull_request']),
  number: z.number().int().positive(),
  title: z.string().min(1),
  htmlUrl: z.string().min(1),
  trackerSnapshotHash: Sha256Schema
});

export const CapabilityCitationDtoSchema = z.discriminatedUnion('kind', [
  FileCapabilityCitationDtoSchema,
  TrackerCapabilityCitationDtoSchema
]);

export const CapabilityMapEntryDtoSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  summary: z.string().min(1),
  classification: CapabilityClassificationSchema,
  authorityNotice: z.literal('untrusted_repository_evidence'),
  citations: z.array(CapabilityCitationDtoSchema).min(1),
  conflictsWith: z.array(z.string().min(1)).optional(),
  uncertaintyReason: z.string().min(1).optional()
});

export const CapabilityContradictionDtoSchema = z.object({
  summary: z.string().min(1),
  claimedCitation: CapabilityCitationDtoSchema,
  observedCitation: CapabilityCitationDtoSchema.optional(),
  severity: ContradictionSeveritySchema
});

export const RepositoryCapabilityMapDtoSchema = z.object({
  entries: z.array(CapabilityMapEntryDtoSchema),
  contradictions: z.array(CapabilityContradictionDtoSchema),
  evidenceGaps: z.array(z.string())
});

export const DesignEvidenceCitationDtoSchema = z.object({
  path: z.string().min(1),
  contentHash: Sha256Schema,
  locator: z.string().min(1),
  startLine: z.number().int().positive().optional(),
  endLine: z.number().int().positive().optional(),
  fileCategory: SnapshotFileCategorySchema
});

export const ObservedComponentLibraryDtoSchema = z.object({
  name: z.string().min(1),
  version: z.string().min(1).optional(),
  sourceCitation: DesignEvidenceCitationDtoSchema,
  componentCitations: z.array(DesignEvidenceCitationDtoSchema)
});

export const RepositoryDesignEvidenceDtoSchema = z.object({
  status: DesignEvidenceStatusSchema,
  authorityDistinction: z.literal('observed_repository_convention'),
  designDocs: z.array(DesignEvidenceCitationDtoSchema),
  tokensAndThemes: z.array(DesignEvidenceCitationDtoSchema),
  componentLibraries: z.array(ObservedComponentLibraryDtoSchema),
  uiRoutes: z.array(DesignEvidenceCitationDtoSchema),
  visualAndInteractionTests: z.array(DesignEvidenceCitationDtoSchema),
  contradictions: z.array(z.string()),
  missingSignals: z.array(z.string())
});

export const RepositoryContextSnapshotDtoSchema = z.object({
  id: NonEmptyIdentifierSchema,
  productId: NonEmptyIdentifierSchema.refine((id) => !isReservedLegacyProductId(id), {
    message: 'Repository snapshot cannot belong to reserved legacy product'
  }),
  repositoryId: NonEmptyIdentifierSchema,
  provider: RepositoryProviderSchema,
  repositorySlug: RepositorySlugSchema,
  branch: BranchNameSchema,
  commitSha: CommitShaSchema,
  sequenceNumber: z.number().int().positive(),
  previousSnapshotId: NonEmptyIdentifierSchema.optional(),
  capturedAt: InstantDtoSchema,
  capturedBy: NonEmptyIdentifierSchema,
  manifestDigest: Sha256Schema,
  manifest: RepositorySnapshotManifestDtoSchema,
  capabilityMap: RepositoryCapabilityMapDtoSchema,
  designEvidence: RepositoryDesignEvidenceDtoSchema
});

export const RepositorySnapshotStalenessDtoSchema = z.object({
  isStale: z.boolean(),
  reasons: z.array(SnapshotStalenessReasonSchema)
});

export const RepositorySnapshotSummaryDtoSchema = z.object({
  id: NonEmptyIdentifierSchema,
  productId: NonEmptyIdentifierSchema,
  repositoryId: NonEmptyIdentifierSchema,
  repositorySlug: RepositorySlugSchema,
  branch: BranchNameSchema,
  commitSha: CommitShaSchema,
  sequenceNumber: z.number().int().positive(),
  previousSnapshotId: NonEmptyIdentifierSchema.optional(),
  capturedAt: InstantDtoSchema,
  capturedBy: NonEmptyIdentifierSchema,
  manifestDigest: Sha256Schema,
  completeness: SnapshotCompletenessSchema,
  collectedFileCount: z.number().int().nonnegative(),
  omissionCount: z.number().int().nonnegative(),
  capabilityCount: z.number().int().nonnegative(),
  contradictionCount: z.number().int().nonnegative(),
  designEvidenceStatus: DesignEvidenceStatusSchema,
  analysisMode: SnapshotAnalysisModeSchema,
  staleness: RepositorySnapshotStalenessDtoSchema
});

export const RefreshRepositorySnapshotRequestDtoSchema = z.object({
  branch: BranchNameSchema.optional(),
  disableGeneration: z.boolean().optional(),
  bounds: SnapshotCollectionBoundsDtoSchema.partial().optional()
});

export const RefreshRepositorySnapshotResponseDtoSchema = z.object({
  snapshot: RepositoryContextSnapshotDtoSchema,
  repository: RegisteredRepositoryDtoSchema,
  staleness: RepositorySnapshotStalenessDtoSchema
});

export const ListRepositorySnapshotsResponseDtoSchema = z.object({
  repository: RegisteredRepositoryDtoSchema,
  snapshots: z.array(RepositorySnapshotSummaryDtoSchema)
});

export const GetRepositorySnapshotResponseDtoSchema = z.object({
  snapshot: RepositoryContextSnapshotDtoSchema,
  repository: RegisteredRepositoryDtoSchema,
  staleness: RepositorySnapshotStalenessDtoSchema
});

export const CheckRepositorySnapshotStalenessResponseDtoSchema = z.object({
  snapshotId: NonEmptyIdentifierSchema,
  staleness: RepositorySnapshotStalenessDtoSchema,
  repository: RegisteredRepositoryDtoSchema
});
