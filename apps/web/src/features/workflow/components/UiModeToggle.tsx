'use client';

import React from 'react';
import type { UiMode } from '../UiModeContext';

export interface UiModeToggleProps {
  readonly activeMode: UiMode;
  readonly onSelectMode: (mode: UiMode) => void;
  readonly tone?: 'dark' | 'light';
}

export function UiModeToggle({ activeMode, onSelectMode, tone = 'dark' }: UiModeToggleProps) {
  const containerClass =
    tone === 'dark'
      ? 'inline-flex items-center rounded-md border border-slate-700 bg-slate-800 p-0.5 text-xs shrink-0'
      : 'inline-flex items-center rounded-md border border-slate-300 bg-slate-100 p-0.5 text-xs shrink-0';

  const getButtonClass = (mode: UiMode) => {
    const isActive = activeMode === mode;
    if (tone === 'dark') {
      return isActive
        ? 'px-2.5 py-1 rounded font-semibold bg-indigo-600 text-white shadow-xs transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-300'
        : 'px-2.5 py-1 rounded font-medium text-slate-300 hover:text-white hover:bg-slate-700/70 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-300';
    }
    return isActive
      ? 'px-2.5 py-1 rounded font-semibold bg-indigo-600 text-white shadow-xs transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-600'
      : 'px-2.5 py-1 rounded font-medium text-slate-700 hover:text-slate-900 hover:bg-white transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-600';
  };

  return (
    <div
      role="group"
      aria-label="Workspace mode"
      data-testid="ui-mode-toggle"
      className={containerClass}
    >
      <button
        type="button"
        data-testid="ui-mode-basic"
        aria-pressed={activeMode === 'basic'}
        onClick={() => onSelectMode('basic')}
        className={getButtonClass('basic')}
      >
        Basic
      </button>
      <button
        type="button"
        data-testid="ui-mode-advanced"
        aria-pressed={activeMode === 'advanced'}
        onClick={() => onSelectMode('advanced')}
        className={getButtonClass('advanced')}
      >
        Advanced
      </button>
    </div>
  );
}
