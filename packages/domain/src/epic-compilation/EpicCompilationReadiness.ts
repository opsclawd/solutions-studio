import type { Instant } from '../requirements/ids.js';
import type {
  EpicCompilationInputManifest,
  EpicCompilationStageRecord
} from './EpicCompilationManifest.js';

export const EPIC_COMPILATION_READINESS_STATUSES = [
  'execution-ready',
  'planning-only',
  'blocked'
] as const;
export type EpicCompilationReadinessStatus = (typeof EPIC_COMPILATION_READINESS_STATUSES)[number];

export const EPIC_COMPILATION_BLOCKER_CODES = [
  'MISSING_SCOPE_APPROVAL',
  'STALE_SCOPE_BASELINE',
  'STALE_SOURCE_EVIDENCE',
  'UNSEEDED_GREENFIELD_TARGET',
  'INACCESSIBLE_OR_UNKNOWN_REPOSITORY',
  'STALE_REPOSITORY_SNAPSHOT',
  'WAITING_FOR_DESIGN',
  'MISSING_REQUIRED_DESIGN',
  'STALE_DESIGN_ARTIFACT',
  'WAITING_FOR_DECISION',
  'WAITING_FOR_BOOTSTRAP_EVIDENCE',
  'INCOMPLETE_STAGES',
  'HANDOFF_BUNDLE_NOT_READY',
  'BEHAVIORAL_SPEC_UNRESOLVED_FINDINGS',
  'BEHAVIORAL_SPEC_UNACCEPTED_ASSUMPTIONS',
  'BEHAVIORAL_SPEC_STALE',
  'BEHAVIORAL_SPEC_NOT_APPROVED',
  'MISSING_APPROVED_ARCHITECTURE_POLICY',
  'STALE_ARCHITECTURE_POLICY',
  'ARCHITECTURE_POLICY_CONFLICT',
  'INVALID_OR_STALE_POLICY_EXCEPTION',
  'INAPPLICABLE_ARCHITECTURE_POLICY',
  'ARCHITECTURE_FOUNDATION_MISSING',
  'ARCHITECTURE_FOUNDATION_NOT_APPROVED',
  'ARCHITECTURE_FOUNDATION_STALE',
  'ARCHITECTURE_FOUNDATION_UNRESOLVED_CONFLICTS',
  'GREENFIELD_SEED_EVIDENCE_UNVERIFIED',
  'SHARED_SOLUTION_DESIGN_MISSING',
  'SHARED_SOLUTION_DESIGN_NOT_APPROVED',
  'SHARED_SOLUTION_DESIGN_STALE',
  'SHARED_SOLUTION_DESIGN_UNRESOLVED_CONFLICTS',
  'SHARED_SOLUTION_DESIGN_UNACCEPTED_ASSUMPTIONS',
  'SHARED_SOLUTION_DESIGN_INCOMPATIBLE_CONTRACTS',
  'VISUAL_INTENT_CONTRACT_MISSING',
  'VISUAL_INTENT_CONTRACT_NOT_APPROVED',
  'VISUAL_INTENT_CONTRACT_STALE',
  'VISUAL_INTENT_CONTRACT_UNRESOLVED_FINDINGS',
  'VISUAL_INTENT_UNVERIFIED_VISUAL_CLAIMS',
  'CONDITIONAL_ARTIFACTS_MISSING',
  'CONDITIONAL_ARTIFACTS_NOT_APPROVED',
  'CONDITIONAL_ARTIFACTS_STALE',
  'CONDITIONAL_ARTIFACTS_VALIDATION_FAILED',
  'CONDITIONAL_ARTIFACTS_CONFLICT',
  'CONDITIONAL_ARTIFACTS_UNRESOLVED_DISCOVERIES',
  'CONDITIONAL_ARTIFACTS_EXTERNAL_DESIGN_INVALID',
  'STORY_SET_MISSING',
  'STORY_SET_NOT_APPROVED',
  'STORY_SET_STALE',
  'STORY_SET_PARTIAL_OR_INVALID',
  'STORY_SET_UNCOVERED_REQUIREMENTS',
  'STORY_SET_OVERLAP_OR_OVERSIZED',
  'INDEPENDENT_REVIEW_MISSING',
  'INDEPENDENT_REVIEW_STALE',
  'INDEPENDENT_REVIEW_BLOCKERS_UNRESOLVED',
  'INDEPENDENT_REVIEW_REMEDIATION_EXHAUSTED',
  'INDEPENDENT_REVIEW_ESCALATED_DECISIONS',
  'ACCEPTANCE_CONTRACT_MISSING',
  'ACCEPTANCE_CONTRACT_STALE',
  'ACCEPTANCE_CONTRACT_INVALID',
  'FINAL_INTEGRATION_STORY_INVALID',
  'FINAL_INTEGRATION_STORY_MISSING_TERMINAL_DEPS',
  'UNCOVERED_VISUAL_REQUIREMENTS',
  'CANDIDATE_DIGEST_MISMATCH',
  'STORY_SET_GRAPH_INVALID',
  'NON_READY_STORIES_PRESENT'
] as const;
export type EpicCompilationBlockerCode = (typeof EPIC_COMPILATION_BLOCKER_CODES)[number];

export interface EpicCompilationReadinessBlocker {
  readonly code: EpicCompilationBlockerCode;
  readonly message: string;
  readonly refId?: string;
}

export interface EpicCompilationReadinessReport {
  readonly status: EpicCompilationReadinessStatus;
  readonly isExecutionReady: boolean;
  readonly isPlanningOnly: boolean;
  readonly isPlanningDownloadable: boolean;
  readonly canApproveForExecution: boolean;
  readonly blockers: readonly EpicCompilationReadinessBlocker[];
  readonly evaluatedAt: Instant;
}

export interface EvaluateEpicCompilationReadinessInput {
  readonly inputManifest: EpicCompilationInputManifest;
  readonly stages?: readonly EpicCompilationStageRecord[];
  readonly liveBaselineState?: {
    readonly isApprovedBaselineActive: boolean;
    readonly hasNewerBaseline?: boolean;
    readonly openBlockingFindingsCount?: number;
  };
  readonly staleSourceRevisionIds?: readonly string[];
  readonly liveRepositoryState?: {
    readonly exists: boolean;
    readonly status?: 'ACTIVE' | 'ARCHIVED';
    readonly refreshStatus?: 'PENDING' | 'VERIFIED' | 'STALE' | 'FAILED';
    readonly latestSnapshotId?: string;
    readonly latestCommitSha?: string;
    readonly lastObservedCommitSha?: string;
  };
  readonly staleDesignRevisionIds?: readonly string[];
  readonly handoffBundleCheck?: {
    readonly isHandoffReady: boolean;
    readonly reason?: string;
  };
  readonly behavioralSpecState?: {
    readonly exists: boolean;
    readonly isApproved: boolean;
    readonly isStale: boolean;
    readonly staleReasons?: readonly string[];
    readonly openFindingsCount?: number;
    readonly unacceptedAssumptionsCount?: number;
    readonly readinessBlockerMessages?: readonly string[];
  };
  readonly architecturePolicyState?: {
    readonly hasApprovedPolicy: boolean;
    readonly isApplicable?: boolean;
    readonly isStale?: boolean;
    readonly staleReasons?: readonly string[];
    readonly hasConflict?: boolean;
    readonly conflictMessages?: readonly string[];
    readonly hasInvalidOrStaleException?: boolean;
    readonly exceptionMessages?: readonly string[];
    readonly inapplicableMessages?: readonly string[];
  };
  readonly architectureFoundationState?: {
    readonly exists: boolean;
    readonly isApproved: boolean;
    readonly isStale: boolean;
    readonly staleReasons?: readonly string[];
    readonly openConflictsCount?: number;
    readonly readinessBlockerMessages?: readonly string[];
  };
  readonly greenfieldSeedState?: {
    readonly required: boolean;
    readonly isVerified: boolean;
    readonly reason?: string;
  };
  readonly sharedSolutionDesignState?: {
    readonly exists: boolean;
    readonly isApproved: boolean;
    readonly isStale: boolean;
    readonly staleReasons?: readonly string[];
    readonly openConflictsCount?: number;
    readonly unacceptedAssumptionsCount?: number;
    readonly incompatibleContractsCount?: number;
    readonly readinessBlockerMessages?: readonly string[];
  };
  readonly visualIntentContractState?: {
    readonly exists: boolean;
    readonly isApproved: boolean;
    readonly isStale: boolean;
    readonly staleReasons?: readonly string[];
    readonly openFindingsCount?: number;
    readonly unverifiedVisualClaimsCount?: number;
    readonly readinessBlockerMessages?: readonly string[];
  };
  readonly conditionalArtifactPlanState?: {
    readonly exists: boolean;
    readonly isApproved: boolean;
    readonly isStale: boolean;
    readonly staleReasons?: readonly string[];
    readonly validationFailureCount?: number;
    readonly conflictCount?: number;
    readonly unresolvedDiscoveryCount?: number;
    readonly externalDesignInvalidCount?: number;
    readonly readinessBlockerMessages?: readonly string[];
  };
  readonly storySetState?: {
    readonly exists: boolean;
    readonly isApproved: boolean;
    readonly isStale: boolean;
    readonly staleReasons?: readonly string[];
    readonly isPartialOrInvalid?: boolean;
    readonly uncoveredCount?: number;
    readonly hasOverlapOrOversized?: boolean;
    readonly readinessBlockerMessages?: readonly string[];
  };
  readonly independentReviewState?: {
    readonly exists: boolean;
    readonly isPassed: boolean;
    readonly isStale: boolean;
    readonly staleReasons?: readonly string[];
    readonly openBlockingFindingsCount?: number;
    readonly openEscalationsCount?: number;
    readonly awaitingRerunEscalationsCount?: number;
    readonly isRemediationExhausted?: boolean;
    readonly readinessBlockerMessages?: readonly string[];
  };
  readonly requireWholeEpicArtifacts?: boolean;
  readonly storyReadinessGraphState?: {
    readonly isGraphValid: boolean;
    readonly graphErrors?: readonly string[];
    readonly nonReadyStoryIds?: readonly string[];
    readonly uncoveredRequirementIds?: readonly string[];
  };
  readonly acceptanceContractState?: {
    readonly exists: boolean;
    readonly isValid: boolean;
    readonly isStale: boolean;
    readonly staleReasons?: readonly string[];
    readonly validationErrors?: readonly string[];
    readonly missingTerminalDeps?: boolean;
    readonly finalIntegrationStoryInvalid?: boolean;
    readonly uncoveredVisualRequirementsCount?: number;
  };
  readonly candidateDigestMismatch?: {
    readonly expectedDigest: string;
    readonly actualDigest: string;
  };
  readonly evaluatedAt: Instant;
}

export function evaluateEpicCompilationReadiness(
  input: EvaluateEpicCompilationReadinessInput
): EpicCompilationReadinessReport {
  const blockers: EpicCompilationReadinessBlocker[] = [];
  const { inputManifest, stages } = input;

  // 1. Scope approval & baseline freshness
  if (!inputManifest.approvedBaselineId || !inputManifest.approvedBaselineDigest) {
    blockers.push(
      Object.freeze({
        code: 'MISSING_SCOPE_APPROVAL',
        message: 'Approved scope baseline is required before epic compilation is execution-ready'
      })
    );
  } else if (input.liveBaselineState) {
    if (
      !input.liveBaselineState.isApprovedBaselineActive ||
      input.liveBaselineState.hasNewerBaseline ||
      (input.liveBaselineState.openBlockingFindingsCount ?? 0) > 0
    ) {
      blockers.push(
        Object.freeze({
          code: 'STALE_SCOPE_BASELINE',
          message:
            (input.liveBaselineState.openBlockingFindingsCount ?? 0) > 0
              ? `Approved baseline '${inputManifest.approvedBaselineId}' has ${input.liveBaselineState.openBlockingFindingsCount} open blocking finding(s)`
              : `Pinned baseline '${inputManifest.approvedBaselineId}' is stale or superseded`,
          refId: inputManifest.approvedBaselineId
        })
      );
    }
  }

  // 2. Source evidence freshness
  if (input.staleSourceRevisionIds && input.staleSourceRevisionIds.length > 0) {
    for (const revId of input.staleSourceRevisionIds) {
      blockers.push(
        Object.freeze({
          code: 'STALE_SOURCE_EVIDENCE',
          message: `Pinned source revision '${revId}' is superseded or archived`,
          refId: revId
        })
      );
    }
  }

  // 3. Target repository / greenfield evaluation
  const target = inputManifest.target;
  let isGreenfieldPlanningOnly = false;
  if (target.mode === 'greenfield-planning-only') {
    isGreenfieldPlanningOnly = true;
    blockers.push(
      Object.freeze({
        code: 'UNSEEDED_GREENFIELD_TARGET',
        message:
          target.targetStatus === 'seeded-pending-revalidation'
            ? `Greenfield target '${target.prospectiveRepositorySlug}' has seed evidence pending full revalidation as a registered execution target`
            : `Greenfield planning-only target '${target.prospectiveRepositorySlug}' (${target.targetStatus}) lacks verified repository seed evidence`
      })
    );
  } else {
    if (target.targetStatus === 'blocked-unknown') {
      blockers.push(
        Object.freeze({
          code: 'INACCESSIBLE_OR_UNKNOWN_REPOSITORY',
          message:
            target.blockingReason ??
            `Registered repository '${target.repositorySlug}' is inaccessible or unverified`,
          refId: target.repositoryId
        })
      );
    } else if (target.targetStatus === 'blocked-stale') {
      blockers.push(
        Object.freeze({
          code: 'STALE_REPOSITORY_SNAPSHOT',
          message:
            target.blockingReason ??
            `Registered repository '${target.repositorySlug}' snapshot is stale`,
          refId: target.repositoryId
        })
      );
    } else if (input.liveRepositoryState) {
      const live = input.liveRepositoryState;
      if (
        !live.exists ||
        live.status !== 'ACTIVE' ||
        (live.refreshStatus !== 'VERIFIED' && live.refreshStatus !== 'STALE') ||
        !live.latestSnapshotId
      ) {
        blockers.push(
          Object.freeze({
            code: 'INACCESSIBLE_OR_UNKNOWN_REPOSITORY',
            message: `Registered repository '${target.repositorySlug}' is currently unavailable or unverified`,
            refId: target.repositoryId
          })
        );
      } else if (
        live.refreshStatus === 'STALE' ||
        live.latestSnapshotId !== target.repositorySnapshotId ||
        (live.latestCommitSha && live.latestCommitSha !== target.commitSha) ||
        (live.lastObservedCommitSha && live.lastObservedCommitSha !== target.commitSha)
      ) {
        blockers.push(
          Object.freeze({
            code: 'STALE_REPOSITORY_SNAPSHOT',
            message: `Pinned snapshot '${target.repositorySnapshotId}' for repository '${target.repositorySlug}' is stale`,
            refId: target.repositoryId
          })
        );
      }
    }
  }

  // 4. Design branch checks
  const designBranch = inputManifest.designBranch;
  if (
    designBranch.mode === 'design-brief-return' &&
    !designBranch.initiativeDesignPackageRevisionId
  ) {
    blockers.push(
      Object.freeze({
        code: 'WAITING_FOR_DESIGN',
        message: 'Waiting for external design package return before compilation can complete'
      })
    );
  } else if (
    designBranch.required &&
    !designBranch.productDesignSystemRevisionId &&
    !designBranch.initiativeDesignPackageRevisionId
  ) {
    blockers.push(
      Object.freeze({
        code: 'MISSING_REQUIRED_DESIGN',
        message: 'Required design artifact revision is missing'
      })
    );
  }

  if (input.staleDesignRevisionIds && input.staleDesignRevisionIds.length > 0) {
    for (const revId of input.staleDesignRevisionIds) {
      blockers.push(
        Object.freeze({
          code: 'STALE_DESIGN_ARTIFACT',
          message: `Pinned design artifact revision '${revId}' is stale, superseded, or archived`,
          refId: revId
        })
      );
    }
  }

  // 5. Stage status checks
  let hasNonGreenfieldHardBlocker = false;
  if (stages && stages.length > 0) {
    const waitingDecision = stages.find((s) => s.status === 'waiting-for-decision');
    if (waitingDecision) {
      blockers.push(
        Object.freeze({
          code: 'WAITING_FOR_DECISION',
          message: `Stage '${waitingDecision.stageKey}' is waiting for founder decision`,
          refId: waitingDecision.stageKey
        })
      );
    }

    const waitingBootstrap = stages.find((s) => s.status === 'waiting-for-bootstrap-evidence');
    if (waitingBootstrap) {
      blockers.push(
        Object.freeze({
          code: 'WAITING_FOR_BOOTSTRAP_EVIDENCE',
          message: `Stage '${waitingBootstrap.stageKey}' is waiting for repository seed/bootstrap evidence`,
          refId: waitingBootstrap.stageKey
        })
      );
    }

    const incomplete = stages.filter((s) => s.status !== 'completed' && s.status !== 'skipped');
    if (incomplete.length > 0) {
      blockers.push(
        Object.freeze({
          code: 'INCOMPLETE_STAGES',
          message: `Pending/incomplete stages: ${incomplete.map((s) => s.stageKey).join(', ')}`
        })
      );
    }
  }

  // 6. Handoff bundle completeness
  if (input.handoffBundleCheck && !input.handoffBundleCheck.isHandoffReady) {
    blockers.push(
      Object.freeze({
        code: 'HANDOFF_BUNDLE_NOT_READY',
        message:
          input.handoffBundleCheck.reason ??
          'Engineering handoff bundle deterministic readiness checks failed'
      })
    );
  }

  // 7. Behavioral specification readiness & staleness
  if (input.behavioralSpecState) {
    const specState = input.behavioralSpecState;
    if (specState.isStale) {
      blockers.push(
        Object.freeze({
          code: 'BEHAVIORAL_SPEC_STALE',
          message:
            specState.staleReasons && specState.staleReasons.length > 0
              ? `Epic behavioral specification is stale: ${specState.staleReasons.join('; ')}`
              : 'Epic behavioral specification is stale and requires recompilation'
        })
      );
    }
    if ((specState.openFindingsCount ?? 0) > 0) {
      blockers.push(
        Object.freeze({
          code: 'BEHAVIORAL_SPEC_UNRESOLVED_FINDINGS',
          message: `Epic behavioral specification has ${specState.openFindingsCount} unresolved material finding(s)`
        })
      );
    }
    if ((specState.unacceptedAssumptionsCount ?? 0) > 0) {
      blockers.push(
        Object.freeze({
          code: 'BEHAVIORAL_SPEC_UNACCEPTED_ASSUMPTIONS',
          message: `Epic behavioral specification has ${specState.unacceptedAssumptionsCount} unaccepted assumption(s)`
        })
      );
    }
    if (!specState.exists || !specState.isApproved) {
      const detail =
        specState.readinessBlockerMessages && specState.readinessBlockerMessages.length > 0
          ? `: ${specState.readinessBlockerMessages.join('; ')}`
          : '';
      blockers.push(
        Object.freeze({
          code: 'BEHAVIORAL_SPEC_NOT_APPROVED',
          message: !specState.exists
            ? 'Epic behavioral specification has not been compiled'
            : `Epic behavioral specification is not approved${detail}`
        })
      );
    }
  }

  // 8. Architecture policy readiness, applicability, staleness, and conflicts
  if (input.architecturePolicyState) {
    const policyState = input.architecturePolicyState;
    if (!policyState.hasApprovedPolicy) {
      blockers.push(
        Object.freeze({
          code: 'MISSING_APPROVED_ARCHITECTURE_POLICY',
          message:
            'An approved product architecture policy is required before epic compilation is execution-ready'
        })
      );
    }
    if (policyState.isApplicable === false) {
      blockers.push(
        Object.freeze({
          code: 'INAPPLICABLE_ARCHITECTURE_POLICY',
          message:
            policyState.inapplicableMessages && policyState.inapplicableMessages.length > 0
              ? policyState.inapplicableMessages.join('; ')
              : 'Active product architecture policy is not applicable to this compilation target'
        })
      );
    }
    if (policyState.isStale) {
      blockers.push(
        Object.freeze({
          code: 'STALE_ARCHITECTURE_POLICY',
          message:
            policyState.staleReasons && policyState.staleReasons.length > 0
              ? `Pinned architecture policy is stale: ${policyState.staleReasons.join('; ')}`
              : 'Pinned architecture policy is stale and requires recompilation'
        })
      );
    }
    if (policyState.hasInvalidOrStaleException) {
      blockers.push(
        Object.freeze({
          code: 'INVALID_OR_STALE_POLICY_EXCEPTION',
          message:
            policyState.exceptionMessages && policyState.exceptionMessages.length > 0
              ? policyState.exceptionMessages.join('; ')
              : 'One or more scoped architecture policy exceptions are stale, expired, or invalid'
        })
      );
    }
    if (policyState.hasConflict) {
      blockers.push(
        Object.freeze({
          code: 'ARCHITECTURE_POLICY_CONFLICT',
          message:
            policyState.conflictMessages && policyState.conflictMessages.length > 0
              ? policyState.conflictMessages.join('; ')
              : 'Conflicting architecture policy exceptions block compilation'
        })
      );
    }
  }

  // 9. Architecture foundation specification readiness & staleness
  if (input.architectureFoundationState) {
    const foundationState = input.architectureFoundationState;
    if (!foundationState.exists) {
      blockers.push(
        Object.freeze({
          code: 'ARCHITECTURE_FOUNDATION_MISSING',
          message: 'Architecture foundation specification has not been compiled'
        })
      );
    } else {
      if (foundationState.isStale) {
        blockers.push(
          Object.freeze({
            code: 'ARCHITECTURE_FOUNDATION_STALE',
            message:
              foundationState.staleReasons && foundationState.staleReasons.length > 0
                ? `Architecture foundation is stale: ${foundationState.staleReasons.join('; ')}`
                : 'Architecture foundation is stale and requires recompilation'
          })
        );
      }
      if ((foundationState.openConflictsCount ?? 0) > 0) {
        blockers.push(
          Object.freeze({
            code: 'ARCHITECTURE_FOUNDATION_UNRESOLVED_CONFLICTS',
            message: `Architecture foundation has ${foundationState.openConflictsCount} unresolved material conflict(s)`
          })
        );
      }
      if (!foundationState.isApproved) {
        const detail =
          foundationState.readinessBlockerMessages &&
          foundationState.readinessBlockerMessages.length > 0
            ? `: ${foundationState.readinessBlockerMessages.join('; ')}`
            : '';
        blockers.push(
          Object.freeze({
            code: 'ARCHITECTURE_FOUNDATION_NOT_APPROVED',
            message: `Architecture foundation specification is not approved${detail}`
          })
        );
      }
    }
  }

  // 10. Greenfield seed evidence verification for seeded targets
  if (input.greenfieldSeedState?.required && !input.greenfieldSeedState.isVerified) {
    blockers.push(
      Object.freeze({
        code: 'GREENFIELD_SEED_EVIDENCE_UNVERIFIED',
        message:
          input.greenfieldSeedState.reason ??
          'Greenfield repository seed evidence is missing, stale, or unverified'
      })
    );
  }

  // 11. Shared solution design readiness & staleness
  if (input.sharedSolutionDesignState) {
    const designState = input.sharedSolutionDesignState;
    if (!designState.exists) {
      blockers.push(
        Object.freeze({
          code: 'SHARED_SOLUTION_DESIGN_MISSING',
          message: 'Shared solution design has not been compiled'
        })
      );
    } else {
      if (designState.isStale) {
        blockers.push(
          Object.freeze({
            code: 'SHARED_SOLUTION_DESIGN_STALE',
            message:
              designState.staleReasons && designState.staleReasons.length > 0
                ? `Shared solution design is stale: ${designState.staleReasons.join('; ')}`
                : 'Shared solution design is stale and requires recompilation'
          })
        );
      }
      if ((designState.openConflictsCount ?? 0) > 0) {
        blockers.push(
          Object.freeze({
            code: 'SHARED_SOLUTION_DESIGN_UNRESOLVED_CONFLICTS',
            message: `Shared solution design has ${designState.openConflictsCount} unresolved material conflict(s)`
          })
        );
      }
      if ((designState.unacceptedAssumptionsCount ?? 0) > 0) {
        blockers.push(
          Object.freeze({
            code: 'SHARED_SOLUTION_DESIGN_UNACCEPTED_ASSUMPTIONS',
            message: `Shared solution design has ${designState.unacceptedAssumptionsCount} unverified material assumption(s)`
          })
        );
      }
      if ((designState.incompatibleContractsCount ?? 0) > 0) {
        blockers.push(
          Object.freeze({
            code: 'SHARED_SOLUTION_DESIGN_INCOMPATIBLE_CONTRACTS',
            message: `Shared solution design has ${designState.incompatibleContractsCount} incompatible or unauthorized breaking-change contract(s)`
          })
        );
      }
      if (!designState.isApproved) {
        const detail =
          designState.readinessBlockerMessages && designState.readinessBlockerMessages.length > 0
            ? `: ${designState.readinessBlockerMessages.join('; ')}`
            : '';
        blockers.push(
          Object.freeze({
            code: 'SHARED_SOLUTION_DESIGN_NOT_APPROVED',
            message: `Shared solution design is not approved${detail}`
          })
        );
      }
    }
  }

  // 12. Visual intent contract readiness & staleness (only when design branch is active with a package or design-first)
  if (
    input.visualIntentContractState &&
    designBranch.mode !== 'no-design' &&
    (designBranch.mode !== 'design-brief-return' ||
      Boolean(designBranch.initiativeDesignPackageRevisionId))
  ) {
    const visualState = input.visualIntentContractState;
    if (!visualState.exists) {
      blockers.push(
        Object.freeze({
          code: 'VISUAL_INTENT_CONTRACT_MISSING',
          message: 'Visual intent contract has not been compiled for this design branch'
        })
      );
    } else {
      if (visualState.isStale) {
        blockers.push(
          Object.freeze({
            code: 'VISUAL_INTENT_CONTRACT_STALE',
            message:
              visualState.staleReasons && visualState.staleReasons.length > 0
                ? `Visual intent contract is stale: ${visualState.staleReasons.join('; ')}`
                : 'Visual intent contract is stale and requires reconciliation'
          })
        );
      }
      if ((visualState.openFindingsCount ?? 0) > 0) {
        blockers.push(
          Object.freeze({
            code: 'VISUAL_INTENT_CONTRACT_UNRESOLVED_FINDINGS',
            message: `Visual intent contract has ${visualState.openFindingsCount} unresolved blocking design finding(s)`
          })
        );
      }
      if ((visualState.unverifiedVisualClaimsCount ?? 0) > 0) {
        blockers.push(
          Object.freeze({
            code: 'VISUAL_INTENT_UNVERIFIED_VISUAL_CLAIMS',
            message: `Visual intent contract has ${visualState.unverifiedVisualClaimsCount} unverified material visual claim(s)`
          })
        );
      }
      if (!visualState.isApproved) {
        const detail =
          visualState.readinessBlockerMessages && visualState.readinessBlockerMessages.length > 0
            ? `: ${visualState.readinessBlockerMessages.join('; ')}`
            : '';
        blockers.push(
          Object.freeze({
            code: 'VISUAL_INTENT_CONTRACT_NOT_APPROVED',
            message: `Visual intent contract is not approved${detail}`
          })
        );
      }
    }
  }

  // 13. Conditional validated artifacts plan readiness & staleness
  if (input.conditionalArtifactPlanState) {
    const planState = input.conditionalArtifactPlanState;
    if (!planState.exists) {
      blockers.push(
        Object.freeze({
          code: 'CONDITIONAL_ARTIFACTS_MISSING',
          message: 'Conditional artifact plan has not been compiled'
        })
      );
    } else {
      if (planState.isStale) {
        blockers.push(
          Object.freeze({
            code: 'CONDITIONAL_ARTIFACTS_STALE',
            message:
              planState.staleReasons && planState.staleReasons.length > 0
                ? `Conditional artifact plan is stale: ${planState.staleReasons.join('; ')}`
                : 'Conditional artifact plan is stale and requires recompilation'
          })
        );
      }
      if ((planState.validationFailureCount ?? 0) > 0) {
        blockers.push(
          Object.freeze({
            code: 'CONDITIONAL_ARTIFACTS_VALIDATION_FAILED',
            message: `Conditional artifact plan has ${planState.validationFailureCount} artifact validation failure(s)`
          })
        );
      }
      if ((planState.conflictCount ?? 0) > 0) {
        blockers.push(
          Object.freeze({
            code: 'CONDITIONAL_ARTIFACTS_CONFLICT',
            message: `Conditional artifact plan has ${planState.conflictCount} cross-artifact or contract conflict(s)`
          })
        );
      }
      if ((planState.unresolvedDiscoveryCount ?? 0) > 0) {
        blockers.push(
          Object.freeze({
            code: 'CONDITIONAL_ARTIFACTS_UNRESOLVED_DISCOVERIES',
            message: `Conditional artifact plan has ${planState.unresolvedDiscoveryCount} unresolved discovery/discoveries in the decision queue`
          })
        );
      }
      if ((planState.externalDesignInvalidCount ?? 0) > 0) {
        blockers.push(
          Object.freeze({
            code: 'CONDITIONAL_ARTIFACTS_EXTERNAL_DESIGN_INVALID',
            message: `Conditional artifact plan has ${planState.externalDesignInvalidCount} invalid or unapproved external design reference(s)`
          })
        );
      }
      if (!planState.isApproved) {
        const detail =
          planState.readinessBlockerMessages && planState.readinessBlockerMessages.length > 0
            ? `: ${planState.readinessBlockerMessages.join('; ')}`
            : '';
        blockers.push(
          Object.freeze({
            code: 'CONDITIONAL_ARTIFACTS_NOT_APPROVED',
            message: `Conditional artifact plan is not approved${detail}`
          })
        );
      }
    }
  }

  // 14. Whole-epic story set readiness & staleness
  if (input.storySetState) {
    const storySet = input.storySetState;
    if (!storySet.exists) {
      blockers.push(
        Object.freeze({
          code: 'STORY_SET_MISSING',
          message: 'Epic story set has not been compiled'
        })
      );
    } else {
      if (storySet.isStale) {
        blockers.push(
          Object.freeze({
            code: 'STORY_SET_STALE',
            message:
              storySet.staleReasons && storySet.staleReasons.length > 0
                ? `Epic story set is stale: ${storySet.staleReasons.join('; ')}`
                : 'Epic story set is stale and requires recompilation'
          })
        );
      }
      if ((storySet.uncoveredCount ?? 0) > 0) {
        blockers.push(
          Object.freeze({
            code: 'STORY_SET_UNCOVERED_REQUIREMENTS',
            message: `Epic story set has ${storySet.uncoveredCount} uncovered in-scope requirement(s)`
          })
        );
      }
      if (storySet.hasOverlapOrOversized) {
        blockers.push(
          Object.freeze({
            code: 'STORY_SET_OVERLAP_OR_OVERSIZED',
            message: 'Epic story set has overlapping or oversized slices'
          })
        );
      }
      if (storySet.isPartialOrInvalid) {
        const detail =
          storySet.readinessBlockerMessages && storySet.readinessBlockerMessages.length > 0
            ? `: ${storySet.readinessBlockerMessages.join('; ')}`
            : '';
        blockers.push(
          Object.freeze({
            code: 'STORY_SET_PARTIAL_OR_INVALID',
            message: `Epic story set is partial or invalid${detail}`
          })
        );
      }
      if (!storySet.isApproved) {
        blockers.push(
          Object.freeze({
            code: 'STORY_SET_NOT_APPROVED',
            message: 'Epic story set has not been approved and promoted'
          })
        );
      }
    }
  }

  // 15. Independent epic review & bounded remediation readiness
  if (input.independentReviewState) {
    const rev = input.independentReviewState;
    if (!rev.exists) {
      blockers.push(
        Object.freeze({
          code: 'INDEPENDENT_REVIEW_MISSING',
          message: 'Independent whole-epic review has not been executed'
        })
      );
    } else {
      if (rev.isStale) {
        blockers.push(
          Object.freeze({
            code: 'INDEPENDENT_REVIEW_STALE',
            message:
              rev.staleReasons && rev.staleReasons.length > 0
                ? `Independent epic review is stale: ${rev.staleReasons.join('; ')}`
                : 'Independent epic review is stale and requires a fresh review run'
          })
        );
      }
      if (rev.isRemediationExhausted) {
        blockers.push(
          Object.freeze({
            code: 'INDEPENDENT_REVIEW_REMEDIATION_EXHAUSTED',
            message:
              'Bounded remediation attempts were exhausted without resolving all blocking findings'
          })
        );
      }
      if ((rev.openEscalationsCount ?? 0) > 0 || (rev.awaitingRerunEscalationsCount ?? 0) > 0) {
        blockers.push(
          Object.freeze({
            code: 'INDEPENDENT_REVIEW_ESCALATED_DECISIONS',
            message:
              (rev.openEscalationsCount ?? 0) > 0
                ? `Independent epic review has ${rev.openEscalationsCount} open founder escalation(s)`
                : `Independent epic review has ${rev.awaitingRerunEscalationsCount} escalation(s) awaiting upstream fix and fresh rerun`
          })
        );
      }
      if (
        (rev.openBlockingFindingsCount ?? 0) > 0 ||
        (!rev.isPassed &&
          !rev.isStale &&
          !rev.isRemediationExhausted &&
          (rev.openEscalationsCount ?? 0) === 0 &&
          (rev.awaitingRerunEscalationsCount ?? 0) === 0)
      ) {
        const detail =
          rev.readinessBlockerMessages && rev.readinessBlockerMessages.length > 0
            ? `: ${rev.readinessBlockerMessages.join('; ')}`
            : '';
        blockers.push(
          Object.freeze({
            code: 'INDEPENDENT_REVIEW_BLOCKERS_UNRESOLVED',
            message: `Independent epic review has unresolved blocking finding(s)${detail}`
          })
        );
      }
    }
  }

  // 16. Whole-epic story readiness & dependency graph validation
  if (input.storyReadinessGraphState) {
    const graphState = input.storyReadinessGraphState;
    if (!graphState.isGraphValid) {
      blockers.push(
        Object.freeze({
          code: 'STORY_SET_GRAPH_INVALID',
          message:
            graphState.graphErrors && graphState.graphErrors.length > 0
              ? `Story dependency graph is invalid: ${graphState.graphErrors.join('; ')}`
              : 'Story dependency graph is invalid or cyclic'
        })
      );
    }
    if (graphState.nonReadyStoryIds && graphState.nonReadyStoryIds.length > 0) {
      blockers.push(
        Object.freeze({
          code: 'NON_READY_STORIES_PRESENT',
          message: `Non-ready stories present in epic: ${graphState.nonReadyStoryIds.join(', ')}`
        })
      );
    }
    if (graphState.uncoveredRequirementIds && graphState.uncoveredRequirementIds.length > 0) {
      blockers.push(
        Object.freeze({
          code: 'STORY_SET_UNCOVERED_REQUIREMENTS',
          message: `Uncovered in-scope requirements: ${graphState.uncoveredRequirementIds.join(', ')}`
        })
      );
    }
  }

  // 17. Epic acceptance contract & final integration story readiness
  const acceptanceContractState =
    input.acceptanceContractState ??
    (input.requireWholeEpicArtifacts
      ? { exists: false, isValid: false, isStale: false }
      : undefined);

  if (acceptanceContractState) {
    if (!acceptanceContractState.exists) {
      blockers.push(
        Object.freeze({
          code: 'ACCEPTANCE_CONTRACT_MISSING',
          message: 'Epic acceptance contract and final integration story have not been compiled'
        })
      );
    } else {
      if (acceptanceContractState.isStale) {
        blockers.push(
          Object.freeze({
            code: 'ACCEPTANCE_CONTRACT_STALE',
            message:
              acceptanceContractState.staleReasons &&
              acceptanceContractState.staleReasons.length > 0
                ? `Epic acceptance contract is stale: ${acceptanceContractState.staleReasons.join('; ')}`
                : 'Epic acceptance contract is stale and requires recompilation'
          })
        );
      }
      if (acceptanceContractState.missingTerminalDeps) {
        blockers.push(
          Object.freeze({
            code: 'FINAL_INTEGRATION_STORY_MISSING_TERMINAL_DEPS',
            message:
              'Final integration story is missing prerequisite dependencies on one or more terminal implementation stories'
          })
        );
      }
      if (acceptanceContractState.finalIntegrationStoryInvalid) {
        blockers.push(
          Object.freeze({
            code: 'FINAL_INTEGRATION_STORY_INVALID',
            message:
              acceptanceContractState.validationErrors &&
              acceptanceContractState.validationErrors.length > 0
                ? `Final integration story is invalid: ${acceptanceContractState.validationErrors.join('; ')}`
                : 'Final integration story failed deterministic validation'
          })
        );
      }
      if ((acceptanceContractState.uncoveredVisualRequirementsCount ?? 0) > 0) {
        blockers.push(
          Object.freeze({
            code: 'UNCOVERED_VISUAL_REQUIREMENTS',
            message: `${acceptanceContractState.uncoveredVisualRequirementsCount} approved visual requirement(s) are uncovered`
          })
        );
      }
      if (
        !acceptanceContractState.isValid &&
        !acceptanceContractState.missingTerminalDeps &&
        !acceptanceContractState.finalIntegrationStoryInvalid &&
        (acceptanceContractState.uncoveredVisualRequirementsCount ?? 0) === 0
      ) {
        blockers.push(
          Object.freeze({
            code: 'ACCEPTANCE_CONTRACT_INVALID',
            message:
              acceptanceContractState.validationErrors &&
              acceptanceContractState.validationErrors.length > 0
                ? `Epic acceptance contract is invalid: ${acceptanceContractState.validationErrors.join('; ')}`
                : 'Epic acceptance contract failed deterministic validation'
          })
        );
      }
    }
  }

  // 18. Exact candidate digest verification
  if (input.candidateDigestMismatch) {
    blockers.push(
      Object.freeze({
        code: 'CANDIDATE_DIGEST_MISMATCH',
        message: `Candidate digest mismatch: expected '${input.candidateDigestMismatch.expectedDigest}', computed '${input.candidateDigestMismatch.actualDigest}'`
      })
    );
  }

  for (const b of blockers) {
    const isGreenfieldOnlyBlocker =
      b.code === 'UNSEEDED_GREENFIELD_TARGET' ||
      b.code === 'GREENFIELD_SEED_EVIDENCE_UNVERIFIED' ||
      (isGreenfieldPlanningOnly && b.code === 'WAITING_FOR_BOOTSTRAP_EVIDENCE');
    if (!isGreenfieldOnlyBlocker) {
      hasNonGreenfieldHardBlocker = true;
      break;
    }
  }

  const status: EpicCompilationReadinessStatus =
    blockers.length === 0
      ? 'execution-ready'
      : isGreenfieldPlanningOnly && !hasNonGreenfieldHardBlocker
        ? 'planning-only'
        : 'blocked';

  return Object.freeze({
    status,
    isExecutionReady: status === 'execution-ready',
    isPlanningOnly: status === 'planning-only',
    isPlanningDownloadable: status === 'planning-only' || status === 'execution-ready',
    canApproveForExecution: status === 'execution-ready',
    blockers: Object.freeze(blockers),
    evaluatedAt: input.evaluatedAt
  });
}
