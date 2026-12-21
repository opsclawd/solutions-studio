import {
  ArchivedScopeMutationError,
  ArchivedSourceAuthorityError,
  CompanionDesignSourceMutationError,
  CrossScopeOwnershipError,
  InvalidSourceLocatorError,
  InvalidSourceSupersessionError,
  SupersededSourceRevisionError,
  assertProductCanInitiateWork,
  assertSourceActive,
  assertSourceVisibleToScope,
  classifySourceRevisionStatus,
  createActorId,
  createInitiativeId,
  createInitiativeScope,
  createProductId,
  createRequirementsBaselineId,
  createSourceId,
  createSourceRevisionId,
  diffSourceRevisions,
  evaluateContextSnapshotStaleness,
  evaluateSourceEvidenceStaleness,
  now,
  validateSourceArchiveRationale,
  validateSourceLocatorSyntax,
  type ActorId,
  type InitiativeId,
  type InitiativeScope,
  type Instant,
  type PlanningScope,
  type ProductId,
  type RequirementRevision,
  type ResolvedSourceSelection,
  type SourceEvidenceStalenessReport,
  type SourceRevisionDiff,
  type SourceRevisionId,
  type SourceRevisionStatus,
  type SourceSelectionMode,
  type SourceStalenessLookupEntry
} from '@solutions-studio/domain';
import type {
  IRequirementsRepository,
  LocatorIndexEntry,
  SourceRecord,
  SourceRevisionRecord
} from '../../ports/persistence/IRequirementsRepository.js';
import { UnknownSourceRevisionError } from '../CompileRequirementsErrors.js';
import { UnknownRequirementsBaselineError } from '../ReconciliationErrors.js';
import { UnknownInitiativeError, UnknownProductError } from './ProductErrors.js';
import { UnknownSourceError } from './SourceErrors.js';

async function resolveInitiativeOwnedByProduct(
  repository: IRequirementsRepository,
  productId: ProductId,
  rawInitiativeId: string
) {
  const initiativeId = createInitiativeId(rawInitiativeId);
  const initiative = await repository.getInitiative(initiativeId);
  if (!initiative) {
    throw new UnknownInitiativeError(initiativeId, productId);
  }
  if (initiative.productId !== productId) {
    throw new CrossScopeOwnershipError(
      `Initiative '${initiativeId}' belongs to product '${initiative.productId}', not '${productId}'`
    );
  }
  return initiative;
}

async function loadScopedSource(
  repository: IRequirementsRepository,
  productId: ProductId,
  rawSourceId: string,
  headerInitiativeId?: string
): Promise<{ source: SourceRecord; effectiveInitiativeId?: InitiativeId }> {
  let effectiveInitiativeId: InitiativeId | undefined;
  if (headerInitiativeId !== undefined) {
    const initiative = await resolveInitiativeOwnedByProduct(
      repository,
      productId,
      headerInitiativeId
    );
    effectiveInitiativeId = initiative.id;
  }

  const sourceId = createSourceId(rawSourceId);
  const source = await repository.getSource(sourceId, productId);
  if (!source) {
    throw new UnknownSourceError(sourceId, productId);
  }

  if (effectiveInitiativeId !== undefined) {
    try {
      assertSourceVisibleToScope(
        source.scope,
        createInitiativeScope(productId, effectiveInitiativeId)
      );
    } catch (error) {
      if (error instanceof CrossScopeOwnershipError) {
        throw new UnknownSourceError(sourceId, productId);
      }
      throw error;
    }
  }

  return { source, effectiveInitiativeId };
}

export interface SetActiveSourceRevisionInput {
  readonly productId: ProductId | string;
  readonly sourceId: string;
  readonly revisionId: string;
  readonly actorId: ActorId | string;
  readonly updatedAt?: Instant;
  readonly headerInitiativeId?: string;
}

export interface SetActiveSourceRevisionResult {
  readonly source: SourceRecord;
  readonly activeRevision: SourceRevisionRecord;
}

export class SetActiveSourceRevisionUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: SetActiveSourceRevisionInput): Promise<SetActiveSourceRevisionResult> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'set active source revision');

    const { source } = await loadScopedSource(
      this.repository,
      productId,
      input.sourceId,
      input.headerInitiativeId
    );
    if (source.sourceType === 'design-system' || source.sourceType === 'design-package') {
      throw new CompanionDesignSourceMutationError(
        source.id,
        source.sourceType,
        'set active source revision'
      );
    }
    assertSourceActive(source, 'change active revision');

    if (source.scope.kind === 'initiative') {
      const initiative = await this.repository.getInitiative(source.scope.initiativeId, productId);
      if (!initiative) {
        throw new UnknownInitiativeError(source.scope.initiativeId, productId);
      }
      if (initiative.lifecycleState === 'ARCHIVED' || initiative.isLegacy === true) {
        throw new ArchivedScopeMutationError(
          'initiative',
          initiative.id,
          'set active source revision'
        );
      }
    }

    const revisionId = createSourceRevisionId(input.revisionId);
    const targetRev = await this.repository.getSourceRevision(revisionId, source.scope);
    if (!targetRev || targetRev.revision.sourceId !== source.id) {
      throw new InvalidSourceSupersessionError(
        `Revision '${revisionId}' does not belong to source '${source.id}' in product '${productId}'`
      );
    }

    const updatedSource = await this.repository.setActiveSourceRevision({
      sourceId: source.id,
      productId,
      revisionId,
      updatedAt: input.updatedAt ?? now(),
      updatedBy: createActorId(input.actorId)
    });

    return {
      source: updatedSource,
      activeRevision: targetRev
    };
  }
}

export interface ArchiveSourceUseCaseInput {
  readonly productId: ProductId | string;
  readonly sourceId: string;
  readonly rationale: string;
  readonly actorId: ActorId | string;
  readonly archivedAt?: Instant;
  readonly headerInitiativeId?: string;
}

export class ArchiveSourceUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: ArchiveSourceUseCaseInput): Promise<SourceRecord> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'archive source');

    const { source } = await loadScopedSource(
      this.repository,
      productId,
      input.sourceId,
      input.headerInitiativeId
    );
    if (source.sourceType === 'design-system' || source.sourceType === 'design-package') {
      throw new CompanionDesignSourceMutationError(source.id, source.sourceType, 'archive source');
    }
    assertSourceActive(source, 'archive');

    if (source.scope.kind === 'initiative') {
      const initiative = await this.repository.getInitiative(source.scope.initiativeId, productId);
      if (!initiative) {
        throw new UnknownInitiativeError(source.scope.initiativeId, productId);
      }
      if (initiative.lifecycleState === 'ARCHIVED' || initiative.isLegacy === true) {
        throw new ArchivedScopeMutationError('initiative', initiative.id, 'archive source');
      }
    }

    const rationale = validateSourceArchiveRationale(input.rationale);
    return this.repository.archiveSource({
      sourceId: source.id,
      productId,
      rationale,
      archivedAt: input.archivedAt ?? now(),
      archivedBy: createActorId(input.actorId)
    });
  }
}

export interface DiffSourceRevisionsInput {
  readonly productId: ProductId | string;
  readonly sourceId: string;
  readonly fromRevisionId: string;
  readonly toRevisionId: string;
  readonly headerInitiativeId?: string;
}

export class DiffSourceRevisionsUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: DiffSourceRevisionsInput): Promise<SourceRevisionDiff> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }

    const { source } = await loadScopedSource(
      this.repository,
      productId,
      input.sourceId,
      input.headerInitiativeId
    );

    const fromId = createSourceRevisionId(input.fromRevisionId);
    const toId = createSourceRevisionId(input.toRevisionId);

    const [fromRecord, toRecord] = await Promise.all([
      this.repository.getSourceRevision(fromId, source.scope),
      this.repository.getSourceRevision(toId, source.scope)
    ]);

    if (!fromRecord || fromRecord.revision.sourceId !== source.id) {
      throw new UnknownSourceRevisionError(fromId);
    }
    if (!toRecord || toRecord.revision.sourceId !== source.id) {
      throw new UnknownSourceRevisionError(toId);
    }

    return diffSourceRevisions(
      {
        id: fromRecord.revision.id,
        sourceId: fromRecord.revision.sourceId,
        revision: fromRecord.revision.revision,
        contentHash: fromRecord.revision.contentHash,
        rawText: fromRecord.rawText,
        locatorIndex: fromRecord.locatorIndex
      },
      {
        id: toRecord.revision.id,
        sourceId: toRecord.revision.sourceId,
        revision: toRecord.revision.revision,
        contentHash: toRecord.revision.contentHash,
        rawText: toRecord.rawText,
        locatorIndex: toRecord.locatorIndex
      }
    );
  }
}

export interface ListSourceLocatorsInput {
  readonly productId: ProductId | string;
  readonly sourceId: string;
  readonly revisionId: string;
  readonly headerInitiativeId?: string;
}

export interface ListSourceLocatorsResult {
  readonly source: SourceRecord;
  readonly revision: SourceRevisionRecord;
  readonly status: SourceRevisionStatus;
}

export class ListSourceLocatorsUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: ListSourceLocatorsInput): Promise<ListSourceLocatorsResult> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }

    const { source } = await loadScopedSource(
      this.repository,
      productId,
      input.sourceId,
      input.headerInitiativeId
    );
    const revId = createSourceRevisionId(input.revisionId);
    const revision = await this.repository.getSourceRevision(revId, source.scope);
    if (!revision || revision.revision.sourceId !== source.id) {
      throw new UnknownSourceRevisionError(revId);
    }

    const status = classifySourceRevisionStatus(
      source,
      revision.revision.id,
      source.latestRevision?.id
    );
    return { source, revision, status };
  }
}

export interface ResolveSourceLocatorInput {
  readonly productId: ProductId | string;
  readonly sourceId: string;
  readonly revisionId: string;
  readonly locator: string;
  readonly headerInitiativeId?: string;
}

export interface ResolveSourceLocatorResult {
  readonly source: SourceRecord;
  readonly revision: SourceRevisionRecord;
  readonly status: SourceRevisionStatus;
  readonly locator: LocatorIndexEntry;
}

export class ResolveSourceLocatorUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: ResolveSourceLocatorInput): Promise<ResolveSourceLocatorResult> {
    const validLocator = validateSourceLocatorSyntax(input.locator);
    const { source, revision, status } = await new ListSourceLocatorsUseCase(
      this.repository
    ).execute({
      productId: input.productId,
      sourceId: input.sourceId,
      revisionId: input.revisionId,
      ...(input.headerInitiativeId !== undefined
        ? { headerInitiativeId: input.headerInitiativeId }
        : {})
    });

    const entry = await this.repository.resolveLocator(
      revision.revision.id,
      validLocator,
      source.scope
    );
    if (!entry) {
      throw new InvalidSourceLocatorError(
        validLocator,
        revision.revision.id,
        'locator was not found in this source revision'
      );
    }

    return { source, revision, status, locator: entry };
  }
}

export interface SourceSelectionEntryInput {
  readonly sourceId?: string;
  readonly sourceRevisionId?: string;
}

export interface ResolvePlanningSourceSelectionInput {
  readonly scope: PlanningScope;
  readonly selections: readonly SourceSelectionEntryInput[];
  readonly selectionMode?: SourceSelectionMode;
}

export interface ResolvePlanningSourceSelectionResult {
  readonly selectionMode: SourceSelectionMode;
  readonly resolvedSelections: readonly ResolvedSourceSelection[];
  readonly resolvedRecords: readonly SourceRevisionRecord[];
  readonly staleness: SourceEvidenceStalenessReport;
}

export class ResolvePlanningSourceSelectionUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(
    input: ResolvePlanningSourceSelectionInput
  ): Promise<ResolvePlanningSourceSelectionResult> {
    const selectionMode: SourceSelectionMode = input.selectionMode ?? 'current';
    const resolvedSelections: ResolvedSourceSelection[] = [];
    const resolvedRecords: SourceRevisionRecord[] = [];
    const lookupEntries = new Map<SourceRevisionId, SourceStalenessLookupEntry>();
    const seenRevisionIds = new Set<SourceRevisionId>();

    for (const item of input.selections) {
      let source: SourceRecord | undefined;
      let revRecord: SourceRevisionRecord | undefined;

      if (item.sourceRevisionId !== undefined) {
        const revId = createSourceRevisionId(item.sourceRevisionId);
        revRecord = await this.repository.getSourceRevision(revId, input.scope);
        if (!revRecord) {
          throw new UnknownSourceRevisionError(revId);
        }
        source = await this.repository.getSourceForScope(revRecord.revision.sourceId, input.scope);
        if (!source) {
          throw new UnknownSourceRevisionError(revId);
        }
      } else if (item.sourceId !== undefined) {
        const sourceId = createSourceId(item.sourceId);
        source = await this.repository.getSourceForScope(sourceId, input.scope);
        if (!source) {
          throw new UnknownSourceError(sourceId, input.scope.productId);
        }
        const targetRevId = source.activeRevisionId ?? source.latestRevision?.id;
        if (!targetRevId) {
          throw new UnknownSourceError(sourceId, input.scope.productId);
        }
        revRecord = await this.repository.getSourceRevision(targetRevId, input.scope);
        if (!revRecord) {
          throw new UnknownSourceRevisionError(targetRevId);
        }
      } else {
        continue;
      }

      const revisionStatus = classifySourceRevisionStatus(
        source,
        revRecord.revision.id,
        source.latestRevision?.id
      );

      if (selectionMode === 'current') {
        if (revisionStatus === 'ARCHIVED') {
          throw new ArchivedSourceAuthorityError(source.id, revRecord.revision.id);
        }
        if (revisionStatus === 'SUPERSEDED') {
          throw new SupersededSourceRevisionError(
            source.id,
            revRecord.revision.id,
            source.activeRevisionId ?? source.latestRevision?.id
          );
        }
      }

      if (!seenRevisionIds.has(revRecord.revision.id)) {
        seenRevisionIds.add(revRecord.revision.id);
        resolvedRecords.push(revRecord);
      }

      resolvedSelections.push({
        sourceId: source.id,
        sourceTitle: source.title,
        sourceType: source.sourceType,
        sourceCategory: source.category,
        sourceLifecycleState: source.lifecycleState,
        revisionId: revRecord.revision.id,
        revisionNumber: revRecord.revision.revision,
        contentHash: revRecord.revision.contentHash,
        revisionStatus,
        isCurrentAuthority: revisionStatus === 'ACTIVE',
        ...(source.activeRevisionId !== undefined
          ? { activeRevisionId: source.activeRevisionId }
          : {}),
        ...(revRecord.revision.supersedes !== undefined
          ? { supersedes: revRecord.revision.supersedes }
          : {})
      });

      const activeRev = source.activeRevision ?? source.latestRevision;
      lookupEntries.set(revRecord.revision.id, {
        source: {
          id: source.id,
          title: source.title,
          sourceType: source.sourceType,
          category: source.category,
          lifecycleState: source.lifecycleState,
          activeRevisionId: source.activeRevisionId
        },
        referencedRevision: revRecord.revision,
        ...(activeRev !== undefined ? { activeRevision: activeRev } : {})
      });
    }

    const staleness = evaluateContextSnapshotStaleness([...seenRevisionIds], (revId) =>
      lookupEntries.get(revId)
    );

    return {
      selectionMode,
      resolvedSelections,
      resolvedRecords,
      staleness
    };
  }
}

export interface GetSourceImpactInput {
  readonly productId: ProductId | string;
  readonly sourceId: string;
  readonly headerInitiativeId?: string;
}

export interface SourceImpactBaselineMatch {
  readonly baselineId: string;
  readonly initiativeId: string;
  readonly createdAt: Instant;
  readonly isStale: boolean;
  readonly referencedRevisionIds: readonly SourceRevisionId[];
}

export interface SourceImpactRequirementRevisionMatch {
  readonly requirementRevisionId: string;
  readonly requirementId: string;
  readonly initiativeId: string;
  readonly reviewState: string;
  readonly referencedRevisionId: SourceRevisionId;
  readonly isStale: boolean;
}

export interface GetSourceImpactResult {
  readonly source: SourceRecord;
  readonly affectedBaselines: readonly SourceImpactBaselineMatch[];
  readonly affectedRequirementRevisions: readonly SourceImpactRequirementRevisionMatch[];
  readonly staleness: SourceEvidenceStalenessReport;
}

export class GetSourceImpactUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: GetSourceImpactInput): Promise<GetSourceImpactResult> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }

    const { source, effectiveInitiativeId } = await loadScopedSource(
      this.repository,
      productId,
      input.sourceId,
      input.headerInitiativeId
    );

    const sourceRevisions = await this.repository.listSourceRevisions(source.id, source.scope);
    const revisionMap = new Map(sourceRevisions.map((r) => [r.id, r]));
    const activeRev = source.activeRevision ?? source.latestRevision;

    const initiatives = await this.repository.listInitiatives(productId);
    const sourceScope = source.scope;
    const scopedInitiatives =
      effectiveInitiativeId !== undefined
        ? initiatives.filter((i) => i.id === effectiveInitiativeId)
        : sourceScope.kind === 'initiative'
          ? initiatives.filter((i) => i.id === sourceScope.initiativeId)
          : initiatives;

    const affectedBaselines: SourceImpactBaselineMatch[] = [];
    const affectedRequirementRevisions: SourceImpactRequirementRevisionMatch[] = [];
    const evaluatedReqRevisions: RequirementRevision[] = [];

    for (const initiative of scopedInitiatives) {
      const initScope: InitiativeScope = createInitiativeScope(productId, initiative.id);
      const [baselines, reqIds] = await Promise.all([
        this.repository.listRequirementsBaselines(initScope),
        this.repository.listRequirementIds(initScope)
      ]);

      const latestReqRevisions: RequirementRevision[] = [];
      const reqRevById = new Map<string, RequirementRevision>();
      for (const reqId of reqIds) {
        const revs = await this.repository.listRequirementRevisions(reqId, initScope);
        for (const r of revs) {
          reqRevById.set(r.id, r);
        }
        const latest = revs[revs.length - 1];
        if (latest) {
          latestReqRevisions.push(latest);
        }
      }

      for (const baseline of baselines) {
        const referencedRevIds = new Set<SourceRevisionId>();
        for (const memberId of baseline.requirementRevisions) {
          const memberRev = reqRevById.get(memberId);
          if (!memberRev) continue;
          for (const ev of memberRev.evidence) {
            if (revisionMap.has(ev.sourceRevisionId)) {
              referencedRevIds.add(ev.sourceRevisionId);
            }
          }
        }
        if (referencedRevIds.size > 0) {
          const isStale = [...referencedRevIds].some(
            (revId) =>
              classifySourceRevisionStatus(source, revId, source.latestRevision?.id) !== 'ACTIVE'
          );
          affectedBaselines.push({
            baselineId: baseline.id,
            initiativeId: initiative.id,
            createdAt: baseline.createdAt,
            isStale,
            referencedRevisionIds: [...referencedRevIds].sort()
          });
        }
      }

      for (const reqRev of latestReqRevisions) {
        const matchedSourceRevIds = new Set<SourceRevisionId>();
        for (const ev of reqRev.evidence) {
          if (revisionMap.has(ev.sourceRevisionId)) {
            matchedSourceRevIds.add(ev.sourceRevisionId);
          }
        }
        if (matchedSourceRevIds.size > 0) {
          evaluatedReqRevisions.push(reqRev);
          for (const refRevId of matchedSourceRevIds) {
            const isStale =
              classifySourceRevisionStatus(source, refRevId, source.latestRevision?.id) !==
              'ACTIVE';
            affectedRequirementRevisions.push({
              requirementRevisionId: reqRev.id,
              requirementId: reqRev.requirementId,
              initiativeId: initiative.id,
              reviewState: reqRev.reviewState,
              referencedRevisionId: refRevId,
              isStale
            });
          }
        }
      }
    }

    const staleness = evaluateSourceEvidenceStaleness({
      requirementRevisions: evaluatedReqRevisions,
      resolveRevision: (revId) => {
        const rev = revisionMap.get(revId);
        if (!rev) return undefined;
        return {
          source: {
            id: source.id,
            title: source.title,
            sourceType: source.sourceType,
            category: source.category,
            lifecycleState: source.lifecycleState,
            activeRevisionId: source.activeRevisionId
          },
          referencedRevision: rev,
          ...(activeRev !== undefined ? { activeRevision: activeRev } : {})
        };
      }
    });

    return {
      source,
      affectedBaselines,
      affectedRequirementRevisions,
      staleness
    };
  }
}

export interface EvaluateBaselineSourceStalenessInput {
  readonly baselineId: string;
  readonly scope: InitiativeScope;
}

export interface EvaluateBaselineSourceStalenessResult {
  readonly baselineId: string;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly staleness: SourceEvidenceStalenessReport;
}

export class EvaluateBaselineSourceStalenessUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(
    input: EvaluateBaselineSourceStalenessInput
  ): Promise<EvaluateBaselineSourceStalenessResult> {
    const baselineId = createRequirementsBaselineId(input.baselineId);
    const baseline = await this.repository.getRequirementsBaseline(baselineId, input.scope);
    if (!baseline) {
      throw new UnknownRequirementsBaselineError(baselineId);
    }

    const memberRevisions: RequirementRevision[] = [];
    for (const reqRevId of baseline.requirementRevisions) {
      const rev = await this.repository.getRequirementRevision(reqRevId, input.scope);
      if (rev) {
        memberRevisions.push(rev);
      }
    }

    const lookupMap = new Map<SourceRevisionId, SourceStalenessLookupEntry>();
    for (const reqRev of memberRevisions) {
      for (const ev of reqRev.evidence) {
        if (lookupMap.has(ev.sourceRevisionId)) continue;
        const revRec = await this.repository.getSourceRevision(ev.sourceRevisionId, input.scope);
        if (!revRec) continue;
        const source = await this.repository.getSourceForScope(
          revRec.revision.sourceId,
          input.scope
        );
        if (!source) continue;
        const activeRev = source.activeRevision ?? source.latestRevision;
        lookupMap.set(ev.sourceRevisionId, {
          source: {
            id: source.id,
            title: source.title,
            sourceType: source.sourceType,
            category: source.category,
            lifecycleState: source.lifecycleState,
            activeRevisionId: source.activeRevisionId
          },
          referencedRevision: revRec.revision,
          ...(activeRev !== undefined ? { activeRevision: activeRev } : {})
        });
      }
    }

    const staleness = evaluateSourceEvidenceStaleness({
      requirementRevisions: memberRevisions,
      resolveRevision: (revId) => lookupMap.get(revId)
    });

    return {
      baselineId: baseline.id,
      productId: input.scope.productId,
      initiativeId: input.scope.initiativeId,
      staleness
    };
  }
}
