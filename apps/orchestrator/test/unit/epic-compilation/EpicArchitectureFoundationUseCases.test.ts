import { describe, expect, it } from 'vitest';
import {
  approveArchitecturePolicyRevision,
  createActorId,
  createArchitecturePolicyId,
  createArchitecturePolicyRevision,
  createArchitecturePolicyRevisionId,
  createAuthenticatedActor,
  createBackgroundJob,
  createEpicCompilationCandidate,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createInitiative,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createJobInputManifest,
  createProduct,
  createProductId,
  createProductArchitecturePolicy,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  evaluateEpicCompilationReadiness,
  getArchitecturePolicyProfileTemplate
} from '@solutions-studio/domain';
import { CompileEpicArchitectureFoundationUseCase } from '../../../src/application/use-cases/epic-compilation/CompileEpicArchitectureFoundationUseCase.js';
import { DefaultAuthorizationPolicy } from '../../../src/infrastructure/identity/DefaultAuthorizationPolicy.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { PostgresArchitecturePolicyRepository } from '../../../src/infrastructure/persistence/postgres/PostgresArchitecturePolicyRepository.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresEpicCompilationRepository } from '../../../src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';

const NOW = createInstant('2026-12-31T12:00:00.000Z');
const SHA256_A = '1'.repeat(64);
const FOUNDER = createAuthenticatedActor({
  id: createActorId('founder-1'),
  name: 'Founder',
  actorType: 'human',
  capabilities: [
    'product:manage',
    'policy-constraint:author',
    'baseline:create',
    'projection:generate',
    'requirements:reconcile',
    'candidate:approve'
  ]
});

describe('CompileEpicArchitectureFoundationUseCase (#246)', () => {
  it('emits valid ai-sdlc .ai-orchestrator.json snippet, CI Postgres/Playwright guidance, and policy stack technologyChoices', async () => {
    const db = new PGliteDatabaseClient();
    await new SchemaMigrationRunner({ db }).migrate();
    const reqRepo = new PostgresRequirementsRepository({
      db,
      objectStore: new InMemoryObjectStore()
    });
    const jobRepo = new PostgresBackgroundJobRepository(db);
    const epicRepo = new PostgresEpicCompilationRepository(db, jobRepo);
    const policyRepo = new PostgresArchitecturePolicyRepository(db);
    const authz = new DefaultAuthorizationPolicy();

    const productId = createProductId('prod-246');
    const initiativeId = createInitiativeId('init-246');
    const scope = createInitiativeScope(productId, initiativeId);

    await reqRepo.saveProduct(
      createProduct({
        id: productId,
        name: 'Cockpit',
        slug: 'cockpit',
        createdAt: NOW,
        createdBy: FOUNDER.id
      })
    );
    await reqRepo.saveInitiative(
      createInitiative({
        id: initiativeId,
        productId,
        name: 'MVP',
        slug: 'mvp',
        createdAt: NOW,
        createdBy: FOUNDER.id
      })
    );

    const reqId = createRequirementRevisionId('REQ-246-1');
    const reqRev = createRequirementRevision({
      id: reqId,
      requirementId: 'REQ-246' as never,
      revision: 1,
      category: 'business-rule',
      origin: 'ASSUMED',
      resolutionState: 'CLEAR',
      statement:
        'Persist cockpit records in PostgreSQL using Prisma and render UI in apps/web with Next.js App Router + Tailwind CSS.',
      rationale: 'Core stack.',
      reviewState: 'ACCEPTED',
      scope
    });
    await reqRepo.saveRequirementRevision(reqRev);

    const baselineId = createRequirementsBaselineId('BASE-246');
    await reqRepo.saveRequirementsBaseline(
      createRequirementsBaseline({
        id: baselineId,
        requirements: [reqRev],
        policyConstraints: [],
        createdBy: createReviewerId('founder-1'),
        createdAt: NOW,
        scope
      }),
      [reqId]
    );

    const policy = createProductArchitecturePolicy({
      id: createArchitecturePolicyId('policy-246'),
      productId,
      slug: 'clean-ddd',
      name: 'Clean DDD',
      createdAt: NOW,
      createdBy: FOUNDER.id
    });
    const template = getArchitecturePolicyProfileTemplate(
      'clean-architecture-pragmatic-ddd-modular-monolith'
    );
    const policyRevDraft = createArchitecturePolicyRevision({
      id: createArchitecturePolicyRevisionId('policy-rev-246'),
      policyId: policy.id,
      productId,
      revisionNumber: 1,
      profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
      specification: {
        ...template.defaultSpecification,
        decisions: {
          ...template.defaultSpecification.decisions,
          stackConstraints: {
            languages: ['TypeScript'],
            frameworks: ['apps/web (Next.js App Router + Tailwind CSS)'],
            storageConstraints: ['PostgreSQL / Prisma']
          }
        }
      },
      rationale: 'Initial policy',
      createdAt: NOW,
      createdBy: FOUNDER.id
    });
    const { policy: approvedPolicy, revision: policyRev } = approveArchitecturePolicyRevision(
      policy,
      policyRevDraft,
      {
        actor: FOUNDER,
        approvedAt: NOW,
        rationale: 'Approved'
      }
    );
    await policyRepo.createPolicyWithInitialRevision({
      policy: approvedPolicy,
      revision: policyRev
    });

    const target = createEpicCompilationTarget({
      mode: 'greenfield-planning-only',
      prospectiveRepositorySlug: 'cockpit',
      targetStatus: 'prospective-unseeded'
    });
    const manifest = createEpicCompilationInputManifest({
      productId,
      initiativeId,
      originKind: 'roadmap-epic',
      approvedBaselineId: baselineId,
      approvedBaselineDigest: SHA256_A,
      pinnedDecisionRevisions: [],
      pinnedSourceRevisions: [],
      target,
      designBranch: {
        mode: 'design-first',
        required: true,
        applicabilityRationale: 'Web UI cockpit'
      }
    });
    const job = createBackgroundJob({
      id: 'job-246' as never,
      kind: 'epic-compilation',
      scope,
      inputManifest: createJobInputManifest({
        operationType: 'epic-compilation',
        scope,
        inputDigest: manifest.inputDigest,
        parametersSummary: 'Test',
        epicCompilationConfig: {
          candidateId: 'cand-246',
          targetMode: 'greenfield-planning-only',
          designBranchMode: 'design-first'
        }
      }),
      totalStages: 7,
      createdBy: FOUNDER.id,
      createdAt: NOW
    });
    const candidate = createEpicCompilationCandidate({
      id: createEpicCompilationCandidateId('cand-246'),
      productId,
      initiativeId,
      candidateVersion: 1,
      inputManifest: manifest,
      jobId: job.id,
      readiness: evaluateEpicCompilationReadiness({ inputManifest: manifest, evaluatedAt: NOW }),
      createdBy: FOUNDER.id,
      createdAt: NOW
    });
    await epicRepo.createCandidateAndJobAtomic({ candidate, job });

    const useCase = new CompileEpicArchitectureFoundationUseCase(
      reqRepo,
      epicRepo,
      policyRepo,
      authz,
      jobRepo
    );

    const result = await useCase.execute({
      productId,
      initiativeId,
      candidateId: candidate.id,
      actor: FOUNDER
    });

    const checklist = result.foundationRevision.bootstrapSpecification.checklistItems;
    const step5 = checklist.find((i) => i.stepId === 'op-step-5-ai-orchestrator-config');
    expect(step5).toBeDefined();
    const jsonStart = step5!.instructions.indexOf('{');
    expect(jsonStart).toBeGreaterThan(-1);
    const parsedConfig = JSON.parse(step5!.instructions.slice(jsonStart)) as {
      validation: { commands: string[]; tiers: string[][]; timeout: number };
    };
    expect(parsedConfig.validation.commands.length).toBeGreaterThanOrEqual(4);
    expect(parsedConfig.validation.tiers.length).toBe(2);
    expect(parsedConfig.validation.timeout).toBe(600);

    const step7 = checklist.find((i) => i.stepId === 'op-step-7-ci-and-branch-protection');
    expect(step7?.instructions).toContain('PostgreSQL');
    expect(step7?.instructions).toContain('Playwright Chromium');

    expect(
      result.foundationRevision.technologyChoices.some(
        (c) => c.category === 'framework' && c.selection.includes('Next.js')
      )
    ).toBe(true);
    expect(
      result.foundationRevision.technologyChoices.some(
        (c) => c.category === 'storage' && c.selection.includes('PostgreSQL')
      )
    ).toBe(true);
  });
});
