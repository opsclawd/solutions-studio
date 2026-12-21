import {
  LEGACY_PRODUCT_SCOPE,
  classifySourceRevisionStatus,
  createRequirementsBaselineId,
  createSourceRevisionId,
  evaluateSourceEvidenceStaleness,
  type InitiativeScope,
  type RequirementsBaseline,
  type RequirementsBaselineId,
  type RequirementRevision,
  type CandidateFinding,
  type SourceEvidenceStalenessReport,
  type SourceRevisionId,
  type SourceRevisionStatus,
  type SourceStalenessLookupEntry,
  type SourceType
} from '@solutions-studio/domain';
import type {
  IRequirementsRepository,
  ReconciliationRecord,
  ProjectionRecord
} from '../ports/persistence/IRequirementsRepository.js';
import {
  UnknownRequirementRevisionError,
  UnknownRequirementsBaselineError
} from './ReconciliationErrors.js';
import { resolveRevisionLineage } from './resolveRevisionLineage.js';

export interface EvidenceExcerpt {
  readonly sourceRevisionId: string;
  readonly locator: string;
  readonly headingPath: string;
  readonly blockLabel: string;
  readonly blockLabelSource?: 'explicit-section' | 'sequential-ordinal';
  readonly text: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly sourceId?: string;
  readonly sourceTitle?: string;
  readonly sourceType?: SourceType;
  readonly sourceCategory?: string;
  readonly revisionNumber?: number;
  readonly contentHash?: string;
  readonly revisionStatus?: SourceRevisionStatus;
  readonly activeRevisionId?: string;
  readonly supersedes?: string;
  readonly isStale?: boolean;
}

export interface RevisionLineageEntry {
  readonly revisionId: string;
  readonly requirementId: string;
}

export interface RequirementsReviewState {
  readonly baseline?: RequirementsBaseline;
  readonly requirementRevisions: readonly RequirementRevision[];
  readonly findings: readonly CandidateFinding[];
  readonly reconciliationHistory: readonly ReconciliationRecord[];
  readonly evidenceExcerpts: readonly EvidenceExcerpt[];
  readonly projections: readonly ProjectionRecord[];
  readonly revisionLineage: readonly RevisionLineageEntry[];
  readonly availableBaselines?: readonly string[];
  readonly sourceStaleness?: SourceEvidenceStalenessReport;
}

export interface GetRequirementsReviewStateInput {
  readonly baselineId?: RequirementsBaselineId | string;
  readonly scope?: InitiativeScope;
}

export class GetRequirementsReviewStateUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async listBaselines(scope?: InitiativeScope): Promise<readonly RequirementsBaseline[]> {
    return this.repository.listRequirementsBaselines(scope);
  }

  async get(input: GetRequirementsReviewStateInput = {}): Promise<RequirementsReviewState> {
    let baseline: RequirementsBaseline | undefined = undefined;
    const revisions: RequirementRevision[] = [];
    const allBaselines = await this.repository.listRequirementsBaselines(input.scope);
    const allProjections = await this.repository.listProjectionRecords(undefined, input.scope);

    if (input.baselineId) {
      const baselineId = createRequirementsBaselineId(input.baselineId);
      const foundBaseline = await this.repository.getRequirementsBaseline(baselineId, input.scope);
      if (!foundBaseline) {
        throw new UnknownRequirementsBaselineError(input.baselineId);
      }
      baseline = foundBaseline;

      const baselineMemberReqIds = new Set<string>();
      for (const revId of foundBaseline.requirementRevisions) {
        const rev = await this.repository.getRequirementRevision(revId, input.scope);
        if (!rev) {
          throw new UnknownRequirementRevisionError(revId);
        }
        baselineMemberReqIds.add(rev.requirementId);
        const memberRevs = await this.repository.listRequirementRevisions(
          rev.requirementId,
          input.scope
        );
        const latest = memberRevs.length > 0 ? memberRevs[memberRevs.length - 1] : rev;
        revisions.push(latest);
      }

      const baselineProjections = allProjections.filter((p) => p.baselineId === baselineId);
      const projectionIds = new Set(baselineProjections.map((p) => p.id));

      const reqIds = await this.repository.listRequirementIds(input.scope);
      for (const reqId of reqIds) {
        if (baselineMemberReqIds.has(reqId)) continue;
        const revs = await this.repository.listRequirementRevisions(reqId, input.scope);
        const isAssociated = revs.some(
          (r) =>
            r.baselineId === baselineId ||
            (r.originatingProjectionId && projectionIds.has(r.originatingProjectionId))
        );
        if (isAssociated && revs.length > 0) {
          const latest = revs[revs.length - 1];
          if (!revisions.some((r) => r.id === latest.id)) {
            revisions.push(latest);
          }
        }
      }
    } else {
      const reqIds = await this.repository.listRequirementIds(input.scope);
      for (const reqId of reqIds) {
        const revs = await this.repository.listRequirementRevisions(reqId, input.scope);
        if (revs.length > 0) {
          revisions.push(revs[revs.length - 1]);
        }
      }
    }

    if (revisions.length === 0) {
      return {
        baseline,
        requirementRevisions: Object.freeze([]),
        findings: Object.freeze([]),
        reconciliationHistory: Object.freeze([]),
        evidenceExcerpts: Object.freeze([]),
        projections: Object.freeze([...allProjections]),
        revisionLineage: Object.freeze([]),
        availableBaselines: Object.freeze(allBaselines.map((b) => b.id))
      };
    }

    const proposedIds = revisions.map((r) => r.id);
    const lineage = await resolveRevisionLineage(proposedIds, (id) =>
      this.repository.getRequirementRevision(id, input.scope)
    );

    const revisionMap = new Map<string, RequirementRevision>();
    for (const rev of revisions) {
      revisionMap.set(rev.id, rev);
    }

    const revisionLineage: RevisionLineageEntry[] = [];
    for (const revId of lineage.closure) {
      const inHand = revisionMap.get(revId);
      if (inHand) {
        revisionLineage.push({ revisionId: revId, requirementId: inHand.requirementId });
      } else {
        const ancestor = await this.repository.getRequirementRevision(revId, input.scope);
        if (ancestor) {
          revisionLineage.push({ revisionId: revId, requirementId: ancestor.requirementId });
        }
      }
    }

    const allFindings = await this.repository.listCandidateFindings(input.scope);
    const inScopeFindings = allFindings.filter(
      (f) =>
        f.affectedRequirementRevisions.length === 0 ||
        f.affectedRequirementRevisions.some((revId) => lineage.closure.has(revId))
    );

    const inScopeFindingIds = new Set<string>(inScopeFindings.map((f) => f.id));
    const inScopeRequirementIds = new Set<string>(revisions.map((r) => r.requirementId));

    const allReconciliation = await this.repository.listAllReconciliationRecords(input.scope);
    const inScopeReconciliation = allReconciliation.filter((rec) => {
      if (rec.entityType === 'requirement') {
        return (
          inScopeRequirementIds.has(rec.entityId) || lineage.closure.has(rec.requirementRevisionId)
        );
      }
      if (rec.entityType === 'finding') {
        return inScopeFindingIds.has(rec.entityId);
      }
      return false;
    });

    const seenExcerptKeys = new Set<string>();
    const evidenceExcerpts: EvidenceExcerpt[] = [];
    const lookupCache = new Map<SourceRevisionId, SourceStalenessLookupEntry | null>();

    const resolveLookupEntry = async (
      sourceRevisionId: SourceRevisionId
    ): Promise<SourceStalenessLookupEntry | undefined> => {
      if (lookupCache.has(sourceRevisionId)) {
        return lookupCache.get(sourceRevisionId) ?? undefined;
      }
      const revRec = await this.repository.getSourceRevision(sourceRevisionId, input.scope);
      if (!revRec) {
        lookupCache.set(sourceRevisionId, null);
        return undefined;
      }
      const effectiveScope = input.scope ?? revRec.revision.scope ?? LEGACY_PRODUCT_SCOPE;
      const source = await this.repository.getSourceForScope(
        revRec.revision.sourceId,
        effectiveScope
      );
      if (!source) {
        lookupCache.set(sourceRevisionId, null);
        return undefined;
      }
      const activeRev = source.activeRevision ?? source.latestRevision;
      const entry: SourceStalenessLookupEntry = {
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
      };
      lookupCache.set(sourceRevisionId, entry);
      return entry;
    };

    const collectRef = async (sourceRevisionId: string, locator: string) => {
      const key = `${sourceRevisionId}::${locator}`;
      if (seenExcerptKeys.has(key)) return;
      seenExcerptKeys.add(key);

      const typedRevId = createSourceRevisionId(sourceRevisionId);
      const [entry, lookupEntry, revRec] = await Promise.all([
        this.repository.resolveLocator(typedRevId, locator, input.scope),
        resolveLookupEntry(typedRevId),
        this.repository.getSourceRevision(typedRevId, input.scope)
      ]);
      if (entry) {
        const revisionStatus = lookupEntry
          ? classifySourceRevisionStatus(
              lookupEntry.source,
              lookupEntry.referencedRevision.id,
              lookupEntry.activeRevision?.id
            )
          : undefined;
        evidenceExcerpts.push({
          sourceRevisionId,
          locator: entry.locator,
          headingPath: entry.headingPath,
          blockLabel: entry.blockLabel,
          blockLabelSource: entry.blockLabelSource,
          text: entry.text,
          startLine: entry.startLine,
          endLine: entry.endLine,
          ...(lookupEntry
            ? {
                sourceId: lookupEntry.source.id,
                ...(lookupEntry.source.title !== undefined
                  ? { sourceTitle: lookupEntry.source.title }
                  : {}),
                sourceType: lookupEntry.source.sourceType,
                ...(lookupEntry.source.category !== undefined
                  ? { sourceCategory: lookupEntry.source.category }
                  : {}),
                revisionNumber: lookupEntry.referencedRevision.revision,
                contentHash: lookupEntry.referencedRevision.contentHash,
                revisionStatus,
                ...(lookupEntry.source.activeRevisionId !== undefined
                  ? { activeRevisionId: lookupEntry.source.activeRevisionId }
                  : {}),
                ...(revRec?.revision.supersedes !== undefined
                  ? { supersedes: revRec.revision.supersedes }
                  : {}),
                isStale: revisionStatus !== undefined && revisionStatus !== 'ACTIVE'
              }
            : {})
        });
      } else if (locator.startsWith('design:') || locator.startsWith('repo:')) {
        const isDesign = locator.startsWith('design:');
        const revisionStatus = lookupEntry
          ? classifySourceRevisionStatus(
              lookupEntry.source,
              lookupEntry.referencedRevision.id,
              lookupEntry.activeRevision?.id
            )
          : undefined;
        evidenceExcerpts.push({
          sourceRevisionId,
          locator,
          headingPath: isDesign ? 'Design Artifact' : 'Repository Snapshot',
          blockLabel: locator,
          text: isDesign
            ? `Design evidence reference: ${locator}`
            : `Repository snapshot evidence reference: ${locator}`,
          startLine: 1,
          endLine: 1,
          ...(lookupEntry
            ? {
                sourceId: lookupEntry.source.id,
                ...(lookupEntry.source.title !== undefined
                  ? { sourceTitle: lookupEntry.source.title }
                  : {}),
                sourceType: lookupEntry.source.sourceType,
                ...(lookupEntry.source.category !== undefined
                  ? { sourceCategory: lookupEntry.source.category }
                  : {}),
                revisionNumber: lookupEntry.referencedRevision.revision,
                contentHash: lookupEntry.referencedRevision.contentHash,
                revisionStatus,
                ...(lookupEntry.source.activeRevisionId !== undefined
                  ? { activeRevisionId: lookupEntry.source.activeRevisionId }
                  : {}),
                ...(revRec?.revision.supersedes !== undefined
                  ? { supersedes: revRec.revision.supersedes }
                  : {}),
                isStale: revisionStatus !== undefined && revisionStatus !== 'ACTIVE'
              }
            : {})
        });
      }
    };

    for (const rev of revisions) {
      for (const ev of rev.evidence) {
        await collectRef(ev.sourceRevisionId, ev.locator);
      }
    }

    for (const f of inScopeFindings) {
      for (const ev of f.evidence) {
        await collectRef(ev.sourceRevisionId, ev.locator);
      }
    }

    const sourceStaleness = evaluateSourceEvidenceStaleness({
      requirementRevisions: revisions,
      findings: inScopeFindings,
      resolveRevision: (revId) => lookupCache.get(revId) ?? undefined
    });

    return {
      baseline,
      requirementRevisions: Object.freeze(revisions),
      findings: Object.freeze(inScopeFindings),
      reconciliationHistory: Object.freeze(inScopeReconciliation),
      evidenceExcerpts: Object.freeze(evidenceExcerpts),
      projections: Object.freeze([...allProjections]),
      revisionLineage: Object.freeze(revisionLineage),
      availableBaselines: Object.freeze(allBaselines.map((b) => b.id)),
      sourceStaleness
    };
  }
}
