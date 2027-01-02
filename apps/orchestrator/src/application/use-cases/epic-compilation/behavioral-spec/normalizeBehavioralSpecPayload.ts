import {
  BEHAVIOR_CHANGE_KINDS,
  BEHAVIORAL_SPEC_SECTION_KEYS,
  BEHAVIORAL_SPEC_SECTION_TITLES,
  createEpicBehavioralSpecRevision,
  createEvidenceReference,
  DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
  UI_BEHAVIORAL_GAP_KINDS,
  type createEpicBehavioralSpecId,
  type createEpicBehavioralSpecRevisionId,
  type createEpicCompilationCandidateId,
  type createInitiativeId,
  type createProductId,
  type now as nowInstant,
  type AuthenticatedActor,
  type BehaviorChangeKind,
  type BehavioralSpecAssumption,
  type BehavioralSpecBaselineResolution,
  type BehavioralSpecPinnedInputs,
  type BehavioralSpecSection,
  type BehavioralSpecTargetContext,
  type BehavioralSpecUiContext,
  type EpicBehavioralSpecRevision,
  type NormativeSpecClause,
  type PolicyConstraintRevisionId,
  type RequirementRevisionId,
  type SpecDesignEvidenceRef,
  type UiBehavioralGapKind
} from '@solutions-studio/domain';
import { z } from 'zod';
import type { loadBehavioralSpecLiveInputs } from '../resolveBehavioralSpecLiveState.js';

const VALID_BEHAVIOR_CHANGE_KINDS = new Set<string>(BEHAVIOR_CHANGE_KINDS);

export function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export const UnresolvedBehavioralGapSchema = z
  .object({
    gapId: z.unknown().optional(),
    kind: z.enum(UI_BEHAVIORAL_GAP_KINDS),
    screenId: z.unknown().optional(),
    description: z.unknown().optional(),
    statement: z.unknown().optional(),
    message: z.unknown().optional()
  })
  .passthrough()
  .refine(
    (g) =>
      asTrimmedString(g.description).length > 0 ||
      asTrimmedString(g.statement).length > 0 ||
      asTrimmedString(g.message).length > 0,
    {
      message:
        'unresolvedBehavioralGaps entry must include non-empty description, statement, or message'
    }
  );

export const BehavioralSpecGenerationPayloadSchema = z
  .object({
    sections: z
      .array(
        z
          .object({
            sectionKey: z.string(),
            applicability: z.string().optional(),
            notApplicableRationale: z.unknown().optional(),
            summary: z.unknown().optional(),
            clauses: z.array(z.record(z.unknown())).optional()
          })
          .passthrough()
      )
      .optional(),
    uiContext: z
      .object({
        uiApplicability: z.string().optional(),
        notApplicableRationale: z.unknown().optional(),
        knownInteractions: z.array(z.record(z.unknown())).optional(),
        unresolvedBehavioralGaps: z.array(UnresolvedBehavioralGapSchema).optional()
      })
      .passthrough()
      .optional(),
    assumptions: z
      .array(
        z.union([
          z.string(),
          z
            .object({
              assumptionId: z.unknown().optional(),
              statement: z.unknown().optional(),
              description: z.unknown().optional(),
              assumption: z.unknown().optional(),
              text: z.unknown().optional()
            })
            .passthrough()
        ])
      )
      .optional()
  })
  .passthrough();

export type BehavioralSpecGenerationPayload = z.infer<typeof BehavioralSpecGenerationPayloadSchema>;

export interface NormalizeBehavioralSpecPayloadInput {
  readonly rawPayload: BehavioralSpecGenerationPayload;
  readonly specId: ReturnType<typeof createEpicBehavioralSpecId>;
  readonly revisionId: ReturnType<typeof createEpicBehavioralSpecRevisionId>;
  readonly revisionNumber: number;
  readonly existingLatest?: EpicBehavioralSpecRevision;
  readonly productId: ReturnType<typeof createProductId>;
  readonly initiativeId: ReturnType<typeof createInitiativeId>;
  readonly candidateId: ReturnType<typeof createEpicCompilationCandidateId>;
  readonly planningMode: 'greenfield-planning-only' | 'brownfield-delta';
  readonly targetContext: BehavioralSpecTargetContext;
  readonly uiApplicability: 'applicable' | 'not-applicable';
  readonly baselineResolution: BehavioralSpecBaselineResolution;
  readonly pinnedInputs: BehavioralSpecPinnedInputs;
  readonly live: Awaited<ReturnType<typeof loadBehavioralSpecLiveInputs>>;
  readonly designRefMap: ReadonlyMap<string, SpecDesignEvidenceRef>;
  readonly actorId: AuthenticatedActor['id'];
  readonly now: ReturnType<typeof nowInstant>;
}

export function normalizeBehavioralSpecPayload(input: NormalizeBehavioralSpecPayloadInput): {
  readonly sections: BehavioralSpecSection[];
  readonly uiContext: BehavioralSpecUiContext;
  readonly assumptions: BehavioralSpecAssumption[];
  readonly draftSpec: EpicBehavioralSpecRevision;
} {
  const rawPayload = input.rawPayload;

  const pinnedReqIds = new Set<string>(input.live.acceptedRequirements.map((r) => r.id));
  const pinnedPolIds = new Set<string>(input.live.acceptedPolicies.map((p) => p.id));
  const pinnedSourceRevIds = new Set<string>(
    input.live.activeSourceRevisions.map((s) => s.revisionId)
  );
  const defaultScreenId = Array.from(input.designRefMap.values()).find((d) => d.screenId)?.screenId;

  const rawSectionsList = Array.isArray(rawPayload.sections) ? rawPayload.sections : [];

  const sections: BehavioralSpecSection[] = BEHAVIORAL_SPEC_SECTION_KEYS.map((sectionKey) => {
    const rawSec = rawSectionsList.find((s) => isRecord(s) && s.sectionKey === sectionKey);
    if (rawSec?.applicability === 'not-applicable') {
      return {
        sectionKey,
        title: BEHAVIORAL_SPEC_SECTION_TITLES[sectionKey],
        applicability: 'not-applicable',
        notApplicableRationale:
          asTrimmedString(rawSec.notApplicableRationale) ||
          `Section '${sectionKey}' is not applicable to this epic.`,
        summary: asTrimmedString(rawSec.summary) || 'Not applicable.',
        clauses: []
      };
    }

    const rawClauses = Array.isArray(rawSec?.clauses) ? rawSec.clauses : [];
    const clauses: NormativeSpecClause[] = [];
    for (let idx = 0; idx < rawClauses.length; idx++) {
      const c = rawClauses[idx];
      if (!isRecord(c)) continue;
      const statement =
        asTrimmedString(c.statement) || asTrimmedString(c.description) || asTrimmedString(c.text);
      if (!statement) continue;

      const reqIds = asStringArray(c.requirementRevisionIds).filter(
        (id): id is RequirementRevisionId => pinnedReqIds.has(id)
      );
      const polIds = asStringArray(c.policyConstraintRevisionIds).filter(
        (id): id is PolicyConstraintRevisionId => pinnedPolIds.has(id)
      );

      const sourceRefs = (Array.isArray(c.sourceRefs) ? c.sourceRefs : [])
        .filter(
          (sr): sr is { readonly sourceRevisionId: string; readonly locator: string } =>
            isRecord(sr) &&
            typeof sr.sourceRevisionId === 'string' &&
            pinnedSourceRevIds.has(sr.sourceRevisionId) &&
            asTrimmedString(sr.locator).length > 0
        )
        .flatMap((sr) => {
          try {
            return [
              createEvidenceReference(sr.sourceRevisionId as never, sr.locator.trim() as never)
            ];
          } catch {
            return [];
          }
        });

      const designRefs = (Array.isArray(c.designRefs) ? c.designRefs : [])
        .map((dr) => {
          if (!isRecord(dr) || typeof dr.designRevisionId !== 'string') return undefined;
          const pinned = input.designRefMap.get(dr.designRevisionId);
          if (!pinned) return undefined;
          const screenId = asTrimmedString(dr.screenId);
          const regionRef = asTrimmedString(dr.regionRef);
          const assetPath = asTrimmedString(dr.assetPath);
          return {
            ...pinned,
            ...(screenId ? { screenId } : {}),
            ...(regionRef ? { regionRef } : {}),
            ...(assetPath ? { assetPath } : {})
          };
        })
        .filter((d): d is SpecDesignEvidenceRef => d !== undefined);

      const hasCanonicalBacking = reqIds.length > 0 || polIds.length > 0;
      const rawAuthority = asTrimmedString(c.authorityStatus);
      const authorityStatus: NormativeSpecClause['authorityStatus'] =
        rawAuthority === 'unaccepted-assumption'
          ? 'unaccepted-assumption'
          : hasCanonicalBacking && rawAuthority !== 'proposed-derived'
            ? 'canonical-approved'
            : 'proposed-derived';

      const observedRepoRefs = (Array.isArray(c.observedRepoRefs) ? c.observedRepoRefs : [])
        .filter(
          (rr): rr is Record<string, unknown> =>
            isRecord(rr) &&
            input.targetContext.hasObservedImplementation &&
            rr.snapshotId === input.targetContext.repositorySnapshotId &&
            rr.commitSha === input.targetContext.commitSha &&
            asTrimmedString(rr.filePath).length > 0
        )
        .map((rr) => ({
          snapshotId: rr.snapshotId as never,
          commitSha: rr.commitSha as string,
          filePath: asTrimmedString(rr.filePath),
          ...(asTrimmedString(rr.contentHash)
            ? { contentHash: asTrimmedString(rr.contentHash) }
            : {}),
          ...(asTrimmedString(rr.locator) ? { locator: asTrimmedString(rr.locator) } : {})
        }));

      const observedBehaviorSummary = asTrimmedString(c.observedBehaviorSummary);
      const rawBehaviorKind = asTrimmedString(c.behaviorChangeKind);
      const behaviorChangeKind: BehaviorChangeKind = VALID_BEHAVIOR_CHANGE_KINDS.has(
        rawBehaviorKind
      )
        ? (rawBehaviorKind as BehaviorChangeKind)
        : input.planningMode === 'greenfield-planning-only'
          ? 'new-planned'
          : 'changed-delta';

      const actors = asStringArray(c.actors);
      const failureAndRecoveryPaths = asStringArray(c.failureAndRecoveryPaths);

      clauses.push({
        clauseId: asTrimmedString(c.clauseId) || `${sectionKey}-clause-${idx + 1}`,
        sectionKey,
        statement,
        behaviorChangeKind,
        authorityStatus,
        ...(observedBehaviorSummary ? { observedBehaviorSummary } : {}),
        requirementRevisionIds: reqIds,
        policyConstraintRevisionIds: polIds,
        sourceRefs,
        observedRepoRefs,
        designRefs,
        ...(actors.length > 0 ? { actors } : {}),
        ...(failureAndRecoveryPaths.length > 0 ? { failureAndRecoveryPaths } : {}),
        ...(typeof c.isExplicitExclusion === 'boolean'
          ? { isExplicitExclusion: c.isExplicitExclusion }
          : {})
      });
    }

    return {
      sectionKey,
      title: BEHAVIORAL_SPEC_SECTION_TITLES[sectionKey],
      applicability: 'applicable',
      summary:
        asTrimmedString(rawSec?.summary) ||
        `Grounded specification for ${BEHAVIORAL_SPEC_SECTION_TITLES[sectionKey]}.`,
      clauses
    };
  });

  const rawUiContext = isRecord(rawPayload.uiContext) ? rawPayload.uiContext : undefined;
  const effectiveUiApplicability =
    rawUiContext?.uiApplicability === 'not-applicable' ||
    rawUiContext?.uiApplicability === 'applicable'
      ? rawUiContext.uiApplicability
      : input.uiApplicability;

  const rawKnownInteractions = Array.isArray(rawUiContext?.knownInteractions)
    ? rawUiContext.knownInteractions
    : [];
  const knownInteractions: BehavioralSpecUiContext['knownInteractions'][number][] = [];
  for (let idx = 0; idx < rawKnownInteractions.length; idx++) {
    const ki = rawKnownInteractions[idx];
    if (!isRecord(ki)) continue;
    const screenId = asTrimmedString(ki.screenId) || defaultScreenId || '';
    const trigger = asTrimmedString(ki.trigger) || asTrimmedString(ki.action);
    const expectedBehavior =
      asTrimmedString(ki.expectedBehavior) ||
      asTrimmedString(ki.behavior) ||
      asTrimmedString(ki.description);
    if (!screenId || !trigger || !expectedBehavior) continue;

    const reqIds = asStringArray(ki.requirementRevisionIds).filter(
      (id): id is RequirementRevisionId => pinnedReqIds.has(id)
    );
    const regionRef = asTrimmedString(ki.regionRef);
    const confirmedObservationId = asTrimmedString(ki.confirmedObservationId);
    knownInteractions.push({
      interactionId: asTrimmedString(ki.interactionId) || `ui-int-${idx + 1}`,
      screenId,
      ...(regionRef ? { regionRef } : {}),
      trigger,
      expectedBehavior,
      stateRequirements: asStringArray(ki.stateRequirements),
      authorityStatus:
        reqIds.length > 0 && ki.authorityStatus === 'canonical-approved'
          ? 'canonical-approved'
          : 'proposed-design-observation',
      ...(confirmedObservationId ? { confirmedObservationId } : {}),
      requirementRevisionIds: reqIds
    });
  }

  const rawGaps = Array.isArray(rawUiContext?.unresolvedBehavioralGaps)
    ? rawUiContext.unresolvedBehavioralGaps
    : [];
  const unresolvedBehavioralGaps: BehavioralSpecUiContext['unresolvedBehavioralGaps'][number][] =
    [];
  for (let idx = 0; idx < rawGaps.length; idx++) {
    const g = rawGaps[idx];
    if (!g) continue;
    const description =
      asTrimmedString(g.description) || asTrimmedString(g.statement) || asTrimmedString(g.message);
    if (!description) continue;
    const kind: UiBehavioralGapKind = g.kind;
    const screenId = asTrimmedString(g.screenId);
    unresolvedBehavioralGaps.push({
      gapId: asTrimmedString(g.gapId) || `ui-gap-${idx + 1}`,
      kind,
      ...(screenId ? { screenId } : {}),
      description
    });
  }

  const uiContext: BehavioralSpecUiContext =
    effectiveUiApplicability === 'not-applicable' && input.uiApplicability === 'not-applicable'
      ? {
          uiApplicability: 'not-applicable',
          notApplicableRationale:
            asTrimmedString(rawUiContext?.notApplicableRationale) ||
            'No UI surfaces or design artifacts are required for this epic.',
          designReferences: Array.from(input.designRefMap.values()),
          knownInteractions: [],
          unresolvedBehavioralGaps: []
        }
      : {
          uiApplicability: 'applicable',
          designReferences: Array.from(input.designRefMap.values()),
          knownInteractions,
          unresolvedBehavioralGaps,
          visualInspectionDisclosure: DEFAULT_VISUAL_INSPECTION_DISCLOSURE
        };

  const rawAssumptions = Array.isArray(rawPayload.assumptions) ? rawPayload.assumptions : [];
  const assumptions: BehavioralSpecAssumption[] = [];
  for (let idx = 0; idx < rawAssumptions.length; idx++) {
    const a = rawAssumptions[idx];
    let assumptionId = `asm-${idx + 1}`;
    let statement = '';
    if (typeof a === 'string') {
      statement = a.trim();
    } else if (isRecord(a)) {
      assumptionId = asTrimmedString(a.assumptionId) || `asm-${idx + 1}`;
      statement =
        asTrimmedString(a.statement) ||
        asTrimmedString(a.description) ||
        asTrimmedString(a.assumption) ||
        asTrimmedString(a.text);
    }
    if (!statement) continue;

    const escapedId = assumptionId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const idBoundaryRegex = new RegExp(`(?<![A-Za-z0-9_-])${escapedId}(?![A-Za-z0-9_-])`);
    const matchingDecision = input.live.founderDecisions.find(
      (d) =>
        d.recordedAssumptions.some((ra) => ra.trim().toLowerCase() === statement.toLowerCase()) ||
        idBoundaryRegex.test(d.decisionContent)
    );

    if (matchingDecision) {
      if (matchingDecision.action === 'reject') {
        assumptions.push({
          assumptionId,
          statement,
          status: 'rejected',
          founderDecisionId: matchingDecision.id,
          acceptedBy: matchingDecision.actorId,
          acceptedAt: matchingDecision.decidedAt,
          rationale: matchingDecision.rationale
        });
        continue;
      }
      if (matchingDecision.isAcceptedAssumption) {
        assumptions.push({
          assumptionId,
          statement,
          status: 'accepted-by-founder',
          founderDecisionId: matchingDecision.id,
          acceptedBy: matchingDecision.actorId,
          acceptedAt: matchingDecision.decidedAt,
          rationale: matchingDecision.rationale
        });
        continue;
      }
    }

    assumptions.push({
      assumptionId,
      statement,
      status: 'unaccepted'
    });
  }

  const draftSpec = createEpicBehavioralSpecRevision({
    id: input.revisionId,
    specId: input.specId,
    productId: input.productId,
    initiativeId: input.initiativeId,
    candidateId: input.candidateId,
    revisionNumber: input.revisionNumber,
    ...(input.existingLatest ? { supersedesRevisionId: input.existingLatest.id } : {}),
    status: 'DRAFT',
    authorityClassification: 'proposed-specification',
    planningMode: input.planningMode,
    targetContext: input.targetContext,
    sections,
    uiContext,
    assumptions,
    linkedFindingIds: [],
    linkedProposalIds: [],
    baselineResolution: input.baselineResolution,
    pinnedInputs: input.pinnedInputs,
    createdBy: input.actorId,
    createdAt: input.now
  });

  return { sections, uiContext, assumptions, draftSpec };
}
