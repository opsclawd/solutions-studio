import { createHash, randomUUID } from 'node:crypto';
import {
  now,
  EmptyBaselineError,
  createRequirementsBaselineId,
  createRequirementRevisionId,
  createEngineeringDecisionId,
  createFindingId,
  createStoryId,
  createStory,
  createEngineeringDecision,
  createCandidateFinding,
  validateStoryDependencies,
  FINDING_TYPES,
  type RequirementsBaseline,
  type RequirementsBaselineId,
  type RequirementRevision,
  type PolicyConstraintRevision,
  type EngineeringDecision,
  type CandidateFinding,
  type FindingType,
  type RequirementRevisionId,
  type GherkinStepKeyword,
  type InitiativeScope
} from '@solutions-studio/domain';
import type { ProjectionMetadataDto } from '@solutions-studio/contracts';
import type { IGenerationGateway } from '../ports/generation/IGenerationGateway.js';
import type {
  IGherkinValidatorGateway,
  ParsedGherkinDocument
} from '../ports/validation/IGherkinValidatorGateway.js';
import type {
  IRequirementsRepository,
  ProjectionRecord,
  StoryRecord
} from '../ports/persistence/IRequirementsRepository.js';
import type { GenerateArtifactOptions, RepairAttemptRecord } from './GenerateArtifactUseCase.js';
import {
  UnknownRequirementRevisionError,
  UnknownRequirementsBaselineError,
  UnknownPolicyConstraintRevisionError,
  UnknownEngineeringDecisionError
} from './ReconciliationErrors.js';
import { StoryProvenanceValidationError } from './StoryProjectionErrors.js';
import {
  UnacceptedEngineeringDecisionError,
  RepairRetryExhaustionError
} from './SqlSchemaProjectionErrors.js';
import { mapStoryRecordToDomainStory } from './BuildStoryDependencyGraphUseCase.js';

export interface StoryProjectionResult {
  readonly projectionId: string;
  readonly story: StoryRecord;
  readonly projectionRecord?: ProjectionRecord;
  readonly content: string;
  readonly metadata: ProjectionMetadataDto;
  readonly repairHistory: readonly RepairAttemptRecord[];
  readonly proposedEngineeringDecisions?: readonly EngineeringDecision[];
  readonly candidateFindings?: readonly CandidateFinding[];
}

export interface GenerateStoriesProjectionInput {
  readonly baselineId: RequirementsBaselineId | string;
  readonly prompt?: string;
  readonly options?: GenerateArtifactOptions & { model?: string };
  readonly id?: string;
  readonly engineeringDecisionIds?: readonly string[];
  readonly autoRecordDiscoveries?: boolean;
  readonly scope?: InitiativeScope;
  readonly persist?: boolean;
  readonly additionalExistingStories?: readonly StoryRecord[];
  readonly targetRequirementRevisionIds?: readonly (RequirementRevisionId | string)[];
  readonly maxScenarios?: number;
}

export interface DeclaredStoryProvenance {
  readonly baselineId?: string;
  readonly requirementRevisionIds: readonly string[];
  readonly policyConstraintRevisionIds?: readonly string[];
  readonly engineeringDecisionIds?: readonly string[];
}

export interface StoryValidationCandidateResult {
  readonly isValid: boolean;
  readonly errorMessage?: string;
  readonly parsedDocument?: ParsedGherkinDocument;
  readonly declaredProvenance?: DeclaredStoryProvenance;
}

export class GenerateStoriesProjectionUseCase {
  private readonly defaultMaxRepairAttempts = 2;

  constructor(
    private readonly generationGateway: IGenerationGateway,
    private readonly validatorGateway: IGherkinValidatorGateway,
    private readonly repository: IRequirementsRepository,
    private readonly providerName: string = 'fake',
    private readonly defaultModel?: string
  ) {}

  async execute(input: GenerateStoriesProjectionInput): Promise<StoryProjectionResult> {
    const baselineId = createRequirementsBaselineId(input.baselineId);
    const baseline = await this.repository.getRequirementsBaseline(baselineId, input.scope);
    if (!baseline) {
      throw new UnknownRequirementsBaselineError(input.baselineId);
    }

    if (!baseline.requirementRevisions || baseline.requirementRevisions.length === 0) {
      throw new EmptyBaselineError();
    }

    // 1. Validate optional targetRequirementRevisionIds & load exact RequirementRevision records
    const baselineReqSet = new Set<string>(baseline.requirementRevisions);
    let scopedRequirementIds: readonly RequirementRevisionId[] = baseline.requirementRevisions;
    if (input.targetRequirementRevisionIds !== undefined) {
      if (input.targetRequirementRevisionIds.length === 0) {
        throw new StoryProvenanceValidationError(
          'targetRequirementRevisionIds must not be empty when provided',
          baseline.id
        );
      }
      const dedupedTargetIds: RequirementRevisionId[] = [];
      const seenTarget = new Set<string>();
      for (const rawId of input.targetRequirementRevisionIds) {
        const revId = createRequirementRevisionId(rawId);
        if (!baselineReqSet.has(revId)) {
          throw new UnknownRequirementRevisionError(revId);
        }
        if (!seenTarget.has(revId)) {
          seenTarget.add(revId);
          dedupedTargetIds.push(revId);
        }
      }
      scopedRequirementIds = dedupedTargetIds;
    }

    const revisions: RequirementRevision[] = [];
    for (const revId of scopedRequirementIds) {
      const rev = await this.repository.getRequirementRevision(revId, input.scope);
      if (!rev) {
        throw new UnknownRequirementRevisionError(revId);
      }
      revisions.push(rev);
    }

    // 2. Load exact PolicyConstraintRevision records
    const policyConstraints: PolicyConstraintRevision[] = [];
    for (const polRevId of baseline.policyConstraintRevisions ?? []) {
      const pol = await this.repository.getPolicyConstraintRevision(polRevId, input.scope);
      if (!pol) {
        throw new UnknownPolicyConstraintRevisionError(polRevId);
      }
      policyConstraints.push(pol);
    }

    // 3. Authority Ingestion & Decision Invariant Enforcement
    const acceptedDecisions: EngineeringDecision[] = [];
    if (input.engineeringDecisionIds !== undefined) {
      for (const edIdStr of input.engineeringDecisionIds) {
        const edId = createEngineeringDecisionId(edIdStr);
        const decision = await this.repository.getEngineeringDecision(edId, input.scope);
        if (!decision) {
          throw new UnknownEngineeringDecisionError(edIdStr);
        }
        if (decision.baselineId !== baseline.id) {
          throw new StoryProvenanceValidationError(
            `Engineering decision '${edIdStr}' does not belong to baseline '${baseline.id}'`,
            baseline.id
          );
        }
        if (decision.state !== 'ACCEPTED') {
          throw new UnacceptedEngineeringDecisionError(decision.id, decision.state, baseline.id);
        }
        acceptedDecisions.push(decision);
      }
    } else {
      const decisions = await this.repository.listEngineeringDecisions({
        baselineId: baseline.id,
        state: 'ACCEPTED',
        scope: input.scope
      });
      acceptedDecisions.push(...decisions);
    }

    // Load existing baseline stories for dependency context (merged with any staged stories)
    const persistedStories = await this.repository.listStories(baseline.id, input.scope);
    const mergedStoriesMap = new Map<string, StoryRecord>();
    for (const st of persistedStories) {
      mergedStoriesMap.set(st.id, st);
    }
    for (const st of input.additionalExistingStories ?? []) {
      if (!mergedStoriesMap.has(st.id)) {
        mergedStoriesMap.set(st.id, st);
      }
    }
    const existingStories = Array.from(mergedStoriesMap.values());

    const storyId = input.id ? createStoryId(input.id) : createStoryId(`STORY-${randomUUID()}`);
    const projectionId = input.id
      ? input.id.startsWith('PROJ-')
        ? input.id
        : `PROJ-${input.id}`
      : `PROJ-${storyId}`;

    // 4. Build prompt and generate initial candidate
    const prompt = this.buildInitialPrompt(
      baseline,
      revisions,
      policyConstraints,
      acceptedDecisions,
      input.prompt,
      existingStories,
      input.targetRequirementRevisionIds ? scopedRequirementIds : undefined,
      input.maxScenarios
    );
    const initialGeneration = await this.generationGateway.generate({ prompt });
    const initialCandidate = this.extractGherkinContent(initialGeneration.text);

    // 5. Bounded closed-loop repair
    const repairResult = await this.validateAndRepair(
      initialCandidate,
      baseline,
      acceptedDecisions,
      input.options,
      existingStories,
      storyId,
      input.targetRequirementRevisionIds ? scopedRequirementIds : undefined,
      input.maxScenarios
    );

    // 6. Discovery Extraction & Lineage Population
    const autoRecord = input.autoRecordDiscoveries !== false;
    const { proposedDecisions, candidateFindings } = await this.extractAndRecordDiscoveries(
      repairResult.content,
      baseline,
      projectionId,
      autoRecord
    );

    // 7. Create Story domain entity and persist StoryRecord + ProjectionRecord
    const parsedDoc = repairResult.parsedDocument;
    const story = createStory({
      id: storyId,
      baselineId: baseline.id,
      title: parsedDoc.title,
      narrative: parsedDoc.narrative ?? {
        role: 'Verified Actor',
        feature: parsedDoc.title,
        benefit: `Deliver value for ${parsedDoc.title}`
      },
      requirementRevisionIds: parsedDoc.declaredRequirementRevisionIds,
      policyConstraintRevisionIds: parsedDoc.declaredPolicyConstraintRevisionIds,
      scenarios: parsedDoc.scenarios.map((s, idx) => ({
        id: s.id ?? `SCENARIO-${idx + 1}`,
        title: s.title,
        requirementRevisionIds: s.declaredRequirementRevisionIds,
        policyConstraintRevisionIds: s.declaredPolicyConstraintRevisionIds,
        steps: s.steps.map((st) => ({
          keyword: st.keyword as GherkinStepKeyword,
          text: st.text
        })),
        rawText: s.rawText
      })),
      gherkinText: repairResult.content,
      dependencies: parsedDoc.declaredStoryDependencies,
      createdAt: now()
    });

    const contentHash = createHash('sha256').update(story.gherkinText).digest('hex');

    const metadata: ProjectionMetadataDto = {
      baselineId: baseline.id,
      requirementRevisionIds: [...scopedRequirementIds],
      policyConstraintRevisionIds: baseline.policyConstraintRevisions
        ? [...baseline.policyConstraintRevisions]
        : undefined,
      engineeringDecisionIds:
        acceptedDecisions.length > 0 ? acceptedDecisions.map((d) => d.id) : undefined,
      artifactType: 'stories',
      declaredProvenance: {
        baselineId: repairResult.declaredProvenance.baselineId ?? baseline.id,
        requirementRevisionIds: [...repairResult.declaredProvenance.requirementRevisionIds],
        policyConstraintRevisionIds: repairResult.declaredProvenance.policyConstraintRevisionIds
          ? [...repairResult.declaredProvenance.policyConstraintRevisionIds]
          : undefined,
        engineeringDecisionIds: repairResult.declaredProvenance.engineeringDecisionIds
          ? [...repairResult.declaredProvenance.engineeringDecisionIds]
          : undefined
      },
      configuredExecution: {
        provider: this.providerName,
        model: initialGeneration.metadata?.model ?? input.options?.model ?? this.defaultModel,
        artifactType: 'stories'
      },
      measuredVerification: {
        repairsNeeded: repairResult.repairsNeeded,
        attemptCount: repairResult.repairHistory.length + 1,
        contentHash,
        verifiedAt: now()
      }
    };

    const storyRecord: StoryRecord = {
      id: story.id,
      baselineId: story.baselineId,
      projectionId,
      title: story.title,
      narrative: story.narrative,
      requirementRevisionIds: story.requirementRevisionIds,
      policyConstraintRevisionIds: story.policyConstraintRevisionIds,
      scenarios: story.scenarios,
      acceptanceCriteria: story.acceptanceCriteria,
      gherkinText: story.gherkinText,
      metadata,
      dependencies: story.dependencies,
      createdAt: story.createdAt,
      scope: input.scope ?? baseline.scope
    };

    const projectionRecord: ProjectionRecord = {
      id: projectionId,
      baselineId: baseline.id,
      requirementRevisionIds: [...scopedRequirementIds],
      policyConstraintRevisionIds: baseline.policyConstraintRevisions,
      engineeringDecisionIds:
        acceptedDecisions.length > 0 ? acceptedDecisions.map((d) => d.id) : undefined,
      artifactType: 'stories',
      content: story.gherkinText,
      metadata,
      createdAt: story.createdAt,
      scope: input.scope ?? baseline.scope
    };

    if (input.persist !== false) {
      await this.repository.saveStory(storyRecord);
      await this.repository.saveProjectionRecord(projectionRecord);
    }

    return {
      projectionId,
      story: storyRecord,
      projectionRecord,
      content: story.gherkinText,
      metadata,
      repairHistory: repairResult.repairHistory,
      proposedEngineeringDecisions: proposedDecisions,
      candidateFindings
    };
  }

  async validateAndRepair(
    initialCandidate: string,
    baseline: RequirementsBaseline,
    acceptedDecisions: readonly EngineeringDecision[],
    options?: GenerateArtifactOptions,
    existingStories?: readonly StoryRecord[],
    targetStoryId?: string,
    targetRequirementRevisionIds?: readonly RequirementRevisionId[],
    maxScenarios?: number
  ): Promise<{
    content: string;
    parsedDocument: ParsedGherkinDocument;
    repairsNeeded: number;
    repairHistory: RepairAttemptRecord[];
    declaredProvenance: DeclaredStoryProvenance;
  }> {
    const maxAttempts = options?.maxRepairAttempts ?? this.defaultMaxRepairAttempts;
    let currentCandidate = this.extractGherkinContent(initialCandidate);
    const repairHistory: RepairAttemptRecord[] = [];

    // Step 1: Initial candidate validation
    const initialValidation = await this.validateCandidate(
      currentCandidate,
      baseline,
      acceptedDecisions,
      existingStories,
      targetStoryId,
      targetRequirementRevisionIds,
      maxScenarios
    );
    if (
      initialValidation.isValid &&
      initialValidation.parsedDocument &&
      initialValidation.declaredProvenance
    ) {
      return {
        content: currentCandidate,
        parsedDocument: initialValidation.parsedDocument,
        repairsNeeded: 0,
        repairHistory: [],
        declaredProvenance: initialValidation.declaredProvenance
      };
    }

    repairHistory.push({
      attempt: 0,
      candidate: currentCandidate,
      errorMessage: initialValidation.errorMessage ?? 'Initial candidate validation failed'
    });

    let repairAttempts = 0;
    while (repairAttempts < maxAttempts) {
      repairAttempts++;
      const lastError = repairHistory[repairHistory.length - 1].errorMessage;
      const repairPrompt = this.buildRepairPrompt(
        currentCandidate,
        lastError,
        baseline,
        acceptedDecisions,
        existingStories,
        targetRequirementRevisionIds,
        maxScenarios
      );

      const repairGeneration = await this.generationGateway.generate({ prompt: repairPrompt });
      currentCandidate = this.extractGherkinContent(repairGeneration.text);

      const validation = await this.validateCandidate(
        currentCandidate,
        baseline,
        acceptedDecisions,
        existingStories,
        targetStoryId,
        targetRequirementRevisionIds,
        maxScenarios
      );
      if (validation.isValid && validation.parsedDocument && validation.declaredProvenance) {
        return {
          content: currentCandidate,
          parsedDocument: validation.parsedDocument,
          repairsNeeded: repairAttempts,
          repairHistory,
          declaredProvenance: validation.declaredProvenance
        };
      }

      repairHistory.push({
        attempt: repairAttempts,
        candidate: currentCandidate,
        errorMessage: validation.errorMessage ?? 'Repair candidate validation failed'
      });
    }

    const errorMessages = repairHistory.map((h) => `Attempt ${h.attempt}: ${h.errorMessage}`);
    throw new RepairRetryExhaustionError(
      `Story projection repair failed after ${maxAttempts} attempt(s). Gherkin text remains invalid or untraceable.`,
      repairAttempts,
      currentCandidate,
      errorMessages
    );
  }

  async validateCandidate(
    gherkinText: string,
    baseline: RequirementsBaseline,
    acceptedDecisions: readonly EngineeringDecision[],
    existingStories?: readonly StoryRecord[],
    targetStoryId?: string,
    targetRequirementRevisionIds?: readonly RequirementRevisionId[],
    maxScenarios?: number
  ): Promise<StoryValidationCandidateResult> {
    const validationResult = await this.validatorGateway.validate(gherkinText);
    if (!validationResult.isValid || !validationResult.parsedDocument) {
      return {
        isValid: false,
        errorMessage: validationResult.errorMessage ?? 'Malformed Gherkin syntax.'
      };
    }

    const parsedDoc = validationResult.parsedDocument;

    if (maxScenarios !== undefined && parsedDoc.scenarios.length > maxScenarios) {
      return {
        isValid: false,
        errorMessage: `Generated story has ${parsedDoc.scenarios.length} scenarios, exceeding the strict maximum of ${maxScenarios} scenarios. Consolidate overlapping cases into at most ${maxScenarios} focused Scenarios while covering every required @requirements:<revId>.`
      };
    }

    // Verify baseline ID
    if (!parsedDoc.declaredBaselineId) {
      return {
        isValid: false,
        errorMessage: `Story missing declared baseline reference: must declare '# @baseline ${baseline.id}'`
      };
    }
    if (parsedDoc.declaredBaselineId !== baseline.id) {
      return {
        isValid: false,
        errorMessage: `Declared baseline '${parsedDoc.declaredBaselineId}' does not match target baseline '${baseline.id}'`
      };
    }

    // Verify story requirement revisions against baseline (or scoped slice)
    const allowedReqs = targetRequirementRevisionIds ?? baseline.requirementRevisions;
    const allowedReqSet = new Set<string>(allowedReqs);
    const invalidReqs = parsedDoc.declaredRequirementRevisionIds.filter(
      (id) => !allowedReqSet.has(id)
    );
    if (invalidReqs.length > 0) {
      return {
        isValid: false,
        errorMessage: targetRequirementRevisionIds
          ? `Requirement revision(s) [${invalidReqs.join(', ')}] are outside target slice requirements [${allowedReqs.join(', ')}]`
          : `Requirement revision(s) [${invalidReqs.join(', ')}] are not members of baseline '${baseline.id}'`
      };
    }
    if (targetRequirementRevisionIds) {
      const declaredSet = new Set<string>(parsedDoc.declaredRequirementRevisionIds);
      const missingSliceReqs = allowedReqs.filter((id) => !declaredSet.has(id));
      if (missingSliceReqs.length > 0) {
        return {
          isValid: false,
          errorMessage: `Target slice requirement revision(s) [${missingSliceReqs.join(', ')}] are missing from '# @requirements'`
        };
      }
    }

    // Verify policy constraint revisions against baseline
    const baselinePolSet = new Set<string>(baseline.policyConstraintRevisions ?? []);
    if (parsedDoc.declaredPolicyConstraintRevisionIds) {
      const invalidPols = parsedDoc.declaredPolicyConstraintRevisionIds.filter(
        (id) => !baselinePolSet.has(id)
      );
      if (invalidPols.length > 0) {
        return {
          isValid: false,
          errorMessage: `Policy constraint revision(s) [${invalidPols.join(', ')}] are not members of baseline '${baseline.id}'`
        };
      }
    }

    // Verify scenario-level authority traceability
    const scenarioReferencedReqs = new Set<string>();
    for (const scenario of parsedDoc.scenarios) {
      if (
        !scenario.declaredRequirementRevisionIds ||
        scenario.declaredRequirementRevisionIds.length === 0
      ) {
        return {
          isValid: false,
          errorMessage: `Scenario '${scenario.title}' must declare at least one authority reference via @requirements:<revId>`
        };
      }

      const invalidScReqs = scenario.declaredRequirementRevisionIds.filter(
        (id) => !allowedReqSet.has(id)
      );
      if (invalidScReqs.length > 0) {
        return {
          isValid: false,
          errorMessage: targetRequirementRevisionIds
            ? `Scenario '${scenario.title}' references requirement revision(s) [${invalidScReqs.join(', ')}] outside target slice [${allowedReqs.join(', ')}]`
            : `Scenario '${scenario.title}' references requirement revision(s) [${invalidScReqs.join(', ')}] not in baseline '${baseline.id}'`
        };
      }
      for (const reqId of scenario.declaredRequirementRevisionIds) {
        scenarioReferencedReqs.add(reqId);
      }

      if (scenario.declaredPolicyConstraintRevisionIds) {
        const invalidScPols = scenario.declaredPolicyConstraintRevisionIds.filter(
          (id) => !baselinePolSet.has(id)
        );
        if (invalidScPols.length > 0) {
          return {
            isValid: false,
            errorMessage: `Scenario '${scenario.title}' references policy constraint revision(s) [${invalidScPols.join(', ')}] not in baseline '${baseline.id}'`
          };
        }
      }
    }

    if (targetRequirementRevisionIds) {
      const uncoveredByScenarios = allowedReqs.filter((id) => !scenarioReferencedReqs.has(id));
      if (uncoveredByScenarios.length > 0) {
        return {
          isValid: false,
          errorMessage: `Target slice requirement revision(s) [${uncoveredByScenarios.join(', ')}] are not referenced by any scenario @requirements:<revId> tag`
        };
      }
    }

    // Verify story dependencies
    if (parsedDoc.declaredStoryDependencies && parsedDoc.declaredStoryDependencies.length > 0) {
      if (targetStoryId && parsedDoc.declaredStoryDependencies.includes(targetStoryId)) {
        return {
          isValid: false,
          errorMessage: `Story cannot declare a dependency on itself: '${targetStoryId}'`
        };
      }
      if (existingStories) {
        const knownStoryIds = new Set(existingStories.map((s) => s.id as string));
        const unknownDeps = parsedDoc.declaredStoryDependencies.filter(
          (d) => !knownStoryIds.has(d)
        );
        if (unknownDeps.length > 0) {
          return {
            isValid: false,
            errorMessage: `Declared story dependency [${unknownDeps.join(', ')}] does not exist in baseline '${baseline.id}'`
          };
        }

        // Cycle check
        const candidateStory = createStory({
          id: targetStoryId ? createStoryId(targetStoryId) : createStoryId('CANDIDATE-TEMP'),
          baselineId: baseline.id,
          title: parsedDoc.title,
          narrative: parsedDoc.narrative ?? {
            role: 'Actor',
            feature: parsedDoc.title,
            benefit: 'Benefit'
          },
          requirementRevisionIds: parsedDoc.declaredRequirementRevisionIds,
          policyConstraintRevisionIds: parsedDoc.declaredPolicyConstraintRevisionIds,
          scenarios: parsedDoc.scenarios.map((s, idx) => ({
            id: s.id ?? `SCENARIO-${idx + 1}`,
            title: s.title,
            requirementRevisionIds: s.declaredRequirementRevisionIds,
            policyConstraintRevisionIds: s.declaredPolicyConstraintRevisionIds,
            steps: s.steps.map((st) => ({
              keyword: st.keyword as GherkinStepKeyword,
              text: st.text
            })),
            rawText: s.rawText
          })),
          gherkinText,
          dependencies: parsedDoc.declaredStoryDependencies
        });
        const candidateList = [...existingStories.map(mapStoryRecordToDomainStory), candidateStory];
        const depValidation = validateStoryDependencies(candidateList);
        if (depValidation.cycles.length > 0) {
          return {
            isValid: false,
            errorMessage: `Declared story dependencies introduce a cycle: [${depValidation.cycles[0].join(' -> ')}]`
          };
        }
      }
    }

    const declaredProvenance: DeclaredStoryProvenance = {
      baselineId: parsedDoc.declaredBaselineId,
      requirementRevisionIds: parsedDoc.declaredRequirementRevisionIds,
      policyConstraintRevisionIds: parsedDoc.declaredPolicyConstraintRevisionIds,
      engineeringDecisionIds: acceptedDecisions.map((d) => d.id)
    };

    return {
      isValid: true,
      parsedDocument: parsedDoc,
      declaredProvenance
    };
  }

  private async extractAndRecordDiscoveries(
    gherkinContent: string,
    baseline: RequirementsBaseline,
    projectionId: string,
    autoRecord: boolean
  ): Promise<{
    proposedDecisions: EngineeringDecision[];
    candidateFindings: CandidateFinding[];
  }> {
    const candidateFindings: CandidateFinding[] = [];
    const proposedDecisions: EngineeringDecision[] = [];

    // 1. Findings: # @finding: <type> | <rationale> [| <revisions>]
    const findingMatches = gherkinContent.matchAll(
      /#\s*@finding:\s*([^|\r\n]+)\|([^|\r\n]+)(?:\|([^\r\n]+))?/gi
    );
    for (const match of findingMatches) {
      const rawType = match[1].trim();
      const rationale = match[2].trim();
      const rawRevs = match[3]?.trim();

      const findingType: FindingType = FINDING_TYPES.includes(rawType as FindingType)
        ? (rawType as FindingType)
        : 'undefined-cardinality';

      let affectedRevs: RequirementRevisionId[] = [];
      if (rawRevs) {
        const parsed = rawRevs
          .split(/[\s,]+/)
          .map((s) => s.trim())
          .filter((s) => s.length > 0);
        affectedRevs = parsed.map((id) => createRequirementRevisionId(id));
      }
      if (affectedRevs.length === 0) {
        affectedRevs = [...baseline.requirementRevisions];
      }

      const finding = createCandidateFinding({
        id: createFindingId(`FND-${randomUUID()}`),
        type: findingType,
        affectedRequirementRevisions: affectedRevs,
        evidence: [],
        discoveredBy: 'artifact-validation',
        disposition: 'OPEN',
        rationale,
        baselineId: baseline.id,
        originatingProjectionId: projectionId,
        scope: baseline.scope
      });

      candidateFindings.push(finding);
      if (autoRecord) {
        await this.repository.saveCandidateFinding(finding);
      }
    }

    // 2. Decisions: # @decision: <statement> | <rationale>
    const decisionMatches = gherkinContent.matchAll(/#\s*@decision:\s*([^|\r\n]+)\|([^|\r\n]+)/gi);
    for (const match of decisionMatches) {
      const statement = match[1].trim();
      const rationale = match[2].trim();

      const decision = createEngineeringDecision({
        id: createEngineeringDecisionId(`ED-${randomUUID()}`),
        baselineId: baseline.id,
        statement,
        rationale,
        requirementRevisionIds: [...baseline.requirementRevisions],
        policyConstraintRevisionIds: baseline.policyConstraintRevisions
          ? [...baseline.policyConstraintRevisions]
          : [],
        state: 'PROPOSED',
        createdBy: 'artifact-validation',
        scope: baseline.scope
      });

      proposedDecisions.push(decision);
      if (autoRecord) {
        await this.repository.saveEngineeringDecision(decision);
      }
    }

    return { proposedDecisions, candidateFindings };
  }

  private buildInitialPrompt(
    baseline: RequirementsBaseline,
    revisions: readonly RequirementRevision[],
    policyConstraints: readonly PolicyConstraintRevision[],
    acceptedDecisions: readonly EngineeringDecision[],
    customPrompt?: string,
    existingStories?: readonly StoryRecord[],
    targetRequirementRevisionIds?: readonly RequirementRevisionId[],
    maxScenarios?: number
  ): string {
    const scopedReqs = targetRequirementRevisionIds ?? baseline.requirementRevisions;
    const lines: string[] = [
      'You are generating an implementation User Story with Gherkin acceptance criteria based on an immutable verified requirements baseline.',
      '',
      `Baseline ID: ${baseline.id}`,
      `Requirement Revisions: ${scopedReqs.join(', ')}`,
      '',
      'Authoritative Requirements to Implement:'
    ];

    for (const rev of revisions) {
      lines.push(`- [${rev.id}] ${rev.statement} (Category: ${rev.category})`);
    }

    if (policyConstraints.length > 0) {
      lines.push('', 'Applicable Policy Constraints:');
      for (const pol of policyConstraints) {
        lines.push(`- [${pol.id}] ${pol.statement} (Authority: ${pol.authorityReference})`);
      }
    }

    if (acceptedDecisions.length > 0) {
      lines.push('', 'Accepted Engineering Decisions:');
      for (const ed of acceptedDecisions) {
        lines.push(`- [${ed.id}] ${ed.statement}: ${ed.rationale}`);
      }
    }

    if (existingStories && existingStories.length > 0) {
      lines.push('', 'Existing Stories in Baseline:');
      for (const es of existingStories) {
        lines.push(`- ${es.id} (${es.title})`);
      }
      lines.push(
        'If this story depends on functionality delivered by an existing story, declare it using:',
        '# @depends-on: <StoryId> (e.g. # @depends-on: STORY-001)'
      );
    }

    if (customPrompt) {
      lines.push('', 'Custom Instructions:', customPrompt);
    }

    lines.push(
      '',
      'Mandatory Rules & Provenance Contract:',
      `1. Declare exact baseline at the top: '# @baseline ${baseline.id}'`,
      `2. Declare exact requirement revisions: '# @requirements ${scopedReqs.join(', ')}'`,
      policyConstraints.length > 0
        ? `3. Declare exact policy constraints: '# @policy-constraints ${policyConstraints.map((p) => p.id).join(', ')}'`
        : '',
      acceptedDecisions.length > 0
        ? `4. Declare engineering decisions: '# @engineering-decisions ${acceptedDecisions.map((d) => d.id).join(', ')}'`
        : '',
      existingStories && existingStories.length > 0
        ? "5. If declaring dependencies on existing stories, use '# @depends-on: <StoryId>'"
        : '',
      '6. Provide a Feature title and user-story narrative in standard format:',
      '   As a <role>',
      '   I want <feature>',
      '   So that <benefit>',
      '7. Every Scenario MUST declare its requirement traceability tag immediately preceding or on the scenario:',
      '   @requirements:<RevisionId> (e.g. @requirements:REQ-001-R1)',
      '   If policy applies: @policy-constraints:<PolicyRevisionId>',
      '   EVERY SCENARIO MUST REFERENCE AT LEAST ONE REQUIREMENT REVISION FROM THE BASELINE.',
      '8. TRACEABILITY INVARIANT: Never invent product rules or acceptance criteria not grounded in the baseline.',
      '   If you discover missing product rules or ambiguities, emit a candidate finding comment:',
      '   # @finding: <FindingType> | <Rationale> [| <RequirementRevisionIds>]',
      '   Valid finding types: undefined-cardinality, missing-field-boundary, state-transition-gap, orphaned-dependency, authorization-gap, data-type-mismatch, ambiguous-acceptance-criteria, temporal-ambiguity, missing-recovery-path, circular-dependency, missing-evidence, policy-conflict',
      '9. If a technical/architectural implementation choice is required, emit a proposed decision comment:',
      '   # @decision: <Statement> | <Rationale>',
      '10. STRICT GHERKIN SYNTAX RULES (parser will reject violations):',
      '    - Use ONLY `Feature:`, `Scenario:`, and single-line `Given`/`When`/`Then`/`And`/`But` steps.',
      '    - NEVER use `Scenario Outline:`, `Examples:`, `Background:`, `Rule:`, docstrings (`"""`), data tables (`| col |`), or `#` comments inside a Scenario block.',
      ...(maxScenarios !== undefined
        ? [
            `    - STRICT SCENARIO COUNT LIMIT: Produce between 2 and ${Math.min(maxScenarios, 10)} focused Scenarios (HARD MAXIMUM: ${maxScenarios} scenarios). Consolidate edge cases rather than exceeding ${maxScenarios} scenarios.`
          ]
        : []),
      '',
      'Output ONLY the Gherkin feature specification.'
    );

    return lines.filter((l) => l !== undefined).join('\n');
  }

  private buildRepairPrompt(
    failedCandidate: string,
    errorMessage: string,
    baseline: RequirementsBaseline,
    acceptedDecisions: readonly EngineeringDecision[],
    existingStories?: readonly StoryRecord[],
    targetRequirementRevisionIds?: readonly RequirementRevisionId[],
    maxScenarios?: number
  ): string {
    const scopedReqs = targetRequirementRevisionIds ?? baseline.requirementRevisions;
    const existingStoryLines =
      existingStories && existingStories.length > 0
        ? `Allowed Dependency Story IDs: ${existingStories.map((s) => s.id).join(', ')}`
        : '';

    return [
      'The previous Gherkin story generation failed validation with the following error:',
      errorMessage,
      '',
      'Previous Candidate:',
      '```gherkin',
      failedCandidate,
      '```',
      '',
      `Target Baseline ID: ${baseline.id}`,
      `Allowed Requirement Revisions: ${scopedReqs.join(', ')}`,
      baseline.policyConstraintRevisions && baseline.policyConstraintRevisions.length > 0
        ? `Allowed Policy Constraint Revisions: ${baseline.policyConstraintRevisions.join(', ')}`
        : '',
      acceptedDecisions.length > 0
        ? `Accepted Decisions: ${acceptedDecisions.map((d) => d.id).join(', ')}`
        : '',
      existingStoryLines,
      '',
      'Repair Instructions:',
      `1. Include '# @baseline ${baseline.id}' and '# @requirements ${scopedReqs.join(', ')}'.`,
      '2. Ensure EVERY Scenario has at least one step and declares at least one exact requirement revision tag (e.g. @requirements:REQ-xxx-Ry) present in the baseline.',
      '3. Ensure all declared references match the baseline.',
      '4. If declaring dependencies, only reference existing story IDs and do NOT introduce circular dependencies.',
      '5. If required business behavior is missing, do NOT invent criteria; output # @finding: <FindingType> | <Rationale>.',
      '6. Use ONLY plain `Scenario:` blocks with single-line `Given`/`When`/`Then`/`And`/`But` steps (no Scenario Outline, Examples, Background, docstrings, data tables, or in-scenario comments).',
      ...(maxScenarios !== undefined
        ? [`7. Keep total Scenario count strictly <= ${maxScenarios}.`]
        : []),
      '8. Output ONLY the corrected Gherkin document.'
    ]

      .filter((l) => Boolean(l) || l === '')
      .join('\n');
  }

  private extractGherkinContent(raw: string): string {
    let result = raw.trim();
    if (result.startsWith('```')) {
      const firstNewline = result.indexOf('\n');
      if (firstNewline !== -1) {
        result = result.substring(firstNewline + 1);
      }
    }
    if (result.endsWith('```')) {
      const lastFence = result.lastIndexOf('```');
      result = result.substring(0, lastFence);
    }
    return result.trim();
  }
}
