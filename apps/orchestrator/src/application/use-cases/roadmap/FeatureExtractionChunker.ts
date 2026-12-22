import type { SourceId, SourceRevisionId } from '@solutions-studio/domain';
import type { SourceRevisionRecord } from '../../ports/persistence/IRequirementsRepository.js';
import { FeatureExtractionLimitExceededError } from './FeatureInventoryErrors.js';

export const DEFAULT_MAX_CHUNK_BYTES = 24_000;
export const MAX_EXTRACTION_CHUNKS_HARD_CAP = 50;

export interface ExtractionLocatorBlock {
  readonly sourceId: SourceId;
  readonly sourceRevisionId: SourceRevisionId;
  readonly locator: string;
  readonly headingPath: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly content: string;
  readonly byteLength: number;
}

export interface FeatureExtractionChunk {
  readonly chunkIndex: number;
  readonly blocks: readonly ExtractionLocatorBlock[];
  readonly totalBytes: number;
}

function splitLines(content: string): readonly string[] {
  return content.replace(/\r\n/g, '\n').split('\n');
}

function extractBlocksFromRevision(rev: SourceRevisionRecord): readonly ExtractionLocatorBlock[] {
  const lines = splitLines(rev.rawText);
  const blocks: ExtractionLocatorBlock[] = [];

  if (rev.locatorIndex && rev.locatorIndex.length > 0) {
    for (const entry of rev.locatorIndex) {
      const startIdx = Math.max(0, entry.startLine - 1);
      const endIdx = Math.min(lines.length, entry.endLine);
      const slice = lines.slice(startIdx, endIdx).join('\n').trim();
      if (!slice) {
        continue;
      }
      blocks.push({
        sourceId: rev.revision.sourceId,
        sourceRevisionId: rev.revision.id,
        locator: entry.locator,
        headingPath: entry.headingPath,
        startLine: entry.startLine,
        endLine: entry.endLine,
        content: slice,
        byteLength: Buffer.byteLength(slice, 'utf8')
      });
    }
  }

  if (blocks.length === 0) {
    const trimmed = rev.rawText.trim();
    if (trimmed.length > 0) {
      blocks.push({
        sourceId: rev.revision.sourceId,
        sourceRevisionId: rev.revision.id,
        locator: `L1-L${Math.max(1, lines.length)}`,
        headingPath: 'Document',
        startLine: 1,
        endLine: Math.max(1, lines.length),
        content: trimmed,
        byteLength: Buffer.byteLength(trimmed, 'utf8')
      });
    }
  }

  return blocks;
}

export function chunkSourceRevisionsForExtraction(
  revisions: readonly SourceRevisionRecord[],
  options?: {
    readonly maxChunkBytes?: number;
    readonly maxChunks?: number;
  }
): readonly FeatureExtractionChunk[] {
  const maxChunkBytes = options?.maxChunkBytes ?? DEFAULT_MAX_CHUNK_BYTES;
  const maxChunks = options?.maxChunks ?? MAX_EXTRACTION_CHUNKS_HARD_CAP;

  const allBlocks: ExtractionLocatorBlock[] = [];
  for (const rev of revisions) {
    allBlocks.push(...extractBlocksFromRevision(rev));
  }

  if (allBlocks.length === 0) {
    return [];
  }

  const chunks: FeatureExtractionChunk[] = [];
  let currentBlocks: ExtractionLocatorBlock[] = [];
  let currentBytes = 0;

  for (const block of allBlocks) {
    if (currentBlocks.length > 0 && currentBytes + block.byteLength > maxChunkBytes) {
      chunks.push({
        chunkIndex: chunks.length,
        blocks: Object.freeze(currentBlocks),
        totalBytes: currentBytes
      });
      currentBlocks = [];
      currentBytes = 0;
    }

    currentBlocks.push(block);
    currentBytes += block.byteLength;

    if (chunks.length >= maxChunks) {
      throw new FeatureExtractionLimitExceededError(
        `Feature extraction input exceeds maximum chunk cap of ${maxChunks} chunks`
      );
    }
  }

  if (currentBlocks.length > 0) {
    if (chunks.length >= maxChunks) {
      throw new FeatureExtractionLimitExceededError(
        `Feature extraction input exceeds maximum chunk cap of ${maxChunks} chunks`
      );
    }
    chunks.push({
      chunkIndex: chunks.length,
      blocks: Object.freeze(currentBlocks),
      totalBytes: currentBytes
    });
  }

  return Object.freeze(chunks);
}
