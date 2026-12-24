import type { StoryId, RequirementsBaselineId, Instant } from '../requirements/ids.js';
import type { Story } from '../requirements/Story.js';
import type { RequirementsBaseline } from '../requirements/RequirementsBaseline.js';
import type { StoryDependencyGraph } from '../requirements/StoryDependencyGraph.js';
import type {
  BacklogExportMapping,
  BacklogExportHistoryEntry,
  EpicExportMappingLineage
} from './BacklogExportMapping.js';

export type ExportStalenessClassification =
  'CURRENT' | 'STALE' | 'IMPACTED' | 'UNEXPORTED' | 'CONFLICTED';

export type StalenessCauseCategory =
  | 'BASELINE_SUPERSEDED'
  | 'REQUIREMENT_REVISION_SUPERSEDED'
  | 'REQUIREMENT_REMOVED_FROM_BASELINE'
  | 'POLICY_CONSTRAINT_SUPERSEDED'
  | 'POLICY_CONSTRAINT_REMOVED_FROM_BASELINE'
  | 'STORY_VERSION_SUPERSEDED'
  | 'CONTENT_HASH_MISMATCH'
  | 'PREREQUISITE_STALE'
  | 'PREREQUISITE_VERSION_SUPERSEDED'
  | 'CANDIDATE_SUPERSEDED'
  | 'ARCHITECTURE_POLICY_CHANGED'
  | 'ARCHITECTURE_FOUNDATION_CHANGED'
  | 'GREENFIELD_SEED_EVIDENCE_CHANGED'
  | 'DESIGN_REVISION_CHANGED'
  | 'EXTERNAL_ISSUE_EDITED'
  | 'EXTERNAL_ISSUE_MISSING'
  | 'EXTERNAL_ISSUE_CLOSED';

export interface StalenessCause {
  readonly category: StalenessCauseCategory;
  readonly message: string;
  readonly entityId: string;
  readonly exportedRevision?: string;
  readonly currentRevision?: string;
}

export interface ExportedStoryLineage {
  readonly baselineId: RequirementsBaselineId;
  readonly storyVersion: number;
  readonly exportVersion: number;
  readonly exportContentHash: string;
  readonly exportContentHashVersion?: number;
  readonly prerequisiteExportVersions?: Readonly<Record<string, number>>;
  readonly exportedAt: Instant;
  readonly externalWorkItemId: string;
  readonly externalUrl?: string;
  readonly epicExportLineage?: EpicExportMappingLineage;
}

export interface StoryExportStalenessReport {
  readonly storyId: StoryId;
  readonly classification: ExportStalenessClassification;
  readonly causes: readonly StalenessCause[];
  readonly exportedLineage?: ExportedStoryLineage;
  readonly impactedByPrerequisiteStoryIds: readonly StoryId[];
  readonly currentContentHash: string;
  readonly advisorySemanticImpact?: AdvisorySemanticImpactResult;
  readonly history?: readonly BacklogExportHistoryEntry[];
}

export interface BaselineExportStalenessReport {
  readonly baselineId: RequirementsBaselineId;
  readonly totalStories: number;
  readonly currentCount: number;
  readonly staleCount: number;
  readonly impactedCount: number;
  readonly unexportedCount: number;
  readonly conflictedCount: number;
  readonly stories: readonly StoryExportStalenessReport[];
}

export interface AdvisorySemanticImpactResult {
  readonly isAdvisoryOnly: true;
  readonly storyId: StoryId;
  readonly semanticRiskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  readonly reasoning: string;
  readonly suggestedActions: readonly string[];
  readonly modelAssisted: boolean;
}

export interface EpicStalenessDesignAssetExpectation {
  readonly designArtifactId: string;
  readonly designRevisionId: string;
  readonly assetRelativePath: string;
  readonly contentHash: string;
  readonly locatorRef: string;
}

export interface EpicStalenessEvaluationContext {
  readonly candidateId: string;
  readonly candidateVersion: number;
  readonly candidateDigest: string;
  readonly targetCommitSha?: string;
  readonly seedEvidenceId?: string;
  readonly seedEvidenceDigest?: string;
  readonly policyRevisionId?: string;
  readonly effectivePolicyDigest?: string;
  readonly architectureFoundationRevisionId?: string;
  readonly architectureFoundationContentDigest?: string;
  readonly visualIntentContractRevisionId?: string;
  readonly visualIntentContractDigest?: string;
  readonly designAssets?: readonly EpicStalenessDesignAssetExpectation[];
  readonly expectedRenderedContentHashes?: ReadonlyMap<string, string>;
}

export interface RemoteIssueStalenessState {
  readonly exists: boolean;
  readonly state: 'open' | 'closed' | 'missing';
  readonly title?: string;
  readonly body?: string;
  readonly remoteContentSha256?: string;
  readonly parsedRenderedContentHash?: string;
  readonly observedRenderedContentHash?: string;
  readonly provenanceValid?: boolean;
}

export interface EvaluateExportStalenessParams {
  readonly baseline: RequirementsBaseline;
  readonly stories: readonly Story[];
  readonly mappings: readonly BacklogExportMapping[];
  readonly dependencyGraph?: StoryDependencyGraph;
  readonly activeRequirementMap: ReadonlyMap<string, string>; // requirementId -> activeRevisionId
  readonly activePolicyConstraintMap: ReadonlyMap<string, string>; // policyConstraintId -> activeRevisionId
  readonly lookupRequirementRevision: (
    revId: string
  ) => { requirementId: string; revision: number; supersedes?: string } | undefined;
  readonly lookupPolicyConstraintRevision?: (
    revId: string
  ) => { policyConstraintId: string; revision: number } | undefined;
  readonly computeStoryHash: (story: Story) => string;
  readonly matchesStoryHash?: (mapping: BacklogExportMapping, story: Story) => boolean;
  readonly advisorySemanticImpacts?: ReadonlyMap<string, AdvisorySemanticImpactResult>;
  readonly targetStoryIds?: readonly (StoryId | string)[];
  readonly epicContext?: EpicStalenessEvaluationContext;
  readonly remoteIssueStates?: ReadonlyMap<string, RemoteIssueStalenessState>;
}

interface MutableStoryEvaluation {
  readonly story: Story;
  classification: ExportStalenessClassification;
  readonly causes: StalenessCause[];
  readonly exportedLineage?: ExportedStoryLineage;
  readonly impactedByPrerequisiteStoryIds: StoryId[];
  readonly currentContentHash: string;
}

export function evaluateExportStaleness(
  params: EvaluateExportStalenessParams
): BaselineExportStalenessReport {
  const mappingByStoryId = new Map<string, BacklogExportMapping>();
  for (const m of params.mappings) {
    mappingByStoryId.set(m.storyId, m);
  }

  const evaluations = new Map<string, MutableStoryEvaluation>();

  // Pass 1: Direct staleness classification
  for (const story of params.stories) {
    const currentContentHash = params.computeStoryHash(story);
    const mapping = mappingByStoryId.get(story.id);

    if (!mapping) {
      evaluations.set(story.id, {
        story,
        classification: 'UNEXPORTED',
        causes: [],
        impactedByPrerequisiteStoryIds: [],
        currentContentHash
      });
      continue;
    }

    const exportedLineage: ExportedStoryLineage = Object.freeze({
      baselineId: mapping.baselineId,
      storyVersion: mapping.storyVersion ?? 1,
      exportVersion: mapping.exportVersion ?? 1,
      exportContentHash: mapping.exportContentHash,
      exportContentHashVersion: mapping.exportContentHashVersion,
      prerequisiteExportVersions: mapping.prerequisiteExportVersions,
      exportedAt: mapping.exportedAt,
      externalWorkItemId: mapping.externalWorkItemId,
      externalUrl: mapping.externalUrl,
      ...(mapping.epicExportLineage !== undefined
        ? { epicExportLineage: mapping.epicExportLineage }
        : {})
    });

    const causes: StalenessCause[] = [];

    // 0. Baseline supersession (epic-scoped export lineage pins exact baselineId)
    if (params.epicContext && mapping.baselineId !== params.baseline.id) {
      causes.push(
        Object.freeze({
          category: 'BASELINE_SUPERSEDED',
          message: `Mapping baseline '${mapping.baselineId}' is superseded by target baseline '${params.baseline.id}'`,
          entityId: story.id,
          exportedRevision: mapping.baselineId,
          currentRevision: params.baseline.id
        })
      );
    }

    // 1. Story version supersession
    if (story.version !== undefined && story.version > (mapping.storyVersion ?? 1)) {
      causes.push(
        Object.freeze({
          category: 'STORY_VERSION_SUPERSEDED',
          message: `Story '${story.id}' version ${story.version} supersedes exported story version ${mapping.storyVersion}`,
          entityId: story.id,
          exportedRevision: String(mapping.storyVersion ?? 1),
          currentRevision: String(story.version)
        })
      );
    }

    // 2. Content hash mismatch
    const isHashMatched = params.matchesStoryHash
      ? params.matchesStoryHash(mapping, story)
      : mapping.exportContentHash.toLowerCase() === currentContentHash.toLowerCase();

    if (!isHashMatched) {
      causes.push(
        Object.freeze({
          category: 'CONTENT_HASH_MISMATCH',
          message: `Story '${story.id}' content hash mismatch: current '${currentContentHash}' does not match exported '${mapping.exportContentHash}'`,
          entityId: story.id,
          exportedRevision: mapping.exportContentHash,
          currentRevision: currentContentHash
        })
      );
    }

    // 3. Requirement revisions
    for (const exportedReqRevId of mapping.requirementRevisionIds) {
      const revInfo = params.lookupRequirementRevision(exportedReqRevId);
      const requirementId = revInfo ? revInfo.requirementId : exportedReqRevId;
      const activeRevisionId = params.activeRequirementMap.get(requirementId);

      if (activeRevisionId === undefined) {
        causes.push(
          Object.freeze({
            category: 'REQUIREMENT_REMOVED_FROM_BASELINE',
            message: `Requirement '${requirementId}' (exported revision '${exportedReqRevId}') is no longer included in target baseline '${params.baseline.id}'`,
            entityId: requirementId,
            exportedRevision: exportedReqRevId
          })
        );
      } else if (activeRevisionId !== exportedReqRevId) {
        causes.push(
          Object.freeze({
            category: 'REQUIREMENT_REVISION_SUPERSEDED',
            message: `Requirement '${requirementId}' revision '${exportedReqRevId}' is superseded by '${activeRevisionId}' in target baseline '${params.baseline.id}'`,
            entityId: requirementId,
            exportedRevision: exportedReqRevId,
            currentRevision: activeRevisionId
          })
        );
      }
    }

    // 4. Policy constraint revisions
    for (const exportedPolicyRevId of mapping.policyConstraintRevisionIds ?? []) {
      const polInfo = params.lookupPolicyConstraintRevision
        ? params.lookupPolicyConstraintRevision(exportedPolicyRevId)
        : undefined;
      const policyConstraintId = polInfo ? polInfo.policyConstraintId : exportedPolicyRevId;
      const activePolicyRevId = params.activePolicyConstraintMap.get(policyConstraintId);

      if (activePolicyRevId === undefined) {
        causes.push(
          Object.freeze({
            category: 'POLICY_CONSTRAINT_REMOVED_FROM_BASELINE',
            message: `Policy constraint '${policyConstraintId}' (exported revision '${exportedPolicyRevId}') is no longer included in target baseline '${params.baseline.id}'`,
            entityId: policyConstraintId,
            exportedRevision: exportedPolicyRevId
          })
        );
      } else if (activePolicyRevId !== exportedPolicyRevId) {
        causes.push(
          Object.freeze({
            category: 'POLICY_CONSTRAINT_SUPERSEDED',
            message: `Policy constraint '${policyConstraintId}' revision '${exportedPolicyRevId}' is superseded by '${activePolicyRevId}' in target baseline '${params.baseline.id}'`,
            entityId: policyConstraintId,
            exportedRevision: exportedPolicyRevId,
            currentRevision: activePolicyRevId
          })
        );
      }
    }

    // 5. Epic compilation lineage drift (candidate, architecture policy/foundation, seed evidence, design)
    if (params.epicContext && mapping.epicExportLineage) {
      const ctx = params.epicContext;
      const lin = mapping.epicExportLineage;

      if (
        lin.candidateId !== ctx.candidateId ||
        lin.candidateVersion !== ctx.candidateVersion ||
        lin.candidateDigest !== ctx.candidateDigest
      ) {
        causes.push(
          Object.freeze({
            category: 'CANDIDATE_SUPERSEDED',
            message: `Epic candidate '${lin.candidateId}@v${lin.candidateVersion}' is superseded by '${ctx.candidateId}@v${ctx.candidateVersion}'`,
            entityId: ctx.candidateId,
            exportedRevision: `${lin.candidateId}@v${lin.candidateVersion}:${lin.candidateDigest}`,
            currentRevision: `${ctx.candidateId}@v${ctx.candidateVersion}:${ctx.candidateDigest}`
          })
        );
      }

      if (
        lin.policyRevisionId !== ctx.policyRevisionId ||
        lin.effectivePolicyDigest !== ctx.effectivePolicyDigest
      ) {
        causes.push(
          Object.freeze({
            category: 'ARCHITECTURE_POLICY_CHANGED',
            message: `Architecture policy revision or effective digest changed since export`,
            entityId: ctx.policyRevisionId ?? lin.policyRevisionId ?? story.id,
            exportedRevision: `${lin.policyRevisionId ?? 'none'}:${lin.effectivePolicyDigest ?? 'none'}`,
            currentRevision: `${ctx.policyRevisionId ?? 'none'}:${ctx.effectivePolicyDigest ?? 'none'}`
          })
        );
      }

      if (
        lin.architectureFoundationRevisionId !== ctx.architectureFoundationRevisionId ||
        lin.architectureFoundationContentDigest !== ctx.architectureFoundationContentDigest
      ) {
        causes.push(
          Object.freeze({
            category: 'ARCHITECTURE_FOUNDATION_CHANGED',
            message: `Epic architecture foundation revision or digest changed since export`,
            entityId:
              ctx.architectureFoundationRevisionId ??
              lin.architectureFoundationRevisionId ??
              story.id,
            exportedRevision: `${lin.architectureFoundationRevisionId ?? 'none'}:${lin.architectureFoundationContentDigest ?? 'none'}`,
            currentRevision: `${ctx.architectureFoundationRevisionId ?? 'none'}:${ctx.architectureFoundationContentDigest ?? 'none'}`
          })
        );
      }

      if (
        lin.seedEvidenceId !== ctx.seedEvidenceId ||
        lin.seedEvidenceDigest !== ctx.seedEvidenceDigest
      ) {
        causes.push(
          Object.freeze({
            category: 'GREENFIELD_SEED_EVIDENCE_CHANGED',
            message: `Greenfield seed evidence changed since export`,
            entityId: ctx.seedEvidenceId ?? lin.seedEvidenceId ?? story.id,
            exportedRevision: `${lin.seedEvidenceId ?? 'none'}:${lin.seedEvidenceDigest ?? 'none'}`,
            currentRevision: `${ctx.seedEvidenceId ?? 'none'}:${ctx.seedEvidenceDigest ?? 'none'}`
          })
        );
      }

      const designContractChanged =
        lin.visualIntentContractRevisionId !== ctx.visualIntentContractRevisionId ||
        lin.visualIntentContractDigest !== ctx.visualIntentContractDigest;

      const exportedAssets = lin.designAssetRefs ?? [];
      const currentAssets = ctx.designAssets ?? [];
      const assetKey = (a: { designArtifactId: string; assetRelativePath: string }) =>
        `${a.designArtifactId}:${a.assetRelativePath}`;
      const exportedAssetMap = new Map(exportedAssets.map((a) => [assetKey(a), a]));
      const currentAssetMap = new Map(currentAssets.map((a) => [assetKey(a), a]));
      let designAssetsChanged = exportedAssetMap.size !== currentAssetMap.size;
      if (!designAssetsChanged) {
        for (const [k, cur] of currentAssetMap) {
          const exp = exportedAssetMap.get(k);
          if (
            !exp ||
            exp.designRevisionId !== cur.designRevisionId ||
            exp.contentHash !== cur.contentHash ||
            exp.locatorRef !== cur.locatorRef
          ) {
            designAssetsChanged = true;
            break;
          }
        }
      }

      if (designContractChanged || designAssetsChanged) {
        causes.push(
          Object.freeze({
            category: 'DESIGN_REVISION_CHANGED',
            message: `Approved design contract or external design asset revision/hash changed since export`,
            entityId:
              ctx.visualIntentContractRevisionId ?? lin.visualIntentContractRevisionId ?? story.id,
            exportedRevision: `${lin.visualIntentContractRevisionId ?? 'none'}:${lin.visualIntentContractDigest ?? 'none'}`,
            currentRevision: `${ctx.visualIntentContractRevisionId ?? 'none'}:${ctx.visualIntentContractDigest ?? 'none'}`
          })
        );
      }
    }

    // 6. Remote GitHub issue state / external edit detection
    let hasExternalConflict = false;
    const remoteState = params.remoteIssueStates?.get(story.id);
    if (remoteState) {
      if (!remoteState.exists || remoteState.state === 'missing') {
        hasExternalConflict = true;
        causes.push(
          Object.freeze({
            category: 'EXTERNAL_ISSUE_MISSING',
            message: `External work item '${mapping.externalWorkItemId}' is missing or deleted in '${mapping.externalContainer}'`,
            entityId: mapping.externalWorkItemId
          })
        );
      } else if (remoteState.state === 'closed') {
        hasExternalConflict = true;
        causes.push(
          Object.freeze({
            category: 'EXTERNAL_ISSUE_CLOSED',
            message: `External work item '${mapping.externalWorkItemId}' was closed externally`,
            entityId: mapping.externalWorkItemId,
            exportedRevision: 'open',
            currentRevision: 'closed'
          })
        );
      } else {
        const provenanceInvalid = remoteState.provenanceValid === false;
        const renderedMismatch =
          remoteState.observedRenderedContentHash !== undefined &&
          remoteState.parsedRenderedContentHash !== undefined &&
          remoteState.observedRenderedContentHash !== remoteState.parsedRenderedContentHash;
        const remoteShaMismatch =
          mapping.epicExportLineage?.remoteContentSha256 !== undefined &&
          remoteState.remoteContentSha256 !== undefined &&
          remoteState.remoteContentSha256 !== mapping.epicExportLineage.remoteContentSha256;
        const reconciledCorruptLineage =
          mapping.epicExportLineage !== undefined &&
          mapping.epicExportLineage.remoteContentSha256 === undefined &&
          mapping.epicExportLineage.renderedContentHash === '';

        if (
          provenanceInvalid ||
          renderedMismatch ||
          remoteShaMismatch ||
          reconciledCorruptLineage
        ) {
          hasExternalConflict = true;
          causes.push(
            Object.freeze({
              category: 'EXTERNAL_ISSUE_EDITED',
              message: `External work item '${mapping.externalWorkItemId}' was edited externally after export`,
              entityId: mapping.externalWorkItemId,
              exportedRevision:
                mapping.epicExportLineage?.remoteContentSha256 ??
                mapping.epicExportLineage?.renderedContentHash ??
                mapping.exportContentHash,
              currentRevision:
                remoteState.remoteContentSha256 ?? remoteState.observedRenderedContentHash
            })
          );
        }
      }
    }

    const classification: ExportStalenessClassification = hasExternalConflict
      ? 'CONFLICTED'
      : causes.length > 0
        ? 'STALE'
        : 'CURRENT';

    evaluations.set(story.id, {
      story,
      classification,
      causes,
      exportedLineage,
      impactedByPrerequisiteStoryIds: [],
      currentContentHash
    });
  }

  // Pass 2: Propagate structural DAG dependency impact
  // Repeat iteratively until no new stories become IMPACTED
  let changed = true;
  while (changed) {
    changed = false;
    for (const [, ev] of evaluations) {
      if (ev.classification !== 'CURRENT') {
        continue;
      }

      const mapping = mappingByStoryId.get(ev.story.id);
      const dependencies = ev.story.dependencies ?? [];
      const stalePrereqs: StoryId[] = [];
      const versionChangedPrereqs: {
        depId: StoryId;
        recordedVersion: number;
        currentVersion: number;
      }[] = [];

      for (const depId of dependencies) {
        const depEv = evaluations.get(depId);
        if (
          depEv &&
          (depEv.classification === 'STALE' ||
            depEv.classification === 'IMPACTED' ||
            depEv.classification === 'CONFLICTED')
        ) {
          stalePrereqs.push(depId);
        }

        if (mapping?.prerequisiteExportVersions) {
          const recordedVersion = mapping.prerequisiteExportVersions[depId];
          const depMapping = mappingByStoryId.get(depId);
          if (
            recordedVersion !== undefined &&
            depMapping &&
            depMapping.exportVersion > recordedVersion
          ) {
            versionChangedPrereqs.push({
              depId,
              recordedVersion,
              currentVersion: depMapping.exportVersion
            });
          }
        }
      }

      if (stalePrereqs.length > 0 || versionChangedPrereqs.length > 0) {
        ev.classification = 'IMPACTED';
        for (const prereqId of stalePrereqs) {
          const prereqEv = evaluations.get(prereqId);
          ev.causes.push(
            Object.freeze({
              category: 'PREREQUISITE_STALE',
              message: `Prerequisite story '${prereqId}' has status '${prereqEv?.classification ?? 'STALE'}'`,
              entityId: prereqId
            })
          );
          if (!ev.impactedByPrerequisiteStoryIds.includes(prereqId)) {
            ev.impactedByPrerequisiteStoryIds.push(prereqId);
          }
        }
        for (const { depId, recordedVersion, currentVersion } of versionChangedPrereqs) {
          ev.causes.push(
            Object.freeze({
              category: 'PREREQUISITE_VERSION_SUPERSEDED',
              message: `Prerequisite story '${depId}' exported version v${currentVersion} supersedes recorded version v${recordedVersion}`,
              entityId: depId,
              exportedRevision: `v${recordedVersion}`,
              currentRevision: `v${currentVersion}`
            })
          );
          if (!ev.impactedByPrerequisiteStoryIds.includes(depId)) {
            ev.impactedByPrerequisiteStoryIds.push(depId);
          }
        }
        changed = true;
      }
    }
  }

  // Pass 3: Filter target stories if targetStoryIds provided, otherwise all
  const targetIdSet = params.targetStoryIds
    ? new Set(params.targetStoryIds.map(String))
    : undefined;

  const resultStories: StoryExportStalenessReport[] = [];
  for (const story of params.stories) {
    if (targetIdSet && !targetIdSet.has(story.id)) {
      continue;
    }
    const ev = evaluations.get(story.id);
    if (!ev) continue;

    const mapping = mappingByStoryId.get(ev.story.id);

    resultStories.push(
      Object.freeze({
        storyId: ev.story.id,
        classification: ev.classification,
        causes: Object.freeze([...ev.causes]),
        exportedLineage: ev.exportedLineage,
        impactedByPrerequisiteStoryIds: Object.freeze([...ev.impactedByPrerequisiteStoryIds]),
        currentContentHash: ev.currentContentHash,
        history: mapping?.history ?? Object.freeze([]),
        advisorySemanticImpact: params.advisorySemanticImpacts?.get(ev.story.id)
      })
    );
  }

  const currentCount = resultStories.filter((s) => s.classification === 'CURRENT').length;
  const staleCount = resultStories.filter((s) => s.classification === 'STALE').length;
  const impactedCount = resultStories.filter((s) => s.classification === 'IMPACTED').length;
  const unexportedCount = resultStories.filter((s) => s.classification === 'UNEXPORTED').length;
  const conflictedCount = resultStories.filter((s) => s.classification === 'CONFLICTED').length;

  return Object.freeze({
    baselineId: params.baseline.id,
    totalStories: resultStories.length,
    currentCount,
    staleCount,
    impactedCount,
    unexportedCount,
    conflictedCount,
    stories: Object.freeze(resultStories)
  });
}
