import type {
  CandidateDigestManifest,
  EpicAcceptanceContractRevision
} from './EpicAcceptanceContract.js';
import type { EpicCompilationCandidate } from './EpicCompilationCandidate.js';
import type { EpicCompilationReadinessReport } from './EpicCompilationReadiness.js';

export function renderPlanningOnlyEpicSpecMarkdown(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly readiness: EpicCompilationReadinessReport;
  readonly contract: EpicAcceptanceContractRevision;
  readonly candidateDigest: string;
  readonly digestManifest: CandidateDigestManifest;
}): string {
  const { candidate, readiness, contract, candidateDigest, digestManifest } = input;
  const lines: string[] = [];

  if (readiness.isPlanningOnly) {
    lines.push('> **WATERMARK: PLANNING-ONLY — NOT EXECUTION-READY**');
    lines.push(
      '> This specification is inspectable and downloadable for planning review, but cannot be approved for execution or exported until a registered repository target, real pinned commit SHA, and verified non-vacuous seed evidence are recorded.'
    );
    lines.push('');
  } else if (readiness.isExecutionReady) {
    lines.push('> **STATUS: EXECUTION-READY PLANNING SPECIFICATION**');
    lines.push('');
  }

  lines.push(`# Epic Planning & Acceptance Specification — ${candidate.initiativeId}`);
  lines.push('');
  lines.push(`- **Product ID**: \`${candidate.productId}\``);
  lines.push(`- **Initiative ID**: \`${candidate.initiativeId}\``);
  lines.push(`- **Candidate ID**: \`${candidate.id}\` (v${candidate.candidateVersion})`);
  lines.push(`- **Readiness Status**: \`${readiness.status}\``);
  lines.push(`- **Can Approve For Execution**: \`${readiness.canApproveForExecution}\``);
  lines.push(`- **Exact Candidate Digest**: \`${candidateDigest}\``);
  lines.push(
    `- **Acceptance Contract**: \`${contract.id}\` (rev ${contract.revisionNumber}, digest \`${contract.acceptanceContractDigest}\`)`
  );
  lines.push(
    `- **Approved Baseline**: \`${digestManifest.baseline.approvedBaselineId}\` (\`${digestManifest.baseline.approvedBaselineDigest}\`)`
  );
  lines.push('');

  if (readiness.blockers.length > 0) {
    lines.push('## Readiness Blockers');
    lines.push('');
    for (const b of readiness.blockers) {
      lines.push(`- **${b.code}**: ${b.message}`);
    }
    lines.push('');
  }

  lines.push('## Measurable Epic-Level Outcomes');
  lines.push('');
  for (const outcome of contract.measurableOutcomes) {
    lines.push(`### ${outcome.outcomeId}: ${outcome.title} (\`${outcome.category}\`)`);
    lines.push(`- **Statement**: ${outcome.statement}`);
    lines.push(`- **Measurable Target**: ${outcome.measurableTarget}`);
    lines.push(`- **Verification Method**: ${outcome.verificationMethod}`);
    lines.push(`- **Requirements**: ${outcome.requirementRevisionIds.join(', ') || 'None'}`);
    lines.push(`- **Covering Stories**: ${outcome.coveringStoryIds.join(', ') || 'None'}`);
    lines.push('');
  }

  lines.push('## End-to-End Journeys');
  lines.push('');
  for (const journey of contract.endToEndJourneys) {
    lines.push(`### ${journey.journeyId}: ${journey.title}`);
    lines.push(`- **Description**: ${journey.description}`);
    lines.push(`- **Expected Outcome**: ${journey.expectedEndToEndOutcome}`);
    lines.push(`- **Verification Method**: ${journey.verificationMethod}`);
    lines.push(`- **Terminal Stories**: ${journey.terminalStoryIds.join(', ') || 'None'}`);
    lines.push('');
  }

  if (contract.sharedContractVerifications.length > 0) {
    lines.push('## Shared Contract Verifications');
    lines.push('');
    for (const sc of contract.sharedContractVerifications) {
      lines.push(
        `- **${sc.contractKey}**: ${sc.verificationStatement} (Producers: ${sc.producerStoryIds.join(', ') || 'none'}; Consumers: ${sc.consumerStoryIds.join(', ') || 'none'})`
      );
    }
    lines.push('');
  }

  lines.push('## Failure & Regression Checks');
  lines.push('');
  for (const chk of contract.failureAndRegressionChecks) {
    lines.push(
      `- **${chk.checkId}** (\`${chk.category}\`): Trigger: ${chk.trigger} | Expected: ${chk.expectedBehavior} | Verification: ${chk.verificationMethod}`
    );
  }
  lines.push('');

  lines.push('## Architecture & Seed Evidence Verification');
  lines.push('');
  lines.push(`- **Applicable**: \`${contract.architectureVerification.applicable}\``);
  if (contract.architectureVerification.policyRevisionId) {
    lines.push(
      `- **Policy Revision**: \`${contract.architectureVerification.policyRevisionId}\` (digest \`${contract.architectureVerification.policyDigest ?? 'n/a'}\`)`
    );
  }
  lines.push(`- **Protocol**: ${contract.architectureVerification.verificationProtocol}`);
  if (contract.architectureVerification.seedEvidenceBinding) {
    const seed = contract.architectureVerification.seedEvidenceBinding;
    lines.push(`- **Seed Evidence ID**: \`${seed.seedEvidenceId}\` (commit \`${seed.commitSha}\`)`);
    lines.push(
      `- **Observed Repository Facts**: ${seed.observedRepositoryFacts.join('; ') || 'None'}`
    );
    lines.push(`- **Operator Attestations**: ${seed.operatorAttestations.join('; ') || 'None'}`);
    lines.push(`- **Claims Actual Gate Execution**: \`${seed.claimsActualGateExecution}\``);
  }
  lines.push('');

  lines.push('## Visual Fidelity Verification');
  lines.push('');
  if (contract.visualVerification.applicable) {
    lines.push(
      `- **Visual Intent Contract**: \`${contract.visualVerification.visualIntentContractRevisionId}\` (\`${contract.visualVerification.visualIntentContractDigest}\`)`
    );
    lines.push(
      `- **Comparison Protocol**: ${contract.visualVerification.screenshotComparisonProtocol}`
    );
    lines.push(
      `- **Claims Human Visual Sign-Off**: \`${contract.visualVerification.claimsHumanVisualSignOff}\``
    );
  } else {
    lines.push(`- **Applicable**: \`false\` (${contract.visualVerification.rationale})`);
  }
  lines.push('');

  lines.push('## Final Integration Story');
  lines.push('');
  const fs = contract.finalIntegrationStory;
  lines.push(`- **Story ID**: \`${fs.story.id}\``);
  lines.push(`- **Title**: ${fs.story.title}`);
  lines.push(
    `- **Terminal Prerequisite Stories**: ${fs.terminalPrerequisiteStoryIds.join(', ') || 'None'}`
  );
  lines.push(`- **Combined Execution Order**: ${fs.combinedExecutionOrder.join(' -> ')}`);
  lines.push(`- **Normative Content Hash**: \`${fs.normativeContentHash}\``);
  lines.push('');

  return lines.join('\n');
}
