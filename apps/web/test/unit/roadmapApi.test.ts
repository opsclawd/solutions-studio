import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  approveRoadmapRevision,
  createDirectEpicInitiative,
  editRoadmapRevision,
  getInitiativeSelection,
  getRoadmapStaleness,
  listRoadmapApprovalAudits,
  selectRoadmapEpicInitiative
} from '../../src/features/roadmap/api/roadmapApi';

describe('roadmapApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sends product-scoped headers and parses roadmap review endpoints', async () => {
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    await getRoadmapStaleness('prod-1', 'rrev-1');
    await editRoadmapRevision('prod-1', 'rrev-1', {
      epics: [],
      unassignedFeatures: [],
      epicDependencies: [],
      changeSummary: 'Edited'
    });
    await approveRoadmapRevision('prod-1', 'rrev-2', {
      expectedContentDigest: 'a'.repeat(64),
      expectedGraphDigest: 'b'.repeat(64)
    });
    await listRoadmapApprovalAudits('prod-1');
    await selectRoadmapEpicInitiative('prod-1', 'rrev-3', 'epic-1', {
      mode: 'create',
      name: 'Epic 1'
    });
    await getInitiativeSelection('prod-1', 'init-1');
    await createDirectEpicInitiative('prod-1', {
      name: 'Direct',
      slug: 'direct',
      founderIntentSummary: 'Direct epic intent',
      targetRepositoryId: 'repo-1',
      createIntentSource: true
    });

    expect(fetchMock).toHaveBeenCalledTimes(7);
    const firstHeaders = fetchMock.mock.calls[0]?.[1]?.headers as Headers;
    expect(firstHeaders.get('X-Product-Id')).toBe('prod-1');
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      '/api/products/prod-1/roadmap/revisions/rrev-1/staleness'
    );
    expect(String(fetchMock.mock.calls[6]?.[0])).toContain(
      '/api/products/prod-1/initiatives/direct-epic'
    );
  });
});
