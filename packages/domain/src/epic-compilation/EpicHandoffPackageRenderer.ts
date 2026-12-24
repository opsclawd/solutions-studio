import type { ArchitecturePolicyRevision } from '../architecture-policy/ArchitecturePolicy.js';
import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
import type { ArchitecturePolicyException } from '../architecture-policy/ArchitecturePolicyException.js';
import type { DesignArtifactRevision } from '../product/DesignArtifact.js';
import type { EngineeringDecision } from '../requirements/EngineeringDecision.js';
import type { PolicyConstraintRevision } from '../requirements/PolicyConstraintRevision.js';
import type { RequirementRevision } from '../requirements/RequirementRevision.js';
import type { Story } from '../requirements/Story.js';
import type { StoryDependencyGraph } from '../requirements/StoryDependencyGraph.js';
import type { EpicAcceptanceContractRevision } from './EpicAcceptanceContract.js';
import type { EpicArchitectureFoundationRevision } from './EpicArchitectureFoundation.js';
import {
  renderAdrMarkdown,
  renderArchitecturePolicyMarkdown,
  renderBootstrapChecklistMarkdown,
  renderDomainModelMarkdown
} from './EpicArchitectureFoundationMarkdown.js';
import type { EpicBehavioralSpecRevision } from './EpicBehavioralSpec.js';
import type { EpicCompilationCandidate } from './EpicCompilationCandidate.js';
import type { EpicSharedSolutionDesignRevision } from './EpicSharedSolutionDesign.js';
import type { EpicVisualIntentContractRevision } from './EpicVisualIntentContract.js';
import type { ApprovedSourceDisclosureExcerpt } from './EpicHandoffDisclosure.js';
import { formatExternalDesignLocatorRef } from './EpicHandoffDisclosure.js';
import type {
  ExternalDesignAssetVerificationOutcome,
  HandoffPackageKind,
  HandoffSourceProvenanceRef,
  HandoffStoryManifestEntry
} from './EpicHandoffPackage.js';
import { validateSafePackagePath } from './EpicHandoffPackageSecurity.js';

export const PLANNING_ONLY_WATERMARK =
  'PLANNING-ONLY — NOT EXECUTION-READY: Unseeded greenfield or incomplete target. Never use as an executable batch manifest.';

export function safeStoryPackagePath(order: number, storyId: string): string {
  const prefix = String(order).padStart(3, '0');
  const slug = storyId
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return validateSafePackagePath(`stories/${prefix}-${slug || 'story'}.md`);
}

export function safeAdrPackagePath(index: number, adrKey: string): string {
  const prefix = String(index + 1).padStart(3, '0');
  const slug = adrKey
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return validateSafePackagePath(`architecture/ADR-${prefix}-${slug || 'decision'}.md`);
}

export function renderHandoffReadmeMarkdown(input: {
  readonly packageKind: HandoffPackageKind;
  readonly candidate: EpicCompilationCandidate;
  readonly candidateDigest: string;
  readonly storyManifest: readonly HandoffStoryManifestEntry[];
  readonly hasDesignPackage: boolean;
  readonly hasApprovedExcerpts: boolean;
  readonly operatorSeedPrerequisites: readonly string[];
}): string {
  const target = input.candidate.inputManifest.target;
  const targetSlug =
    target.mode === 'registered-execution'
      ? target.repositorySlug
      : target.prospectiveRepositorySlug;

  const lines: string[] = [];
  if (input.packageKind === 'planning-only-specification') {
    lines.push(`> **${PLANNING_ONLY_WATERMARK}**`, '');
  }
  lines.push(`# Epic Handoff Package — ${input.candidate.initiativeId}`, '');
  lines.push(`- **Package Kind**: \`${input.packageKind}\``);
  lines.push(`- **Product ID**: \`${input.candidate.productId}\``);
  lines.push(`- **Initiative ID**: \`${input.candidate.initiativeId}\``);
  lines.push(`- **Candidate**: \`${input.candidate.id}\` (v${input.candidate.candidateVersion})`);
  lines.push(`- **Candidate Digest**: \`${input.candidateDigest}\``);
  lines.push(`- **Target Mode**: \`${target.mode}\` (${targetSlug})`);
  lines.push('');
  lines.push('## Self-Contained Reading & Execution Order', '');
  lines.push('1. `manifest.json` — Machine-readable manifest, digests, and SHA-256 entry index');
  lines.push(
    '2. `architecture/architecture-policy.md`, `architecture/domain-model.md`, `architecture/ADR-*.md`, `architecture/bootstrap-checklist.md`'
  );
  lines.push(
    '3. `specification/epic-specification.md` & `specification/epic-acceptance-contract.md`'
  );
  lines.push('4. `shared-design/shared-solution-design.md` & `specification/dependency-graph.md`');
  if (input.hasDesignPackage) {
    lines.push('5. `design/visual-intent-contract.md` & `design/screen-manifest.json`');
  }
  lines.push(
    `${input.hasDesignPackage ? '6' : '5'}. \`stories/*.md\` — Self-contained story contracts in topological execution order`
  );
  if (input.hasApprovedExcerpts) {
    lines.push(
      `${input.hasDesignPackage ? '7' : '6'}. \`provenance/approved-source-excerpts.md\` — Explicitly approved source excerpts`
    );
  }
  lines.push('');

  if (input.operatorSeedPrerequisites.length > 0) {
    lines.push('## Operator Seed Prerequisites (Separate from Implementation Stories)', '');
    for (const item of input.operatorSeedPrerequisites) {
      lines.push(`- ${item}`);
    }
    lines.push('');
  }

  lines.push('## Implementation & Integration Stories', '');
  for (const s of input.storyManifest) {
    const tag = s.isFinalIntegrationStory ? ' [FINAL INTEGRATION]' : '';
    lines.push(
      `${s.order}. \`${s.storyId}\`${tag} — ${s.title} (\`${s.packagePath}\`, hash \`${s.normativeContentHash.slice(0, 12)}...\`)`
    );
  }
  lines.push('');
  return lines.join('\n');
}

export function renderEpicSpecificationMarkdown(input: {
  readonly packageKind: HandoffPackageKind;
  readonly candidate: EpicCompilationCandidate;
  readonly behavioralSpec?: EpicBehavioralSpecRevision;
  readonly requirementRevisions: readonly RequirementRevision[];
  readonly policyConstraints: readonly PolicyConstraintRevision[];
  readonly engineeringDecisions: readonly EngineeringDecision[];
}): string {
  const lines: string[] = ['# Epic Behavioral & Normative Specification', ''];
  if (input.packageKind === 'planning-only-specification') {
    lines.push(`> **${PLANNING_ONLY_WATERMARK}**`, '');
  }
  lines.push(`- **Candidate**: \`${input.candidate.id}\` (v${input.candidate.candidateVersion})`);
  lines.push(
    `- **Approved Baseline**: \`${input.candidate.inputManifest.approvedBaselineId ?? 'unassigned'}\``
  );
  lines.push('');

  if (input.behavioralSpec) {
    lines.push(`## Behavioral Specification (rev ${input.behavioralSpec.revisionNumber})`, '');
    lines.push(`- **Digest**: \`${input.behavioralSpec.specContentDigest}\``);
    lines.push(`- **Status**: \`${input.behavioralSpec.status}\``, '');
    for (const section of input.behavioralSpec.sections) {
      lines.push(`### ${section.title} (\`${section.sectionKey}\`)`, '');
      lines.push(section.summary, '');
      for (const clause of section.clauses) {
        const refSummary =
          clause.sourceRefs.map((r) => `${r.sourceRevisionId}:${r.locator}`).join(', ') || 'none';
        lines.push(
          `- **${clause.clauseId}** [${clause.authorityStatus}]: ${clause.statement} (refs: ${refSummary})`
        );
      }
      lines.push('');
    }
  }

  lines.push('## In-Scope Normative Requirements', '');
  const sortedReqs = [...input.requirementRevisions].sort((a, b) => a.id.localeCompare(b.id));
  for (const req of sortedReqs) {
    lines.push(`### ${req.id} (rev ${req.revision})`, '');
    lines.push(`- **Origin**: \`${req.origin}\` | **Review State**: \`${req.reviewState}\``);
    lines.push(`- **Normative Statement**: ${req.statement}`);
    if (req.rationale) {
      lines.push(`- **Rationale**: ${req.rationale}`);
    }
    lines.push('');
  }

  if (input.policyConstraints.length > 0) {
    lines.push('## Applicable Policy Constraints', '');
    const sortedPolicies = [...input.policyConstraints].sort((a, b) => a.id.localeCompare(b.id));
    for (const pc of sortedPolicies) {
      lines.push(
        `- **${pc.id}** [${pc.state}]: ${pc.statement} — *Authority*: ${pc.authorityReference}`
      );
    }
    lines.push('');
  }

  if (input.engineeringDecisions.length > 0) {
    lines.push('## Approved Engineering Decisions', '');
    const sortedDecisions = [...input.engineeringDecisions].sort((a, b) =>
      a.id.localeCompare(b.id)
    );
    for (const dec of sortedDecisions) {
      lines.push(`### ${dec.id} [${dec.state}]`, '');
      lines.push(`- **Statement**: ${dec.statement}`);
      lines.push(`- **Rationale**: ${dec.rationale}`);
      if (dec.requirementRevisionIds.length > 0) {
        lines.push(`- **Requirements**: ${dec.requirementRevisionIds.join(', ')}`);
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function renderEpicAcceptanceContractMarkdown(input: {
  readonly packageKind: HandoffPackageKind;
  readonly contract: EpicAcceptanceContractRevision;
}): string {
  const { contract } = input;
  const lines: string[] = ['# Epic Acceptance Contract', ''];
  if (input.packageKind === 'planning-only-specification') {
    lines.push(`> **${PLANNING_ONLY_WATERMARK}**`, '');
  }
  lines.push(
    `- **Contract ID**: \`${contract.id}\` (rev ${contract.revisionNumber}, digest \`${contract.acceptanceContractDigest}\`)`,
    ''
  );
  lines.push('## Measurable Outcomes', '');
  for (const o of contract.measurableOutcomes) {
    lines.push(`### ${o.outcomeId}: ${o.title} (\`${o.category}\`)`);
    lines.push(`- **Statement**: ${o.statement}`);
    lines.push(`- **Target**: ${o.measurableTarget}`);
    lines.push(`- **Verification**: ${o.verificationMethod}`);
    lines.push(`- **Covering Stories**: ${o.coveringStoryIds.join(', ') || 'None'}`, '');
  }
  lines.push('## End-to-End Journeys', '');
  for (const j of contract.endToEndJourneys) {
    lines.push(`### ${j.journeyId}: ${j.title}`);
    lines.push(`- **Description**: ${j.description}`);
    lines.push(`- **Expected Outcome**: ${j.expectedEndToEndOutcome}`);
    lines.push(`- **Verification**: ${j.verificationMethod}`);
    lines.push(`- **Terminal Stories**: ${j.terminalStoryIds.join(', ') || 'None'}`, '');
  }
  lines.push('## Shared Contract Verifications', '');
  for (const sc of contract.sharedContractVerifications) {
    lines.push(
      `- **${sc.contractKey}**: ${sc.verificationStatement} (Producers: ${sc.producerStoryIds.join(', ') || 'none'}; Consumers: ${sc.consumerStoryIds.join(', ') || 'none'})`
    );
  }
  lines.push('', '## Failure & Regression Checks', '');
  for (const f of contract.failureAndRegressionChecks) {
    lines.push(
      `- **${f.checkId}** (\`${f.category}\`): Trigger: ${f.trigger} | Expected: ${f.expectedBehavior} | Verification: ${f.verificationMethod}`
    );
  }
  lines.push('');
  return lines.join('\n');
}

export function renderFullArchitecturePolicyDocument(input: {
  readonly packageKind: HandoffPackageKind;
  readonly policyRevision?: ArchitecturePolicyRevision;
  readonly appliedExceptions: readonly ArchitecturePolicyException[];
  readonly foundationRevision?: EpicArchitectureFoundationRevision;
}): string {
  const lines: string[] = [];
  if (input.packageKind === 'planning-only-specification') {
    lines.push(`> **${PLANNING_ONLY_WATERMARK}**`, '');
  }
  if (input.policyRevision) {
    const spec = input.policyRevision.specification;
    lines.push('# Approved Product Architecture Policy', '');
    lines.push(`- **Policy ID**: \`${input.policyRevision.policyId}\``);
    lines.push(
      `- **Policy Revision**: \`${input.policyRevision.id}\` (rev ${input.policyRevision.revisionNumber})`
    );
    lines.push(`- **Profile Kind**: \`${input.policyRevision.profileKind}\``);
    lines.push(`- **Policy Digest**: \`${input.policyRevision.policyDigest}\``);
    lines.push(`- **Scope**: ${spec.applicability.scopeSummary}`);
    lines.push(`- **Target Modes**: ${spec.applicability.targetModes.join(', ')}`, '');
    lines.push('## Normative Architecture Rules', '');
    const sortedRules = [...spec.normativeRules].sort((a, b) => a.key.localeCompare(b.key));
    for (const rule of sortedRules) {
      lines.push(
        `- **${rule.key}** (\`${rule.category}\`, ${rule.materiality}): ${rule.statement} — *Rationale*: ${rule.rationale}`
      );
    }
    lines.push('', '## Dependency Direction & Domain Purity', '');
    lines.push(`- **Dependency Direction**: ${spec.dependencyDirection.summary}`);
    lines.push(
      `- **Allowed Directions**: ${spec.dependencyDirection.allowedDirections.join('; ') || 'none'}`
    );
    lines.push(
      `- **Forbidden Directions**: ${spec.dependencyDirection.forbiddenDirections.join('; ') || 'none'}`
    );
    lines.push(`- **Domain Purity**: ${spec.domainPurity.summary}`);
    lines.push(`- **Pure Modules**: ${spec.domainPurity.pureModules.join(', ') || 'none'}`);
    lines.push(
      `- **Prohibited in Domain**: ${spec.domainPurity.prohibitedDependenciesInDomain.join(', ') || 'none'}`
    );
    lines.push('', '## Test & Validation Obligations', '');
    lines.push(`- **Summary**: ${spec.testAndValidationObligations.summary}`);
    lines.push(
      `- **Boundary Verification Required**: \`${String(spec.testAndValidationObligations.boundaryVerificationRequired)}\``
    );
    for (const chk of spec.testAndValidationObligations.requiredChecks) {
      lines.push(`- Required Check: ${chk}`);
    }
    lines.push('');

    lines.push('## Accepted Architecture Policy Exceptions', '');
    if (input.appliedExceptions.length === 0) {
      lines.push('- None', '');
    } else {
      const sortedEx = [...input.appliedExceptions].sort((a, b) => a.id.localeCompare(b.id));
      for (const ex of sortedEx) {
        const ruleKeys = ex.overrides.map((o) => o.ruleKey).join(', ') || 'none';
        lines.push(
          `- **${ex.id}** (scope \`${ex.scopeKind}\`, rules \`${ruleKeys}\`, status \`${ex.status}\`, digest \`${ex.exceptionDigest}\`): Notes: ${ex.applicabilityNotes} | Rationale: ${ex.rationale} | Expires: ${ex.expiresAt ?? 'none'}`
        );
      }
      lines.push('');
    }
  }

  if (input.foundationRevision) {
    lines.push('---', '');
    lines.push(renderArchitecturePolicyMarkdown(input.foundationRevision));
  }

  return lines.join('\n');
}

export function renderArchitectureFoundationFiles(input: {
  readonly packageKind: HandoffPackageKind;
  readonly policyRevision?: ArchitecturePolicyRevision;
  readonly appliedExceptions: readonly ArchitecturePolicyException[];
  readonly foundationRevision?: EpicArchitectureFoundationRevision;
}): ReadonlyArray<{ readonly path: string; readonly content: string }> {
  const files: { path: string; content: string }[] = [];
  files.push({
    path: 'architecture/architecture-policy.md',
    content: renderFullArchitecturePolicyDocument(input)
  });

  if (input.foundationRevision) {
    const watermarkPrefix =
      input.packageKind === 'planning-only-specification'
        ? `> **${PLANNING_ONLY_WATERMARK}**\n\n`
        : '';
    files.push({
      path: 'architecture/domain-model.md',
      content: `${watermarkPrefix}${renderDomainModelMarkdown(input.foundationRevision)}`
    });
    input.foundationRevision.adrDrafts.forEach((adr, index) => {
      files.push({
        path: safeAdrPackagePath(index, adr.adrKey),
        content: `${watermarkPrefix}${renderAdrMarkdown(input.foundationRevision!, index)}`
      });
    });
    files.push({
      path: 'architecture/bootstrap-checklist.md',
      content: `${watermarkPrefix}${renderBootstrapChecklistMarkdown(input.foundationRevision)}`
    });
  }

  return files;
}

export function renderSharedSolutionDesignMarkdown(input: {
  readonly packageKind: HandoffPackageKind;
  readonly design: EpicSharedSolutionDesignRevision;
}): string {
  const { design } = input;
  const lines: string[] = ['# Shared Solution Design', ''];
  if (input.packageKind === 'planning-only-specification') {
    lines.push(`> **${PLANNING_ONLY_WATERMARK}**`, '');
  }
  lines.push(
    `- **Revision**: \`${design.id}\` (rev ${design.revisionNumber})`,
    `- **Digest**: \`${design.contentDigest}\``,
    `- **Rationale Summary**: ${design.rationaleSummary}`,
    ''
  );
  lines.push('## Shared Boundary Constraints', '');
  for (const bc of design.sharedBoundaries) {
    lines.push(
      `- **${bc.boundaryKey}** (${bc.name}): ${bc.responsibility} | Rules: ${bc.dependencyDirectionRules.join('; ') || 'none'}`
    );
  }
  lines.push('', '## Shared Integration Contracts', '');
  for (const ic of design.integrationContracts) {
    lines.push(
      `- **${ic.contractKey}** (\`${ic.kind}\`, ${ic.compatibilityStatus}): ${ic.contractSummary} — Versioning: ${ic.versioningAndCompatibilityRule}`
    );
  }
  lines.push('', '## Security & Authority Constraints', '');
  for (const sc of design.securityConstraints) {
    lines.push(`- **${sc.constraintKey}**: ${sc.statement} (enforcement: ${sc.enforcementLayer})`);
  }
  lines.push('', '## Design Decisions', '');
  for (const dec of design.designDecisions) {
    lines.push(
      `- **${dec.decisionKey}** [${dec.status}]: ${dec.title} -> Choice: ${dec.proposedChoice} (${dec.rationale})`
    );
  }
  lines.push('');
  return lines.join('\n');
}

export function renderVisualIntentContractMarkdown(input: {
  readonly contract: EpicVisualIntentContractRevision;
  readonly externalVerifications: readonly ExternalDesignAssetVerificationOutcome[];
}): string {
  const { contract } = input;
  const lines: string[] = ['# Visual Intent Contract', ''];
  lines.push(
    '> **Authority Notice**: Visual intent governs approved presentation only and is never independent business authority.',
    ''
  );
  lines.push(`- **Revision**: \`${contract.id}\` (rev ${contract.revisionNumber})`);
  lines.push(`- **Digest**: \`${contract.contractContentDigest}\``);
  lines.push(`- **Applicability**: \`${contract.applicability}\``);
  lines.push(
    `- **Provider Mode**: \`${contract.visualAnalysisDisclosure.providerMode}\` (consent: \`${contract.visualAnalysisDisclosure.consentRecordRef ?? 'none'}\`)`,
    ''
  );
  lines.push('## Component & Token Rules', '');
  lines.push(
    `- **Reference HTML/CSS Policy**: \`${contract.componentAndTokenRules.referenceHtmlCssPolicy}\``
  );
  for (const rule of contract.componentAndTokenRules.rules) {
    lines.push(`- **${rule.ruleKey}** (${rule.source}): ${rule.rule}`);
  }
  lines.push('', '## Approved Screen Specifications', '');
  for (const s of contract.screens) {
    lines.push(`### ${s.screenId}: ${s.label} (\`${s.route}\`)`);
    lines.push(`- **Viewports**: ${s.viewports.join(', ')}`);
    lines.push(`- **Layout**: ${s.layoutExpectations.join('; ') || 'none'}`);
    lines.push(`- **Interaction**: ${s.interactionExpectations.join('; ') || 'none'}`);
    lines.push(`- **Accessibility**: ${s.accessibilityExpectations.join('; ') || 'none'}`);
    for (const st of s.states) {
      lines.push(
        `  - State \`${st.stateLabel}\` (\`${st.stateKind}\`) [${st.coverageStatus}]: ${st.notes ?? 'no extra notes'}`
      );
    }
    lines.push('');
  }
  if (input.externalVerifications.length > 0) {
    lines.push('## Verified External Design Asset Locators', '');
    for (const v of input.externalVerifications) {
      lines.push(
        `- \`${v.assetRelativePath}\`: status=\`${v.status}\`, hash=\`${v.expectedContentHash}\`, locator=\`${v.locatorRef ?? 'missing'}\``
      );
    }
    lines.push('');
  }
  return lines.join('\n');
}

export function renderScreenManifestJson(input: {
  readonly contract: EpicVisualIntentContractRevision;
  readonly designRevisions: readonly DesignArtifactRevision[];
  readonly externalVerifications: readonly ExternalDesignAssetVerificationOutcome[];
  readonly packagePathByAssetKey: ReadonlyMap<string, string>;
}): string {
  const verificationByKey = new Map<string, ExternalDesignAssetVerificationOutcome>();
  for (const v of input.externalVerifications) {
    verificationByKey.set(`${v.designRevisionId}:${v.assetRelativePath}`, v);
  }
  const packagePathByRelativePath = new Map<string, string>();
  const assets = input.designRevisions.flatMap((rev) =>
    rev.assets.map((asset) => {
      const key = `${rev.id}:${asset.relativePath}`;
      const pkgPath = input.packagePathByAssetKey.get(key) ?? null;
      if (pkgPath) {
        packagePathByRelativePath.set(asset.relativePath, pkgPath);
      }
      const verification = verificationByKey.get(key);
      return {
        designArtifactId: rev.designArtifactId,
        designRevisionId: rev.id,
        artifactKind: rev.artifactKind,
        relativePath: asset.relativePath,
        packagePath: pkgPath,
        mimeType: asset.mimeType,
        role: asset.assetRole,
        byteCount: asset.byteCount,
        sha256: asset.contentHash,
        externalLocatorRef: verification?.target
          ? formatExternalDesignLocatorRef(verification.target)
          : null,
        externalVerificationStatus: verification?.status ?? 'not_applicable'
      };
    })
  );

  const screens = [...input.contract.screens]
    .sort((a, b) => a.screenId.localeCompare(b.screenId))
    .map((screen) => ({
      screenId: screen.screenId,
      label: screen.label,
      route: screen.route,
      viewports: [...screen.viewports],
      states: screen.states.map((st) => ({
        stateKind: st.stateKind,
        stateLabel: st.stateLabel,
        coverageStatus: st.coverageStatus,
        notes: st.notes ?? null
      })),
      sourceReferences: screen.sourceReferences.map((sr) => ({
        locator: sr.locator,
        assetRelativePath: sr.assetRelativePath,
        packagePath: packagePathByRelativePath.get(sr.assetRelativePath) ?? null,
        contentHash: sr.contentHash,
        evidenceKind: sr.evidenceKind
      }))
    }));

  return canonicalJsonStringify({
    schemaVersion: 'epic-screen-manifest/v1',
    visualIntentContractRevisionId: input.contract.id,
    visualIntentContractDigest: input.contract.contractContentDigest,
    screens,
    assets: assets.sort((a, b) => a.relativePath.localeCompare(b.relativePath))
  });
}

export function renderSelfContainedStoryMarkdown(input: {
  readonly packageKind: HandoffPackageKind;
  readonly story: Story;
  readonly order: number;
  readonly isFinalIntegrationStory: boolean;
  readonly prerequisiteStoryIds: readonly string[];
  readonly externalVerifications: readonly ExternalDesignAssetVerificationOutcome[];
  readonly packagePathByAssetKey: ReadonlyMap<string, string>;
}): string {
  const { story } = input;
  const lines: string[] = [];
  if (input.packageKind === 'planning-only-specification') {
    lines.push(`> **${PLANNING_ONLY_WATERMARK}**`, '');
  }
  const tag = input.isFinalIntegrationStory ? ' [FINAL INTEGRATION STORY]' : '';
  lines.push(`# ${story.id}: ${story.title}${tag}`, '');
  lines.push(`- **Execution Order**: ${input.order}`);
  lines.push(`- **Baseline ID**: \`${story.baselineId}\``);
  lines.push(
    `- **Normative Content Hash**: \`${story.normativeContentHash ?? 'computed-at-export'}\``
  );
  lines.push(`- **Immediate Prerequisites**: ${input.prerequisiteStoryIds.join(', ') || 'None'}`);
  lines.push(`- **Requirements**: ${story.requirementRevisionIds.join(', ') || 'None'}`);
  lines.push('');

  lines.push('## Narrative', '');
  lines.push(
    `- **As a** ${story.narrative.role}`,
    `- **I want** ${story.narrative.feature}`,
    `- **So that** ${story.narrative.benefit}`,
    ''
  );

  const rich = story.richSpecification;
  if (rich) {
    lines.push('## Objective & Scope', '');
    lines.push(rich.objective, '');
    if (rich.inScope.length > 0) {
      lines.push('**In Scope**:', ...rich.inScope.map((s) => `- ${s}`), '');
    }
    if (rich.outOfScope.length > 0) {
      lines.push('**Out of Scope**:', ...rich.outOfScope.map((s) => `- ${s}`), '');
    }
    if (rich.businessRules.length > 0) {
      lines.push('## Normative Business Rules', '');
      for (const rule of rich.businessRules) {
        lines.push(
          `- **${rule.ruleId}** (\`${rule.authorityKind}\`): ${rule.normativeText} [refs: ${rule.sourceRefIds.join(', ')}]`
        );
      }
      lines.push('');
    }
    if (rich.nfrs.length > 0) {
      lines.push('## Non-Functional Requirements', '');
      for (const nfr of rich.nfrs) {
        lines.push(
          `- **${nfr.nfrId}** (\`${nfr.category}\`): ${nfr.normativeText} | Target: ${nfr.measurableTarget}`
        );
      }
      lines.push('');
    }
    if (rich.sharedContractInputsOutputs.length > 0) {
      lines.push('## Shared Contract Obligations', '');
      for (const sc of rich.sharedContractInputsOutputs) {
        lines.push(`- **${sc.contractKey}** (${sc.direction}): ${sc.normativeSummary}`);
      }
      lines.push('');
    }
    if (rich.architectureAc) {
      const arch = rich.architectureAc;
      lines.push('## Architecture Obligations & Verification', '');
      lines.push(`- **Policy**: \`${arch.policyRevisionId}\` (digest \`${arch.policyDigest}\`)`);
      lines.push(`- **Layer Scope**: ${arch.layerScope.join(', ') || 'none'}`);
      lines.push(`- **Required Invariants**: ${arch.requiredInvariantIds.join(', ') || 'none'}`);
      for (const rule of arch.normativeRules) {
        lines.push(
          `- Rule **${rule.ruleKey}**: ${rule.normativeText} (verify: ${rule.verificationMechanism})`
        );
      }
      for (const cmd of arch.verificationCommandsOrTests) {
        lines.push(`- Command/Test [${cmd.kind}] \`${cmd.target}\`: ${cmd.description}`);
      }
      lines.push('');
    }
    if (rich.visualAc) {
      const vis = rich.visualAc;
      const verifByPath = new Map<string, ExternalDesignAssetVerificationOutcome>();
      for (const v of input.externalVerifications) {
        verifByPath.set(v.assetRelativePath, v);
      }
      lines.push('## Visual Design & Screen Targets', '');
      lines.push(
        `- **Visual Intent Contract**: \`${vis.visualIntentContractRevisionId}\` (\`${vis.visualIntentContractDigest}\`)`
      );
      for (const st of vis.screenTargets) {
        lines.push(
          `- Screen **${st.screenId}** (\`${st.route}\`, viewports: ${st.viewports.join(', ')}, states: ${st.states.join(', ')})`
        );
        for (const asset of st.assetRefs) {
          const verif = verifByPath.get(asset.assetRelativePath);
          const extRef = verif?.target
            ? formatExternalDesignLocatorRef(verif.target)
            : asset.locator;
          lines.push(
            `  - Asset \`${asset.assetRelativePath}\` (sha256 \`${asset.contentHash}\`, external: \`${extRef}\`)`
          );
        }
      }
      for (const chk of vis.visualVerificationChecks) {
        lines.push(
          `- Visual Check **${chk.checkId}** (\`${chk.kind}\`): ${chk.target} — ${chk.expectation}`
        );
      }
      lines.push('');
    }
    if (rich.behavioralAc.length > 0) {
      lines.push('## Behavioral Acceptance Criteria', '');
      for (const ac of rich.behavioralAc) {
        lines.push(`- **${ac.acId}**: ${ac.statement} (verify: ${ac.verificationMethod})`);
      }
      lines.push('');
    }
    if (rich.negativeCases.length > 0) {
      lines.push('## Negative & Error Cases', '');
      for (const nc of rich.negativeCases) {
        lines.push(
          `- **${nc.caseId}** (\`${nc.category}\`): Trigger: ${nc.trigger} -> Expected: ${nc.expectedOutcome}`
        );
      }
      lines.push('');
    }
  } else {
    lines.push('## Acceptance Criteria', '');
    for (const ac of story.acceptanceCriteria) {
      lines.push(`- ${ac}`);
    }
    lines.push('');
  }

  lines.push('## Gherkin Scenarios', '');
  lines.push('```gherkin', story.gherkinText.trim(), '```', '');
  return lines.join('\n');
}

export function renderDependencyGraphMarkdown(graph: StoryDependencyGraph): string {
  const lines: string[] = ['# Story Dependency Graph', ''];
  lines.push(`- **Valid**: \`${String(graph.validation.isValid)}\``);
  lines.push(`- **Topological Order**: ${graph.executionOrder.join(' -> ') || 'None'}`, '');
  lines.push('## Immediate Prerequisite Edges', '');
  if (graph.edges.length === 0) {
    lines.push('- None', '');
  } else {
    const sortedEdges = [...graph.edges].sort(
      (a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to)
    );
    for (const edge of sortedEdges) {
      lines.push(`- \`${edge.from}\` -> \`${edge.to}\` (${edge.dependencyKind ?? 'dependency'})`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

export function renderApprovedSourceExcerptsMarkdown(
  excerpts: readonly ApprovedSourceDisclosureExcerpt[]
): string {
  const lines: string[] = ['# Approved Source Disclosure Excerpts', ''];
  lines.push(
    '> These excerpts were explicitly reviewed and approved for disclosure by an authenticated human operator.',
    ''
  );
  const sorted = [...excerpts].sort((a, b) => a.id.localeCompare(b.id));
  for (const ex of sorted) {
    lines.push(`## Excerpt \`${ex.id}\``);
    lines.push(`- **Source**: \`${ex.sourceId}\` (rev \`${ex.sourceRevisionId}\`)`);
    lines.push(`- **Locator**: \`${ex.locator}\``);
    lines.push(`- **SHA-256**: \`${ex.excerptHash}\``);
    lines.push(`- **Approved By**: \`${ex.approvedBy.id}\` at \`${ex.approvedAt}\``);
    lines.push(`- **Rationale**: ${ex.rationale}`);
    lines.push('', '```text', ex.excerptText, '```', '');
  }
  return lines.join('\n');
}

export function renderProvenanceJson(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly candidateDigest: string;
  readonly sourceProvenanceRefs: readonly HandoffSourceProvenanceRef[];
  readonly approvedExcerpts: readonly ApprovedSourceDisclosureExcerpt[];
}): string {
  return canonicalJsonStringify({
    schemaVersion: 'epic-handoff-provenance/v1',
    productId: input.candidate.productId,
    initiativeId: input.candidate.initiativeId,
    candidateId: input.candidate.id,
    candidateVersion: input.candidate.candidateVersion,
    candidateDigest: input.candidateDigest,
    inputManifest: input.candidate.inputManifest,
    sourceProvenanceRefs: [...input.sourceProvenanceRefs].sort((a, b) =>
      a.sourceRevisionId.localeCompare(b.sourceRevisionId)
    ),
    approvedSourceExcerpts: [...input.approvedExcerpts]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((ex) => ({
        id: ex.id,
        sourceId: ex.sourceId,
        sourceRevisionId: ex.sourceRevisionId,
        locator: ex.locator,
        excerptHash: ex.excerptHash,
        approvedByActorId: ex.approvedBy.id,
        approvedAt: ex.approvedAt
      }))
  });
}
