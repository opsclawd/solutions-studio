import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn()
  }),
  usePathname: () => '/guided'
}));

import { GuidedWorkspaceShell } from '@/features/guided/components/GuidedWorkspaceShell';
import { FounderWorkflowShell } from '@/features/workflow/components/FounderWorkflowShell';

describe('GuidedWorkspaceShell & FounderWorkflowShell mode toggle', () => {
  it('renders GuidedWorkspaceShell with 5-step progress bar, next-action card, and mode toggle', () => {
    const html = renderToStaticMarkup(
      React.createElement(GuidedWorkspaceShell, {
        productId: 'prod-1',
        initiativeId: 'init-1',
        initialStep: '4'
      })
    );

    expect(html).toContain('data-testid="ui-mode-toggle"');
    expect(html).toContain('data-testid="ui-mode-basic"');
    expect(html).toContain('data-testid="ui-mode-advanced"');
    expect(html).toContain('data-testid="guided-stepper"');
    expect(html).toContain('data-testid="guided-step-1"');
    expect(html).toContain('data-testid="guided-step-2"');
    expect(html).toContain('data-testid="guided-step-3"');
    expect(html).toContain('data-testid="guided-step-4"');
    expect(html).toContain('data-testid="guided-step-5"');
    expect(html).toContain('Upload &amp; Setup');
    expect(html).toContain('Clarify &amp; Approve');
    expect(html).toContain('Scope &amp; Design');
    expect(html).toContain('Review Stories');
    expect(html).toContain('Export &amp; Build');
    expect(html).toContain('data-testid="guided-next-action-card"');
    expect(html).toContain('data-testid="guided-step-panel-4"');
    expect(html).toContain('data-testid="guided-step-advanced-link"');
    expect(html).toContain('/epic?productId=prod-1&amp;initiativeId=init-1');
  });

  it('renders GuidedStep3ScopeDesign when initialStep is 3', () => {
    const html = renderToStaticMarkup(
      React.createElement(GuidedWorkspaceShell, {
        productId: 'prod-1',
        initiativeId: 'init-1',
        initialStep: '3'
      })
    );

    expect(html).toContain('data-testid="guided-step-3-scope-design"');
    expect(html).not.toContain('data-testid="guided-step-panel-3"');
  });

  it('renders GuidedStep1UploadSetup when initialStep is 1', () => {
    const html = renderToStaticMarkup(
      React.createElement(GuidedWorkspaceShell, {
        productId: 'prod-1',
        initiativeId: 'init-1',
        initialStep: '1'
      })
    );

    expect(html).toContain('data-testid="guided-step-1-upload-setup"');
    expect(html).not.toContain('data-testid="guided-step-panel-1"');
  });

  it('renders GuidedStep2ClarifyApprove when initialStep is 2', () => {
    const html = renderToStaticMarkup(
      React.createElement(GuidedWorkspaceShell, {
        productId: 'prod-1',
        initiativeId: 'init-1',
        initialStep: '2'
      })
    );

    expect(html).toContain('data-testid="guided-step-2-clarify-approve"');
    expect(html).not.toContain('data-testid="guided-step-panel-2"');
  });

  it('renders Step 5 advanced deep-link to /epic?stage=export', () => {
    const html = renderToStaticMarkup(
      React.createElement(GuidedWorkspaceShell, {
        productId: 'prod-1',
        initialStep: '5'
      })
    );

    expect(html).toContain('data-testid="guided-step-panel-5"');
    expect(html).toContain('/epic?productId=prod-1&amp;stage=export');
  });

  it('renders Basic | Advanced toggle inside FounderWorkflowShell header', () => {
    const html = renderToStaticMarkup(
      <FounderWorkflowShell currentView="epic" productId="prod-1">
        <div>Epic body</div>
      </FounderWorkflowShell>
    );

    expect(html).toContain('data-testid="ui-mode-toggle"');
    expect(html).toContain('data-testid="ui-mode-basic"');
    expect(html).toContain('data-testid="ui-mode-advanced"');
    expect(html).toContain('Epic body');
  });
});
