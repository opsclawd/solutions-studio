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
  RegisteredRepositoryDtoSchema,
  RegisterRepositoryRequestDtoSchema,
  ArchiveRepositoryRequestDtoSchema,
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
  LegacyScopeMigrationPlanDtoSchema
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
export type RegisteredRepositoryDto = z.infer<typeof RegisteredRepositoryDtoSchema>;
export type RegisterRepositoryRequestDto = z.input<typeof RegisterRepositoryRequestDtoSchema>;
export type ArchiveRepositoryRequestDto = z.infer<typeof ArchiveRepositoryRequestDtoSchema>;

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
