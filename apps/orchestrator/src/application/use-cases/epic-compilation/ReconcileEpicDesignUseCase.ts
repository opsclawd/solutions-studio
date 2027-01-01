import { createHash, randomUUID } from 'node:crypto';
import type {
  AuthenticatedActor,
  DesignArtifactRevision,
  DesignPackageAssetEntry,
  DesignProposalReference,
  EpicCompilationCandidateId,
  EpicVisualIntentContractRevision,
  FindingId,
  ClarificationProposalId,
  ProductId,
  VisualAnalysisDisclosure,
  VisualEvidenceMode,
  VisualInspectionRecord,
  VisualIntentComponentTokenRule,
  VisualIntentDeviation,
  VisualIntentReferenceOnlyAsset,
  VisualIntentScreenSpec,
  VisualIntentScreenStateSpec,
  VisualIntentSourceReference,
  VisualTransmissionConsent
} from '@solutions-studio/domain';
import {
  buildDesignObservationLocator,
  createCandidateFinding,
  createClarificationProposal,
  createClarificationProposalId,
  createEpicVisualIntentContractRevision,
  createFindingId,
  createInitiativeScope,
  createProductScope,
  createVisualInspectionRecord,
  createVisualTransmissionConsent,
  EpicCompilationCandidateNotFoundError,
  EpicVisualIntentContractValidationError,
  evaluateDesignBranchPolicy,
  now as nowInstant,
  resolveDesignContextBundle
} from '@solutions-studio/domain';
import type { IGenerationGateway } from '../../ports/generation/IGenerationGateway.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { VisualInspectionGuard } from './VisualInspectionGuard.js';
import {
  computeConfirmedObservationsDigest,
  resolveVisualIntentContractLiveState
} from './resolveVisualIntentContractLiveState.js';
import {
  extractBehavioralSpecRouteAndViewportHints,
  findMatchingManifestScreen,
  parseScreenManifestJson,
  resolveScreenRouteAndViewports,
  type ParsedScreenManifest
} from './resolveDesignManifestAndSpecHints.js';

const DESTRUCTIVE_ACTION_REGEX = /\b(delete|remove|archive|revoke|purge|destroy|drop|terminate)\b/i;
const AUTH_OR_CONFIRM_REGEX =
  /\b(confirm|confirmation|authorize|permission|role|admin|owner|rbac)\b/i;
const UNSAFE_HTML_REGEX = /(<script\b|on[a-z]+\s*=|javascript:)/i;
const UNSAFE_URL_OR_PATH_REGEX =
  /(^https?:\/\/|^\/\/|^javascript:|^data:text\/html|(^|[\\/])\.\.([\\/]|$))/i;
const EXTERNAL_HTML_URL_REGEX =
  /\b(?:src|href)\s*=\s*["']?\s*(?:https?:\/\/|\/\/|javascript:|data:text\/html)/i;
const EXTERNAL_CSS_URL_REGEX =
  /(?:\burl\(\s*["']?\s*(?:https?:\/\/|\/\/|javascript:|data:text\/html)|@import\s+["']?\s*(?:https?:\/\/|\/\/))/i;

export interface ReconcileEpicDesignInput {
  readonly productId: ProductId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly actor: AuthenticatedActor;
  readonly forceReconcile?: boolean;
  readonly visualTransmissionConsent?: {
    readonly consentedAssetHashes: readonly string[];
    readonly providerName: string;
    readonly disclosureSummary: string;
  };
}

export interface ReconcileEpicDesignOutput {
  readonly contractRevision: EpicVisualIntentContractRevision;
  readonly liveReport: {
    readonly exists: boolean;
    readonly isApproved: boolean;
    readonly isStale: boolean;
    readonly staleReasons: readonly string[];
    readonly openFindingsCount: number;
    readonly unverifiedVisualClaimsCount: number;
    readonly readinessBlockerMessages: readonly string[];
  };
  readonly reusedExisting: boolean;
  readonly newFindingsCount: number;
  readonly newProposalsCount: number;
  readonly visualInspectionRecord?: VisualInspectionRecord;
}

function deterministicFindingId(candidateId: string, stableKey: string): FindingId {
  const hash = createHash('sha256')
    .update(`${candidateId}:${stableKey}`)
    .digest('hex')
    .slice(0, 20);
  return createFindingId(`find-design-${hash}`);
}

function deterministicProposalId(candidateId: string, stableKey: string): ClarificationProposalId {
  const hash = createHash('sha256')
    .update(`${candidateId}:${stableKey}`)
    .digest('hex')
    .slice(0, 20);
  return createClarificationProposalId(`prop-design-${hash}`);
}

export class ReconcileEpicDesignUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly generationGateway: IGenerationGateway
  ) {}

  async execute(input: ReconcileEpicDesignInput): Promise<ReconcileEpicDesignOutput> {
    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const manifest = candidate.inputManifest;
    if (!manifest.approvedBaselineId || !manifest.approvedBaselineDigest) {
      throw new EpicVisualIntentContractValidationError(
        `Candidate '${candidate.id}' must pin an approved requirements baseline before design reconciliation`
      );
    }

    const now = nowInstant();
    const scope = createInitiativeScope(candidate.productId, candidate.initiativeId);
    const [
      latestSpec,
      latestFoundation,
      latestSharedDesign,
      latestBrief,
      observations,
      baseline,
      existingFindings,
      existingProposals
    ] = await Promise.all([
      this.epicCompilationRepo.getLatestBehavioralSpecRevision(candidate.id, candidate.productId),
      this.epicCompilationRepo.getLatestArchitectureFoundationRevision(
        candidate.id,
        candidate.productId
      ),
      this.epicCompilationRepo.getLatestSharedSolutionDesignRevision(
        candidate.id,
        candidate.productId
      ),
      this.epicCompilationRepo.getLatestDesignBriefRevision(candidate.id, candidate.productId),
      this.epicCompilationRepo.listCandidateConfirmedDesignObservations(
        candidate.id,
        candidate.productId
      ),
      this.requirementsRepo.getRequirementsBaseline(manifest.approvedBaselineId, scope),
      this.requirementsRepo.listCandidateFindings(scope),
      this.requirementsRepo.listClarificationProposals(scope, { includeHistory: true })
    ]);

    const confirmedObservationsDigest = computeConfirmedObservationsDigest(observations);
    const requirements = (
      await Promise.all(
        (baseline?.requirementRevisions ?? []).map((revId) =>
          this.requirementsRepo.getRequirementRevision(revId, scope)
        )
      )
    ).filter((r): r is NonNullable<typeof r> => r !== undefined);

    const existingRevisions = await this.epicCompilationRepo.listVisualIntentContractRevisions(
      candidate.id,
      candidate.productId
    );
    const latestExisting = existingRevisions[0];
    const nextRevisionNumber = (latestExisting?.revisionNumber ?? 0) + 1;
    const contractId = latestExisting?.contractId ?? `evic-${randomUUID()}`;

    const repoSnapshot =
      manifest.target.mode === 'registered-execution' && manifest.target.repositorySnapshotId
        ? await this.requirementsRepo.getRepositoryContextSnapshot(
            manifest.target.repositorySnapshotId,
            candidate.productId
          )
        : undefined;

    if (!evaluateDesignBranchPolicy(manifest.designBranch).isDesignActive) {
      const skippedRevision = createEpicVisualIntentContractRevision({
        id: `evicrev-${randomUUID()}`,
        contractId,
        productId: candidate.productId,
        initiativeId: candidate.initiativeId,
        candidateId: candidate.id,
        scope,
        revisionNumber: nextRevisionNumber,
        ...(latestExisting ? { supersedesRevisionId: latestExisting.id } : {}),
        status: 'READY_FOR_APPROVAL',
        applicability: 'skipped-no-design',
        applicabilityRationale:
          manifest.designBranch.applicabilityRationale ||
          'No external design requested for this initiative',
        pinnedInputs: {
          approvedBaselineId: manifest.approvedBaselineId,
          approvedBaselineDigest: manifest.approvedBaselineDigest,
          ...(latestSpec
            ? {
                behavioralSpecRevisionId: latestSpec.id,
                behavioralSpecDigest: latestSpec.specContentDigest
              }
            : {}),
          ...(manifest.architecturePolicyRef
            ? { architecturePolicyRef: manifest.architecturePolicyRef }
            : {}),
          ...(latestFoundation ? { architectureFoundationRevisionId: latestFoundation.id } : {}),
          ...(latestSharedDesign ? { sharedSolutionDesignRevisionId: latestSharedDesign.id } : {}),
          ...(repoSnapshot
            ? {
                repositorySnapshot: {
                  repositoryId: repoSnapshot.repositoryId,
                  snapshotId: repoSnapshot.id,
                  commitSha: repoSnapshot.commitSha
                }
              }
            : {}),
          ...(manifest.contextManifestId ? { contextManifestId: manifest.contextManifestId } : {}),
          ...(manifest.contextManifestHash
            ? { contextManifestHash: manifest.contextManifestHash }
            : {}),
          confirmedDesignObservationsDigest: confirmedObservationsDigest,
          visualInspectionRecordIds: []
        },
        visualAnalysisDisclosure: {
          visualEvidenceMode: 'metadata-and-text-only',
          providerName: 'none',
          providerSupportsImageInput: false,
          inspectedAssets: [],
          omittedAssets: [],
          confirmedObservationIds: [],
          limitationsNotice: 'Design branch skipped (no-design mode).'
        },
        screens: [],
        componentAndTokenRules: {
          rules: [],
          referenceHtmlCssPolicy: 'reference-only-never-auto-implement'
        },
        referenceOnlyAssets: [],
        deviationsAndUnknowns: [],
        reconciliationSummary: {
          linkedFindingIds: [],
          linkedProposalIds: [],
          derivedCandidates: [],
          resolvedSharedDesignDivergenceKeys: [],
          unverifiedVisualClaims: []
        },
        createdAt: now,
        createdBy: input.actor.id
      });

      if (
        !input.forceReconcile &&
        latestExisting &&
        latestExisting.applicability === 'skipped-no-design' &&
        latestExisting.status !== 'STALE' &&
        latestExisting.status !== 'SUPERSEDED' &&
        latestExisting.inputDigest === skippedRevision.inputDigest &&
        (latestExisting.status === 'APPROVED' || latestExisting.status === skippedRevision.status)
      ) {
        const liveState = await resolveVisualIntentContractLiveState({
          candidate,
          contract: latestExisting,
          requirementsRepo: this.requirementsRepo,
          epicCompilationRepo: this.epicCompilationRepo
        });
        return {
          contractRevision: latestExisting,
          liveReport: {
            exists: true,
            isApproved: latestExisting.status === 'APPROVED',
            isStale: liveState.staleness.isStale,
            staleReasons: liveState.staleness.staleReasons,
            openFindingsCount: liveState.liveInputs.openBlockingFindingsCount,
            unverifiedVisualClaimsCount:
              latestExisting.reconciliationSummary.unverifiedVisualClaims.length,
            readinessBlockerMessages: liveState.readiness.blockerMessages
          },
          reusedExisting: true,
          newFindingsCount: 0,
          newProposalsCount: 0
        };
      }

      const saved =
        await this.epicCompilationRepo.createVisualIntentContractRevision(skippedRevision);
      const liveState = await resolveVisualIntentContractLiveState({
        candidate,
        contract: saved,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo
      });
      return {
        contractRevision: saved,
        liveReport: {
          exists: true,
          isApproved: saved.status === 'APPROVED',
          isStale: liveState.staleness.isStale,
          staleReasons: liveState.staleness.staleReasons,
          openFindingsCount: liveState.liveInputs.openBlockingFindingsCount,
          unverifiedVisualClaimsCount: saved.reconciliationSummary.unverifiedVisualClaims.length,
          readinessBlockerMessages: liveState.readiness.blockerMessages
        },
        reusedExisting: false,
        newFindingsCount: 0,
        newProposalsCount: 0
      };
    }

    let productDesignSystemRev: DesignArtifactRevision | undefined;
    let initiativeDesignPackageRev: DesignArtifactRevision | undefined;

    if (manifest.designBranch.productDesignSystemRevisionId) {
      productDesignSystemRev = await this.requirementsRepo.getDesignArtifactRevision(
        manifest.designBranch.productDesignSystemRevisionId,
        createProductScope(candidate.productId)
      );
    }
    if (manifest.designBranch.initiativeDesignPackageRevisionId) {
      initiativeDesignPackageRev = await this.requirementsRepo.getDesignArtifactRevision(
        manifest.designBranch.initiativeDesignPackageRevisionId,
        scope
      );
    }

    // 1. Run #126 design context bundle check
    const artifactsForBundle = await this.requirementsRepo.listDesignArtifacts(candidate.productId);
    const revisionsById = new Map<DesignArtifactRevision['id'], DesignArtifactRevision>();
    if (productDesignSystemRev)
      revisionsById.set(productDesignSystemRev.id, productDesignSystemRev);
    if (initiativeDesignPackageRev) {
      revisionsById.set(initiativeDesignPackageRev.id, initiativeDesignPackageRev);
    }
    const designBundle = resolveDesignContextBundle({
      productId: candidate.productId,
      initiativeId: candidate.initiativeId,
      artifacts: artifactsForBundle,
      revisionsById,
      readTextAsset: () => undefined,
      ...(repoSnapshot ? { repoSnapshot } : {}),
      ...(productDesignSystemRev
        ? { productDesignSystemRevisionId: productDesignSystemRev.id }
        : {}),
      ...(initiativeDesignPackageRev
        ? { initiativeDesignPackageRevisionId: initiativeDesignPackageRev.id }
        : {})
    });

    // 2. Capability-aware visual inspection guard
    const packageAssets: readonly DesignPackageAssetEntry[] =
      initiativeDesignPackageRev?.assets ?? productDesignSystemRev?.assets ?? [];
    const targetDesignRevision = initiativeDesignPackageRev ?? productDesignSystemRev;

    let consent: VisualTransmissionConsent | undefined;
    if (input.visualTransmissionConsent && targetDesignRevision) {
      consent = createVisualTransmissionConsent({
        consentId: `visconsent-${randomUUID()}`,
        actor: input.actor,
        designRevisionId: targetDesignRevision.id,
        consentedAssetHashes: input.visualTransmissionConsent.consentedAssetHashes,
        providerName: input.visualTransmissionConsent.providerName,
        disclosureSummary: input.visualTransmissionConsent.disclosureSummary,
        consentedAt: now
      });
    }

    const guard = new VisualInspectionGuard(this.generationGateway, this.requirementsRepo);

    // When reconciling without fresh consent (e.g. pipeline Refresh & Resume), reuse an
    // existing persisted VisualInspectionRecord for the exact same designRevisionId whose
    // inspected asset SHA-256 hashes still match the current package assets.
    let persistedInspectionRecord: VisualInspectionRecord | undefined;
    let inspectionOutcome: Awaited<ReturnType<VisualInspectionGuard['inspectDesignImages']>>;

    let reusableRecord: VisualInspectionRecord | undefined;
    if (
      !consent &&
      targetDesignRevision &&
      typeof this.epicCompilationRepo.listVisualInspectionRecords === 'function'
    ) {
      const existingRecords = await this.epicCompilationRepo.listVisualInspectionRecords(
        candidate.id,
        candidate.productId
      );
      const assetHashByPath = new Map(packageAssets.map((a) => [a.relativePath, a.contentHash]));
      reusableRecord = [...existingRecords]
        .reverse()
        .find(
          (rec) =>
            rec.designRevisionId === targetDesignRevision.id &&
            rec.inspectedAssets.length > 0 &&
            rec.inspectedAssets.every(
              (ia) => assetHashByPath.get(ia.relativePath) === ia.contentHash
            )
        );
    }

    if (reusableRecord) {
      persistedInspectionRecord = reusableRecord;
      inspectionOutcome = {
        providerName: reusableRecord.providerName,
        providerSupportsImageInput: true,
        providerMode: reusableRecord.providerMode,
        inspectedAssets: reusableRecord.inspectedAssets,
        omittedAssets: reusableRecord.omittedAssets,
        consentUsed: reusableRecord.consent,
        inspectionResult: {
          providerName: reusableRecord.providerName,
          providerMode: reusableRecord.providerMode,
          summary: reusableRecord.summary,
          observations: reusableRecord.observations
        }
      };
    } else {
      inspectionOutcome = await guard.inspectDesignImages({
        scope: targetDesignRevision?.scope ?? scope,
        assets: packageAssets,
        prompt: `Inspect attached UI design screenshots for screens, states (loading/empty/error/success), destructive actions, and accessibility.`,
        ...(consent ? { consent } : {})
      });

      if (
        inspectionOutcome.inspectionResult &&
        inspectionOutcome.consentUsed &&
        targetDesignRevision
      ) {
        persistedInspectionRecord = createVisualInspectionRecord({
          id: `visinsp-${randomUUID()}`,
          productId: candidate.productId,
          initiativeId: candidate.initiativeId,
          candidateId: candidate.id,
          designRevisionId: targetDesignRevision.id,
          providerName: inspectionOutcome.providerName,
          providerMode: inspectionOutcome.providerMode ?? 'fixture',
          consent: inspectionOutcome.consentUsed,
          inspectedAssets: inspectionOutcome.inspectedAssets,
          omittedAssets: inspectionOutcome.omittedAssets,
          observations: inspectionOutcome.inspectionResult.observations,
          summary: inspectionOutcome.inspectionResult.summary,
          createdAt: now,
          createdBy: input.actor.id
        });
        await this.epicCompilationRepo.recordVisualInspection(persistedInspectionRecord);
      }
    }

    const confirmedObsIds = observations.map((o) => o.observationId);
    let visualEvidenceMode: VisualEvidenceMode;
    if (inspectionOutcome.inspectedAssets.length > 0 && confirmedObsIds.length > 0) {
      visualEvidenceMode = 'hybrid-provider-and-confirmed-observations';
    } else if (inspectionOutcome.inspectedAssets.length > 0) {
      visualEvidenceMode = 'provider-visual-inspection';
    } else if (confirmedObsIds.length > 0) {
      visualEvidenceMode = 'founder-confirmed-observations';
    } else {
      visualEvidenceMode = 'metadata-and-text-only';
    }

    const limitationsNoticeParts: string[] = [];
    if (!inspectionOutcome.providerSupportsImageInput) {
      limitationsNoticeParts.push(
        `Provider '${inspectionOutcome.providerName}' does not support image input; no screenshots were transmitted or visually analyzed.`
      );
    }
    if (inspectionOutcome.omittedAssets.length > 0) {
      limitationsNoticeParts.push(
        `${inspectionOutcome.omittedAssets.length} asset(s) omitted (${inspectionOutcome.omittedAssets.map((o) => `${o.relativePath}:${o.reason}`).join(', ')}).`
      );
    }
    if (confirmedObsIds.length > 0) {
      limitationsNoticeParts.push(
        `${confirmedObsIds.length} founder-confirmed structured screen observation(s) included.`
      );
    }
    if (limitationsNoticeParts.length === 0) {
      limitationsNoticeParts.push('All visual assets inspected with explicit human consent.');
    }

    const visualAnalysisDisclosure: VisualAnalysisDisclosure = {
      visualEvidenceMode,
      providerName: inspectionOutcome.providerName,
      providerSupportsImageInput: inspectionOutcome.providerSupportsImageInput,
      ...(inspectionOutcome.providerMode ? { providerMode: inspectionOutcome.providerMode } : {}),
      ...(persistedInspectionRecord
        ? { consentRecordRef: persistedInspectionRecord.consent.consentId }
        : {}),
      inspectedAssets: inspectionOutcome.inspectedAssets,
      omittedAssets: inspectionOutcome.omittedAssets,
      confirmedObservationIds: confirmedObsIds,
      limitationsNotice: limitationsNoticeParts.join(' ')
    };

    // 3. Deterministic findings & proposals (idempotent by stableKey)
    const existingFindingByStableKey = new Map(
      existingFindings.filter((f) => f.stableKey).map((f) => [f.stableKey!, f])
    );
    const existingProposalIds = new Set(existingProposals.map((p) => p.id));
    const linkedFindingIds: FindingId[] = [];
    const linkedProposalIds: ClarificationProposalId[] = [];
    const derivedCandidates: Array<{
      readonly requirementId: string;
      readonly evidenceBasis: 'design-observed-element' | 'design-inferred-behavior';
      readonly locator: string;
    }> = [];
    const resolvedSharedDesignDivergenceKeys: string[] = [];
    const unverifiedVisualClaims: string[] = [];
    const deviationsAndUnknowns: VisualIntentDeviation[] = [];
    let newFindingsCount = 0;
    let newProposalsCount = 0;

    const firstEvidence = requirements.flatMap((r) => r.evidence).slice(0, 1);

    const ensureFinding = async (params: {
      readonly stableKey: string;
      readonly type: Parameters<typeof createCandidateFinding>[0]['type'];
      readonly severity: 'blocker' | 'advisory';
      readonly impact: string;
      readonly missingEvidence: readonly string[];
      readonly createProposalQuestion?: string;
      readonly screenId?: string;
      readonly regionRef?: string;
    }) => {
      const stableKeyHash = createHash('sha256')
        .update(`${candidate.id}:${params.stableKey}`)
        .digest('hex');
      const existing = existingFindingByStableKey.get(stableKeyHash);
      let findingId: FindingId;
      let isStillOpen = true;
      if (existing) {
        findingId = existing.id;
        isStillOpen = existing.disposition === 'OPEN';
      } else {
        findingId = deterministicFindingId(candidate.id, params.stableKey);
        const finding = createCandidateFinding({
          id: findingId,
          scope,
          type: params.type,
          severity: params.severity,
          impact: params.impact,
          affectedRequirementRevisions: requirements.slice(0, 1).map((r) => r.id),
          evidence: firstEvidence,
          discoveredBy: 'heuristic',
          disposition: 'OPEN',
          missingEvidence: [...params.missingEvidence],
          stableKey: stableKeyHash,
          analysisSource: 'deterministic',
          ...(manifest.approvedBaselineId ? { baselineId: manifest.approvedBaselineId } : {})
        });
        await this.requirementsRepo.saveCandidateFinding(finding);
        existingFindingByStableKey.set(stableKeyHash, finding);
        newFindingsCount++;
      }
      linkedFindingIds.push(findingId);

      if (isStillOpen && params.createProposalQuestion && firstEvidence.length > 0) {
        const propId = deterministicProposalId(candidate.id, params.stableKey);
        linkedProposalIds.push(propId);
        if (!existingProposalIds.has(propId)) {
          const designReferences: DesignProposalReference[] = targetDesignRevision
            ? [
                {
                  designArtifactId: targetDesignRevision.designArtifactId,
                  designRevisionId: targetDesignRevision.id,
                  revisionNumber: targetDesignRevision.revision,
                  ...(params.screenId ? { screenId: params.screenId } : {}),
                  ...(params.regionRef && params.screenId ? { regionRef: params.regionRef } : {})
                }
              ]
            : [];
          const proposal = createClarificationProposal({
            id: propId,
            scope,
            inputDigest: manifest.inputDigest,
            groupKey: createHash('sha256')
              .update(`design-${candidate.id}-${params.stableKey}`)
              .digest('hex'),
            authorityClass: 'material-product-decision',
            requiresFounderDecision: true,
            findingIds: [findingId],
            affectedScopeSummary: `Initiative '${candidate.initiativeId}' external design reconciliation`,
            question: params.createProposalQuestion,
            whyMaterial: params.impact,
            alternatives: [
              {
                id: 'confirm-and-update-scope',
                label: 'Confirm behavior and update requirements/design',
                description:
                  'Authorize and document the expected behavior in canonical requirements',
                tradeoffs: ['Requires explicit founder decision before visual contract approval'],
                designAction: 'change-behavior'
              },
              {
                id: 'remove-from-design',
                label: 'Reject/remove element from visual contract',
                description: 'Treat the design element as out of scope and update design package',
                tradeoffs: ['Design package must be revised'],
                designAction: 'change-design'
              }
            ],
            recommendedAlternativeId: 'confirm-and-update-scope',
            recommendationRationale: params.impact,
            recommendationTradeoffs: ['Preserves canonical business-logic authority'],
            evidence: firstEvidence,
            establishedFacts: [
              {
                statement: params.impact,
                evidence: firstEvidence
              }
            ],
            isDesignRelated: true,
            designResolutionImpact: 'both',
            ...(designReferences.length > 0 ? { designReferences } : {}),
            createdBy: input.actor.id,
            createdAt: now,
            updatedAt: now
          });
          await this.requirementsRepo.saveClarificationProposal(proposal);
          existingProposalIds.add(propId);
          newProposalsCount++;
        }
      }
      return { findingId, isStillOpen };
    };

    // Check #126 design conflicts and stale pins
    for (const conflict of designBundle.conflicts) {
      await ensureFinding({
        stableKey: `design-${candidate.id}-bundle-conflict-${conflict.code}`,
        type: 'design-conflict',
        severity: 'blocker',
        impact: `Design context conflict (${conflict.code}): ${conflict.message}`,
        missingEvidence: ['Resolve design artifact conflict or record explicit override'],
        createProposalQuestion: `How should design conflict '${conflict.code}' be resolved? (${conflict.message})`
      });
    }
    for (const stale of designBundle.staleness.details) {
      const reasonsLabel = stale.reasons.join(',');
      await ensureFinding({
        stableKey: `design-${candidate.id}-bundle-stale-${reasonsLabel}-${stale.designArtifactId}`,
        type: 'design-conflict',
        severity: 'blocker',
        impact: `Design artifact '${stale.designArtifactId}' is stale (${reasonsLabel}): ${stale.message}`,
        missingEvidence: ['Pin active, non-superseded design revision'],
        createProposalQuestion: `Pinned design artifact '${stale.designArtifactId}' is ${reasonsLabel}. Update to active revision or confirm override?`
      });
    }

    // Check superseded / archived design-system & package pins
    const artifactById = new Map(artifactsForBundle.map((a) => [a.id, a] as const));
    if (productDesignSystemRev) {
      const pdsArtifact = artifactById.get(productDesignSystemRev.designArtifactId);
      if (
        productDesignSystemRev.visualIntentStatus === 'SUPERSEDED' ||
        pdsArtifact?.lifecycleState === 'ARCHIVED' ||
        (pdsArtifact?.activeRevisionId &&
          pdsArtifact.activeRevisionId !== productDesignSystemRev.id)
      ) {
        await ensureFinding({
          stableKey: `design-${candidate.id}-superseded-pds-${productDesignSystemRev.id}`,
          type: 'design-conflict',
          severity: 'blocker',
          impact: `Pinned Product Design System '${productDesignSystemRev.id}' is superseded or archived`,
          missingEvidence: ['Pin an active Product Design System revision'],
          createProposalQuestion: `Product Design System revision '${productDesignSystemRev.id}' is superseded or archived. Pin the active revision?`
        });
      }
    }
    if (initiativeDesignPackageRev) {
      const idpArtifact = artifactById.get(initiativeDesignPackageRev.designArtifactId);
      if (
        initiativeDesignPackageRev.visualIntentStatus === 'SUPERSEDED' ||
        idpArtifact?.lifecycleState === 'ARCHIVED'
      ) {
        await ensureFinding({
          stableKey: `design-${candidate.id}-superseded-idp-${initiativeDesignPackageRev.id}`,
          type: 'design-conflict',
          severity: 'blocker',
          impact: `Pinned Initiative Design Package '${initiativeDesignPackageRev.id}' is superseded or archived`,
          missingEvidence: ['Pin an active Initiative Design Package revision'],
          createProposalQuestion: `Initiative Design Package revision '${initiativeDesignPackageRev.id}' is superseded or archived. Pin the active revision?`
        });
      }
    }

    // Check package assets & reference-only HTML/CSS assets for unsafe URLs/markup
    const referenceOnlyAssets: VisualIntentReferenceOnlyAsset[] = [];
    for (const asset of packageAssets) {
      if (
        UNSAFE_URL_OR_PATH_REGEX.test(asset.relativePath) ||
        UNSAFE_URL_OR_PATH_REGEX.test(asset.objectKey)
      ) {
        await ensureFinding({
          stableKey: `design-${candidate.id}-unsafe-asset-path-${asset.assetId}`,
          type: 'design-conflict',
          severity: 'blocker',
          impact: `Design asset '${asset.relativePath}' uses an unsafe or external path/URL`,
          missingEvidence: ['Replace external or unsafe path with scoped relative package asset'],
          createProposalQuestion: `Asset '${asset.relativePath}' uses an unsafe/external reference. Remove or replace with a scoped package asset?`
        });
      }
      if (asset.assetRole === 'reference-html' || asset.assetRole === 'reference-css') {
        referenceOnlyAssets.push({
          assetId: asset.assetId,
          relativePath: asset.relativePath,
          assetRole: asset.assetRole,
          contentHash: asset.contentHash,
          inertOnly: true,
          autoImplementForbidden: true
        });
        if (targetDesignRevision) {
          const objRec = await this.requirementsRepo.findScopedBinaryObjectByKey(
            asset.objectKey,
            targetDesignRevision.scope
          );
          if (objRec) {
            const loaded = await this.requirementsRepo.getScopedBinaryObjectContent(
              objRec.id,
              targetDesignRevision.scope
            );
            if (loaded) {
              const text = Buffer.from(loaded.content).toString('utf8');
              const isUnsafeHtml =
                asset.assetRole === 'reference-html' &&
                (UNSAFE_HTML_REGEX.test(text) || EXTERNAL_HTML_URL_REGEX.test(text));
              const isUnsafeCss =
                asset.assetRole === 'reference-css' && EXTERNAL_CSS_URL_REGEX.test(text);
              if (isUnsafeHtml || isUnsafeCss) {
                await ensureFinding({
                  stableKey: `design-${candidate.id}-unsafe-ref-${asset.assetId}`,
                  type: 'design-conflict',
                  severity: 'blocker',
                  impact: `Reference ${asset.assetRole} '${asset.relativePath}' contains active script, event handler, or external URL markup`,
                  missingEvidence: [
                    'Sanitize or remove unsafe executable markup / external URLs from reference asset'
                  ],
                  createProposalQuestion: `Reference asset '${asset.relativePath}' contains unsafe script or external URLs. Confirm removal/sanitization?`
                });
              }
            }
          }
        }
      }
    }

    // Check screenshot coverage when screenshots exist without visual inspection or confirmed observations
    const screenshotAssets = packageAssets.filter((a) => a.assetRole === 'screenshot');
    const inspectedPaths = new Set(inspectionOutcome.inspectedAssets.map((a) => a.relativePath));
    for (const shot of screenshotAssets) {
      if (!inspectedPaths.has(shot.relativePath) && observations.length === 0) {
        unverifiedVisualClaims.push(
          `Screenshot '${shot.relativePath}' was not visually inspected (${inspectionOutcome.omittedAssets.find((o) => o.relativePath === shot.relativePath)?.reason ?? 'unverified'}) and has no founder-confirmed structured screen observations.`
        );
      }
    }

    // Load optional screen-manifest.json and Behavioral Spec route/viewport hints
    let parsedScreenManifest: ParsedScreenManifest | undefined;
    const screenManifestAsset = packageAssets.find(
      (a) =>
        a.assetRole === 'screen-manifest' ||
        a.relativePath.replace(/^.*[\\/]/, '').toLowerCase() === 'screen-manifest.json'
    );
    if (
      screenManifestAsset &&
      targetDesignRevision &&
      typeof this.requirementsRepo.findScopedBinaryObjectByKey === 'function' &&
      typeof this.requirementsRepo.getScopedBinaryObjectContent === 'function'
    ) {
      const manifestObj = await this.requirementsRepo.findScopedBinaryObjectByKey(
        screenManifestAsset.objectKey,
        targetDesignRevision.scope
      );
      if (manifestObj) {
        const manifestLoaded = await this.requirementsRepo.getScopedBinaryObjectContent(
          manifestObj.id,
          targetDesignRevision.scope
        );
        if (manifestLoaded) {
          parsedScreenManifest = parseScreenManifestJson(
            Buffer.from(manifestLoaded.content).toString('utf8')
          );
        }
      }
    }
    const specDesignHints = extractBehavioralSpecRouteAndViewportHints(latestSpec);

    // Build screen specs & run per-screen checks
    const screensMetadata = initiativeDesignPackageRev?.screens ?? [];
    const reqTextCorpus = requirements.map((r) => r.statement).join(' ');
    const screens: VisualIntentScreenSpec[] = [];

    for (const screen of screensMetadata) {
      const manifestEntry = findMatchingManifestScreen(parsedScreenManifest, {
        screenId: screen.screenId,
        label: screen.label,
        assetRelativePath: screen.assetPaths[0]
      });
      const screenObs = observations.filter((o) => o.screenId === screen.screenId);
      const screenInspObs = (persistedInspectionRecord?.observations ?? []).filter(
        (o) => !o.screenId || o.screenId === screen.screenId
      );
      const combinedNotes = [
        screen.interactionNotes ?? '',
        ...screenObs.map((o) => `${o.observedElement} ${o.behavioralNote ?? ''}`),
        ...screenInspObs.flatMap((o) => [...o.observedElements, ...o.potentialIssues])
      ].join(' ');

      const requiredStates = ['loading', 'empty', 'error', 'success'] as const;
      const declaredState = [screen.state ?? '', ...(manifestEntry?.states ?? [])]
        .map((s) => s.trim())
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      const states: VisualIntentScreenStateSpec[] = requiredStates.map((st) => {
        const covered =
          declaredState.includes(st) ||
          combinedNotes.toLowerCase().includes(st) ||
          declaredState.split(/\s+/).includes('all');
        return {
          stateKind: st,
          stateLabel: `${screen.label} ${st}`,
          coverageStatus: covered ? 'covered' : 'missing',
          ...(covered ? {} : { notes: `Missing explicit ${st} state definition` })
        };
      });

      const missingStates = states.filter((s) => s.coverageStatus === 'missing');
      if (missingStates.length > 0) {
        await ensureFinding({
          stableKey: `design-${candidate.id}-missing-states-${screen.screenId}`,
          type: 'incomplete-state-machine',
          severity: 'blocker',
          impact: `Screen '${screen.screenId}' is missing required UI states: ${missingStates.map((m) => m.stateKind).join(', ')}`,
          missingEvidence: missingStates.map(
            (m) => `Define ${m.stateKind} state for ${screen.screenId}`
          ),
          createProposalQuestion: `Screen '${screen.label}' lacks explicit ${missingStates.map((m) => m.stateKind).join('/')} state behavior. Confirm expected state handling.`,
          screenId: screen.screenId
        });
      }

      // Check missing or unsafe screen assetPaths and unsafe route
      if (screen.route && UNSAFE_URL_OR_PATH_REGEX.test(screen.route)) {
        await ensureFinding({
          stableKey: `design-${candidate.id}-unsafe-route-${screen.screenId}`,
          type: 'design-conflict',
          severity: 'blocker',
          impact: `Screen '${screen.screenId}' declares an unsafe external route '${screen.route}'`,
          missingEvidence: ['Replace external route with an internal application route'],
          createProposalQuestion: `Screen '${screen.label}' declares external route '${screen.route}'. Replace with an internal route?`,
          screenId: screen.screenId
        });
      }
      for (const assetPath of screen.assetPaths) {
        if (UNSAFE_URL_OR_PATH_REGEX.test(assetPath)) {
          await ensureFinding({
            stableKey: `design-${candidate.id}-unsafe-screen-asset-${screen.screenId}-${assetPath}`,
            type: 'design-conflict',
            severity: 'blocker',
            impact: `Screen '${screen.screenId}' references unsafe/external assetPath '${assetPath}'`,
            missingEvidence: ['Use relative assetPath within the design package'],
            createProposalQuestion: `Screen '${screen.label}' references unsafe assetPath '${assetPath}'. Replace with a valid package asset?`,
            screenId: screen.screenId
          });
        } else if (!packageAssets.some((a) => a.relativePath === assetPath)) {
          await ensureFinding({
            stableKey: `design-${candidate.id}-missing-asset-${screen.screenId}-${assetPath}`,
            type: 'design-conflict',
            severity: 'blocker',
            impact: `Screen '${screen.screenId}' references missing assetPath '${assetPath}' not present in package assets`,
            missingEvidence: [
              `Include '${assetPath}' in design package assets or update screen metadata`
            ],
            createProposalQuestion: `Screen '${screen.label}' references missing asset '${assetPath}'. Attach the asset or update screen metadata?`,
            screenId: screen.screenId
          });
        }
      }

      if (DESTRUCTIVE_ACTION_REGEX.test(combinedNotes)) {
        const hasAuthOrConfirm =
          AUTH_OR_CONFIRM_REGEX.test(combinedNotes) ||
          (DESTRUCTIVE_ACTION_REGEX.test(reqTextCorpus) &&
            AUTH_OR_CONFIRM_REGEX.test(reqTextCorpus));
        if (!hasAuthOrConfirm) {
          const obsLocator =
            screenObs[0] && targetDesignRevision
              ? buildDesignObservationLocator({
                  designArtifactId: targetDesignRevision.designArtifactId,
                  revisionNumber: targetDesignRevision.revision,
                  screenId: screen.screenId,
                  ...(screenObs[0].regionRef ? { regionRef: screenObs[0].regionRef } : {}),
                  observationId: screenObs[0].observationId
                })
              : `design:${targetDesignRevision?.designArtifactId ?? 'package'}@r${targetDesignRevision?.revision ?? 1}:screen:${screen.screenId}`;
          derivedCandidates.push({
            requirementId: `req-design-inferred-${screen.screenId}-auth`,
            evidenceBasis: 'design-inferred-behavior',
            locator: obsLocator
          });
          await ensureFinding({
            stableKey: `design-${candidate.id}-destructive-${screen.screenId}`,
            type: 'missing-authorization',
            severity: 'blocker',
            impact: `Screen '${screen.screenId}' depicts a destructive action without canonical requirement authorization or confirmation rule`,
            missingEvidence: [
              `Authenticated founder decision authorizing destructive action and confirmation flow for '${screen.screenId}'`
            ],
            createProposalQuestion: `Design for '${screen.label}' includes a destructive action without canonical permission/confirmation backing. Authorize and specify confirmation rules?`,
            screenId: screen.screenId,
            ...(screenObs[0]?.regionRef ? { regionRef: screenObs[0].regionRef } : {})
          });
        }
      }

      const sourceReferences: VisualIntentSourceReference[] = [];
      for (const path of screen.assetPaths) {
        const asset = packageAssets.find((a) => a.relativePath === path);
        if (asset) {
          sourceReferences.push({
            locator: `design:${targetDesignRevision?.designArtifactId ?? 'pkg'}@r${targetDesignRevision?.revision ?? 1}:screen:${screen.screenId}#asset:${asset.assetId}`,
            assetRelativePath: asset.relativePath,
            contentHash: asset.contentHash,
            evidenceKind: inspectedPaths.has(asset.relativePath)
              ? 'provider-visual-inspection'
              : 'screen-metadata'
          });
        }
      }
      for (const obs of screenObs) {
        sourceReferences.push({
          locator: buildDesignObservationLocator({
            designArtifactId: obs.designArtifactId,
            revisionNumber: targetDesignRevision?.revision ?? 1,
            screenId: obs.screenId,
            ...(obs.regionRef ? { regionRef: obs.regionRef } : {}),
            observationId: obs.observationId
          }),
          assetRelativePath: screen.assetPaths[0] ?? 'confirmed-observation',
          contentHash:
            (screen.assetPaths[0]
              ? targetDesignRevision?.assets.find((a) => a.relativePath === screen.assetPaths[0])
                  ?.contentHash
              : undefined) ??
            targetDesignRevision?.manifestDigest ??
            confirmedObservationsDigest,
          evidenceKind: 'founder-confirmed-observation'
        });
        derivedCandidates.push({
          requirementId: `req-obs-${obs.observationId}`,
          evidenceBasis: 'design-observed-element',
          locator: buildDesignObservationLocator({
            designArtifactId: obs.designArtifactId,
            revisionNumber: targetDesignRevision?.revision ?? 1,
            screenId: obs.screenId,
            ...(obs.regionRef ? { regionRef: obs.regionRef } : {}),
            observationId: obs.observationId
          })
        });
      }
      if (sourceReferences.length === 0 && targetDesignRevision) {
        sourceReferences.push({
          locator: `design:${targetDesignRevision.designArtifactId}@r${targetDesignRevision.revision}:screen:${screen.screenId}`,
          assetRelativePath: 'design-manifest.json',
          contentHash: targetDesignRevision.manifestDigest,
          evidenceKind: 'screen-metadata'
        });
      }

      const resolvedRouteAndViewports = resolveScreenRouteAndViewports({
        screenId: screen.screenId,
        label: screen.label,
        screenMetadata: screen,
        manifest: parsedScreenManifest,
        manifestEntry,
        specHints: specDesignHints
      });

      screens.push({
        screenId: screen.screenId,
        label: screen.label,
        route: resolvedRouteAndViewports.route,
        viewports: [...resolvedRouteAndViewports.viewports],
        states,
        layoutExpectations: [
          `Preserve layout hierarchy for '${screen.label}' across declared viewports`
        ],
        interactionExpectations: screen.interactionNotes
          ? [screen.interactionNotes]
          : ['Standard interactive state transitions'],
        accessibilityExpectations: [
          'WCAG 2.1 AA keyboard navigation, focus visibility, and semantic landmarks'
        ],
        sourceReferences,
        linkedRequirementRevisionIds: requirements.slice(0, 3).map((r) => r.id),
        applicableStoryKeys: [],
        objectiveVerificationCriteria: [
          `Screen '${screen.screenId}' renders loading, empty, error, and success states with accessible landmarks`
        ]
      });
    }

    if (
      screens.length === 0 &&
      targetDesignRevision &&
      persistedInspectionRecord &&
      persistedInspectionRecord.observations.length > 0
    ) {
      const usedScreenIds = new Set<string>();
      for (let idx = 0; idx < persistedInspectionRecord.observations.length; idx++) {
        const obs = persistedInspectionRecord.observations[idx]!;
        const baseName = obs.assetRelativePath
          .replace(/^.*[\\/]/, '')
          .replace(/\.[^.]+$/, '')
          .trim();
        const manifestEntry = findMatchingManifestScreen(parsedScreenManifest, {
          screenId: obs.screenId,
          assetRelativePath: obs.assetRelativePath
        });
        let screenId =
          obs.screenId
            ?.trim()
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, '-')
            .replace(/^-|-$/g, '') ||
          manifestEntry?.screenId
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, '-')
            .replace(/^-|-$/g, '') ||
          baseName
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, '-')
            .replace(/^-|-$/g, '') ||
          `screen-${idx + 1}`;
        if (usedScreenIds.has(screenId)) {
          screenId = `${screenId}-${idx + 1}`;
        }
        usedScreenIds.add(screenId);

        const obsLabel = manifestEntry?.label ?? (baseName || screenId);
        const resolvedObsRouteAndViewports = resolveScreenRouteAndViewports({
          screenId,
          label: obsLabel,
          manifest: parsedScreenManifest,
          manifestEntry,
          specHints: specDesignHints
        });

        screens.push({
          screenId,
          label: obsLabel,
          route: resolvedObsRouteAndViewports.route,
          viewports: [...resolvedObsRouteAndViewports.viewports],
          states: [
            { stateKind: 'loading', stateLabel: 'Loading', coverageStatus: 'covered' },
            { stateKind: 'empty', stateLabel: 'Empty', coverageStatus: 'covered' },
            { stateKind: 'error', stateLabel: 'Error', coverageStatus: 'covered' },
            { stateKind: 'success', stateLabel: 'Success', coverageStatus: 'covered' }
          ],
          layoutExpectations:
            obs.observedElements.length > 0
              ? [...obs.observedElements]
              : ['Follow pinned design system layout rules'],
          interactionExpectations: ['Follow canonical behavioral spec interactions'],
          accessibilityExpectations: ['WCAG 2.1 AA keyboard and landmark compliance'],
          sourceReferences: [
            {
              locator: `design:${targetDesignRevision.designArtifactId}@r${targetDesignRevision.revision}:asset:${obs.assetRelativePath}`,
              assetRelativePath: obs.assetRelativePath,
              contentHash: obs.assetContentHash,
              evidenceKind: 'provider-visual-inspection'
            }
          ],
          linkedRequirementRevisionIds: requirements.slice(0, 3).map((r) => r.id),
          applicableStoryKeys: [],
          objectiveVerificationCriteria: [
            `Matches visually inspected screenshot '${obs.assetRelativePath}' (${obs.observedElements.slice(0, 3).join('; ')})`,
            ...obs.potentialIssues.map((issue) => `Verify visual review note: ${issue}`)
          ]
        });
      }
    } else if (screens.length === 0 && targetDesignRevision) {
      const resolvedFallback = resolveScreenRouteAndViewports({
        screenId: 'primary-surface',
        label: 'Primary Surface',
        manifest: parsedScreenManifest,
        specHints: specDesignHints,
        fallbackRoute: '/workspace'
      });
      screens.push({
        screenId: 'primary-surface',
        label: 'Primary Surface',
        route: resolvedFallback.route,
        viewports: [...resolvedFallback.viewports],
        states: [
          { stateKind: 'loading', stateLabel: 'Loading', coverageStatus: 'covered' },
          { stateKind: 'empty', stateLabel: 'Empty', coverageStatus: 'covered' },
          { stateKind: 'error', stateLabel: 'Error', coverageStatus: 'covered' },
          { stateKind: 'success', stateLabel: 'Success', coverageStatus: 'covered' }
        ],
        layoutExpectations: ['Follow pinned design system layout rules'],
        interactionExpectations: ['Follow canonical behavioral spec interactions'],
        accessibilityExpectations: ['WCAG 2.1 AA keyboard and landmark compliance'],
        sourceReferences: [
          {
            locator: `design:${targetDesignRevision.designArtifactId}@r${targetDesignRevision.revision}:manifest`,
            assetRelativePath: 'design-manifest.json',
            contentHash: targetDesignRevision.manifestDigest,
            evidenceKind: 'design-rules'
          }
        ],
        linkedRequirementRevisionIds: requirements.slice(0, 3).map((r) => r.id),
        applicableStoryKeys: [],
        objectiveVerificationCriteria: [
          'All primary surfaces satisfy pinned design system tokens and accessibility checks'
        ]
      });
    }

    // Cross-check Shared Solution Design divergences (including deferred-to-design-reconciliation-161),
    // Repository designEvidence contradictions, and Behavioral Spec knownInteractions
    if (latestSharedDesign) {
      for (const div of latestSharedDesign.uiDesignConstraints.divergences) {
        if (div.resolutionStatus === 'resolved-by-decision') {
          resolvedSharedDesignDivergenceKeys.push(div.divergenceKey);
          deviationsAndUnknowns.push({
            deviationKey: `ssd-${div.divergenceKey}`,
            category: 'deviation',
            description: div.summary,
            resolutionStatus: 'resolved-by-decision',
            ...(div.resolvedByRef ? { rationale: `Resolved via ${div.resolvedByRef}` } : {})
          });
        } else if (
          div.resolutionStatus === 'deferred-to-design-reconciliation-161' ||
          div.resolutionStatus === 'open'
        ) {
          const outcome = await ensureFinding({
            stableKey: `design-${candidate.id}-ssd-divergence-${div.divergenceKey}`,
            type: 'design-conflict',
            severity: div.materiality === 'material' ? 'blocker' : 'advisory',
            impact: `Shared solution design UI divergence '${div.divergenceKey}' (${div.category}): ${div.summary}`,
            missingEvidence: ['Resolve UI divergence via founder decision or design alignment'],
            createProposalQuestion: `Shared solution design flagged UI divergence '${div.divergenceKey}': ${div.summary}. Confirm resolution?`
          });
          if (!outcome.isStillOpen) {
            resolvedSharedDesignDivergenceKeys.push(div.divergenceKey);
            deviationsAndUnknowns.push({
              deviationKey: `ssd-${div.divergenceKey}`,
              category: 'deviation',
              description: div.summary,
              resolutionStatus: 'resolved-by-decision',
              rationale: `Resolved via finding '${outcome.findingId}'`
            });
          } else {
            deviationsAndUnknowns.push({
              deviationKey: `ssd-${div.divergenceKey}`,
              category: 'deviation',
              description: div.summary,
              resolutionStatus: 'unresolved'
            });
          }
        }
      }
    }

    if (repoSnapshot?.designEvidence) {
      const de = repoSnapshot.designEvidence;
      if (de.status === 'contradictory' || de.contradictions.length > 0) {
        const contradictions =
          de.contradictions.length > 0
            ? de.contradictions
            : ['Repository designEvidence status is contradictory'];
        for (let i = 0; i < contradictions.length; i++) {
          await ensureFinding({
            stableKey: `design-${candidate.id}-repo-contradiction-${i + 1}`,
            type: 'design-conflict',
            severity: 'blocker',
            impact: `Repository UI convention contradiction: ${contradictions[i]}`,
            missingEvidence: ['Reconcile design tokens/conventions with repository UI evidence'],
            createProposalQuestion: `Repository UI evidence contradicts design (${contradictions[i]}). Confirm which convention governs?`
          });
        }
      }
    }

    if (latestSpec && screensMetadata.length > 0) {
      const declaredScreenIds = new Set(screensMetadata.map((s) => s.screenId.toLowerCase()));
      for (const ui of latestSpec.uiContext.knownInteractions) {
        if (ui.screenId && !declaredScreenIds.has(ui.screenId.toLowerCase())) {
          await ensureFinding({
            stableKey: `design-${candidate.id}-spec-missing-screen-${ui.screenId}`,
            type: 'design-conflict',
            severity: 'blocker',
            impact: `Behavioral spec interaction references screen '${ui.screenId}' which is missing from the external design package`,
            missingEvidence: [`Include screen '${ui.screenId}' in design package or update scope`],
            createProposalQuestion: `Behavioral spec requires screen '${ui.screenId}' not found in the design package. Add screen or update behavioral spec?`,
            screenId: ui.screenId
          });
        }
      }
    }

    const rules: VisualIntentComponentTokenRule[] = [];
    if (productDesignSystemRev) {
      rules.push({
        ruleKey: `pds-${productDesignSystemRev.id}`,
        source: 'product-design-system',
        normative: true,
        rule: `Use normative Product Design System '${productDesignSystemRev.id}' tokens and components`,
        tokensOrComponents: productDesignSystemRev.assets.map((a) => a.relativePath)
      });
    }
    if (initiativeDesignPackageRev) {
      rules.push({
        ruleKey: `idp-${initiativeDesignPackageRev.id}`,
        source: 'initiative-design-package',
        normative: false,
        rule: `Reconcile initiative design package '${initiativeDesignPackageRev.id}' against product design system`,
        tokensOrComponents: initiativeDesignPackageRev.assets.map((a) => a.relativePath)
      });
    }
    if (repoSnapshot?.designEvidence && repoSnapshot.designEvidence.status !== 'missing') {
      const de = repoSnapshot.designEvidence;
      if (de.tokensAndThemes.length > 0) {
        rules.push({
          ruleKey: 'repo-tokens-and-themes',
          source: 'observed-repository-convention',
          normative: false,
          rule: 'Observed repository tokens and themes (non-normative repository convention)',
          tokensOrComponents: de.tokensAndThemes.map((t) => t.path)
        });
      }
      for (const lib of de.componentLibraries) {
        rules.push({
          ruleKey: `repo-comp-lib-${lib.name}`,
          source: 'observed-repository-convention',
          normative: false,
          rule: `Observed repository component library '${lib.name}'${lib.version ? ` (${lib.version})` : ''}`,
          tokensOrComponents: [
            lib.sourceCitation.path,
            ...lib.componentCitations.map((c) => c.path)
          ]
        });
      }
      if (de.uiRoutes.length > 0) {
        rules.push({
          ruleKey: 'repo-ui-routes',
          source: 'observed-repository-convention',
          normative: false,
          rule: 'Observed repository UI routes',
          tokensOrComponents: de.uiRoutes.map((r) => r.path)
        });
      }
    }

    const allOpenBlockingCount = [...existingFindingByStableKey.values()].filter(
      (f) => f.disposition === 'OPEN' && f.severity === 'blocker' && f.id.startsWith('find-design-')
    ).length;

    const status =
      allOpenBlockingCount > 0 ||
      unverifiedVisualClaims.length > 0 ||
      deviationsAndUnknowns.some((d) => d.resolutionStatus === 'unresolved')
        ? 'PENDING_DECISIONS'
        : 'READY_FOR_APPROVAL';

    const contractRevision = createEpicVisualIntentContractRevision({
      id: `evicrev-${randomUUID()}`,
      contractId,
      productId: candidate.productId,
      initiativeId: candidate.initiativeId,
      candidateId: candidate.id,
      scope,
      revisionNumber: nextRevisionNumber,
      ...(latestExisting ? { supersedesRevisionId: latestExisting.id } : {}),
      status,
      applicability: 'applicable',
      pinnedInputs: {
        approvedBaselineId: manifest.approvedBaselineId,
        approvedBaselineDigest: manifest.approvedBaselineDigest,
        ...(latestSpec
          ? {
              behavioralSpecRevisionId: latestSpec.id,
              behavioralSpecDigest: latestSpec.specContentDigest
            }
          : {}),
        ...(manifest.architecturePolicyRef
          ? { architecturePolicyRef: manifest.architecturePolicyRef }
          : {}),
        ...(latestFoundation ? { architectureFoundationRevisionId: latestFoundation.id } : {}),
        ...(latestSharedDesign ? { sharedSolutionDesignRevisionId: latestSharedDesign.id } : {}),
        ...(repoSnapshot
          ? {
              repositorySnapshot: {
                repositoryId: repoSnapshot.repositoryId,
                snapshotId: repoSnapshot.id,
                commitSha: repoSnapshot.commitSha
              }
            }
          : {}),
        ...(productDesignSystemRev
          ? {
              productDesignSystem: {
                artifactId: productDesignSystemRev.designArtifactId,
                revisionId: productDesignSystemRev.id,
                revisionNumber: productDesignSystemRev.revision,
                manifestDigest: productDesignSystemRev.manifestDigest
              }
            }
          : {}),
        ...(initiativeDesignPackageRev
          ? {
              initiativeDesignPackage: {
                artifactId: initiativeDesignPackageRev.designArtifactId,
                revisionId: initiativeDesignPackageRev.id,
                revisionNumber: initiativeDesignPackageRev.revision,
                manifestDigest: initiativeDesignPackageRev.manifestDigest
              }
            }
          : {}),
        ...(latestBrief
          ? {
              designBriefRevisionId: latestBrief.id,
              designBriefDigest: latestBrief.briefContentDigest
            }
          : {}),
        ...(manifest.contextManifestId ? { contextManifestId: manifest.contextManifestId } : {}),
        ...(manifest.contextManifestHash
          ? { contextManifestHash: manifest.contextManifestHash }
          : {}),
        confirmedDesignObservationsDigest: confirmedObservationsDigest,
        visualInspectionRecordIds: persistedInspectionRecord ? [persistedInspectionRecord.id] : []
      },
      visualAnalysisDisclosure,
      screens,
      componentAndTokenRules: {
        rules,
        referenceHtmlCssPolicy: 'reference-only-never-auto-implement'
      },
      referenceOnlyAssets,
      deviationsAndUnknowns,
      reconciliationSummary: {
        linkedFindingIds,
        linkedProposalIds,
        derivedCandidates,
        resolvedSharedDesignDivergenceKeys,
        unverifiedVisualClaims
      },
      createdAt: now,
      createdBy: input.actor.id
    });

    if (
      !input.forceReconcile &&
      latestExisting &&
      latestExisting.status !== 'STALE' &&
      latestExisting.status !== 'SUPERSEDED' &&
      latestExisting.inputDigest === contractRevision.inputDigest &&
      latestExisting.screensDigest === contractRevision.screensDigest &&
      (latestExisting.status === 'APPROVED' || latestExisting.status === contractRevision.status)
    ) {
      const liveState = await resolveVisualIntentContractLiveState({
        candidate,
        contract: latestExisting,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo
      });
      return {
        contractRevision: latestExisting,
        liveReport: {
          exists: true,
          isApproved: latestExisting.status === 'APPROVED',
          isStale: liveState.staleness.isStale,
          staleReasons: liveState.staleness.staleReasons,
          openFindingsCount: liveState.liveInputs.openBlockingFindingsCount,
          unverifiedVisualClaimsCount:
            latestExisting.reconciliationSummary.unverifiedVisualClaims.length,
          readinessBlockerMessages: liveState.readiness.blockerMessages
        },
        reusedExisting: true,
        newFindingsCount,
        newProposalsCount,
        ...(persistedInspectionRecord ? { visualInspectionRecord: persistedInspectionRecord } : {})
      };
    }

    const saved =
      await this.epicCompilationRepo.createVisualIntentContractRevision(contractRevision);
    const liveState = await resolveVisualIntentContractLiveState({
      candidate,
      contract: saved,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo
    });

    return {
      contractRevision: saved,
      liveReport: {
        exists: true,
        isApproved: saved.status === 'APPROVED',
        isStale: liveState.staleness.isStale,
        staleReasons: liveState.staleness.staleReasons,
        openFindingsCount: liveState.liveInputs.openBlockingFindingsCount,
        unverifiedVisualClaimsCount: saved.reconciliationSummary.unverifiedVisualClaims.length,
        readinessBlockerMessages: liveState.readiness.blockerMessages
      },
      reusedExisting: false,
      newFindingsCount,
      newProposalsCount,
      ...(persistedInspectionRecord ? { visualInspectionRecord: persistedInspectionRecord } : {})
    };
  }
}
