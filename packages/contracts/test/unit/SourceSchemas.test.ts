import { describe, it, expect } from 'vitest';
import {
  API_ERROR_CODES,
  ApiErrorDtoSchema,
  CreateSourceRequestDtoSchema,
  AppendSourceRevisionRequestDtoSchema,
  UpdateSourceMetadataRequestDtoSchema,
  SourceDetailResponseDtoSchema
} from '../../src/index.js';

describe('Source intake contract schemas', () => {
  it('includes all source intake error codes in API_ERROR_CODES and ApiErrorDtoSchema', () => {
    const newCodes = [
      'SOURCE_NOT_FOUND',
      'EMPTY_SOURCE_CONTENT',
      'UNSAFE_SOURCE_FILENAME',
      'UNSUPPORTED_SOURCE_FORMAT',
      'SOURCE_CONTENT_TOO_LARGE',
      'SOURCE_LIMIT_EXCEEDED'
    ] as const;

    for (const code of newCodes) {
      expect(API_ERROR_CODES).toContain(code);
      expect(ApiErrorDtoSchema.parse({ code, message: 'error' }).code).toBe(code);
    }
  });

  it('validates CreateSourceRequestDtoSchema and rejects sourceType or upload without filename', () => {
    const valid = CreateSourceRequestDtoSchema.parse({
      title: 'Design System Notes',
      category: 'design',
      intakeMethod: 'upload',
      originalFilename: 'DESIGN.md',
      mimeType: 'text/markdown',
      content: '# Design\nPrimary color: #111'
    });
    expect(valid.category).toBe('design');

    expect(() =>
      CreateSourceRequestDtoSchema.parse({
        title: 'Design Notes',
        category: 'design',
        intakeMethod: 'upload',
        content: '# Design'
      })
    ).toThrow();

    expect(() =>
      CreateSourceRequestDtoSchema.parse({
        title: 'Design Notes',
        category: 'design',
        sourceType: 'design-package',
        content: '# Design'
      })
    ).toThrow();
  });

  it('validates AppendSourceRevisionRequestDtoSchema and UpdateSourceMetadataRequestDtoSchema', () => {
    expect(
      AppendSourceRevisionRequestDtoSchema.parse({
        intakeMethod: 'paste',
        content: 'Updated vision text'
      }).content
    ).toBe('Updated vision text');

    expect(() =>
      AppendSourceRevisionRequestDtoSchema.parse({
        intakeMethod: 'upload',
        content: 'Missing filename'
      })
    ).toThrow();

    expect(
      UpdateSourceMetadataRequestDtoSchema.parse({
        title: 'Renamed Title'
      }).title
    ).toBe('Renamed Title');

    expect(() => UpdateSourceMetadataRequestDtoSchema.parse({})).toThrow();
  });

  it('validates SourceDetailResponseDtoSchema', () => {
    const parsed = SourceDetailResponseDtoSchema.parse({
      source: {
        id: 'SRC-1',
        sourceType: 'knowledge-document',
        scope: { kind: 'product', productId: 'PROD-1' },
        title: 'DESIGN.md',
        category: 'design',
        revisionCount: 1,
        latestRevision: {
          id: 'SRC-1@r1',
          sourceId: 'SRC-1',
          revision: 1,
          contentHash: 'a'.repeat(64),
          capturedAt: '2026-09-15T10:00:00.000Z',
          originalFilename: 'DESIGN.md',
          mimeType: 'text/markdown',
          byteCount: 12,
          intakeMethod: 'upload',
          capturedBy: 'user-1'
        }
      },
      revisions: [
        {
          id: 'SRC-1@r1',
          sourceId: 'SRC-1',
          revision: 1,
          contentHash: 'a'.repeat(64),
          capturedAt: '2026-09-15T10:00:00.000Z',
          originalFilename: 'DESIGN.md',
          mimeType: 'text/markdown',
          byteCount: 12,
          intakeMethod: 'upload',
          capturedBy: 'user-1'
        }
      ],
      activeRevision: {
        id: 'SRC-1@r1',
        sourceId: 'SRC-1',
        revision: 1,
        contentHash: 'a'.repeat(64),
        capturedAt: '2026-09-15T10:00:00.000Z',
        originalFilename: 'DESIGN.md',
        mimeType: 'text/markdown',
        byteCount: 12,
        intakeMethod: 'upload',
        capturedBy: 'user-1',
        rawText: '# Design Doc',
        locatorCount: 1
      }
    });

    expect(parsed.activeRevision.rawText).toBe('# Design Doc');
  });
});
