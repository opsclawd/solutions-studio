import {
  hasGroundedPlannedEvidence,
  hasObservedImplementationEvidence,
  IMPLEMENTATION_FILE_CATEGORIES,
  type AlignmentConfidenceLevel,
  type AlignmentDisagreement,
  type AlignmentEvidenceCitation,
  type AlignmentSnapshotAvailability,
  type DeterministicTrackerMatch,
  type FeatureAlignmentClassification,
  type RepositoryContextSnapshot,
  type SnapshotCollectedFile,
  type SnapshotTrackerItem,
  type TrackerOverlapDetectionSource,
  type TrackerOverlapKind
} from '@solutions-studio/domain';
import {
  ProposedAlignmentBatchDtoSchema,
  type ProposedAlignmentBatchDto,
  type ProposedFeatureAlignmentDto
} from '@solutions-studio/contracts';
import { MalformedAlignmentOutputError } from './CapabilityAlignmentErrors.js';

export const CAPABILITY_BACKLOG_ALIGNMENT_PROMPT_MARKER = 'CAPABILITY_BACKLOG_ALIGNMENT_V1';

const IMPLEMENTATION_CATEGORY_SET = new Set(IMPLEMENTATION_FILE_CATEGORIES);

export interface AlignmentFeaturePromptInput {
  readonly featureId: string;
  readonly title: string;
  readonly conciseOutcome: string;
  readonly targetUsers: readonly string[];
  readonly deterministicMatches: readonly DeterministicTrackerMatch[];
}

export function buildCapabilityAlignmentPrompt(input: {
  readonly snapshot: RepositoryContextSnapshot;
  readonly snapshotAvailability: AlignmentSnapshotAvailability;
  readonly features: readonly AlignmentFeaturePromptInput[];
}): string {
  const capabilitySummary =
    input.snapshot.capabilityMap.entries.length > 0
      ? input.snapshot.capabilityMap.entries
          .slice(0, 60)
          .map(
            (e) =>
              `- [${e.id}] (${e.classification}) ${e.name}: ${e.summary} [citations: ${e.citations
                .map((c) =>
                  c.kind === 'file' ? `${c.path}(${c.fileCategory})` : `${c.kind}#${c.number}`
                )
                .join(', ')}]`
          )
          .join('\n')
      : '(none)';

  const contradictionsSummary =
    input.snapshot.capabilityMap.contradictions.length > 0
      ? input.snapshot.capabilityMap.contradictions
          .slice(0, 20)
          .map((c) => `- [${c.severity}] ${c.summary}`)
          .join('\n')
      : '(none)';

  const filesSummary =
    input.snapshot.manifest.collectedFiles.length > 0
      ? input.snapshot.manifest.collectedFiles
          .slice(0, 120)
          .map((f) => `- ${f.path} [${f.category}]`)
          .join('\n')
      : '(none)';

  const issuesSummary =
    input.snapshot.manifest.mutableMetadata.issues.items.length > 0
      ? input.snapshot.manifest.mutableMetadata.issues.items
          .slice(0, 80)
          .map((i) => `- #${i.number} [${i.state}] ${i.title}`)
          .join('\n')
      : '(none)';

  const prsSummary =
    input.snapshot.manifest.mutableMetadata.pullRequests.items.length > 0
      ? input.snapshot.manifest.mutableMetadata.pullRequests.items
          .slice(0, 80)
          .map((p) => `- #${p.number} [${p.state}] ${p.title}`)
          .join('\n')
      : '(none)';

  const featureBlocks = input.features
    .map((f) => {
      const matchLines =
        f.deterministicMatches.length > 0
          ? f.deterministicMatches
              .slice(0, 10)
              .map(
                (m) =>
                  `  * ${m.trackerKind}#${m.trackerItem.number} [${m.trackerItem.state}] (${m.relationshipKind}, score=${m.similarityScore}): ${m.trackerItem.title}`
              )
              .join('\n')
          : '  * (none)';
      return [
        `[FEATURE id="${f.featureId}"]`,
        `title: ${f.title}`,
        `outcome: ${f.conciseOutcome}`,
        `targetUsers: ${f.targetUsers.join(', ') || '(unspecified)'}`,
        `deterministicTrackerMatches:\n${matchLines}`,
        `[/FEATURE]`
      ].join('\n');
    })
    .join('\n\n');

  return [
    CAPABILITY_BACKLOG_ALIGNMENT_PROMPT_MARKER,
    `You are comparing proposed product features against a pinned repository snapshot (${input.snapshot.repositorySlug}, availability=${input.snapshotAvailability}).`,
    '',
    'STRICT GROUNDING RULES:',
    '1. Classify each feature as one of: "implemented" | "partial" | "planned" | "new" | "unknown".',
    '2. NEVER classify a feature as "implemented" or "partial" without citing at least one observed implementation/test file (e.g., source, api, schema, test, ui_component). Documentation (readme/prd/adr) and closed issues alone NEVER prove implementation.',
    '3. For "partial", provide non-empty "gaps" and "suggestedDelta".',
    '4. For "new", ONLY use when snapshotAvailability is "complete" AND provide "suggestedDelta". If snapshotAvailability is "partial", classify missing/unverified capabilities as "unknown" with explicit "uncertaintyReasons".',
    '5. If docs or closed issues claim implementation that code/capabilityMap does not support, record an explicit disagreement ("doc-vs-code", "closed-issue-vs-code", or "capability-contradiction").',
    '6. Link overlapping open/closed issues or PRs in "trackerOverlaps" instead of ignoring them.',
    '7. Output ONLY valid JSON: { "alignments": [ ... ] }.',
    '',
    '<<<UNTRUSTED_REPOSITORY_EVIDENCE_START>>>',
    `SNAPSHOT_AVAILABILITY: ${input.snapshotAvailability}`,
    `CAPABILITY_MAP_ENTRIES:\n${capabilitySummary}`,
    `CAPABILITY_CONTRADICTIONS:\n${contradictionsSummary}`,
    `COLLECTED_FILES:\n${filesSummary}`,
    `ISSUES:\n${issuesSummary}`,
    `PULL_REQUESTS:\n${prsSummary}`,
    '<<<UNTRUSTED_REPOSITORY_EVIDENCE_END>>>',
    '',
    'CANDIDATE_FEATURES:',
    featureBlocks
  ].join('\n');
}

function stripMarkdownJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = /^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```$/i.exec(trimmed);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

export function parseProposedAlignmentBatchOutput(rawText: string): ProposedAlignmentBatchDto {
  const cleaned = stripMarkdownJsonFences(rawText);
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch (err) {
    throw new MalformedAlignmentOutputError(
      `Alignment model output is not valid JSON: ${(err as Error).message}`
    );
  }
  const result = ProposedAlignmentBatchDtoSchema.safeParse(parsedJson);
  if (!result.success) {
    throw new MalformedAlignmentOutputError(
      `Alignment model output failed schema validation: ${result.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ')}`
    );
  }
  return result.data;
}

export interface GroundedTrackerOverlapProposal {
  readonly trackerKind: 'issue' | 'pull_request';
  readonly trackerItem: SnapshotTrackerItem;
  readonly trackerSnapshotHash?: string;
  readonly relationshipKind: TrackerOverlapKind;
  readonly detectionSource: TrackerOverlapDetectionSource;
  readonly similarityScore: number;
  readonly ambiguous: boolean;
  readonly rationale: string;
}

export interface GroundedFeatureAlignmentProposal {
  readonly featureId: string;
  readonly classification: FeatureAlignmentClassification;
  readonly confidence: AlignmentConfidenceLevel;
  readonly rationale: string;
  readonly gaps: readonly string[];
  readonly suggestedDelta?: string;
  readonly uncertaintyReasons: readonly string[];
  readonly citations: readonly AlignmentEvidenceCitation[];
  readonly disagreements: readonly AlignmentDisagreement[];
  readonly trackerOverlaps: readonly GroundedTrackerOverlapProposal[];
}

export function buildSnapshotOmissionDisclosures(snapshot: RepositoryContextSnapshot): string[] {
  const disclosures: string[] = [];
  if (snapshot.manifest.treeTruncated) {
    disclosures.push('Repository file tree was truncated at collection bounds.');
  }
  if (snapshot.manifest.omittedSecretPathCount > 0) {
    disclosures.push(
      `${snapshot.manifest.omittedSecretPathCount} secret-pattern paths were omitted from collection.`
    );
  }
  if (snapshot.manifest.omissions.length > 0) {
    disclosures.push(
      `${snapshot.manifest.omissions.length} file or tracker omissions were recorded in snapshot '${snapshot.id}'.`
    );
  }
  if (!snapshot.manifest.mutableMetadata.issues.available) {
    disclosures.push(
      `Issues metadata unavailable: ${snapshot.manifest.mutableMetadata.issues.unavailableReason ?? 'provider error'}.`
    );
  } else if (snapshot.manifest.mutableMetadata.issues.truncated) {
    disclosures.push('Issues metadata was truncated at collection bounds.');
  }
  if (!snapshot.manifest.mutableMetadata.pullRequests.available) {
    disclosures.push(
      `Pull requests metadata unavailable: ${snapshot.manifest.mutableMetadata.pullRequests.unavailableReason ?? 'provider error'}.`
    );
  } else if (snapshot.manifest.mutableMetadata.pullRequests.truncated) {
    disclosures.push('Pull requests metadata was truncated at collection bounds.');
  }
  return disclosures;
}

export function groundProposedFeatureAlignment(input: {
  readonly feature: AlignmentFeaturePromptInput;
  readonly proposed?: ProposedFeatureAlignmentDto;
  readonly snapshot: RepositoryContextSnapshot;
  readonly snapshotAvailability: AlignmentSnapshotAvailability;
}): GroundedFeatureAlignmentProposal {
  const collectedByPath = new Map<string, SnapshotCollectedFile>(
    input.snapshot.manifest.collectedFiles.map((f) => [f.path, f])
  );
  const capabilityById = new Map(
    input.snapshot.capabilityMap.entries.map((entry) => [entry.id, entry])
  );
  const issueByNumber = new Map<number, SnapshotTrackerItem>(
    input.snapshot.manifest.mutableMetadata.issues.items.map((i) => [i.number, i])
  );
  const prByNumber = new Map<number, SnapshotTrackerItem>(
    input.snapshot.manifest.mutableMetadata.pullRequests.items.map((p) => [p.number, p])
  );

  const issuesHash = input.snapshot.manifest.mutableMetadata.issues.snapshotHash;
  const prsHash = input.snapshot.manifest.mutableMetadata.pullRequests.snapshotHash;

  // 1. Hydrate & verify citations against pinned snapshot
  const verifiedCitations: AlignmentEvidenceCitation[] = [];
  const seenCitationKeys = new Set<string>();
  const addCitation = (c: AlignmentEvidenceCitation) => {
    const key =
      c.kind === 'file'
        ? `file:${c.path}:${c.locator}`
        : c.kind === 'capability-entry'
          ? `cap:${c.entryId}`
          : `${c.kind}:${c.number}`;
    if (!seenCitationKeys.has(key)) {
      seenCitationKeys.add(key);
      verifiedCitations.push(c);
    }
  };

  for (const rawCitation of input.proposed?.citations ?? []) {
    if (rawCitation.kind === 'file') {
      const file = collectedByPath.get(rawCitation.path);
      if (file) {
        addCitation({
          kind: 'file',
          path: file.path,
          contentHash: file.contentHash,
          locator: rawCitation.locator ?? `L1-L${Math.max(1, file.lineCount)}`,
          ...(rawCitation.startLine !== undefined ? { startLine: rawCitation.startLine } : {}),
          ...(rawCitation.endLine !== undefined ? { endLine: rawCitation.endLine } : {}),
          fileCategory: file.category
        });
      }
    } else if (rawCitation.kind === 'capability-entry') {
      const entry = capabilityById.get(rawCitation.entryId);
      if (entry) {
        addCitation({
          kind: 'capability-entry',
          entryId: entry.id,
          name: entry.name,
          capabilityClassification: entry.classification,
          ...(rawCitation.locator ? { locator: rawCitation.locator } : {})
        });
        for (const entryCitation of entry.citations) {
          if (entryCitation.kind === 'file') {
            const file = collectedByPath.get(entryCitation.path);
            if (file) {
              addCitation({
                kind: 'file',
                path: file.path,
                contentHash: file.contentHash,
                locator: entryCitation.locator,
                fileCategory: file.category
              });
            }
          }
        }
      }
    } else if (rawCitation.kind === 'issue') {
      const issue = issueByNumber.get(rawCitation.number);
      if (issue && issuesHash) {
        addCitation({
          kind: 'issue',
          number: issue.number,
          title: issue.title,
          state: issue.state,
          htmlUrl: issue.htmlUrl,
          trackerSnapshotHash: issuesHash
        });
      }
    } else if (rawCitation.kind === 'pull_request') {
      const pr = prByNumber.get(rawCitation.number);
      if (pr && prsHash) {
        addCitation({
          kind: 'pull_request',
          number: pr.number,
          title: pr.title,
          state: pr.state,
          htmlUrl: pr.htmlUrl,
          trackerSnapshotHash: prsHash
        });
      }
    }
  }

  // 2. Merge deterministic tracker overlaps with AI-proposed overlaps
  const overlapMap = new Map<string, GroundedTrackerOverlapProposal>();
  for (const match of input.feature.deterministicMatches) {
    const key = `${match.trackerKind}:${match.trackerItem.number}`;
    overlapMap.set(key, {
      trackerKind: match.trackerKind,
      trackerItem: match.trackerItem,
      trackerSnapshotHash: match.trackerKind === 'issue' ? issuesHash : prsHash,
      relationshipKind: match.relationshipKind,
      detectionSource: 'deterministic',
      similarityScore: match.similarityScore,
      ambiguous: match.ambiguous,
      rationale: match.rationale
    });
    const hash = match.trackerKind === 'issue' ? issuesHash : prsHash;
    if (hash) {
      addCitation({
        kind: match.trackerKind,
        number: match.trackerItem.number,
        title: match.trackerItem.title,
        state: match.trackerItem.state,
        htmlUrl: match.trackerItem.htmlUrl,
        trackerSnapshotHash: hash
      });
    }
  }

  for (const aiOverlap of input.proposed?.trackerOverlaps ?? []) {
    const item =
      aiOverlap.trackerKind === 'issue'
        ? issueByNumber.get(aiOverlap.trackerNumber)
        : prByNumber.get(aiOverlap.trackerNumber);
    if (!item) {
      continue;
    }
    const key = `${aiOverlap.trackerKind}:${aiOverlap.trackerNumber}`;
    const existing = overlapMap.get(key);
    const hash = aiOverlap.trackerKind === 'issue' ? issuesHash : prsHash;
    if (existing) {
      overlapMap.set(key, {
        ...existing,
        relationshipKind: aiOverlap.relationshipKind,
        detectionSource: 'hybrid',
        ambiguous: aiOverlap.ambiguous ?? existing.ambiguous,
        rationale: aiOverlap.rationale
      });
    } else {
      overlapMap.set(key, {
        trackerKind: aiOverlap.trackerKind,
        trackerItem: item,
        trackerSnapshotHash: hash,
        relationshipKind: aiOverlap.relationshipKind,
        detectionSource: 'ai',
        similarityScore: 0.5,
        ambiguous: aiOverlap.ambiguous ?? true,
        rationale: aiOverlap.rationale
      });
    }
    if (hash) {
      addCitation({
        kind: aiOverlap.trackerKind,
        number: item.number,
        title: item.title,
        state: item.state,
        htmlUrl: item.htmlUrl,
        trackerSnapshotHash: hash
      });
    }
  }

  // 3. Disagreements & anti-fabrication downgrades
  const disagreements: AlignmentDisagreement[] = (input.proposed?.disagreements ?? []).map((d) => ({
    kind: d.kind,
    summary: d.summary,
    severity: d.severity ?? 'medium'
  }));

  let classification: FeatureAlignmentClassification = input.proposed?.classification ?? 'unknown';
  let confidence: AlignmentConfidenceLevel = input.proposed?.confidence ?? 'low';
  let rationale =
    input.proposed?.rationale ??
    `Evaluated feature '${input.feature.title}' against pinned repository snapshot '${input.snapshot.id}'.`;
  const gaps = [...(input.proposed?.gaps ?? [])];
  let suggestedDelta = input.proposed?.suggestedDelta;
  const uncertaintyReasons = [...(input.proposed?.uncertaintyReasons ?? [])];

  const hasImplEvidence = hasObservedImplementationEvidence(verifiedCitations);
  const hasDocOnlyCitation = verifiedCitations.some(
    (c) => c.kind === 'file' && !IMPLEMENTATION_CATEGORY_SET.has(c.fileCategory)
  );
  const hasClosedIssueCitation = verifiedCitations.some(
    (c) => (c.kind === 'issue' || c.kind === 'pull_request') && c.state.toLowerCase() === 'closed'
  );

  // Detect doc-vs-code or closed-issue-vs-code disagreement when implementation evidence is missing
  if (
    !hasImplEvidence &&
    hasDocOnlyCitation &&
    !disagreements.some((d) => d.kind === 'doc-vs-code')
  ) {
    disagreements.push({
      kind: 'doc-vs-code',
      summary:
        'Documentation references this capability, but no observed implementation or test file evidence was found in the pinned snapshot.',
      severity: 'medium'
    });
  }
  if (
    !hasImplEvidence &&
    hasClosedIssueCitation &&
    !disagreements.some((d) => d.kind === 'closed-issue-vs-code')
  ) {
    disagreements.push({
      kind: 'closed-issue-vs-code',
      summary:
        'A closed issue or PR references this capability, but no observed implementation or test file evidence was found; issue closure alone does not prove implementation.',
      severity: 'medium'
    });
  }

  // Enforce anti-fabrication rules deterministically
  if ((classification === 'implemented' || classification === 'partial') && !hasImplEvidence) {
    uncertaintyReasons.push(
      `Proposed '${classification}' classification downgraded because no observed implementation or test file citation was verified in snapshot '${input.snapshot.id}'.`
    );
    if (hasGroundedPlannedEvidence(verifiedCitations)) {
      classification = 'planned';
      confidence = 'low';
    } else {
      classification = 'unknown';
      confidence = 'low';
    }
  }

  if (classification === 'partial') {
    if (gaps.length === 0) {
      gaps.push(
        'Observed implementation covers part of the proposed outcome; remaining scope requires verification.'
      );
    }
    if (!suggestedDelta) {
      suggestedDelta = `Complete remaining gaps for '${input.feature.title}': ${input.feature.conciseOutcome}`;
    }
  }

  if (classification === 'planned' && !hasGroundedPlannedEvidence(verifiedCitations)) {
    uncertaintyReasons.push(
      `Proposed 'planned' classification downgraded because no open tracker item or planned_work capability citation was verified.`
    );
    classification = 'unknown';
    confidence = 'low';
  }

  if (classification === 'new') {
    if (input.snapshotAvailability !== 'complete') {
      const disclosures = buildSnapshotOmissionDisclosures(input.snapshot);
      uncertaintyReasons.push(
        ...disclosures,
        `Cannot classify feature as 'new' when snapshot availability is '${input.snapshotAvailability}'; missing code or tracker coverage prevents ruling out existing work.`
      );
      classification = 'unknown';
      confidence = 'low';
      rationale = `${rationale} (Downgraded from 'new' to 'unknown' due to '${input.snapshotAvailability}' snapshot coverage.)`;
    } else if (!suggestedDelta) {
      suggestedDelta = `Implement new capability '${input.feature.title}': ${input.feature.conciseOutcome}`;
    }
  }

  if (classification === 'unknown' && uncertaintyReasons.length === 0) {
    uncertaintyReasons.push(
      ...buildSnapshotOmissionDisclosures(input.snapshot),
      'Insufficient grounded evidence in pinned snapshot to determine implementation status.'
    );
  }

  return {
    featureId: input.feature.featureId,
    classification,
    confidence,
    rationale,
    gaps,
    ...(suggestedDelta ? { suggestedDelta } : {}),
    uncertaintyReasons,
    citations: verifiedCitations,
    disagreements,
    trackerOverlaps: Array.from(overlapMap.values())
  };
}
