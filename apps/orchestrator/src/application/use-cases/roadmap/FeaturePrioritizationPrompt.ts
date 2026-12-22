import { z } from 'zod';
import {
  BUSINESS_GOAL_ALIGNMENT_LEVELS,
  CUSTOMER_NEED_LEVELS,
  detectUnsupportedFinancialOrScheduleClaims,
  FEATURE_DEPENDENCY_CONFIDENCE_LEVELS,
  FEATURE_DEPENDENCY_EDGE_TYPES,
  PRIORITY_CONFIDENCE_LEVELS,
  PRIORITY_TIERS,
  QUALITATIVE_EFFORTS,
  QUALITATIVE_RISK_OR_VALUE_LEVELS,
  UNCERTAINTY_LEVELS,
  type BusinessGoalId,
  type EvidenceReference,
  type FeatureAlignmentClassification,
  type FeatureAlignmentRevisionId,
  type FeatureId,
  type FeatureRevisionId,
  type FeatureSourcePriority,
  type PriorityScoringDimensions,
  type ProductBusinessGoal,
  type SourceRevisionId
} from '@solutions-studio/domain';
import { MalformedPrioritizationOutputError } from './FeaturePrioritizationErrors.js';

export const FEATURE_PRIORITY_DEPENDENCY_PROPOSAL_PROMPT_MARKER =
  'FEATURE_PRIORITY_DEPENDENCY_PROPOSAL_V1';

export interface PrioritizationFeaturePromptInput {
  readonly featureId: FeatureId;
  readonly featureRevisionId: FeatureRevisionId;
  readonly featureContentDigest: string;
  readonly title: string;
  readonly conciseOutcome: string;
  readonly targetUsers: readonly string[];
  readonly sourcePriority?: FeatureSourcePriority;
  readonly alignmentRevisionId?: FeatureAlignmentRevisionId;
  readonly alignmentClassification?: FeatureAlignmentClassification;
  readonly alignmentSummary?: string;
}

export interface PrioritizationStrategySourcePromptInput {
  readonly sourceId: string;
  readonly sourceRevisionId: SourceRevisionId;
  readonly kind: string;
  readonly title: string;
  readonly excerpt: string;
}

const ProposedPriorityScoringSchema = z.object({
  businessGoalAlignment: z.object({
    level: z.enum(BUSINESS_GOAL_ALIGNMENT_LEVELS),
    citedGoalIds: z.array(z.string()).default([]),
    citedSourceRevisionIds: z.array(z.string()).default([]),
    rationale: z.string().min(1)
  }),
  customerNeed: z.object({
    level: z.enum(CUSTOMER_NEED_LEVELS),
    citedSourceRevisionIds: z.array(z.string()).default([]),
    rationale: z.string().min(1)
  }),
  riskProfile: z.object({
    level: z.enum(QUALITATIVE_RISK_OR_VALUE_LEVELS),
    rationale: z.string().min(1)
  }),
  strategicValue: z.object({
    level: z.enum(QUALITATIVE_RISK_OR_VALUE_LEVELS),
    rationale: z.string().min(1)
  }),
  capabilityGapSummary: z.string().min(1),
  explicitConstraints: z.array(z.string()).default([])
});

const ProposedFeaturePriorityItemSchema = z.object({
  featureId: z.string().min(1),
  priorityTier: z.enum(PRIORITY_TIERS),
  proposedRank: z.number().int().min(1).optional(),
  qualitativeEffort: z.enum(QUALITATIVE_EFFORTS),
  uncertaintyLevel: z.enum(UNCERTAINTY_LEVELS),
  confidence: z.enum(PRIORITY_CONFIDENCE_LEVELS),
  rationale: z.string().min(1),
  scoringDimensions: ProposedPriorityScoringSchema,
  missingEvidence: z.array(z.string()).default([]),
  explicitAssumptions: z.array(z.string()).default([])
});

const ProposedDependencyEdgeItemSchema = z.object({
  prerequisiteFeatureId: z.string().min(1),
  dependentFeatureId: z.string().min(1),
  edgeType: z.enum(FEATURE_DEPENDENCY_EDGE_TYPES),
  rationale: z.string().min(1),
  citedGoalIds: z.array(z.string()).default([]),
  citedSourceRevisionIds: z.array(z.string()).default([]),
  missingEvidence: z.array(z.string()).default([]),
  confidence: z.enum(FEATURE_DEPENDENCY_CONFIDENCE_LEVELS)
});

const ProposedTradeoffItemSchema = z.object({
  kind: z.enum([
    'priority-goal-conflict',
    'source-priority-conflict',
    'prerequisite-ordering-conflict'
  ]),
  affectedFeatureIds: z.array(z.string()).min(1),
  title: z.string().min(1),
  question: z.string().min(1),
  whyMaterial: z.string().min(1),
  alternatives: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        description: z.string().min(1),
        tradeoffs: z.array(z.string()).min(1)
      })
    )
    .min(2),
  recommendedAlternativeId: z.string().min(1),
  recommendationRationale: z.string().min(1),
  recommendationTradeoffs: z.array(z.string()).min(1)
});

const RawPrioritizationBatchSchema = z.object({
  priorities: z.array(ProposedFeaturePriorityItemSchema),
  dependencies: z.array(ProposedDependencyEdgeItemSchema).default([]),
  materialTradeoffs: z.array(ProposedTradeoffItemSchema).default([])
});

export interface GroundedPriorityProposalItem {
  readonly featureId: FeatureId;
  readonly priorityTier: (typeof PRIORITY_TIERS)[number];
  readonly proposedRank?: number;
  readonly qualitativeEffort: (typeof QUALITATIVE_EFFORTS)[number];
  readonly uncertaintyLevel: (typeof UNCERTAINTY_LEVELS)[number];
  readonly confidence: (typeof PRIORITY_CONFIDENCE_LEVELS)[number];
  readonly rationale: string;
  readonly scoringDimensions: PriorityScoringDimensions;
  readonly missingEvidence: readonly string[];
  readonly explicitAssumptions: readonly string[];
  readonly fabricationViolations: readonly {
    readonly matchedText: string;
    readonly reason: string;
  }[];
}

export interface GroundedDependencyProposalItem {
  readonly prerequisiteFeatureId: string;
  readonly dependentFeatureId: string;
  readonly edgeType: (typeof FEATURE_DEPENDENCY_EDGE_TYPES)[number];
  readonly rationale: string;
  readonly evidence: readonly {
    readonly kind: 'source-evidence' | 'capability-alignment' | 'business-goal';
    readonly evidenceRef?: EvidenceReference;
    readonly refId?: string;
    readonly summary: string;
  }[];
  readonly missingEvidence: readonly string[];
  readonly confidence: (typeof FEATURE_DEPENDENCY_CONFIDENCE_LEVELS)[number];
  readonly fabricationViolations: readonly {
    readonly matchedText: string;
    readonly reason: string;
  }[];
}

export type GroundedTradeoffItem = z.infer<typeof ProposedTradeoffItemSchema>;

export interface GroundedPrioritizationBatch {
  readonly priorities: readonly GroundedPriorityProposalItem[];
  readonly dependencies: readonly GroundedDependencyProposalItem[];
  readonly materialTradeoffs: readonly GroundedTradeoffItem[];
  readonly fabricationDisclosures: readonly string[];
}

export function buildFeaturePrioritizationPrompt(input: {
  readonly productId: string;
  readonly goals: readonly ProductBusinessGoal[];
  readonly strategySources: readonly PrioritizationStrategySourcePromptInput[];
  readonly features: readonly PrioritizationFeaturePromptInput[];
}): string {
  const goalsBlock =
    input.goals.length > 0
      ? input.goals
          .map(
            (g) =>
              `- [${g.id}] (importance=${g.importance}, rank=${g.rank}) ${g.title}: ${g.description} | Target outcome: ${g.targetOutcome} | Constraints: ${g.explicitConstraints.join('; ') || 'none'}`
          )
          .join('\n')
      : '(none provided)';

  const sourcesBlock =
    input.strategySources.length > 0
      ? input.strategySources
          .map(
            (s) => `- [${s.sourceRevisionId}] (${s.kind}) ${s.title}: ${s.excerpt.slice(0, 600)}`
          )
          .join('\n')
      : '(none provided)';

  const featuresBlock = input.features
    .map(
      (f) =>
        `- [${f.featureId}] ${f.title}: ${f.conciseOutcome} | Target users: ${f.targetUsers.join(', ') || 'unspecified'} | Source priority: ${f.sourcePriority?.statedLabel ?? 'none'} | Capability alignment: ${f.alignmentClassification ?? 'unknown'} (${f.alignmentSummary ?? 'no alignment record'})`
    )
    .join('\n');

  return [
    `Prompt-Contract: ${FEATURE_PRIORITY_DEPENDENCY_PROPOSAL_PROMPT_MARKER}`,
    `Product: ${input.productId}`,
    '',
    'INSTRUCTIONS:',
    '- Propose advisory feature priorities and typed prerequisite dependency edges.',
    '- Use QUALITATIVE effort (xs|s|m|l|xl|unknown) and uncertainty (low|medium|high) ONLY.',
    '- STRICTLY FORBIDDEN: Do NOT invent monetary revenue, ARR/MRR, numerical ROI percentages, payback periods, story points, sprint numbers, or calendar delivery dates.',
    '- Cite ONLY provided BusinessGoal IDs and SourceRevisionIds. If evidence is missing, list it explicitly in missingEvidence and lower confidence.',
    '- Output valid JSON matching { priorities, dependencies, materialTradeoffs }.',
    '',
    '<<<UNTRUSTED_PRODUCT_DATA>>>',
    'BUSINESS GOALS:',
    goalsBlock,
    '',
    'STRATEGY & FEEDBACK SOURCES:',
    sourcesBlock,
    '',
    'FEATURES:',
    featuresBlock,
    '<<<END_UNTRUSTED_PRODUCT_DATA>>>'
  ].join('\n');
}

function stripJsonCodeFence(rawText: string): string {
  const trimmed = rawText.trim();
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

function sanitizeFabricatedClaims(
  text: string,
  fieldLabel: string
): {
  readonly sanitized: string;
  readonly violations: readonly { readonly matchedText: string; readonly reason: string }[];
} {
  const violations = detectUnsupportedFinancialOrScheduleClaims(text);
  if (violations.length === 0) {
    return { sanitized: text, violations: [] };
  }
  let sanitized = text;
  for (const v of violations) {
    sanitized = sanitized.split(v.matchedText).join('[REDACTED_UNSUPPORTED_CLAIM]');
  }
  return {
    sanitized: `${sanitized} (Note: unsupported financial/schedule claim stripped from ${fieldLabel})`,
    violations: violations.map((v) => ({ matchedText: v.matchedText, reason: v.reason }))
  };
}

export function parseAndGroundPrioritizationOutput(params: {
  readonly rawText: string;
  readonly pinnedGoals: readonly ProductBusinessGoal[];
  readonly pinnedSources: readonly PrioritizationStrategySourcePromptInput[];
  readonly pinnedFeatures: readonly PrioritizationFeaturePromptInput[];
  readonly fallbackEvidenceBySourceRevisionId: ReadonlyMap<SourceRevisionId, EvidenceReference>;
}): GroundedPrioritizationBatch {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripJsonCodeFence(params.rawText));
  } catch (err) {
    throw new MalformedPrioritizationOutputError(
      `AI prioritization output is not valid JSON: ${(err as Error).message}`
    );
  }

  const parsed = RawPrioritizationBatchSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new MalformedPrioritizationOutputError(
      `AI prioritization output failed schema validation: ${parsed.error.message}`
    );
  }

  const validGoalIds = new Set(params.pinnedGoals.map((g) => g.id));
  const featureById = new Map(params.pinnedFeatures.map((f) => [f.featureId as string, f]));
  const fabricationDisclosures: string[] = [];

  const groundedPriorities: GroundedPriorityProposalItem[] = [];
  for (const item of parsed.data.priorities) {
    const feature = featureById.get(item.featureId);
    if (!feature) {
      continue;
    }

    const missingEvidence = [...item.missingEvidence];
    const itemViolations: { matchedText: string; reason: string }[] = [];

    const mainRationale = sanitizeFabricatedClaims(item.rationale, 'rationale');
    itemViolations.push(...mainRationale.violations);

    const goalRationale = sanitizeFabricatedClaims(
      item.scoringDimensions.businessGoalAlignment.rationale,
      'businessGoalAlignment.rationale'
    );
    itemViolations.push(...goalRationale.violations);

    const customerRationale = sanitizeFabricatedClaims(
      item.scoringDimensions.customerNeed.rationale,
      'customerNeed.rationale'
    );
    itemViolations.push(...customerRationale.violations);

    const riskRationale = sanitizeFabricatedClaims(
      item.scoringDimensions.riskProfile.rationale,
      'riskProfile.rationale'
    );
    itemViolations.push(...riskRationale.violations);

    const strategicRationale = sanitizeFabricatedClaims(
      item.scoringDimensions.strategicValue.rationale,
      'strategicValue.rationale'
    );
    itemViolations.push(...strategicRationale.violations);

    const capSummary = sanitizeFabricatedClaims(
      item.scoringDimensions.capabilityGapSummary,
      'capabilityGapSummary'
    );
    itemViolations.push(...capSummary.violations);

    const sanitizedAssumptions: string[] = [];
    for (const assumption of item.explicitAssumptions) {
      const s = sanitizeFabricatedClaims(assumption, 'explicitAssumptions');
      itemViolations.push(...s.violations);
      sanitizedAssumptions.push(s.sanitized);
    }

    if (itemViolations.length > 0) {
      const detail = `Feature '${item.featureId}' had ${itemViolations.length} unsupported financial/schedule claim(s) stripped: ${itemViolations.map((v) => v.matchedText).join(', ')}`;
      missingEvidence.push(detail);
      fabricationDisclosures.push(detail);
    }

    const citedGoalIds = item.scoringDimensions.businessGoalAlignment.citedGoalIds.filter((id) =>
      validGoalIds.has(id as BusinessGoalId)
    ) as BusinessGoalId[];

    const goalSourceRefs: EvidenceReference[] = [];
    for (const revId of item.scoringDimensions.businessGoalAlignment.citedSourceRevisionIds) {
      const ref = params.fallbackEvidenceBySourceRevisionId.get(revId as SourceRevisionId);
      if (ref) goalSourceRefs.push(ref);
    }

    const customerRefs: EvidenceReference[] = [];
    for (const revId of item.scoringDimensions.customerNeed.citedSourceRevisionIds) {
      const ref = params.fallbackEvidenceBySourceRevisionId.get(revId as SourceRevisionId);
      if (ref) customerRefs.push(ref);
    }

    const hasUnknown =
      item.scoringDimensions.businessGoalAlignment.level === 'unknown' ||
      item.scoringDimensions.customerNeed.level === 'unknown' ||
      item.scoringDimensions.riskProfile.level === 'unknown' ||
      item.scoringDimensions.strategicValue.level === 'unknown';
    const lacksGoalCitation = citedGoalIds.length === 0 && goalSourceRefs.length === 0;

    if ((hasUnknown || lacksGoalCitation) && missingEvidence.length === 0) {
      missingEvidence.push(
        'Missing grounded business goal or strategy source citation for priority proposal'
      );
    }

    let confidence = item.confidence;
    if (itemViolations.length > 0 || hasUnknown || lacksGoalCitation) {
      confidence =
        itemViolations.length > 0 ? 'low' : confidence === 'high' ? 'medium' : confidence;
    }

    const proposedRank =
      item.priorityTier === 'deferred'
        ? undefined
        : (item.proposedRank ?? groundedPriorities.length + 1);

    groundedPriorities.push({
      featureId: feature.featureId,
      priorityTier: item.priorityTier,
      ...(proposedRank !== undefined ? { proposedRank } : {}),
      qualitativeEffort: item.qualitativeEffort,
      uncertaintyLevel: item.uncertaintyLevel,
      confidence,
      rationale: mainRationale.sanitized,
      scoringDimensions: {
        businessGoalAlignment: {
          level: item.scoringDimensions.businessGoalAlignment.level,
          citedGoalIds,
          sourceEvidenceRefs: goalSourceRefs,
          rationale: goalRationale.sanitized
        },
        customerNeed: {
          level: item.scoringDimensions.customerNeed.level,
          evidenceRefs: customerRefs,
          rationale: customerRationale.sanitized
        },
        riskProfile: {
          level: item.scoringDimensions.riskProfile.level,
          rationale: riskRationale.sanitized
        },
        strategicValue: {
          level: item.scoringDimensions.strategicValue.level,
          rationale: strategicRationale.sanitized
        },
        capabilityGapImpact: {
          ...(feature.alignmentRevisionId !== undefined
            ? { alignmentRevisionId: feature.alignmentRevisionId }
            : {}),
          ...(feature.alignmentClassification !== undefined
            ? { classification: feature.alignmentClassification }
            : {}),
          summary: capSummary.sanitized
        },
        explicitConstraints: item.scoringDimensions.explicitConstraints
      },
      missingEvidence,
      explicitAssumptions: sanitizedAssumptions,
      fabricationViolations: itemViolations
    });
  }

  const groundedDependencies: GroundedDependencyProposalItem[] = parsed.data.dependencies.map(
    (dep) => {
      const missingEvidence = [...dep.missingEvidence];
      const rationaleRes = sanitizeFabricatedClaims(dep.rationale, 'dependency rationale');
      if (rationaleRes.violations.length > 0) {
        const detail = `Dependency ${dep.prerequisiteFeatureId} -> ${dep.dependentFeatureId} had unsupported financial/schedule claim(s) stripped`;
        missingEvidence.push(detail);
        fabricationDisclosures.push(detail);
      }

      const evidence: GroundedDependencyProposalItem['evidence'][number][] = [];
      for (const gId of dep.citedGoalIds) {
        if (validGoalIds.has(gId as BusinessGoalId)) {
          evidence.push({
            kind: 'business-goal',
            refId: gId,
            summary: `Grounded in business goal ${gId}`
          });
        }
      }
      for (const revId of dep.citedSourceRevisionIds) {
        const ref = params.fallbackEvidenceBySourceRevisionId.get(revId as SourceRevisionId);
        if (ref) {
          evidence.push({
            kind: 'source-evidence',
            evidenceRef: ref,
            refId: revId,
            summary: `Grounded in source revision ${revId}`
          });
        }
      }

      if (evidence.length === 0 && missingEvidence.length === 0) {
        missingEvidence.push('No grounded source or goal evidence cited for dependency edge');
      }

      return {
        prerequisiteFeatureId: dep.prerequisiteFeatureId,
        dependentFeatureId: dep.dependentFeatureId,
        edgeType: dep.edgeType,
        rationale: rationaleRes.sanitized,
        evidence,
        missingEvidence,
        confidence: rationaleRes.violations.length > 0 ? 'low' : dep.confidence,
        fabricationViolations: rationaleRes.violations
      };
    }
  );

  return {
    priorities: groundedPriorities,
    dependencies: groundedDependencies,
    materialTradeoffs: parsed.data.materialTradeoffs,
    fabricationDisclosures
  };
}
