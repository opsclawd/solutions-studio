import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('next/navigation', () => ({
  usePathname: () => '/guided'
}));

import {
  parseUiMode,
  persistUiMode,
  resolveInitialUiMode,
  UI_MODE_STORAGE_KEY,
  UiModeProvider,
  useUiMode
} from '@/features/workflow/UiModeContext';

function UiModeProbe() {
  const { uiMode } = useUiMode();
  return React.createElement(
    'div',
    { 'data-testid': 'ui-mode-probe', 'data-mode': uiMode },
    uiMode
  );
}

describe('UiModeContext', () => {
  it('parses valid uiMode values and rejects invalid values', () => {
    expect(parseUiMode('basic')).toBe('basic');
    expect(parseUiMode('ADVANCED')).toBe('advanced');
    expect(parseUiMode('  Basic  ')).toBe('basic');
    expect(parseUiMode('expert')).toBeUndefined();
    expect(parseUiMode('')).toBeUndefined();
    expect(parseUiMode(undefined)).toBeUndefined();
  });

  it('resolves initial mode with URL override taking precedence over localStorage', () => {
    const storage = {
      getItem: (key: string) => (key === UI_MODE_STORAGE_KEY ? 'advanced' : null)
    };

    expect(resolveInitialUiMode({ search: '?uiMode=basic', storage })).toBe('basic');
    expect(
      resolveInitialUiMode({ search: '?uiMode=advanced', storage: { getItem: () => 'basic' } })
    ).toBe('advanced');
    expect(resolveInitialUiMode({ search: '?uiMode=invalid', storage })).toBe('advanced');
    expect(resolveInitialUiMode({ search: '', storage })).toBe('advanced');
    expect(resolveInitialUiMode({ search: '', storage: { getItem: () => null } })).toBe('basic');
    expect(resolveInitialUiMode()).toBe('basic');
  });

  it('persists uiMode safely and tolerates throwing storage', () => {
    const store = new Map<string, string>();
    persistUiMode('advanced', {
      setItem: (k, v) => {
        store.set(k, v);
      }
    });
    expect(store.get(UI_MODE_STORAGE_KEY)).toBe('advanced');

    expect(() =>
      persistUiMode('basic', {
        setItem: () => {
          throw new Error('QuotaExceeded');
        }
      })
    ).not.toThrow();
  });

  it('renders UiModeProvider with default basic and respects initialMode', () => {
    const defaultHtml = renderToStaticMarkup(
      <UiModeProvider>
        <UiModeProbe />
      </UiModeProvider>
    );
    expect(defaultHtml).toContain('data-mode="basic"');

    const advancedHtml = renderToStaticMarkup(
      <UiModeProvider initialMode="advanced">
        <UiModeProbe />
      </UiModeProvider>
    );
    expect(advancedHtml).toContain('data-mode="advanced"');
  });

  it('returns safe default when useUiMode is called outside UiModeProvider', () => {
    const html = renderToStaticMarkup(React.createElement(UiModeProbe));
    expect(html).toContain('data-mode="basic"');
  });
});
