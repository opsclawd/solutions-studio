import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CompanionDesignSourceMutationError,
  createAuthenticatedActor,
  createInitiative,
  createProduct,
  createProductId,
  createProductScope,
  HumanActorRequiredForApprovalError
} from '@solutions-studio/domain';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import {
  AppendDesignArtifactRevisionUseCase,
  ApproveDesignVisualIntentUseCase,
  GetDesignContextUseCase,
  ImportDesignArtifactUseCase
} from '../../../src/application/use-cases/product/DesignArtifactUseCases.js';
import { AppendSourceRevisionUseCase } from '../../../src/application/use-cases/product/SourceUseCases.js';
import { buildMinimalPng } from './DesignPackageValidator.test.js';

const founder = createAuthenticatedActor({
  id: 'actor-founder',
  name: 'Founder',
  actorType: 'human',
  capabilities: ['product:manage']
});

const agent = createAuthenticatedActor({
  id: 'actor-agent',
  name: 'Agent',
  actorType: 'agent',
  capabilities: ['product:manage']
});

describe('DesignArtifactUseCases', () => {
  let tmpDir: string;
  let repo: FilesystemRequirementsRepository;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'design-uc-'));
    repo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
    await repo.saveProduct(
      createProduct({
        id: 'prod-1',
        name: 'Product One',
        slug: 'product-one',
        createdBy: founder.id
      })
    );
    await repo.saveInitiative(
      createInitiative({
        id: 'init-1',
        productId: 'prod-1',
        name: 'Checkout',
        slug: 'checkout',
        createdBy: founder.id
      })
    );
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('imports, deduplicates identical re-imports, versions, approves, and blocks companion source mutation', async () => {
    const importUc = new ImportDesignArtifactUseCase(repo);
    const appendUc = new AppendDesignArtifactRevisionUseCase(repo);
    const approveUc = new ApproveDesignVisualIntentUseCase(repo);
    const contextUc = new GetDesignContextUseCase(repo);
    const appendSourceUc = new AppendSourceRevisionUseCase(repo);

    const sys1 = await importUc.execute({
      productId: 'prod-1',
      artifactKind: 'product-design-system',
      title: 'Studio System',
      sourceTool: 'claude-design',
      files: [{ relativePath: 'DESIGN.md', bytes: Buffer.from('# v1\nPrimary: #111', 'utf8') }],
      actorId: founder.id
    });
    expect(sys1.reused).toBe(false);
    expect(sys1.revision.visualIntentStatus).toBe('PROPOSED_REFERENCE');

    // Companion source mutation must be rejected
    await expect(
      appendSourceUc.execute({
        productId: 'prod-1',
        sourceId: sys1.artifact.companionSourceId,
        content: 'hacked',
        actorId: founder.id
      })
    ).rejects.toThrow(CompanionDesignSourceMutationError);

    // Re-importing identical package content returns reused: true
    const sysRetry = await appendUc.execute({
      productId: 'prod-1',
      designArtifactId: sys1.artifact.id,
      sourceTool: 'claude-design',
      files: [{ relativePath: 'DESIGN.md', bytes: Buffer.from('# v1\nPrimary: #111', 'utf8') }],
      actorId: founder.id
    });
    expect(sysRetry.reused).toBe(true);
    expect(sysRetry.revision.id).toBe(sys1.revision.id);

    // Appending new revision increments revision and preserves history
    const sys2 = await appendUc.execute({
      productId: 'prod-1',
      designArtifactId: sys1.artifact.id,
      sourceTool: 'claude-design',
      files: [{ relativePath: 'DESIGN.md', bytes: Buffer.from('# v2\nPrimary: #222', 'utf8') }],
      actorId: founder.id
    });
    expect(sys2.reused).toBe(false);
    expect(sys2.revision.revision).toBe(2);
    expect(sys2.revision.supersedes).toBe(sys1.revision.id);

    // Agent cannot approve visual intent
    await expect(
      approveUc.execute({
        productId: 'prod-1',
        designArtifactId: sys1.artifact.id,
        revisionId: sys2.revision.id,
        actor: agent,
        rationale: 'Agent try'
      })
    ).rejects.toThrow(HumanActorRequiredForApprovalError);

    // Human founder approves r2
    const approved = await approveUc.execute({
      productId: 'prod-1',
      designArtifactId: sys1.artifact.id,
      revisionId: sys2.revision.id,
      actor: founder,
      rationale: 'Approved v2 tokens'
    });
    expect(approved.revision.visualIntentStatus).toBe('APPROVED_VISUAL_INTENT');
    expect(approved.artifact.approvedRevisionId).toBe(sys2.revision.id);

    // Import initiative package pinning r1 of system
    const pkg = await importUc.execute({
      productId: 'prod-1',
      initiativeId: 'init-1',
      artifactKind: 'initiative-design-package',
      title: 'Checkout UI',
      sourceTool: 'google-stitch',
      pinnedProductDesignSystem: {
        designArtifactId: sys1.artifact.id,
        revisionId: sys1.revision.id
      },
      screens: [
        {
          screenId: 'checkout-main',
          label: 'Checkout',
          assetPaths: ['screens/checkout.png']
        }
      ],
      files: [{ relativePath: 'screens/checkout.png', bytes: buildMinimalPng(100, 80) }],
      actorId: founder.id
    });
    expect(pkg.revision.assets[0]?.imageDimensions).toEqual({ width: 100, height: 80 });

    // Querying context with pinned historical r1 surfaces staleness
    const ctx = await contextUc.execute({
      productId: 'prod-1',
      initiativeId: 'init-1',
      productDesignSystemRevisionId: sys1.revision.id
    });
    expect(ctx.staleness.isStale).toBe(true);
    expect(ctx.staleness.staleReasons).toContain('superseded-by-newer-revision');
    expect(ctx.includedTextEvidence[0]?.inertText).toContain('# v1');
    expect(ctx.referencedBinaryAssets).toHaveLength(1);
    expect(ctx.visualInspectionDisclosure.imageAnalysisSupported).toBe(false);
  });

  it('does not leave orphaned companion sources or binary blobs when domain validation fails', async () => {
    const importUc = new ImportDesignArtifactUseCase(repo);
    const appendUc = new AppendDesignArtifactRevisionUseCase(repo);

    await expect(
      importUc.execute({
        productId: 'prod-1',
        artifactKind: 'product-design-system',
        title: '   ',
        sourceTool: 'manual',
        files: [{ relativePath: 'DESIGN.md', bytes: Buffer.from('# Orphan check', 'utf8') }],
        actorId: founder.id
      })
    ).rejects.toThrow();

    expect(await repo.listSourcesInProduct(createProductId('prod-1'))).toHaveLength(0);
    expect(await repo.listScopedBinaryObjects(createProductScope('prod-1'))).toHaveLength(0);

    const valid = await importUc.execute({
      productId: 'prod-1',
      artifactKind: 'product-design-system',
      title: 'Valid System',
      sourceTool: 'manual',
      files: [{ relativePath: 'DESIGN.md', bytes: Buffer.from('# v1', 'utf8') }],
      actorId: founder.id
    });
    const sourceBefore = await repo.getSource(
      valid.artifact.companionSourceId,
      valid.artifact.productId
    );
    expect(sourceBefore?.activeRevisionId).toBe(valid.revision.companionSourceRevisionId);

    await expect(
      appendUc.execute({
        productId: 'prod-1',
        designArtifactId: valid.artifact.id,
        sourceTool: 'manual',
        screens: [{ screenId: 'bad', label: 'Bad', assetPaths: ['missing.png'] }],
        files: [{ relativePath: 'DESIGN.md', bytes: Buffer.from('# v2', 'utf8') }],
        actorId: founder.id
      })
    ).rejects.toThrow();

    const sourceAfter = await repo.getSource(
      valid.artifact.companionSourceId,
      valid.artifact.productId
    );
    expect(sourceAfter?.activeRevisionId).toBe(valid.revision.companionSourceRevisionId);
    expect(await repo.listScopedBinaryObjects(createProductScope('prod-1'))).toHaveLength(1);
  });
});
