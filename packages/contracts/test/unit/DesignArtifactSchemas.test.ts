import { describe, expect, it } from 'vitest';
import {
  DesignOverrideDeclarationDtoSchema,
  GetDesignContextQuerySchema,
  ImportDesignArtifactJsonRequestDtoSchema
} from '../../src/index.js';

describe('DesignArtifact contracts schemas', () => {
  it('validates conditional override declaration rules', () => {
    expect(
      DesignOverrideDeclarationDtoSchema.safeParse({
        declaresOverride: true,
        rationale: 'Updated checkout spacing',
        overriddenRefs: ['DESIGN.md']
      }).success
    ).toBe(true);

    expect(
      DesignOverrideDeclarationDtoSchema.safeParse({
        declaresOverride: true,
        rationale: '',
        overriddenRefs: []
      }).success
    ).toBe(false);

    expect(
      DesignOverrideDeclarationDtoSchema.safeParse({
        declaresOverride: false,
        overriddenRefs: ['DESIGN.md']
      }).success
    ).toBe(false);
  });

  it('validates import JSON request and design-context query params', () => {
    const valid = ImportDesignArtifactJsonRequestDtoSchema.safeParse({
      artifactKind: 'product-design-system',
      title: 'Studio System',
      sourceTool: 'claude-design',
      files: [{ relativePath: 'DESIGN.md', textContent: '# Design' }]
    });
    expect(valid.success).toBe(true);

    const query = GetDesignContextQuerySchema.parse({
      initiativeId: 'init-1',
      maxTextBytesPerFile: '4096'
    });
    expect(query.maxTextBytesPerFile).toBe(4096);
  });
});
