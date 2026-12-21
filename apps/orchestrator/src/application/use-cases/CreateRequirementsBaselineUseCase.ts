import { randomUUID } from 'node:crypto';
import {
  createRequirementsBaseline,
  isLegacyScope,
  createRequirementsBaselineId,
  createReviewerId,
  createInstant,
  createRequirementRevisionId,
  createPolicyConstraintRevisionId,
  createContextManifestId,
  createDiscoverySessionId,
  isBlockingClarificationProposal,
  now,
  EmptyBaselineError,
  type BaselinePinnedDesignRevision,
  type ContextManifestId,
  type DiscoverySessionId,
  type RequirementsBaseline,
  type RequirementsBaselineId,
  type RequirementRevisionId,
  type PolicyConstraintRevisionId,
  type ReviewerId,
  type Instant,
  type InitiativeScope,
  type RequirementRevision,
  type PolicyConstraintRevision
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
import {
  BlockedByOpenFindingsError,
  StaleRevisionTargetError,
  UnauditedRequirementRevisionError,
  UnauditedFindingDispositionError,
  UnknownRequirementRevisionError,
  UnknownPolicyConstraintRevisionError,
  UnknownRequirementsBaselineError
} from './ReconciliationErrors.js';
import { resolveRevisionLineage, selectBlockingFindings } from './resolveRevisionLineage.js';
import { BlockedByUnresolvedDecisionsError } from './ClarificationProposalErrors.js';
import { UnknownContextManifestError } from './product/ContextAssemblyErrors.js';
import { OperationalLogger } from '../ports/observability/index.js';

export interface CreateRequirementsBaselineInput {
  readonly id?: RequirementsBaselineId | string;
  readonly requirementRevisionIds: readonly (RequirementRevisionId | string)[];
  readonly policyConstraintRevisionIds?: readonly (PolicyConstraintRevisionId | string)[];
  readonly createdBy: ReviewerId | string;
  readonly createdAt?: Instant | string;
  readonly scope?: InitiativeScope;
  readonly supersedesBaselineId?: RequirementsBaselineId | string;
  readonly supersessionRationale?: string;
  readonly contextManifestId?: ContextManifestId | string;
  readonly contextManifestHash?: string;
  readonly pinnedDesignRevisions?: readonly BaselinePinnedDesignRevision[];
  readonly sessionId?: DiscoverySessionId | string;
}

export class CreateRequirementsBaselineUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async create(input: CreateRequirementsBaselineInput): Promise<RequirementsBaseline> {
    if (!input.requirementRevisionIds || input.requirementRevisionIds.length === 0) {
      throw new EmptyBaselineError();
    }

    const revisions: RequirementRevision[] = [];
    for (const rawId of input.requirementRevisionIds) {
      const revId = createRequirementRevisionId(rawId);
      const rev = await this.repository.getRequirementRevision(revId, input.scope);
      if (!rev) {
        throw new UnknownRequirementRevisionError(revId);
      }
      revisions.push(rev);
    }

    const policyRevisions: PolicyConstraintRevision[] = [];
    if (input.policyConstraintRevisionIds) {
      for (const rawId of input.policyConstraintRevisionIds) {
        const polRevId = createPolicyConstraintRevisionId(rawId);
        const polRev = await this.repository.getPolicyConstraintRevision(polRevId, input.scope);
        if (!polRev) {
          throw new UnknownPolicyConstraintRevisionError(polRevId);
        }
        policyRevisions.push(polRev);
      }
    }

    const baselineId = input.id
      ? createRequirementsBaselineId(input.id)
      : createRequirementsBaselineId(`BASELINE-${randomUUID()}`);
    const createdBy = createReviewerId(input.createdBy);
    const createdAt = input.createdAt ? createInstant(input.createdAt) : now();

    const supersedesBaselineId =
      input.supersedesBaselineId !== undefined
        ? createRequirementsBaselineId(input.supersedesBaselineId)
        : undefined;
    if (supersedesBaselineId !== undefined) {
      const predecessor = await this.repository.getRequirementsBaseline(
        supersedesBaselineId,
        input.scope
      );
      if (!predecessor) {
        throw new UnknownRequirementsBaselineError(supersedesBaselineId);
      }
    }

    const contextManifestId =
      input.contextManifestId !== undefined
        ? createContextManifestId(input.contextManifestId)
        : undefined;
    let contextManifestHash = input.contextManifestHash;
    let pinnedDesignRevisions = input.pinnedDesignRevisions;

    if (
      contextManifestId !== undefined &&
      (contextManifestHash === undefined || pinnedDesignRevisions === undefined)
    ) {
      const productId = input.scope?.productId ?? revisions[0].scope?.productId;
      const manifest = productId
        ? await this.repository.getContextManifest?.(contextManifestId, productId)
        : undefined;
      if (!manifest) {
        throw new UnknownContextManifestError(contextManifestId, productId ?? '');
      }
      contextManifestHash = contextManifestHash ?? manifest.contextHash;
      if (
        pinnedDesignRevisions === undefined &&
        manifest.designContext.pinnedArtifacts.length > 0
      ) {
        pinnedDesignRevisions = manifest.designContext.pinnedArtifacts.map((p) => ({
          designArtifactId: p.designArtifactId,
          designRevisionId: p.revisionId,
          revisionNumber: p.revisionNumber,
          manifestDigest: p.manifestDigest,
          visualIntentStatus: p.visualIntentStatus
        }));
      }
    }

    const sessionId =
      input.sessionId !== undefined ? createDiscoverySessionId(input.sessionId) : undefined;

    const baseline = createRequirementsBaseline({
      id: baselineId,
      requirements: revisions,
      policyConstraints: policyRevisions,
      createdBy,
      createdAt,
      scope: input.scope,
      ...(supersedesBaselineId !== undefined
        ? {
            supersedesBaselineId,
            supersessionRationale: input.supersessionRationale
          }
        : {}),
      ...(contextManifestId !== undefined && contextManifestHash !== undefined
        ? { contextManifestId, contextManifestHash }
        : {}),
      ...(pinnedDesignRevisions !== undefined ? { pinnedDesignRevisions } : {}),
      ...(sessionId !== undefined ? { sessionId } : {})
    });

    // Authority gate: verify that each proposed revision is the requirement's current latest revision
    for (const rev of revisions) {
      const allRevisions = await this.repository.listRequirementRevisions(
        rev.requirementId,
        input.scope
      );
      if (allRevisions.length > 0) {
        const latest = allRevisions[allRevisions.length - 1];
        if (latest.id !== rev.id) {
          throw new StaleRevisionTargetError(rev.id, latest.id);
        }
      }
    }

    // Authority gate: verify that each proposed policy constraint revision is the current latest revision
    for (const polRev of policyRevisions) {
      const allRevisions = await this.repository.listPolicyConstraintRevisions(
        polRev.policyConstraintId,
        input.scope
      );
      if (allRevisions.length > 0) {
        const latest = allRevisions[allRevisions.length - 1];
        if (latest.id !== polRev.id) {
          throw new StaleRevisionTargetError(polRev.id, latest.id);
        }
      }
    }

    const proposedIds = revisions.map((r) => r.id);
    const lineage = await resolveRevisionLineage(proposedIds, (id) =>
      this.repository.getRequirementRevision(id, input.scope)
    );

    // Authority gate: verify that every proposed revision has human acceptance audit history
    for (const rev of revisions) {
      const history = await this.repository.listReconciliationRecords(
        'requirement',
        rev.requirementId,
        input.scope
      );
      const isAcceptedInHistory = history.some(
        (rec) =>
          rec.newReviewState === 'ACCEPTED' &&
          (rec.requirementRevisionId === rev.id ||
            lineage.proposedToAncestors.get(rev.id)?.includes(rec.requirementRevisionId))
      );
      if (!isAcceptedInHistory) {
        throw new UnauditedRequirementRevisionError(rev.id);
      }
    }

    const allFindings = await this.repository.listCandidateFindings(input.scope);
    const isNonLegacy = input.scope !== undefined && !isLegacyScope(input.scope);

    // Authority gate: verify non-OPEN findings affecting proposed lineage (or scope-wide in non-legacy scopes) have valid audit history
    for (const finding of allFindings) {
      const affectsProposed = finding.affectedRequirementRevisions.some((revId) =>
        lineage.closure.has(revId)
      );
      const affectsScopeWide = isNonLegacy && finding.affectedRequirementRevisions.length === 0;
      if (!affectsProposed && !affectsScopeWide) {
        continue;
      }

      if (finding.disposition !== 'OPEN') {
        const history = await this.repository.listReconciliationRecords(
          'finding',
          finding.id,
          input.scope
        );
        const latest = history.length > 0 ? history[history.length - 1] : undefined;
        if (
          !latest ||
          latest.entityType !== 'finding' ||
          latest.entityId !== finding.id ||
          latest.newDisposition !== finding.disposition ||
          !latest.rationale ||
          latest.rationale.trim().length === 0 ||
          latest.rationale.trim() !== (finding.rationale ?? '').trim()
        ) {
          throw new UnauditedFindingDispositionError(finding.id, finding.disposition);
        }
      }
    }

    const blockingMatches = await selectBlockingFindings(
      allFindings,
      proposedIds,
      lineage,
      input.scope
    );

    if (blockingMatches.length > 0) {
      throw new BlockedByOpenFindingsError(blockingMatches);
    }

    if (isNonLegacy && input.scope !== undefined) {
      const scopeFindingIds = new Set(
        allFindings
          .filter(
            (f) =>
              f.affectedRequirementRevisions.some((revId) => lineage.closure.has(revId)) ||
              f.affectedRequirementRevisions.length === 0
          )
          .map((f) => f.id)
      );
      const activeProposals = await this.repository.listClarificationProposals(input.scope);
      const blockingProposals = activeProposals.filter((proposal) => {
        if (!isBlockingClarificationProposal(proposal)) {
          return false;
        }
        if (proposal.affectedRequirementRevisionIds.length === 0) {
          return true;
        }
        if (proposal.affectedRequirementRevisionIds.some((revId) => lineage.closure.has(revId))) {
          return true;
        }
        return proposal.findingIds.some((fid) => scopeFindingIds.has(fid));
      });
      const openRemediations = (
        await this.repository.listClarificationRemediationPaths(input.scope, {
          ...(sessionId !== undefined ? { sessionId } : {})
        })
      ).filter((r) => r.status === 'OPEN' && scopeFindingIds.has(r.findingId));

      if (blockingProposals.length > 0 || openRemediations.length > 0) {
        throw new BlockedByUnresolvedDecisionsError(
          blockingProposals.map((p) => p.id),
          [
            ...blockingProposals.map((p) => `${p.status}: ${p.question}`),
            ...openRemediations.map(
              (r) => `OPEN REMEDIATION (${r.remediationKind}): ${r.actionRequired}`
            )
          ]
        );
      }
    }

    const proposedPolicyIds = policyRevisions.map((p) => p.id);
    await this.repository.saveRequirementsBaselineConditional(
      baseline,
      proposedIds,
      proposedPolicyIds
    );

    OperationalLogger.log('command.executed', {
      command: 'create_baseline',
      baselineId: baseline.id,
      requirementRevisionCount: baseline.requirementRevisions.length
    });

    return baseline;
  }

  async execute(input: CreateRequirementsBaselineInput): Promise<RequirementsBaseline> {
    return this.create(input);
  }
}
