import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
import { buildStableExportMarker } from '../backlog/BacklogExportMapping.js';
import { sha256Hex } from '../roadmap/sha256.js';
import {
  formatExternalDesignLocatorRef,
  validateImmutableArtifactUri
} from './EpicHandoffDisclosure.js';
import { scanTextForSecrets } from './EpicHandoffPackageSecurity.js';
import { SdlcIssueRenderBlockedError } from './errors.js';
import {
  isPlaceholderContent,
  parseSdlcGitHubIssueMarkdown,
  validateParsedSdlcIssue
} from './SdlcDependencyParser.js';
import {
  computeRenderedSdlcIssueDigest,
  computeSdlcIssueSetPreviewDigest,
  SDLC_ISSUE_RENDERER_VERSION,
  type RenderedSdlcGitHubIssue,
  type SdlcGitHubIssueBlocker,
  type SdlcGitHubIssuePrivacyPreview,
  type SdlcGitHubIssueRenderInput,
  type SdlcGitHubIssueRenderMode,
  type SdlcGitHubIssueSetRenderResult,
  type SdlcPrerequisiteInput
} from './SdlcGitHubIssue.js';
import {
  escapeHtmlCommentJson,
  escapeMarkdownHeadingText,
  escapeMarkdownTableCell,
  findCrossRepoIssueRefs,
  renderSafeFencedBlock,
  sanitizeSingleLineMarkdown
} from './SdlcMarkdownEscaping.js';

const GIT_COMMIT_SHA_REGEX = /^[0-9a-f]{40}$/i;
const POSITIVE_INT_REGEX = /^[1-9]\d*$/;
const REPO_SLUG_REGEX = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

const FORBIDDEN_LOCAL_OR_MUTABLE_REF_PATTERNS: readonly RegExp[] = [
  /^file:\/\//i,
  /^data:/i,
  /^\.\.?\//,
  /^\/(?!\/)/,
  /^[a-zA-Z]:\\/,
  /\/(?:blob|raw|tree)\/(?:main|master|head|latest|develop)\b/i,
  /\/refs\/heads\//i,
  /(?:^|\/\/)(?:www\.)?(?:figma\.com|drive\.google\.com|docs\.google\.com|dropbox\.com|notion\.so|onedrive\.live\.com|sharepoint\.com)\b/i,
  /[?&](?:token|access_token|secret|sig|signature|auth)=/i
];

const BARE_INFINITIVE_FEATURE_REGEX =
  /^(verify|implement|enforce|ensure|manage|create|update|delete|view|track|handle|sync|render|validate|export|compile|reconcile|support|enable|build|run|test|check|provide|integrate|persist|expose|calculate|compute|display|show)\b/i;
const BARE_INFINITIVE_BENEFIT_REGEX =
  /^(ensure|verify|prevent|avoid|enable|support|maintain|reduce|improve)\b/i;

function formatUserStoryNarrative(narrative: {
  readonly role: string;
  readonly feature: string;
  readonly benefit: string;
}): string {
  const role = sanitizeSingleLineMarkdown(narrative.role);
  const rawFeature = sanitizeSingleLineMarkdown(narrative.feature).trim();
  const feature =
    !/^to\s+/i.test(rawFeature) && BARE_INFINITIVE_FEATURE_REGEX.test(rawFeature)
      ? `to ${rawFeature}`
      : rawFeature;
  const rawBenefit = sanitizeSingleLineMarkdown(narrative.benefit).trim();
  const benefit = BARE_INFINITIVE_BENEFIT_REGEX.test(rawBenefit)
    ? `I can ${rawBenefit}`
    : rawBenefit;
  return `**As a** ${role}, **I want** ${feature}, **so that** ${benefit}.`;
}

function normalizeProseForDedup(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

function filterPolicyChecksByLayerScope(
  checks: readonly string[],
  layerScope?: readonly string[]
): string[] {
  if (!layerScope || layerScope.length === 0) {
    return [...checks];
  }
  const scopeSet = new Set(layerScope.map((l) => l.toLowerCase()));
  const hasInfra = scopeSet.has('infrastructure');
  const hasPresentation = scopeSet.has('presentation');
  return checks.filter((chk) => {
    if (!hasInfra && /\b(adapter|http|rest|graphql|controller|route)\b/i.test(chk)) {
      return false;
    }
    if (!hasPresentation && /\b(ui|browser|playwright|e2e)\b/i.test(chk)) {
      return false;
    }
    return true;
  });
}

function isInaccessibleOrMutableReference(ref: string): boolean {
  const trimmed = ref.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('github://')) {
    const match = /^github:\/\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)@([0-9a-fA-F]{40})\/(.+)$/.exec(
      trimmed
    );
    return !match;
  }
  if (FORBIDDEN_LOCAL_OR_MUTABLE_REF_PATTERNS.some((p) => p.test(trimmed))) {
    return true;
  }
  if (trimmed.startsWith('https://')) {
    try {
      validateImmutableArtifactUri(trimmed);
      return false;
    } catch {
      return true;
    }
  }
  return true;
}

function isLightweightPolicy(profileKind?: string): boolean {
  return profileKind === 'lightweight-layered' || profileKind === 'lightweight-crud';
}

function isBrownfieldPolicy(profileKind?: string): boolean {
  return profileKind === 'preserve-existing' || profileKind === 'brownfield-delta';
}

export function stripSdlcProvenanceComment(body: string): string {
  const normalized = body.replace(/\r\n/g, '\n');
  return normalized.replace(
    /\n?<!--\s*solutions-studio-provenance:start[\s\S]*?solutions-studio-provenance:end\s*-->\s*$/i,
    ''
  );
}

export interface RenderSdlcGitHubIssueOptions {
  readonly mode?: SdlcGitHubIssueRenderMode;
  readonly targetContainer?: string;
}

export function renderSdlcGitHubIssue(
  input: SdlcGitHubIssueRenderInput,
  options: RenderSdlcGitHubIssueOptions = {}
): RenderedSdlcGitHubIssue {
  const mode: SdlcGitHubIssueRenderMode = options.mode ?? 'executable';
  const blockers: SdlcGitHubIssueBlocker[] = [];
  const { story, baseline, targetContainer, sdlcContext } = input;
  const rich = story.richSpecification;

  if (!REPO_SLUG_REGEX.test(targetContainer.trim())) {
    blockers.push({
      code: 'MISSING_REQUIRED_CONTEXT',
      message: `Invalid target repository container '${targetContainer}'; expected 'owner/repo'`
    });
  }

  if (!baseline?.id) {
    blockers.push({
      code: 'MISSING_REQUIRED_CONTEXT',
      message: 'Approved requirements baseline ID is required'
    });
  }

  const baselineDigest =
    sdlcContext.baselineDigest ??
    (baseline?.id
      ? sha256Hex(
          canonicalJsonStringify({
            id: baseline.id,
            requirementRevisions: [...baseline.requirementRevisions].sort((a, b) =>
              a.localeCompare(b)
            ),
            policyConstraintRevisions: [...baseline.policyConstraintRevisions].sort((a, b) =>
              a.localeCompare(b)
            )
          })
        )
      : 'missing');

  if (
    sdlcContext.targetMode === 'greenfield-planning-only' ||
    sdlcContext.targetMode === 'prospective-greenfield'
  ) {
    blockers.push({
      code: 'UNSEEDED_GREENFIELD_TARGET',
      message:
        'Greenfield target is not yet seeded and registered; seed repository and pin commit SHA before executable GitHub issue export'
    });
  } else if (
    sdlcContext.targetCommitSha !== undefined &&
    !GIT_COMMIT_SHA_REGEX.test(sdlcContext.targetCommitSha)
  ) {
    blockers.push({
      code: 'UNSEEDED_GREENFIELD_TARGET',
      message: `Target commit SHA '${sdlcContext.targetCommitSha}' is not a pinned 40-char hex SHA`
    });
  }

  if (!rich) {
    blockers.push({
      code: 'MISSING_REQUIRED_CONTEXT',
      message: `Story '${story.id}' is missing required richSpecification context for SDLC issue rendering`,
      refId: story.id
    });
  } else {
    if (isPlaceholderContent(rich.objective)) {
      blockers.push({
        code: 'GENERIC_OR_PLACEHOLDER_CONTENT',
        message: 'Story objective must be substantive and non-placeholder',
        refId: story.id
      });
    }
    if (rich.businessRules.length === 0 && input.requirements.length === 0) {
      blockers.push({
        code: 'MISSING_REQUIRED_CONTEXT',
        message: `Story '${story.id}' has no normative business rules or requirement revisions`,
        refId: story.id
      });
    }
  }

  // Verify declared requirement revisions are actually available
  const requirementsById = new Map(input.requirements.map((r) => [r.id, r]));
  const sortedReqIds = [...story.requirementRevisionIds].sort((a, b) => a.localeCompare(b));
  for (const reqId of sortedReqIds) {
    const req = requirementsById.get(reqId);
    if (!req || !req.statement?.trim()) {
      blockers.push({
        code: 'MISSING_REQUIRED_CONTEXT',
        message: `Required normative text for requirement revision '${reqId}' is unavailable`,
        refId: reqId
      });
    }
  }

  // Verify declared shared contracts have normative text and accessible immutable refs if any
  const sharedContractsByKey = new Map(
    (sdlcContext.sharedContracts ?? []).map((c) => [c.contractKey, c])
  );
  if (rich) {
    for (const ref of rich.sharedContractInputsOutputs) {
      const embedded = sharedContractsByKey.get(ref.contractKey);
      const normativeText = embedded?.normativeText ?? ref.normativeSummary;
      if (!normativeText || isPlaceholderContent(normativeText)) {
        blockers.push({
          code: 'MISSING_REQUIRED_CONTEXT',
          message: `Declared shared contract '${ref.contractKey}' is missing substantive normative text`,
          refId: ref.contractKey
        });
      }
      if (embedded?.immutableRef && isInaccessibleOrMutableReference(embedded.immutableRef)) {
        blockers.push({
          code: 'INACCESSIBLE_REQUIRED_REFERENCE',
          message: `Shared contract '${ref.contractKey}' references inaccessible or mutable locator '${embedded.immutableRef}'`,
          refId: ref.contractKey
        });
      }
    }
  }

  // Validate source provenance locators and approved excerpts
  const approvedExcerpts = [...(sdlcContext.approvedSourceExcerpts ?? [])].sort((a, b) =>
    a.id.localeCompare(b.id)
  );
  for (const excerpt of approvedExcerpts) {
    if (isInaccessibleOrMutableReference(excerpt.locator)) {
      blockers.push({
        code: 'INACCESSIBLE_REQUIRED_REFERENCE',
        message: `Approved source excerpt '${excerpt.id}' has inaccessible or local-only locator '${excerpt.locator}'`,
        refId: excerpt.id
      });
    }
  }

  // Validate prerequisites (immediate-only, same-repo, non-human, non-tracker)
  const excludedSeedIds = new Set(sdlcContext.excludedOperatorSeedTaskIds ?? []);
  const forbiddenIssueNumbers = new Set(sdlcContext.humanGateOrTrackerIssueNumbers ?? []);
  if (sdlcContext.trackingIssueNumber !== undefined) {
    forbiddenIssueNumbers.add(sdlcContext.trackingIssueNumber);
  }

  const sortedPrereqs = [...input.prerequisites].sort((a, b) => a.storyId.localeCompare(b.storyId));
  const mappedDependencyIssueNumbers: number[] = [];
  const unmappedPrerequisiteStoryIds: string[] = [];
  const validMappedPrereqs: Array<{
    readonly issueNumber: number;
    readonly prereq: SdlcPrerequisiteInput;
  }> = [];

  for (const prereq of sortedPrereqs) {
    if (excludedSeedIds.has(prereq.storyId)) {
      blockers.push({
        code: 'HUMAN_ONLY_PREREQUISITE_FORBIDDEN',
        message: `Human/operator seed task '${prereq.storyId}' must not appear in execution dependencies`,
        refId: prereq.storyId
      });
      continue;
    }

    if (prereq.isHumanGateOrTracker) {
      blockers.push({
        code: 'TRACKER_DEPENDENCY_FORBIDDEN',
        message: `Tracker or human-gate prerequisite '${prereq.storyId}' must not appear in execution dependencies`,
        refId: prereq.storyId
      });
      continue;
    }

    if (prereq.externalContainer && prereq.externalContainer !== targetContainer) {
      blockers.push({
        code: 'CROSS_REPO_DEPENDENCY_FORBIDDEN',
        message: `Cross-repository dependency '${prereq.externalContainer}' for '${prereq.storyId}' is forbidden in single-repo SDLC batch '${targetContainer}'`,
        refId: prereq.storyId
      });
      continue;
    }

    if (prereq.externalWorkItemId && findCrossRepoIssueRefs(prereq.externalWorkItemId).length > 0) {
      blockers.push({
        code: 'CROSS_REPO_DEPENDENCY_FORBIDDEN',
        message: `Cross-repository issue reference '${prereq.externalWorkItemId}' is forbidden`,
        refId: prereq.storyId
      });
      continue;
    }

    if (!prereq.externalWorkItemId || !POSITIVE_INT_REGEX.test(prereq.externalWorkItemId.trim())) {
      unmappedPrerequisiteStoryIds.push(prereq.storyId);
      blockers.push({
        code: 'UNMAPPED_PREREQUISITE_ISSUE',
        message: `Immediate prerequisite '${prereq.storyId}' has not been mapped to a positive GitHub issue number in '${targetContainer}'`,
        refId: prereq.storyId
      });
      continue;
    }

    const issueNum = Number.parseInt(prereq.externalWorkItemId.trim(), 10);
    if (forbiddenIssueNumbers.has(issueNum)) {
      blockers.push({
        code: 'TRACKER_DEPENDENCY_FORBIDDEN',
        message: `Prerequisite issue '#${issueNum}' is a tracking or human-gate issue and cannot be an execution dependency`,
        refId: String(issueNum)
      });
      continue;
    }

    if (!mappedDependencyIssueNumbers.includes(issueNum)) {
      mappedDependencyIssueNumbers.push(issueNum);
      validMappedPrereqs.push({ issueNumber: issueNum, prereq });
    }
  }

  mappedDependencyIssueNumbers.sort((a, b) => a - b);
  validMappedPrereqs.sort((a, b) => a.issueNumber - b.issueNumber);

  // Validate Architecture Context
  const archAc = rich?.architectureAc;
  const archCtx = sdlcContext.architectureContext;
  const hasArchitectureSection = Boolean(archAc || archCtx);
  if (archAc) {
    if (!archAc.policyRevisionId || !archAc.policyDigest) {
      blockers.push({
        code: 'MISSING_REQUIRED_ARCHITECTURE_CONTENT',
        message: 'Architecture-governed story is missing policyRevisionId or policyDigest',
        refId: story.id
      });
    }
    const hasNormativeRules =
      archAc.normativeRules.length > 0 || (archCtx?.brownfieldPreservationRules?.length ?? 0) > 0;
    if (!hasNormativeRules) {
      blockers.push({
        code: 'MISSING_REQUIRED_ARCHITECTURE_CONTENT',
        message:
          'Architecture-governed story must include concrete normative architecture rules, not generic guidance',
        refId: story.id
      });
    }
    for (const rule of archAc.normativeRules) {
      if (isPlaceholderContent(rule.normativeText)) {
        blockers.push({
          code: 'GENERIC_OR_PLACEHOLDER_CONTENT',
          message: `Generic or placeholder architecture rule '${rule.ruleKey}' is forbidden`,
          refId: rule.ruleKey
        });
      }
    }
    for (const ex of archCtx?.appliedExceptions ?? []) {
      if (ex.status.toUpperCase() !== 'APPROVED') {
        blockers.push({
          code: 'MISSING_REQUIRED_ARCHITECTURE_CONTENT',
          message: `Architecture exception '${ex.exceptionId}' is not APPROVED (status: ${ex.status})`,
          refId: ex.exceptionId
        });
      }
    }
  }

  // Validate Visual Context (strictly conditional on richSpecification.visualAc)
  const visualAc = rich?.visualAc;
  const hasVisualCriteria = Boolean(visualAc);
  const verifiedVisualRefs: string[] = [];
  const verificationsByPath = new Map(
    (sdlcContext.visualContext?.externalDesignVerifications ?? []).map((v) => [
      v.assetRelativePath,
      v
    ])
  );

  if (visualAc) {
    if (!visualAc.visualIntentContractRevisionId || !visualAc.visualIntentContractDigest) {
      blockers.push({
        code: 'MISSING_OR_UNVERIFIED_VISUAL_LOCATOR',
        message: 'UI story visualAc is missing visualIntentContractRevisionId or digest',
        refId: story.id
      });
    }
    for (const screen of visualAc.screenTargets) {
      for (const asset of screen.assetRefs) {
        if (/^data:/i.test(asset.locator)) {
          blockers.push({
            code: 'MISSING_OR_UNVERIFIED_VISUAL_LOCATOR',
            message: `Raw binary data: URI is forbidden for visual asset '${asset.assetRelativePath}'`,
            refId: asset.assetRelativePath
          });
          continue;
        }
        const verif = verificationsByPath.get(asset.assetRelativePath);
        if (!verif || verif.status !== 'verified' || !verif.target) {
          blockers.push({
            code: 'MISSING_OR_UNVERIFIED_VISUAL_LOCATOR',
            message: `Required visual asset '${asset.assetRelativePath}' is missing verified immutable external locator (status: ${verif?.status ?? 'missing'})`,
            refId: asset.assetRelativePath
          });
          continue;
        }
        if (verif.expectedContentHash !== asset.contentHash) {
          blockers.push({
            code: 'MISSING_OR_UNVERIFIED_VISUAL_LOCATOR',
            message: `Visual asset '${asset.assetRelativePath}' content hash mismatch`,
            refId: asset.assetRelativePath
          });
          continue;
        }
        const formattedRef = formatExternalDesignLocatorRef(verif.target);
        if (isInaccessibleOrMutableReference(formattedRef)) {
          blockers.push({
            code: 'INACCESSIBLE_REQUIRED_REFERENCE',
            message: `External visual locator '${formattedRef}' is inaccessible or mutable`,
            refId: asset.assetRelativePath
          });
          continue;
        }
        if (!verifiedVisualRefs.includes(formattedRef)) {
          verifiedVisualRefs.push(formattedRef);
        }
      }
    }
  }
  verifiedVisualRefs.sort((a, b) => a.localeCompare(b));

  // Build Canonical Sections
  const includedSections: string[] = [];
  const sectionBlocks: string[] = [];

  // 1. Objective
  includedSections.push('Objective');
  const objectiveText = rich?.objective
    ? sanitizeSingleLineMarkdown(rich.objective)
    : sanitizeSingleLineMarkdown(story.narrative.feature);
  sectionBlocks.push(['## Objective', '', objectiveText, ''].join('\n'));

  // 2. Depends On (immediate mapped implementation prerequisites only)
  includedSections.push('Depends On');
  const dependsOnLines: string[] = ['## Depends On', ''];
  if (validMappedPrereqs.length > 0) {
    for (const item of validMappedPrereqs) {
      const titlePart = item.prereq.title
        ? ` — ${sanitizeSingleLineMarkdown(item.prereq.title)}`
        : '';
      dependsOnLines.push(`- #${item.issueNumber}${titlePart}`);
    }
    if (mode === 'preview' && unmappedPrerequisiteStoryIds.length > 0) {
      for (const unmappedId of [...unmappedPrerequisiteStoryIds].sort((a, b) =>
        a.localeCompare(b)
      )) {
        dependsOnLines.push(
          `<!-- unmapped-prerequisite: ${sanitizeSingleLineMarkdown(unmappedId)} -->`
        );
      }
    }
  } else {
    dependsOnLines.push('None');
    if (mode === 'preview' && unmappedPrerequisiteStoryIds.length > 0) {
      for (const unmappedId of [...unmappedPrerequisiteStoryIds].sort((a, b) =>
        a.localeCompare(b)
      )) {
        dependsOnLines.push(
          `<!-- unmapped-prerequisite: ${sanitizeSingleLineMarkdown(unmappedId)} -->`
        );
      }
    }
  }
  dependsOnLines.push('');
  sectionBlocks.push(dependsOnLines.join('\n'));

  // 3. Context
  includedSections.push('Context');
  const contextLines: string[] = [
    '## Context',
    '',
    formatUserStoryNarrative(story.narrative),
    '',
    `- **Target Repository**: \`${escapeMarkdownHeadingText(targetContainer)}\``,
    `- **Pinned Commit SHA**: \`${sdlcContext.targetCommitSha ?? 'unpinned'}\``,
    `- **Baseline**: \`${baseline.id}\` (digest \`${baselineDigest}\`)`,
    `- **Story**: \`${story.id}\` (v${story.version ?? 1}, contentHash \`${input.storyContentHash}\`)`
  ];
  if (sdlcContext.candidateId) {
    contextLines.push(
      `- **Epic Candidate**: \`${sdlcContext.candidateId}\` (v${sdlcContext.candidateVersion ?? 1}, digest \`${sdlcContext.candidateDigest ?? 'n/a'}\`)`
    );
  }
  if (sdlcContext.handoffPackageDigest) {
    contextLines.push(`- **Handoff Package Digest**: \`${sdlcContext.handoffPackageDigest}\``);
  }
  if (sdlcContext.epicSummary) {
    contextLines.push(`- **Epic Summary**: ${sanitizeSingleLineMarkdown(sdlcContext.epicSummary)}`);
  }
  if (approvedExcerpts.length > 0) {
    contextLines.push('', '### Approved Source Disclosure Excerpts', '');
    for (const ex of approvedExcerpts) {
      contextLines.push(
        `- **${ex.id}** (\`${ex.sourceRevisionId}\`, locator \`${sanitizeSingleLineMarkdown(ex.locator)}\`, sha256 \`${ex.excerptHash}\`): ${sanitizeSingleLineMarkdown(ex.excerptText)}`
      );
    }
  }
  contextLines.push('');
  sectionBlocks.push(contextLines.join('\n'));

  // 4. Scope
  includedSections.push('Scope');
  const scopeLines: string[] = ['## Scope', ''];
  if (rich && rich.inScope.length > 0) {
    scopeLines.push('### In Scope', '');
    for (const item of rich.inScope) {
      scopeLines.push(`- ${sanitizeSingleLineMarkdown(item)}`);
    }
    scopeLines.push('');
  }
  scopeLines.push('### Normative Business Rules & Requirements', '');
  const renderedReqIds = new Set<string>();
  const renderedRuleByReqId = new Map<string, { ruleId: string; reqId: string }>();
  const renderedReqStatementsByReqId = new Map<string, string>();
  if (rich && rich.businessRules.length > 0) {
    const sortedRules = [...rich.businessRules].sort((a, b) => a.ruleId.localeCompare(b.ruleId));
    for (const rule of sortedRules) {
      if (isPlaceholderContent(rule.normativeText)) {
        blockers.push({
          code: 'GENERIC_OR_PLACEHOLDER_CONTENT',
          message: `Generic placeholder business rule '${rule.ruleId}' is forbidden: '${rule.normativeText}'`,
          refId: rule.ruleId
        });
      }
      const singleReqRef =
        rule.authorityKind === 'requirement-revision' && rule.sourceRefIds.length === 1
          ? requirementsById.get(rule.sourceRefIds[0]! as (typeof sortedReqIds)[number])
          : undefined;
      if (
        singleReqRef &&
        normalizeProseForDedup(rule.normativeText) ===
          normalizeProseForDedup(singleReqRef.statement)
      ) {
        const statusLabel = singleReqRef.reviewState === 'ACCEPTED' ? 'approved' : 'normative';
        scopeLines.push(
          `- **${sanitizeSingleLineMarkdown(rule.ruleId)}** (\`${singleReqRef.id}\` rev ${singleReqRef.revision}, ${statusLabel}): ${sanitizeSingleLineMarkdown(rule.normativeText)}`
        );
        renderedReqIds.add(singleReqRef.id);
        renderedRuleByReqId.set(singleReqRef.id, {
          ruleId: rule.ruleId,
          reqId: singleReqRef.id
        });
        renderedReqStatementsByReqId.set(
          singleReqRef.id,
          normalizeProseForDedup(singleReqRef.statement)
        );
      } else {
        scopeLines.push(
          `- **${sanitizeSingleLineMarkdown(rule.ruleId)}** (\`${rule.authorityKind}\`): ${sanitizeSingleLineMarkdown(rule.normativeText)} [refs: ${rule.sourceRefIds.join(', ')}]`
        );
      }
    }
  }
  for (const reqId of sortedReqIds) {
    if (renderedReqIds.has(reqId)) {
      continue;
    }
    const req = requirementsById.get(reqId);
    if (req) {
      const statusLabel = req.reviewState === 'ACCEPTED' ? 'approved' : 'normative';
      scopeLines.push(
        `- **${req.id}** (rev ${req.revision}, ${statusLabel}): ${sanitizeSingleLineMarkdown(req.statement)}`
      );
      renderedReqStatementsByReqId.set(req.id, normalizeProseForDedup(req.statement));
    }
  }
  if (rich && rich.nfrs.length > 0) {
    scopeLines.push('', '### Non-Functional Requirements', '');
    const sortedNfrs = [...rich.nfrs].sort((a, b) => a.nfrId.localeCompare(b.nfrId));
    for (const nfr of sortedNfrs) {
      scopeLines.push(
        `- **${sanitizeSingleLineMarkdown(nfr.nfrId)}** (\`${sanitizeSingleLineMarkdown(nfr.category)}\`): ${sanitizeSingleLineMarkdown(nfr.normativeText)} (Target: ${sanitizeSingleLineMarkdown(nfr.measurableTarget)})`
      );
    }
  }
  if (story.scenarios.length > 0) {
    scopeLines.push('', '### Scenarios', '');
    for (const sc of story.scenarios) {
      const stepsText = sc.steps.map((st) => `${st.keyword} ${st.text}`).join('\n');
      scopeLines.push(
        `#### ${escapeMarkdownHeadingText(sc.title)}`,
        '',
        renderSafeFencedBlock('gherkin', stepsText),
        ''
      );
    }
  }
  scopeLines.push('');
  sectionBlocks.push(scopeLines.join('\n'));

  // 5. Architecture & Contracts (when applicable)
  if (hasArchitectureSection || (rich?.sharedContractInputsOutputs.length ?? 0) > 0) {
    includedSections.push('Architecture & Contracts');
    const archLines: string[] = ['## Architecture & Contracts', ''];
    const profileKind = archCtx?.policyProfileKind;
    const lightweight = isLightweightPolicy(profileKind);
    const brownfield = isBrownfieldPolicy(profileKind);

    if (archAc || archCtx) {
      if (archCtx?.policyId || archAc?.policyRevisionId) {
        archLines.push(
          `- **Architecture Policy**: \`${archCtx?.policyId ?? 'policy'}\` / revision \`${archAc?.policyRevisionId ?? archCtx?.policyRevisionId}\` (rev ${archCtx?.policyRevisionNumber ?? 1}, profile \`${profileKind ?? 'standard'}\`, digest \`${archAc?.policyDigest ?? archCtx?.policyDigest ?? 'n/a'}\`)`
        );
      }
      if (archCtx?.effectivePolicyDigest) {
        archLines.push(`- **Effective Policy Digest**: \`${archCtx.effectivePolicyDigest}\``);
      }
      if (archAc?.architectureFoundationRevisionId || archCtx?.architectureFoundationRevisionId) {
        archLines.push(
          `- **Architecture Foundation**: \`${archAc?.architectureFoundationRevisionId ?? archCtx?.architectureFoundationRevisionId}\` (digest \`${archAc?.architectureFoundationContentDigest ?? archCtx?.architectureFoundationContentDigest ?? 'n/a'}\`)`
        );
      }
      if (!lightweight && !brownfield) {
        if (archCtx?.modelingProfile) {
          archLines.push(
            `- **Modeling Profile**: \`${archCtx.modelingProfile}\`${archCtx.domainModelingStyle ? ` (\`${archCtx.domainModelingStyle}\`)` : ''}`
          );
        }
        if (archAc?.boundedContextKey) {
          archLines.push(`- **Bounded Context Ownership**: \`${archAc.boundedContextKey}\``);
        }
      }
      if (archAc && archAc.layerScope.length > 0) {
        archLines.push(`- **Layer Scope**: ${archAc.layerScope.join(', ')}`);
      }
      if (archCtx?.dependencyDirectionSummary) {
        archLines.push(
          `- **Dependency Direction**: ${sanitizeSingleLineMarkdown(archCtx.dependencyDirectionSummary)}`
        );
      }
      if (archCtx?.allowedDirections && archCtx.allowedDirections.length > 0) {
        archLines.push(
          `- **Allowed Dependency Directions**: ${archCtx.allowedDirections.map(sanitizeSingleLineMarkdown).join('; ')}`
        );
      }
      if (archCtx?.forbiddenDirections && archCtx.forbiddenDirections.length > 0) {
        archLines.push(
          `- **Forbidden Dependency Directions**: ${archCtx.forbiddenDirections.map(sanitizeSingleLineMarkdown).join('; ')}`
        );
      }
      if (archCtx?.domainPuritySummary) {
        archLines.push(
          `- **Domain Purity**: ${sanitizeSingleLineMarkdown(archCtx.domainPuritySummary)}`
        );
      }
      if (archAc && archAc.allowedInteractionContractKeys.length > 0) {
        archLines.push(
          `- **Allowed Cross-Context Interaction Contracts**: ${archAc.allowedInteractionContractKeys.join(', ')}`
        );
      }
      if (archCtx?.brownfieldPreservationRules && archCtx.brownfieldPreservationRules.length > 0) {
        archLines.push('', '### Existing Architecture Preservation & Delta Rules', '');
        for (const pRule of archCtx.brownfieldPreservationRules) {
          archLines.push(`- ${sanitizeSingleLineMarkdown(pRule)}`);
        }
      }

      const effectiveLayers = new Set<string>(archAc?.layerScope ?? []);
      if (visualAc) {
        effectiveLayers.add('presentation');
      }
      const mergedStackConstraints: Array<{
        readonly category: string;
        readonly selection: string;
        readonly constraintText: string;
        readonly applicableLayers: readonly string[];
      }> = [];
      const seenStackKeys = new Set<string>();
      for (const sc of [
        ...(archAc?.stackConstraints ?? []),
        ...(archCtx?.stackConstraints ?? [])
      ]) {
        const key = `${sc.category.toLowerCase()}::${sc.selection.toLowerCase()}`;
        if (seenStackKeys.has(key)) continue;
        if (
          effectiveLayers.size === 0 ||
          sc.applicableLayers.length === 0 ||
          sc.applicableLayers.some((l) => effectiveLayers.has(l))
        ) {
          seenStackKeys.add(key);
          mergedStackConstraints.push(sc);
        }
      }
      if (mergedStackConstraints.length > 0) {
        archLines.push('', '### Applicable Technology & Entrypoint Constraints', '');
        const sortedStack = [...mergedStackConstraints].sort((a, b) =>
          `${a.category}:${a.selection}`.localeCompare(`${b.category}:${b.selection}`)
        );
        for (const sc of sortedStack) {
          archLines.push(
            `- **${sanitizeSingleLineMarkdown(sc.category)}: ${sanitizeSingleLineMarkdown(sc.selection)}**: ${sanitizeSingleLineMarkdown(sc.constraintText)}`
          );
        }
      }

      if (archAc && archAc.normativeRules.length > 0) {
        archLines.push('', '### Normative Architecture Rules', '');
        const sortedArchRules = [...archAc.normativeRules].sort((a, b) =>
          a.ruleKey.localeCompare(b.ruleKey)
        );
        for (const rule of sortedArchRules) {
          archLines.push(
            `- **${sanitizeSingleLineMarkdown(rule.ruleKey)}**: ${sanitizeSingleLineMarkdown(rule.normativeText)} (Verify: ${sanitizeSingleLineMarkdown(rule.verificationMechanism)})`
          );
        }
      }
      if (archCtx?.relevantAdrs && archCtx.relevantAdrs.length > 0) {
        archLines.push('', '### Applicable Architecture Decisions (ADRs)', '');
        const sortedAdrs = [...archCtx.relevantAdrs].sort((a, b) =>
          a.adrKey.localeCompare(b.adrKey)
        );
        for (const adr of sortedAdrs) {
          archLines.push(
            `- **${sanitizeSingleLineMarkdown(adr.adrKey)} — ${sanitizeSingleLineMarkdown(adr.title)}**: Decision: ${sanitizeSingleLineMarkdown(adr.decision)} | Consequences: ${sanitizeSingleLineMarkdown(adr.consequences)}`
          );
        }
      }
      if (archCtx?.appliedExceptions && archCtx.appliedExceptions.length > 0) {
        archLines.push('', '### Approved Architecture Exceptions', '');
        const sortedEx = [...archCtx.appliedExceptions].sort((a, b) =>
          a.exceptionId.localeCompare(b.exceptionId)
        );
        for (const ex of sortedEx) {
          archLines.push(
            `- **${ex.exceptionId}** (digest \`${ex.exceptionDigest}\`, rules \`${ex.ruleKeys.join(', ')}\`, expires \`${ex.expiresAt ?? 'none'}\`): ${sanitizeSingleLineMarkdown(ex.rationale)}`
          );
        }
      }
    }

    if (rich && rich.sharedContractInputsOutputs.length > 0) {
      archLines.push('', '### Shared Integration Contracts', '');
      const sortedContracts = [...rich.sharedContractInputsOutputs].sort((a, b) =>
        a.contractKey.localeCompare(b.contractKey)
      );
      for (const sc of sortedContracts) {
        const embedded = sharedContractsByKey.get(sc.contractKey);
        const text = embedded?.normativeText ?? sc.normativeSummary;
        const refSuffix = embedded?.immutableRef
          ? ` (Ref: \`${embedded.immutableRef}\`${embedded.sha256 ? `, sha256 \`${embedded.sha256}\`` : ''})`
          : '';
        archLines.push(
          `- **${sanitizeSingleLineMarkdown(sc.contractKey)}** (\`${sc.direction}\`): ${sanitizeSingleLineMarkdown(text)}${refSuffix}`
        );
      }
    }
    archLines.push('');
    sectionBlocks.push(archLines.join('\n'));
  }

  // 6. Visual Design & UI Criteria (STRICTLY CONDITIONAL on visualAc)
  if (visualAc) {
    includedSections.push('Visual Design & UI Criteria');
    const visLines: string[] = [
      '## Visual Design & UI Criteria',
      '',
      '> **Authority Disclaimer**: Visual intent governs approved presentation only and is never independent business authority.',
      '',
      `- **Visual Intent Contract**: \`${visualAc.visualIntentContractRevisionId}\` (digest \`${visualAc.visualIntentContractDigest}\`)`
    ];
    if (visualAc.productDesignSystemRevisionId) {
      visLines.push(
        `- **Product Design System**: \`${visualAc.productDesignSystemRevisionId}\` (digest \`${visualAc.productDesignSystemDigest ?? 'n/a'}\`)`
      );
    }
    if (visualAc.initiativeDesignPackageRevisionId) {
      visLines.push(
        `- **Initiative Design Package**: \`${visualAc.initiativeDesignPackageRevisionId}\` (digest \`${visualAc.initiativeDesignPackageDigest ?? 'n/a'}\`)`
      );
    }
    visLines.push('', '### Screen, State & Viewport Targets', '');
    const sortedScreens = [...visualAc.screenTargets].sort((a, b) =>
      a.screenId.localeCompare(b.screenId)
    );
    for (const screen of sortedScreens) {
      visLines.push(
        `- **${sanitizeSingleLineMarkdown(screen.screenId)}** (route \`${sanitizeSingleLineMarkdown(screen.route)}\`, viewports: ${screen.viewports.join(', ')}, states: ${screen.states.join(', ')})`
      );
      const sortedAssets = [...screen.assetRefs].sort((a, b) =>
        a.assetRelativePath.localeCompare(b.assetRelativePath)
      );
      for (const asset of sortedAssets) {
        const verif = verificationsByPath.get(asset.assetRelativePath);
        const locatorDisplay = verif?.target
          ? formatExternalDesignLocatorRef(verif.target)
          : asset.locator;
        visLines.push(
          `  - Artifact \`${sanitizeSingleLineMarkdown(asset.assetRelativePath)}\`: locator \`${sanitizeSingleLineMarkdown(locatorDisplay)}\` | sha256 \`${asset.contentHash}\``
        );
      }
    }
    visLines.push('', '### Normative Component, Token & Reference-Only Markup Rules', '');
    visLines.push(
      `- **Reference-Only HTML/CSS Rule**: ${sanitizeSingleLineMarkdown(sdlcContext.visualContext?.referenceOnlyHtmlCssNotice ?? 'Generated HTML/CSS artifacts are reference-only and are not mandatory production markup; reuse existing product components and design tokens.')}`
    );
    for (const rule of visualAc.componentAndTokenReuse) {
      visLines.push(`- ${sanitizeSingleLineMarkdown(rule)}`);
    }
    if (
      visualAc.responsiveExpectations.length > 0 ||
      visualAc.interactionExpectations.length > 0 ||
      visualAc.accessibilityExpectations.length > 0
    ) {
      visLines.push('', '### Responsive, Interaction & Accessibility Expectations', '');
      for (const r of visualAc.responsiveExpectations) {
        visLines.push(`- **Responsive**: ${sanitizeSingleLineMarkdown(r)}`);
      }
      for (const i of visualAc.interactionExpectations) {
        visLines.push(`- **Interaction**: ${sanitizeSingleLineMarkdown(i)}`);
      }
      for (const a of visualAc.accessibilityExpectations) {
        visLines.push(`- **Accessibility**: ${sanitizeSingleLineMarkdown(a)}`);
      }
    }
    visLines.push('');
    sectionBlocks.push(visLines.join('\n'));
  }

  // 7. Acceptance Criteria
  includedSections.push('Acceptance Criteria');
  const acItems: string[] = [];
  const sharedVerificationMethods: string[] = [];
  const sharedVerificationKeySet = new Set<string>();
  if (rich && rich.behavioralAc.length > 0) {
    const verifyMethodCounts = new Map<string, { raw: string; count: number }>();
    for (const ac of rich.behavioralAc) {
      const norm = normalizeProseForDedup(ac.verificationMethod);
      if (norm) {
        const existing = verifyMethodCounts.get(norm);
        if (existing) {
          existing.count += 1;
        } else {
          verifyMethodCounts.set(norm, { raw: ac.verificationMethod, count: 1 });
        }
      }
    }
    for (const [norm, entry] of verifyMethodCounts.entries()) {
      if (entry.count >= 2) {
        sharedVerificationKeySet.add(norm);
        sharedVerificationMethods.push(entry.raw);
      }
    }

    const sortedBehavioral = [...rich.behavioralAc].sort((a, b) => a.acId.localeCompare(b.acId));
    for (const ac of sortedBehavioral) {
      if (isPlaceholderContent(ac.statement)) {
        blockers.push({
          code: 'GENERIC_OR_PLACEHOLDER_CONTENT',
          message: `Generic placeholder acceptance criterion '${ac.acId}' is forbidden: '${ac.statement}'`,
          refId: ac.acId
        });
      }
      const singleReqId =
        ac.requirementRevisionIds.length === 1 ? ac.requirementRevisionIds[0] : undefined;
      const renderedReqNorm = singleReqId
        ? renderedReqStatementsByReqId.get(singleReqId)
        : undefined;
      let statementText = sanitizeSingleLineMarkdown(ac.statement);
      if (
        singleReqId &&
        renderedReqNorm &&
        normalizeProseForDedup(ac.statement) === renderedReqNorm
      ) {
        const merged = renderedRuleByReqId.get(singleReqId);
        const refLabel = merged
          ? `\`${merged.reqId}\` / \`${merged.ruleId}\``
          : `\`${singleReqId}\``;
        statementText = `Satisfies normative requirement ${refLabel} as specified in Scope above.`;
      }
      const normVerify = normalizeProseForDedup(ac.verificationMethod);
      const verifySuffix = sharedVerificationKeySet.has(normVerify)
        ? ''
        : ` (Verify: ${sanitizeSingleLineMarkdown(ac.verificationMethod)})`;
      acItems.push(`**${sanitizeSingleLineMarkdown(ac.acId)}**: ${statementText}${verifySuffix}`);
    }
  }
  if (archAc) {
    for (const rule of [...archAc.normativeRules].sort((a, b) =>
      a.ruleKey.localeCompare(b.ruleKey)
    )) {
      acItems.push(
        `**Arch ${sanitizeSingleLineMarkdown(rule.ruleKey)}**: ${sanitizeSingleLineMarkdown(rule.normativeText)} (Verify: ${sanitizeSingleLineMarkdown(rule.verificationMechanism)})`
      );
    }
  }
  if (visualAc) {
    for (const chk of [...visualAc.visualVerificationChecks].sort((a, b) =>
      a.checkId.localeCompare(b.checkId)
    )) {
      acItems.push(
        `**Visual ${sanitizeSingleLineMarkdown(chk.checkId)}** (\`${chk.kind}\`): ${sanitizeSingleLineMarkdown(chk.target)} — ${sanitizeSingleLineMarkdown(chk.expectation)}`
      );
    }
  }
  if (sdlcContext.isFinalIntegrationStory) {
    for (const outcome of sdlcContext.acceptanceContractOutcomes ?? []) {
      acItems.push(
        `**Epic Outcome ${sanitizeSingleLineMarkdown(outcome.outcomeId)} (${sanitizeSingleLineMarkdown(outcome.title)})**: ${sanitizeSingleLineMarkdown(outcome.measurableTarget)} (Verify: ${sanitizeSingleLineMarkdown(outcome.verificationMethod)})`
      );
    }
    for (const journey of sdlcContext.acceptanceContractJourneys ?? []) {
      acItems.push(
        `**E2E Journey ${sanitizeSingleLineMarkdown(journey.journeyId)} (${sanitizeSingleLineMarkdown(journey.title)})**: ${sanitizeSingleLineMarkdown(journey.expectedEndToEndOutcome)} (Verify: ${sanitizeSingleLineMarkdown(journey.verificationMethod)})`
      );
    }
  }
  if (acItems.length === 0) {
    for (const ac of story.acceptanceCriteria) {
      if (isPlaceholderContent(ac)) {
        blockers.push({
          code: 'GENERIC_OR_PLACEHOLDER_CONTENT',
          message: `Generic placeholder acceptance criterion is forbidden: '${ac}'`,
          refId: story.id
        });
      }
      acItems.push(sanitizeSingleLineMarkdown(ac));
    }
  }
  const acLines = ['## Acceptance Criteria', '', ...acItems.map((item) => `- [ ] ${item}`), ''];
  sectionBlocks.push(acLines.join('\n'));

  // 8. Negative & Error Cases
  includedSections.push('Negative & Error Cases');
  const negLines: string[] = ['## Negative & Error Cases', ''];
  if (rich && rich.negativeCases.length > 0) {
    const sortedNeg = [...rich.negativeCases].sort((a, b) => a.caseId.localeCompare(b.caseId));
    for (const nc of sortedNeg) {
      if (nc.category === 'not-applicable') {
        negLines.push(
          `- **${sanitizeSingleLineMarkdown(nc.caseId)}** (\`not-applicable\`): ${sanitizeSingleLineMarkdown(nc.expectedOutcome)}`
        );
      } else {
        negLines.push(
          `- **${sanitizeSingleLineMarkdown(nc.caseId)}** (\`${nc.category}\`): Trigger: ${sanitizeSingleLineMarkdown(nc.trigger)} -> Expected: ${sanitizeSingleLineMarkdown(nc.expectedOutcome)}`
        );
      }
    }
  } else {
    negLines.push(
      '- Unauthorized or out-of-scope requests must fail closed without mutating state.'
    );
  }
  negLines.push('');
  sectionBlocks.push(negLines.join('\n'));

  // 9. Validation
  includedSections.push('Validation');
  const valLines: string[] = ['## Validation', ''];
  for (const sharedMethod of sharedVerificationMethods) {
    valLines.push(
      `- **Shared Acceptance Verification**: ${sanitizeSingleLineMarkdown(sharedMethod)}`
    );
  }
  if (archAc && archAc.verificationCommandsOrTests.length > 0) {
    for (const cmd of archAc.verificationCommandsOrTests) {
      valLines.push(
        `- **[${cmd.kind}]** \`${sanitizeSingleLineMarkdown(cmd.target)}\`: ${sanitizeSingleLineMarkdown(cmd.description)}`
      );
    }
  }
  if (archCtx?.requiredChecks && archCtx.requiredChecks.length > 0) {
    const scopedChecks = filterPolicyChecksByLayerScope(archCtx.requiredChecks, archAc?.layerScope);
    for (const chk of scopedChecks) {
      valLines.push(`- **Policy Check**: ${sanitizeSingleLineMarkdown(chk)}`);
    }
  }
  valLines.push(
    '- **Repository Quality Gates**: Run typecheck, lint, boundary checks, and focused unit/adapter/integration tests with fixtures; never simulate real human approval or mutate real downstream repositories.',
    ''
  );
  sectionBlocks.push(valLines.join('\n'));

  // 10. Explicitly Out of Scope
  includedSections.push('Explicitly Out of Scope');
  const oosLines: string[] = ['## Explicitly Out of Scope', ''];
  if (rich && rich.outOfScope.length > 0) {
    for (const item of rich.outOfScope) {
      oosLines.push(`- ${sanitizeSingleLineMarkdown(item)}`);
    }
  }
  oosLines.push(
    '- Manual operator repository seed/bootstrap tasks, human pilot sign-off, and direct SDLC runtime control remain separate.',
    ''
  );
  sectionBlocks.push(oosLines.join('\n'));

  // 11. Exit Gate
  includedSections.push('Exit Gate');
  sectionBlocks.push(
    [
      '## Exit Gate',
      '',
      sdlcContext.isFinalIntegrationStory
        ? '- All implementation prerequisites and end-to-end epic acceptance contract journeys pass automated verification with fixture evidence; any real human pilot or sign-off action remains explicitly unclaimed.'
        : '- All listed acceptance criteria, negative cases, and applicable architecture/visual verification checks pass in automated tests; any real human approval or pilot action remains explicitly unclaimed.',
      ''
    ].join('\n')
  );

  // 12. Tracking (strictly non-dependency)
  if (sdlcContext.trackingIssueNumber !== undefined || sdlcContext.initiativeId) {
    includedSections.push('Tracking');
    const trackingParts: string[] = ['## Tracking', ''];
    if (sdlcContext.trackingIssueNumber !== undefined) {
      trackingParts.push(
        `Tracking issue #${sdlcContext.trackingIssueNumber} (not an execution dependency).`
      );
    }
    if (sdlcContext.initiativeId) {
      trackingParts.push(
        `Initiative \`${sanitizeSingleLineMarkdown(sdlcContext.initiativeId)}\` (not an execution dependency).`
      );
    }
    trackingParts.push('');
    sectionBlocks.push(trackingParts.join('\n'));
  }

  // 13. Provenance & Lineage
  includedSections.push('Provenance & Lineage');
  const provenanceTable = [
    '## Provenance & Lineage',
    '',
    '| Attribute | Value |',
    '| :--- | :--- |',
    `| **Renderer Version** | \`${SDLC_ISSUE_RENDERER_VERSION}\` |`,
    `| **Story ID** | \`${escapeMarkdownTableCell(story.id)}\` |`,
    `| **Baseline ID** | \`${escapeMarkdownTableCell(baseline.id)}\` |`,
    `| **Baseline Digest** | \`${escapeMarkdownTableCell(baselineDigest)}\` |`,
    `| **Candidate ID** | \`${escapeMarkdownTableCell(sdlcContext.candidateId ?? 'n/a')}\` |`,
    `| **Candidate Digest** | \`${escapeMarkdownTableCell(sdlcContext.candidateDigest ?? 'n/a')}\` |`,
    `| **Target Repository** | \`${escapeMarkdownTableCell(targetContainer)}\` |`,
    `| **Pinned Commit SHA** | \`${escapeMarkdownTableCell(sdlcContext.targetCommitSha ?? 'unpinned')}\` |`,
    `| **Policy Revision** | \`${escapeMarkdownTableCell(archAc?.policyRevisionId ?? archCtx?.policyRevisionId ?? 'none')}\` |`,
    `| **Policy Digest** | \`${escapeMarkdownTableCell(archAc?.policyDigest ?? archCtx?.policyDigest ?? 'none')}\` |`,
    `| **Story Content Hash** | \`${escapeMarkdownTableCell(input.storyContentHash)}\` |`,
    ''
  ].join('\n');

  const title = `[${story.id}] ${escapeMarkdownHeadingText(story.title)}`;
  const bodyWithoutProvenance = [...sectionBlocks, provenanceTable].join('\n');

  const renderedContentHash = computeRenderedSdlcIssueDigest({
    rendererVersion: SDLC_ISSUE_RENDERER_VERSION,
    storyId: story.id,
    targetContainer,
    title,
    canonicalBodyWithoutHash: bodyWithoutProvenance
  });

  const exportMarker =
    sdlcContext.exportMarker ??
    (sdlcContext.productId && sdlcContext.initiativeId
      ? buildStableExportMarker({
          productId: sdlcContext.productId,
          initiativeId: sdlcContext.initiativeId,
          storyId: story.id
        })
      : null);

  const machineProvenance = {
    rendererVersion: SDLC_ISSUE_RENDERER_VERSION,
    storyId: story.id,
    storyVersion: story.version ?? 1,
    baselineId: baseline.id,
    baselineDigest,
    candidateId: sdlcContext.candidateId ?? null,
    candidateVersion: sdlcContext.candidateVersion ?? null,
    candidateDigest: sdlcContext.candidateDigest ?? null,
    handoffPackageDigest: sdlcContext.handoffPackageDigest ?? null,
    targetContainer,
    targetCommitSha: sdlcContext.targetCommitSha ?? null,
    seedEvidenceId: sdlcContext.seedEvidenceId ?? null,
    seedEvidenceDigest: sdlcContext.seedEvidenceDigest ?? null,
    exportMarker,
    exportVersion: sdlcContext.exportVersion ?? null,
    policyRevisionId: archAc?.policyRevisionId ?? archCtx?.policyRevisionId ?? null,
    policyDigest: archAc?.policyDigest ?? archCtx?.policyDigest ?? null,
    architectureFoundationRevisionId:
      archAc?.architectureFoundationRevisionId ?? archCtx?.architectureFoundationRevisionId ?? null,
    visualIntentContractRevisionId: visualAc?.visualIntentContractRevisionId ?? null,
    visualIntentContractDigest: visualAc?.visualIntentContractDigest ?? null,
    mappedDependencyIssueNumbers,
    storyContentHash: input.storyContentHash,
    renderedContentHash
  };

  const provenanceComment = [
    '<!-- solutions-studio-provenance:start',
    escapeHtmlCommentJson(JSON.stringify(machineProvenance, null, 2)),
    'solutions-studio-provenance:end -->'
  ].join('\n');

  const fullBody = `${bodyWithoutProvenance}\n${provenanceComment}\n`;

  // Secret scan
  const secretFindings = [
    ...scanTextForSecrets(title, `story:${story.id}:title`),
    ...scanTextForSecrets(fullBody, `story:${story.id}:body`)
  ];
  for (const finding of secretFindings) {
    blockers.push({
      code: 'SENSITIVE_DATA_DETECTED',
      message: `${finding.message} (${finding.patternKey}) at ${finding.location}`,
      refId: finding.patternKey
    });
  }

  // Self-check with SDLC dependency & structure parser
  const parsed = parseSdlcGitHubIssueMarkdown(fullBody);
  const validation = validateParsedSdlcIssue(parsed, {
    requireVisualSection: hasVisualCriteria,
    forbiddenIssueNumbers: [...forbiddenIssueNumbers],
    requireValidProvenance: true
  });
  if (!validation.isValid) {
    for (const err of validation.errors) {
      blockers.push({
        code: 'SDLC_PARSER_VALIDATION_FAILED',
        message: err,
        refId: story.id
      });
    }
  }

  if (mode === 'executable' && blockers.length > 0) {
    throw new SdlcIssueRenderBlockedError(
      story.id,
      blockers.map((b) => b.code),
      blockers.map((b) => b.message),
      blockers
    );
  }

  const sourceProvenanceRefs = sdlcContext.sourceProvenanceRefs ?? [];
  const privacyPreview: SdlcGitHubIssuePrivacyPreview = {
    includedSections,
    approvedSourceExcerptIds: approvedExcerpts.map((e) => e.id),
    sourceProvenanceIds: sourceProvenanceRefs.map((s) => s.sourceRevisionId),
    verifiedExternalDesignRefs: verifiedVisualRefs,
    excludedRawPrivateSourcesCount: sourceProvenanceRefs.length,
    secretFindings
  };

  return {
    rendererVersion: SDLC_ISSUE_RENDERER_VERSION,
    storyId: story.id,
    title,
    body: fullBody,
    renderedContentHash,
    targetContainer,
    mappedDependencyIssueNumbers,
    unmappedPrerequisiteStoryIds,
    hasVisualCriteria,
    isRenderableForExport: blockers.length === 0,
    blockers,
    privacyPreview
  };
}

export function renderSdlcGitHubIssueSet(
  inputs: readonly SdlcGitHubIssueRenderInput[],
  options: RenderSdlcGitHubIssueOptions = {}
): SdlcGitHubIssueSetRenderResult {
  const issues = inputs.map((input) => renderSdlcGitHubIssue(input, options));
  const allBlockers = issues.flatMap((i) => i.blockers);
  const isRenderableForExport = issues.length > 0 && allBlockers.length === 0;
  const targetContainer = inputs[0]?.targetContainer ?? options.targetContainer ?? '';
  const disclosurePreviewDigest = computeSdlcIssueSetPreviewDigest({
    targetContainer,
    isRenderableForExport,
    issues: issues.map((i) => ({
      storyId: i.storyId,
      renderedContentHash: i.renderedContentHash,
      blockers: i.blockers
    }))
  });

  return {
    rendererVersion: SDLC_ISSUE_RENDERER_VERSION,
    targetContainer,
    isRenderableForExport,
    disclosurePreviewDigest,
    issues,
    blockers: allBlockers
  };
}
