import { describe, expect, it } from 'vitest';
import {
  assertUniqueSafePackagePaths,
  checkDesignMarkupInertness,
  computeEpicHandoffPackageDigest,
  createActorId,
  createApprovedSourceDisclosureExcerpt,
  createExternalDesignAssetLocator,
  ExternalDesignAssetLocatorValidationError,
  HandoffPackageSensitiveDataError,
  HumanActorRequiredForApprovalError,
  isSensitiveAssetPath,
  scanTextForSecrets,
  UnsafeHandoffPackagePathError,
  validateSafePackagePath
} from '../src/index.js';

const VALID_SHA256 = 'a'.repeat(64);
const VALID_COMMIT = 'b'.repeat(40);
const HUMAN_ACTOR = {
  id: createActorId('actor-founder'),
  name: 'Founder',
  actorType: 'human' as const
};

describe('EpicHandoffPackageSecurity & Disclosure (Domain)', () => {
  it('validates safe archive paths and rejects traversal, absolute, drive, control chars, and case collisions', () => {
    expect(validateSafePackagePath('stories/001-STORY-1.md')).toBe('stories/001-STORY-1.md');
    expect(validateSafePackagePath('design/initiative/Sync failed.png')).toBe(
      'design/initiative/Sync failed.png'
    );
    expect(validateSafePackagePath('design/initiative/All tasks.png')).toBe(
      'design/initiative/All tasks.png'
    );

    const unsafePaths = [
      '',
      '/etc/passwd',
      '../secret.txt',
      'stories/../../secret.txt',
      'stories/./001.md',
      'stories\\001.md',
      'C:\\temp\\file.txt',
      'stories/bad\u0000name.md',
      'stories/001.md/',
      'design/initiative/ leading-space.png',
      'design/initiative /trailing-segment-space.png',
      'design/initiative/bad;cmd.png'
    ];
    for (const bad of unsafePaths) {
      expect(() => validateSafePackagePath(bad)).toThrow(UnsafeHandoffPackagePathError);
    }

    expect(() =>
      assertUniqueSafePackagePaths(['stories/001-story.md', 'stories/001-STORY.md'])
    ).toThrow(UnsafeHandoffPackagePathError);
  });

  it('flags sensitive asset paths and detects secret patterns', () => {
    expect(isSensitiveAssetPath('.env')).toBe(true);
    expect(isSensitiveAssetPath('config/.env.production')).toBe(true);
    expect(isSensitiveAssetPath('certs/server.pem')).toBe(true);
    expect(isSensitiveAssetPath('keys/deploy.key')).toBe(true);
    expect(isSensitiveAssetPath('assets/credentials.json')).toBe(true);
    expect(isSensitiveAssetPath('screens/dashboard.png')).toBe(false);

    expect(
      scanTextForSecrets('token=github_pat_12345678901234567890123', 'stories/001.md')
    ).toHaveLength(1);
    expect(
      scanTextForSecrets('-----BEGIN RSA PRIVATE KEY-----\nMIIE', 'stories/001.md')
    ).toHaveLength(1);
    expect(
      scanTextForSecrets('postgres://admin:supersecret@db.internal:5432/app', 'stories/001.md')
    ).toHaveLength(1);
    expect(scanTextForSecrets('Normal normative requirement text.', 'stories/001.md')).toHaveLength(
      0
    );
  });

  it('checks HTML and CSS inertness and blocks unsafe markup', () => {
    expect(checkDesignMarkupInertness('<div class="card">Hello</div>', 'text/html').safe).toBe(
      true
    );
    expect(checkDesignMarkupInertness('<script>alert(1)</script>', 'text/html').safe).toBe(false);
    expect(checkDesignMarkupInertness('<img src="x" onerror="alert(1)">', 'text/html').safe).toBe(
      false
    );
    expect(
      checkDesignMarkupInertness('<img src="https://evil.example/x.png">', 'text/html').safe
    ).toBe(false);
    expect(
      checkDesignMarkupInertness(
        'body { background: url(https://evil.example/x.png); }',
        'text/css'
      ).safe
    ).toBe(false);
  });

  it('validates immutable external design asset locators and rejects mutable/local/share/credentialed refs', () => {
    const validGit = createExternalDesignAssetLocator({
      id: 'edl-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      designArtifactId: 'da-1',
      designRevisionId: 'dar-1',
      assetRelativePath: 'screens/dashboard.png',
      expectedContentHash: VALID_SHA256,
      target: {
        kind: 'git-commit-path',
        provider: 'github',
        repositorySlug: 'acme/web-app',
        commitSha: VALID_COMMIT,
        path: 'docs/design/screens/dashboard.png'
      },
      pinnedBy: HUMAN_ACTOR,
      pinnedAt: '2026-12-23T12:00:00.000Z' as never
    });
    expect(validGit.target.kind).toBe('git-commit-path');

    const badTargets = [
      {
        kind: 'immutable-artifact-uri' as const,
        provider: 'immutable-http' as const,
        uri: 'https://github.com/acme/web-app/blob/main/screens/dashboard.png'
      },
      {
        kind: 'immutable-artifact-uri' as const,
        provider: 'immutable-http' as const,
        uri: 'https://drive.google.com/file/d/123/view'
      },
      {
        kind: 'immutable-artifact-uri' as const,
        provider: 'immutable-http' as const,
        uri: 'file:///Users/founder/screens/dashboard.png'
      },
      {
        kind: 'immutable-artifact-uri' as const,
        provider: 'immutable-http' as const,
        uri: 'https://user:pass@artifacts.acme.com/sha256/abc.png'
      },
      {
        kind: 'immutable-artifact-uri' as const,
        provider: 'immutable-http' as const,
        uri: 'https://artifacts.acme.com/sha256/abc.png?token=secret123'
      }
    ];

    for (const target of badTargets) {
      expect(() =>
        createExternalDesignAssetLocator({
          id: 'edl-bad',
          productId: 'prod-1',
          initiativeId: 'init-1',
          candidateId: 'cand-1',
          designArtifactId: 'da-1',
          designRevisionId: 'dar-1',
          assetRelativePath: 'screens/dashboard.png',
          expectedContentHash: VALID_SHA256,
          target,
          pinnedBy: HUMAN_ACTOR,
          pinnedAt: '2026-12-23T12:00:00.000Z' as never
        })
      ).toThrow(ExternalDesignAssetLocatorValidationError);
    }

    expect(() =>
      createExternalDesignAssetLocator({
        id: 'edl-bad-sha',
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: 'cand-1',
        designArtifactId: 'da-1',
        designRevisionId: 'dar-1',
        assetRelativePath: 'screens/dashboard.png',
        expectedContentHash: VALID_SHA256,
        target: {
          kind: 'git-commit-path',
          provider: 'github',
          repositorySlug: 'acme/web-app',
          commitSha: 'main',
          path: 'screens/dashboard.png'
        },
        pinnedBy: HUMAN_ACTOR,
        pinnedAt: '2026-12-23T12:00:00.000Z' as never
      })
    ).toThrow(ExternalDesignAssetLocatorValidationError);
  });

  it('requires human actor and secret-free text for approved source disclosure excerpts', () => {
    const ok = createApprovedSourceDisclosureExcerpt({
      id: 'ase-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      sourceId: 'src-1',
      sourceRevisionId: 'srev-1',
      locator: 'L10-L20',
      excerptText: 'Orders must be idempotent per client key.',
      rationale: 'Needed for implementation agent context',
      approvedBy: HUMAN_ACTOR,
      approvedAt: '2026-12-23T12:00:00.000Z' as never
    });
    expect(ok.excerptHash).toHaveLength(64);

    expect(() =>
      createApprovedSourceDisclosureExcerpt({
        id: 'ase-2',
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: 'cand-1',
        sourceId: 'src-1',
        sourceRevisionId: 'srev-1',
        locator: 'L10-L20',
        excerptText: 'API_KEY=sk-1234567890123456789012345678',
        rationale: 'Accidental secret',
        approvedBy: HUMAN_ACTOR,
        approvedAt: '2026-12-23T12:00:00.000Z' as never
      })
    ).toThrow(HandoffPackageSensitiveDataError);

    expect(() =>
      createApprovedSourceDisclosureExcerpt({
        id: 'ase-3',
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: 'cand-1',
        sourceId: 'src-1',
        sourceRevisionId: 'srev-1',
        locator: 'L10-L20',
        excerptText: 'Safe text',
        rationale: 'Agent attempt',
        approvedBy: { id: createActorId('agent-1'), name: 'Agent', actorType: 'agent' as never },
        approvedAt: '2026-12-23T12:00:00.000Z' as never
      })
    ).toThrow(HumanActorRequiredForApprovalError);
  });

  it('computes deterministic packageDigest for identical manifests', () => {
    const baseManifest = {
      schemaVersion: 'epic-handoff-package/v1' as const,
      packageKind: 'executable-handoff-package' as const,
      isExportReady: true,
      executableBatchManifestEligible: true,
      productId: 'prod-1' as never,
      initiativeId: 'init-1' as never,
      candidateId: 'cand-1' as never,
      candidateVersion: 1,
      candidateDigest: VALID_SHA256,
      targetRepo: { mode: 'registered-execution', repositorySlug: 'acme/web-app' },
      baselineRef: {
        approvedBaselineId: 'base-1' as never,
        approvedBaselineDigest: VALID_SHA256
      },
      stageRevisionRefs: { appliedPolicyExceptionRefs: [] },
      sourceProvenanceRefs: [],
      approvedSourceExcerptIds: [],
      externalDesignAssetLocators: [],
      storyManifest: [],
      operatorSeedPrerequisites: [],
      excludedItemCount: 0,
      entries: [
        {
          path: 'README.md',
          category: 'readme' as const,
          mimeType: 'text/markdown',
          byteCount: 10,
          sha256: VALID_SHA256,
          disclosureClassification: 'normative-public' as const
        }
      ]
    };

    const d1 = computeEpicHandoffPackageDigest(baseManifest);
    const d2 = computeEpicHandoffPackageDigest(baseManifest);
    expect(d1).toBe(d2);
    expect(d1).toHaveLength(64);
  });
});
