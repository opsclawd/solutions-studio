import {
  createStoryId,
  createRequirementsBaselineId,
  type StoryId,
  type RequirementsBaselineId,
  type InitiativeScope
} from '@solutions-studio/domain';
import type {
  IRequirementsRepository,
  StoryRecord
} from '../ports/persistence/IRequirementsRepository.js';
import { UnknownRequirementsBaselineError } from './ReconciliationErrors.js';

export class GetStoriesUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async getStory(id: StoryId | string, scope?: InitiativeScope): Promise<StoryRecord | undefined> {
    const storyId = createStoryId(id);
    return this.repository.getStory(storyId, scope);
  }

  async listStories(
    baselineId?: RequirementsBaselineId | string,
    scope?: InitiativeScope
  ): Promise<readonly StoryRecord[]> {
    if (baselineId) {
      const baseId = createRequirementsBaselineId(baselineId);
      const baseline = await this.repository.getRequirementsBaseline(baseId, scope);
      if (!baseline) {
        throw new UnknownRequirementsBaselineError(baselineId);
      }
      return this.repository.listStories(baseId, scope);
    }
    return this.repository.listStories(undefined, scope);
  }
}
