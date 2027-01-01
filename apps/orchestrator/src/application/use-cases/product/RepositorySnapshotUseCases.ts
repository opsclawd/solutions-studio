import { randomUUID } from 'node:crypto';
import YAML from 'yaml';
import {
  ArchivedScopeMutationError,
  assertProductCanInitiateWork,
  createProductId,
  createRegisteredRepositoryId,
  createRepositoryContextSnapshot,
  createRepositorySnapshotId,
  evaluateRepositorySnapshotStaleness,
  markRepositoryRefreshStale,
  now,
  recordRepositoryVerificationSuccess,
  type ActorId,
  type Instant,
  type ObservedCiWorkflowSummary,
  type ProductId,
  type RegisteredRepository,
  type RegisteredRepositoryId,
  type RepositoryContextSnapshot,
  type RepositorySnapshotId,
  type RepositorySnapshotStaleness,
  type RepositoryWorkspaceProfile,
  type SnapshotCollectedFile,
  type SnapshotCollectionBounds,
  type SnapshotCompleteness,
  type SnapshotOmission,
  type SnapshotTrackerSummary
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { redactSensitiveText } from '../../ports/observability/RedactionUtils.js';
import type { IRepositoryReaderPort } from '../../ports/repository/IRepositoryReaderPort.js';
import { UnknownProductError } from './ProductErrors.js';
import {
  RepositoryIdentityMismatchError,
  UnknownRepositoryError,
  UnknownRepositorySnapshotError,
  UnsupportedRepositoryProviderError
} from './RepositoryErrors.js';
import type { IRepositoryReaderResolver } from './RepositoryUseCases.js';
import {
  SNAPSHOT_SELECTION_POLICY_VERSION,
  computeSnapshotManifestDigest,
  resolveSnapshotBounds,
  selectRepositoryFiles
} from './RepositoryFileSelector.js';
import type {
  RepositoryCapabilityAnalyzer,
  AnalyzedFileInput
} from './RepositoryCapabilityAnalyzer.js';

export interface RefreshRepositorySnapshotInput {
  readonly productId: ProductId | string;
  readonly repositoryId: RegisteredRepositoryId | string;
  readonly capturedBy: ActorId | string;
  readonly branch?: string;
  readonly disableGeneration?: boolean;
  readonly bounds?: Partial<SnapshotCollectionBounds>;
  readonly snapshotId?: RepositorySnapshotId | string;
  readonly capturedAt?: Instant;
}

export interface RefreshRepositorySnapshotResult {
  readonly snapshot: RepositoryContextSnapshot;
  readonly repository: RegisteredRepository;
  readonly staleness: RepositorySnapshotStaleness;
}

export interface ListRepositorySnapshotsResult {
  readonly repository: RegisteredRepository;
  readonly snapshots: ReadonlyArray<{
    readonly snapshot: RepositoryContextSnapshot;
    readonly staleness: RepositorySnapshotStaleness;
  }>;
}

export interface GetRepositorySnapshotResult {
  readonly snapshot: RepositoryContextSnapshot;
  readonly repository: RegisteredRepository;
  readonly staleness: RepositorySnapshotStaleness;
}

export interface CheckRepositorySnapshotStalenessResult {
  readonly snapshotId: RepositorySnapshotId;
  readonly staleness: RepositorySnapshotStaleness;
  readonly repository: RegisteredRepository;
}

function buildStalenessObservation(
  repository: RegisteredRepository,
  latestSnapshotId?: RepositorySnapshotId
) {
  return {
    ...(repository.lastObservedCommitSha !== undefined ||
    repository.lastVerifiedCommitSha !== undefined
      ? {
          observedCommitSha: repository.lastObservedCommitSha ?? repository.lastVerifiedCommitSha
        }
      : {}),
    ...(repository.lastObservedIssuesSnapshotHash !== undefined
      ? { observedIssuesSnapshotHash: repository.lastObservedIssuesSnapshotHash }
      : {}),
    ...(repository.lastObservedPullRequestsSnapshotHash !== undefined
      ? { observedPullRequestsSnapshotHash: repository.lastObservedPullRequestsSnapshotHash }
      : {}),
    ...(latestSnapshotId !== undefined ? { latestSnapshotId } : {}),
    ...(repository.refreshStatus !== undefined
      ? { repositoryRefreshStatus: repository.refreshStatus }
      : {})
  };
}

async function collectTrackerSummary(
  reader: IRepositoryReaderPort,
  kind: 'issues' | 'pull_requests',
  repositorySlug: string,
  maxItems: number,
  capturedAt: Instant,
  omissions: SnapshotOmission[]
): Promise<SnapshotTrackerSummary> {
  try {
    if (kind === 'issues') {
      const result = await reader.listIssuesMetadata({
        repositorySlug,
        state: 'open',
        perPage: Math.min(100, maxItems),
        maxPages: Math.max(1, Math.ceil(maxItems / 100)),
        maxItems
      });
      if (result.truncated) {
        omissions.push({
          scope: 'issues',
          reason: 'tracker_truncated',
          detail: `Open issues truncated at ${result.items.length} items`
        });
      }
      return {
        available: true,
        itemCount: result.items.length,
        truncated: result.truncated,
        snapshotHash: result.snapshotHash,
        capturedAt: result.capturedAt,
        items: result.items.map((item) => ({
          number: item.number,
          title: item.title,
          state: item.state,
          labels: [...item.labels],
          htmlUrl: item.htmlUrl,
          updatedAt: item.updatedAt as Instant,
          untrusted: true as const
        }))
      };
    }

    const result = await reader.listPullRequestsMetadata({
      repositorySlug,
      state: 'open',
      perPage: Math.min(100, maxItems),
      maxPages: Math.max(1, Math.ceil(maxItems / 100)),
      maxItems
    });
    if (result.truncated) {
      omissions.push({
        scope: 'pull_requests',
        reason: 'tracker_truncated',
        detail: `Open pull requests truncated at ${result.items.length} items`
      });
    }
    return {
      available: true,
      itemCount: result.items.length,
      truncated: result.truncated,
      snapshotHash: result.snapshotHash,
      capturedAt: result.capturedAt,
      items: result.items.map((item) => ({
        number: item.number,
        title: item.title,
        state: item.state,
        labels: [],
        htmlUrl: item.htmlUrl,
        updatedAt: item.updatedAt as Instant,
        draft: item.draft,
        ...(item.headRef ? { headRef: item.headRef } : {}),
        ...(item.baseRef ? { baseRef: item.baseRef } : {}),
        untrusted: true as const
      }))
    };
  } catch (error) {
    const reason =
      redactSensitiveText(error instanceof Error ? error.message : String(error)).slice(0, 200) ||
      'Tracker metadata unavailable';
    omissions.push({
      scope: kind,
      reason: 'tracker_unavailable',
      detail: reason
    });
    return {
      available: false,
      itemCount: 0,
      truncated: false,
      capturedAt,
      unavailableReason: reason,
      items: []
    };
  }
}

export class RefreshRepositorySnapshotUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly readerResolver: IRepositoryReaderResolver,
    private readonly analyzer: RepositoryCapabilityAnalyzer
  ) {}

  async execute(input: RefreshRepositorySnapshotInput): Promise<RefreshRepositorySnapshotResult> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'refresh repository snapshot');

    const repositoryId = createRegisteredRepositoryId(input.repositoryId);
    const repo = await this.repository.getRegisteredRepository(repositoryId, productId);
    if (!repo) {
      throw new UnknownRepositoryError(repositoryId, productId);
    }
    if (repo.status === 'ARCHIVED') {
      throw new ArchivedScopeMutationError('repository', repo.id, 'refresh snapshot');
    }

    const reader = this.readerResolver.getReader(repo.provider);
    if (!reader) {
      throw new UnsupportedRepositoryProviderError(repo.provider);
    }

    const bounds = resolveSnapshotBounds(input.bounds);
    const verification = await reader.verifyRepository({
      repositorySlug: repo.repositorySlug,
      expectedDefaultBranch: input.branch ?? repo.defaultBranch
    });

    if (
      repo.externalRepositoryId !== undefined &&
      repo.externalRepositoryId !== verification.externalRepositoryId
    ) {
      throw new RepositoryIdentityMismatchError(
        repo.id,
        repo.externalRepositoryId,
        verification.externalRepositoryId
      );
    }

    const targetBranch = input.branch ?? verification.defaultBranch;
    const commitSha =
      targetBranch === verification.defaultBranch
        ? verification.commitSha
        : (
            await reader.resolveCommitSha({
              repositorySlug: repo.repositorySlug,
              ref: targetBranch
            })
          ).commitSha;

    const tree = await reader.listTreeAtCommit({
      repositorySlug: repo.repositorySlug,
      commitSha,
      maxEntries: bounds.maxTreeEntries
    });

    const selection = selectRepositoryFiles(tree.entries, bounds);
    const filesSnapshot =
      selection.selectedPaths.length > 0
        ? await reader.readFilesAtCommit({
            repositorySlug: repo.repositorySlug,
            commitSha,
            paths: selection.selectedPaths,
            maxFileBytes: bounds.maxFileBytes,
            maxTotalBytes: bounds.maxTotalBytes
          })
        : {
            repositorySlug: repo.repositorySlug,
            commitSha,
            files: [],
            omitted: [],
            totalBytesRead: 0,
            capturedAt: now()
          };

    const omissions: SnapshotOmission[] = [...selection.preReadOmissions];
    if (tree.truncated) {
      omissions.push({
        scope: 'tree',
        reason: 'tree_truncated',
        detail: `Repository tree truncated at ${tree.entries.length} entries`
      });
    }

    const omittedSecretPathCount = tree.omittedSecretPaths + selection.blockedSecretPathCount;
    if (tree.omittedSecretPaths > 0 && !omissions.some((o) => o.reason === 'secret_path_blocked')) {
      omissions.push({
        scope: 'tree',
        reason: 'secret_path_blocked',
        detail: `${tree.omittedSecretPaths} secret path(s) excluded by repository reader`
      });
    }

    for (const omitted of filesSnapshot.omitted) {
      omissions.push({
        path: omitted.path,
        scope: 'file',
        reason: omitted.reason
      });
    }

    const collectedFiles: SnapshotCollectedFile[] = [];
    const analyzedFiles: AnalyzedFileInput[] = [];
    for (const f of filesSnapshot.files) {
      const lineCount = f.content.length === 0 ? 0 : f.content.split(/\r?\n/).length;
      const category = selection.categoryByPath.get(f.path) ?? 'other';
      const collected: SnapshotCollectedFile = {
        path: f.path,
        blobSha: f.sha,
        contentHash: f.contentHash,
        byteCount: f.byteCount,
        lineCount,
        category,
        untrusted: true
      };
      collectedFiles.push(collected);
      analyzedFiles.push({ file: collected, content: f.content });
    }

    const capturedAt = input.capturedAt ?? now();
    const issuesSummary = await collectTrackerSummary(
      reader,
      'issues',
      repo.repositorySlug,
      bounds.maxTrackerItems,
      capturedAt,
      omissions
    );
    const pullRequestsSummary = await collectTrackerSummary(
      reader,
      'pull_requests',
      repo.repositorySlug,
      bounds.maxTrackerItems,
      capturedAt,
      omissions
    );

    const isPartial =
      tree.truncated ||
      omittedSecretPathCount > 0 ||
      omissions.length > 0 ||
      !issuesSummary.available ||
      issuesSummary.truncated ||
      !pullRequestsSummary.available ||
      pullRequestsSummary.truncated;

    const completeness: SnapshotCompleteness = isPartial ? 'partial' : 'complete';
    const mutableMetadata = {
      capturedAt,
      issues: issuesSummary,
      pullRequests: pullRequestsSummary
    };

    const analysis = await this.analyzer.analyze({
      repositorySlug: repo.repositorySlug,
      commitSha,
      files: analyzedFiles,
      omissions,
      mutableMetadata,
      ...(input.disableGeneration !== undefined
        ? { disableGeneration: input.disableGeneration }
        : {})
    });

    const manifestDigest = computeSnapshotManifestDigest({
      commitSha,
      selectionPolicyVersion: SNAPSHOT_SELECTION_POLICY_VERSION,
      treeTruncated: tree.truncated,
      omittedSecretPathCount,
      collectedFiles,
      omissions,
      issues: issuesSummary,
      pullRequests: pullRequestsSummary
    });

    const previous = await this.repository.getLatestRepositoryContextSnapshot(
      productId,
      repositoryId
    );
    const sequenceNumber = (previous?.sequenceNumber ?? 0) + 1;

    const workspaceProfile = extractRepositoryWorkspaceProfile(tree.entries, analyzedFiles);

    const snapshot = createRepositoryContextSnapshot({
      id: input.snapshotId
        ? createRepositorySnapshotId(input.snapshotId)
        : createRepositorySnapshotId(`snap_${randomUUID()}`),
      productId,
      repositoryId,
      provider: repo.provider,
      repositorySlug: repo.repositorySlug,
      branch: targetBranch,
      commitSha,
      sequenceNumber,
      ...(previous ? { previousSnapshotId: previous.id } : {}),
      capturedAt,
      capturedBy: input.capturedBy,
      manifestDigest,
      manifest: {
        commitSha,
        selectionPolicyVersion: SNAPSHOT_SELECTION_POLICY_VERSION,
        treeEntryCount: tree.entries.length,
        treeTruncated: tree.truncated,
        omittedSecretPathCount,
        collectedFiles,
        omissions,
        totalBytesRead: filesSnapshot.totalBytesRead,
        bounds,
        completeness,
        mutableMetadata,
        modelMetadata: analysis.modelMetadata,
        workspaceProfile
      },
      capabilityMap: analysis.capabilityMap,
      designEvidence: analysis.designEvidence
    });

    await this.repository.saveRepositoryContextSnapshot(snapshot);

    const updatedRepo = recordRepositoryVerificationSuccess(repo, {
      externalRepositoryId: verification.externalRepositoryId,
      defaultBranch: verification.defaultBranch,
      visibility: verification.visibility,
      commitSha,
      verifiedAt: capturedAt
    });
    await this.repository.updateRegisteredRepository(updatedRepo);

    return {
      snapshot,
      repository: updatedRepo,
      staleness: { isStale: false, reasons: [] }
    };
  }
}

export class ListRepositorySnapshotsUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: {
    readonly productId: ProductId | string;
    readonly repositoryId: RegisteredRepositoryId | string;
  }): Promise<ListRepositorySnapshotsResult> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }

    const repositoryId = createRegisteredRepositoryId(input.repositoryId);
    const repo = await this.repository.getRegisteredRepository(repositoryId, productId);
    if (!repo) {
      throw new UnknownRepositoryError(repositoryId, productId);
    }

    const snapshots = await this.repository.listRepositoryContextSnapshots(productId, repositoryId);
    const latestSnapshotId = snapshots[0]?.id;
    const observation = buildStalenessObservation(repo, latestSnapshotId);

    return {
      repository: repo,
      snapshots: snapshots.map((snapshot) => ({
        snapshot,
        staleness: evaluateRepositorySnapshotStaleness(snapshot, observation)
      }))
    };
  }
}

export class GetRepositorySnapshotUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: {
    readonly productId: ProductId | string;
    readonly repositoryId: RegisteredRepositoryId | string;
    readonly snapshotId: RepositorySnapshotId | string;
  }): Promise<GetRepositorySnapshotResult> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }

    const repositoryId = createRegisteredRepositoryId(input.repositoryId);
    const repo = await this.repository.getRegisteredRepository(repositoryId, productId);
    if (!repo) {
      throw new UnknownRepositoryError(repositoryId, productId);
    }

    const snapshotId = createRepositorySnapshotId(input.snapshotId);
    const snapshot = await this.repository.getRepositoryContextSnapshot(snapshotId, productId);
    if (!snapshot || snapshot.repositoryId !== repo.id) {
      throw new UnknownRepositorySnapshotError(snapshotId, repositoryId);
    }

    const latest = await this.repository.getLatestRepositoryContextSnapshot(
      productId,
      repositoryId
    );
    const observation = buildStalenessObservation(repo, latest?.id);

    return {
      snapshot,
      repository: repo,
      staleness: evaluateRepositorySnapshotStaleness(snapshot, observation)
    };
  }
}

export class CheckRepositorySnapshotStalenessUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly readerResolver: IRepositoryReaderResolver
  ) {}

  async execute(input: {
    readonly productId: ProductId | string;
    readonly repositoryId: RegisteredRepositoryId | string;
    readonly snapshotId: RepositorySnapshotId | string;
  }): Promise<CheckRepositorySnapshotStalenessResult> {
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'check snapshot staleness');

    const repositoryId = createRegisteredRepositoryId(input.repositoryId);
    const repo = await this.repository.getRegisteredRepository(repositoryId, productId);
    if (!repo) {
      throw new UnknownRepositoryError(repositoryId, productId);
    }
    if (repo.status === 'ARCHIVED') {
      throw new ArchivedScopeMutationError('repository', repo.id, 'check snapshot staleness');
    }

    const snapshotId = createRepositorySnapshotId(input.snapshotId);
    const snapshot = await this.repository.getRepositoryContextSnapshot(snapshotId, productId);
    if (!snapshot || snapshot.repositoryId !== repo.id) {
      throw new UnknownRepositorySnapshotError(snapshotId, repositoryId);
    }

    const reader = this.readerResolver.getReader(repo.provider);
    if (!reader) {
      throw new UnsupportedRepositoryProviderError(repo.provider);
    }

    const resolvedCommit = await reader.resolveCommitSha({
      repositorySlug: repo.repositorySlug,
      ref: snapshot.branch
    });

    let observedIssuesSnapshotHash: string | undefined;
    let observedPullRequestsSnapshotHash: string | undefined;

    try {
      const issues = await reader.listIssuesMetadata({
        repositorySlug: repo.repositorySlug,
        state: 'open',
        perPage: Math.min(100, snapshot.manifest.bounds.maxTrackerItems),
        maxPages: Math.max(1, Math.ceil(snapshot.manifest.bounds.maxTrackerItems / 100)),
        maxItems: snapshot.manifest.bounds.maxTrackerItems
      });
      observedIssuesSnapshotHash = issues.snapshotHash;
    } catch {
      // Tracker unavailable during staleness check; rely on commit/PR signals
    }

    try {
      const prs = await reader.listPullRequestsMetadata({
        repositorySlug: repo.repositorySlug,
        state: 'open',
        perPage: Math.min(100, snapshot.manifest.bounds.maxTrackerItems),
        maxPages: Math.max(1, Math.ceil(snapshot.manifest.bounds.maxTrackerItems / 100)),
        maxItems: snapshot.manifest.bounds.maxTrackerItems
      });
      observedPullRequestsSnapshotHash = prs.snapshotHash;
    } catch {
      // Tracker unavailable during staleness check; rely on commit/issue signals
    }

    const latest = await this.repository.getLatestRepositoryContextSnapshot(
      productId,
      repositoryId
    );
    const staleness = evaluateRepositorySnapshotStaleness(snapshot, {
      observedCommitSha: resolvedCommit.commitSha,
      ...(observedIssuesSnapshotHash !== undefined ? { observedIssuesSnapshotHash } : {}),
      ...(observedPullRequestsSnapshotHash !== undefined
        ? { observedPullRequestsSnapshotHash }
        : {}),
      ...(latest ? { latestSnapshotId: latest.id } : {}),
      ...(repo.refreshStatus !== undefined ? { repositoryRefreshStatus: repo.refreshStatus } : {})
    });

    const latestSnapshot = latest ?? snapshot;
    const latestStaleness =
      latestSnapshot.id === snapshot.id
        ? staleness
        : evaluateRepositorySnapshotStaleness(latestSnapshot, {
            observedCommitSha: resolvedCommit.commitSha,
            ...(observedIssuesSnapshotHash !== undefined ? { observedIssuesSnapshotHash } : {}),
            ...(observedPullRequestsSnapshotHash !== undefined
              ? { observedPullRequestsSnapshotHash }
              : {})
          });

    const hasLiveRemoteDrift = latestStaleness.reasons.some(
      (reason) =>
        reason === 'COMMIT_SHA_CHANGED' ||
        reason === 'ISSUES_METADATA_CHANGED' ||
        reason === 'PULL_REQUESTS_METADATA_CHANGED'
    );

    let updatedRepo = repo;
    if (hasLiveRemoteDrift) {
      updatedRepo = markRepositoryRefreshStale(repo, {
        markedAt: now(),
        observedCommitSha: resolvedCommit.commitSha,
        ...(observedIssuesSnapshotHash !== undefined ? { observedIssuesSnapshotHash } : {}),
        ...(observedPullRequestsSnapshotHash !== undefined
          ? { observedPullRequestsSnapshotHash }
          : {})
      });
      await this.repository.updateRegisteredRepository(updatedRepo);
    }

    return {
      snapshotId: snapshot.id,
      staleness,
      repository: updatedRepo
    };
  }
}

function extractRepositoryWorkspaceProfile(
  treeEntries: readonly { readonly path: string; readonly type?: string }[],
  analyzedFiles: readonly AnalyzedFileInput[]
): RepositoryWorkspaceProfile {
  const packages = new Set<string>();
  const apps = new Set<string>();
  const placeholderDomainPaths = new Set<string>();

  for (const entry of treeEntries) {
    const p = entry.path.replace(/^\/+/, '');
    const pkgMatch = p.match(/^(packages\/[^/]+)(?:\/|$)/);
    if (pkgMatch?.[1]) {
      packages.add(pkgMatch[1]);
    }
    const appMatch = p.match(/^(apps\/[^/]+)(?:\/|$)/);
    if (appMatch?.[1]) {
      apps.add(appMatch[1]);
    }
    if (
      entry.type !== 'tree' &&
      /^packages\/domain\/.*(?:placeholder|sample|example|hello|template)/i.test(p)
    ) {
      placeholderDomainPaths.add(p);
    }
  }

  const workspaceGlobs = new Set<string>();
  let rootScripts: Record<string, string> = {};
  const boundaryCheckedRoots = new Set<string>();
  const ciWorkflows: ObservedCiWorkflowSummary[] = [];

  for (const item of analyzedFiles) {
    const p = item.file.path.replace(/^\/+/, '');
    const lower = p.toLowerCase();

    if (lower === 'pnpm-workspace.yaml' || lower === 'pnpm-workspace.yml') {
      for (const line of item.content.split(/\r?\n/)) {
        const match = line.match(/^\s*-\s*['"]?([^'"#\s]+)['"]?\s*$/);
        if (match?.[1]) {
          workspaceGlobs.add(match[1].trim());
        }
      }
    } else if (lower === 'package.json') {
      try {
        const parsed = JSON.parse(item.content) as { scripts?: unknown };
        if (
          parsed.scripts &&
          typeof parsed.scripts === 'object' &&
          !Array.isArray(parsed.scripts)
        ) {
          const selected: Record<string, string> = {};
          const relevantKeys = [
            'start',
            'dev',
            'build',
            'lint',
            'typecheck',
            'boundaries',
            'test',
            'test:e2e',
            'test:integration'
          ];
          for (const key of relevantKeys) {
            const val = (parsed.scripts as Record<string, unknown>)[key];
            if (typeof val === 'string' && val.trim().length > 0) {
              selected[key] = val.trim();
            }
          }
          rootScripts = selected;
          const boundariesCmd = selected['boundaries'];
          if (boundariesCmd) {
            if (/\bpackages\b/.test(boundariesCmd)) boundaryCheckedRoots.add('packages');
            if (/\bapps\b/.test(boundariesCmd)) boundaryCheckedRoots.add('apps');
          }
        }
      } catch {
        // Ignore malformed package.json
      }
    } else if (/^\.?dependency-cruiser\.(?:c?js|mjs|json)$/.test(lower)) {
      // Strip `to: { ... }` blocks so forbid-only target rules do not count as checked roots.
      const withoutToRules = item.content.replace(/["']?to["']?\s*:\s*\{[^{}]*\}/g, '');
      if (
        /['"`](?:\^)?packages(?:\/|['"`])/.test(withoutToRules) ||
        /['"`][^'"`]*\([^'"`)]*\bpackages\b[^'"`)]*\)/.test(withoutToRules)
      ) {
        boundaryCheckedRoots.add('packages');
      }
      if (
        /['"`](?:\^)?apps(?:\/|['"`])/.test(withoutToRules) ||
        /['"`][^'"`]*\([^'"`)]*\bapps\b[^'"`)]*\)/.test(withoutToRules)
      ) {
        boundaryCheckedRoots.add('apps');
      }
    } else if (/^\.github\/workflows\/.+\.ya?ml$/.test(lower)) {
      const provisionsPostgres =
        /\bpostgres(?:ql)?\b/i.test(item.content) || /\binitdb\b/i.test(item.content);
      const provisionsPlaywright =
        /\bplaywright\s+install\b/i.test(item.content) ||
        /\bplaywright-core\b/i.test(item.content) ||
        /\bmcr\.microsoft\.com\/playwright\b/i.test(item.content);
      const metadata = extractCiWorkflowMetadata(item.content);
      ciWorkflows.push({
        path: p,
        provisionsPostgres,
        provisionsPlaywright,
        ...metadata
      });
    }
  }

  return {
    topLevelPackages: [...packages].sort(),
    topLevelApps: [...apps].sort(),
    workspaceGlobs: [...workspaceGlobs].sort(),
    rootScripts,
    boundaryCheckedRoots: [...boundaryCheckedRoots].sort(),
    ciWorkflows: ciWorkflows.sort((a, b) => a.path.localeCompare(b.path)),
    detectedPlaceholderDomainPaths: [...placeholderDomainPaths].sort()
  };
}

function extractCiWorkflowMetadata(content: string): {
  readonly workflowName?: string;
  readonly jobNames?: readonly string[];
  readonly suggestedCheckNames?: readonly string[];
} {
  try {
    const parsed = YAML.parse(content) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const doc = parsed as Record<string, unknown>;
    const workflowName =
      typeof doc['name'] === 'string' && doc['name'].trim().length > 0
        ? doc['name'].trim()
        : undefined;

    const jobNames: string[] = [];
    const seenJobs = new Set<string>();
    const suggestedCheckNames: string[] = [];
    const seenChecks = new Set<string>();

    const jobs = doc['jobs'];
    if (jobs && typeof jobs === 'object' && !Array.isArray(jobs)) {
      for (const [jobKey, jobDef] of Object.entries(jobs as Record<string, unknown>)) {
        let displayName = jobKey.trim();
        if (jobDef && typeof jobDef === 'object' && !Array.isArray(jobDef)) {
          const rawName = (jobDef as Record<string, unknown>)['name'];
          if (typeof rawName === 'string') {
            const trimmed = rawName.trim();
            if (trimmed.length > 0 && !trimmed.includes('${{')) {
              displayName = trimmed;
            }
          }
        }
        if (!displayName) continue;
        if (!seenJobs.has(displayName)) {
          seenJobs.add(displayName);
          jobNames.push(displayName);
        }
        if (!seenChecks.has(displayName)) {
          seenChecks.add(displayName);
          suggestedCheckNames.push(displayName);
        }
        if (workflowName && workflowName !== displayName) {
          const qualified = `${workflowName} / ${displayName}`;
          if (!seenChecks.has(qualified)) {
            seenChecks.add(qualified);
            suggestedCheckNames.push(qualified);
          }
        }
      }
    }

    return {
      ...(workflowName ? { workflowName } : {}),
      ...(jobNames.length > 0 ? { jobNames } : {}),
      ...(suggestedCheckNames.length > 0 ? { suggestedCheckNames } : {})
    };
  } catch {
    return {};
  }
}
