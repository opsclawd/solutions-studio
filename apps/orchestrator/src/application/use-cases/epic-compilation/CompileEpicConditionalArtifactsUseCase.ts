import { createHash, randomUUID } from 'node:crypto';
import YAML from 'yaml';
import {
  classifyConditionalArtifactApplicability,
  computeConditionalArtifactInputDigest,
  createClarificationProposal,
  createClarificationProposalId,
  createEpicConditionalArtifactPlanId,
  createEpicConditionalArtifactPlanRevision,
  createEpicConditionalArtifactPlanRevisionId,
  createFindingId,
  createInitiativeScope,
  createProductScope,
  EpicCompilationCandidateNotFoundError,
  EpicCompilationInvalidStateError,
  evaluateDesignBranchPolicy,
  now as nowInstant,
  validatePrototypeStaticSecurity,
  validatorTypeForArtifactKind,
  type AuthenticatedActor,
  type ConditionalArtifactEntry,
  type ConditionalArtifactKind,
  type ConditionalArtifactPinnedInputs,
  type CrossArtifactValidationReport,
  type EpicCompilationCandidateId,
  type EpicConditionalArtifactPlanRevision,
  type FounderArtifactOverrideInput,
  type GeneratedConditionalArtifactRef,
  type InitiativeId,
  type ProductId,
  type RequirementRevision,
  type RoutedArtifactDiscovery,
  type RoutedArtifactDiscoveryCategory
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type {
  IRequirementsRepository,
  ProjectionRecord
} from '../../ports/persistence/IRequirementsRepository.js';
import type { IGherkinValidatorGateway } from '../../ports/validation/IGherkinValidatorGateway.js';
import type { ProjectBaselineUseCase } from '../ProjectBaselineUseCase.js';
import type { RecordRequirementsDiscoveryUseCase } from '../RecordRequirementsDiscoveryUseCase.js';
import { RepairRetryExhaustionError } from '../GenerateArtifactUseCase.js';
import { SchemaApiCrossValidator } from '../crossValidation/schemaApiCrossValidator.js';
import {
  buildConditionalArtifactPinnedDecisionRefs,
  resolveConditionalArtifactPlanLiveState
} from './resolveConditionalArtifactPlanLiveState.js';

export interface HydratedConditionalArtifactContent {
  readonly artifactKind: ConditionalArtifactKind;
  readonly projectionId: string;
  readonly content: string;
  readonly contentHash: string;
  readonly createdAt: string;
}

export interface CompileEpicConditionalArtifactsOutput {
  readonly planRevision: EpicConditionalArtifactPlanRevision;
  readonly liveReport: {
    readonly exists: boolean;
    readonly isApproved: boolean;
    readonly isStale: boolean;
    readonly staleReasons: readonly string[];
    readonly validationFailureCount: number;
    readonly conflictCount: number;
    readonly unresolvedDiscoveryCount: number;
    readonly externalDesignInvalidCount: number;
    readonly readinessBlockerMessages: readonly string[];
  };
  readonly reusedExisting: boolean;
  readonly newDiscoveriesCount: number;
  readonly hydratedArtifacts: readonly HydratedConditionalArtifactContent[];
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function parseOpenApiContent(content: string): Record<string, unknown> | undefined {
  const trimmed = content.trim();
  const fenced = trimmed.match(/```(?:json|yaml|yml)?\r?\n([\s\S]*?)\r?\n```/i);
  const body = fenced ? fenced[1].trim() : trimmed;
  try {
    const parsed = JSON.parse(body) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fall through to YAML parse
  }
  try {
    const parsed = YAML.parse(body) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export async function hydrateConditionalArtifactContents(
  plan: EpicConditionalArtifactPlanRevision,
  requirementsRepo: IRequirementsRepository
): Promise<readonly HydratedConditionalArtifactContent[]> {
  const scope = createInitiativeScope(plan.productId, plan.initiativeId);
  const projections = await requirementsRepo.listProjectionRecords(
    plan.pinnedInputs.approvedBaselineId,
    scope
  );
  const byId = new Map(projections.map((p) => [p.id, p]));
  const hydrated: HydratedConditionalArtifactContent[] = [];
  for (const entry of plan.entries) {
    const projId = entry.generatedArtifact?.projectionId;
    if (!projId) continue;
    const rec = byId.get(projId);
    if (!rec) continue;
    hydrated.push({
      artifactKind: entry.artifactKind,
      projectionId: rec.id,
      content: rec.content,
      contentHash: sha256(rec.content),
      createdAt: rec.createdAt
    });
  }
  return hydrated;
}

const GENERATION_ORDER: readonly ConditionalArtifactKind[] = [
  'process-diagram',
  'state-diagram',
  'sql-schema',
  'openapi',
  'prototype'
];

export class CompileEpicConditionalArtifactsUseCase {
  private readonly crossValidator = new SchemaApiCrossValidator();

  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly projectBaselineUseCase: ProjectBaselineUseCase,
    private readonly authz: IAuthorizationPolicy,
    private readonly recordDiscoveryUseCase?: RecordRequirementsDiscoveryUseCase,
    private readonly gherkinValidatorGateway?: IGherkinValidatorGateway
  ) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly actor: AuthenticatedActor;
    readonly forceRecompile?: boolean;
    readonly overrides?: readonly FounderArtifactOverrideInput[];
  }): Promise<CompileEpicConditionalArtifactsOutput> {
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const manifest = candidate.inputManifest;
    const baselineId = manifest.approvedBaselineId;
    const baselineDigest = manifest.approvedBaselineDigest;
    if (!baselineId || !baselineDigest) {
      throw new EpicCompilationInvalidStateError(
        `Candidate '${candidate.id}' requires an approved baseline before compiling conditional artifacts`
      );
    }

    const scope = createInitiativeScope(candidate.productId, candidate.initiativeId);
    const baseline = await this.requirementsRepo.getRequirementsBaseline(baselineId, scope);
    if (!baseline) {
      throw new EpicCompilationInvalidStateError(
        `Approved baseline '${baselineId}' not found for candidate '${candidate.id}'`
      );
    }

    const requirementRevisions: RequirementRevision[] = [];
    for (const revId of baseline.requirementRevisions) {
      const rev = await this.requirementsRepo.getRequirementRevision(revId, scope);
      if (rev) requirementRevisions.push(rev);
    }

    const [decisions, policyIds, latestSpec, latestSharedDesign, latestVisualContract] =
      await Promise.all([
        this.requirementsRepo.listEngineeringDecisions({ scope }),
        this.requirementsRepo.listPolicyConstraintIds(scope),
        this.epicCompilationRepo.getLatestBehavioralSpecRevision(candidate.id, candidate.productId),
        this.epicCompilationRepo.getLatestSharedSolutionDesignRevision(
          candidate.id,
          candidate.productId
        ),
        this.epicCompilationRepo.getLatestVisualIntentContractRevision(
          candidate.id,
          candidate.productId
        )
      ]);

    const pinnedDecisionRefs = buildConditionalArtifactPinnedDecisionRefs({
      decisions,
      baselinePolicyConstraintRevisions: baseline.policyConstraintRevisions,
      fallbackPolicyIds: policyIds
    });

    let repositorySnapshotId: string | undefined;
    let repositoryCommitSha: string | undefined;
    if (manifest.target.mode === 'registered-execution') {
      const latestSnap = await this.requirementsRepo.getLatestRepositoryContextSnapshot(
        candidate.productId,
        manifest.target.repositoryId
      );
      repositorySnapshotId = latestSnap?.id ?? manifest.target.repositorySnapshotId;
      repositoryCommitSha = latestSnap?.commitSha ?? manifest.target.commitSha;
    }

    const pinnedInputs: ConditionalArtifactPinnedInputs = {
      approvedBaselineId: baseline.id,
      approvedBaselineDigest: baselineDigest,
      pinnedDecisionRefs,
      ...(latestSpec
        ? {
            behavioralSpecRevisionId: latestSpec.id,
            behavioralSpecDigest: latestSpec.specContentDigest
          }
        : {}),
      ...(latestSharedDesign
        ? {
            sharedSolutionDesignRevisionId: latestSharedDesign.id,
            sharedSolutionDesignDigest: latestSharedDesign.contentDigest
          }
        : {}),
      ...(latestVisualContract
        ? {
            visualIntentContractRevisionId: latestVisualContract.id,
            visualIntentContractDigest: latestVisualContract.contractContentDigest
          }
        : {}),
      designBranchMode: manifest.designBranch.mode,
      designRequired: manifest.designBranch.required,
      ...(repositorySnapshotId
        ? {
            repositorySnapshotId: repositorySnapshotId as NonNullable<
              ConditionalArtifactPinnedInputs['repositorySnapshotId']
            >
          }
        : {}),
      ...(repositoryCommitSha ? { repositoryCommitSha } : {})
    };

    const existingRevisions = await this.epicCompilationRepo.listConditionalArtifactPlanRevisions(
      candidate.id,
      candidate.productId
    );
    const latestExisting = existingRevisions[0];
    const targetInputDigest = computeConditionalArtifactInputDigest(pinnedInputs);

    if (
      !input.forceRecompile &&
      (!input.overrides || input.overrides.length === 0) &&
      latestExisting &&
      latestExisting.status !== 'SUPERSEDED' &&
      latestExisting.inputDigest === targetInputDigest
    ) {
      const liveState = await resolveConditionalArtifactPlanLiveState({
        candidate,
        plan: latestExisting,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo
      });
      if (!liveState.staleness.isStale) {
        const hydratedArtifacts = await hydrateConditionalArtifactContents(
          latestExisting,
          this.requirementsRepo
        );
        return {
          planRevision: latestExisting,
          liveReport: {
            exists: true,
            isApproved: latestExisting.status === 'APPROVED',
            isStale: false,
            staleReasons: [],
            validationFailureCount: liveState.readiness.validationFailureCount,
            conflictCount: liveState.readiness.conflictCount,
            unresolvedDiscoveryCount: liveState.readiness.unresolvedDiscoveryCount,
            externalDesignInvalidCount: liveState.readiness.externalDesignInvalidCount,
            readinessBlockerMessages: liveState.readiness.blockers
          },
          reusedExisting: true,
          newDiscoveriesCount: 0,
          hydratedArtifacts
        };
      }
    }

    // Validate external visual intent contract references if present
    const missingScreenRefs: string[] = [];
    const invalidAssetRefs: string[] = [];
    const externalConflictSummaries: string[] = [];
    let externalValidationStatus: 'passed' | 'failed' | 'not-applicable' = 'not-applicable';

    if (latestVisualContract && latestVisualContract.applicability === 'applicable') {
      const validHashes = new Set<string>();
      if (latestVisualContract.pinnedInputs.productDesignSystem?.revisionId) {
        const rev = await this.requirementsRepo.getDesignArtifactRevision(
          latestVisualContract.pinnedInputs.productDesignSystem.revisionId,
          createProductScope(candidate.productId)
        );
        if (!rev) {
          invalidAssetRefs.push(
            `product-design-system:${latestVisualContract.pinnedInputs.productDesignSystem.revisionId}`
          );
        } else {
          validHashes.add(rev.manifestDigest);
          for (const a of rev.assets) validHashes.add(a.contentHash);
        }
      }
      if (latestVisualContract.pinnedInputs.initiativeDesignPackage?.revisionId) {
        const rev = await this.requirementsRepo.getDesignArtifactRevision(
          latestVisualContract.pinnedInputs.initiativeDesignPackage.revisionId,
          scope
        );
        if (!rev) {
          invalidAssetRefs.push(
            `initiative-design-package:${latestVisualContract.pinnedInputs.initiativeDesignPackage.revisionId}`
          );
        } else {
          validHashes.add(rev.manifestDigest);
          for (const a of rev.assets) validHashes.add(a.contentHash);
        }
      }

      if (latestVisualContract.screens.length === 0) {
        missingScreenRefs.push('visual-intent-contract:no-screens');
      } else {
        for (const screen of latestVisualContract.screens) {
          if (!screen.screenId.trim()) {
            missingScreenRefs.push('empty-screen-id');
          }
          if (validHashes.size > 0) {
            for (const ref of screen.sourceReferences) {
              if (ref.evidenceKind === 'founder-confirmed-observation') {
                continue;
              }
              if (ref.contentHash && !validHashes.has(ref.contentHash)) {
                invalidAssetRefs.push(`${screen.screenId}:${ref.contentHash}`);
              }
            }
          }
          for (const st of screen.states) {
            if (st.coverageStatus === 'missing') {
              externalConflictSummaries.push(
                `Screen '${screen.screenId}' is missing required state '${st.stateLabel}'`
              );
            }
          }
        }
      }

      for (const dev of latestVisualContract.deviationsAndUnknowns) {
        if (dev.resolutionStatus === 'unresolved') {
          externalConflictSummaries.push(`Unresolved visual deviation: ${dev.description}`);
        }
      }
      for (const claim of latestVisualContract.reconciliationSummary.unverifiedVisualClaims) {
        externalConflictSummaries.push(`Unverified visual claim: ${claim}`);
      }

      externalValidationStatus =
        missingScreenRefs.length === 0 &&
        invalidAssetRefs.length === 0 &&
        externalConflictSummaries.length === 0
          ? 'passed'
          : 'failed';
    }

    // Merge prior founder overrides with newly requested overrides
    const mergedOverrideMap = new Map<ConditionalArtifactKind, FounderArtifactOverrideInput>();
    if (latestExisting) {
      for (const entry of latestExisting.entries) {
        if (entry.founderOverride) {
          mergedOverrideMap.set(entry.artifactKind, {
            artifactKind: entry.artifactKind,
            decision: entry.founderOverride.decision,
            rationale: entry.founderOverride.rationale,
            actorId: entry.founderOverride.actorId,
            overriddenAt: entry.founderOverride.overriddenAt
          });
        }
      }
    }
    for (const override of input.overrides ?? []) {
      mergedOverrideMap.set(override.artifactKind, override);
    }

    const classified = classifyConditionalArtifactApplicability({
      requirementTexts: requirementRevisions.map((r) => ({
        revisionId: r.id,
        text: r.statement
      })),
      behavioralSpec: latestSpec,
      sharedSolutionDesign: latestSharedDesign,
      visualIntentContract: latestVisualContract,
      designBranch: manifest.designBranch,
      externalDesignValid: externalValidationStatus === 'passed',
      overrides: Array.from(mergedOverrideMap.values())
    });

    const classifiedByKind = new Map(classified.map((c) => [c.artifactKind, c]));
    const generatedMap = new Map<ConditionalArtifactKind, GeneratedConditionalArtifactRef>();
    const projectionRecordMap = new Map<ConditionalArtifactKind, ProjectionRecord>();
    const prototypeSecurityViolations: string[] = [];
    let prototypeSecurityStatus: 'passed' | 'failed' | 'not-applicable' = 'not-applicable';

    const deferPrototypeForInvalidExternalDesign =
      evaluateDesignBranchPolicy(manifest.designBranch).isDesignActive &&
      Boolean(latestVisualContract) &&
      latestVisualContract!.applicability === 'applicable' &&
      externalValidationStatus === 'failed';

    let sqlSchemaProjectionId: string | undefined;

    for (const kind of GENERATION_ORDER) {
      const entry = classifiedByKind.get(kind);
      if (!entry || entry.applicability !== 'applicable') continue;
      if (kind === 'prototype' && deferPrototypeForInvalidExternalDesign) continue;

      const validatorType = validatorTypeForArtifactKind(kind);
      try {
        const result = await this.projectBaselineUseCase.project({
          baselineId: baseline.id,
          artifactType: kind,
          scope,
          autoRecordDiscoveries: false,
          ...(kind === 'openapi' && sqlSchemaProjectionId ? { sqlSchemaProjectionId } : {})
        });

        const attemptCount = Math.max(1, result.repairHistory.length);
        const repairsNeeded = Math.max(0, result.repairHistory.length - 1);
        const allProjs = await this.requirementsRepo.listProjectionRecords(baseline.id, scope);
        const projRec = allProjs.find((p) => p.id === result.projectionId);
        if (!projRec) {
          generatedMap.set(kind, {
            validatorType,
            validationStatus: 'invalid',
            repairsNeeded,
            attemptCount,
            validationErrors: [`Generated projection '${result.projectionId}' was not persisted`]
          });
          continue;
        }

        projectionRecordMap.set(kind, projRec);
        if (kind === 'sql-schema') {
          sqlSchemaProjectionId = projRec.id;
        }

        const validationErrors: string[] = [];
        let validationStatus: 'valid' | 'invalid' = 'valid';

        if (kind === 'prototype') {
          const sec = validatePrototypeStaticSecurity(projRec.content);
          if (!sec.passed) {
            prototypeSecurityStatus = 'failed';
            prototypeSecurityViolations.push(...sec.violations);
            validationStatus = 'invalid';
            validationErrors.push(...sec.violations);
          } else {
            prototypeSecurityStatus = 'passed';
          }
        }

        const meta = projRec.metadata;
        const declaredProv = meta?.declaredProvenance;
        const declaredBaselineId = (declaredProv?.baselineId ??
          projRec.baselineId ??
          baseline.id) as ConditionalArtifactPinnedInputs['approvedBaselineId'];
        const declaredRequirementRevisionIds = (declaredProv?.requirementRevisionIds ??
          projRec.requirementRevisionIds ??
          baseline.requirementRevisions) as unknown as NonNullable<
          GeneratedConditionalArtifactRef['declaredRequirementRevisionIds']
        >;
        const declaredEngineeringDecisionIds =
          declaredProv?.engineeringDecisionIds ?? projRec.engineeringDecisionIds;
        const declaredPolicyConstraintRevisionIds =
          declaredProv?.policyConstraintRevisionIds ?? projRec.policyConstraintRevisionIds;

        generatedMap.set(kind, {
          projectionId: projRec.id,
          contentHash: sha256(projRec.content),
          validatorType,
          validationStatus,
          repairsNeeded,
          attemptCount,
          declaredBaselineId,
          declaredRequirementRevisionIds,
          ...(declaredEngineeringDecisionIds ? { declaredEngineeringDecisionIds } : {}),
          ...(declaredPolicyConstraintRevisionIds ? { declaredPolicyConstraintRevisionIds } : {}),
          validationErrors
        });
      } catch (err) {
        const isExhausted =
          err instanceof RepairRetryExhaustionError ||
          (err instanceof Error && err.name === 'RepairRetryExhaustionError');
        const message = err instanceof Error ? err.message : String(err);
        const attempts =
          isExhausted && 'attempts' in (err as { attempts?: number })
            ? Number((err as { attempts?: number }).attempts ?? 1)
            : 1;
        generatedMap.set(kind, {
          validatorType,
          validationStatus: isExhausted ? 'repair-exhausted' : 'invalid',
          repairsNeeded: isExhausted ? Math.max(0, attempts - 1) : 0,
          attemptCount: Math.max(1, attempts),
          validationErrors: [message]
        });
      }
    }

    // Cross-artifact validation: Schema <-> OpenAPI
    let schemaApiCrossValidation: CrossArtifactValidationReport['schemaApiCrossValidation'] = {
      status: 'not-applicable',
      findingSummaries: []
    };
    const sqlRec = projectionRecordMap.get('sql-schema');
    const openApiRec = projectionRecordMap.get('openapi');
    const sqlGen = generatedMap.get('sql-schema');
    const openApiGen = generatedMap.get('openapi');
    if (
      sqlRec &&
      openApiRec &&
      sqlGen?.validationStatus === 'valid' &&
      openApiGen?.validationStatus === 'valid'
    ) {
      const openApiDoc = parseOpenApiContent(openApiRec.content);
      if (!openApiDoc) {
        schemaApiCrossValidation = {
          status: 'failed',
          sqlProjectionId: sqlRec.id,
          openApiProjectionId: openApiRec.id,
          findingSummaries: ['Failed to parse OpenAPI projection content for cross-validation']
        };
      } else {
        const findings = this.crossValidator.validate({
          openApiDoc,
          sqlSchemaContent: sqlRec.content,
          baseline,
          openApiProjectionId: openApiRec.id,
          sqlSchemaProjectionId: sqlRec.id
        });
        schemaApiCrossValidation = {
          status: findings.length === 0 ? 'passed' : 'failed',
          sqlProjectionId: sqlRec.id,
          openApiProjectionId: openApiRec.id,
          findingSummaries: findings.map(
            (f) => f.impact ?? f.rationale ?? 'Schema/API cross-validation conflict'
          )
        };
      }
    }

    // Shared solution design contract alignment
    const checkedContractIds: string[] = [];
    const contractConflictSummaries: string[] = [];
    if (latestSharedDesign) {
      for (const contract of latestSharedDesign.integrationContracts) {
        checkedContractIds.push(contract.contractKey);
        if (contract.compatibilityStatus === 'incompatible-with-existing-contract') {
          contractConflictSummaries.push(
            `Integration contract '${contract.contractKey}' (${contract.kind}) is incompatible with existing contract: ${contract.contractSummary}`
          );
        }
      }
      for (const div of latestSharedDesign.uiDesignConstraints.divergences) {
        if (div.resolutionStatus === 'open') {
          contractConflictSummaries.push(
            `Open UI design divergence '${div.divergenceKey}': ${div.summary}`
          );
        }
      }
    }
    const sharedDesignContractAlignment: CrossArtifactValidationReport['sharedDesignContractAlignment'] =
      checkedContractIds.length > 0 || contractConflictSummaries.length > 0
        ? {
            status: contractConflictSummaries.length === 0 ? 'passed' : 'failed',
            checkedContractIds,
            conflictSummaries: contractConflictSummaries
          }
        : {
            status: 'not-applicable',
            checkedContractIds: [],
            conflictSummaries: []
          };

    // Gherkin scenario validation (if Gherkin Feature blocks are present)
    let gherkinScenarioValidation: CrossArtifactValidationReport['gherkinScenarioValidation'] = {
      status: 'not-applicable',
      errorSummaries: []
    };
    if (this.gherkinValidatorGateway) {
      const gherkinBlocks: string[] = [];
      for (const sec of latestSpec?.sections ?? []) {
        if (/\bFeature:\s+/i.test(sec.summary)) gherkinBlocks.push(sec.summary);
        for (const c of sec.clauses) {
          if (/\bFeature:\s+/i.test(c.statement)) gherkinBlocks.push(c.statement);
        }
      }
      if (gherkinBlocks.length > 0) {
        const gherkinErrors: string[] = [];
        for (const block of gherkinBlocks) {
          const res = await this.gherkinValidatorGateway.validate(block);
          if (!res.isValid) {
            if (res.errorDetails && res.errorDetails.length > 0) {
              gherkinErrors.push(...res.errorDetails.map((d) => d.message));
            } else if (res.errorMessage) {
              gherkinErrors.push(res.errorMessage);
            } else {
              gherkinErrors.push('Invalid Gherkin scenario syntax');
            }
          }
        }
        gherkinScenarioValidation = {
          status: gherkinErrors.length === 0 ? 'passed' : 'failed',
          errorSummaries: gherkinErrors
        };
      }
    }

    const crossArtifactValidation: CrossArtifactValidationReport = {
      schemaApiCrossValidation,
      sharedDesignContractAlignment,
      externalDesignReferenceValidation: {
        status: externalValidationStatus,
        missingScreenRefs,
        invalidAssetRefs,
        unresolvedConflictSummaries: externalConflictSummaries
      },
      prototypeSecurityCheck: {
        status: prototypeSecurityStatus,
        violationSummaries: prototypeSecurityViolations
      },
      gherkinScenarioValidation
    };

    // Single-owner, idempotent discovery routing
    const routedDiscoveries: RoutedArtifactDiscovery[] = [];
    let newDiscoveriesCount = 0;
    const now = nowInstant();
    const existingFindings = await this.requirementsRepo.listCandidateFindings(scope);
    const existingProposals = await this.requirementsRepo.listClarificationProposals(scope);
    const existingFindingIds = new Set(existingFindings.map((f) => f.id));
    const existingProposalIds = new Set(existingProposals.map((p) => p.id));

    const routeDiscovery = async (params: {
      readonly sourceArtifactKind: RoutedArtifactDiscovery['sourceArtifactKind'];
      readonly category: RoutedArtifactDiscoveryCategory;
      readonly canonicalKey: string;
      readonly summary: string;
      readonly question: string;
      readonly originatingProjectionId?: string;
    }) => {
      const hash = sha256(
        `${candidate.id}:${params.sourceArtifactKind}:${params.category}:${params.canonicalKey}`
      ).slice(0, 20);
      const findingId = createFindingId(`find-artifact-${hash}`);
      const proposalId = createClarificationProposalId(`prop-artifact-${hash}`);

      if (!existingFindingIds.has(findingId)) {
        if (this.recordDiscoveryUseCase) {
          await this.recordDiscoveryUseCase.recordFindingDiscovery({
            findingId,
            type: params.category === 'design-behavior-gap' ? 'design-conflict' : 'contradiction',
            discoveredBy: 'artifact-validation',
            rationale: params.summary,
            actorId: input.actor.id,
            baselineId: baseline.id,
            ...(params.originatingProjectionId
              ? { originatingProjectionId: params.originatingProjectionId }
              : {}),
            affectedRequirementRevisions: baseline.requirementRevisions,
            scope
          });
        }
        existingFindingIds.add(findingId);
        newDiscoveriesCount++;
      }

      if (!existingProposalIds.has(proposalId)) {
        const firstEvidence = requirementRevisions[0]?.evidence?.[0] ?? {
          sourceRevisionId: `src-rev-${baseline.id}`,
          locator: `baseline:${baseline.id}`
        };
        const proposal = createClarificationProposal({
          id: proposalId,
          scope,
          inputDigest: targetInputDigest,
          groupKey: sha256(
            `artifact:${candidate.id}:${params.sourceArtifactKind}:${params.category}:${hash}`
          ),
          authorityClass: 'material-product-decision',
          requiresFounderDecision: true,
          findingIds: [findingId],
          affectedRequirementRevisionIds: baseline.requirementRevisions,
          affectedScopeSummary: `Epic '${candidate.id}' conditional artifact validation`,
          question: params.question,
          whyMaterial: params.summary,
          alternatives: [
            {
              id: 'reconcile-requirements-or-design',
              label: 'Reconcile requirements or design decision',
              description:
                'Update requirements, engineering decisions, or design contract and recompile artifacts',
              tradeoffs: ['Blocks artifact plan approval until resolved'],
              ...(params.sourceArtifactKind === 'external-design'
                ? { designAction: 'change-design' as const }
                : {})
            },
            {
              id: 'override-artifact-scope',
              label: 'Apply explicit founder artifact override',
              description:
                'Record an explicit founder override with rationale on the artifact plan',
              tradeoffs: ['Skips or reshapes the affected optional artifact'],
              ...(params.sourceArtifactKind === 'external-design'
                ? { designAction: 'no-design-change' as const }
                : {})
            }
          ],
          recommendedAlternativeId: 'reconcile-requirements-or-design',
          recommendationRationale: params.summary,
          recommendationTradeoffs: ['Preserves deterministic consistency across artifacts'],
          evidence: [firstEvidence],
          establishedFacts: [
            {
              statement: params.summary,
              evidence: [firstEvidence]
            }
          ],
          isDesignRelated: params.sourceArtifactKind === 'external-design',
          ...(params.sourceArtifactKind === 'external-design'
            ? { designResolutionImpact: 'visual-intent' as const }
            : {}),
          createdBy: input.actor.id,
          createdAt: now,
          updatedAt: now
        });
        await this.requirementsRepo.saveClarificationProposal(proposal);
        existingProposalIds.add(proposalId);
      }

      routedDiscoveries.push({
        discoveryKey: `${params.sourceArtifactKind}:${params.category}:${hash}`,
        findingId,
        proposalId,
        sourceArtifactKind: params.sourceArtifactKind,
        category: params.category,
        materiality: 'material',
        summary: params.summary,
        routedAt: now
      });
    };

    for (const summary of schemaApiCrossValidation.findingSummaries) {
      await routeDiscovery({
        sourceArtifactKind: 'cross-artifact',
        category: 'schema-api-conflict',
        canonicalKey: summary,
        summary,
        question: `Resolve SQL schema vs. OpenAPI cross-validation conflict: ${summary}`,
        originatingProjectionId: openApiRec?.id ?? sqlRec?.id
      });
    }

    for (const summary of contractConflictSummaries) {
      await routeDiscovery({
        sourceArtifactKind: 'cross-artifact',
        category: 'shared-design-contract-conflict',
        canonicalKey: summary,
        summary,
        question: `Resolve shared solution design contract conflict: ${summary}`
      });
    }

    if (externalValidationStatus === 'failed') {
      const extSummary = [
        ...missingScreenRefs.map((s) => `Missing screen ref: ${s}`),
        ...invalidAssetRefs.map((a) => `Invalid asset ref: ${a}`),
        ...externalConflictSummaries
      ].join('; ');
      await routeDiscovery({
        sourceArtifactKind: 'external-design',
        category: 'design-behavior-gap',
        canonicalKey: extSummary,
        summary: extSummary,
        question: `Resolve external visual intent contract gap/conflict: ${extSummary}`
      });
    }

    for (const [kind, gen] of generatedMap.entries()) {
      if (gen.validationStatus !== 'valid') {
        const summary = `Artifact '${kind}' failed validation (${gen.validationStatus}): ${gen.validationErrors.join('; ')}`;
        await routeDiscovery({
          sourceArtifactKind: kind,
          category: 'validation-failure',
          canonicalKey: `${kind}:${gen.validationStatus}:${gen.validationErrors.join('|')}`,
          summary,
          question: `Resolve validation failure for '${kind}': ${gen.validationErrors.join('; ')}`,
          originatingProjectionId: gen.projectionId
        });
      }
    }

    const entries: ConditionalArtifactEntry[] = classified.map((c) => {
      const gen = generatedMap.get(c.artifactKind);
      return {
        ...c,
        ...(gen ? { generatedArtifact: gen } : {})
      };
    });

    const hasFailuresOrDiscoveries =
      routedDiscoveries.length > 0 ||
      Array.from(generatedMap.values()).some((g) => g.validationStatus !== 'valid') ||
      schemaApiCrossValidation.status === 'failed' ||
      sharedDesignContractAlignment.status === 'failed' ||
      externalValidationStatus === 'failed' ||
      prototypeSecurityStatus === 'failed' ||
      gherkinScenarioValidation.status === 'failed';

    const nextRevisionNumber = (latestExisting?.revisionNumber ?? 0) + 1;
    const planId =
      latestExisting?.planId ?? createEpicConditionalArtifactPlanId(`cap-${candidate.id}`);
    const planRevision = createEpicConditionalArtifactPlanRevision({
      id: createEpicConditionalArtifactPlanRevisionId(
        `cap-rev-${candidate.id}-v${nextRevisionNumber}-${randomUUID().slice(0, 8)}`
      ),
      planId,
      productId: candidate.productId,
      initiativeId: candidate.initiativeId,
      candidateId: candidate.id,
      revisionNumber: nextRevisionNumber,
      ...(latestExisting ? { supersedesRevisionId: latestExisting.id } : {}),
      status: hasFailuresOrDiscoveries ? 'PENDING_DECISIONS' : 'READY_FOR_APPROVAL',
      pinnedInputs,
      entries,
      crossArtifactValidation,
      routedDiscoveries,
      createdAt: now,
      createdBy: input.actor.id
    });

    const saved =
      await this.epicCompilationRepo.createConditionalArtifactPlanRevision(planRevision);
    const liveState = await resolveConditionalArtifactPlanLiveState({
      candidate,
      plan: saved,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo
    });
    const hydratedArtifacts = await hydrateConditionalArtifactContents(
      saved,
      this.requirementsRepo
    );

    return {
      planRevision: saved,
      liveReport: {
        exists: true,
        isApproved: false,
        isStale: liveState.staleness.isStale,
        staleReasons: liveState.staleness.reasons,
        validationFailureCount: liveState.readiness.validationFailureCount,
        conflictCount: liveState.readiness.conflictCount,
        unresolvedDiscoveryCount: liveState.readiness.unresolvedDiscoveryCount,
        externalDesignInvalidCount: liveState.readiness.externalDesignInvalidCount,
        readinessBlockerMessages: liveState.readiness.blockers
      },
      reusedExisting: false,
      newDiscoveriesCount,
      hydratedArtifacts
    };
  }
}
