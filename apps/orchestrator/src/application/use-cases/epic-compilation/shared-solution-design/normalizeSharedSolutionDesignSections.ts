import {
  deriveSharedSolutionDesignEngineeringDecisionId,
  INTEGRATION_CONTRACT_COMPATIBILITY_STATUSES,
  INTEGRATION_CONTRACT_KINDS,
  SOLUTION_DESIGN_ASSUMPTION_STATUSES,
  SOLUTION_DESIGN_CONFLICT_RESOLUTION_STATUSES,
  SOLUTION_DESIGN_CONFLICT_TYPES,
  SOLUTION_DESIGN_DECISION_CLASSES,
  type AuthorityBundle,
  type DesignAlternativeOption,
  type EpicArchitectureFoundationRevision,
  type EpicCompilationCandidate,
  type IntegrationContractCompatibilityStatus,
  type IntegrationContractKind,
  type MigrationCompatibilityConstraint,
  type ObservedRepoCitation,
  type SecurityAuthorityConstraint,
  type SharedBoundaryConstraint,
  type SharedIntegrationContract,
  type SolutionDesignArchitectureConflict,
  type SolutionDesignAssumption,
  type SolutionDesignAssumptionStatus,
  type SolutionDesignConflictResolutionStatus,
  type SolutionDesignConflictType,
  type SolutionDesignDecisionClass,
  type SolutionDesignDecisionItem,
  type TargetRepoLayoutGap,
  type UntrustedRepoEvidenceCitation
} from '@solutions-studio/domain';
import type { SharedSolutionDesignLiveInputs } from '../resolveSharedSolutionDesignLiveState.js';
import type { ProposedDesignPayload } from './buildSharedSolutionDesignPrompt.js';
import {
  buildUiDesignConstraints,
  createObservedRepoRefFilter
} from './buildUiDesignConstraints.js';

function asTrimmedStringArray(val: unknown, fallback: readonly string[] = []): string[] {
  if (!Array.isArray(val)) return [...fallback];
  const cleaned = val
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim());
  return cleaned.length > 0 ? cleaned : [...fallback];
}

function normalizeAlternatives(val: unknown): DesignAlternativeOption[] {
  if (!Array.isArray(val)) return [];
  const out: DesignAlternativeOption[] = [];
  for (const item of val) {
    if (typeof item === 'string' && item.trim().length > 0) {
      out.push({ option: item.trim(), pros: [], cons: [] });
    } else if (item && typeof item === 'object') {
      const obj = item as Partial<DesignAlternativeOption>;
      if (typeof obj.option === 'string' && obj.option.trim().length > 0) {
        out.push({
          option: obj.option.trim(),
          pros: asTrimmedStringArray(obj.pros),
          cons: asTrimmedStringArray(obj.cons)
        });
      }
    }
  }
  return out;
}

function coerceEnum<T extends string>(val: unknown, allowed: readonly T[], fallback: T): T {
  return typeof val === 'string' && (allowed as readonly string[]).includes(val)
    ? (val as T)
    : fallback;
}

export function normalizeSharedSolutionDesignSections(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly authorityBundle: AuthorityBundle;
  readonly foundation: EpicArchitectureFoundationRevision;
  readonly live: SharedSolutionDesignLiveInputs;
  readonly proposed?: ProposedDesignPayload;
  readonly layoutGaps: readonly TargetRepoLayoutGap[];
}) {
  const { candidate, authorityBundle, foundation, live, proposed } = input;
  const snap = live.repositorySnapshot;
  const filterObservedRefs = createObservedRepoRefFilter(snap);

  const defaultObservedRefs: ObservedRepoCitation[] = snap
    ? snap.manifest.collectedFiles
        .filter(
          (f) =>
            f.category === 'api' ||
            f.category === 'package_manifest' ||
            f.category === 'schema' ||
            f.category === 'other'
        )
        .slice(0, 3)
        .map((f) => ({
          path: f.path,
          contentHash: f.contentHash,
          locator: f.path,
          fileCategory: f.category,
          authorityClassification: 'observed-repository-convention' as const
        }))
    : [];

  const isLightweight = foundation.modelingProfile === 'lightweight-crud-layered';
  const isPragmaticDdd = foundation.modelingProfile === 'pragmatic-ddd-clean-architecture';

  let sharedBoundaries: SharedBoundaryConstraint[] = (proposed?.sharedBoundaries ?? [])
    .filter((b) => b.boundaryKey && b.name && b.responsibility)
    .map((b) => {
      const verifiedRefs = filterObservedRefs(b.observedRepoRefs);
      return {
        boundaryKey: b.boundaryKey!,
        name: b.name!,
        responsibility: b.responsibility!,
        ...(!isLightweight && b.boundedContextName
          ? { boundedContextName: b.boundedContextName }
          : {}),
        dependencyDirectionRules: b.dependencyDirectionRules ?? [
          'Domain/core rules must not depend on delivery or persistence adapters'
        ],
        allowedCrossContextContracts: b.allowedCrossContextContracts ?? [],
        portsAndCompositionRoots: isLightweight ? [] : (b.portsAndCompositionRoots ?? []),
        applicableInvariants: b.applicableInvariants ?? [
          'Product and initiative scoping must be preserved across all boundaries'
        ],
        policyRuleKeys: b.policyRuleKeys ?? ['clean-architecture-boundaries'],
        observedRepoRefs: snap && verifiedRefs.length === 0 ? defaultObservedRefs : verifiedRefs,
        rationale:
          b.rationale ?? `Grounded in ${foundation.modelingProfile} foundation (${foundation.id})`
      };
    });

  if (sharedBoundaries.length === 0) {
    sharedBoundaries = [
      {
        boundaryKey: 'core-epic-boundary',
        name: isLightweight ? 'Core Application & Data Layer' : 'Epic Core Domain & Application',
        responsibility: `Enforces cross-story invariants and scoped contracts for ${foundation.modelingProfile}`,
        ...(isPragmaticDdd ? { boundedContextName: 'epic-core' } : {}),
        dependencyDirectionRules: [
          'Core domain logic remains independent of HTTP and database drivers'
        ],
        allowedCrossContextContracts: ['shared-application-contracts'],
        portsAndCompositionRoots: isLightweight
          ? []
          : ['application-ports', 'http-composition-root'],
        applicableInvariants: ['All operations require explicit productId and initiativeId scope'],
        policyRuleKeys: ['dependency-direction', 'product-scoping'],
        observedRepoRefs: defaultObservedRefs,
        rationale: `Derived from approved foundation '${foundation.id}' (${foundation.modelingProfile}) and effective policy '${live.effectivePolicy.basePolicy?.policyId}'`
      }
    ];
  }

  const reqRevIds = authorityBundle.requirements.map((r) => r.id);
  const reqRevIdSet = new Set<string>(reqRevIds);
  let integrationContracts: SharedIntegrationContract[] = (proposed?.integrationContracts ?? [])
    .filter(
      (c) =>
        typeof c.contractKey === 'string' &&
        c.contractKey.trim().length > 0 &&
        typeof c.contractSummary === 'string' &&
        c.contractSummary.trim().length > 0
    )
    .map((c) => {
      const filteredReqIds = Array.isArray(c.requirementRevisionIds)
        ? c.requirementRevisionIds.filter((id) => reqRevIdSet.has(id))
        : [];
      return {
        contractKey: c.contractKey!.trim(),
        kind: coerceEnum<IntegrationContractKind>(c.kind, INTEGRATION_CONTRACT_KINDS, 'api'),
        producerBoundary:
          typeof c.producerBoundary === 'string' && c.producerBoundary.trim().length > 0
            ? c.producerBoundary.trim()
            : sharedBoundaries[0]!.boundaryKey,
        consumerBoundaries: asTrimmedStringArray(c.consumerBoundaries, ['presentation-or-client']),
        contractSummary: c.contractSummary!.trim(),
        versioningAndCompatibilityRule:
          typeof c.versioningAndCompatibilityRule === 'string' &&
          c.versioningAndCompatibilityRule.trim().length > 0
            ? c.versioningAndCompatibilityRule.trim()
            : 'Additive backwards-compatible evolution',
        compatibilityStatus: coerceEnum<IntegrationContractCompatibilityStatus>(
          c.compatibilityStatus,
          INTEGRATION_CONTRACT_COMPATIBILITY_STATUSES,
          'compatible'
        ),
        ...(c.migrationPlanSummary ? { migrationPlanSummary: c.migrationPlanSummary } : {}),
        ...(c.acceptedExceptionOrDecisionRef
          ? { acceptedExceptionOrDecisionRef: c.acceptedExceptionOrDecisionRef }
          : {}),
        alternativesConsidered: normalizeAlternatives(c.alternativesConsidered),
        rationale:
          typeof c.rationale === 'string' && c.rationale.trim().length > 0
            ? c.rationale.trim()
            : 'Maintains cross-story contract stability',
        observedRepoRefs: filterObservedRefs(c.observedRepoRefs),
        requirementRevisionIds: filteredReqIds.length > 0 ? filteredReqIds : reqRevIds
      };
    });

  if (integrationContracts.length === 0) {
    integrationContracts = [
      {
        contractKey: 'epic-scoped-api-contract',
        kind: 'api',
        producerBoundary: sharedBoundaries[0]!.boundaryKey,
        consumerBoundaries: ['web-ui-or-client'],
        contractSummary:
          'Product- and initiative-scoped contract preserving existing DTO compatibility',
        versioningAndCompatibilityRule: 'Additive schema changes only without migration decision',
        compatibilityStatus: 'compatible',
        alternativesConsidered: [
          {
            option: 'Additive DTO contract evolution',
            pros: ['Preserves existing clients'],
            cons: ['Requires explicit deprecation for removed fields']
          }
        ],
        rationale: 'Preserves compatibility across stories in this epic',
        observedRepoRefs: defaultObservedRefs,
        requirementRevisionIds: reqRevIds
      }
    ];
  }

  const migrationConstraints: MigrationCompatibilityConstraint[] =
    (proposed?.migrationConstraints ?? []).length > 0
      ? proposed!.migrationConstraints!.map((m, idx) => ({
          constraintKey: m.constraintKey ?? `migration-${idx + 1}`,
          category: m.category ?? 'schema-compatibility',
          statement: m.statement ?? 'Preserve backwards-compatible persistence and API schemas',
          rationale: m.rationale ?? 'Avoids breaking existing consumers',
          alternativesConsidered: m.alternativesConsidered ?? [],
          reversible: m.reversible ?? true,
          policyRuleKeys: m.policyRuleKeys ?? ['migration-safety'],
          observedRepoRefs: filterObservedRefs(m.observedRepoRefs)
        }))
      : [
          {
            constraintKey: 'backwards-compatible-evolution',
            category: 'schema-compatibility',
            statement:
              'Schema and contract evolutions must remain additive and reversible unless an explicit migration plan and accepted decision are recorded',
            rationale: 'Protects in-flight clients and preserves rollback safety',
            alternativesConsidered: [],
            reversible: true,
            policyRuleKeys: ['migration-safety'],
            observedRepoRefs: defaultObservedRefs
          }
        ];

  for (const gap of input.layoutGaps) {
    if (!migrationConstraints.some((m) => m.constraintKey === gap.gapId)) {
      migrationConstraints.push({
        constraintKey: gap.gapId,
        category: 'workspace-and-runtime-scaffolding',
        statement: `${gap.summary} ${gap.requiredInScopeItem}`,
        rationale:
          'Target repository snapshot lacks required workspace, framework entrypoint, boundary coverage, or CI runtime prerequisites.',
        alternativesConsidered: [],
        reversible: true,
        policyRuleKeys: ['workspace-reconciliation'],
        observedRepoRefs: defaultObservedRefs
      });
    }
  }

  const policyConstraintIds = authorityBundle.policyConstraints.map((p) => p.id);
  const securityConstraints: SecurityAuthorityConstraint[] =
    (proposed?.securityConstraints ?? []).length > 0
      ? proposed!.securityConstraints!.map((s, idx) => ({
          constraintKey: s.constraintKey ?? `security-${idx + 1}`,
          statement:
            s.statement ??
            'Enforce product/initiative scoping, human-only approval authority, and untrusted evidence framing',
          enforcementLayer: s.enforcementLayer ?? 'application-and-http',
          policyConstraintRevisionIds: s.policyConstraintRevisionIds ?? policyConstraintIds,
          policyRuleKeys: s.policyRuleKeys ?? ['authority-and-scoping'],
          rationale: s.rationale ?? 'Grounded in AuthorityBundle policy constraints'
        }))
      : [
          {
            constraintKey: 'scoped-authority-and-untrusted-framing',
            statement:
              'All endpoints and persistence queries must enforce productId/initiativeId scoping, human-only approval authority, and treat repo docs/HTML as untrusted evidence',
            enforcementLayer: 'application-and-http',
            policyConstraintRevisionIds: policyConstraintIds,
            policyRuleKeys: ['authority-and-scoping'],
            rationale: 'Required by platform security and governance invariants'
          }
        ];

  const uiDesignConstraints = buildUiDesignConstraints({
    snap,
    live,
    proposedDivergences: proposed?.uiDivergences,
    filterObservedRefs
  });

  const existingDecisionById = new Map(live.engineeringDecisions.map((d) => [d.id, d] as const));
  const designDecisions: SolutionDesignDecisionItem[] = (proposed?.designDecisions ?? []).map(
    (d, idx) => {
      const decisionKey =
        typeof d.decisionKey === 'string' && d.decisionKey.trim().length > 0
          ? d.decisionKey.trim()
          : `decision-${idx + 1}`;
      const decisionClass = coerceEnum<SolutionDesignDecisionClass>(
        d.decisionClass,
        SOLUTION_DESIGN_DECISION_CLASSES,
        'engineering-default'
      );
      const requiresFounderDecision =
        decisionClass === 'business-material' ||
        decisionClass === 'engineering-material-irreversible'
          ? true
          : Boolean(d.requiresFounderDecision);
      const deterministicId = !requiresFounderDecision
        ? deriveSharedSolutionDesignEngineeringDecisionId(candidate.id, decisionKey)
        : undefined;
      const existingEng = deterministicId ? existingDecisionById.get(deterministicId) : undefined;
      const status = existingEng
        ? existingEng.state === 'ACCEPTED'
          ? 'accepted-engineering-decision'
          : existingEng.state === 'REJECTED'
            ? 'rejected'
            : 'proposed'
        : requiresFounderDecision
          ? 'routed-to-founder'
          : 'proposed';

      return {
        decisionKey,
        title:
          typeof d.title === 'string' && d.title.trim().length > 0 ? d.title.trim() : decisionKey,
        decisionClass,
        proposedChoice:
          typeof d.proposedChoice === 'string' && d.proposedChoice.trim().length > 0
            ? d.proposedChoice.trim()
            : 'Adopt repository-aligned default',
        alternativesConsidered: normalizeAlternatives(d.alternativesConsidered),
        rationale:
          typeof d.rationale === 'string' && d.rationale.trim().length > 0
            ? d.rationale.trim()
            : 'Aligned with effective policy and foundation',
        costOrReversibilityNote:
          typeof d.costOrReversibilityNote === 'string' &&
          d.costOrReversibilityNote.trim().length > 0
            ? d.costOrReversibilityNote.trim()
            : 'Reversible within epic boundary',
        requiresFounderDecision,
        status,
        ...(deterministicId ? { linkedEngineeringDecisionId: deterministicId } : {}),
        provenanceKind: requiresFounderDecision
          ? 'founder-business-decision'
          : 'engineering-decision'
      };
    }
  );

  const assumptions: SolutionDesignAssumption[] = (proposed?.assumptions ?? []).flatMap(
    (rawItem, idx): SolutionDesignAssumption[] => {
      if (typeof rawItem === 'string') {
        const statement = rawItem.trim();
        if (statement.length === 0) {
          return [];
        }
        return [
          {
            assumptionKey: `assumption-${idx + 1}`,
            statement,
            groundedInEvidence: false,
            materiality: 'advisory',
            status: 'unverified',
            rationale: 'Recorded during shared solution design synthesis'
          }
        ];
      }
      if (typeof rawItem !== 'object' || rawItem === null) {
        return [];
      }
      const rawStatement = [
        rawItem.statement,
        rawItem['assumption'],
        rawItem['description'],
        rawItem['text']
      ].find((v): v is string => typeof v === 'string' && v.trim().length > 0);
      if (!rawStatement) {
        return [];
      }
      const rawRationale = [rawItem.rationale, rawItem['reason'], rawItem['note']].find(
        (v): v is string => typeof v === 'string' && v.trim().length > 0
      );
      return [
        {
          assumptionKey:
            typeof rawItem.assumptionKey === 'string' && rawItem.assumptionKey.trim().length > 0
              ? rawItem.assumptionKey.trim()
              : `assumption-${idx + 1}`,
          statement: rawStatement.trim(),
          groundedInEvidence: Boolean(rawItem.groundedInEvidence),
          materiality: rawItem.materiality === 'material' ? 'material' : 'advisory',
          status: coerceEnum<SolutionDesignAssumptionStatus>(
            rawItem.status,
            SOLUTION_DESIGN_ASSUMPTION_STATUSES,
            'unverified'
          ),
          ...(rawItem.resolvedByRef ? { resolvedByRef: rawItem.resolvedByRef } : {}),
          rationale: rawRationale
            ? rawRationale.trim()
            : 'Recorded during shared solution design synthesis'
        }
      ];
    }
  );

  const architectureConflicts: SolutionDesignArchitectureConflict[] = (
    proposed?.architectureConflicts ?? []
  )
    .filter((c) => typeof c.description === 'string' && c.description.trim().length > 0)
    .map((c, idx) => ({
      conflictKey:
        typeof c.conflictKey === 'string' && c.conflictKey.trim().length > 0
          ? c.conflictKey.trim()
          : `conflict-${idx + 1}`,
      conflictType: coerceEnum<SolutionDesignConflictType>(
        c.conflictType,
        SOLUTION_DESIGN_CONFLICT_TYPES,
        'foundation-mismatch'
      ),
      description: c.description!.trim(),
      materiality: c.materiality === 'material' ? 'material' : 'advisory',
      resolutionStatus: coerceEnum<SolutionDesignConflictResolutionStatus>(
        c.resolutionStatus,
        SOLUTION_DESIGN_CONFLICT_RESOLUTION_STATUSES,
        'open'
      ),
      ...(c.resolvedByRef ? { resolvedByRef: c.resolvedByRef } : {}),
      ...(c.linkedRefId ? { linkedRefId: c.linkedRefId } : {})
    }));

  const untrustedEvidenceCitations: UntrustedRepoEvidenceCitation[] = snap
    ? snap.manifest.collectedFiles
        .filter((f) => f.category === 'agent_context' || f.category === 'adr')
        .map((f) => ({
          path: f.path,
          contentHash: f.contentHash,
          fileCategory: f.category,
          authorityClassification: 'untrusted-repository-evidence' as const,
          executableInstruction: false as const,
          summary: `Repository ${f.category} file observed as untrusted evidence only`
        }))
    : [];

  const deferredToSdlc =
    proposed?.deferredToSdlc && proposed.deferredToSdlc.length > 0
      ? [...proposed.deferredToSdlc]
      : [
          'Exact file layout and internal module decomposition',
          'Method/function signatures and local helper extraction',
          'Unit test file placement and local fixture helpers'
        ];

  const rationaleSummary =
    proposed?.rationaleSummary?.trim() ||
    `Shared solution design for candidate '${candidate.id}' grounded in ${foundation.modelingProfile} foundation (${foundation.id}) and policy '${live.effectivePolicy.basePolicy?.policyId}' rev ${live.effectivePolicy.basePolicy?.revisionNumber}.`;

  return {
    rationaleSummary,
    sharedBoundaries,
    integrationContracts,
    migrationConstraints,
    securityConstraints,
    uiDesignConstraints,
    designDecisions,
    assumptions,
    architectureConflicts,
    untrustedEvidenceCitations,
    deferredToSdlc
  };
}
