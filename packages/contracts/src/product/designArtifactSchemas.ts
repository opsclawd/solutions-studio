import { z } from 'zod';
import {
  DESIGN_APPLICABILITY_VALUES,
  DESIGN_ARTIFACT_LIFECYCLE_STATES,
  DESIGN_ASSET_ROLES,
  DESIGN_AUTHORITY_CLASSIFICATIONS,
  DESIGN_CONFLICT_CODES,
  DESIGN_EVIDENCE_STATUSES,
  DESIGN_OMISSION_REASONS,
  DESIGN_SOURCE_TOOLS,
  DESIGN_STALE_REASONS,
  VISUAL_INTENT_STATUSES,
  isValidInstant
} from '@solutions-studio/domain';
import {
  DesignArtifactKindSchema,
  DesignEvidenceMimeTypeSchema,
  PlanningScopeDtoSchema
} from './schemas.js';

const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});

const Sha256DtoSchema = z.string().regex(/^[a-f0-9]{64}$/);

export const DesignApplicabilitySchema = z.enum(DESIGN_APPLICABILITY_VALUES);
export const DesignSourceToolSchema = z.enum(DESIGN_SOURCE_TOOLS);
export const DesignAssetRoleSchema = z.enum(DESIGN_ASSET_ROLES);
export const VisualIntentStatusSchema = z.enum(VISUAL_INTENT_STATUSES);
export const DesignArtifactLifecycleStateSchema = z.enum(DESIGN_ARTIFACT_LIFECYCLE_STATES);
export const DesignAuthorityClassificationSchema = z.enum(DESIGN_AUTHORITY_CLASSIFICATIONS);
export const DesignConflictCodeSchema = z.enum(DESIGN_CONFLICT_CODES);
export const DesignOmissionReasonSchema = z.enum(DESIGN_OMISSION_REASONS);
export const DesignStaleReasonSchema = z.enum(DESIGN_STALE_REASONS);

export const DesignIntakeLimitsDtoSchema = z.object({
  maxFilesPerPackage: z.number().int().positive(),
  maxFileBytes: z.number().int().positive(),
  maxTextFileBytes: z.number().int().positive(),
  maxTotalBytesPerPackage: z.number().int().positive(),
  maxDesignArtifactsPerProduct: z.number().int().positive(),
  maxRevisionsPerDesignArtifact: z.number().int().positive(),
  maxImageWidth: z.number().int().positive(),
  maxImageHeight: z.number().int().positive(),
  maxImagePixels: z.number().int().positive()
});

export const DesignSourceToolAttributionDtoSchema = z.object({
  sourceTool: DesignSourceToolSchema,
  toolVersion: z.string().max(100).optional(),
  externalRef: z.string().max(500).optional()
});

export const DesignImageDimensionsDtoSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive()
});

export const DesignPackageAssetEntryDtoSchema = z.object({
  assetId: z.string().min(1),
  relativePath: z.string().min(1).max(512),
  assetRole: DesignAssetRoleSchema,
  mimeType: DesignEvidenceMimeTypeSchema,
  declaredMimeType: z.string().optional(),
  byteCount: z.number().int().positive(),
  contentHash: Sha256DtoSchema,
  objectKey: z.string().min(1),
  imageDimensions: DesignImageDimensionsDtoSchema.optional()
});

export const DesignRegionMetadataDtoSchema = z.object({
  regionRef: z.string().trim().min(1).max(128),
  label: z.string().max(200).optional(),
  notes: z.string().max(2000).optional(),
  assetPath: z.string().max(512).optional()
});

export const DesignScreenMetadataDtoSchema = z.object({
  screenId: z.string().trim().min(1).max(128),
  label: z.string().trim().min(1).max(200),
  route: z.string().max(300).optional(),
  viewport: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  interactionNotes: z.string().max(4000).optional(),
  assetPaths: z.array(z.string().min(1).max(512)),
  regions: z.array(DesignRegionMetadataDtoSchema).optional()
});

export const DesignEvidenceLocatorEntryDtoSchema = z.object({
  locator: z.string().min(1),
  kind: z.enum(['file', 'screen', 'region']),
  relativePath: z.string().optional(),
  screenId: z.string().optional(),
  regionRef: z.string().optional(),
  contentHash: Sha256DtoSchema.optional()
});

export const DesignOverrideDeclarationDtoSchema = z
  .object({
    declaresOverride: z.boolean(),
    rationale: z.string().max(2000).optional(),
    overriddenRefs: z.array(z.string().min(1).max(512)).optional()
  })
  .superRefine((data, ctx) => {
    if (data.declaresOverride) {
      if (!data.rationale || data.rationale.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'rationale is required when declaresOverride is true',
          path: ['rationale']
        });
      }
      if (!data.overriddenRefs || data.overriddenRefs.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'overriddenRefs must be non-empty when declaresOverride is true',
          path: ['overriddenRefs']
        });
      }
    } else if (data.overriddenRefs && data.overriddenRefs.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'overriddenRefs must be empty when declaresOverride is false',
        path: ['overriddenRefs']
      });
    }
  });

export const PinnedProductDesignSystemRefDtoSchema = z.object({
  designArtifactId: z.string().min(1),
  revisionId: z.string().min(1),
  revisionNumber: z.number().int().positive().optional(),
  manifestDigest: Sha256DtoSchema.optional()
});

export const DesignVisualIntentApprovalDtoSchema = z.object({
  approvedBy: z.string().min(1),
  approvedByName: z.string().min(1),
  approvedAt: InstantDtoSchema,
  rationale: z.string().min(1),
  exactRevisionId: z.string().min(1),
  exactManifestDigest: Sha256DtoSchema,
  scopeBoundaryAck: z.literal('visual-intent-only')
});

export const DesignVisualInspectionDisclosureDtoSchema = z.object({
  imageAnalysisSupported: z.literal(false),
  visualInspectionStatus: z.literal('metadata-only-not-inspected'),
  requiresFounderStructuredObservationForVisualClaims: z.literal(true),
  notice: z.string().min(1)
});

export const JsonImportFileInputDtoSchema = z.object({
  relativePath: z.string().min(1).max(512),
  assetRole: DesignAssetRoleSchema.optional(),
  declaredMimeType: z.string().optional(),
  contentBase64: z.string().optional(),
  textContent: z.string().optional()
});

export const ImportDesignArtifactJsonRequestDtoSchema = z
  .object({
    artifactKind: DesignArtifactKindSchema,
    initiativeId: z.string().trim().min(1).optional(),
    title: z.string().trim().min(1).max(200),
    description: z.string().max(2000).optional(),
    sourceTool: DesignSourceToolSchema,
    toolVersion: z.string().max(100).optional(),
    externalRef: z.string().max(500).optional(),
    pinnedProductDesignSystem: PinnedProductDesignSystemRefDtoSchema.optional(),
    overrideDeclaration: DesignOverrideDeclarationDtoSchema.optional(),
    screens: z.array(DesignScreenMetadataDtoSchema).optional(),
    files: z.array(JsonImportFileInputDtoSchema).min(1)
  })
  .strict();

export const AppendDesignArtifactRevisionJsonRequestDtoSchema = z
  .object({
    sourceTool: DesignSourceToolSchema,
    toolVersion: z.string().max(100).optional(),
    externalRef: z.string().max(500).optional(),
    pinnedProductDesignSystem: PinnedProductDesignSystemRefDtoSchema.optional(),
    overrideDeclaration: DesignOverrideDeclarationDtoSchema.optional(),
    screens: z.array(DesignScreenMetadataDtoSchema).optional(),
    files: z.array(JsonImportFileInputDtoSchema).min(1)
  })
  .strict();

export const SelectActiveDesignRevisionRequestDtoSchema = z
  .object({
    revisionId: z.string().trim().min(1)
  })
  .strict();

export const ApproveDesignVisualIntentRequestDtoSchema = z
  .object({
    rationale: z.string().trim().min(1).max(2000)
  })
  .strict();

export const ArchiveDesignArtifactRequestDtoSchema = z
  .object({
    rationale: z.string().trim().min(1).max(2000)
  })
  .strict();

export const DesignArtifactSummaryDtoSchema = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  scope: PlanningScopeDtoSchema,
  artifactKind: DesignArtifactKindSchema,
  applicability: DesignApplicabilitySchema,
  title: z.string().min(1),
  description: z.string().optional(),
  companionSourceId: z.string().min(1),
  lifecycleState: DesignArtifactLifecycleStateSchema,
  activeRevisionId: z.string().optional(),
  approvedRevisionId: z.string().optional(),
  latestRevisionNumber: z.number().int().nonnegative(),
  archivedAt: InstantDtoSchema.optional(),
  archivedBy: z.string().optional(),
  archiveRationale: z.string().optional(),
  createdAt: InstantDtoSchema,
  createdBy: z.string().min(1),
  updatedAt: InstantDtoSchema,
  updatedBy: z.string().min(1)
});

export const DesignArtifactRevisionDtoSchema = z.object({
  id: z.string().min(1),
  designArtifactId: z.string().min(1),
  productId: z.string().min(1),
  scope: PlanningScopeDtoSchema,
  artifactKind: DesignArtifactKindSchema,
  revision: z.number().int().positive(),
  supersedes: z.string().optional(),
  companionSourceRevisionId: z.string().min(1),
  manifestDigest: Sha256DtoSchema,
  sourceAttribution: DesignSourceToolAttributionDtoSchema,
  pinnedProductDesignSystem: PinnedProductDesignSystemRefDtoSchema.optional(),
  overrideDeclaration: DesignOverrideDeclarationDtoSchema.optional(),
  assets: z.array(DesignPackageAssetEntryDtoSchema),
  screens: z.array(DesignScreenMetadataDtoSchema),
  evidenceLocators: z.array(DesignEvidenceLocatorEntryDtoSchema),
  visualIntentStatus: VisualIntentStatusSchema,
  authorityClassification: DesignAuthorityClassificationSchema,
  approvalRecord: DesignVisualIntentApprovalDtoSchema.optional(),
  totalByteCount: z.number().int().positive(),
  createdAt: InstantDtoSchema,
  createdBy: z.string().min(1)
});

export const ImportDesignArtifactResponseDtoSchema = z.object({
  artifact: DesignArtifactSummaryDtoSchema,
  revision: DesignArtifactRevisionDtoSchema,
  reused: z.boolean()
});

export const ListDesignArtifactsResponseDtoSchema = z.object({
  artifacts: z.array(DesignArtifactSummaryDtoSchema),
  limits: DesignIntakeLimitsDtoSchema
});

export const GetDesignArtifactResponseDtoSchema = z.object({
  artifact: DesignArtifactSummaryDtoSchema,
  revisions: z.array(DesignArtifactRevisionDtoSchema)
});

export const DesignAlignmentConflictDtoSchema = z.object({
  code: DesignConflictCodeSchema,
  severity: z.enum(['info', 'warning', 'conflict']),
  message: z.string().min(1),
  designArtifactIds: z.array(z.string()),
  revisionIds: z.array(z.string()),
  overlappingRefs: z.array(z.string()).optional(),
  repositorySnapshotId: z.string().optional()
});

export const DesignContextIncludedTextEvidenceDtoSchema = z.object({
  designArtifactId: z.string().min(1),
  revisionId: z.string().min(1),
  revisionNumber: z.number().int().positive(),
  artifactKind: DesignArtifactKindSchema,
  assetId: z.string().min(1),
  relativePath: z.string().min(1),
  assetRole: DesignAssetRoleSchema,
  mimeType: DesignEvidenceMimeTypeSchema,
  contentHash: Sha256DtoSchema,
  locator: z.string().min(1),
  inertText: z.string(),
  truncated: z.boolean(),
  includedByteCount: z.number().int().nonnegative(),
  originalByteCount: z.number().int().positive()
});

export const DesignContextReferencedBinaryAssetDtoSchema = z.object({
  designArtifactId: z.string().min(1),
  revisionId: z.string().min(1),
  revisionNumber: z.number().int().positive(),
  artifactKind: DesignArtifactKindSchema,
  assetId: z.string().min(1),
  relativePath: z.string().min(1),
  assetRole: DesignAssetRoleSchema,
  mimeType: DesignEvidenceMimeTypeSchema,
  byteCount: z.number().int().positive(),
  contentHash: Sha256DtoSchema,
  imageDimensions: DesignImageDimensionsDtoSchema.optional(),
  locator: z.string().min(1),
  screenIds: z.array(z.string())
});

export const DesignContextOmittedAssetDtoSchema = z.object({
  designArtifactId: z.string().min(1),
  revisionId: z.string().optional(),
  relativePath: z.string().optional(),
  assetId: z.string().optional(),
  reason: DesignOmissionReasonSchema,
  rationale: z.string().min(1)
});

export const DesignContextStalenessDetailDtoSchema = z.object({
  designArtifactId: z.string().min(1),
  requestedRevisionId: z.string().min(1),
  requestedRevisionNumber: z.number().int().positive(),
  currentActiveRevisionId: z.string().optional(),
  currentApprovedRevisionId: z.string().optional(),
  latestRevisionNumber: z.number().int().positive(),
  reasons: z.array(DesignStaleReasonSchema),
  message: z.string().min(1)
});

export const DesignContextStalenessReportDtoSchema = z.object({
  isStale: z.boolean(),
  staleReasons: z.array(DesignStaleReasonSchema),
  details: z.array(DesignContextStalenessDetailDtoSchema)
});

export const GetDesignContextQuerySchema = z.object({
  initiativeId: z.string().trim().min(1).optional(),
  productDesignSystemRevisionId: z.string().trim().min(1).optional(),
  initiativeDesignPackageRevisionId: z.string().trim().min(1).optional(),
  maxTextBytesPerFile: z.coerce
    .number()
    .int()
    .positive()
    .max(1024 * 1024)
    .optional(),
  maxTotalTextBytes: z.coerce
    .number()
    .int()
    .positive()
    .max(4 * 1024 * 1024)
    .optional()
});

export const DesignContextBundleDtoSchema = z.object({
  productId: z.string().min(1),
  initiativeId: z.string().optional(),
  hasDesignArtifacts: z.boolean(),
  resolvedArtifacts: z.array(
    z.object({
      artifact: DesignArtifactSummaryDtoSchema,
      revision: DesignArtifactRevisionDtoSchema
    })
  ),
  includedTextEvidence: z.array(DesignContextIncludedTextEvidenceDtoSchema),
  referencedBinaryAssets: z.array(DesignContextReferencedBinaryAssetDtoSchema),
  omittedAssets: z.array(DesignContextOmittedAssetDtoSchema),
  conflicts: z.array(DesignAlignmentConflictDtoSchema),
  staleness: DesignContextStalenessReportDtoSchema,
  visualInspectionDisclosure: DesignVisualInspectionDisclosureDtoSchema,
  repositoryObservedDesignEvidence: z
    .object({
      snapshotId: z.string().min(1),
      designEvidenceStatus: z.enum(DESIGN_EVIDENCE_STATUSES),
      itemCount: z.number().int().nonnegative(),
      classification: z.literal('observed-repository-evidence'),
      nonOverrideNotice: z.string().min(1)
    })
    .optional()
});
