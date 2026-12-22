'use client';

import React from 'react';
import Link from 'next/link';
import type {
  InitiativeSelectionRecordDto,
  RoadmapApprovalAuditRecordDto,
  RoadmapRevisionDto
} from '@solutions-studio/contracts';

export interface RoadmapHistoryTabProps {
  readonly productId: string;
  readonly revisions: readonly RoadmapRevisionDto[];
  readonly approvals: readonly RoadmapApprovalAuditRecordDto[];
  readonly selections: readonly InitiativeSelectionRecordDto[];
}

export function RoadmapHistoryTab({
  productId,
  revisions,
  approvals,
  selections
}: RoadmapHistoryTabProps) {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-gray-900">
          Immutable Revision History ({revisions.length})
        </h2>
        <div className="divide-y divide-gray-100">
          {revisions.map((r) => (
            <div
              key={r.id}
              data-testid={`history-revision-${r.revisionNumber}`}
              className="py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
            >
              <div>
                <strong>Rev #{r.revisionNumber}</strong> · {r.revisionOrigin} ·{' '}
                <span className="uppercase font-semibold">{r.authority}</span>
                {r.changeSummary && <span className="text-gray-600"> — {r.changeSummary}</span>}
              </div>
              <code className="text-[11px] text-gray-500">{r.contentDigest.slice(0, 16)}</code>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-gray-900">Approval Audit Log ({approvals.length})</h2>
        <div className="divide-y divide-gray-100">
          {approvals.map((a) => (
            <div
              key={a.id}
              data-testid={`approval-audit-${a.id}`}
              className="py-2.5 text-xs space-y-0.5"
            >
              <div>
                <strong>Rev #{a.revisionNumber}</strong> approved by{' '}
                <strong>{a.approvedByName ?? a.approvedBy}</strong> ({a.actorType}) at{' '}
                {a.approvedAt}
              </div>
              <div className="text-gray-500">
                Content Digest: <code>{a.contentDigest.slice(0, 16)}</code> · Executable Epics:{' '}
                {a.executableEpicCount}
                {a.rationale && ` · Rationale: ${a.rationale}`}
              </div>
            </div>
          ))}
          {approvals.length === 0 && (
            <p className="text-xs text-gray-500">No roadmap approvals recorded yet.</p>
          )}
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-gray-900">
          Selected Initiatives Provenance ({selections.length})
        </h2>
        <div className="divide-y divide-gray-100">
          {selections.map((s) => (
            <div
              key={s.id}
              data-testid={`selection-record-${s.initiativeId}`}
              className="py-2.5 text-xs space-y-0.5"
            >
              <div className="flex items-center justify-between">
                <span>
                  <strong>{s.roadmapEpicTitle ?? s.initiativeId}</strong> ({s.originKind}) → Repo:{' '}
                  <strong>{s.targetRepositorySlug}</strong>
                </span>
                <Link
                  href={`/discovery?productId=${encodeURIComponent(productId)}&initiativeId=${encodeURIComponent(s.initiativeId)}`}
                  className="text-indigo-600 font-semibold hover:underline"
                >
                  Open Discovery
                </Link>
              </div>
              <div className="text-gray-500">
                {s.roadmapRevisionNumber !== undefined &&
                  `Pinned Roadmap Rev #${s.roadmapRevisionNumber} (${s.roadmapContentDigest?.slice(0, 12)}) · `}
                Pinned Features: {s.pinnedFeatureRefs.length}
              </div>
            </div>
          ))}
          {selections.length === 0 && (
            <p className="text-xs text-gray-500">No initiatives selected yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
