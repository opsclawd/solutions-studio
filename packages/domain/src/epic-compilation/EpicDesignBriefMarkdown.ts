export interface EpicDesignBriefMarkdownInput {
  readonly id: string;
  readonly briefId: string;
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly revisionNumber: number;
  readonly status: string;
  readonly title: string;
  readonly summary: string;
  readonly pinnedInputs: {
    readonly approvedBaselineId: string;
    readonly approvedBaselineDigest: string;
    readonly behavioralSpecRevisionId?: string;
    readonly behavioralSpecDigest?: string;
    readonly architecturePolicyRef?: {
      readonly policyRevisionId: string;
      readonly policyDigest: string;
      readonly effectivePolicyDigest?: string;
    };
    readonly architectureFoundationRevisionId?: string;
    readonly sharedSolutionDesignRevisionId?: string;
    readonly repositorySnapshot?: {
      readonly repositoryId: string;
      readonly snapshotId: string;
      readonly commitSha: string;
    };
    readonly productDesignSystem?: {
      readonly artifactId: string;
      readonly revisionId: string;
      readonly revisionNumber: number;
      readonly manifestDigest: string;
    };
    readonly pinnedSourceRevisions: readonly {
      readonly sourceId: string;
      readonly revisionId: string;
      readonly contentHash: string;
    }[];
    readonly contextManifestId?: string;
    readonly contextManifestHash?: string;
  };
  readonly actors: readonly {
    readonly actorKey: string;
    readonly label: string;
    readonly permissionsSummary: string;
    readonly sourceRequirementIds: readonly string[];
  }[];
  readonly journeys: readonly {
    readonly journeyKey: string;
    readonly title: string;
    readonly actors: readonly string[];
    readonly steps: readonly string[];
    readonly sourceRequirementIds: readonly string[];
  }[];
  readonly screensAndRoutes: readonly {
    readonly screenKey: string;
    readonly label: string;
    readonly route: string;
    readonly purpose: string;
    readonly primaryActors: readonly string[];
    readonly linkedRequirementIds: readonly string[];
  }[];
  readonly knownStates: readonly {
    readonly screenKey: string;
    readonly stateKind: string;
    readonly stateLabel: string;
    readonly behaviorSummary: string;
    readonly recoveryOrCta?: string;
  }[];
  readonly interactions: readonly {
    readonly interactionKey: string;
    readonly screenKey: string;
    readonly trigger: string;
    readonly expectedOutcome: string;
    readonly isDestructive: boolean;
    readonly authorizationRule?: string;
  }[];
  readonly responsiveExpectations: readonly {
    readonly breakpoint: string;
    readonly viewportRange: string;
    readonly layoutExpectation: string;
  }[];
  readonly accessibilityExpectations: readonly {
    readonly standard: string;
    readonly requirement: string;
    readonly verificationHint: string;
  }[];
  readonly productDesignSystemConstraints: readonly {
    readonly constraintKey: string;
    readonly source: string;
    readonly rule: string;
    readonly tokensOrComponents: readonly string[];
  }[];
  readonly repositoryUiConventions: readonly {
    readonly conventionKey: string;
    readonly authority: string;
    readonly observation: string;
    readonly evidencePaths: readonly string[];
  }[];
  readonly businessAndPolicyBoundaries: readonly {
    readonly boundaryKey: string;
    readonly category: string;
    readonly statement: string;
    readonly sourceRefs: readonly string[];
  }[];
  readonly assumptions: readonly {
    readonly assumptionKey: string;
    readonly statement: string;
    readonly impactIfWrong: string;
  }[];
  readonly unresolvedDecisions: readonly {
    readonly decisionKey: string;
    readonly blocking: boolean;
    readonly title: string;
    readonly question: string;
  }[];
  readonly disclosurePreview: {
    readonly containsCredentials: boolean;
    readonly safeForExternalManualTransfer: boolean;
    readonly transferNotice: string;
    readonly includedSections: readonly string[];
    readonly includedRevisions: readonly string[];
    readonly omittedItems: readonly string[];
  };
}

export function renderDesignBriefMarkdown(brief: EpicDesignBriefMarkdownInput): string {
  const { pinnedInputs } = brief;
  const lines: string[] = [
    `# External Design Brief: ${brief.title}`,
    '',
    `> **Portable Manual Handoff** — Take this brief to your external design tool (e.g., Claude Design, Google Stitch) and return a design package revision to Solutions Studio.`,
    '',
    `- **Brief Revision**: \`${brief.id}\` (rev ${brief.revisionNumber}, brief \`${brief.briefId}\`)`,
    `- **Product / Initiative**: \`${brief.productId}\` / \`${brief.initiativeId}\``,
    `- **Candidate**: \`${brief.candidateId}\``,
    `- **Status**: \`${brief.status}\``,
    `- **Approved Baseline**: \`${pinnedInputs.approvedBaselineId}\` (digest \`${pinnedInputs.approvedBaselineDigest}\`)`,
    ...(pinnedInputs.behavioralSpecRevisionId
      ? [
          `- **Behavioral Spec Revision**: \`${pinnedInputs.behavioralSpecRevisionId}\` (digest \`${pinnedInputs.behavioralSpecDigest ?? 'n/a'}\`)`
        ]
      : []),
    ...(pinnedInputs.architecturePolicyRef
      ? [
          `- **Architecture Policy**: \`${pinnedInputs.architecturePolicyRef.policyRevisionId}\` (digest \`${pinnedInputs.architecturePolicyRef.effectivePolicyDigest ?? pinnedInputs.architecturePolicyRef.policyDigest}\`)`
        ]
      : []),
    ...(pinnedInputs.architectureFoundationRevisionId
      ? [`- **Architecture Foundation**: \`${pinnedInputs.architectureFoundationRevisionId}\``]
      : []),
    ...(pinnedInputs.sharedSolutionDesignRevisionId
      ? [`- **Shared Solution Design**: \`${pinnedInputs.sharedSolutionDesignRevisionId}\``]
      : []),
    ...(pinnedInputs.repositorySnapshot
      ? [
          `- **Repository Snapshot**: \`${pinnedInputs.repositorySnapshot.repositoryId}\` / \`${pinnedInputs.repositorySnapshot.snapshotId}\` @ \`${pinnedInputs.repositorySnapshot.commitSha}\``
        ]
      : []),
    ...(pinnedInputs.productDesignSystem
      ? [
          `- **Product Design System**: \`${pinnedInputs.productDesignSystem.artifactId}\` rev ${pinnedInputs.productDesignSystem.revisionNumber} (\`${pinnedInputs.productDesignSystem.revisionId}\`, digest \`${pinnedInputs.productDesignSystem.manifestDigest}\`)`
        ]
      : []),
    ...(pinnedInputs.contextManifestId
      ? [
          `- **Context Manifest**: \`${pinnedInputs.contextManifestId}\` (hash \`${pinnedInputs.contextManifestHash ?? 'n/a'}\`)`
        ]
      : []),
    '',
    '## Summary',
    '',
    brief.summary,
    '',
    '## Actors & Permissions',
    '',
    ...(brief.actors.length > 0
      ? brief.actors.map(
          (a) =>
            `- **${a.label}** (\`${a.actorKey}\`): ${a.permissionsSummary} [reqs: ${a.sourceRequirementIds.join(', ') || 'none'}]`
        )
      : ['- None specified.']),
    '',
    '## User Journeys',
    '',
    ...(brief.journeys.length > 0
      ? brief.journeys.flatMap((j) => [
          `### ${j.title} (\`${j.journeyKey}\`)`,
          `- Actors: ${j.actors.join(', ') || 'unspecified'}`,
          `- Requirements: ${j.sourceRequirementIds.join(', ') || 'none'}`,
          ...j.steps.map((s, idx) => `${idx + 1}. ${s}`),
          ''
        ])
      : ['No user journeys specified.', '']),
    '## Screens & Routes',
    '',
    ...(brief.screensAndRoutes.length > 0
      ? brief.screensAndRoutes.map(
          (s) =>
            `- **${s.label}** (\`${s.screenKey}\`, route \`${s.route}\`): ${s.purpose} | actors: ${s.primaryActors.join(', ') || 'any'} | reqs: ${s.linkedRequirementIds.join(', ') || 'none'}`
        )
      : ['- No screens defined yet.']),
    '',
    '## Known States (Loading / Empty / Error / Success)',
    '',
    ...(brief.knownStates.length > 0
      ? brief.knownStates.map(
          (st) =>
            `- **${st.screenKey}** [\`${st.stateKind}\` / ${st.stateLabel}]: ${st.behaviorSummary}${st.recoveryOrCta ? ` (Recovery/CTA: ${st.recoveryOrCta})` : ''}`
        )
      : ['- All screens must explicitly define loading, empty, error, and success states.']),
    '',
    '## Interactions & Destructive Controls',
    '',
    ...(brief.interactions.length > 0
      ? brief.interactions.map(
          (i) =>
            `- **${i.interactionKey}** on \`${i.screenKey}\`: ${i.trigger} -> ${i.expectedOutcome} | destructive=${String(i.isDestructive)}${i.authorizationRule ? ` | auth: ${i.authorizationRule}` : ''}`
        )
      : ['- No explicit interactions enumerated.']),
    '',
    '## Responsive & Accessibility Expectations',
    '',
    '### Responsive Breakpoints',
    ...(brief.responsiveExpectations.length > 0
      ? brief.responsiveExpectations.map(
          (r) => `- **${r.breakpoint}** (${r.viewportRange}): ${r.layoutExpectation}`
        )
      : ['- Define mobile, tablet, and desktop responsive layouts.']),
    '',
    '### Accessibility Expectations',
    ...(brief.accessibilityExpectations.length > 0
      ? brief.accessibilityExpectations.map(
          (a) => `- **${a.standard}**: ${a.requirement} (Verify: ${a.verificationHint})`
        )
      : ['- WCAG 2.1 AA keyboard navigation, focus management, contrast, and semantic landmarks.']),
    '',
    '## Product Design System & Repository UI Constraints',
    '',
    '### Normative Design System & Policy Constraints',
    ...(brief.productDesignSystemConstraints.length > 0
      ? brief.productDesignSystemConstraints.map(
          (c) =>
            `- **${c.constraintKey}** (${c.source}): ${c.rule} [tokens/components: ${c.tokensOrComponents.join(', ') || 'none'}]`
        )
      : ['- No normative product design system constraints pinned.']),
    '',
    '### Observed Repository UI Conventions (Non-Normative)',
    ...(brief.repositoryUiConventions.length > 0
      ? brief.repositoryUiConventions.map(
          (c) =>
            `- **${c.conventionKey}** (\`${c.authority}\`): ${c.observation} [evidence: ${c.evidencePaths.join(', ') || 'none'}]`
        )
      : ['- No repository UI conventions observed.']),
    '',
    '## Business & Policy Boundaries',
    '',
    ...brief.businessAndPolicyBoundaries.map(
      (b) =>
        `- **${b.boundaryKey}** (${b.category}): ${b.statement} [refs: ${b.sourceRefs.join(', ') || 'none'}]`
    ),
    '',
    '## Assumptions & Unresolved Decisions',
    '',
    '### Assumptions',
    ...(brief.assumptions.length > 0
      ? brief.assumptions.map(
          (a) => `- **${a.assumptionKey}**: ${a.statement} (If wrong: ${a.impactIfWrong})`
        )
      : ['- None recorded.']),
    '',
    '### Unresolved Decisions',
    ...(brief.unresolvedDecisions.length > 0
      ? brief.unresolvedDecisions.map(
          (d) =>
            `- **${d.decisionKey}** (blocking=${String(d.blocking)}): ${d.title} — ${d.question}`
        )
      : ['- None open.']),
    '',
    '## Disclosure Preview (External Manual Transfer)',
    '',
    `- **Contains Credentials**: \`${String(brief.disclosurePreview.containsCredentials)}\``,
    `- **Safe for External Manual Transfer**: \`${String(brief.disclosurePreview.safeForExternalManualTransfer)}\``,
    `- **Notice**: ${brief.disclosurePreview.transferNotice}`,
    `- **Included Sections**: ${brief.disclosurePreview.includedSections.join(', ') || 'none'}`,
    `- **Included Revisions**: ${brief.disclosurePreview.includedRevisions.join(', ') || 'none'}`,
    `- **Omitted / Redacted Items**: ${brief.disclosurePreview.omittedItems.join(', ') || 'none'}`,
    '',
    '## Pinned Source Revisions',
    '',
    ...(pinnedInputs.pinnedSourceRevisions.length > 0
      ? pinnedInputs.pinnedSourceRevisions.map(
          (s) => `- \`${s.sourceId}\` @ \`${s.revisionId}\` (sha256 \`${s.contentHash}\`)`
        )
      : ['- None.'])
  ];

  return lines.join('\n');
}
