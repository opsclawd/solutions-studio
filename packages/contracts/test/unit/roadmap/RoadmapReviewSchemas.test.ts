import { describe, expect, it } from 'vitest';
import {
  ApproveRoadmapRevisionRequestSchema,
  CreateDirectEpicInitiativeRequestSchema,
  EditRoadmapRevisionRequestSchema,
  SelectRoadmapEpicInitiativeRequestSchema
} from '../../../src/index.js';

const DIGEST = 'a'.repeat(64);

describe('RoadmapReviewSchemas', () => {
  it('parses valid approve, edit, select-initiative, and direct-epic payloads', () => {
    expect(
      ApproveRoadmapRevisionRequestSchema.parse({
        rationale: 'Looks solid',
        expectedContentDigest: DIGEST,
        expectedGraphDigest: DIGEST
      })
    ).toMatchObject({ rationale: 'Looks solid' });

    expect(
      EditRoadmapRevisionRequestSchema.parse({
        epics: [],
        unassignedFeatures: [],
        epicDependencies: [],
        changeSummary: 'Reordered waves',
        expectedVersion: 2
      })
    ).toMatchObject({ changeSummary: 'Reordered waves', expectedVersion: 2 });

    expect(
      SelectRoadmapEpicInitiativeRequestSchema.parse({
        mode: 'create',
        name: 'Core API Epic',
        expectedContentDigest: DIGEST
      })
    ).toMatchObject({ mode: 'create', name: 'Core API Epic' });

    expect(
      CreateDirectEpicInitiativeRequestSchema.parse({
        name: 'Direct SSO Fix',
        slug: 'direct-sso-fix',
        founderIntentSummary: 'Fix enterprise SAML callback validation.',
        targetRepositoryId: 'repo-1'
      })
    ).toMatchObject({ createIntentSource: true });
  });

  it('rejects invalid digests and empty direct-epic intent', () => {
    expect(() =>
      ApproveRoadmapRevisionRequestSchema.parse({
        expectedContentDigest: 'not-a-sha'
      })
    ).toThrow();

    expect(() =>
      CreateDirectEpicInitiativeRequestSchema.parse({
        name: 'Direct',
        slug: 'direct',
        founderIntentSummary: '   ',
        targetRepositoryId: 'repo-1'
      })
    ).toThrow();
  });
});
