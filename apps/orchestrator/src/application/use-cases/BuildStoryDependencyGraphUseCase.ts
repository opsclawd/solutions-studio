import {
  createRequirementsBaselineId,
  buildStoryDependencyGraph,
  type InitiativeScope,
  type Story,
  type StoryDependencyGraph,
  type StoryReadinessReport
} from '@solutions-studio/domain';
import type {
  IRequirementsRepository,
  StoryRecord
} from '../ports/persistence/IRequirementsRepository.js';
import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchitecturePolicyRepository.js';
import type { EvaluateStoryReadinessUseCase } from './EvaluateStoryReadinessUseCase.js';
import { UnknownRequirementsBaselineError } from './ReconciliationErrors.js';
import { resolveStoryScopeValidationContext } from './resolveStoryScopeValidationContext.js';

export interface BuildStoryDependencyGraphInput {
  readonly baselineId: string;
  readonly includeReadiness?: boolean;
  readonly strict?: boolean;
  readonly stories?: readonly StoryRecord[];
  readonly readinessReports?: readonly StoryReadinessReport[];
  readonly scope?: InitiativeScope;
}

import { mapStoryRecordToDomainStory } from './storyMappers.js';
export { mapStoryRecordToDomainStory };

export class BuildStoryDependencyGraphUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly evaluateStoryReadinessUseCase?: EvaluateStoryReadinessUseCase,
    private readonly epicCompilationRepo?: IEpicCompilationRepository,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async execute(input: BuildStoryDependencyGraphInput): Promise<StoryDependencyGraph> {
    const baselineId = createRequirementsBaselineId(input.baselineId);
    const baseline = await this.repository.getRequirementsBaseline(baselineId, input.scope);
    if (!baseline) {
      throw new UnknownRequirementsBaselineError(input.baselineId);
    }

    const storyRecords =
      input.stories ?? (await this.repository.listStories(baselineId, input.scope));
    const stories: Story[] = storyRecords.map(mapStoryRecordToDomainStory);

    const scopeContext = await resolveStoryScopeValidationContext({
      baselineId,
      scope: input.scope,
      epicCompilationRepo: this.epicCompilationRepo,
      architecturePolicyRepo: this.architecturePolicyRepo
    });

    let readinessReports: readonly StoryReadinessReport[] | undefined = input.readinessReports;
    if (!readinessReports && input.includeReadiness && this.evaluateStoryReadinessUseCase) {
      readinessReports = await this.evaluateStoryReadinessUseCase.executeForBaseline(
        input.baselineId,
        undefined,
        input.scope
      );
    }

    return buildStoryDependencyGraph({
      baselineId,
      stories,
      readinessReports,
      strict: input.strict,
      excludedOperatorSeedTaskIds: scopeContext.excludedOperatorSeedTaskIds,
      nonExecutableDependencyIds: scopeContext.nonExecutableDependencyIds
    });
  }
}
