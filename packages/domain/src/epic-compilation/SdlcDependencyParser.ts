import { SDLC_ISSUE_RENDERER_VERSION } from './SdlcGitHubIssue.js';
import { findCrossRepoIssueRefs } from './SdlcMarkdownEscaping.js';

export interface ParsedSdlcGitHubIssue {
  readonly sections: ReadonlyMap<string, string>;
  readonly sectionOrder: readonly string[];
  readonly dependsOnIssueNumbers: readonly number[];
  readonly dependsOnRawLines: readonly string[];
  readonly crossRepoDependencyRefs: readonly string[];
  readonly acceptanceCriteriaItems: readonly string[];
  readonly provenance: Record<string, unknown> | undefined;
  readonly provenanceParseError?: string;
}

export interface ValidateParsedSdlcIssueOptions {
  readonly requireVisualSection?: boolean;
  readonly forbiddenIssueNumbers?: readonly number[];
  readonly requireValidProvenance?: boolean;
}

export interface SdlcIssueParseValidationResult {
  readonly isValid: boolean;
  readonly errors: readonly string[];
}

const REQUIRED_SDLC_SECTIONS = [
  'objective',
  'depends on',
  'context',
  'scope',
  'acceptance criteria',
  'negative & error cases',
  'validation',
  'explicitly out of scope',
  'exit gate',
  'provenance & lineage'
] as const;

const PLACEHOLDER_PATTERNS: readonly RegExp[] = [
  /^\s*(?:tbd|todo|n\/a|none|placeholder|coming soon)\s*\.?\s*$/i,
  /^acceptance criteria defined in scenarios$/i,
  /^follow clean architecture\.?$/i
];

function normalizeHeadingKey(heading: string): string {
  return heading.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Parses an SDLC-compatible GitHub issue Markdown body into sections,
 * immediate dependency issue numbers, acceptance criteria checkboxes,
 * and machine-readable provenance.
 */
export function parseSdlcGitHubIssueMarkdown(markdown: string): ParsedSdlcGitHubIssue {
  const lines = markdown.split(/\r?\n/);
  const sections = new Map<string, string>();
  const sectionOrder: string[] = [];

  let currentHeading: string | null = null;
  let currentBuffer: string[] = [];
  let activeFenceChar: '`' | '~' | null = null;
  let activeFenceLength = 0;

  const flushSection = () => {
    if (currentHeading !== null) {
      sections.set(currentHeading, currentBuffer.join('\n').trim());
    }
    currentBuffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      const char = marker[0] as '`' | '~';
      if (activeFenceChar === null) {
        activeFenceChar = char;
        activeFenceLength = marker.length;
      } else if (activeFenceChar === char && marker.length >= activeFenceLength) {
        activeFenceChar = null;
        activeFenceLength = 0;
      }
      if (currentHeading !== null) {
        currentBuffer.push(line);
      }
      continue;
    }

    if (activeFenceChar === null) {
      const h2Match = /^##\s+(.+?)\s*$/.exec(line);
      if (h2Match) {
        flushSection();
        currentHeading = normalizeHeadingKey(h2Match[1]);
        sectionOrder.push(currentHeading);
        continue;
      }
    }

    if (currentHeading !== null) {
      currentBuffer.push(line);
    }
  }
  flushSection();

  const dependsOnBody = sections.get('depends on') ?? '';
  const dependsOnRawLines = dependsOnBody
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('<!--'));

  const crossRepoDependencyRefs = findCrossRepoIssueRefs(dependsOnBody);

  const dependsOnIssueNumbers: number[] = [];
  for (const line of dependsOnRawLines) {
    // Match standard SDLC dependency bullets: "- #123" or "- #123 — Title"
    const match = /^-\s+#(\d+)\b/.exec(line);
    if (match) {
      const num = Number.parseInt(match[1], 10);
      if (Number.isInteger(num) && num > 0 && !dependsOnIssueNumbers.includes(num)) {
        dependsOnIssueNumbers.push(num);
      }
    }
  }

  const acBody = sections.get('acceptance criteria') ?? '';
  const acceptanceCriteriaItems: string[] = [];
  for (const rawLine of acBody.split(/\r?\n/)) {
    const acMatch = /^-\s+\[[ xX]\]\s+(.+)$/.exec(rawLine.trim());
    if (acMatch) {
      acceptanceCriteriaItems.push(acMatch[1].trim());
    }
  }

  let provenance: Record<string, unknown> | undefined;
  let provenanceParseError: string | undefined;
  const provMatch =
    /<!--\s*solutions-studio-provenance:start\s*([\s\S]*?)\s*solutions-studio-provenance:end\s*-->/.exec(
      markdown
    );
  if (provMatch) {
    try {
      const parsed = JSON.parse(provMatch[1].trim()) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        provenance = parsed as Record<string, unknown>;
      } else {
        provenanceParseError = 'Provenance payload is not a JSON object';
      }
    } catch (err) {
      provenanceParseError = err instanceof Error ? err.message : 'Failed to parse provenance JSON';
    }
  }

  return {
    sections,
    sectionOrder,
    dependsOnIssueNumbers,
    dependsOnRawLines,
    crossRepoDependencyRefs,
    acceptanceCriteriaItems,
    provenance,
    provenanceParseError
  };
}

export function isPlaceholderContent(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length === 0) return true;
  return PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function validateParsedSdlcIssue(
  parsed: ParsedSdlcGitHubIssue,
  options: ValidateParsedSdlcIssueOptions = {}
): SdlcIssueParseValidationResult {
  const errors: string[] = [];

  for (const requiredSection of REQUIRED_SDLC_SECTIONS) {
    const content = parsed.sections.get(requiredSection);
    if (!content || content.trim().length === 0) {
      errors.push(`Missing or empty required SDLC section '## ${requiredSection}'`);
    }
  }

  if (parsed.crossRepoDependencyRefs.length > 0) {
    errors.push(
      `Cross-repository references are forbidden in '## Depends On': ${parsed.crossRepoDependencyRefs.join(', ')}`
    );
  }

  if (options.forbiddenIssueNumbers && options.forbiddenIssueNumbers.length > 0) {
    const forbiddenSet = new Set(options.forbiddenIssueNumbers);
    for (const dep of parsed.dependsOnIssueNumbers) {
      if (forbiddenSet.has(dep)) {
        errors.push(`Forbidden tracker or human-gate issue '#${dep}' found in '## Depends On'`);
      }
    }
  }

  // Ensure every non-None bullet in Depends On is a valid `- #<positive-int>`
  for (const line of parsed.dependsOnRawLines) {
    if (/^none$/i.test(line)) {
      if (parsed.dependsOnIssueNumbers.length > 0) {
        errors.push("'## Depends On' cannot mix 'None' with issue references");
      }
      continue;
    }
    if (!/^-\s+#\d+\b/.test(line)) {
      errors.push(`Invalid dependency line in '## Depends On': '${line}'`);
    }
  }

  if (parsed.acceptanceCriteriaItems.length === 0) {
    errors.push("'## Acceptance Criteria' must contain at least one '- [ ]' checklist item");
  } else {
    for (const item of parsed.acceptanceCriteriaItems) {
      if (isPlaceholderContent(item)) {
        errors.push(`Placeholder acceptance criterion is forbidden: '${item}'`);
      }
    }
  }

  const hasVisualSection = parsed.sections.has('visual design & ui criteria');
  if (options.requireVisualSection === true && !hasVisualSection) {
    errors.push("UI story is missing required '## Visual Design & UI Criteria' section");
  }
  if (options.requireVisualSection === false && hasVisualSection) {
    errors.push("Non-UI story must not include '## Visual Design & UI Criteria' section");
  }

  if (options.requireValidProvenance !== false) {
    if (parsed.provenanceParseError) {
      errors.push(`Invalid provenance JSON: ${parsed.provenanceParseError}`);
    } else if (!parsed.provenance) {
      errors.push('Missing machine-readable solutions-studio provenance block');
    } else if (parsed.provenance.rendererVersion !== SDLC_ISSUE_RENDERER_VERSION) {
      errors.push(
        `Unexpected provenance rendererVersion '${String(parsed.provenance.rendererVersion)}'`
      );
    }
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}
