import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  createAuthenticatedActor,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createProductId,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  createStoryId,
  deriveEpicStorySetStoryId,
  type EpicCompilationCandidate
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../../src/application/ports/identity/IAuthorizationPolicy.js';
import type { IGenerationGateway } from '../../../src/application/ports/generation/IGenerationGateway.js';
import { GenerateStoriesProjectionUseCase } from '../../../src/application/use-cases/GenerateStoriesProjectionUseCase.js';
import { ApproveEpicStorySetUseCase } from '../../../src/application/use-cases/epic-compilation/ApproveEpicStorySetUseCase.js';
import { CompileEpicStorySetUseCase } from '../../../src/application/use-cases/epic-compilation/CompileEpicStorySetUseCase.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemEpicCompilationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { GherkinValidatorAdapter } from '../../../src/infrastructure/validation/GherkinValidatorAdapter.js';

const NOW = createInstant('2026-12-23T05:00:00.000Z');
const PRODUCT_ID = createProductId('prod-143');
const INITIATIVE_ID = createInitiativeId('init-143');
const SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);
const CANDIDATE_ID = createEpicCompilationCandidateId('cand-143');
const BASELINE_ID = createRequirementsBaselineId('base-143');
const REQ_1 = createRequirementRevisionId('REQ-1-R1');
const REQ_2 = createRequirementRevisionId('REQ-2-R1');
const DIGEST_A = 'a'.repeat(64);

const HUMAN_ACTOR = createAuthenticatedActor({
  id: 'founder-1',
  name: 'Founder',
  actorType: 'human',
  capabilities: ['product:manage']
});

const ALLOW_AUTHZ: IAuthorizationPolicy = {
  authorize: vi.fn(),
  isAuthorized: vi.fn().mockResolvedValue(true)
};

async function seedBaseline(repo: FilesystemRequirementsRepository) {
  const rev1 = createRequirementRevision({
    id: REQ_1,
    requirementId: createRequirementId('REQ-1'),
    revision: 1,
    statement: 'User can sign in with email',
    category: 'business-rule',
    origin: 'ASSUMED',
    reviewState: 'ACCEPTED',
    resolutionState: 'CLEAR',
    scope: SCOPE
  });
  const rev2 = createRequirementRevision({
    id: REQ_2,
    requirementId: createRequirementId('REQ-2'),
    revision: 1,
    statement: 'User can view billing invoices',
    category: 'business-rule',
    origin: 'ASSUMED',
    reviewState: 'ACCEPTED',
    resolutionState: 'CLEAR',
    scope: SCOPE
  });
  await repo.saveRequirementRevision(rev1);
  await repo.saveRequirementRevision(rev2);

  const baseline = createRequirementsBaseline({
    id: BASELINE_ID,
    requirements: [rev1, rev2],
    policyConstraints: [],
    createdBy: createReviewerId('founder-1'),
    createdAt: NOW,
    scope: SCOPE
  });
  await repo.saveRequirementsBaseline(baseline);
  return baseline;
}

function makeCandidate(): EpicCompilationCandidate {
  const manifest = createEpicCompilationInputManifest({
    productId: PRODUCT_ID,
    initiativeId: INITIATIVE_ID,
    originKind: 'direct-epic',
    target: createEpicCompilationTarget({
      mode: 'greenfield-planning-only',
      prospectiveRepositorySlug: 'org-app',
      targetStatus: 'prospective-unseeded'
    }),
    approvedBaselineId: BASELINE_ID,
    approvedBaselineDigest: DIGEST_A,
    designBranch: {
      mode: 'no-design',
      required: false
    }
  });
  return {
    id: CANDIDATE_ID,
    productId: PRODUCT_ID,
    initiativeId: INITIATIVE_ID,
    candidateVersion: 1,
    version: 1,
    originKind: 'direct-epic',
    inputManifest: manifest,
    lifecycleStatus: 'running',
    approvalStatus: 'unapproved',
    stages: [],
    jobId: 'job-1' as any,
    readiness: {
      status: 'blocked',
      isExecutionReady: false,
      isPlanningOnly: false,
      isPlanningDownloadable: false,
      canApproveForExecution: false,
      blockers: [],
      evaluatedAt: NOW
    },
    candidateDigest: DIGEST_A,
    createdBy: 'founder-1' as any,
    createdAt: NOW,
    updatedAt: NOW
  };
}

describe('EpicStorySet UseCases & Staging/Atomic Promotion (#143)', () => {
  it('GenerateStoriesProjectionUseCase supports persist: false and exact targetRequirementRevisionIds scoping', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'story-set-gen-'));
    try {
      const repo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
      await seedBaseline(repo);

      const gateway: IGenerationGateway = {
        generate: vi.fn().mockResolvedValue({
          text: [
            `# @baseline ${BASELINE_ID}`,
            `# @requirements ${REQ_1}`,
            'Feature: Auth sign in',
            '  As a user',
            '  I want to sign in',
            '  So that I can access my account',
            '',
            `  @requirements:${REQ_1}`,
            '  Scenario: Email sign in',
            '    Given a registered user',
            '    When they submit valid credentials',
            '    Then they are signed in'
          ].join('\n'),
          metadata: { model: 'fake-model' }
        })
      };

      const useCase = new GenerateStoriesProjectionUseCase(
        gateway,
        new GherkinValidatorAdapter(),
        repo,
        'fake'
      );

      const result = await useCase.execute({
        baselineId: BASELINE_ID,
        id: createStoryId('STORY-SCOPED-1'),
        targetRequirementRevisionIds: [REQ_1],
        persist: false,
        autoRecordDiscoveries: false,
        scope: SCOPE
      });

      expect(result.story.requirementRevisionIds).toEqual([REQ_1]);
      expect(result.projectionRecord).toBeDefined();
      // Nothing written to live repository
      const persistedStories = await repo.listStories(BASELINE_ID, SCOPE);
      expect(persistedStories).toHaveLength(0);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('CompileEpicStorySetUseCase checkpoints slices, prevents retry duplicates, and ApproveEpicStorySetUseCase promotes atomically with crash recovery', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'story-set-e2e-'));
    try {
      const reqRepo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
      const jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
      const epicRepo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
      await seedBaseline(reqRepo);

      const candidate = makeCandidate();
      vi.spyOn(epicRepo, 'getCandidate').mockResolvedValue(candidate);

      let genCalls = 0;
      const gateway: IGenerationGateway = {
        generate: vi.fn().mockImplementation(async ({ prompt }) => {
          genCalls++;
          if (prompt.includes('Decompose this epic')) {
            return {
              text: JSON.stringify({
                strategy: 'brownfield-capability-slices',
                slicingRationale: 'Separate auth and billing slices',
                slices: [
                  {
                    sliceKey: 'auth',
                    title: 'User Authentication',
                    sliceKind: 'domain-capability',
                    objective: 'Allow users to sign in with email',
                    inScope: ['Email sign-in'],
                    outOfScope: ['Billing'],
                    requirementRevisionIds: [REQ_1],
                    prerequisiteSliceKeys: [],
                    independentVerificationSummary: 'Verify sign-in'
                  },
                  {
                    sliceKey: 'billing',
                    title: 'Billing Invoices',
                    sliceKind: 'domain-capability',
                    objective: 'Allow users to view billing invoices',
                    inScope: ['Invoice list'],
                    outOfScope: ['Authentication'],
                    requirementRevisionIds: [REQ_2],
                    prerequisiteSliceKeys: ['auth'],
                    independentVerificationSummary: 'Verify invoice list'
                  }
                ],
                uncoveredRequirements: [],
                excludedOperatorSeedTaskIds: [],
                splitDecisions: [
                  'malformed-string-entry',
                  { originalSliceKey: '', resultingSliceKeys: ['s1'], rationale: '' },
                  {
                    originalSliceKey: 's-orig',
                    resultingSliceKeys: ['s1', 's2'],
                    rationale: ''
                  }
                ]
              }),
              metadata: { model: 'fake-model' }
            };
          }
          const isAuth = prompt.includes(REQ_1);
          const reqId = isAuth ? REQ_1 : REQ_2;
          const prereqId = deriveEpicStorySetStoryId(CANDIDATE_ID, 'auth');
          return {
            text: [
              `# @baseline ${BASELINE_ID}`,
              `# @requirements ${reqId}`,
              !isAuth ? `# @depends-on: ${prereqId}` : '',
              `Feature: ${isAuth ? 'Auth' : 'Billing'}`,
              '  As a user',
              `  I want ${isAuth ? 'auth' : 'billing'}`,
              '  So that I get value',
              '',
              `  @requirements:${reqId}`,
              `  Scenario: ${isAuth ? 'Sign in' : 'View invoices'}`,
              '    Given a user',
              '    When they act',
              '    Then it works'
            ]
              .filter(Boolean)
              .join('\n'),
            metadata: { model: 'fake-model' }
          };
        })
      };

      const genStories = new GenerateStoriesProjectionUseCase(
        gateway,
        new GherkinValidatorAdapter(),
        reqRepo,
        'fake'
      );
      const compileUseCase = new CompileEpicStorySetUseCase(
        epicRepo,
        reqRepo,
        genStories,
        gateway,
        ALLOW_AUTHZ
      );

      const compiled = await compileUseCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        actor: HUMAN_ACTOR
      });

      expect(compiled.storySetRevision.status).toBe('READY_FOR_APPROVAL');
      expect(compiled.storySetRevision.promotionStatus).toBe('staged');
      expect(compiled.storySetRevision.stagedStories).toHaveLength(2);
      // Staged stories are NOT yet in live IRequirementsRepository
      expect(await reqRepo.listStories(BASELINE_ID, SCOPE)).toHaveLength(0);

      // Retry reuses existing READY_FOR_APPROVAL revision without duplicate generation
      const callsBeforeRetry = genCalls;
      const retried = await compileUseCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        actor: HUMAN_ACTOR
      });
      expect(retried.reusedExisting).toBe(true);
      expect(genCalls).toBe(callsBeforeRetry);

      // Approve promotes all stories atomically
      const approveUseCase = new ApproveEpicStorySetUseCase(epicRepo, reqRepo, ALLOW_AUTHZ);
      const approved = await approveUseCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        revisionId: compiled.storySetRevision.id,
        expectedStorySetContentDigest: compiled.storySetRevision.storySetContentDigest,
        actor: HUMAN_ACTOR
      });

      expect(approved.storySetRevision.status).toBe('APPROVED');
      expect(approved.storySetRevision.promotionStatus).toBe('promoted');
      expect(approved.promotedStoryIds).toHaveLength(2);

      const liveStories = await reqRepo.listStories(BASELINE_ID, SCOPE);
      expect(liveStories).toHaveLength(2);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('FilesystemRequirementsRepository.promoteStorySetAtomic rolls back all items on mid-batch failure', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'story-set-rollback-'));
    try {
      const reqRepo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
      await seedBaseline(reqRepo);

      const story1Id = createStoryId('STORY-RB-1');
      const story2Id = createStoryId('STORY-RB-2');
      const makeItem = (id: typeof story1Id, reqId: typeof REQ_1) => ({
        story: {
          id,
          baselineId: BASELINE_ID,
          projectionId: `PROJ-${id}`,
          title: `Title ${id}`,
          narrative: { role: 'User', feature: 'Feat', benefit: 'Ben' },
          requirementRevisionIds: [reqId],
          scenarios: [
            {
              title: 'Sc',
              requirementRevisionIds: [reqId],
              steps: [{ keyword: 'Given' as const, text: 'x' }]
            }
          ],
          acceptanceCriteria: ['Sc'],
          gherkinText: 'Feature: X',
          metadata: {
            baselineId: BASELINE_ID,
            requirementRevisionIds: [reqId],
            artifactType: 'stories' as const,
            declaredProvenance: { baselineId: BASELINE_ID, requirementRevisionIds: [reqId] },
            configuredExecution: { provider: 'fake', artifactType: 'stories' as const },
            measuredVerification: {
              repairsNeeded: 0,
              attemptCount: 1,
              contentHash: DIGEST_A,
              verifiedAt: NOW
            }
          },
          createdAt: NOW,
          scope: SCOPE
        },
        projection: {
          id: `PROJ-${id}`,
          baselineId: BASELINE_ID,
          requirementRevisionIds: [reqId],
          artifactType: 'stories',
          content: 'Feature: X',
          metadata: {
            baselineId: BASELINE_ID,
            requirementRevisionIds: [reqId],
            artifactType: 'stories' as const,
            declaredProvenance: { baselineId: BASELINE_ID, requirementRevisionIds: [reqId] },
            configuredExecution: { provider: 'fake', artifactType: 'stories' as const },
            measuredVerification: {
              repairsNeeded: 0,
              attemptCount: 1,
              contentHash: DIGEST_A,
              verifiedAt: NOW
            }
          },
          createdAt: NOW,
          scope: SCOPE
        }
      });

      // Item 1 creates, Item 2 attempts update on non-existent story -> must roll back Item 1
      await expect(
        reqRepo.promoteStorySetAtomic({
          baselineId: BASELINE_ID,
          scope: SCOPE,
          items: [
            { ...makeItem(story1Id, REQ_1), mode: 'create' },
            { ...makeItem(story2Id, REQ_2), mode: 'update', expectedStoryVersion: 1 }
          ]
        })
      ).rejects.toThrow();

      expect(await reqRepo.getStory(story1Id, SCOPE)).toBeUndefined();
      expect(await reqRepo.listStories(BASELINE_ID, SCOPE)).toHaveLength(0);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('resumes from per-slice checkpoint after mid-batch slice failure without re-invoking generation for already-valid slices', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'story-set-resume-'));
    try {
      const reqRepo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
      const jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
      const epicRepo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
      await seedBaseline(reqRepo);

      const candidate = makeCandidate();
      vi.spyOn(epicRepo, 'getCandidate').mockResolvedValue(candidate);

      let slice1GenCalls = 0;
      let slice2GenCalls = 0;
      let failSlice2 = true;

      const gateway: IGenerationGateway = {
        generate: vi.fn().mockImplementation(async ({ prompt }) => {
          if (prompt.includes('EPIC_STORY_SET_DECOMPOSITION_V1')) {
            return {
              text: JSON.stringify({
                strategy: 'brownfield-capability-slices',
                slicingRationale: 'Separate auth and billing slices',
                slices: [
                  {
                    sliceKey: 'auth',
                    title: 'User Authentication',
                    sliceKind: 'domain-capability',
                    objective: 'Allow users to sign in with email',
                    inScope: ['Email sign-in'],
                    outOfScope: ['Billing'],
                    requirementRevisionIds: [REQ_1],
                    prerequisiteSliceKeys: [],
                    independentVerificationSummary: 'Verify sign-in'
                  },
                  {
                    sliceKey: 'billing',
                    title: 'Billing Invoices',
                    sliceKind: 'domain-capability',
                    objective: 'Allow users to view billing invoices',
                    inScope: ['Invoice list'],
                    outOfScope: ['Authentication'],
                    requirementRevisionIds: [REQ_2],
                    prerequisiteSliceKeys: ['auth'],
                    independentVerificationSummary: 'Verify invoice list'
                  }
                ],
                uncoveredRequirements: [],
                excludedOperatorSeedTaskIds: [],
                splitDecisions: [
                  'malformed-string-entry',
                  { originalSliceKey: '', resultingSliceKeys: ['s1'], rationale: '' },
                  {
                    originalSliceKey: 's-orig',
                    resultingSliceKeys: ['s1', 's2'],
                    rationale: ''
                  }
                ]
              }),
              metadata: { model: 'fake-model' }
            };
          }

          if (prompt.includes(REQ_1)) {
            slice1GenCalls++;
            return {
              text: [
                `# @baseline ${BASELINE_ID}`,
                `# @requirements ${REQ_1}`,
                'Feature: Auth',
                '  As a user',
                '  I want auth',
                '  So that I get value',
                '',
                `  @requirements:${REQ_1}`,
                '  Scenario: Sign in',
                '    Given a user',
                '    When they act',
                '    Then it works'
              ].join('\n'),
              metadata: { model: 'fake-model' }
            };
          }

          slice2GenCalls++;
          if (failSlice2) {
            throw new Error('Transient LLM timeout on slice 2');
          }
          const prereqId = deriveEpicStorySetStoryId(CANDIDATE_ID, 'auth');
          return {
            text: [
              `# @baseline ${BASELINE_ID}`,
              `# @requirements ${REQ_2}`,
              `# @depends-on: ${prereqId}`,
              'Feature: Billing',
              '  As a user',
              '  I want billing',
              '  So that I get value',
              '',
              `  @requirements:${REQ_2}`,
              '  Scenario: View invoices',
              '    Given a user',
              '    When they act',
              '    Then it works'
            ].join('\n'),
            metadata: { model: 'fake-model' }
          };
        })
      };

      const genStories = new GenerateStoriesProjectionUseCase(
        gateway,
        new GherkinValidatorAdapter(),
        reqRepo,
        'fake'
      );
      const compileUseCase = new CompileEpicStorySetUseCase(
        epicRepo,
        reqRepo,
        genStories,
        gateway,
        ALLOW_AUTHZ
      );

      // Attempt 1: slice 1 succeeds, slice 2 fails -> PENDING_DECISIONS with slice 1 checkpointed
      const attempt1 = await compileUseCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        actor: HUMAN_ACTOR
      });
      expect(attempt1.storySetRevision.status).toBe('PENDING_DECISIONS');
      expect(attempt1.storySetRevision.stagedStories[0]?.status).toBe('generated');
      expect(attempt1.storySetRevision.stagedStories[1]?.status).toBe('generation-failed');
      expect(slice1GenCalls).toBe(1);
      expect(slice2GenCalls).toBe(1);

      // Attempt 2: slice 2 now succeeds; slice 1 checkpoint must be reused without re-invoking generation
      failSlice2 = false;
      const attempt2 = await compileUseCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        actor: HUMAN_ACTOR
      });
      expect(attempt2.reusedExisting).toBe(false);
      expect(attempt2.storySetRevision.id).toBe(attempt1.storySetRevision.id);
      expect(attempt2.storySetRevision.status).toBe('READY_FOR_APPROVAL');
      expect(slice1GenCalls).toBe(1);
      expect(slice2GenCalls).toBe(2);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('rejects malformed JSON and invalid enum values in decomposition plan with EpicStorySetValidationError', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'story-set-enum-'));
    try {
      const reqRepo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
      const jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
      const epicRepo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
      await seedBaseline(reqRepo);

      const candidate = makeCandidate();
      vi.spyOn(epicRepo, 'getCandidate').mockResolvedValue(candidate);

      const badJsonGateway: IGenerationGateway = {
        generate: vi.fn().mockResolvedValue({ text: 'not valid json {{{', metadata: {} })
      };
      const genStories = new GenerateStoriesProjectionUseCase(
        badJsonGateway,
        new GherkinValidatorAdapter(),
        reqRepo,
        'fake'
      );
      const compileBadJson = new CompileEpicStorySetUseCase(
        epicRepo,
        reqRepo,
        genStories,
        badJsonGateway,
        ALLOW_AUTHZ
      );
      await expect(
        compileBadJson.execute({
          productId: PRODUCT_ID,
          initiativeId: INITIATIVE_ID,
          candidateId: CANDIDATE_ID,
          actor: HUMAN_ACTOR
        })
      ).rejects.toThrow('not valid JSON');

      const badEnumGateway: IGenerationGateway = {
        generate: vi.fn().mockResolvedValue({
          text: JSON.stringify({
            strategy: 'bogus-strategy',
            slices: [
              {
                sliceKey: 's1',
                title: 'S1',
                sliceKind: 'domain-capability',
                objective: 'Obj',
                requirementRevisionIds: [REQ_1]
              }
            ]
          }),
          metadata: {}
        })
      };
      const compileBadEnum = new CompileEpicStorySetUseCase(
        epicRepo,
        reqRepo,
        genStories,
        badEnumGateway,
        ALLOW_AUTHZ
      );
      await expect(
        compileBadEnum.execute({
          productId: PRODUCT_ID,
          initiativeId: INITIATIVE_ID,
          candidateId: CANDIDATE_ID,
          actor: HUMAN_ACTOR
        })
      ).rejects.toThrow('Invalid decomposition strategy');

      // Verify 1-attempt schema repair recovers from an invalid first response and parses sharedDesignRefs
      let repairAttempt = 0;
      const seenPrompts: string[] = [];
      const selfHealingGateway: IGenerationGateway = {
        generate: async (req) => {
          seenPrompts.push(req.prompt);
          if (req.prompt.includes('EPIC_STORY_SET_DECOMPOSITION_V1')) {
            repairAttempt++;
            if (repairAttempt === 1) {
              return { text: '{"strategy":"bad-enum","slices":[]}', metadata: {} };
            }
            return {
              text: JSON.stringify({
                strategy: 'brownfield-capability-slices',
                slicingRationale: 'Recovered valid decomposition',
                slices: [
                  {
                    sliceKey: 's1',
                    title: 'Slice 1',
                    sliceKind: 'domain-capability',
                    objective: 'Deliver REQ 1',
                    requirementRevisionIds: [REQ_1],
                    prerequisiteSliceKeys: [],
                    independentVerificationSummary: 'Verify REQ 1',
                    sharedDesignRefs: {
                      contractKeys: ['api-contract-1'],
                      integrationBoundaryKeys: ['core-boundary']
                    }
                  },
                  {
                    sliceKey: 's2',
                    title: 'Slice 2',
                    sliceKind: 'domain-capability',
                    objective: 'Deliver REQ 2',
                    requirementRevisionIds: [REQ_2],
                    prerequisiteSliceKeys: ['s1'],
                    independentVerificationSummary: 'Verify REQ 2'
                  }
                ],
                uncoveredRequirements: [],
                excludedOperatorSeedTaskIds: [],
                splitDecisions: [
                  'malformed-string-entry',
                  { originalSliceKey: '', resultingSliceKeys: ['s1'], rationale: '' },
                  {
                    originalSliceKey: 's-orig',
                    resultingSliceKeys: ['s1', 's2'],
                    rationale: ''
                  }
                ]
              }),
              metadata: {}
            };
          }
          const reqTag = req.prompt.includes(REQ_1) ? REQ_1 : REQ_2;
          return {
            text: `# @baseline ${BASELINE_ID}\n# @requirements ${reqTag}\nFeature: Story\n  As a founder\n  I want to verify slice\n  So that requirements pass\n\n  @requirements:${reqTag}\n  Scenario: Works\n    Given ready\n    When invoked\n    Then done`,
            metadata: {}
          };
        }
      };

      const healedGenStories = new GenerateStoriesProjectionUseCase(
        selfHealingGateway,
        new GherkinValidatorAdapter(),
        reqRepo,
        'fake'
      );
      const compileHealed = new CompileEpicStorySetUseCase(
        epicRepo,
        reqRepo,
        healedGenStories,
        selfHealingGateway,
        ALLOW_AUTHZ
      );
      const healed = await compileHealed.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        actor: HUMAN_ACTOR,
        forceRecompile: true
      });
      expect(repairAttempt).toBe(2);
      expect(seenPrompts[0]).toContain('Allowed strategy values:');
      expect(seenPrompts[0]).toContain('Allowed sliceKind values:');
      expect(
        healed.storySetRevision.decompositionPlan.slices[0]?.sharedDesignRefs?.contractKeys
      ).toEqual(['api-contract-1']);
      // Slice 2 omitted # @depends-on in its Gherkin text, yet still synced authoritative DAG dependencies
      const stagedSlice2 = healed.storySetRevision.stagedStories.find((s) => s.sliceKey === 's2');
      expect(stagedSlice2?.status).toBe('generated');
      expect(stagedSlice2?.story?.dependencies).toEqual([
        healed.storySetRevision.decompositionPlan.slices[0]!.storyId
      ]);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('emits per-screen VIS-CHECK entries and derives real or not-applicable negative cases instead of blind NEG-1 placeholder (#245)', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-story-245-'));
    try {
      const reqRepo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
      const jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
      const epicRepo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
      await seedBaseline(reqRepo);

      const baseCandidate = makeCandidate();
      const candidate = {
        ...baseCandidate,
        inputManifest: {
          ...baseCandidate.inputManifest,
          designBranch: { mode: 'design-first' as const, required: true }
        }
      };
      vi.spyOn(epicRepo, 'getCandidate').mockResolvedValue(candidate);
      vi.spyOn(epicRepo, 'getLatestVisualIntentContractRevision').mockResolvedValue({
        id: 'vic-rev-245',
        contractId: 'vic-245',
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        revisionNumber: 1,
        status: 'APPROVED',
        authorityClassification: 'founder-approved-visual-intent',
        designEvidenceMode: 'provider-visual-inspection',
        pinnedInputs: {
          candidateId: CANDIDATE_ID,
          baselineId: BASELINE_ID,
          baselineDigest: DIGEST_A
        },
        screens: [
          {
            screenId: 'morning-dashboard',
            label: 'Morning Dashboard',
            route: '/',
            viewports: ['desktop-1280', 'tablet-820'],
            states: [{ stateKind: 'success', stateLabel: 'Success', coverageStatus: 'covered' }],
            layoutExpectations: ['Layout'],
            interactionExpectations: ['Click'],
            accessibilityExpectations: ['A11y'],
            sourceReferences: [],
            linkedRequirementRevisionIds: [REQ_1],
            applicableStoryKeys: [],
            objectiveVerificationCriteria: ['Verify']
          },
          {
            screenId: 'morning-sync-failed',
            label: 'Morning Sync Failed',
            route: '/',
            viewports: ['desktop-1280', 'tablet-820'],
            states: [{ stateKind: 'error', stateLabel: 'Error', coverageStatus: 'covered' }],
            layoutExpectations: ['Error banner'],
            interactionExpectations: ['Retry'],
            accessibilityExpectations: ['Alert role'],
            sourceReferences: [],
            linkedRequirementRevisionIds: [REQ_1],
            applicableStoryKeys: [],
            objectiveVerificationCriteria: ['Verify error']
          }
        ],
        componentTokenRules: [],
        referenceOnlyAssets: [],
        unverifiedVisualClaims: [],
        deviationsAndUnknowns: [],
        resolvedSharedDesignDivergenceKeys: [],
        contractInputDigest: DIGEST_A,
        contractContentDigest: DIGEST_A,
        createdBy: 'user-founder',
        createdAt: NOW,
        updatedAt: NOW
      } as never);

      const gateway: IGenerationGateway = {
        generate: async (req) => {
          if (req.prompt.includes('EPIC_STORY_SET_DECOMPOSITION_V1')) {
            return {
              text: JSON.stringify({
                strategy: 'brownfield-capability-slices',
                slicingRationale: 'Split pure domain and multi-screen UI',
                slices: [
                  {
                    sliceKey: 'domain-calc',
                    title: 'Pure Domain Scoring',
                    sliceKind: 'domain-capability',
                    objective: 'Calculate priority score deterministically',
                    inScope: ['Deterministic scoring'],
                    outOfScope: ['HTTP routes'],
                    requirementRevisionIds: [REQ_1],
                    prerequisiteSliceKeys: [],
                    independentVerificationSummary: 'Domain unit tests'
                  },
                  {
                    sliceKey: 'ui-morning',
                    title: 'Morning Dashboard UI',
                    sliceKind: 'ui-capability',
                    objective: 'Render morning dashboard and sync failure state',
                    inScope: ['Dashboard UI'],
                    outOfScope: ['Settings'],
                    requirementRevisionIds: [REQ_2],
                    prerequisiteSliceKeys: ['domain-calc'],
                    independentVerificationSummary: 'Playwright UI tests',
                    uiDesignRefs: {
                      screenRefs: [
                        { screenId: 'morning-dashboard', coveredStates: ['success'] },
                        { screenId: 'morning-sync-failed', coveredStates: ['error'] }
                      ]
                    }
                  }
                ]
              }),
              metadata: {}
            };
          }
          if (req.prompt.includes(REQ_1)) {
            return {
              text: `# @baseline ${BASELINE_ID}\n# @requirements ${REQ_1}\nFeature: Scoring\n  As a user\n  I want to compute scores\n  So that items are ordered\n\n  @requirements:${REQ_1}\n  Scenario: Compute score\n    Given valid items\n    When score is computed\n    Then deterministic score is returned`,
              metadata: {}
            };
          }
          return {
            text: `# @baseline ${BASELINE_ID}\n# @requirements ${REQ_2}\nFeature: Dashboard\n  As a user\n  I want to view dashboard\n  So that I see sync status\n\n  @requirements:${REQ_2}\n  Scenario: Sync failed banner shown\n    Given calendar sync fails\n    When morning dashboard loads\n    And sync error details are present\n    Then error banner is displayed\n    And retry action is offered`,
            metadata: {}
          };
        }
      };

      const genStories = new GenerateStoriesProjectionUseCase(
        gateway,
        new GherkinValidatorAdapter(),
        reqRepo,
        'fake'
      );
      const compile = new CompileEpicStorySetUseCase(
        epicRepo,
        reqRepo,
        genStories,
        gateway,
        ALLOW_AUTHZ
      );
      const res = await compile.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        actor: HUMAN_ACTOR
      });

      const domainStory = res.storySetRevision.stagedStories.find(
        (s) => s.sliceKey === 'domain-calc'
      )?.story;
      const uiStory = res.storySetRevision.stagedStories.find(
        (s) => s.sliceKey === 'ui-morning'
      )?.story;

      expect(domainStory?.richSpecification?.negativeCases[0]?.category).toBe('not-applicable');
      expect(domainStory?.richSpecification?.negativeCases[0]?.trigger).not.toContain(
        'Invalid or unauthorized input submitted during'
      );

      expect(uiStory?.richSpecification?.negativeCases[0]?.category).toBe('error-handling');
      expect(uiStory?.richSpecification?.negativeCases[0]?.trigger).toContain(
        'calendar sync fails'
      );
      expect(uiStory?.richSpecification?.negativeCases[0]?.trigger).toContain(
        'And sync error details are present'
      );
      expect(uiStory?.richSpecification?.negativeCases[0]?.expectedOutcome).toContain(
        'Then error banner is displayed'
      );
      expect(uiStory?.richSpecification?.negativeCases[0]?.expectedOutcome).toContain(
        'And retry action is offered'
      );
      expect(uiStory?.richSpecification?.negativeCases[0]?.expectedOutcome).not.toContain(
        'sync error details'
      );

      const visChecks = uiStory?.richSpecification?.visualAc?.visualVerificationChecks ?? [];
      expect(visChecks).toHaveLength(2);
      expect(visChecks[0]?.checkId).toBe('VIS-CHECK-1');
      expect(visChecks[0]?.target).toContain('morning-dashboard');
      expect(visChecks[1]?.checkId).toBe('VIS-CHECK-2');
      expect(visChecks[1]?.target).toContain('morning-sync-failed');
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('reconciles layout gaps onto owning slices and propagates layer-scoped stack constraints (#246)', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-story-246-'));
    try {
      const reqRepo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
      const jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
      const epicRepo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
      const {
        createRepositoryContextSnapshot,
        createRepositorySnapshotId,
        createRegisteredRepositoryId
      } = await import('@solutions-studio/domain');

      const rev1 = createRequirementRevision({
        id: REQ_1,
        requirementId: createRequirementId('REQ-1'),
        revision: 1,
        statement:
          'Scaffold apps/web with Next.js App Router, Tailwind CSS, and PostgreSQL persistence.',
        category: 'business-rule',
        origin: 'ASSUMED',
        reviewState: 'ACCEPTED',
        resolutionState: 'CLEAR',
        scope: SCOPE
      });
      const rev2 = createRequirementRevision({
        id: REQ_2,
        requirementId: createRequirementId('REQ-2'),
        revision: 1,
        statement: 'Render operator dashboard summary.',
        category: 'business-rule',
        origin: 'ASSUMED',
        reviewState: 'ACCEPTED',
        resolutionState: 'CLEAR',
        scope: SCOPE
      });
      await reqRepo.saveRequirementRevision(rev1);
      await reqRepo.saveRequirementRevision(rev2);
      const baseline = createRequirementsBaseline({
        id: BASELINE_ID,
        requirements: [rev1, rev2],
        policyConstraints: [],
        createdBy: createReviewerId('founder-1'),
        createdAt: NOW,
        scope: SCOPE
      });
      await reqRepo.saveRequirementsBaseline(baseline);

      const snapshot = createRepositoryContextSnapshot({
        id: createRepositorySnapshotId('snap-246'),
        productId: PRODUCT_ID,
        repositoryId: createRegisteredRepositoryId('repo-246'),
        provider: 'github',
        repositorySlug: 'acme/cockpit',
        branch: 'main',
        commitSha: '1234567890abcdef1234567890abcdef12345678',
        sequenceNumber: 1,
        capturedAt: NOW,
        capturedBy: HUMAN_ACTOR.id,
        manifestDigest: DIGEST_A,
        manifest: {
          commitSha: '1234567890abcdef1234567890abcdef12345678',
          selectionPolicyVersion: '1.0',
          treeEntryCount: 2,
          treeTruncated: false,
          omittedSecretPathCount: 0,
          collectedFiles: [
            {
              path: 'packages/domain/src/placeholder.ts',
              blobSha: 'b'.repeat(40),
              contentHash: DIGEST_A,
              byteCount: 20,
              lineCount: 1,
              category: 'source',
              untrusted: true
            }
          ],
          omissions: [],
          totalBytesRead: 20,
          bounds: {
            maxTreeEntries: 100,
            maxFiles: 40,
            maxFileBytes: 10000,
            maxTotalBytes: 100000,
            maxTrackerItems: 100
          },
          completeness: 'complete',
          mutableMetadata: {
            capturedAt: NOW,
            issues: {
              available: true,
              itemCount: 0,
              truncated: false,
              snapshotHash: DIGEST_A,
              capturedAt: NOW,
              items: []
            },
            pullRequests: {
              available: true,
              itemCount: 0,
              truncated: false,
              snapshotHash: DIGEST_A,
              capturedAt: NOW,
              items: []
            }
          },
          modelMetadata: { analysisMode: 'structural_only' },
          workspaceProfile: {
            topLevelPackages: ['packages/domain'],
            topLevelApps: [],
            workspaceGlobs: ['packages/*'],
            rootScripts: { build: 'pnpm -r build', boundaries: 'depcruise packages' },
            boundaryCheckedRoots: ['packages'],
            ciWorkflows: [
              {
                path: '.github/workflows/ci.yml',
                provisionsPostgres: false,
                provisionsPlaywright: false
              }
            ],
            detectedPlaceholderDomainPaths: ['packages/domain/src/placeholder.ts']
          }
        },
        capabilityMap: { entries: [], contradictions: [], evidenceGaps: [] },
        designEvidence: {
          status: 'missing',
          authorityDistinction: 'observed_repository_convention',
          designDocs: [],
          tokensAndThemes: [],
          componentLibraries: [],
          uiRoutes: [],
          visualAndInteractionTests: [],
          contradictions: [],
          missingSignals: ['no-ui-found']
        }
      });
      await reqRepo.saveRepositoryContextSnapshot(snapshot);

      const manifest = createEpicCompilationInputManifest({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        originKind: 'direct-epic',
        target: createEpicCompilationTarget({
          mode: 'registered-execution',
          targetStatus: 'pinned-verified',
          repositoryId: createRegisteredRepositoryId('repo-246'),
          repositorySlug: 'acme/cockpit',
          repositorySnapshotId: snapshot.id,
          commitSha: '1234567890abcdef1234567890abcdef12345678',
          repositorySnapshotManifestDigest: DIGEST_A
        }),
        approvedBaselineId: BASELINE_ID,
        approvedBaselineDigest: DIGEST_A,
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        designBranch: { mode: 'no-design', required: false }
      });
      const candidate: EpicCompilationCandidate = {
        ...makeCandidate(),
        inputManifest: manifest
      };
      vi.spyOn(epicRepo, 'getCandidate').mockResolvedValue(candidate);
      vi.spyOn(epicRepo, 'getLatestArchitectureFoundationRevision').mockResolvedValue({
        id: 'found-246' as never,
        foundationId: 'f-246' as never,
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        revisionNumber: 1,
        status: 'APPROVED',
        planningMode: 'brownfield-delta',
        authorityClassification: 'founder-approved-foundation',
        rationaleSummary: 'Foundation',
        modelingSizingRationale: 'Layered TS',
        pinnedInputs: {
          policyId: 'pol-1',
          policyRevisionId: 'pol-1',
          policyRevisionNumber: 1,
          policyDigest: DIGEST_A,
          effectivePolicyDigest: DIGEST_A,
          policyProfileKind: 'standard',
          appliedExceptionRefs: [],
          approvedBaselineId: BASELINE_ID,
          approvedBaselineDigest: DIGEST_A,
          pinnedSourceRevisions: [],
          pinnedDecisionRevisions: [],
          targetContext: {
            targetMode: 'registered-execution',
            targetStatus: 'pinned-verified',
            architectureOrigin: 'brownfield',
            repoEvidenceState: 'verified-snapshot',
            repositoryId: createRegisteredRepositoryId('repo-246'),
            repositorySlug: 'acme/cockpit',
            repositorySnapshotId: snapshot.id,
            commitSha: '1234567890abcdef1234567890abcdef12345678',
            repositorySnapshotManifestDigest: DIGEST_A
          }
        },
        modelingProfile: 'pragmatic-ddd-clean-architecture',
        ubiquitousLanguage: [],
        boundedContexts: [],
        interactionContracts: [],
        domainModel: {
          modelingStyle: 'rich-ddd',
          entities: [],
          valueObjects: [],
          aggregates: [],
          invariants: [],
          ownershipAndTransactionBoundaries: []
        },
        layerArchitecture: {
          layers: [],
          applicationPorts: [],
          compositionRoots: [],
          packageModuleDirection: {
            allowedDirections: [],
            forbiddenDirections: [],
            domainPurityRule: 'pure'
          },
          dependencyRestrictions: []
        },
        testStrategy: {
          unit: ['vitest'],
          contract: ['vitest'],
          integration: ['pglite'],
          boundaryCheck: ['pnpm boundaries'],
          adversarialAndRegression: ['vitest']
        },
        technologyChoices: [
          {
            choiceKey: 'framework-web',
            category: 'framework',
            selection: 'Next.js App Router + Tailwind CSS in apps/web',
            rationale: 'Web UI',
            materiality: 'advisory',
            alignedWithPolicy: true,
            requiresFounderApproval: false,
            policyRuleKeys: []
          },
          {
            choiceKey: 'storage-db',
            category: 'storage',
            selection: 'PostgreSQL + Prisma',
            rationale: 'Persistence',
            materiality: 'advisory',
            alignedWithPolicy: true,
            requiresFounderApproval: false,
            policyRuleKeys: []
          }
        ],
        adrDrafts: [],
        bootstrapSpecification: {
          requiredRepositoryFiles: [],
          recommendedTooling: {
            language: 'TypeScript',
            packageManager: 'pnpm',
            testRunner: 'vitest',
            linter: 'eslint',
            formatter: 'prettier',
            typeChecker: 'tsc',
            boundaryCheck: 'pnpm boundaries',
            recommendedCommands: {
              build: 'pnpm build',
              test: 'pnpm test',
              lint: 'pnpm lint',
              typecheck: 'pnpm typecheck',
              boundaryCheck: 'pnpm boundaries'
            }
          },
          checklistItems: [],
          summary: 'Bootstrap'
        },
        foundationWorkPlan: {
          operatorPreAdmissionGate: {
            checklistStepIds: [],
            executableInSdlcGraph: false,
            note: 'Operator gate'
          },
          executableFoundationStories: []
        },
        foundationInputDigest: DIGEST_A,
        domainModelDigest: DIGEST_A,
        adrBundleDigest: DIGEST_A,
        bootstrapSpecDigest: DIGEST_A,
        foundationContentDigest: DIGEST_A,
        createdBy: HUMAN_ACTOR.id,
        createdAt: NOW
      } as never);

      const gateway: IGenerationGateway = {
        generate: async (req) => {
          if (req.prompt.includes('EPIC_STORY_SET_DECOMPOSITION_V1')) {
            return {
              text: JSON.stringify({
                strategy: 'brownfield-capability-slices',
                slicingRationale: 'Foundation and UI shell',
                slices: [
                  {
                    sliceKey: 'foundation',
                    title: 'Core Domain & Persistence Foundation',
                    sliceKind: 'foundation',
                    objective: 'Establish domain and Postgres persistence.',
                    inScope: ['Core domain model', 'PostgreSQL persistence'],
                    outOfScope: ['Workspace setup and pnpm-workspace.yaml changes', 'UI routes'],
                    requirementRevisionIds: [REQ_1],
                    prerequisiteSliceKeys: [],
                    independentVerificationSummary: 'Domain and Postgres tests',
                    architectureTraceability: {
                      policyRevisionId: 'pol-1',
                      policyDigest: DIGEST_A,
                      layerScope: ['domain', 'infrastructure'],
                      requiredPolicyRuleKeys: ['dependency-direction'],
                      requiredInvariantIds: [],
                      allowedInteractionContractKeys: [],
                      adrKeys: [],
                      appliedExceptionRefs: []
                    }
                  },
                  {
                    sliceKey: 'ui-shell',
                    title: 'Operator Dashboard UI',
                    sliceKind: 'ui-capability',
                    objective: 'Render operator dashboard summary.',
                    inScope: ['Dashboard summary view'],
                    outOfScope: ['apps/web Next.js scaffolding', 'Backend migrations'],
                    requirementRevisionIds: [REQ_2],
                    prerequisiteSliceKeys: ['foundation'],
                    independentVerificationSummary: 'Playwright smoke tests',
                    architectureTraceability: {
                      policyRevisionId: 'pol-1',
                      policyDigest: DIGEST_A,
                      layerScope: ['presentation'],
                      requiredPolicyRuleKeys: ['dependency-direction'],
                      requiredInvariantIds: [],
                      allowedInteractionContractKeys: [],
                      adrKeys: [],
                      appliedExceptionRefs: []
                    }
                  }
                ]
              }),
              metadata: {}
            };
          }
          if (req.prompt.includes(REQ_1)) {
            return {
              text: `# @baseline ${BASELINE_ID}\n# @requirements ${REQ_1}\nFeature: Foundation\n  As an operator\n  I want persistence\n  So that data is stored\n\n  @requirements:${REQ_1}\n  Scenario: Persist record\n    Given valid record\n    When saved\n    Then stored in Postgres`,
              metadata: {}
            };
          }
          return {
            text: `# @baseline ${BASELINE_ID}\n# @requirements ${REQ_2}\nFeature: Dashboard\n  As an operator\n  I want a dashboard\n  So that I see summary\n\n  @requirements:${REQ_2}\n  Scenario: View dashboard\n    Given apps/web is running\n    When operator opens /\n    Then summary is rendered`,
            metadata: {}
          };
        }
      };

      const genStories = new GenerateStoriesProjectionUseCase(
        gateway,
        new GherkinValidatorAdapter(),
        reqRepo,
        'fake'
      );
      const compile = new CompileEpicStorySetUseCase(
        epicRepo,
        reqRepo,
        genStories,
        gateway,
        ALLOW_AUTHZ
      );
      const res = await compile.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: CANDIDATE_ID,
        actor: HUMAN_ACTOR
      });

      const foundationStory = res.storySetRevision.stagedStories.find(
        (s) => s.sliceKey === 'foundation'
      )?.story;
      const uiStory = res.storySetRevision.stagedStories.find(
        (s) => s.sliceKey === 'ui-shell'
      )?.story;

      expect(
        foundationStory?.richSpecification?.inScope.some((s) => s.includes('pnpm-workspace.yaml'))
      ).toBe(true);
      expect(
        foundationStory?.richSpecification?.outOfScope.some((s) =>
          s.includes('pnpm-workspace.yaml')
        )
      ).toBe(false);

      expect(uiStory?.richSpecification?.inScope.some((s) => s.includes('apps/web'))).toBe(true);
      expect(
        uiStory?.richSpecification?.outOfScope.some((s) => s.includes('apps/web Next.js'))
      ).toBe(false);
      expect(
        uiStory?.richSpecification?.behavioralAc.some((ac) => ac.acId === 'AC-FRAMEWORK-APPS-WEB')
      ).toBe(true);
      expect(
        uiStory?.richSpecification?.architectureAc?.stackConstraints?.some((c) =>
          c.selection.includes('Next.js')
        )
      ).toBe(true);
      expect(
        uiStory?.richSpecification?.architectureAc?.stackConstraints?.some((c) =>
          c.selection.includes('PostgreSQL')
        )
      ).toBe(false);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});
