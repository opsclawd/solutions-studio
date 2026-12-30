import {
  createStoryId,
  createRequirementsBaselineId,
  createRequirementRevisionId,
  createPolicyConstraintRevisionId,
  evaluateStoryReadiness,
  type InitiativeScope,
  type RequirementsBaseline,
  type RequirementsBaselineId,
  type Story,
  type StoryId,
  type StoryReadinessPolicy,
  type StoryReadinessReport,
  type StoryReadinessEvaluationContext,
  type RequirementRevision,
  type PolicyConstraintRevision,
  type CandidateFinding,
  type EngineeringDecision
} from '@solutions-studio/domain';
import type {
  IRequirementsRepository,
  StoryRecord
} from '../ports/persistence/IRequirementsRepository.js';
import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchitecturePolicyRepository.js';
import type { ISqlValidatorGateway } from '../ports/validation/ISqlValidatorGateway.js';
import type { IOpenApiValidatorGateway } from '../ports/validation/IOpenApiValidatorGateway.js';
import { UnknownStoryError } from './StoryProjectionErrors.js';
import { mapStoryRecordToDomainStory } from './storyMappers.js';
import { resolveStoryScopeValidationContext } from './resolveStoryScopeValidationContext.js';

export interface EvaluateStoryReadinessInput {
  readonly storyId: string;
  readonly policy?: StoryReadinessPolicy;
  readonly scope?: InitiativeScope;
}

interface SharedBaselineReadinessContext {
  readonly baseline: RequirementsBaseline | undefined;
  readonly candidateFindings: readonly CandidateFinding[];
  readonly engineeringDecisions: readonly EngineeringDecision[];
  readonly sqlProjectionValidation: StoryReadinessEvaluationContext['sqlProjectionValidation'];
  readonly openApiProjectionValidation: StoryReadinessEvaluationContext['openApiProjectionValidation'];
  readonly baselineStoryIds: readonly StoryId[];
  readonly baselineDomainStories: readonly Story[];
  readonly scopeContext: Awaited<ReturnType<typeof resolveStoryScopeValidationContext>>;
  readonly requirementRevCache: Map<string, RequirementRevision | undefined>;
  readonly policyRevCache: Map<string, PolicyConstraintRevision | undefined>;
}

export class EvaluateStoryReadinessUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly sqlValidatorGateway?: ISqlValidatorGateway,
    private readonly openApiValidatorGateway?: IOpenApiValidatorGateway,
    private readonly epicCompilationRepo?: IEpicCompilationRepository,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  private async loadSharedBaselineContext(
    baselineId: RequirementsBaselineId,
    effectiveScope: InitiativeScope | undefined,
    policy?: StoryReadinessPolicy,
    preloadedStories?: readonly StoryRecord[]
  ): Promise<SharedBaselineReadinessContext> {
    const [
      baseline,
      candidateFindings,
      engineeringDecisions,
      projections,
      baselineStories,
      scopeContext
    ] = await Promise.all([
      this.repository.getRequirementsBaseline(baselineId, effectiveScope),
      this.repository.listCandidateFindings(effectiveScope),
      this.repository.listEngineeringDecisions({
        baselineId,
        scope: effectiveScope
      }),
      this.repository.listProjectionRecords(baselineId, effectiveScope),
      preloadedStories
        ? Promise.resolve(preloadedStories)
        : this.repository.listStories(baselineId, effectiveScope),
      resolveStoryScopeValidationContext({
        baselineId,
        scope: effectiveScope,
        epicCompilationRepo: this.epicCompilationRepo,
        architecturePolicyRepo: this.architecturePolicyRepo
      })
    ]);

    // Resolve latest SQL projection deterministically
    const sqlProjections = [...projections.filter((p) => p.artifactType === 'sql-schema')];
    sqlProjections.sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)
    );

    let sqlProjectionValidation: StoryReadinessEvaluationContext['sqlProjectionValidation'];
    if (sqlProjections.length > 0) {
      const latestSql = sqlProjections[0];
      if (this.sqlValidatorGateway) {
        const valRes = await this.sqlValidatorGateway.validate(latestSql.content);
        sqlProjectionValidation = {
          exists: true,
          isValid: valRes.isValid,
          errorMessage: valRes.errorMessage,
          id: latestSql.id
        };
      } else {
        sqlProjectionValidation = {
          exists: true,
          isValid: true,
          id: latestSql.id
        };
      }
    } else {
      sqlProjectionValidation = {
        exists: false,
        isValid: policy?.requireSqlProjection !== true
      };
    }

    // Resolve latest OpenAPI projection deterministically
    const openApiProjections = [...projections.filter((p) => p.artifactType === 'openapi')];
    openApiProjections.sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)
    );

    let openApiProjectionValidation: StoryReadinessEvaluationContext['openApiProjectionValidation'];
    if (openApiProjections.length > 0) {
      const latestOas = openApiProjections[0];
      if (this.openApiValidatorGateway) {
        const valRes = await this.openApiValidatorGateway.validate(latestOas.content);
        openApiProjectionValidation = {
          exists: true,
          isValid: valRes.isValid,
          errorMessage: valRes.errorMessage,
          id: latestOas.id
        };
      } else {
        openApiProjectionValidation = {
          exists: true,
          isValid: true,
          id: latestOas.id
        };
      }
    } else {
      openApiProjectionValidation = {
        exists: false,
        isValid: policy?.requireOpenApiProjection !== true
      };
    }

    return {
      baseline,
      candidateFindings,
      engineeringDecisions,
      sqlProjectionValidation,
      openApiProjectionValidation,
      baselineStoryIds: baselineStories.map((s) => s.id),
      baselineDomainStories: baselineStories.map(mapStoryRecordToDomainStory),
      scopeContext,
      requirementRevCache: new Map(),
      policyRevCache: new Map()
    };
  }

  private async evaluateStoryWithSharedContext(
    storyRecord: StoryRecord,
    shared: SharedBaselineReadinessContext,
    effectiveScope: InitiativeScope | undefined,
    policy?: StoryReadinessPolicy
  ): Promise<StoryReadinessReport> {
    // Reconstruct domain Story entity (conserving richSpecification & normativeContentHash)
    const story: Story = mapStoryRecordToDomainStory(storyRecord);

    // Gather all requirement revisions referenced by story and baseline
    const reqRevIdsToLoad = new Set<string>([
      ...story.requirementRevisionIds,
      ...(shared.baseline?.requirementRevisions ?? [])
    ]);
    for (const sc of story.scenarios) {
      for (const r of sc.requirementRevisionIds) {
        reqRevIdsToLoad.add(r);
      }
    }

    const requirementRevisions: RequirementRevision[] = [];
    for (const rId of reqRevIdsToLoad) {
      if (!shared.requirementRevCache.has(rId)) {
        const rev = await this.repository.getRequirementRevision(
          createRequirementRevisionId(rId),
          effectiveScope
        );
        shared.requirementRevCache.set(rId, rev);
      }
      const cachedRev = shared.requirementRevCache.get(rId);
      if (cachedRev) {
        requirementRevisions.push(cachedRev);
      }
    }

    // Gather all policy constraint revisions referenced by story and baseline
    const polRevIdsToLoad = new Set<string>([
      ...(story.policyConstraintRevisionIds ?? []),
      ...(shared.baseline?.policyConstraintRevisions ?? [])
    ]);
    for (const sc of story.scenarios) {
      for (const p of sc.policyConstraintRevisionIds ?? []) {
        polRevIdsToLoad.add(p);
      }
    }

    const policyConstraintRevisions: PolicyConstraintRevision[] = [];
    for (const pId of polRevIdsToLoad) {
      if (!shared.policyRevCache.has(pId)) {
        const pol = await this.repository.getPolicyConstraintRevision(
          createPolicyConstraintRevisionId(pId),
          effectiveScope
        );
        shared.policyRevCache.set(pId, pol);
      }
      const cachedPol = shared.policyRevCache.get(pId);
      if (cachedPol) {
        policyConstraintRevisions.push(cachedPol);
      }
    }

    const context: StoryReadinessEvaluationContext = {
      story,
      baseline: shared.baseline,
      requirementRevisions,
      policyConstraintRevisions,
      candidateFindings: shared.candidateFindings,
      engineeringDecisions: shared.engineeringDecisions,
      sqlProjectionValidation: shared.sqlProjectionValidation,
      openApiProjectionValidation: shared.openApiProjectionValidation,
      baselineStoryIds: shared.baselineStoryIds,
      baselineStories: shared.baselineDomainStories,
      architecturePolicy: shared.scopeContext.architecturePolicy,
      activePolicyExceptions: shared.scopeContext.appliedPolicyExceptions,
      architectureFoundation: shared.scopeContext.architectureFoundation,
      visualIntentContract: shared.scopeContext.visualIntentContract,
      excludedOperatorSeedTaskIds: shared.scopeContext.excludedOperatorSeedTaskIds,
      nonExecutableDependencyIds: shared.scopeContext.nonExecutableDependencyIds
    };

    return evaluateStoryReadiness(context, policy);
  }

  async execute(input: EvaluateStoryReadinessInput): Promise<StoryReadinessReport> {
    const storyId = createStoryId(input.storyId);
    const storyRecord = await this.repository.getStory(storyId, input.scope);
    if (!storyRecord) {
      throw new UnknownStoryError(input.storyId);
    }

    const effectiveScope = input.scope ?? storyRecord.scope;
    const shared = await this.loadSharedBaselineContext(
      storyRecord.baselineId,
      effectiveScope,
      input.policy
    );
    return this.evaluateStoryWithSharedContext(storyRecord, shared, effectiveScope, input.policy);
  }

  async executeForBaseline(
    baselineIdStr: string,
    policy?: StoryReadinessPolicy,
    scope?: InitiativeScope
  ): Promise<readonly StoryReadinessReport[]> {
    const baselineId = createRequirementsBaselineId(baselineIdStr);
    const stories = await this.repository.listStories(baselineId, scope);
    if (stories.length === 0) {
      return Object.freeze([]);
    }

    // Group by effective scope (in practice all baseline stories share one scope)
    const sharedByScopeKey = new Map<string, SharedBaselineReadinessContext>();
    const reports: StoryReadinessReport[] = [];
    for (const s of stories) {
      const effectiveScope = scope ?? s.scope;
      const scopeKey = effectiveScope
        ? `${effectiveScope.productId}:${effectiveScope.initiativeId}`
        : '__legacy__';
      let shared = sharedByScopeKey.get(scopeKey);
      if (!shared) {
        shared = await this.loadSharedBaselineContext(baselineId, effectiveScope, policy, stories);
        sharedByScopeKey.set(scopeKey, shared);
      }
      const report = await this.evaluateStoryWithSharedContext(s, shared, effectiveScope, policy);
      reports.push(report);
    }
    return Object.freeze(reports);
  }
}
