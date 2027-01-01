'use client';

import React from 'react';
import { formatElapsedDuration } from './useNonOverlappingPolling';

export interface AsyncOperationProgressBannerProps {
  readonly statusMessage: string | null;
  readonly elapsedSeconds: number;
  readonly testId?: string;
}

export function AsyncOperationProgressBanner({
  statusMessage,
  elapsedSeconds,
  testId = 'async-operation-progress'
}: AsyncOperationProgressBannerProps) {
  if (!statusMessage) {
    return null;
  }

  return (
    <div
      data-testid={testId}
      className="p-2.5 text-xs rounded bg-blue-50 text-blue-900 border border-blue-200 flex items-center justify-between gap-2"
    >
      <span className="flex items-center gap-2">
        <span className="inline-block h-2 w-2 rounded-full bg-blue-600 animate-pulse" />
        <span>{statusMessage}</span>
      </span>
      <span className="font-mono text-[11px] text-blue-700 shrink-0">
        Elapsed: {formatElapsedDuration(elapsedSeconds * 1000)}
      </span>
    </div>
  );
}
