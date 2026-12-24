/**
 * Pure Markdown escaping and injection-neutralization utilities for SDLC GitHub issues.
 */

const CROSS_REPO_REF_REGEX = /\b([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)#(\d+)\b/g;

/**
 * Normalizes untrusted single-line text so embedded newlines cannot inject
 * new Markdown headings (e.g. `## Depends On`) or list items.
 */
export function sanitizeSingleLineMarkdown(value: string): string {
  const collapsed = value
    .replace(/\r\n|\r|\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Neutralize leading Markdown block markers if they survived normalization
  return collapsed.replace(/^(#{1,6}\s|>+\s|[-*+]\s|\d+\.\s)/, '\\$1');
}

/**
 * Escapes a value for safe placement inside a Markdown table cell.
 */
export function escapeMarkdownTableCell(value: string): string {
  return sanitizeSingleLineMarkdown(value).replace(/\|/g, '\\|');
}

/**
 * Sanitizes heading text so it stays on a single line.
 */
export function escapeMarkdownHeadingText(value: string): string {
  return value
    .replace(/\r\n|\r|\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Wraps content in a fenced code block using a fence length longer than any
 * backtick run inside the content so embedded triple backticks cannot break out.
 */
export function renderSafeFencedBlock(language: string, content: string): string {
  const matches = content.match(/`+/g);
  const longestRun = matches ? Math.max(...matches.map((m) => m.length)) : 0;
  const fence = '`'.repeat(Math.max(3, longestRun + 1));
  const safeLang = escapeMarkdownHeadingText(language);
  return `${fence}${safeLang}\n${content.trimEnd()}\n${fence}`;
}

/**
 * Escapes HTML comment delimiters inside JSON embedded in an HTML comment
 * so untrusted strings cannot prematurely close `-->` or open `<!--`.
 * JSON.parse natively decodes `\u003c` and `\u003e` back to `<` and `>`.
 */
export function escapeHtmlCommentJson(json: string): string {
  return json.replace(/-->/g, '--\\u003e').replace(/<!--/g, '\\u003c!--');
}

/**
 * Finds cross-repository issue references (`owner/repo#123`) in text.
 */
export function findCrossRepoIssueRefs(text: string): readonly string[] {
  const matches: string[] = [];
  const regex = new RegExp(CROSS_REPO_REF_REGEX.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    matches.push(`${match[1]}#${match[2]}`);
  }
  return Object.freeze([...new Set(matches)].sort((a, b) => a.localeCompare(b)));
}
