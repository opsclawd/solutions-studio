import fs from 'node:fs/promises';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';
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
  type BaselineMembershipViolation,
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
  type SourceType,
  type SourceCategory,
  type SourceLifecycleState,
  ArchivedSourceMutationError,
  InvalidSourceSupersessionError,
  validateSourceArchiveRationale,
  type ActorId,
  type Instant,
  type BacklogExportMapping,
  type BacklogExportMappingId,
  type BacklogExportHistoryEntry,
  createBacklogExportMapping,
  createProduct,
  createProductId,
  createInitiative,
  createInitiativeId,
  createRegisteredRepository,
  createRegisteredRepositoryId,
  createRepositoryContextSnapshot,
  createRepositorySnapshotId,
  type RepositoryContextSnapshot,
  type RepositorySnapshotId,
  type RepositorySnapshotManifest,
  type RepositoryCapabilityMap,
  type RepositoryDesignEvidence,
  createLegacyProduct,
  createLegacyInitiative,
  isReservedLegacyProductId,
  isReservedLegacyInitiativeId,
  validateLegacyScopeMigration,
  validatePlanningScope,
  CrossScopeOwnershipError,
  InvalidScopeError,
  LEGACY_PRODUCT_ID,
  LEGACY_INITIATIVE_ID,
  LEGACY_PRODUCT_SCOPE,
  LEGACY_INITIATIVE_SCOPE,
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
  createDesignArtifact,
  createDesignArtifactId,
  createDesignArtifactRevision,
  createDesignArtifactRevisionId,
  createProductScope,
  createInitiativeScope,
  type DesignArtifact,
  type DesignArtifactId,
  type DesignArtifactKind,
  type DesignArtifactLifecycleState,
  type DesignArtifactRevision,
  type DesignArtifactRevisionId,
  createContextManifest,
  type ContextManifest,
  type ContextManifestId,
  type DesignEvidenceLocatorEntry,
  type DesignOverrideDeclaration,
  type DesignPackageAssetEntry,
  type DesignScreenMetadata,
  type DesignSourceToolAttribution,
  type DesignVisualIntentApproval,
  type PinnedProductDesignSystemRef,
  type VisualIntentStatus,
  type LegacyScopeMigrationPlan,
  createFounderDecisionId,
  createDecisionBulkBatchId,
  createFounderDecisionRecord,
  createDiscoveryReconciliationRun,
  createDiscoveryReconciliationRunId,
  type BaselinePinnedDesignRevision,
  type DiscoveryReconciliationRun,
  type DiscoveryReconciliationRunId,
  type FounderDecisionId,
  type DecisionBulkBatchId,
  type FounderDecisionRecord
} from '@solutions-studio/domain';
import {
  ImmutableRecordConflictError,
  type IRequirementsRepository,
  type FindingResolutionPersistenceItem,
  type RecordFounderDecisionPersistenceParams,
  type SourceRecord,
  type SourceRevisionRecord,
  type CaptureSourceRevisionInput,
  type UpdateSourceMetadataInput,
  type SetActiveSourceRevisionInput,
  type ArchiveSourceInput,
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
import { FilesystemObjectStore } from '../object-store/FilesystemObjectStore.js';
import {
  buildRelocatedBinaryObjectKey,
  isInitiativeScopeMatch,
  isPlanningScopeVisible,
  resolveEffectiveInitiativeScope,
  resolveEffectivePlanningScope,
  validateScopedBinaryObjectRecordAndContent
} from '../scopePersistenceHelpers.js';
import { createHash } from 'node:crypto';
import type { StorageHealthReport } from '../../../application/ports/persistence/IStorageHealthCheck.js';
import {
  StaleRevisionTargetError,
  UnknownRequirementRevisionError,
  UnknownRequirementsBaselineError,
  UnknownPolicyConstraintRevisionError,
  UnknownEngineeringDecisionError,
  InvalidEngineeringDecisionStateError,
  FindingDispositionConflictError,
  RequirementRevisionConflictError,
  InvalidBaselineMembershipError,
  BlockedByOpenFindingsError,
  OptimisticConcurrencyConflictError,
  type BlockingFindingMatch
} from '../../../application/use-cases/ReconciliationErrors.js';
import {
  EvaluationRunRecordSchema,
  ValidationRunRecordDtoSchema,
  CandidateApprovalRecordDtoSchema,
  type BacklogExportMappingDto
} from '@solutions-studio/contracts';
import {
  isBlockingCandidateFinding,
  isLegacyScope,
  createClarificationProposal,
  createNonDecisionRemediationPath,
  createClarificationProposalId,
  createDiscoverySessionId,
  createRemediationPathId,
  createContextManifestId,
  rankClarificationProposals,
  type ClarificationProposal,
  type ClarificationProposalId,
  type DiscoverySessionId,
  type NonDecisionRemediationPath,
  type FindingDisposition
} from '@solutions-studio/domain';
import { computeContentHash, deriveLocatorIndex } from '../markdown/deriveLocatorIndex.js';
import {
  writeJsonExclusive,
  writeJsonAtomic,
  readJson,
  appendJsonLine,
  readJsonLines
} from './atomicFile.js';

export interface FilesystemRequirementsRepositoryOptions {
  readonly baseDir: string;
  readonly objectStore?: IObjectStore;
}

interface SourceIndexData {
  latestRevisionId?: string;
  activeRevisionId?: string;
  revisionIds: string[];
  scope?: PlanningScope;
  sourceType?: SourceType;
  title?: string;
  category?: SourceCategory;
  description?: string;
  lifecycleState?: SourceLifecycleState;
  archivedAt?: Instant;
  archivedBy?: ActorId;
  archiveRationale?: string;
  createdAt?: Instant;
  createdBy?: ActorId;
  updatedAt?: Instant;
  updatedBy?: ActorId;
}

interface RequirementIndexData {
  latestRevisionId?: string;
  revisionIds: string[];
}

interface PolicyConstraintIndexData {
  latestRevisionId?: string;
  revisionIds: string[];
}

function assertSafeIdentifier(id: string, name: string): string {
  if (typeof id !== 'string' || id.trim().length === 0) {
    throw new Error(`Invalid ${name}: identifier cannot be empty`);
  }
  const trimmed = id.trim();
  if (
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed.includes('..') ||
    trimmed.includes('\0') ||
    path.isAbsolute(trimmed)
  ) {
    throw new Error(
      `Invalid ${name} '${id}': cannot contain path separators or traversal sequences`
    );
  }
  return trimmed;
}

function resolveStorePath(baseDir: string, subDir: string, filename: string): string {
  const storeDir = path.resolve(baseDir, subDir);
  const resolved = path.resolve(storeDir, filename);
  const rel = path.relative(storeDir, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel) || rel === '' || rel.includes('..')) {
    throw new Error(`Path traversal detected: '${filename}' escapes directory '${subDir}'`);
  }
  return resolved;
}

export function getRequirementLockKey(id: string): string {
  return `req:${id}`;
}

export function getPolicyConstraintLockKey(id: string): string {
  return `pol:${id}`;
}

export function getEngineeringDecisionLockKey(id: string): string {
  return `decision:${id}`;
}

export function getBaselineLockKey(id: string, scope?: InitiativeScope): string {
  const effectiveScope = resolveEffectiveInitiativeScope(scope);
  return `baseline:${effectiveScope.productId}:${effectiveScope.initiativeId}:${id}`;
}

export function getApprovalLockKey(id: string): string {
  return `approval:${id}`;
}

export function getCandidateApprovalLockKey(candidateSha: string): string {
  return `candidate-approval:${candidateSha}`;
}

export function getBacklogMappingLockKey(key: string): string {
  return `bmap:${key}`;
}

export class FilesystemRequirementsRepository implements IRequirementsRepository {
  private readonly baseDir: string;
  readonly objectStore: IObjectStore;
  private readonly entityLocks = new Map<string, Promise<void>>();
  private readonly heldLocks = new AsyncLocalStorage<Set<string>>();

  constructor(options: FilesystemRequirementsRepositoryOptions) {
    this.baseDir = options.baseDir;
    this.objectStore =
      options.objectStore ??
      new FilesystemObjectStore({ baseDir: path.join(this.baseDir, 'blobs') });
  }

  private async acquireEntityLock<T>(entityId: string, action: () => Promise<T>): Promise<T> {
    const currentLock = this.entityLocks.get(entityId) ?? Promise.resolve();
    let release: () => void;
    const nextLock = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.entityLocks.set(entityId, nextLock);
    try {
      await currentLock;
      return await action();
    } finally {
      release!();
      if (this.entityLocks.get(entityId) === nextLock) {
        this.entityLocks.delete(entityId);
      }
    }
  }

  private async acquireFileLock<T>(lockKey: string, action: () => Promise<T>): Promise<T> {
    const currentHeld = this.heldLocks.getStore();
    if (currentHeld?.has(lockKey)) {
      return action();
    }

    const nextHeld = new Set<string>(currentHeld);
    nextHeld.add(lockKey);

    return this.heldLocks.run(nextHeld, () =>
      this.acquireEntityLock(lockKey, async () => {
        const lockDir = path.resolve(this.baseDir, '.locks');
        await fs.mkdir(lockDir, { recursive: true });
        const safeName = encodeURIComponent(lockKey).replace(/%/g, '_');
        const lockPath = path.resolve(lockDir, `${safeName}.lock`);
        const timeoutMs = 15000;
        const start = Date.now();
        let handle: fs.FileHandle | null = null;

        while (!handle) {
          try {
            handle = await fs.open(lockPath, 'wx');
            await handle.writeFile(JSON.stringify({ pid: process.pid, createdAt: Date.now() }));
          } catch (err) {
            if ((err as NodeJS.ErrnoException).code === 'EEXIST') {
              if (Date.now() - start > timeoutMs) {
                throw new Error(`Timed out waiting to acquire file lock for '${lockKey}'`);
              }
              await new Promise((r) => setTimeout(r, 20 + Math.random() * 20));
            } else {
              throw err;
            }
          }
        }

        try {
          return await action();
        } finally {
          try {
            await handle.close();
          } catch {
            // ignore
          }
          try {
            await fs.unlink(lockPath);
          } catch {
            // ignore
          }
        }
      })
    );
  }

  private async acquireLocks<T>(
    entityIds: readonly string[],
    action: () => Promise<T>
  ): Promise<T> {
    if (entityIds.length === 0) {
      return action();
    }
    const [first, ...rest] = entityIds;
    return this.acquireEntityLock(first, () => this.acquireLocks(rest, action));
  }

  private async readRawFileIfExists(filePath: string): Promise<string | undefined> {
    try {
      return await fs.readFile(filePath, 'utf8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return undefined;
      }
      throw err;
    }
  }

  private async ensureLegacyWorkspaceMaterialized(): Promise<void> {
    const legacyProdPath = resolveStorePath(this.baseDir, 'products', `${LEGACY_PRODUCT_ID}.json`);
    const existingProd = await readJson<Record<string, unknown>>(legacyProdPath);
    if (!existingProd) {
      const legacyProduct = createLegacyProduct();
      await writeJsonExclusive(legacyProdPath, legacyProduct).catch(() => {});
    }

    const legacyInitPath = resolveStorePath(
      this.baseDir,
      'initiatives',
      `${LEGACY_INITIATIVE_ID}.json`
    );
    const existingInit = await readJson<Record<string, unknown>>(legacyInitPath);
    if (!existingInit) {
      const legacyInitiative = createLegacyInitiative();
      await writeJsonExclusive(legacyInitPath, legacyInitiative).catch(() => {});
    }
  }

  private async hasLegacyRecordsOnDisk(): Promise<boolean> {
    const dirs = [
      'source-revisions',
      'requirements',
      'requirement-revisions',
      'candidate-findings',
      'baselines',
      'policy-constraints',
      'policy-constraint-revisions',
      'engineering-decisions',
      'projections',
      'stories',
      'backlog-export-mappings'
    ];
    for (const dir of dirs) {
      const fullDir = path.resolve(this.baseDir, dir);
      try {
        const entries = await fs.readdir(fullDir);
        if (entries.some((e) => e.endsWith('.json') || e.endsWith('.jsonl'))) {
          return true;
        }
      } catch {
        // ignore missing dir
      }
    }
    return false;
  }

  private normalizeProduct(raw: Record<string, unknown>): Product {
    if (raw.isLegacy === true || isReservedLegacyProductId(String(raw.id ?? ''))) {
      return createLegacyProduct({
        name: typeof raw.name === 'string' ? raw.name : undefined,
        description: typeof raw.description === 'string' ? raw.description : undefined,
        createdAt: typeof raw.createdAt === 'string' ? createInstant(raw.createdAt) : undefined,
        createdBy: typeof raw.createdBy === 'string' ? createActorId(raw.createdBy) : undefined
      });
    }
    return createProduct({
      id: createProductId(String(raw.id)),
      name: String(raw.name),
      slug: String(raw.slug),
      description: typeof raw.description === 'string' ? raw.description : undefined,
      lifecycleState: raw.lifecycleState as ProductLifecycleState,
      createdAt: createInstant(String(raw.createdAt)),
      createdBy: createActorId(String(raw.createdBy)),
      updatedAt: createInstant(String(raw.updatedAt)),
      archivedAt: typeof raw.archivedAt === 'string' ? createInstant(raw.archivedAt) : undefined,
      archivedBy: typeof raw.archivedBy === 'string' ? createActorId(raw.archivedBy) : undefined,
      archiveRationale: typeof raw.archiveRationale === 'string' ? raw.archiveRationale : undefined
    });
  }

  private normalizeInitiative(raw: Record<string, unknown>): Initiative {
    if (raw.isLegacy === true || isReservedLegacyInitiativeId(String(raw.id ?? ''))) {
      return createLegacyInitiative({
        name: typeof raw.name === 'string' ? raw.name : undefined,
        description: typeof raw.description === 'string' ? raw.description : undefined,
        createdAt: typeof raw.createdAt === 'string' ? createInstant(raw.createdAt) : undefined,
        createdBy: typeof raw.createdBy === 'string' ? createActorId(raw.createdBy) : undefined
      });
    }
    return createInitiative({
      id: createInitiativeId(String(raw.id)),
      productId: createProductId(String(raw.productId)),
      name: String(raw.name),
      slug: String(raw.slug),
      description: typeof raw.description === 'string' ? raw.description : undefined,
      lifecycleState: raw.lifecycleState as InitiativeLifecycleState,
      selectedRepositoryId:
        typeof raw.selectedRepositoryId === 'string'
          ? createRegisteredRepositoryId(raw.selectedRepositoryId)
          : undefined,
      createdAt: createInstant(String(raw.createdAt)),
      createdBy: createActorId(String(raw.createdBy)),
      updatedAt: createInstant(String(raw.updatedAt)),
      archivedAt: typeof raw.archivedAt === 'string' ? createInstant(raw.archivedAt) : undefined,
      archivedBy: typeof raw.archivedBy === 'string' ? createActorId(raw.archivedBy) : undefined,
      archiveRationale: typeof raw.archiveRationale === 'string' ? raw.archiveRationale : undefined
    });
  }

  // --- PRODUCTS & INITIATIVES ---

  async saveProduct(product: Product): Promise<void> {
    assertSafeIdentifier(product.id, 'productId');
    await this.acquireFileLock(`product:${product.id}`, async () => {
      const existingBySlug = await this.getProductBySlug(product.slug);
      if (existingBySlug) {
        throw new ImmutableRecordConflictError(
          `products/${product.id}`,
          `Product slug '${product.slug}' already exists`
        );
      }
      const filePath = resolveStorePath(this.baseDir, 'products', `${product.id}.json`);
      const existing = await readJson<Record<string, unknown>>(filePath);
      if (existing) {
        throw new ImmutableRecordConflictError(
          `products/${product.id}`,
          `Product '${product.id}' already exists`
        );
      }
      await writeJsonExclusive(filePath, product);
    });
  }

  async getProduct(id: ProductId | string): Promise<Product | undefined> {
    assertSafeIdentifier(id, 'productId');
    if (isReservedLegacyProductId(id) && (await this.hasLegacyRecordsOnDisk())) {
      await this.ensureLegacyWorkspaceMaterialized();
    }
    const filePath = resolveStorePath(this.baseDir, 'products', `${id.trim()}.json`);
    const raw = await readJson<Record<string, unknown>>(filePath);
    if (!raw) return undefined;
    return this.normalizeProduct(raw);
  }

  async getProductBySlug(slug: string): Promise<Product | undefined> {
    assertSafeIdentifier(slug, 'slug');
    const all = await this.listProducts({ includeArchived: true, includeLegacy: true });
    return all.find((p) => p.slug === slug.trim());
  }

  async listProducts(options?: {
    readonly includeArchived?: boolean;
    readonly includeLegacy?: boolean;
  }): Promise<readonly Product[]> {
    const includeArchived = options?.includeArchived ?? true;
    const includeLegacy = options?.includeLegacy ?? true;
    if (includeLegacy && (await this.hasLegacyRecordsOnDisk())) {
      await this.ensureLegacyWorkspaceMaterialized();
    }
    const dir = path.resolve(this.baseDir, 'products');
    let files: string[];
    try {
      files = await fs.readdir(dir);
    } catch {
      return Object.freeze([]);
    }
    const products: Product[] = [];
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const raw = await readJson<Record<string, unknown>>(path.resolve(dir, file));
      if (!raw) continue;
      const product = this.normalizeProduct(raw);
      if (!includeArchived && product.lifecycleState === 'ARCHIVED') continue;
      if (!includeLegacy && product.isLegacy === true) continue;
      products.push(product);
    }
    products.sort((a, b) => {
      const legA = a.isLegacy ? 1 : 0;
      const legB = b.isLegacy ? 1 : 0;
      if (legA !== legB) return legA - legB;
      return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
    });
    return Object.freeze(products);
  }

  async updateProduct(product: Product): Promise<void> {
    assertSafeIdentifier(product.id, 'productId');
    await this.acquireFileLock(`product:${product.id}`, async () => {
      const filePath = resolveStorePath(this.baseDir, 'products', `${product.id}.json`);
      await writeJsonAtomic(filePath, product);
    });
  }

  async saveInitiative(initiative: Initiative): Promise<void> {
    assertSafeIdentifier(initiative.id, 'initiativeId');
    assertSafeIdentifier(initiative.productId, 'productId');
    await this.acquireFileLock(`initiative:${initiative.id}`, async () => {
      const existingBySlug = await this.getInitiativeBySlug(initiative.productId, initiative.slug);
      if (existingBySlug) {
        throw new ImmutableRecordConflictError(
          `initiatives/${initiative.id}`,
          `Initiative slug '${initiative.slug}' already exists in product '${initiative.productId}'`
        );
      }
      const filePath = resolveStorePath(this.baseDir, 'initiatives', `${initiative.id}.json`);
      const existing = await readJson<Record<string, unknown>>(filePath);
      if (existing) {
        throw new ImmutableRecordConflictError(
          `initiatives/${initiative.id}`,
          `Initiative '${initiative.id}' already exists`
        );
      }
      await writeJsonExclusive(filePath, initiative);
    });
  }

  async getInitiative(
    id: InitiativeId | string,
    productId?: ProductId | string
  ): Promise<Initiative | undefined> {
    assertSafeIdentifier(id, 'initiativeId');
    if (isReservedLegacyInitiativeId(id) && (await this.hasLegacyRecordsOnDisk())) {
      await this.ensureLegacyWorkspaceMaterialized();
    }
    const filePath = resolveStorePath(this.baseDir, 'initiatives', `${id.trim()}.json`);
    const raw = await readJson<Record<string, unknown>>(filePath);
    if (!raw) return undefined;
    const initiative = this.normalizeInitiative(raw);
    if (productId !== undefined && initiative.productId !== productId.trim()) {
      return undefined;
    }
    return initiative;
  }

  async getInitiativeBySlug(
    productId: ProductId | string,
    slug: string
  ): Promise<Initiative | undefined> {
    assertSafeIdentifier(productId, 'productId');
    assertSafeIdentifier(slug, 'slug');
    const all = await this.listInitiatives(productId, { includeArchived: true });
    return all.find((i) => i.slug === slug.trim());
  }

  async listInitiatives(
    productId: ProductId | string,
    options?: { readonly includeArchived?: boolean }
  ): Promise<readonly Initiative[]> {
    assertSafeIdentifier(productId, 'productId');
    const includeArchived = options?.includeArchived ?? true;
    if (isReservedLegacyProductId(productId) && (await this.hasLegacyRecordsOnDisk())) {
      await this.ensureLegacyWorkspaceMaterialized();
    }
    const dir = path.resolve(this.baseDir, 'initiatives');
    let files: string[];
    try {
      files = await fs.readdir(dir);
    } catch {
      return Object.freeze([]);
    }
    const initiatives: Initiative[] = [];
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const raw = await readJson<Record<string, unknown>>(path.resolve(dir, file));
      if (!raw) continue;
      const initiative = this.normalizeInitiative(raw);
      if (initiative.productId !== productId.trim()) continue;
      if (!includeArchived && initiative.lifecycleState === 'ARCHIVED') continue;
      initiatives.push(initiative);
    }
    initiatives.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    return Object.freeze(initiatives);
  }

  async updateInitiative(initiative: Initiative): Promise<void> {
    assertSafeIdentifier(initiative.id, 'initiativeId');
    await this.acquireFileLock(`initiative:${initiative.id}`, async () => {
      const filePath = resolveStorePath(this.baseDir, 'initiatives', `${initiative.id}.json`);
      await writeJsonAtomic(filePath, initiative);
    });
  }

  // --- REGISTERED REPOSITORIES ---

  private normalizeRegisteredRepository(raw: Record<string, unknown>): RegisteredRepository {
    return createRegisteredRepository({
      id: createRegisteredRepositoryId(String(raw.id)),
      productId: createProductId(String(raw.productId)),
      provider: raw.provider as RepositoryProvider,
      repositorySlug: String(raw.repositorySlug),
      externalRepositoryId:
        typeof raw.externalRepositoryId === 'string' ? raw.externalRepositoryId : undefined,
      defaultBranch: typeof raw.defaultBranch === 'string' ? raw.defaultBranch : undefined,
      visibility:
        typeof raw.visibility === 'string' ? (raw.visibility as RepositoryVisibility) : undefined,
      accessMode: 'read-only',
      status: raw.status as RegisteredRepositoryStatus,
      refreshStatus:
        typeof raw.refreshStatus === 'string'
          ? (raw.refreshStatus as RepositoryRefreshStatus)
          : undefined,
      lastVerifiedAt:
        typeof raw.lastVerifiedAt === 'string' ? createInstant(raw.lastVerifiedAt) : undefined,
      lastRefreshedAt:
        typeof raw.lastRefreshedAt === 'string' ? createInstant(raw.lastRefreshedAt) : undefined,
      lastVerifiedCommitSha:
        typeof raw.lastVerifiedCommitSha === 'string' ? raw.lastVerifiedCommitSha : undefined,
      lastObservedCommitSha:
        typeof raw.lastObservedCommitSha === 'string' ? raw.lastObservedCommitSha : undefined,
      lastObservedIssuesSnapshotHash:
        typeof raw.lastObservedIssuesSnapshotHash === 'string'
          ? raw.lastObservedIssuesSnapshotHash
          : undefined,
      lastObservedPullRequestsSnapshotHash:
        typeof raw.lastObservedPullRequestsSnapshotHash === 'string'
          ? raw.lastObservedPullRequestsSnapshotHash
          : undefined,
      lastStalenessCheckedAt:
        typeof raw.lastStalenessCheckedAt === 'string'
          ? createInstant(raw.lastStalenessCheckedAt)
          : undefined,
      lastRefreshErrorCode:
        typeof raw.lastRefreshErrorCode === 'string' ? raw.lastRefreshErrorCode : undefined,
      lastRefreshErrorMessage:
        typeof raw.lastRefreshErrorMessage === 'string' ? raw.lastRefreshErrorMessage : undefined,
      registeredAt: createInstant(String(raw.registeredAt)),
      registeredBy: createActorId(String(raw.registeredBy)),
      archivedAt: typeof raw.archivedAt === 'string' ? createInstant(raw.archivedAt) : undefined,
      archivedBy: typeof raw.archivedBy === 'string' ? createActorId(raw.archivedBy) : undefined,
      archiveRationale: typeof raw.archiveRationale === 'string' ? raw.archiveRationale : undefined
    });
  }

  async saveRegisteredRepository(repository: RegisteredRepository): Promise<void> {
    assertSafeIdentifier(repository.id, 'repositoryId');
    assertSafeIdentifier(repository.productId, 'productId');
    await this.acquireFileLock(`registered-repository:${repository.id}`, async () => {
      const existingBySlug = await this.getRegisteredRepositoryBySlug(
        repository.productId,
        repository.provider,
        repository.repositorySlug
      );
      if (existingBySlug) {
        throw new ImmutableRecordConflictError(
          `registered-repositories/${repository.id}`,
          `Active repository '${repository.repositorySlug}' already exists in product '${repository.productId}'`
        );
      }
      const filePath = resolveStorePath(
        this.baseDir,
        'registered-repositories',
        `${repository.id}.json`
      );
      const existing = await readJson<Record<string, unknown>>(filePath);
      if (existing) {
        throw new ImmutableRecordConflictError(
          `registered-repositories/${repository.id}`,
          `Registered repository '${repository.id}' already exists`
        );
      }
      await writeJsonExclusive(filePath, repository);
    });
  }

  async getRegisteredRepository(
    id: RegisteredRepositoryId | string,
    productId?: ProductId | string
  ): Promise<RegisteredRepository | undefined> {
    assertSafeIdentifier(id, 'repositoryId');
    const filePath = resolveStorePath(this.baseDir, 'registered-repositories', `${id.trim()}.json`);
    const raw = await readJson<Record<string, unknown>>(filePath);
    if (!raw) return undefined;
    const repo = this.normalizeRegisteredRepository(raw);
    if (productId !== undefined && repo.productId !== productId.trim()) {
      return undefined;
    }
    return repo;
  }

  async getRegisteredRepositoryBySlug(
    productId: ProductId | string,
    provider: RepositoryProvider,
    repositorySlug: string
  ): Promise<RegisteredRepository | undefined> {
    assertSafeIdentifier(productId, 'productId');
    const active = await this.listRegisteredRepositories(productId, { includeArchived: false });
    const targetSlug = repositorySlug.trim().toLowerCase();
    return active.find(
      (r) => r.provider === provider && r.repositorySlug.toLowerCase() === targetSlug
    );
  }

  async listRegisteredRepositories(
    productId: ProductId | string,
    options?: { readonly includeArchived?: boolean }
  ): Promise<readonly RegisteredRepository[]> {
    assertSafeIdentifier(productId, 'productId');
    const includeArchived = options?.includeArchived ?? false;
    const dir = path.resolve(this.baseDir, 'registered-repositories');
    let files: string[];
    try {
      files = await fs.readdir(dir);
    } catch {
      return Object.freeze([]);
    }
    const repos: RegisteredRepository[] = [];
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const raw = await readJson<Record<string, unknown>>(path.resolve(dir, file));
      if (!raw) continue;
      const repo = this.normalizeRegisteredRepository(raw);
      if (repo.productId !== productId.trim()) continue;
      if (!includeArchived && repo.status === 'ARCHIVED') continue;
      repos.push(repo);
    }
    repos.sort((a, b) => a.registeredAt.localeCompare(b.registeredAt) || a.id.localeCompare(b.id));
    return Object.freeze(repos);
  }

  async updateRegisteredRepository(repository: RegisteredRepository): Promise<void> {
    assertSafeIdentifier(repository.id, 'repositoryId');
    await this.acquireFileLock(`registered-repository:${repository.id}`, async () => {
      const filePath = resolveStorePath(
        this.baseDir,
        'registered-repositories',
        `${repository.id}.json`
      );
      await writeJsonAtomic(filePath, repository);
    });
  }

  // --- REPOSITORY CONTEXT SNAPSHOTS (WRITE-ONCE IMMUTABLE) ---

  private normalizeRepositoryContextSnapshot(
    raw: Record<string, unknown>
  ): RepositoryContextSnapshot {
    return createRepositoryContextSnapshot({
      id: createRepositorySnapshotId(String(raw.id)),
      productId: createProductId(String(raw.productId)),
      repositoryId: createRegisteredRepositoryId(String(raw.repositoryId)),
      provider: raw.provider as RepositoryProvider,
      repositorySlug: String(raw.repositorySlug),
      branch: String(raw.branch),
      commitSha: String(raw.commitSha),
      sequenceNumber: Number(raw.sequenceNumber),
      ...(typeof raw.previousSnapshotId === 'string'
        ? { previousSnapshotId: createRepositorySnapshotId(raw.previousSnapshotId) }
        : {}),
      capturedAt: createInstant(String(raw.capturedAt)),
      capturedBy: createActorId(String(raw.capturedBy)),
      manifestDigest: String(raw.manifestDigest),
      manifest: raw.manifest as RepositorySnapshotManifest,
      capabilityMap: raw.capabilityMap as RepositoryCapabilityMap,
      designEvidence: raw.designEvidence as RepositoryDesignEvidence
    });
  }

  async saveRepositoryContextSnapshot(snapshot: RepositoryContextSnapshot): Promise<void> {
    assertSafeIdentifier(snapshot.id, 'snapshotId');
    assertSafeIdentifier(snapshot.productId, 'productId');
    assertSafeIdentifier(snapshot.repositoryId, 'repositoryId');
    await this.acquireFileLock(`repository-snapshots:${snapshot.repositoryId}`, async () => {
      const filePath = resolveStorePath(
        this.baseDir,
        'repository-snapshots',
        `${snapshot.id}.json`
      );
      const existing = await readJson<Record<string, unknown>>(filePath);
      if (existing) {
        throw new ImmutableRecordConflictError(
          `repository-snapshots/${snapshot.id}`,
          `Repository context snapshot '${snapshot.id}' already exists`
        );
      }
      const existingForRepo = await this.listRepositoryContextSnapshots(
        snapshot.productId,
        snapshot.repositoryId
      );
      if (existingForRepo.some((s) => s.sequenceNumber === snapshot.sequenceNumber)) {
        throw new ImmutableRecordConflictError(
          `repository-snapshots/${snapshot.id}`,
          `Repository context snapshot sequence ${snapshot.sequenceNumber} already exists for '${snapshot.repositoryId}'`
        );
      }
      await writeJsonExclusive(filePath, snapshot);
    });
  }

  async getRepositoryContextSnapshot(
    id: RepositorySnapshotId | string,
    productId?: ProductId | string
  ): Promise<RepositoryContextSnapshot | undefined> {
    assertSafeIdentifier(id, 'snapshotId');
    const filePath = resolveStorePath(this.baseDir, 'repository-snapshots', `${id.trim()}.json`);
    const raw = await readJson<Record<string, unknown>>(filePath);
    if (!raw) return undefined;
    const snapshot = this.normalizeRepositoryContextSnapshot(raw);
    if (productId !== undefined && snapshot.productId !== productId.trim()) {
      return undefined;
    }
    return snapshot;
  }

  async listRepositoryContextSnapshots(
    productId: ProductId | string,
    repositoryId: RegisteredRepositoryId | string
  ): Promise<readonly RepositoryContextSnapshot[]> {
    assertSafeIdentifier(productId, 'productId');
    assertSafeIdentifier(repositoryId, 'repositoryId');
    const dir = path.resolve(this.baseDir, 'repository-snapshots');
    let files: string[];
    try {
      files = await fs.readdir(dir);
    } catch {
      return Object.freeze([]);
    }
    const snapshots: RepositoryContextSnapshot[] = [];
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const raw = await readJson<Record<string, unknown>>(path.resolve(dir, file));
      if (!raw) continue;
      const snapshot = this.normalizeRepositoryContextSnapshot(raw);
      if (
        snapshot.productId === productId.trim() &&
        snapshot.repositoryId === repositoryId.trim()
      ) {
        snapshots.push(snapshot);
      }
    }
    snapshots.sort((a, b) => b.sequenceNumber - a.sequenceNumber);
    return Object.freeze(snapshots);
  }

  async getLatestRepositoryContextSnapshot(
    productId: ProductId | string,
    repositoryId: RegisteredRepositoryId | string
  ): Promise<RepositoryContextSnapshot | undefined> {
    const snapshots = await this.listRepositoryContextSnapshots(productId, repositoryId);
    return snapshots[0];
  }

  // --- CONTEXT MANIFESTS ---

  async saveContextManifest(manifest: ContextManifest): Promise<void> {
    assertSafeIdentifier(manifest.id, 'contextManifestId');
    assertSafeIdentifier(manifest.productId, 'productId');
    await this.acquireFileLock(`context-manifests:${manifest.id}`, async () => {
      const filePath = resolveStorePath(this.baseDir, 'context-manifests', `${manifest.id}.json`);
      const existing = await readJson<Record<string, unknown>>(filePath);
      if (existing) {
        throw new ImmutableRecordConflictError(
          `context-manifests/${manifest.id}`,
          `Context manifest '${manifest.id}' already exists`
        );
      }
      await writeJsonExclusive(filePath, manifest);
    });
  }

  async getContextManifest(
    id: ContextManifestId | string,
    productId: ProductId | string
  ): Promise<ContextManifest | undefined> {
    assertSafeIdentifier(id, 'contextManifestId');
    assertSafeIdentifier(productId, 'productId');
    const filePath = resolveStorePath(this.baseDir, 'context-manifests', `${id.trim()}.json`);
    const raw = await readJson<ContextManifest>(filePath);
    if (!raw) return undefined;
    if (raw.productId !== productId.trim()) {
      return undefined;
    }
    return createContextManifest(raw);
  }

  async listContextManifests(
    productId: ProductId | string,
    filter?: ListContextManifestsFilter
  ): Promise<readonly ContextManifest[]> {
    assertSafeIdentifier(productId, 'productId');
    const dir = path.resolve(this.baseDir, 'context-manifests');
    let files: string[];
    try {
      files = await fs.readdir(dir);
    } catch {
      return Object.freeze([]);
    }
    const manifests: ContextManifest[] = [];
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const raw = await readJson<ContextManifest>(path.join(dir, file));
      if (!raw || raw.productId !== productId.trim()) continue;
      if (filter?.initiativeId !== undefined) {
        if (raw.scope.kind !== 'initiative' || raw.scope.initiativeId !== filter.initiativeId) {
          continue;
        }
      }
      if (filter?.operationType !== undefined && raw.operationType !== filter.operationType) {
        continue;
      }
      manifests.push(createContextManifest(raw));
    }
    manifests.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const limited = filter?.limit ? manifests.slice(0, filter.limit) : manifests;
    return Object.freeze(limited);
  }

  // --- SCOPED BINARY OBJECTS ---

  async saveScopedBinaryObject(
    input: SaveScopedBinaryObjectInput
  ): Promise<ScopedBinaryObjectRecord> {
    const { record, content } = input;
    assertSafeIdentifier(record.id, 'binaryObjectId');
    validateScopedBinaryObjectRecordAndContent(record, content);

    const scope: PlanningScope =
      record.scopeKind === 'initiative'
        ? resolveEffectiveInitiativeScope({
            kind: 'initiative',
            productId: record.productId,
            initiativeId: record.initiativeId!
          })
        : resolveEffectivePlanningScope(
            { kind: 'product', productId: record.productId },
            'product'
          );

    return this.acquireFileLock(`binobj:${record.id}`, async () => {
      if (record.sourceRevisionId) {
        const srcRev = await this.getSourceRevision(record.sourceRevisionId, scope);
        if (!srcRev) {
          throw new CrossScopeOwnershipError(
            `SourceRevision '${record.sourceRevisionId}' does not exist or is not visible to binary object scope '${record.productId}'`
          );
        }
      }

      const existingAll = await this.readAllBinaryObjectsRaw();
      if (existingAll.some((o) => o.objectKey === record.objectKey && o.id !== record.id)) {
        throw new ImmutableRecordConflictError(
          `binary-objects/${record.id}`,
          `Binary object key '${record.objectKey}' already exists`
        );
      }

      const filePath = resolveStorePath(this.baseDir, 'binary-objects', `${record.id}.json`);
      const existing = await readJson<ScopedBinaryObjectRecord>(filePath);
      if (existing) {
        throw new ImmutableRecordConflictError(
          `binary-objects/${record.id}`,
          `Scoped binary object '${record.id}' already exists`
        );
      }

      await this.objectStore.putObject(record.objectKey, content, {
        contentType: record.mimeType,
        contentHash: record.contentHash
      });
      await writeJsonExclusive(filePath, record);
      return record;
    });
  }

  private async readAllBinaryObjectsRaw(): Promise<ScopedBinaryObjectRecord[]> {
    const dir = path.resolve(this.baseDir, 'binary-objects');
    let files: string[];
    try {
      files = await fs.readdir(dir);
    } catch {
      return [];
    }
    const items: ScopedBinaryObjectRecord[] = [];
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const item = await readJson<ScopedBinaryObjectRecord>(path.resolve(dir, file));
      if (item) items.push(item);
    }
    return items;
  }

  private getBinaryObjectScope(record: ScopedBinaryObjectRecord): PlanningScope {
    return record.scopeKind === 'initiative'
      ? resolveEffectiveInitiativeScope({
          kind: 'initiative',
          productId: record.productId,
          initiativeId: record.initiativeId!
        })
      : resolveEffectivePlanningScope({ kind: 'product', productId: record.productId }, 'product');
  }

  async getScopedBinaryObject(
    id: string,
    scope: PlanningScope
  ): Promise<ScopedBinaryObjectRecord | undefined> {
    assertSafeIdentifier(id, 'binaryObjectId');
    const validatedScope = validatePlanningScope(scope);
    const filePath = resolveStorePath(this.baseDir, 'binary-objects', `${id.trim()}.json`);
    const record = await readJson<ScopedBinaryObjectRecord>(filePath);
    if (!record) return undefined;
    if (!isPlanningScopeVisible(this.getBinaryObjectScope(record), validatedScope)) {
      return undefined;
    }
    return record;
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

  async findScopedBinaryObjectByKey(
    objectKey: string,
    scope: PlanningScope
  ): Promise<ScopedBinaryObjectRecord | undefined> {
    if (typeof objectKey !== 'string' || objectKey.trim().length === 0) {
      return undefined;
    }
    const items = await this.listScopedBinaryObjects(scope);
    return items.find((item) => item.objectKey === objectKey.trim());
  }

  async listScopedBinaryObjects(
    scope: PlanningScope
  ): Promise<readonly ScopedBinaryObjectRecord[]> {
    const validatedScope = validatePlanningScope(scope);
    const all = await this.readAllBinaryObjectsRaw();
    const filtered = all.filter((r) =>
      isPlanningScopeVisible(this.getBinaryObjectScope(r), validatedScope)
    );
    filtered.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    return Object.freeze(filtered);
  }

  // --- LEGACY MIGRATION ---

  private async listJsonFilesInDir(subDir: string): Promise<string[]> {
    const dir = path.resolve(this.baseDir, subDir);
    try {
      const entries = await fs.readdir(dir);
      return entries.filter((e) => e.endsWith('.json')).map((e) => path.resolve(dir, e));
    } catch {
      return [];
    }
  }

  async listLegacyEntityIds(sourceScope: PlanningScope): Promise<readonly string[]> {
    const validated = validatePlanningScope(sourceScope);
    if (validated.productId !== LEGACY_PRODUCT_ID) {
      throw new InvalidScopeError('listLegacyEntityIds requires a reserved legacy sourceScope');
    }
    const ids = new Set<string>();

    const checkProductDir = async (subDir: string) => {
      for (const fp of await this.listJsonFilesInDir(subDir)) {
        const raw = await readJson<{
          id?: string;
          scope?: PlanningScope;
          revision?: { id?: string; scope?: PlanningScope };
        }>(fp);
        if (!raw) continue;
        const sc = raw.revision?.scope ?? raw.scope ?? LEGACY_PRODUCT_SCOPE;
        if (sc.productId === LEGACY_PRODUCT_ID && sc.kind === 'product') {
          const id = raw.revision?.id ?? raw.id ?? path.basename(fp, '.json');
          ids.add(id);
        }
      }
    };

    await checkProductDir('source-index');
    await checkProductDir('source-revisions');
    await checkProductDir('policy-constraint-index');
    await checkProductDir('policy-constraint-revisions');

    for (const bo of await this.readAllBinaryObjectsRaw()) {
      if (bo.productId === LEGACY_PRODUCT_ID && bo.scopeKind === 'product') {
        ids.add(bo.id);
      }
    }

    if (validated.kind === 'initiative') {
      const checkInitDir = async (subDir: string, defaultKind: 'product' | 'initiative') => {
        for (const fp of await this.listJsonFilesInDir(subDir)) {
          const raw = await readJson<{
            id?: string;
            scope?: PlanningScope;
            revision?: { id?: string; scope?: PlanningScope };
          }>(fp);
          if (!raw) continue;
          const sc =
            raw.revision?.scope ??
            raw.scope ??
            (defaultKind === 'product' ? LEGACY_PRODUCT_SCOPE : LEGACY_INITIATIVE_SCOPE);
          if (
            sc.productId === LEGACY_PRODUCT_ID &&
            sc.kind === 'initiative' &&
            sc.initiativeId === LEGACY_INITIATIVE_ID
          ) {
            const id = raw.revision?.id ?? raw.id ?? path.basename(fp, '.json');
            ids.add(id);
          }
        }
      };

      await checkInitDir('source-index', 'product');
      await checkInitDir('source-revisions', 'product');
      await checkInitDir('policy-constraint-index', 'product');
      await checkInitDir('policy-constraint-revisions', 'product');
      await checkInitDir('requirement-index', 'initiative');
      await checkInitDir('requirement-revisions', 'initiative');
      await checkInitDir('findings', 'initiative');
      await checkInitDir('baselines', 'initiative');
      await checkInitDir('engineering-decisions', 'initiative');
      await checkInitDir('projections', 'initiative');
      await checkInitDir('stories', 'initiative');
      await checkInitDir('backlog-mappings', 'initiative');

      for (const entityType of ['finding', 'requirement'] as const) {
        const subDir = path.resolve(this.baseDir, 'reconciliation', entityType);
        try {
          const files = await fs.readdir(subDir);
          for (const file of files) {
            if (!file.endsWith('.jsonl')) continue;
            const recs = await readJsonLines<ReconciliationRecord>(path.join(subDir, file));
            for (const rec of recs) {
              const sc = rec.scope ?? LEGACY_INITIATIVE_SCOPE;
              if (sc.productId === LEGACY_PRODUCT_ID && sc.initiativeId === LEGACY_INITIATIVE_ID) {
                ids.add(rec.id);
              }
            }
          }
        } catch {
          // ignore missing dir
        }
      }

      for (const bo of await this.readAllBinaryObjectsRaw()) {
        if (bo.productId === LEGACY_PRODUCT_ID && bo.initiativeId === LEGACY_INITIATIVE_ID) {
          ids.add(bo.id);
        }
      }
    }

    return Object.freeze(Array.from(ids));
  }

  async migrateLegacyRecordsToScope(
    plan: LegacyScopeMigrationPlan
  ): Promise<LegacyMigrationCounts> {
    const validatedPlan = validateLegacyScopeMigration(plan);
    const selectedSet = new Set(validatedPlan.preservedEntityIds);

    const targetProduct = await this.getProduct(validatedPlan.targetProduct.id);
    if (!targetProduct || targetProduct.isLegacy || targetProduct.lifecycleState !== 'ACTIVE') {
      throw new InvalidScopeError(
        `Target product '${validatedPlan.targetProduct.id}' must exist, be ACTIVE, and be non-legacy`
      );
    }

    if (validatedPlan.targetInitiative) {
      const targetInit = await this.getInitiative(validatedPlan.targetInitiative.id);
      if (
        !targetInit ||
        targetInit.productId !== targetProduct.id ||
        targetInit.isLegacy ||
        targetInit.lifecycleState === 'ARCHIVED'
      ) {
        throw new InvalidScopeError(
          `Target initiative '${validatedPlan.targetInitiative.id}' must exist under target product and not be archived/legacy`
        );
      }
    }

    const requireSelected = (depId: string | undefined, context: string) => {
      if (depId && !selectedSet.has(depId)) {
        throw new InvalidScopeError(
          `Legacy migration referential closure failed: ${context} references '${depId}' which is missing from preservedEntityIds`
        );
      }
    };

    const readScopedRecords = async <T extends { id?: string; scope?: PlanningScope }>(
      subDir: string,
      defaultScope: PlanningScope
    ): Promise<Array<{ filePath: string; id: string; data: T }>> => {
      const files = await this.listJsonFilesInDir(subDir);
      const out: Array<{ filePath: string; id: string; data: T }> = [];
      for (const fp of files) {
        const data = await readJson<T>(fp);
        if (!data) continue;
        const sc = data.scope ?? defaultScope;
        if (sc.productId === LEGACY_PRODUCT_ID) {
          out.push({ filePath: fp, id: data.id ?? path.basename(fp, '.json'), data });
        }
      }
      return out;
    };

    const legacySources = await readScopedRecords<{ id?: string; scope?: PlanningScope }>(
      'source-index',
      LEGACY_PRODUCT_SCOPE
    );
    const legacySourceRevFiles = await this.listJsonFilesInDir('source-revisions');
    const legacySourceRevs: Array<{
      filePath: string;
      id: string;
      data: {
        id: string;
        sourceId: string;
        supersedes?: string;
        scope?: PlanningScope;
        rawRecord: SourceRevisionRecord;
      };
    }> = [];
    for (const fp of legacySourceRevFiles) {
      const raw = await readJson<SourceRevisionRecord>(fp);
      if (!raw) continue;
      const sc = raw.revision.scope ?? LEGACY_PRODUCT_SCOPE;
      if (sc.productId === LEGACY_PRODUCT_ID) {
        legacySourceRevs.push({
          filePath: fp,
          id: raw.revision.id,
          data: {
            id: raw.revision.id,
            sourceId: raw.revision.sourceId,
            supersedes: raw.revision.supersedes,
            scope: sc,
            rawRecord: raw
          }
        });
      }
    }
    const legacyPolicies = await readScopedRecords<{ id?: string; scope?: PlanningScope }>(
      'policy-constraint-index',
      LEGACY_PRODUCT_SCOPE
    );
    const legacyPolicyRevs = await readScopedRecords<{
      id: string;
      policyConstraintId: string;
      supersedes?: string;
      scope?: PlanningScope;
    }>('policy-constraint-revisions', LEGACY_PRODUCT_SCOPE);
    const legacyReqs = await readScopedRecords<{ id?: string; scope?: PlanningScope }>(
      'requirement-index',
      LEGACY_INITIATIVE_SCOPE
    );
    const legacyReqRevs = await readScopedRecords<{
      id: string;
      requirementId: string;
      supersedes?: string;
      baselineId?: string;
      originatingProjectionId?: string;
      evidence?: Array<{ sourceRevisionId: string }>;
      scope?: PlanningScope;
    }>('requirement-revisions', LEGACY_INITIATIVE_SCOPE);
    const legacyFindings = await readScopedRecords<{
      id: string;
      affectedRequirementRevisions?: string[];
      evidence?: Array<{ sourceRevisionId: string }>;
      baselineId?: string;
      originatingProjectionId?: string;
      scope?: PlanningScope;
    }>('findings', LEGACY_INITIATIVE_SCOPE);
    const legacyBaselines = await readScopedRecords<{
      id: string;
      requirementRevisions?: string[];
      policyConstraintRevisions?: string[];
      scope?: PlanningScope;
    }>('baselines', LEGACY_INITIATIVE_SCOPE);
    const legacyDecisions = await readScopedRecords<{
      id: string;
      baselineId: string;
      requirementRevisionIds?: string[];
      policyConstraintRevisionIds?: string[];
      supersedes?: string;
      scope?: PlanningScope;
    }>('engineering-decisions', LEGACY_INITIATIVE_SCOPE);
    const legacyProjections = await readScopedRecords<{
      id: string;
      baselineId: string;
      requirementRevisionIds?: string[];
      policyConstraintRevisionIds?: string[];
      engineeringDecisionIds?: string[];
      scope?: PlanningScope;
    }>('projections', LEGACY_INITIATIVE_SCOPE);
    const legacyStories = await readScopedRecords<{
      id: string;
      baselineId: string;
      projectionId: string;
      requirementRevisionIds?: string[];
      policyConstraintRevisionIds?: string[];
      dependencies?: string[];
      scope?: PlanningScope;
    }>('stories', LEGACY_INITIATIVE_SCOPE);
    const legacyMappings = await readScopedRecords<{
      id: string;
      storyId: string;
      baselineId: string;
      requirementRevisionIds?: string[];
      policyConstraintRevisionIds?: string[];
      scope?: PlanningScope;
    }>('backlog-mappings', LEGACY_INITIATIVE_SCOPE);

    const legacyRecs: ReconciliationRecord[] = [];
    const recFiles: Array<{ filePath: string; lines: readonly ReconciliationRecord[] }> = [];
    for (const entityType of ['finding', 'requirement'] as const) {
      const subDir = path.resolve(this.baseDir, 'reconciliation', entityType);
      try {
        const files = await fs.readdir(subDir);
        for (const file of files) {
          if (!file.endsWith('.jsonl')) continue;
          const fp = path.join(subDir, file);
          const lines = await readJsonLines<ReconciliationRecord>(fp);
          recFiles.push({ filePath: fp, lines });
          for (const r of lines) {
            if ((r.scope ?? LEGACY_INITIATIVE_SCOPE).productId === LEGACY_PRODUCT_ID) {
              legacyRecs.push(r);
            }
          }
        }
      } catch {
        // ignore missing dir
      }
    }
    const legacyBinObjs = (await this.readAllBinaryObjectsRaw()).filter(
      (b) => b.productId === LEGACY_PRODUCT_ID
    );

    const legacySourceIds = new Set(legacySources.map((r) => r.id));
    const legacySourceRevIds = new Set(legacySourceRevs.map((r) => r.id));
    const legacyPolicyIds = new Set(legacyPolicies.map((r) => r.id));
    const legacyPolicyRevIds = new Set(legacyPolicyRevs.map((r) => r.id));
    const legacyReqIds = new Set(legacyReqs.map((r) => r.id));
    const legacyReqRevIds = new Set(legacyReqRevs.map((r) => r.id));
    const legacyFindingIds = new Set(legacyFindings.map((r) => r.id));
    const legacyBaselineIds = new Set(legacyBaselines.map((r) => r.id));
    const legacyDecisionIds = new Set(legacyDecisions.map((r) => r.id));
    const legacyProjectionIds = new Set(legacyProjections.map((r) => r.id));
    const legacyStoryIds = new Set(legacyStories.map((r) => r.id));

    for (const sr of legacySourceRevs) {
      if (selectedSet.has(sr.id)) {
        if (legacySourceIds.has(sr.data.sourceId))
          requireSelected(sr.data.sourceId, `source_revision ${sr.id}`);
        if (sr.data.supersedes && legacySourceRevIds.has(sr.data.supersedes)) {
          requireSelected(sr.data.supersedes, `source_revision ${sr.id} supersedes`);
        }
      } else if (selectedSet.has(sr.data.sourceId)) {
        requireSelected(sr.id, `source ${sr.data.sourceId}`);
      }
    }

    for (const pr of legacyPolicyRevs) {
      if (selectedSet.has(pr.id)) {
        if (legacyPolicyIds.has(pr.data.policyConstraintId)) {
          requireSelected(pr.data.policyConstraintId, `policy_constraint_revision ${pr.id}`);
        }
        if (pr.data.supersedes && legacyPolicyRevIds.has(pr.data.supersedes)) {
          requireSelected(pr.data.supersedes, `policy_constraint_revision ${pr.id} supersedes`);
        }
      } else if (selectedSet.has(pr.data.policyConstraintId)) {
        requireSelected(pr.id, `policy_constraint ${pr.data.policyConstraintId}`);
      }
    }

    for (const bo of legacyBinObjs) {
      if (
        selectedSet.has(bo.id) &&
        bo.sourceRevisionId &&
        legacySourceRevIds.has(bo.sourceRevisionId)
      ) {
        requireSelected(bo.sourceRevisionId, `scoped_binary_object ${bo.id}`);
      }
    }

    if (validatedPlan.sourceScope.kind === 'product') {
      const checkNotReferenced = (id: string, context: string) => {
        if (selectedSet.has(id)) {
          throw new InvalidScopeError(
            `Cannot migrate product-scope '${id}' without initiative-scope migration: referenced by ${context}`
          );
        }
      };
      for (const rr of legacyReqRevs) {
        for (const ev of rr.data.evidence ?? []) {
          checkNotReferenced(ev.sourceRevisionId, `requirement_revision ${rr.id}`);
        }
      }
      for (const f of legacyFindings) {
        for (const ev of f.data.evidence ?? []) {
          checkNotReferenced(ev.sourceRevisionId, `candidate_finding ${f.id}`);
        }
      }
      for (const b of legacyBaselines) {
        for (const polId of b.data.policyConstraintRevisions ?? []) {
          checkNotReferenced(polId, `baseline ${b.id}`);
        }
      }
    } else {
      for (const rr of legacyReqRevs) {
        if (selectedSet.has(rr.id)) {
          if (legacyReqIds.has(rr.data.requirementId)) {
            requireSelected(rr.data.requirementId, `requirement_revision ${rr.id}`);
          }
          if (rr.data.supersedes && legacyReqRevIds.has(rr.data.supersedes)) {
            requireSelected(rr.data.supersedes, `requirement_revision ${rr.id} supersedes`);
          }
          if (rr.data.baselineId && legacyBaselineIds.has(rr.data.baselineId)) {
            requireSelected(rr.data.baselineId, `requirement_revision ${rr.id} baseline`);
          }
          if (
            rr.data.originatingProjectionId &&
            legacyProjectionIds.has(rr.data.originatingProjectionId)
          ) {
            requireSelected(
              rr.data.originatingProjectionId,
              `requirement_revision ${rr.id} projection`
            );
          }
          for (const ev of rr.data.evidence ?? []) {
            if (legacySourceRevIds.has(ev.sourceRevisionId)) {
              requireSelected(ev.sourceRevisionId, `requirement_revision ${rr.id} evidence`);
            }
          }
        } else if (selectedSet.has(rr.data.requirementId)) {
          requireSelected(rr.id, `requirement ${rr.data.requirementId}`);
        }
      }

      for (const f of legacyFindings) {
        if (selectedSet.has(f.id)) {
          for (const rrId of f.data.affectedRequirementRevisions ?? []) {
            if (legacyReqRevIds.has(rrId)) requireSelected(rrId, `candidate_finding ${f.id}`);
          }
          for (const ev of f.data.evidence ?? []) {
            if (legacySourceRevIds.has(ev.sourceRevisionId)) {
              requireSelected(ev.sourceRevisionId, `candidate_finding ${f.id} evidence`);
            }
          }
          if (f.data.baselineId && legacyBaselineIds.has(f.data.baselineId)) {
            requireSelected(f.data.baselineId, `candidate_finding ${f.id} baseline`);
          }
          if (
            f.data.originatingProjectionId &&
            legacyProjectionIds.has(f.data.originatingProjectionId)
          ) {
            requireSelected(f.data.originatingProjectionId, `candidate_finding ${f.id} projection`);
          }
        }
      }

      for (const rec of legacyRecs) {
        if (selectedSet.has(rec.id)) {
          if (rec.entityType === 'requirement' && legacyReqIds.has(rec.entityId)) {
            requireSelected(rec.entityId, `reconciliation_record ${rec.id}`);
          }
          if (rec.entityType === 'finding' && legacyFindingIds.has(rec.entityId)) {
            requireSelected(rec.entityId, `reconciliation_record ${rec.id}`);
          }
          if (rec.entityType === 'requirement' && legacyReqRevIds.has(rec.requirementRevisionId)) {
            requireSelected(rec.requirementRevisionId, `reconciliation_record ${rec.id}`);
          }
        } else if (
          (rec.entityType === 'requirement' && selectedSet.has(rec.entityId)) ||
          (rec.entityType === 'finding' && selectedSet.has(rec.entityId))
        ) {
          requireSelected(rec.id, `reconciliation history for ${rec.entityId}`);
        }
      }

      for (const b of legacyBaselines) {
        if (selectedSet.has(b.id)) {
          for (const rrId of b.data.requirementRevisions ?? []) {
            if (legacyReqRevIds.has(rrId)) requireSelected(rrId, `baseline ${b.id}`);
          }
          for (const polId of b.data.policyConstraintRevisions ?? []) {
            if (legacyPolicyRevIds.has(polId)) requireSelected(polId, `baseline ${b.id}`);
          }
        }
      }

      for (const ed of legacyDecisions) {
        if (selectedSet.has(ed.id)) {
          if (legacyBaselineIds.has(ed.data.baselineId)) {
            requireSelected(ed.data.baselineId, `engineering_decision ${ed.id}`);
          }
          for (const rrId of ed.data.requirementRevisionIds ?? []) {
            if (legacyReqRevIds.has(rrId)) requireSelected(rrId, `engineering_decision ${ed.id}`);
          }
          for (const polId of ed.data.policyConstraintRevisionIds ?? []) {
            if (legacyPolicyRevIds.has(polId))
              requireSelected(polId, `engineering_decision ${ed.id}`);
          }
          if (ed.data.supersedes && legacyDecisionIds.has(ed.data.supersedes)) {
            requireSelected(ed.data.supersedes, `engineering_decision ${ed.id} supersedes`);
          }
        }
      }

      for (const p of legacyProjections) {
        if (selectedSet.has(p.id)) {
          if (legacyBaselineIds.has(p.data.baselineId)) {
            requireSelected(p.data.baselineId, `projection ${p.id}`);
          }
          for (const rrId of p.data.requirementRevisionIds ?? []) {
            if (legacyReqRevIds.has(rrId)) requireSelected(rrId, `projection ${p.id}`);
          }
          for (const polId of p.data.policyConstraintRevisionIds ?? []) {
            if (legacyPolicyRevIds.has(polId)) requireSelected(polId, `projection ${p.id}`);
          }
          for (const edId of p.data.engineeringDecisionIds ?? []) {
            if (legacyDecisionIds.has(edId)) requireSelected(edId, `projection ${p.id}`);
          }
        }
      }

      for (const s of legacyStories) {
        if (selectedSet.has(s.id)) {
          if (legacyBaselineIds.has(s.data.baselineId))
            requireSelected(s.data.baselineId, `story ${s.id}`);
          if (legacyProjectionIds.has(s.data.projectionId))
            requireSelected(s.data.projectionId, `story ${s.id}`);
          for (const rrId of s.data.requirementRevisionIds ?? []) {
            if (legacyReqRevIds.has(rrId)) requireSelected(rrId, `story ${s.id}`);
          }
          for (const polId of s.data.policyConstraintRevisionIds ?? []) {
            if (legacyPolicyRevIds.has(polId)) requireSelected(polId, `story ${s.id}`);
          }
          for (const depId of s.data.dependencies ?? []) {
            if (legacyStoryIds.has(depId)) requireSelected(depId, `story ${s.id} dependency`);
          }
        }
      }

      for (const m of legacyMappings) {
        if (selectedSet.has(m.id)) {
          if (legacyStoryIds.has(m.data.storyId))
            requireSelected(m.data.storyId, `backlog_export_mapping ${m.id}`);
          if (legacyBaselineIds.has(m.data.baselineId))
            requireSelected(m.data.baselineId, `backlog_export_mapping ${m.id}`);
          for (const rrId of m.data.requirementRevisionIds ?? []) {
            if (legacyReqRevIds.has(rrId)) requireSelected(rrId, `backlog_export_mapping ${m.id}`);
          }
          for (const polId of m.data.policyConstraintRevisionIds ?? []) {
            if (legacyPolicyRevIds.has(polId))
              requireSelected(polId, `backlog_export_mapping ${m.id}`);
          }
        }
      }
    }

    const targetProductScope = { kind: 'product' as const, productId: targetProduct.id };
    const targetInitScope = validatedPlan.targetInitiative
      ? {
          kind: 'initiative' as const,
          productId: targetProduct.id,
          initiativeId: validatedPlan.targetInitiative.id
        }
      : undefined;

    const backups: Array<{ filePath: string; original: unknown }> = [];
    const blobRelocations: Array<{ oldKey: string; newKey: string }> = [];

    try {
      const updateGroup = async <T extends { scope?: PlanningScope }>(
        items: Array<{ filePath: string; id: string; data: T }>,
        newScope: PlanningScope
      ): Promise<number> => {
        let count = 0;
        for (const item of items) {
          if (!selectedSet.has(item.id)) continue;
          backups.push({ filePath: item.filePath, original: item.data });
          await writeJsonAtomic(item.filePath, { ...item.data, scope: newScope });
          count++;
        }
        return count;
      };

      const sources = await updateGroup(legacySources, targetProductScope);
      let sourceRevisions = 0;
      for (const sr of legacySourceRevs) {
        if (!selectedSet.has(sr.id)) continue;
        backups.push({ filePath: sr.filePath, original: sr.data.rawRecord });
        await writeJsonAtomic(sr.filePath, {
          ...sr.data.rawRecord,
          revision: {
            ...sr.data.rawRecord.revision,
            scope: targetProductScope
          }
        });
        sourceRevisions++;
      }
      const policyConstraints = await updateGroup(legacyPolicies, targetProductScope);
      const policyConstraintRevisions = await updateGroup(legacyPolicyRevs, targetProductScope);

      let requirements = 0;
      let requirementRevisions = 0;
      let candidateFindings = 0;
      let reconciliationRecords = 0;
      let baselines = 0;
      let engineeringDecisions = 0;
      let projections = 0;
      let stories = 0;
      let backlogExportMappings = 0;

      if (validatedPlan.sourceScope.kind === 'initiative' && targetInitScope) {
        requirements = await updateGroup(legacyReqs, targetInitScope);
        requirementRevisions = await updateGroup(legacyReqRevs, targetInitScope);
        candidateFindings = await updateGroup(legacyFindings, targetInitScope);
        baselines = await updateGroup(legacyBaselines, targetInitScope);
        engineeringDecisions = await updateGroup(legacyDecisions, targetInitScope);
        projections = await updateGroup(legacyProjections, targetInitScope);
        stories = await updateGroup(legacyStories, targetInitScope);
        backlogExportMappings = await updateGroup(legacyMappings, targetInitScope);

        for (const rf of recFiles) {
          let changed = false;
          const updatedLines = rf.lines.map((r) => {
            if (
              selectedSet.has(r.id) &&
              (r.scope ?? LEGACY_INITIATIVE_SCOPE).productId === LEGACY_PRODUCT_ID
            ) {
              reconciliationRecords++;
              changed = true;
              return { ...r, scope: targetInitScope };
            }
            return r;
          });
          if (changed) {
            const jsonl = updatedLines.map((r) => JSON.stringify(r)).join('\n') + '\n';
            await fs.writeFile(rf.filePath, jsonl, 'utf8');
          }
        }
      }

      let scopedBinaryObjects = 0;
      for (const bo of legacyBinObjs) {
        if (!selectedSet.has(bo.id)) continue;
        if (validatedPlan.sourceScope.kind === 'product' && bo.scopeKind !== 'product') continue;
        const newInitId =
          bo.scopeKind === 'initiative' ? validatedPlan.targetInitiative?.id : undefined;
        const newKey = buildRelocatedBinaryObjectKey(bo, targetProduct.id, newInitId);
        const blob = await this.objectStore.getObject(bo.objectKey);
        if (blob) {
          await this.objectStore.putObject(newKey, blob, {
            contentType: bo.mimeType,
            contentHash: bo.contentHash
          });
          blobRelocations.push({ oldKey: bo.objectKey, newKey });
        }
        const boPath = resolveStorePath(this.baseDir, 'binary-objects', `${bo.id}.json`);
        backups.push({ filePath: boPath, original: bo });
        await writeJsonAtomic(boPath, {
          ...bo,
          productId: targetProduct.id,
          ...(newInitId ? { initiativeId: newInitId } : {}),
          objectKey: newKey
        });
        if (blob && newKey !== bo.objectKey) {
          await this.objectStore.deleteObject(bo.objectKey);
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
        backlogExportHistory: 0,
        scopedBinaryObjects
      });
    } catch (err) {
      for (const b of backups.reverse()) {
        await writeJsonAtomic(b.filePath, b.original).catch(() => {});
      }
      for (const rel of blobRelocations) {
        const blob = await this.objectStore.getObject(rel.newKey).catch(() => undefined);
        if (blob) {
          await this.objectStore.putObject(rel.oldKey, blob).catch(() => {});
          await this.objectStore.deleteObject(rel.newKey).catch(() => {});
        }
      }
      throw err;
    }
  }

  async captureSourceRevision(input: CaptureSourceRevisionInput): Promise<SourceRevisionRecord> {
    assertSafeIdentifier(input.sourceId, 'sourceId');
    const contentHash = computeContentHash(input.markdownText);
    const effectiveScope = resolveEffectivePlanningScope(input.scope, 'product');

    const sourceIndexPath = resolveStorePath(
      this.baseDir,
      'source-index',
      `${input.sourceId}.json`
    );
    const sourceIndex = (await readJson<SourceIndexData>(sourceIndexPath)) ?? {
      revisionIds: []
    };

    if (sourceIndex.revisionIds.length > 0) {
      const existingScope = sourceIndex.scope ?? LEGACY_PRODUCT_SCOPE;
      if (
        existingScope.productId !== effectiveScope.productId ||
        existingScope.kind !== effectiveScope.kind ||
        (existingScope.kind === 'initiative' &&
          effectiveScope.kind === 'initiative' &&
          existingScope.initiativeId !== effectiveScope.initiativeId)
      ) {
        throw new CrossScopeOwnershipError(
          `Source '${input.sourceId}' already belongs to a different scope ('${existingScope.productId}')`
        );
      }
      if (sourceIndex.lifecycleState === 'ARCHIVED') {
        throw new ArchivedSourceMutationError(input.sourceId, 'append a revision');
      }
    }

    const currentActiveId = sourceIndex.activeRevisionId ?? sourceIndex.latestRevisionId;
    if (currentActiveId) {
      const activeRecord = await this.getSourceRevision(
        createSourceRevisionId(currentActiveId),
        effectiveScope
      );
      if (activeRecord && activeRecord.revision.contentHash === contentHash) {
        return activeRecord;
      }
    }

    let nextRevisionNumber = 1;
    let supersedesRevisionId: SourceRevisionId | undefined = undefined;

    if (sourceIndex.latestRevisionId) {
      const latestRecord = await this.getSourceRevision(
        createSourceRevisionId(sourceIndex.latestRevisionId),
        effectiveScope
      );
      if (latestRecord) {
        nextRevisionNumber = latestRecord.revision.revision + 1;
      } else {
        nextRevisionNumber = sourceIndex.revisionIds.length + 1;
      }
    }

    if (input.supersedesRevisionId !== undefined) {
      if (
        sourceIndex.revisionIds.length === 0 ||
        !sourceIndex.revisionIds.includes(input.supersedesRevisionId)
      ) {
        throw new InvalidSourceSupersessionError(
          `Supersedes revision '${input.supersedesRevisionId}' does not belong to source '${input.sourceId}'`
        );
      }
      supersedesRevisionId = input.supersedesRevisionId;
    } else if (currentActiveId) {
      supersedesRevisionId = createSourceRevisionId(currentActiveId);
    }

    const newRevisionId = createSourceRevisionId(`${input.sourceId}-R${nextRevisionNumber}`);
    assertSafeIdentifier(newRevisionId, 'sourceRevisionId');
    const capturedAt = input.capturedAt ?? now();
    const sourceRevision = createSourceRevision({
      id: newRevisionId,
      sourceId: input.sourceId,
      revision: nextRevisionNumber,
      contentHash,
      capturedAt,
      supersedes: supersedesRevisionId,
      scope: effectiveScope,
      ...(input.originalFilename !== undefined ? { originalFilename: input.originalFilename } : {}),
      ...(input.mimeType !== undefined ? { mimeType: input.mimeType } : {}),
      ...(input.byteCount !== undefined ? { byteCount: input.byteCount } : {}),
      ...(input.intakeMethod !== undefined ? { intakeMethod: input.intakeMethod } : {}),
      ...(input.actorId !== undefined ? { capturedBy: input.actorId } : {})
    });

    const ext = input.mimeType === 'text/plain' ? 'txt' : 'md';
    const blobKey =
      effectiveScope.kind === 'initiative'
        ? `products/${effectiveScope.productId}/initiatives/${effectiveScope.initiativeId}/sources/${input.sourceId}/${newRevisionId}.${ext}`
        : `products/${effectiveScope.productId}/sources/${input.sourceId}/${newRevisionId}.${ext}`;
    await this.objectStore.putObject(blobKey, input.markdownText, {
      contentType: input.mimeType ?? 'text/markdown',
      contentHash
    });

    const locatorIndex = deriveLocatorIndex(input.markdownText);
    const record: SourceRevisionRecord = Object.freeze({
      sourceType: input.sourceType,
      revision: sourceRevision,
      rawText: input.markdownText,
      locatorIndex: Object.freeze(locatorIndex)
    });

    // Write revision file exclusively (wx)
    const revisionFilePath = resolveStorePath(
      this.baseDir,
      'source-revisions',
      `${newRevisionId}.json`
    );
    await writeJsonExclusive(revisionFilePath, { ...record, payloadRef: blobKey });

    // Update source index atomically (preserving existing mutable metadata on revision append)
    const isInitial = sourceIndex.revisionIds.length === 0;
    const updatedSourceIndex: SourceIndexData = {
      latestRevisionId: newRevisionId,
      activeRevisionId: newRevisionId,
      revisionIds: [...sourceIndex.revisionIds, newRevisionId],
      scope: effectiveScope,
      sourceType: sourceIndex.sourceType ?? input.sourceType,
      lifecycleState: sourceIndex.lifecycleState ?? 'ACTIVE',
      ...(isInitial
        ? {
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.category !== undefined ? { category: input.category } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            createdAt: capturedAt,
            ...(input.actorId !== undefined ? { createdBy: input.actorId } : {}),
            updatedAt: capturedAt,
            ...(input.actorId !== undefined ? { updatedBy: input.actorId } : {})
          }
        : {
            ...(sourceIndex.title !== undefined ? { title: sourceIndex.title } : {}),
            ...(sourceIndex.category !== undefined ? { category: sourceIndex.category } : {}),
            ...(sourceIndex.description !== undefined
              ? { description: sourceIndex.description }
              : {}),
            ...(sourceIndex.createdAt !== undefined ? { createdAt: sourceIndex.createdAt } : {}),
            ...(sourceIndex.createdBy !== undefined ? { createdBy: sourceIndex.createdBy } : {}),
            updatedAt: capturedAt,
            ...(input.actorId !== undefined
              ? { updatedBy: input.actorId }
              : sourceIndex.updatedBy !== undefined
                ? { updatedBy: sourceIndex.updatedBy }
                : {})
          })
    };
    await writeJsonAtomic(sourceIndexPath, updatedSourceIndex);

    return record;
  }

  private async hydrateSourceRecordFromIndex(
    sourceId: SourceId,
    index: SourceIndexData
  ): Promise<SourceRecord> {
    const scope = index.scope ?? LEGACY_PRODUCT_SCOPE;
    let latestRevision: SourceRevision | undefined;
    if (index.latestRevisionId) {
      const latestRec = await this.getSourceRevision(
        createSourceRevisionId(index.latestRevisionId),
        scope
      );
      latestRevision = latestRec?.revision;
    }

    const activeRevisionId = index.activeRevisionId
      ? createSourceRevisionId(index.activeRevisionId)
      : latestRevision?.id;
    let activeRevision: SourceRevision | undefined = latestRevision;
    if (activeRevisionId && activeRevisionId !== latestRevision?.id) {
      const activeRec = await this.getSourceRevision(activeRevisionId, scope);
      activeRevision = activeRec?.revision ?? latestRevision;
    }

    return Object.freeze({
      id: sourceId,
      sourceType: index.sourceType ?? 'knowledge-document',
      scope,
      title: index.title ?? sourceId,
      category: index.category ?? 'other',
      ...(index.description !== undefined ? { description: index.description } : {}),
      lifecycleState: index.lifecycleState ?? 'ACTIVE',
      ...(activeRevisionId !== undefined ? { activeRevisionId } : {}),
      ...(index.archivedAt !== undefined ? { archivedAt: index.archivedAt } : {}),
      ...(index.archivedBy !== undefined ? { archivedBy: index.archivedBy } : {}),
      ...(index.archiveRationale !== undefined ? { archiveRationale: index.archiveRationale } : {}),
      ...(index.createdAt !== undefined ? { createdAt: index.createdAt } : {}),
      ...(index.createdBy !== undefined ? { createdBy: index.createdBy } : {}),
      ...(index.updatedAt !== undefined ? { updatedAt: index.updatedAt } : {}),
      ...(index.updatedBy !== undefined ? { updatedBy: index.updatedBy } : {}),
      revisionCount: index.revisionIds.length,
      ...(latestRevision !== undefined ? { latestRevision } : {}),
      ...(activeRevision !== undefined ? { activeRevision } : {})
    });
  }

  private async listAllSourceIndexes(): Promise<
    readonly { readonly sourceId: SourceId; readonly index: SourceIndexData }[]
  > {
    const dirPath = path.resolve(this.baseDir, 'source-index');
    let files: string[] = [];
    try {
      files = await fs.readdir(dirPath);
    } catch {
      return [];
    }
    const items: { readonly sourceId: SourceId; readonly index: SourceIndexData }[] = [];
    for (const file of files) {
      if (!file.endsWith('.json')) {
        continue;
      }
      const sourceId = createSourceId(file.slice(0, -5));
      const index = await readJson<SourceIndexData>(path.join(dirPath, file));
      if (index) {
        items.push({ sourceId, index });
      }
    }
    return items;
  }

  async getSource(sourceId: SourceId, productId: ProductId): Promise<SourceRecord | undefined> {
    assertSafeIdentifier(sourceId, 'sourceId');
    assertSafeIdentifier(productId, 'productId');
    const sourceIndexPath = resolveStorePath(this.baseDir, 'source-index', `${sourceId}.json`);
    const index = await readJson<SourceIndexData>(sourceIndexPath);
    if (!index) {
      return undefined;
    }
    const scope = index.scope ?? LEGACY_PRODUCT_SCOPE;
    if (scope.productId !== productId) {
      return undefined;
    }
    return this.hydrateSourceRecordFromIndex(sourceId, index);
  }

  async getSourceForScope(
    sourceId: SourceId,
    scope: PlanningScope
  ): Promise<SourceRecord | undefined> {
    assertSafeIdentifier(sourceId, 'sourceId');
    const validatedScope = validatePlanningScope(scope);
    const sourceIndexPath = resolveStorePath(this.baseDir, 'source-index', `${sourceId}.json`);
    const index = await readJson<SourceIndexData>(sourceIndexPath);
    if (!index) {
      return undefined;
    }
    const recordScope = index.scope ?? LEGACY_PRODUCT_SCOPE;
    if (!isPlanningScopeVisible(recordScope, validatedScope)) {
      return undefined;
    }
    return this.hydrateSourceRecordFromIndex(sourceId, index);
  }

  async listSourcesInProduct(
    productId: ProductId,
    filter?: ListSourcesInProductFilter
  ): Promise<readonly SourceRecord[]> {
    assertSafeIdentifier(productId, 'productId');
    const all = await this.listAllSourceIndexes();
    const matched: SourceRecord[] = [];
    for (const { sourceId, index } of all) {
      const scope = index.scope ?? LEGACY_PRODUCT_SCOPE;
      if (scope.productId !== productId) {
        continue;
      }
      if (filter?.scopeKind !== undefined && scope.kind !== filter.scopeKind) {
        continue;
      }
      if (
        filter?.initiativeId !== undefined &&
        (scope.kind !== 'initiative' || scope.initiativeId !== filter.initiativeId)
      ) {
        continue;
      }
      const category = index.category ?? 'other';
      if (filter?.category !== undefined && category !== filter.category) {
        continue;
      }
      if (filter?.includeArchived === false && index.lifecycleState === 'ARCHIVED') {
        continue;
      }
      matched.push(await this.hydrateSourceRecordFromIndex(sourceId, index));
    }
    matched.sort((a, b) => {
      const aTime = a.createdAt ?? '';
      const bTime = b.createdAt ?? '';
      if (aTime !== bTime) {
        return bTime.localeCompare(aTime);
      }
      return a.id.localeCompare(b.id);
    });
    return Object.freeze(matched);
  }

  async listSourcesForScope(
    scope: PlanningScope,
    filter?: { readonly category?: SourceCategory; readonly includeArchived?: boolean }
  ): Promise<readonly SourceRecord[]> {
    const validatedScope = validatePlanningScope(scope);
    const all = await this.listAllSourceIndexes();
    const matched: SourceRecord[] = [];
    for (const { sourceId, index } of all) {
      const recordScope = index.scope ?? LEGACY_PRODUCT_SCOPE;
      if (!isPlanningScopeVisible(recordScope, validatedScope)) {
        continue;
      }
      const category = index.category ?? 'other';
      if (filter?.category !== undefined && category !== filter.category) {
        continue;
      }
      if (filter?.includeArchived === false && index.lifecycleState === 'ARCHIVED') {
        continue;
      }
      matched.push(await this.hydrateSourceRecordFromIndex(sourceId, index));
    }
    matched.sort((a, b) => {
      const aTime = a.createdAt ?? '';
      const bTime = b.createdAt ?? '';
      if (aTime !== bTime) {
        return bTime.localeCompare(aTime);
      }
      return a.id.localeCompare(b.id);
    });
    return Object.freeze(matched);
  }

  async updateSourceMetadata(input: UpdateSourceMetadataInput): Promise<SourceRecord> {
    assertSafeIdentifier(input.sourceId, 'sourceId');
    assertSafeIdentifier(input.productId, 'productId');
    const sourceIndexPath = resolveStorePath(
      this.baseDir,
      'source-index',
      `${input.sourceId}.json`
    );
    const index = await readJson<SourceIndexData>(sourceIndexPath);
    if (!index || (index.scope ?? LEGACY_PRODUCT_SCOPE).productId !== input.productId) {
      throw new Error(`Source '${input.sourceId}' not found in product '${input.productId}'`);
    }
    if (index.lifecycleState === 'ARCHIVED') {
      throw new ArchivedSourceMutationError(input.sourceId, 'update metadata');
    }

    const nextDescription =
      input.description === null
        ? undefined
        : input.description !== undefined
          ? input.description
          : index.description;

    const updated: SourceIndexData = {
      ...index,
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(nextDescription !== undefined ? { description: nextDescription } : {}),
      updatedAt: input.updatedAt,
      updatedBy: input.updatedBy
    };
    if (input.description === null) {
      delete updated.description;
    }

    await writeJsonAtomic(sourceIndexPath, updated);
    return this.hydrateSourceRecordFromIndex(input.sourceId, updated);
  }

  async setActiveSourceRevision(input: SetActiveSourceRevisionInput): Promise<SourceRecord> {
    assertSafeIdentifier(input.sourceId, 'sourceId');
    assertSafeIdentifier(input.productId, 'productId');
    assertSafeIdentifier(input.revisionId, 'revisionId');
    const sourceIndexPath = resolveStorePath(
      this.baseDir,
      'source-index',
      `${input.sourceId}.json`
    );
    const index = await readJson<SourceIndexData>(sourceIndexPath);
    if (!index || (index.scope ?? LEGACY_PRODUCT_SCOPE).productId !== input.productId) {
      throw new Error(`Source '${input.sourceId}' not found in product '${input.productId}'`);
    }
    if (index.lifecycleState === 'ARCHIVED') {
      throw new ArchivedSourceMutationError(input.sourceId, 'change active revision');
    }
    if (!index.revisionIds.includes(input.revisionId)) {
      throw new InvalidSourceSupersessionError(
        `Revision '${input.revisionId}' does not belong to source '${input.sourceId}' in product '${input.productId}'`
      );
    }

    const updated: SourceIndexData = {
      ...index,
      activeRevisionId: input.revisionId,
      updatedAt: input.updatedAt,
      updatedBy: input.updatedBy
    };
    await writeJsonAtomic(sourceIndexPath, updated);
    return this.hydrateSourceRecordFromIndex(input.sourceId, updated);
  }

  async archiveSource(input: ArchiveSourceInput): Promise<SourceRecord> {
    assertSafeIdentifier(input.sourceId, 'sourceId');
    assertSafeIdentifier(input.productId, 'productId');
    const rationale = validateSourceArchiveRationale(input.rationale);
    const sourceIndexPath = resolveStorePath(
      this.baseDir,
      'source-index',
      `${input.sourceId}.json`
    );
    const index = await readJson<SourceIndexData>(sourceIndexPath);
    if (!index || (index.scope ?? LEGACY_PRODUCT_SCOPE).productId !== input.productId) {
      throw new Error(`Source '${input.sourceId}' not found in product '${input.productId}'`);
    }
    if (index.lifecycleState === 'ARCHIVED') {
      throw new ArchivedSourceMutationError(input.sourceId, 'archive');
    }

    const updated: SourceIndexData = {
      ...index,
      lifecycleState: 'ARCHIVED',
      archivedAt: input.archivedAt,
      archivedBy: input.archivedBy,
      archiveRationale: rationale,
      updatedAt: input.archivedAt,
      updatedBy: input.archivedBy
    };
    await writeJsonAtomic(sourceIndexPath, updated);
    return this.hydrateSourceRecordFromIndex(input.sourceId, updated);
  }

  async countSourcesInProduct(productId: ProductId): Promise<number> {
    assertSafeIdentifier(productId, 'productId');
    const all = await this.listAllSourceIndexes();
    return all.filter(({ index }) => (index.scope ?? LEGACY_PRODUCT_SCOPE).productId === productId)
      .length;
  }

  async getSourceRevision(
    id: SourceRevisionId,
    scope?: PlanningScope
  ): Promise<SourceRevisionRecord | undefined> {
    assertSafeIdentifier(id, 'sourceRevisionId');
    const queryScope = resolveEffectivePlanningScope(scope, 'initiative');
    const filePath = resolveStorePath(this.baseDir, 'source-revisions', `${id}.json`);
    const raw = await readJson<SourceRevisionRecord & { payloadRef?: string }>(filePath);
    if (!raw) {
      return undefined;
    }

    const recordScope = raw.revision.scope ?? LEGACY_PRODUCT_SCOPE;
    if (!isPlanningScopeVisible(recordScope, queryScope)) {
      return undefined;
    }

    let rawText = raw.rawText ?? '';
    if (!rawText && raw.payloadRef) {
      const blob = await this.objectStore.getObjectString(raw.payloadRef);
      if (blob) {
        rawText = blob;
      }
    }

    return Object.freeze({
      sourceType: (raw as { sourceType?: SourceType }).sourceType,
      revision: createSourceRevision({
        id: createSourceRevisionId(raw.revision.id),
        sourceId: createSourceId(raw.revision.sourceId),
        revision: raw.revision.revision,
        contentHash: raw.revision.contentHash,
        capturedAt: raw.revision.capturedAt,
        verifiedAt: raw.revision.verifiedAt,
        supersedes: raw.revision.supersedes
          ? createSourceRevisionId(raw.revision.supersedes)
          : undefined,
        scope: recordScope,
        ...(raw.revision.originalFilename !== undefined
          ? { originalFilename: raw.revision.originalFilename }
          : {}),
        ...(raw.revision.mimeType !== undefined ? { mimeType: raw.revision.mimeType } : {}),
        ...(raw.revision.byteCount !== undefined ? { byteCount: raw.revision.byteCount } : {}),
        ...(raw.revision.intakeMethod !== undefined
          ? { intakeMethod: raw.revision.intakeMethod }
          : {}),
        ...(raw.revision.capturedBy !== undefined ? { capturedBy: raw.revision.capturedBy } : {})
      }),
      rawText,
      locatorIndex: Object.freeze(
        raw.locatorIndex.map((entry) =>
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
    scope?: PlanningScope
  ): Promise<readonly SourceRevision[]> {
    assertSafeIdentifier(sourceId, 'sourceId');
    const sourceIndexPath = resolveStorePath(this.baseDir, 'source-index', `${sourceId}.json`);
    const sourceIndex = await readJson<SourceIndexData>(sourceIndexPath);
    if (!sourceIndex?.revisionIds) {
      return Object.freeze([]);
    }

    const result: SourceRevision[] = [];
    for (const revId of sourceIndex.revisionIds) {
      const rec = await this.getSourceRevision(createSourceRevisionId(revId), scope);
      if (rec) {
        result.push(rec.revision);
      }
    }
    return Object.freeze(result);
  }

  async getLatestSourceRevision(
    sourceId: SourceId,
    scope?: PlanningScope
  ): Promise<SourceRevisionRecord | undefined> {
    assertSafeIdentifier(sourceId, 'sourceId');
    const sourceIndexPath = resolveStorePath(this.baseDir, 'source-index', `${sourceId}.json`);
    const sourceIndex = await readJson<SourceIndexData>(sourceIndexPath);
    if (!sourceIndex?.latestRevisionId) {
      return undefined;
    }
    return this.getSourceRevision(createSourceRevisionId(sourceIndex.latestRevisionId), scope);
  }

  async resolveLocator(
    sourceRevisionId: SourceRevisionId,
    locator: EvidenceLocator | string,
    scope?: PlanningScope
  ): Promise<LocatorIndexEntry | undefined> {
    assertSafeIdentifier(sourceRevisionId, 'sourceRevisionId');
    const record = await this.getSourceRevision(sourceRevisionId, scope);
    if (!record) {
      return undefined;
    }
    return record.locatorIndex.find((e) => e.locator === locator);
  }

  async saveRequirementRevision(revision: RequirementRevision): Promise<void> {
    assertSafeIdentifier(revision.id, 'requirementRevisionId');
    assertSafeIdentifier(revision.requirementId, 'requirementId');
    const effectiveScope = resolveEffectiveInitiativeScope(revision.scope);

    return this.acquireEntityLock(getRequirementLockKey(revision.requirementId), async () => {
      const filePath = resolveStorePath(
        this.baseDir,
        'requirement-revisions',
        `${revision.id}.json`
      );
      const indexPath = resolveStorePath(
        this.baseDir,
        'requirement-index',
        `${revision.requirementId}.json`
      );
      const previousIndexData = await readJson<RequirementIndexData & { scope?: InitiativeScope }>(
        indexPath
      );

      if (previousIndexData && previousIndexData.revisionIds.length > 0) {
        const existingScope = previousIndexData.scope ?? LEGACY_INITIATIVE_SCOPE;
        if (!isInitiativeScopeMatch(existingScope, effectiveScope)) {
          throw new CrossScopeOwnershipError(
            `Requirement '${revision.requirementId}' belongs to '${existingScope.productId}/${existingScope.initiativeId}', not '${effectiveScope.productId}/${effectiveScope.initiativeId}'`
          );
        }
      }

      const toPersist = {
        ...revision,
        scope: effectiveScope
      };

      let revWritten = false;
      let indexWritten = false;
      try {
        await writeJsonExclusive(filePath, toPersist);
        revWritten = true;

        const existingRevisionIds = previousIndexData?.revisionIds ?? [];
        const newRevisionIds = existingRevisionIds.includes(revision.id)
          ? existingRevisionIds
          : [...existingRevisionIds, revision.id];

        await writeJsonAtomic(indexPath, {
          latestRevisionId: revision.id,
          revisionIds: newRevisionIds,
          scope: effectiveScope
        });
        indexWritten = true;
      } catch (err) {
        if (revWritten) {
          await fs.rm(filePath, { force: true }).catch(() => {});
        }
        if (indexWritten) {
          if (previousIndexData) {
            await writeJsonAtomic(indexPath, previousIndexData).catch(() => {});
          } else {
            await fs.rm(indexPath, { force: true }).catch(() => {});
          }
        }
        throw err;
      }
    });
  }

  async getRequirementRevision(
    id: RequirementRevisionId,
    scope?: InitiativeScope
  ): Promise<RequirementRevision | undefined> {
    assertSafeIdentifier(id, 'requirementRevisionId');
    const queryScope = resolveEffectiveInitiativeScope(scope);
    const filePath = resolveStorePath(this.baseDir, 'requirement-revisions', `${id}.json`);
    const raw = await readJson<RequirementRevision>(filePath);
    if (!raw) {
      return undefined;
    }

    const recordScope = raw.scope ?? LEGACY_INITIATIVE_SCOPE;
    if (!isInitiativeScopeMatch(recordScope, queryScope)) {
      return undefined;
    }

    return createRequirementRevision({
      id: createRequirementRevisionId(raw.id),
      requirementId: createRequirementId(raw.requirementId),
      revision: raw.revision,
      statement: raw.statement,
      category: raw.category,
      origin: raw.origin,
      ...(raw.evidenceBasis !== undefined ? { evidenceBasis: raw.evidenceBasis } : {}),
      reviewState: raw.reviewState,
      resolutionState: raw.resolutionState,
      evidence: (raw.evidence ?? []).map((e) => ({
        sourceRevisionId: createSourceRevisionId(e.sourceRevisionId),
        locator: createEvidenceLocator(e.locator)
      })),
      rationale: raw.rationale,
      actorId: raw.actorId ? createActorId(raw.actorId) : undefined,
      baselineId: raw.baselineId ? createRequirementsBaselineId(raw.baselineId) : undefined,
      originatingProjectionId: raw.originatingProjectionId,
      affectedActors: raw.affectedActors?.map((a) => createActorId(a)),
      dependencies: raw.dependencies?.map((d) => createRequirementId(d)),
      supersedes: raw.supersedes ? createRequirementRevisionId(raw.supersedes) : undefined,
      scope: recordScope
    });
  }

  async listRequirementRevisions(
    requirementId: RequirementId,
    scope?: InitiativeScope
  ): Promise<readonly RequirementRevision[]> {
    assertSafeIdentifier(requirementId, 'requirementId');
    const indexPath = resolveStorePath(this.baseDir, 'requirement-index', `${requirementId}.json`);
    const indexData = await readJson<RequirementIndexData>(indexPath);
    if (!indexData?.revisionIds) {
      return Object.freeze([]);
    }

    const result: RequirementRevision[] = [];
    for (const id of indexData.revisionIds) {
      const rev = await this.getRequirementRevision(createRequirementRevisionId(id), scope);
      if (rev) {
        result.push(rev);
      }
    }
    return Object.freeze(result);
  }

  async listRequirementIds(scope?: InitiativeScope): Promise<readonly RequirementId[]> {
    const queryScope = resolveEffectiveInitiativeScope(scope);
    const dirPath = path.resolve(this.baseDir, 'requirement-index');
    try {
      const files = await fs.readdir(dirPath);
      const jsonFiles = files.filter((f) => f.endsWith('.json')).sort();
      const result: RequirementId[] = [];
      for (const file of jsonFiles) {
        const rawId = file.replace(/\.json$/, '');
        assertSafeIdentifier(rawId, 'requirementId');
        const indexData = await readJson<RequirementIndexData & { scope?: InitiativeScope }>(
          path.resolve(dirPath, file)
        );
        if (!indexData) continue;
        const recScope = indexData.scope ?? LEGACY_INITIATIVE_SCOPE;
        if (isInitiativeScopeMatch(recScope, queryScope)) {
          result.push(createRequirementId(rawId));
        }
      }
      return Object.freeze(result);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return Object.freeze([]);
      }
      throw err;
    }
  }

  async saveCandidateFinding(finding: CandidateFinding): Promise<void> {
    assertSafeIdentifier(finding.id, 'findingId');
    if (finding.disposition !== 'OPEN') {
      throw new Error(
        `Cannot create candidate finding directly with non-OPEN disposition: '${finding.disposition}'. Initial findings must be created with disposition 'OPEN'.`
      );
    }
    const effectiveScope = resolveEffectiveInitiativeScope(finding.scope);
    const filePath = resolveStorePath(this.baseDir, 'findings', `${finding.id}.json`);
    await writeJsonExclusive(filePath, { ...finding, scope: effectiveScope });
  }

  async getCandidateFinding(
    id: FindingId,
    scope?: InitiativeScope
  ): Promise<CandidateFinding | undefined> {
    assertSafeIdentifier(id, 'findingId');
    const queryScope = resolveEffectiveInitiativeScope(scope);
    const filePath = resolveStorePath(this.baseDir, 'findings', `${id}.json`);
    const raw = await readJson<CandidateFinding>(filePath);
    if (!raw) {
      return undefined;
    }

    const recordScope = raw.scope ?? LEGACY_INITIATIVE_SCOPE;
    if (!isInitiativeScopeMatch(recordScope, queryScope)) {
      return undefined;
    }

    return createCandidateFinding({
      id: createFindingId(raw.id),
      type: raw.type,
      affectedRequirementRevisions: raw.affectedRequirementRevisions?.map((r) =>
        createRequirementRevisionId(r)
      ),
      evidence: (raw.evidence ?? []).map((e) => ({
        sourceRevisionId: createSourceRevisionId(e.sourceRevisionId),
        locator: createEvidenceLocator(e.locator)
      })),
      discoveredBy: raw.discoveredBy,
      disposition: raw.disposition,
      rationale: raw.rationale,
      actorId: raw.actorId ? createActorId(raw.actorId) : undefined,
      baselineId: raw.baselineId ? createRequirementsBaselineId(raw.baselineId) : undefined,
      originatingProjectionId: raw.originatingProjectionId,
      severity: raw.severity,
      impact: raw.impact,
      missingEvidence: raw.missingEvidence,
      stableKey: raw.stableKey,
      inputDigest: raw.inputDigest,
      priorityRank: raw.priorityRank,
      analysisSource: raw.analysisSource,
      supersedesFindingId: raw.supersedesFindingId
        ? createFindingId(raw.supersedesFindingId)
        : undefined,
      supersededByFindingId: raw.supersededByFindingId
        ? createFindingId(raw.supersededByFindingId)
        : undefined,
      scope: recordScope
    });
  }

  async listCandidateFindings(scope?: InitiativeScope): Promise<readonly CandidateFinding[]> {
    const dirPath = path.resolve(this.baseDir, 'findings');
    try {
      const files = await fs.readdir(dirPath);
      const jsonFiles = files.filter((f) => f.endsWith('.json')).sort();
      const result: CandidateFinding[] = [];
      for (const file of jsonFiles) {
        const rawId = file.replace(/\.json$/, '');
        assertSafeIdentifier(rawId, 'findingId');
        const findingId = createFindingId(rawId);
        const finding = await this.getCandidateFinding(findingId, scope);
        if (finding) {
          result.push(finding);
        }
      }
      return Object.freeze(result);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return Object.freeze([]);
      }
      throw err;
    }
  }

  private async validateFindingRecord(
    record: FindingReconciliationRecord,
    finding: CandidateFinding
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
      effectiveScope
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

  private async validateRequirementRecord(
    record: RequirementReconciliationRecord,
    rev: RequirementRevision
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

    // F-59f39ea7: Boundary invariant checks against referenced revision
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
      effectiveScope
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

    // Check resolution continuity independently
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
        // First resolution-bearing record for this requirement
        const sourceRev = rev.supersedes
          ? await this.getRequirementRevision(rev.supersedes, effectiveScope)
          : rev;
        if (sourceRev && record.previousResolutionState !== sourceRev.resolutionState) {
          throw new Error(
            `Resolution transition continuity broken for requirement '${record.entityId}': expected initial previousResolutionState '${sourceRev.resolutionState}', got '${record.previousResolutionState}'`
          );
        }
      }
    }
  }

  async appendReconciliationRecord(record: ReconciliationRecord): Promise<void> {
    if (typeof record.rationale !== 'string' || record.rationale.trim().length === 0) {
      throw new Error('Reconciliation record rationale must be a non-empty string');
    }
    assertSafeIdentifier(record.id, 'reconciliationRecordId');
    const effectiveScope = resolveEffectiveInitiativeScope(record.scope);

    if (record.entityType === 'finding') {
      assertSafeIdentifier(record.entityId, 'findingId');
      const finding = await this.getCandidateFinding(record.entityId, effectiveScope);
      if (!finding) {
        throw new Error(`Referenced finding '${record.entityId}' does not exist`);
      }
      await this.validateFindingRecord(record, finding);

      const filePath = resolveStorePath(
        this.baseDir,
        path.join('reconciliation', 'finding'),
        `${record.entityId}.jsonl`
      );
      await appendJsonLine(filePath, { ...record, scope: effectiveScope });
    } else if (record.entityType === 'requirement') {
      assertSafeIdentifier(record.entityId, 'requirementId');
      assertSafeIdentifier(record.requirementRevisionId, 'requirementRevisionId');

      const rev = await this.getRequirementRevision(record.requirementRevisionId, effectiveScope);
      if (!rev) {
        throw new Error(
          `Referenced requirement revision '${record.requirementRevisionId}' does not exist`
        );
      }
      await this.validateRequirementRecord(record, rev);

      const filePath = resolveStorePath(
        this.baseDir,
        path.join('reconciliation', 'requirement'),
        `${record.entityId}.jsonl`
      );
      await appendJsonLine(filePath, { ...record, scope: effectiveScope });
    } else {
      throw new Error(`Unsupported entityType: '${(record as { entityType: string }).entityType}'`);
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

    return this.acquireEntityLock(finding.id, async () => {
      const current = await this.getCandidateFinding(finding.id, effectiveScope);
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

      // Immutability checks: only disposition and rationale may change during transition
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

      await this.validateFindingRecord(record, current);

      const findingFilePath = resolveStorePath(this.baseDir, 'findings', `${finding.id}.json`);
      const auditFilePath = resolveStorePath(
        this.baseDir,
        path.join('reconciliation', 'finding'),
        `${finding.id}.jsonl`
      );

      const previousFindingData = await readJson<CandidateFinding>(findingFilePath);
      const previousAuditContent = await this.readRawFileIfExists(auditFilePath);

      let findingWritten = false;
      let auditWritten = false;

      try {
        await writeJsonAtomic(findingFilePath, { ...finding, scope: effectiveScope });
        findingWritten = true;

        await appendJsonLine(auditFilePath, { ...record, scope: effectiveScope });
        auditWritten = true;
      } catch (err) {
        if (findingWritten && previousFindingData) {
          await writeJsonAtomic(findingFilePath, previousFindingData).catch(() => {});
        }
        if (auditWritten && previousAuditContent !== undefined) {
          await fs.writeFile(auditFilePath, previousAuditContent, 'utf8').catch(() => {});
        }
        throw err;
      }
    });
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

    return this.acquireEntityLock(getRequirementLockKey(successor.requirementId), async () => {
      const indexPath = resolveStorePath(
        this.baseDir,
        'requirement-index',
        `${successor.requirementId}.json`
      );
      const previousIndexData = await readJson<RequirementIndexData & { scope?: InitiativeScope }>(
        indexPath
      );
      if (previousIndexData && previousIndexData.revisionIds.length > 0) {
        const existingScope = previousIndexData.scope ?? LEGACY_INITIATIVE_SCOPE;
        if (!isInitiativeScopeMatch(existingScope, effectiveScope)) {
          throw new CrossScopeOwnershipError(
            `Requirement '${successor.requirementId}' belongs to '${existingScope.productId}/${existingScope.initiativeId}', not '${effectiveScope.productId}/${effectiveScope.initiativeId}'`
          );
        }
      }

      const revisions = await this.listRequirementRevisions(
        successor.requirementId,
        effectiveScope
      );
      const latest = revisions.length > 0 ? revisions[revisions.length - 1] : undefined;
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

      await this.validateRequirementRecord(record, successor);

      const revFilePath = resolveStorePath(
        this.baseDir,
        'requirement-revisions',
        `${successor.id}.json`
      );
      const auditFilePath = resolveStorePath(
        this.baseDir,
        path.join('reconciliation', 'requirement'),
        `${successor.requirementId}.jsonl`
      );

      const previousAuditContent = await this.readRawFileIfExists(auditFilePath);

      let revWritten = false;
      let indexWritten = false;
      let auditWritten = false;

      try {
        await writeJsonExclusive(revFilePath, { ...successor, scope: effectiveScope });
        revWritten = true;

        const newRevisionIds = [...(previousIndexData?.revisionIds ?? []), successor.id];
        await writeJsonAtomic(indexPath, {
          latestRevisionId: successor.id,
          revisionIds: newRevisionIds,
          scope: effectiveScope
        });
        indexWritten = true;

        await appendJsonLine(auditFilePath, { ...record, scope: effectiveScope });
        auditWritten = true;
      } catch (err) {
        if (revWritten) {
          await fs.rm(revFilePath, { force: true }).catch(() => {});
        }
        if (indexWritten) {
          if (previousIndexData) {
            await writeJsonAtomic(indexPath, previousIndexData).catch(() => {});
          } else {
            await fs.rm(indexPath, { force: true }).catch(() => {});
          }
        }
        if (auditWritten && previousAuditContent !== undefined) {
          await fs.writeFile(auditFilePath, previousAuditContent, 'utf8').catch(() => {});
        }
        throw err;
      }
    });
  }

  async listReconciliationRecords(
    entityType: 'finding',
    entityId: FindingId,
    scope?: InitiativeScope
  ): Promise<readonly FindingReconciliationRecord[]>;
  async listReconciliationRecords(
    entityType: 'requirement',
    entityId: RequirementId,
    scope?: InitiativeScope
  ): Promise<readonly RequirementReconciliationRecord[]>;
  async listReconciliationRecords(
    entityType: 'finding' | 'requirement',
    entityId: FindingId | RequirementId,
    scope?: InitiativeScope
  ): Promise<readonly ReconciliationRecord[]>;
  async listReconciliationRecords(
    entityType: 'finding' | 'requirement',
    entityId: FindingId | RequirementId,
    scope?: InitiativeScope
  ): Promise<readonly ReconciliationRecord[]> {
    assertSafeIdentifier(entityId, entityType === 'finding' ? 'findingId' : 'requirementId');
    const queryScope = resolveEffectiveInitiativeScope(scope);
    const filePath = resolveStorePath(
      this.baseDir,
      path.join('reconciliation', entityType),
      `${entityId}.jsonl`
    );
    const lines = await readJsonLines<ReconciliationRecord>(filePath);
    return Object.freeze(
      lines
        .filter((l) => isInitiativeScopeMatch(l.scope ?? LEGACY_INITIATIVE_SCOPE, queryScope))
        .map((l) => ({ ...l, scope: l.scope ?? LEGACY_INITIATIVE_SCOPE }))
    );
  }

  async listAllReconciliationRecords(
    scope?: InitiativeScope
  ): Promise<readonly ReconciliationRecord[]> {
    const queryScope = resolveEffectiveInitiativeScope(scope);
    const results: ReconciliationRecord[] = [];
    const baseReconciliationDir = path.resolve(this.baseDir, 'reconciliation');

    for (const entityType of ['finding', 'requirement'] as const) {
      const subDir = path.resolve(baseReconciliationDir, entityType);
      try {
        const files = await fs.readdir(subDir);
        for (const file of files) {
          if (file.endsWith('.jsonl')) {
            const rawId = file.replace(/\.jsonl$/, '');
            assertSafeIdentifier(rawId, entityType === 'finding' ? 'findingId' : 'requirementId');
            const lines = await readJsonLines<ReconciliationRecord>(path.join(subDir, file));
            for (const l of lines) {
              const recScope = l.scope ?? LEGACY_INITIATIVE_SCOPE;
              if (isInitiativeScopeMatch(recScope, queryScope)) {
                results.push({ ...l, scope: recScope });
              }
            }
          }
        }
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
          throw err;
        }
      }
    }

    results.sort((a, b) => {
      const cmp = a.recordedAt.localeCompare(b.recordedAt);
      if (cmp !== 0) return cmp;
      return a.id.localeCompare(b.id);
    });

    return Object.freeze(results);
  }

  async saveRequirementsBaselineConditional(
    baseline: RequirementsBaseline,
    expectedLatestRevisionIds: readonly RequirementRevisionId[],
    expectedLatestPolicyConstraintRevisionIds?: readonly PolicyConstraintRevisionId[]
  ): Promise<void> {
    assertSafeIdentifier(baseline.id, 'baselineId');

    // Manifest equality enforcement: baseline manifest must match expectations exactly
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

    const effectiveScope = resolveEffectiveInitiativeScope(baseline.scope);
    const reqMap = new Map<RequirementId, RequirementRevisionId>();
    for (const rawRevId of expectedLatestRevisionIds) {
      const expectedRevId = createRequirementRevisionId(rawRevId);
      assertSafeIdentifier(expectedRevId, 'requirementRevisionId');
      const rev = await this.getRequirementRevision(expectedRevId, effectiveScope);
      if (!rev) {
        const unscopedPath = resolveStorePath(
          this.baseDir,
          'requirement-revisions',
          `${expectedRevId}.json`
        );
        const raw = await readJson<RequirementRevision>(unscopedPath);
        if (raw) {
          throw new CrossScopeOwnershipError(
            `Requirement revision '${expectedRevId}' does not belong to scope '${effectiveScope.productId}/${effectiveScope.initiativeId}'`
          );
        }
        throw new UnknownRequirementRevisionError(expectedRevId);
      }
      const existing = reqMap.get(rev.requirementId);
      if (existing && existing !== expectedRevId) {
        throw new StaleRevisionTargetError(expectedRevId, existing);
      }
      reqMap.set(rev.requirementId, expectedRevId);
    }

    const polMap = new Map<PolicyConstraintId, PolicyConstraintRevisionId>();
    for (const rawPolId of expectedLatestPolicyConstraintRevisionIds ?? []) {
      const expectedPolRevId = createPolicyConstraintRevisionId(rawPolId);
      assertSafeIdentifier(expectedPolRevId, 'policyConstraintRevisionId');
      const polRev = await this.getPolicyConstraintRevision(expectedPolRevId, effectiveScope);
      if (!polRev) {
        const unscopedPath = resolveStorePath(
          this.baseDir,
          'policy-constraint-revisions',
          `${expectedPolRevId}.json`
        );
        const raw = await readJson<PolicyConstraintRevision>(unscopedPath);
        if (raw) {
          throw new CrossScopeOwnershipError(
            `Policy constraint revision '${expectedPolRevId}' is not visible to scope '${effectiveScope.productId}/${effectiveScope.initiativeId}'`
          );
        }
        throw new UnknownPolicyConstraintRevisionError(expectedPolRevId);
      }
      const existing = polMap.get(polRev.policyConstraintId);
      if (existing && existing !== expectedPolRevId) {
        throw new StaleRevisionTargetError(expectedPolRevId, existing);
      }
      polMap.set(polRev.policyConstraintId, expectedPolRevId);
    }

    const sortedRequirementIds = Array.from(reqMap.keys()).sort();
    const sortedPolicyIds = Array.from(polMap.keys()).sort();

    const lockKeys = [
      ...sortedRequirementIds.map((id) => getRequirementLockKey(id)),
      ...sortedPolicyIds.map((id) => getPolicyConstraintLockKey(id))
    ].sort();

    return this.acquireLocks(lockKeys, async () => {
      for (const reqId of sortedRequirementIds) {
        const expectedRevId = reqMap.get(reqId)!;
        const allRevisions = await this.listRequirementRevisions(reqId, effectiveScope);
        const latest = allRevisions.length > 0 ? allRevisions[allRevisions.length - 1] : undefined;
        if (!latest || latest.id !== expectedRevId) {
          throw new StaleRevisionTargetError(expectedRevId, latest?.id ?? 'none');
        }
      }

      for (const polId of sortedPolicyIds) {
        const expectedRevId = polMap.get(polId)!;
        const allRevisions = await this.listPolicyConstraintRevisions(polId, effectiveScope);
        const latest = allRevisions.length > 0 ? allRevisions[allRevisions.length - 1] : undefined;
        if (!latest || latest.id !== expectedRevId) {
          throw new StaleRevisionTargetError(expectedRevId, latest?.id ?? 'none');
        }
      }

      // Check open blocking findings against revision lineage closure
      const allFindings = await this.listCandidateFindings(effectiveScope);
      const openFindings = allFindings.filter((f) => isBlockingCandidateFinding(f));
      if (openFindings.length > 0) {
        const closure = new Set<string>();
        for (const revId of expectedLatestRevisionIds) {
          closure.add(revId);
          let curr: string | undefined = revId;
          while (curr) {
            const rev = await this.getRequirementRevision(
              createRequirementRevisionId(curr),
              effectiveScope
            );
            curr = rev?.supersedes;
            if (curr) {
              if (closure.has(curr)) break;
              closure.add(curr);
            }
          }
        }

        const includeScopeWideBlockers = !isLegacyScope(effectiveScope);
        const blockingMatches: BlockingFindingMatch[] = [];
        for (const f of openFindings) {
          if (includeScopeWideBlockers && f.affectedRequirementRevisions.length === 0) {
            blockingMatches.push({
              ...f,
              finding: f
            });
            continue;
          }
          for (const aff of f.affectedRequirementRevisions) {
            if (closure.has(aff)) {
              blockingMatches.push({
                ...f,
                finding: f,
                affectedRevisionId: aff,
                matchedRevisionId: aff,
                proposedRevisionId: aff
              });
              break;
            }
          }
        }

        if (blockingMatches.length > 0) {
          throw new BlockedByOpenFindingsError(blockingMatches);
        }
      }

      if (baseline.supersedesBaselineId !== undefined) {
        const pred = await this.getRequirementsBaseline(
          baseline.supersedesBaselineId,
          effectiveScope
        );
        if (!pred) {
          throw new UnknownRequirementsBaselineError(baseline.supersedesBaselineId);
        }
      }

      const filePath = resolveStorePath(this.baseDir, 'baselines', `${baseline.id}.json`);
      await writeJsonExclusive(filePath, { ...baseline, scope: effectiveScope });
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
    const effectiveScope = resolveEffectiveInitiativeScope(baseline.scope);
    if (baseline.supersedesBaselineId !== undefined) {
      const pred = await this.getRequirementsBaseline(
        baseline.supersedesBaselineId,
        effectiveScope
      );
      if (!pred) {
        throw new UnknownRequirementsBaselineError(baseline.supersedesBaselineId);
      }
    }
    const filePath = resolveStorePath(this.baseDir, 'baselines', `${baseline.id}.json`);
    await writeJsonExclusive(filePath, { ...baseline, scope: effectiveScope });
  }

  async getRequirementsBaseline(
    id: RequirementsBaselineId,
    scope?: InitiativeScope
  ): Promise<RequirementsBaseline | undefined> {
    assertSafeIdentifier(id, 'baselineId');
    const queryScope = resolveEffectiveInitiativeScope(scope);
    const filePath = resolveStorePath(this.baseDir, 'baselines', `${id}.json`);
    interface RawBaseline {
      readonly id: string;
      readonly requirementRevisions: readonly string[];
      readonly policyConstraintRevisions?: readonly string[];
      readonly createdAt: string;
      readonly createdBy: string;
      readonly scope?: InitiativeScope;
      readonly supersedesBaselineId?: string;
      readonly supersessionRationale?: string;
      readonly contextManifestId?: string;
      readonly contextManifestHash?: string;
      readonly pinnedDesignRevisions?: readonly BaselinePinnedDesignRevision[];
      readonly sessionId?: string;
    }
    const raw = await readJson<RawBaseline>(filePath);
    if (!raw) {
      return undefined;
    }
    const recordScope = raw.scope ?? LEGACY_INITIATIVE_SCOPE;
    if (!isInitiativeScopeMatch(recordScope, queryScope)) {
      return undefined;
    }

    return Object.freeze({
      id: createRequirementsBaselineId(raw.id),
      requirementRevisions: Object.freeze(
        raw.requirementRevisions.map((r: string) => createRequirementRevisionId(r))
      ),
      policyConstraintRevisions: Object.freeze(
        (raw.policyConstraintRevisions ?? []).map((p: string) =>
          createPolicyConstraintRevisionId(p)
        )
      ),
      createdAt: createInstant(raw.createdAt),
      createdBy: createReviewerId(raw.createdBy),
      scope: recordScope,
      ...(raw.supersedesBaselineId
        ? { supersedesBaselineId: createRequirementsBaselineId(raw.supersedesBaselineId) }
        : {}),
      ...(raw.supersessionRationale ? { supersessionRationale: raw.supersessionRationale } : {}),
      ...(raw.contextManifestId
        ? { contextManifestId: createContextManifestId(raw.contextManifestId) }
        : {}),
      ...(raw.contextManifestHash ? { contextManifestHash: raw.contextManifestHash } : {}),
      ...(raw.pinnedDesignRevisions !== undefined
        ? {
            pinnedDesignRevisions: Object.freeze(
              raw.pinnedDesignRevisions.map((d) => Object.freeze(d))
            )
          }
        : {}),
      ...(raw.sessionId ? { sessionId: createDiscoverySessionId(raw.sessionId) } : {})
    });
  }

  async savePolicyConstraintRevision(revision: PolicyConstraintRevision): Promise<void> {
    assertSafeIdentifier(revision.id, 'policyConstraintRevisionId');
    assertSafeIdentifier(revision.policyConstraintId, 'policyConstraintId');
    const effectiveScope = resolveEffectivePlanningScope(revision.scope, 'product');

    return this.acquireEntityLock(
      getPolicyConstraintLockKey(revision.policyConstraintId),
      async () => {
        const filePath = resolveStorePath(
          this.baseDir,
          'policy-constraint-revisions',
          `${revision.id}.json`
        );
        const indexPath = resolveStorePath(
          this.baseDir,
          'policy-constraint-index',
          `${revision.policyConstraintId}.json`
        );
        const previousIndexData = await readJson<
          PolicyConstraintIndexData & { scope?: PlanningScope }
        >(indexPath);

        if (previousIndexData && previousIndexData.revisionIds.length > 0) {
          const existingScope = previousIndexData.scope ?? LEGACY_PRODUCT_SCOPE;
          if (
            existingScope.productId !== effectiveScope.productId ||
            existingScope.kind !== effectiveScope.kind ||
            (existingScope.kind === 'initiative' &&
              effectiveScope.kind === 'initiative' &&
              existingScope.initiativeId !== effectiveScope.initiativeId)
          ) {
            throw new CrossScopeOwnershipError(
              `Policy constraint '${revision.policyConstraintId}' already belongs to a different scope ('${existingScope.productId}')`
            );
          }
        }

        if (revision.supersedes !== undefined) {
          if (!previousIndexData || previousIndexData.latestRevisionId !== revision.supersedes) {
            throw new StaleRevisionTargetError(
              revision.supersedes,
              previousIndexData?.latestRevisionId ?? 'none'
            );
          }
        } else if (
          previousIndexData &&
          previousIndexData.latestRevisionId !== undefined &&
          previousIndexData.latestRevisionId !== revision.id
        ) {
          throw new StaleRevisionTargetError(revision.id, previousIndexData.latestRevisionId);
        }

        let revWritten = false;
        let indexWritten = false;
        try {
          await writeJsonExclusive(filePath, { ...revision, scope: effectiveScope });
          revWritten = true;

          const existingRevisionIds = previousIndexData?.revisionIds ?? [];
          const newRevisionIds = existingRevisionIds.includes(revision.id)
            ? existingRevisionIds
            : [...existingRevisionIds, revision.id];

          await writeJsonAtomic(indexPath, {
            latestRevisionId: revision.id,
            revisionIds: newRevisionIds,
            scope: effectiveScope
          });
          indexWritten = true;
        } catch (err) {
          if (revWritten) {
            await fs.rm(filePath, { force: true }).catch(() => {});
          }
          if (indexWritten) {
            if (previousIndexData) {
              await writeJsonAtomic(indexPath, previousIndexData).catch(() => {});
            } else {
              await fs.rm(indexPath, { force: true }).catch(() => {});
            }
          }
          throw err;
        }
      }
    );
  }

  async getPolicyConstraintRevision(
    id: PolicyConstraintRevisionId,
    scope?: PlanningScope
  ): Promise<PolicyConstraintRevision | undefined> {
    assertSafeIdentifier(id, 'policyConstraintRevisionId');
    const queryScope = resolveEffectivePlanningScope(scope, 'initiative');
    const filePath = resolveStorePath(this.baseDir, 'policy-constraint-revisions', `${id}.json`);
    const raw = await readJson<PolicyConstraintRevision>(filePath);
    if (!raw) {
      return undefined;
    }

    const recordScope = raw.scope ?? LEGACY_PRODUCT_SCOPE;
    if (!isPlanningScopeVisible(recordScope, queryScope)) {
      return undefined;
    }

    return createPolicyConstraintRevision({
      id: createPolicyConstraintRevisionId(raw.id),
      policyConstraintId: createPolicyConstraintId(raw.policyConstraintId),
      revision: raw.revision,
      statement: raw.statement,
      authorityReference: raw.authorityReference,
      state: raw.state,
      createdAt: createInstant(raw.createdAt),
      createdBy: raw.createdBy,
      supersedes: raw.supersedes ? createPolicyConstraintRevisionId(raw.supersedes) : undefined,
      scope: recordScope
    });
  }

  async listPolicyConstraintRevisions(
    policyConstraintId: PolicyConstraintId,
    scope?: PlanningScope
  ): Promise<readonly PolicyConstraintRevision[]> {
    assertSafeIdentifier(policyConstraintId, 'policyConstraintId');
    const indexPath = resolveStorePath(
      this.baseDir,
      'policy-constraint-index',
      `${policyConstraintId}.json`
    );
    const index = await readJson<PolicyConstraintIndexData>(indexPath);
    if (!index?.revisionIds) {
      return Object.freeze([]);
    }

    const results: PolicyConstraintRevision[] = [];
    for (const revId of index.revisionIds) {
      const rev = await this.getPolicyConstraintRevision(
        createPolicyConstraintRevisionId(revId),
        scope
      );
      if (rev) {
        results.push(rev);
      }
    }
    return Object.freeze(results);
  }

  async listPolicyConstraintIds(scope?: PlanningScope): Promise<readonly PolicyConstraintId[]> {
    const queryScope = resolveEffectivePlanningScope(scope, 'initiative');
    const dirPath = path.resolve(this.baseDir, 'policy-constraint-index');
    try {
      const files = await fs.readdir(dirPath);
      const ids: PolicyConstraintId[] = [];
      for (const f of files) {
        if (!f.endsWith('.json')) continue;
        const indexData = await readJson<PolicyConstraintIndexData & { scope?: PlanningScope }>(
          path.resolve(dirPath, f)
        );
        if (!indexData) continue;
        const recScope = indexData.scope ?? LEGACY_PRODUCT_SCOPE;
        if (isPlanningScopeVisible(recScope, queryScope)) {
          ids.push(createPolicyConstraintId(f.replace(/\.json$/, '')));
        }
      }
      ids.sort();
      return Object.freeze(ids);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return Object.freeze([]);
      }
      throw err;
    }
  }

  async saveEngineeringDecision(decision: EngineeringDecision): Promise<void> {
    assertSafeIdentifier(decision.id, 'engineeringDecisionId');
    assertSafeIdentifier(decision.baselineId, 'baselineId');
    const effectiveScope = resolveEffectiveInitiativeScope(decision.scope);
    const filePath = resolveStorePath(this.baseDir, 'engineering-decisions', `${decision.id}.json`);
    await writeJsonExclusive(filePath, { ...decision, scope: effectiveScope });
  }

  async updateEngineeringDecision(
    decision: EngineeringDecision,
    expectedCurrentState?: EngineeringDecisionState
  ): Promise<void> {
    assertSafeIdentifier(decision.id, 'engineeringDecisionId');
    const effectiveScope = resolveEffectiveInitiativeScope(decision.scope);
    return this.acquireEntityLock(getEngineeringDecisionLockKey(decision.id), async () => {
      const filePath = resolveStorePath(
        this.baseDir,
        'engineering-decisions',
        `${decision.id}.json`
      );
      const existing = await readJson<EngineeringDecision>(filePath);
      if (
        !existing ||
        !isInitiativeScopeMatch(existing.scope ?? LEGACY_INITIATIVE_SCOPE, effectiveScope)
      ) {
        throw new UnknownEngineeringDecisionError(decision.id);
      }
      if (expectedCurrentState !== undefined && existing.state !== expectedCurrentState) {
        throw new InvalidEngineeringDecisionStateError(
          `Conflict updating engineering decision '${decision.id}': expected state '${expectedCurrentState}', current state is '${existing.state}'`
        );
      }
      await writeJsonAtomic(filePath, { ...decision, scope: effectiveScope });
    });
  }

  async getEngineeringDecision(
    id: EngineeringDecisionId,
    scope?: InitiativeScope
  ): Promise<EngineeringDecision | undefined> {
    assertSafeIdentifier(id, 'engineeringDecisionId');
    const queryScope = resolveEffectiveInitiativeScope(scope);
    const filePath = resolveStorePath(this.baseDir, 'engineering-decisions', `${id}.json`);
    const raw = await readJson<EngineeringDecision>(filePath);
    if (!raw) {
      return undefined;
    }
    const recordScope = raw.scope ?? LEGACY_INITIATIVE_SCOPE;
    if (!isInitiativeScopeMatch(recordScope, queryScope)) {
      return undefined;
    }

    return createEngineeringDecision({
      id: createEngineeringDecisionId(raw.id),
      baselineId: createRequirementsBaselineId(raw.baselineId),
      statement: raw.statement,
      rationale: raw.rationale,
      requirementRevisionIds: (raw.requirementRevisionIds ?? []).map((r) =>
        createRequirementRevisionId(r)
      ),
      policyConstraintRevisionIds: (raw.policyConstraintRevisionIds ?? []).map((p) =>
        createPolicyConstraintRevisionId(p)
      ),
      state: raw.state,
      createdAt: createInstant(raw.createdAt),
      createdBy: raw.createdBy,
      acceptedBy: raw.acceptedBy ? createReviewerId(raw.acceptedBy) : undefined,
      acceptedAt: raw.acceptedAt ? createInstant(raw.acceptedAt) : undefined,
      supersedes: raw.supersedes ? createEngineeringDecisionId(raw.supersedes) : undefined,
      transitionRationale: raw.transitionRationale,
      scope: recordScope
    });
  }

  async listEngineeringDecisions(filter?: {
    baselineId?: RequirementsBaselineId;
    state?: EngineeringDecisionState;
    scope?: InitiativeScope;
  }): Promise<readonly EngineeringDecision[]> {
    const dirPath = path.resolve(this.baseDir, 'engineering-decisions');
    try {
      const files = await fs.readdir(dirPath);
      const jsonFiles = files.filter((f) => f.endsWith('.json')).sort();
      const results: EngineeringDecision[] = [];

      for (const file of jsonFiles) {
        const rawId = file.replace(/\.json$/, '');
        assertSafeIdentifier(rawId, 'engineeringDecisionId');
        const decision = await this.getEngineeringDecision(
          createEngineeringDecisionId(rawId),
          filter?.scope
        );
        if (!decision) continue;

        if (filter?.baselineId && decision.baselineId !== filter.baselineId) {
          continue;
        }
        if (filter?.state && decision.state !== filter.state) {
          continue;
        }
        results.push(decision);
      }

      results.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return Object.freeze(results);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return Object.freeze([]);
      }
      throw err;
    }
  }

  async listRequirementsBaselines(
    scope?: InitiativeScope
  ): Promise<readonly RequirementsBaseline[]> {
    const dirPath = path.resolve(this.baseDir, 'baselines');
    try {
      const files = await fs.readdir(dirPath);
      const jsonFiles = files.filter((f) => f.endsWith('.json')).sort();
      const results: RequirementsBaseline[] = [];
      for (const file of jsonFiles) {
        const rawId = file.replace(/\.json$/, '');
        assertSafeIdentifier(rawId, 'baselineId');
        const baseline = await this.getRequirementsBaseline(
          createRequirementsBaselineId(rawId),
          scope
        );
        if (baseline) {
          results.push(baseline);
        }
      }
      results.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return Object.freeze(results);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return Object.freeze([]);
      }
      throw err;
    }
  }

  async saveEvaluationRun(run: EvaluationRunRecord): Promise<void> {
    assertSafeIdentifier(run.id, 'runId');
    const validated = EvaluationRunRecordSchema.parse(run);
    const filePath = resolveStorePath(this.baseDir, 'evaluation-runs', `${run.id}.json`);
    await writeJsonExclusive(filePath, validated);
  }

  async getEvaluationRun(id: string): Promise<EvaluationRunRecord | undefined> {
    assertSafeIdentifier(id, 'runId');
    const filePath = resolveStorePath(this.baseDir, 'evaluation-runs', `${id}.json`);
    const raw = await readJson<unknown>(filePath);
    if (!raw) {
      return undefined;
    }

    const validated = EvaluationRunRecordSchema.parse(raw);
    return Object.freeze({
      id: validated.id,
      corpusVersion: validated.corpusVersion,
      executedAt: createInstant(validated.executedAt),
      fixtureResults: Object.freeze(validated.fixtureResults),
      report: Object.freeze(validated.report)
    });
  }

  async listEvaluationRuns(): Promise<readonly EvaluationRunRecord[]> {
    const dirPath = path.resolve(this.baseDir, 'evaluation-runs');
    try {
      const files = await fs.readdir(dirPath);
      const jsonFiles = files.filter((f) => f.endsWith('.json')).sort();
      const result: EvaluationRunRecord[] = [];
      for (const file of jsonFiles) {
        const rawId = file.replace(/\.json$/, '');
        assertSafeIdentifier(rawId, 'runId');
        const run = await this.getEvaluationRun(rawId);
        if (run) {
          result.push(run);
        }
      }
      result.sort((a, b) => a.executedAt.localeCompare(b.executedAt));
      return Object.freeze(result);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return Object.freeze([]);
      }
      throw err;
    }
  }

  async saveProjectionRecord(projection: ProjectionRecord): Promise<void> {
    assertSafeIdentifier(projection.id, 'projectionId');
    assertSafeIdentifier(projection.baselineId, 'baselineId');
    const effectiveScope = resolveEffectiveInitiativeScope(projection.scope);
    const filePath = resolveStorePath(this.baseDir, 'projections', `${projection.id}.json`);
    await writeJsonExclusive(filePath, {
      ...projection,
      version: projection.version ?? 1,
      scope: effectiveScope
    });
  }

  async updateProjectionRecord(
    projection: ProjectionRecord,
    expectedVersion?: number
  ): Promise<void> {
    assertSafeIdentifier(projection.id, 'projectionId');
    assertSafeIdentifier(projection.baselineId, 'baselineId');
    const effectiveScope = resolveEffectiveInitiativeScope(projection.scope);
    const filePath = resolveStorePath(this.baseDir, 'projections', `${projection.id}.json`);

    const existing = await this.getProjectionRecord(projection.id, effectiveScope);
    if (!existing) {
      throw new Error(`Projection '${projection.id}' not found`);
    }

    const expVer = expectedVersion ?? projection.version;
    if (expVer !== undefined && existing.version !== undefined && existing.version !== expVer) {
      throw new OptimisticConcurrencyConflictError(
        `Concurrency conflict updating projection '${projection.id}': expected version ${expVer}, found ${existing.version}`
      );
    }

    const nextVersion = (existing.version ?? 1) + 1;
    await writeJsonAtomic(filePath, {
      ...projection,
      version: nextVersion,
      scope: effectiveScope
    });
  }

  async getProjectionRecord(
    id: string,
    scope?: InitiativeScope
  ): Promise<ProjectionRecord | undefined> {
    assertSafeIdentifier(id, 'projectionId');
    const queryScope = resolveEffectiveInitiativeScope(scope);
    const filePath = resolveStorePath(this.baseDir, 'projections', `${id}.json`);
    const record = await readJson<ProjectionRecord>(filePath);
    if (!record) {
      return undefined;
    }
    const recordScope = record.scope ?? LEGACY_INITIATIVE_SCOPE;
    if (!isInitiativeScopeMatch(recordScope, queryScope)) {
      return undefined;
    }
    return Object.freeze({
      ...record,
      version: record.version ?? 1,
      scope: recordScope
    });
  }

  async listProjectionRecords(
    baselineId?: RequirementsBaselineId,
    scope?: InitiativeScope
  ): Promise<readonly ProjectionRecord[]> {
    const dirPath = path.resolve(this.baseDir, 'projections');
    try {
      const files = await fs.readdir(dirPath);
      const jsonFiles = files.filter((f) => f.endsWith('.json')).sort();
      const result: ProjectionRecord[] = [];
      for (const file of jsonFiles) {
        const rawId = file.replace(/\.json$/, '');
        assertSafeIdentifier(rawId, 'projectionId');
        const proj = await this.getProjectionRecord(rawId, scope);
        if (proj) {
          if (!baselineId || proj.baselineId === baselineId) {
            result.push(proj);
          }
        }
      }
      return Object.freeze(result);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return Object.freeze([]);
      }
      throw err;
    }
  }

  async saveStory(story: StoryRecord): Promise<void> {
    assertSafeIdentifier(story.id, 'storyId');
    assertSafeIdentifier(story.baselineId, 'baselineId');
    const effectiveScope = resolveEffectiveInitiativeScope(story.scope);
    const filePath = resolveStorePath(this.baseDir, 'stories', `${story.id}.json`);
    await writeJsonExclusive(filePath, {
      ...story,
      version: story.version ?? 1,
      scope: effectiveScope
    });
  }

  async updateStory(story: StoryRecord, expectedVersion?: number): Promise<void> {
    assertSafeIdentifier(story.id, 'storyId');
    assertSafeIdentifier(story.baselineId, 'baselineId');
    const effectiveScope = resolveEffectiveInitiativeScope(story.scope);
    const filePath = resolveStorePath(this.baseDir, 'stories', `${story.id}.json`);

    const existing = await this.getStory(story.id, effectiveScope);
    if (!existing) {
      throw new Error(`Story '${story.id}' not found`);
    }

    const expVer = expectedVersion ?? story.version;
    if (expVer !== undefined && existing.version !== undefined && existing.version !== expVer) {
      throw new OptimisticConcurrencyConflictError(
        `Concurrency conflict updating story '${story.id}': expected version ${expVer}, found ${existing.version}`
      );
    }

    const nextVersion = (existing.version ?? 1) + 1;
    await writeJsonAtomic(filePath, {
      ...story,
      version: nextVersion,
      scope: effectiveScope
    });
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
    if (!isInitiativeScopeMatch(storyScope, projScope)) {
      throw new CrossScopeOwnershipError(
        `Story '${story.id}' scope does not match projection '${projection.id}' scope`
      );
    }

    const existingStory = await this.getStory(story.id, storyScope);
    if (!existingStory) {
      throw new Error(`Story '${story.id}' not found`);
    }
    const expStoryVer = options?.expectedStoryVersion ?? story.version;
    if (
      expStoryVer !== undefined &&
      existingStory.version !== undefined &&
      existingStory.version !== expStoryVer
    ) {
      throw new OptimisticConcurrencyConflictError(
        `Concurrency conflict updating story '${story.id}': expected version ${expStoryVer}, found ${existingStory.version}`
      );
    }

    const existingProj = await this.getProjectionRecord(projection.id, projScope);
    if (!existingProj) {
      throw new Error(`Projection '${projection.id}' not found`);
    }
    const expProjVer = options?.expectedProjectionVersion ?? projection.version;
    if (
      expProjVer !== undefined &&
      existingProj.version !== undefined &&
      existingProj.version !== expProjVer
    ) {
      throw new OptimisticConcurrencyConflictError(
        `Concurrency conflict updating projection '${projection.id}': expected version ${expProjVer}, found ${existingProj.version}`
      );
    }

    const nextStoryVersion = (existingStory.version ?? 1) + 1;
    const nextProjVersion = (existingProj.version ?? 1) + 1;

    const storyPath = resolveStorePath(this.baseDir, 'stories', `${story.id}.json`);
    const projectionPath = resolveStorePath(this.baseDir, 'projections', `${projection.id}.json`);

    // Backup original contents if they exist for rollback
    const originalStoryRaw = await fs.readFile(storyPath, 'utf8').catch(() => null);
    const originalProjectionRaw = await fs.readFile(projectionPath, 'utf8').catch(() => null);

    let storyWritten = false;
    try {
      await writeJsonAtomic(storyPath, {
        ...story,
        version: nextStoryVersion,
        scope: storyScope
      });
      storyWritten = true;
      await writeJsonAtomic(projectionPath, {
        ...projection,
        version: nextProjVersion,
        scope: projScope
      });
    } catch (err) {
      if (storyWritten) {
        if (originalStoryRaw !== null) {
          await fs.writeFile(storyPath, originalStoryRaw, 'utf8').catch(() => {});
        } else {
          await fs.unlink(storyPath).catch(() => {});
        }
      }
      if (originalProjectionRaw !== null) {
        await fs.writeFile(projectionPath, originalProjectionRaw, 'utf8').catch(() => {});
      }
      throw err;
    }
  }

  async promoteStorySetAtomic(
    params: PromoteStorySetAtomicInput
  ): Promise<PromoteStorySetAtomicResult> {
    assertSafeIdentifier(params.baselineId, 'baselineId');
    const effectiveScope = resolveEffectiveInitiativeScope(params.scope);

    return this.acquireFileLock(getBaselineLockKey(params.baselineId, params.scope), async () => {
      const snapshots = new Map<string, string | null>();
      const createdPaths: string[] = [];
      const promotedStoryIds: StoryId[] = [];
      const promotedStorySnapshots: PromotedStorySnapshot[] = [];
      let createdCount = 0;
      let updatedCount = 0;
      let noopCount = 0;

      const snapshotPath = async (filePath: string) => {
        if (!snapshots.has(filePath)) {
          const existing = await fs.readFile(filePath, 'utf8').catch(() => null);
          snapshots.set(filePath, existing);
        }
      };

      try {
        for (const item of params.items) {
          const { story, projection, mode } = item;
          assertSafeIdentifier(story.id, 'storyId');
          assertSafeIdentifier(story.baselineId, 'baselineId');
          assertSafeIdentifier(projection.id, 'projectionId');
          assertSafeIdentifier(projection.baselineId, 'baselineId');

          const storyScope = resolveEffectiveInitiativeScope(story.scope ?? params.scope);
          const projScope = resolveEffectiveInitiativeScope(projection.scope ?? params.scope);
          if (
            !isInitiativeScopeMatch(storyScope, effectiveScope) ||
            !isInitiativeScopeMatch(projScope, effectiveScope)
          ) {
            throw new CrossScopeOwnershipError(
              `Story '${story.id}' or projection '${projection.id}' scope does not match promotion scope`
            );
          }

          promotedStoryIds.push(story.id);
          if (mode === 'noop') {
            const existingStory = await this.getStory(story.id, storyScope);
            promotedStorySnapshots.push(
              Object.freeze({
                storyId: story.id,
                version: existingStory?.version ?? story.version ?? 1,
                normativeContentHash:
                  existingStory?.normativeContentHash ?? story.normativeContentHash ?? ''
              })
            );
            noopCount++;
            continue;
          }

          const storyPath = resolveStorePath(this.baseDir, 'stories', `${story.id}.json`);
          const projectionPath = resolveStorePath(
            this.baseDir,
            'projections',
            `${projection.id}.json`
          );

          await snapshotPath(storyPath);
          await snapshotPath(projectionPath);

          if (mode === 'create') {
            const existingStory = await this.getStory(story.id, storyScope);
            if (existingStory) {
              throw new OptimisticConcurrencyConflictError(
                `Story '${story.id}' already exists during create promotion`
              );
            }
            const existingProj = await this.getProjectionRecord(projection.id, projScope);
            if (existingProj) {
              throw new OptimisticConcurrencyConflictError(
                `Projection '${projection.id}' already exists during create promotion`
              );
            }

            await writeJsonAtomic(projectionPath, {
              ...projection,
              version: 1,
              scope: projScope
            });
            createdPaths.push(projectionPath);
            await writeJsonAtomic(storyPath, {
              ...story,
              version: 1,
              scope: storyScope
            });
            createdPaths.push(storyPath);
            promotedStorySnapshots.push(
              Object.freeze({
                storyId: story.id,
                version: 1,
                normativeContentHash: story.normativeContentHash ?? ''
              })
            );
            createdCount++;
          } else {
            const existingStory = await this.getStory(story.id, storyScope);
            if (!existingStory) {
              throw new Error(`Story '${story.id}' not found during update promotion`);
            }
            const expStoryVer = item.expectedStoryVersion ?? story.version;
            if (
              expStoryVer !== undefined &&
              existingStory.version !== undefined &&
              existingStory.version !== expStoryVer
            ) {
              throw new OptimisticConcurrencyConflictError(
                `Concurrency conflict updating story '${story.id}': expected version ${expStoryVer}, found ${existingStory.version}`
              );
            }

            const existingProj = await this.getProjectionRecord(projection.id, projScope);
            if (!existingProj) {
              throw new Error(`Projection '${projection.id}' not found during update promotion`);
            }
            const expProjVer = item.expectedProjectionVersion ?? projection.version;
            if (
              expProjVer !== undefined &&
              existingProj.version !== undefined &&
              existingProj.version !== expProjVer
            ) {
              throw new OptimisticConcurrencyConflictError(
                `Concurrency conflict updating projection '${projection.id}': expected version ${expProjVer}, found ${existingProj.version}`
              );
            }

            await writeJsonAtomic(projectionPath, {
              ...projection,
              version: (existingProj.version ?? 1) + 1,
              scope: projScope
            });
            const nextStoryVersion = (existingStory.version ?? 1) + 1;
            await writeJsonAtomic(storyPath, {
              ...story,
              version: nextStoryVersion,
              scope: storyScope
            });
            promotedStorySnapshots.push(
              Object.freeze({
                storyId: story.id,
                version: nextStoryVersion,
                normativeContentHash: story.normativeContentHash ?? ''
              })
            );
            updatedCount++;
          }
        }

        return {
          promotedStoryIds,
          promotedStorySnapshots: Object.freeze(promotedStorySnapshots),
          createdCount,
          updatedCount,
          noopCount
        };
      } catch (err) {
        // Rollback all overwritten files and remove newly created files
        for (const [filePath, originalRaw] of snapshots.entries()) {
          if (originalRaw !== null) {
            await fs.writeFile(filePath, originalRaw, 'utf8').catch(() => {});
          }
        }
        for (const createdPath of createdPaths) {
          await fs.unlink(createdPath).catch(() => {});
        }
        throw err;
      }
    });
  }

  async getStory(id: StoryId, scope?: InitiativeScope): Promise<StoryRecord | undefined> {
    assertSafeIdentifier(id, 'storyId');
    const queryScope = resolveEffectiveInitiativeScope(scope);
    const filePath = resolveStorePath(this.baseDir, 'stories', `${id}.json`);
    const record = await readJson<StoryRecord>(filePath);
    if (!record) {
      return undefined;
    }
    const recordScope = record.scope ?? LEGACY_INITIATIVE_SCOPE;
    if (!isInitiativeScopeMatch(recordScope, queryScope)) {
      return undefined;
    }
    return Object.freeze({
      ...record,
      version: record.version ?? 1,
      requirementRevisionIds: Object.freeze(record.requirementRevisionIds),
      policyConstraintRevisionIds: record.policyConstraintRevisionIds
        ? Object.freeze(record.policyConstraintRevisionIds)
        : undefined,
      scenarios: Object.freeze(
        record.scenarios.map((s) =>
          Object.freeze({
            ...s,
            requirementRevisionIds: Object.freeze(s.requirementRevisionIds),
            policyConstraintRevisionIds: s.policyConstraintRevisionIds
              ? Object.freeze(s.policyConstraintRevisionIds)
              : undefined,
            steps: Object.freeze(s.steps.map((st) => Object.freeze(st)))
          })
        )
      ),
      acceptanceCriteria: Object.freeze(record.acceptanceCriteria),
      dependencies: record.dependencies ? Object.freeze(record.dependencies) : undefined,
      ...(record.richSpecification
        ? { richSpecification: Object.freeze(record.richSpecification) }
        : {}),
      ...(record.normativeContentHash ? { normativeContentHash: record.normativeContentHash } : {}),
      scope: recordScope
    });
  }

  async saveStoryRevision(revision: StoryRevisionRecord): Promise<void> {
    assertSafeIdentifier(revision.storyId, 'storyId');
    const effectiveScope = resolveEffectiveInitiativeScope(revision.scope);
    const filePath = resolveStorePath(this.baseDir, 'story_revisions', `${revision.storyId}.json`);
    const existing = (await readJson<StoryRevisionRecord[]>(filePath)) ?? [];
    const alreadyExists = existing.some(
      (r) =>
        r.version === revision.version &&
        isInitiativeScopeMatch(r.scope ?? LEGACY_INITIATIVE_SCOPE, effectiveScope)
    );
    if (alreadyExists) {
      return;
    }
    const next = [...existing, { ...revision, scope: effectiveScope }];
    await writeJsonAtomic(filePath, next);
  }

  async listStoryRevisions(
    storyId: StoryId,
    scope?: InitiativeScope
  ): Promise<readonly StoryRevisionRecord[]> {
    assertSafeIdentifier(storyId, 'storyId');
    const queryScope = resolveEffectiveInitiativeScope(scope);
    const filePath = resolveStorePath(this.baseDir, 'story_revisions', `${storyId}.json`);
    const existing = (await readJson<StoryRevisionRecord[]>(filePath)) ?? [];
    return Object.freeze(
      existing
        .filter((r) => isInitiativeScopeMatch(r.scope ?? LEGACY_INITIATIVE_SCOPE, queryScope))
        .sort((a, b) => b.version - a.version)
        .map((r) => Object.freeze({ ...r, snapshot: Object.freeze(r.snapshot) }))
    );
  }

  async listStories(
    baselineId?: RequirementsBaselineId,
    scope?: InitiativeScope
  ): Promise<readonly StoryRecord[]> {
    const dirPath = path.resolve(this.baseDir, 'stories');
    try {
      const files = await fs.readdir(dirPath);
      const jsonFiles = files.filter((f) => f.endsWith('.json')).sort();
      const result: StoryRecord[] = [];
      for (const file of jsonFiles) {
        const rawId = file.replace(/\.json$/, '');
        assertSafeIdentifier(rawId, 'storyId');
        const storyId = createStoryId(rawId);
        const story = await this.getStory(storyId, scope);
        if (story) {
          if (!baselineId || story.baselineId === baselineId) {
            result.push(story);
          }
        }
      }
      result.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return Object.freeze(result);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return Object.freeze([]);
      }
      throw err;
    }
  }

  async withBaselineLock<T>(
    baselineId: RequirementsBaselineId,
    action: () => Promise<T>,
    scope?: InitiativeScope
  ): Promise<T> {
    assertSafeIdentifier(baselineId, 'baselineId');
    return this.acquireFileLock(getBaselineLockKey(baselineId, scope), action);
  }

  async saveValidationRun(run: ValidationRunRecord): Promise<void> {
    assertSafeIdentifier(run.id, 'runId');
    assertSafeIdentifier(run.candidateSha, 'candidateSha');
    const validated = ValidationRunRecordDtoSchema.parse(run);
    const filePath = resolveStorePath(this.baseDir, 'validation-runs', `${run.id}.json`);
    await writeJsonExclusive(filePath, validated);
  }

  async getValidationRun(id: ValidationRunId | string): Promise<ValidationRunRecord | undefined> {
    assertSafeIdentifier(id, 'runId');
    const filePath = resolveStorePath(this.baseDir, 'validation-runs', `${id}.json`);
    const raw = await readJson<unknown>(filePath);
    if (!raw) {
      return undefined;
    }
    const validated = ValidationRunRecordDtoSchema.parse(raw);
    return createValidationRunRecord({
      id: validated.id,
      candidateSha: validated.candidateSha,
      executedAt: createInstant(validated.executedAt),
      executedBy: validated.executedBy,
      phase: validated.phase,
      executionMode: validated.executionMode,
      provider: validated.provider,
      model: validated.model,
      artifacts: validated.artifacts,
      evidenceDigest: validated.evidenceDigest,
      proposedDisposition: validated.proposedDisposition,
      summary: validated.summary,
      payloadRef: validated.payloadRef
    });
  }

  async listValidationRuns(filter?: {
    candidateSha?: string;
  }): Promise<readonly ValidationRunRecord[]> {
    const dir = path.resolve(this.baseDir, 'validation-runs');
    try {
      const files = await fs.readdir(dir);
      const results: ValidationRunRecord[] = [];
      for (const file of files) {
        if (!file.endsWith('.json')) continue;
        const id = file.replace(/\.json$/, '');
        const run = await this.getValidationRun(id);
        if (run) {
          if (
            filter?.candidateSha &&
            run.candidateSha.toLowerCase() !== filter.candidateSha.toLowerCase()
          ) {
            continue;
          }
          results.push(run);
        }
      }
      results.sort((a, b) => b.executedAt.localeCompare(a.executedAt) || b.id.localeCompare(a.id));
      return Object.freeze(results);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return Object.freeze([]);
      }
      throw err;
    }
  }

  async getLatestValidationRun(candidateSha: string): Promise<ValidationRunRecord | undefined> {
    const runs = await this.listValidationRuns({ candidateSha });
    return runs.length > 0 ? runs[0] : undefined;
  }

  async saveGovernanceApproval(approval: CandidateApprovalRecord): Promise<void> {
    assertSafeIdentifier(approval.id, 'approvalId');
    assertSafeIdentifier(approval.candidateSha, 'candidateSha');

    return this.acquireFileLock(getCandidateApprovalLockKey(approval.candidateSha), async () => {
      if (approval.status === 'ACTIVE') {
        const activeExisting = await this.getActiveGovernanceApproval(approval.candidateSha);
        if (activeExisting) {
          throw new OptimisticConcurrencyConflictError(
            `Candidate '${approval.candidateSha}' already has an active governance approval '${activeExisting.id}'. Concurrent active approvals are forbidden.`
          );
        }
      }

      const validated = CandidateApprovalRecordDtoSchema.parse(approval);
      const filePath = resolveStorePath(
        this.baseDir,
        'governance-approvals',
        `${approval.id}.json`
      );
      await writeJsonExclusive(filePath, validated);
    });
  }

  async replaceGovernanceApproval(
    newApproval: CandidateApprovalRecord,
    expectedActiveApprovalId?: string
  ): Promise<void> {
    assertSafeIdentifier(newApproval.id, 'approvalId');
    assertSafeIdentifier(newApproval.candidateSha, 'candidateSha');

    return this.acquireFileLock(getCandidateApprovalLockKey(newApproval.candidateSha), async () => {
      const activeExisting = await this.getActiveGovernanceApproval(newApproval.candidateSha);

      if (expectedActiveApprovalId !== undefined) {
        if (!activeExisting || activeExisting.id !== expectedActiveApprovalId) {
          throw new OptimisticConcurrencyConflictError(
            `Governance approval replacement conflict for candidate '${newApproval.candidateSha}': expected active approval '${expectedActiveApprovalId}', but found '${activeExisting?.id ?? 'none'}'.`
          );
        }

        const supersededRecord = supersedeCandidateApprovalRecord(activeExisting);
        const existingPath = resolveStorePath(
          this.baseDir,
          'governance-approvals',
          `${activeExisting.id}.json`
        );
        const newPath = resolveStorePath(
          this.baseDir,
          'governance-approvals',
          `${newApproval.id}.json`
        );

        // Transition existing to SUPERSEDED atomically
        await writeJsonAtomic(
          existingPath,
          CandidateApprovalRecordDtoSchema.parse(supersededRecord)
        );
        try {
          await writeJsonExclusive(newPath, CandidateApprovalRecordDtoSchema.parse(newApproval));
        } catch (err) {
          // Rollback existing record to ACTIVE on failure
          await writeJsonAtomic(
            existingPath,
            CandidateApprovalRecordDtoSchema.parse(activeExisting)
          );
          throw err;
        }
      } else {
        if (activeExisting) {
          throw new OptimisticConcurrencyConflictError(
            `Candidate '${newApproval.candidateSha}' already has an active governance approval '${activeExisting.id}'. Concurrent active approvals are forbidden.`
          );
        }
        const newPath = resolveStorePath(
          this.baseDir,
          'governance-approvals',
          `${newApproval.id}.json`
        );
        await writeJsonExclusive(newPath, CandidateApprovalRecordDtoSchema.parse(newApproval));
      }
    });
  }

  async getGovernanceApproval(
    id: GovernanceApprovalId | string
  ): Promise<CandidateApprovalRecord | undefined> {
    assertSafeIdentifier(id, 'approvalId');
    const filePath = resolveStorePath(this.baseDir, 'governance-approvals', `${id}.json`);
    const raw = await readJson<unknown>(filePath);
    if (!raw) {
      return undefined;
    }
    const validated = CandidateApprovalRecordDtoSchema.parse(raw);
    if (validated.status === 'REVOKED') {
      const activeRecord = createCandidateApprovalRecord({
        id: validated.id,
        candidateSha: validated.candidateSha,
        validationRunId: validated.validationRunId,
        evidenceDigest: validated.evidenceDigest,
        decision: validated.decision,
        actor: {
          id: createActorId(validated.actor.id),
          name: validated.actor.name,
          email: validated.actor.email,
          actorType: 'human'
        },
        decidedAt: createInstant(validated.decidedAt),
        rationale: validated.rationale,
        supersedes: validated.supersedes
      });
      return revokeCandidateApprovalRecord(
        activeRecord,
        {
          id: createActorId(validated.revocation.revokedBy.id),
          name: validated.revocation.revokedBy.name,
          email: validated.revocation.revokedBy.email,
          actorType: 'human'
        },
        validated.revocation.rationale,
        createInstant(validated.revocation.revokedAt)
      );
    } else if (validated.status === 'SUPERSEDED') {
      const activeRecord = createCandidateApprovalRecord({
        id: validated.id,
        candidateSha: validated.candidateSha,
        validationRunId: validated.validationRunId,
        evidenceDigest: validated.evidenceDigest,
        decision: validated.decision,
        actor: {
          id: createActorId(validated.actor.id),
          name: validated.actor.name,
          email: validated.actor.email,
          actorType: 'human'
        },
        decidedAt: createInstant(validated.decidedAt),
        rationale: validated.rationale,
        supersedes: validated.supersedes
      });
      return supersedeCandidateApprovalRecord(activeRecord);
    } else {
      return createCandidateApprovalRecord({
        id: validated.id,
        candidateSha: validated.candidateSha,
        validationRunId: validated.validationRunId,
        evidenceDigest: validated.evidenceDigest,
        decision: validated.decision,
        actor: {
          id: createActorId(validated.actor.id),
          name: validated.actor.name,
          email: validated.actor.email,
          actorType: 'human'
        },
        decidedAt: createInstant(validated.decidedAt),
        rationale: validated.rationale,
        supersedes: validated.supersedes
      });
    }
  }

  async listGovernanceApprovals(filter?: {
    candidateSha?: string;
    validationRunId?: string;
  }): Promise<readonly CandidateApprovalRecord[]> {
    const dir = path.resolve(this.baseDir, 'governance-approvals');
    try {
      const files = await fs.readdir(dir);
      const results: CandidateApprovalRecord[] = [];
      for (const file of files) {
        if (!file.endsWith('.json')) continue;
        const id = file.replace(/\.json$/, '');
        const approval = await this.getGovernanceApproval(id);
        if (approval) {
          if (
            filter?.candidateSha &&
            approval.candidateSha.toLowerCase() !== filter.candidateSha.toLowerCase()
          ) {
            continue;
          }
          if (filter?.validationRunId && approval.validationRunId !== filter.validationRunId) {
            continue;
          }
          results.push(approval);
        }
      }
      results.sort((a, b) => b.decidedAt.localeCompare(a.decidedAt));
      return Object.freeze(results);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return Object.freeze([]);
      }
      throw err;
    }
  }

  async getActiveGovernanceApproval(
    candidateSha: string
  ): Promise<CandidateApprovalRecord | undefined> {
    const approvals = await this.listGovernanceApprovals({ candidateSha });
    return approvals.find((a) => a.status === 'ACTIVE');
  }

  async updateGovernanceApproval(
    approval: CandidateApprovalRecord,
    expectedCurrentStatus?: GovernanceApprovalStatus
  ): Promise<void> {
    assertSafeIdentifier(approval.id, 'approvalId');
    return this.acquireFileLock(getApprovalLockKey(approval.id), async () => {
      const filePath = resolveStorePath(
        this.baseDir,
        'governance-approvals',
        `${approval.id}.json`
      );
      const raw = await readJson<unknown>(filePath);
      if (!raw) {
        throw new UnknownGovernanceApprovalError(approval.id);
      }
      const existing = CandidateApprovalRecordDtoSchema.parse(raw);
      if (expectedCurrentStatus && existing.status !== expectedCurrentStatus) {
        throw new OptimisticConcurrencyConflictError(
          `Governance approval '${approval.id}' status conflict: expected '${expectedCurrentStatus}', but found '${existing.status}'.`
        );
      }
      const validated = CandidateApprovalRecordDtoSchema.parse(approval);
      await writeJsonAtomic(filePath, validated);
    });
  }

  async saveBacklogExportMapping(mapping: BacklogExportMapping): Promise<void> {
    assertSafeIdentifier(mapping.id, 'mappingId');
    assertSafeIdentifier(mapping.storyId, 'storyId');
    assertSafeIdentifier(mapping.baselineId, 'baselineId');
    const effectiveScope = resolveEffectiveInitiativeScope(mapping.scope);

    const lockKey = getBacklogMappingLockKey(
      `${effectiveScope.productId}:${effectiveScope.initiativeId}:${mapping.provider}:${mapping.externalContainer}:${mapping.storyId}`
    );
    return this.acquireFileLock(lockKey, async () => {
      const existing = await this.listBacklogExportMappings({
        provider: mapping.provider,
        externalContainer: mapping.externalContainer,
        storyId: mapping.storyId,
        scope: effectiveScope
      });
      if (existing.length > 0 && existing[0].id !== mapping.id) {
        throw new ImmutableRecordConflictError(
          resolveStorePath(this.baseDir, 'backlog-mappings', `${mapping.id}.json`),
          `Backlog export mapping already exists for provider '${mapping.provider}', container '${mapping.externalContainer}', story '${mapping.storyId}'`
        );
      }

      const filePath = resolveStorePath(this.baseDir, 'backlog-mappings', `${mapping.id}.json`);
      const payload: BacklogExportMappingDto & { scope: InitiativeScope } = {
        id: mapping.id,
        storyId: mapping.storyId,
        storyVersion: mapping.storyVersion ?? 1,
        exportVersion: mapping.exportVersion ?? 1,
        baselineId: mapping.baselineId,
        requirementRevisionIds: [...mapping.requirementRevisionIds],
        policyConstraintRevisionIds: mapping.policyConstraintRevisionIds
          ? [...mapping.policyConstraintRevisionIds]
          : undefined,
        provider: mapping.provider,
        externalContainer: mapping.externalContainer,
        externalWorkItemId: mapping.externalWorkItemId,
        externalUrl: mapping.externalUrl,
        exportContentHash: mapping.exportContentHash,
        exportedAt: mapping.exportedAt,
        exportedBy: mapping.exportedBy,
        metadata: mapping.metadata ? { ...mapping.metadata } : undefined,
        exportContentHashVersion: mapping.exportContentHashVersion ?? 1,
        prerequisiteExportVersions: mapping.prerequisiteExportVersions
          ? { ...mapping.prerequisiteExportVersions }
          : undefined,
        history: (mapping.history ?? []).map((h) => ({
          exportVersion: h.exportVersion,
          storyVersion: h.storyVersion,
          baselineId: h.baselineId,
          requirementRevisionIds: [...h.requirementRevisionIds],
          policyConstraintRevisionIds: h.policyConstraintRevisionIds
            ? [...h.policyConstraintRevisionIds]
            : undefined,
          exportContentHash: h.exportContentHash,
          exportContentHashVersion: h.exportContentHashVersion ?? 1,
          prerequisiteExportVersions: h.prerequisiteExportVersions
            ? { ...h.prerequisiteExportVersions }
            : undefined,
          exportedAt: h.exportedAt,
          exportedBy: h.exportedBy,
          externalWorkItemId: h.externalWorkItemId,
          externalUrl: h.externalUrl,
          updateRationale: h.updateRationale,
          ...(h.epicExportLineage
            ? {
                epicExportLineage: {
                  ...h.epicExportLineage,
                  designAssetRefs: h.epicExportLineage.designAssetRefs
                    ? [...h.epicExportLineage.designAssetRefs]
                    : undefined
                }
              }
            : {})
        })),
        targetRepositoryId: mapping.targetRepositoryId,
        ...(mapping.epicExportLineage
          ? {
              epicExportLineage: {
                ...mapping.epicExportLineage,
                designAssetRefs: mapping.epicExportLineage.designAssetRefs
                  ? [...mapping.epicExportLineage.designAssetRefs]
                  : undefined
              }
            }
          : {}),
        scope: effectiveScope
      };
      await writeJsonExclusive(filePath, payload);
    });
  }

  async getBacklogExportMapping(
    id: BacklogExportMappingId | string,
    scope?: InitiativeScope
  ): Promise<BacklogExportMapping | undefined> {
    assertSafeIdentifier(id, 'mappingId');
    const queryScope = resolveEffectiveInitiativeScope(scope);
    const filePath = resolveStorePath(this.baseDir, 'backlog-mappings', `${id}.json`);
    const record = await readJson<BacklogExportMappingDto & { scope?: InitiativeScope }>(filePath);
    if (!record) {
      return undefined;
    }
    const recordScope = record.scope ?? LEGACY_INITIATIVE_SCOPE;
    if (!isInitiativeScopeMatch(recordScope, queryScope)) {
      return undefined;
    }
    return createBacklogExportMapping({
      id: record.id,
      storyId: record.storyId,
      storyVersion: record.storyVersion ?? 1,
      exportVersion: record.exportVersion ?? 1,
      baselineId: record.baselineId,
      requirementRevisionIds: record.requirementRevisionIds ?? [],
      policyConstraintRevisionIds: record.policyConstraintRevisionIds,
      provider: record.provider,
      externalContainer: record.externalContainer,
      externalWorkItemId: record.externalWorkItemId,
      externalUrl: record.externalUrl,
      exportContentHash: record.exportContentHash,
      exportContentHashVersion: record.exportContentHashVersion ?? 1,
      prerequisiteExportVersions: record.prerequisiteExportVersions
        ? { ...record.prerequisiteExportVersions }
        : undefined,
      exportedAt: record.exportedAt,
      exportedBy: record.exportedBy,
      metadata: record.metadata,
      history: record.history
        ? record.history.map((h) => ({
            exportVersion: h.exportVersion,
            storyVersion: h.storyVersion,
            baselineId: createRequirementsBaselineId(h.baselineId),
            requirementRevisionIds: h.requirementRevisionIds.map(createRequirementRevisionId),
            policyConstraintRevisionIds: h.policyConstraintRevisionIds?.map(
              createPolicyConstraintRevisionId
            ),
            exportContentHash: h.exportContentHash,
            exportContentHashVersion: h.exportContentHashVersion ?? 1,
            prerequisiteExportVersions: h.prerequisiteExportVersions
              ? { ...h.prerequisiteExportVersions }
              : undefined,
            exportedAt: h.exportedAt,
            exportedBy: createActorId(h.exportedBy),
            externalWorkItemId: h.externalWorkItemId,
            externalUrl: h.externalUrl,
            updateRationale: h.updateRationale,
            epicExportLineage: h.epicExportLineage
          }))
        : undefined,
      targetRepositoryId: record.targetRepositoryId,
      epicExportLineage: record.epicExportLineage,
      scope: recordScope
    });
  }

  async findBacklogExportMapping(filter: {
    provider: string;
    externalContainer: string;
    storyId: StoryId | string;
    scope?: InitiativeScope;
  }): Promise<BacklogExportMapping | undefined> {
    const list = await this.listBacklogExportMappings({
      provider: filter.provider,
      externalContainer: filter.externalContainer,
      storyId: filter.storyId,
      scope: filter.scope
    });
    return list.length > 0 ? list[0] : undefined;
  }

  async listBacklogExportMappings(filter?: {
    baselineId?: RequirementsBaselineId | string;
    storyId?: StoryId | string;
    provider?: string;
    externalContainer?: string;
    scope?: InitiativeScope;
  }): Promise<readonly BacklogExportMapping[]> {
    const dirPath = path.resolve(this.baseDir, 'backlog-mappings');
    try {
      const files = await fs.readdir(dirPath);
      const jsonFiles = files.filter((f) => f.endsWith('.json')).sort();
      const results: BacklogExportMapping[] = [];
      for (const file of jsonFiles) {
        const rawId = file.replace(/\.json$/, '');
        assertSafeIdentifier(rawId, 'mappingId');
        const mapping = await this.getBacklogExportMapping(rawId, filter?.scope);
        if (mapping) {
          if (filter?.baselineId && mapping.baselineId !== filter.baselineId) {
            continue;
          }
          if (filter?.storyId && mapping.storyId !== filter.storyId) {
            continue;
          }
          if (filter?.provider && mapping.provider !== filter.provider) {
            continue;
          }
          if (filter?.externalContainer && mapping.externalContainer !== filter.externalContainer) {
            continue;
          }
          results.push(mapping);
        }
      }
      results.sort((a, b) => a.exportedAt.localeCompare(b.exportedAt) || a.id.localeCompare(b.id));
      return Object.freeze(results);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return Object.freeze([]);
      }
      throw err;
    }
  }

  async updateBacklogExportMapping(mapping: BacklogExportMapping): Promise<void> {
    assertSafeIdentifier(mapping.id, 'mappingId');
    const effectiveScope = resolveEffectiveInitiativeScope(mapping.scope);
    const existing = await this.getBacklogExportMapping(mapping.id, effectiveScope);
    if (!existing) {
      throw new Error(`Backlog export mapping '${mapping.id}' not found`);
    }
    const filePath = resolveStorePath(this.baseDir, 'backlog-mappings', `${mapping.id}.json`);
    const payload: BacklogExportMappingDto & { scope: InitiativeScope } = {
      id: mapping.id,
      storyId: mapping.storyId,
      storyVersion: mapping.storyVersion ?? 1,
      exportVersion: mapping.exportVersion ?? 1,
      baselineId: mapping.baselineId,
      requirementRevisionIds: [...mapping.requirementRevisionIds],
      policyConstraintRevisionIds: mapping.policyConstraintRevisionIds
        ? [...mapping.policyConstraintRevisionIds]
        : undefined,
      provider: mapping.provider,
      externalContainer: mapping.externalContainer,
      externalWorkItemId: mapping.externalWorkItemId,
      externalUrl: mapping.externalUrl,
      exportContentHash: mapping.exportContentHash,
      exportContentHashVersion: mapping.exportContentHashVersion ?? 1,
      prerequisiteExportVersions: mapping.prerequisiteExportVersions
        ? { ...mapping.prerequisiteExportVersions }
        : undefined,
      exportedAt: mapping.exportedAt,
      exportedBy: mapping.exportedBy,
      metadata: mapping.metadata ? { ...mapping.metadata } : undefined,
      history: (mapping.history ?? []).map((h) => ({
        exportVersion: h.exportVersion,
        storyVersion: h.storyVersion,
        baselineId: h.baselineId,
        requirementRevisionIds: [...h.requirementRevisionIds],
        policyConstraintRevisionIds: h.policyConstraintRevisionIds
          ? [...h.policyConstraintRevisionIds]
          : undefined,
        exportContentHash: h.exportContentHash,
        exportContentHashVersion: h.exportContentHashVersion ?? 1,
        prerequisiteExportVersions: h.prerequisiteExportVersions
          ? { ...h.prerequisiteExportVersions }
          : undefined,
        exportedAt: h.exportedAt,
        exportedBy: h.exportedBy,
        externalWorkItemId: h.externalWorkItemId,
        externalUrl: h.externalUrl,
        updateRationale: h.updateRationale,
        ...(h.epicExportLineage
          ? {
              epicExportLineage: {
                ...h.epicExportLineage,
                designAssetRefs: h.epicExportLineage.designAssetRefs
                  ? [...h.epicExportLineage.designAssetRefs]
                  : undefined
              }
            }
          : {})
      })),
      targetRepositoryId: mapping.targetRepositoryId,
      ...(mapping.epicExportLineage
        ? {
            epicExportLineage: {
              ...mapping.epicExportLineage,
              designAssetRefs: mapping.epicExportLineage.designAssetRefs
                ? [...mapping.epicExportLineage.designAssetRefs]
                : undefined
            }
          }
        : {}),
      scope: effectiveScope
    };
    await writeJsonAtomic(filePath, payload);

    if (mapping.history && mapping.history.length > 0) {
      const latestSnapshot = mapping.history[mapping.history.length - 1];
      const historyDir = resolveStorePath(this.baseDir, 'backlog-export-history', mapping.id);
      await fs.mkdir(historyDir, { recursive: true });
      const snapshotPath = path.join(historyDir, `v${latestSnapshot.exportVersion}.json`);
      const existingSnapshot = await readJson<BacklogExportHistoryEntry>(snapshotPath);
      if (existingSnapshot) {
        if (existingSnapshot.exportContentHash !== latestSnapshot.exportContentHash) {
          throw new ImmutableRecordConflictError(
            snapshotPath,
            `Immutable backlog export history conflict: mapping '${mapping.id}' export version ${latestSnapshot.exportVersion} already recorded with different content hash`
          );
        }
      } else {
        await writeJsonAtomic(snapshotPath, latestSnapshot);
      }
    }
  }

  async listBacklogExportHistory(
    mappingId: BacklogExportMappingId | string,
    scope?: InitiativeScope
  ): Promise<readonly BacklogExportHistoryEntry[]> {
    assertSafeIdentifier(mappingId, 'mappingId');
    const mapping = await this.getBacklogExportMapping(mappingId, scope);
    if (!mapping) {
      return Object.freeze([]);
    }
    if (mapping.history && mapping.history.length > 0) {
      return mapping.history;
    }

    const historyDir = resolveStorePath(this.baseDir, 'backlog-export-history', String(mappingId));
    try {
      const files = await fs.readdir(historyDir);
      const jsonFiles = files.filter((f) => f.endsWith('.json')).sort();
      const results: BacklogExportHistoryEntry[] = [];
      for (const f of jsonFiles) {
        const entry = await readJson<BacklogExportHistoryEntry>(path.join(historyDir, f));
        if (entry) {
          results.push({
            ...entry,
            exportContentHashVersion: entry.exportContentHashVersion ?? 1,
            prerequisiteExportVersions: entry.prerequisiteExportVersions
              ? { ...entry.prerequisiteExportVersions }
              : undefined
          });
        }
      }
      results.sort((a, b) => a.exportVersion - b.exportVersion);
      return Object.freeze(results);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return Object.freeze([]);
      }
      throw err;
    }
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
    const lockKey = getBacklogMappingLockKey(
      `${effectiveScope.productId}:${effectiveScope.initiativeId}:${key.provider}:${key.externalContainer}:${key.storyId}`
    );
    return this.acquireFileLock(lockKey, action);
  }

  async checkStorageHealth(): Promise<StorageHealthReport> {
    return this.checkHealth();
  }

  async checkHealth(): Promise<StorageHealthReport> {
    const timestamp = new Date().toISOString();
    const start = Date.now();
    try {
      await fs.access(this.baseDir, fs.constants.R_OK | fs.constants.W_OK);
      return {
        status: 'healthy',
        timestamp,
        database: {
          status: 'healthy',
          latencyMs: Date.now() - start,
          details: { dialect: 'filesystem', baseDir: this.baseDir }
        }
      };
    } catch (err) {
      return {
        status: 'unhealthy',
        timestamp,
        database: {
          status: 'unhealthy',
          latencyMs: Date.now() - start,
          message: err instanceof Error ? err.message : String(err),
          details: { dialect: 'filesystem', baseDir: this.baseDir }
        }
      };
    }
  }

  // --- DESIGN ARTIFACTS & PACKAGES ---

  private getDesignArtifactPath(id: string): string {
    return path.resolve(this.baseDir, 'design-artifacts', `${id}.json`);
  }

  private getDesignArtifactRevisionPath(id: string): string {
    return path.resolve(this.baseDir, 'design-artifact-revisions', `${id}.json`);
  }

  private rehydrateDesignArtifact(raw: Record<string, unknown>): DesignArtifact {
    const rawScope = raw.scope as {
      kind: 'product' | 'initiative';
      productId: string;
      initiativeId?: string;
    };
    const scope =
      rawScope.kind === 'initiative' && rawScope.initiativeId
        ? createInitiativeScope(rawScope.productId, rawScope.initiativeId)
        : createProductScope(rawScope.productId);
    return createDesignArtifact({
      id: raw.id as string,
      scope,
      artifactKind: raw.artifactKind as DesignArtifactKind,
      title: raw.title as string,
      ...(typeof raw.description === 'string' ? { description: raw.description } : {}),
      companionSourceId: raw.companionSourceId as string,
      lifecycleState: raw.lifecycleState as DesignArtifactLifecycleState,
      ...(typeof raw.activeRevisionId === 'string'
        ? { activeRevisionId: raw.activeRevisionId }
        : {}),
      ...(typeof raw.approvedRevisionId === 'string'
        ? { approvedRevisionId: raw.approvedRevisionId }
        : {}),
      latestRevisionNumber: Number(raw.latestRevisionNumber),
      ...(typeof raw.archivedAt === 'string' ? { archivedAt: raw.archivedAt } : {}),
      ...(typeof raw.archivedBy === 'string' ? { archivedBy: raw.archivedBy } : {}),
      ...(typeof raw.archiveRationale === 'string'
        ? { archiveRationale: raw.archiveRationale }
        : {}),
      createdAt: raw.createdAt as string,
      createdBy: raw.createdBy as string,
      updatedAt: raw.updatedAt as string,
      updatedBy: raw.updatedBy as string
    });
  }

  private rehydrateDesignArtifactRevision(raw: Record<string, unknown>): DesignArtifactRevision {
    const rawScope = raw.scope as {
      kind: 'product' | 'initiative';
      productId: string;
      initiativeId?: string;
    };
    const scope =
      rawScope.kind === 'initiative' && rawScope.initiativeId
        ? createInitiativeScope(rawScope.productId, rawScope.initiativeId)
        : createProductScope(rawScope.productId);
    return createDesignArtifactRevision({
      id: raw.id as string,
      designArtifactId: raw.designArtifactId as string,
      scope,
      artifactKind: raw.artifactKind as DesignArtifactKind,
      revision: Number(raw.revision),
      ...(typeof raw.supersedes === 'string' ? { supersedes: raw.supersedes } : {}),
      companionSourceRevisionId: raw.companionSourceRevisionId as string,
      manifestDigest: raw.manifestDigest as string,
      sourceAttribution: raw.sourceAttribution as DesignSourceToolAttribution,
      ...(raw.pinnedProductDesignSystem
        ? {
            pinnedProductDesignSystem: raw.pinnedProductDesignSystem as PinnedProductDesignSystemRef
          }
        : {}),
      ...(raw.overrideDeclaration
        ? { overrideDeclaration: raw.overrideDeclaration as DesignOverrideDeclaration }
        : {}),
      assets: raw.assets as DesignPackageAssetEntry[],
      screens: raw.screens as DesignScreenMetadata[],
      evidenceLocators: raw.evidenceLocators as DesignEvidenceLocatorEntry[],
      visualIntentStatus: raw.visualIntentStatus as VisualIntentStatus,
      ...(raw.approvalRecord
        ? { approvalRecord: raw.approvalRecord as DesignVisualIntentApproval }
        : {}),
      createdAt: raw.createdAt as string,
      createdBy: raw.createdBy as string
    });
  }

  async saveDesignArtifact(artifact: DesignArtifact): Promise<void> {
    const filePath = this.getDesignArtifactPath(artifact.id);
    await this.acquireFileLock(filePath, async () => {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await writeJsonAtomic(filePath, artifact);
    });
  }

  async updateDesignArtifact(artifact: DesignArtifact): Promise<void> {
    const filePath = this.getDesignArtifactPath(artifact.id);
    await this.acquireFileLock(filePath, async () => {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await writeJsonAtomic(filePath, artifact);
    });
  }

  async getDesignArtifact(
    id: DesignArtifactId | string,
    productId: ProductId | string
  ): Promise<DesignArtifact | undefined> {
    const normalizedId = createDesignArtifactId(id);
    const normalizedProductId = createProductId(productId);
    const filePath = this.getDesignArtifactPath(normalizedId);
    try {
      const content = await fs.readFile(filePath, 'utf8');
      const parsed = this.rehydrateDesignArtifact(JSON.parse(content) as Record<string, unknown>);
      if (parsed.productId !== normalizedProductId) {
        return undefined;
      }
      return parsed;
    } catch {
      return undefined;
    }
  }

  async listDesignArtifacts(
    productId: ProductId | string,
    filter?: ListDesignArtifactsFilter
  ): Promise<readonly DesignArtifact[]> {
    const normalizedProductId = createProductId(productId);
    const files = await this.listJsonFilesInDir('design-artifacts');
    const items: DesignArtifact[] = [];
    for (const filePath of files) {
      const content = await fs.readFile(filePath, 'utf8');
      const artifact = this.rehydrateDesignArtifact(JSON.parse(content) as Record<string, unknown>);
      if (artifact.productId !== normalizedProductId) continue;
      if (!filter?.includeArchived && artifact.lifecycleState === 'ARCHIVED') continue;
      if (filter?.artifactKind && artifact.artifactKind !== filter.artifactKind) continue;
      if (
        filter?.initiativeId !== undefined &&
        artifact.scope.kind === 'initiative' &&
        artifact.scope.initiativeId !== filter.initiativeId.trim()
      ) {
        continue;
      }
      items.push(artifact);
    }
    items.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    return Object.freeze(items);
  }

  async countDesignArtifactsInProduct(productId: ProductId | string): Promise<number> {
    const all = await this.listDesignArtifacts(productId, { includeArchived: true });
    return all.length;
  }

  async saveDesignArtifactRevision(revision: DesignArtifactRevision): Promise<void> {
    const filePath = this.getDesignArtifactRevisionPath(revision.id);
    await this.acquireFileLock(filePath, async () => {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await writeJsonAtomic(filePath, revision);
    });
  }

  async updateDesignArtifactRevision(revision: DesignArtifactRevision): Promise<void> {
    const filePath = this.getDesignArtifactRevisionPath(revision.id);
    await this.acquireFileLock(filePath, async () => {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await writeJsonAtomic(filePath, revision);
    });
  }

  async getDesignArtifactRevision(
    id: DesignArtifactRevisionId | string,
    scope?: PlanningScope
  ): Promise<DesignArtifactRevision | undefined> {
    const normalizedId = createDesignArtifactRevisionId(id);
    const filePath = this.getDesignArtifactRevisionPath(normalizedId);
    try {
      const content = await fs.readFile(filePath, 'utf8');
      const rev = this.rehydrateDesignArtifactRevision(
        JSON.parse(content) as Record<string, unknown>
      );
      if (scope) {
        const validated = validatePlanningScope(scope);
        if (!isPlanningScopeVisible(rev.scope, validated)) {
          return undefined;
        }
      }
      return rev;
    } catch {
      return undefined;
    }
  }

  async findDesignArtifactRevisionByDigest(
    designArtifactId: DesignArtifactId | string,
    manifestDigest: string
  ): Promise<DesignArtifactRevision | undefined> {
    const revisions = await this.listDesignArtifactRevisions(designArtifactId);
    return revisions.find((r) => r.manifestDigest === manifestDigest);
  }

  async listDesignArtifactRevisions(
    designArtifactId: DesignArtifactId | string,
    scope?: PlanningScope
  ): Promise<readonly DesignArtifactRevision[]> {
    const normalizedArtifactId = createDesignArtifactId(designArtifactId);
    const validatedScope = scope ? validatePlanningScope(scope) : undefined;
    const files = await this.listJsonFilesInDir('design-artifact-revisions');
    const items: DesignArtifactRevision[] = [];
    for (const filePath of files) {
      const content = await fs.readFile(filePath, 'utf8');
      const rev = this.rehydrateDesignArtifactRevision(
        JSON.parse(content) as Record<string, unknown>
      );
      if (rev.designArtifactId !== normalizedArtifactId) continue;
      if (validatedScope && !isPlanningScopeVisible(rev.scope, validatedScope)) continue;
      items.push(rev);
    }
    items.sort((a, b) => a.revision - b.revision);
    return Object.freeze(items);
  }

  private getClarificationProposalPath(id: ClarificationProposalId): string {
    const safeId = assertSafeIdentifier(id, 'clarificationProposalId');
    return resolveStorePath(this.baseDir, 'clarification-proposals', `${safeId}.json`);
  }

  private getClarificationRemediationPathFile(id: string): string {
    const safeId = assertSafeIdentifier(id, 'remediationPathId');
    return resolveStorePath(this.baseDir, 'clarification-remediation-paths', `${safeId}.json`);
  }

  private isExactPlanningScopeMatch(a: PlanningScope, b: PlanningScope): boolean {
    if (a.kind !== b.kind || a.productId !== b.productId) {
      return false;
    }
    if (a.kind === 'initiative' && b.kind === 'initiative') {
      return a.initiativeId === b.initiativeId;
    }
    return true;
  }

  private rehydrateClarificationProposal(raw: Record<string, unknown>): ClarificationProposal {
    const scopeRaw = raw.scope as { kind?: string; productId: string; initiativeId?: string };
    const scope =
      scopeRaw.kind === 'product' || scopeRaw.initiativeId === undefined
        ? createProductScope(scopeRaw.productId)
        : createInitiativeScope(scopeRaw.productId, scopeRaw.initiativeId);
    return createClarificationProposal({
      ...(raw as unknown as Parameters<typeof createClarificationProposal>[0]),
      id: createClarificationProposalId(String(raw.id)),
      scope,
      ...(raw.sessionId !== undefined
        ? { sessionId: createDiscoverySessionId(String(raw.sessionId)) }
        : {}),
      ...(raw.contextManifestId !== undefined
        ? { contextManifestId: createContextManifestId(String(raw.contextManifestId)) }
        : {})
    });
  }

  private rehydrateRemediationPath(raw: Record<string, unknown>): NonDecisionRemediationPath {
    const scopeRaw = raw.scope as { productId: string; initiativeId: string };
    return createNonDecisionRemediationPath({
      ...(raw as unknown as Parameters<typeof createNonDecisionRemediationPath>[0]),
      id: createRemediationPathId(String(raw.id)),
      scope: createInitiativeScope(scopeRaw.productId, scopeRaw.initiativeId),
      ...(raw.sessionId !== undefined
        ? { sessionId: createDiscoverySessionId(String(raw.sessionId)) }
        : {}),
      ...(raw.contextManifestId !== undefined
        ? { contextManifestId: createContextManifestId(String(raw.contextManifestId)) }
        : {})
    });
  }

  async saveClarificationProposal(proposal: ClarificationProposal): Promise<void> {
    const filePath = this.getClarificationProposalPath(proposal.id);
    await this.acquireFileLock(filePath, async () => {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await writeJsonAtomic(filePath, proposal);
    });
  }

  async updateClarificationProposal(
    proposal: ClarificationProposal,
    expectedVersion?: number
  ): Promise<void> {
    const filePath = this.getClarificationProposalPath(proposal.id);
    await this.acquireFileLock(filePath, async () => {
      let existing: ClarificationProposal;
      try {
        const content = await fs.readFile(filePath, 'utf8');
        existing = this.rehydrateClarificationProposal(
          JSON.parse(content) as Record<string, unknown>
        );
      } catch {
        throw new Error(`ClarificationProposal '${proposal.id}' not found`);
      }
      if (!this.isExactPlanningScopeMatch(existing.scope, proposal.scope)) {
        throw new Error(`ClarificationProposal '${proposal.id}' not found in scope`);
      }
      if (expectedVersion !== undefined && existing.version !== expectedVersion) {
        throw new OptimisticConcurrencyConflictError(
          `ClarificationProposal '${proposal.id}' version conflict: expected ${expectedVersion}, actual ${existing.version}`
        );
      }
      await writeJsonAtomic(filePath, proposal);
    });
  }

  async getClarificationProposal(
    id: ClarificationProposalId,
    scope: InitiativeScope | PlanningScope
  ): Promise<ClarificationProposal | undefined> {
    const normalizedId = createClarificationProposalId(id);
    const validatedScope = validatePlanningScope(scope);
    const filePath = this.getClarificationProposalPath(normalizedId);
    try {
      const content = await fs.readFile(filePath, 'utf8');
      const proposal = this.rehydrateClarificationProposal(
        JSON.parse(content) as Record<string, unknown>
      );
      if (!isPlanningScopeVisible(proposal.scope, validatedScope)) {
        return undefined;
      }
      return proposal;
    } catch {
      return undefined;
    }
  }

  async listClarificationProposals(
    scope: InitiativeScope | PlanningScope,
    options?: { readonly sessionId?: DiscoverySessionId; readonly includeHistory?: boolean }
  ): Promise<readonly ClarificationProposal[]> {
    const validatedScope = validatePlanningScope(scope);
    const files = await this.listJsonFilesInDir('clarification-proposals');
    const items: ClarificationProposal[] = [];
    for (const filePath of files) {
      const content = await fs.readFile(filePath, 'utf8');
      const proposal = this.rehydrateClarificationProposal(
        JSON.parse(content) as Record<string, unknown>
      );
      if (!this.isExactPlanningScopeMatch(proposal.scope, validatedScope)) {
        continue;
      }
      if (options?.sessionId !== undefined && proposal.sessionId !== options.sessionId) {
        continue;
      }
      if (
        options?.includeHistory !== true &&
        (proposal.status === 'SUPERSEDED' || proposal.status === 'STALE')
      ) {
        continue;
      }
      items.push(proposal);
    }
    return Object.freeze([...rankClarificationProposals(items)]);
  }

  async saveClarificationRemediationPath(pathRecord: NonDecisionRemediationPath): Promise<void> {
    const filePath = this.getClarificationRemediationPathFile(pathRecord.id);
    await this.acquireFileLock(filePath, async () => {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await writeJsonAtomic(filePath, pathRecord);
    });
  }

  async updateClarificationRemediationPath(pathRecord: NonDecisionRemediationPath): Promise<void> {
    const filePath = this.getClarificationRemediationPathFile(pathRecord.id);
    await this.acquireFileLock(filePath, async () => {
      let existing: NonDecisionRemediationPath;
      try {
        const content = await fs.readFile(filePath, 'utf8');
        existing = this.rehydrateRemediationPath(JSON.parse(content) as Record<string, unknown>);
      } catch {
        throw new Error(`NonDecisionRemediationPath '${pathRecord.id}' not found`);
      }
      if (!isInitiativeScopeMatch(existing.scope, pathRecord.scope)) {
        throw new Error(`NonDecisionRemediationPath '${pathRecord.id}' not found in scope`);
      }
      await writeJsonAtomic(filePath, pathRecord);
    });
  }

  async listClarificationRemediationPaths(
    scope: InitiativeScope,
    options?: { readonly sessionId?: DiscoverySessionId; readonly includeResolved?: boolean }
  ): Promise<readonly NonDecisionRemediationPath[]> {
    const validatedScope = validatePlanningScope(scope) as InitiativeScope;
    const files = await this.listJsonFilesInDir('clarification-remediation-paths');
    const items: NonDecisionRemediationPath[] = [];
    for (const filePath of files) {
      const content = await fs.readFile(filePath, 'utf8');
      const record = this.rehydrateRemediationPath(JSON.parse(content) as Record<string, unknown>);
      if (!isInitiativeScopeMatch(record.scope, validatedScope)) {
        continue;
      }
      if (options?.sessionId !== undefined && record.sessionId !== options.sessionId) {
        continue;
      }
      if (options?.includeResolved !== true && record.status !== 'OPEN') {
        continue;
      }
      items.push(record);
    }
    items.sort((a, b) =>
      a.createdAt !== b.createdAt
        ? a.createdAt < b.createdAt
          ? -1
          : 1
        : a.id < b.id
          ? -1
          : a.id > b.id
            ? 1
            : 0
    );
    return Object.freeze(items);
  }

  private getFounderDecisionPath(id: FounderDecisionId): string {
    const safeId = assertSafeIdentifier(id, 'founderDecisionId');
    return resolveStorePath(this.baseDir, 'founder-decision-records', `${safeId}.json`);
  }

  private rehydrateFounderDecisionRecord(raw: Record<string, unknown>): FounderDecisionRecord {
    const scopeRaw = raw.scope as { kind?: string; productId: string; initiativeId?: string };
    const scope =
      scopeRaw.kind === 'product' || scopeRaw.initiativeId === undefined
        ? createProductScope(scopeRaw.productId)
        : createInitiativeScope(scopeRaw.productId, scopeRaw.initiativeId);
    return createFounderDecisionRecord({
      ...(raw as unknown as Parameters<typeof createFounderDecisionRecord>[0]),
      id: createFounderDecisionId(String(raw.id)),
      proposalId: createClarificationProposalId(String(raw.proposalId)),
      scope,
      ...(raw.supersedesDecisionId !== undefined
        ? { supersedesDecisionId: createFounderDecisionId(String(raw.supersedesDecisionId)) }
        : {}),
      ...(raw.sessionId !== undefined
        ? { sessionId: createDiscoverySessionId(String(raw.sessionId)) }
        : {}),
      ...(raw.contextManifestId !== undefined
        ? { contextManifestId: createContextManifestId(String(raw.contextManifestId)) }
        : {}),
      ...(raw.bulkBatchId !== undefined
        ? { bulkBatchId: createDecisionBulkBatchId(String(raw.bulkBatchId)) }
        : {})
    });
  }

  async recordFounderDecision(params: RecordFounderDecisionPersistenceParams): Promise<void> {
    await this.recordBulkFounderDecisions({
      items: [params],
      deduplicatedFindingTransitions: params.findingTransitions
    });
  }

  async recordBulkFounderDecisions(params: {
    readonly items: readonly RecordFounderDecisionPersistenceParams[];
    readonly deduplicatedFindingTransitions: readonly FindingResolutionPersistenceItem[];
  }): Promise<void> {
    // Phase 1: Validate all proposal versions and finding dispositions before any write
    for (const item of params.items) {
      const proposalPath = this.getClarificationProposalPath(item.proposal.id);
      let existing: ClarificationProposal;
      try {
        const content = await fs.readFile(proposalPath, 'utf8');
        existing = this.rehydrateClarificationProposal(
          JSON.parse(content) as Record<string, unknown>
        );
      } catch {
        throw new Error(`ClarificationProposal '${item.proposal.id}' not found`);
      }
      if (!this.isExactPlanningScopeMatch(existing.scope, item.proposal.scope)) {
        throw new Error(`ClarificationProposal '${item.proposal.id}' not found in scope`);
      }
      if (existing.version !== item.expectedProposalVersion) {
        throw new OptimisticConcurrencyConflictError(
          `ClarificationProposal '${item.proposal.id}' version conflict: expected ${item.expectedProposalVersion}, actual ${existing.version}`
        );
      }
    }

    const simulatedFindingDispositions = new Map<FindingId, CandidateFinding['disposition']>();
    for (const transition of params.deduplicatedFindingTransitions) {
      const effectiveScope = resolveEffectiveInitiativeScope(
        transition.finding.scope ?? transition.reconciliationRecord.scope
      );
      let currentDisposition = simulatedFindingDispositions.get(transition.finding.id);
      if (currentDisposition === undefined) {
        const current = await this.getCandidateFinding(transition.finding.id, effectiveScope);
        if (!current) {
          throw new Error(`Referenced finding '${transition.finding.id}' does not exist`);
        }
        currentDisposition = current.disposition;
      }
      if (currentDisposition !== transition.expectedPreviousDisposition) {
        throw new FindingDispositionConflictError(
          transition.finding.id,
          transition.expectedPreviousDisposition,
          currentDisposition,
          `Concurrency conflict for finding '${transition.finding.id}': current disposition '${currentDisposition}' does not match expected '${transition.expectedPreviousDisposition}'`
        );
      }
      simulatedFindingDispositions.set(transition.finding.id, transition.finding.disposition);
    }

    // Phase 2: Persist proposal updates and immutable decision records
    for (const item of params.items) {
      await this.updateClarificationProposal(item.proposal, item.expectedProposalVersion);
      const decisionPath = this.getFounderDecisionPath(item.decision.id);
      await this.acquireFileLock(decisionPath, async () => {
        await fs.mkdir(path.dirname(decisionPath), { recursive: true });
        await writeJsonAtomic(decisionPath, item.decision);
      });
    }

    // Phase 3: Apply deduplicated finding transitions
    for (const transition of params.deduplicatedFindingTransitions) {
      await this.transitionCandidateFinding(
        transition.finding,
        transition.reconciliationRecord,
        transition.expectedPreviousDisposition
      );
    }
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
    const files = await this.listJsonFilesInDir('founder-decision-records');
    const items: FounderDecisionRecord[] = [];
    for (const filePath of files) {
      const content = await fs.readFile(filePath, 'utf8');
      const record = this.rehydrateFounderDecisionRecord(
        JSON.parse(content) as Record<string, unknown>
      );
      if (!this.isExactPlanningScopeMatch(record.scope, validatedScope)) {
        continue;
      }
      if (options?.sessionId !== undefined && record.sessionId !== options.sessionId) {
        continue;
      }
      if (options?.proposalId !== undefined && record.proposalId !== options.proposalId) {
        continue;
      }
      if (options?.bulkBatchId !== undefined && record.bulkBatchId !== options.bulkBatchId) {
        continue;
      }
      items.push(record);
    }
    items.sort((a, b) => {
      if (a.decidedAt !== b.decidedAt) {
        return a.decidedAt > b.decidedAt ? -1 : 1;
      }
      if (a.decisionRevision !== b.decisionRevision) {
        return b.decisionRevision - a.decisionRevision;
      }
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
    return Object.freeze(items);
  }

  async getFounderDecisionRecord(
    id: FounderDecisionId,
    scope: InitiativeScope | PlanningScope
  ): Promise<FounderDecisionRecord | undefined> {
    const normalizedId = createFounderDecisionId(id);
    const validatedScope = validatePlanningScope(scope);
    const filePath = this.getFounderDecisionPath(normalizedId);
    try {
      const content = await fs.readFile(filePath, 'utf8');
      const record = this.rehydrateFounderDecisionRecord(
        JSON.parse(content) as Record<string, unknown>
      );
      if (!isPlanningScopeVisible(record.scope, validatedScope)) {
        return undefined;
      }
      return record;
    } catch {
      return undefined;
    }
  }

  private getDiscoveryReconciliationRunPath(id: DiscoveryReconciliationRunId): string {
    assertSafeIdentifier(id, 'discoveryReconciliationRunId');
    return resolveStorePath(this.baseDir, 'discovery-reconciliation-runs', `${id}.json`);
  }

  private rehydrateDiscoveryReconciliationRun(
    raw: Record<string, unknown>
  ): DiscoveryReconciliationRun {
    return createDiscoveryReconciliationRun(
      raw as unknown as Parameters<typeof createDiscoveryReconciliationRun>[0]
    );
  }

  async saveDiscoveryReconciliationRun(run: DiscoveryReconciliationRun): Promise<void> {
    const filePath = this.getDiscoveryReconciliationRunPath(run.id);
    await this.acquireFileLock(filePath, async () => {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await writeJsonExclusive(filePath, run);
    });
  }

  async updateDiscoveryReconciliationRun(run: DiscoveryReconciliationRun): Promise<void> {
    const filePath = this.getDiscoveryReconciliationRunPath(run.id);
    await this.acquireFileLock(filePath, async () => {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await writeJsonAtomic(filePath, run);
    });
  }

  async getDiscoveryReconciliationRun(
    id: DiscoveryReconciliationRunId,
    scope: InitiativeScope | PlanningScope
  ): Promise<DiscoveryReconciliationRun | undefined> {
    const normalizedId = createDiscoveryReconciliationRunId(id);
    const validatedScope = validatePlanningScope(scope);
    const filePath = this.getDiscoveryReconciliationRunPath(normalizedId);
    try {
      const content = await fs.readFile(filePath, 'utf8');
      const run = this.rehydrateDiscoveryReconciliationRun(
        JSON.parse(content) as Record<string, unknown>
      );
      if (!isPlanningScopeVisible(run.scope, validatedScope)) {
        return undefined;
      }
      return run;
    } catch {
      return undefined;
    }
  }

  async findDiscoveryReconciliationRunByIdempotencyKey(
    scope: InitiativeScope,
    sessionId: DiscoverySessionId,
    idempotencyKey: string
  ): Promise<DiscoveryReconciliationRun | undefined> {
    const runs = await this.listDiscoveryReconciliationRuns(scope, { sessionId });
    return runs.find((r) => r.idempotencyKey === idempotencyKey);
  }

  async listDiscoveryReconciliationRuns(
    scope: InitiativeScope,
    options?: { readonly sessionId?: DiscoverySessionId }
  ): Promise<readonly DiscoveryReconciliationRun[]> {
    const validatedScope = validatePlanningScope(scope) as InitiativeScope;
    const files = await this.listJsonFilesInDir('discovery-reconciliation-runs');
    const items: DiscoveryReconciliationRun[] = [];
    for (const filePath of files) {
      const content = await fs.readFile(filePath, 'utf8');
      const run = this.rehydrateDiscoveryReconciliationRun(
        JSON.parse(content) as Record<string, unknown>
      );
      if (!isInitiativeScopeMatch(run.scope, validatedScope)) {
        continue;
      }
      if (options?.sessionId !== undefined && run.sessionId !== options.sessionId) {
        continue;
      }
      items.push(run);
    }
    items.sort((a, b) => {
      if (a.createdAt !== b.createdAt) {
        return a.createdAt > b.createdAt ? -1 : 1;
      }
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
    return Object.freeze(items);
  }
}
