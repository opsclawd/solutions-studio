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

vi.mock('@/features/guided/components/GuidedWorkspaceShell', () => ({
  GuidedWorkspaceShell: ({
    productId,
    initiativeId,
    initialStep
  }: {
    productId?: string;
    initiativeId?: string;
    initialStep?: string;
  }) =>
    React.createElement('div', {
      'data-testid': 'guided-workspace-shell',
      'data-product': productId,
      'data-initiative': initiativeId,
      'data-step': initialStep
    })
}));

import ReviewPage from '@/app/review/page';
import HandoffPage from '@/app/handoff/page';
import GuidedPage from '@/app/guided/page';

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

  it('resolves Promise searchParams in GuidedPage and passes scope and step', async () => {
    const element = await GuidedPage({
      searchParams: Promise.resolve({
        productId: 'prod-9',
        initiativeId: 'init-2',
        step: '4'
      })
    });
    const html = renderToStaticMarkup(element);

    expect(html).toContain('data-testid="guided-workspace-shell"');
    expect(html).toContain('data-product="prod-9"');
    expect(html).toContain('data-initiative="init-2"');
    expect(html).toContain('data-step="4"');
  });
});
