import {
  buildStableExportMarker,
  canonicalJsonStringify,
  computeConflictPreviewDigest,
  computeRenderedSdlcIssueDigest,
  createEpicCompilationCandidateId,
  createRequirementsBaselineId,
  createRequirementRevisionId,
  createPolicyConstraintRevisionId,
  evaluateExportStaleness,
  formatExternalDesignLocatorRef,
  renderSdlcGitHubIssue,
  SDLC_ISSUE_RENDERER_VERSION,
  sha256Hex,
  stripSdlcProvenanceComment,
  type AuthenticatedActor,
  type EpicStalenessEvaluationContext,
  type InitiativeScope,
  type ProductId,
  type RemoteIssueStalenessState,
  type SdlcArchitectureContextInput,
  type SdlcEmbeddedContractInput,
  type SdlcGitHubIssueContext,
  type SdlcVisualContextInput,
  type Story,
  type BacklogExportMapping,
  type RequirementRevision,
  type PolicyConstraintRevision,
  type AdvisorySemanticImpactResult
} from '@solutions-studio/domain';
import type { BaselineExportStalenessReportDto } from '@solutions-studio/contracts';
import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchitecturePolicyRepository.js';
import type { IAuthorizationPolicy } from '../ports/identity/IAuthorizationPolicy.js';
import type { IBacklogExportGateway } from '../ports/backlog/IBacklogExportGateway.js';
import type { GetAuthorityBundleUseCase } from './GetAuthorityBundleUseCase.js';
import type { BuildStoryDependencyGraphUseCase } from './BuildStoryDependencyGraphUseCase.js';
import type { ISemanticImpactAdvisor } from '../ports/backlog/ISemanticImpactAdvisor.js';
import { UnknownRequirementsBaselineError } from './ReconciliationErrors.js';
import { mapStoryRecordToDomainStory } from './storyMappers.js';
import {
  buildLiveCandidateDigestManifest,
  loadLiveEpicAcceptanceInputs
} from './epic-compilation/resolveAcceptanceContractLiveState.js';
import {
  computeStoryContentHash,
  matchesStoryContentHash
} from '../ports/backlog/computeStoryContentHash.js';
import { type ITelemetryRegistry, TelemetryProvider } from '../ports/observability/index.js';

export type StalenessGatewayResolver =
  IBacklogExportGateway | ((providerId: string) => IBacklogExportGateway);

export interface EvaluateExportStalenessInput {
  readonly baselineId: string;
  readonly provider?: string;
  readonly targetContainer?: string;
  readonly storyIds?: readonly string[];
  readonly actor?: AuthenticatedActor;
  readonly scope?: InitiativeScope;
  readonly candidateId?: string;
  readonly productId?: ProductId;
  readonly inspectRemote?: boolean;
  readonly trackingIssueNumber?: number;
}

export class EvaluateExportStalenessUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly getAuthorityBundleUseCase: GetAuthorityBundleUseCase,
    private readonly buildStoryDependencyGraphUseCase: BuildStoryDependencyGraphUseCase,
    private readonly authorizer?: IAuthorizationPolicy,
    private readonly semanticImpactAdvisor?: ISemanticImpactAdvisor,
    private readonly telemetryRegistry: ITelemetryRegistry = TelemetryProvider.default,
    private readonly epicCompilationRepo?: IEpicCompilationRepository,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
    private readonly gatewayResolver?: StalenessGatewayResolver
  ) {}

  private resolveGateway(providerId: string): IBacklogExportGateway | undefined {
    if (!this.gatewayResolver) return undefined;
    return typeof this.gatewayResolver === 'function'
      ? this.gatewayResolver(providerId)
      : this.gatewayResolver;
  }

  async execute(input: EvaluateExportStalenessInput): Promise<BaselineExportStalenessReportDto> {
    if (input.actor && this.authorizer) {
      this.authorizer.authorize(input.actor, 'backlog:export');
    }

    const baselineId = createRequirementsBaselineId(input.baselineId);

    return this.repository.withBaselineLock(
      baselineId,
      async () => {
        const baseline = await this.repository.getRequirementsBaseline(baselineId, input.scope);
        if (!baseline) {
          throw new UnknownRequirementsBaselineError(input.baselineId);
        }

        const authorityBundle = await this.getAuthorityBundleUseCase.execute({
          baselineId: input.baselineId,
          scope: input.scope
        });

        const engineeringDecisions = await this.repository.listEngineeringDecisions({
          baselineId,
          scope: input.scope
        });
        const engineeringDecisionIds = engineeringDecisions.map((d) => d.id);

        const activeRequirementMap = new Map<string, string>();
        for (const req of authorityBundle.requirements) {
          activeRequirementMap.set(req.requirementId, req.id);
        }

        const activePolicyConstraintMap = new Map<string, string>();
        for (const pol of authorityBundle.policyConstraints) {
          activePolicyConstraintMap.set(pol.policyConstraintId, pol.id);
        }

        const storyRecords = await this.repository.listStories(baselineId, input.scope);
        const allStories: Story[] = storyRecords.map(mapStoryRecordToDomainStory);

        const mappings = await this.repository.listBacklogExportMappings({
          provider: input.provider,
          externalContainer: input.targetContainer,
          scope: input.scope
        });

        const relevantMappings = mappings.filter((m) => {
          if (input.provider && m.provider !== input.provider) return false;
          if (input.targetContainer && m.externalContainer !== input.targetContainer) return false;
          return true;
        });

        const mappingByStoryId = new Map<string, BacklogExportMapping>();
        for (const m of relevantMappings) {
          mappingByStoryId.set(m.storyId, m);
        }

        // Optional epic compilation context for v4 rendered hash, policy/seed/design drift, and finalIntegrationStory
        let epicContext: EpicStalenessEvaluationContext | undefined;
        const expectedRenderedContentHashes = new Map<string, string>();
        if (input.candidateId && this.epicCompilationRepo) {
          const productId = input.productId ?? input.scope?.productId;
          if (productId) {
            const candidate = await this.epicCompilationRepo.getCandidate(
              createEpicCompilationCandidateId(input.candidateId),
              productId
            );
            if (candidate) {
              const [live, approvedExcerpts, externalLocators] = await Promise.all([
                loadLiveEpicAcceptanceInputs({
                  candidate,
                  requirementsRepo: this.repository,
                  epicCompilationRepo: this.epicCompilationRepo,
                  architecturePolicyRepo: this.architecturePolicyRepo
                }),
                this.epicCompilationRepo.listApprovedSourceDisclosureExcerpts(
                  candidate.id,
                  candidate.productId
                ),
                this.epicCompilationRepo.listExternalDesignAssetLocators(
                  candidate.id,
                  candidate.productId
                )
              ]);

              const target = candidate.inputManifest.target;
              let seedEvidenceId: string | undefined;
              let seedEvidenceDigest: string | undefined;
              if (
                target.mode === 'registered-execution' &&
                target.architectureOrigin === 'greenfield-seeded'
              ) {
                const latestSeed = await this.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
                  candidateId: candidate.id,
                  productId: candidate.productId,
                  repositoryId: target.repositoryId
                });
                seedEvidenceId = latestSeed?.id ?? target.verifiedSeedEvidenceRef?.seedEvidenceId;
                seedEvidenceDigest =
                  latestSeed?.seedEvidenceDigest ??
                  target.verifiedSeedEvidenceRef?.seedEvidenceDigest;
              }

              const finalStory = live.latestAcceptanceContract?.finalIntegrationStory;
              if (finalStory?.story && !allStories.some((s) => s.id === finalStory.story.id)) {
                allStories.push({
                  ...finalStory.story,
                  dependencies: [...finalStory.terminalPrerequisiteStoryIds]
                });
              }

              const targetContainer =
                input.targetContainer ??
                (target.mode === 'registered-execution'
                  ? target.repositorySlug
                  : target.prospectiveRepositorySlug);
              const targetCommitSha =
                target.mode === 'registered-execution' ? target.commitSha : undefined;

              const policy = live.architecturePolicy;
              const foundation = live.architectureFoundation;
              const architectureContext: SdlcArchitectureContextInput | undefined =
                policy || foundation
                  ? {
                      policyId: policy?.policyId,
                      policyRevisionId: policy?.id,
                      policyRevisionNumber: policy?.revisionNumber,
                      policyProfileKind: policy?.profileKind,
                      policyDigest: policy?.policyDigest,
                      effectivePolicyDigest: live.effectivePolicyDigest,
                      architectureFoundationRevisionId: foundation?.id,
                      architectureFoundationContentDigest: foundation?.foundationContentDigest,
                      modelingProfile: foundation?.modelingProfile,
                      dependencyDirectionSummary: policy?.specification.dependencyDirection.summary,
                      allowedDirections:
                        policy?.specification.dependencyDirection.allowedDirections,
                      forbiddenDirections:
                        policy?.specification.dependencyDirection.forbiddenDirections,
                      domainPuritySummary: policy?.specification.domainPurity.summary,
                      testObligationsSummary:
                        policy?.specification.testAndValidationObligations.summary,
                      boundaryVerificationRequired:
                        policy?.specification.testAndValidationObligations
                          .boundaryVerificationRequired,
                      requiredChecks:
                        policy?.specification.testAndValidationObligations.requiredChecks,
                      appliedExceptions: live.activePolicyExceptions.map((ex) => ({
                        exceptionId: ex.id,
                        exceptionDigest: ex.exceptionDigest,
                        status: ex.status,
                        ruleKeys: ex.overrides.map((o) => o.ruleKey),
                        rationale: ex.rationale,
                        expiresAt: ex.expiresAt
                      })),
                      relevantAdrs: foundation?.adrDrafts.map((adr) => ({
                        adrKey: adr.adrKey,
                        title: adr.title,
                        decision: adr.decision,
                        consequences: adr.consequences.join('; ')
                      })),
                      brownfieldPreservationRules:
                        foundation?.brownfieldDelta?.observedConventions.map(
                          (c) => `${c.conventionKey}: ${c.summary}`
                        )
                    }
                  : undefined;

              const sharedContracts: readonly SdlcEmbeddedContractInput[] = (
                live.sharedSolutionDesign?.integrationContracts ?? []
              ).map((ic) => ({
                contractKey: ic.contractKey,
                kind: ic.kind,
                normativeText: ic.contractSummary,
                versioningRule: ic.versioningAndCompatibilityRule
              }));

              const visualContext: SdlcVisualContextInput | undefined = live.visualIntentContract
                ? {
                    visualIntentContractRevisionId: live.visualIntentContract.id,
                    visualIntentContractDigest: live.visualIntentContract.contractContentDigest,
                    productDesignSystemRevisionId:
                      live.visualIntentContract.pinnedInputs.productDesignSystem?.revisionId,
                    productDesignSystemDigest: live.productDesignSystemDigest,
                    initiativeDesignPackageRevisionId:
                      live.visualIntentContract.pinnedInputs.initiativeDesignPackage?.revisionId,
                    initiativeDesignPackageDigest: live.initiativeDesignPackageDigest,
                    externalDesignVerifications: externalLocators.map((loc) => ({
                      locatorId: loc.id,
                      assetRelativePath: loc.assetRelativePath,
                      designArtifactId: loc.designArtifactId,
                      designRevisionId: loc.designRevisionId,
                      expectedContentHash: loc.expectedContentHash,
                      observedContentHash: loc.expectedContentHash,
                      target: loc.target,
                      status: 'verified' as const,
                      message: 'Pinned external design asset locator'
                    }))
                  }
                : undefined;

              const candidateDigestResult = live.latestAcceptanceContract
                ? buildLiveCandidateDigestManifest({
                    live,
                    acceptanceContract: live.latestAcceptanceContract
                  })
                : undefined;
              const candidateDigest =
                candidateDigestResult?.candidateDigest ?? candidate.candidateDigest ?? '';

              const storiesById = new Map(allStories.map((s) => [s.id, s]));
              for (const story of allStories) {
                const isFinal = finalStory?.story.id === story.id;
                const prereqIds = isFinal
                  ? finalStory.terminalPrerequisiteStoryIds
                  : (story.dependencies ?? []);
                const prerequisites = prereqIds.map((prereqId) => {
                  const mapped = mappingByStoryId.get(prereqId);
                  const prereqStory = storiesById.get(prereqId);
                  return {
                    storyId: prereqId,
                    externalWorkItemId: mapped?.externalWorkItemId,
                    externalContainer: mapped?.externalContainer,
                    title: prereqStory?.title
                  };
                });
                const storyContentHash =
                  story.normativeContentHash ?? sha256Hex(canonicalJsonStringify(story));
                const storyMapping = mappingByStoryId.get(story.id);
                const sdlcContext: SdlcGitHubIssueContext = {
                  targetMode: target.mode,
                  targetCommitSha,
                  seedEvidenceId,
                  seedEvidenceDigest,
                  exportMarker: buildStableExportMarker({
                    productId: candidate.productId,
                    initiativeId: candidate.initiativeId,
                    storyId: story.id
                  }),
                  ...(storyMapping?.exportVersion !== undefined
                    ? { exportVersion: storyMapping.exportVersion }
                    : {}),
                  productId: candidate.productId,
                  initiativeId: candidate.initiativeId,
                  candidateId: candidate.id,
                  candidateVersion: candidate.candidateVersion,
                  candidateDigest,
                  ...(candidate.inputManifest.approvedBaselineDigest !== undefined
                    ? { baselineDigest: candidate.inputManifest.approvedBaselineDigest }
                    : {}),
                  ...(storyMapping?.epicExportLineage?.handoffPackageDigest !== undefined
                    ? { handoffPackageDigest: storyMapping.epicExportLineage.handoffPackageDigest }
                    : {}),
                  trackingIssueNumber: input.trackingIssueNumber,
                  isFinalIntegrationStory: isFinal,
                  excludedOperatorSeedTaskIds: live.excludedOperatorSeedTaskIds,
                  architectureContext,
                  sharedContracts,
                  visualContext,
                  approvedSourceExcerpts: approvedExcerpts,
                  acceptanceContractOutcomes: live.latestAcceptanceContract?.measurableOutcomes.map(
                    (o) => ({
                      outcomeId: o.outcomeId,
                      title: o.title,
                      measurableTarget: o.measurableTarget,
                      verificationMethod: o.verificationMethod
                    })
                  ),
                  acceptanceContractJourneys: live.latestAcceptanceContract?.endToEndJourneys.map(
                    (j) => ({
                      journeyId: j.journeyId,
                      title: j.title,
                      expectedEndToEndOutcome: j.expectedEndToEndOutcome,
                      verificationMethod: j.verificationMethod
                    })
                  )
                };
                try {
                  const rendered = renderSdlcGitHubIssue(
                    {
                      targetContainer,
                      story,
                      baseline,
                      requirements: live.requirementRevisions,
                      policyConstraints: authorityBundle.policyConstraints,
                      engineeringDecisions,
                      prerequisites,
                      storyContentHash,
                      sdlcContext
                    },
                    { mode: 'preview', targetContainer }
                  );
                  expectedRenderedContentHashes.set(story.id, rendered.renderedContentHash);
                } catch {
                  // Preview mode should not throw; fallback if unexpected
                }
              }

              epicContext = {
                candidateId: candidate.id,
                candidateVersion: candidate.candidateVersion,
                candidateDigest,
                targetCommitSha,
                seedEvidenceId,
                seedEvidenceDigest,
                policyRevisionId: policy?.id,
                effectivePolicyDigest: live.effectivePolicyDigest,
                architectureFoundationRevisionId: foundation?.id,
                architectureFoundationContentDigest: foundation?.foundationContentDigest,
                visualIntentContractRevisionId: live.visualIntentContract?.id,
                visualIntentContractDigest: live.visualIntentContract?.contractContentDigest,
                designAssets: externalLocators.map((loc) => ({
                  designArtifactId: loc.designArtifactId,
                  designRevisionId: loc.designRevisionId,
                  assetRelativePath: loc.assetRelativePath,
                  contentHash: loc.expectedContentHash,
                  locatorRef: formatExternalDesignLocatorRef(loc.target)
                })),
                expectedRenderedContentHashes
              };
            }
          }
        }

        const reqRevisionCache = new Map<string, RequirementRevision>();
        for (const req of authorityBundle.requirements) {
          reqRevisionCache.set(req.id, req);
        }
        for (const m of relevantMappings) {
          for (const revId of m.requirementRevisionIds ?? []) {
            if (!reqRevisionCache.has(revId)) {
              const fetched = await this.repository.getRequirementRevision(
                createRequirementRevisionId(revId),
                input.scope
              );
              if (fetched) {
                reqRevisionCache.set(revId, fetched);
              }
            }
          }
        }

        const polRevisionCache = new Map<string, PolicyConstraintRevision>();
        for (const pol of authorityBundle.policyConstraints) {
          polRevisionCache.set(pol.id, pol);
        }
        for (const m of relevantMappings) {
          for (const revId of m.policyConstraintRevisionIds ?? []) {
            if (!polRevisionCache.has(revId)) {
              const fetched = await this.repository.getPolicyConstraintRevision(
                createPolicyConstraintRevisionId(revId),
                input.scope
              );
              if (fetched) {
                polRevisionCache.set(revId, fetched);
              }
            }
          }
        }

        const dependencyGraph = await this.buildStoryDependencyGraphUseCase.execute({
          baselineId: input.baselineId,
          stories: storyRecords,
          scope: input.scope
        });

        // Optional remote inspection (fail-closed on non-404 errors)
        const remoteIssueStates = new Map<string, RemoteIssueStalenessState>();
        if (input.inspectRemote) {
          const gateway = this.resolveGateway(input.provider ?? 'github-issues');
          if (gateway?.getWorkItem) {
            for (const m of relevantMappings) {
              const snapshot = await gateway.getWorkItem({
                targetContainer: m.externalContainer,
                externalWorkItemId: m.externalWorkItemId
              });
              if (!snapshot) {
                remoteIssueStates.set(m.storyId, {
                  exists: false,
                  state: 'missing'
                });
              } else {
                const parsedProv = snapshot.parsedProvenance;
                const parsedRenderedHash =
                  typeof parsedProv?.renderedContentHash === 'string'
                    ? parsedProv.renderedContentHash
                    : undefined;
                let observedRenderedHash: string | undefined;
                let provenanceValid = false;
                if (parsedProv && parsedRenderedHash) {
                  const bodyWithoutProv = stripSdlcProvenanceComment(snapshot.body);
                  observedRenderedHash = computeRenderedSdlcIssueDigest({
                    rendererVersion: SDLC_ISSUE_RENDERER_VERSION,
                    storyId: String(parsedProv.storyId ?? m.storyId),
                    targetContainer: String(parsedProv.targetContainer ?? m.externalContainer),
                    title: snapshot.title,
                    canonicalBodyWithoutHash: bodyWithoutProv
                  });
                  provenanceValid = observedRenderedHash === parsedRenderedHash;
                }
                remoteIssueStates.set(m.storyId, {
                  exists: true,
                  state: snapshot.state,
                  title: snapshot.title,
                  body: snapshot.body,
                  remoteContentSha256: snapshot.remoteContentSha256,
                  parsedRenderedContentHash: parsedRenderedHash,
                  observedRenderedContentHash: observedRenderedHash,
                  provenanceValid
                });
              }
            }
          }
        }

        const lookupRequirementRevision = (revId: string) => {
          const r = reqRevisionCache.get(revId);
          if (!r) return undefined;
          return {
            requirementId: r.requirementId,
            revision: r.revision,
            supersedes: r.supersedes
          };
        };

        const lookupPolicyConstraintRevision = (revId: string) => {
          const p = polRevisionCache.get(revId);
          if (!p) return undefined;
          return {
            policyConstraintId: p.policyConstraintId,
            revision: p.revision
          };
        };

        const computeStoryHash = (story: Story): string => {
          const prerequisites = (story.dependencies ?? []).map((depId) => {
            const depMapping = mappingByStoryId.get(depId);
            const depStory = allStories.find((s) => s.id === depId);
            return {
              storyId: depId,
              externalWorkItemId: depMapping?.externalWorkItemId,
              title: depStory?.title
            };
          });
          return computeStoryContentHash({
            story,
            prerequisites
          });
        };

        const matchesStoryHash = (mapping: BacklogExportMapping, story: Story): boolean => {
          const prerequisites = (story.dependencies ?? []).map((depId) => {
            const depMapping = mappingByStoryId.get(depId);
            const depStory = allStories.find((s) => s.id === depId);
            return {
              storyId: depId,
              externalWorkItemId: depMapping?.externalWorkItemId,
              title: depStory?.title
            };
          });
          return matchesStoryContentHash({
            mappingHash: mapping.exportContentHash,
            mappingHashVersion: mapping.exportContentHashVersion,
            currentStory: story,
            mappingBaselineId: mapping.baselineId,
            currentBaselineId: baseline.id,
            engineeringDecisionIds,
            prerequisites,
            expectedV4RenderedContentHash: expectedRenderedContentHashes.get(story.id),
            storyContentHash: mapping.epicExportLineage?.storyContentHash
          });
        };

        const advisorySemanticImpacts = new Map<string, AdvisorySemanticImpactResult>();
        if (this.semanticImpactAdvisor) {
          for (const story of allStories) {
            try {
              const impact = await this.semanticImpactAdvisor.analyzeImpact(story, baseline);
              advisorySemanticImpacts.set(story.id, impact);
            } catch {
              // Advisory impact analysis is non-blocking
            }
          }
        }

        const report = evaluateExportStaleness({
          baseline,
          stories: allStories,
          mappings: relevantMappings,
          dependencyGraph,
          activeRequirementMap,
          activePolicyConstraintMap,
          lookupRequirementRevision,
          lookupPolicyConstraintRevision,
          computeStoryHash,
          matchesStoryHash,
          advisorySemanticImpacts,
          targetStoryIds: input.storyIds,
          epicContext,
          remoteIssueStates: input.inspectRemote ? remoteIssueStates : undefined
        });

        const conflictPreviewDigest = computeConflictPreviewDigest(
          report.stories.map((s) => ({
            storyId: s.storyId,
            classification: s.classification,
            causes: s.causes,
            externalWorkItemId: s.exportedLineage?.externalWorkItemId
          }))
        );

        this.telemetryRegistry.setGauge(
          'solutions_studio_export_staleness_count',
          report.currentCount,
          { classification: 'CURRENT' }
        );
        this.telemetryRegistry.setGauge(
          'solutions_studio_export_staleness_count',
          report.staleCount,
          { classification: 'STALE' }
        );
        this.telemetryRegistry.setGauge(
          'solutions_studio_export_staleness_count',
          report.impactedCount,
          { classification: 'IMPACTED' }
        );
        this.telemetryRegistry.setGauge(
          'solutions_studio_export_staleness_count',
          report.unexportedCount,
          { classification: 'UNEXPORTED' }
        );

        return {
          baselineId: report.baselineId,
          totalStories: report.totalStories,
          currentCount: report.currentCount,
          staleCount: report.staleCount,
          impactedCount: report.impactedCount,
          unexportedCount: report.unexportedCount,
          conflictedCount: report.conflictedCount,
          conflictPreviewDigest,
          stories: report.stories.map((s) => ({
            storyId: s.storyId,
            classification: s.classification,
            causes: s.causes.map((c) => ({
              category: c.category,
              message: c.message,
              entityId: c.entityId,
              exportedRevision: c.exportedRevision,
              currentRevision: c.currentRevision
            })),
            exportedLineage: s.exportedLineage
              ? {
                  baselineId: s.exportedLineage.baselineId,
                  storyVersion: s.exportedLineage.storyVersion,
                  exportVersion: s.exportedLineage.exportVersion,
                  exportContentHash: s.exportedLineage.exportContentHash,
                  exportContentHashVersion: s.exportedLineage.exportContentHashVersion ?? 1,
                  prerequisiteExportVersions: s.exportedLineage.prerequisiteExportVersions
                    ? { ...s.exportedLineage.prerequisiteExportVersions }
                    : undefined,
                  exportedAt: s.exportedLineage.exportedAt,
                  externalWorkItemId: s.exportedLineage.externalWorkItemId,
                  externalUrl: s.exportedLineage.externalUrl,
                  ...(s.exportedLineage.epicExportLineage !== undefined
                    ? {
                        epicExportLineage: {
                          ...s.exportedLineage.epicExportLineage,
                          designAssetRefs: s.exportedLineage.epicExportLineage.designAssetRefs
                            ? [...s.exportedLineage.epicExportLineage.designAssetRefs]
                            : undefined
                        }
                      }
                    : {})
                }
              : undefined,
            impactedByPrerequisiteStoryIds: [...s.impactedByPrerequisiteStoryIds],
            currentContentHash: s.currentContentHash,
            history: s.history
              ? s.history.map((h) => ({
                  exportVersion: h.exportVersion,
                  baselineId: h.baselineId,
                  storyVersion: h.storyVersion,
                  requirementRevisionIds: [...h.requirementRevisionIds],
                  policyConstraintRevisionIds: h.policyConstraintRevisionIds
                    ? [...h.policyConstraintRevisionIds]
                    : undefined,
                  exportContentHash: h.exportContentHash,
                  exportContentHashVersion: h.exportContentHashVersion ?? 1,
                  prerequisiteExportVersions: h.prerequisiteExportVersions
                    ? { ...h.prerequisiteExportVersions }
                    : undefined,
                  exportedAt: h.exportedAt,
                  exportedBy: h.exportedBy,
                  externalWorkItemId: h.externalWorkItemId,
                  externalUrl: h.externalUrl,
                  updateRationale: h.updateRationale,
                  ...(h.epicExportLineage !== undefined
                    ? {
                        epicExportLineage: {
                          ...h.epicExportLineage,
                          designAssetRefs: h.epicExportLineage.designAssetRefs
                            ? [...h.epicExportLineage.designAssetRefs]
                            : undefined
                        }
                      }
                    : {})
                }))
              : [],
            advisorySemanticImpact: s.advisorySemanticImpact
              ? {
                  isAdvisoryOnly: s.advisorySemanticImpact.isAdvisoryOnly,
                  storyId: s.advisorySemanticImpact.storyId,
                  semanticRiskLevel: s.advisorySemanticImpact.semanticRiskLevel,
                  reasoning: s.advisorySemanticImpact.reasoning,
                  suggestedActions: [...s.advisorySemanticImpact.suggestedActions],
                  modelAssisted: s.advisorySemanticImpact.modelAssisted
                }
              : undefined
          }))
        };
      },
      input.scope
    );
  }
}
