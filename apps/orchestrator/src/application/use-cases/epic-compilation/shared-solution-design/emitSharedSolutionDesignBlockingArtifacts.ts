import { createHash, randomUUID } from 'node:crypto';
import {
  createArchitecturePolicyId,
  createCandidateFinding,
  createClarificationProposal,
  createClarificationProposalId,
  createFindingId,
  resolveFinding,
  type ActorId,
  type AuthorityBundle,
  type EpicCompilationCandidate,
  type EpicSharedSolutionDesignRevision,
  type Instant
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../../../ports/persistence/IRequirementsRepository.js';

export async function emitSharedSolutionDesignBlockingArtifacts(input: {
  readonly requirementsRepo: IRequirementsRepository;
  readonly candidate: EpicCompilationCandidate;
  readonly baselineId: string;
  readonly revision: EpicSharedSolutionDesignRevision;
  readonly validationIssues: readonly string[];
  readonly authorityBundle: AuthorityBundle;
  readonly inputDigest: string;
  readonly actorId: ActorId;
  readonly now: Instant;
}): Promise<{
  readonly newFindingsCount: number;
  readonly newProposalsCount: number;
  readonly resolvedStaleFindingsCount: number;
}> {
  const {
    requirementsRepo,
    candidate,
    baselineId,
    revision,
    validationIssues,
    authorityBundle,
    inputDigest,
    actorId,
    now
  } = input;
  const scope = {
    kind: 'initiative' as const,
    productId: candidate.productId,
    initiativeId: candidate.initiativeId
  };
  const [allExistingFindings, allExistingProposals] = await Promise.all([
    requirementsRepo.listCandidateFindings(scope),
    requirementsRepo.listClarificationProposals(scope, { includeHistory: true })
  ]);
  const existingFindingIds = new Set<string>(allExistingFindings.map((f) => f.id));
  const existingProposalIds = new Set<string>(allExistingProposals.map((p) => p.id));
  let newFindingsCount = 0;
  let newProposalsCount = 0;

  const emitFinding = async (id: string, impactText: string) => {
    if (existingFindingIds.has(id)) return;
    const finding = createCandidateFinding({
      id: createFindingId(id),
      scope,
      type: 'contradiction',
      severity: 'blocker',
      impact: impactText,
      affectedRequirementRevisions: [],
      evidence: [],
      discoveredBy: 'heuristic',
      disposition: 'OPEN',
      missingEvidence: ['Founder decision, scoped policy exception, or engineering decision'],
      stableKey: createHash('sha256').update(id, 'utf8').digest('hex'),
      analysisSource: 'deterministic',
      baselineId: baselineId as Parameters<typeof createCandidateFinding>[0]['baselineId']
    });
    await requirementsRepo.saveCandidateFinding(finding);
    existingFindingIds.add(id);
    newFindingsCount++;
  };

  for (const conflict of revision.architectureConflicts) {
    if (conflict.materiality === 'material' && conflict.resolutionStatus === 'open') {
      await emitFinding(
        `finding-ssd-conflict-${candidate.id}-${conflict.conflictKey}`,
        `Shared design conflict (${conflict.conflictType}): ${conflict.description}`
      );
    }
  }

  for (const div of revision.uiDesignConstraints.divergences) {
    if (div.materiality === 'material' && div.resolutionStatus !== 'resolved-by-decision') {
      await emitFinding(
        `finding-ssd-ui-${candidate.id}-${div.divergenceKey}`,
        `UI design divergence (${div.category}): ${div.summary}`
      );
    }
  }

  for (const dec of revision.designDecisions) {
    if (dec.requiresFounderDecision && dec.status === 'routed-to-founder') {
      const proposalIdStr = `prop-ssd-${candidate.id}-${dec.decisionKey}`;
      if (existingProposalIds.has(proposalIdStr)) {
        continue;
      }
      const groupKeyDigest = createHash('sha256')
        .update(`ssd-${candidate.id}-${dec.decisionKey}`)
        .digest('hex');
      const alternatives = [
        {
          id: 'adopt-proposed',
          label: dec.title.slice(0, 300),
          description: dec.proposedChoice,
          tradeoffs: [dec.costOrReversibilityNote || 'Adopts proposed architectural choice']
        },
        ...dec.alternativesConsidered.map((alt, idx) => {
          const tradeoffs = [...alt.pros, ...alt.cons].filter((t) => t.trim().length > 0);
          return {
            id: `alt-${idx + 1}`,
            label: (alt.option || `Alternative ${idx + 1}`).slice(0, 300),
            description: alt.option || `Adopt alternative ${idx + 1}`,
            tradeoffs: tradeoffs.length > 0 ? tradeoffs : ['Alternative architectural tradeoff']
          };
        })
      ];
      if (alternatives.length < 2) {
        alternatives.push({
          id: 'defer-or-reject',
          label: 'Defer or reject proposed choice',
          description: `Reject '${dec.proposedChoice}' and require an alternative approach`,
          tradeoffs: ['Blocks shared solution design approval until an alternative is chosen']
        });
      }
      const proposalEvidence = authorityBundle.requirements.flatMap((r) => r.evidence).slice(0, 1);
      if (proposalEvidence.length === 0) {
        continue;
      }
      const proposal = createClarificationProposal({
        id: createClarificationProposalId(proposalIdStr),
        scope,
        inputDigest,
        groupKey: groupKeyDigest,
        authorityClass: 'material-product-decision',
        requiresFounderDecision: true,
        findingIds: [],
        affectedArchitecturePolicyIds: [createArchitecturePolicyId(revision.pinnedInputs.policyId)],
        affectedScopeSummary: `Initiative '${candidate.initiativeId}' shared solution design`,
        question: `${dec.title}: ${dec.proposedChoice} (${dec.costOrReversibilityNote})`,
        whyMaterial: dec.rationale,
        alternatives,
        recommendedAlternativeId: 'adopt-proposed',
        recommendationRationale: dec.rationale,
        recommendationTradeoffs: [
          dec.costOrReversibilityNote || 'Adopts proposed architectural choice'
        ],
        evidence: proposalEvidence,
        establishedFacts: [
          {
            statement: `Shared solution design decision '${dec.decisionKey}' (${dec.decisionClass}) requires founder resolution.`,
            evidence: proposalEvidence
          }
        ],
        isDesignRelated: false,
        createdBy: actorId,
        createdAt: now,
        updatedAt: now
      });
      await requirementsRepo.saveClarificationProposal(proposal);
      existingProposalIds.add(proposalIdStr);
      newProposalsCount++;
    }
  }

  let resolvedStaleFindingsCount = 0;
  if (validationIssues.length > 0) {
    await emitFinding(
      `finding-ssd-validation-${candidate.id}-${revision.revisionNumber}`,
      `Shared solution design deterministic validation failed: ${validationIssues.join('; ')}`
    );
  } else if (typeof requirementsRepo.transitionCandidateFinding === 'function') {
    const validationPrefix = `finding-ssd-validation-${candidate.id}-`;
    const staleValidationFindings = allExistingFindings.filter(
      (f) => f.disposition === 'OPEN' && f.id.startsWith(validationPrefix)
    );
    for (const stale of staleValidationFindings) {
      const rationale = `Resolved automatically: Shared Solution Design revision ${revision.revisionNumber} passed deterministic validation.`;
      const updated = resolveFinding(stale, rationale);
      await requirementsRepo.transitionCandidateFinding(
        updated,
        {
          id: randomUUID(),
          entityType: 'finding',
          entityId: stale.id,
          previousDisposition: stale.disposition,
          newDisposition: 'RESOLVED',
          rationale,
          actorId,
          recordedAt: now,
          scope
        },
        'OPEN'
      );
      resolvedStaleFindingsCount++;
    }
  }

  return { newFindingsCount, newProposalsCount, resolvedStaleFindingsCount };
}
