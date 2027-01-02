import type {
  ClarificationProposalDto,
  EpicCompilationCandidateDetailResponseDto
} from '@solutions-studio/contracts';
import { recordFounderDecision } from '../../discovery/api/discoveryApi';
import {
  compileEpicSharedSolutionDesign,
  reconcileEpicDesign,
  resolveSharedSolutionDesignAssumption,
  resolveSharedSolutionDesignConflict,
  transitionSharedSolutionDesignDecision,
  upsertCandidateDesignObservations
} from '../../epic/api/epicCompilationApi';
import type { PrepopulatedScreenRow } from '../../epic/state/designReconciliationHelpers';
import type { Step3BlockerItem } from './step3ScopeDesign';

export async function resolveStep3BlockerAction(params: {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly revisionId: string;
  readonly sessionId?: string;
  readonly proposals: readonly ClarificationProposalDto[];
  readonly item: Step3BlockerItem;
  readonly action: 'accept' | 'verify' | 'dismiss';
  readonly customNote?: string;
}): Promise<void> {
  const {
    productId,
    initiativeId,
    candidateId,
    revisionId,
    sessionId,
    proposals,
    item,
    action,
    customNote
  } = params;

  const rationale =
    customNote?.trim() ||
    (action === 'dismiss'
      ? 'Dismissed by founder in Guided Workspace Step 3'
      : 'Accepted by founder in Guided Workspace Step 3');

  if (item.kind === 'engineering-decision') {
    await transitionSharedSolutionDesignDecision(
      productId,
      initiativeId,
      candidateId,
      revisionId,
      item.key,
      {
        targetState: action === 'dismiss' ? 'REJECTED' : 'ACCEPTED',
        rationale
      }
    );
    return;
  }

  if (item.kind === 'founder-decision') {
    const proposal = proposals.find((p) => p.id === item.linkedProposalId && p.status === 'OPEN');
    if (!proposal || !sessionId) {
      throw new Error(
        'This decision needs to be answered in Step 2 (Clarify & Approve) or the Founder Decision Queue.'
      );
    }
    await recordFounderDecision(
      productId,
      sessionId,
      proposal.id,
      {
        action:
          action === 'accept' ? 'approve-recommended' : action === 'verify' ? 'modify' : 'reject',
        expectedVersion: proposal.version,
        expectedInputDigest: proposal.inputDigest,
        ...(action === 'verify' && customNote?.trim()
          ? { modifiedDecisionContent: customNote.trim() }
          : {}),
        rationale
      },
      initiativeId
    );
    await compileEpicSharedSolutionDesign(productId, initiativeId, candidateId, {
      forceRecompile: true
    });
    return;
  }

  if (item.kind === 'assumption') {
    await resolveSharedSolutionDesignAssumption(
      productId,
      initiativeId,
      candidateId,
      revisionId,
      item.key,
      { action, rationale }
    );
    return;
  }

  await resolveSharedSolutionDesignConflict(
    productId,
    initiativeId,
    candidateId,
    revisionId,
    item.key,
    { action, rationale }
  );
}

export async function confirmStep3DesignScreen(params: {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly designArtifactId?: string;
  readonly designRevisionId?: string;
  readonly detail?: EpicCompilationCandidateDetailResponseDto;
  readonly row: PrepopulatedScreenRow;
  readonly matched: boolean;
  readonly note?: string;
}): Promise<void> {
  const {
    productId,
    initiativeId,
    candidateId,
    designArtifactId,
    designRevisionId,
    detail,
    row,
    matched,
    note
  } = params;

  const resolvedArtifactId =
    designArtifactId ??
    detail?.latestVisualIntentContract?.pinnedInputs.initiativeDesignPackage?.artifactId ??
    detail?.latestVisualIntentContract?.pinnedInputs.productDesignSystem?.artifactId ??
    'design-artifact';
  const resolvedRevisionId =
    designRevisionId ??
    detail?.candidate.inputManifest.designBranch.initiativeDesignPackageRevisionId ??
    detail?.candidate.inputManifest.designBranch.productDesignSystemRevisionId ??
    'design-revision';

  await upsertCandidateDesignObservations(productId, initiativeId, candidateId, {
    observations: [
      {
        observationId: row.observationId,
        designArtifactId: resolvedArtifactId,
        designRevisionId: resolvedRevisionId,
        screenId: row.screenId,
        observedElement: `${row.label} layout and visual structure`,
        behavioralNote: matched
          ? 'Confirmed matches founder design in Guided Workspace'
          : note?.trim() || 'Requested design adjustment in Guided Workspace'
      }
    ]
  });
  // Upserting observations updates confirmedDesignObservationsDigest and invalidates any existing contract.
  await reconcileEpicDesign(productId, initiativeId, candidateId, {});
}
