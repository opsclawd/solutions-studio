import { TestAuthenticator } from '../../src/infrastructure/identity/TestAuthenticator.js';
import { DeterministicFallbackGateway } from '../../src/infrastructure/generation/DeterministicFallbackGateway.js';
import { FixtureVisualInspectionGateway } from '../../src/infrastructure/generation/FixtureVisualInspectionGateway.js';
import { FakeRepositoryReader } from '../fakes/FakeRepositoryReader.js';
import { FakeBacklogExportGateway } from '../fakes/FakeBacklogExportGateway.js';
import { createPhase4TestAdapter } from './createPhase4ExitGateAdapter.js';
import type {
  FounderMvpExitGateAdapter,
  FounderMvpFakeRepoConfig
} from '../../src/application/harness/founder-mvp/types.js';

export function createFounderMvpExitGateAdapter(): FounderMvpExitGateAdapter {
  return {
    createAuthenticator: () => new TestAuthenticator({ allowAnonymousFallback: false }),
    createGenerationGateway: () => new DeterministicFallbackGateway(),
    createVisualInspectionGateway: () => {
      const fallback = new DeterministicFallbackGateway();
      const visual = new FixtureVisualInspectionGateway({
        observationsByPath: {
          'assets/dashboard.png': {
            screenId: 'dashboard-home',
            observedElements: [
              'Top navigation bar with workspace switcher',
              'Primary KPI summary cards with status badges',
              'Responsive action toolbar'
            ],
            potentialIssues: []
          }
        }
      });
      return {
        capabilities: visual.capabilities,
        generate: (req) => fallback.generate(req),
        inspectVisuals: (req) => visual.inspectVisuals(req)
      };
    },
    createRepositoryReader: (initialRepos?: readonly FounderMvpFakeRepoConfig[]) =>
      new FakeRepositoryReader(initialRepos),
    createBacklogGateway: () => new FakeBacklogExportGateway('github-issues'),
    createPhase4Adapter: () => createPhase4TestAdapter()
  };
}
