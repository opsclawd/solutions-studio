import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@/features/review/components/ReviewWorkspace', () => ({
  ReviewWorkspace: ({ baselineId }: { baselineId?: string }) =>
    React.createElement('div', { 'data-testid': 'review-workspace', 'data-baseline': baselineId })
}));

vi.mock('@/features/handoff/components/EngineeringHandoffWorkspace', () => ({
  EngineeringHandoffWorkspace: ({
    baselineId,
    candidateSha
  }: {
    baselineId?: string;
    candidateSha?: string;
  }) =>
    React.createElement('div', {
      'data-testid': 'handoff-workspace',
      'data-baseline': baselineId,
      'data-sha': candidateSha
    })
}));

import ReviewPage from '@/app/review/page';
import HandoffPage from '@/app/handoff/page';

describe('Next.js 15 async searchParams pages', () => {
  it('resolves Promise searchParams in ReviewPage and passes baselineId', async () => {
    const element = await ReviewPage({
      searchParams: Promise.resolve({ baselineId: 'BASE-123' })
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('data-testid="review-workspace"');
    expect(html).toContain('data-baseline="BASE-123"');
  });

  it('resolves Promise searchParams in HandoffPage and passes baselineId and candidateSha', async () => {
    const element = await HandoffPage({
      searchParams: Promise.resolve({ baselineId: 'BASE-456', candidateSha: 'abc1234' })
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('data-testid="handoff-workspace"');
    expect(html).toContain('data-baseline="BASE-456"');
    expect(html).toContain('data-sha="abc1234"');
  });
});
