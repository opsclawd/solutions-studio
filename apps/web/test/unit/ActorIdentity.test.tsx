import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, afterEach } from 'vitest';
import { ActorIdentity } from '../../src/features/review/components/ActorIdentity';

describe('ActorIdentity auth mode hygiene', () => {
  const origAuthMode = process.env.NEXT_PUBLIC_AUTH_MODE;

  afterEach(() => {
    if (origAuthMode === undefined) {
      delete process.env.NEXT_PUBLIC_AUTH_MODE;
    } else {
      process.env.NEXT_PUBLIC_AUTH_MODE = origAuthMode;
    }
  });

  it('hides persona switcher and dev fallback role badge when NEXT_PUBLIC_AUTH_MODE is not test', () => {
    delete process.env.NEXT_PUBLIC_AUTH_MODE;
    const html = renderToStaticMarkup(<ActorIdentity />);

    expect(html).not.toContain('data-testid="persona-select"');
    expect(html).not.toContain('data-testid="actor-role-badge"');
    expect(html).not.toContain('All Capabilities (Dev Fallback)');
    expect(html).toContain('Log In');
  });

  it('shows persona switcher and dev fallback role badge when NEXT_PUBLIC_AUTH_MODE=test', () => {
    process.env.NEXT_PUBLIC_AUTH_MODE = 'test';
    const html = renderToStaticMarkup(<ActorIdentity />);

    expect(html).toContain('data-testid="persona-select"');
    expect(html).toContain('data-testid="actor-role-badge"');
    expect(html).toContain('All Capabilities (Dev Fallback)');
    expect(html).not.toContain('>Log In<');
  });
});
