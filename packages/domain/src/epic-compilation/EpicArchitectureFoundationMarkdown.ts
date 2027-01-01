import {
  REQUIRED_AI_SDLC_LABELS,
  type BootstrapToolingProfile,
  type EpicArchitectureFoundationRevision
} from './EpicArchitectureFoundation.js';

export interface AiOrchestratorConfigTemplate {
  readonly validation: {
    readonly commands: readonly string[];
    readonly tiers: readonly (readonly string[])[];
    readonly timeout: number;
  };
}

export function buildAiOrchestratorConfigTemplate(
  tooling: BootstrapToolingProfile
): AiOrchestratorConfigTemplate {
  const rawCommands = [
    tooling.recommendedCommands.build,
    tooling.recommendedCommands.lint,
    tooling.recommendedCommands.typecheck,
    tooling.recommendedCommands.boundaryCheck,
    tooling.recommendedCommands.test
  ];
  const commands: string[] = [];
  const seen = new Set<string>();
  for (const cmd of rawCommands) {
    const trimmed = cmd.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      commands.push(trimmed);
    }
  }
  const buildCmd = tooling.recommendedCommands.build.trim();
  const tier1 = buildCmd ? [buildCmd] : [];
  const tier2 = commands.filter((c) => c !== buildCmd);
  const tiers = [...(tier1.length > 0 ? [tier1] : []), ...(tier2.length > 0 ? [tier2] : [])];
  return {
    validation: {
      commands,
      tiers,
      timeout: 600
    }
  };
}

export interface ArchitectureFoundationMarkdownFile {
  readonly path: string;
  readonly content: string;
}

export interface ArchitectureFoundationMarkdownBundle {
  readonly isPlanningOnly: boolean;
  readonly watermark: string;
  readonly files: readonly ArchitectureFoundationMarkdownFile[];
}

function buildWatermark(revision: EpicArchitectureFoundationRevision): {
  readonly isPlanningOnly: boolean;
  readonly watermark: string;
} {
  const isUnseeded =
    revision.pinnedInputs.targetContext.repoEvidenceState === 'declared-unseeded-empty' ||
    revision.pinnedInputs.targetContext.targetMode === 'greenfield-planning-only';

  if (isUnseeded) {
    return {
      isPlanningOnly: true,
      watermark:
        '> **PLANNING-ONLY — NOT EXECUTION-READY**: Target repository seed evidence and pre-admission gates are not yet verified. An approved plan alone is not proof of gate configuration or repository onboarding.'
    };
  }
  return {
    isPlanningOnly: false,
    watermark: `> **TARGET PINNED**: Repository \`${revision.pinnedInputs.targetContext.repositorySlug ?? revision.pinnedInputs.targetContext.repositoryId ?? 'unknown'}\` @ \`${revision.pinnedInputs.targetContext.commitSha ?? 'unknown'}\``
  };
}

export function renderArchitecturePolicyMarkdown(
  revision: EpicArchitectureFoundationRevision
): string {
  const { watermark } = buildWatermark(revision);
  const pinned = revision.pinnedInputs;
  const lines: string[] = [
    '# Architecture Policy & Layering Foundation',
    '',
    watermark,
    '',
    `- **Foundation Revision**: \`${revision.id}\` (rev ${revision.revisionNumber})`,
    `- **Status**: \`${revision.status}\` (\`${revision.authorityClassification}\`)`,
    `- **Planning Mode**: \`${revision.planningMode}\``,
    `- **Modeling Profile**: \`${revision.modelingProfile}\``,
    `- **Pinned Policy**: \`${pinned.policyId}\` / \`${pinned.policyRevisionId}\` (digest \`${pinned.effectivePolicyDigest}\`)`,
    `- **Pinned Baseline**: \`${pinned.approvedBaselineId}\` (digest \`${pinned.approvedBaselineDigest}\`)`,
    `- **Foundation Content Digest**: \`${revision.foundationContentDigest}\``,
    '',
    '## Rationale & Modeling Sizing',
    '',
    revision.rationaleSummary,
    '',
    `**Modeling Sizing Rationale**: ${revision.modelingSizingRationale}`,
    '',
    '## Technology Choices',
    '',
    ...revision.technologyChoices.map(
      (c) =>
        `- **${c.category}: ${c.selection}** (${c.materiality}, policy-aligned=${String(c.alignedWithPolicy)}) — ${c.rationale}`
    ),
    '',
    '## Layer Responsibilities & Dependency Direction',
    '',
    ...revision.layerArchitecture.layers.map(
      (l) =>
        `- **${l.layer}**: ${l.responsibilities.join('; ')} | allowed: [${l.allowedDependencies.join(', ') || 'none'}] | forbidden: [${l.forbiddenDependencies.join(', ') || 'none'}]`
    ),
    '',
    '### Dependency Restrictions',
    '',
    ...revision.layerArchitecture.dependencyRestrictions.map(
      (r) =>
        `- \`${r.restrictionKey}\`: ${r.rule} (deterministic=${String(r.deterministicCheckable)}, rules: ${r.policyRuleKeys.join(', ') || 'none'})`
    ),
    '',
    '## Application Ports & Composition Roots',
    '',
    ...revision.layerArchitecture.applicationPorts.map(
      (p) => `- **${p.portName}** (${p.direction}, context \`${p.contextKey}\`): ${p.purpose}`
    ),
    '',
    ...revision.layerArchitecture.compositionRoots.map(
      (r) =>
        `- **${r.rootName}**: ${r.responsibility} (wires: ${r.wiredAdapters.join(', ') || 'none'})`
    ),
    '',
    '## Test Strategy',
    '',
    `- **Unit**: ${revision.testStrategy.unit.join('; ')}`,
    `- **Contract**: ${revision.testStrategy.contract.join('; ')}`,
    `- **Integration**: ${revision.testStrategy.integration.join('; ')}`,
    `- **Boundary Check**: ${revision.testStrategy.boundaryCheck.join('; ')}`,
    `- **Adversarial & Regression**: ${revision.testStrategy.adversarialAndRegression.join('; ')}`
  ];

  if (revision.brownfieldDelta) {
    lines.push(
      '',
      '## Brownfield Grounded Delta',
      '',
      `- **Observed Snapshot**: \`${revision.brownfieldDelta.observedSnapshotRef.snapshotId}\` @ \`${revision.brownfieldDelta.observedSnapshotRef.commitSha}\` (${revision.brownfieldDelta.observedSnapshotRef.completeness})`,
      `- **Summary**: ${revision.brownfieldDelta.observedArchitectureSummary}`,
      ...revision.brownfieldDelta.deltaChanges.map((d) => `- Delta: ${d}`),
      ...revision.brownfieldDelta.policyConflicts.map(
        (c) =>
          `- Conflict \`${c.conflictKey}\` [${c.resolutionStatus}]: ${c.description} (rule \`${c.policyRuleKey}\`)`
      ),
      ...revision.brownfieldDelta.unknownEvidenceFlags.map(
        (u) => `- Unknown Evidence \`${u.flagKey}\`: ${u.reason}`
      )
    );
  }

  return lines.join('\n');
}

export function renderDomainModelMarkdown(revision: EpicArchitectureFoundationRevision): string {
  const { watermark } = buildWatermark(revision);
  const lines: string[] = [
    '# Domain Model & Ubiquitous Language',
    '',
    watermark,
    '',
    `- **Domain Model Digest**: \`${revision.domainModelDigest}\``,
    `- **Modeling Style**: \`${revision.domainModel.modelingStyle}\``,
    '',
    '## Ubiquitous Language',
    '',
    ...revision.ubiquitousLanguage.map(
      (u) =>
        `- **${u.term}** (\`${u.contextKey}\`): ${u.definition} [reqs: ${u.requirementRevisionIds.join(', ') || 'none'}]`
    ),
    '',
    '## Bounded Contexts',
    '',
    ...revision.boundedContexts.map(
      (c) =>
        `- **${c.name}** (\`${c.contextKey}\`, owner: ${c.ownership}): ${c.responsibility} [reqs: ${c.requirementRevisionIds.join(', ')}]`
    ),
    '',
    '## Interaction Contracts',
    '',
    ...(revision.interactionContracts.length === 0
      ? ['- None (single-context model)']
      : revision.interactionContracts.map(
          (ic) =>
            `- **${ic.contractKey}** (\`${ic.fromContextKey}\` -> \`${ic.toContextKey}\`, ${ic.mechanism}): ${ic.contractSummary}`
        )),
    '',
    '## Entities & Value Objects',
    '',
    ...revision.domainModel.entities.map(
      (e) =>
        `- Entity **${e.name}** (\`${e.contextKey}\`): ${e.responsibility} (attrs: ${e.keyAttributes.join(', ')})`
    ),
    ...revision.domainModel.valueObjects.map(
      (v) =>
        `- ValueObject **${v.name}** (\`${v.contextKey}\`): ${v.purpose} (rule: ${v.validationRule})`
    ),
    '',
    '## Aggregates',
    '',
    ...(revision.domainModel.aggregates.length === 0
      ? ['- None (omitted per modeling sizing rationale)']
      : revision.domainModel.aggregates.map(
          (a) =>
            `- Aggregate **${a.name}** (root \`${a.rootEntity}\`, boundary: ${a.transactionBoundary})`
        )),
    '',
    '## Invariants & Ownership Boundaries',
    '',
    ...revision.domainModel.invariants.map(
      (i) =>
        `- **${i.invariantId}** (\`${i.contextKey}\`): ${i.statement} | enforcement: ${i.enforcementPoint} | test: ${i.testableCondition} [reqs: ${i.requirementRevisionIds.join(', ')}]`
    ),
    ...revision.domainModel.ownershipAndTransactionBoundaries.map(
      (b) =>
        `- Boundary **${b.boundaryKey}** (\`${b.contextKey}\`, owner: ${b.owner}): ${b.transactionScope} — ${b.consistencyRule}`
    )
  ];

  return lines.join('\n');
}

export function renderAdrMarkdown(
  revision: EpicArchitectureFoundationRevision,
  adrIndex: number
): string {
  const adr = revision.adrDrafts[adrIndex];
  const { watermark } = buildWatermark(revision);
  return [
    `# ${adr.adrKey}: ${adr.title}`,
    '',
    watermark,
    '',
    `- **Status**: \`${adr.status}\``,
    `- **Materiality**: \`${adr.materiality}\` (requiresFounderApproval=${String(adr.requiresFounderApproval)})`,
    `- **Policy Rules**: ${adr.policyRuleKeys.join(', ') || 'none'}`,
    `- **Requirement Revisions**: ${adr.requirementRevisionIds.join(', ') || 'none'}`,
    '',
    '## Context',
    '',
    adr.context,
    '',
    '## Decision',
    '',
    adr.decision,
    '',
    '## Consequences',
    '',
    ...adr.consequences.map((c) => `- ${c}`)
  ].join('\n');
}

export function renderBootstrapChecklistMarkdown(
  revision: EpicArchitectureFoundationRevision
): string {
  const { watermark } = buildWatermark(revision);
  const spec = revision.bootstrapSpecification;
  const lines: string[] = [
    '# Manual Operator Bootstrap Checklist',
    '',
    watermark,
    '',
    `- **Onboarding Guide Reference**: ${spec.onboardingGuideReference}`,
    `- **Bootstrap Spec Digest**: \`${revision.bootstrapSpecDigest}\``,
    ''
  ];

  if (!spec.applicable) {
    lines.push(
      '## Applicability',
      '',
      `Bootstrap checklist is not applicable: ${spec.notApplicableRationale ?? 'Brownfield repository already exists.'}`
    );
    return lines.join('\n');
  }

  if (spec.recommendedTooling) {
    const t = spec.recommendedTooling;
    const configTemplateJson = JSON.stringify(buildAiOrchestratorConfigTemplate(t), null, 2);
    lines.push(
      '## Recommended Language-Appropriate Tooling',
      '',
      `- **Primary Language**: ${t.primaryLanguage}`,
      `- **Package Manager / Build**: ${t.packageManagerOrBuildTool}`,
      `- **Boundary Checker**: ${t.boundaryChecker}`,
      `- **Linter / Typechecker / Test**: ${t.linter} / ${t.typechecker} / ${t.testRunner}`,
      `- **Target \`.ai-orchestrator.json\` Commands**: \`${t.recommendedCommands.build}\`, \`${t.recommendedCommands.lint}\`, \`${t.recommendedCommands.typecheck}\`, \`${t.recommendedCommands.test}\`, \`${t.recommendedCommands.boundaryCheck}\``,
      `- **Rationale**: ${t.selectionRationale}`,
      '',
      '### Target `.ai-orchestrator.json` Template (`ai-sdlc` validation schema)',
      '',
      '```json',
      configTemplateJson,
      '```',
      '',
      '### Required GitHub Labels (`ai-sdlc`)',
      '',
      ...REQUIRED_AI_SDLC_LABELS.map((label) => `- \`${label}\``),
      ''
    );
  }

  lines.push(
    '## Operator Pre-Admission Steps (Manual Outside Solutions Studio)',
    '',
    ...spec.checklistItems.map(
      (item) =>
        `${item.order}. **[${item.stepId}] ${item.title}** *(owner: \`${item.executionOwner}\`, executableInSdlcGraph: \`false\`)*\n   - Instructions: ${item.instructions}\n   - Guide Section: ${item.onboardingGuideSection}\n   - Verification: ${item.verificationExpectation}`
    ),
    '',
    '## Evidence Limitations',
    '',
    spec.evidenceLimitations
  );

  return lines.join('\n');
}

export function renderArchitectureFoundationMarkdownBundle(
  revision: EpicArchitectureFoundationRevision
): ArchitectureFoundationMarkdownBundle {
  const { isPlanningOnly, watermark } = buildWatermark(revision);
  const files: ArchitectureFoundationMarkdownFile[] = [
    Object.freeze({
      path: 'architecture/architecture-policy.md',
      content: renderArchitecturePolicyMarkdown(revision)
    }),
    Object.freeze({
      path: 'architecture/domain-model.md',
      content: renderDomainModelMarkdown(revision)
    }),
    ...revision.adrDrafts.map((adr, idx) =>
      Object.freeze({
        path: `architecture/${adr.adrKey.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}.md`,
        content: renderAdrMarkdown(revision, idx)
      })
    ),
    Object.freeze({
      path: 'architecture/bootstrap-checklist.md',
      content: renderBootstrapChecklistMarkdown(revision)
    })
  ];

  return Object.freeze({
    isPlanningOnly,
    watermark,
    files: Object.freeze(files)
  });
}
