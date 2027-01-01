import { randomUUID } from 'node:crypto';
import {
  buildStoryDependencyGraph,
  computeStoryNormativeHash,
  createEpicAcceptanceContractRevision,
  createEpicAcceptanceContractRevisionId,
  createEpicAcceptanceOutcomeId,
  createStory,
  deriveEpicAcceptanceContractId,
  deriveFinalIntegrationStoryId,
  EpicAcceptanceContractValidationError,
  EpicCompilationCandidateNotFoundError,
  evaluateDesignBranchPolicy,
  identifyTerminalStoryIds,
  now as nowInstant,
  type AuthenticatedActor,
  type CandidateDigestManifest,
  type EpicAcceptanceContractRevision,
  type EpicArchitectureVerificationContract,
  type EpicCompilationCandidate,
  type EpicCompilationCandidateId,
  type EpicCompilationReadinessReport,
  type EpicEndToEndJourneyCheck,
  type EpicFailureRegressionCheck,
  type EpicMeasurableOutcome,
  type EpicSharedContractCheck,
  type EpicVisualVerificationContract,
  type FinalIntegrationStorySpec,
  type InitiativeId,
  type Instant,
  type ProductId,
  type StoryPrerequisiteLink,
  type StoryRichSpecification
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { IGenerationGateway } from '../../ports/generation/IGenerationGateway.js';
import {
  buildLiveCandidateDigestManifest,
  loadLiveEpicAcceptanceInputs,
  resolveAcceptanceContractLiveState,
  type LiveEpicAcceptanceInputs
} from './resolveAcceptanceContractLiveState.js';
import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';

export interface CompileEpicAcceptanceContractInput {
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly forceRecompile?: boolean;
  readonly idempotencyKey?: string;
  readonly actor: AuthenticatedActor;
}

export interface CompileEpicAcceptanceContractOutput {
  readonly acceptanceContract: EpicAcceptanceContractRevision;
  readonly liveReport: {
    readonly exists: boolean;
    readonly isValid: boolean;
    readonly isStale: boolean;
    readonly staleReasons: readonly string[];
    readonly validationErrors: readonly string[];
    readonly missingTerminalDeps: boolean;
    readonly finalIntegrationStoryInvalid: boolean;
    readonly uncoveredVisualRequirementsCount: number;
  };
  readonly readiness: EpicCompilationReadinessReport;
  readonly candidateDigest: string;
  readonly digestManifest: CandidateDigestManifest;
  readonly reusedExisting: boolean;
  readonly candidate?: EpicCompilationCandidate;
}

export class CompileEpicAcceptanceContractUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
    private readonly _generationGateway?: IGenerationGateway
  ) {}

  async execute(
    input: CompileEpicAcceptanceContractInput
  ): Promise<CompileEpicAcceptanceContractOutput> {
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const now = nowInstant();

    if (input.idempotencyKey) {
      const existingByKey = await this.epicCompilationRepo.findAcceptanceContractByIdempotencyKey(
        candidate.id,
        candidate.productId,
        input.idempotencyKey
      );
      if (existingByKey) {
        const live = await loadLiveEpicAcceptanceInputs({
          candidate,
          requirementsRepo: this.requirementsRepo,
          epicCompilationRepo: this.epicCompilationRepo,
          architecturePolicyRepo: this.architecturePolicyRepo,
          now
        });
        const state = resolveAcceptanceContractLiveState({ contract: existingByKey, live });
        const digestResult = buildLiveCandidateDigestManifest({
          live,
          acceptanceContract: existingByKey
        });
        if (!digestResult) {
          throw new EpicAcceptanceContractValidationError(
            'Cannot compute candidate digest without approved story set and independent review'
          );
        }
        const readiness = await evaluateLiveCandidateReadiness({
          candidate,
          requirementsRepo: this.requirementsRepo,
          epicCompilationRepo: this.epicCompilationRepo,
          architecturePolicyRepo: this.architecturePolicyRepo,
          requireWholeEpicArtifacts: true,
          now
        });
        return {
          acceptanceContract: existingByKey,
          liveReport: {
            exists: true,
            isValid: state.validation.isValid,
            isStale: state.staleness.isStale,
            staleReasons: state.staleness.reasons,
            validationErrors: state.validation.issues.map((i) => i.message),
            missingTerminalDeps: state.validation.issues.some(
              (i) => i.code === 'FINAL_INTEGRATION_MISSING_TERMINAL_DEPENDENCY'
            ),
            finalIntegrationStoryInvalid: state.validation.issues.some(
              (i) =>
                i.code.startsWith('FINAL_STORY_') ||
                i.code.startsWith('FINAL_INTEGRATION_') ||
                i.code === 'COMBINED_STORY_GRAPH_INVALID'
            ),
            uncoveredVisualRequirementsCount:
              state.validation.uncoveredVisualScreens.length +
              state.validation.uncoveredVisualStates.length
          },
          readiness,
          candidateDigest: digestResult.candidateDigest,
          digestManifest: digestResult.manifest,
          reusedExisting: true,
          candidate
        };
      }
    }

    const live = await loadLiveEpicAcceptanceInputs({
      candidate,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      architecturePolicyRepo: this.architecturePolicyRepo,
      now
    });

    if (!live.storySet || !live.independentReview) {
      throw new EpicAcceptanceContractValidationError(
        'Cannot compile epic acceptance contract before epic story set and independent review exist'
      );
    }

    // Reuse existing fresh & valid contract if not forced
    if (!input.forceRecompile && live.latestAcceptanceContract) {
      const state = resolveAcceptanceContractLiveState({
        contract: live.latestAcceptanceContract,
        live
      });
      if (!state.staleness.isStale && state.validation.isValid) {
        const digestResult = buildLiveCandidateDigestManifest({
          live,
          acceptanceContract: live.latestAcceptanceContract
        });
        if (digestResult) {
          const readiness = await evaluateLiveCandidateReadiness({
            candidate,
            requirementsRepo: this.requirementsRepo,
            epicCompilationRepo: this.epicCompilationRepo,
            architecturePolicyRepo: this.architecturePolicyRepo,
            requireWholeEpicArtifacts: true,
            now
          });
          return {
            acceptanceContract: live.latestAcceptanceContract,
            liveReport: {
              exists: true,
              isValid: true,
              isStale: false,
              staleReasons: [],
              validationErrors: [],
              missingTerminalDeps: false,
              finalIntegrationStoryInvalid: false,
              uncoveredVisualRequirementsCount: 0
            },
            readiness,
            candidateDigest: digestResult.candidateDigest,
            digestManifest: digestResult.manifest,
            reusedExisting: true,
            candidate
          };
        }
      }
    }

    const synthesized = this.synthesizeContract({
      live,
      actorId: input.actor.id,
      idempotencyKey: input.idempotencyKey,
      now
    });

    const created = await this.epicCompilationRepo.createAcceptanceContractRevision(synthesized);
    const liveAfter: LiveEpicAcceptanceInputs = {
      ...live,
      latestAcceptanceContract: created
    };
    const stateAfter = resolveAcceptanceContractLiveState({
      contract: created,
      live: liveAfter
    });
    const digestResult = buildLiveCandidateDigestManifest({
      live: liveAfter,
      acceptanceContract: created
    });
    if (!digestResult) {
      throw new EpicAcceptanceContractValidationError(
        'Failed to compute candidate digest manifest'
      );
    }

    if (
      candidate.approvalStatus === 'approved' &&
      candidate.candidateDigest &&
      candidate.candidateDigest !== digestResult.candidateDigest
    ) {
      await this.epicCompilationRepo.invalidateCandidateApproval({
        candidateId: candidate.id,
        productId: candidate.productId,
        staleReason: `Acceptance contract revision ${created.revisionNumber} changed exact candidate digest`,
        now
      });
    }

    const readiness = await evaluateLiveCandidateReadiness({
      candidate,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      architecturePolicyRepo: this.architecturePolicyRepo,
      requireWholeEpicArtifacts: true,
      now
    });

    const refreshedCandidate =
      (await this.epicCompilationRepo.getCandidate(candidate.id, candidate.productId)) ?? candidate;

    return {
      acceptanceContract: created,
      liveReport: {
        exists: true,
        isValid: stateAfter.validation.isValid,
        isStale: stateAfter.staleness.isStale,
        staleReasons: stateAfter.staleness.reasons,
        validationErrors: stateAfter.validation.issues.map((i) => i.message),
        missingTerminalDeps: stateAfter.validation.issues.some(
          (i) => i.code === 'FINAL_INTEGRATION_MISSING_TERMINAL_DEPENDENCY'
        ),
        finalIntegrationStoryInvalid: stateAfter.validation.issues.some(
          (i) =>
            i.code.startsWith('FINAL_STORY_') ||
            i.code.startsWith('FINAL_INTEGRATION_') ||
            i.code === 'COMBINED_STORY_GRAPH_INVALID'
        ),
        uncoveredVisualRequirementsCount:
          stateAfter.validation.uncoveredVisualScreens.length +
          stateAfter.validation.uncoveredVisualStates.length
      },
      readiness,
      candidateDigest: digestResult.candidateDigest,
      digestManifest: digestResult.manifest,
      reusedExisting: false,
      candidate: refreshedCandidate
    };
  }

  private synthesizeContract(input: {
    readonly live: LiveEpicAcceptanceInputs;
    readonly actorId: string;
    readonly idempotencyKey?: string;
    readonly now: Instant;
  }): EpicAcceptanceContractRevision {
    const { live, actorId, idempotencyKey, now } = input;
    const { candidate } = live;
    const manifest = candidate.inputManifest;
    const baselineId = live.baseline?.id ?? manifest.approvedBaselineId!;
    const storySet = live.storySet!;
    const independentReview = live.independentReview!;

    const implGraph = buildStoryDependencyGraph({
      baselineId,
      stories: live.implementationStories,
      strict: false,
      requireRationale: true,
      excludedOperatorSeedTaskIds: live.excludedOperatorSeedTaskIds,
      createdAt: now
    });
    const terminalStoryIds = identifyTerminalStoryIds(implGraph, live.excludedOperatorSeedTaskIds);

    const allReqIds = live.inScopeRequirementRevisionIds;
    const allStoryIds = live.implementationStories.map((s) => s.id);
    const finalStoryId = deriveFinalIntegrationStoryId(candidate.id);

    const prerequisiteLinks: StoryPrerequisiteLink[] = terminalStoryIds.map((termId) => ({
      storyId: termId,
      dependencyKind: 'integration-prerequisite',
      rationale: `Final epic integration verification depends on terminal implementation story '${termId}' completing its deliverable contracts and behavioral scope.`,
      producedArtifactOrContract: 'completed-epic-slice-deliverable'
    }));

    const measurableOutcomes: EpicMeasurableOutcome[] = [
      {
        outcomeId: createEpicAcceptanceOutcomeId('OUTCOME-E2E-JOURNEYS'),
        category: 'business-journey',
        title: 'Complete Epic End-to-End Behavioral Journeys',
        statement: `All ${allReqIds.length} in-scope requirements execute together end-to-end across ${allStoryIds.length} implementation stories without regression against the approved behavioral specification.`,
        measurableTarget: '100% of end-to-end journey integration tests pass deterministically',
        verificationMethod: 'Automated end-to-end integration test suite',
        requirementRevisionIds: allReqIds,
        coveringStoryIds: allStoryIds
      },
      {
        outcomeId: createEpicAcceptanceOutcomeId('OUTCOME-FAILURE-RESILIENCE'),
        category: 'failure-resilience',
        title: 'Failure, Authorization & Regression Resilience',
        statement:
          'All authorization boundaries, validation errors, concurrency conflicts, and regression invariants hold across integrated story boundaries.',
        measurableTarget: 'Zero unhandled failures or contract regressions in negative test suite',
        verificationMethod: 'Automated negative and regression integration test suite',
        requirementRevisionIds: allReqIds,
        coveringStoryIds: allStoryIds
      }
    ];

    const sharedContracts = live.sharedSolutionDesign?.integrationContracts ?? [];
    if (sharedContracts.length > 0) {
      measurableOutcomes.push({
        outcomeId: createEpicAcceptanceOutcomeId('OUTCOME-SHARED-CONTRACTS'),
        category: 'shared-contract',
        title: 'Cross-Story Shared Contract Compatibility',
        statement: `All ${sharedContracts.length} shared integration contract(s) align between producer and consumer stories.`,
        measurableTarget: '100% of producer/consumer contract tests pass',
        verificationMethod: 'Automated contract verification test suite',
        requirementRevisionIds: allReqIds,
        coveringStoryIds: allStoryIds
      });
    }

    if (live.architecturePolicy) {
      measurableOutcomes.push({
        outcomeId: createEpicAcceptanceOutcomeId('OUTCOME-ARCH-BOUNDARIES'),
        category: 'architecture-boundary',
        title: 'Architecture Policy & Domain Invariant Compliance',
        statement:
          'All bounded-context boundaries, dependency rules, and domain invariants specified by the active architecture policy hold across the integrated epic.',
        measurableTarget: 'Zero boundary violations or invariant test failures',
        verificationMethod: 'Automated architecture boundary checks and domain invariant tests',
        requirementRevisionIds: allReqIds,
        coveringStoryIds: allStoryIds
      });
    }

    const designPolicy = evaluateDesignBranchPolicy(manifest.designBranch);
    const isUiEpic =
      designPolicy.isDesignActive &&
      Boolean(
        live.visualIntentContract && live.visualIntentContract.applicability === 'applicable'
      );

    if (isUiEpic) {
      measurableOutcomes.push({
        outcomeId: createEpicAcceptanceOutcomeId('OUTCOME-VISUAL-FIDELITY'),
        category: 'visual-fidelity',
        title: 'UI Behavioral & Visual Fidelity Verification',
        statement:
          'Implemented UI flows and approved screen states/viewports match the approved visual intent contract via Playwright screenshot inspection and documented comparison.',
        measurableTarget:
          'All approved screens and states render without layout, responsive, or accessibility regressions',
        verificationMethod: 'Automated Playwright visual inspection and accessibility assertions',
        requirementRevisionIds: allReqIds,
        coveringStoryIds: allStoryIds
      });
    }

    const endToEndJourneys: EpicEndToEndJourneyCheck[] = [
      {
        journeyId: 'E2E-JOURNEY-01',
        title: 'Primary Integrated Epic Journey',
        description: `Exercises the complete integrated workflow from initial capability entry through terminal stories (${terminalStoryIds.join(', ')}) against baseline '${baselineId}'.`,
        participatingStoryIds: allStoryIds,
        terminalStoryIds,
        requirementRevisionIds: allReqIds,
        expectedEndToEndOutcome:
          'All participating stories interoperate cleanly and satisfy the approved epic behavioral specification.',
        verificationMethod: 'Automated end-to-end integration test suite'
      }
    ];

    const sharedContractVerifications: EpicSharedContractCheck[] = sharedContracts.map((c) => ({
      contractKey: c.contractKey,
      producerStoryIds: allStoryIds.slice(0, 1),
      consumerStoryIds: allStoryIds.slice(-1),
      verificationStatement: `Verify producer/consumer schema and error semantics for shared contract '${c.contractKey}'.`,
      ...(live.sharedSolutionDesign
        ? {
            sharedSolutionDesignRevisionId: live.sharedSolutionDesign.id,
            sharedSolutionDesignDigest: live.sharedSolutionDesign.contentDigest
          }
        : {})
    }));

    const failureAndRegressionChecks: EpicFailureRegressionCheck[] = [
      {
        checkId: 'FAIL-REG-01',
        category: 'authorization',
        trigger: 'Unauthorized or cross-scope actor attempts epic workflow mutation',
        expectedBehavior:
          'Request fails closed with explicit authorization/scope error without mutating state',
        requirementRevisionIds: allReqIds,
        verificationMethod: 'Automated negative authorization integration test'
      },
      {
        checkId: 'FAIL-REG-02',
        category: 'regression',
        trigger: 'Replay of previously verified baseline scenarios after all story integrations',
        expectedBehavior:
          'All original behavioral specification invariants remain intact with zero regression',
        requirementRevisionIds: allReqIds,
        verificationMethod: 'Automated regression test suite'
      }
    ];

    const isGreenfieldSeeded =
      manifest.target.mode === 'registered-execution' &&
      manifest.target.architectureOrigin === 'greenfield-seeded' &&
      Boolean(manifest.target.verifiedSeedEvidenceRef);

    const seedRef =
      manifest.target.mode === 'registered-execution'
        ? manifest.target.verifiedSeedEvidenceRef
        : undefined;

    const domainInvariants = live.architectureFoundation
      ? live.architectureFoundation.domainModel.invariants.map(
          (i) => `${i.invariantId}: ${i.statement}`
        )
      : ['Enforce product/initiative scope isolation and deterministic state transitions'];

    const boundaryChecks = live.architectureFoundation
      ? live.architectureFoundation.boundedContexts.map(
          (bc) => `Verify boundary isolation for context '${bc.contextKey}'`
        )
      : ['Verify Clean Architecture layer dependency direction'];

    const architectureVerification: EpicArchitectureVerificationContract = {
      applicable: Boolean(live.architecturePolicy || live.architectureFoundation),
      ...(live.architecturePolicy
        ? {
            policyRevisionId: live.architecturePolicy.id,
            policyDigest: live.architecturePolicy.policyDigest
          }
        : {}),
      ...(live.effectivePolicyDigest ? { effectivePolicyDigest: live.effectivePolicyDigest } : {}),
      ...(live.architectureFoundation
        ? {
            architectureFoundationRevisionId: live.architectureFoundation.id,
            architectureFoundationDigest: live.architectureFoundation.foundationContentDigest
          }
        : {}),
      adrKeys: live.architectureFoundation
        ? live.architectureFoundation.adrDrafts.map((a) => a.adrKey)
        : [],
      approvedExceptionRefs: live.approvedExceptionRefs,
      domainInvariants,
      boundaryChecks,
      ...(isGreenfieldSeeded && seedRef
        ? {
            seedEvidenceBinding: {
              seedEvidenceId: seedRef.seedEvidenceId,
              commitSha: seedRef.commitSha,
              repositorySnapshotId: seedRef.repositorySnapshotId,
              observedRepositoryFacts: [
                `Pinned repository snapshot '${seedRef.repositorySnapshotId}' at commit '${seedRef.commitSha}'`,
                `Snapshot manifest digest '${seedRef.manifestDigest}'`
              ],
              operatorAttestations: [seedRef.verificationSummary],
              claimsActualGateExecution: false as const
            }
          }
        : {}),
      verificationProtocol:
        'Verify applicable domain invariants, bounded-context boundaries, and architecture constraints through automated code and test suites.'
    };

    const storyScreenMappings = storySet.decompositionPlan.slices
      .filter((slice) => slice.uiDesignRefs && slice.uiDesignRefs.screenRefs.length > 0)
      .map((slice) => ({
        storyId: slice.storyId,
        screenIds: slice.uiDesignRefs!.screenRefs.map((r) => r.screenId),
        coveredStates: Array.from(
          new Set(slice.uiDesignRefs!.screenRefs.flatMap((r) => r.coveredStates))
        ).sort()
      }));

    const visualVerification: EpicVisualVerificationContract = isUiEpic
      ? {
          applicable: true,
          visualIntentContractRevisionId: live.visualIntentContract!.id,
          visualIntentContractDigest: live.visualIntentContract!.contractContentDigest,
          ...(manifest.designBranch.productDesignSystemRevisionId
            ? {
                productDesignSystemRevisionId: manifest.designBranch.productDesignSystemRevisionId
              }
            : {}),
          ...(live.productDesignSystemDigest
            ? { productDesignSystemDigest: live.productDesignSystemDigest }
            : {}),
          ...(manifest.designBranch.initiativeDesignPackageRevisionId
            ? {
                initiativeDesignPackageRevisionId:
                  manifest.designBranch.initiativeDesignPackageRevisionId
              }
            : {}),
          ...(live.initiativeDesignPackageDigest
            ? { initiativeDesignPackageDigest: live.initiativeDesignPackageDigest }
            : {}),
          approvedAssetHashes: live.approvedVisualAssetHashes,
          screenViewportStateTargets: live.visualIntentContract!.screens.map((s) => ({
            screenId: s.screenId,
            route: s.route,
            viewport: s.viewports[0] ?? '1280x800',
            states: s.states.map((st) => st.stateLabel),
            assetHashes: s.sourceReferences.map((r) => r.contentHash)
          })),
          storyScreenMappings,
          screenshotComparisonProtocol:
            'Capture Playwright screenshots at approved viewports and states, compare against approved visual references, and document any layout or accessibility findings.',
          claimsHumanVisualSignOff: false
        }
      : {
          applicable: false,
          rationale: !designPolicy.isDesignActive
            ? 'Non-UI epic (designBranch.mode = no-design) does not require visual verification'
            : 'No approved visual intent contract applies to this epic'
        };

    const richSpec: StoryRichSpecification = {
      objective: `Execute whole-epic integration verification across all terminal stories (${terminalStoryIds.join(', ')}) to validate end-to-end journeys, shared contracts, failure/regression behavior, and architectural invariants.`,
      inScope: [
        'Automated end-to-end journey verification across integrated epic stories',
        'Shared contract compatibility and failure/regression test verification',
        ...(isUiEpic
          ? [
              'Playwright visual fidelity and accessibility verification against approved references'
            ]
          : [])
      ],
      outOfScope: [
        'Human sign-off or manual QA approval as a substitute for automated tests',
        'Mutating external production systems or inventing unverified compliance claims'
      ],
      businessRules: [
        {
          ruleId: 'BR-INT-01',
          normativeText:
            'All integrated user journeys must satisfy the approved baseline behavioral specification end-to-end.',
          sourceRefIds: allReqIds,
          authorityKind: 'requirement-revision'
        }
      ],
      nfrs: [
        {
          nfrId: 'NFR-INT-01',
          category: 'integration-reliability',
          normativeText:
            'End-to-end integration tests must execute deterministically without flaky external dependencies.',
          measurableTarget: '100% deterministic pass rate across integration suite',
          sourceRefIds: allReqIds
        }
      ],
      sharedContractInputsOutputs: sharedContracts.map((c) => ({
        contractKey: c.contractKey,
        direction: 'both' as const,
        normativeSummary: `Verify integrated contract '${c.contractKey}' end-to-end.`,
        ...(live.sharedSolutionDesign
          ? {
              sharedSolutionDesignRevisionId: live.sharedSolutionDesign.id,
              sharedSolutionDesignDigest: live.sharedSolutionDesign.contentDigest
            }
          : {})
      })),
      behavioralAc: [
        {
          acId: 'AC-INT-01',
          statement: `Integrated epic workflow executes end-to-end across terminal stories (${terminalStoryIds.join(', ')}) and satisfies all ${allReqIds.length} in-scope requirements.`,
          verificationMethod: 'Automated end-to-end integration test suite',
          requirementRevisionIds: allReqIds
        }
      ],
      negativeCases: [
        {
          caseId: 'NEG-INT-01',
          category: 'authorization',
          trigger: 'Unauthorized or cross-scope request submitted to integrated epic flow',
          expectedOutcome:
            'System fails closed with explicit authorization error and preserves data integrity.',
          requirementRevisionIds: allReqIds
        }
      ],
      prerequisiteLinks,
      ...(live.architecturePolicy
        ? (() => {
            const configuredBoundary =
              live.architectureFoundation?.bootstrapSpecification.recommendedTooling
                ?.recommendedCommands.boundaryCheck;
            const boundaryCommand =
              configuredBoundary &&
              configuredBoundary.trim() &&
              !configuredBoundary.includes('<boundary-check-command>')
                ? configuredBoundary.trim()
                : 'pnpm boundaries';
            return {
              architectureAc: {
                policyRevisionId: live.architecturePolicy.id,
                policyDigest: live.architecturePolicy.policyDigest,
                ...(live.architectureFoundation
                  ? {
                      architectureFoundationRevisionId: live.architectureFoundation.id,
                      architectureFoundationContentDigest:
                        live.architectureFoundation.foundationContentDigest
                    }
                  : {}),
                layerScope: ['domain', 'application', 'infrastructure'],
                requiredInvariantIds: live.architectureFoundation
                  ? live.architectureFoundation.domainModel.invariants.map((i) => i.invariantId)
                  : ['INV-SCOPE-ISOLATION'],
                allowedInteractionContractKeys: sharedContracts.map((c) => c.contractKey),
                adrKeys: live.architectureFoundation
                  ? live.architectureFoundation.adrDrafts.map((a) => a.adrKey)
                  : [],
                appliedExceptionRefs: live.approvedExceptionRefs.map((e) => ({
                  exceptionId: e.exceptionId,
                  exceptionDigest: e.exceptionDigest
                })),
                normativeRules: [
                  {
                    ruleKey: 'ARCH-INT-01',
                    normativeText: `Verify architecture policy '${live.architecturePolicy.id}' boundaries and domain invariants in automated integration tests.`,
                    verificationMechanism: `Automated boundary (${boundaryCommand}) and invariant test suite`
                  }
                ],
                verificationCommandsOrTests: [
                  {
                    kind: 'boundary-check' as const,
                    target: boundaryCommand,
                    description:
                      'Run automated dependency boundary and invariant verification tests'
                  }
                ],
                ...(isGreenfieldSeeded && seedRef
                  ? {
                      seededGateEvidenceNote: `Seed evidence '${seedRef.seedEvidenceId}' at commit '${seedRef.commitSha}' is bound as operator-attested context; Studio does not claim actual gate execution.`
                    }
                  : {}),
                storyAdditionalWork: [
                  'Implement automated integration tests verifying domain invariants and layer boundaries'
                ]
              }
            };
          })()
        : {}),
      ...(isUiEpic && live.visualIntentContract
        ? {
            visualAc: {
              visualIntentContractRevisionId: live.visualIntentContract.id,
              visualIntentContractDigest: live.visualIntentContract.contractContentDigest,
              ...(manifest.designBranch.productDesignSystemRevisionId
                ? {
                    productDesignSystemRevisionId:
                      manifest.designBranch.productDesignSystemRevisionId
                  }
                : {}),
              ...(live.productDesignSystemDigest
                ? { productDesignSystemDigest: live.productDesignSystemDigest }
                : {}),
              ...(manifest.designBranch.initiativeDesignPackageRevisionId
                ? {
                    initiativeDesignPackageRevisionId:
                      manifest.designBranch.initiativeDesignPackageRevisionId
                  }
                : {}),
              ...(live.initiativeDesignPackageDigest
                ? { initiativeDesignPackageDigest: live.initiativeDesignPackageDigest }
                : {}),
              designAuthorityDisclaimer: 'visual-intent-only-not-business-authority' as const,
              screenTargets: live.visualIntentContract.screens.map((s) => {
                const screenRevisionRef =
                  s.sourceReferences[0]?.locator ??
                  manifest.designBranch.initiativeDesignPackageRevisionId ??
                  manifest.designBranch.productDesignSystemRevisionId;
                return {
                  screenId: s.screenId,
                  ...(screenRevisionRef ? { screenRevisionRef } : {}),
                  route: s.route,
                  viewports: s.viewports.length > 0 ? s.viewports : ['1280x800'],
                  states: s.states.map((st) => st.stateLabel),
                  assetRefs: s.sourceReferences.map((r) => ({
                    locator: r.locator,
                    assetRelativePath: r.assetRelativePath,
                    contentHash: r.contentHash
                  }))
                };
              }),
              componentAndTokenReuse: ['Verify shared design system tokens and components'],
              responsiveExpectations: ['Verify responsive layout across approved viewports'],
              interactionExpectations: ['Verify interactive state transitions end-to-end'],
              accessibilityExpectations: ['Verify keyboard navigation and ARIA roles'],
              visualVerificationChecks: [
                {
                  checkId: 'VIS-INT-01',
                  kind: 'playwright-screenshot-inspection' as const,
                  target: 'approved-epic-screens',
                  expectation:
                    'Capture screenshots at approved viewports and states and document visual comparison against approved references',
                  meaningfulRationale:
                    'Confirms integrated UI flows match approved visual intent without layout or state regressions'
                }
              ]
            }
          }
        : {})
    };

    const story = createStory({
      id: finalStoryId,
      baselineId,
      title: `Epic Final Integration Verification (${candidate.initiativeId})`,
      narrative: {
        role: 'Engineering Team',
        feature: 'to verify complete integrated epic behavior, contracts, and invariants',
        benefit: 'the entire epic operates cohesively without regressions'
      },
      requirementRevisionIds: allReqIds,
      scenarios: [
        {
          id: 'SC-INT-01',
          title: 'End-to-end integrated epic verification',
          requirementRevisionIds: allReqIds,
          steps: [
            {
              keyword: 'Given',
              text: `all terminal implementation stories (${terminalStoryIds.join(', ')}) are integrated`
            },
            {
              keyword: 'When',
              text: 'the end-to-end integration and regression test suite executes'
            },
            {
              keyword: 'Then',
              text: 'all measurable epic outcomes, shared contracts, and architectural invariants pass'
            }
          ]
        }
      ],
      acceptanceCriteria: [
        `End-to-end integration test suite verifies all ${allReqIds.length} in-scope requirements across terminal stories (${terminalStoryIds.join(', ')}).`,
        'Negative authorization, validation, and regression tests pass deterministically.'
      ],
      gherkinText: `Scenario: End-to-end integrated epic verification\n  Given all terminal implementation stories (${terminalStoryIds.join(', ')}) are integrated\n  When the end-to-end integration and regression test suite executes\n  Then all measurable epic outcomes, shared contracts, and architectural invariants pass`,
      dependencies: terminalStoryIds,
      scope: {
        kind: 'initiative',
        productId: candidate.productId,
        initiativeId: candidate.initiativeId
      },
      richSpecification: richSpec,
      createdAt: now
    });

    const normativeContentHash = computeStoryNormativeHash(story);
    const storyWithHash = { ...story, normativeContentHash };
    const combinedExecutionOrder = [...allStoryIds, finalStoryId];

    const finalIntegrationStory: FinalIntegrationStorySpec = {
      story: storyWithHash,
      terminalPrerequisiteStoryIds: terminalStoryIds,
      prerequisiteLinks,
      combinedExecutionOrder,
      normativeContentHash,
      generationMode: 'deterministic-compiled'
    };

    const revisionNumber = (live.latestAcceptanceContract?.revisionNumber ?? 0) + 1;
    const contractId = deriveEpicAcceptanceContractId(candidate.id);
    const revisionId = createEpicAcceptanceContractRevisionId(`eacr-${randomUUID()}`);

    return createEpicAcceptanceContractRevision({
      id: revisionId,
      contractId,
      productId: candidate.productId,
      initiativeId: candidate.initiativeId,
      candidateId: candidate.id,
      scope: {
        kind: 'initiative',
        productId: candidate.productId,
        initiativeId: candidate.initiativeId
      },
      revisionNumber,
      ...(live.latestAcceptanceContract
        ? { supersedesRevisionId: live.latestAcceptanceContract.id }
        : {}),
      ...(idempotencyKey ? { idempotencyKey } : {}),
      status: 'READY',
      pinnedInputs: {
        approvedBaselineId: baselineId,
        approvedBaselineDigest: manifest.approvedBaselineDigest!,
        inScopeRequirementRevisionIds: allReqIds,
        pinnedSourceRevisionIds: manifest.pinnedSourceRevisions.map((s) => s.revisionId),
        pinnedDecisionRefs: manifest.pinnedDecisionRevisions,
        ...(manifest.contextManifestId ? { contextManifestId: manifest.contextManifestId } : {}),
        ...(manifest.contextManifestHash
          ? { contextManifestHash: manifest.contextManifestHash }
          : {}),
        compilationTarget: manifest.target,
        ...(live.behavioralSpec
          ? {
              behavioralSpecRevisionId: live.behavioralSpec.id,
              behavioralSpecDigest: live.behavioralSpec.specContentDigest
            }
          : {}),
        ...(live.architecturePolicy
          ? {
              architecturePolicyRevisionId: live.architecturePolicy.id,
              architecturePolicyDigest: live.architecturePolicy.policyDigest
            }
          : {}),
        ...(live.effectivePolicyDigest
          ? { effectivePolicyDigest: live.effectivePolicyDigest }
          : {}),
        approvedExceptionRefs: live.approvedExceptionRefs,
        ...(live.architectureFoundation
          ? {
              architectureFoundationRevisionId: live.architectureFoundation.id,
              architectureFoundationDigest: live.architectureFoundation.foundationContentDigest
            }
          : {}),
        ...(live.sharedSolutionDesign
          ? {
              sharedSolutionDesignRevisionId: live.sharedSolutionDesign.id,
              sharedSolutionDesignDigest: live.sharedSolutionDesign.contentDigest
            }
          : {}),
        designBranchMode: manifest.designBranch.mode,
        designRequired: manifest.designBranch.required,
        ...(live.visualIntentContract
          ? {
              visualIntentContractRevisionId: live.visualIntentContract.id,
              visualIntentContractDigest: live.visualIntentContract.contractContentDigest
            }
          : {}),
        ...(manifest.designBranch.productDesignSystemRevisionId
          ? { productDesignSystemRevisionId: manifest.designBranch.productDesignSystemRevisionId }
          : {}),
        ...(live.productDesignSystemDigest
          ? { productDesignSystemDigest: live.productDesignSystemDigest }
          : {}),
        ...(manifest.designBranch.initiativeDesignPackageRevisionId
          ? {
              initiativeDesignPackageRevisionId:
                manifest.designBranch.initiativeDesignPackageRevisionId
            }
          : {}),
        ...(live.initiativeDesignPackageDigest
          ? { initiativeDesignPackageDigest: live.initiativeDesignPackageDigest }
          : {}),
        approvedVisualAssetHashes: live.approvedVisualAssetHashes,
        ...(live.conditionalArtifactPlan
          ? {
              conditionalArtifactPlanRevisionId: live.conditionalArtifactPlan.id,
              conditionalArtifactPlanDigest: live.conditionalArtifactPlan.planContentDigest
            }
          : {}),
        validatedArtifactHashes: live.validatedArtifactHashes,
        storySetId: storySet.storySetId,
        storySetRevisionId: storySet.id,
        storySetContentDigest: storySet.storySetContentDigest,
        orderedImplementationStoryIds: allStoryIds,
        orderedImplementationStoryHashes: live.implementationStories.map((s) => ({
          storyId: s.id,
          normativeContentHash:
            s.normativeContentHash ??
            storySet.stagedStories.find((st) => st.storyId === s.id)?.normativeContentHash ??
            ''
        })),
        independentReviewId: independentReview.id,
        independentReviewDigest: independentReview.reviewContentDigest
      },
      measurableOutcomes,
      endToEndJourneys,
      sharedContractVerifications,
      failureAndRegressionChecks,
      architectureVerification,
      visualVerification,
      finalIntegrationStory,
      createdAt: now,
      createdBy: actorId
    });
  }
}
