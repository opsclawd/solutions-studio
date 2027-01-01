import type { RequirementsBaselineId } from '../requirements/ids.js';
import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
import { sha256Hex } from '../roadmap/sha256.js';
import { evaluateDesignBranchPolicy } from './DesignBranchPolicy.js';
import type { EpicConditionalArtifactPlanRevision } from './EpicConditionalArtifactPlan.js';
import type { EpicDesignBranchMode, PinnedDecisionRevisionRef } from './EpicCompilationManifest.js';

export interface PrototypeSecurityCheckResult {
  readonly passed: boolean;
  readonly violations: readonly string[];
}

const PROTOTYPE_SECURITY_RULES: readonly {
  readonly pattern: RegExp;
  readonly message: string;
}[] = [
  {
    pattern: /\bfetch\s*\(/,
    message: 'Prototype code must not call fetch() (network access prohibited in sandbox)'
  },
  {
    pattern: /\bXMLHttpRequest\b/,
    message: 'Prototype code must not use XMLHttpRequest (network access prohibited in sandbox)'
  },
  {
    pattern: /\bWebSocket\b/,
    message: 'Prototype code must not use WebSocket (network access prohibited in sandbox)'
  },
  {
    pattern: /\bnavigator\.sendBeacon\b/,
    message: 'Prototype code must not call navigator.sendBeacon (network access prohibited)'
  },
  {
    pattern: /\bwindow\.parent\b|\bparent\.window\b/,
    message: 'Prototype code must not access window.parent (sandbox escape prohibited)'
  },
  {
    pattern: /\bwindow\.top\b|\btop\.location\b/,
    message: 'Prototype code must not access window.top (sandbox escape prohibited)'
  },
  {
    pattern: /\bdocument\.cookie\b/,
    message: 'Prototype code must not access document.cookie'
  },
  {
    pattern: /\blocalStorage\b|\bsessionStorage\b/,
    message: 'Prototype code must not access localStorage or sessionStorage'
  },
  {
    pattern: /\bprocess\.env\b/,
    message: 'Prototype code must not reference process.env (host secret access prohibited)'
  },
  {
    pattern: /\bimport\.meta\.env\b/,
    message: 'Prototype code must not reference import.meta.env (host secret access prohibited)'
  },
  {
    pattern: /\beval\s*\(|\bnew\s+Function\b/,
    message: 'Prototype code must not use eval() or new Function()'
  }
];

export function validatePrototypeStaticSecurity(tsxContent: string): PrototypeSecurityCheckResult {
  const violations: string[] = [];
  for (const rule of PROTOTYPE_SECURITY_RULES) {
    if (rule.pattern.test(tsxContent)) {
      violations.push(rule.message);
    }
  }
  return Object.freeze({
    passed: violations.length === 0,
    violations: Object.freeze(violations)
  });
}

export interface ConditionalArtifactPlanLiveInputs {
  readonly approvedBaselineId?: RequirementsBaselineId;
  readonly approvedBaselineDigest?: string;
  readonly pinnedDecisionRefs: readonly PinnedDecisionRevisionRef[];
  readonly behavioralSpecRevisionId?: string;
  readonly behavioralSpecDigest?: string;
  readonly sharedSolutionDesignRevisionId?: string;
  readonly sharedSolutionDesignDigest?: string;
  readonly visualIntentContractRevisionId?: string;
  readonly visualIntentContractDigest?: string;
  readonly visualIntentContractStatus?: string;
  readonly designBranchMode: EpicDesignBranchMode;
  readonly designRequired: boolean;
  readonly repositorySnapshotId?: string;
  readonly repositoryCommitSha?: string;
  readonly baselineRequirementRevisionIds?: readonly string[];
  readonly unresolvedDiscoveryIds?: readonly string[];
  readonly externalDesignValidationErrors?: readonly string[];
}

export interface ConditionalArtifactPlanStalenessResult {
  readonly isStale: boolean;
  readonly reasons: readonly string[];
}

export function evaluateConditionalArtifactPlanStaleness(
  plan: EpicConditionalArtifactPlanRevision,
  live: ConditionalArtifactPlanLiveInputs
): ConditionalArtifactPlanStalenessResult {
  const reasons: string[] = [];
  const pinned = plan.pinnedInputs;

  if (
    !live.approvedBaselineId ||
    live.approvedBaselineId !== pinned.approvedBaselineId ||
    live.approvedBaselineDigest !== pinned.approvedBaselineDigest
  ) {
    reasons.push(
      `Approved baseline changed from '${pinned.approvedBaselineId}' to '${live.approvedBaselineId ?? 'none'}'`
    );
  }

  const pinnedDecisionsDigest = sha256Hex(canonicalJsonStringify(pinned.pinnedDecisionRefs));
  const liveDecisionsDigest = sha256Hex(canonicalJsonStringify(live.pinnedDecisionRefs));
  if (pinnedDecisionsDigest !== liveDecisionsDigest) {
    reasons.push(
      'Accepted engineering decisions or policy constraints changed since plan compilation'
    );
  }

  if (
    pinned.behavioralSpecRevisionId !== live.behavioralSpecRevisionId ||
    pinned.behavioralSpecDigest !== live.behavioralSpecDigest
  ) {
    reasons.push('Pinned behavioral specification revision or digest changed');
  }

  if (
    pinned.sharedSolutionDesignRevisionId !== live.sharedSolutionDesignRevisionId ||
    pinned.sharedSolutionDesignDigest !== live.sharedSolutionDesignDigest
  ) {
    reasons.push('Pinned shared solution design revision or digest changed');
  }

  // Note: approving the exact same Visual Intent Contract (READY_FOR_APPROVAL -> APPROVED
  // with unchanged id and contractContentDigest) does NOT mark the plan stale.
  if (
    pinned.visualIntentContractRevisionId !== live.visualIntentContractRevisionId ||
    pinned.visualIntentContractDigest !== live.visualIntentContractDigest
  ) {
    reasons.push('Pinned visual intent contract revision or digest changed');
  }

  if (
    pinned.designBranchMode !== live.designBranchMode ||
    pinned.designRequired !== live.designRequired
  ) {
    reasons.push(
      `Design branch configuration changed from '${pinned.designBranchMode}' to '${live.designBranchMode}'`
    );
  }

  if (
    pinned.repositorySnapshotId !== live.repositorySnapshotId ||
    pinned.repositoryCommitSha !== live.repositoryCommitSha
  ) {
    reasons.push('Pinned repository snapshot or commit SHA changed');
  }

  return Object.freeze({
    isStale: reasons.length > 0,
    reasons: Object.freeze(reasons)
  });
}

export interface ConditionalArtifactPlanReadinessResult {
  readonly isReady: boolean;
  readonly blockers: readonly string[];
  readonly validationFailureCount: number;
  readonly conflictCount: number;
  readonly unresolvedDiscoveryCount: number;
  readonly externalDesignInvalidCount: number;
}

export function evaluateConditionalArtifactPlanReadiness(
  plan: EpicConditionalArtifactPlanRevision,
  live: ConditionalArtifactPlanLiveInputs
): ConditionalArtifactPlanReadinessResult {
  const blockers: string[] = [];
  let validationFailureCount = 0;
  let conflictCount = 0;
  let externalDesignInvalidCount = 0;

  // 1. Applicable artifacts must have valid generated artifacts matching pinned baseline
  for (const entry of plan.entries) {
    if (entry.applicability === 'applicable') {
      if (!entry.generatedArtifact) {
        validationFailureCount++;
        blockers.push(`Applicable artifact '${entry.artifactKind}' has not been generated`);
        continue;
      }
      if (entry.generatedArtifact.validationStatus !== 'valid') {
        validationFailureCount++;
        blockers.push(
          `Artifact '${entry.artifactKind}' validation failed (${entry.generatedArtifact.validationStatus}): ${entry.generatedArtifact.validationErrors.join('; ')}`
        );
        continue;
      }
      if (entry.generatedArtifact.declaredBaselineId !== plan.pinnedInputs.approvedBaselineId) {
        validationFailureCount++;
        blockers.push(
          `Artifact '${entry.artifactKind}' baseline provenance '${entry.generatedArtifact.declaredBaselineId ?? 'none'}' does not match pinned baseline '${plan.pinnedInputs.approvedBaselineId}'`
        );
      }
      if (
        live.baselineRequirementRevisionIds &&
        live.baselineRequirementRevisionIds.length > 0 &&
        entry.generatedArtifact.declaredRequirementRevisionIds
      ) {
        const declaredSet = new Set<string>(entry.generatedArtifact.declaredRequirementRevisionIds);
        const missingReqs = live.baselineRequirementRevisionIds.filter(
          (id) => !declaredSet.has(id)
        );
        if (missingReqs.length > 0) {
          validationFailureCount++;
          blockers.push(
            `Artifact '${entry.artifactKind}' is missing declared requirement revision(s): ${missingReqs.join(', ')}`
          );
        }
      }
    }

    if (entry.applicability === 'satisfied-by-external-design') {
      const sat = entry.externalDesignSatisfaction;
      if (!sat) {
        externalDesignInvalidCount++;
        blockers.push("External design satisfaction reference is missing for 'prototype'");
      } else {
        if (
          !live.visualIntentContractRevisionId ||
          live.visualIntentContractRevisionId !== sat.visualIntentContractRevisionId
        ) {
          externalDesignInvalidCount++;
          blockers.push(
            `Pinned external visual intent contract '${sat.visualIntentContractRevisionId}' is missing or superseded`
          );
        } else if (live.visualIntentContractStatus !== 'APPROVED') {
          externalDesignInvalidCount++;
          blockers.push(
            `External visual intent contract '${sat.visualIntentContractRevisionId}' must be APPROVED (current status: '${live.visualIntentContractStatus ?? 'unknown'}')`
          );
        }
      }
    }
  }

  // 2. Missing required external design blocks only when design is required or active design branch
  const hasPrototypeSatisfiedByExternal = plan.entries.some(
    (e) => e.applicability === 'satisfied-by-external-design'
  );
  const hasApplicablePrototype = plan.entries.some(
    (e) => e.artifactKind === 'prototype' && e.applicability === 'applicable'
  );
  const designPolicy = evaluateDesignBranchPolicy({
    mode: live.designBranchMode,
    required: live.designRequired
  });
  if (
    (designPolicy.requiresVisualIntentContract || designPolicy.isWaitingForDesignReturn) &&
    (hasPrototypeSatisfiedByExternal || hasApplicablePrototype) &&
    !live.visualIntentContractRevisionId
  ) {
    externalDesignInvalidCount++;
    blockers.push('Required external visual intent contract is missing for an applicable UI epic');
  }

  if (live.externalDesignValidationErrors && live.externalDesignValidationErrors.length > 0) {
    externalDesignInvalidCount += live.externalDesignValidationErrors.length;
    blockers.push(...live.externalDesignValidationErrors);
  }

  // 3. Cross-artifact validation report checks
  const cross = plan.crossArtifactValidation;
  if (cross.schemaApiCrossValidation.status === 'failed') {
    conflictCount++;
    blockers.push(
      `Schema/API cross-validation failed: ${cross.schemaApiCrossValidation.findingSummaries.join('; ')}`
    );
  }
  if (cross.sharedDesignContractAlignment.status === 'failed') {
    conflictCount++;
    blockers.push(
      `Shared design contract alignment failed: ${cross.sharedDesignContractAlignment.conflictSummaries.join('; ')}`
    );
  }
  if (cross.externalDesignReferenceValidation.status === 'failed') {
    externalDesignInvalidCount++;
    const details = [
      ...cross.externalDesignReferenceValidation.missingScreenRefs.map(
        (s) => `missing screen '${s}'`
      ),
      ...cross.externalDesignReferenceValidation.invalidAssetRefs.map(
        (a) => `invalid asset '${a}'`
      ),
      ...cross.externalDesignReferenceValidation.unresolvedConflictSummaries
    ];
    blockers.push(`External design reference validation failed: ${details.join('; ')}`);
  }
  if (cross.prototypeSecurityCheck.status === 'failed') {
    validationFailureCount++;
    blockers.push(
      `Prototype security check failed: ${cross.prototypeSecurityCheck.violationSummaries.join('; ')}`
    );
  }
  if (cross.gherkinScenarioValidation.status === 'failed') {
    validationFailureCount++;
    blockers.push(
      `Gherkin scenario validation failed: ${cross.gherkinScenarioValidation.errorSummaries.join('; ')}`
    );
  }

  // 4. Unresolved discoveries
  const unresolvedDiscoveryIds = live.unresolvedDiscoveryIds ?? [];
  if (unresolvedDiscoveryIds.length > 0) {
    blockers.push(
      `${unresolvedDiscoveryIds.length} unresolved artifact discovery/discoveries remain in decision queue (${unresolvedDiscoveryIds.join(', ')})`
    );
  }

  return Object.freeze({
    isReady: blockers.length === 0,
    blockers: Object.freeze(blockers),
    validationFailureCount,
    conflictCount,
    unresolvedDiscoveryCount: unresolvedDiscoveryIds.length,
    externalDesignInvalidCount
  });
}
