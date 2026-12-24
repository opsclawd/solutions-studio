import {
  createSourceId,
  createSourceRevisionId,
  createRequirementId,
  createRequirementRevisionId,
  createFindingId,
  createRequirementsBaselineId,
  createActorId,
  createReviewerId,
  createInstant,
  createEvidenceLocator,
  createSourceRevision,
  createRequirementRevision,
  createCandidateFinding,
  createPolicyConstraintId,
  createPolicyConstraintRevisionId,
  createEngineeringDecisionId,
  createPolicyConstraintRevision,
  createEngineeringDecision,
  createStoryId,
  now,
  FINDING_DISPOSITIONS,
  REQUIREMENT_REVIEW_STATES,
  REQUIREMENT_RESOLUTION_STATES,
  REQUIREMENT_RECONCILIATION_ACTIONS,
  type SourceId,
  type SourceRevisionId,
  type RequirementId,
  type RequirementRevisionId,
  type FindingId,
  type RequirementsBaselineId,
  type StoryId,
  type StoryRichSpecification,
  type PromotedStorySnapshot,
  type SourceRevision,
  type RequirementRevision,
  type CandidateFinding,
  type RequirementsBaseline,
  type PolicyConstraintId,
  type PolicyConstraintRevisionId,
  type EngineeringDecisionId,
  type PolicyConstraintRevision,
  type EngineeringDecision,
  type EngineeringDecisionState,
  type EvidenceLocator,
  type SourceType,
  type SourceCategory,
  type SourceIntakeMethod,
  type SourceLifecycleState,
  type KnowledgeSourceMimeType,
  ArchivedSourceMutationError,
  InvalidSourceSupersessionError,
  createArchitecturePolicyId,
  type ArchitecturePolicyEvidenceRef,
  type ArchitecturePolicyId,
  type ArchitecturePolicyProposalContext,
  validateSourceArchiveRationale,
  type FindingDisposition,
  type FindingSeverity,
  type FindingAnalysisSource,
  isBlockingCandidateFinding,
  isLegacyScope,
  type RequirementCategory,
  type RequirementOrigin,
  type RequirementEvidenceBasis,
  type RequirementReviewState,
  type RequirementResolutionState,
  type FindingType,
  type DiscoveredBy,
  type PolicyConstraintState,
  type RequirementReconciliationAction,
  type BaselineMembershipViolation,
  type GherkinScenario,
  type GherkinStep,
  createValidationRunRecord,
  createCandidateApprovalRecord,
  revokeCandidateApprovalRecord,
  supersedeCandidateApprovalRecord,
  UnknownGovernanceApprovalError,
  type ValidationRunRecord,
  type ValidationRunId,
  type CandidateApprovalRecord,
  type GovernanceApprovalId,
  type GovernanceApprovalStatus,
  type BacklogExportMapping,
  type BacklogExportMappingId,
  createRepositoryContextSnapshot,
  createRepositorySnapshotId,
  type RepositoryContextSnapshot,
  type RepositorySnapshotId,
  type RepositorySnapshotManifest,
  type RepositoryCapabilityMap,
  type RepositoryDesignEvidence,
  type BacklogExportHistoryEntry,
  createBacklogExportMapping,
  createProduct,
  createProductId,
  createInitiative,
  createInitiativeId,
  createRegisteredRepository,
  createRegisteredRepositoryId,
  createLegacyProduct,
  createLegacyInitiative,
  isReservedLegacyProductId,
  isReservedLegacyInitiativeId,
  validateLegacyScopeMigration,
  createClarificationProposal,
  createNonDecisionRemediationPath,
  createClarificationProposalId,
  createDecisionBulkBatchId,
  createDiscoverySessionId,
  createBackgroundJobId,
  createDiscoveryReconciliationRun,
  createDiscoveryReconciliationRunId,
  createFounderDecisionId,
  createFounderDecisionRecord,
  createRemediationPathId,
  createContextManifestId,
  type Instant,
  type BaselinePinnedDesignRevision,
  type ClarificationProposal,
  type ClarificationProposalId,
  type ClarificationProposalStatus,
  type DecisionBulkBatchId,
  type DiscoveryReconciliationRun,
  type DiscoveryReconciliationRunId,
  type FounderDecisionAction,
  type FounderDecisionId,
  type FounderDecisionRecord,
  type ProposalAuthorityClass,
  type DesignResolutionImpact,
  type ProposalAlternative,
  type EstablishedFact,
  type DesignProposalReference,
  type ProposalGenerationProvenance,
  type DiscoverySessionId,
  type NonDecisionRemediationPath,
  type RemediationPathKind,
  type RemediationPathStatus,
  type EvidenceReference,
  validatePlanningScope,
  CrossScopeOwnershipError,
  InvalidScopeError,
  LEGACY_PRODUCT_ID,
  LEGACY_INITIATIVE_ID,
  type Product,
  type ProductId,
  type ProductLifecycleState,
  type Initiative,
  type InitiativeId,
  type InitiativeLifecycleState,
  type RegisteredRepository,
  type RegisteredRepositoryId,
  type RepositoryProvider,
  type RegisteredRepositoryStatus,
  type RepositoryRefreshStatus,
  type RepositoryVisibility,
  type PlanningScope,
  type InitiativeScope,
  type DesignArtifactKind,
  type DesignEvidenceMimeType,
  createDesignArtifact,
  createDesignArtifactRevision,
  createContextManifest,
  type ContextManifest,
  type ContextManifestId,
  createProductScope,
  createInitiativeScope,
  type FeatureId,
  createFeatureId,
  type DesignArtifact,
  type DesignArtifactId,
  type DesignArtifactLifecycleState,
  type DesignArtifactRevision,
  type DesignArtifactRevisionId,
  type DesignEvidenceLocatorEntry,
  type DesignOverrideDeclaration,
  type DesignPackageAssetEntry,
  type DesignScreenMetadata,
  type DesignSourceToolAttribution,
  type DesignVisualIntentApproval,
  type PinnedProductDesignSystemRef,
  type VisualIntentStatus,
  type LegacyScopeMigrationPlan
} from '@solutions-studio/domain';
import {
  ImmutableRecordConflictError,
  type IRequirementsRepository,
  type FindingResolutionPersistenceItem,
  type RecordFounderDecisionPersistenceParams,
  type SourceRecord,
  type SourceRevisionRecord,
  type CaptureSourceRevisionInput,
  type SetActiveSourceRevisionInput,
  type ArchiveSourceInput,
  type UpdateSourceMetadataInput,
  type ListSourcesInProductFilter,
  type ListDesignArtifactsFilter,
  type ListContextManifestsFilter,
  type LocatorIndexEntry,
  type ReconciliationRecord,
  type EvaluationRunRecord,
  type FindingReconciliationRecord,
  type RequirementReconciliationRecord,
  type ProjectionRecord,
  type StoryRecord,
  type StoryRevisionRecord,
  type PromoteStorySetAtomicInput,
  type PromoteStorySetAtomicResult,
  type ScopedBinaryObjectRecord,
  type SaveScopedBinaryObjectInput,
  type LegacyMigrationCounts
} from '../../../application/ports/persistence/IRequirementsRepository.js';
import type { IObjectStore } from '../../../application/ports/persistence/IObjectStore.js';
import type { ISqlDatabaseClient } from '../../../application/ports/persistence/ISqlDatabaseClient.js';
import type {
  IStorageHealthCheck,
  StorageHealthReport
} from '../../../application/ports/persistence/IStorageHealthCheck.js';
import { AsyncLocalStorage } from 'node:async_hooks';
import {
  StaleRevisionTargetError,
  UnknownRequirementRevisionError,
  UnknownRequirementsBaselineError,
  UnknownPolicyConstraintRevisionError,
  UnknownEngineeringDecisionError,
  InvalidEngineeringDecisionStateError,
  FindingDispositionConflictError,
  RequirementRevisionConflictError,
  BlockedByOpenFindingsError,
  OptimisticConcurrencyConflictError,
  InvalidBaselineMembershipError,
  type BlockingFindingMatch
} from '../../../application/use-cases/ReconciliationErrors.js';
import {
  EvaluationRunRecordSchema,
  ValidationRunRecordDtoSchema,
  CandidateApprovalRecordDtoSchema
} from '@solutions-studio/contracts';
import { computeContentHash, deriveLocatorIndex } from '../markdown/deriveLocatorIndex.js';
import { SchemaMigrationRunner } from './SchemaMigrationRunner.js';
import {
  buildRelocatedBinaryObjectKey,
  columnsToInitiativeScope,
  columnsToPlanningScope,
  isPlanningScopeVisible,
  planningScopeToColumns,
  resolveEffectiveInitiativeScope,
  resolveEffectivePlanningScope,
  validateScopedBinaryObjectRecordAndContent
} from '../scopePersistenceHelpers.js';
import { createHash } from 'node:crypto';

export interface PostgresRequirementsRepositoryOptions {
  readonly db: ISqlDatabaseClient;
  readonly objectStore: IObjectStore;
}

function assertSafeIdentifier(id: string, name: string): string {
  if (typeof id !== 'string' || id.trim().length === 0) {
    throw new Error(`Invalid ${name}: identifier cannot be empty`);
  }
  return id.trim();
}

function isDuplicateKeyError(err: unknown): boolean {
  if (!err) return false;
  const message = (err as { message?: string }).message ?? '';
  const code = (err as { code?: string }).code;
  return message.includes('duplicate key') || message.includes('UNIQUE') || code === '23505';
}

export class PostgresRequirementsRepository
  implements IRequirementsRepository, IStorageHealthCheck
{
  readonly db: ISqlDatabaseClient;
  readonly objectStore: IObjectStore;
  private readonly baselineLocks = new Map<string, Promise<void>>();
  private readonly sessionContext = new AsyncLocalStorage<ISqlDatabaseClient>();
  private readonly heldLocks = new AsyncLocalStorage<Set<string>>();

  get activeDb(): ISqlDatabaseClient {
    return this.sessionContext.getStore() ?? this.db;
  }

  constructor(options: PostgresRequirementsRepositoryOptions) {
    this.db = options.db;
    this.objectStore = options.objectStore;
  }

  private buildPlanningScopeCondition(
    scope: PlanningScope,
    paramIndex: number,
    alias = ''
  ): { readonly clause: string; readonly params: readonly unknown[] } {
    const prefix = alias ? `${alias}.` : '';
    if (scope.kind === 'product') {
      return {
        clause: `(${prefix}product_id = $${paramIndex} AND ${prefix}scope_kind = 'product' AND ${prefix}initiative_id IS NULL)`,
        params: [scope.productId]
      };
    }
    return {
      clause: `(${prefix}product_id = $${paramIndex} AND ((${prefix}scope_kind = 'product' AND ${prefix}initiative_id IS NULL) OR (${prefix}scope_kind = 'initiative' AND ${prefix}initiative_id = $${paramIndex + 1})))`,
      params: [scope.productId, scope.initiativeId]
    };
  }

  private mapProductRow(row: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    lifecycle_state: string;
    is_legacy: boolean;
    created_at: string | Date;
    created_by: string;
    updated_at: string | Date;
    archived_at: string | Date | null;
    archived_by: string | null;
    archive_rationale: string | null;
  }): Product {
    const toIso = (val: string | Date): string => (val instanceof Date ? val.toISOString() : val);
    if (row.is_legacy || isReservedLegacyProductId(row.id)) {
      return createLegacyProduct({
        name: row.name,
        description: row.description ?? undefined,
        createdAt: createInstant(toIso(row.created_at)),
        createdBy: createActorId(row.created_by)
      });
    }
    return createProduct({
      id: createProductId(row.id),
      name: row.name,
      slug: row.slug,
      description: row.description ?? undefined,
      lifecycleState: row.lifecycle_state as ProductLifecycleState,
      createdAt: createInstant(toIso(row.created_at)),
      createdBy: createActorId(row.created_by),
      updatedAt: createInstant(toIso(row.updated_at)),
      archivedAt: row.archived_at ? createInstant(toIso(row.archived_at)) : undefined,
      archivedBy: row.archived_by ? createActorId(row.archived_by) : undefined,
      archiveRationale: row.archive_rationale ?? undefined
    });
  }

  private mapInitiativeRow(row: {
    id: string;
    product_id: string;
    name: string;
    slug: string;
    description: string | null;
    lifecycle_state: string;
    selected_repository_id: string | null;
    is_legacy: boolean;
    created_at: string | Date;
    created_by: string;
    updated_at: string | Date;
    archived_at: string | Date | null;
    archived_by: string | null;
    archive_rationale: string | null;
  }): Initiative {
    const toIso = (val: string | Date): string => (val instanceof Date ? val.toISOString() : val);
    if (row.is_legacy || isReservedLegacyInitiativeId(row.id)) {
      return createLegacyInitiative({
        name: row.name,
        description: row.description ?? undefined,
        createdAt: createInstant(toIso(row.created_at)),
        createdBy: createActorId(row.created_by)
      });
    }
    return createInitiative({
      id: createInitiativeId(row.id),
      productId: createProductId(row.product_id),
      name: row.name,
      slug: row.slug,
      description: row.description ?? undefined,
      lifecycleState: row.lifecycle_state as InitiativeLifecycleState,
      selectedRepositoryId: row.selected_repository_id
        ? createRegisteredRepositoryId(row.selected_repository_id)
        : undefined,
      createdAt: createInstant(toIso(row.created_at)),
      createdBy: createActorId(row.created_by),
      updatedAt: createInstant(toIso(row.updated_at)),
      archivedAt: row.archived_at ? createInstant(toIso(row.archived_at)) : undefined,
      archivedBy: row.archived_by ? createActorId(row.archived_by) : undefined,
      archiveRationale: row.archive_rationale ?? undefined
    });
  }

  // --- PRODUCTS & INITIATIVES ---

  async saveProduct(product: Product): Promise<void> {
    try {
      await this.activeDb.query(
        `INSERT INTO products (
          id, name, slug, description, lifecycle_state, is_legacy,
          created_at, created_by, updated_at, archived_at, archived_by, archive_rationale
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12);`,
        [
          product.id,
          product.name,
          product.slug,
          product.description ?? null,
          product.lifecycleState,
          product.isLegacy === true,
          product.createdAt,
          product.createdBy,
          product.updatedAt,
          product.archivedAt ?? null,
          product.archivedBy ?? null,
          product.archiveRationale ?? null
        ]
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ImmutableRecordConflictError(
          `products/${product.id}`,
          `Product '${product.id}' or slug '${product.slug}' already exists`
        );
      }
      throw err;
    }
  }

  async getProduct(id: ProductId | string): Promise<Product | undefined> {
    assertSafeIdentifier(id, 'productId');
    const result = await this.activeDb.query<{
      id: string;
      name: string;
      slug: string;
      description: string | null;
      lifecycle_state: string;
      is_legacy: boolean;
      created_at: string | Date;
      created_by: string;
      updated_at: string | Date;
      archived_at: string | Date | null;
      archived_by: string | null;
      archive_rationale: string | null;
    }>(`SELECT * FROM products WHERE id = $1;`, [id.trim()]);
    if (result.rows.length === 0) return undefined;
    return this.mapProductRow(result.rows[0]);
  }

  async getProductBySlug(slug: string): Promise<Product | undefined> {
    assertSafeIdentifier(slug, 'slug');
    const result = await this.activeDb.query<{
      id: string;
      name: string;
      slug: string;
      description: string | null;
      lifecycle_state: string;
      is_legacy: boolean;
      created_at: string | Date;
      created_by: string;
      updated_at: string | Date;
      archived_at: string | Date | null;
      archived_by: string | null;
      archive_rationale: string | null;
    }>(`SELECT * FROM products WHERE slug = $1;`, [slug.trim()]);
    if (result.rows.length === 0) return undefined;
    return this.mapProductRow(result.rows[0]);
  }

  async listProducts(options?: {
    readonly includeArchived?: boolean;
    readonly includeLegacy?: boolean;
  }): Promise<readonly Product[]> {
    const includeArchived = options?.includeArchived ?? true;
    const includeLegacy = options?.includeLegacy ?? true;
    const conditions: string[] = [];
    if (!includeArchived) {
      conditions.push(`lifecycle_state = 'ACTIVE'`);
    }
    if (!includeLegacy) {
      conditions.push(`is_legacy = FALSE`);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await this.activeDb.query<{
      id: string;
      name: string;
      slug: string;
      description: string | null;
      lifecycle_state: string;
      is_legacy: boolean;
      created_at: string | Date;
      created_by: string;
      updated_at: string | Date;
      archived_at: string | Date | null;
      archived_by: string | null;
      archive_rationale: string | null;
    }>(`SELECT * FROM products ${whereClause} ORDER BY is_legacy ASC, created_at ASC, id ASC;`);
    return Object.freeze(result.rows.map((r) => this.mapProductRow(r)));
  }

  async updateProduct(product: Product): Promise<void> {
    await this.activeDb.query(
      `UPDATE products
       SET name = $2,
           slug = $3,
           description = $4,
           lifecycle_state = $5,
           updated_at = $6,
           archived_at = $7,
           archived_by = $8,
           archive_rationale = $9
       WHERE id = $1;`,
      [
        product.id,
        product.name,
        product.slug,
        product.description ?? null,
        product.lifecycleState,
        product.updatedAt,
        product.archivedAt ?? null,
        product.archivedBy ?? null,
        product.archiveRationale ?? null
      ]
    );
  }

  async saveInitiative(initiative: Initiative): Promise<void> {
    try {
      await this.activeDb.query(
        `INSERT INTO initiatives (
          id, product_id, name, slug, description, lifecycle_state,
          selected_repository_id, is_legacy, created_at, created_by, updated_at,
          archived_at, archived_by, archive_rationale
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14);`,
        [
          initiative.id,
          initiative.productId,
          initiative.name,
          initiative.slug,
          initiative.description ?? null,
          initiative.lifecycleState,
          initiative.selectedRepositoryId ?? null,
          initiative.isLegacy === true,
          initiative.createdAt,
          initiative.createdBy,
          initiative.updatedAt,
          initiative.archivedAt ?? null,
          initiative.archivedBy ?? null,
          initiative.archiveRationale ?? null
        ]
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ImmutableRecordConflictError(
          `initiatives/${initiative.id}`,
          `Initiative '${initiative.id}' or slug '${initiative.slug}' already exists`
        );
      }
      throw err;
    }
  }

  async getInitiative(
    id: InitiativeId | string,
    productId?: ProductId | string
  ): Promise<Initiative | undefined> {
    assertSafeIdentifier(id, 'initiativeId');
    const params: unknown[] = [id.trim()];
    let sql = `SELECT * FROM initiatives WHERE id = $1`;
    if (productId !== undefined) {
      assertSafeIdentifier(productId, 'productId');
      sql += ` AND product_id = $2`;
      params.push(productId.trim());
    }
    const result = await this.activeDb.query<{
      id: string;
      product_id: string;
      name: string;
      slug: string;
      description: string | null;
      lifecycle_state: string;
      selected_repository_id: string | null;
      is_legacy: boolean;
      created_at: string | Date;
      created_by: string;
      updated_at: string | Date;
      archived_at: string | Date | null;
      archived_by: string | null;
      archive_rationale: string | null;
    }>(sql + ';', params);
    if (result.rows.length === 0) return undefined;
    return this.mapInitiativeRow(result.rows[0]);
  }

  async getInitiativeBySlug(
    productId: ProductId | string,
    slug: string
  ): Promise<Initiative | undefined> {
    assertSafeIdentifier(productId, 'productId');
    assertSafeIdentifier(slug, 'slug');
    const result = await this.activeDb.query<{
      id: string;
      product_id: string;
      name: string;
      slug: string;
      description: string | null;
      lifecycle_state: string;
      selected_repository_id: string | null;
      is_legacy: boolean;
      created_at: string | Date;
      created_by: string;
      updated_at: string | Date;
      archived_at: string | Date | null;
      archived_by: string | null;
      archive_rationale: string | null;
    }>(`SELECT * FROM initiatives WHERE product_id = $1 AND slug = $2;`, [
      productId.trim(),
      slug.trim()
    ]);
    if (result.rows.length === 0) return undefined;
    return this.mapInitiativeRow(result.rows[0]);
  }

  async listInitiatives(
    productId: ProductId | string,
    options?: { readonly includeArchived?: boolean }
  ): Promise<readonly Initiative[]> {
    assertSafeIdentifier(productId, 'productId');
    const includeArchived = options?.includeArchived ?? true;
    const sql = includeArchived
      ? `SELECT * FROM initiatives WHERE product_id = $1 ORDER BY created_at ASC, id ASC;`
      : `SELECT * FROM initiatives WHERE product_id = $1 AND lifecycle_state != 'ARCHIVED' ORDER BY created_at ASC, id ASC;`;
    const result = await this.activeDb.query<{
      id: string;
      product_id: string;
      name: string;
      slug: string;
      description: string | null;
      lifecycle_state: string;
      selected_repository_id: string | null;
      is_legacy: boolean;
      created_at: string | Date;
      created_by: string;
      updated_at: string | Date;
      archived_at: string | Date | null;
      archived_by: string | null;
      archive_rationale: string | null;
    }>(sql, [productId.trim()]);
    return Object.freeze(result.rows.map((r) => this.mapInitiativeRow(r)));
  }

  async updateInitiative(initiative: Initiative): Promise<void> {
    await this.activeDb.query(
      `UPDATE initiatives
       SET name = $2,
           slug = $3,
           description = $4,
           lifecycle_state = $5,
           selected_repository_id = $6,
           updated_at = $7,
           archived_at = $8,
           archived_by = $9,
           archive_rationale = $10
       WHERE id = $1 AND product_id = $11;`,
      [
        initiative.id,
        initiative.name,
        initiative.slug,
        initiative.description ?? null,
        initiative.lifecycleState,
        initiative.selectedRepositoryId ?? null,
        initiative.updatedAt,
        initiative.archivedAt ?? null,
        initiative.archivedBy ?? null,
        initiative.archiveRationale ?? null,
        initiative.productId
      ]
    );
  }

  // --- REGISTERED REPOSITORIES ---

  private mapRegisteredRepositoryRow(row: {
    id: string;
    product_id: string;
    provider: string;
    repository_slug: string;
    external_repository_id: string | null;
    default_branch: string | null;
    visibility: string | null;
    access_mode: string;
    status: string;
    refresh_status: string;
    last_verified_at: string | Date | null;
    last_refreshed_at: string | Date | null;
    last_verified_commit_sha: string | null;
    last_observed_commit_sha: string | null;
    last_observed_issues_snapshot_hash: string | null;
    last_observed_pull_requests_snapshot_hash: string | null;
    last_staleness_checked_at: string | Date | null;
    last_refresh_error_code: string | null;
    last_refresh_error_message: string | null;
    registered_at: string | Date;
    registered_by: string;
    archived_at: string | Date | null;
    archived_by: string | null;
    archive_rationale: string | null;
  }): RegisteredRepository {
    const toIso = (val: string | Date): string => (val instanceof Date ? val.toISOString() : val);
    return createRegisteredRepository({
      id: createRegisteredRepositoryId(row.id),
      productId: createProductId(row.product_id),
      provider: row.provider as RepositoryProvider,
      repositorySlug: row.repository_slug,
      externalRepositoryId: row.external_repository_id ?? undefined,
      defaultBranch: row.default_branch ?? undefined,
      visibility: (row.visibility as RepositoryVisibility | null) ?? undefined,
      accessMode: 'read-only',
      status: row.status as RegisteredRepositoryStatus,
      refreshStatus: row.refresh_status as RepositoryRefreshStatus,
      lastVerifiedAt: row.last_verified_at ? createInstant(toIso(row.last_verified_at)) : undefined,
      lastRefreshedAt: row.last_refreshed_at
        ? createInstant(toIso(row.last_refreshed_at))
        : undefined,
      lastVerifiedCommitSha: row.last_verified_commit_sha ?? undefined,
      lastObservedCommitSha: row.last_observed_commit_sha ?? undefined,
      lastObservedIssuesSnapshotHash: row.last_observed_issues_snapshot_hash ?? undefined,
      lastObservedPullRequestsSnapshotHash:
        row.last_observed_pull_requests_snapshot_hash ?? undefined,
      lastStalenessCheckedAt: row.last_staleness_checked_at
        ? createInstant(toIso(row.last_staleness_checked_at))
        : undefined,
      lastRefreshErrorCode: row.last_refresh_error_code ?? undefined,
      lastRefreshErrorMessage: row.last_refresh_error_message ?? undefined,
      registeredAt: createInstant(toIso(row.registered_at)),
      registeredBy: createActorId(row.registered_by),
      archivedAt: row.archived_at ? createInstant(toIso(row.archived_at)) : undefined,
      archivedBy: row.archived_by ? createActorId(row.archived_by) : undefined,
      archiveRationale: row.archive_rationale ?? undefined
    });
  }

  async saveRegisteredRepository(repository: RegisteredRepository): Promise<void> {
    try {
      await this.activeDb.query(
        `INSERT INTO registered_repositories (
          id, product_id, provider, repository_slug, external_repository_id,
          default_branch, visibility, access_mode, status, refresh_status,
          last_verified_at, last_refreshed_at, last_verified_commit_sha,
          last_observed_commit_sha, last_observed_issues_snapshot_hash,
          last_observed_pull_requests_snapshot_hash, last_staleness_checked_at,
          last_refresh_error_code, last_refresh_error_message,
          registered_at, registered_by, archived_at, archived_by, archive_rationale
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24);`,
        [
          repository.id,
          repository.productId,
          repository.provider,
          repository.repositorySlug,
          repository.externalRepositoryId ?? null,
          repository.defaultBranch ?? null,
          repository.visibility ?? null,
          repository.accessMode,
          repository.status,
          repository.refreshStatus ?? 'PENDING',
          repository.lastVerifiedAt ?? null,
          repository.lastRefreshedAt ?? null,
          repository.lastVerifiedCommitSha ?? null,
          repository.lastObservedCommitSha ?? null,
          repository.lastObservedIssuesSnapshotHash ?? null,
          repository.lastObservedPullRequestsSnapshotHash ?? null,
          repository.lastStalenessCheckedAt ?? null,
          repository.lastRefreshErrorCode ?? null,
          repository.lastRefreshErrorMessage ?? null,
          repository.registeredAt,
          repository.registeredBy,
          repository.archivedAt ?? null,
          repository.archivedBy ?? null,
          repository.archiveRationale ?? null
        ]
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ImmutableRecordConflictError(
          `registered_repositories/${repository.id}`,
          `Registered repository '${repository.id}' or active slug '${repository.repositorySlug}' already exists`
        );
      }
      throw err;
    }
  }

  async getRegisteredRepository(
    id: RegisteredRepositoryId | string,
    productId?: ProductId | string
  ): Promise<RegisteredRepository | undefined> {
    assertSafeIdentifier(id, 'repositoryId');
    const params: unknown[] = [id.trim()];
    let sql = `SELECT * FROM registered_repositories WHERE id = $1`;
    if (productId !== undefined) {
      assertSafeIdentifier(productId, 'productId');
      sql += ` AND product_id = $2`;
      params.push(productId.trim());
    }
    const result = await this.activeDb.query<{
      id: string;
      product_id: string;
      provider: string;
      repository_slug: string;
      external_repository_id: string | null;
      default_branch: string | null;
      visibility: string | null;
      access_mode: string;
      status: string;
      refresh_status: string;
      last_verified_at: string | Date | null;
      last_refreshed_at: string | Date | null;
      last_verified_commit_sha: string | null;
      last_observed_commit_sha: string | null;
      last_observed_issues_snapshot_hash: string | null;
      last_observed_pull_requests_snapshot_hash: string | null;
      last_staleness_checked_at: string | Date | null;
      last_refresh_error_code: string | null;
      last_refresh_error_message: string | null;
      registered_at: string | Date;
      registered_by: string;
      archived_at: string | Date | null;
      archived_by: string | null;
      archive_rationale: string | null;
    }>(`${sql};`, params);
    if (result.rows.length === 0) return undefined;
    return this.mapRegisteredRepositoryRow(result.rows[0]);
  }

  async getRegisteredRepositoryBySlug(
    productId: ProductId | string,
    provider: RepositoryProvider,
    repositorySlug: string
  ): Promise<RegisteredRepository | undefined> {
    assertSafeIdentifier(productId, 'productId');
    const result = await this.activeDb.query<{
      id: string;
      product_id: string;
      provider: string;
      repository_slug: string;
      external_repository_id: string | null;
      default_branch: string | null;
      visibility: string | null;
      access_mode: string;
      status: string;
      refresh_status: string;
      last_verified_at: string | Date | null;
      last_refreshed_at: string | Date | null;
      last_verified_commit_sha: string | null;
      last_observed_commit_sha: string | null;
      last_observed_issues_snapshot_hash: string | null;
      last_observed_pull_requests_snapshot_hash: string | null;
      last_staleness_checked_at: string | Date | null;
      last_refresh_error_code: string | null;
      last_refresh_error_message: string | null;
      registered_at: string | Date;
      registered_by: string;
      archived_at: string | Date | null;
      archived_by: string | null;
      archive_rationale: string | null;
    }>(
      `SELECT * FROM registered_repositories
       WHERE product_id = $1 AND provider = $2 AND LOWER(repository_slug) = LOWER($3) AND status = 'ACTIVE';`,
      [productId.trim(), provider, repositorySlug.trim()]
    );
    if (result.rows.length === 0) return undefined;
    return this.mapRegisteredRepositoryRow(result.rows[0]);
  }

  async listRegisteredRepositories(
    productId: ProductId | string,
    options?: { readonly includeArchived?: boolean }
  ): Promise<readonly RegisteredRepository[]> {
    assertSafeIdentifier(productId, 'productId');
    const includeArchived = options?.includeArchived ?? false;
    const sql = includeArchived
      ? `SELECT * FROM registered_repositories WHERE product_id = $1 ORDER BY registered_at ASC, id ASC;`
      : `SELECT * FROM registered_repositories WHERE product_id = $1 AND status = 'ACTIVE' ORDER BY registered_at ASC, id ASC;`;
    const result = await this.activeDb.query<{
      id: string;
      product_id: string;
      provider: string;
      repository_slug: string;
      external_repository_id: string | null;
      default_branch: string | null;
      visibility: string | null;
      access_mode: string;
      status: string;
      refresh_status: string;
      last_verified_at: string | Date | null;
      last_refreshed_at: string | Date | null;
      last_verified_commit_sha: string | null;
      last_observed_commit_sha: string | null;
      last_observed_issues_snapshot_hash: string | null;
      last_observed_pull_requests_snapshot_hash: string | null;
      last_staleness_checked_at: string | Date | null;
      last_refresh_error_code: string | null;
      last_refresh_error_message: string | null;
      registered_at: string | Date;
      registered_by: string;
      archived_at: string | Date | null;
      archived_by: string | null;
      archive_rationale: string | null;
    }>(sql, [productId.trim()]);
    return Object.freeze(result.rows.map((r) => this.mapRegisteredRepositoryRow(r)));
  }

  async updateRegisteredRepository(repository: RegisteredRepository): Promise<void> {
    await this.activeDb.query(
      `UPDATE registered_repositories
       SET external_repository_id = $3,
           default_branch = $4,
           visibility = $5,
           status = $6,
           refresh_status = $7,
           last_verified_at = $8,
           last_refreshed_at = $9,
           last_verified_commit_sha = $10,
           last_observed_commit_sha = $11,
           last_observed_issues_snapshot_hash = $12,
           last_observed_pull_requests_snapshot_hash = $13,
           last_staleness_checked_at = $14,
           last_refresh_error_code = $15,
           last_refresh_error_message = $16,
           archived_at = $17,
           archived_by = $18,
           archive_rationale = $19
       WHERE id = $1 AND product_id = $2;`,
      [
        repository.id,
        repository.productId,
        repository.externalRepositoryId ?? null,
        repository.defaultBranch ?? null,
        repository.visibility ?? null,
        repository.status,
        repository.refreshStatus ?? 'PENDING',
        repository.lastVerifiedAt ?? null,
        repository.lastRefreshedAt ?? null,
        repository.lastVerifiedCommitSha ?? null,
        repository.lastObservedCommitSha ?? null,
        repository.lastObservedIssuesSnapshotHash ?? null,
        repository.lastObservedPullRequestsSnapshotHash ?? null,
        repository.lastStalenessCheckedAt ?? null,
        repository.lastRefreshErrorCode ?? null,
        repository.lastRefreshErrorMessage ?? null,
        repository.archivedAt ?? null,
        repository.archivedBy ?? null,
        repository.archiveRationale ?? null
      ]
    );
  }

  // --- REPOSITORY CONTEXT SNAPSHOTS (WRITE-ONCE IMMUTABLE) ---

  private mapRepositoryContextSnapshotRow(row: {
    id: string;
    product_id: string;
    repository_id: string;
    provider: string;
    repository_slug: string;
    branch: string;
    commit_sha: string;
    sequence_number: number;
    previous_snapshot_id: string | null;
    captured_at: string | Date;
    captured_by: string;
    manifest_digest: string;
    payload_json:
      | string
      | {
          manifest: RepositorySnapshotManifest;
          capabilityMap: RepositoryCapabilityMap;
          designEvidence: RepositoryDesignEvidence;
        };
  }): RepositoryContextSnapshot {
    const toIso = (val: string | Date): string => (val instanceof Date ? val.toISOString() : val);
    const payload =
      typeof row.payload_json === 'string'
        ? (JSON.parse(row.payload_json) as {
            manifest: RepositorySnapshotManifest;
            capabilityMap: RepositoryCapabilityMap;
            designEvidence: RepositoryDesignEvidence;
          })
        : row.payload_json;
    return createRepositoryContextSnapshot({
      id: createRepositorySnapshotId(row.id),
      productId: createProductId(row.product_id),
      repositoryId: createRegisteredRepositoryId(row.repository_id),
      provider: row.provider as RepositoryProvider,
      repositorySlug: row.repository_slug,
      branch: row.branch,
      commitSha: row.commit_sha,
      sequenceNumber: Number(row.sequence_number),
      ...(row.previous_snapshot_id !== null
        ? { previousSnapshotId: createRepositorySnapshotId(row.previous_snapshot_id) }
        : {}),
      capturedAt: createInstant(toIso(row.captured_at)),
      capturedBy: createActorId(row.captured_by),
      manifestDigest: row.manifest_digest,
      manifest: payload.manifest,
      capabilityMap: payload.capabilityMap,
      designEvidence: payload.designEvidence
    });
  }

  async saveRepositoryContextSnapshot(snapshot: RepositoryContextSnapshot): Promise<void> {
    try {
      await this.activeDb.query(
        `INSERT INTO repository_context_snapshots (
          id, product_id, repository_id, provider, repository_slug, branch,
          commit_sha, sequence_number, previous_snapshot_id, captured_at, captured_by,
          manifest_digest, completeness, design_evidence_status, analysis_mode, payload_json
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb);`,
        [
          snapshot.id,
          snapshot.productId,
          snapshot.repositoryId,
          snapshot.provider,
          snapshot.repositorySlug,
          snapshot.branch,
          snapshot.commitSha,
          snapshot.sequenceNumber,
          snapshot.previousSnapshotId ?? null,
          snapshot.capturedAt,
          snapshot.capturedBy,
          snapshot.manifestDigest,
          snapshot.manifest.completeness,
          snapshot.designEvidence.status,
          snapshot.manifest.modelMetadata.analysisMode,
          JSON.stringify({
            manifest: snapshot.manifest,
            capabilityMap: snapshot.capabilityMap,
            designEvidence: snapshot.designEvidence
          })
        ]
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ImmutableRecordConflictError(
          `repository_context_snapshots/${snapshot.id}`,
          `Repository context snapshot '${snapshot.id}' or sequence ${snapshot.sequenceNumber} already exists`
        );
      }
      throw err;
    }
  }

  async getRepositoryContextSnapshot(
    id: RepositorySnapshotId | string,
    productId?: ProductId | string
  ): Promise<RepositoryContextSnapshot | undefined> {
    assertSafeIdentifier(id, 'snapshotId');
    const params: unknown[] = [id.trim()];
    let sql = `SELECT * FROM repository_context_snapshots WHERE id = $1`;
    if (productId !== undefined) {
      assertSafeIdentifier(productId, 'productId');
      sql += ` AND product_id = $2`;
      params.push(productId.trim());
    }
    const result = await this.activeDb.query<{
      id: string;
      product_id: string;
      repository_id: string;
      provider: string;
      repository_slug: string;
      branch: string;
      commit_sha: string;
      sequence_number: number;
      previous_snapshot_id: string | null;
      captured_at: string | Date;
      captured_by: string;
      manifest_digest: string;
      payload_json:
        | string
        | {
            manifest: RepositorySnapshotManifest;
            capabilityMap: RepositoryCapabilityMap;
            designEvidence: RepositoryDesignEvidence;
          };
    }>(`${sql};`, params);
    if (result.rows.length === 0) return undefined;
    return this.mapRepositoryContextSnapshotRow(result.rows[0]);
  }

  async listRepositoryContextSnapshots(
    productId: ProductId | string,
    repositoryId: RegisteredRepositoryId | string
  ): Promise<readonly RepositoryContextSnapshot[]> {
    assertSafeIdentifier(productId, 'productId');
    assertSafeIdentifier(repositoryId, 'repositoryId');
    const result = await this.activeDb.query<{
      id: string;
      product_id: string;
      repository_id: string;
      provider: string;
      repository_slug: string;
      branch: string;
      commit_sha: string;
      sequence_number: number;
      previous_snapshot_id: string | null;
      captured_at: string | Date;
      captured_by: string;
      manifest_digest: string;
      payload_json:
        | string
        | {
            manifest: RepositorySnapshotManifest;
            capabilityMap: RepositoryCapabilityMap;
            designEvidence: RepositoryDesignEvidence;
          };
    }>(
      `SELECT * FROM repository_context_snapshots
       WHERE product_id = $1 AND repository_id = $2
       ORDER BY sequence_number DESC;`,
      [productId.trim(), repositoryId.trim()]
    );
    return Object.freeze(result.rows.map((r) => this.mapRepositoryContextSnapshotRow(r)));
  }

  // --- CONTEXT MANIFESTS ---

  async saveContextManifest(manifest: ContextManifest): Promise<void> {
    const initiativeId = manifest.scope.kind === 'initiative' ? manifest.scope.initiativeId : null;
    try {
      await this.activeDb.query(
        `INSERT INTO context_manifests (
          id, product_id, initiative_id, scope_kind, operation_type, context_hash,
          completeness, total_included_bytes, created_at, created_by, payload_json
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb);`,
        [
          manifest.id,
          manifest.productId,
          initiativeId,
          manifest.scope.kind,
          manifest.operationType,
          manifest.contextHash,
          manifest.completeness,
          manifest.totalIncludedBytes,
          manifest.createdAt,
          manifest.createdBy,
          JSON.stringify(manifest)
        ]
      );
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ImmutableRecordConflictError(
          `context_manifests/${manifest.id}`,
          `Context manifest '${manifest.id}' already exists`
        );
      }
      throw error;
    }
  }

  async getContextManifest(
    id: ContextManifestId | string,
    productId: ProductId | string
  ): Promise<ContextManifest | undefined> {
    assertSafeIdentifier(id, 'contextManifestId');
    assertSafeIdentifier(productId, 'productId');
    const result = await this.activeDb.query<{ payload_json: string | ContextManifest }>(
      `SELECT payload_json FROM context_manifests WHERE id = $1 AND product_id = $2;`,
      [id.trim(), productId.trim()]
    );
    const row = result.rows[0];
    if (!row) return undefined;
    const raw =
      typeof row.payload_json === 'string'
        ? (JSON.parse(row.payload_json) as ContextManifest)
        : row.payload_json;
    return createContextManifest(raw);
  }

  async listContextManifests(
    productId: ProductId | string,
    filter?: ListContextManifestsFilter
  ): Promise<readonly ContextManifest[]> {
    assertSafeIdentifier(productId, 'productId');
    const params: unknown[] = [productId.trim()];
    const conditions: string[] = ['product_id = $1'];
    if (filter?.initiativeId !== undefined) {
      params.push(String(filter.initiativeId).trim());
      conditions.push(`initiative_id = $${params.length}`);
    }
    if (filter?.operationType !== undefined) {
      params.push(filter.operationType);
      conditions.push(`operation_type = $${params.length}`);
    }
    let sql = `SELECT payload_json FROM context_manifests WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC`;
    if (filter?.limit !== undefined && filter.limit > 0) {
      params.push(filter.limit);
      sql += ` LIMIT $${params.length}`;
    }
    const result = await this.activeDb.query<{ payload_json: string | ContextManifest }>(
      sql,
      params
    );
    return Object.freeze(
      result.rows.map((row) => {
        const raw =
          typeof row.payload_json === 'string'
            ? (JSON.parse(row.payload_json) as ContextManifest)
            : row.payload_json;
        return createContextManifest(raw);
      })
    );
  }

  async getLatestRepositoryContextSnapshot(
    productId: ProductId | string,
    repositoryId: RegisteredRepositoryId | string
  ): Promise<RepositoryContextSnapshot | undefined> {
    assertSafeIdentifier(productId, 'productId');
    assertSafeIdentifier(repositoryId, 'repositoryId');
    const result = await this.activeDb.query<{
      id: string;
      product_id: string;
      repository_id: string;
      provider: string;
      repository_slug: string;
      branch: string;
      commit_sha: string;
      sequence_number: number;
      previous_snapshot_id: string | null;
      captured_at: string | Date;
      captured_by: string;
      manifest_digest: string;
      payload_json:
        | string
        | {
            manifest: RepositorySnapshotManifest;
            capabilityMap: RepositoryCapabilityMap;
            designEvidence: RepositoryDesignEvidence;
          };
    }>(
      `SELECT * FROM repository_context_snapshots
       WHERE product_id = $1 AND repository_id = $2
       ORDER BY sequence_number DESC
       LIMIT 1;`,
      [productId.trim(), repositoryId.trim()]
    );
    if (result.rows.length === 0) return undefined;
    return this.mapRepositoryContextSnapshotRow(result.rows[0]);
  }

  // --- SCOPED BINARY OBJECTS ---

  private mapScopedBinaryObjectRow(row: {
    id: string;
    product_id: string;
    initiative_id: string | null;
    scope_kind: string;
    object_key: string;
    original_path: string;
    mime_type: string;
    byte_count: number | string;
    content_hash: string;
    artifact_kind: string | null;
    source_revision_id: string | null;
    metadata: string | Record<string, unknown> | null;
    created_at: string | Date;
    created_by: string;
  }): ScopedBinaryObjectRecord {
    const parsedMeta =
      typeof row.metadata === 'string' ? JSON.parse(row.metadata) : (row.metadata ?? undefined);
    return Object.freeze({
      id: row.id,
      productId: createProductId(row.product_id),
      ...(row.initiative_id ? { initiativeId: createInitiativeId(row.initiative_id) } : {}),
      scopeKind: row.scope_kind as 'product' | 'initiative',
      objectKey: row.object_key,
      originalPath: row.original_path,
      mimeType: row.mime_type as DesignEvidenceMimeType,
      byteCount: Number(row.byte_count),
      contentHash: row.content_hash,
      ...(row.artifact_kind ? { artifactKind: row.artifact_kind as DesignArtifactKind } : {}),
      ...(row.source_revision_id
        ? { sourceRevisionId: createSourceRevisionId(row.source_revision_id) }
        : {}),
      ...(parsedMeta && Object.keys(parsedMeta).length > 0 ? { metadata: parsedMeta } : {}),
      createdAt: createInstant(
        row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at
      ),
      createdBy: createActorId(row.created_by)
    });
  }

  async saveScopedBinaryObject(
    input: SaveScopedBinaryObjectInput
  ): Promise<ScopedBinaryObjectRecord> {
    const { record, content } = input;
    validateScopedBinaryObjectRecordAndContent(record, content);

    const scope: PlanningScope =
      record.scopeKind === 'initiative'
        ? columnsToInitiativeScope(record.productId, record.initiativeId)
        : columnsToPlanningScope(record.productId, null, 'product');

    return this.activeDb.transaction(async (tx) => {
      if (record.sourceRevisionId) {
        const srcRes = await tx.query<{
          product_id: string;
          initiative_id: string | null;
          scope_kind: string;
        }>(`SELECT product_id, initiative_id, scope_kind FROM source_revisions WHERE id = $1;`, [
          record.sourceRevisionId
        ]);
        if (srcRes.rows.length === 0) {
          throw new CrossScopeOwnershipError(
            `Referenced sourceRevisionId '${record.sourceRevisionId}' does not exist`
          );
        }
        const srcScope = columnsToPlanningScope(
          srcRes.rows[0].product_id,
          srcRes.rows[0].initiative_id,
          srcRes.rows[0].scope_kind
        );
        if (!isPlanningScopeVisible(srcScope, scope)) {
          throw new CrossScopeOwnershipError(
            `SourceRevision '${record.sourceRevisionId}' is not visible to binary object scope '${record.productId}'`
          );
        }
      }

      await this.objectStore.putObject(record.objectKey, content, {
        contentType: record.mimeType,
        contentHash: record.contentHash
      });

      try {
        await tx.query(
          `INSERT INTO scoped_binary_objects (
            id, product_id, initiative_id, scope_kind, object_key, original_path,
            mime_type, byte_count, content_hash, artifact_kind, source_revision_id,
            metadata, created_at, created_by
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14);`,
          [
            record.id,
            record.productId,
            record.initiativeId ?? null,
            record.scopeKind,
            record.objectKey,
            record.originalPath,
            record.mimeType,
            record.byteCount,
            record.contentHash,
            record.artifactKind ?? null,
            record.sourceRevisionId ?? null,
            JSON.stringify(record.metadata ?? {}),
            record.createdAt,
            record.createdBy
          ]
        );
      } catch (err) {
        if (isDuplicateKeyError(err)) {
          throw new ImmutableRecordConflictError(
            `scoped-binary-objects/${record.id}`,
            `Scoped binary object '${record.id}' or objectKey '${record.objectKey}' already exists`
          );
        }
        throw err;
      }

      return record;
    });
  }

  async findScopedBinaryObjectByKey(
    objectKey: string,
    scope: PlanningScope
  ): Promise<ScopedBinaryObjectRecord | undefined> {
    if (typeof objectKey !== 'string' || objectKey.trim().length === 0) {
      return undefined;
    }
    const validatedScope = validatePlanningScope(scope);
    const cond = this.buildPlanningScopeCondition(validatedScope, 2);
    const result = await this.activeDb.query<{
      id: string;
      product_id: string;
      initiative_id: string | null;
      scope_kind: string;
      object_key: string;
      original_path: string;
      mime_type: string;
      byte_count: number | string;
      content_hash: string;
      artifact_kind: string | null;
      source_revision_id: string | null;
      metadata: string | Record<string, unknown> | null;
      created_at: string | Date;
      created_by: string;
    }>(`SELECT * FROM scoped_binary_objects WHERE object_key = $1 AND ${cond.clause};`, [
      objectKey.trim(),
      ...cond.params
    ]);
    if (result.rows.length === 0) return undefined;
    return this.mapScopedBinaryObjectRow(result.rows[0]);
  }

  async getScopedBinaryObject(
    id: string,
    scope: PlanningScope
  ): Promise<ScopedBinaryObjectRecord | undefined> {
    assertSafeIdentifier(id, 'binaryObjectId');
    const validatedScope = validatePlanningScope(scope);
    const cond = this.buildPlanningScopeCondition(validatedScope, 2);
    const result = await this.activeDb.query<{
      id: string;
      product_id: string;
      initiative_id: string | null;
      scope_kind: string;
      object_key: string;
      original_path: string;
      mime_type: string;
      byte_count: number | string;
      content_hash: string;
      artifact_kind: string | null;
      source_revision_id: string | null;
      metadata: string | Record<string, unknown> | null;
      created_at: string | Date;
      created_by: string;
    }>(`SELECT * FROM scoped_binary_objects WHERE id = $1 AND ${cond.clause};`, [
      id.trim(),
      ...cond.params
    ]);
    if (result.rows.length === 0) return undefined;
    return this.mapScopedBinaryObjectRow(result.rows[0]);
  }

  async getScopedBinaryObjectContent(
    id: string,
    scope: PlanningScope
  ): Promise<
    { readonly record: ScopedBinaryObjectRecord; readonly content: Uint8Array } | undefined
  > {
    const record = await this.getScopedBinaryObject(id, scope);
    if (!record) return undefined;
    const content = await this.objectStore.getObject(record.objectKey);
    if (!content) {
      throw new InvalidScopeError(
        `Missing backing binary blob at '${record.objectKey}' for scoped binary object '${record.id}'`
      );
    }
    const measuredHash = createHash('sha256').update(content).digest('hex');
    if (content.byteLength !== record.byteCount || measuredHash !== record.contentHash) {
      throw new InvalidScopeError(
        `Integrity check failed for scoped binary object '${record.id}' at '${record.objectKey}'`
      );
    }
    return { record, content };
  }

  async listScopedBinaryObjects(
    scope: PlanningScope
  ): Promise<readonly ScopedBinaryObjectRecord[]> {
    const validatedScope = validatePlanningScope(scope);
    const cond = this.buildPlanningScopeCondition(validatedScope, 1);
    const result = await this.activeDb.query<{
      id: string;
      product_id: string;
      initiative_id: string | null;
      scope_kind: string;
      object_key: string;
      original_path: string;
      mime_type: string;
      byte_count: number | string;
      content_hash: string;
      artifact_kind: string | null;
      source_revision_id: string | null;
      metadata: string | Record<string, unknown> | null;
      created_at: string | Date;
      created_by: string;
    }>(
      `SELECT * FROM scoped_binary_objects WHERE ${cond.clause} ORDER BY created_at ASC, id ASC;`,
      [...cond.params]
    );
    return Object.freeze(result.rows.map((r) => this.mapScopedBinaryObjectRow(r)));
  }

  // --- LEGACY MIGRATION ---

  async listLegacyEntityIds(sourceScope: PlanningScope): Promise<readonly string[]> {
    const validated = validatePlanningScope(sourceScope);
    if (validated.productId !== LEGACY_PRODUCT_ID) {
      throw new InvalidScopeError('listLegacyEntityIds requires a reserved legacy sourceScope');
    }
    const ids = new Set<string>();
    const addIds = async (sql: string, params: readonly unknown[]) => {
      const res = await this.activeDb.query<{ id: string }>(sql, [...params]);
      for (const row of res.rows) ids.add(row.id);
    };

    await addIds(`SELECT id FROM sources WHERE product_id = $1 AND scope_kind = 'product'`, [
      LEGACY_PRODUCT_ID
    ]);
    await addIds(
      `SELECT id FROM source_revisions WHERE product_id = $1 AND scope_kind = 'product'`,
      [LEGACY_PRODUCT_ID]
    );
    await addIds(
      `SELECT id FROM policy_constraints WHERE product_id = $1 AND scope_kind = 'product'`,
      [LEGACY_PRODUCT_ID]
    );
    await addIds(
      `SELECT id FROM policy_constraint_revisions WHERE product_id = $1 AND scope_kind = 'product'`,
      [LEGACY_PRODUCT_ID]
    );
    await addIds(
      `SELECT id FROM scoped_binary_objects WHERE product_id = $1 AND scope_kind = 'product'`,
      [LEGACY_PRODUCT_ID]
    );

    if (validated.kind === 'initiative') {
      const initTables = [
        'sources',
        'source_revisions',
        'policy_constraints',
        'policy_constraint_revisions',
        'requirements',
        'requirement_revisions',
        'candidate_findings',
        'reconciliation_records',
        'baselines',
        'engineering_decisions',
        'projections',
        'stories',
        'backlog_export_mappings',
        'backlog_export_history',
        'scoped_binary_objects'
      ];
      for (const table of initTables) {
        await addIds(`SELECT id FROM ${table} WHERE product_id = $1 AND initiative_id = $2`, [
          LEGACY_PRODUCT_ID,
          LEGACY_INITIATIVE_ID
        ]);
      }
    }

    return Object.freeze(Array.from(ids));
  }

  async migrateLegacyRecordsToScope(
    plan: LegacyScopeMigrationPlan
  ): Promise<LegacyMigrationCounts> {
    const validatedPlan = validateLegacyScopeMigration(plan);
    const selectedSet = new Set(validatedPlan.preservedEntityIds);

    return this.activeDb.transaction(async (tx) => {
      const targetProdRes = await tx.query<{
        id: string;
        lifecycle_state: string;
        is_legacy: boolean;
      }>(`SELECT id, lifecycle_state, is_legacy FROM products WHERE id = $1;`, [
        validatedPlan.targetProduct.id
      ]);
      if (targetProdRes.rows.length === 0) {
        throw new InvalidScopeError(
          `Target product '${validatedPlan.targetProduct.id}' does not exist`
        );
      }
      if (targetProdRes.rows[0].is_legacy || targetProdRes.rows[0].lifecycle_state !== 'ACTIVE') {
        throw new InvalidScopeError(
          `Target product '${validatedPlan.targetProduct.id}' must be ACTIVE and non-legacy`
        );
      }

      if (validatedPlan.targetInitiative) {
        const targetInitRes = await tx.query<{
          id: string;
          product_id: string;
          lifecycle_state: string;
          is_legacy: boolean;
        }>(`SELECT id, product_id, lifecycle_state, is_legacy FROM initiatives WHERE id = $1;`, [
          validatedPlan.targetInitiative.id
        ]);
        if (targetInitRes.rows.length === 0) {
          throw new InvalidScopeError(
            `Target initiative '${validatedPlan.targetInitiative.id}' does not exist`
          );
        }
        if (targetInitRes.rows[0].product_id !== validatedPlan.targetProduct.id) {
          throw new CrossScopeOwnershipError(
            `Target initiative '${validatedPlan.targetInitiative.id}' does not belong to product '${validatedPlan.targetProduct.id}'`
          );
        }
        if (
          targetInitRes.rows[0].is_legacy ||
          targetInitRes.rows[0].lifecycle_state === 'ARCHIVED'
        ) {
          throw new InvalidScopeError(
            `Target initiative '${validatedPlan.targetInitiative.id}' must not be archived or legacy`
          );
        }
      }

      const parseJsonArray = (val: unknown): string[] => {
        if (Array.isArray(val)) return val.map(String);
        if (typeof val === 'string') {
          try {
            const parsed = JSON.parse(val);
            return Array.isArray(parsed) ? parsed.map(String) : [];
          } catch {
            return [];
          }
        }
        return [];
      };

      const requireSelected = (depId: string | null | undefined, context: string) => {
        if (depId && !selectedSet.has(depId)) {
          throw new InvalidScopeError(
            `Legacy migration referential closure failed: ${context} references '${depId}' which is missing from preservedEntityIds`
          );
        }
      };

      // Load legacy product-scope & initiative-scope records for closure validation
      const legacySources = (
        await tx.query<{ id: string }>(`SELECT id FROM sources WHERE product_id = $1`, [
          LEGACY_PRODUCT_ID
        ])
      ).rows;
      const legacySourceRevs = (
        await tx.query<{ id: string; source_id: string; supersedes: string | null }>(
          `SELECT id, source_id, supersedes FROM source_revisions WHERE product_id = $1`,
          [LEGACY_PRODUCT_ID]
        )
      ).rows;
      const legacyPolicyConstraints = (
        await tx.query<{ id: string }>(`SELECT id FROM policy_constraints WHERE product_id = $1`, [
          LEGACY_PRODUCT_ID
        ])
      ).rows;
      const legacyPolicyRevs = (
        await tx.query<{ id: string; policy_constraint_id: string; supersedes: string | null }>(
          `SELECT id, policy_constraint_id, supersedes FROM policy_constraint_revisions WHERE product_id = $1`,
          [LEGACY_PRODUCT_ID]
        )
      ).rows;
      const legacyBinaryObjects = (
        await tx.query<{
          id: string;
          product_id: string;
          initiative_id: string | null;
          scope_kind: string;
          object_key: string;
          original_path: string;
          mime_type: string;
          byte_count: number | string;
          content_hash: string;
          artifact_kind: string | null;
          source_revision_id: string | null;
          metadata: string | Record<string, unknown> | null;
          created_at: string | Date;
          created_by: string;
        }>(`SELECT * FROM scoped_binary_objects WHERE product_id = $1`, [LEGACY_PRODUCT_ID])
      ).rows;

      const legacySourceIds = new Set(legacySources.map((r) => r.id));
      const legacySourceRevIds = new Set(legacySourceRevs.map((r) => r.id));
      const legacyPolicyIds = new Set(legacyPolicyConstraints.map((r) => r.id));
      const legacyPolicyRevIds = new Set(legacyPolicyRevs.map((r) => r.id));

      for (const sr of legacySourceRevs) {
        if (selectedSet.has(sr.id)) {
          if (legacySourceIds.has(sr.source_id))
            requireSelected(sr.source_id, `source_revision ${sr.id}`);
          if (sr.supersedes && legacySourceRevIds.has(sr.supersedes)) {
            requireSelected(sr.supersedes, `source_revision ${sr.id} supersedes`);
          }
        } else if (selectedSet.has(sr.source_id)) {
          requireSelected(sr.id, `source ${sr.source_id}`);
        }
      }

      for (const pr of legacyPolicyRevs) {
        if (selectedSet.has(pr.id)) {
          if (legacyPolicyIds.has(pr.policy_constraint_id)) {
            requireSelected(pr.policy_constraint_id, `policy_constraint_revision ${pr.id}`);
          }
          if (pr.supersedes && legacyPolicyRevIds.has(pr.supersedes)) {
            requireSelected(pr.supersedes, `policy_constraint_revision ${pr.id} supersedes`);
          }
        } else if (selectedSet.has(pr.policy_constraint_id)) {
          requireSelected(pr.id, `policy_constraint ${pr.policy_constraint_id}`);
        }
      }

      for (const bo of legacyBinaryObjects) {
        if (
          selectedSet.has(bo.id) &&
          bo.source_revision_id &&
          legacySourceRevIds.has(bo.source_revision_id)
        ) {
          requireSelected(bo.source_revision_id, `scoped_binary_object ${bo.id}`);
        }
      }

      const legacyReqs = (
        await tx.query<{ id: string }>(
          `SELECT id FROM requirements WHERE product_id = $1 AND initiative_id = $2`,
          [LEGACY_PRODUCT_ID, LEGACY_INITIATIVE_ID]
        )
      ).rows;
      const legacyReqRevs = (
        await tx.query<{
          id: string;
          requirement_id: string;
          evidence: unknown;
          baseline_id: string | null;
          originating_projection_id: string | null;
          supersedes: string | null;
        }>(
          `SELECT id, requirement_id, evidence, baseline_id, originating_projection_id, supersedes FROM requirement_revisions WHERE product_id = $1 AND initiative_id = $2`,
          [LEGACY_PRODUCT_ID, LEGACY_INITIATIVE_ID]
        )
      ).rows;
      const legacyFindings = (
        await tx.query<{
          id: string;
          affected_requirement_revisions: unknown;
          evidence: unknown;
          baseline_id: string | null;
          originating_projection_id: string | null;
        }>(
          `SELECT id, affected_requirement_revisions, evidence, baseline_id, originating_projection_id FROM candidate_findings WHERE product_id = $1 AND initiative_id = $2`,
          [LEGACY_PRODUCT_ID, LEGACY_INITIATIVE_ID]
        )
      ).rows;
      const legacyRecs = (
        await tx.query<{
          id: string;
          entity_type: string;
          entity_id: string;
          requirement_revision_id: string | null;
        }>(
          `SELECT id, entity_type, entity_id, requirement_revision_id FROM reconciliation_records WHERE product_id = $1 AND initiative_id = $2`,
          [LEGACY_PRODUCT_ID, LEGACY_INITIATIVE_ID]
        )
      ).rows;
      const legacyBaselines = (
        await tx.query<{
          id: string;
          requirement_revisions: unknown;
          policy_constraint_revisions: unknown;
        }>(
          `SELECT id, requirement_revisions, policy_constraint_revisions FROM baselines WHERE product_id = $1 AND initiative_id = $2`,
          [LEGACY_PRODUCT_ID, LEGACY_INITIATIVE_ID]
        )
      ).rows;
      const legacyDecisions = (
        await tx.query<{
          id: string;
          baseline_id: string;
          requirement_revision_ids: unknown;
          policy_constraint_revision_ids: unknown;
          supersedes: string | null;
        }>(
          `SELECT id, baseline_id, requirement_revision_ids, policy_constraint_revision_ids, supersedes FROM engineering_decisions WHERE product_id = $1 AND initiative_id = $2`,
          [LEGACY_PRODUCT_ID, LEGACY_INITIATIVE_ID]
        )
      ).rows;
      const legacyProjections = (
        await tx.query<{
          id: string;
          baseline_id: string;
          requirement_revision_ids: unknown;
          policy_constraint_revision_ids: unknown;
          engineering_decision_ids: unknown;
        }>(
          `SELECT id, baseline_id, requirement_revision_ids, policy_constraint_revision_ids, engineering_decision_ids FROM projections WHERE product_id = $1 AND initiative_id = $2`,
          [LEGACY_PRODUCT_ID, LEGACY_INITIATIVE_ID]
        )
      ).rows;
      const legacyStories = (
        await tx.query<{
          id: string;
          baseline_id: string;
          projection_id: string;
          requirement_revision_ids: unknown;
          policy_constraint_revision_ids: unknown;
          dependencies: unknown;
        }>(
          `SELECT id, baseline_id, projection_id, requirement_revision_ids, policy_constraint_revision_ids, dependencies FROM stories WHERE product_id = $1 AND initiative_id = $2`,
          [LEGACY_PRODUCT_ID, LEGACY_INITIATIVE_ID]
        )
      ).rows;
      const legacyMappings = (
        await tx.query<{
          id: string;
          story_id: string;
          baseline_id: string;
          requirement_revision_ids: unknown;
          policy_constraint_revision_ids: unknown;
        }>(
          `SELECT id, story_id, baseline_id, requirement_revision_ids, policy_constraint_revision_ids FROM backlog_export_mappings WHERE product_id = $1 AND initiative_id = $2`,
          [LEGACY_PRODUCT_ID, LEGACY_INITIATIVE_ID]
        )
      ).rows;
      const legacyHistory = (
        await tx.query<{
          id: string;
          mapping_id: string;
          baseline_id: string;
          story_id: string;
        }>(
          `SELECT id, mapping_id, baseline_id, story_id FROM backlog_export_history WHERE product_id = $1 AND initiative_id = $2`,
          [LEGACY_PRODUCT_ID, LEGACY_INITIATIVE_ID]
        )
      ).rows;

      const legacyReqIds = new Set(legacyReqs.map((r) => r.id));
      const legacyReqRevIds = new Set(legacyReqRevs.map((r) => r.id));
      const legacyFindingIds = new Set(legacyFindings.map((r) => r.id));
      const legacyBaselineIds = new Set(legacyBaselines.map((r) => r.id));
      const legacyDecisionIds = new Set(legacyDecisions.map((r) => r.id));
      const legacyProjectionIds = new Set(legacyProjections.map((r) => r.id));
      const legacyStoryIds = new Set(legacyStories.map((r) => r.id));
      const legacyMappingIds = new Set(legacyMappings.map((r) => r.id));

      const parseEvidenceSourceRevIds = (evRaw: unknown): string[] => {
        const arr = typeof evRaw === 'string' ? JSON.parse(evRaw) : evRaw;
        if (!Array.isArray(arr)) return [];
        return arr
          .map((e) =>
            e && typeof e === 'object'
              ? (e as { sourceRevisionId?: string }).sourceRevisionId
              : undefined
          )
          .filter((id): id is string => typeof id === 'string');
      };

      if (validatedPlan.sourceScope.kind === 'product') {
        // Ensure no remaining legacy initiative entity references a migrating product-scope revision
        const checkNotReferenced = (id: string, context: string) => {
          if (selectedSet.has(id)) {
            throw new InvalidScopeError(
              `Cannot migrate product-scope '${id}' without initiative-scope migration: referenced by ${context}`
            );
          }
        };
        for (const rr of legacyReqRevs) {
          for (const srId of parseEvidenceSourceRevIds(rr.evidence)) {
            checkNotReferenced(srId, `requirement_revision ${rr.id}`);
          }
        }
        for (const f of legacyFindings) {
          for (const srId of parseEvidenceSourceRevIds(f.evidence)) {
            checkNotReferenced(srId, `candidate_finding ${f.id}`);
          }
        }
        for (const b of legacyBaselines) {
          for (const polId of parseJsonArray(b.policy_constraint_revisions)) {
            checkNotReferenced(polId, `baseline ${b.id}`);
          }
        }
      } else {
        // Initiative-scope migration: validate full referential closure across all selected records
        for (const rr of legacyReqRevs) {
          if (selectedSet.has(rr.id)) {
            if (legacyReqIds.has(rr.requirement_id)) {
              requireSelected(rr.requirement_id, `requirement_revision ${rr.id}`);
            }
            if (rr.supersedes && legacyReqRevIds.has(rr.supersedes)) {
              requireSelected(rr.supersedes, `requirement_revision ${rr.id} supersedes`);
            }
            if (rr.baseline_id && legacyBaselineIds.has(rr.baseline_id)) {
              requireSelected(rr.baseline_id, `requirement_revision ${rr.id} baseline`);
            }
            if (
              rr.originating_projection_id &&
              legacyProjectionIds.has(rr.originating_projection_id)
            ) {
              requireSelected(
                rr.originating_projection_id,
                `requirement_revision ${rr.id} projection`
              );
            }
            for (const srId of parseEvidenceSourceRevIds(rr.evidence)) {
              if (legacySourceRevIds.has(srId)) {
                requireSelected(srId, `requirement_revision ${rr.id} evidence`);
              }
            }
          } else if (selectedSet.has(rr.requirement_id)) {
            requireSelected(rr.id, `requirement ${rr.requirement_id}`);
          }
        }

        for (const f of legacyFindings) {
          if (selectedSet.has(f.id)) {
            for (const rrId of parseJsonArray(f.affected_requirement_revisions)) {
              if (legacyReqRevIds.has(rrId)) {
                requireSelected(rrId, `candidate_finding ${f.id} affected_requirement_revision`);
              }
            }
            for (const srId of parseEvidenceSourceRevIds(f.evidence)) {
              if (legacySourceRevIds.has(srId)) {
                requireSelected(srId, `candidate_finding ${f.id} evidence`);
              }
            }
            if (f.baseline_id && legacyBaselineIds.has(f.baseline_id)) {
              requireSelected(f.baseline_id, `candidate_finding ${f.id} baseline`);
            }
            if (
              f.originating_projection_id &&
              legacyProjectionIds.has(f.originating_projection_id)
            ) {
              requireSelected(f.originating_projection_id, `candidate_finding ${f.id} projection`);
            }
          }
        }

        for (const rec of legacyRecs) {
          if (selectedSet.has(rec.id)) {
            if (rec.entity_type === 'requirement' && legacyReqIds.has(rec.entity_id)) {
              requireSelected(rec.entity_id, `reconciliation_record ${rec.id}`);
            }
            if (rec.entity_type === 'finding' && legacyFindingIds.has(rec.entity_id)) {
              requireSelected(rec.entity_id, `reconciliation_record ${rec.id}`);
            }
            if (rec.requirement_revision_id && legacyReqRevIds.has(rec.requirement_revision_id)) {
              requireSelected(rec.requirement_revision_id, `reconciliation_record ${rec.id}`);
            }
          } else if (
            (rec.entity_type === 'requirement' && selectedSet.has(rec.entity_id)) ||
            (rec.entity_type === 'finding' && selectedSet.has(rec.entity_id))
          ) {
            requireSelected(rec.id, `reconciliation history for ${rec.entity_id}`);
          }
        }

        for (const b of legacyBaselines) {
          if (selectedSet.has(b.id)) {
            for (const rrId of parseJsonArray(b.requirement_revisions)) {
              if (legacyReqRevIds.has(rrId)) requireSelected(rrId, `baseline ${b.id}`);
            }
            for (const polId of parseJsonArray(b.policy_constraint_revisions)) {
              if (legacyPolicyRevIds.has(polId)) requireSelected(polId, `baseline ${b.id}`);
            }
          }
        }

        for (const ed of legacyDecisions) {
          if (selectedSet.has(ed.id)) {
            if (legacyBaselineIds.has(ed.baseline_id)) {
              requireSelected(ed.baseline_id, `engineering_decision ${ed.id}`);
            }
            for (const rrId of parseJsonArray(ed.requirement_revision_ids)) {
              if (legacyReqRevIds.has(rrId)) requireSelected(rrId, `engineering_decision ${ed.id}`);
            }
            for (const polId of parseJsonArray(ed.policy_constraint_revision_ids)) {
              if (legacyPolicyRevIds.has(polId))
                requireSelected(polId, `engineering_decision ${ed.id}`);
            }
            if (ed.supersedes && legacyDecisionIds.has(ed.supersedes)) {
              requireSelected(ed.supersedes, `engineering_decision ${ed.id} supersedes`);
            }
          }
        }

        for (const p of legacyProjections) {
          if (selectedSet.has(p.id)) {
            if (legacyBaselineIds.has(p.baseline_id)) {
              requireSelected(p.baseline_id, `projection ${p.id}`);
            }
            for (const rrId of parseJsonArray(p.requirement_revision_ids)) {
              if (legacyReqRevIds.has(rrId)) requireSelected(rrId, `projection ${p.id}`);
            }
            for (const polId of parseJsonArray(p.policy_constraint_revision_ids)) {
              if (legacyPolicyRevIds.has(polId)) requireSelected(polId, `projection ${p.id}`);
            }
            for (const edId of parseJsonArray(p.engineering_decision_ids)) {
              if (legacyDecisionIds.has(edId)) requireSelected(edId, `projection ${p.id}`);
            }
          }
        }

        for (const s of legacyStories) {
          if (selectedSet.has(s.id)) {
            if (legacyBaselineIds.has(s.baseline_id))
              requireSelected(s.baseline_id, `story ${s.id}`);
            if (legacyProjectionIds.has(s.projection_id))
              requireSelected(s.projection_id, `story ${s.id}`);
            for (const rrId of parseJsonArray(s.requirement_revision_ids)) {
              if (legacyReqRevIds.has(rrId)) requireSelected(rrId, `story ${s.id}`);
            }
            for (const polId of parseJsonArray(s.policy_constraint_revision_ids)) {
              if (legacyPolicyRevIds.has(polId)) requireSelected(polId, `story ${s.id}`);
            }
            for (const depId of parseJsonArray(s.dependencies)) {
              if (legacyStoryIds.has(depId)) requireSelected(depId, `story ${s.id} dependency`);
            }
          }
        }

        for (const m of legacyMappings) {
          if (selectedSet.has(m.id)) {
            if (legacyStoryIds.has(m.story_id))
              requireSelected(m.story_id, `backlog_export_mapping ${m.id}`);
            if (legacyBaselineIds.has(m.baseline_id))
              requireSelected(m.baseline_id, `backlog_export_mapping ${m.id}`);
            for (const rrId of parseJsonArray(m.requirement_revision_ids)) {
              if (legacyReqRevIds.has(rrId))
                requireSelected(rrId, `backlog_export_mapping ${m.id}`);
            }
            for (const polId of parseJsonArray(m.policy_constraint_revision_ids)) {
              if (legacyPolicyRevIds.has(polId))
                requireSelected(polId, `backlog_export_mapping ${m.id}`);
            }
          }
        }

        for (const h of legacyHistory) {
          if (selectedSet.has(h.id)) {
            if (legacyMappingIds.has(h.mapping_id))
              requireSelected(h.mapping_id, `backlog_export_history ${h.id}`);
            if (legacyBaselineIds.has(h.baseline_id))
              requireSelected(h.baseline_id, `backlog_export_history ${h.id}`);
            if (legacyStoryIds.has(h.story_id))
              requireSelected(h.story_id, `backlog_export_history ${h.id}`);
          } else if (selectedSet.has(h.mapping_id)) {
            requireSelected(h.id, `backlog_export_mapping ${h.mapping_id} history`);
          }
        }
      }

      const idsParam = Array.from(selectedSet);
      const targetProdId = validatedPlan.targetProduct.id;
      const targetInitId = validatedPlan.targetInitiative?.id ?? null;

      const updateProductScopeTable = async (table: string): Promise<number> => {
        if (idsParam.length === 0) return 0;
        const placeholders = idsParam.map((_, i) => `$${i + 3}`).join(', ');
        const res = await tx.query(
          `UPDATE ${table}
           SET product_id = $1, initiative_id = NULL, scope_kind = 'product'
           WHERE product_id = $2 AND scope_kind = 'product' AND id IN (${placeholders});`,
          [targetProdId, LEGACY_PRODUCT_ID, ...idsParam]
        );
        return res.rowCount ?? 0;
      };

      const updateInitiativeScopeTable = async (table: string): Promise<number> => {
        if (idsParam.length === 0 || !targetInitId) return 0;
        const placeholders = idsParam.map((_, i) => `$${i + 5}`).join(', ');
        const res = await tx.query(
          `UPDATE ${table}
           SET product_id = $1, initiative_id = $2
           WHERE product_id = $3 AND initiative_id = $4 AND id IN (${placeholders});`,
          [targetProdId, targetInitId, LEGACY_PRODUCT_ID, LEGACY_INITIATIVE_ID, ...idsParam]
        );
        return res.rowCount ?? 0;
      };

      const sources = await updateProductScopeTable('sources');
      const sourceRevisions = await updateProductScopeTable('source_revisions');
      const policyConstraints = await updateProductScopeTable('policy_constraints');
      const policyConstraintRevisions = await updateProductScopeTable(
        'policy_constraint_revisions'
      );

      let requirements = 0;
      let requirementRevisions = 0;
      let candidateFindings = 0;
      let reconciliationRecords = 0;
      let baselines = 0;
      let engineeringDecisions = 0;
      let projections = 0;
      let stories = 0;
      let backlogExportMappings = 0;
      let backlogExportHistory = 0;

      if (validatedPlan.sourceScope.kind === 'initiative' && targetInitId) {
        requirements = await updateInitiativeScopeTable('requirements');
        requirementRevisions = await updateInitiativeScopeTable('requirement_revisions');
        candidateFindings = await updateInitiativeScopeTable('candidate_findings');
        reconciliationRecords = await updateInitiativeScopeTable('reconciliation_records');
        baselines = await updateInitiativeScopeTable('baselines');
        engineeringDecisions = await updateInitiativeScopeTable('engineering_decisions');
        projections = await updateInitiativeScopeTable('projections');
        stories = await updateInitiativeScopeTable('stories');
        backlogExportMappings = await updateInitiativeScopeTable('backlog_export_mappings');
        backlogExportHistory = await updateInitiativeScopeTable('backlog_export_history');
      }

      let scopedBinaryObjects = 0;
      for (const boRow of legacyBinaryObjects) {
        if (!selectedSet.has(boRow.id)) continue;
        if (validatedPlan.sourceScope.kind === 'product' && boRow.scope_kind !== 'product')
          continue;
        const mapped = this.mapScopedBinaryObjectRow(boRow);
        const newInitId = mapped.scopeKind === 'initiative' ? targetInitId : null;
        const newKey = buildRelocatedBinaryObjectKey(mapped, targetProdId, newInitId ?? undefined);
        const blob = await this.objectStore.getObject(mapped.objectKey);
        if (blob) {
          await this.objectStore.putObject(newKey, blob, {
            contentType: mapped.mimeType,
            contentHash: mapped.contentHash
          });
        }
        await tx.query(
          `UPDATE scoped_binary_objects
           SET product_id = $2, initiative_id = $3, object_key = $4
           WHERE id = $1;`,
          [mapped.id, targetProdId, newInitId, newKey]
        );
        if (blob && newKey !== mapped.objectKey) {
          await this.objectStore.deleteObject(mapped.objectKey);
        }
        scopedBinaryObjects++;
      }

      return Object.freeze({
        sources,
        sourceRevisions,
        policyConstraints,
        policyConstraintRevisions,
        requirements,
        requirementRevisions,
        candidateFindings,
        reconciliationRecords,
        baselines,
        engineeringDecisions,
        projections,
        stories,
        backlogExportMappings,
        backlogExportHistory,
        scopedBinaryObjects
      });
    });
  }

  // --- SOURCE REVISIONS ---

  async captureSourceRevision(input: CaptureSourceRevisionInput): Promise<SourceRevisionRecord> {
    assertSafeIdentifier(input.sourceId, 'sourceId');
    const contentHash = computeContentHash(input.markdownText);
    const { productId, initiativeId, scopeKind, planningScope } = planningScopeToColumns(
      input.scope,
      'product'
    );
    const capturedAt = input.capturedAt ?? now();

    return this.activeDb.transaction(async (tx) => {
      const existingSource = await tx.query<{
        product_id: string;
        initiative_id: string | null;
        scope_kind: string;
        lifecycle_state: string | null;
        active_revision_id: string | null;
      }>(
        `SELECT product_id, initiative_id, scope_kind, lifecycle_state, active_revision_id
         FROM sources WHERE id = $1;`,
        [input.sourceId]
      );
      if (existingSource.rows.length > 0) {
        const existingScope = columnsToPlanningScope(
          existingSource.rows[0].product_id,
          existingSource.rows[0].initiative_id,
          existingSource.rows[0].scope_kind
        );
        if (
          existingScope.productId !== productId ||
          existingScope.kind !== scopeKind ||
          (existingScope.kind === 'initiative' && existingScope.initiativeId !== initiativeId)
        ) {
          throw new CrossScopeOwnershipError(
            `Source '${input.sourceId}' already belongs to a different scope ('${existingScope.productId}')`
          );
        }
        if (existingSource.rows[0].lifecycle_state === 'ARCHIVED') {
          throw new ArchivedSourceMutationError(input.sourceId, 'append a revision');
        }
      } else {
        await tx.query(
          `INSERT INTO sources (
             id, source_type, product_id, initiative_id, scope_kind,
             title, category, description, lifecycle_state, active_revision_id,
             created_at, created_by, updated_at, updated_by
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'ACTIVE', NULL, $9, $10, $11, $12)
           ON CONFLICT (id) DO NOTHING;`,
          [
            input.sourceId,
            input.sourceType,
            productId,
            initiativeId,
            scopeKind,
            input.title ?? null,
            input.category ?? null,
            input.description ?? null,
            capturedAt,
            input.actorId ?? null,
            capturedAt,
            input.actorId ?? null
          ]
        );
      }

      const latestQuery = await tx.query<{
        id: string;
        revision: number;
        content_hash: string;
      }>(
        `SELECT id, revision, content_hash
         FROM source_revisions
         WHERE source_id = $1 AND product_id = $2
         ORDER BY revision DESC
         LIMIT 1;`,
        [input.sourceId, productId]
      );

      const currentActiveId = existingSource.rows[0]?.active_revision_id ?? latestQuery.rows[0]?.id;
      if (currentActiveId) {
        const activeRevQuery = await tx.query<{
          id: string;
          content_hash: string;
        }>(
          `SELECT id, content_hash
           FROM source_revisions
           WHERE id = $1 AND source_id = $2 AND product_id = $3;`,
          [currentActiveId, input.sourceId, productId]
        );
        if (activeRevQuery.rows[0]?.content_hash === contentHash) {
          const existing = await this.getSourceRevision(
            createSourceRevisionId(activeRevQuery.rows[0].id),
            planningScope,
            tx
          );
          if (existing) {
            return existing;
          }
        }
      }

      const nextRevisionNumber = latestQuery.rows.length > 0 ? latestQuery.rows[0].revision + 1 : 1;
      let supersedesRevisionId: string | undefined;
      if (input.supersedesRevisionId !== undefined) {
        if (latestQuery.rows.length === 0) {
          throw new InvalidSourceSupersessionError(
            `Cannot specify supersedesRevisionId '${input.supersedesRevisionId}' on initial revision of source '${input.sourceId}'`
          );
        }
        const supCheck = await tx.query<{ id: string }>(
          `SELECT id FROM source_revisions WHERE id = $1 AND source_id = $2 AND product_id = $3;`,
          [input.supersedesRevisionId, input.sourceId, productId]
        );
        if (supCheck.rows.length === 0) {
          throw new InvalidSourceSupersessionError(
            `Supersedes revision '${input.supersedesRevisionId}' does not belong to source '${input.sourceId}' in product '${productId}'`
          );
        }
        supersedesRevisionId = input.supersedesRevisionId;
      } else {
        supersedesRevisionId = currentActiveId;
      }

      const newRevisionId = createSourceRevisionId(`${input.sourceId}-R${nextRevisionNumber}`);
      const locatorIndex = deriveLocatorIndex(input.markdownText);

      const ext = input.mimeType === 'text/plain' ? 'txt' : 'md';
      const blobKey = initiativeId
        ? `products/${productId}/initiatives/${initiativeId}/sources/${input.sourceId}/${newRevisionId}.${ext}`
        : `products/${productId}/sources/${input.sourceId}/${newRevisionId}.${ext}`;
      await this.objectStore.putObject(blobKey, input.markdownText, {
        contentType: input.mimeType ?? 'text/markdown',
        contentHash
      });

      try {
        await tx.query(
          `INSERT INTO source_revisions (
             id, source_id, revision, content_hash, captured_at, supersedes,
             source_type, raw_text, payload_ref, locator_index,
             product_id, initiative_id, scope_kind,
             original_filename, mime_type, byte_count, intake_method, captured_by
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18);`,
          [
            newRevisionId,
            input.sourceId,
            nextRevisionNumber,
            contentHash,
            capturedAt,
            supersedesRevisionId ?? null,
            input.sourceType,
            input.markdownText,
            blobKey,
            JSON.stringify(locatorIndex),
            productId,
            initiativeId,
            scopeKind,
            input.originalFilename ?? null,
            input.mimeType ?? null,
            input.byteCount ?? null,
            input.intakeMethod ?? null,
            input.actorId ?? null
          ]
        );
      } catch (err) {
        if (isDuplicateKeyError(err)) {
          throw new ImmutableRecordConflictError(
            `source-revisions/${newRevisionId}`,
            `Source revision '${newRevisionId}' already exists`
          );
        }
        throw err;
      }

      await tx.query(
        `UPDATE sources
         SET active_revision_id = $2,
             updated_at = $3,
             updated_by = COALESCE($4, updated_by)
         WHERE id = $1 AND product_id = $5;`,
        [input.sourceId, newRevisionId, capturedAt, input.actorId ?? null, productId]
      );

      const sourceRevision = createSourceRevision({
        id: newRevisionId,
        sourceId: input.sourceId,
        revision: nextRevisionNumber,
        contentHash,
        capturedAt,
        supersedes: supersedesRevisionId ? createSourceRevisionId(supersedesRevisionId) : undefined,
        scope: planningScope,
        ...(input.originalFilename !== undefined
          ? { originalFilename: input.originalFilename }
          : {}),
        ...(input.mimeType !== undefined ? { mimeType: input.mimeType } : {}),
        ...(input.byteCount !== undefined ? { byteCount: input.byteCount } : {}),
        ...(input.intakeMethod !== undefined ? { intakeMethod: input.intakeMethod } : {}),
        ...(input.actorId !== undefined ? { capturedBy: input.actorId } : {})
      });

      return Object.freeze({
        sourceType: input.sourceType,
        revision: sourceRevision,
        rawText: input.markdownText,
        locatorIndex: Object.freeze(locatorIndex)
      });
    });
  }

  private mapSourceRevisionRow(row: {
    id: string;
    source_id: string;
    revision: number;
    content_hash: string;
    captured_at: string | Date;
    verified_at?: string | Date | null;
    supersedes?: string | null;
    product_id: string;
    initiative_id: string | null;
    scope_kind: string;
    original_filename?: string | null;
    mime_type?: string | null;
    byte_count?: number | null;
    intake_method?: string | null;
    captured_by?: string | null;
  }): SourceRevision {
    return createSourceRevision({
      id: createSourceRevisionId(row.id),
      sourceId: createSourceId(row.source_id),
      revision: row.revision,
      contentHash: row.content_hash,
      capturedAt: createInstant(
        row.captured_at instanceof Date ? row.captured_at.toISOString() : row.captured_at
      ),
      verifiedAt: row.verified_at
        ? createInstant(
            row.verified_at instanceof Date
              ? row.verified_at.toISOString()
              : String(row.verified_at)
          )
        : undefined,
      supersedes: row.supersedes ? createSourceRevisionId(row.supersedes) : undefined,
      scope: columnsToPlanningScope(row.product_id, row.initiative_id, row.scope_kind),
      ...(row.original_filename ? { originalFilename: row.original_filename } : {}),
      ...(row.mime_type ? { mimeType: row.mime_type as KnowledgeSourceMimeType } : {}),
      ...(row.byte_count != null ? { byteCount: row.byte_count } : {}),
      ...(row.intake_method ? { intakeMethod: row.intake_method as SourceIntakeMethod } : {}),
      ...(row.captured_by ? { capturedBy: createActorId(row.captured_by) } : {})
    });
  }

  private async hydrateSourceRecords(
    sourceRows: readonly {
      id: string;
      source_type: string | null;
      product_id: string;
      initiative_id: string | null;
      scope_kind: string;
      title: string | null;
      category: string | null;
      description: string | null;
      lifecycle_state?: string | null;
      active_revision_id?: string | null;
      archived_at?: string | Date | null;
      archived_by?: string | null;
      archive_rationale?: string | null;
      created_at: string | Date | null;
      created_by: string | null;
      updated_at: string | Date | null;
      updated_by: string | null;
    }[],
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly SourceRecord[]> {
    if (sourceRows.length === 0) {
      return Object.freeze([]);
    }

    const sourceIds = sourceRows.map((r) => r.id);
    const revResult = await executor.query<{
      id: string;
      source_id: string;
      revision: number;
      content_hash: string;
      captured_at: string | Date;
      verified_at?: string | Date | null;
      supersedes?: string | null;
      product_id: string;
      initiative_id: string | null;
      scope_kind: string;
      original_filename?: string | null;
      mime_type?: string | null;
      byte_count?: number | null;
      intake_method?: string | null;
      captured_by?: string | null;
    }>(
      `SELECT id, source_id, revision, content_hash, captured_at, verified_at, supersedes,
              product_id, initiative_id, scope_kind, original_filename, mime_type, byte_count,
              intake_method, captured_by
       FROM source_revisions
       WHERE source_id = ANY($1)
       ORDER BY revision DESC;`,
      [sourceIds]
    );

    const countsBySource = new Map<string, number>();
    const latestBySource = new Map<string, SourceRevision>();
    const revisionsById = new Map<string, SourceRevision>();
    for (const revRow of revResult.rows) {
      const mapped = this.mapSourceRevisionRow(revRow);
      revisionsById.set(revRow.id, mapped);
      countsBySource.set(revRow.source_id, (countsBySource.get(revRow.source_id) ?? 0) + 1);
      if (!latestBySource.has(revRow.source_id)) {
        latestBySource.set(revRow.source_id, mapped);
      }
    }

    return Object.freeze(
      sourceRows.map((row) => {
        const latestRevision = latestBySource.get(row.id);
        const activeRevisionId = row.active_revision_id
          ? createSourceRevisionId(row.active_revision_id)
          : latestRevision?.id;
        const activeRevision = activeRevisionId
          ? (revisionsById.get(activeRevisionId) ?? latestRevision)
          : latestRevision;
        const lifecycleState = (row.lifecycle_state ?? 'ACTIVE') as SourceLifecycleState;

        return Object.freeze({
          id: createSourceId(row.id),
          sourceType: (row.source_type ?? 'knowledge-document') as SourceType,
          scope: columnsToPlanningScope(row.product_id, row.initiative_id, row.scope_kind),
          title: row.title ?? row.id,
          category: (row.category ?? 'other') as SourceCategory,
          ...(row.description != null ? { description: row.description } : {}),
          lifecycleState,
          ...(activeRevisionId !== undefined ? { activeRevisionId } : {}),
          ...(row.archived_at
            ? {
                archivedAt: createInstant(
                  row.archived_at instanceof Date ? row.archived_at.toISOString() : row.archived_at
                )
              }
            : {}),
          ...(row.archived_by ? { archivedBy: createActorId(row.archived_by) } : {}),
          ...(row.archive_rationale != null ? { archiveRationale: row.archive_rationale } : {}),
          ...(row.created_at
            ? {
                createdAt: createInstant(
                  row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at
                )
              }
            : {}),
          ...(row.created_by ? { createdBy: createActorId(row.created_by) } : {}),
          ...(row.updated_at
            ? {
                updatedAt: createInstant(
                  row.updated_at instanceof Date ? row.updated_at.toISOString() : row.updated_at
                )
              }
            : {}),
          ...(row.updated_by ? { updatedBy: createActorId(row.updated_by) } : {}),
          revisionCount: countsBySource.get(row.id) ?? 0,
          ...(latestRevision !== undefined ? { latestRevision } : {}),
          ...(activeRevision !== undefined ? { activeRevision } : {})
        });
      })
    );
  }

  async getSource(
    sourceId: SourceId,
    productId: ProductId,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<SourceRecord | undefined> {
    assertSafeIdentifier(sourceId, 'sourceId');
    assertSafeIdentifier(productId, 'productId');
    const result = await executor.query<{
      id: string;
      source_type: string | null;
      product_id: string;
      initiative_id: string | null;
      scope_kind: string;
      title: string | null;
      category: string | null;
      description: string | null;
      lifecycle_state?: string | null;
      active_revision_id?: string | null;
      archived_at?: string | Date | null;
      archived_by?: string | null;
      archive_rationale?: string | null;
      created_at: string | Date | null;
      created_by: string | null;
      updated_at: string | Date | null;
      updated_by: string | null;
    }>(`SELECT * FROM sources WHERE id = $1 AND product_id = $2;`, [sourceId, productId]);
    if (result.rows.length === 0) {
      return undefined;
    }
    const hydrated = await this.hydrateSourceRecords(result.rows, executor);
    return hydrated[0];
  }

  async getSourceForScope(
    sourceId: SourceId,
    scope: PlanningScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<SourceRecord | undefined> {
    assertSafeIdentifier(sourceId, 'sourceId');
    const validatedScope = validatePlanningScope(scope);
    const cond = this.buildPlanningScopeCondition(validatedScope, 2);
    const result = await executor.query<{
      id: string;
      source_type: string | null;
      product_id: string;
      initiative_id: string | null;
      scope_kind: string;
      title: string | null;
      category: string | null;
      description: string | null;
      lifecycle_state?: string | null;
      active_revision_id?: string | null;
      archived_at?: string | Date | null;
      archived_by?: string | null;
      archive_rationale?: string | null;
      created_at: string | Date | null;
      created_by: string | null;
      updated_at: string | Date | null;
      updated_by: string | null;
    }>(`SELECT * FROM sources WHERE id = $1 AND ${cond.clause};`, [sourceId, ...cond.params]);
    if (result.rows.length === 0) {
      return undefined;
    }
    const hydrated = await this.hydrateSourceRecords(result.rows, executor);
    return hydrated[0];
  }

  async listSourcesInProduct(
    productId: ProductId,
    filter?: ListSourcesInProductFilter,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly SourceRecord[]> {
    assertSafeIdentifier(productId, 'productId');
    const conditions: string[] = ['product_id = $1'];
    const params: unknown[] = [productId];

    if (filter?.scopeKind !== undefined) {
      params.push(filter.scopeKind);
      conditions.push(`scope_kind = $${params.length}`);
    }
    if (filter?.initiativeId !== undefined) {
      assertSafeIdentifier(filter.initiativeId, 'initiativeId');
      params.push(filter.initiativeId);
      conditions.push(`initiative_id = $${params.length}`);
    }
    if (filter?.category !== undefined) {
      params.push(filter.category);
      conditions.push(`category = $${params.length}`);
    }
    if (filter?.includeArchived === false) {
      conditions.push(`lifecycle_state = 'ACTIVE'`);
    }

    const result = await executor.query<{
      id: string;
      source_type: string | null;
      product_id: string;
      initiative_id: string | null;
      scope_kind: string;
      title: string | null;
      category: string | null;
      description: string | null;
      lifecycle_state?: string | null;
      active_revision_id?: string | null;
      archived_at?: string | Date | null;
      archived_by?: string | null;
      archive_rationale?: string | null;
      created_at: string | Date | null;
      created_by: string | null;
      updated_at: string | Date | null;
      updated_by: string | null;
    }>(
      `SELECT * FROM sources WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC, id ASC;`,
      params
    );
    return this.hydrateSourceRecords(result.rows, executor);
  }

  async listSourcesForScope(
    scope: PlanningScope,
    filter?: { readonly category?: SourceCategory; readonly includeArchived?: boolean },
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly SourceRecord[]> {
    const validatedScope = validatePlanningScope(scope);
    const cond = this.buildPlanningScopeCondition(validatedScope, 1);
    const params: unknown[] = [...cond.params];
    let whereClause = cond.clause;
    if (filter?.category !== undefined) {
      params.push(filter.category);
      whereClause = `${whereClause} AND category = $${params.length}`;
    }
    if (filter?.includeArchived === false) {
      whereClause = `${whereClause} AND lifecycle_state = 'ACTIVE'`;
    }

    const result = await executor.query<{
      id: string;
      source_type: string | null;
      product_id: string;
      initiative_id: string | null;
      scope_kind: string;
      title: string | null;
      category: string | null;
      description: string | null;
      lifecycle_state?: string | null;
      active_revision_id?: string | null;
      archived_at?: string | Date | null;
      archived_by?: string | null;
      archive_rationale?: string | null;
      created_at: string | Date | null;
      created_by: string | null;
      updated_at: string | Date | null;
      updated_by: string | null;
    }>(`SELECT * FROM sources WHERE ${whereClause} ORDER BY created_at DESC, id ASC;`, params);
    return this.hydrateSourceRecords(result.rows, executor);
  }

  async updateSourceMetadata(
    input: UpdateSourceMetadataInput,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<SourceRecord> {
    assertSafeIdentifier(input.sourceId, 'sourceId');
    assertSafeIdentifier(input.productId, 'productId');

    const existing = await this.getSource(input.sourceId, input.productId, executor);
    if (!existing) {
      throw new Error(`Source '${input.sourceId}' not found in product '${input.productId}'`);
    }
    if (existing.lifecycleState === 'ARCHIVED') {
      throw new ArchivedSourceMutationError(input.sourceId, 'update metadata');
    }

    const setClauses: string[] = ['updated_at = $3', 'updated_by = $4'];
    const params: unknown[] = [input.sourceId, input.productId, input.updatedAt, input.updatedBy];

    if (input.title !== undefined) {
      params.push(input.title);
      setClauses.push(`title = $${params.length}`);
    }
    if (input.category !== undefined) {
      params.push(input.category);
      setClauses.push(`category = $${params.length}`);
    }
    if (input.description !== undefined) {
      params.push(input.description);
      setClauses.push(`description = $${params.length}`);
    }

    const result = await executor.query<{ id: string }>(
      `UPDATE sources SET ${setClauses.join(', ')} WHERE id = $1 AND product_id = $2 RETURNING id;`,
      params
    );
    if (result.rows.length === 0) {
      throw new Error(`Source '${input.sourceId}' not found in product '${input.productId}'`);
    }
    const updated = await this.getSource(input.sourceId, input.productId, executor);
    if (!updated) {
      throw new Error(`Source '${input.sourceId}' not found after metadata update`);
    }
    return updated;
  }

  async setActiveSourceRevision(input: SetActiveSourceRevisionInput): Promise<SourceRecord> {
    assertSafeIdentifier(input.sourceId, 'sourceId');
    assertSafeIdentifier(input.productId, 'productId');
    assertSafeIdentifier(input.revisionId, 'revisionId');

    return this.activeDb.transaction(async (tx) => {
      const existing = await this.getSource(input.sourceId, input.productId, tx);
      if (!existing) {
        throw new Error(`Source '${input.sourceId}' not found in product '${input.productId}'`);
      }
      if (existing.lifecycleState === 'ARCHIVED') {
        throw new ArchivedSourceMutationError(input.sourceId, 'change active revision');
      }

      const revCheck = await tx.query<{ id: string }>(
        `SELECT id FROM source_revisions WHERE id = $1 AND source_id = $2 AND product_id = $3;`,
        [input.revisionId, input.sourceId, input.productId]
      );
      if (revCheck.rows.length === 0) {
        throw new InvalidSourceSupersessionError(
          `Revision '${input.revisionId}' does not belong to source '${input.sourceId}' in product '${input.productId}'`
        );
      }

      await tx.query(
        `UPDATE sources
         SET active_revision_id = $3,
             updated_at = $4,
             updated_by = $5
         WHERE id = $1 AND product_id = $2;`,
        [input.sourceId, input.productId, input.revisionId, input.updatedAt, input.updatedBy]
      );

      const updated = await this.getSource(input.sourceId, input.productId, tx);
      if (!updated) {
        throw new Error(`Source '${input.sourceId}' not found after setting active revision`);
      }
      return updated;
    });
  }

  async archiveSource(input: ArchiveSourceInput): Promise<SourceRecord> {
    assertSafeIdentifier(input.sourceId, 'sourceId');
    assertSafeIdentifier(input.productId, 'productId');
    const rationale = validateSourceArchiveRationale(input.rationale);

    return this.activeDb.transaction(async (tx) => {
      const existing = await this.getSource(input.sourceId, input.productId, tx);
      if (!existing) {
        throw new Error(`Source '${input.sourceId}' not found in product '${input.productId}'`);
      }
      if (existing.lifecycleState === 'ARCHIVED') {
        throw new ArchivedSourceMutationError(input.sourceId, 'archive');
      }

      await tx.query(
        `UPDATE sources
         SET lifecycle_state = 'ARCHIVED',
             archived_at = $3,
             archived_by = $4,
             archive_rationale = $5,
             updated_at = $3,
             updated_by = $4
         WHERE id = $1 AND product_id = $2;`,
        [input.sourceId, input.productId, input.archivedAt, input.archivedBy, rationale]
      );

      const updated = await this.getSource(input.sourceId, input.productId, tx);
      if (!updated) {
        throw new Error(`Source '${input.sourceId}' not found after archive`);
      }
      return updated;
    });
  }

  async countSourcesInProduct(
    productId: ProductId,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<number> {
    assertSafeIdentifier(productId, 'productId');
    const result = await executor.query<{ count: string | number }>(
      `SELECT COUNT(*)::int AS count FROM sources WHERE product_id = $1;`,
      [productId]
    );
    return Number(result.rows[0]?.count ?? 0);
  }

  async getSourceRevision(
    id: SourceRevisionId,
    scope?: PlanningScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<SourceRevisionRecord | undefined> {
    assertSafeIdentifier(id, 'sourceRevisionId');
    const effectiveScope = resolveEffectivePlanningScope(scope, 'initiative');
    const cond = this.buildPlanningScopeCondition(effectiveScope, 2);
    const result = await executor.query<{
      id: string;
      source_id: string;
      revision: number;
      content_hash: string;
      captured_at: string | Date;
      verified_at?: string | Date | null;
      supersedes?: string | null;
      source_type?: string | null;
      raw_text?: string | null;
      payload_ref?: string | null;
      locator_index: string | readonly LocatorIndexEntry[];
      product_id: string;
      initiative_id: string | null;
      scope_kind: string;
      original_filename?: string | null;
      mime_type?: string | null;
      byte_count?: number | null;
      intake_method?: string | null;
      captured_by?: string | null;
    }>(`SELECT * FROM source_revisions WHERE id = $1 AND ${cond.clause};`, [id, ...cond.params]);

    if (result.rows.length === 0) {
      return undefined;
    }

    const row = result.rows[0];
    let rawText = row.raw_text ?? '';
    if (!rawText && row.payload_ref) {
      const blob = await this.objectStore.getObjectString(row.payload_ref);
      if (blob) {
        rawText = blob;
      }
    }

    const rawLocators: readonly LocatorIndexEntry[] =
      typeof row.locator_index === 'string'
        ? JSON.parse(row.locator_index)
        : (row.locator_index ?? []);

    return Object.freeze({
      sourceType: row.source_type as SourceType | undefined,
      revision: this.mapSourceRevisionRow(row),
      rawText,
      locatorIndex: Object.freeze(
        rawLocators.map((entry) =>
          Object.freeze({
            locator: createEvidenceLocator(entry.locator),
            headingPath: entry.headingPath,
            blockLabel: entry.blockLabel,
            blockLabelSource: entry.blockLabelSource,
            text: entry.text,
            startLine: entry.startLine,
            endLine: entry.endLine
          })
        )
      )
    });
  }

  async listSourceRevisions(
    sourceId: SourceId,
    scope?: PlanningScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly SourceRevision[]> {
    assertSafeIdentifier(sourceId, 'sourceId');
    const effectiveScope = resolveEffectivePlanningScope(scope, 'initiative');
    const cond = this.buildPlanningScopeCondition(effectiveScope, 2);
    const result = await executor.query<{
      id: string;
      source_id: string;
      revision: number;
      content_hash: string;
      captured_at: string | Date;
      verified_at?: string | Date | null;
      supersedes?: string | null;
      product_id: string;
      initiative_id: string | null;
      scope_kind: string;
      original_filename?: string | null;
      mime_type?: string | null;
      byte_count?: number | null;
      intake_method?: string | null;
      captured_by?: string | null;
    }>(
      `SELECT * FROM source_revisions WHERE source_id = $1 AND ${cond.clause} ORDER BY revision ASC;`,
      [sourceId, ...cond.params]
    );

    return Object.freeze(result.rows.map((row) => this.mapSourceRevisionRow(row)));
  }

  async getLatestSourceRevision(
    sourceId: SourceId,
    scope?: PlanningScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<SourceRevisionRecord | undefined> {
    assertSafeIdentifier(sourceId, 'sourceId');
    const effectiveScope = resolveEffectivePlanningScope(scope, 'initiative');
    const cond = this.buildPlanningScopeCondition(effectiveScope, 2);
    const result = await executor.query<{ id: string }>(
      `SELECT id FROM source_revisions WHERE source_id = $1 AND ${cond.clause} ORDER BY revision DESC LIMIT 1;`,
      [sourceId, ...cond.params]
    );
    if (result.rows.length === 0) {
      return undefined;
    }
    return this.getSourceRevision(createSourceRevisionId(result.rows[0].id), scope, executor);
  }

  async resolveLocator(
    sourceRevisionId: SourceRevisionId,
    locator: EvidenceLocator | string,
    scope?: PlanningScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<LocatorIndexEntry | undefined> {
    assertSafeIdentifier(sourceRevisionId, 'sourceRevisionId');
    const record = await this.getSourceRevision(sourceRevisionId, scope, executor);
    if (!record) {
      return undefined;
    }
    return record.locatorIndex.find((e) => e.locator === locator);
  }

  // --- REQUIREMENTS ---

  async saveRequirementRevision(
    revision: RequirementRevision,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    assertSafeIdentifier(revision.id, 'requirementRevisionId');
    assertSafeIdentifier(revision.requirementId, 'requirementId');
    const scope = resolveEffectiveInitiativeScope(revision.scope);

    const existingReq = await executor.query<{ product_id: string; initiative_id: string }>(
      `SELECT product_id, initiative_id FROM requirements WHERE id = $1;`,
      [revision.requirementId]
    );
    if (existingReq.rows.length > 0) {
      if (
        existingReq.rows[0].product_id !== scope.productId ||
        existingReq.rows[0].initiative_id !== scope.initiativeId
      ) {
        throw new CrossScopeOwnershipError(
          `Requirement '${revision.requirementId}' belongs to '${existingReq.rows[0].product_id}/${existingReq.rows[0].initiative_id}', not '${scope.productId}/${scope.initiativeId}'`
        );
      }
    } else {
      await executor.query(
        `INSERT INTO requirements (id, product_id, initiative_id) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING;`,
        [revision.requirementId, scope.productId, scope.initiativeId]
      );
    }

    try {
      await executor.query(
        `INSERT INTO requirement_revisions (
           id, requirement_id, revision, statement, category, origin, evidence_basis,
           review_state, resolution_state, evidence, rationale, actor_id,
           baseline_id, originating_projection_id, affected_actors,
           dependencies, supersedes, product_id, initiative_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19);`,
        [
          revision.id,
          revision.requirementId,
          revision.revision,
          revision.statement,
          revision.category,
          revision.origin,
          revision.evidenceBasis ?? null,
          revision.reviewState,
          revision.resolutionState,
          JSON.stringify(revision.evidence ?? []),
          revision.rationale ?? '',
          revision.actorId ?? null,
          revision.baselineId ?? null,
          revision.originatingProjectionId ?? null,
          revision.affectedActors ? JSON.stringify(revision.affectedActors) : null,
          revision.dependencies ? JSON.stringify(revision.dependencies) : null,
          revision.supersedes ?? null,
          scope.productId,
          scope.initiativeId
        ]
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ImmutableRecordConflictError(
          `requirement-revisions/${revision.id}`,
          `Requirement revision '${revision.id}' already exists`
        );
      }
      throw err;
    }
  }

  async getRequirementRevision(
    id: RequirementRevisionId,
    scope?: InitiativeScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<RequirementRevision | undefined> {
    assertSafeIdentifier(id, 'requirementRevisionId');
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const result = await executor.query<{
      id: string;
      requirement_id: string;
      revision: number;
      statement: string;
      category: string;
      origin: string;
      evidence_basis?: string | null;
      review_state: string;
      resolution_state: string;
      evidence: string | unknown[];
      rationale: string;
      actor_id?: string | null;
      baseline_id?: string | null;
      originating_projection_id?: string | null;
      affected_actors?: string | string[] | null;
      dependencies?: string | string[] | null;
      supersedes?: string | null;
      product_id: string;
      initiative_id: string;
    }>(
      `SELECT * FROM requirement_revisions WHERE id = $1 AND product_id = $2 AND initiative_id = $3;`,
      [id, effectiveScope.productId, effectiveScope.initiativeId]
    );

    if (result.rows.length === 0) {
      return undefined;
    }

    const row = result.rows[0];
    const rawEvidence =
      typeof row.evidence === 'string' ? JSON.parse(row.evidence) : (row.evidence ?? []);
    const rawAffectedActors = row.affected_actors
      ? typeof row.affected_actors === 'string'
        ? JSON.parse(row.affected_actors)
        : row.affected_actors
      : undefined;
    const rawDependencies = row.dependencies
      ? typeof row.dependencies === 'string'
        ? JSON.parse(row.dependencies)
        : row.dependencies
      : undefined;

    return createRequirementRevision({
      id: createRequirementRevisionId(row.id),
      requirementId: createRequirementId(row.requirement_id),
      revision: row.revision,
      statement: row.statement,
      category: row.category as RequirementCategory,
      origin: row.origin as RequirementOrigin,
      ...(row.evidence_basis
        ? { evidenceBasis: row.evidence_basis as RequirementEvidenceBasis }
        : {}),
      reviewState: row.review_state as RequirementReviewState,
      resolutionState: row.resolution_state as RequirementResolutionState,
      evidence: (rawEvidence as { sourceRevisionId: string; locator: string }[]).map((e) => ({
        sourceRevisionId: createSourceRevisionId(e.sourceRevisionId),
        locator: createEvidenceLocator(e.locator)
      })),
      rationale: row.rationale && row.rationale.length > 0 ? row.rationale : undefined,
      actorId: row.actor_id ? createActorId(row.actor_id) : undefined,
      baselineId: row.baseline_id ? createRequirementsBaselineId(row.baseline_id) : undefined,
      originatingProjectionId: row.originating_projection_id ?? undefined,
      affectedActors: rawAffectedActors?.map((a: string) => createActorId(a)),
      dependencies: rawDependencies?.map((d: string) => createRequirementId(d)),
      supersedes: row.supersedes ? createRequirementRevisionId(row.supersedes) : undefined,
      scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
    });
  }

  async listRequirementRevisions(
    requirementId: RequirementId,
    scope?: InitiativeScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly RequirementRevision[]> {
    assertSafeIdentifier(requirementId, 'requirementId');
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const result = await executor.query<{ id: string }>(
      `SELECT id FROM requirement_revisions
       WHERE requirement_id = $1 AND product_id = $2 AND initiative_id = $3
       ORDER BY revision ASC;`,
      [requirementId, effectiveScope.productId, effectiveScope.initiativeId]
    );

    const revisions: RequirementRevision[] = [];
    for (const row of result.rows) {
      const rev = await this.getRequirementRevision(
        createRequirementRevisionId(row.id),
        effectiveScope,
        executor
      );
      if (rev) {
        revisions.push(rev);
      }
    }
    return Object.freeze(revisions);
  }

  async listRequirementIds(
    scope?: InitiativeScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly RequirementId[]> {
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const result = await executor.query<{ id: string }>(
      `SELECT id FROM requirements WHERE product_id = $1 AND initiative_id = $2 ORDER BY id ASC;`,
      [effectiveScope.productId, effectiveScope.initiativeId]
    );
    return Object.freeze(result.rows.map((r) => createRequirementId(r.id)));
  }

  private async validateRequirementRecord(
    record: RequirementReconciliationRecord,
    rev: RequirementRevision,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    if (!REQUIREMENT_RECONCILIATION_ACTIONS.includes(record.action)) {
      throw new Error(`Invalid action: '${String(record.action)}'`);
    }
    if (!REQUIREMENT_REVIEW_STATES.includes(record.newReviewState)) {
      throw new Error(`Invalid newReviewState: '${String(record.newReviewState)}'`);
    }
    if (
      record.previousReviewState !== undefined &&
      !REQUIREMENT_REVIEW_STATES.includes(record.previousReviewState)
    ) {
      throw new Error(`Invalid previousReviewState: '${String(record.previousReviewState)}'`);
    }

    const hasPrevRes = record.previousResolutionState !== undefined;
    const hasNewRes = record.newResolutionState !== undefined;
    if (hasPrevRes !== hasNewRes) {
      throw new Error(
        'Reconciliation record must supply both previousResolutionState and newResolutionState, or neither'
      );
    }
    if (
      record.previousResolutionState !== undefined &&
      !REQUIREMENT_RESOLUTION_STATES.includes(record.previousResolutionState)
    ) {
      throw new Error(
        `Invalid previousResolutionState: '${String(record.previousResolutionState)}'`
      );
    }
    if (
      record.newResolutionState !== undefined &&
      !REQUIREMENT_RESOLUTION_STATES.includes(record.newResolutionState)
    ) {
      throw new Error(`Invalid newResolutionState: '${String(record.newResolutionState)}'`);
    }

    const reviewChanged = record.previousReviewState !== record.newReviewState;
    const resolutionChanged =
      record.previousResolutionState !== undefined &&
      record.newResolutionState !== undefined &&
      record.previousResolutionState !== record.newResolutionState;

    if (record.action !== 'REVISE' && !reviewChanged && !resolutionChanged) {
      throw new Error(
        `Transition must change reviewState or resolutionState for action '${record.action}'`
      );
    }

    if (rev.requirementId !== record.entityId) {
      throw new Error(
        `Requirement revision '${record.requirementRevisionId}' belongs to requirement '${rev.requirementId}', not '${record.entityId}'`
      );
    }

    if (record.newReviewState !== rev.reviewState) {
      throw new Error(
        `Reconciliation record newReviewState '${record.newReviewState}' does not match requirement revision reviewState '${rev.reviewState}'`
      );
    }
    if (
      record.newResolutionState !== undefined &&
      record.newResolutionState !== rev.resolutionState
    ) {
      throw new Error(
        `Reconciliation record newResolutionState '${record.newResolutionState}' does not match requirement revision resolutionState '${rev.resolutionState}'`
      );
    }

    const effectiveScope = resolveEffectiveInitiativeScope(rev.scope ?? record.scope);
    const history = await this.listReconciliationRecords(
      'requirement',
      record.entityId,
      effectiveScope,
      executor
    );
    if (history.length === 0) {
      if (record.previousReviewState !== undefined) {
        throw new Error(
          `First reconciliation record for requirement '${record.entityId}' must have previousReviewState undefined, got '${record.previousReviewState}'`
        );
      }
    } else {
      if (record.previousReviewState === undefined) {
        throw new Error(
          `Subsequent reconciliation record for requirement '${record.entityId}' must have a defined previousReviewState`
        );
      }
      const lastRecord = history[history.length - 1];
      if (record.previousReviewState !== lastRecord.newReviewState) {
        throw new Error(
          `Transition continuity broken for requirement '${record.entityId}': expected previousReviewState '${lastRecord.newReviewState}', got '${record.previousReviewState}'`
        );
      }
    }

    if (record.newResolutionState !== undefined) {
      const lastResolutionRecord = [...history]
        .reverse()
        .find((r) => r.newResolutionState !== undefined);
      if (lastResolutionRecord) {
        if (record.previousResolutionState !== lastResolutionRecord.newResolutionState) {
          throw new Error(
            `Resolution transition continuity broken for requirement '${record.entityId}': expected previousResolutionState '${lastResolutionRecord.newResolutionState}', got '${record.previousResolutionState}'`
          );
        }
      } else {
        const sourceRev = rev.supersedes
          ? await this.getRequirementRevision(rev.supersedes, effectiveScope, executor)
          : rev;
        if (sourceRev && record.previousResolutionState !== sourceRev.resolutionState) {
          throw new Error(
            `Resolution transition continuity broken for requirement '${record.entityId}': expected initial previousResolutionState '${sourceRev.resolutionState}', got '${record.previousResolutionState}'`
          );
        }
      }
    }
  }

  async transitionRequirementRevision(
    successor: RequirementRevision,
    record: RequirementReconciliationRecord,
    expectedCurrentRevisionId?: RequirementRevisionId
  ): Promise<void> {
    assertSafeIdentifier(successor.requirementId, 'requirementId');
    assertSafeIdentifier(successor.id, 'requirementRevisionId');
    assertSafeIdentifier(record.id, 'reconciliationRecordId');
    if (typeof record.rationale !== 'string' || record.rationale.trim().length === 0) {
      throw new Error('Reconciliation record rationale must be a non-empty string');
    }

    const effectiveScope = resolveEffectiveInitiativeScope(successor.scope ?? record.scope);

    return this.activeDb.transaction(async (tx) => {
      const existingReq = await tx.query<{ product_id: string; initiative_id: string }>(
        `SELECT product_id, initiative_id FROM requirements WHERE id = $1 FOR UPDATE;`,
        [successor.requirementId]
      );
      if (existingReq.rows.length > 0) {
        if (
          existingReq.rows[0].product_id !== effectiveScope.productId ||
          existingReq.rows[0].initiative_id !== effectiveScope.initiativeId
        ) {
          throw new CrossScopeOwnershipError(
            `Requirement '${successor.requirementId}' belongs to '${existingReq.rows[0].product_id}/${existingReq.rows[0].initiative_id}', not '${effectiveScope.productId}/${effectiveScope.initiativeId}'`
          );
        }
      } else {
        await tx.query(
          `INSERT INTO requirements (id, product_id, initiative_id) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING;`,
          [successor.requirementId, effectiveScope.productId, effectiveScope.initiativeId]
        );
        await tx.query(`SELECT id FROM requirements WHERE id = $1 FOR UPDATE;`, [
          successor.requirementId
        ]);
      }

      const latestQuery = await tx.query<{ id: string }>(
        `SELECT id FROM requirement_revisions
         WHERE requirement_id = $1 AND product_id = $2 AND initiative_id = $3
         ORDER BY revision DESC
         LIMIT 1 FOR UPDATE;`,
        [successor.requirementId, effectiveScope.productId, effectiveScope.initiativeId]
      );
      const latest = latestQuery.rows.length > 0 ? latestQuery.rows[0] : undefined;
      const expectedId = expectedCurrentRevisionId ?? successor.supersedes;

      if (expectedId !== undefined) {
        if (!latest || latest.id !== expectedId) {
          throw new RequirementRevisionConflictError(
            successor.requirementId,
            expectedId,
            latest?.id,
            `Concurrency conflict for requirement '${successor.requirementId}': latest revision is '${latest?.id}', expected '${expectedId}'`
          );
        }
      }

      await this.validateRequirementRecord(record, successor, tx);

      await tx.query(
        `INSERT INTO requirement_revisions (
           id, requirement_id, revision, statement, category, origin, evidence_basis,
           review_state, resolution_state, evidence, rationale, actor_id,
           baseline_id, originating_projection_id, affected_actors,
           dependencies, supersedes, product_id, initiative_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19);`,
        [
          successor.id,
          successor.requirementId,
          successor.revision,
          successor.statement,
          successor.category,
          successor.origin,
          successor.evidenceBasis ?? null,
          successor.reviewState,
          successor.resolutionState,
          JSON.stringify(successor.evidence ?? []),
          successor.rationale ?? '',
          successor.actorId ?? null,
          successor.baselineId ?? null,
          successor.originatingProjectionId ?? null,
          successor.affectedActors ? JSON.stringify(successor.affectedActors) : null,
          successor.dependencies ? JSON.stringify(successor.dependencies) : null,
          successor.supersedes ?? null,
          effectiveScope.productId,
          effectiveScope.initiativeId
        ]
      );

      await tx.query(
        `INSERT INTO reconciliation_records (
           id, entity_type, entity_id, requirement_revision_id, action,
           previous_review_state, new_review_state, previous_resolution_state,
           new_resolution_state, rationale, actor_id, recorded_at,
           product_id, initiative_id
         ) VALUES ($1, 'requirement', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13);`,
        [
          record.id,
          record.entityId,
          record.requirementRevisionId,
          record.action,
          record.previousReviewState ?? null,
          record.newReviewState,
          record.previousResolutionState ?? null,
          record.newResolutionState ?? null,
          record.rationale,
          record.actorId ?? null,
          record.recordedAt,
          effectiveScope.productId,
          effectiveScope.initiativeId
        ]
      );
    });
  }

  // --- CANDIDATE FINDINGS ---

  async saveCandidateFinding(
    finding: CandidateFinding,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    assertSafeIdentifier(finding.id, 'findingId');
    if (finding.disposition !== 'OPEN') {
      throw new Error(
        `Cannot create candidate finding directly with non-OPEN disposition: '${finding.disposition}'. Initial findings must be created with disposition 'OPEN'.`
      );
    }
    const scope = resolveEffectiveInitiativeScope(finding.scope);

    try {
      await executor.query(
        `INSERT INTO candidate_findings (
           id, type, affected_requirement_revisions, evidence, discovered_by,
           disposition, rationale, actor_id, baseline_id, originating_projection_id,
           severity, impact, missing_evidence, stable_key, input_digest,
           priority_rank, analysis_source, supersedes_finding_id, superseded_by_finding_id,
           version, product_id, initiative_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, 1, $20, $21);`,
        [
          finding.id,
          finding.type,
          JSON.stringify(finding.affectedRequirementRevisions ?? []),
          JSON.stringify(finding.evidence ?? []),
          finding.discoveredBy,
          finding.disposition,
          finding.rationale ?? null,
          finding.actorId ?? null,
          finding.baselineId ?? null,
          finding.originatingProjectionId ?? null,
          finding.severity ?? null,
          finding.impact ?? null,
          finding.missingEvidence !== undefined ? JSON.stringify(finding.missingEvidence) : null,
          finding.stableKey ?? null,
          finding.inputDigest ?? null,
          finding.priorityRank ?? null,
          finding.analysisSource ?? null,
          finding.supersedesFindingId ?? null,
          finding.supersededByFindingId ?? null,
          scope.productId,
          scope.initiativeId
        ]
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ImmutableRecordConflictError(
          `findings/${finding.id}`,
          `Finding '${finding.id}' already exists`
        );
      }
      throw err;
    }
  }

  async getCandidateFinding(
    id: FindingId,
    scope?: InitiativeScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<CandidateFinding | undefined> {
    assertSafeIdentifier(id, 'findingId');
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const result = await executor.query<{
      id: string;
      type: string;
      affected_requirement_revisions: string | string[];
      evidence: string | unknown[];
      discovered_by: string;
      disposition: string;
      rationale?: string | null;
      actor_id?: string | null;
      baseline_id?: string | null;
      originating_projection_id?: string | null;
      severity?: string | null;
      impact?: string | null;
      missing_evidence?: string | string[] | null;
      stable_key?: string | null;
      input_digest?: string | null;
      priority_rank?: number | null;
      analysis_source?: string | null;
      supersedes_finding_id?: string | null;
      superseded_by_finding_id?: string | null;
      product_id: string;
      initiative_id: string;
    }>(
      `SELECT * FROM candidate_findings WHERE id = $1 AND product_id = $2 AND initiative_id = $3;`,
      [id, effectiveScope.productId, effectiveScope.initiativeId]
    );

    if (result.rows.length === 0) {
      return undefined;
    }

    const row = result.rows[0];
    const rawAffected =
      typeof row.affected_requirement_revisions === 'string'
        ? JSON.parse(row.affected_requirement_revisions)
        : (row.affected_requirement_revisions ?? []);
    const rawEvidence =
      typeof row.evidence === 'string' ? JSON.parse(row.evidence) : (row.evidence ?? []);
    const rawMissingEvidence =
      row.missing_evidence === null || row.missing_evidence === undefined
        ? undefined
        : typeof row.missing_evidence === 'string'
          ? (JSON.parse(row.missing_evidence) as string[])
          : row.missing_evidence;

    return createCandidateFinding({
      id: createFindingId(row.id),
      type: row.type as FindingType,
      affectedRequirementRevisions: (rawAffected as string[]).map((r) =>
        createRequirementRevisionId(r)
      ),
      evidence: (rawEvidence as { sourceRevisionId: string; locator: string }[]).map((e) => ({
        sourceRevisionId: createSourceRevisionId(e.sourceRevisionId),
        locator: createEvidenceLocator(e.locator)
      })),
      discoveredBy: row.discovered_by as DiscoveredBy,
      disposition: row.disposition as FindingDisposition,
      rationale: row.rationale ?? undefined,
      actorId: row.actor_id ? createActorId(row.actor_id) : undefined,
      baselineId: row.baseline_id ? createRequirementsBaselineId(row.baseline_id) : undefined,
      originatingProjectionId: row.originating_projection_id ?? undefined,
      severity: row.severity ? (row.severity as FindingSeverity) : undefined,
      impact: row.impact ?? undefined,
      missingEvidence: rawMissingEvidence,
      stableKey: row.stable_key ?? undefined,
      inputDigest: row.input_digest ?? undefined,
      priorityRank: row.priority_rank ?? undefined,
      analysisSource: row.analysis_source
        ? (row.analysis_source as FindingAnalysisSource)
        : undefined,
      supersedesFindingId: row.supersedes_finding_id
        ? createFindingId(row.supersedes_finding_id)
        : undefined,
      supersededByFindingId: row.superseded_by_finding_id
        ? createFindingId(row.superseded_by_finding_id)
        : undefined,
      scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
    });
  }

  async listCandidateFindings(
    scope?: InitiativeScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly CandidateFinding[]> {
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const result = await executor.query<{ id: string }>(
      `SELECT id FROM candidate_findings WHERE product_id = $1 AND initiative_id = $2 ORDER BY id ASC;`,
      [effectiveScope.productId, effectiveScope.initiativeId]
    );
    const findings: CandidateFinding[] = [];
    for (const row of result.rows) {
      const f = await this.getCandidateFinding(createFindingId(row.id), effectiveScope, executor);
      if (f) {
        findings.push(f);
      }
    }
    return Object.freeze(findings);
  }

  private async validateFindingRecord(
    record: FindingReconciliationRecord,
    finding: CandidateFinding,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    if (!FINDING_DISPOSITIONS.includes(record.previousDisposition)) {
      throw new Error(`Invalid previousDisposition: '${String(record.previousDisposition)}'`);
    }
    if (!FINDING_DISPOSITIONS.includes(record.newDisposition)) {
      throw new Error(`Invalid newDisposition: '${String(record.newDisposition)}'`);
    }
    if (record.previousDisposition === record.newDisposition) {
      throw new Error(
        `Transition must change disposition: previous and new are both '${record.previousDisposition}'`
      );
    }

    const effectiveScope = resolveEffectiveInitiativeScope(finding.scope ?? record.scope);
    const history = await this.listReconciliationRecords(
      'finding',
      record.entityId,
      effectiveScope,
      executor
    );
    if (history.length > 0) {
      const lastRecord = history[history.length - 1];
      if (record.previousDisposition !== lastRecord.newDisposition) {
        throw new Error(
          `Transition continuity broken for finding '${record.entityId}': expected previousDisposition '${lastRecord.newDisposition}', got '${record.previousDisposition}'`
        );
      }
    } else {
      const matchesPrevious = finding.disposition === record.previousDisposition;
      const matchesAlreadyUpdated =
        record.previousDisposition === 'OPEN' && finding.disposition === record.newDisposition;
      if (!matchesPrevious && !matchesAlreadyUpdated) {
        throw new Error(
          `Transition continuity broken for finding '${record.entityId}': finding disposition '${finding.disposition}' matches neither previousDisposition '${record.previousDisposition}' nor newDisposition '${record.newDisposition}'`
        );
      }
    }
  }

  async transitionCandidateFinding(
    finding: CandidateFinding,
    record: FindingReconciliationRecord,
    expectedCurrentDisposition?: FindingDisposition
  ): Promise<void> {
    assertSafeIdentifier(finding.id, 'findingId');
    assertSafeIdentifier(record.id, 'reconciliationRecordId');
    if (typeof record.rationale !== 'string' || record.rationale.trim().length === 0) {
      throw new Error('Reconciliation record rationale must be a non-empty string');
    }

    const effectiveScope = resolveEffectiveInitiativeScope(finding.scope ?? record.scope);

    return this.activeDb.transaction(async (tx) => {
      await tx.query(
        'SELECT id FROM candidate_findings WHERE id = $1 AND product_id = $2 AND initiative_id = $3 FOR UPDATE;',
        [finding.id, effectiveScope.productId, effectiveScope.initiativeId]
      );
      const current = await this.getCandidateFinding(finding.id, effectiveScope, tx);
      if (!current) {
        throw new Error(`Referenced finding '${finding.id}' does not exist`);
      }

      const expectedDisp = expectedCurrentDisposition ?? record.previousDisposition;
      if (current.disposition !== expectedDisp) {
        throw new FindingDispositionConflictError(
          finding.id,
          expectedDisp,
          current.disposition,
          `Concurrency conflict for finding '${finding.id}': current disposition '${current.disposition}' does not match expected '${expectedDisp}'`
        );
      }

      if (current.id !== finding.id) {
        throw new Error(
          `Transition finding id mismatch: expected '${current.id}', got '${finding.id}'`
        );
      }
      if (current.type !== finding.type) {
        throw new Error(
          `Cannot mutate immutable finding type from '${current.type}' to '${finding.type}' during transition`
        );
      }
      if (current.discoveredBy !== finding.discoveredBy) {
        throw new Error(
          `Cannot mutate immutable finding discoveredBy from '${current.discoveredBy}' to '${finding.discoveredBy}' during transition`
        );
      }
      if (
        current.affectedRequirementRevisions.length !==
          finding.affectedRequirementRevisions.length ||
        !current.affectedRequirementRevisions.every(
          (val, idx) => val === finding.affectedRequirementRevisions[idx]
        )
      ) {
        throw new Error(
          `Cannot mutate immutable finding affectedRequirementRevisions during transition`
        );
      }
      if (
        current.evidence.length !== finding.evidence.length ||
        !current.evidence.every((refA, idx) => {
          const refB = finding.evidence[idx];
          return (
            refB !== undefined &&
            refA.sourceRevisionId === refB.sourceRevisionId &&
            refA.locator === refB.locator
          );
        })
      ) {
        throw new Error(`Cannot mutate immutable finding evidence during transition`);
      }

      if (current.severity !== finding.severity) {
        throw new Error(`Cannot mutate immutable finding severity during transition`);
      }
      if (current.stableKey !== finding.stableKey) {
        throw new Error(`Cannot mutate immutable finding stableKey during transition`);
      }
      if (current.inputDigest !== finding.inputDigest) {
        throw new Error(`Cannot mutate immutable finding inputDigest during transition`);
      }
      if (current.analysisSource !== finding.analysisSource) {
        throw new Error(`Cannot mutate immutable finding analysisSource during transition`);
      }
      if (current.impact !== finding.impact) {
        throw new Error(`Cannot mutate immutable finding impact during transition`);
      }
      if (
        (current.missingEvidence?.length ?? 0) !== (finding.missingEvidence?.length ?? 0) ||
        !(current.missingEvidence ?? []).every((val, idx) => val === finding.missingEvidence?.[idx])
      ) {
        throw new Error(`Cannot mutate immutable finding missingEvidence during transition`);
      }
      if (current.supersedesFindingId !== finding.supersedesFindingId) {
        throw new Error(`Cannot mutate immutable finding supersedesFindingId during transition`);
      }

      if (record.entityType !== 'finding') {
        throw new Error(
          `Reconciliation record entityType must be 'finding', got '${record.entityType}'`
        );
      }
      if (record.entityId !== finding.id) {
        throw new Error(
          `Reconciliation record entityId '${record.entityId}' does not match finding id '${finding.id}'`
        );
      }
      if (record.previousDisposition !== current.disposition) {
        throw new Error(
          `Reconciliation record previousDisposition '${record.previousDisposition}' does not match current finding disposition '${current.disposition}'`
        );
      }
      if (record.newDisposition !== finding.disposition) {
        throw new Error(
          `Reconciliation record newDisposition '${record.newDisposition}' does not match proposed finding disposition '${finding.disposition}'`
        );
      }

      const normalizedRecordRationale = record.rationale.trim();
      const normalizedFindingRationale = (finding.rationale ?? '').trim();
      if (normalizedRecordRationale !== normalizedFindingRationale) {
        throw new Error(`Reconciliation record rationale does not match finding rationale`);
      }

      await this.validateFindingRecord(record, current, tx);

      const updateResult = await tx.query(
        `UPDATE candidate_findings
         SET disposition = $1, rationale = $2, superseded_by_finding_id = $3, version = version + 1, updated_at = NOW()
         WHERE id = $4 AND disposition = $5 AND product_id = $6 AND initiative_id = $7;`,
        [
          finding.disposition,
          finding.rationale ?? null,
          finding.supersededByFindingId ?? null,
          finding.id,
          expectedDisp,
          effectiveScope.productId,
          effectiveScope.initiativeId
        ]
      );

      if (updateResult.rowCount === 0) {
        throw new FindingDispositionConflictError(
          finding.id,
          expectedDisp,
          current.disposition,
          `Concurrency conflict for finding '${finding.id}': conditional update failed`
        );
      }

      await tx.query(
        `INSERT INTO reconciliation_records (
           id, entity_type, entity_id, previous_disposition, new_disposition,
           rationale, actor_id, recorded_at, product_id, initiative_id
         ) VALUES ($1, 'finding', $2, $3, $4, $5, $6, $7, $8, $9);`,
        [
          record.id,
          record.entityId,
          record.previousDisposition,
          record.newDisposition,
          record.rationale,
          record.actorId ?? null,
          record.recordedAt,
          effectiveScope.productId,
          effectiveScope.initiativeId
        ]
      );
    });
  }

  // --- RECONCILIATION RECORDS ---

  async appendReconciliationRecord(
    record: ReconciliationRecord,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    if (typeof record.rationale !== 'string' || record.rationale.trim().length === 0) {
      throw new Error('Reconciliation record rationale must be a non-empty string');
    }
    assertSafeIdentifier(record.id, 'reconciliationRecordId');
    const effectiveScope = resolveEffectiveInitiativeScope(record.scope);

    if (record.entityType === 'finding') {
      assertSafeIdentifier(record.entityId, 'findingId');
      const finding = await this.getCandidateFinding(record.entityId, effectiveScope, executor);
      if (!finding) {
        throw new Error(`Referenced finding '${record.entityId}' does not exist`);
      }
      await this.validateFindingRecord(record, finding, executor);

      await executor.query(
        `INSERT INTO reconciliation_records (
           id, entity_type, entity_id, previous_disposition, new_disposition,
           rationale, actor_id, recorded_at, product_id, initiative_id
         ) VALUES ($1, 'finding', $2, $3, $4, $5, $6, $7, $8, $9);`,
        [
          record.id,
          record.entityId,
          record.previousDisposition,
          record.newDisposition,
          record.rationale,
          record.actorId ?? null,
          record.recordedAt,
          effectiveScope.productId,
          effectiveScope.initiativeId
        ]
      );
    } else if (record.entityType === 'requirement') {
      assertSafeIdentifier(record.entityId, 'requirementId');
      assertSafeIdentifier(record.requirementRevisionId, 'requirementRevisionId');

      const rev = await this.getRequirementRevision(
        record.requirementRevisionId,
        effectiveScope,
        executor
      );
      if (!rev) {
        throw new Error(
          `Referenced requirement revision '${record.requirementRevisionId}' does not exist`
        );
      }
      await this.validateRequirementRecord(record, rev, executor);

      await executor.query(
        `INSERT INTO reconciliation_records (
           id, entity_type, entity_id, requirement_revision_id, action,
           previous_review_state, new_review_state, previous_resolution_state,
           new_resolution_state, rationale, actor_id, recorded_at,
           product_id, initiative_id
         ) VALUES ($1, 'requirement', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13);`,
        [
          record.id,
          record.entityId,
          record.requirementRevisionId,
          record.action,
          record.previousReviewState ?? null,
          record.newReviewState,
          record.previousResolutionState ?? null,
          record.newResolutionState ?? null,
          record.rationale,
          record.actorId ?? null,
          record.recordedAt,
          effectiveScope.productId,
          effectiveScope.initiativeId
        ]
      );
    } else {
      throw new Error(`Unsupported entityType: '${(record as { entityType: string }).entityType}'`);
    }
  }

  async listReconciliationRecords(
    entityType: 'finding',
    entityId: FindingId,
    scope?: InitiativeScope,
    executor?: ISqlDatabaseClient
  ): Promise<readonly FindingReconciliationRecord[]>;
  async listReconciliationRecords(
    entityType: 'requirement',
    entityId: RequirementId,
    scope?: InitiativeScope,
    executor?: ISqlDatabaseClient
  ): Promise<readonly RequirementReconciliationRecord[]>;
  async listReconciliationRecords(
    entityType: 'finding' | 'requirement',
    entityId: FindingId | RequirementId,
    scope?: InitiativeScope,
    executor?: ISqlDatabaseClient
  ): Promise<readonly ReconciliationRecord[]>;
  async listReconciliationRecords(
    entityType: 'finding' | 'requirement',
    entityId: FindingId | RequirementId,
    scope?: InitiativeScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly ReconciliationRecord[]> {
    assertSafeIdentifier(entityId, entityType === 'finding' ? 'findingId' : 'requirementId');
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const result = await executor.query<{
      id: string;
      entity_type: string;
      entity_id: string;
      requirement_revision_id?: string | null;
      action?: string | null;
      previous_review_state?: string | null;
      new_review_state?: string | null;
      previous_resolution_state?: string | null;
      new_resolution_state?: string | null;
      previous_disposition?: string | null;
      new_disposition?: string | null;
      rationale: string;
      actor_id?: string | null;
      recorded_at: string | Date;
      product_id: string;
      initiative_id: string;
    }>(
      `SELECT * FROM reconciliation_records
       WHERE entity_type = $1 AND entity_id = $2 AND product_id = $3 AND initiative_id = $4
       ORDER BY recorded_at ASC, id ASC;`,
      [entityType, entityId, effectiveScope.productId, effectiveScope.initiativeId]
    );

    return Object.freeze(
      result.rows.map((row) => {
        const recordedAt = createInstant(
          row.recorded_at instanceof Date ? row.recorded_at.toISOString() : row.recorded_at
        );
        const rowScope = columnsToInitiativeScope(row.product_id, row.initiative_id);
        if (row.entity_type === 'finding') {
          const rec: FindingReconciliationRecord = {
            id: row.id,
            entityType: 'finding',
            entityId: createFindingId(row.entity_id),
            previousDisposition: row.previous_disposition as FindingDisposition,
            newDisposition: row.new_disposition as FindingDisposition,
            rationale: row.rationale,
            actorId: row.actor_id ? createActorId(row.actor_id) : undefined,
            recordedAt,
            scope: rowScope
          };
          return rec;
        } else {
          const rec: RequirementReconciliationRecord = {
            id: row.id,
            entityType: 'requirement',
            entityId: createRequirementId(row.entity_id),
            requirementRevisionId: createRequirementRevisionId(row.requirement_revision_id!),
            action: row.action as RequirementReconciliationAction,
            previousReviewState: row.previous_review_state
              ? (row.previous_review_state as RequirementReviewState)
              : undefined,
            newReviewState: row.new_review_state as RequirementReviewState,
            previousResolutionState: row.previous_resolution_state
              ? (row.previous_resolution_state as RequirementResolutionState)
              : undefined,
            newResolutionState: row.new_resolution_state
              ? (row.new_resolution_state as RequirementResolutionState)
              : undefined,
            rationale: row.rationale,
            actorId: row.actor_id ? createActorId(row.actor_id) : undefined,
            recordedAt,
            scope: rowScope
          };
          return rec;
        }
      })
    );
  }

  async listAllReconciliationRecords(
    scope?: InitiativeScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly ReconciliationRecord[]> {
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const result = await executor.query<{
      id: string;
      entity_type: string;
      entity_id: string;
      requirement_revision_id?: string | null;
      action?: string | null;
      previous_review_state?: string | null;
      new_review_state?: string | null;
      previous_resolution_state?: string | null;
      new_resolution_state?: string | null;
      previous_disposition?: string | null;
      new_disposition?: string | null;
      rationale: string;
      actor_id?: string | null;
      recorded_at: string | Date;
      product_id: string;
      initiative_id: string;
    }>(
      `SELECT * FROM reconciliation_records
       WHERE product_id = $1 AND initiative_id = $2
       ORDER BY recorded_at ASC, id ASC;`,
      [effectiveScope.productId, effectiveScope.initiativeId]
    );

    return Object.freeze(
      result.rows.map((row) => {
        const recordedAt = createInstant(
          row.recorded_at instanceof Date ? row.recorded_at.toISOString() : row.recorded_at
        );
        const rowScope = columnsToInitiativeScope(row.product_id, row.initiative_id);
        if (row.entity_type === 'finding') {
          const rec: FindingReconciliationRecord = {
            id: row.id,
            entityType: 'finding',
            entityId: createFindingId(row.entity_id),
            previousDisposition: row.previous_disposition as FindingDisposition,
            newDisposition: row.new_disposition as FindingDisposition,
            rationale: row.rationale,
            actorId: row.actor_id ? createActorId(row.actor_id) : undefined,
            recordedAt,
            scope: rowScope
          };
          return rec;
        } else {
          const rec: RequirementReconciliationRecord = {
            id: row.id,
            entityType: 'requirement',
            entityId: createRequirementId(row.entity_id),
            requirementRevisionId: createRequirementRevisionId(row.requirement_revision_id!),
            action: row.action as RequirementReconciliationAction,
            previousReviewState: row.previous_review_state
              ? (row.previous_review_state as RequirementReviewState)
              : undefined,
            newReviewState: row.new_review_state as RequirementReviewState,
            previousResolutionState: row.previous_resolution_state
              ? (row.previous_resolution_state as RequirementResolutionState)
              : undefined,
            newResolutionState: row.new_resolution_state
              ? (row.new_resolution_state as RequirementResolutionState)
              : undefined,
            rationale: row.rationale,
            actorId: row.actor_id ? createActorId(row.actor_id) : undefined,
            recordedAt,
            scope: rowScope
          };
          return rec;
        }
      })
    );
  }

  // --- BASELINES ---

  async saveRequirementsBaselineConditional(
    baseline: RequirementsBaseline,
    expectedLatestRevisionIds: readonly RequirementRevisionId[],
    expectedLatestPolicyConstraintRevisionIds?: readonly PolicyConstraintRevisionId[]
  ): Promise<void> {
    assertSafeIdentifier(baseline.id, 'baselineId');
    const scope = resolveEffectiveInitiativeScope(baseline.scope);

    return this.activeDb.transaction(async (tx) => {
      await tx.query('SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;').catch(() => {});

      // 1. Manifest equality enforcement: baseline manifest must match expectations exactly
      const baselineReqSet = new Set(baseline.requirementRevisions);
      const expectedReqSet = new Set(expectedLatestRevisionIds);
      if (
        baselineReqSet.size !== expectedReqSet.size ||
        baseline.requirementRevisions.length !== expectedLatestRevisionIds.length ||
        !expectedLatestRevisionIds.every((id) => baselineReqSet.has(id))
      ) {
        const violations: BaselineMembershipViolation[] = baseline.requirementRevisions
          .filter((id) => !expectedReqSet.has(id))
          .map((id) => ({
            revisionId: id,
            requirementId: id,
            reasons: [
              'Baseline requirement revision manifest does not match expected latest revisions'
            ]
          }));
        if (violations.length === 0) {
          violations.push({
            revisionId: 'manifest-mismatch',
            requirementId: 'manifest',
            reasons: [
              'Baseline requirement revision count or elements mismatch expected latest revisions'
            ]
          });
        }
        throw new InvalidBaselineMembershipError(violations);
      }

      const baselinePolList = baseline.policyConstraintRevisions ?? [];
      const expectedPolList = expectedLatestPolicyConstraintRevisionIds ?? [];
      const baselinePolSet = new Set(baselinePolList);
      const expectedPolSet = new Set(expectedPolList);
      if (
        baselinePolSet.size !== expectedPolSet.size ||
        baselinePolList.length !== expectedPolList.length ||
        !expectedPolList.every((id) => baselinePolSet.has(id))
      ) {
        const violations: BaselineMembershipViolation[] = baselinePolList
          .filter((id) => !expectedPolSet.has(id))
          .map((id) => ({
            revisionId: id,
            requirementId: id,
            reasons: [
              'Baseline policy constraint revisions manifest does not match expected latest policy constraint revisions'
            ]
          }));
        if (violations.length === 0) {
          violations.push({
            revisionId: 'manifest-mismatch',
            requirementId: 'manifest',
            reasons: [
              'Baseline policy constraint revisions count or elements mismatch expected latest policy constraint revisions'
            ]
          });
        }
        throw new InvalidBaselineMembershipError(violations);
      }

      // 2. Verify existence and lock parent row + head revision for each requirement
      for (const rawRevId of expectedLatestRevisionIds) {
        const expectedRevId = createRequirementRevisionId(rawRevId);
        assertSafeIdentifier(expectedRevId, 'requirementRevisionId');

        const revCheck = await tx.query<{
          requirement_id: string;
          product_id: string;
          initiative_id: string;
        }>(
          `SELECT requirement_id, product_id, initiative_id FROM requirement_revisions WHERE id = $1;`,
          [expectedRevId]
        );
        if (revCheck.rows.length === 0) {
          throw new UnknownRequirementRevisionError(expectedRevId);
        }
        if (
          revCheck.rows[0].product_id !== scope.productId ||
          revCheck.rows[0].initiative_id !== scope.initiativeId
        ) {
          throw new CrossScopeOwnershipError(
            `Requirement revision '${expectedRevId}' belongs to '${revCheck.rows[0].product_id}/${revCheck.rows[0].initiative_id}', not '${scope.productId}/${scope.initiativeId}'`
          );
        }
        const reqId = revCheck.rows[0].requirement_id;

        await tx.query(`SELECT id FROM requirements WHERE id = $1 FOR UPDATE;`, [reqId]);

        const latestQuery = await tx.query<{ id: string }>(
          `SELECT id FROM requirement_revisions
           WHERE requirement_id = $1 AND product_id = $2 AND initiative_id = $3
           ORDER BY revision DESC
           LIMIT 1 FOR UPDATE;`,
          [reqId, scope.productId, scope.initiativeId]
        );
        const latest = latestQuery.rows.length > 0 ? latestQuery.rows[0] : undefined;
        if (!latest || latest.id !== expectedRevId) {
          throw new StaleRevisionTargetError(expectedRevId, latest?.id ?? 'none');
        }
      }

      // 3. Verify existence and lock parent row + head revision for each policy constraint
      for (const rawPolId of expectedPolList) {
        const expectedPolRevId = createPolicyConstraintRevisionId(rawPolId);
        assertSafeIdentifier(expectedPolRevId, 'policyConstraintRevisionId');

        const polCheck = await tx.query<{
          policy_constraint_id: string;
          product_id: string;
          initiative_id: string | null;
          scope_kind: string;
        }>(
          `SELECT policy_constraint_id, product_id, initiative_id, scope_kind FROM policy_constraint_revisions WHERE id = $1;`,
          [expectedPolRevId]
        );
        if (polCheck.rows.length === 0) {
          throw new UnknownPolicyConstraintRevisionError(expectedPolRevId);
        }
        const polScope = columnsToPlanningScope(
          polCheck.rows[0].product_id,
          polCheck.rows[0].initiative_id,
          polCheck.rows[0].scope_kind
        );
        if (!isPlanningScopeVisible(polScope, scope)) {
          throw new CrossScopeOwnershipError(
            `Policy constraint revision '${expectedPolRevId}' is not visible to initiative scope '${scope.productId}/${scope.initiativeId}'`
          );
        }
        const polId = polCheck.rows[0].policy_constraint_id;

        await tx.query(`SELECT id FROM policy_constraints WHERE id = $1 FOR UPDATE;`, [polId]);

        const latestQuery = await tx.query<{ id: string }>(
          `SELECT id FROM policy_constraint_revisions
           WHERE policy_constraint_id = $1
           ORDER BY revision DESC
           LIMIT 1 FOR UPDATE;`,
          [polId]
        );
        const latest = latestQuery.rows.length > 0 ? latestQuery.rows[0] : undefined;
        if (!latest || latest.id !== expectedPolRevId) {
          throw new StaleRevisionTargetError(expectedPolRevId, latest?.id ?? 'none');
        }
      }

      // 3. Query candidate_findings for open blocking findings
      const openFindingsQuery = await tx.query<{
        id: string;
        type: string;
        affected_requirement_revisions: string | string[];
        evidence: string | unknown[];
        discovered_by: string;
        disposition: string;
        rationale: string | null;
        severity: string | null;
      }>(
        `SELECT id, type, affected_requirement_revisions, evidence, discovered_by, disposition, rationale, severity
         FROM candidate_findings
         WHERE disposition = 'OPEN' AND product_id = $1 AND initiative_id = $2;`,
        [scope.productId, scope.initiativeId]
      );

      // Build lineage closure for expected requirement revisions
      const closure = new Set<string>();
      for (const revId of expectedLatestRevisionIds) {
        closure.add(revId);
        let curr: string | null = revId;
        while (curr) {
          const res: { rows: readonly { supersedes: string | null }[] } = await tx.query<{
            supersedes: string | null;
          }>(
            `SELECT supersedes FROM requirement_revisions WHERE id = $1 AND product_id = $2 AND initiative_id = $3;`,
            [curr, scope.productId, scope.initiativeId]
          );
          curr = res.rows.length > 0 && res.rows[0].supersedes ? res.rows[0].supersedes : null;
          if (curr) {
            if (closure.has(curr)) break;
            closure.add(curr);
          }
        }
      }

      const includeScopeWideBlockers = !isLegacyScope(scope);
      const blockingMatches: BlockingFindingMatch[] = [];
      for (const findingRow of openFindingsQuery.rows) {
        const rawAffected =
          typeof findingRow.affected_requirement_revisions === 'string'
            ? JSON.parse(findingRow.affected_requirement_revisions)
            : (findingRow.affected_requirement_revisions ?? []);
        const affectedList = (rawAffected as string[]) ?? [];
        const findingStub = createCandidateFinding({
          id: createFindingId(findingRow.id),
          type: findingRow.type as FindingType,
          disposition: 'OPEN',
          affectedRequirementRevisions: affectedList.map(createRequirementRevisionId),
          evidence: [],
          discoveredBy: findingRow.discovered_by as DiscoveredBy,
          rationale: findingRow.rationale ?? undefined,
          severity: findingRow.severity ? (findingRow.severity as FindingSeverity) : undefined
        });

        if (!isBlockingCandidateFinding(findingStub)) {
          continue;
        }

        if (includeScopeWideBlockers && affectedList.length === 0) {
          blockingMatches.push({
            finding: findingStub,
            id: findingStub.id,
            type: findingStub.type,
            disposition: findingStub.disposition,
            affectedRequirementRevisions: findingStub.affectedRequirementRevisions,
            evidence: findingStub.evidence,
            discoveredBy: findingStub.discoveredBy,
            rationale: findingStub.rationale
          });
          continue;
        }

        for (const aff of affectedList) {
          if (closure.has(aff)) {
            blockingMatches.push({
              finding: findingStub,
              id: findingStub.id,
              type: findingStub.type,
              disposition: findingStub.disposition,
              affectedRequirementRevisions: findingStub.affectedRequirementRevisions,
              evidence: findingStub.evidence,
              discoveredBy: findingStub.discoveredBy,
              rationale: findingStub.rationale,
              affectedRevisionId: createRequirementRevisionId(aff),
              matchedRevisionId: createRequirementRevisionId(aff),
              proposedRevisionId: createRequirementRevisionId(aff)
            });
            break;
          }
        }
      }

      if (blockingMatches.length > 0) {
        throw new BlockedByOpenFindingsError(blockingMatches);
      }

      if (baseline.supersedesBaselineId !== undefined) {
        assertSafeIdentifier(baseline.supersedesBaselineId, 'supersedesBaselineId');
        const predRes = await tx.query<{ product_id: string; initiative_id: string }>(
          `SELECT product_id, initiative_id FROM baselines WHERE id = $1;`,
          [baseline.supersedesBaselineId]
        );
        if (predRes.rows.length === 0) {
          throw new UnknownRequirementsBaselineError(baseline.supersedesBaselineId);
        }
        if (
          predRes.rows[0].product_id !== scope.productId ||
          predRes.rows[0].initiative_id !== scope.initiativeId
        ) {
          throw new CrossScopeOwnershipError(
            `Predecessor baseline '${baseline.supersedesBaselineId}' belongs to '${predRes.rows[0].product_id}/${predRes.rows[0].initiative_id}', not '${scope.productId}/${scope.initiativeId}'`
          );
        }
      }

      try {
        await tx.query(
          `INSERT INTO baselines (
            id, requirement_revisions, policy_constraint_revisions, created_at, created_by, product_id, initiative_id,
            supersedes_baseline_id, supersession_rationale, context_manifest_id, context_manifest_hash, pinned_design_revisions, session_id
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13);`,
          [
            baseline.id,
            JSON.stringify(baseline.requirementRevisions),
            JSON.stringify(baseline.policyConstraintRevisions ?? []),
            baseline.createdAt,
            baseline.createdBy,
            scope.productId,
            scope.initiativeId,
            baseline.supersedesBaselineId ?? null,
            baseline.supersessionRationale ?? null,
            baseline.contextManifestId ?? null,
            baseline.contextManifestHash ?? null,
            baseline.pinnedDesignRevisions !== undefined
              ? JSON.stringify(baseline.pinnedDesignRevisions)
              : null,
            baseline.sessionId ?? null
          ]
        );
      } catch (err) {
        if (isDuplicateKeyError(err)) {
          throw new ImmutableRecordConflictError(
            `baselines/${baseline.id}`,
            `Baseline '${baseline.id}' already exists`
          );
        }
        throw err;
      }
    });
  }

  async saveRequirementsBaseline(
    baseline: RequirementsBaseline,
    expectedLatestRevisionIds?: readonly RequirementRevisionId[],
    expectedLatestPolicyConstraintRevisionIds?: readonly PolicyConstraintRevisionId[]
  ): Promise<void> {
    if (
      expectedLatestRevisionIds !== undefined ||
      expectedLatestPolicyConstraintRevisionIds !== undefined
    ) {
      return this.saveRequirementsBaselineConditional(
        baseline,
        expectedLatestRevisionIds ?? [],
        expectedLatestPolicyConstraintRevisionIds
      );
    }
    assertSafeIdentifier(baseline.id, 'baselineId');
    const scope = resolveEffectiveInitiativeScope(baseline.scope);
    for (const reqRevId of baseline.requirementRevisions) {
      assertSafeIdentifier(reqRevId, 'requirementRevisionId');
      const res = await this.activeDb.query<{ product_id: string; initiative_id: string }>(
        `SELECT product_id, initiative_id FROM requirement_revisions WHERE id = $1;`,
        [reqRevId]
      );
      if (res.rows.length === 0) {
        throw new UnknownRequirementRevisionError(reqRevId);
      }
      if (
        res.rows[0].product_id !== scope.productId ||
        res.rows[0].initiative_id !== scope.initiativeId
      ) {
        throw new CrossScopeOwnershipError(
          `Requirement revision '${reqRevId}' belongs to '${res.rows[0].product_id}/${res.rows[0].initiative_id}', not '${scope.productId}/${scope.initiativeId}'`
        );
      }
    }
    for (const polRevId of baseline.policyConstraintRevisions ?? []) {
      assertSafeIdentifier(polRevId, 'policyConstraintRevisionId');
      const res = await this.activeDb.query<{
        product_id: string;
        initiative_id: string | null;
        scope_kind: string;
      }>(
        `SELECT product_id, initiative_id, scope_kind FROM policy_constraint_revisions WHERE id = $1;`,
        [polRevId]
      );
      if (res.rows.length === 0) {
        throw new UnknownPolicyConstraintRevisionError(polRevId);
      }
      const polScope = columnsToPlanningScope(
        res.rows[0].product_id,
        res.rows[0].initiative_id,
        res.rows[0].scope_kind
      );
      if (!isPlanningScopeVisible(polScope, scope)) {
        throw new CrossScopeOwnershipError(
          `Policy constraint revision '${polRevId}' is not visible to initiative scope '${scope.productId}/${scope.initiativeId}'`
        );
      }
    }
    if (baseline.supersedesBaselineId !== undefined) {
      assertSafeIdentifier(baseline.supersedesBaselineId, 'supersedesBaselineId');
      const predRes = await this.activeDb.query<{ product_id: string; initiative_id: string }>(
        `SELECT product_id, initiative_id FROM baselines WHERE id = $1;`,
        [baseline.supersedesBaselineId]
      );
      if (predRes.rows.length === 0) {
        throw new UnknownRequirementsBaselineError(baseline.supersedesBaselineId);
      }
      if (
        predRes.rows[0].product_id !== scope.productId ||
        predRes.rows[0].initiative_id !== scope.initiativeId
      ) {
        throw new CrossScopeOwnershipError(
          `Predecessor baseline '${baseline.supersedesBaselineId}' belongs to '${predRes.rows[0].product_id}/${predRes.rows[0].initiative_id}', not '${scope.productId}/${scope.initiativeId}'`
        );
      }
    }
    try {
      await this.activeDb.query(
        `INSERT INTO baselines (
          id, requirement_revisions, policy_constraint_revisions, created_at, created_by, product_id, initiative_id,
          supersedes_baseline_id, supersession_rationale, context_manifest_id, context_manifest_hash, pinned_design_revisions, session_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13);`,
        [
          baseline.id,
          JSON.stringify(baseline.requirementRevisions),
          JSON.stringify(baseline.policyConstraintRevisions ?? []),
          baseline.createdAt,
          baseline.createdBy,
          scope.productId,
          scope.initiativeId,
          baseline.supersedesBaselineId ?? null,
          baseline.supersessionRationale ?? null,
          baseline.contextManifestId ?? null,
          baseline.contextManifestHash ?? null,
          baseline.pinnedDesignRevisions !== undefined
            ? JSON.stringify(baseline.pinnedDesignRevisions)
            : null,
          baseline.sessionId ?? null
        ]
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ImmutableRecordConflictError(
          `baselines/${baseline.id}`,
          `Baseline '${baseline.id}' already exists`
        );
      }
      throw err;
    }
  }

  async getRequirementsBaseline(
    id: RequirementsBaselineId,
    scope?: InitiativeScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<RequirementsBaseline | undefined> {
    assertSafeIdentifier(id, 'baselineId');
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const result = await executor.query<{
      id: string;
      requirement_revisions: string | string[];
      policy_constraint_revisions?: string | string[] | null;
      created_at: string | Date;
      created_by: string;
      product_id: string;
      initiative_id: string;
      supersedes_baseline_id?: string | null;
      supersession_rationale?: string | null;
      context_manifest_id?: string | null;
      context_manifest_hash?: string | null;
      pinned_design_revisions?: string | BaselinePinnedDesignRevision[] | null;
      session_id?: string | null;
    }>(`SELECT * FROM baselines WHERE id = $1 AND product_id = $2 AND initiative_id = $3;`, [
      id,
      effectiveScope.productId,
      effectiveScope.initiativeId
    ]);

    if (result.rows.length === 0) {
      return undefined;
    }

    const row = result.rows[0];
    const rawReqs =
      typeof row.requirement_revisions === 'string'
        ? JSON.parse(row.requirement_revisions)
        : row.requirement_revisions;
    const rawPols = row.policy_constraint_revisions
      ? typeof row.policy_constraint_revisions === 'string'
        ? JSON.parse(row.policy_constraint_revisions)
        : row.policy_constraint_revisions
      : [];
    const rawPinnedDesigns = row.pinned_design_revisions
      ? typeof row.pinned_design_revisions === 'string'
        ? (JSON.parse(row.pinned_design_revisions) as BaselinePinnedDesignRevision[])
        : row.pinned_design_revisions
      : undefined;

    return Object.freeze({
      id: createRequirementsBaselineId(row.id),
      requirementRevisions: Object.freeze(
        (rawReqs as string[]).map((r) => createRequirementRevisionId(r))
      ),
      policyConstraintRevisions: Object.freeze(
        (rawPols as string[]).map((p) => createPolicyConstraintRevisionId(p))
      ),
      createdAt: createInstant(
        row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at
      ),
      createdBy: createReviewerId(row.created_by),
      scope: columnsToInitiativeScope(row.product_id, row.initiative_id),
      ...(row.supersedes_baseline_id
        ? { supersedesBaselineId: createRequirementsBaselineId(row.supersedes_baseline_id) }
        : {}),
      ...(row.supersession_rationale ? { supersessionRationale: row.supersession_rationale } : {}),
      ...(row.context_manifest_id
        ? { contextManifestId: createContextManifestId(row.context_manifest_id) }
        : {}),
      ...(row.context_manifest_hash ? { contextManifestHash: row.context_manifest_hash } : {}),
      ...(rawPinnedDesigns !== undefined
        ? { pinnedDesignRevisions: Object.freeze(rawPinnedDesigns.map((d) => Object.freeze(d))) }
        : {}),
      ...(row.session_id ? { sessionId: createDiscoverySessionId(row.session_id) } : {})
    });
  }

  async listRequirementsBaselines(
    scope?: InitiativeScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly RequirementsBaseline[]> {
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const result = await executor.query<{ id: string }>(
      `SELECT id FROM baselines WHERE product_id = $1 AND initiative_id = $2 ORDER BY created_at ASC, id ASC;`,
      [effectiveScope.productId, effectiveScope.initiativeId]
    );
    const baselines: RequirementsBaseline[] = [];
    for (const row of result.rows) {
      const b = await this.getRequirementsBaseline(
        createRequirementsBaselineId(row.id),
        effectiveScope,
        executor
      );
      if (b) {
        baselines.push(b);
      }
    }
    return Object.freeze(baselines);
  }

  // --- POLICY CONSTRAINTS ---

  async savePolicyConstraintRevision(
    revision: PolicyConstraintRevision,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    assertSafeIdentifier(revision.id, 'policyConstraintRevisionId');
    assertSafeIdentifier(revision.policyConstraintId, 'policyConstraintId');
    const { productId, initiativeId, scopeKind } = planningScopeToColumns(
      revision.scope,
      'product'
    );

    const existingPol = await executor.query<{
      product_id: string;
      initiative_id: string | null;
      scope_kind: string;
    }>(`SELECT product_id, initiative_id, scope_kind FROM policy_constraints WHERE id = $1;`, [
      revision.policyConstraintId
    ]);
    if (existingPol.rows.length > 0) {
      const existingScope = columnsToPlanningScope(
        existingPol.rows[0].product_id,
        existingPol.rows[0].initiative_id,
        existingPol.rows[0].scope_kind
      );
      if (
        existingScope.productId !== productId ||
        existingScope.kind !== scopeKind ||
        (existingScope.kind === 'initiative' && existingScope.initiativeId !== initiativeId)
      ) {
        throw new CrossScopeOwnershipError(
          `Policy constraint '${revision.policyConstraintId}' already belongs to a different scope ('${existingScope.productId}')`
        );
      }
    } else {
      await executor.query(
        `INSERT INTO policy_constraints (id, product_id, initiative_id, scope_kind)
         VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING;`,
        [revision.policyConstraintId, productId, initiativeId, scopeKind]
      );
    }

    const latestQuery = await executor.query<{ id: string }>(
      `SELECT id FROM policy_constraint_revisions
       WHERE policy_constraint_id = $1 AND product_id = $2
       ORDER BY revision DESC
       LIMIT 1;`,
      [revision.policyConstraintId, productId]
    );
    const latest = latestQuery.rows.length > 0 ? latestQuery.rows[0] : undefined;

    if (revision.supersedes !== undefined) {
      if (!latest || latest.id !== revision.supersedes) {
        throw new StaleRevisionTargetError(revision.supersedes, latest?.id ?? 'none');
      }
    } else if (latest !== undefined && latest.id !== revision.id) {
      throw new StaleRevisionTargetError(revision.id, latest.id);
    }

    try {
      await executor.query(
        `INSERT INTO policy_constraint_revisions (
           id, policy_constraint_id, revision, statement, authority_reference,
           state, created_at, created_by, supersedes, product_id, initiative_id, scope_kind
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12);`,
        [
          revision.id,
          revision.policyConstraintId,
          revision.revision,
          revision.statement,
          revision.authorityReference,
          revision.state,
          revision.createdAt,
          revision.createdBy,
          revision.supersedes ?? null,
          productId,
          initiativeId,
          scopeKind
        ]
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ImmutableRecordConflictError(
          `policy-constraint-revisions/${revision.id}`,
          `Policy constraint revision '${revision.id}' already exists`
        );
      }
      throw err;
    }
  }

  async getPolicyConstraintRevision(
    id: PolicyConstraintRevisionId,
    scope?: PlanningScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<PolicyConstraintRevision | undefined> {
    assertSafeIdentifier(id, 'policyConstraintRevisionId');
    const effectiveScope = resolveEffectivePlanningScope(scope, 'initiative');
    const cond = this.buildPlanningScopeCondition(effectiveScope, 2);
    const result = await executor.query<{
      id: string;
      policy_constraint_id: string;
      revision: number;
      statement: string;
      authority_reference: string;
      state: string;
      created_at: string | Date;
      created_by: string;
      supersedes?: string | null;
      product_id: string;
      initiative_id: string | null;
      scope_kind: string;
    }>(`SELECT * FROM policy_constraint_revisions WHERE id = $1 AND ${cond.clause};`, [
      id,
      ...cond.params
    ]);

    if (result.rows.length === 0) {
      return undefined;
    }

    const row = result.rows[0];
    return createPolicyConstraintRevision({
      id: createPolicyConstraintRevisionId(row.id),
      policyConstraintId: createPolicyConstraintId(row.policy_constraint_id),
      revision: row.revision,
      statement: row.statement,
      authorityReference: row.authority_reference,
      state: row.state as PolicyConstraintState,
      createdAt: createInstant(
        row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at
      ),
      createdBy: row.created_by,
      supersedes: row.supersedes ? createPolicyConstraintRevisionId(row.supersedes) : undefined,
      scope: columnsToPlanningScope(row.product_id, row.initiative_id, row.scope_kind)
    });
  }

  async listPolicyConstraintRevisions(
    policyConstraintId: PolicyConstraintId,
    scope?: PlanningScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly PolicyConstraintRevision[]> {
    assertSafeIdentifier(policyConstraintId, 'policyConstraintId');
    const effectiveScope = resolveEffectivePlanningScope(scope, 'initiative');
    const cond = this.buildPlanningScopeCondition(effectiveScope, 2);
    const result = await executor.query<{ id: string }>(
      `SELECT id FROM policy_constraint_revisions
       WHERE policy_constraint_id = $1 AND ${cond.clause}
       ORDER BY revision ASC;`,
      [policyConstraintId, ...cond.params]
    );

    const revisions: PolicyConstraintRevision[] = [];
    for (const row of result.rows) {
      const rev = await this.getPolicyConstraintRevision(
        createPolicyConstraintRevisionId(row.id),
        effectiveScope,
        executor
      );
      if (rev) {
        revisions.push(rev);
      }
    }
    return Object.freeze(revisions);
  }

  async listPolicyConstraintIds(
    scope?: PlanningScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly PolicyConstraintId[]> {
    const effectiveScope = resolveEffectivePlanningScope(scope, 'initiative');
    const cond = this.buildPlanningScopeCondition(effectiveScope, 1);
    const result = await executor.query<{ id: string }>(
      `SELECT id FROM policy_constraints WHERE ${cond.clause} ORDER BY id ASC;`,
      [...cond.params]
    );
    return Object.freeze(result.rows.map((r) => createPolicyConstraintId(r.id)));
  }

  // --- ENGINEERING DECISIONS ---

  async saveEngineeringDecision(
    decision: EngineeringDecision,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    assertSafeIdentifier(decision.id, 'engineeringDecisionId');
    assertSafeIdentifier(decision.baselineId, 'baselineId');
    const scope = resolveEffectiveInitiativeScope(decision.scope);

    try {
      await executor.query(
        `INSERT INTO engineering_decisions (
           id, baseline_id, statement, rationale, requirement_revision_ids,
           policy_constraint_revision_ids, state, created_at, created_by,
           accepted_by, accepted_at, supersedes, transition_rationale, version,
           product_id, initiative_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 1, $14, $15);`,
        [
          decision.id,
          decision.baselineId,
          decision.statement,
          decision.rationale,
          JSON.stringify(decision.requirementRevisionIds ?? []),
          JSON.stringify(decision.policyConstraintRevisionIds ?? []),
          decision.state,
          decision.createdAt,
          decision.createdBy,
          decision.acceptedBy ?? null,
          decision.acceptedAt ?? null,
          decision.supersedes ?? null,
          decision.transitionRationale ?? null,
          scope.productId,
          scope.initiativeId
        ]
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ImmutableRecordConflictError(
          `engineering-decisions/${decision.id}`,
          `Engineering decision '${decision.id}' already exists`
        );
      }
      throw err;
    }
  }

  async updateEngineeringDecision(
    decision: EngineeringDecision,
    expectedCurrentState?: EngineeringDecisionState
  ): Promise<void> {
    assertSafeIdentifier(decision.id, 'engineeringDecisionId');
    const scope = resolveEffectiveInitiativeScope(decision.scope);

    return this.activeDb.transaction(async (tx) => {
      await tx.query(
        'SELECT id FROM engineering_decisions WHERE id = $1 AND product_id = $2 AND initiative_id = $3 FOR UPDATE;',
        [decision.id, scope.productId, scope.initiativeId]
      );
      const current = await this.getEngineeringDecision(decision.id, scope, tx);
      if (!current) {
        throw new UnknownEngineeringDecisionError(decision.id);
      }

      if (expectedCurrentState !== undefined && current.state !== expectedCurrentState) {
        throw new InvalidEngineeringDecisionStateError(
          `Conflict updating engineering decision '${decision.id}': expected state '${expectedCurrentState}', current state is '${current.state}'`
        );
      }

      const updateQuery =
        expectedCurrentState !== undefined
          ? `UPDATE engineering_decisions
             SET statement = $1, rationale = $2, requirement_revision_ids = $3,
                 policy_constraint_revision_ids = $4, state = $5, accepted_by = $6,
                 accepted_at = $7, supersedes = $8, transition_rationale = $9,
                 version = version + 1, updated_at = NOW()
             WHERE id = $10 AND product_id = $11 AND initiative_id = $12 AND state = $13;`
          : `UPDATE engineering_decisions
             SET statement = $1, rationale = $2, requirement_revision_ids = $3,
                 policy_constraint_revision_ids = $4, state = $5, accepted_by = $6,
                 accepted_at = $7, supersedes = $8, transition_rationale = $9,
                 version = version + 1, updated_at = NOW()
             WHERE id = $10 AND product_id = $11 AND initiative_id = $12;`;

      const params = [
        decision.statement,
        decision.rationale,
        JSON.stringify(decision.requirementRevisionIds ?? []),
        JSON.stringify(decision.policyConstraintRevisionIds ?? []),
        decision.state,
        decision.acceptedBy ?? null,
        decision.acceptedAt ?? null,
        decision.supersedes ?? null,
        decision.transitionRationale ?? null,
        decision.id,
        scope.productId,
        scope.initiativeId
      ];
      if (expectedCurrentState !== undefined) {
        params.push(expectedCurrentState);
      }

      const result = await tx.query(updateQuery, params);
      if (result.rowCount === 0) {
        throw new InvalidEngineeringDecisionStateError(
          `Conflict updating engineering decision '${decision.id}': conditional update failed`
        );
      }
    });
  }

  async getEngineeringDecision(
    id: EngineeringDecisionId,
    scope?: InitiativeScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<EngineeringDecision | undefined> {
    assertSafeIdentifier(id, 'engineeringDecisionId');
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const result = await executor.query<{
      id: string;
      baseline_id: string;
      statement: string;
      rationale: string;
      requirement_revision_ids: string | string[];
      policy_constraint_revision_ids: string | string[];
      state: string;
      created_at: string | Date;
      created_by: string;
      accepted_by?: string | null;
      accepted_at?: string | Date | null;
      supersedes?: string | null;
      transition_rationale?: string | null;
      product_id: string;
      initiative_id: string;
    }>(
      `SELECT * FROM engineering_decisions WHERE id = $1 AND product_id = $2 AND initiative_id = $3;`,
      [id, effectiveScope.productId, effectiveScope.initiativeId]
    );

    if (result.rows.length === 0) {
      return undefined;
    }

    const row = result.rows[0];
    const rawReqs =
      typeof row.requirement_revision_ids === 'string'
        ? JSON.parse(row.requirement_revision_ids)
        : (row.requirement_revision_ids ?? []);
    const rawPols =
      typeof row.policy_constraint_revision_ids === 'string'
        ? JSON.parse(row.policy_constraint_revision_ids)
        : (row.policy_constraint_revision_ids ?? []);

    return createEngineeringDecision({
      id: createEngineeringDecisionId(row.id),
      baselineId: createRequirementsBaselineId(row.baseline_id),
      statement: row.statement,
      rationale: row.rationale,
      requirementRevisionIds: (rawReqs as string[]).map((r) => createRequirementRevisionId(r)),
      policyConstraintRevisionIds: (rawPols as string[]).map((p) =>
        createPolicyConstraintRevisionId(p)
      ),
      state: row.state as EngineeringDecisionState,
      createdAt: createInstant(
        row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at
      ),
      createdBy: row.created_by,
      acceptedBy: row.accepted_by ? createReviewerId(row.accepted_by) : undefined,
      acceptedAt: row.accepted_at
        ? createInstant(
            row.accepted_at instanceof Date
              ? row.accepted_at.toISOString()
              : String(row.accepted_at)
          )
        : undefined,
      supersedes: row.supersedes ? createEngineeringDecisionId(row.supersedes) : undefined,
      transitionRationale: row.transition_rationale ?? undefined,
      scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
    });
  }

  async listEngineeringDecisions(
    filter?: {
      baselineId?: RequirementsBaselineId;
      state?: EngineeringDecisionState;
      scope?: InitiativeScope;
    },
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly EngineeringDecision[]> {
    const effectiveScope = resolveEffectiveInitiativeScope(filter?.scope);
    let query = `SELECT id FROM engineering_decisions`;
    const conditions: string[] = [`product_id = $1`, `initiative_id = $2`];
    const params: unknown[] = [effectiveScope.productId, effectiveScope.initiativeId];

    if (filter?.baselineId) {
      conditions.push(`baseline_id = $${params.length + 1}`);
      params.push(filter.baselineId);
    }
    if (filter?.state) {
      conditions.push(`state = $${params.length + 1}`);
      params.push(filter.state);
    }
    if (conditions.length > 0) {
      query += ` WHERE ${conditions.join(' AND ')}`;
    }
    query += ` ORDER BY created_at ASC, id ASC;`;

    const result = await executor.query<{ id: string }>(query, params);
    const decisions: EngineeringDecision[] = [];
    for (const row of result.rows) {
      const d = await this.getEngineeringDecision(
        createEngineeringDecisionId(row.id),
        effectiveScope,
        executor
      );
      if (d) {
        decisions.push(d);
      }
    }
    return Object.freeze(decisions);
  }

  // --- EVALUATION RUNS ---

  async saveEvaluationRun(
    run: EvaluationRunRecord,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    assertSafeIdentifier(run.id, 'runId');
    const validated = EvaluationRunRecordSchema.parse(run);

    const blobKey = `evaluation-runs/${run.id}/report.json`;
    await this.objectStore.putObject(blobKey, JSON.stringify(validated), {
      contentType: 'application/json'
    });

    try {
      await executor.query(
        `INSERT INTO evaluation_runs (
           id, corpus_version, executed_at, fixture_results, report, payload_ref
         ) VALUES ($1, $2, $3, $4, $5, $6);`,
        [
          validated.id,
          validated.corpusVersion,
          validated.executedAt,
          JSON.stringify(validated.fixtureResults),
          JSON.stringify(validated.report),
          blobKey
        ]
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ImmutableRecordConflictError(
          `evaluation-runs/${run.id}`,
          `Evaluation run '${run.id}' already exists`
        );
      }
      throw err;
    }
  }

  async getEvaluationRun(
    id: string,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<EvaluationRunRecord | undefined> {
    assertSafeIdentifier(id, 'runId');
    const result = await executor.query<{
      id: string;
      corpus_version: string;
      executed_at: string | Date;
      fixture_results: string | unknown[];
      report: string | unknown;
      payload_ref?: string | null;
    }>(`SELECT * FROM evaluation_runs WHERE id = $1;`, [id]);

    if (result.rows.length === 0) {
      return undefined;
    }

    const row = result.rows[0];
    let fixtureResults =
      typeof row.fixture_results === 'string'
        ? JSON.parse(row.fixture_results)
        : row.fixture_results;
    let report = typeof row.report === 'string' ? JSON.parse(row.report) : row.report;

    if (row.payload_ref) {
      const blobString = await this.objectStore.getObjectString(row.payload_ref);
      if (blobString) {
        const parsed = JSON.parse(blobString);
        fixtureResults = parsed.fixtureResults;
        report = parsed.report;
      }
    }

    if (
      Array.isArray(fixtureResults) &&
      fixtureResults.length === 0 &&
      Array.isArray(report?.fixtureResults) &&
      report.fixtureResults.length > 0
    ) {
      fixtureResults = report.fixtureResults;
    }

    const validated = EvaluationRunRecordSchema.parse({
      id: row.id,
      corpusVersion: row.corpus_version,
      executedAt: row.executed_at instanceof Date ? row.executed_at.toISOString() : row.executed_at,
      fixtureResults,
      report
    });

    return Object.freeze({
      id: validated.id,
      corpusVersion: validated.corpusVersion,
      executedAt: createInstant(validated.executedAt),
      fixtureResults: Object.freeze(validated.fixtureResults),
      report: Object.freeze(validated.report)
    });
  }

  async listEvaluationRuns(
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly EvaluationRunRecord[]> {
    const result = await executor.query<{ id: string }>(
      `SELECT id FROM evaluation_runs ORDER BY executed_at ASC, id ASC;`
    );
    const runs: EvaluationRunRecord[] = [];
    for (const row of result.rows) {
      const r = await this.getEvaluationRun(row.id, executor);
      if (r) {
        runs.push(r);
      }
    }
    return Object.freeze(runs);
  }

  // --- PROJECTIONS ---

  async saveProjectionRecord(
    projection: ProjectionRecord,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    assertSafeIdentifier(projection.id, 'projectionId');
    assertSafeIdentifier(projection.baselineId, 'baselineId');
    const scope = resolveEffectiveInitiativeScope(projection.scope);

    const blobKey = `projections/${projection.id}.artifact`;
    await this.objectStore.putObject(blobKey, projection.content, {
      contentType: 'text/plain'
    });

    try {
      await executor.query(
        `INSERT INTO projections (
           id, baseline_id, requirement_revision_ids, policy_constraint_revision_ids,
           engineering_decision_ids, artifact_type, content, payload_ref, metadata,
           created_at, version, product_id, initiative_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 1, $11, $12);`,
        [
          projection.id,
          projection.baselineId,
          JSON.stringify(projection.requirementRevisionIds),
          projection.policyConstraintRevisionIds
            ? JSON.stringify(projection.policyConstraintRevisionIds)
            : null,
          projection.engineeringDecisionIds
            ? JSON.stringify(projection.engineeringDecisionIds)
            : null,
          projection.artifactType,
          projection.content,
          blobKey,
          JSON.stringify(projection.metadata),
          projection.createdAt,
          scope.productId,
          scope.initiativeId
        ]
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ImmutableRecordConflictError(
          `projections/${projection.id}`,
          `Projection '${projection.id}' already exists`
        );
      }
      throw err;
    }
  }

  async updateProjectionRecord(
    projection: ProjectionRecord,
    expectedVersion?: number,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    assertSafeIdentifier(projection.id, 'projectionId');
    assertSafeIdentifier(projection.baselineId, 'baselineId');
    const scope = resolveEffectiveInitiativeScope(projection.scope);

    const blobKey = `projections/${projection.id}.artifact`;
    await this.objectStore.putObject(blobKey, projection.content, {
      contentType: 'text/plain'
    });

    const expVer = expectedVersion ?? projection.version;
    const updateQuery =
      expVer !== undefined
        ? `UPDATE projections
           SET baseline_id = $1, requirement_revision_ids = $2, policy_constraint_revision_ids = $3,
               engineering_decision_ids = $4, artifact_type = $5, content = $6, payload_ref = $7,
               metadata = $8, version = version + 1
           WHERE id = $9 AND product_id = $10 AND initiative_id = $11 AND version = $12;`
        : `UPDATE projections
           SET baseline_id = $1, requirement_revision_ids = $2, policy_constraint_revision_ids = $3,
               engineering_decision_ids = $4, artifact_type = $5, content = $6, payload_ref = $7,
               metadata = $8, version = version + 1
           WHERE id = $9 AND product_id = $10 AND initiative_id = $11;`;

    const params: unknown[] = [
      projection.baselineId,
      JSON.stringify(projection.requirementRevisionIds),
      projection.policyConstraintRevisionIds
        ? JSON.stringify(projection.policyConstraintRevisionIds)
        : null,
      projection.engineeringDecisionIds ? JSON.stringify(projection.engineeringDecisionIds) : null,
      projection.artifactType,
      projection.content,
      blobKey,
      JSON.stringify(projection.metadata),
      projection.id,
      scope.productId,
      scope.initiativeId
    ];
    if (expVer !== undefined) {
      params.push(expVer);
    }

    const res = await executor.query(updateQuery, params);
    if (res.rowCount === 0) {
      const existing = await this.getProjectionRecord(projection.id, scope, executor);
      if (!existing) {
        throw new Error(`Projection '${projection.id}' not found`);
      }
      throw new OptimisticConcurrencyConflictError(
        `Concurrency conflict updating projection '${projection.id}': expected version ${expVer}`
      );
    }
  }

  async getProjectionRecord(
    id: string,
    scope?: InitiativeScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<ProjectionRecord | undefined> {
    assertSafeIdentifier(id, 'projectionId');
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const result = await executor.query<{
      id: string;
      baseline_id: string;
      requirement_revision_ids: string | string[];
      policy_constraint_revision_ids?: string | string[] | null;
      engineering_decision_ids?: string | string[] | null;
      artifact_type: string;
      content: string;
      payload_ref?: string | null;
      metadata: string | unknown;
      created_at: string | Date;
      version?: number | null;
      product_id: string;
      initiative_id: string;
    }>(`SELECT * FROM projections WHERE id = $1 AND product_id = $2 AND initiative_id = $3;`, [
      id,
      effectiveScope.productId,
      effectiveScope.initiativeId
    ]);

    if (result.rows.length === 0) {
      return undefined;
    }

    const row = result.rows[0];
    let content = row.content;
    if (!content && row.payload_ref) {
      const blob = await this.objectStore.getObjectString(row.payload_ref);
      if (blob) {
        content = blob;
      }
    }

    const rawReqs =
      typeof row.requirement_revision_ids === 'string'
        ? JSON.parse(row.requirement_revision_ids)
        : row.requirement_revision_ids;
    const rawPols = row.policy_constraint_revision_ids
      ? typeof row.policy_constraint_revision_ids === 'string'
        ? JSON.parse(row.policy_constraint_revision_ids)
        : row.policy_constraint_revision_ids
      : undefined;
    const rawDecs = row.engineering_decision_ids
      ? typeof row.engineering_decision_ids === 'string'
        ? JSON.parse(row.engineering_decision_ids)
        : row.engineering_decision_ids
      : undefined;
    const metadata = typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata;

    return Object.freeze({
      id: row.id,
      baselineId: createRequirementsBaselineId(row.baseline_id),
      requirementRevisionIds: Object.freeze(
        (rawReqs as string[]).map((r) => createRequirementRevisionId(r))
      ),
      policyConstraintRevisionIds: rawPols
        ? Object.freeze((rawPols as string[]).map((p) => createPolicyConstraintRevisionId(p)))
        : undefined,
      engineeringDecisionIds: rawDecs
        ? Object.freeze((rawDecs as string[]).map((d) => createEngineeringDecisionId(d)))
        : undefined,
      artifactType: row.artifact_type,
      content,
      metadata,
      version: row.version ?? 1,
      createdAt: createInstant(
        row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at
      ),
      scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
    });
  }

  async listProjectionRecords(
    baselineId?: RequirementsBaselineId,
    scope?: InitiativeScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly ProjectionRecord[]> {
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const query = baselineId
      ? `SELECT id FROM projections WHERE baseline_id = $1 AND product_id = $2 AND initiative_id = $3 ORDER BY created_at ASC, id ASC;`
      : `SELECT id FROM projections WHERE product_id = $1 AND initiative_id = $2 ORDER BY created_at ASC, id ASC;`;
    const params = baselineId
      ? [baselineId, effectiveScope.productId, effectiveScope.initiativeId]
      : [effectiveScope.productId, effectiveScope.initiativeId];
    const result = await executor.query<{ id: string }>(query, params);

    const projections: ProjectionRecord[] = [];
    for (const row of result.rows) {
      const p = await this.getProjectionRecord(row.id, effectiveScope, executor);
      if (p) {
        projections.push(p);
      }
    }
    return Object.freeze(projections);
  }

  // --- STORIES ---

  async saveStory(story: StoryRecord, executor: ISqlDatabaseClient = this.activeDb): Promise<void> {
    assertSafeIdentifier(story.id, 'storyId');
    assertSafeIdentifier(story.baselineId, 'baselineId');
    const scope = resolveEffectiveInitiativeScope(story.scope);

    try {
      await executor.query(
        `INSERT INTO stories (
           id, baseline_id, projection_id, title, narrative, requirement_revision_ids,
           policy_constraint_revision_ids, scenarios, acceptance_criteria, gherkin_text,
           metadata, created_at, dependencies, version, rich_specification, normative_content_hash,
           product_id, initiative_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 1, $14, $15, $16, $17);`,
        [
          story.id,
          story.baselineId,
          story.projectionId,
          story.title,
          JSON.stringify(story.narrative),
          JSON.stringify(story.requirementRevisionIds),
          story.policyConstraintRevisionIds
            ? JSON.stringify(story.policyConstraintRevisionIds)
            : null,
          JSON.stringify(story.scenarios),
          JSON.stringify(story.acceptanceCriteria),
          story.gherkinText,
          JSON.stringify(story.metadata),
          story.createdAt,
          story.dependencies ? JSON.stringify(story.dependencies) : null,
          story.richSpecification ? JSON.stringify(story.richSpecification) : null,
          story.normativeContentHash ?? null,
          scope.productId,
          scope.initiativeId
        ]
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ImmutableRecordConflictError(
          `stories/${story.id}`,
          `Story '${story.id}' already exists`
        );
      }
      throw err;
    }
  }

  async updateStory(
    story: StoryRecord,
    expectedVersion?: number,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    assertSafeIdentifier(story.id, 'storyId');
    assertSafeIdentifier(story.baselineId, 'baselineId');
    const scope = resolveEffectiveInitiativeScope(story.scope);

    const expVer = expectedVersion ?? story.version;
    const updateQuery =
      expVer !== undefined
        ? `UPDATE stories
           SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
               requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
               scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
               metadata = $10, dependencies = $11, rich_specification = $12,
               normative_content_hash = $13, version = version + 1, updated_at = NOW()
           WHERE id = $14 AND product_id = $15 AND initiative_id = $16 AND version = $17;`
        : `UPDATE stories
           SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
               requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
               scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
               metadata = $10, dependencies = $11, rich_specification = $12,
               normative_content_hash = $13, version = version + 1, updated_at = NOW()
           WHERE id = $14 AND product_id = $15 AND initiative_id = $16;`;

    const params: unknown[] = [
      story.baselineId,
      story.projectionId,
      story.title,
      JSON.stringify(story.narrative),
      JSON.stringify(story.requirementRevisionIds),
      story.policyConstraintRevisionIds ? JSON.stringify(story.policyConstraintRevisionIds) : null,
      JSON.stringify(story.scenarios),
      JSON.stringify(story.acceptanceCriteria),
      story.gherkinText,
      JSON.stringify(story.metadata),
      story.dependencies ? JSON.stringify(story.dependencies) : null,
      story.richSpecification ? JSON.stringify(story.richSpecification) : null,
      story.normativeContentHash ?? null,
      story.id,
      scope.productId,
      scope.initiativeId
    ];
    if (expVer !== undefined) {
      params.push(expVer);
    }

    const res = await executor.query(updateQuery, params);
    if (res.rowCount === 0) {
      const existing = await this.getStory(story.id, scope, executor);
      if (!existing) {
        throw new Error(`Story '${story.id}' not found`);
      }
      throw new OptimisticConcurrencyConflictError(
        `Concurrency conflict updating story '${story.id}': expected version ${expVer}`
      );
    }
  }

  async updateStoryAndProjection(
    story: StoryRecord,
    projection: ProjectionRecord,
    options?: { expectedStoryVersion?: number; expectedProjectionVersion?: number }
  ): Promise<void> {
    assertSafeIdentifier(story.id, 'storyId');
    assertSafeIdentifier(story.baselineId, 'baselineId');
    assertSafeIdentifier(projection.id, 'projectionId');
    assertSafeIdentifier(projection.baselineId, 'baselineId');
    const storyScope = resolveEffectiveInitiativeScope(story.scope);
    const projScope = resolveEffectiveInitiativeScope(projection.scope);
    if (
      storyScope.productId !== projScope.productId ||
      storyScope.initiativeId !== projScope.initiativeId
    ) {
      throw new CrossScopeOwnershipError(
        `Story '${story.id}' scope does not match projection '${projection.id}' scope`
      );
    }

    await this.activeDb.transaction(async (tx) => {
      const expProjVer = options?.expectedProjectionVersion ?? projection.version;
      const blobKey = `projections/${projection.id}.artifact`;
      await this.objectStore.putObject(blobKey, projection.content, {
        contentType: 'text/plain'
      });

      const projQuery =
        expProjVer !== undefined
          ? `UPDATE projections
             SET baseline_id = $1, requirement_revision_ids = $2, policy_constraint_revision_ids = $3,
                 engineering_decision_ids = $4, artifact_type = $5, content = $6, payload_ref = $7,
                 metadata = $8, version = version + 1
             WHERE id = $9 AND product_id = $10 AND initiative_id = $11 AND version = $12;`
          : `UPDATE projections
             SET baseline_id = $1, requirement_revision_ids = $2, policy_constraint_revision_ids = $3,
                 engineering_decision_ids = $4, artifact_type = $5, content = $6, payload_ref = $7,
                 metadata = $8, version = version + 1
             WHERE id = $9 AND product_id = $10 AND initiative_id = $11;`;

      const projParams: unknown[] = [
        projection.baselineId,
        JSON.stringify(projection.requirementRevisionIds),
        projection.policyConstraintRevisionIds
          ? JSON.stringify(projection.policyConstraintRevisionIds)
          : null,
        projection.engineeringDecisionIds
          ? JSON.stringify(projection.engineeringDecisionIds)
          : null,
        projection.artifactType,
        projection.content,
        blobKey,
        JSON.stringify(projection.metadata),
        projection.id,
        projScope.productId,
        projScope.initiativeId
      ];
      if (expProjVer !== undefined) {
        projParams.push(expProjVer);
      }

      const projRes = await tx.query(projQuery, projParams);
      if (projRes.rowCount === 0) {
        const existingProj = await this.getProjectionRecord(projection.id, projScope, tx);
        if (!existingProj) {
          throw new Error(`Projection '${projection.id}' not found`);
        }
        throw new OptimisticConcurrencyConflictError(
          `Concurrency conflict updating projection '${projection.id}': expected version ${expProjVer}`
        );
      }

      const expStoryVer = options?.expectedStoryVersion ?? story.version;
      const storyQuery =
        expStoryVer !== undefined
          ? `UPDATE stories
             SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
                 requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
                 scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
                 metadata = $10, dependencies = $11, rich_specification = $12,
                 normative_content_hash = $13, version = version + 1, updated_at = NOW()
             WHERE id = $14 AND product_id = $15 AND initiative_id = $16 AND version = $17;`
          : `UPDATE stories
             SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
                 requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
                 scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
                 metadata = $10, dependencies = $11, rich_specification = $12,
                 normative_content_hash = $13, version = version + 1, updated_at = NOW()
             WHERE id = $14 AND product_id = $15 AND initiative_id = $16;`;

      const storyParams: unknown[] = [
        story.baselineId,
        story.projectionId,
        story.title,
        JSON.stringify(story.narrative),
        JSON.stringify(story.requirementRevisionIds),
        story.policyConstraintRevisionIds
          ? JSON.stringify(story.policyConstraintRevisionIds)
          : null,
        JSON.stringify(story.scenarios),
        JSON.stringify(story.acceptanceCriteria),
        story.gherkinText,
        JSON.stringify(story.metadata),
        story.dependencies ? JSON.stringify(story.dependencies) : null,
        story.richSpecification ? JSON.stringify(story.richSpecification) : null,
        story.normativeContentHash ?? null,
        story.id,
        storyScope.productId,
        storyScope.initiativeId
      ];
      if (expStoryVer !== undefined) {
        storyParams.push(expStoryVer);
      }

      const storyRes = await tx.query(storyQuery, storyParams);
      if (storyRes.rowCount === 0) {
        const existingStory = await this.getStory(story.id, storyScope, tx);
        if (!existingStory) {
          throw new Error(`Story '${story.id}' not found`);
        }
        throw new OptimisticConcurrencyConflictError(
          `Concurrency conflict updating story '${story.id}': expected version ${expStoryVer}`
        );
      }
    });
  }

  async promoteStorySetAtomic(
    params: PromoteStorySetAtomicInput
  ): Promise<PromoteStorySetAtomicResult> {
    assertSafeIdentifier(params.baselineId, 'baselineId');
    const effectiveScope = resolveEffectiveInitiativeScope(params.scope);

    return this.withBaselineLock(
      params.baselineId,
      async () => {
        const promotedStoryIds: StoryId[] = [];
        const promotedStorySnapshots: PromotedStorySnapshot[] = [];
        const pendingBlobs: { readonly blobKey: string; readonly content: string }[] = [];
        let createdCount = 0;
        let updatedCount = 0;
        let noopCount = 0;

        await this.activeDb.transaction(async (tx) => {
          for (const item of params.items) {
            const { story, projection, mode } = item;
            assertSafeIdentifier(story.id, 'storyId');
            assertSafeIdentifier(story.baselineId, 'baselineId');
            assertSafeIdentifier(projection.id, 'projectionId');
            assertSafeIdentifier(projection.baselineId, 'baselineId');

            const storyScope = resolveEffectiveInitiativeScope(story.scope ?? params.scope);
            const projScope = resolveEffectiveInitiativeScope(projection.scope ?? params.scope);
            if (
              storyScope.productId !== effectiveScope.productId ||
              storyScope.initiativeId !== effectiveScope.initiativeId ||
              projScope.productId !== effectiveScope.productId ||
              projScope.initiativeId !== effectiveScope.initiativeId
            ) {
              throw new CrossScopeOwnershipError(
                `Story '${story.id}' or projection '${projection.id}' scope does not match promotion scope`
              );
            }

            promotedStoryIds.push(story.id);
            if (mode === 'noop') {
              const existing = await this.getStory(story.id, storyScope, tx);
              promotedStorySnapshots.push(
                Object.freeze({
                  storyId: story.id,
                  version: existing?.version ?? story.version ?? 1,
                  normativeContentHash:
                    existing?.normativeContentHash ?? story.normativeContentHash ?? ''
                })
              );
              noopCount++;
              continue;
            }

            const blobKey = `projections/${projection.id}.artifact`;
            pendingBlobs.push({ blobKey, content: projection.content });

            if (mode === 'create') {
              await tx.query(
                `INSERT INTO projections (
                   id, baseline_id, requirement_revision_ids, policy_constraint_revision_ids,
                   engineering_decision_ids, artifact_type, content, payload_ref, metadata,
                   created_at, version, product_id, initiative_id
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 1, $11, $12);`,
                [
                  projection.id,
                  projection.baselineId,
                  JSON.stringify(projection.requirementRevisionIds),
                  projection.policyConstraintRevisionIds
                    ? JSON.stringify(projection.policyConstraintRevisionIds)
                    : null,
                  projection.engineeringDecisionIds
                    ? JSON.stringify(projection.engineeringDecisionIds)
                    : null,
                  projection.artifactType,
                  projection.content,
                  blobKey,
                  JSON.stringify(projection.metadata),
                  projection.createdAt,
                  projScope.productId,
                  projScope.initiativeId
                ]
              );
              await tx.query(
                `INSERT INTO stories (
                   id, baseline_id, projection_id, title, narrative, requirement_revision_ids,
                   policy_constraint_revision_ids, scenarios, acceptance_criteria, gherkin_text,
                   metadata, created_at, dependencies, version, rich_specification, normative_content_hash,
                   product_id, initiative_id
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 1, $14, $15, $16, $17);`,
                [
                  story.id,
                  story.baselineId,
                  story.projectionId,
                  story.title,
                  JSON.stringify(story.narrative),
                  JSON.stringify(story.requirementRevisionIds),
                  story.policyConstraintRevisionIds
                    ? JSON.stringify(story.policyConstraintRevisionIds)
                    : null,
                  JSON.stringify(story.scenarios),
                  JSON.stringify(story.acceptanceCriteria),
                  story.gherkinText,
                  JSON.stringify(story.metadata),
                  story.createdAt,
                  story.dependencies ? JSON.stringify(story.dependencies) : null,
                  story.richSpecification ? JSON.stringify(story.richSpecification) : null,
                  story.normativeContentHash ?? null,
                  storyScope.productId,
                  storyScope.initiativeId
                ]
              );
              promotedStorySnapshots.push(
                Object.freeze({
                  storyId: story.id,
                  version: 1,
                  normativeContentHash: story.normativeContentHash ?? ''
                })
              );
              createdCount++;
            } else {
              const expProjVer = item.expectedProjectionVersion ?? projection.version;
              const projQuery =
                expProjVer !== undefined
                  ? `UPDATE projections
                     SET baseline_id = $1, requirement_revision_ids = $2, policy_constraint_revision_ids = $3,
                         engineering_decision_ids = $4, artifact_type = $5, content = $6, payload_ref = $7,
                         metadata = $8, version = version + 1
                     WHERE id = $9 AND product_id = $10 AND initiative_id = $11 AND version = $12;`
                  : `UPDATE projections
                     SET baseline_id = $1, requirement_revision_ids = $2, policy_constraint_revision_ids = $3,
                         engineering_decision_ids = $4, artifact_type = $5, content = $6, payload_ref = $7,
                         metadata = $8, version = version + 1
                     WHERE id = $9 AND product_id = $10 AND initiative_id = $11;`;
              const projParams: unknown[] = [
                projection.baselineId,
                JSON.stringify(projection.requirementRevisionIds),
                projection.policyConstraintRevisionIds
                  ? JSON.stringify(projection.policyConstraintRevisionIds)
                  : null,
                projection.engineeringDecisionIds
                  ? JSON.stringify(projection.engineeringDecisionIds)
                  : null,
                projection.artifactType,
                projection.content,
                blobKey,
                JSON.stringify(projection.metadata),
                projection.id,
                projScope.productId,
                projScope.initiativeId
              ];
              if (expProjVer !== undefined) projParams.push(expProjVer);
              const projRes = await tx.query(projQuery, projParams);
              if (projRes.rowCount === 0) {
                throw new OptimisticConcurrencyConflictError(
                  `Concurrency conflict updating projection '${projection.id}' during atomic promotion`
                );
              }

              const expStoryVer = item.expectedStoryVersion ?? story.version;
              const storyQuery =
                expStoryVer !== undefined
                  ? `UPDATE stories
                     SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
                         requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
                         scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
                         metadata = $10, dependencies = $11, rich_specification = $12,
                         normative_content_hash = $13, version = version + 1, updated_at = NOW()
                     WHERE id = $14 AND product_id = $15 AND initiative_id = $16 AND version = $17
                     RETURNING version;`
                  : `UPDATE stories
                     SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
                         requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
                         scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
                         metadata = $10, dependencies = $11, rich_specification = $12,
                         normative_content_hash = $13, version = version + 1, updated_at = NOW()
                     WHERE id = $14 AND product_id = $15 AND initiative_id = $16
                     RETURNING version;`;
              const storyParams: unknown[] = [
                story.baselineId,
                story.projectionId,
                story.title,
                JSON.stringify(story.narrative),
                JSON.stringify(story.requirementRevisionIds),
                story.policyConstraintRevisionIds
                  ? JSON.stringify(story.policyConstraintRevisionIds)
                  : null,
                JSON.stringify(story.scenarios),
                JSON.stringify(story.acceptanceCriteria),
                story.gherkinText,
                JSON.stringify(story.metadata),
                story.dependencies ? JSON.stringify(story.dependencies) : null,
                story.richSpecification ? JSON.stringify(story.richSpecification) : null,
                story.normativeContentHash ?? null,
                story.id,
                storyScope.productId,
                storyScope.initiativeId
              ];
              if (expStoryVer !== undefined) storyParams.push(expStoryVer);
              const storyRes = await tx.query<{ version: number }>(storyQuery, storyParams);
              if (storyRes.rowCount === 0) {
                throw new OptimisticConcurrencyConflictError(
                  `Concurrency conflict updating story '${story.id}' during atomic promotion`
                );
              }
              promotedStorySnapshots.push(
                Object.freeze({
                  storyId: story.id,
                  version: storyRes.rows[0]?.version ?? (expStoryVer ?? 1) + 1,
                  normativeContentHash: story.normativeContentHash ?? ''
                })
              );
              updatedCount++;
            }
          }
        });

        for (const blob of pendingBlobs) {
          await this.objectStore.putObject(blob.blobKey, blob.content, {
            contentType: 'text/plain'
          });
        }

        return {
          promotedStoryIds,
          promotedStorySnapshots: Object.freeze(promotedStorySnapshots),
          createdCount,
          updatedCount,
          noopCount
        };
      },
      params.scope
    );
  }

  async getStory(
    id: StoryId,
    scope?: InitiativeScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<StoryRecord | undefined> {
    assertSafeIdentifier(id, 'storyId');
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const result = await executor.query<{
      id: string;
      baseline_id: string;
      projection_id: string;
      title: string;
      narrative: string | unknown;
      requirement_revision_ids: string | string[];
      policy_constraint_revision_ids?: string | string[] | null;
      scenarios: string | unknown[];
      acceptance_criteria: string | string[];
      gherkin_text: string;
      metadata: string | unknown;
      created_at: string | Date;
      dependencies?: string | string[] | null;
      version?: number | null;
      rich_specification?: string | StoryRichSpecification | null;
      normative_content_hash?: string | null;
      product_id: string;
      initiative_id: string;
    }>(`SELECT * FROM stories WHERE id = $1 AND product_id = $2 AND initiative_id = $3;`, [
      id,
      effectiveScope.productId,
      effectiveScope.initiativeId
    ]);

    if (result.rows.length === 0) {
      return undefined;
    }

    const row = result.rows[0];
    const narrative = typeof row.narrative === 'string' ? JSON.parse(row.narrative) : row.narrative;
    const rawReqs =
      typeof row.requirement_revision_ids === 'string'
        ? JSON.parse(row.requirement_revision_ids)
        : row.requirement_revision_ids;
    const rawPols = row.policy_constraint_revision_ids
      ? typeof row.policy_constraint_revision_ids === 'string'
        ? JSON.parse(row.policy_constraint_revision_ids)
        : row.policy_constraint_revision_ids
      : undefined;
    const rawScenarios =
      typeof row.scenarios === 'string' ? JSON.parse(row.scenarios) : row.scenarios;
    const rawCriteria =
      typeof row.acceptance_criteria === 'string'
        ? JSON.parse(row.acceptance_criteria)
        : row.acceptance_criteria;
    const metadata = typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata;
    const rawDeps = row.dependencies
      ? typeof row.dependencies === 'string'
        ? JSON.parse(row.dependencies)
        : row.dependencies
      : undefined;
    const richSpecification = row.rich_specification
      ? ((typeof row.rich_specification === 'string'
          ? JSON.parse(row.rich_specification)
          : row.rich_specification) as StoryRichSpecification)
      : undefined;

    return Object.freeze({
      id: createStoryId(row.id),
      baselineId: createRequirementsBaselineId(row.baseline_id),
      projectionId: row.projection_id,
      title: row.title,
      narrative: Object.freeze(narrative),
      requirementRevisionIds: Object.freeze(
        (rawReqs as string[]).map((r) => createRequirementRevisionId(r))
      ),
      policyConstraintRevisionIds: rawPols
        ? Object.freeze((rawPols as string[]).map((p) => createPolicyConstraintRevisionId(p)))
        : undefined,
      scenarios: Object.freeze(
        ((rawScenarios ?? []) as GherkinScenario[]).map((s) =>
          Object.freeze({
            ...s,
            title: s.title ?? '',
            requirementRevisionIds: Object.freeze(
              (s.requirementRevisionIds ?? []).map((r: string) => createRequirementRevisionId(r))
            ),
            policyConstraintRevisionIds: s.policyConstraintRevisionIds
              ? Object.freeze(
                  s.policyConstraintRevisionIds.map((p: string) =>
                    createPolicyConstraintRevisionId(p)
                  )
                )
              : undefined,
            steps: Object.freeze((s.steps ?? []).map((st: GherkinStep) => Object.freeze(st)))
          })
        )
      ),
      acceptanceCriteria: Object.freeze(rawCriteria as string[]),
      gherkinText: row.gherkin_text,
      metadata: Object.freeze(metadata),
      version: row.version ?? 1,
      createdAt: createInstant(
        row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at
      ),
      dependencies: rawDeps
        ? Object.freeze((rawDeps as string[]).map((d) => createStoryId(d)))
        : undefined,
      ...(richSpecification ? { richSpecification: Object.freeze(richSpecification) } : {}),
      ...(row.normative_content_hash ? { normativeContentHash: row.normative_content_hash } : {}),
      scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
    });
  }

  async saveStoryRevision(
    revision: StoryRevisionRecord,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    assertSafeIdentifier(revision.storyId, 'storyId');
    const scope = resolveEffectiveInitiativeScope(revision.scope);
    await executor.query(
      `INSERT INTO story_revisions (
         id, story_id, version, normative_content_hash, payload_json,
         edited_by, edit_rationale, created_at, product_id, initiative_id
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (story_id, version, product_id, initiative_id) DO NOTHING;`,
      [
        revision.id,
        revision.storyId,
        revision.version,
        revision.normativeContentHash ?? null,
        JSON.stringify(revision.snapshot),
        revision.editedBy ?? null,
        revision.editRationale ?? null,
        revision.createdAt,
        scope.productId,
        scope.initiativeId
      ]
    );
  }

  async listStoryRevisions(
    storyId: StoryId,
    scope?: InitiativeScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly StoryRevisionRecord[]> {
    assertSafeIdentifier(storyId, 'storyId');
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const res = await executor.query<{
      id: string;
      story_id: string;
      version: number;
      normative_content_hash: string | null;
      payload_json: string | StoryRecord;
      edited_by: string | null;
      edit_rationale: string | null;
      created_at: string | Date;
      product_id: string;
      initiative_id: string;
    }>(
      `SELECT * FROM story_revisions
       WHERE story_id = $1 AND product_id = $2 AND initiative_id = $3
       ORDER BY version DESC;`,
      [storyId, effectiveScope.productId, effectiveScope.initiativeId]
    );
    return Object.freeze(
      res.rows.map((row) => {
        const snapshot =
          typeof row.payload_json === 'string'
            ? (JSON.parse(row.payload_json) as StoryRecord)
            : row.payload_json;
        return Object.freeze({
          id: row.id,
          storyId: createStoryId(row.story_id),
          version: row.version,
          ...(row.normative_content_hash
            ? { normativeContentHash: row.normative_content_hash }
            : {}),
          snapshot: Object.freeze(snapshot),
          ...(row.edited_by ? { editedBy: createActorId(row.edited_by) } : {}),
          ...(row.edit_rationale ? { editRationale: row.edit_rationale } : {}),
          createdAt: createInstant(
            row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at
          ),
          scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
        });
      })
    );
  }

  async listStories(
    baselineId?: RequirementsBaselineId,
    scope?: InitiativeScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly StoryRecord[]> {
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const query = baselineId
      ? `SELECT id FROM stories WHERE baseline_id = $1 AND product_id = $2 AND initiative_id = $3 ORDER BY created_at ASC, id ASC;`
      : `SELECT id FROM stories WHERE product_id = $1 AND initiative_id = $2 ORDER BY created_at ASC, id ASC;`;
    const params = baselineId
      ? [baselineId, effectiveScope.productId, effectiveScope.initiativeId]
      : [effectiveScope.productId, effectiveScope.initiativeId];
    const result = await executor.query<{ id: string }>(query, params);

    const stories: StoryRecord[] = [];
    for (const row of result.rows) {
      const s = await this.getStory(createStoryId(row.id), effectiveScope, executor);
      if (s) {
        stories.push(s);
      }
    }
    return Object.freeze(stories);
  }

  // --- DISTRIBUTED BASELINE MUTEX ---

  async withBaselineLock<T>(
    baselineId: RequirementsBaselineId,
    action: () => Promise<T>,
    scope?: InitiativeScope
  ): Promise<T> {
    assertSafeIdentifier(baselineId, 'baselineId');
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const lockKey = `baseline:${effectiveScope.productId}:${effectiveScope.initiativeId}:${baselineId}`;

    const currentHeld = this.heldLocks.getStore();
    if (currentHeld?.has(lockKey)) {
      return action();
    }

    const nextHeld = new Set<string>(currentHeld);
    nextHeld.add(lockKey);

    return this.heldLocks.run(nextHeld, async () => {
      // Process-level serialization queue
      const currentLock = this.baselineLocks.get(lockKey) ?? Promise.resolve();
      let release: () => void;
      const nextLock = new Promise<void>((resolve) => {
        release = resolve;
      });
      this.baselineLocks.set(lockKey, nextLock);

      try {
        await currentLock;
        return await this.db.withSession(async (sessionClient) => {
          return this.sessionContext.run(sessionClient, async () => {
            await sessionClient.query('SELECT pg_advisory_lock(hashtext($1));', [lockKey]);
            try {
              return await action();
            } finally {
              await sessionClient.query('SELECT pg_advisory_unlock(hashtext($1));', [lockKey]);
            }
          });
        });
      } finally {
        release!();
        if (this.baselineLocks.get(lockKey) === nextLock) {
          this.baselineLocks.delete(lockKey);
        }
      }
    });
  }

  async withBacklogExportLock<T>(
    key: {
      provider: string;
      externalContainer: string;
      storyId: StoryId | string;
      scope?: InitiativeScope;
    },
    action: () => Promise<T>
  ): Promise<T> {
    const effectiveScope = resolveEffectiveInitiativeScope(key.scope);
    const lockKey = `bmap:${effectiveScope.productId}:${effectiveScope.initiativeId}:${key.provider}:${key.externalContainer}:${key.storyId}`;
    return this.db.withSession(async (sessionClient) => {
      return this.sessionContext.run(sessionClient, async () => {
        await sessionClient.query('SELECT pg_advisory_lock(hashtext($1));', [lockKey]);
        try {
          return await action();
        } finally {
          await sessionClient.query('SELECT pg_advisory_unlock(hashtext($1));', [lockKey]);
        }
      });
    });
  }

  // --- HEALTH CHECK ---

  // --- GOVERNANCE AUDIT & PROMOTION INTEGRITY ---

  async saveValidationRun(
    run: ValidationRunRecord,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    assertSafeIdentifier(run.id, 'runId');
    assertSafeIdentifier(run.candidateSha, 'candidateSha');
    const validated = ValidationRunRecordDtoSchema.parse(run);

    try {
      await executor.query(
        `INSERT INTO validation_runs (
           id, candidate_sha, executed_at, executed_by, phase, execution_mode,
           provider, model, artifacts, evidence_digest, proposed_disposition,
           summary, payload_ref
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13);`,
        [
          validated.id,
          validated.candidateSha,
          validated.executedAt,
          validated.executedBy,
          validated.phase,
          validated.executionMode,
          validated.provider,
          validated.model ?? null,
          JSON.stringify(validated.artifacts),
          validated.evidenceDigest,
          validated.proposedDisposition ?? null,
          JSON.stringify(validated.summary),
          validated.payloadRef ?? null
        ]
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ImmutableRecordConflictError(
          `validation-runs/${run.id}`,
          `Validation run '${run.id}' already exists`
        );
      }
      throw err;
    }
  }

  async getValidationRun(
    id: ValidationRunId | string,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<ValidationRunRecord | undefined> {
    assertSafeIdentifier(id, 'runId');
    const result = await executor.query<{
      id: string;
      candidate_sha: string;
      executed_at: string | Date;
      executed_by: string;
      phase: string;
      execution_mode: 'deterministic-ci' | 'real-provider';
      provider: string;
      model?: string | null;
      artifacts: string | unknown[];
      evidence_digest: string;
      proposed_disposition?: string | null;
      summary: string | Record<string, unknown>;
      payload_ref?: string | null;
    }>(`SELECT * FROM validation_runs WHERE id = $1;`, [id]);

    if (result.rows.length === 0) {
      return undefined;
    }

    const row = result.rows[0];
    const artifacts = typeof row.artifacts === 'string' ? JSON.parse(row.artifacts) : row.artifacts;
    const summary = typeof row.summary === 'string' ? JSON.parse(row.summary) : row.summary;

    return createValidationRunRecord({
      id: row.id,
      candidateSha: row.candidate_sha,
      executedAt: createInstant(
        row.executed_at instanceof Date ? row.executed_at.toISOString() : String(row.executed_at)
      ),
      executedBy: row.executed_by,
      phase: row.phase,
      executionMode: row.execution_mode,
      provider: row.provider,
      model: row.model ?? undefined,
      artifacts,
      evidenceDigest: row.evidence_digest,
      proposedDisposition: (row.proposed_disposition as 'GO' | 'DESIGN_CHANGE') ?? undefined,
      summary,
      payloadRef: row.payload_ref ?? undefined
    });
  }

  async listValidationRuns(
    filter?: { candidateSha?: string },
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly ValidationRunRecord[]> {
    let query = `SELECT * FROM validation_runs`;
    const params: unknown[] = [];
    if (filter?.candidateSha) {
      query += ` WHERE LOWER(candidate_sha) = LOWER($1)`;
      params.push(filter.candidateSha);
    }
    query += ` ORDER BY executed_at DESC, id DESC;`;

    const result = await executor.query<{
      id: string;
      candidate_sha: string;
      executed_at: string | Date;
      executed_by: string;
      phase: string;
      execution_mode: 'deterministic-ci' | 'real-provider';
      provider: string;
      model?: string | null;
      artifacts: string | unknown[];
      evidence_digest: string;
      proposed_disposition?: string | null;
      summary: string | Record<string, unknown>;
      payload_ref?: string | null;
    }>(query, params);

    const records: ValidationRunRecord[] = [];
    for (const row of result.rows) {
      const artifacts =
        typeof row.artifacts === 'string' ? JSON.parse(row.artifacts) : row.artifacts;
      const summary = typeof row.summary === 'string' ? JSON.parse(row.summary) : row.summary;

      records.push(
        createValidationRunRecord({
          id: row.id,
          candidateSha: row.candidate_sha,
          executedAt: createInstant(
            row.executed_at instanceof Date
              ? row.executed_at.toISOString()
              : String(row.executed_at)
          ),
          executedBy: row.executed_by,
          phase: row.phase,
          executionMode: row.execution_mode,
          provider: row.provider,
          model: row.model ?? undefined,
          artifacts,
          evidenceDigest: row.evidence_digest,
          proposedDisposition: (row.proposed_disposition as 'GO' | 'DESIGN_CHANGE') ?? undefined,
          summary,
          payloadRef: row.payload_ref ?? undefined
        })
      );
    }
    return Object.freeze(records);
  }

  async getLatestValidationRun(
    candidateSha: string,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<ValidationRunRecord | undefined> {
    const runs = await this.listValidationRuns({ candidateSha }, executor);
    return runs.length > 0 ? runs[0] : undefined;
  }

  async saveGovernanceApproval(
    approval: CandidateApprovalRecord,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    assertSafeIdentifier(approval.id, 'approvalId');
    assertSafeIdentifier(approval.candidateSha, 'candidateSha');
    const validated = CandidateApprovalRecordDtoSchema.parse(approval);

    try {
      await executor.query(
        `INSERT INTO governance_approvals (
           id, candidate_sha, validation_run_id, evidence_digest, decision,
           actor_id, actor_name, actor_email, actor_type, decided_at,
           rationale, supersedes, status, revocation
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14);`,
        [
          validated.id,
          validated.candidateSha,
          validated.validationRunId,
          validated.evidenceDigest,
          validated.decision,
          validated.actor.id,
          validated.actor.name,
          validated.actor.email ?? null,
          validated.actor.actorType,
          validated.decidedAt,
          validated.rationale,
          validated.supersedes ?? null,
          validated.status,
          validated.status === 'REVOKED' ? JSON.stringify(validated.revocation) : null
        ]
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        const message = (err as { message?: string }).message ?? '';
        if (
          message.includes('idx_governance_approvals_active_candidate') ||
          message.includes('active_candidate')
        ) {
          throw new OptimisticConcurrencyConflictError(
            `Candidate '${approval.candidateSha}' already has an active governance approval. Concurrent active approvals are forbidden.`
          );
        }
        throw new ImmutableRecordConflictError(
          `governance-approvals/${approval.id}`,
          `Governance approval '${approval.id}' already exists`
        );
      }
      throw err;
    }
  }

  async replaceGovernanceApproval(
    newApproval: CandidateApprovalRecord,
    expectedActiveApprovalId?: string,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    assertSafeIdentifier(newApproval.id, 'approvalId');
    assertSafeIdentifier(newApproval.candidateSha, 'candidateSha');

    return executor.transaction(async (tx) => {
      const activeResult = await tx.query<{ id: string }>(
        `SELECT id FROM governance_approvals WHERE LOWER(candidate_sha) = LOWER($1) AND status = 'ACTIVE' FOR UPDATE;`,
        [newApproval.candidateSha]
      );
      const activeExisting = activeResult.rows[0];

      if (expectedActiveApprovalId !== undefined) {
        if (!activeExisting || activeExisting.id !== expectedActiveApprovalId) {
          throw new OptimisticConcurrencyConflictError(
            `Governance approval replacement conflict for candidate '${newApproval.candidateSha}': expected active approval '${expectedActiveApprovalId}', but found '${activeExisting?.id ?? 'none'}'.`
          );
        }

        const updateResult = await tx.query(
          `UPDATE governance_approvals
           SET status = 'SUPERSEDED', updated_at = NOW()
           WHERE id = $1 AND status = 'ACTIVE';`,
          [expectedActiveApprovalId]
        );
        if (updateResult.rowCount === 0) {
          throw new OptimisticConcurrencyConflictError(
            `Governance approval replacement conflict: failed to supersede '${expectedActiveApprovalId}'.`
          );
        }
      } else {
        if (activeExisting) {
          throw new OptimisticConcurrencyConflictError(
            `Candidate '${newApproval.candidateSha}' already has an active governance approval '${activeExisting.id}'. Concurrent active approvals are forbidden.`
          );
        }
      }

      await this.saveGovernanceApproval(newApproval, tx);
    });
  }

  async getGovernanceApproval(
    id: GovernanceApprovalId | string,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<CandidateApprovalRecord | undefined> {
    assertSafeIdentifier(id, 'approvalId');
    const result = await executor.query<{
      id: string;
      candidate_sha: string;
      validation_run_id: string;
      evidence_digest: string;
      decision: 'GO' | 'DESIGN_CHANGE';
      actor_id: string;
      actor_name: string;
      actor_email?: string | null;
      actor_type: 'human';
      decided_at: string | Date;
      rationale: string;
      supersedes?: string | null;
      status: 'ACTIVE' | 'SUPERSEDED' | 'REVOKED';
      revocation?:
        | string
        | {
            revokedAt: string;
            revokedBy: { id: string; name: string; email?: string; actorType: 'human' };
            rationale: string;
          }
        | null;
    }>(`SELECT * FROM governance_approvals WHERE id = $1;`, [id]);

    if (result.rows.length === 0) {
      return undefined;
    }

    const row = result.rows[0];
    const decidedAt = createInstant(
      row.decided_at instanceof Date ? row.decided_at.toISOString() : String(row.decided_at)
    );

    const activeRecord = createCandidateApprovalRecord({
      id: row.id,
      candidateSha: row.candidate_sha,
      validationRunId: row.validation_run_id,
      evidenceDigest: row.evidence_digest,
      decision: row.decision,
      actor: {
        id: createActorId(row.actor_id),
        name: row.actor_name,
        email: row.actor_email ?? undefined,
        actorType: 'human'
      },
      decidedAt,
      rationale: row.rationale,
      supersedes: row.supersedes ?? undefined
    });

    if (row.status === 'REVOKED') {
      const revocation =
        typeof row.revocation === 'string' ? JSON.parse(row.revocation) : row.revocation!;
      return revokeCandidateApprovalRecord(
        activeRecord,
        {
          id: createActorId(revocation.revokedBy.id),
          name: revocation.revokedBy.name,
          email: revocation.revokedBy.email,
          actorType: 'human'
        },
        revocation.rationale,
        createInstant(revocation.revokedAt)
      );
    } else if (row.status === 'SUPERSEDED') {
      return supersedeCandidateApprovalRecord(activeRecord);
    } else {
      return activeRecord;
    }
  }

  async listGovernanceApprovals(
    filter?: { candidateSha?: string; validationRunId?: string },
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly CandidateApprovalRecord[]> {
    let query = `SELECT * FROM governance_approvals WHERE 1=1`;
    const params: unknown[] = [];
    if (filter?.candidateSha) {
      params.push(filter.candidateSha);
      query += ` AND LOWER(candidate_sha) = LOWER($${params.length})`;
    }
    if (filter?.validationRunId) {
      params.push(filter.validationRunId);
      query += ` AND validation_run_id = $${params.length}`;
    }
    query += ` ORDER BY decided_at DESC;`;

    const result = await executor.query<{ id: string }>(query, params);
    const records: CandidateApprovalRecord[] = [];
    for (const row of result.rows) {
      const approval = await this.getGovernanceApproval(row.id, executor);
      if (approval) {
        records.push(approval);
      }
    }
    return Object.freeze(records);
  }

  async getActiveGovernanceApproval(
    candidateSha: string,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<CandidateApprovalRecord | undefined> {
    const result = await executor.query<{ id: string }>(
      `SELECT id FROM governance_approvals WHERE LOWER(candidate_sha) = LOWER($1) AND status = 'ACTIVE' LIMIT 1;`,
      [candidateSha]
    );
    if (result.rows.length === 0) {
      return undefined;
    }
    return this.getGovernanceApproval(result.rows[0].id, executor);
  }

  async updateGovernanceApproval(
    approval: CandidateApprovalRecord,
    expectedCurrentStatus?: GovernanceApprovalStatus,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    assertSafeIdentifier(approval.id, 'approvalId');
    const revocationJson =
      approval.status === 'REVOKED' ? JSON.stringify(approval.revocation) : null;

    const result = await executor.query(
      `UPDATE governance_approvals
       SET status = $1, revocation = $2, updated_at = NOW()
       WHERE id = $3 AND ($4::text IS NULL OR status = $4);`,
      [approval.status, revocationJson, approval.id, expectedCurrentStatus ?? null]
    );

    if (result.rowCount === 0) {
      const existing = await executor.query<{ status: string }>(
        `SELECT status FROM governance_approvals WHERE id = $1;`,
        [approval.id]
      );
      if (existing.rows.length === 0) {
        throw new UnknownGovernanceApprovalError(approval.id);
      }
      throw new OptimisticConcurrencyConflictError(
        `Governance approval '${approval.id}' status conflict: expected '${expectedCurrentStatus}', but found '${existing.rows[0].status}'.`
      );
    }
  }

  async saveBacklogExportMapping(
    mapping: BacklogExportMapping,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    assertSafeIdentifier(mapping.id, 'mappingId');
    assertSafeIdentifier(mapping.storyId, 'storyId');
    assertSafeIdentifier(mapping.baselineId, 'baselineId');
    const scope = resolveEffectiveInitiativeScope(mapping.scope);

    await executor.query(
      `INSERT INTO backlog_export_mappings (
         id, story_id, baseline_id, provider, external_container,
         external_work_item_id, external_url, export_content_hash,
         exported_at, exported_by, metadata, export_version, story_version,
         requirement_revision_ids, policy_constraint_revision_ids, history,
         export_content_hash_version, prerequisite_export_versions,
         target_repository_id, epic_export_lineage, export_marker,
         product_id, initiative_id, created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, NOW(), NOW());`,
      [
        mapping.id,
        mapping.storyId,
        mapping.baselineId,
        mapping.provider,
        mapping.externalContainer,
        mapping.externalWorkItemId,
        mapping.externalUrl ?? null,
        mapping.exportContentHash,
        mapping.exportedAt,
        mapping.exportedBy,
        JSON.stringify(mapping.metadata ?? {}),
        mapping.exportVersion ?? 1,
        mapping.storyVersion ?? 1,
        JSON.stringify(mapping.requirementRevisionIds ?? []),
        mapping.policyConstraintRevisionIds
          ? JSON.stringify(mapping.policyConstraintRevisionIds)
          : null,
        JSON.stringify(mapping.history ?? []),
        mapping.exportContentHashVersion ?? 1,
        JSON.stringify(mapping.prerequisiteExportVersions ?? {}),
        mapping.targetRepositoryId ?? null,
        mapping.epicExportLineage ? JSON.stringify(mapping.epicExportLineage) : null,
        mapping.epicExportLineage?.exportMarker ?? null,
        scope.productId,
        scope.initiativeId
      ]
    );
  }

  async getBacklogExportMapping(
    id: BacklogExportMappingId | string,
    scope?: InitiativeScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<BacklogExportMapping | undefined> {
    assertSafeIdentifier(id, 'mappingId');
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const result = await executor.query<{
      id: string;
      story_id: string;
      baseline_id: string;
      provider: string;
      external_container: string;
      external_work_item_id: string;
      external_url: string | null;
      export_content_hash: string;
      exported_at: string | Date;
      exported_by: string;
      metadata: Record<string, unknown>;
      export_version?: number;
      story_version?: number;
      requirement_revision_ids?: string[];
      policy_constraint_revision_ids?: string[] | null;
      history?: BacklogExportHistoryEntry[];
      export_content_hash_version?: number;
      prerequisite_export_versions?: Record<string, number> | null;
      target_repository_id?: string | null;
      epic_export_lineage?: BacklogExportMapping['epicExportLineage'] | null;
      product_id: string;
      initiative_id: string;
    }>(
      `SELECT id, story_id, baseline_id, provider, external_container,
              external_work_item_id, external_url, export_content_hash,
              exported_at, exported_by, metadata, export_version, story_version,
              requirement_revision_ids, policy_constraint_revision_ids, history,
              export_content_hash_version, prerequisite_export_versions,
              target_repository_id, epic_export_lineage,
              product_id, initiative_id
       FROM backlog_export_mappings WHERE id = $1 AND product_id = $2 AND initiative_id = $3;`,
      [id, effectiveScope.productId, effectiveScope.initiativeId]
    );
    if (result.rows.length === 0) {
      return undefined;
    }
    const row = result.rows[0];
    return createBacklogExportMapping({
      id: row.id,
      storyId: row.story_id,
      storyVersion: row.story_version ?? 1,
      exportVersion: row.export_version ?? 1,
      baselineId: row.baseline_id,
      requirementRevisionIds: Array.isArray(row.requirement_revision_ids)
        ? row.requirement_revision_ids
        : [],
      policyConstraintRevisionIds: Array.isArray(row.policy_constraint_revision_ids)
        ? row.policy_constraint_revision_ids
        : undefined,
      provider: row.provider,
      externalContainer: row.external_container,
      externalWorkItemId: row.external_work_item_id,
      externalUrl: row.external_url ?? undefined,
      exportContentHash: row.export_content_hash,
      exportedAt:
        row.exported_at instanceof Date ? row.exported_at.toISOString() : String(row.exported_at),
      exportedBy: row.exported_by,
      metadata: typeof row.metadata === 'object' && row.metadata !== null ? row.metadata : {},
      history: Array.isArray(row.history) ? row.history : undefined,
      exportContentHashVersion: row.export_content_hash_version ?? 1,
      prerequisiteExportVersions:
        row.prerequisite_export_versions &&
        typeof row.prerequisite_export_versions === 'object' &&
        Object.keys(row.prerequisite_export_versions).length > 0
          ? (row.prerequisite_export_versions as Record<string, number>)
          : undefined,
      targetRepositoryId: row.target_repository_id ?? undefined,
      epicExportLineage: row.epic_export_lineage ?? undefined,
      scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
    });
  }

  async findBacklogExportMapping(
    filter: {
      provider: string;
      externalContainer: string;
      storyId: StoryId | string;
      scope?: InitiativeScope;
    },
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<BacklogExportMapping | undefined> {
    assertSafeIdentifier(filter.storyId, 'storyId');
    const effectiveScope = resolveEffectiveInitiativeScope(filter.scope);
    const result = await executor.query<{
      id: string;
      story_id: string;
      baseline_id: string;
      provider: string;
      external_container: string;
      external_work_item_id: string;
      external_url: string | null;
      export_content_hash: string;
      exported_at: string | Date;
      exported_by: string;
      metadata: Record<string, unknown>;
      export_version?: number;
      story_version?: number;
      requirement_revision_ids?: string[];
      policy_constraint_revision_ids?: string[] | null;
      history?: BacklogExportHistoryEntry[];
      export_content_hash_version?: number;
      prerequisite_export_versions?: Record<string, number> | null;
      target_repository_id?: string | null;
      epic_export_lineage?: BacklogExportMapping['epicExportLineage'] | null;
      product_id: string;
      initiative_id: string;
    }>(
      `SELECT id, story_id, baseline_id, provider, external_container,
              external_work_item_id, external_url, export_content_hash,
              exported_at, exported_by, metadata, export_version, story_version,
              requirement_revision_ids, policy_constraint_revision_ids, history,
              export_content_hash_version, prerequisite_export_versions,
              target_repository_id, epic_export_lineage,
              product_id, initiative_id
       FROM backlog_export_mappings
       WHERE provider = $1 AND external_container = $2 AND story_id = $3 AND product_id = $4 AND initiative_id = $5;`,
      [
        filter.provider,
        filter.externalContainer,
        filter.storyId,
        effectiveScope.productId,
        effectiveScope.initiativeId
      ]
    );
    if (result.rows.length === 0) {
      return undefined;
    }
    const row = result.rows[0];
    return createBacklogExportMapping({
      id: row.id,
      storyId: row.story_id,
      storyVersion: row.story_version ?? 1,
      exportVersion: row.export_version ?? 1,
      baselineId: row.baseline_id,
      requirementRevisionIds: Array.isArray(row.requirement_revision_ids)
        ? row.requirement_revision_ids
        : [],
      policyConstraintRevisionIds: Array.isArray(row.policy_constraint_revision_ids)
        ? row.policy_constraint_revision_ids
        : undefined,
      provider: row.provider,
      externalContainer: row.external_container,
      externalWorkItemId: row.external_work_item_id,
      externalUrl: row.external_url ?? undefined,
      exportContentHash: row.export_content_hash,
      exportedAt:
        row.exported_at instanceof Date ? row.exported_at.toISOString() : String(row.exported_at),
      exportedBy: row.exported_by,
      metadata: typeof row.metadata === 'object' && row.metadata !== null ? row.metadata : {},
      history: Array.isArray(row.history) ? row.history : undefined,
      exportContentHashVersion: row.export_content_hash_version ?? 1,
      prerequisiteExportVersions:
        row.prerequisite_export_versions &&
        typeof row.prerequisite_export_versions === 'object' &&
        Object.keys(row.prerequisite_export_versions).length > 0
          ? (row.prerequisite_export_versions as Record<string, number>)
          : undefined,
      targetRepositoryId: row.target_repository_id ?? undefined,
      epicExportLineage: row.epic_export_lineage ?? undefined,
      scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
    });
  }

  async listBacklogExportMappings(
    filter?: {
      baselineId?: RequirementsBaselineId | string;
      storyId?: StoryId | string;
      provider?: string;
      externalContainer?: string;
      scope?: InitiativeScope;
    },
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly BacklogExportMapping[]> {
    const effectiveScope = resolveEffectiveInitiativeScope(filter?.scope);
    const conditions: string[] = [`product_id = $1`, `initiative_id = $2`];
    const params: unknown[] = [effectiveScope.productId, effectiveScope.initiativeId];
    let idx = 3;

    if (filter?.baselineId) {
      conditions.push(`baseline_id = $${idx++}`);
      params.push(filter.baselineId);
    }
    if (filter?.storyId) {
      conditions.push(`story_id = $${idx++}`);
      params.push(filter.storyId);
    }
    if (filter?.provider) {
      conditions.push(`provider = $${idx++}`);
      params.push(filter.provider);
    }
    if (filter?.externalContainer) {
      conditions.push(`external_container = $${idx++}`);
      params.push(filter.externalContainer);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await executor.query<{
      id: string;
      story_id: string;
      baseline_id: string;
      provider: string;
      external_container: string;
      external_work_item_id: string;
      external_url: string | null;
      export_content_hash: string;
      exported_at: string | Date;
      exported_by: string;
      metadata: Record<string, unknown>;
      export_version?: number;
      story_version?: number;
      requirement_revision_ids?: string[];
      policy_constraint_revision_ids?: string[] | null;
      history?: BacklogExportHistoryEntry[];
      export_content_hash_version?: number;
      prerequisite_export_versions?: Record<string, number> | null;
      target_repository_id?: string | null;
      epic_export_lineage?: BacklogExportMapping['epicExportLineage'] | null;
      product_id: string;
      initiative_id: string;
    }>(
      `SELECT id, story_id, baseline_id, provider, external_container,
              external_work_item_id, external_url, export_content_hash,
              exported_at, exported_by, metadata, export_version, story_version,
              requirement_revision_ids, policy_constraint_revision_ids, history,
              export_content_hash_version, prerequisite_export_versions,
              target_repository_id, epic_export_lineage,
              product_id, initiative_id
       FROM backlog_export_mappings
       ${whereClause}
       ORDER BY exported_at ASC, id ASC;`,
      params
    );

    return Object.freeze(
      result.rows.map((row) =>
        createBacklogExportMapping({
          id: row.id,
          storyId: row.story_id,
          storyVersion: row.story_version ?? 1,
          exportVersion: row.export_version ?? 1,
          baselineId: row.baseline_id,
          requirementRevisionIds: Array.isArray(row.requirement_revision_ids)
            ? row.requirement_revision_ids
            : [],
          policyConstraintRevisionIds: Array.isArray(row.policy_constraint_revision_ids)
            ? row.policy_constraint_revision_ids
            : undefined,
          provider: row.provider,
          externalContainer: row.external_container,
          externalWorkItemId: row.external_work_item_id,
          externalUrl: row.external_url ?? undefined,
          exportContentHash: row.export_content_hash,
          exportedAt:
            row.exported_at instanceof Date
              ? row.exported_at.toISOString()
              : String(row.exported_at),
          exportedBy: row.exported_by,
          metadata: typeof row.metadata === 'object' && row.metadata !== null ? row.metadata : {},
          history: Array.isArray(row.history) ? row.history : undefined,
          exportContentHashVersion: row.export_content_hash_version ?? 1,
          prerequisiteExportVersions:
            row.prerequisite_export_versions &&
            typeof row.prerequisite_export_versions === 'object' &&
            Object.keys(row.prerequisite_export_versions).length > 0
              ? (row.prerequisite_export_versions as Record<string, number>)
              : undefined,
          targetRepositoryId: row.target_repository_id ?? undefined,
          epicExportLineage: row.epic_export_lineage ?? undefined,
          scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
        })
      )
    );
  }

  async updateBacklogExportMapping(
    mapping: BacklogExportMapping,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<void> {
    assertSafeIdentifier(mapping.id, 'mappingId');
    assertSafeIdentifier(mapping.storyId, 'storyId');
    assertSafeIdentifier(mapping.baselineId, 'baselineId');
    const scope = resolveEffectiveInitiativeScope(mapping.scope);

    await executor.transaction(async (tx) => {
      if (mapping.history && mapping.history.length > 0) {
        const snapshot = mapping.history[mapping.history.length - 1];
        const existing = await tx.query<{ export_content_hash: string }>(
          `SELECT export_content_hash FROM backlog_export_history WHERE mapping_id = $1 AND export_version = $2;`,
          [mapping.id, snapshot.exportVersion]
        );

        if (existing.rows.length > 0) {
          if (existing.rows[0].export_content_hash !== snapshot.exportContentHash) {
            throw new Error(
              `Immutable backlog export history conflict: mapping '${mapping.id}' export version ${snapshot.exportVersion} already recorded with different content hash`
            );
          }
        } else {
          await tx.query(
            `INSERT INTO backlog_export_history (
               id, mapping_id, export_version, baseline_id, story_id,
               story_version, requirement_revision_ids, policy_constraint_revision_ids,
               export_content_hash, exported_at, exported_by, external_work_item_id,
               external_url, update_rationale, export_content_hash_version,
               prerequisite_export_versions, target_repository_id, epic_export_lineage, export_marker,
               product_id, initiative_id, created_at
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, NOW());`,
            [
              `${mapping.id}-v${snapshot.exportVersion}`,
              mapping.id,
              snapshot.exportVersion,
              snapshot.baselineId,
              mapping.storyId,
              snapshot.storyVersion,
              JSON.stringify(snapshot.requirementRevisionIds ?? []),
              snapshot.policyConstraintRevisionIds
                ? JSON.stringify(snapshot.policyConstraintRevisionIds)
                : null,
              snapshot.exportContentHash,
              snapshot.exportedAt,
              snapshot.exportedBy,
              snapshot.externalWorkItemId,
              snapshot.externalUrl ?? null,
              snapshot.updateRationale ?? null,
              snapshot.exportContentHashVersion ?? 1,
              JSON.stringify(snapshot.prerequisiteExportVersions ?? {}),
              mapping.targetRepositoryId ?? null,
              snapshot.epicExportLineage ? JSON.stringify(snapshot.epicExportLineage) : null,
              snapshot.epicExportLineage?.exportMarker ?? null,
              scope.productId,
              scope.initiativeId
            ]
          );
        }
      }

      const result = await tx.query(
        `UPDATE backlog_export_mappings
         SET baseline_id = $1,
             external_work_item_id = $2,
             external_url = $3,
             export_content_hash = $4,
             exported_at = $5,
             exported_by = $6,
             metadata = $7,
             export_version = $8,
             story_version = $9,
             requirement_revision_ids = $10,
             policy_constraint_revision_ids = $11,
             history = $12,
             export_content_hash_version = $13,
             prerequisite_export_versions = $14,
             target_repository_id = $15,
             epic_export_lineage = $16,
             export_marker = $17,
             updated_at = NOW()
         WHERE id = $18 AND product_id = $19 AND initiative_id = $20;`,
        [
          mapping.baselineId,
          mapping.externalWorkItemId,
          mapping.externalUrl ?? null,
          mapping.exportContentHash,
          mapping.exportedAt,
          mapping.exportedBy,
          JSON.stringify(mapping.metadata ?? {}),
          mapping.exportVersion ?? 1,
          mapping.storyVersion ?? 1,
          JSON.stringify(mapping.requirementRevisionIds ?? []),
          mapping.policyConstraintRevisionIds
            ? JSON.stringify(mapping.policyConstraintRevisionIds)
            : null,
          JSON.stringify(mapping.history ?? []),
          mapping.exportContentHashVersion ?? 1,
          JSON.stringify(mapping.prerequisiteExportVersions ?? {}),
          mapping.targetRepositoryId ?? null,
          mapping.epicExportLineage ? JSON.stringify(mapping.epicExportLineage) : null,
          mapping.epicExportLineage?.exportMarker ?? null,
          mapping.id,
          scope.productId,
          scope.initiativeId
        ]
      );
      if (result.rowCount === 0) {
        throw new Error(`Backlog export mapping '${mapping.id}' not found`);
      }
    });
  }

  async listBacklogExportHistory(
    mappingId: BacklogExportMappingId | string,
    scope?: InitiativeScope,
    executor: ISqlDatabaseClient = this.activeDb
  ): Promise<readonly BacklogExportHistoryEntry[]> {
    assertSafeIdentifier(mappingId, 'mappingId');
    const effectiveScope = resolveEffectiveInitiativeScope(scope);
    const result = await executor.query<{
      export_version: number;
      baseline_id: string;
      story_version: number;
      requirement_revision_ids: unknown;
      policy_constraint_revision_ids: unknown;
      export_content_hash: string;
      exported_at: string | Date;
      exported_by: string;
      external_work_item_id: string;
      external_url: string | null;
      update_rationale: string | null;
      export_content_hash_version?: number;
      prerequisite_export_versions?: Record<string, number> | null;
    }>(
      `SELECT export_version, baseline_id, story_version,
              requirement_revision_ids, policy_constraint_revision_ids,
              export_content_hash, exported_at, exported_by,
              external_work_item_id, external_url, update_rationale,
              export_content_hash_version, prerequisite_export_versions
       FROM backlog_export_history
       WHERE mapping_id = $1 AND product_id = $2 AND initiative_id = $3
       ORDER BY export_version ASC;`,
      [mappingId, effectiveScope.productId, effectiveScope.initiativeId]
    );

    if (result.rows.length === 0) {
      const mapping = await this.getBacklogExportMapping(mappingId, effectiveScope, executor);
      return mapping?.history ?? Object.freeze([]);
    }

    return Object.freeze(
      result.rows.map((row) => {
        const reqRevs = Array.isArray(row.requirement_revision_ids)
          ? row.requirement_revision_ids.map((r) => createRequirementRevisionId(String(r)))
          : [];
        const polRevs = Array.isArray(row.policy_constraint_revision_ids)
          ? row.policy_constraint_revision_ids.map((p) =>
              createPolicyConstraintRevisionId(String(p))
            )
          : undefined;

        return {
          exportVersion: row.export_version,
          baselineId: createRequirementsBaselineId(row.baseline_id),
          storyVersion: row.story_version,
          requirementRevisionIds: Object.freeze(reqRevs),
          policyConstraintRevisionIds: polRevs ? Object.freeze(polRevs) : undefined,
          exportContentHash: row.export_content_hash,
          exportContentHashVersion: row.export_content_hash_version ?? 1,
          prerequisiteExportVersions:
            row.prerequisite_export_versions &&
            typeof row.prerequisite_export_versions === 'object' &&
            Object.keys(row.prerequisite_export_versions).length > 0
              ? Object.freeze({ ...row.prerequisite_export_versions })
              : undefined,
          exportedAt:
            row.exported_at instanceof Date
              ? createInstant(row.exported_at.toISOString())
              : createInstant(String(row.exported_at)),
          exportedBy: createActorId(row.exported_by),
          externalWorkItemId: row.external_work_item_id,
          externalUrl: row.external_url ?? undefined,
          updateRationale: row.update_rationale ?? undefined
        };
      })
    );
  }

  async checkStorageHealth(): Promise<StorageHealthReport> {
    return this.checkHealth();
  }

  async checkHealth(): Promise<StorageHealthReport> {
    const timestamp = new Date().toISOString();
    const dbStart = Date.now();
    let dbStatus: 'healthy' | 'unhealthy' = 'healthy';
    let dbMessage: string | undefined = undefined;
    let currentMigration = 0;
    let latestAvailableMigration = 0;

    try {
      await this.db.query('SELECT 1;');

      const runner = new SchemaMigrationRunner({ db: this.db });
      const available = await runner.loadAvailableMigrations();
      latestAvailableMigration = available.length > 0 ? available[available.length - 1].version : 0;

      const tableCheck = await this.db
        .query<{ exists: boolean }>(
          `SELECT EXISTS (
             SELECT FROM information_schema.tables 
             WHERE table_schema = 'public' AND table_name = 'schema_migrations'
           );`
        )
        .catch(() => ({ rows: [] }));

      const tableExists = tableCheck.rows.length > 0 && tableCheck.rows[0].exists;
      if (!tableExists) {
        dbStatus = 'unhealthy';
        dbMessage = 'schema_migrations table does not exist or database is unmigrated';
      } else {
        const migStatus = await runner.status();
        currentMigration = migStatus.currentVersion;
        if (migStatus.pendingCount > 0 || currentMigration < latestAvailableMigration) {
          dbStatus = 'unhealthy';
          dbMessage = `Pending migrations detected: ${migStatus.pendingCount} pending (current: ${currentMigration}, latest: ${latestAvailableMigration})`;
        }
      }
    } catch (err) {
      dbStatus = 'unhealthy';
      dbMessage = err instanceof Error ? err.message : String(err);
    }
    const dbLatencyMs = Date.now() - dbStart;

    let objHealth: { status: 'healthy' | 'unhealthy'; latencyMs: number; message?: string };
    try {
      objHealth = await this.objectStore.checkHealth();
    } catch (err) {
      objHealth = {
        status: 'unhealthy',
        latencyMs: 0,
        message: err instanceof Error ? err.message : String(err)
      };
    }
    const overallHealthy = dbStatus === 'healthy' && objHealth.status === 'healthy';

    return {
      status: overallHealthy ? 'healthy' : 'unhealthy',
      timestamp,
      database: {
        status: dbStatus,
        latencyMs: dbLatencyMs,
        message: dbMessage,
        details: {
          dialect: 'postgresql',
          currentMigration,
          latestAvailableMigration
        }
      },
      objectStore: {
        status: objHealth.status,
        latencyMs: objHealth.latencyMs,
        message: objHealth.message
      }
    };
  }

  // --- DESIGN ARTIFACTS & PACKAGES ---

  private mapDesignArtifactRow(row: {
    id: string;
    product_id: string;
    initiative_id: string | null;
    scope_kind: string;
    artifact_kind: string;
    applicability: string;
    title: string;
    description: string | null;
    companion_source_id: string;
    lifecycle_state: string;
    active_revision_id: string | null;
    approved_revision_id: string | null;
    latest_revision_number: number;
    archived_at: string | Date | null;
    archived_by: string | null;
    archive_rationale: string | null;
    created_at: string | Date;
    created_by: string;
    updated_at: string | Date;
    updated_by: string;
  }): DesignArtifact {
    const toIso = (val: string | Date): string => (val instanceof Date ? val.toISOString() : val);
    const scope =
      row.scope_kind === 'initiative' && row.initiative_id
        ? createInitiativeScope(row.product_id, row.initiative_id)
        : createProductScope(row.product_id);
    return createDesignArtifact({
      id: row.id,
      scope,
      artifactKind: row.artifact_kind as DesignArtifactKind,
      title: row.title,
      ...(row.description !== null ? { description: row.description } : {}),
      companionSourceId: row.companion_source_id,
      lifecycleState: row.lifecycle_state as DesignArtifactLifecycleState,
      ...(row.active_revision_id !== null ? { activeRevisionId: row.active_revision_id } : {}),
      ...(row.approved_revision_id !== null
        ? { approvedRevisionId: row.approved_revision_id }
        : {}),
      latestRevisionNumber: Number(row.latest_revision_number),
      ...(row.archived_at !== null ? { archivedAt: toIso(row.archived_at) } : {}),
      ...(row.archived_by !== null ? { archivedBy: row.archived_by } : {}),
      ...(row.archive_rationale !== null ? { archiveRationale: row.archive_rationale } : {}),
      createdAt: toIso(row.created_at),
      createdBy: row.created_by,
      updatedAt: toIso(row.updated_at),
      updatedBy: row.updated_by
    });
  }

  private mapDesignArtifactRevisionRow(row: {
    id: string;
    design_artifact_id: string;
    product_id: string;
    initiative_id: string | null;
    scope_kind: string;
    artifact_kind: string;
    revision: number;
    supersedes: string | null;
    companion_source_revision_id: string;
    manifest_digest: string;
    visual_intent_status: string;
    payload_json: string | Record<string, unknown>;
    created_at: string | Date;
    created_by: string;
  }): DesignArtifactRevision {
    const toIso = (val: string | Date): string => (val instanceof Date ? val.toISOString() : val);
    const scope =
      row.scope_kind === 'initiative' && row.initiative_id
        ? createInitiativeScope(row.product_id, row.initiative_id)
        : createProductScope(row.product_id);
    const payload = (
      typeof row.payload_json === 'string' ? JSON.parse(row.payload_json) : row.payload_json
    ) as {
      sourceAttribution: DesignSourceToolAttribution;
      pinnedProductDesignSystem?: PinnedProductDesignSystemRef;
      overrideDeclaration?: DesignOverrideDeclaration;
      assets: DesignPackageAssetEntry[];
      screens: DesignScreenMetadata[];
      evidenceLocators: DesignEvidenceLocatorEntry[];
      approvalRecord?: DesignVisualIntentApproval;
    };
    return createDesignArtifactRevision({
      id: row.id,
      designArtifactId: row.design_artifact_id,
      scope,
      artifactKind: row.artifact_kind as DesignArtifactKind,
      revision: Number(row.revision),
      ...(row.supersedes !== null ? { supersedes: row.supersedes } : {}),
      companionSourceRevisionId: row.companion_source_revision_id,
      manifestDigest: row.manifest_digest,
      sourceAttribution: payload.sourceAttribution,
      ...(payload.pinnedProductDesignSystem
        ? { pinnedProductDesignSystem: payload.pinnedProductDesignSystem }
        : {}),
      ...(payload.overrideDeclaration ? { overrideDeclaration: payload.overrideDeclaration } : {}),
      assets: payload.assets,
      screens: payload.screens,
      evidenceLocators: payload.evidenceLocators,
      visualIntentStatus: row.visual_intent_status as VisualIntentStatus,
      ...(payload.approvalRecord ? { approvalRecord: payload.approvalRecord } : {}),
      createdAt: toIso(row.created_at),
      createdBy: row.created_by
    });
  }

  async saveDesignArtifact(artifact: DesignArtifact): Promise<void> {
    await this.activeDb.query(
      `INSERT INTO design_artifacts (
         id, product_id, initiative_id, scope_kind, artifact_kind, applicability,
         title, description, companion_source_id, lifecycle_state,
         active_revision_id, approved_revision_id, latest_revision_number,
         archived_at, archived_by, archive_rationale,
         created_at, created_by, updated_at, updated_by
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20);`,
      [
        artifact.id,
        artifact.productId,
        artifact.scope.kind === 'initiative' ? artifact.scope.initiativeId : null,
        artifact.scope.kind,
        artifact.artifactKind,
        artifact.applicability,
        artifact.title,
        artifact.description ?? null,
        artifact.companionSourceId,
        artifact.lifecycleState,
        artifact.activeRevisionId ?? null,
        artifact.approvedRevisionId ?? null,
        artifact.latestRevisionNumber,
        artifact.archivedAt ?? null,
        artifact.archivedBy ?? null,
        artifact.archiveRationale ?? null,
        artifact.createdAt,
        artifact.createdBy,
        artifact.updatedAt,
        artifact.updatedBy
      ]
    );
  }

  async updateDesignArtifact(artifact: DesignArtifact): Promise<void> {
    await this.activeDb.query(
      `UPDATE design_artifacts
       SET lifecycle_state = $2,
           active_revision_id = $3,
           approved_revision_id = $4,
           latest_revision_number = $5,
           archived_at = $6,
           archived_by = $7,
           archive_rationale = $8,
           updated_at = $9,
           updated_by = $10
       WHERE id = $1 AND product_id = $11;`,
      [
        artifact.id,
        artifact.lifecycleState,
        artifact.activeRevisionId ?? null,
        artifact.approvedRevisionId ?? null,
        artifact.latestRevisionNumber,
        artifact.archivedAt ?? null,
        artifact.archivedBy ?? null,
        artifact.archiveRationale ?? null,
        artifact.updatedAt,
        artifact.updatedBy,
        artifact.productId
      ]
    );
  }

  async getDesignArtifact(
    id: DesignArtifactId | string,
    productId: ProductId | string
  ): Promise<DesignArtifact | undefined> {
    assertSafeIdentifier(id, 'designArtifactId');
    assertSafeIdentifier(productId, 'productId');
    const result = await this.activeDb.query<
      Parameters<PostgresRequirementsRepository['mapDesignArtifactRow']>[0]
    >(`SELECT * FROM design_artifacts WHERE id = $1 AND product_id = $2;`, [
      id.trim(),
      productId.trim()
    ]);
    if (result.rows.length === 0) return undefined;
    return this.mapDesignArtifactRow(result.rows[0]);
  }

  async listDesignArtifacts(
    productId: ProductId | string,
    filter?: ListDesignArtifactsFilter
  ): Promise<readonly DesignArtifact[]> {
    assertSafeIdentifier(productId, 'productId');
    const clauses: string[] = ['product_id = $1'];
    const params: unknown[] = [productId.trim()];
    if (!filter?.includeArchived) {
      clauses.push(`lifecycle_state != 'ARCHIVED'`);
    }
    if (filter?.artifactKind) {
      params.push(filter.artifactKind);
      clauses.push(`artifact_kind = $${params.length}`);
    }
    if (filter?.initiativeId !== undefined) {
      params.push(filter.initiativeId.trim());
      clauses.push(`(scope_kind = 'product' OR initiative_id = $${params.length})`);
    }
    const result = await this.activeDb.query<
      Parameters<PostgresRequirementsRepository['mapDesignArtifactRow']>[0]
    >(
      `SELECT * FROM design_artifacts WHERE ${clauses.join(' AND ')} ORDER BY created_at ASC, id ASC;`,
      params
    );
    return Object.freeze(result.rows.map((r) => this.mapDesignArtifactRow(r)));
  }

  async countDesignArtifactsInProduct(productId: ProductId | string): Promise<number> {
    assertSafeIdentifier(productId, 'productId');
    const result = await this.activeDb.query<{ count: string | number }>(
      `SELECT COUNT(*)::int AS count FROM design_artifacts WHERE product_id = $1;`,
      [productId.trim()]
    );
    return Number(result.rows[0]?.count ?? 0);
  }

  async saveDesignArtifactRevision(revision: DesignArtifactRevision): Promise<void> {
    const payload = {
      sourceAttribution: revision.sourceAttribution,
      ...(revision.pinnedProductDesignSystem
        ? { pinnedProductDesignSystem: revision.pinnedProductDesignSystem }
        : {}),
      ...(revision.overrideDeclaration
        ? { overrideDeclaration: revision.overrideDeclaration }
        : {}),
      assets: revision.assets,
      screens: revision.screens,
      evidenceLocators: revision.evidenceLocators,
      ...(revision.approvalRecord ? { approvalRecord: revision.approvalRecord } : {})
    };
    await this.activeDb.query(
      `INSERT INTO design_artifact_revisions (
         id, design_artifact_id, product_id, initiative_id, scope_kind, artifact_kind,
         revision, supersedes, companion_source_revision_id, manifest_digest,
         source_tool, visual_intent_status, authority_classification,
         total_byte_count, payload_json, created_at, created_by
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16,$17);`,
      [
        revision.id,
        revision.designArtifactId,
        revision.productId,
        revision.scope.kind === 'initiative' ? revision.scope.initiativeId : null,
        revision.scope.kind,
        revision.artifactKind,
        revision.revision,
        revision.supersedes ?? null,
        revision.companionSourceRevisionId,
        revision.manifestDigest,
        revision.sourceAttribution.sourceTool,
        revision.visualIntentStatus,
        revision.authorityClassification,
        revision.totalByteCount,
        JSON.stringify(payload),
        revision.createdAt,
        revision.createdBy
      ]
    );
  }

  async updateDesignArtifactRevision(revision: DesignArtifactRevision): Promise<void> {
    const payload = {
      sourceAttribution: revision.sourceAttribution,
      ...(revision.pinnedProductDesignSystem
        ? { pinnedProductDesignSystem: revision.pinnedProductDesignSystem }
        : {}),
      ...(revision.overrideDeclaration
        ? { overrideDeclaration: revision.overrideDeclaration }
        : {}),
      assets: revision.assets,
      screens: revision.screens,
      evidenceLocators: revision.evidenceLocators,
      ...(revision.approvalRecord ? { approvalRecord: revision.approvalRecord } : {})
    };
    await this.activeDb.query(
      `UPDATE design_artifact_revisions
       SET visual_intent_status = $2,
           authority_classification = $3,
           payload_json = $4::jsonb
       WHERE id = $1 AND product_id = $5;`,
      [
        revision.id,
        revision.visualIntentStatus,
        revision.authorityClassification,
        JSON.stringify(payload),
        revision.productId
      ]
    );
  }

  async getDesignArtifactRevision(
    id: DesignArtifactRevisionId | string,
    scope?: PlanningScope
  ): Promise<DesignArtifactRevision | undefined> {
    assertSafeIdentifier(id, 'designArtifactRevisionId');
    if (scope) {
      const validatedScope = validatePlanningScope(scope);
      const cond = this.buildPlanningScopeCondition(validatedScope, 2);
      const result = await this.activeDb.query<
        Parameters<PostgresRequirementsRepository['mapDesignArtifactRevisionRow']>[0]
      >(`SELECT * FROM design_artifact_revisions WHERE id = $1 AND ${cond.clause};`, [
        id.trim(),
        ...cond.params
      ]);
      if (result.rows.length === 0) return undefined;
      return this.mapDesignArtifactRevisionRow(result.rows[0]);
    }
    const result = await this.activeDb.query<
      Parameters<PostgresRequirementsRepository['mapDesignArtifactRevisionRow']>[0]
    >(`SELECT * FROM design_artifact_revisions WHERE id = $1;`, [id.trim()]);
    if (result.rows.length === 0) return undefined;
    return this.mapDesignArtifactRevisionRow(result.rows[0]);
  }

  async findDesignArtifactRevisionByDigest(
    designArtifactId: DesignArtifactId | string,
    manifestDigest: string
  ): Promise<DesignArtifactRevision | undefined> {
    assertSafeIdentifier(designArtifactId, 'designArtifactId');
    const result = await this.activeDb.query<
      Parameters<PostgresRequirementsRepository['mapDesignArtifactRevisionRow']>[0]
    >(
      `SELECT * FROM design_artifact_revisions WHERE design_artifact_id = $1 AND manifest_digest = $2;`,
      [designArtifactId.trim(), manifestDigest]
    );
    if (result.rows.length === 0) return undefined;
    return this.mapDesignArtifactRevisionRow(result.rows[0]);
  }

  async listDesignArtifactRevisions(
    designArtifactId: DesignArtifactId | string,
    scope?: PlanningScope
  ): Promise<readonly DesignArtifactRevision[]> {
    assertSafeIdentifier(designArtifactId, 'designArtifactId');
    if (scope) {
      const validatedScope = validatePlanningScope(scope);
      const cond = this.buildPlanningScopeCondition(validatedScope, 2);
      const result = await this.activeDb.query<
        Parameters<PostgresRequirementsRepository['mapDesignArtifactRevisionRow']>[0]
      >(
        `SELECT * FROM design_artifact_revisions WHERE design_artifact_id = $1 AND ${cond.clause} ORDER BY revision ASC;`,
        [designArtifactId.trim(), ...cond.params]
      );
      return Object.freeze(result.rows.map((r) => this.mapDesignArtifactRevisionRow(r)));
    }
    const result = await this.activeDb.query<
      Parameters<PostgresRequirementsRepository['mapDesignArtifactRevisionRow']>[0]
    >(
      `SELECT * FROM design_artifact_revisions WHERE design_artifact_id = $1 ORDER BY revision ASC;`,
      [designArtifactId.trim()]
    );
    return Object.freeze(result.rows.map((r) => this.mapDesignArtifactRevisionRow(r)));
  }

  private parseJsonValue<T>(value: unknown): T {
    if (typeof value === 'string') {
      return JSON.parse(value) as T;
    }
    return value as T;
  }

  private toIsoTimestamp(value: string | Date): Instant {
    return createInstant(value instanceof Date ? value.toISOString() : value);
  }

  private mapClarificationProposalRow(row: {
    id: string;
    version: number;
    product_id: string;
    initiative_id: string | null;
    session_id: string | null;
    context_manifest_id: string | null;
    context_manifest_hash: string | null;
    input_digest: string;
    group_key: string;
    status: string;
    authority_class: string;
    requires_founder_decision: boolean;
    finding_ids: unknown;
    affected_feature_ids?: unknown;
    affected_architecture_policy_ids?: unknown;
    architecture_policy_context?: unknown;
    architecture_policy_evidence?: unknown;
    finding_stable_keys: unknown;
    affected_requirement_revision_ids: unknown;
    affected_scope_summary: string;
    question: string;
    why_material: string;
    alternatives: unknown;
    recommended_alternative_id: string;
    recommendation_rationale: string;
    recommendation_tradeoffs: unknown;
    recommendation_status: string;
    evidence: unknown;
    established_facts: unknown;
    explicit_assumptions: unknown;
    is_design_related: boolean;
    design_resolution_impact: string | null;
    design_references: unknown;
    generation_provenance: unknown;
    priority_rank: number | null;
    supersedes_proposal_id: string | null;
    superseded_by_proposal_id: string | null;
    stale_reason: string | null;
    selected_alternative_id: string | null;
    modified_decision_content: string | null;
    decision_rationale: string | null;
    answered_by: string | null;
    answered_at: string | Date | null;
    latest_decision_id: string | null;
    founder_evidence_source_revision_id: string | null;
    created_by: string;
    created_at: string | Date;
    updated_at: string | Date;
  }): ClarificationProposal {
    const affectedFeatureIds =
      row.affected_feature_ids !== undefined && row.affected_feature_ids !== null
        ? this.parseJsonValue<FeatureId[]>(row.affected_feature_ids).map((f) => createFeatureId(f))
        : [];
    const affectedArchitecturePolicyIds =
      row.affected_architecture_policy_ids !== undefined &&
      row.affected_architecture_policy_ids !== null
        ? this.parseJsonValue<ArchitecturePolicyId[]>(row.affected_architecture_policy_ids).map(
            (p) => createArchitecturePolicyId(p)
          )
        : [];
    const architecturePolicyContext =
      row.architecture_policy_context !== undefined && row.architecture_policy_context !== null
        ? this.parseJsonValue<ArchitecturePolicyProposalContext>(row.architecture_policy_context)
        : undefined;
    const architecturePolicyEvidence =
      row.architecture_policy_evidence !== undefined && row.architecture_policy_evidence !== null
        ? this.parseJsonValue<ArchitecturePolicyEvidenceRef[]>(row.architecture_policy_evidence)
        : [];
    return createClarificationProposal({
      id: createClarificationProposalId(row.id),
      version: Number(row.version),
      scope: row.initiative_id
        ? createInitiativeScope(row.product_id, row.initiative_id)
        : createProductScope(row.product_id),
      ...(row.session_id ? { sessionId: createDiscoverySessionId(row.session_id) } : {}),
      ...(row.context_manifest_id && row.context_manifest_hash
        ? {
            contextManifestId: createContextManifestId(row.context_manifest_id),
            contextManifestHash: row.context_manifest_hash
          }
        : {}),
      inputDigest: row.input_digest,
      groupKey: row.group_key,
      status: row.status as ClarificationProposalStatus,
      authorityClass: row.authority_class as ProposalAuthorityClass,
      requiresFounderDecision: Boolean(row.requires_founder_decision),
      findingIds: this.parseJsonValue<FindingId[]>(row.finding_ids),
      ...(affectedFeatureIds.length > 0 ? { affectedFeatureIds } : {}),
      ...(affectedArchitecturePolicyIds.length > 0 ? { affectedArchitecturePolicyIds } : {}),
      ...(architecturePolicyContext !== undefined ? { architecturePolicyContext } : {}),
      ...(architecturePolicyEvidence.length > 0 ? { architecturePolicyEvidence } : {}),
      ...(row.finding_stable_keys !== null
        ? { findingStableKeys: this.parseJsonValue<string[]>(row.finding_stable_keys) }
        : {}),
      affectedRequirementRevisionIds: this.parseJsonValue<RequirementRevisionId[]>(
        row.affected_requirement_revision_ids
      ),
      affectedScopeSummary: row.affected_scope_summary,
      question: row.question,
      whyMaterial: row.why_material,
      alternatives: this.parseJsonValue<ProposalAlternative[]>(row.alternatives),
      recommendedAlternativeId: row.recommended_alternative_id,
      recommendationRationale: row.recommendation_rationale,
      recommendationTradeoffs: this.parseJsonValue<string[]>(row.recommendation_tradeoffs),
      recommendationStatus: row.recommendation_status as 'proposed',
      evidence: this.parseJsonValue<EvidenceReference[]>(row.evidence),
      establishedFacts: this.parseJsonValue<EstablishedFact[]>(row.established_facts),
      explicitAssumptions: this.parseJsonValue<string[]>(row.explicit_assumptions),
      isDesignRelated: Boolean(row.is_design_related),
      ...(row.design_resolution_impact
        ? { designResolutionImpact: row.design_resolution_impact as DesignResolutionImpact }
        : {}),
      designReferences: this.parseJsonValue<DesignProposalReference[]>(row.design_references),
      ...(row.generation_provenance !== null
        ? {
            generationProvenance: this.parseJsonValue<ProposalGenerationProvenance>(
              row.generation_provenance
            )
          }
        : {}),
      ...(row.priority_rank !== null ? { priorityRank: Number(row.priority_rank) } : {}),
      ...(row.supersedes_proposal_id
        ? { supersedesProposalId: createClarificationProposalId(row.supersedes_proposal_id) }
        : {}),
      ...(row.superseded_by_proposal_id
        ? { supersededByProposalId: createClarificationProposalId(row.superseded_by_proposal_id) }
        : {}),
      ...(row.stale_reason !== null ? { staleReason: row.stale_reason } : {}),
      ...(row.selected_alternative_id !== null
        ? { selectedAlternativeId: row.selected_alternative_id }
        : {}),
      ...(row.modified_decision_content !== null
        ? { modifiedDecisionContent: row.modified_decision_content }
        : {}),
      ...(row.decision_rationale !== null ? { decisionRationale: row.decision_rationale } : {}),
      ...(row.answered_by !== null ? { answeredBy: createActorId(row.answered_by) } : {}),
      ...(row.answered_at !== null ? { answeredAt: this.toIsoTimestamp(row.answered_at) } : {}),
      ...(row.latest_decision_id !== null
        ? { latestDecisionId: createFounderDecisionId(row.latest_decision_id) }
        : {}),
      ...(row.founder_evidence_source_revision_id !== null
        ? {
            founderEvidenceSourceRevisionId: createSourceRevisionId(
              row.founder_evidence_source_revision_id
            )
          }
        : {}),
      createdBy: createActorId(row.created_by),
      createdAt: this.toIsoTimestamp(row.created_at),
      updatedAt: this.toIsoTimestamp(row.updated_at)
    });
  }

  private mapRemediationPathRow(row: {
    id: string;
    product_id: string;
    initiative_id: string;
    session_id: string | null;
    context_manifest_id: string | null;
    context_manifest_hash: string | null;
    input_digest: string;
    finding_id: string;
    finding_stable_key: string | null;
    remediation_kind: string;
    status: string;
    action_required: string;
    rationale: string;
    missing_evidence: unknown;
    evidence: unknown;
    design_references: unknown;
    superseded_by_remediation_path_id: string | null;
    resolved_at: string | Date | null;
    resolution_reason: string | null;
    created_by: string;
    created_at: string | Date;
    updated_at: string | Date;
  }): NonDecisionRemediationPath {
    return createNonDecisionRemediationPath({
      id: createRemediationPathId(row.id),
      scope: createInitiativeScope(row.product_id, row.initiative_id),
      ...(row.session_id ? { sessionId: createDiscoverySessionId(row.session_id) } : {}),
      ...(row.context_manifest_id && row.context_manifest_hash
        ? {
            contextManifestId: createContextManifestId(row.context_manifest_id),
            contextManifestHash: row.context_manifest_hash
          }
        : {}),
      inputDigest: row.input_digest,
      findingId: createFindingId(row.finding_id),
      ...(row.finding_stable_key !== null ? { findingStableKey: row.finding_stable_key } : {}),
      remediationKind: row.remediation_kind as RemediationPathKind,
      status: row.status as RemediationPathStatus,
      actionRequired: row.action_required,
      rationale: row.rationale,
      missingEvidence: this.parseJsonValue<string[]>(row.missing_evidence),
      evidence: this.parseJsonValue<EvidenceReference[]>(row.evidence),
      designReferences: this.parseJsonValue<DesignProposalReference[]>(row.design_references),
      ...(row.superseded_by_remediation_path_id !== null
        ? {
            supersededByRemediationPathId: createRemediationPathId(
              row.superseded_by_remediation_path_id
            )
          }
        : {}),
      ...(row.resolved_at !== null ? { resolvedAt: this.toIsoTimestamp(row.resolved_at) } : {}),
      ...(row.resolution_reason !== null ? { resolutionReason: row.resolution_reason } : {}),
      createdBy: createActorId(row.created_by),
      createdAt: this.toIsoTimestamp(row.created_at),
      updatedAt: this.toIsoTimestamp(row.updated_at)
    });
  }

  async saveClarificationProposal(proposal: ClarificationProposal): Promise<void> {
    assertSafeIdentifier(proposal.id, 'clarificationProposalId');
    await this.activeDb.query(
      `INSERT INTO clarification_proposals (
        id, version, product_id, initiative_id, session_id,
        context_manifest_id, context_manifest_hash, input_digest, group_key,
        status, authority_class, requires_founder_decision,
        finding_ids, affected_feature_ids, affected_architecture_policy_ids,
        architecture_policy_context, architecture_policy_evidence,
        finding_stable_keys, affected_requirement_revision_ids,
        affected_scope_summary, question, why_material, alternatives,
        recommended_alternative_id, recommendation_rationale, recommendation_tradeoffs,
        recommendation_status, evidence, established_facts, explicit_assumptions,
        is_design_related, design_resolution_impact, design_references,
        generation_provenance, priority_rank, supersedes_proposal_id,
        superseded_by_proposal_id, stale_reason, selected_alternative_id,
        modified_decision_content, decision_rationale, answered_by, answered_at,
        latest_decision_id, founder_evidence_source_revision_id,
        created_by, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9,
        $10, $11, $12,
        $13::jsonb, $14::jsonb, $15::jsonb, $16::jsonb, $17::jsonb, $18::jsonb, $19::jsonb,
        $20, $21, $22, $23::jsonb,
        $24, $25, $26::jsonb,
        $27, $28::jsonb, $29::jsonb, $30::jsonb,
        $31, $32, $33::jsonb,
        $34::jsonb, $35, $36,
        $37, $38, $39,
        $40, $41, $42, $43,
        $44, $45,
        $46, $47, $48
      );`,
      [
        proposal.id,
        proposal.version,
        proposal.scope.productId,
        proposal.scope.kind === 'initiative' ? proposal.scope.initiativeId : null,
        proposal.sessionId ?? null,
        proposal.contextManifestId ?? null,
        proposal.contextManifestHash ?? null,
        proposal.inputDigest,
        proposal.groupKey,
        proposal.status,
        proposal.authorityClass,
        proposal.requiresFounderDecision,
        JSON.stringify(proposal.findingIds),
        JSON.stringify(proposal.affectedFeatureIds ?? []),
        JSON.stringify(proposal.affectedArchitecturePolicyIds ?? []),
        proposal.architecturePolicyContext
          ? JSON.stringify(proposal.architecturePolicyContext)
          : null,
        JSON.stringify(proposal.architecturePolicyEvidence ?? []),
        proposal.findingStableKeys ? JSON.stringify(proposal.findingStableKeys) : null,
        JSON.stringify(proposal.affectedRequirementRevisionIds),
        proposal.affectedScopeSummary,
        proposal.question,
        proposal.whyMaterial,
        JSON.stringify(proposal.alternatives),
        proposal.recommendedAlternativeId,
        proposal.recommendationRationale,
        JSON.stringify(proposal.recommendationTradeoffs),
        proposal.recommendationStatus,
        JSON.stringify(proposal.evidence),
        JSON.stringify(proposal.establishedFacts),
        JSON.stringify(proposal.explicitAssumptions),
        proposal.isDesignRelated,
        proposal.designResolutionImpact ?? null,
        JSON.stringify(proposal.designReferences),
        proposal.generationProvenance ? JSON.stringify(proposal.generationProvenance) : null,
        proposal.priorityRank ?? null,
        proposal.supersedesProposalId ?? null,
        proposal.supersededByProposalId ?? null,
        proposal.staleReason ?? null,
        proposal.selectedAlternativeId ?? null,
        proposal.modifiedDecisionContent ?? null,
        proposal.decisionRationale ?? null,
        proposal.answeredBy ?? null,
        proposal.answeredAt ?? null,
        proposal.latestDecisionId ?? null,
        proposal.founderEvidenceSourceRevisionId ?? null,
        proposal.createdBy,
        proposal.createdAt,
        proposal.updatedAt
      ]
    );
  }

  async updateClarificationProposal(
    proposal: ClarificationProposal,
    expectedVersion?: number
  ): Promise<void> {
    assertSafeIdentifier(proposal.id, 'clarificationProposalId');
    const params: unknown[] = [
      proposal.version,
      proposal.status,
      JSON.stringify(proposal.findingIds),
      proposal.findingStableKeys ? JSON.stringify(proposal.findingStableKeys) : null,
      proposal.supersedesProposalId ?? null,
      proposal.supersededByProposalId ?? null,
      proposal.staleReason ?? null,
      proposal.selectedAlternativeId ?? null,
      proposal.modifiedDecisionContent ?? null,
      proposal.decisionRationale ?? null,
      proposal.answeredBy ?? null,
      proposal.answeredAt ?? null,
      proposal.latestDecisionId ?? null,
      proposal.founderEvidenceSourceRevisionId ?? null,
      proposal.updatedAt,
      proposal.id,
      proposal.scope.productId
    ];
    let scopeWhere = ' AND initiative_id IS NULL';
    if (proposal.scope.kind === 'initiative') {
      params.push(proposal.scope.initiativeId);
      scopeWhere = ` AND initiative_id = $${params.length}`;
    }
    let whereExtra = '';
    if (expectedVersion !== undefined) {
      params.push(expectedVersion);
      whereExtra = ` AND version = $${params.length}`;
    }

    const result = await this.activeDb.query(
      `UPDATE clarification_proposals
       SET version = $1,
           status = $2,
           finding_ids = $3::jsonb,
           finding_stable_keys = $4::jsonb,
           supersedes_proposal_id = $5,
           superseded_by_proposal_id = $6,
           stale_reason = $7,
           selected_alternative_id = $8,
           modified_decision_content = $9,
           decision_rationale = $10,
           answered_by = $11,
           answered_at = $12,
           latest_decision_id = $13,
           founder_evidence_source_revision_id = $14,
           updated_at = $15
       WHERE id = $16 AND product_id = $17${scopeWhere}${whereExtra};`,
      params
    );
    if ((result.rowCount ?? 0) === 0) {
      const existing = await this.getClarificationProposal(proposal.id, proposal.scope);
      if (existing && expectedVersion !== undefined && existing.version !== expectedVersion) {
        throw new OptimisticConcurrencyConflictError(
          `ClarificationProposal '${proposal.id}' version conflict: expected ${expectedVersion}, actual ${existing.version}`
        );
      }
      throw new Error(`ClarificationProposal '${proposal.id}' not found in scope`);
    }
  }

  async getClarificationProposal(
    id: ClarificationProposalId,
    scope: InitiativeScope | PlanningScope
  ): Promise<ClarificationProposal | undefined> {
    assertSafeIdentifier(id, 'clarificationProposalId');
    const validatedScope = validatePlanningScope(scope);
    const result =
      validatedScope.kind === 'product'
        ? await this.activeDb.query<
            Parameters<PostgresRequirementsRepository['mapClarificationProposalRow']>[0]
          >(`SELECT * FROM clarification_proposals WHERE id = $1 AND product_id = $2;`, [
            id.trim(),
            validatedScope.productId
          ])
        : await this.activeDb.query<
            Parameters<PostgresRequirementsRepository['mapClarificationProposalRow']>[0]
          >(
            `SELECT * FROM clarification_proposals WHERE id = $1 AND product_id = $2 AND initiative_id = $3;`,
            [id.trim(), validatedScope.productId, validatedScope.initiativeId]
          );
    if (result.rows.length === 0) {
      return undefined;
    }
    return this.mapClarificationProposalRow(result.rows[0]);
  }

  async listClarificationProposals(
    scope: InitiativeScope | PlanningScope,
    options?: { readonly sessionId?: DiscoverySessionId; readonly includeHistory?: boolean }
  ): Promise<readonly ClarificationProposal[]> {
    const validatedScope = validatePlanningScope(scope);
    const params: unknown[] = [validatedScope.productId];
    const clauses: string[] = ['product_id = $1'];
    if (validatedScope.kind === 'initiative') {
      params.push(validatedScope.initiativeId);
      clauses.push(`initiative_id = $${params.length}`);
    } else {
      clauses.push('initiative_id IS NULL');
    }

    if (options?.sessionId !== undefined) {
      assertSafeIdentifier(options.sessionId, 'sessionId');
      params.push(options.sessionId.trim());
      clauses.push(`session_id = $${params.length}`);
    }
    if (options?.includeHistory !== true) {
      clauses.push(`status NOT IN ('SUPERSEDED', 'STALE')`);
    }

    const result = await this.activeDb.query<
      Parameters<PostgresRequirementsRepository['mapClarificationProposalRow']>[0]
    >(
      `SELECT * FROM clarification_proposals
       WHERE ${clauses.join(' AND ')}
       ORDER BY COALESCE(priority_rank, 2147483647) ASC, group_key ASC, id ASC;`,
      params
    );
    return Object.freeze(result.rows.map((r) => this.mapClarificationProposalRow(r)));
  }

  async saveClarificationRemediationPath(path: NonDecisionRemediationPath): Promise<void> {
    assertSafeIdentifier(path.id, 'remediationPathId');
    await this.activeDb.query(
      `INSERT INTO clarification_remediation_paths (
        id, product_id, initiative_id, session_id,
        context_manifest_id, context_manifest_hash, input_digest,
        finding_id, finding_stable_key, remediation_kind, status,
        action_required, rationale, missing_evidence, evidence, design_references,
        superseded_by_remediation_path_id, resolved_at, resolution_reason,
        created_by, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4,
        $5, $6, $7,
        $8, $9, $10, $11,
        $12, $13, $14::jsonb, $15::jsonb, $16::jsonb,
        $17, $18, $19,
        $20, $21, $22
      );`,
      [
        path.id,
        path.scope.productId,
        path.scope.initiativeId,
        path.sessionId ?? null,
        path.contextManifestId ?? null,
        path.contextManifestHash ?? null,
        path.inputDigest,
        path.findingId,
        path.findingStableKey ?? null,
        path.remediationKind,
        path.status,
        path.actionRequired,
        path.rationale,
        JSON.stringify(path.missingEvidence),
        JSON.stringify(path.evidence),
        JSON.stringify(path.designReferences),
        path.supersededByRemediationPathId ?? null,
        path.resolvedAt ?? null,
        path.resolutionReason ?? null,
        path.createdBy,
        path.createdAt,
        path.updatedAt
      ]
    );
  }

  async updateClarificationRemediationPath(path: NonDecisionRemediationPath): Promise<void> {
    assertSafeIdentifier(path.id, 'remediationPathId');
    const result = await this.activeDb.query(
      `UPDATE clarification_remediation_paths
       SET finding_id = $1,
           status = $2,
           superseded_by_remediation_path_id = $3,
           resolved_at = $4,
           resolution_reason = $5,
           updated_at = $6
       WHERE id = $7 AND product_id = $8 AND initiative_id = $9;`,
      [
        path.findingId,
        path.status,
        path.supersededByRemediationPathId ?? null,
        path.resolvedAt ?? null,
        path.resolutionReason ?? null,
        path.updatedAt,
        path.id,
        path.scope.productId,
        path.scope.initiativeId
      ]
    );
    if ((result.rowCount ?? 0) === 0) {
      throw new Error(`NonDecisionRemediationPath '${path.id}' not found in scope`);
    }
  }

  async listClarificationRemediationPaths(
    scope: InitiativeScope,
    options?: { readonly sessionId?: DiscoverySessionId; readonly includeResolved?: boolean }
  ): Promise<readonly NonDecisionRemediationPath[]> {
    const validatedScope = validatePlanningScope(scope) as InitiativeScope;
    const params: unknown[] = [validatedScope.productId, validatedScope.initiativeId];
    const clauses: string[] = ['product_id = $1', 'initiative_id = $2'];

    if (options?.sessionId !== undefined) {
      assertSafeIdentifier(options.sessionId, 'sessionId');
      params.push(options.sessionId.trim());
      clauses.push(`session_id = $${params.length}`);
    }
    if (options?.includeResolved !== true) {
      clauses.push(`status = 'OPEN'`);
    }

    const result = await this.activeDb.query<
      Parameters<PostgresRequirementsRepository['mapRemediationPathRow']>[0]
    >(
      `SELECT * FROM clarification_remediation_paths
       WHERE ${clauses.join(' AND ')}
       ORDER BY created_at ASC, id ASC;`,
      params
    );
    return Object.freeze(result.rows.map((r) => this.mapRemediationPathRow(r)));
  }

  private mapFounderDecisionRow(row: {
    id: string;
    decision_revision: number;
    supersedes_decision_id: string | null;
    proposal_id: string;
    proposal_version_before: number;
    proposal_version_after: number;
    proposal_input_digest: string;
    product_id: string;
    initiative_id: string | null;
    session_id: string | null;
    context_manifest_id: string | null;
    context_manifest_hash: string | null;
    action: string;
    authority_class: string;
    selected_alternative_id: string | null;
    decision_content: string;
    rationale: string;
    actor_id: string;
    actor_name: string;
    actor_type: string;
    decided_at: string | Date;
    finding_ids: unknown;
    affected_feature_ids?: unknown;
    affected_requirement_revision_ids: unknown;
    evidence: unknown;
    design_references: unknown;
    recorded_assumptions: unknown;
    is_accepted_assumption: boolean;
    bulk_batch_id: string | null;
    founder_evidence_source_id: string | null;
    founder_evidence_source_revision_id: string | null;
    founder_evidence_ref: unknown;
  }): FounderDecisionRecord {
    const affectedFeatureIds =
      row.affected_feature_ids !== undefined && row.affected_feature_ids !== null
        ? this.parseJsonValue<FeatureId[]>(row.affected_feature_ids).map((f) => createFeatureId(f))
        : [];
    return createFounderDecisionRecord({
      id: createFounderDecisionId(row.id),
      decisionRevision: Number(row.decision_revision),
      ...(row.supersedes_decision_id
        ? { supersedesDecisionId: createFounderDecisionId(row.supersedes_decision_id) }
        : {}),
      proposalId: createClarificationProposalId(row.proposal_id),
      proposalVersionBefore: Number(row.proposal_version_before),
      proposalVersionAfter: Number(row.proposal_version_after),
      proposalInputDigest: row.proposal_input_digest,
      scope: row.initiative_id
        ? createInitiativeScope(row.product_id, row.initiative_id)
        : createProductScope(row.product_id),
      ...(row.session_id ? { sessionId: createDiscoverySessionId(row.session_id) } : {}),
      ...(row.context_manifest_id && row.context_manifest_hash
        ? {
            contextManifestId: createContextManifestId(row.context_manifest_id),
            contextManifestHash: row.context_manifest_hash
          }
        : {}),
      action: row.action as FounderDecisionAction,
      authorityClass: row.authority_class as ProposalAuthorityClass,
      ...(row.selected_alternative_id !== null
        ? { selectedAlternativeId: row.selected_alternative_id }
        : {}),
      decisionContent: row.decision_content,
      rationale: row.rationale,
      actorId: createActorId(row.actor_id),
      actorName: row.actor_name,
      actorType: row.actor_type as 'human',
      decidedAt: this.toIsoTimestamp(row.decided_at),
      findingIds: this.parseJsonValue<FindingId[]>(row.finding_ids),
      ...(affectedFeatureIds.length > 0 ? { affectedFeatureIds } : {}),
      affectedRequirementRevisionIds: this.parseJsonValue<RequirementRevisionId[]>(
        row.affected_requirement_revision_ids
      ),
      evidence: this.parseJsonValue<EvidenceReference[]>(row.evidence),
      designReferences: this.parseJsonValue<DesignProposalReference[]>(row.design_references),
      recordedAssumptions: this.parseJsonValue<string[]>(row.recorded_assumptions),
      isAcceptedAssumption: Boolean(row.is_accepted_assumption),
      ...(row.bulk_batch_id ? { bulkBatchId: createDecisionBulkBatchId(row.bulk_batch_id) } : {}),
      ...(row.founder_evidence_source_id
        ? { founderEvidenceSourceId: createSourceId(row.founder_evidence_source_id) }
        : {}),
      ...(row.founder_evidence_source_revision_id
        ? {
            founderEvidenceSourceRevisionId: createSourceRevisionId(
              row.founder_evidence_source_revision_id
            )
          }
        : {}),
      ...(row.founder_evidence_ref !== null
        ? { founderEvidenceRef: this.parseJsonValue<EvidenceReference>(row.founder_evidence_ref) }
        : {})
    });
  }

  private async applyProposalAndDecisionInTx(
    tx: ISqlDatabaseClient,
    item: RecordFounderDecisionPersistenceParams
  ): Promise<void> {
    const { proposal, expectedProposalVersion, decision } = item;
    assertSafeIdentifier(proposal.id, 'clarificationProposalId');
    assertSafeIdentifier(decision.id, 'founderDecisionId');

    const updateParams: unknown[] = [
      proposal.version,
      proposal.status,
      proposal.selectedAlternativeId ?? null,
      proposal.modifiedDecisionContent ?? null,
      proposal.decisionRationale ?? null,
      proposal.answeredBy ?? null,
      proposal.answeredAt ?? null,
      proposal.latestDecisionId ?? null,
      proposal.founderEvidenceSourceRevisionId ?? null,
      proposal.updatedAt,
      proposal.id,
      proposal.scope.productId,
      expectedProposalVersion
    ];
    let scopeClause = 'AND initiative_id IS NULL';
    if (proposal.scope.kind === 'initiative') {
      updateParams.push(proposal.scope.initiativeId);
      scopeClause = `AND initiative_id = $${updateParams.length}`;
    }

    const updateRes = await tx.query(
      `UPDATE clarification_proposals
       SET version = $1,
           status = $2,
           selected_alternative_id = $3,
           modified_decision_content = $4,
           decision_rationale = $5,
           answered_by = $6,
           answered_at = $7,
           latest_decision_id = $8,
           founder_evidence_source_revision_id = $9,
           updated_at = $10
       WHERE id = $11 AND product_id = $12 AND version = $13 ${scopeClause};`,
      updateParams
    );

    if ((updateRes.rowCount ?? 0) === 0) {
      const existingRes =
        proposal.scope.kind === 'initiative'
          ? await tx.query<{ version: number }>(
              `SELECT version FROM clarification_proposals WHERE id = $1 AND product_id = $2 AND initiative_id = $3;`,
              [proposal.id, proposal.scope.productId, proposal.scope.initiativeId]
            )
          : await tx.query<{ version: number }>(
              `SELECT version FROM clarification_proposals WHERE id = $1 AND product_id = $2 AND initiative_id IS NULL;`,
              [proposal.id, proposal.scope.productId]
            );
      if (existingRes.rows.length > 0) {
        throw new OptimisticConcurrencyConflictError(
          `ClarificationProposal '${proposal.id}' version conflict: expected ${expectedProposalVersion}, actual ${existingRes.rows[0].version}`
        );
      }
      throw new Error(`ClarificationProposal '${proposal.id}' not found in scope`);
    }

    await tx.query(
      `INSERT INTO founder_decision_records (
        id, decision_revision, supersedes_decision_id, proposal_id,
        proposal_version_before, proposal_version_after, proposal_input_digest,
        product_id, initiative_id, session_id,
        context_manifest_id, context_manifest_hash,
        action, authority_class, selected_alternative_id,
        decision_content, rationale,
        actor_id, actor_name, actor_type, decided_at,
        finding_ids, affected_feature_ids, affected_requirement_revision_ids,
        evidence, design_references, recorded_assumptions, is_accepted_assumption,
        bulk_batch_id, founder_evidence_source_id, founder_evidence_source_revision_id, founder_evidence_ref
      ) VALUES (
        $1, $2, $3, $4,
        $5, $6, $7,
        $8, $9, $10,
        $11, $12,
        $13, $14, $15,
        $16, $17,
        $18, $19, $20, $21,
        $22::jsonb, $23::jsonb, $24::jsonb,
        $25::jsonb, $26::jsonb, $27::jsonb, $28,
        $29, $30, $31, $32::jsonb
      );`,
      [
        decision.id,
        decision.decisionRevision,
        decision.supersedesDecisionId ?? null,
        decision.proposalId,
        decision.proposalVersionBefore,
        decision.proposalVersionAfter,
        decision.proposalInputDigest,
        decision.scope.productId,
        decision.scope.kind === 'initiative' ? decision.scope.initiativeId : null,
        decision.sessionId ?? null,
        decision.contextManifestId ?? null,
        decision.contextManifestHash ?? null,
        decision.action,
        decision.authorityClass,
        decision.selectedAlternativeId ?? null,
        decision.decisionContent,
        decision.rationale,
        decision.actorId,
        decision.actorName,
        decision.actorType,
        decision.decidedAt,
        JSON.stringify(decision.findingIds),
        JSON.stringify(decision.affectedFeatureIds ?? []),
        JSON.stringify(decision.affectedRequirementRevisionIds),
        JSON.stringify(decision.evidence),
        JSON.stringify(decision.designReferences),
        JSON.stringify(decision.recordedAssumptions),
        decision.isAcceptedAssumption,
        decision.bulkBatchId ?? null,
        decision.founderEvidenceSourceId ?? null,
        decision.founderEvidenceSourceRevisionId ?? null,
        decision.founderEvidenceRef ? JSON.stringify(decision.founderEvidenceRef) : null
      ]
    );
  }

  private async applyFindingTransitionsInTx(
    tx: ISqlDatabaseClient,
    transitions: readonly FindingResolutionPersistenceItem[]
  ): Promise<void> {
    for (const transition of transitions) {
      const { finding, expectedPreviousDisposition, reconciliationRecord } = transition;
      assertSafeIdentifier(finding.id, 'findingId');
      assertSafeIdentifier(reconciliationRecord.id, 'reconciliationRecordId');
      const effectiveScope = resolveEffectiveInitiativeScope(
        finding.scope ?? reconciliationRecord.scope
      );
      const current = await this.getCandidateFinding(finding.id, effectiveScope, tx);
      if (!current) {
        throw new Error(`Referenced finding '${finding.id}' does not exist`);
      }
      if (current.disposition !== expectedPreviousDisposition) {
        throw new FindingDispositionConflictError(
          finding.id,
          expectedPreviousDisposition,
          current.disposition,
          `Concurrency conflict for finding '${finding.id}': current disposition '${current.disposition}' does not match expected '${expectedPreviousDisposition}'`
        );
      }
      await this.validateFindingRecord(reconciliationRecord, current, tx);

      const updateResult = await tx.query(
        `UPDATE candidate_findings
         SET disposition = $1, rationale = $2, superseded_by_finding_id = $3, version = version + 1, updated_at = NOW()
         WHERE id = $4 AND disposition = $5 AND product_id = $6 AND initiative_id = $7;`,
        [
          finding.disposition,
          finding.rationale ?? null,
          finding.supersededByFindingId ?? null,
          finding.id,
          expectedPreviousDisposition,
          effectiveScope.productId,
          effectiveScope.initiativeId
        ]
      );
      if ((updateResult.rowCount ?? 0) === 0) {
        throw new FindingDispositionConflictError(
          finding.id,
          expectedPreviousDisposition,
          current.disposition,
          `Concurrency conflict for finding '${finding.id}': conditional update failed`
        );
      }

      await tx.query(
        `INSERT INTO reconciliation_records (
           id, entity_type, entity_id, previous_disposition, new_disposition,
           rationale, actor_id, recorded_at, product_id, initiative_id
         ) VALUES ($1, 'finding', $2, $3, $4, $5, $6, $7, $8, $9);`,
        [
          reconciliationRecord.id,
          reconciliationRecord.entityId,
          reconciliationRecord.previousDisposition,
          reconciliationRecord.newDisposition,
          reconciliationRecord.rationale,
          reconciliationRecord.actorId ?? null,
          reconciliationRecord.recordedAt,
          effectiveScope.productId,
          effectiveScope.initiativeId
        ]
      );
    }
  }

  async recordFounderDecision(params: RecordFounderDecisionPersistenceParams): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.applyProposalAndDecisionInTx(tx, params);
      await this.applyFindingTransitionsInTx(tx, params.findingTransitions);
    });
  }

  async recordBulkFounderDecisions(params: {
    readonly items: readonly RecordFounderDecisionPersistenceParams[];
    readonly deduplicatedFindingTransitions: readonly FindingResolutionPersistenceItem[];
  }): Promise<void> {
    await this.db.transaction(async (tx) => {
      for (const item of params.items) {
        await this.applyProposalAndDecisionInTx(tx, item);
      }
      await this.applyFindingTransitionsInTx(tx, params.deduplicatedFindingTransitions);
    });
  }

  async listFounderDecisionRecords(
    scope: InitiativeScope | PlanningScope,
    options?: {
      readonly sessionId?: DiscoverySessionId;
      readonly proposalId?: ClarificationProposalId;
      readonly bulkBatchId?: DecisionBulkBatchId;
    }
  ): Promise<readonly FounderDecisionRecord[]> {
    const validatedScope = validatePlanningScope(scope);
    const params: unknown[] = [validatedScope.productId];
    const clauses: string[] = ['product_id = $1'];
    if (validatedScope.kind === 'initiative') {
      params.push(validatedScope.initiativeId);
      clauses.push(`initiative_id = $${params.length}`);
    } else {
      clauses.push('initiative_id IS NULL');
    }

    if (options?.sessionId !== undefined) {
      assertSafeIdentifier(options.sessionId, 'sessionId');
      params.push(options.sessionId.trim());
      clauses.push(`session_id = $${params.length}`);
    }
    if (options?.proposalId !== undefined) {
      assertSafeIdentifier(options.proposalId, 'proposalId');
      params.push(options.proposalId.trim());
      clauses.push(`proposal_id = $${params.length}`);
    }
    if (options?.bulkBatchId !== undefined) {
      assertSafeIdentifier(options.bulkBatchId, 'bulkBatchId');
      params.push(options.bulkBatchId.trim());
      clauses.push(`bulk_batch_id = $${params.length}`);
    }

    const result = await this.activeDb.query<
      Parameters<PostgresRequirementsRepository['mapFounderDecisionRow']>[0]
    >(
      `SELECT * FROM founder_decision_records
       WHERE ${clauses.join(' AND ')}
       ORDER BY decided_at DESC, decision_revision DESC, id ASC;`,
      params
    );
    return Object.freeze(result.rows.map((r) => this.mapFounderDecisionRow(r)));
  }

  async getFounderDecisionRecord(
    id: FounderDecisionId,
    scope: InitiativeScope | PlanningScope
  ): Promise<FounderDecisionRecord | undefined> {
    assertSafeIdentifier(id, 'founderDecisionId');
    const validatedScope = validatePlanningScope(scope);
    const result =
      validatedScope.kind === 'product'
        ? await this.activeDb.query<
            Parameters<PostgresRequirementsRepository['mapFounderDecisionRow']>[0]
          >(`SELECT * FROM founder_decision_records WHERE id = $1 AND product_id = $2;`, [
            id.trim(),
            validatedScope.productId
          ])
        : await this.activeDb.query<
            Parameters<PostgresRequirementsRepository['mapFounderDecisionRow']>[0]
          >(
            `SELECT * FROM founder_decision_records WHERE id = $1 AND product_id = $2 AND initiative_id = $3;`,
            [id.trim(), validatedScope.productId, validatedScope.initiativeId]
          );
    if (result.rows.length === 0) {
      return undefined;
    }
    return this.mapFounderDecisionRow(result.rows[0]);
  }

  private mapDiscoveryReconciliationRunRow(row: {
    id: string;
    product_id: string;
    initiative_id: string;
    session_id: string;
    idempotency_key: string | null;
    input_digest: string;
    context_manifest_id: string | null;
    context_manifest_hash: string | null;
    decision_ids: unknown;
    changed_requirements: unknown;
    stale_artifacts: unknown;
    status: string;
    job_id: string | null;
    actor_id: string;
    created_at: string | Date;
    completed_at: string | Date | null;
  }): DiscoveryReconciliationRun {
    const parseJson = <T>(val: unknown): T =>
      typeof val === 'string' ? (JSON.parse(val) as T) : (val as T);
    return createDiscoveryReconciliationRun({
      id: createDiscoveryReconciliationRunId(row.id),
      scope: createInitiativeScope(row.product_id, row.initiative_id),
      sessionId: createDiscoverySessionId(row.session_id),
      ...(row.idempotency_key ? { idempotencyKey: row.idempotency_key } : {}),
      inputDigest: row.input_digest,
      ...(row.context_manifest_id && row.context_manifest_hash
        ? {
            contextManifestId: createContextManifestId(row.context_manifest_id),
            contextManifestHash: row.context_manifest_hash
          }
        : {}),
      decisionIds: parseJson<FounderDecisionId[]>(row.decision_ids),
      changedRequirements: parseJson<DiscoveryReconciliationRun['changedRequirements']>(
        row.changed_requirements
      ),
      staleArtifacts: parseJson<DiscoveryReconciliationRun['staleArtifacts']>(row.stale_artifacts),
      status: row.status as DiscoveryReconciliationRun['status'],
      ...(row.job_id ? { jobId: createBackgroundJobId(row.job_id) } : {}),
      actorId: createActorId(row.actor_id),
      createdAt: createInstant(
        row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at
      ),
      ...(row.completed_at
        ? {
            completedAt: createInstant(
              row.completed_at instanceof Date ? row.completed_at.toISOString() : row.completed_at
            )
          }
        : {})
    });
  }

  async saveDiscoveryReconciliationRun(run: DiscoveryReconciliationRun): Promise<void> {
    assertSafeIdentifier(run.id, 'discoveryReconciliationRunId');
    const scope = validatePlanningScope(run.scope) as InitiativeScope;
    try {
      await this.activeDb.query(
        `INSERT INTO discovery_reconciliation_runs (
          id, product_id, initiative_id, session_id, idempotency_key, input_digest,
          context_manifest_id, context_manifest_hash, decision_ids, changed_requirements,
          stale_artifacts, status, job_id, actor_id, created_at, completed_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16);`,
        [
          run.id,
          scope.productId,
          scope.initiativeId,
          run.sessionId,
          run.idempotencyKey ?? null,
          run.inputDigest,
          run.contextManifestId ?? null,
          run.contextManifestHash ?? null,
          JSON.stringify(run.decisionIds),
          JSON.stringify(run.changedRequirements),
          JSON.stringify(run.staleArtifacts),
          run.status,
          run.jobId ?? null,
          run.actorId,
          run.createdAt,
          run.completedAt ?? null
        ]
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ImmutableRecordConflictError(
          `discovery_reconciliation_runs/${run.id}`,
          `DiscoveryReconciliationRun '${run.id}' already exists`
        );
      }
      throw err;
    }
  }

  async updateDiscoveryReconciliationRun(run: DiscoveryReconciliationRun): Promise<void> {
    assertSafeIdentifier(run.id, 'discoveryReconciliationRunId');
    const scope = validatePlanningScope(run.scope) as InitiativeScope;
    await this.activeDb.query(
      `UPDATE discovery_reconciliation_runs
       SET context_manifest_id = $1,
           context_manifest_hash = $2,
           changed_requirements = $3,
           stale_artifacts = $4,
           status = $5,
           job_id = $6,
           completed_at = $7
       WHERE id = $8 AND product_id = $9 AND initiative_id = $10;`,
      [
        run.contextManifestId ?? null,
        run.contextManifestHash ?? null,
        JSON.stringify(run.changedRequirements),
        JSON.stringify(run.staleArtifacts),
        run.status,
        run.jobId ?? null,
        run.completedAt ?? null,
        run.id,
        scope.productId,
        scope.initiativeId
      ]
    );
  }

  async getDiscoveryReconciliationRun(
    id: DiscoveryReconciliationRunId,
    scope: InitiativeScope | PlanningScope
  ): Promise<DiscoveryReconciliationRun | undefined> {
    assertSafeIdentifier(id, 'discoveryReconciliationRunId');
    const validatedScope = validatePlanningScope(scope);
    const result =
      validatedScope.kind === 'product'
        ? await this.activeDb.query<
            Parameters<PostgresRequirementsRepository['mapDiscoveryReconciliationRunRow']>[0]
          >(`SELECT * FROM discovery_reconciliation_runs WHERE id = $1 AND product_id = $2;`, [
            id.trim(),
            validatedScope.productId
          ])
        : await this.activeDb.query<
            Parameters<PostgresRequirementsRepository['mapDiscoveryReconciliationRunRow']>[0]
          >(
            `SELECT * FROM discovery_reconciliation_runs WHERE id = $1 AND product_id = $2 AND initiative_id = $3;`,
            [id.trim(), validatedScope.productId, validatedScope.initiativeId]
          );
    if (result.rows.length === 0) {
      return undefined;
    }
    return this.mapDiscoveryReconciliationRunRow(result.rows[0]);
  }

  async findDiscoveryReconciliationRunByIdempotencyKey(
    scope: InitiativeScope,
    sessionId: DiscoverySessionId,
    idempotencyKey: string
  ): Promise<DiscoveryReconciliationRun | undefined> {
    const validatedScope = validatePlanningScope(scope) as InitiativeScope;
    const result = await this.activeDb.query<
      Parameters<PostgresRequirementsRepository['mapDiscoveryReconciliationRunRow']>[0]
    >(
      `SELECT * FROM discovery_reconciliation_runs
       WHERE product_id = $1 AND initiative_id = $2 AND session_id = $3 AND idempotency_key = $4;`,
      [validatedScope.productId, validatedScope.initiativeId, sessionId, idempotencyKey]
    );
    if (result.rows.length === 0) {
      return undefined;
    }
    return this.mapDiscoveryReconciliationRunRow(result.rows[0]);
  }

  async listDiscoveryReconciliationRuns(
    scope: InitiativeScope,
    options?: { readonly sessionId?: DiscoverySessionId }
  ): Promise<readonly DiscoveryReconciliationRun[]> {
    const validatedScope = validatePlanningScope(scope) as InitiativeScope;
    const params: unknown[] = [validatedScope.productId, validatedScope.initiativeId];
    let sql = `SELECT * FROM discovery_reconciliation_runs WHERE product_id = $1 AND initiative_id = $2`;
    if (options?.sessionId !== undefined) {
      assertSafeIdentifier(options.sessionId, 'sessionId');
      params.push(options.sessionId.trim());
      sql += ` AND session_id = $${params.length}`;
    }
    sql += ` ORDER BY created_at DESC, id ASC;`;
    const result = await this.activeDb.query<
      Parameters<PostgresRequirementsRepository['mapDiscoveryReconciliationRunRow']>[0]
    >(sql, params);
    return Object.freeze(result.rows.map((r) => this.mapDiscoveryReconciliationRunRow(r)));
  }
}
