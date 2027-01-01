import { createHash } from 'node:crypto';
import type {
  SnapshotCollectedFile,
  SnapshotCollectionBounds,
  SnapshotFileCategory,
  SnapshotOmission,
  SnapshotTrackerSummary
} from '@solutions-studio/domain';
import type { RepositoryTreeEntry } from '../../ports/repository/IRepositoryReaderPort.js';

export const SNAPSHOT_SELECTION_POLICY_VERSION = '1.0';

export const DEFAULT_SNAPSHOT_BOUNDS: SnapshotCollectionBounds = {
  maxTreeEntries: 2000,
  maxFiles: 40,
  maxFileBytes: 131072,
  maxTotalBytes: 1048576,
  maxTrackerItems: 50
};

export const HARD_CAP_SNAPSHOT_BOUNDS: SnapshotCollectionBounds = {
  maxTreeEntries: 5000,
  maxFiles: 50,
  maxFileBytes: 262144,
  maxTotalBytes: 2097152,
  maxTrackerItems: 200
};

const MAX_RECORDED_LIMIT_OMISSIONS = 50;
const MAX_UI_TIER_FILES = 14;

// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
const WINDOWS_DRIVE_PREFIX_REGEX = /^[A-Za-z]:/;

const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.bmp',
  '.tiff',
  '.pdf',
  '.zip',
  '.tar',
  '.gz',
  '.tgz',
  '.7z',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.otf',
  '.mp4',
  '.webm',
  '.mp3',
  '.wav',
  '.wasm',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.bin',
  '.lockb'
]);

export function resolveSnapshotBounds(
  requested?: Partial<SnapshotCollectionBounds>
): SnapshotCollectionBounds {
  const clamp = (value: number | undefined, fallback: number, hardCap: number): number => {
    if (value === undefined || !Number.isFinite(value)) {
      return fallback;
    }
    return Math.max(1, Math.min(Math.floor(value), hardCap));
  };

  return {
    maxTreeEntries: clamp(
      requested?.maxTreeEntries,
      DEFAULT_SNAPSHOT_BOUNDS.maxTreeEntries,
      HARD_CAP_SNAPSHOT_BOUNDS.maxTreeEntries
    ),
    maxFiles: clamp(
      requested?.maxFiles,
      DEFAULT_SNAPSHOT_BOUNDS.maxFiles,
      HARD_CAP_SNAPSHOT_BOUNDS.maxFiles
    ),
    maxFileBytes: clamp(
      requested?.maxFileBytes,
      DEFAULT_SNAPSHOT_BOUNDS.maxFileBytes,
      HARD_CAP_SNAPSHOT_BOUNDS.maxFileBytes
    ),
    maxTotalBytes: clamp(
      requested?.maxTotalBytes,
      DEFAULT_SNAPSHOT_BOUNDS.maxTotalBytes,
      HARD_CAP_SNAPSHOT_BOUNDS.maxTotalBytes
    ),
    maxTrackerItems: clamp(
      requested?.maxTrackerItems,
      DEFAULT_SNAPSHOT_BOUNDS.maxTrackerItems,
      HARD_CAP_SNAPSHOT_BOUNDS.maxTrackerItems
    )
  };
}

export function isUnsafeRepoPath(path: string): boolean {
  if (typeof path !== 'string' || path.trim().length === 0) {
    return true;
  }
  if (CONTROL_CHAR_REGEX.test(path)) {
    return true;
  }
  if (path.startsWith('/') || path.startsWith('\\') || WINDOWS_DRIVE_PREFIX_REGEX.test(path)) {
    return true;
  }
  const segments = path.split(/[/\\]/);
  return segments.some((seg) => seg === '..' || seg === '.' || seg.length === 0);
}

export function isSecretRepoPath(path: string): boolean {
  const lower = path.toLowerCase();
  const segments = lower.split('/');
  const basename = segments[segments.length - 1] ?? lower;

  if (segments.includes('.git') || segments.includes('secrets')) {
    return true;
  }
  if (basename === '.npmrc' || basename === '.netrc' || basename === '.pypirc') {
    return true;
  }
  if (
    basename === '.env' ||
    (basename.startsWith('.env.') &&
      basename !== '.env.example' &&
      basename !== '.env.sample' &&
      basename !== '.env.template')
  ) {
    return true;
  }
  if (
    basename.endsWith('.pem') ||
    basename.endsWith('.key') ||
    basename.endsWith('.p12') ||
    basename.endsWith('.pfx') ||
    basename.endsWith('.jks') ||
    basename.endsWith('.keystore') ||
    basename.startsWith('id_rsa') ||
    basename.startsWith('id_ed25519') ||
    basename.includes('credentials')
  ) {
    return true;
  }
  return false;
}

export function isBinaryRepoPath(path: string): boolean {
  const lower = path.toLowerCase();
  const dotIdx = lower.lastIndexOf('.');
  if (dotIdx === -1) {
    return false;
  }
  const ext = lower.slice(dotIdx);
  return BINARY_EXTENSIONS.has(ext);
}

export function classifyRepositoryFile(path: string): SnapshotFileCategory {
  const lower = path.toLowerCase();
  const basename = lower.split('/').pop() ?? lower;

  if (/^readme(\..*)?$/.test(basename)) {
    return 'readme';
  }
  if (/^(agents|context|claude)(\..*)?$/.test(basename)) {
    return 'agent_context';
  }
  if (/^design(\..*)?$/.test(basename) || /^docs\/design/.test(lower)) {
    return 'design_doc';
  }
  if (/^docs\/(adr|decisions)\//.test(lower) || lower === 'docs/decision-register.md') {
    return 'adr';
  }
  if (/(^|\/)prd(\.|_|-|\/|$)/.test(lower) || /^docs\/prd/.test(lower)) {
    return 'prd';
  }
  if (
    basename === 'package.json' ||
    basename === 'pnpm-workspace.yaml' ||
    basename === 'pnpm-workspace.yml' ||
    basename === '.ai-orchestrator.json' ||
    /^\.github\/workflows\/.+\.ya?ml$/.test(lower) ||
    /^(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|uv\.lock|poetry\.lock|go\.sum|cargo\.lock)$/.test(
      basename
    ) ||
    /(dependency-cruiser|import-linter|\.importlinter|golangci|\.eslintrc|eslint\.config)/.test(
      basename
    )
  ) {
    return 'package_manifest';
  }
  if (
    /^playwright\.config\./.test(basename) ||
    /\.stories\.(ts|tsx|js|jsx|mdx)$/.test(basename) ||
    ((lower.includes('/browser/') || lower.includes('/e2e/') || lower.includes('/ui/')) &&
      /\.spec\.(ts|tsx|js|jsx)$/.test(basename))
  ) {
    return 'ui_test';
  }
  if (/\.(test|spec)\.(ts|tsx|js|jsx|py|go)$/.test(basename)) {
    return 'test';
  }
  if (
    /^tailwind\.config\./.test(basename) ||
    /tokens?\.(json|ts|js|css|scss)$/.test(basename) ||
    basename === 'variables.css'
  ) {
    return 'design_tokens';
  }
  if (/theme\.(ts|tsx|js|jsx|css|scss)$/.test(basename) || /^globals?\.css$/.test(basename)) {
    return 'design_theme';
  }
  if (
    /(^|\/)app\/.*\/page\.(ts|tsx|js|jsx)$/.test(lower) ||
    /(^|\/)pages\/.*\.(ts|tsx|js|jsx)$/.test(lower) ||
    /router\.(ts|tsx|js|jsx)$/.test(basename)
  ) {
    return 'ui_route';
  }
  if (/(^|\/)components\/.*\.(tsx|jsx|ts|js)$/.test(lower)) {
    return 'ui_component';
  }
  if (
    /^(openapi|swagger).*\.(ya?ml|json)$/.test(basename) ||
    /\.sql$/.test(basename) ||
    lower === 'prisma/schema.prisma' ||
    /^(schemas?|dto)\.(ts|js)$/.test(basename) ||
    /\.graphql$/.test(basename)
  ) {
    return 'schema';
  }
  if (
    /(^|\/)(routes?|controllers?|endpoints?|api)\/.*\.(ts|tsx|js|jsx|py|go)$/.test(lower) ||
    /(^|\/)http\/routes\//.test(lower)
  ) {
    return 'api';
  }
  if (
    /(^|\/)src\/.*\.(ts|tsx|js|jsx|py|go|rs)$/.test(lower) ||
    /\.(ts|tsx|js|jsx|py|go|rs)$/.test(basename)
  ) {
    return 'source';
  }
  return 'other';
}

function getTierForCategory(path: string, category: SnapshotFileCategory): number | undefined {
  switch (category) {
    case 'readme':
    case 'prd':
    case 'agent_context':
    case 'adr':
    case 'design_doc':
      return 1;
    case 'package_manifest':
    case 'schema':
    case 'api':
      return 2;
    case 'design_tokens':
    case 'design_theme':
    case 'ui_route':
    case 'ui_component':
      return 3;
    case 'ui_test':
    case 'test':
      return 4;
    case 'source': {
      const lower = path.toLowerCase();
      if (
        lower.endsWith('index.ts') ||
        lower.endsWith('main.ts') ||
        lower.includes('/domain/') ||
        lower.includes('/application/') ||
        lower.includes('/use-cases/') ||
        lower.includes('/http/')
      ) {
        return 5;
      }
      return 6;
    }
    default:
      return undefined;
  }
}

export interface SelectedRepositoryFilesResult {
  readonly selectedPaths: readonly string[];
  readonly categoryByPath: ReadonlyMap<string, SnapshotFileCategory>;
  readonly preReadOmissions: readonly SnapshotOmission[];
  readonly blockedSecretPathCount: number;
}

export function selectRepositoryFiles(
  entries: readonly RepositoryTreeEntry[],
  bounds: SnapshotCollectionBounds
): SelectedRepositoryFilesResult {
  const preReadOmissions: SnapshotOmission[] = [];
  let blockedSecretPathCount = 0;

  interface Candidate {
    readonly path: string;
    readonly category: SnapshotFileCategory;
    readonly tier: number;
    readonly size?: number;
  }

  const candidates: Candidate[] = [];
  const sortedEntries = [...entries]
    .filter((e) => e.type === 'blob')
    .sort((a, b) => a.path.localeCompare(b.path));

  for (const entry of sortedEntries) {
    if (isUnsafeRepoPath(entry.path)) {
      preReadOmissions.push({
        path: entry.path,
        scope: 'file',
        reason: 'unsafe_path',
        detail: 'Path failed safety validation'
      });
      continue;
    }
    if (isSecretRepoPath(entry.path)) {
      blockedSecretPathCount += 1;
      preReadOmissions.push({
        path: entry.path,
        scope: 'file',
        reason: 'secret_path_blocked',
        detail: 'Secret or credential path excluded'
      });
      continue;
    }
    if (isBinaryRepoPath(entry.path)) {
      preReadOmissions.push({
        path: entry.path,
        scope: 'file',
        reason: 'binary_or_non_utf8',
        detail: 'Binary file extension excluded'
      });
      continue;
    }
    if (entry.size !== undefined && entry.size > bounds.maxFileBytes) {
      preReadOmissions.push({
        path: entry.path,
        scope: 'file',
        reason: 'too_large',
        detail: `File size ${entry.size} exceeds maxFileBytes ${bounds.maxFileBytes}`
      });
      continue;
    }

    const category = classifyRepositoryFile(entry.path);
    const tier = getTierForCategory(entry.path, category);
    if (tier === undefined) {
      continue;
    }
    candidates.push({
      path: entry.path,
      category,
      tier,
      ...(entry.size !== undefined ? { size: entry.size } : {})
    });
  }

  candidates.sort((a, b) => {
    if (a.tier !== b.tier) {
      return a.tier - b.tier;
    }
    return a.path.localeCompare(b.path);
  });

  const selectedPaths: string[] = [];
  const categoryByPath = new Map<string, SnapshotFileCategory>();
  let uiTierCount = 0;
  let limitOmissionCount = 0;
  let overflowCount = 0;

  for (const candidate of candidates) {
    if (selectedPaths.length >= bounds.maxFiles) {
      overflowCount += 1;
      if (limitOmissionCount < MAX_RECORDED_LIMIT_OMISSIONS) {
        preReadOmissions.push({
          path: candidate.path,
          scope: 'file',
          reason: 'selection_limit_reached',
          detail: `Exceeded maxFiles limit (${bounds.maxFiles})`
        });
        limitOmissionCount += 1;
      }
      continue;
    }
    if (candidate.tier === 3 && uiTierCount >= MAX_UI_TIER_FILES) {
      overflowCount += 1;
      if (limitOmissionCount < MAX_RECORDED_LIMIT_OMISSIONS) {
        preReadOmissions.push({
          path: candidate.path,
          scope: 'file',
          reason: 'selection_limit_reached',
          detail: `Exceeded UI tier sub-cap (${MAX_UI_TIER_FILES})`
        });
        limitOmissionCount += 1;
      }
      continue;
    }
    if (candidate.tier === 3) {
      uiTierCount += 1;
    }
    selectedPaths.push(candidate.path);
    categoryByPath.set(candidate.path, candidate.category);
  }

  if (overflowCount > limitOmissionCount) {
    preReadOmissions.push({
      scope: 'file',
      reason: 'selection_limit_reached',
      detail: `${overflowCount - limitOmissionCount} additional candidate file(s) omitted due to selection caps`
    });
  }

  return {
    selectedPaths,
    categoryByPath,
    preReadOmissions,
    blockedSecretPathCount
  };
}

export function computeSnapshotManifestDigest(params: {
  readonly commitSha: string;
  readonly selectionPolicyVersion: string;
  readonly treeTruncated: boolean;
  readonly omittedSecretPathCount: number;
  readonly collectedFiles: readonly SnapshotCollectedFile[];
  readonly omissions: readonly SnapshotOmission[];
  readonly issues: SnapshotTrackerSummary;
  readonly pullRequests: SnapshotTrackerSummary;
}): string {
  const canonical = {
    commitSha: params.commitSha,
    selectionPolicyVersion: params.selectionPolicyVersion,
    treeTruncated: params.treeTruncated,
    omittedSecretPathCount: params.omittedSecretPathCount,
    collectedFiles: [...params.collectedFiles]
      .sort((a, b) => a.path.localeCompare(b.path))
      .map((f) => ({ path: f.path, contentHash: f.contentHash })),
    omissions: [...params.omissions]
      .map((o) => ({
        scope: o.scope,
        reason: o.reason,
        path: o.path ?? null,
        detail: o.detail ?? null
      }))
      .sort((a, b) =>
        `${a.scope}:${a.reason}:${a.path ?? ''}`.localeCompare(
          `${b.scope}:${b.reason}:${b.path ?? ''}`
        )
      ),
    issues: {
      available: params.issues.available,
      snapshotHash: params.issues.snapshotHash ?? null,
      truncated: params.issues.truncated
    },
    pullRequests: {
      available: params.pullRequests.available,
      snapshotHash: params.pullRequests.snapshotHash ?? null,
      truncated: params.pullRequests.truncated
    }
  };

  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}
