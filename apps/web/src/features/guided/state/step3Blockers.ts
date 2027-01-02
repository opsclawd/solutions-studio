import type { EpicCompilationCandidateDetailResponseDto } from '@solutions-studio/contracts';

export type Step3BlockerKind =
  'engineering-decision' | 'founder-decision' | 'assumption' | 'conflict';

export interface Step3BlockerTechnicalMeta {
  readonly key: string;
  readonly conflictType?: string;
  readonly engineeringDecisionId?: string;
  readonly linkedProposalId?: string;
  readonly linkedFindingId?: string;
  readonly provenanceKind?: string;
}

export interface Step3BlockerItem {
  readonly id: string;
  readonly kind: Step3BlockerKind;
  readonly key: string;
  readonly title: string;
  readonly summary: string;
  readonly rationale?: string;
  readonly materiality: 'material' | 'advisory';
  readonly requiresFounderDecision: boolean;
  readonly linkedProposalId?: string;
  readonly technicalMeta: Step3BlockerTechnicalMeta;
}

export function deriveStep3BlockerItems(
  detail?: EpicCompilationCandidateDetailResponseDto
): readonly Step3BlockerItem[] {
  const design = detail?.latestSharedSolutionDesign;
  if (!design) {
    return [];
  }

  const items: Step3BlockerItem[] = [];

  for (const decision of design.designDecisions) {
    if (decision.requiresFounderDecision && decision.status !== 'resolved-by-founder') {
      items.push({
        id: `founder-decision:${decision.decisionKey}`,
        kind: 'founder-decision',
        key: decision.decisionKey,
        title: decision.title,
        summary: decision.proposedChoice,
        rationale: decision.rationale,
        materiality: 'material',
        requiresFounderDecision: true,
        ...(decision.linkedProposalId ? { linkedProposalId: decision.linkedProposalId } : {}),
        technicalMeta: {
          key: decision.decisionKey,
          ...(decision.linkedEngineeringDecisionId
            ? { engineeringDecisionId: decision.linkedEngineeringDecisionId }
            : {}),
          ...(decision.linkedProposalId ? { linkedProposalId: decision.linkedProposalId } : {}),
          ...(decision.linkedFindingId ? { linkedFindingId: decision.linkedFindingId } : {}),
          provenanceKind: decision.provenanceKind
        }
      });
    } else if (
      !decision.requiresFounderDecision &&
      decision.decisionClass === 'engineering-default' &&
      decision.status === 'proposed'
    ) {
      items.push({
        id: `engineering-decision:${decision.decisionKey}`,
        kind: 'engineering-decision',
        key: decision.decisionKey,
        title: decision.title,
        summary: decision.proposedChoice,
        rationale: decision.rationale,
        materiality: 'advisory',
        requiresFounderDecision: false,
        technicalMeta: {
          key: decision.decisionKey,
          ...(decision.linkedEngineeringDecisionId
            ? { engineeringDecisionId: decision.linkedEngineeringDecisionId }
            : {}),
          ...(decision.linkedFindingId ? { linkedFindingId: decision.linkedFindingId } : {}),
          provenanceKind: decision.provenanceKind
        }
      });
    }
  }

  for (const conflict of design.architectureConflicts) {
    if (conflict.resolutionStatus === 'open') {
      items.push({
        id: `conflict:${conflict.conflictKey}`,
        kind: 'conflict',
        key: conflict.conflictKey,
        title: 'Design Conflict Needs Confirmation',
        summary: conflict.description,
        materiality: conflict.materiality,
        requiresFounderDecision: conflict.materiality === 'material',
        technicalMeta: {
          key: conflict.conflictKey,
          conflictType: conflict.conflictType,
          ...(conflict.linkedRefId ? { engineeringDecisionId: conflict.linkedRefId } : {})
        }
      });
    }
  }

  for (const assumption of design.assumptions) {
    if (assumption.status === 'unverified') {
      items.push({
        id: `assumption:${assumption.assumptionKey}`,
        kind: 'assumption',
        key: assumption.assumptionKey,
        title: 'Planning Assumption to Confirm',
        summary: assumption.statement,
        rationale: assumption.rationale,
        materiality: assumption.materiality,
        requiresFounderDecision: assumption.materiality === 'material',
        technicalMeta: {
          key: assumption.assumptionKey
        }
      });
    }
  }

  return items.sort((a, b) => {
    const rank = (item: Step3BlockerItem): number => {
      if (item.kind === 'founder-decision') return 0;
      if (item.materiality === 'material') return 1;
      return 2;
    };
    return rank(a) - rank(b);
  });
}
