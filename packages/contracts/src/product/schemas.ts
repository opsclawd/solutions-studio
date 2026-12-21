import { z } from 'zod';
import {
  ALLOWED_DESIGN_EVIDENCE_MIME_TYPES,
  DESIGN_ARTIFACT_KINDS,
  INITIATIVE_LIFECYCLE_STATES,
  LEGACY_INITIATIVE_ID,
  LEGACY_PRODUCT_ID,
  PRODUCT_LIFECYCLE_STATES,
  REGISTERED_REPOSITORY_STATUSES,
  REPOSITORY_PROVIDERS,
  REPOSITORY_REFRESH_STATUSES,
  REPOSITORY_VISIBILITIES,
  isReservedLegacyInitiativeId,
  isReservedLegacyProductId,
  isValidInstant
} from '@solutions-studio/domain';

const InstantDtoSchema = z.string().refine(isValidInstant, {
  message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
});

// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REPO_SLUG_REGEX = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const SHA256_LOWERCASE_REGEX = /^[a-f0-9]{64}$/;
const WINDOWS_DRIVE_PREFIX_REGEX = /^[A-Za-z]:/;

function isSafeNonControlString(value: string): boolean {
  return value.trim().length > 0 && !CONTROL_CHAR_REGEX.test(value);
}

function isSafeRelativePath(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0 || CONTROL_CHAR_REGEX.test(trimmed)) {
    return false;
  }
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('\\') ||
    WINDOWS_DRIVE_PREFIX_REGEX.test(trimmed)
  ) {
    return false;
  }
  const segments = trimmed.split(/[/\\]/);
  return !segments.some((seg) => seg === '..' || seg.length === 0);
}

function isSafeRepoSlug(value: string): boolean {
  const trimmed = value.trim();
  if (
    trimmed.length === 0 ||
    CONTROL_CHAR_REGEX.test(trimmed) ||
    /\s/.test(trimmed) ||
    trimmed.includes('://') ||
    trimmed.includes('@') ||
    trimmed.includes('..')
  ) {
    return false;
  }
  if (!REPO_SLUG_REGEX.test(trimmed)) {
    return false;
  }
  const [owner, repo] = trimmed.split('/');
  return owner !== '.' && owner !== '..' && repo !== '.' && repo !== '..';
}

const NonEmptyIdentifierSchema = z
  .string()
  .trim()
  .min(1)
  .refine((s) => !CONTROL_CHAR_REGEX.test(s), {
    message: 'Identifier must not contain ASCII control characters'
  });

export const ProductNameSchema = z.string().trim().min(1).max(200).refine(isSafeNonControlString, {
  message: 'Name must be non-empty and free of ASCII control characters'
});

export const ProductSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(SLUG_REGEX, 'Slug must be lowercase alphanumeric segments separated by single hyphens');

export const RepositorySlugSchema = z.string().trim().min(3).refine(isSafeRepoSlug, {
  message:
    "Repository slug must match strict 'owner/repo' format without URLs, credentials, or '..'"
});

export const BranchNameSchema = z
  .string()
  .trim()
  .min(1)
  .refine((s) => !CONTROL_CHAR_REGEX.test(s) && !/\s/.test(s) && !s.includes('..'), {
    message: "Branch name must not contain whitespace, control characters, or '..'"
  });

export const ProductScopeDtoSchema = z
  .object({
    kind: z.literal('product'),
    productId: NonEmptyIdentifierSchema,
    isLegacy: z.boolean().optional()
  })
  .superRefine((data, ctx) => {
    const isReserved = isReservedLegacyProductId(data.productId);
    if (isReserved && data.isLegacy !== true) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Reserved legacy productId '${LEGACY_PRODUCT_ID}' requires isLegacy=true`,
        path: ['isLegacy']
      });
    }
    if (!isReserved && data.isLegacy === true) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Non-legacy productId cannot set isLegacy=true',
        path: ['isLegacy']
      });
    }
  });

export const InitiativeScopeDtoSchema = z
  .object({
    kind: z.literal('initiative'),
    productId: NonEmptyIdentifierSchema,
    initiativeId: NonEmptyIdentifierSchema,
    isLegacy: z.boolean().optional()
  })
  .superRefine((data, ctx) => {
    const prodLegacy = isReservedLegacyProductId(data.productId);
    const initLegacy = isReservedLegacyInitiativeId(data.initiativeId);
    if (prodLegacy !== initLegacy) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Cannot mix legacy and non-legacy identifiers in InitiativeScope',
        path: ['initiativeId']
      });
      return;
    }
    if (prodLegacy && data.isLegacy !== true) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Reserved legacy initiative scope '${LEGACY_INITIATIVE_ID}' requires isLegacy=true`,
        path: ['isLegacy']
      });
    }
    if (!prodLegacy && data.isLegacy === true) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Non-legacy initiative scope cannot set isLegacy=true',
        path: ['isLegacy']
      });
    }
  });

export const PlanningScopeDtoSchema = z.union([ProductScopeDtoSchema, InitiativeScopeDtoSchema]);

export const ProductLifecycleStateSchema = z.enum(PRODUCT_LIFECYCLE_STATES);

export const ProductDtoSchema = z
  .object({
    id: NonEmptyIdentifierSchema,
    name: ProductNameSchema,
    slug: ProductSlugSchema,
    description: z.string().optional(),
    lifecycleState: ProductLifecycleStateSchema,
    isLegacy: z.boolean().optional(),
    createdAt: InstantDtoSchema,
    createdBy: NonEmptyIdentifierSchema,
    updatedAt: InstantDtoSchema,
    archivedAt: InstantDtoSchema.optional(),
    archivedBy: NonEmptyIdentifierSchema.optional(),
    archiveRationale: z.string().optional()
  })
  .superRefine((data, ctx) => {
    if (data.lifecycleState === 'ARCHIVED') {
      if (!data.archivedAt) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Archived product requires archivedAt',
          path: ['archivedAt']
        });
      }
      if (!data.archivedBy) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Archived product requires archivedBy',
          path: ['archivedBy']
        });
      }
    } else if (data.archivedAt !== undefined || data.archivedBy !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'ACTIVE product cannot specify archivedAt or archivedBy',
        path: ['lifecycleState']
      });
    }

    const prodLegacy = isReservedLegacyProductId(data.id);
    if (prodLegacy) {
      if (data.isLegacy !== true) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Reserved legacy product '${LEGACY_PRODUCT_ID}' requires isLegacy=true`,
          path: ['isLegacy']
        });
      }
      if (data.lifecycleState !== 'ARCHIVED') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Reserved legacy product '${LEGACY_PRODUCT_ID}' must have lifecycleState='ARCHIVED'`,
          path: ['lifecycleState']
        });
      }
    } else if (data.isLegacy === true) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Non-legacy product cannot set isLegacy=true',
        path: ['isLegacy']
      });
    }
  });

export const CreateProductRequestDtoSchema = z.object({
  id: NonEmptyIdentifierSchema.refine((id) => !isReservedLegacyProductId(id), {
    message: `Cannot create normal product with reserved legacy ID '${LEGACY_PRODUCT_ID}'`
  }).optional(),
  name: ProductNameSchema,
  slug: ProductSlugSchema,
  description: z.string().optional(),
  createdBy: NonEmptyIdentifierSchema.optional()
});

export const RenameProductRequestDtoSchema = z
  .object({
    name: ProductNameSchema.optional(),
    description: z.string().optional()
  })
  .superRefine((data, ctx) => {
    if (data.name === undefined && data.description === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At least one of name or description must be provided'
      });
    }
  });

export const ArchiveProductRequestDtoSchema = z.object({
  archivedBy: NonEmptyIdentifierSchema.optional(),
  rationale: z.string().trim().min(1).optional()
});

export const RepositoryProviderSchema = z.enum(REPOSITORY_PROVIDERS);
export const RegisteredRepositoryStatusSchema = z.enum(REGISTERED_REPOSITORY_STATUSES);
export const RepositoryRefreshStatusSchema = z.enum(REPOSITORY_REFRESH_STATUSES);
export const RepositoryVisibilitySchema = z.enum(REPOSITORY_VISIBILITIES);

export const CommitShaSchema = z
  .string()
  .trim()
  .regex(/^[a-f0-9]{40}$/, {
    message: 'Commit SHA must be a 40-character lowercase hexadecimal string'
  });

export const RegisteredRepositoryDtoSchema = z
  .object({
    id: NonEmptyIdentifierSchema,
    productId: NonEmptyIdentifierSchema.refine((id) => !isReservedLegacyProductId(id), {
      message: 'Repository cannot belong to reserved legacy product'
    }),
    provider: RepositoryProviderSchema,
    repositorySlug: RepositorySlugSchema,
    externalRepositoryId: NonEmptyIdentifierSchema.optional(),
    defaultBranch: BranchNameSchema.optional(),
    visibility: RepositoryVisibilitySchema.optional(),
    accessMode: z.literal('read-only'),
    status: RegisteredRepositoryStatusSchema,
    refreshStatus: RepositoryRefreshStatusSchema.optional(),
    lastVerifiedAt: InstantDtoSchema.optional(),
    lastRefreshedAt: InstantDtoSchema.optional(),
    lastVerifiedCommitSha: CommitShaSchema.optional(),
    lastObservedCommitSha: CommitShaSchema.optional(),
    lastObservedIssuesSnapshotHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    lastObservedPullRequestsSnapshotHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    lastStalenessCheckedAt: InstantDtoSchema.optional(),
    lastRefreshErrorCode: z.string().min(1).optional(),
    lastRefreshErrorMessage: z.string().min(1).optional(),
    registeredAt: InstantDtoSchema,
    registeredBy: NonEmptyIdentifierSchema,
    archivedAt: InstantDtoSchema.optional(),
    archivedBy: NonEmptyIdentifierSchema.optional(),
    archiveRationale: z.string().optional()
  })
  .superRefine((data, ctx) => {
    if (data.status === 'ARCHIVED') {
      if (!data.archivedAt) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Archived repository requires archivedAt',
          path: ['archivedAt']
        });
      }
      if (!data.archivedBy) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Archived repository requires archivedBy',
          path: ['archivedBy']
        });
      }
    } else if (data.archivedAt !== undefined || data.archivedBy !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'ACTIVE repository cannot specify archivedAt or archivedBy',
        path: ['status']
      });
    }
  });

export const RegisterRepositoryRequestDtoSchema = z.object({
  id: NonEmptyIdentifierSchema.optional(),
  productId: NonEmptyIdentifierSchema.refine((id) => !isReservedLegacyProductId(id), {
    message: 'Cannot register repository under reserved legacy product'
  }),
  provider: RepositoryProviderSchema,
  repositorySlug: RepositorySlugSchema,
  defaultBranch: BranchNameSchema.optional(),
  accessMode: z.literal('read-only').optional().default('read-only'),
  registeredBy: NonEmptyIdentifierSchema.optional()
});

export const ArchiveRepositoryRequestDtoSchema = z.object({
  archivedBy: NonEmptyIdentifierSchema.optional(),
  rationale: z.string().trim().min(1).optional()
});

export const RepositoryVerificationResultDtoSchema = z.object({
  provider: RepositoryProviderSchema,
  repositorySlug: RepositorySlugSchema,
  externalRepositoryId: NonEmptyIdentifierSchema,
  defaultBranch: BranchNameSchema,
  visibility: RepositoryVisibilitySchema,
  commitSha: CommitShaSchema,
  verifiedAt: InstantDtoSchema
});

export const RegisterRepositoryResponseDtoSchema = z.object({
  repository: RegisteredRepositoryDtoSchema,
  verification: RepositoryVerificationResultDtoSchema
});

export const VerifyRepositoryResponseDtoSchema = z.object({
  repository: RegisteredRepositoryDtoSchema,
  verification: RepositoryVerificationResultDtoSchema
});

export const ListRepositoriesResponseDtoSchema = z.object({
  repositories: z.array(RegisteredRepositoryDtoSchema)
});

export const InitiativeLifecycleStateSchema = z.enum(INITIATIVE_LIFECYCLE_STATES);

export const InitiativeDtoSchema = z
  .object({
    id: NonEmptyIdentifierSchema,
    productId: NonEmptyIdentifierSchema,
    name: ProductNameSchema,
    slug: ProductSlugSchema,
    description: z.string().optional(),
    lifecycleState: InitiativeLifecycleStateSchema,
    selectedRepositoryId: NonEmptyIdentifierSchema.optional(),
    isLegacy: z.boolean().optional(),
    createdAt: InstantDtoSchema,
    createdBy: NonEmptyIdentifierSchema,
    updatedAt: InstantDtoSchema,
    archivedAt: InstantDtoSchema.optional(),
    archivedBy: NonEmptyIdentifierSchema.optional(),
    archiveRationale: z.string().optional()
  })
  .superRefine((data, ctx) => {
    if (data.lifecycleState === 'ARCHIVED') {
      if (!data.archivedAt) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Archived initiative requires archivedAt',
          path: ['archivedAt']
        });
      }
      if (!data.archivedBy) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Archived initiative requires archivedBy',
          path: ['archivedBy']
        });
      }
    } else if (data.archivedAt !== undefined || data.archivedBy !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Initiative in state '${data.lifecycleState}' cannot specify archivedAt or archivedBy`,
        path: ['lifecycleState']
      });
    }

    const prodLegacy = isReservedLegacyProductId(data.productId);
    const initLegacy = isReservedLegacyInitiativeId(data.id);
    if (prodLegacy !== initLegacy) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Cannot mix legacy and non-legacy identifiers in Initiative',
        path: ['id']
      });
    } else if (prodLegacy) {
      if (data.isLegacy !== true) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Reserved legacy initiative '${LEGACY_INITIATIVE_ID}' requires isLegacy=true`,
          path: ['isLegacy']
        });
      }
      if (data.lifecycleState !== 'ARCHIVED') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Reserved legacy initiative '${LEGACY_INITIATIVE_ID}' must have lifecycleState='ARCHIVED'`,
          path: ['lifecycleState']
        });
      }
    } else if (data.isLegacy === true) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Non-legacy initiative cannot set isLegacy=true',
        path: ['isLegacy']
      });
    }
  });

export const CreateInitiativeRequestDtoSchema = z.object({
  id: NonEmptyIdentifierSchema.refine((id) => !isReservedLegacyInitiativeId(id), {
    message: `Cannot create normal initiative with reserved legacy ID '${LEGACY_INITIATIVE_ID}'`
  }).optional(),
  productId: NonEmptyIdentifierSchema.refine((id) => !isReservedLegacyProductId(id), {
    message: `Cannot create normal initiative under reserved legacy product '${LEGACY_PRODUCT_ID}'`
  }),
  name: ProductNameSchema,
  slug: ProductSlugSchema,
  description: z.string().optional(),
  selectedRepositoryId: NonEmptyIdentifierSchema.optional(),
  createdBy: NonEmptyIdentifierSchema.optional()
});

export const RenameInitiativeRequestDtoSchema = z
  .object({
    name: ProductNameSchema.optional(),
    description: z.string().optional()
  })
  .superRefine((data, ctx) => {
    if (data.name === undefined && data.description === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At least one of name or description must be provided'
      });
    }
  });

export const SelectInitiativeRepositoryRequestDtoSchema = z.object({
  repositoryId: NonEmptyIdentifierSchema.nullable()
});

export const TransitionInitiativeLifecycleRequestDtoSchema = z.object({
  toState: InitiativeLifecycleStateSchema,
  actorId: NonEmptyIdentifierSchema.optional(),
  rationale: z.string().trim().min(1).optional()
});

export const ArchiveInitiativeRequestDtoSchema = z.object({
  archivedBy: NonEmptyIdentifierSchema.optional(),
  rationale: z.string().trim().min(1).optional()
});

export const DesignEvidenceMimeTypeSchema = z.enum(ALLOWED_DESIGN_EVIDENCE_MIME_TYPES);
export const DesignArtifactKindSchema = z.enum(DESIGN_ARTIFACT_KINDS);

export const BinaryEvidenceDescriptorDtoSchema = z.object({
  objectKey: z.string().trim().min(1).refine(isSafeRelativePath, {
    message: "objectKey must be a safe relative path without leading slash, drive prefix, or '..'"
  }),
  originalPath: z.string().trim().min(1).refine(isSafeRelativePath, {
    message:
      "originalPath must be a safe relative path without leading slash, drive prefix, or '..'"
  }),
  mimeType: DesignEvidenceMimeTypeSchema,
  byteCount: z.number().int().positive(),
  contentHash: z.string().regex(SHA256_LOWERCASE_REGEX, {
    message: 'contentHash must be a 64-character lowercase SHA-256 hex string'
  })
});

export const DesignEvidenceAssociationDtoSchema = z
  .object({
    designArtifactId: NonEmptyIdentifierSchema,
    sourceRevisionId: NonEmptyIdentifierSchema,
    artifactKind: DesignArtifactKindSchema,
    owningScope: PlanningScopeDtoSchema,
    contentHash: z.string().regex(SHA256_LOWERCASE_REGEX, {
      message: 'contentHash must be a 64-character lowercase SHA-256 hex string'
    }),
    productDesignSystemRevisionId: NonEmptyIdentifierSchema.optional(),
    screenId: z.string().trim().min(1).optional(),
    route: z.string().trim().min(1).optional(),
    viewport: z.string().trim().min(1).optional(),
    state: z.string().trim().min(1).optional(),
    regionRef: z.string().trim().min(1).optional()
  })
  .superRefine((data, ctx) => {
    if (data.artifactKind === 'product-design-system') {
      if (data.owningScope.kind !== 'product') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "'product-design-system' must have owningScope.kind='product'",
          path: ['owningScope', 'kind']
        });
      }
      if (data.productDesignSystemRevisionId !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "'product-design-system' cannot specify productDesignSystemRevisionId",
          path: ['productDesignSystemRevisionId']
        });
      }
    }
    if (
      data.artifactKind === 'initiative-design-package' &&
      data.owningScope.kind !== 'initiative'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "'initiative-design-package' must have owningScope.kind='initiative'",
        path: ['owningScope', 'kind']
      });
    }
  });

export const LegacyScopeMigrationPlanDtoSchema = z
  .object({
    sourceScope: PlanningScopeDtoSchema,
    targetProduct: z.object({
      id: NonEmptyIdentifierSchema,
      lifecycleState: ProductLifecycleStateSchema,
      isLegacy: z.boolean().optional()
    }),
    targetInitiative: z
      .object({
        id: NonEmptyIdentifierSchema,
        productId: NonEmptyIdentifierSchema,
        lifecycleState: InitiativeLifecycleStateSchema,
        isLegacy: z.boolean().optional()
      })
      .optional(),
    preservedEntityIds: z.array(NonEmptyIdentifierSchema).min(1),
    migratedBy: NonEmptyIdentifierSchema,
    migratedAt: InstantDtoSchema,
    rationale: z
      .string()
      .trim()
      .min(1)
      .refine((s) => !CONTROL_CHAR_REGEX.test(s), {
        message: 'rationale must not contain ASCII control characters'
      })
  })
  .superRefine((data, ctx) => {
    const sourceIsLegacy =
      data.sourceScope.kind === 'product'
        ? isReservedLegacyProductId(data.sourceScope.productId)
        : isReservedLegacyProductId(data.sourceScope.productId) &&
          isReservedLegacyInitiativeId(data.sourceScope.initiativeId);

    if (!sourceIsLegacy) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'sourceScope must be a reserved legacy scope',
        path: ['sourceScope']
      });
    }
    if (data.targetProduct.isLegacy === true || isReservedLegacyProductId(data.targetProduct.id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'targetProduct cannot be the reserved legacy product',
        path: ['targetProduct', 'id']
      });
    }
    if (data.targetProduct.lifecycleState !== 'ACTIVE') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'targetProduct must be ACTIVE',
        path: ['targetProduct', 'lifecycleState']
      });
    }
    if (data.sourceScope.kind === 'initiative' && !data.targetInitiative) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Migrating legacy initiative-scoped records requires targetInitiative',
        path: ['targetInitiative']
      });
    }
    if (data.targetInitiative) {
      if (
        data.targetInitiative.isLegacy === true ||
        isReservedLegacyInitiativeId(data.targetInitiative.id)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'targetInitiative cannot be the reserved legacy initiative',
          path: ['targetInitiative', 'id']
        });
      }
      if (data.targetInitiative.productId !== data.targetProduct.id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'targetInitiative.productId must match targetProduct.id',
          path: ['targetInitiative', 'productId']
        });
      }
      if (data.targetInitiative.lifecycleState === 'ARCHIVED') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'targetInitiative cannot be ARCHIVED',
          path: ['targetInitiative', 'lifecycleState']
        });
      }
    }
  });

export const ListProductsResponseDtoSchema = z.object({
  products: z.array(ProductDtoSchema)
});

export const ProductDetailDtoSchema = z.object({
  product: ProductDtoSchema,
  initiatives: z.array(InitiativeDtoSchema)
});

export const ListInitiativesResponseDtoSchema = z.object({
  initiatives: z.array(InitiativeDtoSchema)
});

export const ScopedBinaryObjectDtoSchema = z
  .object({
    id: NonEmptyIdentifierSchema,
    productId: NonEmptyIdentifierSchema,
    initiativeId: NonEmptyIdentifierSchema.optional(),
    scopeKind: z.enum(['product', 'initiative']),
    objectKey: z.string().trim().min(1).refine(isSafeRelativePath, {
      message: "objectKey must be a safe relative path without leading slash, drive prefix, or '..'"
    }),
    originalPath: z.string().trim().min(1).refine(isSafeRelativePath, {
      message:
        "originalPath must be a safe relative path without leading slash, drive prefix, or '..'"
    }),
    mimeType: DesignEvidenceMimeTypeSchema,
    byteCount: z.number().int().positive(),
    contentHash: z.string().regex(SHA256_LOWERCASE_REGEX, {
      message: 'contentHash must be a 64-character lowercase SHA-256 hex string'
    }),
    artifactKind: DesignArtifactKindSchema.optional(),
    sourceRevisionId: NonEmptyIdentifierSchema.optional(),
    metadata: z.record(z.unknown()).optional(),
    createdAt: InstantDtoSchema,
    createdBy: NonEmptyIdentifierSchema
  })
  .superRefine((data, ctx) => {
    if (data.scopeKind === 'product' && data.initiativeId !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "scopeKind='product' cannot specify initiativeId",
        path: ['initiativeId']
      });
    }
    if (data.scopeKind === 'initiative' && data.initiativeId === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "scopeKind='initiative' requires initiativeId",
        path: ['initiativeId']
      });
    }
    if (data.artifactKind === 'product-design-system' && data.scopeKind !== 'product') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "artifactKind='product-design-system' requires scopeKind='product'",
        path: ['artifactKind']
      });
    }
    if (data.artifactKind === 'initiative-design-package' && data.scopeKind !== 'initiative') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "artifactKind='initiative-design-package' requires scopeKind='initiative'",
        path: ['artifactKind']
      });
    }
  });

export const MigrateLegacyScopeRequestDtoSchema = z
  .object({
    sourceScope: PlanningScopeDtoSchema.optional(),
    preservedEntityIds: z.array(NonEmptyIdentifierSchema).min(1).optional(),
    migrateAll: z.boolean().optional(),
    rationale: z
      .string()
      .trim()
      .min(1)
      .refine((s) => !CONTROL_CHAR_REGEX.test(s), {
        message: 'rationale must not contain ASCII control characters'
      })
  })
  .superRefine((data, ctx) => {
    if (
      data.migrateAll !== true &&
      (!data.preservedEntityIds || data.preservedEntityIds.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Either migrateAll=true or a non-empty preservedEntityIds array must be provided',
        path: ['preservedEntityIds']
      });
    }
    if (data.migrateAll === true && data.preservedEntityIds !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Cannot specify both migrateAll=true and preservedEntityIds',
        path: ['migrateAll']
      });
    }
  });

export const MigrateLegacyScopeResponseDtoSchema = z.object({
  plan: LegacyScopeMigrationPlanDtoSchema,
  migratedCounts: z.object({
    sources: z.number().int().nonnegative(),
    sourceRevisions: z.number().int().nonnegative(),
    policyConstraints: z.number().int().nonnegative(),
    policyConstraintRevisions: z.number().int().nonnegative(),
    requirements: z.number().int().nonnegative(),
    requirementRevisions: z.number().int().nonnegative(),
    candidateFindings: z.number().int().nonnegative(),
    reconciliationRecords: z.number().int().nonnegative(),
    baselines: z.number().int().nonnegative(),
    engineeringDecisions: z.number().int().nonnegative(),
    projections: z.number().int().nonnegative(),
    stories: z.number().int().nonnegative(),
    backlogExportMappings: z.number().int().nonnegative(),
    backlogExportHistory: z.number().int().nonnegative(),
    scopedBinaryObjects: z.number().int().nonnegative()
  })
});
