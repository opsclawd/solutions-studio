import { describe, expect, it } from 'vitest';
import {
  buildStableExportMarker,
  computeConflictPreviewDigest,
  computeRemoteIssueContentHash,
  computeRenderedSdlcIssueDigest,
  createActorId,
  createBacklogExportMapping,
  createBacklogExportMappingId,
  createEpicExportRun,
  createInitiativeScope,
  createInstant,
  createProductId,
  createInitiativeId,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createEvidenceLocator,
  createReviewerId,
  createSourceRevisionId,
  createStory,
  createStoryId,
  evaluateExportStaleness,
  renderSdlcGitHubIssue,
  SDLC_ISSUE_RENDERER_VERSION,
  stripSdlcProvenanceComment
} from '../src/index.js';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);
const HASH_C = 'c'.repeat(64);
const PRODUCT_ID = createProductId('prod-149');
const INITIATIVE_ID = createInitiativeId('init-149');
const SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);

describe('Issue #149 domain primitives: export markers, lineage, staleness & provenance', () => {
  it('builds deterministic cross-baseline export markers and normalizes remote issue content hashes', () => {
    const marker = buildStableExportMarker({
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      storyId: 'STORY-1'
    });
    expect(marker).toBe('solutions-studio:export:v1:prod-149:init-149:STORY-1');

    const h1 = computeRemoteIssueContentHash('Title', 'Line 1\r\nLine 2  \r\n');
    const h2 = computeRemoteIssueContentHash('Title', 'Line 1\nLine 2');
    expect(h1).toBe(h2);
  });

  it('rejects partial seedEvidenceId / seedEvidenceDigest in epicExportLineage', () => {
    expect(() =>
      createBacklogExportMapping({
        id: createBacklogExportMappingId('map-1'),
        storyId: createStoryId('STORY-1'),
        baselineId: createRequirementsBaselineId('BASE-1'),
        provider: 'github-issues',
        externalContainer: 'acme/repo',
        externalWorkItemId: '10',
        exportContentHash: HASH_A,
        exportedAt: NOW,
        exportedBy: createActorId('actor-1'),
        epicExportLineage: {
          candidateId: 'cand-1',
          candidateVersion: 1,
          candidateDigest: HASH_A,
          handoffPackageDigest: HASH_B,
          seedEvidenceId: 'seed-1',
          storyContentHash: HASH_A,
          renderedContentHash: HASH_B,
          exportMarker: 'solutions-studio:export:v1:prod-149:init-149:STORY-1',
          isFinalIntegrationStory: false
        }
      })
    ).toThrow(/seedEvidenceId and seedEvidenceDigest/);
  });

  it('classifies BASELINE_SUPERSEDED, GREENFIELD_SEED_EVIDENCE_CHANGED, DESIGN_REVISION_CHANGED, ARCHITECTURE_POLICY_CHANGED, and CONFLICTED with downstream IMPACTED propagation', () => {
    const reqRevId = createRequirementRevisionId('REQ-1-v1');
    const reqRev = createRequirementRevision({
      id: reqRevId,
      requirementId: createRequirementId('REQ-1'),
      revision: 1,
      statement: 'User can export backlog',
      category: 'business-rule',
      origin: 'INFERRED',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence: [
        {
          sourceRevisionId: createSourceRevisionId('src-rev-1'),
          locator: createEvidenceLocator('line:1-2')
        }
      ],
      rationale: 'Core MVP',
      actorId: createActorId('actor-1')
    });
    const baseline1 = createRequirementsBaseline({
      id: createRequirementsBaselineId('BASE-1'),
      requirements: [reqRev],
      policyConstraints: [],
      createdAt: NOW,
      createdBy: createReviewerId('actor-1')
    });
    const baseline2 = createRequirementsBaseline({
      id: createRequirementsBaselineId('BASE-2'),
      requirements: [reqRev],
      policyConstraints: [],
      createdAt: NOW,
      createdBy: createReviewerId('actor-1')
    });

    const story1 = createStory({
      id: createStoryId('STORY-1'),
      title: 'Story 1',
      narrative: { role: 'user', feature: 'do A', benefit: 'value' },
      acceptanceCriteria: ['AC1'],
      scenarios: [
        {
          title: 'Happy path',
          requirementRevisionIds: [reqRev.id],
          steps: [
            { keyword: 'Given', text: 'ready' },
            { keyword: 'When', text: 'exported' },
            { keyword: 'Then', text: 'created' }
          ]
        }
      ],
      gherkinText: 'Feature: S1',
      requirementRevisionIds: [reqRevId],
      baselineId: baseline2.id
    });
    const story2 = createStory({
      id: createStoryId('STORY-2'),
      title: 'Story 2',
      narrative: { role: 'user', feature: 'do B', benefit: 'value' },
      acceptanceCriteria: ['AC2'],
      scenarios: [
        {
          title: 'Happy path',
          requirementRevisionIds: [reqRev.id],
          steps: [
            { keyword: 'Given', text: 'ready' },
            { keyword: 'When', text: 'exported' },
            { keyword: 'Then', text: 'created' }
          ]
        }
      ],
      gherkinText: 'Feature: S2',
      requirementRevisionIds: [reqRevId],
      baselineId: baseline2.id,
      dependencies: [story1.id]
    });

    const map1 = createBacklogExportMapping({
      id: createBacklogExportMappingId('map-1'),
      storyId: story1.id,
      baselineId: baseline1.id,
      requirementRevisionIds: [reqRevId],
      provider: 'github-issues',
      externalContainer: 'acme/repo',
      externalWorkItemId: '101',
      exportContentHash: HASH_A,
      exportContentHashVersion: 4,
      exportedAt: NOW,
      exportedBy: createActorId('actor-1'),
      epicExportLineage: {
        candidateId: 'cand-1',
        candidateVersion: 1,
        candidateDigest: HASH_A,
        handoffPackageDigest: HASH_A,
        seedEvidenceId: 'seed-1',
        seedEvidenceDigest: HASH_A,
        policyRevisionId: 'pol-rev-1',
        effectivePolicyDigest: HASH_A,
        visualIntentContractRevisionId: 'vic-1',
        visualIntentContractDigest: HASH_A,
        storyContentHash: HASH_A,
        renderedContentHash: HASH_A,
        remoteContentSha256: HASH_B,
        exportMarker: 'solutions-studio:export:v1:prod-149:init-149:STORY-1',
        isFinalIntegrationStory: false
      }
    });
    const map2 = createBacklogExportMapping({
      id: createBacklogExportMappingId('map-2'),
      storyId: story2.id,
      baselineId: baseline2.id,
      requirementRevisionIds: [reqRevId],
      provider: 'github-issues',
      externalContainer: 'acme/repo',
      externalWorkItemId: '102',
      exportContentHash: HASH_A,
      exportContentHashVersion: 4,
      exportedAt: NOW,
      exportedBy: createActorId('actor-1')
    });

    const report = evaluateExportStaleness({
      baseline: baseline2,
      stories: [story1, story2],
      mappings: [map1, map2],
      activeRequirementMap: new Map([['REQ-1', reqRevId]]),
      activePolicyConstraintMap: new Map(),
      lookupRequirementRevision: () => ({ requirementId: 'REQ-1', revision: 1 }),
      computeStoryHash: () => HASH_A,
      matchesStoryHash: () => true,
      epicContext: {
        candidateId: 'cand-1',
        candidateVersion: 1,
        candidateDigest: HASH_A,
        seedEvidenceId: 'seed-2',
        seedEvidenceDigest: HASH_C,
        policyRevisionId: 'pol-rev-2',
        effectivePolicyDigest: HASH_C,
        visualIntentContractRevisionId: 'vic-2',
        visualIntentContractDigest: HASH_C
      },
      remoteIssueStates: new Map([
        [
          story1.id,
          {
            exists: true,
            state: 'open',
            remoteContentSha256: HASH_C,
            provenanceValid: false
          }
        ]
      ])
    });

    expect(report.conflictedCount).toBe(1);
    expect(report.impactedCount).toBe(1);
    const s1 = report.stories.find((s) => s.storyId === story1.id)!;
    const s2 = report.stories.find((s) => s.storyId === story2.id)!;
    expect(s1.classification).toBe('CONFLICTED');
    expect(s1.causes.map((c) => c.category)).toEqual(
      expect.arrayContaining([
        'BASELINE_SUPERSEDED',
        'ARCHITECTURE_POLICY_CHANGED',
        'GREENFIELD_SEED_EVIDENCE_CHANGED',
        'DESIGN_REVISION_CHANGED',
        'EXTERNAL_ISSUE_EDITED'
      ])
    );
    expect(s2.classification).toBe('IMPACTED');
  });

  it('round-trips stripSdlcProvenanceComment with computeRenderedSdlcIssueDigest', () => {
    const reqRev = createRequirementRevision({
      id: createRequirementRevisionId('REQ-1-v1'),
      requirementId: createRequirementId('REQ-1'),
      revision: 1,
      statement: 'User can export backlog',
      category: 'business-rule',
      origin: 'INFERRED',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence: [
        {
          sourceRevisionId: createSourceRevisionId('src-rev-1'),
          locator: createEvidenceLocator('line:1-2')
        }
      ],
      rationale: 'Core MVP',
      actorId: createActorId('actor-1')
    });
    const baseline = createRequirementsBaseline({
      id: createRequirementsBaselineId('BASE-1'),
      requirements: [reqRev],
      policyConstraints: [],
      createdAt: NOW,
      createdBy: createReviewerId('actor-1')
    });
    const story = createStory({
      id: createStoryId('STORY-1'),
      title: 'Export Backlog',
      narrative: { role: 'founder', feature: 'export stories', benefit: 'run SDLC' },
      acceptanceCriteria: ['Export creates issue'],
      scenarios: [
        {
          title: 'Happy path',
          requirementRevisionIds: [reqRev.id],
          steps: [
            { keyword: 'Given', text: 'ready' },
            { keyword: 'When', text: 'exported' },
            { keyword: 'Then', text: 'created' }
          ]
        }
      ],
      gherkinText: 'Feature: Export\nScenario: Create\nGiven ready\nWhen exported\nThen created',
      requirementRevisionIds: [reqRev.id],
      baselineId: baseline.id,
      richSpecification: {
        objective: 'Implement authorized GitHub backlog export with idempotency.',
        inScope: ['Authorized export'],
        outOfScope: ['Direct SDLC control'],
        businessRules: [
          {
            ruleId: 'BR-1',
            normativeText: 'Require human approval before GitHub mutation',
            sourceRefIds: [reqRev.id],
            authorityKind: 'requirement-revision'
          }
        ],
        nfrs: [],
        sharedContractInputsOutputs: [],
        behavioralAc: [],
        negativeCases: [],
        prerequisiteLinks: []
      }
    });

    const rendered = renderSdlcGitHubIssue(
      {
        targetContainer: 'acme/repo',
        story,
        baseline,
        requirements: [reqRev],
        policyConstraints: [],
        engineeringDecisions: [],
        prerequisites: [],
        storyContentHash: HASH_A,
        sdlcContext: {
          productId: PRODUCT_ID,
          initiativeId: INITIATIVE_ID,
          candidateId: 'cand-1',
          candidateVersion: 1,
          candidateDigest: HASH_A,
          seedEvidenceId: 'seed-1',
          seedEvidenceDigest: HASH_B,
          targetCommitSha: '1234567890abcdef1234567890abcdef12345678'
        }
      },
      { mode: 'preview', targetContainer: 'acme/repo' }
    );

    const stripped = stripSdlcProvenanceComment(rendered.body.replace(/\n/g, '\r\n'));
    const recomputed = computeRenderedSdlcIssueDigest({
      rendererVersion: SDLC_ISSUE_RENDERER_VERSION,
      storyId: story.id,
      targetContainer: 'acme/repo',
      title: rendered.title,
      canonicalBodyWithoutHash: stripped
    });
    expect(recomputed).toBe(rendered.renderedContentHash);
    expect(rendered.body).toContain('solutions-studio:export:v1:prod-149:init-149:STORY-1');
    expect(rendered.body).toContain('seed-1');

    const conflictDigest = computeConflictPreviewDigest([
      { storyId: story.id, classification: 'CURRENT', causes: [] }
    ]);
    expect(conflictDigest).toMatch(/^[a-f0-9]{64}$/);

    const run = createEpicExportRun({
      id: 'run-1',
      scope: SCOPE,
      candidateId: 'cand-1',
      candidateVersion: 1,
      candidateDigest: HASH_A,
      handoffPackageDigest: HASH_B,
      disclosurePreviewDigest: HASH_C,
      operationMode: 'initial-or-resume',
      status: 'completed',
      targetContainer: 'acme/repo',
      authorizedBy: 'actor-1',
      authorizedAt: NOW,
      allRequiredMappingsVerified: true
    });
    expect(run.allRequiredMappingsVerified).toBe(true);
  });
});
