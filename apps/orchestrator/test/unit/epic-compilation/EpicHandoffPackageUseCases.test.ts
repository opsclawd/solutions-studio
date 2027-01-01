import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  buildDeterministicTarGz,
  extractTarGzEntries,
  GetEpicHandoffPackageUseCase,
  PinExternalDesignAssetLocatorsUseCase,
  ApproveSourceDisclosureExcerptUseCase
} from '../../../src/application/use-cases/epic-compilation/index.js';
import { DefaultAuthorizationPolicy } from '../../../src/infrastructure/identity/DefaultAuthorizationPolicy.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemEpicCompilationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { ExternalArtifactVerifierAdapter } from '../../../src/infrastructure/repository/ExternalArtifactVerifierAdapter.js';
import { GitHubRepositoryReaderAdapter } from '../../../src/infrastructure/repository/GitHubRepositoryReaderAdapter.js';
import {
  createActorId,
  createAuthenticatedActor,
  createBackgroundJob,
  createBackgroundJobId,
  createDesignArtifact,
  createDesignArtifactId,
  createDesignArtifactRevision,
  createDesignArtifactRevisionId,
  createEpicCompilationCandidate,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createExternalDesignAssetLocator,
  createInitiative,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createProduct,
  createProductId,
  createRegisteredRepositoryId,
  createRepositorySnapshotId,
  createSourceId,
  EpicHandoffPackageNotFoundError,
  UnsafeHandoffPackagePathError
} from '@solutions-studio/domain';
import { AutoPinExternalDesignAssetLocatorsResponseDtoSchema } from '@solutions-studio/contracts';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const PRODUCT_ID = createProductId('prod-147-uc');
const INITIATIVE_ID = createInitiativeId('init-147-uc');
const SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);
const COMMIT_SHA = 'a'.repeat(40);
const HUMAN_ACTOR = createAuthenticatedActor({
  id: 'actor-founder',
  name: 'Founder',
  actorType: 'human',
  capabilities: ['backlog:export', 'product:manage']
});

describe('EpicHandoffPackageUseCases & Adapters (#147)', () => {
  let tmpDir: string;
  let reqRepo: FilesystemRequirementsRepository;
  let jobRepo: FilesystemBackgroundJobRepository;
  let epicRepo: FilesystemEpicCompilationRepository;
  let objectStore: InMemoryObjectStore;
  const authz = new DefaultAuthorizationPolicy();

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-147-uc-'));
    reqRepo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
    jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
    epicRepo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
    objectStore = new InMemoryObjectStore();

    await reqRepo.saveProduct(
      createProduct({
        id: PRODUCT_ID,
        name: 'Product 147',
        slug: 'product-147',
        createdBy: 'actor-founder',
        createdAt: NOW
      })
    );
    await reqRepo.saveInitiative(
      createInitiative({
        id: INITIATIVE_ID,
        productId: PRODUCT_ID,
        name: 'Initiative 147',
        slug: 'initiative-147',
        createdBy: 'actor-founder',
        createdAt: NOW
      })
    );
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('produces bit-for-bit identical .tar.gz archives regardless of input entry order and rejects unsafe paths', () => {
    const entriesA = [
      { path: 'stories/001-STORY-1.md', data: Buffer.from('# Story 1\n', 'utf8') },
      { path: 'README.md', data: Buffer.from('# README\n', 'utf8') },
      { path: 'manifest.json', data: Buffer.from('{"ok":true}\n', 'utf8') }
    ];
    const entriesB = [entriesA[2]!, entriesA[0]!, entriesA[1]!];

    const tarA = buildDeterministicTarGz(entriesA);
    const tarB = buildDeterministicTarGz(entriesB);
    expect(tarA.equals(tarB)).toBe(true);

    const extracted = extractTarGzEntries(tarA);
    expect(extracted.map((e) => e.path)).toEqual([
      'README.md',
      'manifest.json',
      'stories/001-STORY-1.md'
    ]);
    expect(extracted[0]!.data.toString('utf8')).toBe('# README\n');

    expect(() =>
      buildDeterministicTarGz([{ path: '../escape.txt', data: Buffer.from('x') }])
    ).toThrow(UnsafeHandoffPackagePathError);
  });

  it('verifies GitHub binary assets read-only and fails closed on 404, hash mismatch, unauthorized repo, and unsafe HTML', async () => {
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const pngHash = createHash('sha256').update(pngBytes).digest('hex');

    const reader = new GitHubRepositoryReaderAdapter({
      allowedRepositories: ['acme/web-app'],
      readToken: 'ghp_test_token',
      fetchImpl: async (url) => {
        const urlStr = typeof url === 'string' ? url : url.toString();
        if (urlStr.includes('screens/dashboard.png')) {
          return new Response(
            JSON.stringify({
              type: 'file',
              encoding: 'base64',
              sha: 'blob-sha-1',
              content: pngBytes.toString('base64')
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (urlStr.includes('reference/unsafe.html')) {
          const unsafeHtml = Buffer.from('<script>alert(1)</script>', 'utf8');
          return new Response(
            JSON.stringify({
              type: 'file',
              encoding: 'base64',
              sha: 'blob-sha-2',
              content: unsafeHtml.toString('base64')
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
      }
    });

    // Secret path blocked
    const secretRes = await reader.readBinaryFileAtCommit({
      repositorySlug: 'acme/web-app',
      commitSha: COMMIT_SHA,
      path: '.env'
    });
    expect(secretRes.found).toBe(false);
    expect(secretRes.omittedReason).toBe('secret_path_blocked');

    const verifier = new ExternalArtifactVerifierAdapter({ repositoryReader: reader });

    const validLocator = createExternalDesignAssetLocator({
      id: 'edl-1',
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: 'cand-1',
      designArtifactId: 'da-1',
      designRevisionId: 'dar-1',
      assetRelativePath: 'screens/dashboard.png',
      expectedContentHash: pngHash,
      target: {
        kind: 'git-commit-path',
        provider: 'github',
        repositorySlug: 'acme/web-app',
        commitSha: COMMIT_SHA,
        path: 'docs/design/screens/dashboard.png'
      },
      pinnedBy: { id: createActorId('actor-founder'), name: 'Founder', actorType: 'human' },
      pinnedAt: NOW
    });

    const okOutcome = await verifier.verifyDesignAssetLocator({
      locator: validLocator,
      expectedMimeType: 'image/png',
      allowedRepositorySlugs: ['acme/web-app'],
      allowedArtifactOrigins: []
    });
    expect(okOutcome.status).toBe('verified');
    expect(okOutcome.observedContentHash).toBe(pngHash);

    // Unauthorized repository
    const unauthOutcome = await verifier.verifyDesignAssetLocator({
      locator: validLocator,
      expectedMimeType: 'image/png',
      allowedRepositorySlugs: ['acme/other-repo'],
      allowedArtifactOrigins: []
    });
    expect(unauthOutcome.status).toBe('unauthorized_location');

    // Missing / 404 asset
    const missingOutcome = await verifier.verifyDesignAssetLocator({
      locator: {
        ...validLocator,
        target: {
          kind: 'git-commit-path',
          provider: 'github',
          repositorySlug: 'acme/web-app',
          commitSha: COMMIT_SHA,
          path: 'docs/design/screens/missing.png'
        }
      },
      expectedMimeType: 'image/png',
      allowedRepositorySlugs: ['acme/web-app'],
      allowedArtifactOrigins: []
    });
    expect(missingOutcome.status).toBe('not_found');

    // Hash mismatch
    const mismatchOutcome = await verifier.verifyDesignAssetLocator({
      locator: { ...validLocator, expectedContentHash: 'f'.repeat(64) },
      expectedMimeType: 'image/png',
      allowedRepositorySlugs: ['acme/web-app'],
      allowedArtifactOrigins: []
    });
    expect(mismatchOutcome.status).toBe('hash_mismatch');

    // Unsafe HTML
    const unsafeHtml = Buffer.from('<script>alert(1)</script>', 'utf8');
    const unsafeHash = createHash('sha256').update(unsafeHtml).digest('hex');
    const unsafeOutcome = await verifier.verifyDesignAssetLocator({
      locator: {
        ...validLocator,
        assetRelativePath: 'reference/unsafe.html',
        expectedContentHash: unsafeHash,
        target: {
          kind: 'git-commit-path',
          provider: 'github',
          repositorySlug: 'acme/web-app',
          commitSha: COMMIT_SHA,
          path: 'docs/design/reference/unsafe.html'
        }
      },
      expectedMimeType: 'text/html',
      allowedRepositorySlugs: ['acme/web-app'],
      allowedArtifactOrigins: []
    });
    expect(unsafeOutcome.status).toBe('unsafe_content');
  });

  it('pins external design locators, approves source excerpts, and enforces cross-product isolation on package lookup', async () => {
    const candidateId = createEpicCompilationCandidateId('cand-147-1');
    const jobId = createBackgroundJobId('job-147-1');
    const srcId = createSourceId('src-147-1');
    const srcRev = await reqRepo.captureSourceRevision({
      sourceId: srcId,
      sourceType: 'knowledge-document',
      markdownText: '# Source\nLine 1\nSecret raw line\n',
      capturedAt: NOW,
      actorId: HUMAN_ACTOR.id,
      scope: SCOPE,
      title: 'Founder Notes',
      category: 'feature-intent'
    });

    const daId = createDesignArtifactId('da-147-1');
    const darId = createDesignArtifactRevisionId('dar-147-1');
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const pngHash = createHash('sha256').update(pngBytes).digest('hex');

    await reqRepo.saveDesignArtifact(
      createDesignArtifact({
        id: daId,
        companionSourceId: srcId,
        scope: SCOPE,
        artifactKind: 'initiative-design-package',
        title: 'UI Package',
        createdBy: HUMAN_ACTOR.id,
        createdAt: NOW
      })
    );
    await reqRepo.saveDesignArtifactRevision(
      createDesignArtifactRevision({
        id: darId,
        designArtifactId: daId,
        scope: SCOPE,
        artifactKind: 'initiative-design-package',
        revision: 1,
        companionSourceRevisionId: srcRev.revision.id,
        manifestDigest: 'd'.repeat(64),
        sourceAttribution: {
          sourceTool: 'manual'
        },
        visualIntentStatus: 'APPROVED_VISUAL_INTENT',
        approvalRecord: {
          approvedBy: HUMAN_ACTOR.id,
          approvedByName: HUMAN_ACTOR.name,
          approvedAt: NOW,
          rationale: 'Approved design package',
          exactRevisionId: darId,
          exactManifestDigest: 'd'.repeat(64),
          scopeBoundaryAck: 'visual-intent-only'
        },
        assets: [
          {
            assetId: 'asset-1',
            relativePath: 'screens/home.png',
            assetRole: 'screenshot',
            mimeType: 'image/png',
            byteCount: pngBytes.byteLength,
            contentHash: pngHash,
            objectKey: 'design/dar-147-1/screens/home.png'
          }
        ],
        screens: [
          {
            screenId: 'home',
            label: 'Home',
            route: '/',
            viewport: '1280x800',
            state: 'default',
            assetPaths: ['screens/home.png']
          }
        ],
        createdBy: HUMAN_ACTOR.id,
        createdAt: NOW
      })
    );

    const manifest = createEpicCompilationInputManifest({
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      originKind: 'roadmap-epic',
      target: createEpicCompilationTarget({
        mode: 'registered-execution',
        targetStatus: 'pinned-verified',
        repositoryId: createRegisteredRepositoryId('repo-1'),
        repositorySlug: 'acme/web-app',
        commitSha: COMMIT_SHA,
        repositorySnapshotId: createRepositorySnapshotId('snap-1'),
        repositorySnapshotManifestDigest: 'c'.repeat(64)
      }),
      pinnedSourceRevisions: [
        {
          sourceId: srcId,
          revisionId: srcRev.revision.id,
          contentHash: srcRev.revision.contentHash
        }
      ],
      designBranch: {
        mode: 'design-first',
        required: true,
        initiativeDesignPackageRevisionId: darId,
        initiativeDesignPackageDigest: 'd'.repeat(64)
      }
    });

    const candidate = createEpicCompilationCandidate({
      id: candidateId,
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateVersion: 1,
      jobId,
      inputManifest: manifest,
      readiness: {
        status: 'blocked',
        isExecutionReady: false,
        isPlanningOnly: false,
        isPlanningDownloadable: false,
        canApproveForExecution: false,
        blockers: [],
        evaluatedAt: NOW
      },
      createdBy: HUMAN_ACTOR.id,
      createdAt: NOW
    });

    const job = createBackgroundJob({
      id: jobId,
      kind: 'epic-compilation',
      scope: SCOPE,
      totalStages: 1,
      inputManifest: {
        operationType: 'epic-compilation',
        scope: SCOPE,
        inputDigest: 'e'.repeat(64),
        parametersSummary: 'test'
      },
      createdBy: HUMAN_ACTOR.id,
      createdAt: NOW
    });

    await epicRepo.createCandidateAndJobAtomic({ candidate, job });

    const pinUc = new PinExternalDesignAssetLocatorsUseCase(epicRepo, reqRepo, authz);
    const pinRes = await pinUc.execute({
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId,
      locators: [
        {
          designArtifactId: daId,
          designRevisionId: darId,
          assetRelativePath: 'screens/home.png',
          expectedContentHash: pngHash,
          target: {
            kind: 'git-commit-path',
            provider: 'github',
            repositorySlug: 'acme/web-app',
            commitSha: COMMIT_SHA,
            path: 'docs/design/screens/home.png'
          }
        }
      ],
      actor: HUMAN_ACTOR
    });
    expect(pinRes.locators).toHaveLength(1);

    const excerptUc = new ApproveSourceDisclosureExcerptUseCase(epicRepo, reqRepo, authz);
    const excerptRes = await excerptUc.execute({
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId,
      sourceId: srcId,
      sourceRevisionId: srcRev.revision.id,
      locator: 'L1-L2',
      excerptText: 'Publicly shareable requirement excerpt.',
      rationale: 'Approved for coding agent',
      actor: HUMAN_ACTOR
    });
    expect(excerptRes.excerpt.excerptHash).toHaveLength(64);

    // Cross-product lookup fails closed
    const getPkgUc = new GetEpicHandoffPackageUseCase(epicRepo, objectStore, authz);
    await expect(
      getPkgUc.get({
        productId: createProductId('other-prod'),
        initiativeId: INITIATIVE_ID,
        candidateId,
        packageId: 'ehp-missing' as never,
        actor: HUMAN_ACTOR
      })
    ).rejects.toThrow(EpicHandoffPackageNotFoundError);

    // Auto-pin matches repository blob paths by slugified filename + exact SHA-256
    const fakeRepoReader = {
      listTreeAtCommit: async () => ({
        repositorySlug: 'acme/web-app',
        commitSha: COMMIT_SHA,
        entries: [
          { path: 'docs/design/initiative/home.png', type: 'blob' as const, sha: 'a'.repeat(40) },
          { path: 'README.md', type: 'blob' as const, sha: 'b'.repeat(40) }
        ],
        truncated: false,
        omittedSecretPaths: 0,
        capturedAt: NOW
      }),
      readBinaryFileAtCommit: async (params: { readonly path: string }) => {
        if (params.path === 'docs/design/initiative/home.png') {
          return {
            found: true,
            path: params.path,
            content: pngBytes,
            contentHash: pngHash,
            byteCount: pngBytes.byteLength
          };
        }
        return { found: false, path: params.path };
      }
    } as never;

    const autoPinUc = new PinExternalDesignAssetLocatorsUseCase(
      epicRepo,
      reqRepo,
      authz,
      fakeRepoReader
    );
    const autoPinRes = await autoPinUc.autoPinFromTargetRepository({
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId,
      actor: HUMAN_ACTOR
    });
    const parsedAutoPin = AutoPinExternalDesignAssetLocatorsResponseDtoSchema.parse(autoPinRes);
    expect(parsedAutoPin.matchedCount).toBe(1);
    expect(parsedAutoPin.unmatchedAssets).toEqual([]);
    expect(parsedAutoPin.locators[0]?.target).toMatchObject({
      kind: 'git-commit-path',
      repositorySlug: 'acme/web-app',
      commitSha: COMMIT_SHA,
      path: 'docs/design/initiative/home.png'
    });
    expect(() =>
      AutoPinExternalDesignAssetLocatorsResponseDtoSchema.parse({
        ...autoPinRes,
        commitSha: 'not-a-sha1'
      })
    ).toThrow();
  });
});
