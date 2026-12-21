import type {
  RequirementId,
  RequirementRevisionId,
  RequirementsBaselineId,
  SourceId,
  SourceRevisionId,
  StoryId
} from '../requirements/ids.js';
import type { RequirementRevision } from '../requirements/RequirementRevision.js';
import type { RequirementsBaseline } from '../requirements/RequirementsBaseline.js';
import type { SourceRevision } from '../requirements/SourceRevision.js';
import type { Source } from '../requirements/Source.js';
import type {
  ContextManifestId,
  DesignArtifactId,
  DesignArtifactRevisionId
} from '../product/ids.js';
import type { ContextManifest } from '../product/ContextManifest.js';
import type {
  DesignArtifact,
  DesignArtifactRevision,
  VisualIntentStatus
} from '../product/DesignArtifact.js';
import type { BacklogExportMapping } from '../backlog/BacklogExportMapping.js';
import type { BacklogExportMappingId } from '../backlog/ids.js';
import type { ClarificationProposal } from './ClarificationProposal.js';
import type { ClarificationProposalId } from './ids.js';

export type BaselineStalenessReason =
  | 'BASELINE_SUPERSEDED'
  | 'REQUIREMENT_REVISION_SUPERSEDED'
  | 'SOURCE_REVISION_SUPERSEDED'
  | 'SOURCE_ARCHIVED'
  | 'DESIGN_REVISION_SUPERSEDED'
  | 'DESIGN_ARTIFACT_ARCHIVED';

export interface StaleBaselineMarker {
  readonly baselineId: RequirementsBaselineId;
  readonly reasons: readonly BaselineStalenessReason[];
  readonly supersededByBaselineId?: RequirementsBaselineId;
  readonly staleRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly staleSourceRevisionIds: readonly SourceRevisionId[];
  readonly staleDesignRevisionIds: readonly DesignArtifactRevisionId[];
  readonly readableAsHistoricalRecord: true;
}

export interface StaleProjectionMarker {
  readonly projectionId: string;
  readonly storyId?: StoryId;
  readonly baselineId: RequirementsBaselineId;
  readonly target: string;
  readonly status: string;
  readonly reasons: readonly string[];
  readonly staleRequirementRevisionIds: readonly RequirementRevisionId[];
}

export interface StaleContextManifestMarker {
  readonly contextManifestId: ContextManifestId;
  readonly operationType: string;
  readonly reasons: readonly string[];
  readonly staleSourceIds: readonly SourceId[];
  readonly staleDesignArtifactIds: readonly DesignArtifactId[];
  readonly newerFounderDecisionSourceRevisionIds: readonly SourceRevisionId[];
}

export interface StaleDesignReferenceMarker {
  readonly designArtifactId: DesignArtifactId;
  readonly designRevisionId: DesignArtifactRevisionId;
  readonly revisionNumber: number;
  readonly supersededByRevisionId?: DesignArtifactRevisionId;
  readonly visualIntentStatus: VisualIntentStatus;
  readonly affectedRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly affectedProposalIds: readonly ClarificationProposalId[];
  readonly readableAsHistoricalRecord: true;
}

export interface PreservedExportStalenessMarker {
  readonly mappingId: BacklogExportMappingId;
  readonly storyId: StoryId;
  readonly baselineId: RequirementsBaselineId;
  readonly provider: string;
  readonly externalContainer: string;
  readonly externalWorkItemId: string;
  readonly externalUrl?: string;
  readonly status: 'CURRENT' | 'STALE' | 'IMPACTED';
  readonly reasons: readonly string[];
  readonly identityPreserved: true;
}

export interface DiscoveryStalenessReport {
  readonly staleBaselines: readonly StaleBaselineMarker[];
  readonly staleProjections: readonly StaleProjectionMarker[];
  readonly staleContextManifests: readonly StaleContextManifestMarker[];
  readonly staleDesignReferences: readonly StaleDesignReferenceMarker[];
  readonly preservedExports: readonly PreservedExportStalenessMarker[];
  readonly hasStaleArtifacts: boolean;
}

export interface ProjectionStalenessInput {
  readonly id: string;
  readonly storyId?: StoryId;
  readonly baselineId: RequirementsBaselineId;
  readonly target: string;
  readonly status: string;
  readonly requirementRevisionIds?: readonly RequirementRevisionId[];
}

export interface EvaluateInitiativeStaleArtifactsParams {
  readonly baselines: readonly RequirementsBaseline[];
  readonly allRequirementRevisions: readonly RequirementRevision[];
  readonly sources?: readonly Source[];
  readonly sourceRevisions?: readonly SourceRevision[];
  readonly designArtifacts?: readonly DesignArtifact[];
  readonly designRevisions?: readonly DesignArtifactRevision[];
  readonly proposals?: readonly ClarificationProposal[];
  readonly projections?: readonly ProjectionStalenessInput[];
  readonly contextManifests?: readonly ContextManifest[];
  readonly backlogExportMappings?: readonly BacklogExportMapping[];
  readonly founderDecisionSourceRevisionIds?: readonly SourceRevisionId[];
}

export function evaluateInitiativeStaleArtifacts(
  params: EvaluateInitiativeStaleArtifactsParams
): DiscoveryStalenessReport {
  const latestReqByRequirementId = new Map<RequirementId, RequirementRevision>();
  const reqByRevisionId = new Map<RequirementRevisionId, RequirementRevision>();
  for (const rev of params.allRequirementRevisions) {
    reqByRevisionId.set(rev.id, rev);
    const existing = latestReqByRequirementId.get(rev.requirementId);
    if (!existing || rev.revision > existing.revision) {
      latestReqByRequirementId.set(rev.requirementId, rev);
    }
  }

  const sourceById = new Map<SourceId, Source>();
  for (const source of params.sources ?? []) {
    sourceById.set(source.id, source);
  }
  const sourceRevById = new Map<SourceRevisionId, SourceRevision>();
  const latestSourceRevBySourceId = new Map<SourceId, SourceRevision>();
  for (const rev of params.sourceRevisions ?? []) {
    sourceRevById.set(rev.id, rev);
    const existing = latestSourceRevBySourceId.get(rev.sourceId);
    if (!existing || rev.revision > existing.revision) {
      latestSourceRevBySourceId.set(rev.sourceId, rev);
    }
  }

  const designArtifactById = new Map<DesignArtifactId, DesignArtifact>();
  for (const artifact of params.designArtifacts ?? []) {
    designArtifactById.set(artifact.id, artifact);
  }
  const latestDesignRevByArtifactId = new Map<DesignArtifactId, DesignArtifactRevision>();
  for (const rev of params.designRevisions ?? []) {
    const existing = latestDesignRevByArtifactId.get(rev.designArtifactId);
    if (!existing || rev.revision > existing.revision) {
      latestDesignRevByArtifactId.set(rev.designArtifactId, rev);
    }
  }

  const successorByBaselineId = new Map<RequirementsBaselineId, RequirementsBaselineId>();
  for (const baseline of params.baselines) {
    if (baseline.supersedesBaselineId !== undefined) {
      successorByBaselineId.set(baseline.supersedesBaselineId, baseline.id);
    }
  }

  const staleBaselines: StaleBaselineMarker[] = [];
  const staleBaselineMap = new Map<RequirementsBaselineId, StaleBaselineMarker>();

  for (const baseline of params.baselines) {
    const reasons = new Set<BaselineStalenessReason>();
    const staleRequirementRevisionIds: RequirementRevisionId[] = [];
    const staleSourceRevisionIds = new Set<SourceRevisionId>();
    const staleDesignRevisionIds: DesignArtifactRevisionId[] = [];

    const supersededByBaselineId = successorByBaselineId.get(baseline.id);
    if (supersededByBaselineId !== undefined) {
      reasons.add('BASELINE_SUPERSEDED');
    }

    for (const revId of baseline.requirementRevisions) {
      const rev = reqByRevisionId.get(revId);
      if (!rev) {
        continue;
      }
      const latest = latestReqByRequirementId.get(rev.requirementId);
      if (latest && latest.id !== rev.id) {
        reasons.add('REQUIREMENT_REVISION_SUPERSEDED');
        staleRequirementRevisionIds.push(revId);
      }
      for (const ev of rev.evidence) {
        const sRev = sourceRevById.get(ev.sourceRevisionId);
        const source = sRev ? sourceById.get(sRev.sourceId) : undefined;
        if (source?.lifecycleState === 'ARCHIVED') {
          reasons.add('SOURCE_ARCHIVED');
          staleSourceRevisionIds.add(ev.sourceRevisionId);
        } else if (sRev) {
          const latestSRev = latestSourceRevBySourceId.get(sRev.sourceId);
          if (latestSRev && latestSRev.id !== sRev.id) {
            reasons.add('SOURCE_REVISION_SUPERSEDED');
            staleSourceRevisionIds.add(ev.sourceRevisionId);
          }
        }
      }
    }

    for (const pinnedDesign of baseline.pinnedDesignRevisions ?? []) {
      const artifact = designArtifactById.get(pinnedDesign.designArtifactId);
      if (artifact && artifact.lifecycleState === 'ARCHIVED') {
        reasons.add('DESIGN_ARTIFACT_ARCHIVED');
        staleDesignRevisionIds.push(pinnedDesign.designRevisionId);
        continue;
      }
      if (
        artifact &&
        artifact.activeRevisionId !== undefined &&
        artifact.activeRevisionId !== pinnedDesign.designRevisionId
      ) {
        reasons.add('DESIGN_REVISION_SUPERSEDED');
        staleDesignRevisionIds.push(pinnedDesign.designRevisionId);
        continue;
      }
      const latestDRev = latestDesignRevByArtifactId.get(pinnedDesign.designArtifactId);
      if (latestDRev && latestDRev.id !== pinnedDesign.designRevisionId) {
        reasons.add('DESIGN_REVISION_SUPERSEDED');
        staleDesignRevisionIds.push(pinnedDesign.designRevisionId);
      }
    }

    if (reasons.size > 0) {
      const marker: StaleBaselineMarker = Object.freeze({
        baselineId: baseline.id,
        reasons: Object.freeze([...reasons]),
        ...(supersededByBaselineId !== undefined ? { supersededByBaselineId } : {}),
        staleRequirementRevisionIds: Object.freeze(staleRequirementRevisionIds),
        staleSourceRevisionIds: Object.freeze([...staleSourceRevisionIds]),
        staleDesignRevisionIds: Object.freeze(staleDesignRevisionIds),
        readableAsHistoricalRecord: true
      });
      staleBaselines.push(marker);
      staleBaselineMap.set(baseline.id, marker);
    }
  }

  const staleProjections: StaleProjectionMarker[] = [];
  for (const proj of params.projections ?? []) {
    const reasons: string[] = [];
    const staleReqIds: RequirementRevisionId[] = [];
    const staleBaseline = staleBaselineMap.get(proj.baselineId);
    if (staleBaseline) {
      reasons.push(
        `Anchored baseline '${proj.baselineId}' is stale (${staleBaseline.reasons.join(', ')})`
      );
    }
    for (const revId of proj.requirementRevisionIds ?? []) {
      const rev = reqByRevisionId.get(revId);
      if (rev) {
        const latest = latestReqByRequirementId.get(rev.requirementId);
        if (latest && latest.id !== rev.id) {
          staleReqIds.push(revId);
        }
      }
    }
    if (staleReqIds.length > 0) {
      reasons.push(
        `Projection references ${staleReqIds.length} superseded requirement revision(s)`
      );
    }
    if (reasons.length > 0) {
      staleProjections.push(
        Object.freeze({
          projectionId: proj.id,
          ...(proj.storyId !== undefined ? { storyId: proj.storyId } : {}),
          baselineId: proj.baselineId,
          target: proj.target,
          status: proj.status,
          reasons: Object.freeze(reasons),
          staleRequirementRevisionIds: Object.freeze(staleReqIds)
        })
      );
    }
  }

  const founderDecisionRevSet = new Set(params.founderDecisionSourceRevisionIds ?? []);
  const staleContextManifests: StaleContextManifestMarker[] = [];
  for (const manifest of params.contextManifests ?? []) {
    const reasons: string[] = [];
    const staleSourceIds = new Set<SourceId>();
    const staleDesignArtifactIds = new Set<DesignArtifactId>();
    const manifestSourceRevIds = new Set<SourceRevisionId>();

    for (const srcEntry of manifest.sources) {
      manifestSourceRevIds.add(srcEntry.revisionId);
      const source = sourceById.get(srcEntry.sourceId);
      if (source?.lifecycleState === 'ARCHIVED') {
        staleSourceIds.add(srcEntry.sourceId);
        reasons.push(`Source '${srcEntry.sourceId}' was archived`);
        continue;
      }
      const latestSRev = latestSourceRevBySourceId.get(srcEntry.sourceId);
      if (latestSRev && latestSRev.id !== srcEntry.revisionId) {
        staleSourceIds.add(srcEntry.sourceId);
        reasons.push(`Source revision '${srcEntry.revisionId}' was superseded`);
      }
    }

    for (const dPin of manifest.designContext.pinnedArtifacts) {
      const artifact = designArtifactById.get(dPin.designArtifactId);
      if (artifact?.lifecycleState === 'ARCHIVED') {
        staleDesignArtifactIds.add(dPin.designArtifactId);
        reasons.push(`Design artifact '${dPin.designArtifactId}' was archived`);
        continue;
      }
      if (
        artifact &&
        artifact.activeRevisionId !== undefined &&
        artifact.activeRevisionId !== dPin.revisionId
      ) {
        staleDesignArtifactIds.add(dPin.designArtifactId);
        reasons.push(`Design revision '${dPin.revisionId}' was superseded`);
      }
    }

    const newerFounderDecisionSourceRevisionIds: SourceRevisionId[] = [];
    for (const fdRevId of founderDecisionRevSet) {
      const fdRev = sourceRevById.get(fdRevId);
      const latestFdRev = fdRev ? latestSourceRevBySourceId.get(fdRev.sourceId) : undefined;
      if (
        fdRev &&
        (!latestFdRev || latestFdRev.id === fdRev.id) &&
        !manifestSourceRevIds.has(fdRevId)
      ) {
        newerFounderDecisionSourceRevisionIds.push(fdRevId);
      }
    }
    if (newerFounderDecisionSourceRevisionIds.length > 0) {
      reasons.push(
        `${newerFounderDecisionSourceRevisionIds.length} newer founder decision source revision(s) recorded after manifest`
      );
    }

    if (reasons.length > 0) {
      staleContextManifests.push(
        Object.freeze({
          contextManifestId: manifest.id,
          operationType: manifest.operationType,
          reasons: Object.freeze(reasons),
          staleSourceIds: Object.freeze([...staleSourceIds]),
          staleDesignArtifactIds: Object.freeze([...staleDesignArtifactIds]),
          newerFounderDecisionSourceRevisionIds: Object.freeze(
            newerFounderDecisionSourceRevisionIds
          )
        })
      );
    }
  }

  const staleDesignReferences: StaleDesignReferenceMarker[] = [];
  for (const rev of params.designRevisions ?? []) {
    const artifact = designArtifactById.get(rev.designArtifactId);
    const latestDRev = latestDesignRevByArtifactId.get(rev.designArtifactId);
    const supersededByRevisionId =
      artifact?.activeRevisionId !== undefined && artifact.activeRevisionId !== rev.id
        ? artifact.activeRevisionId
        : latestDRev && latestDRev.id !== rev.id
          ? latestDRev.id
          : undefined;
    const isSuperseded =
      supersededByRevisionId !== undefined || artifact?.lifecycleState === 'ARCHIVED';
    if (!isSuperseded) {
      continue;
    }

    const affectedReqIds = new Set<RequirementRevisionId>();
    for (const reqRev of params.allRequirementRevisions) {
      const citesCompanion = reqRev.evidence.some(
        (ev) => ev.sourceRevisionId === rev.companionSourceRevisionId
      );
      if (citesCompanion) {
        affectedReqIds.add(reqRev.id);
      }
    }

    const affectedPropIds = new Set<ClarificationProposalId>();
    for (const prop of params.proposals ?? []) {
      const citesDesign = prop.designReferences.some((d) => d.designRevisionId === rev.id);
      if (citesDesign) {
        affectedPropIds.add(prop.id);
      }
    }

    staleDesignReferences.push(
      Object.freeze({
        designArtifactId: rev.designArtifactId,
        designRevisionId: rev.id,
        revisionNumber: rev.revision,
        ...(supersededByRevisionId !== undefined ? { supersededByRevisionId } : {}),
        visualIntentStatus: rev.visualIntentStatus,
        affectedRequirementRevisionIds: Object.freeze([...affectedReqIds]),
        affectedProposalIds: Object.freeze([...affectedPropIds]),
        readableAsHistoricalRecord: true
      })
    );
  }

  const preservedExports: PreservedExportStalenessMarker[] = [];
  for (const mapping of params.backlogExportMappings ?? []) {
    const reasons: string[] = [];
    const staleBaseline = staleBaselineMap.get(mapping.baselineId);
    if (staleBaseline) {
      reasons.push(
        `Baseline '${mapping.baselineId}' is stale (${staleBaseline.reasons.join(', ')})`
      );
    }
    let hasSupersededReq = false;
    for (const revId of mapping.requirementRevisionIds) {
      const rev = reqByRevisionId.get(revId);
      if (rev) {
        const latest = latestReqByRequirementId.get(rev.requirementId);
        if (latest && latest.id !== rev.id) {
          hasSupersededReq = true;
        }
      }
    }
    if (hasSupersededReq) {
      reasons.push('One or more exported requirement revisions have newer revisions');
    }
    const status: 'CURRENT' | 'STALE' | 'IMPACTED' =
      reasons.length === 0 ? 'CURRENT' : staleBaseline ? 'STALE' : 'IMPACTED';
    preservedExports.push(
      Object.freeze({
        mappingId: mapping.id,
        storyId: mapping.storyId,
        baselineId: mapping.baselineId,
        provider: mapping.provider,
        externalContainer: mapping.externalContainer,
        externalWorkItemId: mapping.externalWorkItemId,
        ...(mapping.externalUrl !== undefined ? { externalUrl: mapping.externalUrl } : {}),
        status,
        reasons: Object.freeze(reasons),
        identityPreserved: true
      })
    );
  }

  const hasStaleArtifacts =
    staleBaselines.length > 0 ||
    staleProjections.length > 0 ||
    staleContextManifests.length > 0 ||
    staleDesignReferences.length > 0 ||
    preservedExports.some((e) => e.status !== 'CURRENT');

  return Object.freeze({
    staleBaselines: Object.freeze(staleBaselines),
    staleProjections: Object.freeze(staleProjections),
    staleContextManifests: Object.freeze(staleContextManifests),
    staleDesignReferences: Object.freeze(staleDesignReferences),
    preservedExports: Object.freeze(preservedExports),
    hasStaleArtifacts
  });
}
