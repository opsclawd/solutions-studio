'use client';

import React, { useEffect } from 'react';
import type { InitiativeDto, RoadmapEpicDto } from '@solutions-studio/contracts';

export interface EpicSelectionModalProps {
  readonly selectingEpic: RoadmapEpicDto;
  readonly initiatives: readonly InitiativeDto[];
  readonly selectionMode: 'create' | 'reuse';
  readonly reuseInitiativeId: string;
  readonly selectionName: string;
  readonly selectionRationale: string;
  readonly onSelectionModeChange: (mode: 'create' | 'reuse') => void;
  readonly onReuseInitiativeIdChange: (id: string) => void;
  readonly onSelectionNameChange: (name: string) => void;
  readonly onSelectionRationaleChange: (rationale: string) => void;
  readonly onClose: () => void;
  readonly onSubmit: (e: React.FormEvent) => void;
}

export function EpicSelectionModal({
  selectingEpic,
  initiatives,
  selectionMode,
  reuseInitiativeId,
  selectionName,
  selectionRationale,
  onSelectionModeChange,
  onReuseInitiativeIdChange,
  onSelectionNameChange,
  onSelectionRationaleChange,
  onClose,
  onSubmit
}: EpicSelectionModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="epic-selection-modal"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <form
        onSubmit={onSubmit}
        className="bg-white rounded-xl shadow-xl border border-gray-200 max-w-lg w-full p-6 space-y-4"
      >
        <h3 className="text-base font-bold text-gray-900">Select Epic: {selectingEpic.title}</h3>
        <p className="text-xs text-gray-600">
          Target Repository: <strong>{selectingEpic.targetRepositorySlug}</strong> · Pinned
          Features: {selectingEpic.featureMappings.length}
        </p>
        <div className="flex gap-3 text-xs">
          <label className="flex items-center gap-1.5">
            <input
              type="radio"
              checked={selectionMode === 'create'}
              onChange={() => onSelectionModeChange('create')}
            />
            Create New Scoped Initiative
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="radio"
              checked={selectionMode === 'reuse'}
              onChange={() => onSelectionModeChange('reuse')}
            />
            Reuse Existing Initiative
          </label>
        </div>
        {selectionMode === 'create' ? (
          <input
            type="text"
            required
            data-testid="selection-name-input"
            value={selectionName}
            onChange={(e) => onSelectionNameChange(e.target.value)}
            placeholder="Initiative name"
            className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg"
          />
        ) : (
          <select
            required
            value={reuseInitiativeId}
            onChange={(e) => onReuseInitiativeIdChange(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg bg-white"
          >
            <option value="">-- Select initiative --</option>
            {initiatives
              .filter((i) => !i.isLegacy && i.lifecycleState !== 'ARCHIVED')
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.lifecycleState})
                </option>
              ))}
          </select>
        )}
        <input
          type="text"
          data-testid="selection-rationale-input"
          value={selectionRationale}
          onChange={(e) => onSelectionRationaleChange(e.target.value)}
          placeholder="Selection rationale (optional)"
          className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs bg-gray-100 rounded-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            data-testid="confirm-epic-selection-btn"
            className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg"
          >
            Confirm &amp; Pin Initiative
          </button>
        </div>
      </form>
    </div>
  );
}
