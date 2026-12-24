import { randomUUID } from 'node:crypto';
import {
  buildStableExportMarker,
  canonicalJsonStringify,
  computeConflictPreviewDigest,
  computeRenderedSdlcIssueDigest,
  createRequirementsBaselineId,
  createStoryId,
  createBacklogExportMapping,
  createBacklogExportMappingId,
  createEpicCompilationCandidateId,
  createEpicExportRun,
  createEpicExportRunId,
  EpicCompilationCandidateNotFoundError,
  EpicExportAuthorizationMismatchError,
  EpicExportBlockedError,
  formatExternalDesignLocatorRef,
  renderSdlcGitHubIssue,
  renderSdlcGitHubIssueSet,
  SDLC_ISSUE_RENDERER_VERSION,
  sha256Hex,
  StoryNotReadyForExportError,
  stripSdlcProvenanceComment,
  now,
  type AuthenticatedActor,
  type EpicCompilationCandidateId,
  type EpicExportBlocker,
  type EpicExportBlockerCode,
  type EpicExportMappingLineage,
  type EpicExportOperationMode,
  type EpicExportRun,
  type EpicExportStoryItemResult,
  type InitiativeId,
  type InitiativeScope,
  type ProductId,
  type SdlcArchitectureContextInput,
  type SdlcEmbeddedContractInput,
  type SdlcGitHubIssueRenderInput,
  type SdlcPrerequisiteInput,
  type SdlcVisualContextInput,
  type Story,
  type BacklogExportMapping,
  type BacklogExportHistoryEntry
} from '@solutions-studio/domain';
import type {
  BaselineExportStalenessReportDto,
  ExportBacklogResponseDto,
  ExportStoryItemResultDto,
  PreviewEpicExportResponseDto
} from '@solutions-studio/contracts';
import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchitecturePolicyRepository.js';
import type { IObjectStore } from '../ports/persistence/IObjectStore.js';
import type { IExternalArtifactVerifierPort } from '../ports/epic-compilation/IExternalArtifactVerifierPort.js';
import type { IAuthorizationPolicy } from '../ports/identity/IAuthorizationPolicy.js';
import type { GetEngineeringHandoffBundleUseCase } from './GetEngineeringHandoffBundleUseCase.js';
import { assembleEpicHandoffPackage } from './epic-compilation/assembleEpicHandoffPackage.js';
import { assertCandidateApprovedForExport } from './epic-compilation/assertCandidateApprovedForExport.js';
import {
  buildLiveCandidateDigestManifest,
  loadLiveEpicAcceptanceInputs
} from './epic-compilation/resolveAcceptanceContractLiveState.js';
import type { GetAuthorityBundleUseCase } from './GetAuthorityBundleUseCase.js';
import type { EvaluateStoryReadinessUseCase } from './EvaluateStoryReadinessUseCase.js';
import type { BuildStoryDependencyGraphUseCase } from './BuildStoryDependencyGraphUseCase.js';
import { EvaluateExportStalenessUseCase } from './EvaluateExportStalenessUseCase.js';
import { UnknownRequirementsBaselineError } from './ReconciliationErrors.js';
import { UnknownStoryError } from './StoryProjectionErrors.js';
import { mapStoryRecordToDomainStory } from './storyMappers.js';
import {
  computeStoryContentHash,
  matchesStoryContentHash,
  type IBacklogExportGateway,
  type BacklogExportPayload,
  type BacklogExportPrerequisiteRef,
  RealBacklogMutationForbiddenError,
  ProviderRateLimitError,
  ProviderServerUnavailableError,
  ProviderNetworkError
} from '../ports/backlog/index.js';
import {
  type ITelemetryRegistry,
  TelemetryProvider,
  OperationalLogger
} from '../ports/observability/index.js';

export interface ExportBacklogInput {
  readonly baselineId: string;
  readonly targetContainer: string;
  readonly provider?: string;
  readonly storyIds?: readonly string[];
  readonly forceUpdate?: boolean;
  readonly allowUpdateExisting?: boolean;
  readonly updateRationale?: string;
  readonly propagateStaleOnly?: boolean;
  readonly credentials?: {
    readonly token?: string;
  };
  readonly actor: AuthenticatedActor;
  readonly scope?: InitiativeScope;
}

export interface PreviewEpicExportInput {
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId | string;
  readonly targetContainer?: string;
  readonly trackingIssueNumber?: number;
  readonly credentials?: { readonly token?: string };
  readonly actor: AuthenticatedActor;
}

export interface ExecuteEpicExportInput {
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId | string;
  readonly targetContainer?: string;
  readonly expectedCandidateDigest: string;
  readonly expectedDisclosurePreviewDigest: string;
  readonly operationMode?: EpicExportOperationMode;
  readonly updateRationale?: string;
  readonly expectedConflictPreviewDigest?: string;
  readonly acknowledgeExternalConflicts?: boolean;
  readonly trackingIssueNumber?: number;
  readonly credentials?: { readonly token?: string };
  readonly actor: AuthenticatedActor;
}

export type BacklogGatewayResolver =
  IBacklogExportGateway | ((providerId: string) => IBacklogExportGateway);

function isRetryableError(error: unknown): boolean {
  if (error instanceof ProviderRateLimitError) return true;
  if (error instanceof ProviderServerUnavailableError) return true;
  if (error instanceof ProviderNetworkError) return true;
  return false;
}

function mapHandoffBlockerCodeToEpicExportCode(code: string): EpicExportBlockerCode {
  if (code === 'UNSEEDED_GREENFIELD_TARGET') return 'UNSEEDED_GREENFIELD_TARGET';
  if (code.startsWith('GREENFIELD_SEED')) return 'GREENFIELD_SEED_EVIDENCE_INVALID';
  if (code.startsWith('ARCHITECTURE_') || code.includes('POLICY')) {
    return 'ARCHITECTURE_POLICY_BLOCKED';
  }
  if (code.startsWith('EXTERNAL_DESIGN') || code.startsWith('VISUAL_')) {
    return 'DESIGN_ASSET_VERIFICATION_FAILED';
  }
  if (code === 'CANDIDATE_APPROVAL_STALE' || code === 'STALE_APPROVAL') {
    return 'CANDIDATE_APPROVAL_STALE';
  }
  if (code.includes('APPROVAL')) return 'CANDIDATE_NOT_APPROVED';
  return 'HANDOFF_PACKAGE_BLOCKED';
}

export class ExportBacklogUseCase {
  private readonly evaluateExportStalenessUseCase: EvaluateExportStalenessUseCase;

  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly gatewayResolver: BacklogGatewayResolver,
    private readonly authorizer: IAuthorizationPolicy,
    private readonly getAuthorityBundleUseCase: GetAuthorityBundleUseCase,
    private readonly evaluateStoryReadinessUseCase: EvaluateStoryReadinessUseCase,
    private readonly buildStoryDependencyGraphUseCase: BuildStoryDependencyGraphUseCase,
    evaluateExportStalenessUseCase?: EvaluateExportStalenessUseCase,
    private readonly telemetryRegistry: ITelemetryRegistry = TelemetryProvider.default,
    private readonly epicCompilationRepo?: IEpicCompilationRepository,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
    private readonly objectStore?: IObjectStore,
    private readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase,
    private readonly externalArtifactVerifier?: IExternalArtifactVerifierPort,
    private readonly allowedArtifactRepositories: readonly string[] = [],
    private readonly allowedArtifactOrigins: readonly string[] = []
  ) {
    this.evaluateExportStalenessUseCase =
      evaluateExportStalenessUseCase ??
      new EvaluateExportStalenessUseCase(
        repository,
        getAuthorityBundleUseCase,
        buildStoryDependencyGraphUseCase,
        authorizer,
        undefined,
        telemetryRegistry,
        epicCompilationRepo,
        architecturePolicyRepo,
        gatewayResolver
      );
  }

  private resolveGateway(providerId: string): IBacklogExportGateway {
    if (typeof this.gatewayResolver === 'function') {
      return this.gatewayResolver(providerId);
    }
    return this.gatewayResolver;
  }

  async execute(input: ExportBacklogInput): Promise<ExportBacklogResponseDto> {
    // 1. Authorize actor
    this.authorizer.authorize(input.actor, 'backlog:export');

    const baselineId = createRequirementsBaselineId(input.baselineId);

    // 2. Execute within baseline lock for deterministic snapshot
    return this.repository.withBaselineLock(
      baselineId,
      async () => {
        const baseline = await this.repository.getRequirementsBaseline(baselineId, input.scope);
        if (!baseline) {
          throw new UnknownRequirementsBaselineError(input.baselineId);
        }

        await assertCandidateApprovedForExport({
          scope: input.scope,
          baselineId,
          epicCompilationRepo: this.epicCompilationRepo,
          requirementsRepo: this.repository,
          architecturePolicyRepo: this.architecturePolicyRepo
        });

        const defaultProvider =
          typeof this.gatewayResolver === 'function'
            ? 'github-issues'
            : this.gatewayResolver.providerId;
        const requestedProvider = input.provider ?? defaultProvider;
        const gateway = this.resolveGateway(requestedProvider);
        if (input.provider && gateway.providerId !== input.provider) {
          throw new Error(
            `Gateway provider mismatch: requested '${input.provider}' but gateway resolved to '${gateway.providerId}'`
          );
        }
        const providerId = gateway.providerId;

        // 3. Load snapshot assets
        const authorityBundle = await this.getAuthorityBundleUseCase.execute({
          baselineId: input.baselineId,
          scope: input.scope
        });

        const engineeringDecisions = await this.repository.listEngineeringDecisions({
          baselineId,
          scope: input.scope
        });

        const storyRecords = await this.repository.listStories(baselineId, input.scope);
        const allStories: Story[] = storyRecords.map(mapStoryRecordToDomainStory);

        // Validate requested storyIds if supplied
        if (input.storyIds && input.storyIds.length > 0) {
          const availableStoryIds = new Set(allStories.map((s) => s.id));
          for (const reqStoryId of input.storyIds) {
            if (!availableStoryIds.has(createStoryId(reqStoryId))) {
              throw new UnknownStoryError(reqStoryId);
            }
          }
        }

        // 4. Evaluate story readiness
        const readinessReports = await this.evaluateStoryReadinessUseCase.executeForBaseline(
          input.baselineId,
          undefined,
          input.scope
        );
        const readinessMap = new Map(readinessReports.map((r) => [r.storyId, r]));

        // 5. Compute dependency graph & topological execution order
        const dependencyGraph = await this.buildStoryDependencyGraphUseCase.execute({
          baselineId: input.baselineId,
          includeReadiness: true,
          stories: storyRecords,
          readinessReports,
          scope: input.scope
        });

        // Sort candidate stories by topological order
        const orderMap = new Map<string, number>();
        if (dependencyGraph.executionOrder && dependencyGraph.executionOrder.length > 0) {
          dependencyGraph.executionOrder.forEach((id, idx) => orderMap.set(id, idx));
        }

        const sortedStories = [...allStories].sort((a, b) => {
          const orderA = orderMap.has(a.id) ? orderMap.get(a.id)! : 999999;
          const orderB = orderMap.has(b.id) ? orderMap.get(b.id)! : 999999;
          return orderA - orderB || a.id.localeCompare(b.id);
        });

        let candidateStories =
          input.storyIds && input.storyIds.length > 0
            ? sortedStories.filter((s) => input.storyIds!.includes(s.id))
            : sortedStories;

        // Evaluate staleness to carry deterministic classifications into export decisions
        const stalenessReport = await this.evaluateExportStalenessUseCase.execute({
          baselineId: input.baselineId,
          provider: providerId,
          targetContainer: input.targetContainer,
          actor: input.actor,
          scope: input.scope
        });
        const stalenessMap = new Map(stalenessReport.stories.map((s) => [s.storyId, s]));

        // If propagateStaleOnly is requested, export only STALE or IMPACTED stories
        if (input.propagateStaleOnly) {
          const staleOrImpactedIds = new Set(
            stalenessReport.stories
              .filter((s) => s.classification === 'STALE' || s.classification === 'IMPACTED')
              .map((s) => s.storyId)
          );
          candidateStories = candidateStories.filter((s) => staleOrImpactedIds.has(s.id));
        }

        const items: ExportStoryItemResultDto[] = [];
        const processedMappings = new Map<string, BacklogExportMapping>();

        // 6. Process candidate stories
        for (const story of candidateStories) {
          const report = readinessMap.get(story.id);
          const isReady = report ? report.isReady : false;

          if (!isReady) {
            const reasons =
              report?.failures && report.failures.length > 0
                ? report.failures.map((f) => f.ruleId)
                : ['story-not-ready'];
            const failures = report?.failures?.map((f) => ({
              rule: f.ruleId,
              message: f.message
            }));

            // If specifically requested by ID, throw typed error
            if (input.storyIds && input.storyIds.length > 0) {
              throw new StoryNotReadyForExportError(story.id, reasons);
            }

            items.push({
              storyId: story.id,
              status: 'rejected',
              rejectionReasons: reasons.length > 0 ? reasons : ['failed-readiness'],
              readinessFailures: failures
            });
            continue;
          }

          // Build prerequisite references with external issue IDs where mapped
          const prerequisites: BacklogExportPrerequisiteRef[] = [];
          for (const depId of story.dependencies ?? []) {
            let mappedDep = processedMappings.get(depId);
            if (!mappedDep) {
              mappedDep = await this.repository.findBacklogExportMapping({
                provider: providerId,
                externalContainer: input.targetContainer,
                storyId: depId,
                scope: input.scope
              });
            }
            const depStory = allStories.find((s) => s.id === depId);
            prerequisites.push({
              storyId: depId,
              externalWorkItemId: mappedDep?.externalWorkItemId,
              title: depStory?.title
            });
          }

          const contentHash = computeStoryContentHash({
            story,
            baselineId: baseline.id,
            engineeringDecisionIds: engineeringDecisions.map((d) => d.id),
            prerequisites
          });

          const executeWithLock = this.repository.withBacklogExportLock
            ? <T>(action: () => Promise<T>) =>
                this.repository.withBacklogExportLock!(
                  {
                    provider: providerId,
                    externalContainer: input.targetContainer,
                    storyId: story.id,
                    scope: input.scope
                  },
                  action
                )
            : <T>(action: () => Promise<T>) => action();

          await executeWithLock(async () => {
            // Check for existing mapping
            let existingMapping = await this.repository.findBacklogExportMapping({
              provider: providerId,
              externalContainer: input.targetContainer,
              storyId: story.id,
              scope: input.scope
            });

            const currentStoryRecord = storyRecords.find((r) => r.id === story.id);
            const currentStoryVersion = currentStoryRecord?.version ?? story.version ?? 1;

            const reqRevisionSet = new Set(story.requirementRevisionIds);
            const storyReqRevs = authorityBundle.requirements.filter((r) =>
              reqRevisionSet.has(r.id)
            );

            const policyRevisionSet = new Set(story.policyConstraintRevisionIds ?? []);
            const storyPolicyRevs = authorityBundle.policyConstraints.filter((p) =>
              policyRevisionSet.has(p.id)
            );

            // If no local mapping, attempt remote reconciliation with provider
            // (recovering from prior provider-success-plus-persistence-failure)
            if (!existingMapping && gateway.findWorkItem) {
              try {
                const remoteItem = await gateway.findWorkItem({
                  targetContainer: input.targetContainer,
                  payload: {
                    story,
                    baseline,
                    requirements: storyReqRevs,
                    policyConstraints: storyPolicyRevs,
                    engineeringDecisions,
                    contentHash,
                    targetContainer: input.targetContainer,
                    prerequisites,
                    exportVersion: 1,
                    history: []
                  },
                  credentials: input.credentials
                });
                if (remoteItem) {
                  const recoveredMapping = createBacklogExportMapping({
                    id: createBacklogExportMappingId(randomUUID()),
                    storyId: story.id,
                    storyVersion: currentStoryVersion,
                    exportVersion: 1,
                    baselineId: baseline.id,
                    provider: providerId,
                    externalContainer: input.targetContainer,
                    externalWorkItemId: remoteItem.externalWorkItemId,
                    externalUrl: remoteItem.externalUrl,
                    exportContentHash: contentHash,
                    requirementRevisionIds: story.requirementRevisionIds ?? [],
                    policyConstraintRevisionIds: story.policyConstraintRevisionIds ?? [],
                    exportedAt: now(),
                    exportedBy: input.actor.id,
                    metadata: { ...remoteItem.metadata, reconciled: true },
                    history: []
                  });
                  await this.repository.saveBacklogExportMapping(recoveredMapping);
                  existingMapping = recoveredMapping;
                }
              } catch {
                // Remote lookup failed, proceed to normal flow
              }
            }

            const storyStaleness = stalenessMap.get(story.id);

            const isContentHashEqual = existingMapping
              ? matchesStoryContentHash({
                  mappingHash: existingMapping.exportContentHash,
                  mappingHashVersion: existingMapping.exportContentHashVersion,
                  currentStory: story,
                  mappingBaselineId: existingMapping.baselineId,
                  currentBaselineId: baseline.id,
                  engineeringDecisionIds: engineeringDecisions.map((d) => d.id),
                  prerequisites
                })
              : false;

            const isCurrent =
              !storyStaleness ||
              storyStaleness.classification === 'CURRENT' ||
              (storyStaleness.classification === 'UNEXPORTED' && Boolean(existingMapping));

            // Idempotency check: unchanged story produces 0 provider calls
            // Only unchanged if content hash matches AND classification is CURRENT AND not forceUpdate
            if (existingMapping && isContentHashEqual && isCurrent && !input.forceUpdate) {
              processedMappings.set(story.id, existingMapping);
              items.push({
                storyId: story.id,
                status: 'unchanged',
                externalWorkItemId: existingMapping.externalWorkItemId,
                externalUrl: existingMapping.externalUrl,
                exportContentHash: existingMapping.exportContentHash,
                exportedAt: existingMapping.exportedAt
              });
              return;
            }

            // Fail closed: if existing mapping differs / is STALE / is IMPACTED and allowUpdateExisting/forceUpdate is NOT granted, skip
            if (existingMapping && !input.allowUpdateExisting && !input.forceUpdate) {
              processedMappings.set(story.id, existingMapping);

              items.push({
                storyId: story.id,
                status: 'skipped-stale',
                externalWorkItemId: existingMapping.externalWorkItemId,
                externalUrl: existingMapping.externalUrl,
                stalenessReport: storyStaleness,
                message: `Story '${story.id}' already exported (work item #${existingMapping.externalWorkItemId}) has changed or is stale (${storyStaleness?.classification ?? 'CHANGED'}). Explicit confirmation (allowUpdateExisting: true) is required to update.`
              });
              return;
            }

            if (existingMapping) {
              // Explicit update of existing work item
              const prereqExportVersions: Record<string, number> = {};
              for (const depId of story.dependencies ?? []) {
                const depMapping =
                  processedMappings.get(depId) ??
                  (await this.repository.findBacklogExportMapping({
                    storyId: depId,
                    provider: providerId,
                    externalContainer: input.targetContainer,
                    scope: input.scope
                  }));
                if (depMapping) {
                  prereqExportVersions[depId] = depMapping.exportVersion;
                }
              }

              const nextExportVersion = (existingMapping.exportVersion ?? 1) + 1;
              const historyEntry: BacklogExportHistoryEntry = {
                exportVersion: existingMapping.exportVersion ?? 1,
                storyVersion: existingMapping.storyVersion ?? 1,
                baselineId: existingMapping.baselineId,
                exportContentHash: existingMapping.exportContentHash,
                exportContentHashVersion: existingMapping.exportContentHashVersion ?? 1,
                prerequisiteExportVersions: existingMapping.prerequisiteExportVersions,
                requirementRevisionIds: existingMapping.requirementRevisionIds ?? [],
                policyConstraintRevisionIds: existingMapping.policyConstraintRevisionIds ?? [],
                exportedAt: existingMapping.exportedAt,
                exportedBy: existingMapping.exportedBy,
                externalWorkItemId: existingMapping.externalWorkItemId,
                externalUrl: existingMapping.externalUrl,
                updateRationale: input.updateRationale
              };
              const updatedHistory = [...(existingMapping.history ?? []), historyEntry];

              const payload: BacklogExportPayload = {
                story,
                baseline,
                requirements: storyReqRevs,
                policyConstraints: storyPolicyRevs,
                engineeringDecisions,
                contentHash,
                targetContainer: input.targetContainer,
                prerequisites,
                exportVersion: nextExportVersion,
                history: updatedHistory
              };

              try {
                const result = await gateway.updateWorkItem({
                  targetContainer: input.targetContainer,
                  payload,
                  credentials: input.credentials,
                  existingMapping
                });

                const updatedMapping = createBacklogExportMapping({
                  id: existingMapping.id,
                  storyId: story.id,
                  storyVersion: currentStoryVersion,
                  exportVersion: nextExportVersion,
                  exportContentHashVersion: 2,
                  prerequisiteExportVersions: prereqExportVersions,
                  baselineId: baseline.id,
                  provider: providerId,
                  externalContainer: input.targetContainer,
                  externalWorkItemId: result.externalWorkItemId,
                  externalUrl: result.externalUrl ?? existingMapping.externalUrl,
                  exportContentHash: contentHash,
                  requirementRevisionIds: story.requirementRevisionIds ?? [],
                  policyConstraintRevisionIds: story.policyConstraintRevisionIds ?? [],
                  exportedAt: now(),
                  exportedBy: input.actor.id,
                  metadata: result.metadata ?? existingMapping.metadata,
                  history: updatedHistory
                });

                await this.repository.updateBacklogExportMapping(updatedMapping);
                processedMappings.set(story.id, updatedMapping);

                items.push({
                  storyId: story.id,
                  status: 'updated',
                  externalWorkItemId: updatedMapping.externalWorkItemId,
                  externalUrl: updatedMapping.externalUrl,
                  exportContentHash: updatedMapping.exportContentHash,
                  exportedAt: updatedMapping.exportedAt
                });
              } catch (err) {
                if (err instanceof RealBacklogMutationForbiddenError) {
                  throw err;
                }
                items.push({
                  storyId: story.id,
                  status: 'failed',
                  errorMessage: err instanceof Error ? err.message : String(err),
                  errorType: err instanceof Error ? err.constructor.name : 'UnknownError',
                  retryable: isRetryableError(err)
                });
              }
            } else {
              // Create new work item
              const payload: BacklogExportPayload = {
                story,
                baseline,
                requirements: storyReqRevs,
                policyConstraints: storyPolicyRevs,
                engineeringDecisions,
                contentHash,
                targetContainer: input.targetContainer,
                prerequisites,
                exportVersion: 1,
                history: []
              };

              try {
                const result = await gateway.createWorkItem({
                  targetContainer: input.targetContainer,
                  payload,
                  credentials: input.credentials
                });

                const prereqExportVersions: Record<string, number> = {};
                for (const depId of story.dependencies ?? []) {
                  const depMapping =
                    processedMappings.get(depId) ??
                    (await this.repository.findBacklogExportMapping({
                      storyId: depId,
                      provider: providerId,
                      externalContainer: input.targetContainer,
                      scope: input.scope
                    }));
                  if (depMapping) {
                    prereqExportVersions[depId] = depMapping.exportVersion;
                  }
                }

                const newMapping = createBacklogExportMapping({
                  id: createBacklogExportMappingId(randomUUID()),
                  storyId: story.id,
                  storyVersion: currentStoryVersion,
                  exportVersion: 1,
                  exportContentHashVersion: 2,
                  prerequisiteExportVersions: prereqExportVersions,
                  baselineId: baseline.id,
                  provider: providerId,
                  externalContainer: input.targetContainer,
                  externalWorkItemId: result.externalWorkItemId,
                  externalUrl: result.externalUrl,
                  exportContentHash: contentHash,
                  requirementRevisionIds: story.requirementRevisionIds ?? [],
                  policyConstraintRevisionIds: story.policyConstraintRevisionIds ?? [],
                  exportedAt: now(),
                  exportedBy: input.actor.id,
                  metadata: result.metadata,
                  history: [],
                  scope: input.scope ?? baseline.scope
                });

                await this.repository.saveBacklogExportMapping(newMapping);
                processedMappings.set(story.id, newMapping);

                items.push({
                  storyId: story.id,
                  status: 'created',
                  externalWorkItemId: newMapping.externalWorkItemId,
                  externalUrl: newMapping.externalUrl,
                  exportContentHash: newMapping.exportContentHash,
                  exportedAt: newMapping.exportedAt
                });
              } catch (err) {
                if (err instanceof RealBacklogMutationForbiddenError) {
                  throw err;
                }
                items.push({
                  storyId: story.id,
                  status: 'failed',
                  errorMessage: err instanceof Error ? err.message : String(err),
                  errorType: err instanceof Error ? err.constructor.name : 'UnknownError',
                  retryable: isRetryableError(err)
                });
              }
            }
          });
        }

        const summary = {
          total: items.length,
          created: items.filter((i) => i.status === 'created').length,
          updated: items.filter((i) => i.status === 'updated').length,
          unchanged: items.filter((i) => i.status === 'unchanged').length,
          skippedStale: items.filter((i) => i.status === 'skipped-stale').length,
          rejected: items.filter((i) => i.status === 'rejected').length,
          failed: items.filter((i) => i.status === 'failed').length
        };

        for (const item of items) {
          this.telemetryRegistry.incrementCounter('solutions_studio_backlog_exports_total', {
            provider: providerId,
            outcome: item.status
          });
        }

        OperationalLogger.log('backlog.export.completed', {
          provider: providerId,
          targetContainer: input.targetContainer,
          baselineId: baseline.id,
          total: summary.total,
          created: summary.created,
          updated: summary.updated,
          unchanged: summary.unchanged,
          skippedStale: summary.skippedStale,
          rejected: summary.rejected,
          failed: summary.failed
        });

        OperationalLogger.log('command.executed', {
          command: 'export_backlog',
          baselineId: baseline.id,
          provider: providerId,
          targetContainer: input.targetContainer
        });

        return {
          baselineId: baseline.id,
          provider: providerId,
          externalContainer: input.targetContainer,
          items,
          summary,
          exportedAt: now()
        };
      },
      input.scope
    );
  }

  private async runEpicExportPreflight(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly targetContainer?: string;
    readonly trackingIssueNumber?: number;
    readonly credentials?: { readonly token?: string };
    readonly actor: AuthenticatedActor;
  }) {
    if (!this.epicCompilationRepo) {
      throw new Error('epicCompilationRepo is required for epic export');
    }

    const blockers: EpicExportBlocker[] = [];
    if (input.actor.actorType !== 'human' || Boolean(input.actor.metadata?.isAnonymousFallback)) {
      blockers.push({
        code: 'UNAUTHORIZED_ACTOR',
        message: 'Authenticated non-anonymous human operator is required to authorize epic export'
      });
    }

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const scope: InitiativeScope = {
      kind: 'initiative',
      productId: candidate.productId,
      initiativeId: candidate.initiativeId
    };

    const target = candidate.inputManifest.target;
    const defaultTargetContainer =
      target.mode === 'registered-execution'
        ? target.repositorySlug
        : target.prospectiveRepositorySlug;
    const targetContainer = input.targetContainer?.trim() || defaultTargetContainer;
    const targetRepositoryId =
      target.mode === 'registered-execution' ? target.repositoryId : undefined;

    if (target.mode !== 'registered-execution') {
      blockers.push({
        code: 'UNSEEDED_GREENFIELD_TARGET',
        message:
          'Greenfield target is not yet seeded and registered; seed repository and pin commit SHA before GitHub export'
      });
    } else if (targetContainer !== target.repositorySlug) {
      blockers.push({
        code: 'TARGET_REPOSITORY_MISMATCH',
        message: `Requested target container '${targetContainer}' does not match candidate registered repository '${target.repositorySlug}'`
      });
    }

    const gateway = this.resolveGateway('github-issues');

    const [assembled, live, approvedExcerpts, externalLocators, existingMappings] =
      await Promise.all([
        assembleEpicHandoffPackage({
          candidate,
          requestedPackageKind: 'executable-handoff-package',
          epicCompilationRepo: this.epicCompilationRepo,
          requirementsRepo: this.repository,
          architecturePolicyRepo: this.architecturePolicyRepo,
          objectStore: this.objectStore,
          getEngineeringHandoffBundleUseCase: this.getEngineeringHandoffBundleUseCase,
          externalArtifactVerifier: this.externalArtifactVerifier,
          allowedArtifactRepositories: this.allowedArtifactRepositories,
          allowedArtifactOrigins: this.allowedArtifactOrigins
        }),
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
        this.epicCompilationRepo.listExternalDesignAssetLocators(candidate.id, candidate.productId),
        this.repository.listBacklogExportMappings({
          scope,
          provider: gateway.providerId,
          externalContainer: targetContainer
        })
      ]);

    for (const b of assembled.blockers) {
      blockers.push({
        code: mapHandoffBlockerCodeToEpicExportCode(b.code),
        message: b.message,
        ...(b.refId !== undefined ? { entityId: b.refId } : {})
      });
    }

    if (gateway.verifyTargetPermissions) {
      const perm = await gateway.verifyTargetPermissions({
        targetContainer,
        credentials: input.credentials
      });
      if (!perm.permitted) {
        blockers.push({
          code: perm.blockerCode ?? 'TARGET_PERMISSION_DENIED',
          message: perm.reason ?? `Export permission denied for '${targetContainer}'`,
          entityId: targetContainer
        });
      }
    }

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
        latestSeed?.seedEvidenceDigest ?? target.verifiedSeedEvidenceRef?.seedEvidenceDigest;
    }

    const targetCommitSha =
      target.mode === 'registered-execution'
        ? target.commitSha
        : assembled.manifest.targetRepo.commitSha;

    const baseline = live.baseline;
    let stalenessReport: BaselineExportStalenessReportDto | undefined;
    if (baseline) {
      try {
        stalenessReport = await this.evaluateExportStalenessUseCase.execute({
          baselineId: baseline.id,
          provider: gateway.providerId,
          targetContainer,
          actor: input.actor,
          scope,
          candidateId: candidate.id,
          productId: candidate.productId,
          inspectRemote: true,
          trackingIssueNumber: input.trackingIssueNumber
        });
      } catch (err) {
        blockers.push({
          code: 'REMOTE_INSPECTION_FAILED',
          message: `Remote GitHub issue inspection failed (fail-closed): ${err instanceof Error ? err.message : String(err)}`,
          entityId: targetContainer
        });
      }
    }

    const [policyConstraintsRaw, engineeringDecisions] = baseline
      ? await Promise.all([
          Promise.all(
            baseline.policyConstraintRevisions.map((pcId) =>
              this.repository.getPolicyConstraintRevision(pcId, scope)
            )
          ),
          this.repository.listEngineeringDecisions({ baselineId: baseline.id, scope })
        ])
      : [[], []];
    const policyConstraints = policyConstraintsRaw.filter(
      (pc): pc is NonNullable<typeof pc> => pc !== undefined
    );

    const implStories: readonly Story[] =
      live.implementationStories.length > 0
        ? live.implementationStories
        : baseline
          ? (await this.repository.listStories(baseline.id, scope)).map(mapStoryRecordToDomainStory)
          : [];

    const dependencyGraph =
      baseline && implStories.length > 0
        ? await this.buildStoryDependencyGraphUseCase.execute({
            baselineId: baseline.id,
            scope
          })
        : undefined;
    const orderMap = new Map<string, number>();
    dependencyGraph?.executionOrder?.forEach((id, idx) => orderMap.set(id, idx));

    const sortedImpl = [...implStories].sort((a, b) => {
      const oa = orderMap.has(a.id) ? orderMap.get(a.id)! : 999999;
      const ob = orderMap.has(b.id) ? orderMap.get(b.id)! : 999999;
      return oa - ob || a.id.localeCompare(b.id);
    });

    const orderedStories: Array<{
      readonly story: Story;
      readonly isFinal: boolean;
      readonly prereqIds: readonly string[];
    }> = sortedImpl.map((s) => ({
      story: s,
      isFinal: false,
      prereqIds: s.dependencies ?? []
    }));

    if (live.latestAcceptanceContract?.finalIntegrationStory.story) {
      orderedStories.push({
        story: live.latestAcceptanceContract.finalIntegrationStory.story,
        isFinal: true,
        prereqIds: live.latestAcceptanceContract.finalIntegrationStory.terminalPrerequisiteStoryIds
      });
    }

    const mappingByStoryId = new Map<string, BacklogExportMapping>(
      existingMappings.map((m) => [m.storyId, m])
    );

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

    const storiesById = new Map<string, Story>(orderedStories.map((o) => [o.story.id, o.story]));
    const buildRenderInput = (
      item: {
        readonly story: Story;
        readonly isFinal: boolean;
        readonly prereqIds: readonly string[];
      },
      currentMappings: ReadonlyMap<string, BacklogExportMapping>,
      exportVersion?: number
    ): SdlcGitHubIssueRenderInput => {
      const prerequisites: SdlcPrerequisiteInput[] = item.prereqIds.map((prereqId) => {
        const mapped = currentMappings.get(prereqId);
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
      const exportMarker = buildStableExportMarker({
        productId: candidate.productId,
        initiativeId: candidate.initiativeId,
        storyId: item.story.id
      });
      return {
        targetContainer,
        story: item.story,
        baseline: baseline!,
        requirements: live.requirementRevisions,
        policyConstraints,
        engineeringDecisions,
        prerequisites,
        storyContentHash,
        sdlcContext: {
          targetMode: target.mode,
          targetCommitSha,
          seedEvidenceId,
          seedEvidenceDigest,
          exportMarker,
          ...(exportVersion !== undefined ? { exportVersion } : {}),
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
    };

    const previewIssuesSet = baseline
      ? renderSdlcGitHubIssueSet(
          orderedStories.map((o) => buildRenderInput(o, mappingByStoryId)),
          { mode: 'preview', targetContainer }
        )
      : {
          rendererVersion: SDLC_ISSUE_RENDERER_VERSION,
          targetContainer,
          isRenderableForExport: false,
          disclosurePreviewDigest: sha256Hex(
            canonicalJsonStringify({ targetContainer, issues: [] })
          ),
          issues: [],
          blockers: []
        };

    const orderedStoryIds = new Set<string>(orderedStories.map((o) => o.story.id));
    for (const b of previewIssuesSet.blockers) {
      // Intra-epic prerequisites are created and mapped earlier in topological order during
      // execution, so they should not block initial pre-export preview/preflight.
      if (b.code === 'UNMAPPED_PREREQUISITE_ISSUE' && b.refId && orderedStoryIds.has(b.refId)) {
        continue;
      }
      blockers.push({
        code: 'SDLC_RENDER_BLOCKED',
        message: `${b.code}: ${b.message}`,
        ...(b.refId !== undefined ? { entityId: b.refId } : {})
      });
    }

    const disclosurePreviewDigest = sha256Hex(
      canonicalJsonStringify({
        targetContainer,
        packageDisclosurePreviewDigest: assembled.disclosurePreviewDigest,
        issueSetDisclosurePreviewDigest: previewIssuesSet.disclosurePreviewDigest
      })
    );

    const conflictPreviewDigest =
      stalenessReport?.conflictPreviewDigest ?? computeConflictPreviewDigest([]);

    const candidateDigestResult =
      baseline && live.latestAcceptanceContract
        ? buildLiveCandidateDigestManifest({
            live,
            acceptanceContract: live.latestAcceptanceContract
          })
        : undefined;
    const candidateDigest = candidateDigestResult?.candidateDigest ?? assembled.candidateDigest;

    return {
      candidate,
      scope,
      gateway,
      baseline,
      live,
      assembled,
      externalLocators,
      existingMappings,
      orderedStories,
      buildRenderInput,
      previewIssuesSet,
      stalenessReport,
      blockers,
      candidateDigest,
      disclosurePreviewDigest,
      conflictPreviewDigest,
      targetRepositoryId,
      targetContainer,
      targetCommitSha,
      seedEvidenceId,
      seedEvidenceDigest,
      engineeringDecisions,
      policyConstraints
    };
  }

  async previewEpicExport(input: PreviewEpicExportInput): Promise<PreviewEpicExportResponseDto> {
    this.authorizer.authorize(input.actor, 'backlog:export');
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    const preflight = await this.runEpicExportPreflight({
      productId: input.productId,
      initiativeId: input.initiativeId,
      candidateId,
      targetContainer: input.targetContainer,
      trackingIssueNumber: input.trackingIssueNumber,
      credentials: input.credentials,
      actor: input.actor
    });

    return {
      productId: preflight.candidate.productId,
      initiativeId: preflight.candidate.initiativeId,
      candidateId: preflight.candidate.id,
      candidateVersion: preflight.candidate.candidateVersion,
      candidateDigest: preflight.candidateDigest,
      handoffPackageDigest: preflight.assembled.packageDigest,
      disclosurePreviewDigest: preflight.disclosurePreviewDigest,
      conflictPreviewDigest: preflight.conflictPreviewDigest,
      targetRepositoryId: preflight.targetRepositoryId,
      targetContainer: preflight.targetContainer,
      targetCommitSha: preflight.targetCommitSha,
      seedEvidenceId: preflight.seedEvidenceId,
      seedEvidenceDigest: preflight.seedEvidenceDigest,
      isReadyToExport: preflight.blockers.length === 0,
      blockers: preflight.blockers,
      issues: preflight.previewIssuesSet.issues.map((i) => ({
        ...i,
        mappedDependencyIssueNumbers: [...i.mappedDependencyIssueNumbers],
        unmappedPrerequisiteStoryIds: [...i.unmappedPrerequisiteStoryIds],
        blockers: [...i.blockers],
        privacyPreview: {
          includedSections: [...i.privacyPreview.includedSections],
          approvedSourceExcerptIds: [...i.privacyPreview.approvedSourceExcerptIds],
          sourceProvenanceIds: [...i.privacyPreview.sourceProvenanceIds],
          verifiedExternalDesignRefs: [...i.privacyPreview.verifiedExternalDesignRefs],
          excludedRawPrivateSourcesCount: i.privacyPreview.excludedRawPrivateSourcesCount,
          secretFindings: [...i.privacyPreview.secretFindings]
        }
      })),
      stalenessReport: preflight.stalenessReport,
      existingMappings: preflight.existingMappings.map((m) => ({
        ...m,
        exportContentHashVersion: m.exportContentHashVersion ?? 1,
        requirementRevisionIds: [...m.requirementRevisionIds],
        policyConstraintRevisionIds: m.policyConstraintRevisionIds
          ? [...m.policyConstraintRevisionIds]
          : undefined,
        history: (m.history ?? []).map((h) => ({
          ...h,
          exportContentHashVersion: h.exportContentHashVersion ?? 1,
          requirementRevisionIds: [...h.requirementRevisionIds],
          policyConstraintRevisionIds: h.policyConstraintRevisionIds
            ? [...h.policyConstraintRevisionIds]
            : undefined,
          epicExportLineage: h.epicExportLineage
            ? {
                ...h.epicExportLineage,
                designAssetRefs: h.epicExportLineage.designAssetRefs
                  ? [...h.epicExportLineage.designAssetRefs]
                  : undefined
              }
            : undefined
        })),
        epicExportLineage: m.epicExportLineage
          ? {
              ...m.epicExportLineage,
              designAssetRefs: m.epicExportLineage.designAssetRefs
                ? [...m.epicExportLineage.designAssetRefs]
                : undefined
            }
          : undefined
      }))
    };
  }

  async executeEpicExport(input: ExecuteEpicExportInput): Promise<EpicExportRun> {
    if (!this.epicCompilationRepo) {
      throw new Error('epicCompilationRepo is required for epic export');
    }
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    const candidateRecord = await this.epicCompilationRepo.getCandidate(
      candidateId,
      input.productId
    );
    if (!candidateRecord || candidateRecord.initiativeId !== input.initiativeId) {
      this.authorizer.authorize(input.actor, 'backlog:export');
      throw new EpicCompilationCandidateNotFoundError(candidateId, input.productId);
    }

    if (!this.authorizer.isAuthorized(input.actor, 'backlog:export')) {
      const target = candidateRecord.inputManifest.target;
      const defaultTargetContainer =
        target.mode === 'registered-execution'
          ? target.repositorySlug
          : target.prospectiveRepositorySlug;
      const targetContainer = input.targetContainer?.trim() || defaultTargetContainer;
      const targetRepositoryId =
        target.mode === 'registered-execution' ? target.repositoryId : undefined;
      const blockedRun = createEpicExportRun({
        id: createEpicExportRunId(`export-run-${randomUUID()}`),
        scope: {
          kind: 'initiative',
          productId: candidateRecord.productId,
          initiativeId: candidateRecord.initiativeId
        },
        candidateId: candidateRecord.id,
        candidateVersion: candidateRecord.candidateVersion,
        candidateDigest: '',
        handoffPackageDigest: '',
        disclosurePreviewDigest: '',
        operationMode: input.operationMode ?? 'initial-or-resume',
        status: 'blocked',
        targetRepositoryId,
        targetContainer,
        targetCommitSha: target.mode === 'registered-execution' ? target.commitSha : undefined,
        authorizedBy: input.actor.id,
        authorizedAt: now(),
        updateRationale: input.updateRationale,
        acknowledgeExternalConflicts: input.acknowledgeExternalConflicts ?? false,
        allRequiredMappingsVerified: false,
        blockers: [
          {
            code: 'CAPABILITY_MISSING',
            message: `Actor '${input.actor.id}' lacks required 'backlog:export' capability`
          }
        ],
        items: []
      });
      await this.epicCompilationRepo.saveEpicExportRun(blockedRun);
      this.authorizer.authorize(input.actor, 'backlog:export');
    }

    const baselineId = candidateRecord.inputManifest.approvedBaselineId
      ? createRequirementsBaselineId(candidateRecord.inputManifest.approvedBaselineId)
      : createRequirementsBaselineId('unbaselined');
    const lockScope: InitiativeScope = {
      kind: 'initiative',
      productId: candidateRecord.productId,
      initiativeId: candidateRecord.initiativeId
    };

    return this.repository.withBaselineLock(
      baselineId,
      async () => {
        const preflight = await this.runEpicExportPreflight({
          productId: input.productId,
          initiativeId: input.initiativeId,
          candidateId,
          targetContainer: input.targetContainer,
          trackingIssueNumber: input.trackingIssueNumber,
          credentials: input.credentials,
          actor: input.actor
        });

        const operationMode: EpicExportOperationMode = input.operationMode ?? 'initial-or-resume';
        const acknowledgeExternalConflicts = input.acknowledgeExternalConflicts ?? false;
        const authorizedAt = now();
        const runId = createEpicExportRunId(`export-run-${randomUUID()}`);

        const recordBlockedRun = async (blockers: readonly EpicExportBlocker[]) => {
          const blockedRun = createEpicExportRun({
            id: runId,
            scope: preflight.scope,
            candidateId: preflight.candidate.id,
            candidateVersion: preflight.candidate.candidateVersion,
            candidateDigest: preflight.candidateDigest,
            handoffPackageDigest: preflight.assembled.packageDigest,
            disclosurePreviewDigest: preflight.disclosurePreviewDigest,
            conflictPreviewDigest: preflight.conflictPreviewDigest,
            operationMode,
            status: 'blocked',
            targetRepositoryId: preflight.targetRepositoryId,
            targetContainer: preflight.targetContainer,
            targetCommitSha: preflight.targetCommitSha,
            seedEvidenceId: preflight.seedEvidenceId,
            seedEvidenceDigest: preflight.seedEvidenceDigest,
            authorizedBy: input.actor.id,
            authorizedAt,
            updateRationale: input.updateRationale,
            acknowledgeExternalConflicts,
            allRequiredMappingsVerified: false,
            blockers,
            items: []
          });
          await this.epicCompilationRepo!.saveEpicExportRun(blockedRun);
          return blockedRun;
        };

        if (preflight.blockers.some((b) => b.code === 'UNAUTHORIZED_ACTOR')) {
          await recordBlockedRun(preflight.blockers);
          throw new EpicExportBlockedError(preflight.candidate.id, preflight.blockers, runId);
        }

        if (input.expectedCandidateDigest !== preflight.candidateDigest) {
          await recordBlockedRun([
            {
              code: 'CANDIDATE_DIGEST_MISMATCH',
              message: `Expected candidateDigest '${input.expectedCandidateDigest}' does not match live '${preflight.candidateDigest}'`
            }
          ]);
          throw new EpicExportAuthorizationMismatchError(
            'expectedCandidateDigest',
            preflight.candidateDigest,
            input.expectedCandidateDigest,
            runId
          );
        }

        if (input.expectedDisclosurePreviewDigest !== preflight.disclosurePreviewDigest) {
          await recordBlockedRun([
            {
              code: 'DISCLOSURE_DIGEST_MISMATCH',
              message: `Expected disclosurePreviewDigest '${input.expectedDisclosurePreviewDigest}' does not match live '${preflight.disclosurePreviewDigest}'`
            }
          ]);
          throw new EpicExportAuthorizationMismatchError(
            'expectedDisclosurePreviewDigest',
            preflight.disclosurePreviewDigest,
            input.expectedDisclosurePreviewDigest,
            runId
          );
        }

        if (operationMode === 'authorized-update') {
          if (!input.updateRationale || input.updateRationale.trim().length === 0) {
            const blockers: EpicExportBlocker[] = [
              {
                code: 'UPDATE_RATIONALE_REQUIRED',
                message: 'updateRationale is required for authorized-update mode'
              }
            ];
            await recordBlockedRun(blockers);
            throw new EpicExportBlockedError(preflight.candidate.id, blockers, runId);
          }

          if (input.expectedConflictPreviewDigest !== preflight.conflictPreviewDigest) {
            await recordBlockedRun([
              {
                code: 'CONFLICT_PREVIEW_DIGEST_MISMATCH',
                message: `Expected conflictPreviewDigest '${input.expectedConflictPreviewDigest ?? 'missing'}' does not match live '${preflight.conflictPreviewDigest}'`
              }
            ]);
            throw new EpicExportAuthorizationMismatchError(
              'expectedConflictPreviewDigest',
              preflight.conflictPreviewDigest,
              input.expectedConflictPreviewDigest ?? '',
              runId
            );
          }

          const hasConflicts = (preflight.stalenessReport?.conflictedCount ?? 0) > 0;
          if (hasConflicts && !acknowledgeExternalConflicts) {
            const blockers: EpicExportBlocker[] = [
              {
                code: 'CONFLICT_ACKNOWLEDGMENT_REQUIRED',
                message:
                  'acknowledgeExternalConflicts=true is required to overwrite externally edited or conflicted GitHub issues'
              }
            ];
            await recordBlockedRun(blockers);
            throw new EpicExportBlockedError(preflight.candidate.id, blockers, runId);
          }
        }

        if (preflight.blockers.length > 0 || !preflight.baseline) {
          const effectiveBlockers: EpicExportBlocker[] =
            preflight.blockers.length > 0
              ? preflight.blockers
              : [
                  {
                    code: 'HANDOFF_PACKAGE_BLOCKED',
                    message: 'Approved requirements baseline is missing'
                  }
                ];
          await recordBlockedRun(effectiveBlockers);
          throw new EpicExportBlockedError(preflight.candidate.id, effectiveBlockers, runId);
        }

        const currentMappings = new Map<string, BacklogExportMapping>(
          preflight.existingMappings.map((m) => [m.storyId, m])
        );
        const stalenessByStoryId = new Map(
          (preflight.stalenessReport?.stories ?? []).map((s) => [s.storyId, s])
        );

        const buildLineage = (params: {
          readonly storyId: string;
          readonly storyContentHash: string;
          readonly renderedContentHash: string;
          readonly remoteContentSha256?: string;
          readonly exportMarker: string;
          readonly isFinalIntegrationStory: boolean;
        }): EpicExportMappingLineage => ({
          candidateId: preflight.candidate.id,
          candidateVersion: preflight.candidate.candidateVersion,
          candidateDigest: preflight.candidateDigest,
          handoffPackageDigest: preflight.assembled.packageDigest,
          ...(preflight.targetCommitSha ? { targetCommitSha: preflight.targetCommitSha } : {}),
          ...(preflight.seedEvidenceId && preflight.seedEvidenceDigest
            ? {
                seedEvidenceId: preflight.seedEvidenceId,
                seedEvidenceDigest: preflight.seedEvidenceDigest
              }
            : {}),
          ...(preflight.live.architecturePolicy?.id
            ? { policyRevisionId: preflight.live.architecturePolicy.id }
            : {}),
          ...(preflight.live.effectivePolicyDigest
            ? { effectivePolicyDigest: preflight.live.effectivePolicyDigest }
            : {}),
          ...(preflight.live.architectureFoundation?.id
            ? { architectureFoundationRevisionId: preflight.live.architectureFoundation.id }
            : {}),
          ...(preflight.live.architectureFoundation?.foundationContentDigest
            ? {
                architectureFoundationContentDigest:
                  preflight.live.architectureFoundation.foundationContentDigest
              }
            : {}),
          ...(preflight.live.visualIntentContract?.id
            ? { visualIntentContractRevisionId: preflight.live.visualIntentContract.id }
            : {}),
          ...(preflight.live.visualIntentContract?.contractContentDigest
            ? {
                visualIntentContractDigest:
                  preflight.live.visualIntentContract.contractContentDigest
              }
            : {}),
          ...(preflight.externalLocators.length > 0
            ? {
                designAssetRefs: preflight.externalLocators.map((loc) => ({
                  designArtifactId: loc.designArtifactId,
                  designRevisionId: loc.designRevisionId,
                  assetRelativePath: loc.assetRelativePath,
                  contentHash: loc.expectedContentHash,
                  locatorRef: formatExternalDesignLocatorRef(loc.target)
                }))
              }
            : {}),
          storyContentHash: params.storyContentHash,
          renderedContentHash: params.renderedContentHash,
          ...(params.remoteContentSha256 !== undefined
            ? { remoteContentSha256: params.remoteContentSha256 }
            : {}),
          exportMarker: params.exportMarker,
          isFinalIntegrationStory: params.isFinalIntegrationStory
        });

        const itemResults: EpicExportStoryItemResult[] = [];

        for (const ordered of preflight.orderedStories) {
          const { story, isFinal, prereqIds } = ordered;
          const exportMarker = buildStableExportMarker({
            productId: preflight.candidate.productId,
            initiativeId: preflight.candidate.initiativeId,
            storyId: story.id
          });

          const missingPrereqs = prereqIds.filter((pid) => !currentMappings.has(pid));
          if (missingPrereqs.length > 0) {
            itemResults.push({
              storyId: story.id,
              isFinalIntegrationStory: isFinal,
              status: 'blocked-unmapped-prereq',
              stalenessClassification:
                stalenessByStoryId.get(story.id)?.classification ?? 'UNEXPORTED',
              exportMarker,
              retryable: true,
              reason: `Missing mapped prerequisite(s): ${missingPrereqs.join(', ')}`
            });
            continue;
          }

          const executeWithStoryLock = this.repository.withBacklogExportLock
            ? (fn: () => Promise<void>) =>
                this.repository.withBacklogExportLock!(
                  {
                    provider: preflight.gateway.providerId,
                    externalContainer: preflight.targetContainer,
                    storyId: story.id,
                    scope: preflight.scope
                  },
                  fn
                )
            : (fn: () => Promise<void>) => fn();

          await executeWithStoryLock(async () => {
            const existingMapping = currentMappings.get(story.id);
            const nextVersion = (existingMapping?.exportVersion ?? 0) + 1;
            const renderInput = preflight.buildRenderInput(
              ordered,
              currentMappings,
              existingMapping ? nextVersion : 1
            );
            const renderedPreview = renderSdlcGitHubIssue(renderInput, {
              mode: 'executable',
              targetContainer: preflight.targetContainer
            });
            const prereqRefs: BacklogExportPrerequisiteRef[] = prereqIds.map((pid) => ({
              storyId: createStoryId(pid),
              externalWorkItemId: currentMappings.get(pid)?.externalWorkItemId,
              externalContainer: currentMappings.get(pid)?.externalContainer
            }));
            const prereqVersions: Record<string, number> = {};
            for (const pid of prereqIds) {
              const pm = currentMappings.get(pid);
              if (pm) prereqVersions[pid] = pm.exportVersion;
            }

            const payload: BacklogExportPayload = {
              story,
              baseline: preflight.baseline!,
              requirements: preflight.live.requirementRevisions,
              policyConstraints: preflight.policyConstraints,
              engineeringDecisions: preflight.engineeringDecisions,
              contentHash: renderInput.storyContentHash,
              targetContainer: preflight.targetContainer,
              prerequisites: prereqRefs,
              exportVersion: existingMapping ? nextVersion : 1,
              history: existingMapping?.history ?? [],
              sdlcContext: renderInput.sdlcContext
            };

            if (!existingMapping) {
              // Check remote marker first to avoid duplicate creation
              const remoteMatch = preflight.gateway.findWorkItemByMarker
                ? await preflight.gateway.findWorkItemByMarker({
                    targetContainer: preflight.targetContainer,
                    exportMarker,
                    storyId: story.id,
                    baselineId: preflight.baseline!.id,
                    credentials: input.credentials
                  })
                : undefined;

              if (remoteMatch) {
                const bodyWithoutProv = stripSdlcProvenanceComment(remoteMatch.body);
                const parsedProv = remoteMatch.parsedProvenance;
                const rawParsedRenderedHash =
                  typeof parsedProv?.renderedContentHash === 'string'
                    ? parsedProv.renderedContentHash.trim()
                    : undefined;
                const parsedRenderedHash =
                  rawParsedRenderedHash && /^[a-f0-9]{64}$/i.test(rawParsedRenderedHash)
                    ? rawParsedRenderedHash
                    : undefined;
                const observedDigest = parsedProv
                  ? computeRenderedSdlcIssueDigest({
                      rendererVersion: SDLC_ISSUE_RENDERER_VERSION,
                      storyId: String(parsedProv.storyId ?? story.id),
                      targetContainer: String(
                        parsedProv.targetContainer ?? preflight.targetContainer
                      ),
                      title: remoteMatch.title,
                      canonicalBodyWithoutHash: bodyWithoutProv
                    })
                  : undefined;
                const isCleanRemote = Boolean(
                  parsedProv && parsedRenderedHash && observedDigest === parsedRenderedHash
                );
                const unverifiedSentinelHash = sha256Hex(
                  `unverified-remote-provenance:${remoteMatch.externalWorkItemId}`
                );

                const reconciledMapping = createBacklogExportMapping({
                  id: createBacklogExportMappingId(`map-${randomUUID()}`),
                  storyId: story.id,
                  storyVersion: story.version ?? 1,
                  exportVersion: 1,
                  exportContentHashVersion: 4,
                  baselineId: preflight.baseline!.id,
                  requirementRevisionIds: story.requirementRevisionIds,
                  policyConstraintRevisionIds: story.policyConstraintRevisionIds,
                  prerequisiteExportVersions: prereqVersions,
                  provider: preflight.gateway.providerId,
                  externalContainer: preflight.targetContainer,
                  externalWorkItemId: remoteMatch.externalWorkItemId,
                  externalUrl: remoteMatch.externalUrl,
                  exportContentHash: parsedRenderedHash ?? unverifiedSentinelHash,
                  exportedAt: authorizedAt,
                  exportedBy: input.actor.id,
                  scope: preflight.scope,
                  targetRepositoryId: preflight.targetRepositoryId,
                  epicExportLineage: buildLineage({
                    storyId: story.id,
                    storyContentHash: renderInput.storyContentHash,
                    renderedContentHash: parsedRenderedHash ?? '',
                    remoteContentSha256: isCleanRemote
                      ? remoteMatch.remoteContentSha256
                      : undefined,
                    exportMarker,
                    isFinalIntegrationStory: isFinal
                  })
                });
                await this.repository.saveBacklogExportMapping(reconciledMapping);
                currentMappings.set(story.id, reconciledMapping);

                if (!isCleanRemote) {
                  if (operationMode === 'authorized-update' && acknowledgeExternalConflicts) {
                    try {
                      const updated = await preflight.gateway.updateWorkItem({
                        targetContainer: preflight.targetContainer,
                        payload,
                        existingMapping: reconciledMapping,
                        credentials: input.credentials
                      });
                      const historyEntry: BacklogExportHistoryEntry = {
                        exportVersion: reconciledMapping.exportVersion,
                        baselineId: reconciledMapping.baselineId,
                        storyVersion: reconciledMapping.storyVersion,
                        requirementRevisionIds: reconciledMapping.requirementRevisionIds,
                        policyConstraintRevisionIds: reconciledMapping.policyConstraintRevisionIds,
                        exportContentHash: reconciledMapping.exportContentHash,
                        exportContentHashVersion: 4,
                        prerequisiteExportVersions: reconciledMapping.prerequisiteExportVersions,
                        exportedAt: reconciledMapping.exportedAt,
                        exportedBy: reconciledMapping.exportedBy,
                        externalWorkItemId: reconciledMapping.externalWorkItemId,
                        externalUrl: reconciledMapping.externalUrl,
                        updateRationale: input.updateRationale,
                        epicExportLineage: reconciledMapping.epicExportLineage
                      };
                      const updatedMapping = createBacklogExportMapping({
                        ...reconciledMapping,
                        exportVersion: 2,
                        exportContentHash: renderedPreview.renderedContentHash,
                        exportedAt: now(),
                        exportedBy: input.actor.id,
                        history: [historyEntry],
                        epicExportLineage: buildLineage({
                          storyId: story.id,
                          storyContentHash: renderInput.storyContentHash,
                          renderedContentHash: renderedPreview.renderedContentHash,
                          remoteContentSha256: updated.remoteContentSha256,
                          exportMarker,
                          isFinalIntegrationStory: isFinal
                        })
                      });
                      await this.repository.updateBacklogExportMapping(updatedMapping);
                      currentMappings.set(story.id, updatedMapping);
                      itemResults.push({
                        storyId: story.id,
                        isFinalIntegrationStory: isFinal,
                        status: 'updated',
                        stalenessClassification: 'CONFLICTED',
                        externalWorkItemId: updatedMapping.externalWorkItemId,
                        externalUrl: updatedMapping.externalUrl,
                        exportVersion: updatedMapping.exportVersion,
                        exportMarker,
                        renderedContentHash: renderedPreview.renderedContentHash,
                        retryable: false
                      });
                      return;
                    } catch (err) {
                      itemResults.push({
                        storyId: story.id,
                        isFinalIntegrationStory: isFinal,
                        status: 'failed',
                        stalenessClassification: 'CONFLICTED',
                        externalWorkItemId: reconciledMapping.externalWorkItemId,
                        exportMarker,
                        retryable: isRetryableError(err),
                        reason: err instanceof Error ? err.message : String(err)
                      });
                      return;
                    }
                  }

                  itemResults.push({
                    storyId: story.id,
                    isFinalIntegrationStory: isFinal,
                    status: 'skipped-conflicted',
                    stalenessClassification: 'CONFLICTED',
                    externalWorkItemId: reconciledMapping.externalWorkItemId,
                    externalUrl: reconciledMapping.externalUrl,
                    exportVersion: reconciledMapping.exportVersion,
                    exportMarker,
                    retryable: false,
                    reason:
                      'Reconciled remote GitHub issue has external edits or invalid provenance; requires authorized-update with acknowledgeExternalConflicts=true',
                    causes: [
                      {
                        category: 'EXTERNAL_ISSUE_EDITED',
                        message: `External work item '${reconciledMapping.externalWorkItemId}' was edited externally before reconciliation`,
                        entityId: reconciledMapping.externalWorkItemId
                      }
                    ]
                  });
                  return;
                }

                if (parsedRenderedHash === renderedPreview.renderedContentHash) {
                  itemResults.push({
                    storyId: story.id,
                    isFinalIntegrationStory: isFinal,
                    status: 'reconciled',
                    stalenessClassification: 'CURRENT',
                    externalWorkItemId: reconciledMapping.externalWorkItemId,
                    externalUrl: reconciledMapping.externalUrl,
                    exportVersion: reconciledMapping.exportVersion,
                    exportMarker,
                    renderedContentHash: parsedRenderedHash,
                    retryable: false
                  });
                  return;
                }

                itemResults.push({
                  storyId: story.id,
                  isFinalIntegrationStory: isFinal,
                  status: 'skipped-stale',
                  stalenessClassification: 'STALE',
                  externalWorkItemId: reconciledMapping.externalWorkItemId,
                  externalUrl: reconciledMapping.externalUrl,
                  exportVersion: reconciledMapping.exportVersion,
                  exportMarker,
                  renderedContentHash: parsedRenderedHash,
                  retryable: false,
                  reason:
                    'Reconciled remote issue has stale content hash; requires authorized-update'
                });
                return;
              }

              // Create new issue
              try {
                const created = await preflight.gateway.createWorkItem({
                  targetContainer: preflight.targetContainer,
                  payload,
                  credentials: input.credentials
                });
                const newMapping = createBacklogExportMapping({
                  id: createBacklogExportMappingId(`map-${randomUUID()}`),
                  storyId: story.id,
                  storyVersion: story.version ?? 1,
                  exportVersion: 1,
                  exportContentHashVersion: 4,
                  baselineId: preflight.baseline!.id,
                  requirementRevisionIds: story.requirementRevisionIds,
                  policyConstraintRevisionIds: story.policyConstraintRevisionIds,
                  prerequisiteExportVersions: prereqVersions,
                  provider: preflight.gateway.providerId,
                  externalContainer: preflight.targetContainer,
                  externalWorkItemId: created.externalWorkItemId,
                  externalUrl: created.externalUrl,
                  exportContentHash: renderedPreview.renderedContentHash,
                  exportedAt: now(),
                  exportedBy: input.actor.id,
                  scope: preflight.scope,
                  targetRepositoryId: preflight.targetRepositoryId,
                  epicExportLineage: buildLineage({
                    storyId: story.id,
                    storyContentHash: renderInput.storyContentHash,
                    renderedContentHash: renderedPreview.renderedContentHash,
                    remoteContentSha256: created.remoteContentSha256,
                    exportMarker,
                    isFinalIntegrationStory: isFinal
                  })
                });
                await this.repository.saveBacklogExportMapping(newMapping);
                currentMappings.set(story.id, newMapping);
                itemResults.push({
                  storyId: story.id,
                  isFinalIntegrationStory: isFinal,
                  status: 'created',
                  stalenessClassification: 'CURRENT',
                  externalWorkItemId: newMapping.externalWorkItemId,
                  externalUrl: newMapping.externalUrl,
                  exportVersion: newMapping.exportVersion,
                  exportMarker,
                  renderedContentHash: renderedPreview.renderedContentHash,
                  retryable: false
                });
              } catch (err) {
                if (err instanceof RealBacklogMutationForbiddenError) throw err;
                itemResults.push({
                  storyId: story.id,
                  isFinalIntegrationStory: isFinal,
                  status: 'failed',
                  stalenessClassification: 'UNEXPORTED',
                  exportMarker,
                  retryable: isRetryableError(err),
                  reason: err instanceof Error ? err.message : String(err)
                });
              }
              return;
            }

            // Existing local mapping
            const staleness = stalenessByStoryId.get(story.id);
            const classification = staleness?.classification ?? 'CURRENT';
            if (
              classification === 'CURRENT' &&
              existingMapping.exportContentHash === renderedPreview.renderedContentHash
            ) {
              itemResults.push({
                storyId: story.id,
                isFinalIntegrationStory: isFinal,
                status: 'unchanged',
                stalenessClassification: 'CURRENT',
                externalWorkItemId: existingMapping.externalWorkItemId,
                externalUrl: existingMapping.externalUrl,
                exportVersion: existingMapping.exportVersion,
                exportMarker,
                renderedContentHash: existingMapping.exportContentHash,
                retryable: false
              });
              return;
            }

            if (
              classification === 'CONFLICTED' &&
              (operationMode !== 'authorized-update' || !acknowledgeExternalConflicts)
            ) {
              itemResults.push({
                storyId: story.id,
                isFinalIntegrationStory: isFinal,
                status: 'skipped-conflicted',
                stalenessClassification: 'CONFLICTED',
                externalWorkItemId: existingMapping.externalWorkItemId,
                externalUrl: existingMapping.externalUrl,
                exportVersion: existingMapping.exportVersion,
                exportMarker,
                retryable: false,
                reason:
                  'External GitHub issue is conflicted; requires authorized-update with acknowledgeExternalConflicts=true',
                causes: staleness?.causes
              });
              return;
            }

            if (
              (classification === 'STALE' || classification === 'IMPACTED') &&
              operationMode !== 'authorized-update'
            ) {
              itemResults.push({
                storyId: story.id,
                isFinalIntegrationStory: isFinal,
                status: 'skipped-stale',
                stalenessClassification: classification,
                externalWorkItemId: existingMapping.externalWorkItemId,
                externalUrl: existingMapping.externalUrl,
                exportVersion: existingMapping.exportVersion,
                exportMarker,
                retryable: false,
                reason: 'Existing exported issue is stale/impacted; requires authorized-update',
                causes: staleness?.causes
              });
              return;
            }

            try {
              const updated = await preflight.gateway.updateWorkItem({
                targetContainer: preflight.targetContainer,
                payload,
                existingMapping,
                credentials: input.credentials
              });
              const historyEntry: BacklogExportHistoryEntry = {
                exportVersion: existingMapping.exportVersion,
                baselineId: existingMapping.baselineId,
                storyVersion: existingMapping.storyVersion,
                requirementRevisionIds: existingMapping.requirementRevisionIds,
                policyConstraintRevisionIds: existingMapping.policyConstraintRevisionIds,
                exportContentHash: existingMapping.exportContentHash,
                exportContentHashVersion: existingMapping.exportContentHashVersion ?? 4,
                prerequisiteExportVersions: existingMapping.prerequisiteExportVersions,
                exportedAt: existingMapping.exportedAt,
                exportedBy: existingMapping.exportedBy,
                externalWorkItemId: existingMapping.externalWorkItemId,
                externalUrl: existingMapping.externalUrl,
                updateRationale: input.updateRationale,
                epicExportLineage: existingMapping.epicExportLineage
              };
              const updatedMapping = createBacklogExportMapping({
                id: existingMapping.id,
                storyId: existingMapping.storyId,
                storyVersion: story.version ?? 1,
                exportVersion: nextVersion,
                exportContentHashVersion: 4,
                baselineId: preflight.baseline!.id,
                requirementRevisionIds: story.requirementRevisionIds,
                policyConstraintRevisionIds: story.policyConstraintRevisionIds,
                prerequisiteExportVersions: prereqVersions,
                provider: existingMapping.provider,
                externalContainer: existingMapping.externalContainer,
                externalWorkItemId: updated.externalWorkItemId,
                externalUrl: updated.externalUrl ?? existingMapping.externalUrl,
                exportContentHash: renderedPreview.renderedContentHash,
                exportedAt: now(),
                exportedBy: input.actor.id,
                history: [...(existingMapping.history ?? []), historyEntry],
                scope: preflight.scope,
                targetRepositoryId: preflight.targetRepositoryId,
                epicExportLineage: buildLineage({
                  storyId: story.id,
                  storyContentHash: renderInput.storyContentHash,
                  renderedContentHash: renderedPreview.renderedContentHash,
                  remoteContentSha256: updated.remoteContentSha256,
                  exportMarker,
                  isFinalIntegrationStory: isFinal
                })
              });
              await this.repository.updateBacklogExportMapping(updatedMapping);
              currentMappings.set(story.id, updatedMapping);
              itemResults.push({
                storyId: story.id,
                isFinalIntegrationStory: isFinal,
                status: 'updated',
                stalenessClassification: classification,
                externalWorkItemId: updatedMapping.externalWorkItemId,
                externalUrl: updatedMapping.externalUrl,
                exportVersion: updatedMapping.exportVersion,
                exportMarker,
                renderedContentHash: renderedPreview.renderedContentHash,
                retryable: false
              });
            } catch (err) {
              if (err instanceof RealBacklogMutationForbiddenError) throw err;
              itemResults.push({
                storyId: story.id,
                isFinalIntegrationStory: isFinal,
                status: 'failed',
                stalenessClassification: classification,
                externalWorkItemId: existingMapping.externalWorkItemId,
                exportMarker,
                retryable: isRetryableError(err),
                reason: err instanceof Error ? err.message : String(err)
              });
            }
          });
        }

        const verifiedStatuses = new Set(['created', 'updated', 'reconciled', 'unchanged']);
        const allRequiredMappingsVerified =
          preflight.orderedStories.length > 0 &&
          preflight.orderedStories.every((o) => {
            const m = currentMappings.get(o.story.id);
            const r = itemResults.find((ir) => ir.storyId === o.story.id);
            return Boolean(m && r && verifiedStatuses.has(r.status));
          });

        const hasFailureOrBlock = itemResults.some(
          (i) =>
            i.status === 'failed' ||
            i.status === 'blocked-unmapped-prereq' ||
            i.status === 'skipped-stale' ||
            i.status === 'skipped-conflicted'
        );
        const hasSuccess = itemResults.some((i) => verifiedStatuses.has(i.status));
        const status = !hasFailureOrBlock ? 'completed' : hasSuccess ? 'partial' : 'failed';

        const run = createEpicExportRun({
          id: runId,
          scope: preflight.scope,
          candidateId: preflight.candidate.id,
          candidateVersion: preflight.candidate.candidateVersion,
          candidateDigest: preflight.candidateDigest,
          handoffPackageDigest: preflight.assembled.packageDigest,
          disclosurePreviewDigest: preflight.disclosurePreviewDigest,
          conflictPreviewDigest: preflight.conflictPreviewDigest,
          operationMode,
          status,
          targetRepositoryId: preflight.targetRepositoryId,
          targetContainer: preflight.targetContainer,
          targetCommitSha: preflight.targetCommitSha,
          seedEvidenceId: preflight.seedEvidenceId,
          seedEvidenceDigest: preflight.seedEvidenceDigest,
          authorizedBy: input.actor.id,
          authorizedAt,
          updateRationale: input.updateRationale,
          acknowledgeExternalConflicts,
          allRequiredMappingsVerified,
          blockers: [],
          items: itemResults
        });

        await this.epicCompilationRepo!.saveEpicExportRun(run);
        return run;
      },
      lockScope
    );
  }
}
