import type { EvidenceLocator } from './EvidenceLocator.js';
import type { SourceId, SourceRevisionId } from './ids.js';
import { InvalidSourceSupersessionError } from './errors.js';

export interface SourceDiffLocatorEntry {
  readonly locator: EvidenceLocator;
  readonly headingPath: string;
  readonly blockLabel: string;
  readonly text: string;
  readonly startLine: number;
  readonly endLine: number;
}

export interface SourceDiffRevisionInput {
  readonly id: SourceRevisionId;
  readonly sourceId: SourceId;
  readonly revision: number;
  readonly contentHash: string;
  readonly rawText: string;
  readonly locatorIndex: readonly SourceDiffLocatorEntry[];
}

export type SourceLineDiffKind = 'context' | 'added' | 'removed';

export interface SourceLineDiffLine {
  readonly kind: SourceLineDiffKind;
  readonly text: string;
  readonly oldLineNumber?: number;
  readonly newLineNumber?: number;
}

export interface SourceLineDiffHunk {
  readonly oldStart: number;
  readonly oldCount: number;
  readonly newStart: number;
  readonly newCount: number;
  readonly lines: readonly SourceLineDiffLine[];
}

export interface SourceLocatorChange {
  readonly locator: EvidenceLocator;
  readonly previousHeadingPath: string;
  readonly currentHeadingPath: string;
  readonly previousStartLine: number;
  readonly previousEndLine: number;
  readonly currentStartLine: number;
  readonly currentEndLine: number;
  readonly previousText: string;
  readonly currentText: string;
}

export interface SourceRevisionDiff {
  readonly sourceId: SourceId;
  readonly fromRevisionId: SourceRevisionId;
  readonly fromRevisionNumber: number;
  readonly fromContentHash: string;
  readonly toRevisionId: SourceRevisionId;
  readonly toRevisionNumber: number;
  readonly toContentHash: string;
  readonly identicalContent: boolean;
  readonly addedLineCount: number;
  readonly removedLineCount: number;
  readonly hunks: readonly SourceLineDiffHunk[];
  readonly addedLocators: readonly SourceDiffLocatorEntry[];
  readonly removedLocators: readonly SourceDiffLocatorEntry[];
  readonly changedLocators: readonly SourceLocatorChange[];
  readonly unchangedLocatorCount: number;
}

const MAX_LCS_CELLS = 250_000;
const HUNK_CONTEXT_LINES = 3;

function splitLines(text: string): string[] {
  if (text.length === 0) {
    return [];
  }
  return text.split(/\r?\n/);
}

function computeEditScript(
  oldLines: readonly string[],
  newLines: readonly string[]
): SourceLineDiffLine[] {
  const n = oldLines.length;
  const m = newLines.length;

  let prefix = 0;
  while (prefix < n && prefix < m && oldLines[prefix] === newLines[prefix]) {
    prefix++;
  }

  let suffix = 0;
  while (
    suffix < n - prefix &&
    suffix < m - prefix &&
    oldLines[n - 1 - suffix] === newLines[m - 1 - suffix]
  ) {
    suffix++;
  }

  const result: SourceLineDiffLine[] = [];
  for (let i = 0; i < prefix; i++) {
    result.push({
      kind: 'context',
      text: oldLines[i]!,
      oldLineNumber: i + 1,
      newLineNumber: i + 1
    });
  }

  const midOldLen = n - prefix - suffix;
  const midNewLen = m - prefix - suffix;

  if (midOldLen === 0 && midNewLen === 0) {
    return result;
  }

  if (midOldLen * midNewLen > MAX_LCS_CELLS) {
    for (let i = 0; i < midOldLen; i++) {
      result.push({
        kind: 'removed',
        text: oldLines[prefix + i]!,
        oldLineNumber: prefix + i + 1
      });
    }
    for (let j = 0; j < midNewLen; j++) {
      result.push({
        kind: 'added',
        text: newLines[prefix + j]!,
        newLineNumber: prefix + j + 1
      });
    }
  } else {
    const dp = new Int32Array((midOldLen + 1) * (midNewLen + 1));
    const stride = midNewLen + 1;

    for (let i = midOldLen - 1; i >= 0; i--) {
      const a = oldLines[prefix + i]!;
      const rowOffset = i * stride;
      const nextRowOffset = (i + 1) * stride;
      for (let j = midNewLen - 1; j >= 0; j--) {
        if (a === newLines[prefix + j]) {
          dp[rowOffset + j] = 1 + dp[nextRowOffset + j + 1]!;
        } else {
          const down = dp[nextRowOffset + j]!;
          const right = dp[rowOffset + j + 1]!;
          dp[rowOffset + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < midOldLen && j < midNewLen) {
      if (oldLines[prefix + i] === newLines[prefix + j]) {
        result.push({
          kind: 'context',
          text: oldLines[prefix + i]!,
          oldLineNumber: prefix + i + 1,
          newLineNumber: prefix + j + 1
        });
        i++;
        j++;
      } else if (dp[(i + 1) * stride + j]! >= dp[i * stride + j + 1]!) {
        result.push({
          kind: 'removed',
          text: oldLines[prefix + i]!,
          oldLineNumber: prefix + i + 1
        });
        i++;
      } else {
        result.push({
          kind: 'added',
          text: newLines[prefix + j]!,
          newLineNumber: prefix + j + 1
        });
        j++;
      }
    }
    while (i < midOldLen) {
      result.push({
        kind: 'removed',
        text: oldLines[prefix + i]!,
        oldLineNumber: prefix + i + 1
      });
      i++;
    }
    while (j < midNewLen) {
      result.push({
        kind: 'added',
        text: newLines[prefix + j]!,
        newLineNumber: prefix + j + 1
      });
      j++;
    }
  }

  for (let s = 0; s < suffix; s++) {
    const oldIdx = n - suffix + s;
    const newIdx = m - suffix + s;
    result.push({
      kind: 'context',
      text: oldLines[oldIdx]!,
      oldLineNumber: oldIdx + 1,
      newLineNumber: newIdx + 1
    });
  }

  return result;
}

function groupIntoHunks(lines: readonly SourceLineDiffLine[]): SourceLineDiffHunk[] {
  const changeIndices: number[] = [];
  for (let idx = 0; idx < lines.length; idx++) {
    if (lines[idx]!.kind !== 'context') {
      changeIndices.push(idx);
    }
  }
  if (changeIndices.length === 0) {
    return [];
  }

  const hunks: SourceLineDiffHunk[] = [];
  let rangeStart = Math.max(0, changeIndices[0]! - HUNK_CONTEXT_LINES);
  let rangeEnd = Math.min(lines.length - 1, changeIndices[0]! + HUNK_CONTEXT_LINES);

  for (let c = 1; c < changeIndices.length; c++) {
    const nextStart = Math.max(0, changeIndices[c]! - HUNK_CONTEXT_LINES);
    const nextEnd = Math.min(lines.length - 1, changeIndices[c]! + HUNK_CONTEXT_LINES);
    if (nextStart <= rangeEnd + 1) {
      rangeEnd = nextEnd;
    } else {
      hunks.push(buildHunk(lines.slice(rangeStart, rangeEnd + 1)));
      rangeStart = nextStart;
      rangeEnd = nextEnd;
    }
  }
  hunks.push(buildHunk(lines.slice(rangeStart, rangeEnd + 1)));

  return hunks;
}

function buildHunk(slice: readonly SourceLineDiffLine[]): SourceLineDiffHunk {
  let oldStart = 0;
  let newStart = 0;
  let oldCount = 0;
  let newCount = 0;

  for (const line of slice) {
    if (line.oldLineNumber !== undefined) {
      if (oldStart === 0) {
        oldStart = line.oldLineNumber;
      }
      oldCount++;
    }
    if (line.newLineNumber !== undefined) {
      if (newStart === 0) {
        newStart = line.newLineNumber;
      }
      newCount++;
    }
  }

  return {
    oldStart,
    oldCount,
    newStart,
    newCount,
    lines: slice
  };
}

export function diffSourceRevisions(
  fromRevision: SourceDiffRevisionInput,
  toRevision: SourceDiffRevisionInput
): SourceRevisionDiff {
  if (fromRevision.sourceId !== toRevision.sourceId) {
    throw new InvalidSourceSupersessionError(
      `Cannot diff revisions from different sources: '${fromRevision.sourceId}' and '${toRevision.sourceId}'`
    );
  }

  const oldLines = splitLines(fromRevision.rawText);
  const newLines = splitLines(toRevision.rawText);
  const editLines = computeEditScript(oldLines, newLines);
  const hunks = groupIntoHunks(editLines);

  let addedLineCount = 0;
  let removedLineCount = 0;
  for (const line of editLines) {
    if (line.kind === 'added') addedLineCount++;
    else if (line.kind === 'removed') removedLineCount++;
  }

  const fromMap = new Map<EvidenceLocator, SourceDiffLocatorEntry>();
  for (const entry of fromRevision.locatorIndex) {
    fromMap.set(entry.locator, entry);
  }
  const toMap = new Map<EvidenceLocator, SourceDiffLocatorEntry>();
  for (const entry of toRevision.locatorIndex) {
    toMap.set(entry.locator, entry);
  }

  const addedLocators: SourceDiffLocatorEntry[] = [];
  const removedLocators: SourceDiffLocatorEntry[] = [];
  const changedLocators: SourceLocatorChange[] = [];
  let unchangedLocatorCount = 0;

  for (const fromEntry of fromRevision.locatorIndex) {
    const toEntry = toMap.get(fromEntry.locator);
    if (!toEntry) {
      removedLocators.push(fromEntry);
      continue;
    }
    if (
      fromEntry.text !== toEntry.text ||
      fromEntry.headingPath !== toEntry.headingPath ||
      fromEntry.startLine !== toEntry.startLine ||
      fromEntry.endLine !== toEntry.endLine
    ) {
      changedLocators.push({
        locator: fromEntry.locator,
        previousHeadingPath: fromEntry.headingPath,
        currentHeadingPath: toEntry.headingPath,
        previousStartLine: fromEntry.startLine,
        previousEndLine: fromEntry.endLine,
        currentStartLine: toEntry.startLine,
        currentEndLine: toEntry.endLine,
        previousText: fromEntry.text,
        currentText: toEntry.text
      });
    } else {
      unchangedLocatorCount++;
    }
  }

  for (const toEntry of toRevision.locatorIndex) {
    if (!fromMap.has(toEntry.locator)) {
      addedLocators.push(toEntry);
    }
  }

  return Object.freeze({
    sourceId: fromRevision.sourceId,
    fromRevisionId: fromRevision.id,
    fromRevisionNumber: fromRevision.revision,
    fromContentHash: fromRevision.contentHash,
    toRevisionId: toRevision.id,
    toRevisionNumber: toRevision.revision,
    toContentHash: toRevision.contentHash,
    identicalContent:
      fromRevision.contentHash === toRevision.contentHash &&
      addedLineCount === 0 &&
      removedLineCount === 0,
    addedLineCount,
    removedLineCount,
    hunks,
    addedLocators,
    removedLocators,
    changedLocators,
    unchangedLocatorCount
  });
}
