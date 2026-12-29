import { randomUUID } from 'node:crypto';
import {
  CLARIFICATION_PROPOSAL_STATUSES,
  createActorId,
  createClarificationProposal,
  createClarificationProposalId,
  createDesignArtifactId,
  createDesignArtifactRevisionId,
  createEvidenceLocator,
  createEvidenceReference,
  createFindingId,
  createNonDecisionRemediationPath,
  createRemediationPathId,
  createRequirementRevisionId,
  createSourceRevisionId,
  detectDuplicateOrConflictingProposals,
  groupBlockingFindingsForProposals,
  isActionableClarificationProposalStatus,
  isBlockingCandidateFinding,
  markProposalStale,
  now,
  rankClarificationProposals,
  reconcileClarificationProposals,
  reconcileNonDecisionRemediationPaths,
  resolveRemediationPath,
  supersedeProposal,
  supersedeRemediationPath,
  type ActorId,
  type CandidateFinding,
  type ClarificationProposal,
  type ConfirmedDesignObservation,
  type ContextManifest,
  type ContextManifestId,
  type DesignArtifactRevision,
  type DesignArtifactRevisionId,
  type DesignProposalReference,
  type DiscoverySessionId,
  type EvidenceReference,
  type FindingId,
  type FindingType,
  type InitiativeScope,
  type NonDecisionRemediationPath,
  type PolicyConstraintRevision,
  type ProposalAlternative,
  type ProposalAuthorityClass,
  type RemediationPathCandidate,
  type RemediationPathKind,
  type RequirementId,
  type RequirementRevision,
  type RequirementRevisionId
} from '@solutions-studio/domain';
import { ClarificationProposalGenerationResponseDtoSchema } from '@solutions-studio/contracts';
import type { IGenerationGateway } from '../ports/generation/IGenerationGateway.js';
import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
import { FabricatedVisualObservationError } from './CompileRequirementsErrors.js';
import {
  ConflictingClarificationProposalError,
  DuplicateClarificationProposalError,
  InvalidProposalReferenceError,
  MalformedClarificationProposalError,
  UncoveredBlockingFindingsError,
  UnsupportedProposalChoiceError
} from './ClarificationProposalErrors.js';
import {
  computeProposalGroupInputDigest,
  computeProposalGroupKey,
  computeRemediationPathInputDigest
} from './proposalIdentity.js';

export const CLARIFICATION_PROPOSAL_GENERATION_PROMPT_HEADER =
  'CLARIFICATION_PROPOSAL_GENERATION_V1';

const BINARY_ASSET_LOCATOR_REGEX = /#(asset|page|image):/i;

const MATERIAL_PRODUCT_FINDING_TYPES = new Set<FindingType>([
  'contradiction',
  'missing-authorization',
  'incomplete-state-machine',
  'design-conflict',
  'design-interaction-ambiguity',
  'capability-overlap',
  'data-boundary-ambiguity'
]);

const DESIGN_FINDING_TYPES = new Set<FindingType>([
  'design-conflict',
  'design-interaction-ambiguity'
]);

export interface GenerateClarificationProposalsInput {
  readonly scope: InitiativeScope;
  readonly sessionId?: DiscoverySessionId;
  readonly contextManifestId?: ContextManifestId;
  readonly confirmedDesignObservations?: readonly ConfirmedDesignObservation[];
  readonly actorId?: ActorId;
  readonly imageAnalysisSupported?: boolean;
}

export interface GenerateClarificationProposalsOutput {
  readonly scope: InitiativeScope;
  readonly sessionId?: DiscoverySessionId;
  readonly proposals: readonly ClarificationProposal[];
  readonly historicalProposals: readonly ClarificationProposal[];
  readonly remediationPaths: readonly NonDecisionRemediationPath[];
  readonly createdCount: number;
  readonly reusedCount: number;
  readonly supersededCount: number;
  readonly staleCount: number;
  readonly skippedAnsweredCount: number;
}

function classifyRemediationKind(finding: CandidateFinding): RemediationPathKind | undefined {
  const missing = finding.missingEvidence ?? [];
  if (missing.length === 0) {
    return undefined;
  }
  const joined = missing.join(' ').toLowerCase();
  if (finding.evidence.length === 0) {
    if (joined.includes('design observation') || joined.includes('confirmed observation')) {
      return 'confirm-design-observation';
    }
    if (joined.includes('stale') || joined.includes('refresh')) {
      return 'refresh-stale-context';
    }
    if (joined.includes('external') || joined.includes('dependency')) {
      return 'resolve-external-dependency';
    }
    return 'supply-missing-evidence';
  }
  if (
    joined.includes('unuploaded') ||
    joined.includes('supply missing') ||
    joined.includes('confirm design observation') ||
    joined.includes('refresh stale')
  ) {
    if (joined.includes('design observation')) {
      return 'confirm-design-observation';
    }
    if (joined.includes('refresh stale')) {
      return 'refresh-stale-context';
    }
    return 'supply-missing-evidence';
  }
  return undefined;
}

function extractDesignKeysForFinding(
  finding: CandidateFinding,
  designRevisionsByArtifactId: ReadonlyMap<string, DesignArtifactRevision>
): readonly string[] {
  const keys = new Set<string>();
  for (const ref of finding.evidence) {
    const revId = String(ref.sourceRevisionId);
    if (revId.startsWith('design:')) {
      const artifactId = revId.slice('design:'.length);
      keys.add(artifactId);
      if (ref.locator.startsWith('#screen:')) {
        keys.add(`${artifactId}:${ref.locator}`);
      }
    } else if (designRevisionsByArtifactId.has(revId)) {
      keys.add(revId);
    }
  }
  return Array.from(keys);
}

function extractDesignRefsForFinding(
  finding: CandidateFinding,
  designRevisionsByArtifactId: ReadonlyMap<string, DesignArtifactRevision>
): readonly DesignProposalReference[] {
  const refs: DesignProposalReference[] = [];
  const seen = new Set<string>();

  for (const ev of finding.evidence) {
    const revStr = String(ev.sourceRevisionId);
    let artifactId: string | undefined;
    if (revStr.startsWith('design:')) {
      artifactId = revStr.slice('design:'.length);
    } else if (designRevisionsByArtifactId.has(revStr)) {
      artifactId = revStr;
    }
    if (!artifactId) {
      continue;
    }
    const designRev = designRevisionsByArtifactId.get(artifactId);
    if (!designRev) {
      continue;
    }
    const screenMatch = /^#screen:([^#]+)/.exec(ev.locator);
    const regionMatch = /#region:([^#]+)/.exec(ev.locator);
    const screenId = screenMatch ? screenMatch[1] : undefined;
    const regionRef = regionMatch && screenId ? regionMatch[1] : undefined;
    const dedupeKey = `${designRev.designArtifactId}|${designRev.id}|${screenId ?? ''}|${regionRef ?? ''}`;
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);
    refs.push({
      designArtifactId: designRev.designArtifactId,
      designRevisionId: designRev.id,
      revisionNumber: designRev.revision,
      ...(screenId !== undefined ? { screenId } : {}),
      ...(regionRef !== undefined ? { regionRef } : {})
    });
  }

  return refs;
}

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    const firstNewline = trimmed.indexOf('\n');
    const lastFence = trimmed.lastIndexOf('```');
    if (firstNewline !== -1 && lastFence > firstNewline) {
      return trimmed.slice(firstNewline + 1, lastFence).trim();
    }
  }
  return trimmed;
}

export class GenerateClarificationProposalsUseCase {
  constructor(
    private readonly repo: IRequirementsRepository,
    private readonly generationGateway: IGenerationGateway
  ) {}

  async execute(
    input: GenerateClarificationProposalsInput
  ): Promise<GenerateClarificationProposalsOutput> {
    const timestamp = now();
    const actorId = input.actorId ?? createActorId('clarification-proposal-agent');
    const imageAnalysisSupported = input.imageAnalysisSupported ?? false;

    const allFindings = await this.repo.listCandidateFindings(input.scope);
    const blockingFindings = allFindings.filter(isBlockingCandidateFinding);

    const existingProposals = await this.repo.listClarificationProposals(input.scope, {
      sessionId: input.sessionId,
      includeHistory: true
    });
    const existingRemediationPaths = await this.repo.listClarificationRemediationPaths(
      input.scope,
      {
        sessionId: input.sessionId,
        includeResolved: true
      }
    );

    if (blockingFindings.length === 0) {
      let staleCount = 0;
      const updatedProposals: ClarificationProposal[] = [];
      for (const existing of existingProposals) {
        if (isActionableClarificationProposalStatus(existing.status)) {
          const staled = markProposalStale(
            existing,
            'No active blocking findings remain',
            timestamp
          );
          await this.repo.updateClarificationProposal(staled, existing.version);
          updatedProposals.push(staled);
          staleCount++;
        } else {
          updatedProposals.push(existing);
        }
      }

      for (const existingPath of existingRemediationPaths) {
        if (existingPath.status === 'OPEN') {
          const resolved = resolveRemediationPath(
            existingPath,
            'No active blocking findings remain',
            timestamp
          );
          await this.repo.updateClarificationRemediationPath(resolved);
        }
      }

      return {
        scope: input.scope,
        sessionId: input.sessionId,
        proposals: rankClarificationProposals(
          updatedProposals.filter((p) => p.status !== 'SUPERSEDED' && p.status !== 'STALE')
        ),
        historicalProposals: rankClarificationProposals(
          updatedProposals.filter((p) => p.status === 'SUPERSEDED' || p.status === 'STALE')
        ),
        remediationPaths: [],
        createdCount: 0,
        reusedCount: 0,
        supersededCount: 0,
        staleCount,
        skippedAnsweredCount: 0
      };
    }

    const contextManifest: ContextManifest | undefined = input.contextManifestId
      ? await this.repo.getContextManifest(input.contextManifestId, input.scope.productId)
      : undefined;

    const confirmedObservations = input.confirmedDesignObservations ?? [];

    // Load design artifact revisions referenced by context manifest
    const designRevisionsByArtifactId = new Map<string, DesignArtifactRevision>();
    const designRevisionsById = new Map<string, DesignArtifactRevision>();
    if (contextManifest) {
      for (const pin of contextManifest.designContext.pinnedArtifacts) {
        const rev = await this.repo.getDesignArtifactRevision(pin.revisionId, input.scope);
        if (rev) {
          designRevisionsByArtifactId.set(rev.designArtifactId, rev);
          designRevisionsById.set(rev.id, rev);
        }
      }
    }

    // Load latest requirement revisions & any referenced revisions
    const reqIds = await this.repo.listRequirementIds(input.scope);
    const reqByRevId = new Map<RequirementRevisionId, RequirementRevision>();
    const reqIdByRevId = new Map<RequirementRevisionId, RequirementId>();
    for (const reqId of reqIds) {
      const revs = await this.repo.listRequirementRevisions(reqId, input.scope);
      for (const rev of revs) {
        reqByRevId.set(rev.id, rev);
        reqIdByRevId.set(rev.id, rev.requirementId);
      }
    }

    // Load active policy constraints
    const policyIds = await this.repo.listPolicyConstraintIds(input.scope);
    const activePolicies: PolicyConstraintRevision[] = [];
    for (const policyId of policyIds) {
      const revs = await this.repo.listPolicyConstraintRevisions(policyId, input.scope);
      const latest = revs[revs.length - 1];
      if (latest && latest.state === 'ACCEPTED') {
        activePolicies.push(latest);
      }
    }

    // Partition blocking findings into remediation paths vs decision-eligible findings
    const remediationCandidates: RemediationPathCandidate[] = [];
    const decisionEligibleFindings: CandidateFinding[] = [];

    for (const finding of blockingFindings) {
      const remediationKind = classifyRemediationKind(finding);
      if (remediationKind !== undefined) {
        const designRefs = extractDesignRefsForFinding(finding, designRevisionsByArtifactId);
        const referencedDesignRevisionIds = designRefs.map((r) => r.designRevisionId);
        remediationCandidates.push({
          finding,
          inputDigest: computeRemediationPathInputDigest({
            finding,
            referencedDesignRevisionIds
          }),
          remediationKind,
          actionRequired: `Supply missing evidence to unblock finding '${finding.type}': ${(finding.missingEvidence ?? []).join('; ')}`,
          rationale:
            finding.impact ??
            finding.rationale ??
            'Required evidence is missing before a founder decision can be framed.',
          missingEvidence: [...(finding.missingEvidence ?? [])],
          evidence: [...finding.evidence],
          designReferences: designRefs
        });
      } else {
        decisionEligibleFindings.push(finding);
      }
    }

    // Reconcile remediation paths
    const remediationReconcile = reconcileNonDecisionRemediationPaths(
      remediationCandidates,
      existingRemediationPaths
    );

    // Group decision-eligible findings deterministically
    const designKeysByFindingId = new Map<FindingId, readonly string[]>();
    for (const f of decisionEligibleFindings) {
      const keys = extractDesignKeysForFinding(f, designRevisionsByArtifactId);
      if (keys.length > 0) {
        designKeysByFindingId.set(f.id, keys);
      }
    }

    const grouped = groupBlockingFindingsForProposals(decisionEligibleFindings, {
      requirementIdByRevisionId: reqIdByRevId,
      designKeysByFindingId
    });

    const activeGroups = grouped.map((g) => {
      const groupKey = computeProposalGroupKey(g.canonicalInputForGroupKey);
      const affectedReqs: RequirementRevision[] = [];
      const seenReqIds = new Set<RequirementRevisionId>();
      const designRevIds: DesignArtifactRevisionId[] = [];
      const designRevIdSet = new Set<DesignArtifactRevisionId>();
      const designArtifactIdSet = new Set<string>();
      const referencedSourceIds = new Set<string>();
      const referencedLocators = new Set<string>();
      for (const f of g.findings) {
        for (const revId of f.affectedRequirementRevisions) {
          if (!seenReqIds.has(revId)) {
            seenReqIds.add(revId);
            const rev = reqByRevId.get(revId);
            if (rev) {
              affectedReqs.push(rev);
              for (const ev of rev.evidence) {
                referencedSourceIds.add(String(ev.sourceRevisionId));
                referencedLocators.add(String(ev.locator));
              }
            }
          }
        }
        for (const ev of f.evidence) {
          const revStr = String(ev.sourceRevisionId);
          referencedSourceIds.add(revStr);
          referencedLocators.add(String(ev.locator));
          if (revStr.startsWith('design:')) {
            designArtifactIdSet.add(revStr.slice('design:'.length));
          }
        }
        for (const ref of extractDesignRefsForFinding(f, designRevisionsByArtifactId)) {
          designRevIds.push(ref.designRevisionId);
          designRevIdSet.add(ref.designRevisionId);
          designArtifactIdSet.add(ref.designArtifactId);
        }
      }
      const groupActivePolicies = activePolicies.filter(
        (pol) =>
          referencedSourceIds.has(String(pol.id)) ||
          referencedSourceIds.has(String(pol.policyConstraintId)) ||
          referencedLocators.has(`policy:${pol.policyConstraintId}@r${pol.revision}`)
      );
      const groupConfirmedObservations = confirmedObservations.filter(
        (obs) =>
          designRevIdSet.has(obs.designRevisionId) || designArtifactIdSet.has(obs.designArtifactId)
      );
      const groupInputDigest = computeProposalGroupInputDigest({
        findings: g.findings,
        affectedRequirements: affectedReqs,
        activePolicyConstraints: groupActivePolicies,
        referencedDesignRevisionIds: designRevIds,
        confirmedDesignObservations: groupConfirmedObservations
      });
      return {
        groupKey,
        groupInputDigest,
        findings: g.findings,
        priorityRank: g.priorityRank
      };
    });

    const proposalReconcile = reconcileClarificationProposals(activeGroups, existingProposals);

    // Build generation request if any groups need generation
    const newlyCreatedProposals: ClarificationProposal[] = [];
    let generationProvider: string | undefined;
    let generationModel: string | undefined;

    if (proposalReconcile.groupsToGenerate.length > 0) {
      const allowedSourceRevisionIds = new Set<string>();
      const confirmedObsLocatorsByRev = new Map<string, Set<string>>();

      for (const f of decisionEligibleFindings) {
        for (const ev of f.evidence) {
          allowedSourceRevisionIds.add(String(ev.sourceRevisionId));
        }
      }
      for (const req of reqByRevId.values()) {
        for (const ev of req.evidence) {
          allowedSourceRevisionIds.add(String(ev.sourceRevisionId));
        }
      }
      for (const pol of activePolicies) {
        allowedSourceRevisionIds.add(String(pol.id));
      }
      for (const obs of confirmedObservations) {
        const key = `design:${obs.designArtifactId}`;
        allowedSourceRevisionIds.add(key);
        const loc = `#observation:${obs.observationId}`;
        const set = confirmedObsLocatorsByRev.get(key) ?? new Set<string>();
        set.add(loc);
        confirmedObsLocatorsByRev.set(key, set);
      }

      const prompt = this.buildPrompt({
        groups: proposalReconcile.groupsToGenerate.map((g) => g.group),
        reqByRevId,
        designRevisionsByArtifactId,
        confirmedObservations
      });

      const parseAndBuildProposals = (
        rawText: string,
        providerName: string | undefined,
        modelName: string | undefined
      ): ClarificationProposal[] => {
        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(stripJsonCodeFence(rawText));
        } catch (err) {
          throw new MalformedClarificationProposalError(
            `Clarification proposal generation returned invalid JSON: ${
              err instanceof Error ? err.message : String(err)
            }`
          );
        }

        const parsedDto = ClarificationProposalGenerationResponseDtoSchema.safeParse(parsedJson);
        if (!parsedDto.success) {
          throw new MalformedClarificationProposalError(
            `Clarification proposal generation failed schema validation: ${parsedDto.error.message}`
          );
        }

        const groupByKey = new Map(
          proposalReconcile.groupsToGenerate.map((entry) => [entry.group.groupKey, entry])
        );
        const seenGeneratedGroupKeys = new Set<string>();
        const built: ClarificationProposal[] = [];

        for (const item of parsedDto.data.proposals) {
          if (seenGeneratedGroupKeys.has(item.groupKey)) {
            throw new DuplicateClarificationProposalError(
              `Duplicate generated proposal for groupKey '${item.groupKey}'`
            );
          }
          seenGeneratedGroupKeys.add(item.groupKey);

          const targetEntry = groupByKey.get(item.groupKey);
          if (!targetEntry) {
            throw new InvalidProposalReferenceError(
              `Generated proposal references unknown groupKey '${item.groupKey}'`
            );
          }

          if (item.status !== undefined && item.status !== 'OPEN') {
            throw new UnsupportedProposalChoiceError(
              `Agent-generated proposal cannot have non-OPEN status '${item.status}'`
            );
          }

          const groupFindingIdSet = new Set<string>(targetEntry.group.findings.map((f) => f.id));
          const validatedFindingIds: FindingId[] = [];
          for (const fid of item.findingIds) {
            if (!groupFindingIdSet.has(fid)) {
              throw new InvalidProposalReferenceError(
                `Proposal for group '${item.groupKey}' references findingId '${fid}' outside its group`
              );
            }
            validatedFindingIds.push(createFindingId(fid));
          }

          const validatedReqRevIds: RequirementRevisionId[] = [];
          for (const revId of item.affectedRequirementRevisionIds) {
            const typedRevId = createRequirementRevisionId(revId);
            if (!reqByRevId.has(typedRevId)) {
              throw new InvalidProposalReferenceError(
                `Proposal references unknown requirementRevisionId '${revId}'`
              );
            }
            validatedReqRevIds.push(typedRevId);
          }

          const validateEvidenceList = (
            refs: readonly { sourceRevisionId: string; locator: string }[]
          ): EvidenceReference[] => {
            return refs.map((ref) => {
              if (!allowedSourceRevisionIds.has(ref.sourceRevisionId)) {
                throw new InvalidProposalReferenceError(
                  `Proposal cites unknown sourceRevisionId '${ref.sourceRevisionId}'`
                );
              }
              if (!imageAnalysisSupported) {
                if (BINARY_ASSET_LOCATOR_REGEX.test(ref.locator)) {
                  throw new FabricatedVisualObservationError(ref.sourceRevisionId, ref.locator);
                }
                if (ref.locator.includes('#observation:')) {
                  const confirmed = confirmedObsLocatorsByRev.get(ref.sourceRevisionId);
                  if (!confirmed || !confirmed.has(ref.locator)) {
                    throw new FabricatedVisualObservationError(ref.sourceRevisionId, ref.locator);
                  }
                }
              }
              return createEvidenceReference(
                createSourceRevisionId(ref.sourceRevisionId),
                createEvidenceLocator(ref.locator)
              );
            });
          };

          const evidence = validateEvidenceList(item.evidence);
          const establishedFacts = item.establishedFacts.map((fact) => ({
            statement: fact.statement,
            evidence: validateEvidenceList(fact.evidence)
          }));
          const alternatives: ProposalAlternative[] = item.alternatives.map((alt) => ({
            id: alt.id,
            label: alt.label,
            description: alt.description,
            tradeoffs: alt.tradeoffs,
            ...(alt.isEngineeringDefault !== undefined
              ? { isEngineeringDefault: alt.isEngineeringDefault }
              : {}),
            ...(alt.designAction !== undefined ? { designAction: alt.designAction } : {}),
            ...(alt.supportingEvidence !== undefined
              ? { supportingEvidence: validateEvidenceList(alt.supportingEvidence) }
              : {})
          }));

          if (!alternatives.some((a) => a.id === item.recommendedAlternativeId)) {
            throw new UnsupportedProposalChoiceError(
              `recommendedAlternativeId '${item.recommendedAlternativeId}' does not match any alternative`
            );
          }

          const validatedDesignReferences: DesignProposalReference[] = item.designReferences.map(
            (dRef) => {
              const pinned = designRevisionsById.get(dRef.designRevisionId);
              if (!pinned || pinned.designArtifactId !== dRef.designArtifactId) {
                throw new InvalidProposalReferenceError(
                  `Proposal references unpinned or unknown design revision '${dRef.designArtifactId}@${dRef.designRevisionId}'`
                );
              }
              if (pinned.revision !== dRef.revisionNumber) {
                throw new InvalidProposalReferenceError(
                  `Proposal references mismatched revisionNumber '${dRef.revisionNumber}' for pinned design revision '${dRef.designArtifactId}@${dRef.designRevisionId}' (expected ${pinned.revision})`
                );
              }
              if (
                dRef.screenId !== undefined &&
                pinned.screens.length > 0 &&
                !pinned.screens.some((s) => s.screenId === dRef.screenId)
              ) {
                throw new InvalidProposalReferenceError(
                  `Proposal references unknown screenId '${dRef.screenId}' for pinned design revision '${dRef.designArtifactId}@${dRef.designRevisionId}'`
                );
              }
              return {
                designArtifactId: createDesignArtifactId(dRef.designArtifactId),
                designRevisionId: createDesignArtifactRevisionId(dRef.designRevisionId),
                revisionNumber: dRef.revisionNumber,
                ...(dRef.screenId !== undefined ? { screenId: dRef.screenId } : {}),
                ...(dRef.regionRef !== undefined ? { regionRef: dRef.regionRef } : {})
              };
            }
          );

          const hasMaterialBlocker = targetEntry.group.findings.some((f) =>
            MATERIAL_PRODUCT_FINDING_TYPES.has(f.type)
          );
          const hasDesignBlocker = targetEntry.group.findings.some((f) =>
            DESIGN_FINDING_TYPES.has(f.type)
          );

          const authorityClass: ProposalAuthorityClass = hasMaterialBlocker
            ? 'material-product-decision'
            : item.authorityClass;
          const requiresFounderDecision =
            authorityClass === 'material-product-decision' ? true : item.requiresFounderDecision;

          if (hasDesignBlocker && !item.isDesignRelated) {
            throw new InvalidProposalReferenceError(
              `Design finding group '${item.groupKey}' must produce a design-related proposal`
            );
          }

          const proposal = createClarificationProposal({
            id: createClarificationProposalId(`prop-${randomUUID()}`),
            version: 1,
            scope: input.scope,
            sessionId: input.sessionId,
            ...(contextManifest
              ? {
                  contextManifestId: contextManifest.id,
                  contextManifestHash: contextManifest.contextHash
                }
              : {}),
            inputDigest: targetEntry.group.groupInputDigest,
            groupKey: targetEntry.group.groupKey,
            status: 'OPEN',
            authorityClass,
            requiresFounderDecision,
            findingIds: validatedFindingIds,
            findingStableKeys: targetEntry.group.findings
              .map((f) => f.stableKey)
              .filter((k): k is string => typeof k === 'string' && k.length > 0),
            affectedRequirementRevisionIds: validatedReqRevIds,
            affectedScopeSummary: item.affectedScopeSummary,
            question: item.question,
            whyMaterial: item.whyMaterial,
            alternatives,
            recommendedAlternativeId: item.recommendedAlternativeId,
            recommendationRationale: item.recommendationRationale,
            recommendationTradeoffs: item.recommendationTradeoffs,
            recommendationStatus: 'proposed',
            evidence,
            establishedFacts,
            explicitAssumptions: item.explicitAssumptions,
            isDesignRelated: item.isDesignRelated,
            designResolutionImpact: item.designResolutionImpact,
            designReferences: validatedDesignReferences,
            generationProvenance: {
              ...(providerName ? { provider: providerName } : {}),
              ...(modelName ? { model: modelName } : {}),
              generatedAt: timestamp
            },
            priorityRank: targetEntry.group.priorityRank,
            ...(targetEntry.supersedesProposalId !== undefined
              ? { supersedesProposalId: targetEntry.supersedesProposalId }
              : {}),
            createdBy: actorId,
            createdAt: timestamp,
            updatedAt: timestamp
          });

          built.push(proposal);
        }

        return built;
      };

      const genResult = await this.generationGateway.generate({
        prompt,
        temperature: 0
      });
      generationProvider = genResult.metadata?.provider;
      generationModel = genResult.metadata?.model;

      let validatedProposals: ClarificationProposal[];
      try {
        validatedProposals = parseAndBuildProposals(
          genResult.text,
          generationProvider,
          generationModel
        );
      } catch (firstErr) {
        if (firstErr instanceof FabricatedVisualObservationError) {
          throw firstErr;
        }
        const errorMessage = firstErr instanceof Error ? firstErr.message : String(firstErr);
        const repairPrompt = [
          CLARIFICATION_PROPOSAL_GENERATION_PROMPT_HEADER,
          'Your previous JSON output failed strict schema or semantic validation.',
          `Validation error:\n${errorMessage}`,
          'Return ONLY the corrected raw JSON object matching the exact schema and rules below (no markdown commentary).',
          prompt
        ].join('\n\n');

        const repairedResult = await this.generationGateway.generate({
          prompt: repairPrompt,
          temperature: 0
        });
        generationProvider = repairedResult.metadata?.provider ?? generationProvider;
        generationModel = repairedResult.metadata?.model ?? generationModel;

        validatedProposals = parseAndBuildProposals(
          repairedResult.text,
          generationProvider,
          generationModel
        );
      }

      newlyCreatedProposals.push(...validatedProposals);
    }

    // Assemble active proposals before persistence and run duplicate/conflict + 100% coverage checks
    const activeOpenProposals: ClarificationProposal[] = [
      ...proposalReconcile.reusedProposals.map((m) =>
        m.findingIdsRotated
          ? createClarificationProposal({
              ...m.proposal,
              version: m.proposal.version + 1,
              findingIds: m.group.findings.map((f) => f.id),
              updatedAt: timestamp
            })
          : m.proposal
      ),
      ...newlyCreatedProposals
    ];

    const conflictReport = detectDuplicateOrConflictingProposals(activeOpenProposals);
    if (
      conflictReport.duplicateGroupKeys.length > 0 ||
      conflictReport.duplicateFindingSets.length > 0
    ) {
      throw new DuplicateClarificationProposalError(
        `Duplicate clarification proposals detected for groups: ${conflictReport.duplicateGroupKeys.join(', ')}`
      );
    }
    if (conflictReport.conflictingFindingIds.length > 0) {
      throw new ConflictingClarificationProposalError(
        `Conflicting proposals assign finding(s) ${conflictReport.conflictingFindingIds.join(', ')} to multiple proposals`
      );
    }

    // 100% blocking finding coverage check (matched by findingId or findingStableKey)
    const coveredFindingIds = new Set<string>();
    const coveredStableKeys = new Set<string>();

    for (const p of activeOpenProposals) {
      for (const fid of p.findingIds) coveredFindingIds.add(fid);
      for (const sk of p.findingStableKeys ?? []) coveredStableKeys.add(sk);
    }
    for (const skipped of proposalReconcile.skippedAnsweredProposals) {
      for (const fid of skipped.proposal.findingIds) coveredFindingIds.add(fid);
      for (const sk of skipped.proposal.findingStableKeys ?? []) coveredStableKeys.add(sk);
      for (const f of skipped.group.findings) {
        coveredFindingIds.add(f.id);
        if (f.stableKey) coveredStableKeys.add(f.stableKey);
      }
    }
    for (const reusedPath of remediationReconcile.reusedPaths) {
      coveredFindingIds.add(reusedPath.candidate.finding.id);
      if (reusedPath.candidate.finding.stableKey) {
        coveredStableKeys.add(reusedPath.candidate.finding.stableKey);
      }
    }
    for (const createdPath of remediationReconcile.pathsToCreate) {
      coveredFindingIds.add(createdPath.candidate.finding.id);
      if (createdPath.candidate.finding.stableKey) {
        coveredStableKeys.add(createdPath.candidate.finding.stableKey);
      }
    }

    const uncoveredFindingIds = blockingFindings
      .filter(
        (f) =>
          !coveredFindingIds.has(f.id) &&
          !(f.stableKey !== undefined && coveredStableKeys.has(f.stableKey))
      )
      .map((f) => f.id);

    if (uncoveredFindingIds.length > 0) {
      throw new UncoveredBlockingFindingsError(
        `Uncovered blocking finding(s): ${uncoveredFindingIds.join(', ')}`
      );
    }

    // All validation passed — persist mutations atomically in order
    const newProposalByGroupKey = new Map(newlyCreatedProposals.map((p) => [p.groupKey, p]));
    let supersededCount = 0;
    let staleCount = 0;

    for (const newProp of newlyCreatedProposals) {
      await this.repo.saveClarificationProposal(newProp);
    }

    for (const entry of proposalReconcile.groupsToGenerate) {
      if (entry.openProposalToSupersede) {
        const replacement = newProposalByGroupKey.get(entry.group.groupKey);
        if (replacement) {
          const superseded = supersedeProposal(
            entry.openProposalToSupersede,
            replacement.id,
            timestamp
          );
          await this.repo.updateClarificationProposal(
            superseded,
            entry.openProposalToSupersede.version
          );
          supersededCount++;
        }
      }
    }

    for (const reused of proposalReconcile.reusedProposals) {
      if (reused.findingIdsRotated) {
        const updated = createClarificationProposal({
          ...reused.proposal,
          version: reused.proposal.version + 1,
          findingIds: reused.group.findings.map((f) => f.id),
          updatedAt: timestamp
        });
        await this.repo.updateClarificationProposal(updated, reused.proposal.version);
      }
    }

    for (const staleTarget of proposalReconcile.proposalsToMarkStale) {
      const staled = markProposalStale(
        staleTarget,
        'Underlying blocking findings were resolved or superseded',
        timestamp
      );
      await this.repo.updateClarificationProposal(staled, staleTarget.version);
      staleCount++;
    }

    // Persist remediation path mutations
    const activeRemediationPaths: NonDecisionRemediationPath[] = [];
    for (const reused of remediationReconcile.reusedPaths) {
      if (reused.findingIdRotated) {
        const updated = createNonDecisionRemediationPath({
          ...reused.existing,
          findingId: reused.candidate.finding.id,
          updatedAt: timestamp
        });
        await this.repo.updateClarificationRemediationPath(updated);
        activeRemediationPaths.push(updated);
      } else {
        activeRemediationPaths.push(reused.existing);
      }
    }

    for (const toCreate of remediationReconcile.pathsToCreate) {
      const created = createNonDecisionRemediationPath({
        id: createRemediationPathId(`rem-${randomUUID()}`),
        scope: input.scope,
        sessionId: input.sessionId,
        ...(contextManifest
          ? {
              contextManifestId: contextManifest.id,
              contextManifestHash: contextManifest.contextHash
            }
          : {}),
        inputDigest: toCreate.candidate.inputDigest,
        findingId: toCreate.candidate.finding.id,
        findingStableKey: toCreate.candidate.finding.stableKey,
        remediationKind: toCreate.candidate.remediationKind,
        status: 'OPEN',
        actionRequired: toCreate.candidate.actionRequired,
        rationale: toCreate.candidate.rationale,
        missingEvidence: toCreate.candidate.missingEvidence,
        evidence: toCreate.candidate.evidence,
        designReferences: toCreate.candidate.designReferences,
        createdBy: actorId,
        createdAt: timestamp,
        updatedAt: timestamp
      });
      await this.repo.saveClarificationRemediationPath(created);
      if (toCreate.supersedesPath) {
        const superseded = supersedeRemediationPath(toCreate.supersedesPath, created.id, timestamp);
        await this.repo.updateClarificationRemediationPath(superseded);
      }
      activeRemediationPaths.push(created);
    }

    for (const toResolve of remediationReconcile.pathsToResolve) {
      const resolved = resolveRemediationPath(
        toResolve,
        'Blocking finding resolved or transitioned to a decision proposal',
        timestamp
      );
      await this.repo.updateClarificationRemediationPath(resolved);
    }

    const allStoredProposals = await this.repo.listClarificationProposals(input.scope, {
      sessionId: input.sessionId,
      includeHistory: true
    });

    return {
      scope: input.scope,
      sessionId: input.sessionId,
      proposals: rankClarificationProposals(
        allStoredProposals.filter((p) => p.status !== 'SUPERSEDED' && p.status !== 'STALE')
      ),
      historicalProposals: rankClarificationProposals(
        allStoredProposals.filter((p) => p.status === 'SUPERSEDED' || p.status === 'STALE')
      ),
      remediationPaths: activeRemediationPaths,
      createdCount: newlyCreatedProposals.length,
      reusedCount: proposalReconcile.reusedProposals.length,
      supersededCount,
      staleCount,
      skippedAnsweredCount: proposalReconcile.skippedAnsweredProposals.length
    };
  }

  private buildPrompt(params: {
    readonly groups: readonly {
      readonly groupKey: string;
      readonly findings: readonly CandidateFinding[];
      readonly priorityRank: number;
    }[];
    readonly reqByRevId: ReadonlyMap<RequirementRevisionId, RequirementRevision>;
    readonly designRevisionsByArtifactId: ReadonlyMap<string, DesignArtifactRevision>;
    readonly confirmedObservations: readonly ConfirmedDesignObservation[];
  }): string {
    const groupPayloads = params.groups.map((g) => {
      const reqIds = Array.from(new Set(g.findings.flatMap((f) => f.affectedRequirementRevisions)));
      const designRefs = g.findings.flatMap((f) =>
        extractDesignRefsForFinding(f, params.designRevisionsByArtifactId)
      );
      return {
        groupKey: g.groupKey,
        priorityRank: g.priorityRank,
        mustBeMaterialDecision: g.findings.some((f) => MATERIAL_PRODUCT_FINDING_TYPES.has(f.type)),
        mustBeDesignRelated:
          g.findings.some((f) => DESIGN_FINDING_TYPES.has(f.type)) || designRefs.length > 0,
        findings: g.findings.map((f) => ({
          id: f.id,
          type: f.type,
          severity: f.severity ?? 'blocker',
          impact: f.impact,
          rationale: f.rationale,
          affectedRequirementRevisions: f.affectedRequirementRevisions,
          evidence: f.evidence
        })),
        affectedRequirements: reqIds
          .map((id) => params.reqByRevId.get(id))
          .filter((r): r is RequirementRevision => r !== undefined)
          .map((r) => ({
            id: r.id,
            requirementId: r.requirementId,
            statement: r.statement
          })),
        designReferences: designRefs
      };
    });

    const payload = {
      instruction:
        'Generate one concise ClarificationProposal per groupKey with >=2 concrete alternatives, a proposed recommendation, grounded establishedFacts, and explicitAssumptions. Never invent IDs or references outside the provided registries.',
      allowedStatuses: CLARIFICATION_PROPOSAL_STATUSES,
      groups: groupPayloads,
      confirmedDesignObservations: params.confirmedObservations
    };

    const outputSchemaSpec = `{
  "proposals": [
    {
      "groupKey": "<exact 64-char hex groupKey from groups[]>",
      "findingIds": ["<exact finding.id values from this group (min 1)>"],
      "affectedRequirementRevisionIds": ["<exact requirement revision IDs from this group>"],
      "affectedScopeSummary": "<concise 1-sentence summary of affected scope (non-empty, <=1000 chars)>",
      "authorityClass": "material-product-decision" | "engineering-default-proposal",
      "requiresFounderDecision": true | false,
      "question": "<clear decision question (non-empty, <=1000 chars)>",
      "whyMaterial": "<why this decision materially affects scope, architecture, or behavior (<=2000 chars)>",
      "alternatives": [
        {
          "id": "alt-1",
          "label": "<short option title (<=300 chars)>",
          "description": "<concrete option description (<=2000 chars)>",
          "tradeoffs": ["<at least 1 concrete tradeoff>"],
          "isEngineeringDefault": false
        },
        {
          "id": "alt-2",
          "label": "<second option title>",
          "description": "<second concrete option description>",
          "tradeoffs": ["<at least 1 concrete tradeoff>"]
        }
      ],
      "recommendedAlternativeId": "alt-1",
      "recommendationRationale": "<why the recommended alternative is preferred (<=2000 chars)>",
      "recommendationTradeoffs": ["<at least 1 tradeoff of the recommended alternative>"],
      "evidence": [
        { "sourceRevisionId": "<exact sourceRevisionId from input>", "locator": "<exact locator from input>" }
      ],
      "establishedFacts": [
        {
          "statement": "<grounded fact established by input evidence>",
          "evidence": [
            { "sourceRevisionId": "<exact sourceRevisionId from input>", "locator": "<exact locator from input>" }
          ]
        }
      ],
      "explicitAssumptions": ["<explicit assumption string, or []>"],
      "isDesignRelated": false,
      "designReferences": []
    }
  ]
}`;

    return [
      CLARIFICATION_PROPOSAL_GENERATION_PROMPT_HEADER,
      'Return ONLY raw JSON matching this exact schema (no markdown fences or surrounding commentary):',
      outputSchemaSpec,
      'Strict rules:',
      '- Emit exactly one proposal object per groupKey in groups[], covering every finding.id in that group.',
      '- Omit "status" (or set "OPEN"). Never set ANSWERED/DEFERRED/REJECTED.',
      '- If a group has mustBeMaterialDecision=true (or authorityClass="material-product-decision"), set authorityClass="material-product-decision" and requiresFounderDecision=true.',
      '- Each proposal MUST include >=2 alternatives with unique ids and non-empty tradeoffs[], and recommendedAlternativeId MUST match one alternative id.',
      '- evidence[] MUST have >=1 entry and establishedFacts[] MUST have >=1 entry, using ONLY exact {sourceRevisionId, locator} pairs present in the input.',
      '- Check each group\'s mustBeDesignRelated flag (true whenever any finding has type "design-conflict" or "design-interaction-ambiguity", or designReferences is non-empty):',
      '  - When mustBeDesignRelated is true: you MUST set isDesignRelated=true, set designResolutionImpact to one of "visual-intent" | "canonical-behavior" | "both", set designAction on EVERY alternative to one of "change-design" | "change-behavior" | "change-both" | "no-design-change", and set designReferences to that group\'s designReferences[] (which may be []).',
      '  - When mustBeDesignRelated is false: set isDesignRelated=false, set designReferences=[], OMIT designResolutionImpact, and OMIT designAction on every alternative.',
      '<<<UNTRUSTED_EVIDENCE>>>',
      JSON.stringify(payload, null, 2),
      '<<<UNTRUSTED_EVIDENCE>>>'
    ].join('\n');
  }
}
