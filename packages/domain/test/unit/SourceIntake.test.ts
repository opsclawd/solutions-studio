import { describe, it, expect } from 'vitest';
import {
  SOURCE_CATEGORIES,
  TEXT_KNOWLEDGE_SOURCE_TYPES,
  deriveDefaultSourceTypeForCategory,
  validateSafeSourceTitle,
  validateSafeSourceDescription,
  validateSafeSourceFilename,
  normalizeKnowledgeMimeType,
  validateKnowledgeTextContent,
  createSource,
  updateSourceMetadata,
  createSourceId,
  createSourceRevision,
  createSourceRevisionId,
  createActorId,
  createInstant,
  createProductId,
  createProductScope,
  reviseSource,
  DomainError,
  EmptySourceContentError,
  UnsafeSourceFilenameError,
  UnsupportedSourceFormatError
} from '../../src/index.js';

describe('Product knowledge intake domain rules', () => {
  it('derives deterministic TextKnowledgeSourceType from category without conflating #160 types', () => {
    expect(TEXT_KNOWLEDGE_SOURCE_TYPES).toEqual(['knowledge-document', 'policy']);
    expect(SOURCE_CATEGORIES).toContain('design');
    expect(deriveDefaultSourceTypeForCategory('policy')).toBe('policy');
    expect(deriveDefaultSourceTypeForCategory('design')).toBe('knowledge-document');
    expect(deriveDefaultSourceTypeForCategory('business-strategy')).toBe('knowledge-document');
    expect(deriveDefaultSourceTypeForCategory('feature-intent')).toBe('knowledge-document');
    expect(deriveDefaultSourceTypeForCategory('customer-feedback')).toBe('knowledge-document');
    expect(deriveDefaultSourceTypeForCategory('architecture')).toBe('knowledge-document');
    expect(deriveDefaultSourceTypeForCategory('other')).toBe('knowledge-document');
  });

  it('validates safe titles and descriptions', () => {
    expect(validateSafeSourceTitle('  Product Vision  ')).toBe('Product Vision');
    expect(() => validateSafeSourceTitle('   ')).toThrow(DomainError);
    expect(() => validateSafeSourceTitle('Title\x00Bad')).toThrow(DomainError);
    expect(() => validateSafeSourceTitle('a'.repeat(201))).toThrow(DomainError);

    expect(validateSafeSourceDescription(undefined)).toBeUndefined();
    expect(validateSafeSourceDescription('   ')).toBeUndefined();
    expect(validateSafeSourceDescription('  Design notes\nLine 2  ')).toBe('Design notes\nLine 2');
    expect(() => validateSafeSourceDescription('Bad\x00Desc')).toThrow(DomainError);
    expect(() => validateSafeSourceDescription('a'.repeat(2001))).toThrow(DomainError);
  });

  it('accepts safe .md/.txt filenames and rejects traversal, control chars, and unsupported formats', () => {
    expect(validateSafeSourceFilename('DESIGN.md')).toBe('DESIGN.md');
    expect(validateSafeSourceFilename('  vision.txt  ')).toBe('vision.txt');
    expect(validateSafeSourceFilename('Notes.MD')).toBe('Notes.MD');

    expect(() => validateSafeSourceFilename('../secret.md')).toThrow(UnsafeSourceFilenameError);
    expect(() => validateSafeSourceFilename('dir/file.md')).toThrow(UnsafeSourceFilenameError);
    expect(() => validateSafeSourceFilename('dir\\file.md')).toThrow(UnsafeSourceFilenameError);
    expect(() => validateSafeSourceFilename('C:\\plan.md')).toThrow(UnsafeSourceFilenameError);
    expect(() => validateSafeSourceFilename('bad\x00.md')).toThrow(UnsafeSourceFilenameError);
    expect(() => validateSafeSourceFilename('')).toThrow(UnsafeSourceFilenameError);

    expect(() => validateSafeSourceFilename('plan.pdf')).toThrow(UnsupportedSourceFormatError);
    expect(() => validateSafeSourceFilename('doc.docx')).toThrow(UnsupportedSourceFormatError);
    expect(() => validateSafeSourceFilename('page.html')).toThrow(UnsupportedSourceFormatError);
    expect(() => validateSafeSourceFilename('script.js')).toThrow(UnsupportedSourceFormatError);
    expect(() => validateSafeSourceFilename('icon.png')).toThrow(UnsupportedSourceFormatError);
    expect(() => validateSafeSourceFilename('.md')).toThrow(UnsupportedSourceFormatError);
  });

  it('normalizes allowed MIME types and rejects unsupported ones', () => {
    expect(normalizeKnowledgeMimeType('text/markdown; charset=utf-8')).toBe('text/markdown');
    expect(normalizeKnowledgeMimeType('TEXT/PLAIN')).toBe('text/plain');
    expect(normalizeKnowledgeMimeType(undefined, 'DESIGN.md')).toBe('text/markdown');
    expect(normalizeKnowledgeMimeType(undefined, 'notes.txt')).toBe('text/plain');
    expect(normalizeKnowledgeMimeType()).toBe('text/markdown');

    expect(() => normalizeKnowledgeMimeType('application/pdf')).toThrow(
      UnsupportedSourceFormatError
    );
    expect(() => normalizeKnowledgeMimeType('text/html')).toThrow(UnsupportedSourceFormatError);
    expect(() => normalizeKnowledgeMimeType('')).toThrow(UnsupportedSourceFormatError);
  });

  it('validates text content while preserving literal script/HTML strings as inert data', () => {
    expect(() =>
      validateKnowledgeTextContent('# Design\n<script>alert(1)</script>\t\r\n')
    ).not.toThrow();
    expect(() => validateKnowledgeTextContent('   \n\t  ')).toThrow(EmptySourceContentError);
    expect(() => validateKnowledgeTextContent('binary\x00payload')).toThrow(
      UnsupportedSourceFormatError
    );
    expect(() => validateKnowledgeTextContent('ctrl\x07bell')).toThrow(
      UnsupportedSourceFormatError
    );
  });

  it('updates mutable source metadata without altering id, scope, sourceType, or creation provenance', () => {
    const scope = createProductScope(createProductId('PROD-1'));
    const createdAt = createInstant('2026-09-15T10:00:00.000Z');
    const createdBy = createActorId('user-1');
    const updatedBy = createActorId('user-2');
    const updatedAt = createInstant('2026-09-16T12:00:00.000Z');

    const source = createSource({
      id: createSourceId('SRC-1'),
      sourceType: 'knowledge-document',
      scope,
      title: 'Initial Design',
      category: 'design',
      description: 'v1 notes',
      createdAt,
      createdBy
    });

    const updated = updateSourceMetadata(source, {
      title: 'Updated Design Spec',
      category: 'architecture',
      description: undefined,
      updatedAt,
      updatedBy
    });

    expect(updated.id).toBe(source.id);
    expect(updated.sourceType).toBe('knowledge-document');
    expect(updated.scope).toEqual(scope);
    expect(updated.createdAt).toBe(createdAt);
    expect(updated.createdBy).toBe(createdBy);
    expect(updated.title).toBe('Updated Design Spec');
    expect(updated.category).toBe('architecture');
    expect(updated.description).toBeUndefined();
    expect(updated.updatedAt).toBe(updatedAt);
    expect(updated.updatedBy).toBe(updatedBy);
    expect(Object.isFrozen(updated)).toBe(true);
  });

  it('records immutable provenance on SourceRevision across revisions', () => {
    const scope = createProductScope(createProductId('PROD-1'));
    const r1 = createSourceRevision({
      id: createSourceRevisionId('SRC-1@r1'),
      sourceId: createSourceId('SRC-1'),
      revision: 1,
      contentHash: 'hash-1',
      scope,
      originalFilename: 'DESIGN.md',
      mimeType: 'text/markdown',
      byteCount: 128,
      intakeMethod: 'upload',
      capturedBy: createActorId('user-1')
    });

    const r2 = reviseSource(r1, {
      id: createSourceRevisionId('SRC-1@r2'),
      contentHash: 'hash-2',
      mimeType: 'text/plain',
      byteCount: 64,
      intakeMethod: 'paste',
      capturedBy: createActorId('user-2')
    });

    expect(r1.originalFilename).toBe('DESIGN.md');
    expect(r1.intakeMethod).toBe('upload');
    expect(r2.revision).toBe(2);
    expect(r2.supersedes).toBe(r1.id);
    expect(r2.originalFilename).toBeUndefined();
    expect(r2.intakeMethod).toBe('paste');
    expect(r2.mimeType).toBe('text/plain');
    expect(r2.byteCount).toBe(64);
    expect(r2.capturedBy).toBe('user-2');
  });
});
