import {
  assertNoUnsupportedFinancialOrScheduleClaims,
  CROSS_REPO_FLAG_KINDS,
  createCrossRepoWorkFlag,
  createInitiativeId,
  createRoadmapConflict,
  createRoadmapEpic,
  createRoadmapEpicDependency,
  createRoadmapEpicId,
  createRoadmapUnassignedFeature,
  normalizeEpicKey,
  ROADMAP_EPIC_DEPENDENCY_KINDS,
  ROADMAP_EPIC_KINDS,
  ROADMAP_FEATURE_ROLES,
  ROADMAP_RISK_LEVELS,
  ROADMAP_UNASSIGNED_REASON_KINDS,
  type BusinessGoalId,
  type CrossRepoWorkFlag,
  type EvidenceReference,
  type FeatureAlignmentClassification,
  type FeatureDependencyEdge,
  type FeatureId,
  type FeatureLifecycleState,
  type FeatureRevisionId,
  type InitiativeId,
  type PriorityTier,
  type ProductId,
  type RegisteredRepository,
  type RegisteredRepositoryId,
  type RoadmapConflict,
  type RoadmapEpic,
  type RoadmapEpicDependency,
  type RoadmapFeatureRole,
  type RoadmapUnassignedFeature,
  type RoadmapUnassignedReasonKind
} from '@solutions-studio/domain';
import { MalformedRoadmapGenerationOutputError } from './RoadmapGenerationErrors.js';

export const ROADMAP_GENERATION_PROMPT_MARKER = 'ROADMAP_GENERATION_V1';

export interface RoadmapFeatureAlignmentSignal {
  readonly alignmentId: string;
  readonly alignmentRevisionId: string;
  readonly repositoryId?: RegisteredRepositoryId;
  readonly repositorySlug?: string;
  readonly classification: FeatureAlignmentClassification;
}

export interface RoadmapFeaturePromptInput {
  readonly featureId: FeatureId;
  readonly featureRevisionId: FeatureRevisionId;
  readonly featureContentDigest: string;
  readonly title: string;
  readonly summary: string;
  readonly lifecycleState: FeatureLifecycleState;
  readonly priorityTier?: PriorityTier;
  readonly proposedRank?: number;
  readonly alignments: readonly RoadmapFeatureAlignmentSignal[];
  readonly evidenceRefs: readonly EvidenceReference[];
}

export interface RoadmapInitiativePromptInput {
  readonly initiativeId: InitiativeId;
  readonly slug: string;
  readonly name: string;
  readonly lifecycleState: string;
  readonly selectedRepositoryId?: RegisteredRepositoryId;
}

export interface RoadmapGoalPromptInput {
  readonly goalId: BusinessGoalId;
  readonly title: string;
  readonly targetOutcome: string;
  readonly importance: string;
  readonly rank: number;
}

export interface BuildRoadmapGenerationPromptInput {
  readonly productId: ProductId;
  readonly productName: string;
  readonly features: readonly RoadmapFeaturePromptInput[];
  readonly repositories: readonly RegisteredRepository[];
  readonly existingInitiatives: readonly RoadmapInitiativePromptInput[];
  readonly goals: readonly RoadmapGoalPromptInput[];
  readonly featureDependencyEdges: readonly FeatureDependencyEdge[];
  readonly targetWaveCount?: number;
}

export function buildRoadmapGenerationPrompt(input: BuildRoadmapGenerationPromptInput): string {
  const payload = {
    marker: ROADMAP_GENERATION_PROMPT_MARKER,
    productId: input.productId,
    productName: input.productName,
    targetWaveCount: input.targetWaveCount ?? 3,
    repositories: input.repositories.map((r) => ({
      id: r.id,
      slug: r.repositorySlug,
      provider: r.provider
    })),
    existingInitiatives: input.existingInitiatives,
    goals: input.goals,
    features: input.features.map((f) => ({
      featureId: f.featureId,
      title: f.title,
      summary: f.summary,
      lifecycleState: f.lifecycleState,
      priorityTier: f.priorityTier ?? null,
      proposedRank: f.proposedRank ?? null,
      alignments: f.alignments
    })),
    featureDependencyEdges: input.featureDependencyEdges.map((e) => ({
      id: e.id,
      prerequisiteFeatureId: e.prerequisiteFeatureId,
      dependentFeatureId: e.dependentFeatureId,
      edgeType: e.edgeType,
      status: e.status
    }))
  };

  return [
    `[${ROADMAP_GENERATION_PROMPT_MARKER}]`,
    'You are generating an advisory product roadmap of coherent initiatives (epics) and release waves.',
    'Rules:',
    '1. Every accepted feature must appear in exactly one epic OR in unassignedFeatures with a rationale.',
    '2. Deferred features (lifecycleState="deferred" or priorityTier="deferred") must be placed in unassignedFeatures.',
    '3. Every executable epic must target exactly one active registered repository (targetRepositoryId). Never mix repositories in one epic.',
    '4. Reuse existingInitiatives by initiativeId or slug when an epic matches existing initiative scope.',
    '5. Identify shared foundations (epicKind="shared-foundation") and cross-epic prerequisites.',
    '6. Do NOT invent financial ROI, dollar amounts, sprint counts, or calendar dates/quarters.',
    '7. Respond with valid JSON only: { "epics": [...], "unassignedFeatures": [...], "epicDependencies": [...], "crossRepoFlags": [...], "omissionDisclosures": [...], "missingEvidenceDisclosures": [...] }.',
    '',
    JSON.stringify(payload, null, 2)
  ].join('\n');
}

interface RawEpicFeatureMapping {
  featureId?: unknown;
  roleInEpic?: unknown;
  rationale?: unknown;
}

interface RawEpic {
  epicKey?: unknown;
  initiativeId?: unknown;
  title?: unknown;
  outcome?: unknown;
  rationale?: unknown;
  epicKind?: unknown;
  targetRepositoryId?: unknown;
  sequenceOrder?: unknown;
  releaseWave?: unknown;
  riskLevel?: unknown;
  riskSummary?: unknown;
  featureMappings?: unknown;
}

interface RawUnassignedFeature {
  featureId?: unknown;
  reasonKind?: unknown;
  rationale?: unknown;
}

interface RawEpicDependency {
  prerequisiteEpicKey?: unknown;
  dependentEpicKey?: unknown;
  kind?: unknown;
  rationale?: unknown;
}

interface RawCrossRepoFlag {
  kind?: unknown;
  featureId?: unknown;
  epicKeys?: unknown;
  repositoryIds?: unknown;
  summary?: unknown;
  remediationGuidance?: unknown;
}

export interface GroundedRoadmapOutput {
  readonly epics: readonly RoadmapEpic[];
  readonly unassignedFeatures: readonly RoadmapUnassignedFeature[];
  readonly explicitEpicDependencies: readonly RoadmapEpicDependency[];
  readonly crossRepoFlags: readonly CrossRepoWorkFlag[];
  readonly conflicts: readonly RoadmapConflict[];
  readonly omissionDisclosures: readonly string[];
  readonly missingEvidenceDisclosures: readonly string[];
}

function validateEnumField<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
  fieldName: string
): T {
  if (value === undefined || value === null) {
    return fallback;
  }
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw new MalformedRoadmapGenerationOutputError(
      `Invalid ${fieldName} '${String(value)}'; expected one of: ${allowed.join(', ')}`
    );
  }
  return value as T;
}

function extractJsonObject(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch?.[1]?.trim() ?? trimmed;
  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch (err) {
    throw new MalformedRoadmapGenerationOutputError(
      `Roadmap generation output is not valid JSON: ${(err as Error).message}`
    );
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new MalformedRoadmapGenerationOutputError(
      'Roadmap generation output must be a JSON object'
    );
  }
  return parsed as Record<string, unknown>;
}

export function parseAndGroundRoadmapGenerationOutput(params: {
  readonly rawText: string;
  readonly productId: ProductId;
  readonly features: readonly RoadmapFeaturePromptInput[];
  readonly repositories: readonly RegisteredRepository[];
  readonly existingInitiatives: readonly RoadmapInitiativePromptInput[];
  readonly idPrefix: string;
}): GroundedRoadmapOutput {
  const obj = extractJsonObject(params.rawText);
  if (!Array.isArray(obj.epics)) {
    throw new MalformedRoadmapGenerationOutputError(
      'Roadmap generation output must include an "epics" array'
    );
  }

  const featureById = new Map<string, RoadmapFeaturePromptInput>();
  for (const f of params.features) {
    featureById.set(f.featureId, f);
  }

  const repoById = new Map<string, RegisteredRepository>();
  for (const r of params.repositories) {
    if (r.productId === params.productId && r.status === 'ACTIVE') {
      repoById.set(r.id, r);
    }
  }

  const initiativeById = new Map<string, RoadmapInitiativePromptInput>();
  const initiativeBySlug = new Map<string, RoadmapInitiativePromptInput>();
  for (const init of params.existingInitiatives) {
    initiativeById.set(init.initiativeId, init);
    initiativeBySlug.set(init.slug.toLowerCase(), init);
  }

  const seenFeatures = new Set<FeatureId>();
  const unassignedFeatures: RoadmapUnassignedFeature[] = [];
  const crossRepoFlags: CrossRepoWorkFlag[] = [];
  const conflicts: RoadmapConflict[] = [];
  const epics: RoadmapEpic[] = [];
  const epicIdByKey = new Map<string, string>();
  const usedInitiativeIds = new Set<string>();
  const usedEpicKeys = new Set<string>();

  let conflictCounter = 1;
  let flagCounter = 1;

  // Detect single features with multi-repo new/partial alignment gaps and route them
  // through the multi-repo conflict/flag/unassigned handler before rawUnassigned/epics/omitted.
  const multiRepoFeatureIds = new Set<FeatureId>();
  const emitMultiRepoFeatureSplit = (feature: RoadmapFeaturePromptInput) => {
    seenFeatures.add(feature.featureId);
    const conflictId = `${params.idPrefix}-conflict-${conflictCounter++}`;
    const repoIds = [
      ...new Set(
        feature.alignments
          .filter((a) => a.repositoryId !== undefined && repoById.has(a.repositoryId))
          .map((a) => a.repositoryId!)
      )
    ];
    conflicts.push(
      createRoadmapConflict({
        id: conflictId,
        kind: 'multi-repo-feature-split-required',
        severity: 'blocking',
        message: `Feature '${feature.title}' (${feature.featureId}) spans multiple registered repositories (${repoIds.join(', ')}) and must be split or assigned to one target repository.`,
        affectedFeatureIds: [feature.featureId],
        remediationOptions: [
          'Split the feature into repository-specific features before batching',
          'Assign a single primary target repository for this feature'
        ]
      })
    );
    crossRepoFlags.push(
      createCrossRepoWorkFlag({
        id: `${params.idPrefix}-flag-${flagCounter++}`,
        kind: 'multi-repo-feature-split-required',
        featureId: feature.featureId,
        repositoryIds: repoIds,
        summary: `Feature '${feature.title}' has capability gaps across ${repoIds.length} repositories.`,
        remediationGuidance:
          'Create separate repository-scoped features and link them with a cross-repo dependency.'
      })
    );
    unassignedFeatures.push(
      createRoadmapUnassignedFeature({
        featureId: feature.featureId,
        featureRevisionId: feature.featureRevisionId,
        featureContentDigest: feature.featureContentDigest,
        reasonKind: 'cross-repo-split-required',
        rationale: `Feature '${feature.title}' spans multiple repositories and cannot be placed in a single-repo epic without splitting.`,
        blockingConflictId: conflictId
      })
    );
  };

  for (const f of params.features) {
    const gapRepos = new Set(
      f.alignments
        .filter(
          (a) =>
            a.repositoryId !== undefined &&
            repoById.has(a.repositoryId) &&
            (a.classification === 'new' || a.classification === 'partial')
        )
        .map((a) => a.repositoryId!)
    );
    if (gapRepos.size >= 2) {
      multiRepoFeatureIds.add(f.featureId);
      if (f.lifecycleState !== 'deferred' && f.priorityTier !== 'deferred') {
        emitMultiRepoFeatureSplit(f);
      }
    }
  }

  // First process explicit unassignedFeatures from AI
  const rawUnassigned = Array.isArray(obj.unassignedFeatures)
    ? (obj.unassignedFeatures as RawUnassignedFeature[])
    : [];

  for (const u of rawUnassigned) {
    if (typeof u.featureId !== 'string' || !featureById.has(u.featureId)) {
      continue;
    }
    const feature = featureById.get(u.featureId)!;
    if (seenFeatures.has(feature.featureId)) {
      continue;
    }
    seenFeatures.add(feature.featureId);
    const reasonKind = validateEnumField(
      u.reasonKind,
      ROADMAP_UNASSIGNED_REASON_KINDS,
      'unmapped-by-proposal',
      'unassignedFeature.reasonKind'
    );
    const rationale =
      typeof u.rationale === 'string' && u.rationale.trim().length > 0
        ? u.rationale.trim()
        : `Feature '${feature.title}' was left unassigned by advisory proposal.`;
    assertNoUnsupportedFinancialOrScheduleClaims(rationale, 'unassignedFeature.rationale');
    unassignedFeatures.push(
      createRoadmapUnassignedFeature({
        featureId: feature.featureId,
        featureRevisionId: feature.featureRevisionId,
        featureContentDigest: feature.featureContentDigest,
        reasonKind,
        rationale
      })
    );
  }

  // Process epics
  let seqCounter = 1;
  for (let i = 0; i < obj.epics.length; i++) {
    const raw = obj.epics[i] as RawEpic;
    if (!raw || typeof raw !== 'object') {
      throw new MalformedRoadmapGenerationOutputError(`Epic at index ${i} must be an object`);
    }
    const rawKey =
      typeof raw.epicKey === 'string' && raw.epicKey.trim().length > 0
        ? raw.epicKey
        : `epic-${i + 1}`;
    let epicKey = normalizeEpicKey(rawKey);
    if (usedEpicKeys.has(epicKey)) {
      epicKey = `${epicKey}-${i + 1}`;
    }
    usedEpicKeys.add(epicKey);

    const title =
      typeof raw.title === 'string' && raw.title.trim().length > 0
        ? raw.title.trim()
        : `Initiative ${i + 1}`;
    const outcome =
      typeof raw.outcome === 'string' && raw.outcome.trim().length > 0
        ? raw.outcome.trim()
        : `Deliver ${title}`;
    const rationale =
      typeof raw.rationale === 'string' && raw.rationale.trim().length > 0
        ? raw.rationale.trim()
        : `Groups related features for ${title}.`;
    const riskSummary =
      typeof raw.riskSummary === 'string' && raw.riskSummary.trim().length > 0
        ? raw.riskSummary.trim()
        : 'Standard execution risk; validate repository prerequisites before starting.';

    assertNoUnsupportedFinancialOrScheduleClaims(outcome, 'epic.outcome');
    assertNoUnsupportedFinancialOrScheduleClaims(rationale, 'epic.rationale');
    assertNoUnsupportedFinancialOrScheduleClaims(riskSummary, 'epic.riskSummary');

    const rawMappings = Array.isArray(raw.featureMappings)
      ? (raw.featureMappings as RawEpicFeatureMapping[])
      : [];

    const validMappings: {
      featureId: FeatureId;
      featureRevisionId: FeatureRevisionId;
      featureContentDigest: string;
      roleInEpic: RoadmapFeatureRole;
      rationale: string;
      evidenceRefs: readonly EvidenceReference[];
    }[] = [];

    for (const m of rawMappings) {
      if (typeof m.featureId !== 'string' || !featureById.has(m.featureId)) {
        continue;
      }
      const feature = featureById.get(m.featureId)!;
      if (seenFeatures.has(feature.featureId)) {
        continue;
      }
      if (feature.lifecycleState === 'deferred' || feature.priorityTier === 'deferred') {
        seenFeatures.add(feature.featureId);
        unassignedFeatures.push(
          createRoadmapUnassignedFeature({
            featureId: feature.featureId,
            featureRevisionId: feature.featureRevisionId,
            featureContentDigest: feature.featureContentDigest,
            reasonKind:
              feature.lifecycleState === 'deferred'
                ? 'deferred-in-inventory'
                : 'deferred-by-priority',
            rationale: `Feature '${feature.title}' is deferred and kept visible outside executable epics.`
          })
        );
        continue;
      }
      if (multiRepoFeatureIds.has(feature.featureId)) {
        emitMultiRepoFeatureSplit(feature);
        continue;
      }

      seenFeatures.add(feature.featureId);
      const roleInEpic = validateEnumField(
        m.roleInEpic,
        ROADMAP_FEATURE_ROLES,
        'primary',
        'featureMapping.roleInEpic'
      );
      const mRationale =
        typeof m.rationale === 'string' && m.rationale.trim().length > 0
          ? m.rationale.trim()
          : `Assigned to '${title}'.`;
      assertNoUnsupportedFinancialOrScheduleClaims(mRationale, 'featureMapping.rationale');
      validMappings.push({
        featureId: feature.featureId,
        featureRevisionId: feature.featureRevisionId,
        featureContentDigest: feature.featureContentDigest,
        roleInEpic,
        rationale: mRationale,
        evidenceRefs: feature.evidenceRefs
      });
    }

    if (validMappings.length === 0) {
      continue;
    }

    const epicId = createRoadmapEpicId(`${params.idPrefix}-epic-${epics.length + 1}`);
    epicIdByKey.set(epicKey, epicId);

    // Resolve initiative identity (reuse existing without mutating initiatives table)
    const matchedInit =
      (typeof raw.initiativeId === 'string' ? initiativeById.get(raw.initiativeId) : undefined) ??
      initiativeBySlug.get(epicKey);

    let initiativeId: InitiativeId;
    let initiativeBinding: 'existing-initiative' | 'proposed-new-initiative';
    if (matchedInit && !usedInitiativeIds.has(matchedInit.initiativeId)) {
      initiativeId = matchedInit.initiativeId;
      initiativeBinding = 'existing-initiative';
    } else {
      initiativeId = createInitiativeId(`${params.idPrefix}-init-${epicKey}`);
      initiativeBinding = 'proposed-new-initiative';
    }
    usedInitiativeIds.add(initiativeId);

    // Resolve single target repository and verify feature alignment consistency
    const requestedRepoId =
      typeof raw.targetRepositoryId === 'string' ? raw.targetRepositoryId.trim() : undefined;
    let resolvedRepo = requestedRepoId ? repoById.get(requestedRepoId) : undefined;
    if (!resolvedRepo && repoById.size === 1) {
      resolvedRepo = [...repoById.values()][0];
    }

    const mappedGapRepoIds = new Set<RegisteredRepositoryId>();
    for (const m of validMappings) {
      const feature = featureById.get(m.featureId)!;
      for (const a of feature.alignments) {
        if (
          a.repositoryId !== undefined &&
          repoById.has(a.repositoryId) &&
          (a.classification === 'new' || a.classification === 'partial')
        ) {
          mappedGapRepoIds.add(a.repositoryId);
        }
      }
    }

    const hasMixedRepoAlignments =
      mappedGapRepoIds.size >= 2 ||
      (resolvedRepo !== undefined &&
        mappedGapRepoIds.size === 1 &&
        !mappedGapRepoIds.has(resolvedRepo.id));

    let executability: 'executable' | 'blocked-missing-repo' | 'blocked-cross-repo' = 'executable';
    if (hasMixedRepoAlignments) {
      executability = 'blocked-cross-repo';
      const involvedRepoIds = [
        ...new Set([...(resolvedRepo ? [resolvedRepo.id] : []), ...mappedGapRepoIds])
      ];
      resolvedRepo = undefined;
      conflicts.push(
        createRoadmapConflict({
          id: `${params.idPrefix}-conflict-${conflictCounter++}`,
          kind: 'cross-repo-epic-split-required',
          severity: 'blocking',
          message: `Epic '${title}' (${epicKey}) groups features aligned to multiple repositories (${involvedRepoIds.join(', ')}) and must be split into single-repository epics.`,
          affectedEpicIds: [epicId],
          affectedFeatureIds: validMappings.map((m) => m.featureId),
          remediationOptions: [
            'Split the epic into separate single-repository epics connected by cross-repo dependencies',
            'Reassign features to epics matching their target repository alignment'
          ]
        })
      );
      crossRepoFlags.push(
        createCrossRepoWorkFlag({
          id: `${params.idPrefix}-flag-${flagCounter++}`,
          kind: 'cross-repo-epic-dependency',
          epicIds: [epicId],
          repositoryIds: involvedRepoIds,
          summary: `Epic '${title}' groups features targeting ${involvedRepoIds.length} repositories.`,
          remediationGuidance:
            'Split features into separate repository-scoped epics linked by cross-repo dependencies.'
        })
      );
    } else if (!resolvedRepo) {
      executability = 'blocked-missing-repo';
      conflicts.push(
        createRoadmapConflict({
          id: `${params.idPrefix}-conflict-${conflictCounter++}`,
          kind: 'missing-target-repository',
          severity: 'blocking',
          message: `Epic '${title}' (${epicKey}) does not have a valid single active target repository.`,
          affectedEpicIds: [epicId],
          affectedFeatureIds: validMappings.map((m) => m.featureId),
          remediationOptions: [
            'Register or select an active target repository for this epic',
            'Reassign features to epics with an explicit target repository'
          ]
        })
      );
    }

    const sequenceOrder = seqCounter++;
    const releaseWave =
      typeof raw.releaseWave === 'number' &&
      Number.isInteger(raw.releaseWave) &&
      raw.releaseWave >= 1
        ? raw.releaseWave
        : 1;

    const evidenceMap = new Map<string, EvidenceReference>();
    for (const m of validMappings) {
      for (const ref of m.evidenceRefs) {
        evidenceMap.set(`${ref.sourceRevisionId}:${JSON.stringify(ref.locator)}`, ref);
      }
    }

    epics.push(
      createRoadmapEpic({
        id: epicId,
        initiativeId,
        initiativeBinding,
        epicKey,
        title,
        outcome,
        rationale,
        epicKind: validateEnumField(
          raw.epicKind,
          ROADMAP_EPIC_KINDS,
          'feature-delivery',
          'epic.epicKind'
        ),
        executability,
        ...(resolvedRepo
          ? {
              targetRepositoryId: resolvedRepo.id,
              targetRepositorySlug: resolvedRepo.repositorySlug
            }
          : {}),
        sequenceOrder,
        releaseWave,
        riskLevel: validateEnumField(
          raw.riskLevel,
          ROADMAP_RISK_LEVELS,
          'medium',
          'epic.riskLevel'
        ),
        riskSummary,
        featureMappings: validMappings,
        sourceEvidenceRefs: [...evidenceMap.values()]
      })
    );
  }

  // Ensure zero dropped features: any input feature not yet seen goes to unassignedFeatures
  for (const feature of params.features) {
    if (seenFeatures.has(feature.featureId)) {
      continue;
    }
    seenFeatures.add(feature.featureId);
    const reasonKind: RoadmapUnassignedReasonKind =
      feature.lifecycleState === 'deferred'
        ? 'deferred-in-inventory'
        : feature.priorityTier === 'deferred'
          ? 'deferred-by-priority'
          : 'unmapped-by-proposal';
    unassignedFeatures.push(
      createRoadmapUnassignedFeature({
        featureId: feature.featureId,
        featureRevisionId: feature.featureRevisionId,
        featureContentDigest: feature.featureContentDigest,
        reasonKind,
        rationale:
          reasonKind === 'deferred-in-inventory' || reasonKind === 'deferred-by-priority'
            ? `Feature '${feature.title}' is deferred and excluded from executable epics.`
            : `Feature '${feature.title}' was not grouped into an epic by the advisory proposal.`
      })
    );
  }

  // Explicit epic dependencies
  const explicitEpicDependencies: RoadmapEpicDependency[] = [];
  const rawDeps = Array.isArray(obj.epicDependencies)
    ? (obj.epicDependencies as RawEpicDependency[])
    : [];
  for (let i = 0; i < rawDeps.length; i++) {
    const dep = rawDeps[i];
    if (
      !dep ||
      typeof dep.prerequisiteEpicKey !== 'string' ||
      typeof dep.dependentEpicKey !== 'string'
    ) {
      continue;
    }
    const prereqId = epicIdByKey.get(normalizeEpicKey(dep.prerequisiteEpicKey));
    const depId = epicIdByKey.get(normalizeEpicKey(dep.dependentEpicKey));
    if (!prereqId || !depId || prereqId === depId) {
      continue;
    }
    const prereqEpic = epics.find((e) => e.id === prereqId)!;
    const targetEpic = epics.find((e) => e.id === depId)!;
    const isCrossRepository =
      prereqEpic.executability !== 'executable' ||
      targetEpic.executability !== 'executable' ||
      prereqEpic.targetRepositoryId !== targetEpic.targetRepositoryId;

    explicitEpicDependencies.push(
      createRoadmapEpicDependency({
        id: `${params.idPrefix}-edep-${i + 1}`,
        prerequisiteEpicId: prereqId,
        dependentEpicId: depId,
        kind: validateEnumField(
          dep.kind,
          ROADMAP_EPIC_DEPENDENCY_KINDS,
          'hard-prerequisite',
          'epicDependency.kind'
        ),
        isCrossRepository,
        canShareExecutionBatch: !isCrossRepository,
        rationale:
          typeof dep.rationale === 'string' && dep.rationale.trim().length > 0
            ? dep.rationale.trim()
            : `Prerequisite ordering between '${prereqEpic.title}' and '${targetEpic.title}'.`
      })
    );
  }

  // Cross-repo flags from AI
  const rawFlags = Array.isArray(obj.crossRepoFlags)
    ? (obj.crossRepoFlags as RawCrossRepoFlag[])
    : [];
  for (const flag of rawFlags) {
    if (!flag || typeof flag.summary !== 'string' || typeof flag.remediationGuidance !== 'string') {
      continue;
    }
    const epicIds = Array.isArray(flag.epicKeys)
      ? flag.epicKeys
          .filter((k): k is string => typeof k === 'string')
          .map((k) => epicIdByKey.get(normalizeEpicKey(k)))
          .filter((id): id is string => id !== undefined)
      : [];
    const repoIds = Array.isArray(flag.repositoryIds)
      ? flag.repositoryIds.filter((r): r is string => typeof r === 'string' && repoById.has(r))
      : [];
    crossRepoFlags.push(
      createCrossRepoWorkFlag({
        id: `${params.idPrefix}-flag-${flagCounter++}`,
        kind: validateEnumField(
          flag.kind,
          CROSS_REPO_FLAG_KINDS,
          'cross-repo-epic-dependency',
          'crossRepoFlag.kind'
        ),
        ...(typeof flag.featureId === 'string' && featureById.has(flag.featureId)
          ? { featureId: flag.featureId }
          : {}),
        epicIds,
        repositoryIds: repoIds,
        summary: flag.summary,
        remediationGuidance: flag.remediationGuidance
      })
    );
  }

  const omissionDisclosures = Array.isArray(obj.omissionDisclosures)
    ? obj.omissionDisclosures.filter(
        (s): s is string => typeof s === 'string' && s.trim().length > 0
      )
    : [];
  const missingEvidenceDisclosures = Array.isArray(obj.missingEvidenceDisclosures)
    ? obj.missingEvidenceDisclosures.filter(
        (s): s is string => typeof s === 'string' && s.trim().length > 0
      )
    : [];

  return {
    epics,
    unassignedFeatures,
    explicitEpicDependencies,
    crossRepoFlags,
    conflicts,
    omissionDisclosures,
    missingEvidenceDisclosures
  };
}
