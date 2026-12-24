import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  approveEpicVisualIntentContractRevision,
  createActorId,
  createAuthenticatedActor,
  createBackgroundJob,
  createBackgroundJobId,
  createConfirmedDesignObservation,
  createEpicCompilationCandidate,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createEpicDesignBriefRevision,
  createEpicVisualIntentContractRevision,
  createInitiative,
  createInitiativeScope,
  createInstant,
  createJobInputManifest,
  createProduct,
  createVisualInspectionRecord,
  createVisualTransmissionConsent,
  type ProductId
} from '@solutions-studio/domain';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { BackupService } from '../../../src/infrastructure/persistence/backup/BackupService.js';
import { RestoreService } from '../../../src/infrastructure/persistence/backup/RestoreService.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresEpicCompilationRepository } from '../../../src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemEpicCompilationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import type { IEpicCompilationRepository } from '../../../src/application/ports/persistence/IEpicCompilationRepository.js';
import type { IBackgroundJobRepository } from '../../../src/application/ports/persistence/IBackgroundJobRepository.js';

const NOW = createInstant('2026-12-22T12:00:00.000Z');
const SHA256_A = '1'.repeat(64);
const SHA256_B = '2'.repeat(64);

describe('Dual-Adapter Persistence & Backup/Restore: EpicDesignBrief & EpicVisualIntentContract (#161)', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function setupPostgres(): Promise<{
    db: PGliteDatabaseClient;
    epicRepo: IEpicCompilationRepository;
    jobRepo: IBackgroundJobRepository;
    reqRepo: PostgresRequirementsRepository;
    objectStore: InMemoryObjectStore;
  }> {
    const db = new PGliteDatabaseClient();
    await new SchemaMigrationRunner({ db }).migrate();
    const objectStore = new InMemoryObjectStore();
    const reqRepo = new PostgresRequirementsRepository({ db, objectStore });
    const jobRepo = new PostgresBackgroundJobRepository(db);
    const epicRepo = new PostgresEpicCompilationRepository(db, jobRepo);
    await reqRepo.saveProduct(
      createProduct({
        id: 'prod-1',
        name: 'Product One',
        slug: 'product-one',
        createdAt: NOW,
        createdBy: 'founder-1'
      })
    );
    await reqRepo.saveInitiative(
      createInitiative({
        id: 'init-1',
        productId: 'prod-1',
        name: 'Initiative One',
        slug: 'initiative-one',
        lifecycleState: 'ACTIVE',
        createdAt: NOW,
        createdBy: 'founder-1'
      })
    );
    cleanups.push(async () => {
      await db.close();
    });
    return { db, epicRepo, jobRepo, reqRepo, objectStore };
  }

  async function setupFilesystem(): Promise<{
    dir: string;
    epicRepo: IEpicCompilationRepository;
    jobRepo: IBackgroundJobRepository;
  }> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-design-fs-'));
    cleanups.push(async () => {
      await fs.rm(dir, { recursive: true, force: true });
    });
    const jobRepo = new FilesystemBackgroundJobRepository(dir);
    return {
      dir,
      epicRepo: new FilesystemEpicCompilationRepository(dir, jobRepo),
      jobRepo
    };
  }

  async function seedCandidate(epicRepo: IEpicCompilationRepository) {
    const manifest = createEpicCompilationInputManifest({
      productId: 'prod-1',
      initiativeId: 'init-1',
      originKind: 'direct-epic',
      target: createEpicCompilationTarget({
        mode: 'greenfield-planning-only',
        targetStatus: 'prospective-unseeded',
        prospectiveRepositorySlug: 'repo-green'
      }),
      approvedBaselineId: 'base-1' as never,
      approvedBaselineDigest: SHA256_A,
      designBranch: {
        mode: 'design-brief-return',
        required: true
      }
    });
    const candidate = createEpicCompilationCandidate({
      id: 'cand-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateVersion: 1,
      jobId: 'job-1',
      inputManifest: manifest,
      readiness: {
        status: 'planning-only',
        isExecutionReady: false,
        isPlanningOnly: true,
        isPlanningDownloadable: true,
        canApproveForExecution: false,
        blockers: [],
        evaluatedAt: NOW
      },
      createdBy: 'founder-1',
      createdAt: NOW
    });
    const job = createBackgroundJob({
      id: createBackgroundJobId('job-1'),
      kind: 'epic-compilation',
      scope: createInitiativeScope('prod-1', 'init-1'),
      inputManifest: createJobInputManifest({
        operationType: 'epic-compilation',
        scope: createInitiativeScope('prod-1', 'init-1'),
        inputDigest: SHA256_A,
        parametersSummary: 'Test compilation'
      }),
      totalStages: 7,
      initialStageKey: 'validate-scope-and-inputs',
      initialStageLabel: 'Validate Scope',
      createdBy: createActorId('founder-1'),
      createdAt: NOW
    });
    await epicRepo.createCandidateAndJobAtomic({ candidate, job });
  }

  function buildTestRecords() {
    const scope = createInitiativeScope('prod-1', 'init-1');
    const human = createAuthenticatedActor({
      id: 'founder-1',
      name: 'Founder',
      actorType: 'human',
      capabilities: ['product:manage', 'candidate:approve']
    });

    const obs1 = createConfirmedDesignObservation({
      observationId: 'obs-1',
      designArtifactId: 'desart-1',
      designRevisionId: 'desrev-1',
      screenId: 'home',
      regionRef: 'header',
      observedElement: 'Primary CTA',
      behavioralNote: 'Submits form',
      confirmedBy: 'founder-1',
      confirmedAt: NOW
    });

    const brief1 = createEpicDesignBriefRevision({
      id: 'edbrev-1',
      briefId: 'edb-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      scope,
      revisionNumber: 1,
      status: 'ACTIVE',
      title: 'Brief v1',
      summary: 'Summary v1',
      pinnedInputs: {
        approvedBaselineId: 'base-1' as never,
        approvedBaselineDigest: SHA256_A,
        pinnedSourceRevisions: []
      },
      actors: [
        {
          actorKey: 'founder',
          label: 'Founder',
          permissionsSummary: 'Approve',
          sourceRequirementIds: []
        }
      ],
      journeys: [
        {
          journeyKey: 'j1',
          title: 'Journey 1',
          actors: ['founder'],
          steps: ['Step 1'],
          sourceRequirementIds: []
        }
      ],
      screensAndRoutes: [
        {
          screenKey: 'home',
          label: 'Home',
          route: '/home',
          purpose: 'Home',
          primaryActors: ['founder'],
          linkedRequirementIds: []
        }
      ],
      knownStates: [
        {
          screenKey: 'home',
          stateKind: 'loading',
          stateLabel: 'Loading',
          behaviorSummary: 'Spinner'
        }
      ],
      interactions: [],
      responsiveExpectations: [],
      accessibilityExpectations: [],
      productDesignSystemConstraints: [],
      repositoryUiConventions: [],
      businessAndPolicyBoundaries: [],
      assumptions: [],
      unresolvedDecisions: [],
      disclosurePreview: {
        includedSections: ['actors'],
        includedRevisions: ['baseline:base-1'],
        omittedItems: ['secrets'],
        transferNotice: 'Safe'
      },
      createdAt: NOW,
      createdBy: 'founder-1'
    });

    const brief2 = createEpicDesignBriefRevision({
      ...brief1,
      id: 'edbrev-2',
      revisionNumber: 2,
      supersedesRevisionId: 'edbrev-1',
      title: 'Brief v2'
    });

    const consent = createVisualTransmissionConsent({
      consentId: 'visconsent-1',
      actor: human,
      designRevisionId: 'desrev-1',
      consentedAssetHashes: [SHA256_B],
      providerName: 'fixture-visual-gateway',
      disclosureSummary: 'Fixture consent',
      consentedAt: NOW
    });

    const inspection = createVisualInspectionRecord({
      id: 'visinsp-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      designRevisionId: 'desrev-1',
      providerName: 'fixture-visual-gateway',
      providerMode: 'fixture',
      consent,
      inspectedAssets: [
        {
          assetId: 'asset-1',
          relativePath: 'home.png',
          contentHash: SHA256_B,
          mimeType: 'image/png',
          byteCount: 128
        }
      ],
      omittedAssets: [],
      observations: [
        {
          observationKey: 'obs-k1',
          screenId: 'home',
          assetRelativePath: 'home.png',
          assetContentHash: SHA256_B,
          observedElements: ['Button'],
          potentialIssues: []
        }
      ],
      summary: 'Inspected home.png',
      createdAt: NOW,
      createdBy: 'founder-1'
    });

    const contract1 = createEpicVisualIntentContractRevision({
      id: 'evicrev-1',
      contractId: 'evic-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      scope,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      applicability: 'applicable',
      pinnedInputs: {
        approvedBaselineId: 'base-1' as never,
        approvedBaselineDigest: SHA256_A,
        confirmedDesignObservationsDigest: SHA256_A,
        visualInspectionRecordIds: ['visinsp-1' as never]
      },
      visualAnalysisDisclosure: {
        visualEvidenceMode: 'provider-visual-inspection',
        providerName: 'fixture-visual-gateway',
        providerSupportsImageInput: true,
        providerMode: 'fixture',
        consentRecordRef: 'visconsent-1' as never,
        inspectedAssets: inspection.inspectedAssets,
        omittedAssets: [],
        confirmedObservationIds: [],
        limitationsNotice: 'Fixture inspection'
      },
      screens: [
        {
          screenId: 'home',
          label: 'Home',
          route: '/home',
          viewports: ['desktop-1280'],
          states: [
            { stateKind: 'loading', stateLabel: 'Loading', coverageStatus: 'covered' },
            { stateKind: 'empty', stateLabel: 'Empty', coverageStatus: 'covered' },
            { stateKind: 'error', stateLabel: 'Error', coverageStatus: 'covered' },
            { stateKind: 'success', stateLabel: 'Success', coverageStatus: 'covered' }
          ],
          layoutExpectations: ['Grid'],
          interactionExpectations: ['Click'],
          accessibilityExpectations: ['WCAG 2.1 AA'],
          sourceReferences: [
            {
              locator: 'design:desart-1@r1:screen:home',
              assetRelativePath: 'home.png',
              contentHash: SHA256_B,
              evidenceKind: 'provider-visual-inspection'
            }
          ],
          linkedRequirementRevisionIds: [],
          applicableStoryKeys: [],
          objectiveVerificationCriteria: ['All 4 states render']
        }
      ],
      componentAndTokenRules: {
        rules: [],
        referenceHtmlCssPolicy: 'reference-only-never-auto-implement'
      },
      referenceOnlyAssets: [],
      deviationsAndUnknowns: [],
      reconciliationSummary: {
        linkedFindingIds: [],
        linkedProposalIds: [],
        derivedCandidates: [],
        resolvedSharedDesignDivergenceKeys: [],
        unverifiedVisualClaims: []
      },
      createdAt: NOW,
      createdBy: 'founder-1'
    });

    const approvedContract1 = approveEpicVisualIntentContractRevision({
      revision: contract1,
      actor: human,
      rationale: 'Approved in contract test',
      scopeBoundaryAck: 'visual-intent-only-not-business-logic',
      approvedAt: NOW
    });

    return { obs1, brief1, brief2, consent, inspection, contract1, approvedContract1 };
  }

  it.each(['postgres', 'filesystem'] as const)(
    'exercises all 12+ new design brief, visual inspection & visual intent contract methods on %s',
    async (adapter) => {
      const env = adapter === 'postgres' ? await setupPostgres() : await setupFilesystem();
      await seedCandidate(env.epicRepo);
      const { obs1, brief1, brief2, inspection, contract1, approvedContract1 } = buildTestRecords();

      // Observations
      await env.epicRepo.upsertCandidateConfirmedDesignObservations({
        candidateId: 'cand-1' as never,
        productId: 'prod-1' as ProductId,
        observations: [obs1]
      });
      const obsList = await env.epicRepo.listCandidateConfirmedDesignObservations(
        'cand-1' as never,
        'prod-1' as ProductId
      );
      expect(obsList).toHaveLength(1);
      expect(obsList[0]!.observationId).toBe('obs-1');

      // Design Briefs
      await env.epicRepo.createDesignBriefRevision(brief1);
      await env.epicRepo.createDesignBriefRevision(brief2);
      const latestBrief = await env.epicRepo.getLatestDesignBriefRevision(
        'cand-1' as never,
        'prod-1' as ProductId
      );
      expect(latestBrief?.id).toBe('edbrev-2');
      const fetchedBrief1 = await env.epicRepo.getDesignBriefRevision(
        'edbrev-1' as never,
        'prod-1' as ProductId
      );
      expect(fetchedBrief1?.status).toBe('SUPERSEDED');
      const allBriefs = await env.epicRepo.listDesignBriefRevisions(
        'cand-1' as never,
        'prod-1' as ProductId
      );
      expect(allBriefs.map((b) => b.id)).toEqual(['edbrev-2', 'edbrev-1']);

      // Visual Inspection & Consent
      await env.epicRepo.recordVisualInspection(inspection);
      const fetchedInsp = await env.epicRepo.getVisualInspectionRecord(
        'visinsp-1' as never,
        'prod-1' as ProductId
      );
      expect(fetchedInsp?.providerMode).toBe('fixture');
      const inspList = await env.epicRepo.listVisualInspectionRecords(
        'cand-1' as never,
        'prod-1' as ProductId
      );
      expect(inspList).toHaveLength(1);
      const foundConsent = await env.epicRepo.findVisualTransmissionConsent(
        'visconsent-1' as never,
        'prod-1' as ProductId
      );
      expect(foundConsent?.consentId).toBe('visconsent-1');

      // Visual Intent Contracts
      await env.epicRepo.createVisualIntentContractRevision(contract1);
      const approved = await env.epicRepo.approveVisualIntentContractRevision({
        revisionId: 'evicrev-1' as never,
        productId: 'prod-1' as ProductId,
        updatedRevision: approvedContract1
      });
      expect(approved.status).toBe('APPROVED');
      const latestContract = await env.epicRepo.getLatestVisualIntentContractRevision(
        'cand-1' as never,
        'prod-1' as ProductId
      );
      expect(latestContract?.status).toBe('APPROVED');
      const fetchedContract = await env.epicRepo.getVisualIntentContractRevision(
        'evicrev-1' as never,
        'prod-1' as ProductId
      );
      expect(fetchedContract?.approvalRecord?.rationale).toBe('Approved in contract test');
      const contractList = await env.epicRepo.listVisualIntentContractRevisions(
        'cand-1' as never,
        'prod-1' as ProductId
      );
      expect(contractList).toHaveLength(1);
    }
  );

  it('BackupService and RestoreService round-trip epic_design_brief_revisions, epic_visual_inspection_records, and epic_visual_intent_contract_revisions', async () => {
    const src = await setupPostgres();
    await seedCandidate(src.epicRepo);
    const { brief1, brief2, inspection, contract1, approvedContract1 } = buildTestRecords();

    await src.epicRepo.createDesignBriefRevision(brief1);
    await src.epicRepo.createDesignBriefRevision(brief2);
    await src.epicRepo.recordVisualInspection(inspection);
    await src.epicRepo.createVisualIntentContractRevision(contract1);
    await src.epicRepo.approveVisualIntentContractRevision({
      revisionId: 'evicrev-1' as never,
      productId: 'prod-1' as ProductId,
      updatedRevision: approvedContract1
    });

    const backupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-design-backup-'));
    cleanups.push(async () => {
      await fs.rm(backupDir, { recursive: true, force: true });
    });

    const backupService = new BackupService({
      db: src.db,
      objectStore: src.objectStore,
      targetDir: backupDir
    });
    const manifest = await backupService.createBackup();
    expect(manifest.tables.epic_design_brief_revisions?.count).toBe(2);
    expect(manifest.tables.epic_visual_inspection_records?.count).toBe(1);
    expect(manifest.tables.epic_visual_intent_contract_revisions?.count).toBe(1);

    const destDb = new PGliteDatabaseClient();
    await new SchemaMigrationRunner({ db: destDb }).migrate();
    cleanups.push(async () => {
      await destDb.close();
    });
    const destObjectStore = new InMemoryObjectStore();
    const destReqRepo = new PostgresRequirementsRepository({
      db: destDb,
      objectStore: destObjectStore
    });
    const restoreService = new RestoreService({
      db: destDb,
      objectStore: destObjectStore,
      backupDir,
      repo: destReqRepo
    });
    await restoreService.restore();

    const destJobRepo = new PostgresBackgroundJobRepository(destDb);
    const destEpicRepo = new PostgresEpicCompilationRepository(destDb, destJobRepo);
    const restoredBrief = await destEpicRepo.getLatestDesignBriefRevision(
      'cand-1' as never,
      'prod-1' as ProductId
    );
    expect(restoredBrief?.id).toBe('edbrev-2');
    const restoredConsent = await destEpicRepo.findVisualTransmissionConsent(
      'visconsent-1' as never,
      'prod-1' as ProductId
    );
    expect(restoredConsent?.consentId).toBe('visconsent-1');
    const restoredContract = await destEpicRepo.getLatestVisualIntentContractRevision(
      'cand-1' as never,
      'prod-1' as ProductId
    );
    expect(restoredContract?.status).toBe('APPROVED');
  });
});
