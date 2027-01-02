import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { RequirementRevisionDto } from '@solutions-studio/contracts';
import { createInstant } from '@solutions-studio/domain';
import { RequirementList } from '../../src/features/review/components/RequirementList';

const NOW = createInstant('2026-12-23T12:00:00.000Z');

function makeRevision(
  id: string,
  overrides: Partial<RequirementRevisionDto> = {}
): RequirementRevisionDto {
  return {
    id,
    requirementId: `REQ-${id}`,
    productId: 'prod-1',
    revisionNumber: 1,
    statement: `Requirement ${id}`,
    rationale: 'Needed',
    category: 'FUNCTIONAL',
    priority: 'MUST',
    origin: 'EXPLICIT_SOURCE',
    reviewState: 'PENDING',
    resolutionState: 'CLEAR',
    sourceProvenanceIds: ['sp-1'],
    createdAt: NOW,
    updatedAt: NOW,
    createdBy: 'agent-1',
    ...overrides
  } as RequirementRevisionDto;
}

describe('RequirementList bulk approval in default Flat view (#243)', () => {
  it('renders Accept N Clear and rationale input in default Flat view for clear pending requirements', () => {
    const html = renderToStaticMarkup(
      <RequirementList
        revisions={[
          makeRevision('1', { reviewState: 'PENDING', resolutionState: 'CLEAR' }),
          makeRevision('2', { reviewState: 'PENDING', resolutionState: 'CLEAR' }),
          makeRevision('3', { reviewState: 'PENDING', resolutionState: 'CONFLICTED' }),
          makeRevision('4', { reviewState: 'PENDING', resolutionState: 'SUPERSEDED' }),
          makeRevision('5', { reviewState: 'ACCEPTED', resolutionState: 'CLEAR' })
        ]}
        onSelect={vi.fn()}
        onAcceptGroup={vi.fn(async () => {})}
      />
    );

    expect(html).toContain('data-testid="group-accept-rationale"');
    expect(html).toContain('data-testid="accept-group-ALL"');
    expect(html).toContain('Accept 2 Clear');
    expect(html).toContain('All Requirements (5)');
  });

  it('hides Accept N Clear and rationale input in Flat view when no clear pending requirements exist', () => {
    const html = renderToStaticMarkup(
      <RequirementList
        revisions={[
          makeRevision('1', { reviewState: 'ACCEPTED', resolutionState: 'CLEAR' }),
          makeRevision('2', { reviewState: 'PENDING', resolutionState: 'CONFLICTED' })
        ]}
        onSelect={vi.fn()}
        onAcceptGroup={vi.fn(async () => {})}
      />
    );

    expect(html).not.toContain('data-testid="accept-group-ALL"');
    expect(html).not.toContain('data-testid="group-accept-rationale"');
  });
});
