import {
  resolveLayerScopedStackConstraints,
  type ArchitecturePolicyException,
  type ArchitecturePolicyRevision,
  type EpicArchitectureFoundationRevision,
  type SdlcArchitectureContextInput
} from '@solutions-studio/domain';

export function buildSdlcArchitectureContext(params: {
  readonly policy?: ArchitecturePolicyRevision;
  readonly foundation?: EpicArchitectureFoundationRevision;
  readonly effectivePolicyDigest?: string;
  readonly activePolicyExceptions: readonly ArchitecturePolicyException[];
}): SdlcArchitectureContextInput | undefined {
  const { policy, foundation, effectivePolicyDigest, activePolicyExceptions } = params;
  if (!policy && !foundation) {
    return undefined;
  }

  const stackConstraints = resolveLayerScopedStackConstraints({
    ...(foundation ? { architectureFoundation: foundation } : {}),
    ...(policy?.specification?.decisions?.stackConstraints
      ? { stackConstraints: policy.specification.decisions.stackConstraints }
      : {})
  });

  return {
    policyId: policy?.policyId,
    policyRevisionId: policy?.id,
    policyRevisionNumber: policy?.revisionNumber,
    policyProfileKind: policy?.profileKind,
    policyDigest: policy?.policyDigest,
    effectivePolicyDigest,
    architectureFoundationRevisionId: foundation?.id,
    architectureFoundationContentDigest: foundation?.foundationContentDigest,
    modelingProfile: foundation?.modelingProfile,
    dependencyDirectionSummary: policy?.specification.dependencyDirection.summary,
    allowedDirections: policy?.specification.dependencyDirection.allowedDirections,
    forbiddenDirections: policy?.specification.dependencyDirection.forbiddenDirections,
    domainPuritySummary: policy?.specification.domainPurity.summary,
    testObligationsSummary: policy?.specification.testAndValidationObligations.summary,
    boundaryVerificationRequired:
      policy?.specification.testAndValidationObligations.boundaryVerificationRequired,
    requiredChecks: policy?.specification.testAndValidationObligations.requiredChecks,
    appliedExceptions: activePolicyExceptions.map((ex) => ({
      exceptionId: ex.id,
      exceptionDigest: ex.exceptionDigest,
      status: ex.status,
      ruleKeys: ex.overrides.map((o) => o.ruleKey),
      rationale: ex.rationale,
      expiresAt: ex.expiresAt
    })),
    relevantAdrs: foundation?.adrDrafts.map((adr) => ({
      adrKey: adr.adrKey,
      title: adr.title,
      decision: adr.decision,
      consequences: adr.consequences.join('; ')
    })),
    brownfieldPreservationRules: foundation?.brownfieldDelta?.observedConventions.map(
      (c) => `${c.conventionKey}: ${c.summary}`
    ),
    ...(stackConstraints.length > 0 ? { stackConstraints } : {})
  };
}
