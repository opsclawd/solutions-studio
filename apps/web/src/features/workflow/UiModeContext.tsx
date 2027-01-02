'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';

export type UiMode = 'basic' | 'advanced';

export const UI_MODE_STORAGE_KEY = 'solutions-studio:ui-mode';

export interface UiModeContextValue {
  readonly uiMode: UiMode;
  readonly setUiMode: (mode: UiMode) => void;
}

const DEFAULT_UI_MODE_CONTEXT: UiModeContextValue = {
  uiMode: 'basic',
  setUiMode: () => {}
};

const UiModeContext = createContext<UiModeContextValue>(DEFAULT_UI_MODE_CONTEXT);

export function parseUiMode(raw: string | null | undefined): UiMode | undefined {
  if (typeof raw !== 'string') return undefined;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'basic' || normalized === 'advanced') {
    return normalized;
  }
  return undefined;
}

function getSafeLocalStorage(): Storage | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function resolveInitialUiMode(options?: {
  readonly search?: string;
  readonly storage?: Pick<Storage, 'getItem'>;
}): UiMode {
  const search = options?.search;
  if (search) {
    try {
      const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
      const fromQuery = parseUiMode(params.get('uiMode'));
      if (fromQuery) {
        return fromQuery;
      }
    } catch {
      // Ignore malformed search strings
    }
  }

  try {
    const fromStorage = parseUiMode(options?.storage?.getItem(UI_MODE_STORAGE_KEY));
    if (fromStorage) {
      return fromStorage;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }

  return 'basic';
}

export function persistUiMode(mode: UiMode, storage?: Pick<Storage, 'setItem'>): void {
  if (!storage) return;
  try {
    storage.setItem(UI_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota or security errors
  }
}

export interface UiModeProviderProps {
  readonly children: React.ReactNode;
  readonly initialMode?: UiMode;
}

export function UiModeProvider({ children, initialMode }: UiModeProviderProps) {
  const pathname = usePathname();
  const [uiMode, setUiModeState] = useState<UiMode>(initialMode ?? 'basic');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const resolved = resolveInitialUiMode({
      search: window.location.search,
      storage: getSafeLocalStorage()
    });
    setUiModeState(resolved);
  }, [pathname]);

  const setUiMode = useCallback((nextMode: UiMode) => {
    setUiModeState(nextMode);
    persistUiMode(nextMode, getSafeLocalStorage());
  }, []);

  const value = useMemo<UiModeContextValue>(
    () => ({
      uiMode,
      setUiMode
    }),
    [uiMode, setUiMode]
  );

  return <UiModeContext.Provider value={value}>{children}</UiModeContext.Provider>;
}

export function useUiMode(): UiModeContextValue {
  return useContext(UiModeContext);
}
