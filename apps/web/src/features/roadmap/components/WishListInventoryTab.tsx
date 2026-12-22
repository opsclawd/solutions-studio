'use client';

import React from 'react';
import type {
  FeatureInventoryWithRevisionsDto,
  FeatureOverlapCandidateDto
} from '@solutions-studio/contracts';

export interface WishListInventoryTabProps {
  readonly wishTitle: string;
  readonly wishContent: string;
  readonly features: readonly FeatureInventoryWithRevisionsDto[];
  readonly overlaps: readonly FeatureOverlapCandidateDto[];
  readonly busyMessage: string | undefined;
  readonly onWishTitleChange: (value: string) => void;
  readonly onWishContentChange: (value: string) => void;
  readonly onImportWishList: (e: React.FormEvent) => void;
  readonly onFeatureTransition: (
    feature: FeatureInventoryWithRevisionsDto,
    targetState: 'accepted' | 'deferred'
  ) => void;
  readonly onContinueToPriorities: () => void;
}

export function WishListInventoryTab({
  wishTitle,
  wishContent,
  features,
  overlaps,
  busyMessage,
  onWishTitleChange,
  onWishContentChange,
  onImportWishList,
  onFeatureTransition,
  onContinueToPriorities
}: WishListInventoryTabProps) {
  return (
    <div className="space-y-6">
      <form
        onSubmit={onImportWishList}
        className="bg-white border border-gray-200 rounded-xl p-5 space-y-3"
      >
        <h2 className="text-sm font-bold text-gray-900">Import Wish List</h2>
        <p className="text-xs text-gray-600">
          Paste product wish list notes to create an immutable source and extract grounded features.
        </p>
        <input
          type="text"
          data-testid="wishlist-title-input"
          value={wishTitle}
          onChange={(e) => onWishTitleChange(e.target.value)}
          placeholder="Wish list title"
          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
        />
        <textarea
          rows={4}
          required
          data-testid="wishlist-content-input"
          value={wishContent}
          onChange={(e) => onWishContentChange(e.target.value)}
          placeholder="- Multi-tenant SSO login&#10;- Automated billing webhooks"
          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
        />
        <button
          type="submit"
          disabled={!!busyMessage}
          data-testid="import-wishlist-btn"
          className="px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-50"
        >
          Import &amp; Extract Features
        </button>
      </form>

      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-gray-900">Feature Inventory ({features.length})</h2>
          <button
            type="button"
            onClick={onContinueToPriorities}
            className="text-xs font-semibold text-indigo-600 hover:underline"
          >
            Continue to Priorities →
          </button>
        </div>
        {overlaps.length > 0 && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
            {overlaps.length} feature overlap candidate(s) detected.
          </div>
        )}
        <div className="divide-y divide-gray-100">
          {features.map((f) => (
            <div
              key={f.item.id}
              data-testid={`feature-row-${f.item.id}`}
              className="py-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-gray-900">
                    {f.activeRevision.title}
                  </span>
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-gray-100 text-gray-700 uppercase">
                    {f.item.lifecycleState}
                  </span>
                </div>
                <p className="text-xs text-gray-600 mt-0.5">{f.activeRevision.conciseOutcome}</p>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Evidence refs: {f.activeRevision.evidence.length} · Rev: {f.item.activeRevisionId}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {f.item.lifecycleState !== 'accepted' && (
                  <button
                    type="button"
                    data-testid={`accept-feature-${f.item.id}`}
                    onClick={() => onFeatureTransition(f, 'accepted')}
                    className="px-2.5 py-1 text-xs font-semibold bg-emerald-600 text-white rounded hover:bg-emerald-700"
                  >
                    Accept
                  </button>
                )}
                {f.item.lifecycleState !== 'deferred' && (
                  <button
                    type="button"
                    data-testid={`defer-feature-${f.item.id}`}
                    onClick={() => onFeatureTransition(f, 'deferred')}
                    className="px-2.5 py-1 text-xs font-semibold bg-gray-200 text-gray-800 rounded hover:bg-gray-300"
                  >
                    Defer
                  </button>
                )}
              </div>
            </div>
          ))}
          {features.length === 0 && (
            <p className="text-xs text-gray-500 py-4">
              No features extracted yet. Import a wish list above.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
