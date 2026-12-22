'use client';

import React from 'react';
import Link from 'next/link';
import type {
  InitiativeSelectionRecordDto,
  RoadmapEpicDto,
  RoadmapRevisionDto,
  RoadmapStalenessReportDto
} from '@solutions-studio/contracts';

export interface ProposedRoadmapTabProps {
  readonly productId: string;
  readonly displayRevision: RoadmapRevisionDto | undefined;
  readonly staleness: RoadmapStalenessReportDto | undefined;
  readonly selections: readonly InitiativeSelectionRecordDto[];
  readonly approvalRationale: string;
  readonly busyMessage: string | undefined;
  readonly onApprovalRationaleChange: (value: string) => void;
  readonly onGenerateRoadmap: () => void;
  readonly onOpenEditModal: (rev: RoadmapRevisionDto) => void;
  readonly onApproveRevision: (rev: RoadmapRevisionDto) => void;
  readonly onOpenSelectEpicModal: (epic: RoadmapEpicDto) => void;
}

export function ProposedRoadmapTab({
  productId,
  displayRevision,
  staleness,
  selections,
  approvalRationale,
  busyMessage,
  onApprovalRationaleChange,
  onGenerateRoadmap,
  onOpenEditModal,
  onApproveRevision,
  onOpenSelectEpicModal
}: ProposedRoadmapTabProps) {
  if (!displayRevision) {
    return (
      <div className="bg-white border border-gray-200 rounded-xl p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-gray-800">
          No roadmap generated yet for this product.
        </p>
        <button
          type="button"
          data-testid="generate-roadmap-empty-btn"
          onClick={onGenerateRoadmap}
          className="px-4 py-2 bg-purple-600 text-white text-xs font-semibold rounded-lg hover:bg-purple-700"
        >
          Generate Proposed Roadmap
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-gray-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 text-xs">
          <div className="font-bold text-gray-900">
            Revision #{displayRevision.revisionNumber} ({displayRevision.revisionOrigin})
          </div>
          <div className="text-gray-600">
            Epics: {displayRevision.coverageSummary.epicCount} (Executable:{' '}
            {displayRevision.coverageSummary.executableEpicCount}) · Deferred:{' '}
            {displayRevision.coverageSummary.deferredVisibleCount} · Blocking Conflicts:{' '}
            {displayRevision.coverageSummary.blockingConflictCount}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="edit-roadmap-btn"
            onClick={() => onOpenEditModal(displayRevision)}
            className="px-3 py-1.5 bg-gray-800 text-white text-xs font-semibold rounded-lg hover:bg-gray-900"
          >
            Edit Sequence / Target Repo
          </button>
          <input
            type="text"
            data-testid="approval-rationale-input"
            value={approvalRationale}
            onChange={(e) => onApprovalRationaleChange(e.target.value)}
            placeholder="Approval rationale (optional)"
            className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg"
          />
          <button
            type="button"
            data-testid="approve-roadmap-btn"
            disabled={
              !!busyMessage ||
              displayRevision.authority === 'founder-approved' ||
              !!staleness?.isStale
            }
            onClick={() => onApproveRevision(displayRevision)}
            className="px-4 py-1.5 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 disabled:opacity-50"
          >
            {displayRevision.authority === 'founder-approved'
              ? 'Approved'
              : 'Approve Exact Revision'}
          </button>
        </div>
      </div>

      {displayRevision.conflicts.length > 0 && (
        <div
          data-testid="roadmap-conflicts-panel"
          className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-2"
        >
          <h3 className="text-xs font-bold text-red-900">
            Dependency &amp; Repository Warnings ({displayRevision.conflicts.length})
          </h3>
          {displayRevision.conflicts.map((c) => (
            <div key={c.id} className="text-xs text-red-800">
              <strong>[{c.severity}]</strong> {c.message}
            </div>
          ))}
        </div>
      )}

      <div className="space-y-4">
        {[...displayRevision.epics]
          .sort((a, b) => a.sequenceOrder - b.sequenceOrder)
          .map((epic) => {
            const existingSel = selections.find(
              (s) => s.roadmapRevisionId === displayRevision.id && s.roadmapEpicId === epic.id
            );
            return (
              <div
                key={epic.id}
                data-testid={`roadmap-epic-card-${epic.id}`}
                className="bg-white border border-gray-200 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-indigo-100 text-indigo-800">
                        Wave {epic.releaseWave} · Seq #{epic.sequenceOrder}
                      </span>
                      <h3 className="text-base font-bold text-gray-900">{epic.title}</h3>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded uppercase ${
                          epic.executability === 'executable'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {epic.executability}
                      </span>
                    </div>
                    <p className="text-xs text-gray-700 mt-1">{epic.outcome}</p>
                    <p className="text-[11px] text-gray-500 mt-1">
                      Target Repo: <strong>{epic.targetRepositorySlug ?? 'None'}</strong> · Evidence
                      Refs: {epic.sourceEvidenceRefs.length} · Risk: {epic.riskLevel}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {existingSel ? (
                      <Link
                        href={`/discovery?productId=${encodeURIComponent(productId)}&initiativeId=${encodeURIComponent(existingSel.initiativeId)}`}
                        data-testid={`open-selected-initiative-${epic.id}`}
                        className="px-3 py-1.5 bg-teal-600 text-white text-xs font-semibold rounded-lg hover:bg-teal-700"
                      >
                        Open Selected Initiative →
                      </Link>
                    ) : (
                      <button
                        type="button"
                        data-testid={`select-epic-btn-${epic.id}`}
                        disabled={
                          displayRevision.authority !== 'founder-approved' ||
                          epic.executability !== 'executable' ||
                          !!staleness?.isStale
                        }
                        onClick={() => onOpenSelectEpicModal(epic)}
                        className="px-3 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-40"
                      >
                        Select Epic → Initiative
                      </button>
                    )}
                  </div>
                </div>

                <div className="border-t border-gray-100 pt-2">
                  <div className="text-[11px] font-semibold text-gray-600 mb-1">
                    Mapped Features ({epic.featureMappings.length}):
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {epic.featureMappings.map((m) => (
                      <span
                        key={m.featureId}
                        className="px-2 py-0.5 text-[11px] bg-gray-100 text-gray-700 rounded border border-gray-200"
                      >
                        {m.featureId} ({m.roleInEpic}) · rev: {m.featureRevisionId.slice(0, 10)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
      </div>

      {displayRevision.unassignedFeatures.length > 0 && (
        <div
          data-testid="roadmap-deferred-panel"
          className="bg-white border border-gray-200 rounded-xl p-5 space-y-2"
        >
          <h3 className="text-sm font-bold text-gray-900">
            Deferred / Unassigned Features ({displayRevision.unassignedFeatures.length})
          </h3>
          {displayRevision.unassignedFeatures.map((u) => (
            <div key={u.featureId} className="text-xs text-gray-700">
              <strong>{u.featureId}</strong> [{u.reasonKind}]: {u.rationale}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
