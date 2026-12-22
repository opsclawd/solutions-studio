import { createHash, randomUUID } from 'node:crypto';
import {
  BEHAVIORAL_SPEC_SECTION_KEYS,
  BEHAVIORAL_SPEC_SECTION_TITLES,
  computeBehavioralSpecInputDigest,
  createCandidateFinding,
  createConfirmedDesignObservation,
  createEpicBehavioralSpecId,
  createEpicBehavioralSpecRevision,
  createEpicBehavioralSpecRevisionId,
  createEpicCompilationCandidateId,
  createEvidenceReference,
  createFindingId,
  createInitiativeId,
  createProductId,
  DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
  detectDeterministicBehavioralSpecGaps,
  EpicBehavioralSpecValidationError,
  EpicCompilationCandidateNotFoundError,
  isBlockingCandidateFinding,
  isBlockingClarificationProposal,
  now as nowInstant,
  type AuthenticatedActor,
  type BehavioralSpecAssumption,
  type BehavioralSpecBaselineResolution,
  type BehavioralSpecPinnedInputs,
  type BehavioralSpecSection,
  type BehavioralSpecSectionKey,
  type BehavioralSpecTargetContext,
  type BehavioralSpecUiContext,
  type ConfirmedDesignObservation,
  type EpicBehavioralSpecReadinessReport,
  type EpicBehavioralSpecRevision,
  type EpicBehavioralSpecStalenessReport,
  type InitiativeScope,
  type NormativeSpecClause,
  type PolicyConstraintRevisionId,
  type RequirementRevisionId,
  type SpecDesignEvidenceRef
} from '@solutions-studio/domain';
import type { ConfirmedDesignObservationInputDto } from '@solutions-studio/contracts';
import type { IGenerationGateway } from '../../ports/generation/IGenerationGateway.js';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { GenerateClarificationProposalsUseCase } from '../GenerateClarificationProposalsUseCase.js';
import type { GetAuthorityBundleUseCase } from '../GetAuthorityBundleUseCase.js';
import {
  evaluateBehavioralSpecLiveReports,
  loadBehavioralSpecLiveInputs,
  mergeObservations
} from './resolveBehavioralSpecLiveState.js';

export interface CompileEpicBehavioralSpecInput {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly actor: AuthenticatedActor;
  readonly forceRecompile?: boolean;
  readonly confirmedDesignObservations?: readonly ConfirmedDesignObservationInputDto[];
}

export interface CompileEpicBehavioralSpecOutput {
  readonly specRevision: EpicBehavioralSpecRevision;
  readonly readiness: EpicBehavioralSpecReadinessReport;
  readonly staleness: EpicBehavioralSpecStalenessReport;
  readonly reusedExisting: boolean;
  readonly newFindingsCount: number;
  readonly newProposalsCount: number;
}

interface RawGeneratedSpecPayload {
  readonly sections?: readonly {
    readonly sectionKey: BehavioralSpecSectionKey;
    readonly applicability?: 'applicable' | 'not-applicable';
    readonly notApplicableRationale?: string;
    readonly summary?: string;
    readonly clauses?: readonly {
      readonly clauseId?: string;
      readonly statement: string;
      readonly behaviorChangeKind?: NormativeSpecClause['behaviorChangeKind'];
      readonly authorityStatus?: NormativeSpecClause['authorityStatus'];
      readonly observedBehaviorSummary?: string;
      readonly requirementRevisionIds?: readonly string[];
      readonly policyConstraintRevisionIds?: readonly string[];
      readonly sourceRefs?: readonly {
        readonly sourceRevisionId: string;
        readonly locator: string;
      }[];
      readonly observedRepoRefs?: readonly {
        readonly snapshotId: string;
        readonly commitSha: string;
        readonly filePath: string;
        readonly contentHash?: string;
        readonly locator?: string;
      }[];
      readonly designRefs?: readonly {
        readonly designArtifactId: string;
        readonly designRevisionId: string;
        readonly screenId?: string;
        readonly regionRef?: string;
        readonly assetPath?: string;
      }[];
      readonly actors?: readonly string[];
      readonly failureAndRecoveryPaths?: readonly string[];
      readonly isExplicitExclusion?: boolean;
    }[];
  }[];
  readonly uiContext?: {
    readonly uiApplicability?: 'applicable' | 'not-applicable';
    readonly notApplicableRationale?: string;
    readonly knownInteractions?: readonly {
      readonly interactionId?: string;
      readonly screenId: string;
      readonly regionRef?: string;
      readonly trigger: string;
      readonly expectedBehavior: string;
      readonly stateRequirements?: readonly string[];
      readonly authorityStatus?: 'canonical-approved' | 'proposed-design-observation';
      readonly confirmedObservationId?: string;
      readonly requirementRevisionIds?: readonly string[];
    }[];
    readonly unresolvedBehavioralGaps?: readonly {
      readonly gapId?: string;
      readonly kind: BehavioralSpecUiContext['unresolvedBehavioralGaps'][number]['kind'];
      readonly screenId?: string;
      readonly description: string;
    }[];
  };
  readonly assumptions?: readonly {
    readonly assumptionId?: string;
    readonly statement: string;
  }[];
}

function extractJsonObject(raw: string): RawGeneratedSpecPayload {
  const trimmed = raw.trim();
  let candidate = trimmed;
  if (trimmed.startsWith('```')) {
    const firstNewline = trimmed.indexOf('\n');
    const lastFence = trimmed.lastIndexOf('```');
    if (firstNewline !== -1 && lastFence > firstNewline) {
      candidate = trimmed.slice(firstNewline + 1, lastFence).trim();
    }
  }
  const parsed = JSON.parse(candidate) as unknown;
  if (!parsed || typeof parsed !== 'object') {
    throw new EpicBehavioralSpecValidationError(
      'Generated behavioral spec output must be a JSON object'
    );
  }
  return parsed as RawGeneratedSpecPayload;
}

export class CompileEpicBehavioralSpecUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly jobRepo: IBackgroundJobRepository,
    private readonly generationGateway: IGenerationGateway,
    private readonly getAuthorityBundleUseCase: GetAuthorityBundleUseCase,
    private readonly authz: IAuthorizationPolicy,
    private readonly generateClarificationProposalsUseCase?: GenerateClarificationProposalsUseCase
  ) {}

  async execute(input: CompileEpicBehavioralSpecInput): Promise<CompileEpicBehavioralSpecOutput> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    const scope: InitiativeScope = { kind: 'initiative', productId, initiativeId };
    const now = nowInstant();
    const live = await loadBehavioralSpecLiveInputs({
      candidate,
      requirementsRepo: this.requirementsRepo,
      jobRepo: this.jobRepo,
      epicCompilationRepo: this.epicCompilationRepo
    });

    // Validate request confirmedDesignObservations if provided
    const validatedRequestObs: ConfirmedDesignObservation[] = [];
    if (input.confirmedDesignObservations && input.confirmedDesignObservations.length > 0) {
      if (input.actor.actorType !== 'human') {
        throw new EpicBehavioralSpecValidationError(
          'Only an authenticated human actor may supply confirmedDesignObservations'
        );
      }
      for (const obsDto of input.confirmedDesignObservations) {
        const rev = await this.requirementsRepo.getDesignArtifactRevision(
          obsDto.designRevisionId,
          scope
        );
        const prodRev = rev
          ? rev
          : await this.requirementsRepo.getDesignArtifactRevision(obsDto.designRevisionId, {
              kind: 'product',
              productId
            });
        if (!prodRev || prodRev.designArtifactId !== obsDto.designArtifactId) {
          throw new EpicBehavioralSpecValidationError(
            `Confirmed observation references unknown design revision '${obsDto.designRevisionId}' for artifact '${obsDto.designArtifactId}'`
          );
        }
        const screen = prodRev.screens.find((s) => s.screenId === obsDto.screenId);
        if (!screen) {
          throw new EpicBehavioralSpecValidationError(
            `Confirmed observation references unknown screen '${obsDto.screenId}' in design revision '${obsDto.designRevisionId}'`
          );
        }
        if (
          obsDto.regionRef &&
          !(screen.regions ?? []).some((r) => r.regionRef === obsDto.regionRef)
        ) {
          throw new EpicBehavioralSpecValidationError(
            `Confirmed observation references unknown region '${obsDto.regionRef}' on screen '${obsDto.screenId}'`
          );
        }
        validatedRequestObs.push(
          createConfirmedDesignObservation({
            observationId: obsDto.observationId,
            designArtifactId: obsDto.designArtifactId,
            designRevisionId: obsDto.designRevisionId,
            screenId: obsDto.screenId,
            ...(obsDto.regionRef ? { regionRef: obsDto.regionRef } : {}),
            observedElement: obsDto.observedElement,
            ...(obsDto.behavioralNote ? { behavioralNote: obsDto.behavioralNote } : {}),
            confirmedBy: input.actor.id,
            confirmedAt: now
          })
        );
      }
    }

    if (validatedRequestObs.length > 0) {
      await this.epicCompilationRepo.upsertCandidateConfirmedDesignObservations({
        candidateId,
        productId,
        observations: validatedRequestObs
      });
    }

    const confirmedObservations = mergeObservations(
      live.persistedConfirmedObservations,
      validatedRequestObs
    );

    // Baseline resolution
    let baselineResolution: BehavioralSpecBaselineResolution;
    const pinnedBaselineId = candidate.inputManifest.approvedBaselineId;
    const pinnedBaselineDigest = candidate.inputManifest.approvedBaselineDigest;

    if (pinnedBaselineId) {
      const bundle = await this.getAuthorityBundleUseCase.execute({
        baselineId: pinnedBaselineId,
        scope
      });
      const bundleReqIds = new Set(bundle.requirements.map((r) => r.id));
      const liveReqIds = new Set(live.acceptedRequirements.map((r) => r.id));
      const bundlePolIds = new Set(bundle.policyConstraints.map((p) => p.id));
      const livePolIds = new Set(live.acceptedPolicies.map((p) => p.id));

      const sameReqs =
        bundleReqIds.size === liveReqIds.size &&
        [...bundleReqIds].every((id) => liveReqIds.has(id));
      const samePols =
        bundlePolIds.size === livePolIds.size &&
        [...bundlePolIds].every((id) => livePolIds.has(id));

      if (sameReqs && samePols) {
        baselineResolution = {
          mode: 'reused-existing',
          pinnedBaselineId,
          ...(pinnedBaselineDigest ? { pinnedBaselineDigest } : {}),
          rationale: `Canonical requirements and policies are unchanged; reusing approved baseline '${pinnedBaselineId}'.`
        };
      } else {
        baselineResolution = {
          mode: 'pending-successor',
          predecessorBaselineId: pinnedBaselineId,
          rationale: `Canonical requirements or policies have evolved beyond baseline '${pinnedBaselineId}'; successor baseline will be frozen upon approval.`
        };
      }
    } else {
      baselineResolution = {
        mode: 'pending-baseline',
        rationale:
          'No approved baseline is currently pinned; an immutable baseline must be frozen upon approval.'
      };
    }

    // Build targetContext
    const target = candidate.inputManifest.target;
    const planningMode =
      target.mode === 'greenfield-planning-only' ? 'greenfield-planning-only' : 'brownfield-delta';

    let targetContext: BehavioralSpecTargetContext;
    if (target.mode === 'greenfield-planning-only') {
      const hasSeed =
        target.targetStatus === 'seeded-pending-revalidation' && Boolean(target.seedEvidenceRef);
      targetContext = {
        mode: 'greenfield-planning-only',
        prospectiveRepositorySlug: target.prospectiveRepositorySlug,
        ...(target.repositoryId ? { repositoryId: target.repositoryId } : {}),
        hasObservedImplementation: hasSeed,
        ...(hasSeed && target.seedEvidenceRef
          ? {
              repositorySnapshotId: target.seedEvidenceRef.repositorySnapshotId,
              commitSha: target.seedEvidenceRef.commitSha,
              repositorySnapshotManifestDigest: target.seedEvidenceRef.manifestDigest,
              seedAttestedBy: target.seedEvidenceRef.attestedBy,
              seedAttestedAt: target.seedEvidenceRef.attestedAt
            }
          : {}),
        statedLimitations: hasSeed
          ? [
              `Seeded greenfield target '${target.prospectiveRepositorySlug}' has seed evidence pending full revalidation.`,
              'Architecture policy and foundation remain deferred to #181/#182; execution remains gated.'
            ]
          : [
              `No observed implementation exists for prospective repository '${target.prospectiveRepositorySlug}'.`,
              'Architecture policy and foundation remain deferred to #181/#182; execution remains gated.'
            ]
      };
    } else {
      if (
        !target.repositorySnapshotId ||
        !target.commitSha ||
        !target.repositorySnapshotManifestDigest
      ) {
        throw new EpicBehavioralSpecValidationError(
          `Brownfield target '${target.repositorySlug}' is missing a pinned verified repository snapshot`
        );
      }
      targetContext = {
        mode: 'brownfield-delta',
        repositoryId: target.repositoryId,
        repositorySlug: target.repositorySlug,
        repositorySnapshotId: target.repositorySnapshotId,
        commitSha: target.commitSha,
        repositorySnapshotManifestDigest: target.repositorySnapshotManifestDigest,
        hasObservedImplementation: true,
        observedCapabilityRefs: []
      };
    }

    const designBranch = candidate.inputManifest.designBranch;
    const uiApplicability: 'applicable' | 'not-applicable' =
      designBranch.required ||
      designBranch.mode !== 'no-design' ||
      live.liveDesignRevisionIds.length > 0
        ? 'applicable'
        : 'not-applicable';

    const pinnedInputs: BehavioralSpecPinnedInputs = {
      ...(pinnedBaselineId ? { baselineId: pinnedBaselineId } : {}),
      ...(pinnedBaselineDigest ? { baselineDigest: pinnedBaselineDigest } : {}),
      pinnedRequirementRevisionIds: live.acceptedRequirements.map((r) => r.id),
      pinnedPolicyConstraintRevisionIds: live.acceptedPolicies.map((p) => p.id),
      pinnedSourceRevisions: live.activeSourceRevisions,
      pinnedDecisionRevisions: live.decisionRevisions,
      ...(candidate.inputManifest.contextManifestId
        ? { contextManifestId: candidate.inputManifest.contextManifestId }
        : {}),
      ...(candidate.inputManifest.contextManifestHash
        ? { contextManifestDigest: candidate.inputManifest.contextManifestHash }
        : {}),
      ...(targetContext.hasObservedImplementation
        ? {
            repositorySnapshotId: targetContext.repositorySnapshotId,
            commitSha: targetContext.commitSha,
            repositorySnapshotManifestDigest: targetContext.repositorySnapshotManifestDigest
          }
        : {}),
      designRevisionIds: live.liveDesignRevisionIds,
      confirmedDesignObservations: confirmedObservations
    };

    const specInputDigest = computeBehavioralSpecInputDigest({
      planningMode,
      uiApplicability,
      pinnedInputs
    });

    const existingLatest = await this.epicCompilationRepo.getLatestBehavioralSpecRevision(
      candidateId,
      productId
    );
    if (
      !input.forceRecompile &&
      existingLatest &&
      existingLatest.specInputDigest === specInputDigest
    ) {
      const reports = evaluateBehavioralSpecLiveReports({
        spec: existingLatest,
        live,
        extraConfirmedObservations: validatedRequestObs
      });
      if (!reports.staleness.isStale) {
        return {
          specRevision: existingLatest,
          readiness: reports.readiness,
          staleness: reports.staleness,
          reusedExisting: true,
          newFindingsCount: 0,
          newProposalsCount: 0
        };
      }
    }

    // Load design revision metadata for exact designReferences
    const designRefMap = new Map<string, SpecDesignEvidenceRef>();
    for (const revId of live.liveDesignRevisionIds) {
      const rev =
        (await this.requirementsRepo.getDesignArtifactRevision(revId, scope)) ??
        (await this.requirementsRepo.getDesignArtifactRevision(revId, {
          kind: 'product',
          productId
        }));
      if (rev) {
        designRefMap.set(rev.id, {
          designArtifactId: rev.designArtifactId,
          designRevisionId: rev.id,
          revisionNumber: rev.revision,
          manifestDigest: rev.manifestDigest,
          visualIntentStatus: rev.visualIntentStatus,
          ...(rev.screens[0]?.screenId ? { screenId: rev.screens[0].screenId } : {}),
          ...(rev.screens[0]?.assetPaths[0] ? { assetPath: rev.screens[0].assetPaths[0] } : {})
        });
      }
    }

    // Build generation prompt
    const prompt = this.buildPrompt({
      candidateId,
      planningMode,
      targetContext,
      uiApplicability,
      live,
      designRefs: Array.from(designRefMap.values()),
      confirmedObservations
    });

    const genResult = await this.generationGateway.generate({
      prompt
    });
    const rawPayload = extractJsonObject(genResult.text);

    // Deterministically sanitize and ground sections
    const pinnedReqIds = new Set<string>(live.acceptedRequirements.map((r) => r.id));
    const pinnedPolIds = new Set<string>(live.acceptedPolicies.map((p) => p.id));
    const pinnedSourceRevIds = new Set<string>(live.activeSourceRevisions.map((s) => s.revisionId));

    const sections: BehavioralSpecSection[] = BEHAVIORAL_SPEC_SECTION_KEYS.map((sectionKey) => {
      const rawSec = rawPayload.sections?.find((s) => s.sectionKey === sectionKey);
      if (rawSec?.applicability === 'not-applicable') {
        return {
          sectionKey,
          title: BEHAVIORAL_SPEC_SECTION_TITLES[sectionKey],
          applicability: 'not-applicable',
          notApplicableRationale:
            rawSec.notApplicableRationale?.trim() ||
            `Section '${sectionKey}' is not applicable to this epic.`,
          summary: rawSec.summary?.trim() || 'Not applicable.',
          clauses: []
        };
      }

      const rawClauses = rawSec?.clauses ?? [];
      const clauses: NormativeSpecClause[] = rawClauses.map((c, idx) => {
        const reqIds = (c.requirementRevisionIds ?? []).filter((id): id is RequirementRevisionId =>
          pinnedReqIds.has(id)
        );
        const polIds = (c.policyConstraintRevisionIds ?? []).filter(
          (id): id is PolicyConstraintRevisionId => pinnedPolIds.has(id)
        );
        const sourceRefs = (c.sourceRefs ?? [])
          .filter((sr) => pinnedSourceRevIds.has(sr.sourceRevisionId))
          .map((sr) => createEvidenceReference(sr.sourceRevisionId as never, sr.locator as never));
        const designRefs = (c.designRefs ?? [])
          .map((dr) => {
            const pinned = designRefMap.get(dr.designRevisionId);
            if (!pinned) return undefined;
            return {
              ...pinned,
              ...(dr.screenId ? { screenId: dr.screenId } : {}),
              ...(dr.regionRef ? { regionRef: dr.regionRef } : {}),
              ...(dr.assetPath ? { assetPath: dr.assetPath } : {})
            };
          })
          .filter((d): d is SpecDesignEvidenceRef => d !== undefined);

        const hasCanonicalBacking = reqIds.length > 0 || polIds.length > 0;
        const authorityStatus: NormativeSpecClause['authorityStatus'] =
          c.authorityStatus === 'unaccepted-assumption'
            ? 'unaccepted-assumption'
            : hasCanonicalBacking && c.authorityStatus !== 'proposed-derived'
              ? 'canonical-approved'
              : 'proposed-derived';

        return {
          clauseId: c.clauseId?.trim() || `${sectionKey}-clause-${idx + 1}`,
          sectionKey,
          statement: c.statement.trim(),
          behaviorChangeKind:
            c.behaviorChangeKind ??
            (planningMode === 'greenfield-planning-only' ? 'new-planned' : 'changed-delta'),
          authorityStatus,
          ...(c.observedBehaviorSummary?.trim()
            ? { observedBehaviorSummary: c.observedBehaviorSummary.trim() }
            : {}),
          requirementRevisionIds: reqIds,
          policyConstraintRevisionIds: polIds,
          sourceRefs,
          observedRepoRefs: (c.observedRepoRefs ?? [])
            .filter(
              (rr) =>
                targetContext.hasObservedImplementation &&
                rr.snapshotId === targetContext.repositorySnapshotId &&
                rr.commitSha === targetContext.commitSha
            )
            .map((rr) => ({
              snapshotId: rr.snapshotId as never,
              commitSha: rr.commitSha,
              filePath: rr.filePath,
              ...(rr.contentHash ? { contentHash: rr.contentHash } : {}),
              ...(rr.locator ? { locator: rr.locator } : {})
            })),
          designRefs,
          ...(c.actors ? { actors: c.actors } : {}),
          ...(c.failureAndRecoveryPaths
            ? { failureAndRecoveryPaths: c.failureAndRecoveryPaths }
            : {}),
          ...(c.isExplicitExclusion !== undefined
            ? { isExplicitExclusion: c.isExplicitExclusion }
            : {})
        };
      });

      return {
        sectionKey,
        title: BEHAVIORAL_SPEC_SECTION_TITLES[sectionKey],
        applicability: 'applicable',
        summary:
          rawSec?.summary?.trim() ||
          `Grounded specification for ${BEHAVIORAL_SPEC_SECTION_TITLES[sectionKey]}.`,
        clauses
      };
    });

    // UI Context sanitization
    const effectiveUiApplicability = rawPayload.uiContext?.uiApplicability ?? uiApplicability;
    const uiContext: BehavioralSpecUiContext =
      effectiveUiApplicability === 'not-applicable' && uiApplicability === 'not-applicable'
        ? {
            uiApplicability: 'not-applicable',
            notApplicableRationale:
              rawPayload.uiContext?.notApplicableRationale?.trim() ||
              'No UI surfaces or design artifacts are required for this epic.',
            designReferences: Array.from(designRefMap.values()),
            knownInteractions: [],
            unresolvedBehavioralGaps: []
          }
        : {
            uiApplicability: 'applicable',
            designReferences: Array.from(designRefMap.values()),
            knownInteractions: (rawPayload.uiContext?.knownInteractions ?? []).map((ki, idx) => {
              const reqIds = (ki.requirementRevisionIds ?? []).filter(
                (id): id is RequirementRevisionId => pinnedReqIds.has(id)
              );
              return {
                interactionId: ki.interactionId?.trim() || `ui-int-${idx + 1}`,
                screenId: ki.screenId.trim(),
                ...(ki.regionRef ? { regionRef: ki.regionRef.trim() } : {}),
                trigger: ki.trigger.trim(),
                expectedBehavior: ki.expectedBehavior.trim(),
                stateRequirements: ki.stateRequirements ?? [],
                authorityStatus:
                  reqIds.length > 0 && ki.authorityStatus === 'canonical-approved'
                    ? 'canonical-approved'
                    : 'proposed-design-observation',
                ...(ki.confirmedObservationId
                  ? { confirmedObservationId: ki.confirmedObservationId }
                  : {}),
                requirementRevisionIds: reqIds
              };
            }),
            unresolvedBehavioralGaps: (rawPayload.uiContext?.unresolvedBehavioralGaps ?? []).map(
              (g, idx) => ({
                gapId: g.gapId?.trim() || `ui-gap-${idx + 1}`,
                kind: g.kind,
                ...(g.screenId ? { screenId: g.screenId.trim() } : {}),
                description: g.description.trim()
              })
            ),
            visualInspectionDisclosure: DEFAULT_VISUAL_INSPECTION_DISCLOSURE
          };

    // Reconcile assumptions deterministically against FounderDecisionRecords
    const assumptions: BehavioralSpecAssumption[] = (rawPayload.assumptions ?? []).map((a, idx) => {
      const assumptionId = a.assumptionId?.trim() || `asm-${idx + 1}`;
      const statement = a.statement.trim();
      const escapedId = assumptionId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const idBoundaryRegex = new RegExp(`(?<![A-Za-z0-9_-])${escapedId}(?![A-Za-z0-9_-])`);
      const matchingDecision = live.founderDecisions.find(
        (d) =>
          d.recordedAssumptions.some((ra) => ra.trim().toLowerCase() === statement.toLowerCase()) ||
          idBoundaryRegex.test(d.decisionContent)
      );

      if (matchingDecision) {
        if (matchingDecision.action === 'reject') {
          return {
            assumptionId,
            statement,
            status: 'rejected',
            founderDecisionId: matchingDecision.id,
            acceptedBy: matchingDecision.actorId,
            acceptedAt: matchingDecision.decidedAt,
            rationale: matchingDecision.rationale
          };
        }
        if (matchingDecision.isAcceptedAssumption) {
          return {
            assumptionId,
            statement,
            status: 'accepted-by-founder',
            founderDecisionId: matchingDecision.id,
            acceptedBy: matchingDecision.actorId,
            acceptedAt: matchingDecision.decidedAt,
            rationale: matchingDecision.rationale
          };
        }
      }

      return {
        assumptionId,
        statement,
        status: 'unaccepted'
      };
    });

    const specId = existingLatest?.specId ?? createEpicBehavioralSpecId(`ebspec-${candidateId}`);
    const revisionNumber = (existingLatest?.revisionNumber ?? 0) + 1;
    const revisionId = createEpicBehavioralSpecRevisionId(`ebsrev-${randomUUID()}`);

    const draftSpec = createEpicBehavioralSpecRevision({
      id: revisionId,
      specId,
      productId,
      initiativeId,
      candidateId,
      revisionNumber,
      ...(existingLatest ? { supersedesRevisionId: existingLatest.id } : {}),
      status: 'DRAFT',
      authorityClassification: 'proposed-specification',
      planningMode,
      targetContext,
      sections,
      uiContext,
      assumptions,
      linkedFindingIds: [],
      linkedProposalIds: [],
      baselineResolution,
      pinnedInputs,
      createdBy: input.actor.id,
      createdAt: now
    });

    // Run deterministic gap detectors and persist new findings
    const detectedGaps = detectDeterministicBehavioralSpecGaps(draftSpec);
    const existingStableKeys = new Set(
      live.findings.map((f) => f.stableKey).filter((k): k is string => Boolean(k))
    );
    const newFindingIds: string[] = [];
    const fallbackEvidence = live.activeSourceRevisions[0]
      ? [createEvidenceReference(live.activeSourceRevisions[0].revisionId, 'line:1' as never)]
      : [];

    for (const gap of detectedGaps) {
      const stableKeyDigest = createHash('sha256').update(gap.stableKey).digest('hex');
      if (existingStableKeys.has(stableKeyDigest)) continue;
      const finding = createCandidateFinding({
        id: createFindingId(`find-spec-${randomUUID()}`),
        type: gap.findingType,
        affectedRequirementRevisions: gap.affectedRequirementRevisionIds,
        evidence: gap.evidence.length > 0 ? gap.evidence : fallbackEvidence,
        discoveredBy: 'heuristic',
        disposition: 'OPEN',
        scope,
        severity: gap.severity,
        impact: gap.summary,
        missingEvidence: gap.missingEvidence,
        stableKey: stableKeyDigest,
        analysisSource: 'deterministic',
        ...(pinnedBaselineId ? { baselineId: pinnedBaselineId } : {})
      });
      await this.requirementsRepo.saveCandidateFinding(finding);
      newFindingIds.push(finding.id);
      existingStableKeys.add(stableKeyDigest);
    }

    let newProposalsCount = 0;
    if (
      newFindingIds.length > 0 &&
      this.generateClarificationProposalsUseCase &&
      (live.acceptedRequirements.length > 0 || pinnedBaselineId)
    ) {
      const proposalOut = await this.generateClarificationProposalsUseCase.execute({
        scope,
        ...(candidate.inputManifest.sessionId
          ? { sessionId: candidate.inputManifest.sessionId as never }
          : {}),
        actorId: input.actor.id
      });
      newProposalsCount = proposalOut.proposals.filter(
        (p) =>
          isBlockingClarificationProposal(p) &&
          p.findingIds.some((fid) => newFindingIds.includes(fid))
      ).length;
    }

    // Reload live findings/proposals to determine final status & readiness
    const refreshedLive = await loadBehavioralSpecLiveInputs({
      candidate,
      requirementsRepo: this.requirementsRepo,
      jobRepo: this.jobRepo,
      epicCompilationRepo: this.epicCompilationRepo
    });
    const openBlockingFindings = refreshedLive.findings.filter(isBlockingCandidateFinding);
    const openBlockingProposals = refreshedLive.proposals.filter(isBlockingClarificationProposal);

    const hasNoScopeReqs = live.acceptedRequirements.length === 0 && !pinnedBaselineId;
    const finalStatus: EpicBehavioralSpecRevision['status'] = hasNoScopeReqs
      ? 'DRAFT'
      : openBlockingFindings.length > 0 ||
          openBlockingProposals.length > 0 ||
          assumptions.some((a) => a.status !== 'accepted-by-founder') ||
          uiContext.unresolvedBehavioralGaps.length > 0
        ? 'PENDING_DECISIONS'
        : 'READY_FOR_APPROVAL';

    const finalSpec = createEpicBehavioralSpecRevision({
      id: revisionId,
      specId,
      productId,
      initiativeId,
      candidateId,
      revisionNumber,
      ...(existingLatest ? { supersedesRevisionId: existingLatest.id } : {}),
      status: finalStatus,
      authorityClassification: 'proposed-specification',
      planningMode,
      targetContext,
      sections,
      uiContext,
      assumptions,
      linkedFindingIds: openBlockingFindings.map((f) => f.id),
      linkedProposalIds: openBlockingProposals.map((p) => p.id),
      baselineResolution,
      pinnedInputs,
      createdBy: input.actor.id,
      createdAt: now
    });

    await this.epicCompilationRepo.createBehavioralSpecRevision(finalSpec);

    const reports = evaluateBehavioralSpecLiveReports({
      spec: finalSpec,
      live: refreshedLive,
      extraConfirmedObservations: validatedRequestObs
    });

    return {
      specRevision: finalSpec,
      readiness: reports.readiness,
      staleness: reports.staleness,
      reusedExisting: false,
      newFindingsCount: newFindingIds.length,
      newProposalsCount
    };
  }

  private buildPrompt(input: {
    readonly candidateId: string;
    readonly planningMode: 'greenfield-planning-only' | 'brownfield-delta';
    readonly targetContext: BehavioralSpecTargetContext;
    readonly uiApplicability: 'applicable' | 'not-applicable';
    readonly live: Awaited<ReturnType<typeof loadBehavioralSpecLiveInputs>>;
    readonly designRefs: readonly SpecDesignEvidenceRef[];
    readonly confirmedObservations: readonly ConfirmedDesignObservation[];
  }): string {
    return [
      'EPIC_BEHAVIORAL_SPEC_COMPILATION_V1',
      `Candidate: ${input.candidateId}`,
      `PlanningMode: ${input.planningMode}`,
      `UiApplicability: ${input.uiApplicability}`,
      `TargetContext: ${JSON.stringify(input.targetContext)}`,
      `AcceptedRequirements: ${JSON.stringify(
        input.live.acceptedRequirements.map((r) => ({
          revisionId: r.id,
          requirementId: r.requirementId,
          statement: r.statement,
          evidence: r.evidence
        }))
      )}`,
      `AcceptedPolicies: ${JSON.stringify(
        input.live.acceptedPolicies.map((p) => ({
          revisionId: p.id,
          statement: p.statement
        }))
      )}`,
      `PinnedSources: ${JSON.stringify(input.live.activeSourceRevisions)}`,
      `DesignReferences: ${JSON.stringify(input.designRefs)}`,
      `ConfirmedDesignObservations: ${JSON.stringify(input.confirmedObservations)}`,
      'Return strict JSON with keys: sections, uiContext, assumptions. Do not include fenced code blocks or unpinned IDs.'
    ].join('\n');
  }
}
