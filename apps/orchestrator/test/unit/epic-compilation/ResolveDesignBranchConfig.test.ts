import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  createActorId,
  createDesignArtifact,
  createDesignArtifactId,
  createDesignArtifactRevision,
  createDesignArtifactRevisionId,
  createInitiative,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createProduct,
  createProductId,
  createProductScope,
  createSourceId,
  createSourceRevisionId
} from '@solutions-studio/domain';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { resolveDesignBranchConfig } from '../../../src/application/use-cases/epic-compilation/resolveEpicCompilationInputs.js';

const NOW = createInstant('2026-12-29T12:00:00Z');
const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const PRODUCT_ID = createProductId('prod-design-pin');
const INITIATIVE_ID = createInitiativeId('init-design-pin');
const PRODUCT_SCOPE = createProductScope(PRODUCT_ID);
const INITIATIVE_SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);
const ACTOR_ID = createActorId('founder-1');

describe('resolveDesignBranchConfig', () => {
  let tmpDir: string;
  let requirementsRepo: FilesystemRequirementsRepository;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resolve-design-branch-'));
    requirementsRepo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
    await requirementsRepo.saveProduct(
      createProduct({
        id: PRODUCT_ID,
        slug: 'design-pin-prod',
        name: 'Design Pin Product',
        createdAt: NOW,
        createdBy: ACTOR_ID
      })
    );
    await requirementsRepo.saveInitiative(
      createInitiative({
        id: INITIATIVE_ID,
        productId: PRODUCT_ID,
        slug: 'design-pin-init',
        name: 'Design Pin Initiative',
        lifecycleState: 'ACTIVE',
        createdAt: NOW,
        createdBy: ACTOR_ID
      })
    );
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  async function seedActiveDesignArtifacts() {
    const prodDesignId = createDesignArtifactId('des-prod-1');
    const prodRevId = createDesignArtifactRevisionId('desrev-prod-1');
    const initDesignId = createDesignArtifactId('des-init-1');
    const initRevId = createDesignArtifactRevisionId('desrev-init-1');

    await requirementsRepo.saveDesignArtifact(
      createDesignArtifact({
        id: prodDesignId,
        scope: PRODUCT_SCOPE,
        artifactKind: 'product-design-system',
        title: 'Visual Design System',
        companionSourceId: createSourceId('src-prod-des-1'),
        lifecycleState: 'ACTIVE',
        activeRevisionId: prodRevId,
        latestRevisionNumber: 1,
        createdAt: NOW,
        createdBy: ACTOR_ID,
        updatedAt: NOW,
        updatedBy: ACTOR_ID
      })
    );
    await requirementsRepo.saveDesignArtifactRevision(
      createDesignArtifactRevision({
        id: prodRevId,
        designArtifactId: prodDesignId,
        scope: PRODUCT_SCOPE,
        artifactKind: 'product-design-system',
        revision: 1,
        companionSourceRevisionId: createSourceRevisionId('src-prod-des-1-R1'),
        manifestDigest: DIGEST_A,
        sourceAttribution: { sourceTool: 'manual' },
        screens: [],
        assets: [
          {
            assetId: 'asset-p1',
            relativePath: 'tokens.md',
            mimeType: 'text/markdown',
            assetRole: 'design-rules',
            byteCount: 20,
            contentHash: DIGEST_A,
            objectKey: `design/${DIGEST_A}`
          }
        ],
        evidenceLocators: [],
        visualIntentStatus: 'PROPOSED_REFERENCE',
        createdAt: NOW,
        createdBy: ACTOR_ID
      })
    );

    await requirementsRepo.saveDesignArtifact(
      createDesignArtifact({
        id: initDesignId,
        scope: INITIATIVE_SCOPE,
        artifactKind: 'initiative-design-package',
        title: 'Morning Cockpit v1',
        companionSourceId: createSourceId('src-init-des-1'),
        lifecycleState: 'ACTIVE',
        activeRevisionId: initRevId,
        latestRevisionNumber: 1,
        createdAt: NOW,
        createdBy: ACTOR_ID,
        updatedAt: NOW,
        updatedBy: ACTOR_ID
      })
    );
    await requirementsRepo.saveDesignArtifactRevision(
      createDesignArtifactRevision({
        id: initRevId,
        designArtifactId: initDesignId,
        scope: INITIATIVE_SCOPE,
        artifactKind: 'initiative-design-package',
        revision: 1,
        companionSourceRevisionId: createSourceRevisionId('src-init-des-1-R1'),
        manifestDigest: DIGEST_B,
        sourceAttribution: { sourceTool: 'manual' },
        screens: [],
        assets: [
          {
            assetId: 'asset-i1',
            relativePath: 'rules.md',
            mimeType: 'text/markdown',
            assetRole: 'design-rules',
            byteCount: 25,
            contentHash: DIGEST_B,
            objectKey: `design/${DIGEST_B}`
          }
        ],
        evidenceLocators: [],
        visualIntentStatus: 'PROPOSED_REFERENCE',
        createdAt: NOW,
        createdBy: ACTOR_ID
      })
    );

    return { prodRevId, initRevId };
  }

  it('auto-pins active product design system and initiative design package in design-first mode when omitted', async () => {
    const { prodRevId, initRevId } = await seedActiveDesignArtifacts();

    const config = await resolveDesignBranchConfig({
      requirementsRepo,
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      mode: 'design-first',
      now: NOW
    });

    expect(config.mode).toBe('design-first');
    expect(config.required).toBe(true);
    expect(config.productDesignSystemRevisionId).toBe(prodRevId);
    expect(config.productDesignSystemDigest).toBe(DIGEST_A);
    expect(config.initiativeDesignPackageRevisionId).toBe(initRevId);
    expect(config.initiativeDesignPackageDigest).toBe(DIGEST_B);
    expect(config.visualIntentStatus).toBe('PROPOSED_REFERENCE');
  });

  it('leaves design revisions undefined in design-first mode when no active design artifacts exist', async () => {
    const config = await resolveDesignBranchConfig({
      requirementsRepo,
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      mode: 'design-first',
      now: NOW
    });

    expect(config.mode).toBe('design-first');
    expect(config.required).toBe(true);
    expect(config.productDesignSystemRevisionId).toBeUndefined();
    expect(config.initiativeDesignPackageRevisionId).toBeUndefined();
  });

  it('does not auto-pin initiative design package in design-brief-return or no-design modes', async () => {
    await seedActiveDesignArtifacts();

    const briefReturn = await resolveDesignBranchConfig({
      requirementsRepo,
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      mode: 'design-brief-return',
      now: NOW
    });
    expect(briefReturn.initiativeDesignPackageRevisionId).toBeUndefined();
    expect(briefReturn.waitingSince).toBe(NOW);

    const noDesign = await resolveDesignBranchConfig({
      requirementsRepo,
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      mode: 'no-design',
      now: NOW
    });
    expect(noDesign.required).toBe(false);
    expect(noDesign.productDesignSystemRevisionId).toBeUndefined();
    expect(noDesign.initiativeDesignPackageRevisionId).toBeUndefined();
  });
});
