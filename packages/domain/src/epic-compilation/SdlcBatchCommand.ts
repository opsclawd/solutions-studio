import { InvalidSdlcBatchCommandInputError } from './errors.js';

export const SDLC_BATCH_CLI_SPEC_VERSION = 'ai-sdlc-releases-start/v1' as const;

export const SDLC_BATCH_CLI_COMMAND_TEMPLATE =
  'pnpm --filter @ai-sdlc/api dev releases start --repo-id <repo-id> --issues <comma-separated IDs> --source-branch <branch>' as const;

export const SDLC_OPERATOR_EXECUTION_NOTICE =
  'Run this command separately from the automation checkout. Solutions Studio never executes the SDLC CLI, never monitors or resumes SDLC runs, and never executes repository seeding or onboarding.' as const;

export type SdlcCommandInputSource = 'verified-repository' | 'operator-override';

export interface SdlcBatchCommand {
  readonly cliSpecVersion: typeof SDLC_BATCH_CLI_SPEC_VERSION;
  readonly repoId: string;
  readonly repoIdSource: SdlcCommandInputSource;
  readonly sourceBranch: string;
  readonly sourceBranchSource: SdlcCommandInputSource;
  readonly issueNumbers: readonly number[];
  readonly command: string;
  readonly operatorExecutionNotice: typeof SDLC_OPERATOR_EXECUTION_NOTICE;
}

export interface ParsedSdlcBatchCommand {
  readonly cliSpecVersion: typeof SDLC_BATCH_CLI_SPEC_VERSION;
  readonly repoId: string;
  readonly issueNumbers: readonly number[];
  readonly sourceBranch: string;
}

const REPO_ID_ALLOWLIST_REGEX =
  /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}(?:\/[A-Za-z0-9][A-Za-z0-9._-]{0,99})?$/;

const SOURCE_BRANCH_ALLOWLIST_REGEX = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/;

const STRICT_POSITIVE_INT_STRING_REGEX = /^[1-9][0-9]{0,14}$/;

// eslint-disable-next-line no-control-regex
const SHELL_UNSAFE_OR_CONTROL_REGEX = /[\u0000-\u001F\u007F;|&$`()<>\\'"*?~{}[\]!#]/;

export function validateSdlcRepoId(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new InvalidSdlcBatchCommandInputError(
      'repoId',
      'SDLC --repo-id must be a non-empty string'
    );
  }
  if (SHELL_UNSAFE_OR_CONTROL_REGEX.test(value) || /\s/.test(value)) {
    throw new InvalidSdlcBatchCommandInputError(
      'repoId',
      `SDLC --repo-id '${value}' contains disallowed whitespace, control, or shell characters`
    );
  }
  if (!REPO_ID_ALLOWLIST_REGEX.test(value)) {
    throw new InvalidSdlcBatchCommandInputError(
      'repoId',
      `SDLC --repo-id '${value}' must match owner/repo or alphanumeric identifier allowlist`
    );
  }
  if (
    value.includes('..') ||
    value.split('/').some((segment) => segment === '.' || segment === '..')
  ) {
    throw new InvalidSdlcBatchCommandInputError(
      'repoId',
      `SDLC --repo-id '${value}' must not contain dot path traversal segments`
    );
  }
  return value;
}

export function validateSdlcSourceBranch(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new InvalidSdlcBatchCommandInputError(
      'sourceBranch',
      'SDLC --source-branch must be a non-empty string'
    );
  }
  if (SHELL_UNSAFE_OR_CONTROL_REGEX.test(value) || /\s/.test(value)) {
    throw new InvalidSdlcBatchCommandInputError(
      'sourceBranch',
      `SDLC --source-branch '${value}' contains disallowed whitespace, control, or shell characters`
    );
  }
  if (!SOURCE_BRANCH_ALLOWLIST_REGEX.test(value)) {
    throw new InvalidSdlcBatchCommandInputError(
      'sourceBranch',
      `SDLC --source-branch '${value}' must match shell-safe git branch allowlist`
    );
  }
  if (
    value.includes('..') ||
    value.includes('//') ||
    value.includes('@{') ||
    value.endsWith('/') ||
    value.endsWith('.') ||
    value.endsWith('.lock') ||
    value
      .split('/')
      .some((segment) => segment === '.' || segment === '..' || segment.startsWith('.'))
  ) {
    throw new InvalidSdlcBatchCommandInputError(
      'sourceBranch',
      `SDLC --source-branch '${value}' violates git ref safety rules`
    );
  }
  return value;
}

export function parseStrictGitHubIssueNumber(value: unknown): number {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new InvalidSdlcBatchCommandInputError(
        'issueNumbers',
        `GitHub issue number '${String(value)}' must be a strictly positive safe integer`
      );
    }
    return value;
  }
  if (typeof value === 'string') {
    if (!STRICT_POSITIVE_INT_STRING_REGEX.test(value)) {
      throw new InvalidSdlcBatchCommandInputError(
        'issueNumbers',
        `GitHub issue ID '${value}' must be strictly positive integer digits without prefixes or whitespace`
      );
    }
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      throw new InvalidSdlcBatchCommandInputError(
        'issueNumbers',
        `GitHub issue ID '${value}' exceeds safe integer range`
      );
    }
    return parsed;
  }
  throw new InvalidSdlcBatchCommandInputError(
    'issueNumbers',
    'GitHub issue ID must be a positive integer or digit string'
  );
}

export function validateOrderedIssueNumbers(
  values: readonly (number | string)[]
): readonly number[] {
  if (!Array.isArray(values) || values.length === 0) {
    throw new InvalidSdlcBatchCommandInputError(
      'issueNumbers',
      'SDLC --issues requires at least one GitHub issue number'
    );
  }
  const seen = new Set<number>();
  const ordered: number[] = [];
  for (const raw of values) {
    const num = parseStrictGitHubIssueNumber(raw);
    if (seen.has(num)) {
      throw new InvalidSdlcBatchCommandInputError(
        'issueNumbers',
        `Duplicate GitHub issue number '${num}' in ordered batch list`
      );
    }
    seen.add(num);
    ordered.push(num);
  }
  return Object.freeze(ordered);
}

export function buildSdlcBatchCommand(params: {
  readonly repoId: string;
  readonly repoIdSource: SdlcCommandInputSource;
  readonly sourceBranch: string;
  readonly sourceBranchSource: SdlcCommandInputSource;
  readonly issueNumbers: readonly (number | string)[];
}): SdlcBatchCommand {
  const repoId = validateSdlcRepoId(params.repoId);
  const sourceBranch = validateSdlcSourceBranch(params.sourceBranch);
  const issueNumbers = validateOrderedIssueNumbers(params.issueNumbers);

  const command = `pnpm --filter @ai-sdlc/api dev releases start --repo-id ${repoId} --issues ${issueNumbers.join(',')} --source-branch ${sourceBranch}`;

  return Object.freeze({
    cliSpecVersion: SDLC_BATCH_CLI_SPEC_VERSION,
    repoId,
    repoIdSource: params.repoIdSource,
    sourceBranch,
    sourceBranchSource: params.sourceBranchSource,
    issueNumbers,
    command,
    operatorExecutionNotice: SDLC_OPERATOR_EXECUTION_NOTICE
  });
}

const EXACT_COMMAND_PREFIX = 'pnpm --filter @ai-sdlc/api dev releases start ';

export function parseSdlcBatchCommand(command: string): ParsedSdlcBatchCommand {
  if (typeof command !== 'string' || !command.startsWith(EXACT_COMMAND_PREFIX)) {
    throw new InvalidSdlcBatchCommandInputError(
      'command',
      `SDLC batch command must start with '${EXACT_COMMAND_PREFIX}'`
    );
  }
  if (SHELL_UNSAFE_OR_CONTROL_REGEX.test(command)) {
    throw new InvalidSdlcBatchCommandInputError(
      'command',
      'SDLC batch command contains disallowed shell metacharacters or control characters'
    );
  }
  const remainder = command.slice(EXACT_COMMAND_PREFIX.length);
  const tokens = remainder.split(' ');
  if (
    tokens.length !== 6 ||
    tokens[0] !== '--repo-id' ||
    tokens[2] !== '--issues' ||
    tokens[4] !== '--source-branch'
  ) {
    throw new InvalidSdlcBatchCommandInputError(
      'command',
      'SDLC batch command must match exact flags: --repo-id <repo-id> --issues <comma-separated IDs> --source-branch <branch>'
    );
  }
  const repoId = validateSdlcRepoId(tokens[1]);
  const rawIssues = tokens[3].split(',');
  const issueNumbers = validateOrderedIssueNumbers(rawIssues);
  const sourceBranch = validateSdlcSourceBranch(tokens[5]);

  return Object.freeze({
    cliSpecVersion: SDLC_BATCH_CLI_SPEC_VERSION,
    repoId,
    issueNumbers,
    sourceBranch
  });
}
