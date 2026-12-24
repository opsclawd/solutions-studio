import type {
  SourceId,
  SourceRevisionId,
  RequirementId,
  RequirementRevisionId,
  FindingId,
  RequirementsBaselineId,
  ActorId,
  Instant,
  EvidenceLocator,
  SourceRevision,
  RequirementRevision,
  CandidateFinding,
  RequirementsBaseline,
  PolicyConstraintId,
  PolicyConstraintRevisionId,
  EngineeringDecisionId,
  PolicyConstraintRevision,
  EngineeringDecision,
  EngineeringDecisionState,
  SourceType,
  SourceCategory,
  SourceIntakeMethod,
  SourceLifecycleState,
  KnowledgeSourceMimeType,
  FindingDisposition,
  RequirementReviewState,
  RequirementResolutionState,
  RequirementReconciliationAction,
  StoryId,
  StoryNarrative,
  StoryRichSpecification,
  PromotedStorySnapshot,
  GherkinScenario,
  ValidationRunRecord,
  ValidationRunId,
  CandidateApprovalRecord,
  GovernanceApprovalId,
  GovernanceApprovalStatus,
  BacklogExportMapping,
  BacklogExportMappingId,
  BacklogExportHistoryEntry,
  Product,
  ProductId,
  Initiative,
  InitiativeId,
  ContextManifest,
  ContextManifestId,
  ContextOperationType,
  RegisteredRepository,
  RegisteredRepositoryId,
  RepositoryContextSnapshot,
  RepositoryProvider,
  RepositorySnapshotId,
  PlanningScope,
  InitiativeScope,
  DesignArtifactKind,
  DesignEvidenceMimeType,
  DesignArtifact,
  DesignArtifactId,
  DesignArtifactRevision,
  DesignArtifactRevisionId,
  ClarificationProposal,
  ClarificationProposalId,
  DecisionBulkBatchId,
  DiscoveryReconciliationRun,
  DiscoveryReconciliationRunId,
  DiscoverySessionId,
  FounderDecisionId,
  FounderDecisionRecord,
  NonDecisionRemediationPath,
  LegacyScopeMigrationPlan
} from '@solutions-studio/domain';
import type {
  ProjectionMetadataDto,
  EvaluationFixtureResultDto,
  EvaluationReportDto
} from '@solutions-studio/contracts';
import type { StorageHealthReport } from './IStorageHealthCheck.js';

export interface FindingResolutionPersistenceItem {
  readonly finding: CandidateFinding;
  readonly expectedPreviousDisposition: FindingDisposition;
  readonly reconciliationRecord: FindingReconciliationRecord;
}

export interface RecordFounderDecisionPersistenceParams {
  readonly proposal: ClarificationProposal;
  readonly expectedProposalVersion: number;
  readonly decision: FounderDecisionRecord;
  readonly findingTransitions: readonly FindingResolutionPersistenceItem[];
}

export interface LocatorIndexEntry {
  readonly locator: EvidenceLocator;
  readonly headingPath: string;
  readonly blockLabel: string;
  readonly blockLabelSource: 'explicit-section' | 'sequential-ordinal';
  readonly text: string;
  readonly startLine: number;
  readonly endLine: number;
}

export interface SourceRevisionRecord {
  readonly sourceType: SourceType | undefined;
  readonly revision: SourceRevision;
  readonly rawText: string;
  readonly locatorIndex: readonly LocatorIndexEntry[];
}

export interface CaptureSourceRevisionInput {
  readonly sourceId: SourceId;
  readonly sourceType: SourceType;
  readonly markdownText: string;
  readonly capturedAt?: Instant;
  readonly actorId?: ActorId;
  readonly scope?: PlanningScope;
  readonly title?: string;
  readonly category?: SourceCategory;
  readonly description?: string;
  readonly originalFilename?: string;
  readonly mimeType?: KnowledgeSourceMimeType;
  readonly intakeMethod?: SourceIntakeMethod;
  readonly byteCount?: number;
  readonly supersedesRevisionId?: SourceRevisionId;
}

export interface SourceRecord {
  readonly id: SourceId;
  readonly sourceType: SourceType;
  readonly scope: PlanningScope;
  readonly title: string;
  readonly category: SourceCategory;
  readonly description?: string;
  readonly lifecycleState: SourceLifecycleState;
  readonly activeRevisionId?: SourceRevisionId;
  readonly archivedAt?: Instant;
  readonly archivedBy?: ActorId;
  readonly archiveRationale?: string;
  readonly createdAt?: Instant;
  readonly createdBy?: ActorId;
  readonly updatedAt?: Instant;
  readonly updatedBy?: ActorId;
  readonly revisionCount: number;
  readonly latestRevision?: SourceRevision;
  readonly activeRevision?: SourceRevision;
}

export interface UpdateSourceMetadataInput {
  readonly sourceId: SourceId;
  readonly productId: ProductId;
  readonly title?: string;
  readonly category?: SourceCategory;
  readonly description?: string | null;
  readonly updatedAt: Instant;
  readonly updatedBy: ActorId;
}

export interface SetActiveSourceRevisionInput {
  readonly sourceId: SourceId;
  readonly productId: ProductId;
  readonly revisionId: SourceRevisionId;
  readonly updatedAt: Instant;
  readonly updatedBy: ActorId;
}

export interface ArchiveSourceInput {
  readonly sourceId: SourceId;
  readonly productId: ProductId;
  readonly rationale: string;
  readonly archivedAt: Instant;
  readonly archivedBy: ActorId;
}

export interface ListSourcesInProductFilter {
  readonly scopeKind?: 'product' | 'initiative';
  readonly initiativeId?: InitiativeId;
  readonly category?: SourceCategory;
  readonly includeArchived?: boolean;
}

export interface FindingReconciliationRecord {
  readonly id: string;
  readonly entityType: 'finding';
  readonly entityId: FindingId;
  readonly previousDisposition: FindingDisposition;
  readonly newDisposition: FindingDisposition;
  readonly rationale: string;
  readonly actorId?: ActorId;
  readonly recordedAt: Instant;
  readonly scope?: InitiativeScope;
}

export interface RequirementReconciliationRecord {
  readonly id: string;
  readonly entityType: 'requirement';
  readonly entityId: RequirementId;
  /** The specific revision this decision produced or acted on. */
  readonly requirementRevisionId: RequirementRevisionId;
  readonly action: RequirementReconciliationAction;
  readonly previousReviewState: RequirementReviewState | undefined;
  readonly newReviewState: RequirementReviewState;
  readonly previousResolutionState?: RequirementResolutionState;
  readonly newResolutionState?: RequirementResolutionState;
  readonly rationale: string;
  readonly actorId?: ActorId;
  readonly recordedAt: Instant;
  readonly scope?: InitiativeScope;
}

export type ReconciliationRecord = FindingReconciliationRecord | RequirementReconciliationRecord;

export type EvaluationRunFixtureResult = EvaluationFixtureResultDto;

export interface EvaluationRunRecord {
  readonly id: string;
  readonly corpusVersion: string;
  readonly executedAt: Instant;
  readonly fixtureResults: readonly EvaluationRunFixtureResult[];
  readonly report: EvaluationReportDto;
}

export interface ProjectionRecord {
  readonly id: string;
  readonly baselineId: RequirementsBaselineId;
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
  readonly policyConstraintRevisionIds?: readonly PolicyConstraintRevisionId[];
  readonly engineeringDecisionIds?: readonly EngineeringDecisionId[];
  readonly artifactType: string;
  readonly content: string;
  readonly metadata: ProjectionMetadataDto;
  readonly createdAt: Instant;
  readonly version?: number;
  readonly scope?: InitiativeScope;
}

export interface StoryRecord {
  readonly id: StoryId;
  readonly baselineId: RequirementsBaselineId;
  readonly projectionId: string;
  readonly title: string;
  readonly narrative: StoryNarrative;
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
  readonly policyConstraintRevisionIds?: readonly PolicyConstraintRevisionId[];
  readonly scenarios: readonly GherkinScenario[];
  readonly acceptanceCriteria: readonly string[];
  readonly gherkinText: string;
  readonly metadata: ProjectionMetadataDto;
  readonly createdAt: Instant;
  readonly dependencies?: readonly StoryId[];
  readonly version?: number;
  readonly richSpecification?: StoryRichSpecification;
  readonly normativeContentHash?: string;
  readonly scope?: InitiativeScope;
}

export interface StoryRevisionRecord {
  readonly id: string;
  readonly storyId: StoryId;
  readonly version: number;
  readonly normativeContentHash?: string;
  readonly snapshot: StoryRecord;
  readonly editedBy?: ActorId;
  readonly editRationale?: string;
  readonly createdAt: Instant;
  readonly scope?: InitiativeScope;
}

export interface PromoteStorySetAtomicItem {
  readonly story: StoryRecord;
  readonly projection: ProjectionRecord;
  readonly mode: 'create' | 'update' | 'noop';
  readonly expectedStoryVersion?: number;
  readonly expectedProjectionVersion?: number;
}

export interface PromoteStorySetAtomicInput {
  readonly baselineId: RequirementsBaselineId;
  readonly scope?: InitiativeScope;
  readonly items: readonly PromoteStorySetAtomicItem[];
}

export interface PromoteStorySetAtomicResult {
  readonly promotedStoryIds: readonly StoryId[];
  readonly promotedStorySnapshots?: readonly PromotedStorySnapshot[];
  readonly createdCount: number;
  readonly updatedCount: number;
  readonly noopCount: number;
}

export interface ScopedBinaryObjectRecord {
  readonly id: string;
  readonly productId: ProductId;
  readonly initiativeId?: InitiativeId;
  readonly scopeKind: 'product' | 'initiative';
  readonly objectKey: string;
  readonly originalPath: string;
  readonly mimeType: DesignEvidenceMimeType;
  readonly byteCount: number;
  readonly contentHash: string;
  readonly artifactKind?: DesignArtifactKind;
  readonly sourceRevisionId?: SourceRevisionId;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly createdAt: Instant;
  readonly createdBy: ActorId;
}

export interface SaveScopedBinaryObjectInput {
  readonly record: ScopedBinaryObjectRecord;
  readonly content: Uint8Array;
}

export interface ListDesignArtifactsFilter {
  readonly initiativeId?: InitiativeId | string;
  readonly artifactKind?: DesignArtifactKind;
  readonly includeArchived?: boolean;
}

export interface ListContextManifestsFilter {
  readonly initiativeId?: InitiativeId | string;
  readonly operationType?: ContextOperationType;
  readonly limit?: number;
}

export interface LegacyMigrationCounts {
  readonly sources: number;
  readonly sourceRevisions: number;
  readonly policyConstraints: number;
  readonly policyConstraintRevisions: number;
  readonly requirements: number;
  readonly requirementRevisions: number;
  readonly candidateFindings: number;
  readonly reconciliationRecords: number;
  readonly baselines: number;
  readonly engineeringDecisions: number;
  readonly projections: number;
  readonly stories: number;
  readonly backlogExportMappings: number;
  readonly backlogExportHistory: number;
  readonly scopedBinaryObjects: number;
}

export class ImmutableRecordConflictError extends Error {
  constructor(
    public readonly recordPath: string,
    message?: string
  ) {
    super(message ?? `Immutable record conflict at ${recordPath}`);
    this.name = 'ImmutableRecordConflictError';
  }
}

export interface IRequirementsRepository {
  saveProduct(product: Product): Promise<void>;
  getProduct(id: ProductId | string): Promise<Product | undefined>;
  getProductBySlug(slug: string): Promise<Product | undefined>;
  listProducts(options?: {
    readonly includeArchived?: boolean;
    readonly includeLegacy?: boolean;
  }): Promise<readonly Product[]>;
  updateProduct(product: Product): Promise<void>;

  saveInitiative(initiative: Initiative): Promise<void>;
  getInitiative(
    id: InitiativeId | string,
    productId?: ProductId | string
  ): Promise<Initiative | undefined>;
  getInitiativeBySlug(productId: ProductId | string, slug: string): Promise<Initiative | undefined>;
  listInitiatives(
    productId: ProductId | string,
    options?: { readonly includeArchived?: boolean }
  ): Promise<readonly Initiative[]>;
  updateInitiative(initiative: Initiative): Promise<void>;

  saveRegisteredRepository(repository: RegisteredRepository): Promise<void>;
  getRegisteredRepository(
    id: RegisteredRepositoryId | string,
    productId?: ProductId | string
  ): Promise<RegisteredRepository | undefined>;
  getRegisteredRepositoryBySlug(
    productId: ProductId | string,
    provider: RepositoryProvider,
    repositorySlug: string
  ): Promise<RegisteredRepository | undefined>;
  listRegisteredRepositories(
    productId: ProductId | string,
    options?: { readonly includeArchived?: boolean }
  ): Promise<readonly RegisteredRepository[]>;
  updateRegisteredRepository(repository: RegisteredRepository): Promise<void>;

  saveRepositoryContextSnapshot(snapshot: RepositoryContextSnapshot): Promise<void>;
  getRepositoryContextSnapshot(
    id: RepositorySnapshotId | string,
    productId?: ProductId | string
  ): Promise<RepositoryContextSnapshot | undefined>;
  listRepositoryContextSnapshots(
    productId: ProductId | string,
    repositoryId: RegisteredRepositoryId | string
  ): Promise<readonly RepositoryContextSnapshot[]>;
  getLatestRepositoryContextSnapshot(
    productId: ProductId | string,
    repositoryId: RegisteredRepositoryId | string
  ): Promise<RepositoryContextSnapshot | undefined>;

  saveScopedBinaryObject(input: SaveScopedBinaryObjectInput): Promise<ScopedBinaryObjectRecord>;
  findScopedBinaryObjectByKey(
    objectKey: string,
    scope: PlanningScope
  ): Promise<ScopedBinaryObjectRecord | undefined>;
  getScopedBinaryObject(
    id: string,
    scope: PlanningScope
  ): Promise<ScopedBinaryObjectRecord | undefined>;
  getScopedBinaryObjectContent(
    id: string,
    scope: PlanningScope
  ): Promise<
    { readonly record: ScopedBinaryObjectRecord; readonly content: Uint8Array } | undefined
  >;
  listScopedBinaryObjects(scope: PlanningScope): Promise<readonly ScopedBinaryObjectRecord[]>;

  saveDesignArtifact(artifact: DesignArtifact): Promise<void>;
  updateDesignArtifact(artifact: DesignArtifact): Promise<void>;
  getDesignArtifact(
    id: DesignArtifactId | string,
    productId: ProductId | string
  ): Promise<DesignArtifact | undefined>;
  listDesignArtifacts(
    productId: ProductId | string,
    filter?: ListDesignArtifactsFilter
  ): Promise<readonly DesignArtifact[]>;
  countDesignArtifactsInProduct(productId: ProductId | string): Promise<number>;
  saveDesignArtifactRevision(revision: DesignArtifactRevision): Promise<void>;
  updateDesignArtifactRevision(revision: DesignArtifactRevision): Promise<void>;
  getDesignArtifactRevision(
    id: DesignArtifactRevisionId | string,
    scope?: PlanningScope
  ): Promise<DesignArtifactRevision | undefined>;
  findDesignArtifactRevisionByDigest(
    designArtifactId: DesignArtifactId | string,
    manifestDigest: string
  ): Promise<DesignArtifactRevision | undefined>;
  listDesignArtifactRevisions(
    designArtifactId: DesignArtifactId | string,
    scope?: PlanningScope
  ): Promise<readonly DesignArtifactRevision[]>;

  listLegacyEntityIds(sourceScope: PlanningScope): Promise<readonly string[]>;
  migrateLegacyRecordsToScope(plan: LegacyScopeMigrationPlan): Promise<LegacyMigrationCounts>;

  captureSourceRevision(input: CaptureSourceRevisionInput): Promise<SourceRevisionRecord>;
  getSource(sourceId: SourceId, productId: ProductId): Promise<SourceRecord | undefined>;
  getSourceForScope(sourceId: SourceId, scope: PlanningScope): Promise<SourceRecord | undefined>;
  listSourcesInProduct(
    productId: ProductId,
    filter?: ListSourcesInProductFilter
  ): Promise<readonly SourceRecord[]>;
  listSourcesForScope(
    scope: PlanningScope,
    filter?: { readonly category?: SourceCategory; readonly includeArchived?: boolean }
  ): Promise<readonly SourceRecord[]>;
  updateSourceMetadata(input: UpdateSourceMetadataInput): Promise<SourceRecord>;
  setActiveSourceRevision(input: SetActiveSourceRevisionInput): Promise<SourceRecord>;
  archiveSource(input: ArchiveSourceInput): Promise<SourceRecord>;
  countSourcesInProduct(productId: ProductId): Promise<number>;
  getSourceRevision(
    id: SourceRevisionId,
    scope?: PlanningScope
  ): Promise<SourceRevisionRecord | undefined>;
  listSourceRevisions(
    sourceId: SourceId,
    scope?: PlanningScope
  ): Promise<readonly SourceRevision[]>;
  getLatestSourceRevision(
    sourceId: SourceId,
    scope?: PlanningScope
  ): Promise<SourceRevisionRecord | undefined>;
  resolveLocator(
    sourceRevisionId: SourceRevisionId,
    locator: EvidenceLocator | string,
    scope?: PlanningScope
  ): Promise<LocatorIndexEntry | undefined>;
  saveRequirementRevision(revision: RequirementRevision): Promise<void>;
  getRequirementRevision(
    id: RequirementRevisionId,
    scope?: InitiativeScope
  ): Promise<RequirementRevision | undefined>;
  listRequirementRevisions(
    requirementId: RequirementId,
    scope?: InitiativeScope
  ): Promise<readonly RequirementRevision[]>;
  listRequirementIds(scope?: InitiativeScope): Promise<readonly RequirementId[]>;
  transitionRequirementRevision(
    successor: RequirementRevision,
    record: RequirementReconciliationRecord,
    expectedCurrentRevisionId?: RequirementRevisionId
  ): Promise<void>;
  saveCandidateFinding(finding: CandidateFinding): Promise<void>;
  getCandidateFinding(
    id: FindingId,
    scope?: InitiativeScope
  ): Promise<CandidateFinding | undefined>;
  listCandidateFindings(scope?: InitiativeScope): Promise<readonly CandidateFinding[]>;
  transitionCandidateFinding(
    finding: CandidateFinding,
    record: FindingReconciliationRecord,
    expectedCurrentDisposition?: FindingDisposition
  ): Promise<void>;
  appendReconciliationRecord(record: ReconciliationRecord): Promise<void>;
  listReconciliationRecords(
    entityType: 'finding',
    entityId: FindingId,
    scope?: InitiativeScope
  ): Promise<readonly FindingReconciliationRecord[]>;
  listReconciliationRecords(
    entityType: 'requirement',
    entityId: RequirementId,
    scope?: InitiativeScope
  ): Promise<readonly RequirementReconciliationRecord[]>;
  listReconciliationRecords(
    entityType: 'finding' | 'requirement',
    entityId: FindingId | RequirementId,
    scope?: InitiativeScope
  ): Promise<readonly ReconciliationRecord[]>;
  listAllReconciliationRecords(scope?: InitiativeScope): Promise<readonly ReconciliationRecord[]>;
  saveRequirementsBaseline(
    baseline: RequirementsBaseline,
    expectedLatestRevisionIds?: readonly RequirementRevisionId[]
  ): Promise<void>;
  saveRequirementsBaselineConditional(
    baseline: RequirementsBaseline,
    expectedLatestRevisionIds: readonly RequirementRevisionId[],
    expectedLatestPolicyConstraintRevisionIds?: readonly PolicyConstraintRevisionId[]
  ): Promise<void>;
  getRequirementsBaseline(
    id: RequirementsBaselineId,
    scope?: InitiativeScope
  ): Promise<RequirementsBaseline | undefined>;
  listRequirementsBaselines(scope?: InitiativeScope): Promise<readonly RequirementsBaseline[]>;
  savePolicyConstraintRevision(revision: PolicyConstraintRevision): Promise<void>;
  getPolicyConstraintRevision(
    id: PolicyConstraintRevisionId,
    scope?: PlanningScope
  ): Promise<PolicyConstraintRevision | undefined>;
  listPolicyConstraintRevisions(
    policyConstraintId: PolicyConstraintId,
    scope?: PlanningScope
  ): Promise<readonly PolicyConstraintRevision[]>;
  listPolicyConstraintIds(scope?: PlanningScope): Promise<readonly PolicyConstraintId[]>;
  saveEngineeringDecision(decision: EngineeringDecision): Promise<void>;
  getEngineeringDecision(
    id: EngineeringDecisionId,
    scope?: InitiativeScope
  ): Promise<EngineeringDecision | undefined>;
  listEngineeringDecisions(filter?: {
    baselineId?: RequirementsBaselineId;
    state?: EngineeringDecisionState;
    scope?: InitiativeScope;
  }): Promise<readonly EngineeringDecision[]>;
  updateEngineeringDecision(
    decision: EngineeringDecision,
    expectedCurrentState?: EngineeringDecisionState
  ): Promise<void>;
  saveEvaluationRun(run: EvaluationRunRecord): Promise<void>;
  getEvaluationRun(id: string): Promise<EvaluationRunRecord | undefined>;
  listEvaluationRuns(): Promise<readonly EvaluationRunRecord[]>;
  saveProjectionRecord(projection: ProjectionRecord): Promise<void>;
  updateProjectionRecord(projection: ProjectionRecord, expectedVersion?: number): Promise<void>;
  getProjectionRecord(id: string, scope?: InitiativeScope): Promise<ProjectionRecord | undefined>;
  listProjectionRecords(
    baselineId?: RequirementsBaselineId,
    scope?: InitiativeScope
  ): Promise<readonly ProjectionRecord[]>;
  saveStory(story: StoryRecord): Promise<void>;
  updateStory(story: StoryRecord, expectedVersion?: number): Promise<void>;
  updateStoryAndProjection(
    story: StoryRecord,
    projection: ProjectionRecord,
    options?: { expectedStoryVersion?: number; expectedProjectionVersion?: number }
  ): Promise<void>;
  saveStoryRevision?(revision: StoryRevisionRecord): Promise<void>;
  listStoryRevisions?(
    storyId: StoryId,
    scope?: InitiativeScope
  ): Promise<readonly StoryRevisionRecord[]>;
  promoteStorySetAtomic(params: PromoteStorySetAtomicInput): Promise<PromoteStorySetAtomicResult>;
  getStory(id: StoryId, scope?: InitiativeScope): Promise<StoryRecord | undefined>;
  listStories(
    baselineId?: RequirementsBaselineId,
    scope?: InitiativeScope
  ): Promise<readonly StoryRecord[]>;
  withBaselineLock<T>(
    baselineId: RequirementsBaselineId,
    action: () => Promise<T>,
    scope?: InitiativeScope
  ): Promise<T>;
  saveValidationRun(run: ValidationRunRecord): Promise<void>;
  getValidationRun(id: ValidationRunId | string): Promise<ValidationRunRecord | undefined>;
  listValidationRuns(filter?: { candidateSha?: string }): Promise<readonly ValidationRunRecord[]>;
  getLatestValidationRun(candidateSha: string): Promise<ValidationRunRecord | undefined>;
  saveGovernanceApproval(approval: CandidateApprovalRecord): Promise<void>;
  getGovernanceApproval(
    id: GovernanceApprovalId | string
  ): Promise<CandidateApprovalRecord | undefined>;
  listGovernanceApprovals(filter?: {
    candidateSha?: string;
    validationRunId?: string;
  }): Promise<readonly CandidateApprovalRecord[]>;
  getActiveGovernanceApproval(candidateSha: string): Promise<CandidateApprovalRecord | undefined>;
  updateGovernanceApproval(
    approval: CandidateApprovalRecord,
    expectedCurrentStatus?: GovernanceApprovalStatus
  ): Promise<void>;
  replaceGovernanceApproval(
    newApproval: CandidateApprovalRecord,
    expectedActiveApprovalId?: string
  ): Promise<void>;
  saveBacklogExportMapping(mapping: BacklogExportMapping): Promise<void>;
  getBacklogExportMapping(
    id: BacklogExportMappingId | string,
    scope?: InitiativeScope
  ): Promise<BacklogExportMapping | undefined>;
  findBacklogExportMapping(filter: {
    provider: string;
    externalContainer: string;
    storyId: StoryId | string;
    scope?: InitiativeScope;
  }): Promise<BacklogExportMapping | undefined>;
  listBacklogExportMappings(filter?: {
    baselineId?: RequirementsBaselineId | string;
    storyId?: StoryId | string;
    provider?: string;
    externalContainer?: string;
    scope?: InitiativeScope;
  }): Promise<readonly BacklogExportMapping[]>;
  updateBacklogExportMapping(mapping: BacklogExportMapping): Promise<void>;
  listBacklogExportHistory?(
    mappingId: BacklogExportMappingId | string,
    scope?: InitiativeScope
  ): Promise<readonly BacklogExportHistoryEntry[]>;
  saveContextManifest(manifest: ContextManifest): Promise<void>;
  getContextManifest(
    id: ContextManifestId | string,
    productId: ProductId | string
  ): Promise<ContextManifest | undefined>;
  listContextManifests(
    productId: ProductId | string,
    filter?: ListContextManifestsFilter
  ): Promise<readonly ContextManifest[]>;
  saveClarificationProposal(proposal: ClarificationProposal): Promise<void>;
  updateClarificationProposal(
    proposal: ClarificationProposal,
    expectedVersion?: number
  ): Promise<void>;
  getClarificationProposal(
    id: ClarificationProposalId,
    scope: InitiativeScope | PlanningScope
  ): Promise<ClarificationProposal | undefined>;
  listClarificationProposals(
    scope: InitiativeScope | PlanningScope,
    options?: { readonly sessionId?: DiscoverySessionId; readonly includeHistory?: boolean }
  ): Promise<readonly ClarificationProposal[]>;
  saveClarificationRemediationPath(path: NonDecisionRemediationPath): Promise<void>;
  updateClarificationRemediationPath(path: NonDecisionRemediationPath): Promise<void>;
  listClarificationRemediationPaths(
    scope: InitiativeScope,
    options?: { readonly sessionId?: DiscoverySessionId; readonly includeResolved?: boolean }
  ): Promise<readonly NonDecisionRemediationPath[]>;
  recordFounderDecision(params: RecordFounderDecisionPersistenceParams): Promise<void>;
  recordBulkFounderDecisions(params: {
    readonly items: readonly RecordFounderDecisionPersistenceParams[];
    readonly deduplicatedFindingTransitions: readonly FindingResolutionPersistenceItem[];
  }): Promise<void>;
  listFounderDecisionRecords(
    scope: InitiativeScope | PlanningScope,
    options?: {
      readonly sessionId?: DiscoverySessionId;
      readonly proposalId?: ClarificationProposalId;
      readonly bulkBatchId?: DecisionBulkBatchId;
    }
  ): Promise<readonly FounderDecisionRecord[]>;
  getFounderDecisionRecord(
    id: FounderDecisionId,
    scope: InitiativeScope | PlanningScope
  ): Promise<FounderDecisionRecord | undefined>;
  saveDiscoveryReconciliationRun(run: DiscoveryReconciliationRun): Promise<void>;
  updateDiscoveryReconciliationRun(run: DiscoveryReconciliationRun): Promise<void>;
  getDiscoveryReconciliationRun(
    id: DiscoveryReconciliationRunId,
    scope: InitiativeScope | PlanningScope
  ): Promise<DiscoveryReconciliationRun | undefined>;
  findDiscoveryReconciliationRunByIdempotencyKey(
    scope: InitiativeScope,
    sessionId: DiscoverySessionId,
    idempotencyKey: string
  ): Promise<DiscoveryReconciliationRun | undefined>;
  listDiscoveryReconciliationRuns(
    scope: InitiativeScope,
    options?: { readonly sessionId?: DiscoverySessionId }
  ): Promise<readonly DiscoveryReconciliationRun[]>;
  withBacklogExportLock?<T>(
    key: {
      provider: string;
      externalContainer: string;
      storyId: StoryId | string;
      scope?: InitiativeScope;
    },
    action: () => Promise<T>
  ): Promise<T>;
  checkStorageHealth?(): Promise<StorageHealthReport>;
  checkHealth?(): Promise<StorageHealthReport>;
}
