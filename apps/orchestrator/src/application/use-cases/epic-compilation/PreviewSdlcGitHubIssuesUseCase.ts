import {
  canonicalJsonStringify,
  EpicCompilationCandidateNotFoundError,
  renderSdlcGitHubIssueSet,
  SdlcIssueRenderBlockedError,
  sha256Hex,
  type AuthenticatedActor,
  type EpicCompilationCandidateId,
  type InitiativeId,
  type ProductId,
  type SdlcArchitectureContextInput,
  type SdlcEmbeddedContractInput,
  type SdlcGitHubIssueRenderInput,
  type SdlcGitHubIssueRenderMode,
  type SdlcGitHubIssueSetRenderResult,
  type SdlcPrerequisiteInput,
  type SdlcVisualContextInput,
  type Story
} from '@solutions-studio/domain';
import type { IExternalArtifactVerifierPort } from '../../ports/epic-compilation/IExternalArtifactVerifierPort.js';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IObjectStore } from '../../ports/persistence/IObjectStore.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { GetEngineeringHandoffBundleUseCase } from '../GetEngineeringHandoffBundleUseCase.js';
import { assembleEpicHandoffPackage } from './assembleEpicHandoffPackage.js';
import { loadLiveEpicAcceptanceInputs } from './resolveAcceptanceContractLiveState.js';
import { mapStoryRecordToDomainStory } from '../storyMappers.js';

export interface PreviewSdlcGitHubIssuesResult extends SdlcGitHubIssueSetRenderResult {
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly candidateVersion: number;
  readonly candidateDigest: string;
}

export class PreviewSdlcGitHubIssuesUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
    private readonly objectStore?: IObjectStore,
    private readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase,
    private readonly externalArtifactVerifier?: IExternalArtifactVerifierPort,
    private readonly allowedArtifactRepositories: readonly string[] = [],
    private readonly allowedArtifactOrigins: readonly string[] = []
  ) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly actor: AuthenticatedActor;
    readonly mode?: SdlcGitHubIssueRenderMode;
    readonly targetContainer?: string;
    readonly prerequisiteIssueNumberMap?: Readonly<Record<string, string>>;
    readonly trackingIssueNumber?: number;
  }): Promise<PreviewSdlcGitHubIssuesResult> {
    this.authz.authorize(input.actor, 'backlog:export');

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const scope = {
      kind: 'initiative' as const,
      productId: candidate.productId,
      initiativeId: candidate.initiativeId
    };

    const [assembled, live, approvedExcerpts, existingMappings] = await Promise.all([
      assembleEpicHandoffPackage({
        candidate,
        requestedPackageKind: 'executable-handoff-package',
        epicCompilationRepo: this.epicCompilationRepo,
        requirementsRepo: this.requirementsRepo,
        architecturePolicyRepo: this.architecturePolicyRepo,
        objectStore: this.objectStore,
        getEngineeringHandoffBundleUseCase: this.getEngineeringHandoffBundleUseCase,
        externalArtifactVerifier: this.externalArtifactVerifier,
        allowedArtifactRepositories: this.allowedArtifactRepositories,
        allowedArtifactOrigins: this.allowedArtifactOrigins
      }),
      loadLiveEpicAcceptanceInputs({
        candidate,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        architecturePolicyRepo: this.architecturePolicyRepo
      }),
      this.epicCompilationRepo.listApprovedSourceDisclosureExcerpts(
        candidate.id,
        candidate.productId
      ),
      this.requirementsRepo.listBacklogExportMappings({
        scope,
        provider: 'github-issues'
      })
    ]);

    const target = candidate.inputManifest.target;
    const defaultTargetContainer =
      target.mode === 'registered-execution'
        ? target.repositorySlug
        : target.prospectiveRepositorySlug;
    const targetContainer = input.targetContainer?.trim() || defaultTargetContainer;

    const targetCommitSha =
      target.mode === 'registered-execution'
        ? target.commitSha
        : assembled.manifest.targetRepo.commitSha;

    const baseline = live.baseline;
    if (!baseline) {
      const message = `Approved requirements baseline '${candidate.inputManifest.approvedBaselineId ?? 'unknown'}' not found`;
      throw new SdlcIssueRenderBlockedError(
        candidate.id,
        ['MISSING_REQUIRED_CONTEXT'],
        [message],
        [
          {
            code: 'MISSING_REQUIRED_CONTEXT',
            message,
            refId: candidate.inputManifest.approvedBaselineId
          }
        ]
      );
    }

    const [policyConstraintsRaw, engineeringDecisions] = await Promise.all([
      Promise.all(
        baseline.policyConstraintRevisions.map((pcId) =>
          this.requirementsRepo.getPolicyConstraintRevision(pcId, scope)
        )
      ),
      this.requirementsRepo.listEngineeringDecisions({ baselineId: baseline.id, scope })
    ]);
    const policyConstraints = policyConstraintsRaw.filter(
      (pc): pc is NonNullable<typeof pc> => pc !== undefined
    );

    const mappingByStoryId = new Map<
      string,
      { readonly externalWorkItemId: string; readonly externalContainer: string }
    >();
    for (const m of existingMappings) {
      mappingByStoryId.set(m.storyId, {
        externalWorkItemId: m.externalWorkItemId,
        externalContainer: m.externalContainer
      });
    }
    if (input.prerequisiteIssueNumberMap) {
      for (const [storyId, issueNum] of Object.entries(input.prerequisiteIssueNumberMap)) {
        mappingByStoryId.set(storyId, {
          externalWorkItemId: issueNum,
          externalContainer: targetContainer
        });
      }
    }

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
            allowedDirections: policy?.specification.dependencyDirection.allowedDirections,
            forbiddenDirections: policy?.specification.dependencyDirection.forbiddenDirections,
            domainPuritySummary: policy?.specification.domainPurity.summary,
            testObligationsSummary: policy?.specification.testAndValidationObligations.summary,
            boundaryVerificationRequired:
              policy?.specification.testAndValidationObligations.boundaryVerificationRequired,
            requiredChecks: policy?.specification.testAndValidationObligations.requiredChecks,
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
            brownfieldPreservationRules: foundation?.brownfieldDelta?.observedConventions.map(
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
          externalDesignVerifications: assembled.externalDesignVerifications
        }
      : undefined;

    const implStories: readonly Story[] =
      live.implementationStories.length > 0
        ? live.implementationStories
        : (await this.requirementsRepo.listStories(baseline.id, scope)).map(
            mapStoryRecordToDomainStory
          );

    const allStories: Array<{
      readonly story: Story;
      readonly isFinal: boolean;
      readonly prereqIds: readonly string[];
    }> = implStories.map((s) => ({
      story: s,
      isFinal: false,
      prereqIds: s.dependencies ?? []
    }));

    if (live.latestAcceptanceContract?.finalIntegrationStory.story) {
      allStories.push({
        story: live.latestAcceptanceContract.finalIntegrationStory.story,
        isFinal: true,
        prereqIds: live.latestAcceptanceContract.finalIntegrationStory.terminalPrerequisiteStoryIds
      });
    }

    const storiesById = new Map<string, Story>(allStories.map((s) => [s.story.id, s.story]));

    const renderInputs: SdlcGitHubIssueRenderInput[] = allStories.map((item) => {
      const prerequisites: SdlcPrerequisiteInput[] = item.prereqIds.map((prereqId) => {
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
        item.story.normativeContentHash ?? sha256Hex(canonicalJsonStringify(item.story));

      return {
        targetContainer,
        story: item.story,
        baseline,
        requirements: live.requirementRevisions,
        policyConstraints,
        engineeringDecisions,
        prerequisites,
        storyContentHash,
        sdlcContext: {
          targetMode: target.mode,
          targetCommitSha,
          productId: candidate.productId,
          initiativeId: candidate.initiativeId,
          candidateId: candidate.id,
          candidateVersion: candidate.candidateVersion,
          candidateDigest: assembled.candidateDigest,
          baselineDigest: assembled.manifest.baselineRef.approvedBaselineDigest,
          handoffPackageDigest: assembled.packageDigest,
          trackingIssueNumber: input.trackingIssueNumber,
          isFinalIntegrationStory: item.isFinal,
          excludedOperatorSeedTaskIds: live.excludedOperatorSeedTaskIds,
          architectureContext,
          sharedContracts,
          visualContext,
          approvedSourceExcerpts: approvedExcerpts,
          sourceProvenanceRefs: assembled.manifest.sourceProvenanceRefs,
          acceptanceContractOutcomes: live.latestAcceptanceContract?.measurableOutcomes.map(
            (o) => ({
              outcomeId: o.outcomeId,
              title: o.title,
              measurableTarget: o.measurableTarget,
              verificationMethod: o.verificationMethod
            })
          ),
          acceptanceContractJourneys: live.latestAcceptanceContract?.endToEndJourneys.map((j) => ({
            journeyId: j.journeyId,
            title: j.title,
            expectedEndToEndOutcome: j.expectedEndToEndOutcome,
            verificationMethod: j.verificationMethod
          }))
        }
      };
    });

    const renderedSet = renderSdlcGitHubIssueSet(renderInputs, {
      mode: input.mode ?? 'preview',
      targetContainer
    });

    return {
      ...renderedSet,
      productId: candidate.productId,
      initiativeId: candidate.initiativeId,
      candidateId: candidate.id,
      candidateVersion: candidate.candidateVersion,
      candidateDigest: assembled.candidateDigest
    };
  }
}
