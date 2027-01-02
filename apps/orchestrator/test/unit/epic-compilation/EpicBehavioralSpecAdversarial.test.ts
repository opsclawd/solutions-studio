import { describe, expect, it } from 'vitest';
import {
  BEHAVIORAL_SPEC_SECTION_KEYS,
  createActorId,
  createAuthenticatedActor,
  createBackgroundJob,
  createEpicCompilationCandidate,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createFounderDecisionRecord,
  createInitiative,
  createInstant,
  createJobInputManifest,
  createProduct,
  createRequirementRevision,
  createRequirementsBaseline,
  createReviewerId,
  createSourceId,
  evaluateEpicCompilationReadiness
} from '@solutions-studio/domain';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresEpicCompilationRepository } from '../../../src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { DefaultAuthorizationPolicy } from '../../../src/infrastructure/identity/DefaultAuthorizationPolicy.js';
import type { IGenerationGateway } from '../../../src/application/ports/generation/IGenerationGateway.js';
import { GetAuthorityBundleUseCase } from '../../../src/application/use-cases/GetAuthorityBundleUseCase.js';
import { GenerateClarificationProposalsUseCase } from '../../../src/application/use-cases/GenerateClarificationProposalsUseCase.js';
import { CreateRequirementsBaselineUseCase } from '../../../src/application/use-cases/CreateRequirementsBaselineUseCase.js';
import { CompileEpicBehavioralSpecUseCase } from '../../../src/application/use-cases/epic-compilation/CompileEpicBehavioralSpecUseCase.js';
import { ApproveEpicBehavioralSpecUseCase } from '../../../src/application/use-cases/epic-compilation/ApproveEpicBehavioralSpecUseCase.js';
import { DeterministicFallbackGateway } from '../../../src/infrastructure/generation/DeterministicFallbackGateway.js';

const NOW = createInstant('2026-12-22T12:00:00.000Z');
const FOUNDER = createAuthenticatedActor({
  id: createActorId('founder-1'),
  name: 'Founder',
  actorType: 'human',
  capabilities: ['product:manage', 'requirements:reconcile', 'baseline:create']
});

async function setupHarness(gateway: IGenerationGateway) {
  const db = new PGliteDatabaseClient();
  await new SchemaMigrationRunner({ db }).migrate();
  const reqRepo = new PostgresRequirementsRepository({
    db,
    objectStore: new InMemoryObjectStore()
  });
  const jobRepo = new PostgresBackgroundJobRepository(db);
  const epicRepo = new PostgresEpicCompilationRepository(db, jobRepo);
  const authz = new DefaultAuthorizationPolicy();

  const product = createProduct({
    id: 'prod-1',
    slug: 'prod-1',
    name: 'Product 1',
    createdBy: 'founder-1',
    createdAt: NOW
  });
  await reqRepo.saveProduct(product);
  const initiative = createInitiative({
    id: 'init-1',
    productId: 'prod-1',
    slug: 'init-1',
    name: 'Initiative 1',
    createdBy: 'founder-1',
    createdAt: NOW
  });
  await reqRepo.saveInitiative(initiative);

  const scope = { kind: 'initiative' as const, productId: product.id, initiativeId: initiative.id };
  const captured = await reqRepo.captureSourceRevision({
    sourceId: createSourceId('src-1'),
    sourceType: 'knowledge-document',
    markdownText: '# Order Creation\nFounder creates orders.',
    capturedAt: NOW,
    actorId: FOUNDER.id,
    scope,
    title: 'PRD.md'
  });

  const reqRev = createRequirementRevision({
    id: 'reqrev-1' as never,
    requirementId: 'REQ-1' as never,
    revision: 1,
    statement: 'System must create and publish order.',
    category: 'business-rule',
    origin: 'EXPLICIT',
    reviewState: 'ACCEPTED',
    resolutionState: 'CLEAR',
    evidence: [{ sourceRevisionId: captured.revision.id, locator: 'line:1' as never }],
    actorId: FOUNDER.id,
    scope
  });
  await reqRepo.saveRequirementRevision(reqRev);

  const baseline = createRequirementsBaseline({
    id: 'base-1' as never,
    requirements: [reqRev],
    policyConstraints: [],
    createdBy: createReviewerId('founder-1'),
    createdAt: NOW,
    scope
  });
  await reqRepo.saveRequirementsBaseline(baseline, [reqRev.id], []);

  const target = createEpicCompilationTarget({
    mode: 'greenfield-planning-only',
    targetStatus: 'prospective-unseeded',
    prospectiveRepositorySlug: 'order-svc'
  });
  const manifest = createEpicCompilationInputManifest({
    productId: product.id,
    initiativeId: initiative.id,
    originKind: 'direct-epic',
    target,
    approvedBaselineId: baseline.id,
    approvedBaselineDigest: '1'.repeat(64),
    pinnedSourceRevisions: [],
    pinnedDecisionRevisions: [],
    designBranch: { mode: 'no-design', required: false }
  });
  const job = createBackgroundJob({
    id: 'job-1' as never,
    kind: 'epic-compilation',
    scope,
    inputManifest: createJobInputManifest({
      operationType: 'epic-compilation',
      scope,
      inputDigest: manifest.inputDigest,
      parametersSummary: 'Test',
      epicCompilationConfig: {
        candidateId: 'cand-1',
        targetMode: 'greenfield-planning-only',
        designBranchMode: 'no-design'
      }
    }),
    totalStages: 7,
    createdBy: FOUNDER.id,
    createdAt: NOW
  });
  const candidate = createEpicCompilationCandidate({
    id: 'cand-1',
    productId: product.id,
    initiativeId: initiative.id,
    candidateVersion: 1,
    jobId: job.id,
    inputManifest: manifest,
    readiness: evaluateEpicCompilationReadiness({ inputManifest: manifest, evaluatedAt: NOW }),
    createdBy: FOUNDER.id,
    createdAt: NOW
  });
  await epicRepo.createCandidateAndJobAtomic({ candidate, job });

  const proposalUseCase = new GenerateClarificationProposalsUseCase(
    reqRepo,
    new DeterministicFallbackGateway()
  );
  const compileUseCase = new CompileEpicBehavioralSpecUseCase(
    epicRepo,
    reqRepo,
    jobRepo,
    gateway,
    new GetAuthorityBundleUseCase(reqRepo),
    authz,
    proposalUseCase
  );
  const approveUseCase = new ApproveEpicBehavioralSpecUseCase(
    epicRepo,
    reqRepo,
    jobRepo,
    new CreateRequirementsBaselineUseCase(reqRepo),
    authz
  );

  return { db, reqRepo, epicRepo, compileUseCase, approveUseCase, scope };
}

function makeAllSections(overrides?: Partial<Record<string, unknown>>) {
  return BEHAVIORAL_SPEC_SECTION_KEYS.map((key) => ({
    sectionKey: key,
    applicability: 'applicable',
    summary: `Summary for ${key}`,
    clauses: [
      {
        clauseId: `c-${key}`,
        statement:
          key === 'state-data-permission-error-recovery'
            ? 'Authorized founder actor transitions state; on failure, roll back and recover.'
            : `Valid clause for ${key} by founder actor.`,
        behaviorChangeKind: 'new-planned',
        authorityStatus: 'canonical-approved',
        requirementRevisionIds: ['reqrev-1'],
        policyConstraintRevisionIds: [],
        sourceRefs: [],
        observedRepoRefs: [],
        designRefs: [],
        actors: ['founder'],
        failureAndRecoveryPaths: ['Rollback']
      }
    ],
    ...(overrides?.[key] ? (overrides[key] as object) : {})
  }));
}

describe('EpicBehavioralSpec adversarial fixtures (#140)', () => {
  it('detects missing actor/permission, missing failure/recovery, and conflicting scope and blocks approval', async () => {
    const gateway: IGenerationGateway = {
      async generate() {
        return {
          text: JSON.stringify({
            sections: makeAllSections({
              actors: { applicability: 'not-applicable', notApplicableRationale: 'None' },
              'functional-requirements': {
                clauses: [
                  {
                    clauseId: 'fr-1',
                    statement: 'System must create and publish billing invoice.',
                    behaviorChangeKind: 'new-planned',
                    authorityStatus: 'canonical-approved',
                    requirementRevisionIds: ['reqrev-1'],
                    policyConstraintRevisionIds: [],
                    sourceRefs: [],
                    observedRepoRefs: [],
                    designRefs: []
                  }
                ]
              },
              'scope-and-exclusions': {
                clauses: [
                  {
                    clauseId: 'excl-1',
                    statement: 'Exclude billing invoice publishing from MVP.',
                    behaviorChangeKind: 'constraint',
                    authorityStatus: 'canonical-approved',
                    requirementRevisionIds: ['reqrev-1'],
                    policyConstraintRevisionIds: [],
                    sourceRefs: [],
                    observedRepoRefs: [],
                    designRefs: [],
                    isExplicitExclusion: true
                  }
                ]
              },
              'state-data-permission-error-recovery': {
                clauses: [
                  {
                    clauseId: 'sd-1',
                    statement: 'State persists in database.',
                    behaviorChangeKind: 'constraint',
                    authorityStatus: 'canonical-approved',
                    requirementRevisionIds: ['reqrev-1'],
                    policyConstraintRevisionIds: [],
                    sourceRefs: [],
                    observedRepoRefs: [],
                    designRefs: []
                  }
                ]
              }
            }),
            uiContext: { uiApplicability: 'not-applicable', notApplicableRationale: 'Backend' },
            assumptions: [{ assumptionId: 'asm-1', statement: 'Invoices are USD only.' }]
          }),
          provider: 'test',
          model: 'test'
        };
      }
    };

    const { db, reqRepo, compileUseCase, approveUseCase, scope } = await setupHarness(gateway);
    try {
      const compiled = await compileUseCase.execute({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: 'cand-1',
        actor: FOUNDER
      });

      expect(compiled.specRevision.status).toBe('PENDING_DECISIONS');
      expect(compiled.newFindingsCount).toBeGreaterThanOrEqual(4);
      expect(compiled.readiness.isReadyForApproval).toBe(false);

      const findings = await reqRepo.listCandidateFindings(scope);
      const types = findings.map((f) => f.type);
      expect(types).toContain('missing-authorization');
      expect(types).toContain('missing-failure-recovery');
      expect(types).toContain('contradiction');
      expect(types).toContain('unsupported-assumption');

      await expect(
        approveUseCase.execute({
          productId: 'prod-1',
          initiativeId: 'init-1',
          candidateId: 'cand-1',
          revisionId: compiled.specRevision.id,
          rationale: 'Try to approve anyway',
          actor: FOUNDER
        })
      ).rejects.toThrow(/cannot be approved/);
    } finally {
      await db.close();
    }
  });

  it('rejects hallucinated greenfield observedRepoRefs and fenced implementation code', async () => {
    const hallucinatingGateway: IGenerationGateway = {
      async generate() {
        return {
          text: JSON.stringify({
            sections: makeAllSections({
              'functional-requirements': {
                clauses: [
                  {
                    clauseId: 'fr-hallucinated',
                    statement: 'Existing service handles auth.',
                    behaviorChangeKind: 'existing-observed',
                    authorityStatus: 'canonical-approved',
                    requirementRevisionIds: ['reqrev-1'],
                    policyConstraintRevisionIds: [],
                    sourceRefs: [],
                    observedRepoRefs: [
                      {
                        snapshotId: 'snap-fake',
                        commitSha: 'a'.repeat(40),
                        filePath: 'src/auth.ts'
                      }
                    ],
                    designRefs: []
                  }
                ]
              }
            }),
            uiContext: { uiApplicability: 'not-applicable', notApplicableRationale: 'Backend' },
            assumptions: []
          }),
          provider: 'test',
          model: 'test'
        };
      }
    };

    const { db, compileUseCase } = await setupHarness(hallucinatingGateway);
    try {
      await expect(
        compileUseCase.execute({
          productId: 'prod-1',
          initiativeId: 'init-1',
          candidateId: 'cand-1',
          actor: FOUNDER
        })
      ).rejects.toThrow(/existing-observed/);
    } finally {
      await db.close();
    }

    const codeInSpecGateway: IGenerationGateway = {
      async generate() {
        return {
          text: JSON.stringify({
            sections: makeAllSections({
              'functional-requirements': {
                summary: '```ts\nexport const x = 1;\n```'
              }
            }),
            uiContext: { uiApplicability: 'not-applicable', notApplicableRationale: 'Backend' },
            assumptions: []
          }),
          provider: 'test',
          model: 'test'
        };
      }
    };

    const harness2 = await setupHarness(codeInSpecGateway);
    try {
      await expect(
        harness2.compileUseCase.execute({
          productId: 'prod-1',
          initiativeId: 'init-1',
          candidateId: 'cand-1',
          actor: FOUNDER
        })
      ).rejects.toThrow(/fenced implementation code blocks/);
    } finally {
      await harness2.db.close();
    }
  });

  it('downgrades unbacked clauses and resolves assumptions when founder decision accepts them', async () => {
    const gateway: IGenerationGateway = {
      async generate() {
        return {
          text: JSON.stringify({
            sections: makeAllSections({
              'functional-requirements': {
                clauses: [
                  {
                    clauseId: 'fr-unbacked',
                    statement: 'Authorized founder submits order with error recovery.',
                    behaviorChangeKind: 'new-planned',
                    authorityStatus: 'canonical-approved',
                    requirementRevisionIds: ['reqrev-nonexistent'],
                    policyConstraintRevisionIds: [],
                    sourceRefs: [],
                    observedRepoRefs: [],
                    designRefs: []
                  }
                ]
              }
            }),
            uiContext: { uiApplicability: 'not-applicable', notApplicableRationale: 'Backend' },
            assumptions: [{ assumptionId: 'asm-currency', statement: 'Currency is USD.' }]
          }),
          provider: 'test',
          model: 'test'
        };
      }
    };

    const { db, reqRepo, compileUseCase, scope } = await setupHarness(gateway);
    try {
      const res1 = await compileUseCase.execute({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: 'cand-1',
        actor: FOUNDER
      });
      const frClause = res1.specRevision.sections
        .find((s) => s.sectionKey === 'functional-requirements')
        ?.clauses.find((c) => c.clauseId === 'fr-unbacked');
      expect(frClause?.authorityStatus).toBe('proposed-derived');
      expect(res1.readiness.blockers.map((b) => b.code)).toContain('UNAPPROVED_PROPOSED_CLAUSES');
      expect(res1.readiness.blockers.map((b) => b.code)).toContain('UNACCEPTED_ASSUMPTIONS');

      // Record founder decision accepting the assumption
      const proposals = await reqRepo.listClarificationProposals(scope);
      const prop = proposals[0]!;
      await reqRepo.recordFounderDecision({
        proposal: {
          ...prop,
          status: 'ANSWERED',
          selectedAlternativeId: prop.recommendedAlternativeId,
          decisionRationale: 'Confirmed USD',
          answeredBy: FOUNDER.id,
          answeredAt: NOW,
          version: prop.version + 1
        } as never,
        expectedProposalVersion: prop.version,
        findingTransitions: [],
        decision: createFounderDecisionRecord({
          id: 'fdec-1' as never,
          decisionRevision: 1,
          proposalId: prop.id,
          proposalVersionBefore: prop.version,
          proposalVersionAfter: prop.version + 1,
          proposalInputDigest: prop.inputDigest,
          scope,
          action: 'approve-recommended',
          selectedAlternativeId: prop.recommendedAlternativeId,
          authorityClass: 'material-product-decision',
          decisionContent: 'Accept asm-currency: Currency is USD.',
          rationale: 'Confirmed USD',
          actorId: FOUNDER.id,
          actorName: FOUNDER.name,
          actorType: 'human',
          decidedAt: NOW,
          findingIds: prop.findingIds,
          affectedRequirementRevisionIds: prop.affectedRequirementRevisionIds,
          evidence: [],
          designReferences: [],
          recordedAssumptions: ['Currency is USD.'],
          isAcceptedAssumption: true
        })
      });

      const res2 = await compileUseCase.execute({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: 'cand-1',
        actor: FOUNDER,
        forceRecompile: true
      });
      expect(res2.specRevision.assumptions[0]?.status).toBe('accepted-by-founder');
      expect(res2.specRevision.assumptions[0]?.founderDecisionId).toBe('fdec-1');
    } finally {
      await db.close();
    }
  });

  it('does not falsely match asm-1 against a founder decision referencing asm-10', async () => {
    const gateway: IGenerationGateway = {
      async generate() {
        return {
          text: JSON.stringify({
            sections: makeAllSections({
              'functional-requirements': {
                clauses: [
                  {
                    clauseId: 'fr-1',
                    statement: 'Authorized founder creates order with rollback recovery.',
                    behaviorChangeKind: 'new-planned',
                    authorityStatus: 'canonical-approved',
                    requirementRevisionIds: ['reqrev-1'],
                    policyConstraintRevisionIds: [],
                    sourceRefs: [],
                    observedRepoRefs: [],
                    designRefs: [],
                    actors: ['founder'],
                    failureAndRecoveryPaths: ['rollback']
                  }
                ]
              }
            }),
            uiContext: { uiApplicability: 'not-applicable', notApplicableRationale: 'Backend' },
            assumptions: [{ assumptionId: 'asm-1', statement: 'Region is US-East.' }]
          }),
          provider: 'test',
          model: 'test'
        };
      }
    };

    const { db, reqRepo, compileUseCase, scope } = await setupHarness(gateway);
    try {
      const first = await compileUseCase.execute({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: 'cand-1',
        actor: FOUNDER
      });
      expect(first.specRevision.assumptions[0]?.assumptionId).toBe('asm-1');
      expect(first.specRevision.assumptions[0]?.status).toBe('unaccepted');

      const proposals = await reqRepo.listClarificationProposals(scope);
      const prop = proposals[0]!;
      await reqRepo.recordFounderDecision({
        proposal: {
          ...prop,
          status: 'ANSWERED',
          selectedAlternativeId: prop.recommendedAlternativeId,
          decisionRationale: 'Confirmed asm-10',
          answeredBy: FOUNDER.id,
          answeredAt: NOW,
          version: prop.version + 1
        } as never,
        expectedProposalVersion: prop.version,
        findingTransitions: [],
        decision: createFounderDecisionRecord({
          id: 'fdec-prefix' as never,
          decisionRevision: 1,
          proposalId: prop.id,
          proposalVersionBefore: prop.version,
          proposalVersionAfter: prop.version + 1,
          proposalInputDigest: prop.inputDigest,
          scope,
          action: 'approve-recommended',
          selectedAlternativeId: prop.recommendedAlternativeId,
          authorityClass: 'material-product-decision',
          decisionContent: 'Accept asm-10: Currency is EUR.',
          rationale: 'Confirmed asm-10',
          actorId: FOUNDER.id,
          actorName: FOUNDER.name,
          actorType: 'human',
          decidedAt: NOW,
          findingIds: prop.findingIds,
          affectedRequirementRevisionIds: prop.affectedRequirementRevisionIds,
          evidence: [],
          designReferences: [],
          recordedAssumptions: ['Currency is EUR.'],
          isAcceptedAssumption: true
        })
      });

      const compiled = await compileUseCase.execute({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: 'cand-1',
        actor: FOUNDER,
        forceRecompile: true
      });
      expect(compiled.specRevision.assumptions[0]?.assumptionId).toBe('asm-1');
      expect(compiled.specRevision.assumptions[0]?.status).toBe('unaccepted');
    } finally {
      await db.close();
    }
  });

  it('defensively parses partial/string-array LLM payloads without crashing on undefined .trim() and includes explicit schema in prompt', async () => {
    let observedPrompt = '';
    const gateway: IGenerationGateway = {
      async generate(req) {
        observedPrompt = req.prompt;
        return {
          text: JSON.stringify({
            sections: [
              {
                sectionKey: 'objective',
                applicability: 'applicable',
                summary: 'Objective summary',
                clauses: [
                  { clauseId: 'obj-1', description: 'Deliver order creation.' },
                  { clauseId: 'obj-empty' }
                ]
              },
              {
                sectionKey: 'functional-requirements',
                applicability: 'applicable',
                clauses: [
                  {
                    clauseId: 'fr-1',
                    statement: 'System must create and publish order.',
                    behaviorChangeKind: 'invented-kind',
                    requirementRevisionIds: ['reqrev-1']
                  }
                ]
              }
            ],
            uiContext: {
              uiApplicability: 'applicable',
              knownInteractions: [
                { interactionId: 'bad-int' },
                {
                  screenId: 'order-screen',
                  action: 'Click submit',
                  behavior: 'Creates order',
                  stateRequirements: ['loading', 123]
                }
              ],
              unresolvedBehavioralGaps: [
                { kind: 'missing-empty-state', message: 'Clarify retry banner' }
              ]
            },
            assumptions: ['Single-region deployment only', { description: 'USD default currency' }]
          }),
          provider: 'test',
          model: 'test'
        };
      }
    };

    const { db, compileUseCase } = await setupHarness(gateway);
    try {
      const compiled = await compileUseCase.execute({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: 'cand-1',
        actor: FOUNDER
      });

      expect(observedPrompt).toContain('"sectionKey":');
      expect(observedPrompt).toContain('"knownInteractions":');
      expect(observedPrompt).toContain('FounderDecisions:');
      expect(observedPrompt).toContain('do NOT re-emit already-decided gaps');
      expect(compiled.specRevision.assumptions).toHaveLength(2);
      expect(compiled.specRevision.assumptions[0]?.statement).toBe('Single-region deployment only');
      expect(compiled.specRevision.assumptions[1]?.statement).toBe('USD default currency');
      const frSection = compiled.specRevision.sections.find(
        (s) => s.sectionKey === 'functional-requirements'
      );
      expect(frSection?.clauses[0]?.behaviorChangeKind).toBe('new-planned');
    } finally {
      await db.close();
    }
  });

  it('retries once with a repair prompt when initial LLM output is malformed JSON', async () => {
    let attempts = 0;
    const gateway: IGenerationGateway = {
      async generate(req) {
        attempts += 1;
        if (attempts === 1) {
          return {
            text: 'Not valid JSON at all',
            provider: 'test',
            model: 'test'
          };
        }
        expect(req.prompt).toContain('--- REPAIR REQUIRED ---');
        return {
          text: JSON.stringify({
            sections: BEHAVIORAL_SPEC_SECTION_KEYS.map((sectionKey) => ({
              sectionKey,
              applicability: 'applicable',
              summary: `Repaired ${sectionKey}`,
              clauses: [
                {
                  clauseId: `${sectionKey}-1`,
                  statement: `Repaired normative clause for ${sectionKey}.`,
                  behaviorChangeKind: 'new-planned',
                  authorityStatus: 'canonical-approved',
                  requirementRevisionIds: ['reqrev-1']
                }
              ]
            })),
            uiContext: { uiApplicability: 'not-applicable', notApplicableRationale: 'Backend' },
            assumptions: []
          }),
          provider: 'test',
          model: 'test'
        };
      }
    };

    const { db, compileUseCase } = await setupHarness(gateway);
    try {
      const compiled = await compileUseCase.execute({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: 'cand-1',
        actor: FOUNDER
      });

      expect(attempts).toBe(2);
      expect(compiled.specRevision.sections).toHaveLength(BEHAVIORAL_SPEC_SECTION_KEYS.length);
    } finally {
      await db.close();
    }
  });

  it('triggers repair retry on invalid unresolvedBehavioralGaps.kind instead of fabricating ungrounded-design-behavior (#237)', async () => {
    let attempts = 0;
    const gateway: IGenerationGateway = {
      async generate(req) {
        attempts += 1;
        if (attempts === 1) {
          return {
            text: JSON.stringify({
              sections: [
                {
                  sectionKey: 'objective',
                  applicability: 'applicable',
                  summary: 'Objective',
                  clauses: [
                    {
                      clauseId: 'obj-1',
                      statement: 'Deliver order creation.',
                      behaviorChangeKind: 'new-planned',
                      requirementRevisionIds: ['reqrev-1']
                    }
                  ]
                }
              ],
              uiContext: {
                uiApplicability: 'applicable',
                unresolvedBehavioralGaps: [
                  { kind: 'invented-kind', description: 'Clarify retry banner' }
                ]
              },
              assumptions: []
            }),
            provider: 'test',
            model: 'test'
          };
        }
        expect(req.prompt).toContain('--- REPAIR REQUIRED ---');
        return {
          text: JSON.stringify({
            sections: [
              {
                sectionKey: 'objective',
                applicability: 'applicable',
                summary: 'Objective',
                clauses: [
                  {
                    clauseId: 'obj-1',
                    statement: 'Deliver order creation.',
                    behaviorChangeKind: 'new-planned',
                    requirementRevisionIds: ['reqrev-1']
                  }
                ]
              }
            ],
            uiContext: {
              uiApplicability: 'applicable',
              unresolvedBehavioralGaps: [
                { kind: 'missing-error-state', description: 'Clarify retry banner' }
              ]
            },
            assumptions: []
          }),
          provider: 'test',
          model: 'test'
        };
      }
    };

    const { db, compileUseCase } = await setupHarness(gateway);
    try {
      const compiled = await compileUseCase.execute({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: 'cand-1',
        actor: FOUNDER
      });

      expect(attempts).toBe(2);
      expect(compiled.specRevision.uiContext.unresolvedBehavioralGaps).toHaveLength(1);
      expect(compiled.specRevision.uiContext.unresolvedBehavioralGaps[0]?.kind).toBe(
        'missing-error-state'
      );
    } finally {
      await db.close();
    }
  });
});
