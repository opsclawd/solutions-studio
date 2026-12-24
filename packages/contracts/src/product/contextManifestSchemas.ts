import { z } from 'zod';
import {
  CONTEXT_EXCLUSION_REASONS,
  CONTEXT_OPERATION_TYPES,
  CONTEXT_RELEVANCE_MODES,
  DEFAULT_CONTEXT_ASSEMBLY_BOUNDS,
  HARD_MAX_CONTEXT_ASSEMBLY_BOUNDS,
  isValidInstant
} from '@solutions-studio/domain';
import {
  DesignArtifactKindSchema,
  DesignEvidenceMimeTypeSchema,
  PlanningScopeDtoSchema,
  RepositoryProviderSchema
} from './schemas.js';
import { SourceCategorySchema } from './sourceSchemas.js';
import {
  SnapshotCompletenessSchema,
  SnapshotStalenessReasonSchema
} from './repositorySnapshotSchemas.js';
import {
  ArchitectureObservedEvidenceRefDtoSchema,
  ArchitecturePolicyProfileKindSchema
} from '../architecture-policy/schemas.js';
import {
  DesignAlignmentConflictDtoSchema,
  DesignApplicabilitySchema,
  DesignAssetRoleSchema,
  DesignAuthorityClassificationSchema,
  DesignEvidenceLocatorEntryDtoSchema,
  DesignImageDimensionsDtoSchema,
  DesignOverrideDeclarationDtoSchema,
  DesignRegionMetadataDtoSchema,
  DesignSourceToolAttributionDtoSchema,
  DesignStaleReasonSchema,
  DesignVisualInspectionDisclosureDtoSchema,
  DesignVisualIntentApprovalDtoSchema,
  PinnedProductDesignSystemRefDtoSchema,
  VisualIntentStatusSchema
} from './designArtifactSchemas.js';
import { SourceTypeSchema } from '../requirements/schemas.js';

const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});

const Sha256DtoSchema = z.string().regex(/^[a-f0-9]{64}$/);
const NonEmptyIdSchema = z.string().trim().min(1).max(200);

export const ContextOperationTypeSchema = z.enum(CONTEXT_OPERATION_TYPES);
export const ContextRelevanceModeSchema = z.enum(CONTEXT_RELEVANCE_MODES);
export const ContextExclusionReasonSchema = z.enum(CONTEXT_EXCLUSION_REASONS);

const ContextAssemblyBoundsBaseDtoSchema = z.object({
  maxTotalBytes: z
    .number()
    .int()
    .positive()
    .max(HARD_MAX_CONTEXT_ASSEMBLY_BOUNDS.maxTotalBytes)
    .default(DEFAULT_CONTEXT_ASSEMBLY_BOUNDS.maxTotalBytes),
  maxItemBytes: z
    .number()
    .int()
    .positive()
    .max(HARD_MAX_CONTEXT_ASSEMBLY_BOUNDS.maxItemBytes)
    .default(DEFAULT_CONTEXT_ASSEMBLY_BOUNDS.maxItemBytes),
  maxSourceRevisions: z
    .number()
    .int()
    .positive()
    .max(HARD_MAX_CONTEXT_ASSEMBLY_BOUNDS.maxSourceRevisions)
    .default(DEFAULT_CONTEXT_ASSEMBLY_BOUNDS.maxSourceRevisions),
  maxRepoFiles: z
    .number()
    .int()
    .positive()
    .max(HARD_MAX_CONTEXT_ASSEMBLY_BOUNDS.maxRepoFiles)
    .default(DEFAULT_CONTEXT_ASSEMBLY_BOUNDS.maxRepoFiles),
  maxDesignTextBytes: z
    .number()
    .int()
    .positive()
    .max(HARD_MAX_CONTEXT_ASSEMBLY_BOUNDS.maxDesignTextBytes)
    .default(DEFAULT_CONTEXT_ASSEMBLY_BOUNDS.maxDesignTextBytes)
});

export const ContextAssemblyBoundsDtoSchema = ContextAssemblyBoundsBaseDtoSchema.superRefine(
  (val, ctx) => {
    if (val.maxItemBytes > val.maxTotalBytes) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['maxItemBytes'],
        message: 'maxItemBytes cannot exceed maxTotalBytes'
      });
    }
    if (val.maxDesignTextBytes > val.maxTotalBytes) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['maxDesignTextBytes'],
        message: 'maxDesignTextBytes cannot exceed maxTotalBytes'
      });
    }
  }
);

export const AssembleContextRequestDtoSchema = z.object({
  initiativeId: NonEmptyIdSchema.optional(),
  operationType: ContextOperationTypeSchema.default('requirements-compile'),
  focusQuery: z.string().trim().max(500).optional(),
  relevanceMode: ContextRelevanceModeSchema.default('deterministic'),
  requiredSourceIds: z.array(NonEmptyIdSchema).max(100).optional(),
  excludedSourceIds: z.array(NonEmptyIdSchema).max(100).optional(),
  selectedSourceRevisionIds: z.record(NonEmptyIdSchema, NonEmptyIdSchema).optional(),
  repositoryId: NonEmptyIdSchema.optional(),
  repositorySnapshotId: NonEmptyIdSchema.optional(),
  requireRepositorySnapshot: z.boolean().default(false),
  productDesignSystemRevisionId: NonEmptyIdSchema.optional(),
  initiativeDesignPackageRevisionId: NonEmptyIdSchema.optional(),
  requireDesignArtifacts: z.boolean().default(false),
  bounds: ContextAssemblyBoundsBaseDtoSchema.partial().optional()
});

export const ContextModelRuntimeMetadataDtoSchema = z
  .object({
    requestedMode: ContextRelevanceModeSchema,
    effectiveMode: ContextRelevanceModeSchema,
    advisoryApplied: z.boolean(),
    advisoryFallbackReason: z.string().min(1).optional(),
    provider: z.string().min(1).optional(),
    model: z.string().min(1).optional(),
    runtime: z.string().min(1).optional(),
    recordedAt: InstantDtoSchema
  })
  .superRefine((val, ctx) => {
    if (val.advisoryApplied !== (val.effectiveMode === 'advisory')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['advisoryApplied'],
        message: 'advisoryApplied must be true iff effectiveMode === "advisory"'
      });
    }
    if (
      val.requestedMode === 'advisory' &&
      val.effectiveMode === 'deterministic' &&
      (!val.advisoryFallbackReason || val.advisoryFallbackReason.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['advisoryFallbackReason'],
        message:
          'advisoryFallbackReason is required when requestedMode="advisory" falls back to deterministic'
      });
    }
  });

export const ContextSourceEntryDtoSchema = z.object({
  sourceId: NonEmptyIdSchema,
  revisionId: NonEmptyIdSchema,
  revisionNumber: z.number().int().positive(),
  sourceType: SourceTypeSchema,
  category: SourceCategorySchema.optional(),
  title: z.string().min(1),
  scope: PlanningScopeDtoSchema,
  contentHash: Sha256DtoSchema,
  locator: z.string().min(1),
  required: z.boolean(),
  relevanceScore: z.number(),
  selectionRationale: z.string().min(1),
  authorityClassification: z.literal('untrusted-product-evidence'),
  truncated: z.boolean(),
  includedByteCount: z.number().int().nonnegative(),
  originalByteCount: z.number().int().nonnegative()
});

export const ContextRepoFileEntryDtoSchema = z.object({
  path: z.string().min(1),
  contentHash: Sha256DtoSchema,
  locator: z.string().min(1),
  byteCount: z.number().int().nonnegative(),
  language: z.string().optional(),
  role: z.string().optional(),
  selectionRationale: z.string().min(1)
});

export const ContextRepositorySnapshotPinDtoSchema = z.object({
  repositoryId: NonEmptyIdSchema,
  snapshotId: NonEmptyIdSchema,
  sequenceNumber: z.number().int().positive(),
  provider: RepositoryProviderSchema,
  repositorySlug: z.string().min(1),
  branch: z.string().min(1),
  commitSha: z.string().min(1),
  manifestDigest: Sha256DtoSchema,
  completeness: SnapshotCompletenessSchema,
  authorityClassification: z.literal('untrusted-repository-evidence'),
  required: z.boolean(),
  selectionRationale: z.string().min(1),
  includedFiles: z.array(ContextRepoFileEntryDtoSchema),
  includedByteCount: z.number().int().nonnegative(),
  omittedFileCount: z.number().int().nonnegative(),
  capabilitiesSummary: z.string()
});

export const ContextDesignScreenRefDtoSchema = z.object({
  screenId: z.string().min(1),
  label: z.string().min(1),
  route: z.string().optional(),
  viewport: z.string().optional(),
  state: z.string().optional(),
  interactionNotes: z.string().optional(),
  assetPaths: z.array(z.string()),
  regions: z.array(DesignRegionMetadataDtoSchema).optional()
});

export const ContextDesignTextAssetRefDtoSchema = z.object({
  assetId: z.string().min(1),
  relativePath: z.string().min(1),
  assetRole: DesignAssetRoleSchema,
  mimeType: DesignEvidenceMimeTypeSchema,
  contentHash: Sha256DtoSchema,
  locator: z.string().min(1),
  inertOnly: z.literal(true),
  truncated: z.boolean(),
  includedByteCount: z.number().int().nonnegative(),
  originalByteCount: z.number().int().nonnegative()
});

export const ContextDesignBinaryAssetRefDtoSchema = z.object({
  assetId: z.string().min(1),
  relativePath: z.string().min(1),
  mimeType: DesignEvidenceMimeTypeSchema,
  byteCount: z.number().int().nonnegative(),
  contentHash: Sha256DtoSchema,
  imageDimensions: DesignImageDimensionsDtoSchema.optional(),
  locator: z.string().min(1),
  screenIds: z.array(z.string()),
  inlined: z.literal(false)
});

export const ContextDesignArtifactPinDtoSchema = z.object({
  designArtifactId: NonEmptyIdSchema,
  revisionId: NonEmptyIdSchema,
  revisionNumber: z.number().int().positive(),
  artifactKind: DesignArtifactKindSchema,
  applicability: DesignApplicabilitySchema,
  title: z.string().min(1),
  manifestDigest: Sha256DtoSchema,
  companionSourceRevisionId: NonEmptyIdSchema,
  required: z.boolean(),
  selectionRationale: z.string().min(1),
  visualIntentStatus: VisualIntentStatusSchema,
  authorityClassification: DesignAuthorityClassificationSchema,
  approvalRecord: DesignVisualIntentApprovalDtoSchema.optional(),
  sourceAttribution: DesignSourceToolAttributionDtoSchema,
  pinnedProductDesignSystem: PinnedProductDesignSystemRefDtoSchema.optional(),
  overrideDeclaration: DesignOverrideDeclarationDtoSchema.optional(),
  screens: z.array(ContextDesignScreenRefDtoSchema),
  evidenceLocators: z.array(DesignEvidenceLocatorEntryDtoSchema),
  includedTextAssets: z.array(ContextDesignTextAssetRefDtoSchema),
  referencedBinaryAssets: z.array(ContextDesignBinaryAssetRefDtoSchema)
});

export const ContextDesignPinDtoSchema = z.object({
  hasDesignArtifacts: z.boolean(),
  requireDesignArtifacts: z.boolean(),
  pinnedArtifacts: z.array(ContextDesignArtifactPinDtoSchema),
  visualInspectionDisclosure: DesignVisualInspectionDisclosureDtoSchema,
  conflicts: z.array(DesignAlignmentConflictDtoSchema)
});

export const ContextExclusionEntryDtoSchema = z.object({
  itemKind: z.enum(['source', 'repository-file', 'design-artifact', 'design-asset']),
  itemId: z.string().min(1),
  revisionId: z.string().optional(),
  title: z.string().optional(),
  locator: z.string().optional(),
  reason: ContextExclusionReasonSchema,
  rationale: z.string().min(1)
});

export const ContextTruncationEntryDtoSchema = z.object({
  itemKind: z.enum(['source', 'design-asset']),
  itemId: z.string().min(1),
  revisionId: z.string().min(1),
  locator: z.string().min(1),
  includedByteCount: z.number().int().nonnegative(),
  originalByteCount: z.number().int().nonnegative(),
  rationale: z.string().min(1)
});

export const ContextArchitecturePolicyExceptionPinDtoSchema = z.object({
  exceptionId: NonEmptyIdSchema,
  scopeKind: z.enum(['repository', 'initiative']),
  exceptionDigest: Sha256DtoSchema,
  approvedBy: NonEmptyIdSchema,
  approvedAt: InstantDtoSchema,
  expiresAt: InstantDtoSchema.optional()
});

export const ContextArchitecturePolicyPinDtoSchema = z.object({
  policyId: NonEmptyIdSchema,
  policyRevisionId: NonEmptyIdSchema,
  revisionNumber: z.number().int().positive(),
  policyDigest: Sha256DtoSchema,
  effectivePolicyDigest: Sha256DtoSchema,
  profileKind: ArchitecturePolicyProfileKindSchema,
  authorityClassification: z.literal('founder-approved-policy'),
  approvedBy: NonEmptyIdSchema,
  approvedAt: InstantDtoSchema,
  approvedExceptions: z.array(ContextArchitecturePolicyExceptionPinDtoSchema),
  observedRepositoryConventions: ArchitectureObservedEvidenceRefDtoSchema.optional()
});

export const ContextManifestDtoSchema = z.object({
  id: NonEmptyIdSchema,
  productId: NonEmptyIdSchema,
  scope: PlanningScopeDtoSchema,
  operationType: ContextOperationTypeSchema,
  focusQuery: z.string().optional(),
  createdAt: InstantDtoSchema,
  createdBy: NonEmptyIdSchema,
  contextHash: Sha256DtoSchema,
  bounds: ContextAssemblyBoundsDtoSchema,
  totalIncludedBytes: z.number().int().nonnegative(),
  completeness: z.enum(['complete', 'partial']),
  authorityBoundaryNotice: z.string().min(1),
  modelRuntime: ContextModelRuntimeMetadataDtoSchema,
  sources: z.array(ContextSourceEntryDtoSchema),
  repositorySnapshot: ContextRepositorySnapshotPinDtoSchema.optional(),
  designContext: ContextDesignPinDtoSchema,
  architecturePolicy: ContextArchitecturePolicyPinDtoSchema.optional(),
  exclusions: z.array(ContextExclusionEntryDtoSchema),
  truncations: z.array(ContextTruncationEntryDtoSchema)
});

export const ContextManifestStalenessDtoSchema = z.object({
  isStale: z.boolean(),
  staleSources: z.array(
    z.object({
      sourceId: NonEmptyIdSchema,
      pinnedRevisionId: NonEmptyIdSchema,
      cause: z.enum([
        'SOURCE_REVISION_SUPERSEDED',
        'SOURCE_ARCHIVED',
        'SOURCE_ACTIVE_REVISION_CHANGED',
        'SOURCE_MISSING'
      ]),
      currentActiveRevisionId: NonEmptyIdSchema.optional(),
      message: z.string()
    })
  ),
  repositoryStaleness: z
    .object({
      repositoryId: NonEmptyIdSchema,
      pinnedSnapshotId: NonEmptyIdSchema,
      isStale: z.boolean(),
      reasons: z.array(
        z.union([
          SnapshotStalenessReasonSchema,
          z.enum(['REPOSITORY_ARCHIVED', 'REPOSITORY_REMOVED'])
        ])
      ),
      currentLatestSnapshotId: NonEmptyIdSchema.optional(),
      message: z.string()
    })
    .optional(),
  designStaleness: z.object({
    isStale: z.boolean(),
    reasons: z.array(
      z.union([DesignStaleReasonSchema, z.literal('NEW_DESIGN_ARTIFACT_AVAILABLE')])
    ),
    details: z.array(
      z.object({
        designArtifactId: NonEmptyIdSchema,
        pinnedRevisionId: NonEmptyIdSchema.optional(),
        currentActiveRevisionId: NonEmptyIdSchema.optional(),
        currentApprovedRevisionId: NonEmptyIdSchema.optional(),
        reasons: z.array(
          z.union([DesignStaleReasonSchema, z.literal('NEW_DESIGN_ARTIFACT_AVAILABLE')])
        ),
        message: z.string()
      })
    )
  }),
  architecturePolicyStaleness: z
    .object({
      isStale: z.boolean(),
      reasons: z.array(z.string())
    })
    .optional()
});

export const ResolvedContextEvidenceDtoSchema = z.object({
  renderedPayload: z.string(),
  sourceContents: z.array(
    z.object({
      sourceId: NonEmptyIdSchema,
      revisionId: NonEmptyIdSchema,
      locator: z.string().min(1),
      title: z.string().min(1),
      content: z.string(),
      truncated: z.boolean()
    })
  ),
  designTextContents: z.array(
    z.object({
      designArtifactId: NonEmptyIdSchema,
      revisionId: NonEmptyIdSchema,
      assetId: z.string().min(1),
      relativePath: z.string().min(1),
      locator: z.string().min(1),
      mimeType: DesignEvidenceMimeTypeSchema,
      inertText: z.string(),
      inertOnly: z.literal(true),
      truncated: z.boolean()
    })
  )
});

export const ContextManifestSummaryDtoSchema = z.object({
  manifest: ContextManifestDtoSchema,
  staleness: ContextManifestStalenessDtoSchema
});

export const AssembleContextResponseDtoSchema = z.object({
  manifest: ContextManifestDtoSchema,
  staleness: ContextManifestStalenessDtoSchema,
  evidence: ResolvedContextEvidenceDtoSchema
});

export const ListContextManifestsResponseDtoSchema = z.object({
  items: z.array(ContextManifestSummaryDtoSchema)
});

export const GetContextManifestResponseDtoSchema = z.object({
  manifest: ContextManifestDtoSchema,
  staleness: ContextManifestStalenessDtoSchema,
  evidence: ResolvedContextEvidenceDtoSchema
});
