'use client';

import React, { useEffect } from 'react';
import type { RoadmapEpicDto, RoadmapRevisionDto } from '@solutions-studio/contracts';

export interface RoadmapEditModalProps {
  readonly editingRevision: RoadmapRevisionDto;
  readonly editEpicsDraft: readonly RoadmapEpicDto[];
  readonly editChangeSummary: string;
  readonly onUpdateEpicsDraft: (epics: RoadmapEpicDto[]) => void;
  readonly onChangeSummaryChange: (value: string) => void;
  readonly onClose: () => void;
  readonly onSubmit: (e: React.FormEvent) => void;
}

export function RoadmapEditModal({
  editingRevision,
  editEpicsDraft,
  editChangeSummary,
  onUpdateEpicsDraft,
  onChangeSummaryChange,
  onClose,
  onSubmit
}: RoadmapEditModalProps) {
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
      data-testid="roadmap-edit-modal"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <form
        onSubmit={onSubmit}
        className="bg-white rounded-xl shadow-xl border border-gray-200 max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <h3 className="text-base font-bold text-gray-900">
          Edit Roadmap Revision #{editingRevision.revisionNumber}
        </h3>
        <div className="space-y-3">
          {editEpicsDraft.map((epic, idx) => (
            <div
              key={epic.id}
              className="p-3 border border-gray-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div>
                <div className="font-bold text-gray-900">
                  #{idx + 1} {epic.title}
                </div>
                <div className="text-gray-500">
                  Wave {epic.releaseWave} · Repo: {epic.targetRepositorySlug ?? 'None'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => {
                    const copy = [...editEpicsDraft];
                    const t = copy[idx]!;
                    copy[idx] = copy[idx - 1]!;
                    copy[idx - 1] = t;
                    onUpdateEpicsDraft(copy);
                  }}
                  className="px-2 py-1 border border-gray-300 rounded disabled:opacity-40"
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={idx === editEpicsDraft.length - 1}
                  onClick={() => {
                    const copy = [...editEpicsDraft];
                    const t = copy[idx]!;
                    copy[idx] = copy[idx + 1]!;
                    copy[idx + 1] = t;
                    onUpdateEpicsDraft(copy);
                  }}
                  className="px-2 py-1 border border-gray-300 rounded disabled:opacity-40"
                >
                  ↓
                </button>
              </div>
            </div>
          ))}
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">Change Summary</label>
          <input
            type="text"
            required
            data-testid="edit-change-summary-input"
            value={editChangeSummary}
            onChange={(e) => onChangeSummaryChange(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg"
          />
        </div>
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
            data-testid="save-roadmap-edit-btn"
            className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg"
          >
            Save Founder Revision
          </button>
        </div>
      </form>
    </div>
  );
}
