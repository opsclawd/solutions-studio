'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type { ClarificationProposalDto } from '@solutions-studio/contracts';
import type { PrepopulatedScreenRow } from '../../epic/state/designReconciliationHelpers';
import { useDesignAssetThumbnails } from '../../epic/state/useDesignAssetThumbnails';
import { buildScopedWorkflowUrl } from '../../workflow/routes';
import type { Step3BlockerItem } from '../state/step3ScopeDesign';

export interface Step3ActionNeededSectionProps {
  readonly productId: string;
  readonly initiativeId: string;
  readonly sessionId?: string;
  readonly blockerItems: readonly Step3BlockerItem[];
  readonly proposals: readonly ClarificationProposalDto[];
  readonly designArtifactId?: string;
  readonly designRevisionId?: string;
  readonly screenRows: readonly PrepopulatedScreenRow[];
  readonly confirmedScreens: ReadonlySet<string>;
  readonly disabled: boolean;
  readonly busyKey?: string;
  readonly onResolveBlocker: (
    item: Step3BlockerItem,
    action: 'accept' | 'verify' | 'dismiss',
    customNote?: string
  ) => void;
  readonly onConfirmDesignScreen: (
    row: PrepopulatedScreenRow,
    matched: boolean,
    note?: string
  ) => void;
}

export function Step3ActionNeededSection({
  productId,
  initiativeId,
  sessionId,
  blockerItems,
  proposals,
  designArtifactId,
  designRevisionId,
  screenRows,
  confirmedScreens,
  disabled,
  busyKey,
  onResolveBlocker,
  onConfirmDesignScreen
}: Step3ActionNeededSectionProps) {
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [draftNote, setDraftNote] = useState('');
  const [adjustingScreenId, setAdjustingScreenId] = useState<string | undefined>(undefined);
  const [screenNote, setScreenNote] = useState('');

  const thumbnails = useDesignAssetThumbnails({
    productId,
    initiativeId,
    artifactId: designArtifactId,
    revisionId: designRevisionId,
    assets: screenRows.map((r) => r.asset)
  });

  if (blockerItems.length === 0 && screenRows.length === 0) {
    return null;
  }

  return (
    <section data-testid="step3-action-needed" aria-label="Action Needed" className="space-y-4">
      {blockerItems.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-white p-5 shadow-xs space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Action Needed ({blockerItems.length})
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Confirm or adjust these plain-English planning choices before generating stories.
            </p>
          </div>

          <div className="space-y-3">
            {blockerItems.map((item) => {
              const isBusy = busyKey === item.id;
              const isEditing = editingId === item.id;
              const hasLinkedProposal = Boolean(
                item.kind === 'founder-decision' &&
                sessionId &&
                item.linkedProposalId &&
                proposals.some((p) => p.id === item.linkedProposalId && p.status === 'OPEN')
              );
              const isUnlinkedFounderDecision =
                item.kind === 'founder-decision' && !hasLinkedProposal;

              return (
                <article
                  key={item.id}
                  data-testid={`step3-blocker-card-${item.kind}-${item.key}`}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 max-w-2xl">
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                          {item.kind === 'conflict'
                            ? 'Conflict'
                            : item.kind === 'assumption'
                              ? 'Assumption'
                              : item.kind === 'founder-decision'
                                ? 'Founder Decision'
                                : 'Suggested Choice'}
                        </span>
                        <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed">{item.summary}</p>
                      {item.rationale && (
                        <p className="text-[11px] text-slate-500">{item.rationale}</p>
                      )}
                    </div>
                  </div>

                  {isUnlinkedFounderDecision ? (
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <Link
                        href={buildScopedWorkflowUrl('/guided', {
                          productId,
                          initiativeId,
                          sessionId,
                          step: '2'
                        })}
                        data-testid={`step3-resolve-step2-${item.key}`}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
                      >
                        Resolve in Step 2 (Questions) →
                      </Link>
                      <Link
                        href={buildScopedWorkflowUrl('/discovery', {
                          productId,
                          initiativeId,
                          sessionId
                        })}
                        data-testid={`step3-resolve-queue-${item.key}`}
                        className="text-xs font-medium text-slate-600 hover:text-indigo-700 underline underline-offset-2"
                      >
                        Open Founder Decision Queue →
                      </Link>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={disabled || isBusy}
                          data-testid={`step3-blocker-accept-${item.key}`}
                          onClick={() => onResolveBlocker(item, 'accept')}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
                        >
                          {isBusy ? 'Saving…' : 'Approve / Accept'}
                        </button>
                        {item.kind !== 'engineering-decision' && (
                          <button
                            type="button"
                            disabled={disabled || isBusy}
                            data-testid={`step3-blocker-adjust-${item.key}`}
                            onClick={() => {
                              setEditingId(isEditing ? undefined : item.id);
                              setDraftNote('');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            Adjust
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={disabled || isBusy}
                          data-testid={`step3-blocker-dismiss-${item.key}`}
                          onClick={() => {
                            onResolveBlocker(item, 'dismiss', isEditing ? draftNote : undefined);
                            if (isEditing) {
                              setEditingId(undefined);
                              setDraftNote('');
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                        >
                          Dismiss
                        </button>
                      </div>

                      {isEditing && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="text"
                            data-testid={`step3-blocker-note-input-${item.key}`}
                            value={draftNote}
                            onChange={(e) => setDraftNote(e.target.value)}
                            placeholder="Describe how you want this handled…"
                            className="flex-1 min-w-[220px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            disabled={disabled || isBusy || !draftNote.trim()}
                            data-testid={`step3-blocker-save-note-${item.key}`}
                            onClick={() => {
                              onResolveBlocker(item, 'verify', draftNote);
                              setEditingId(undefined);
                              setDraftNote('');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Save Adjustment
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {screenRows.length > 0 && (
        <div
          data-testid="step3-design-checks"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
        >
          <div>
            <h3 className="text-base font-bold text-slate-900">
              UI Design Check ({screenRows.length})
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Confirm that each attached screen matches what you want to ship.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {screenRows.map((row) => {
              const thumb = thumbnails[row.asset.assetId];
              const isConfirmed =
                confirmedScreens.has(row.screenId) || confirmedScreens.has(row.observationId);
              const isBusy = busyKey === `screen:${row.screenId}`;
              const isAdjusting = adjustingScreenId === row.screenId;

              return (
                <article
                  key={row.screenId}
                  data-testid={`step3-design-card-${row.screenId}`}
                  className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-20 h-16 rounded-md border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center">
                      {thumb?.status === 'loaded' && thumb.url ? (
                        <img
                          src={thumb.url}
                          alt={row.label}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[10px] text-slate-400">Preview</span>
                      )}
                    </div>
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-sm font-bold text-slate-900 truncate">{row.label}</h4>
                        {isConfirmed && (
                          <span
                            data-testid={`step3-design-confirmed-${row.screenId}`}
                            className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800"
                          >
                            Confirmed
                          </span>
                        )}
                      </div>
                      {row.route && (
                        <p className="text-[11px] text-slate-500 truncate">{row.route}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={disabled || isBusy}
                      data-testid={`step3-design-match-${row.screenId}`}
                      onClick={() => onConfirmDesignScreen(row, true)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {isBusy ? 'Saving…' : 'Matches my design ✓'}
                    </button>
                    <button
                      type="button"
                      disabled={disabled || isBusy}
                      data-testid={`step3-design-adjust-${row.screenId}`}
                      onClick={() => {
                        setAdjustingScreenId(isAdjusting ? undefined : row.screenId);
                        setScreenNote('');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Needs adjustment
                    </button>
                  </div>

                  {isAdjusting && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="text"
                        data-testid={`step3-design-note-input-${row.screenId}`}
                        value={screenNote}
                        onChange={(e) => setScreenNote(e.target.value)}
                        placeholder="What should change on this screen?"
                        className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={disabled || isBusy || !screenNote.trim()}
                        data-testid={`step3-design-save-note-${row.screenId}`}
                        onClick={() => {
                          onConfirmDesignScreen(row, false, screenNote);
                          setAdjustingScreenId(undefined);
                          setScreenNote('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
                      >
                        Save Note
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
