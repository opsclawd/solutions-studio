import type { z } from 'zod';
import type {
  ProductScopeDtoSchema,
  InitiativeScopeDtoSchema,
  PlanningScopeDtoSchema,
  ProductLifecycleStateSchema,
  ProductDtoSchema,
  CreateProductRequestDtoSchema,
  RenameProductRequestDtoSchema,
  ArchiveProductRequestDtoSchema,
  RepositoryProviderSchema,
  RegisteredRepositoryStatusSchema,
  RepositoryRefreshStatusSchema,
  RepositoryVisibilitySchema,
  RegisteredRepositoryDtoSchema,
  RegisterRepositoryRequestDtoSchema,
  ArchiveRepositoryRequestDtoSchema,
  RepositoryVerificationResultDtoSchema,
  RegisterRepositoryResponseDtoSchema,
  VerifyRepositoryResponseDtoSchema,
  ListRepositoriesResponseDtoSchema,
  InitiativeLifecycleStateSchema,
  InitiativeDtoSchema,
  CreateInitiativeRequestDtoSchema,
  RenameInitiativeRequestDtoSchema,
  SelectInitiativeRepositoryRequestDtoSchema,
  TransitionInitiativeLifecycleRequestDtoSchema,
  ArchiveInitiativeRequestDtoSchema,
  DesignEvidenceMimeTypeSchema,
  DesignArtifactKindSchema,
  BinaryEvidenceDescriptorDtoSchema,
  DesignEvidenceAssociationDtoSchema,
  LegacyScopeMigrationPlanDtoSchema,
  ListProductsResponseDtoSchema,
  ProductDetailDtoSchema,
  ListInitiativesResponseDtoSchema,
  ScopedBinaryObjectDtoSchema,
  MigrateLegacyScopeRequestDtoSchema,
  MigrateLegacyScopeResponseDtoSchema
} from './schemas.js';

export type ProductScopeDto = z.infer<typeof ProductScopeDtoSchema>;
export type InitiativeScopeDto = z.infer<typeof InitiativeScopeDtoSchema>;
export type PlanningScopeDto = z.infer<typeof PlanningScopeDtoSchema>;

export type ProductLifecycleStateDto = z.infer<typeof ProductLifecycleStateSchema>;
export type ProductDto = z.infer<typeof ProductDtoSchema>;
export type CreateProductRequestDto = z.infer<typeof CreateProductRequestDtoSchema>;
export type RenameProductRequestDto = z.infer<typeof RenameProductRequestDtoSchema>;
export type ArchiveProductRequestDto = z.infer<typeof ArchiveProductRequestDtoSchema>;

export type RepositoryProviderDto = z.infer<typeof RepositoryProviderSchema>;
export type RegisteredRepositoryStatusDto = z.infer<typeof RegisteredRepositoryStatusSchema>;
export type RepositoryRefreshStatusDto = z.infer<typeof RepositoryRefreshStatusSchema>;
export type RepositoryVisibilityDto = z.infer<typeof RepositoryVisibilitySchema>;
export type RegisteredRepositoryDto = z.infer<typeof RegisteredRepositoryDtoSchema>;
export type RegisterRepositoryRequestDto = z.input<typeof RegisterRepositoryRequestDtoSchema>;
export type ArchiveRepositoryRequestDto = z.infer<typeof ArchiveRepositoryRequestDtoSchema>;
export type RepositoryVerificationResultDto = z.infer<typeof RepositoryVerificationResultDtoSchema>;
export type RegisterRepositoryResponseDto = z.infer<typeof RegisterRepositoryResponseDtoSchema>;
export type VerifyRepositoryResponseDto = z.infer<typeof VerifyRepositoryResponseDtoSchema>;
export type ListRepositoriesResponseDto = z.infer<typeof ListRepositoriesResponseDtoSchema>;

export type InitiativeLifecycleStateDto = z.infer<typeof InitiativeLifecycleStateSchema>;
export type InitiativeDto = z.infer<typeof InitiativeDtoSchema>;
export type CreateInitiativeRequestDto = z.infer<typeof CreateInitiativeRequestDtoSchema>;
export type RenameInitiativeRequestDto = z.infer<typeof RenameInitiativeRequestDtoSchema>;
export type SelectInitiativeRepositoryRequestDto = z.infer<
  typeof SelectInitiativeRepositoryRequestDtoSchema
>;
export type TransitionInitiativeLifecycleRequestDto = z.infer<
  typeof TransitionInitiativeLifecycleRequestDtoSchema
>;
export type ArchiveInitiativeRequestDto = z.infer<typeof ArchiveInitiativeRequestDtoSchema>;

export type DesignEvidenceMimeTypeDto = z.infer<typeof DesignEvidenceMimeTypeSchema>;
export type DesignArtifactKindDto = z.infer<typeof DesignArtifactKindSchema>;
export type BinaryEvidenceDescriptorDto = z.infer<typeof BinaryEvidenceDescriptorDtoSchema>;
export type DesignEvidenceAssociationDto = z.infer<typeof DesignEvidenceAssociationDtoSchema>;
export type LegacyScopeMigrationPlanDto = z.infer<typeof LegacyScopeMigrationPlanDtoSchema>;
export type ListProductsResponseDto = z.infer<typeof ListProductsResponseDtoSchema>;
export type ProductDetailDto = z.infer<typeof ProductDetailDtoSchema>;
export type ListInitiativesResponseDto = z.infer<typeof ListInitiativesResponseDtoSchema>;
export type ScopedBinaryObjectDto = z.infer<typeof ScopedBinaryObjectDtoSchema>;
export type MigrateLegacyScopeRequestDto = z.infer<typeof MigrateLegacyScopeRequestDtoSchema>;
export type MigrateLegacyScopeResponseDto = z.infer<typeof MigrateLegacyScopeResponseDtoSchema>;
