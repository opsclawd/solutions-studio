import type { CandidateFinding } from './CandidateFinding.js';
import type { EvidenceLocator } from './EvidenceLocator.js';
import type { RequirementRevision } from './RequirementRevision.js';
import type {
  Source,
  SourceCategory,
  SourceLifecycleState,
  SourceRevisionStatus,
  SourceType
} from './Source.js';
import { classifySourceRevisionStatus } from './Source.js';
import type { SourceRevision } from './SourceRevision.js';
import type { FindingId, RequirementRevisionId, SourceId, SourceRevisionId } from './ids.js';

export type SourceStalenessCause =
  'SOURCE_REVISION_SUPERSEDED' | 'SOURCE_ARCHIVED' | 'SOURCE_ACTIVE_REVISION_CHANGED';

export type SourceSelectionMode = 'current' | 'historical';

export interface StaleSourceInput {
  readonly sourceId: SourceId;
  readonly sourceTitle?: string;
  readonly sourceType: SourceType;
  readonly sourceCategory?: SourceCategory;
  readonly referencedRevisionId: SourceRevisionId;
  readonly referencedRevisionNumber?: number;
  readonly referencedContentHash?: string;
  readonly cause: SourceStalenessCause;
  readonly activeRevisionId?: SourceRevisionId;
  readonly activeRevisionNumber?: number;
  readonly activeContentHash?: string;
  readonly affectedRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly affectedFindingIds: readonly FindingId[];
  readonly affectedLocators: readonly EvidenceLocator[];
}

export interface SourceEvidenceStalenessReport {
  readonly isStale: boolean;
  readonly staleReferenceCount: number;
  readonly staleInputs: readonly StaleSourceInput[];
}

export interface ResolvedSourceSelection {
  readonly sourceId: SourceId;
  readonly sourceTitle?: string;
  readonly sourceType: SourceType;
  readonly sourceCategory?: SourceCategory;
  readonly sourceLifecycleState: SourceLifecycleState;
  readonly revisionId: SourceRevisionId;
  readonly revisionNumber: number;
  readonly contentHash: string;
  readonly revisionStatus: SourceRevisionStatus;
  readonly isCurrentAuthority: boolean;
  readonly activeRevisionId?: SourceRevisionId;
  readonly supersedes?: SourceRevisionId;
}

export interface SourceStalenessLookupEntry {
  readonly source: Pick<
    Source,
    'id' | 'title' | 'sourceType' | 'category' | 'lifecycleState' | 'activeRevisionId'
  >;
  readonly referencedRevision: Pick<SourceRevision, 'id' | 'sourceId' | 'revision' | 'contentHash'>;
  readonly activeRevision?: Pick<SourceRevision, 'id' | 'revision' | 'contentHash'>;
}

interface MutableStaleAccumulator {
  readonly entry: SourceStalenessLookupEntry;
  readonly cause: SourceStalenessCause;
  readonly requirementRevisionIds: Set<RequirementRevisionId>;
  readonly findingIds: Set<FindingId>;
  readonly locators: Set<EvidenceLocator>;
  referenceCount: number;
}

function classifyStalenessCause(
  entry: SourceStalenessLookupEntry
): SourceStalenessCause | undefined {
  const status = classifySourceRevisionStatus(
    entry.source,
    entry.referencedRevision.id,
    entry.activeRevision?.id
  );
  if (status === 'ACTIVE') {
    return undefined;
  }
  if (status === 'ARCHIVED') {
    return 'SOURCE_ARCHIVED';
  }
  if (entry.activeRevision && entry.activeRevision.revision < entry.referencedRevision.revision) {
    return 'SOURCE_ACTIVE_REVISION_CHANGED';
  }
  return 'SOURCE_REVISION_SUPERSEDED';
}

export function evaluateSourceEvidenceStaleness(params: {
  readonly requirementRevisions?: readonly Pick<RequirementRevision, 'id' | 'evidence'>[];
  readonly findings?: readonly Pick<CandidateFinding, 'id' | 'evidence'>[];
  readonly resolveRevision: (
    revisionId: SourceRevisionId
  ) => SourceStalenessLookupEntry | undefined;
}): SourceEvidenceStalenessReport {
  const grouped = new Map<SourceRevisionId, MutableStaleAccumulator>();
  let staleReferenceCount = 0;

  const recordReference = (
    revisionId: SourceRevisionId,
    locator: EvidenceLocator | undefined,
    reqRevId?: RequirementRevisionId,
    findingId?: FindingId
  ) => {
    const entry = params.resolveRevision(revisionId);
    if (!entry) {
      return;
    }
    const cause = classifyStalenessCause(entry);
    if (!cause) {
      return;
    }

    staleReferenceCount++;
    let acc = grouped.get(revisionId);
    if (!acc) {
      acc = {
        entry,
        cause,
        requirementRevisionIds: new Set<RequirementRevisionId>(),
        findingIds: new Set<FindingId>(),
        locators: new Set<EvidenceLocator>(),
        referenceCount: 0
      };
      grouped.set(revisionId, acc);
    }
    acc.referenceCount++;
    if (reqRevId !== undefined) {
      acc.requirementRevisionIds.add(reqRevId);
    }
    if (findingId !== undefined) {
      acc.findingIds.add(findingId);
    }
    if (locator !== undefined) {
      acc.locators.add(locator);
    }
  };

  for (const reqRev of params.requirementRevisions ?? []) {
    for (const ev of reqRev.evidence) {
      recordReference(ev.sourceRevisionId, ev.locator, reqRev.id, undefined);
    }
  }

  for (const finding of params.findings ?? []) {
    for (const ev of finding.evidence) {
      recordReference(ev.sourceRevisionId, ev.locator, undefined, finding.id);
    }
  }

  const staleInputs: StaleSourceInput[] = [...grouped.values()]
    .map((acc): StaleSourceInput => {
      const { entry, cause } = acc;
      return Object.freeze({
        sourceId: entry.source.id,
        ...(entry.source.title !== undefined ? { sourceTitle: entry.source.title } : {}),
        sourceType: entry.source.sourceType,
        ...(entry.source.category !== undefined ? { sourceCategory: entry.source.category } : {}),
        referencedRevisionId: entry.referencedRevision.id,
        referencedRevisionNumber: entry.referencedRevision.revision,
        referencedContentHash: entry.referencedRevision.contentHash,
        cause,
        ...(entry.activeRevision !== undefined
          ? {
              activeRevisionId: entry.activeRevision.id,
              activeRevisionNumber: entry.activeRevision.revision,
              activeContentHash: entry.activeRevision.contentHash
            }
          : entry.source.activeRevisionId !== undefined
            ? { activeRevisionId: entry.source.activeRevisionId }
            : {}),
        affectedRequirementRevisionIds: [...acc.requirementRevisionIds].sort(),
        affectedFindingIds: [...acc.findingIds].sort(),
        affectedLocators: [...acc.locators].sort()
      });
    })
    .sort((a, b) => {
      const bySource = a.sourceId.localeCompare(b.sourceId);
      return bySource !== 0
        ? bySource
        : a.referencedRevisionId.localeCompare(b.referencedRevisionId);
    });

  return Object.freeze({
    isStale: staleInputs.length > 0,
    staleReferenceCount,
    staleInputs
  });
}

export function evaluateContextSnapshotStaleness(
  pinnedSourceRevisionIds: readonly SourceRevisionId[],
  resolveRevision: (revisionId: SourceRevisionId) => SourceStalenessLookupEntry | undefined
): SourceEvidenceStalenessReport {
  const uniqueIds = [...new Set(pinnedSourceRevisionIds)].sort();
  const staleInputs: StaleSourceInput[] = [];

  for (const revisionId of uniqueIds) {
    const entry = resolveRevision(revisionId);
    if (!entry) {
      continue;
    }
    const cause = classifyStalenessCause(entry);
    if (!cause) {
      continue;
    }
    staleInputs.push(
      Object.freeze({
        sourceId: entry.source.id,
        ...(entry.source.title !== undefined ? { sourceTitle: entry.source.title } : {}),
        sourceType: entry.source.sourceType,
        ...(entry.source.category !== undefined ? { sourceCategory: entry.source.category } : {}),
        referencedRevisionId: entry.referencedRevision.id,
        referencedRevisionNumber: entry.referencedRevision.revision,
        referencedContentHash: entry.referencedRevision.contentHash,
        cause,
        ...(entry.activeRevision !== undefined
          ? {
              activeRevisionId: entry.activeRevision.id,
              activeRevisionNumber: entry.activeRevision.revision,
              activeContentHash: entry.activeRevision.contentHash
            }
          : entry.source.activeRevisionId !== undefined
            ? { activeRevisionId: entry.source.activeRevisionId }
            : {}),
        affectedRequirementRevisionIds: [],
        affectedFindingIds: [],
        affectedLocators: []
      })
    );
  }

  return Object.freeze({
    isStale: staleInputs.length > 0,
    staleReferenceCount: staleInputs.length,
    staleInputs
  });
}
