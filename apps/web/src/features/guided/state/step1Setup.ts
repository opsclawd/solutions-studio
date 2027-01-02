import type {
  ArchitecturePolicyRevisionDto,
  ArchitecturePolicySpecificationDto,
  RepositoryContextSnapshotDto,
  SourceCategoryDto
} from '@solutions-studio/contracts';

export type Step1ChecklistBadgeKind = 'required' | 'optional' | 'done';

export type PlainEnglishSourceTypeId = 'product-brief' | 'requirements-notes' | 'business-plan';

export interface PlainEnglishSourceTypeOption {
  readonly id: PlainEnglishSourceTypeId;
  readonly label: string;
  readonly category: SourceCategoryDto;
  readonly description: string;
}

export const PLAIN_ENGLISH_SOURCE_TYPES: readonly PlainEnglishSourceTypeOption[] = [
  {
    id: 'product-brief',
    label: 'Product Brief',
    category: 'feature-intent',
    description: 'High-level product vision, goals, and target users'
  },
  {
    id: 'requirements-notes',
    label: 'Requirements/Notes',
    category: 'other',
    description: 'Feature notes, user stories, or meeting takeaways'
  },
  {
    id: 'business-plan',
    label: 'Business Plan',
    category: 'business-strategy',
    description: 'Market context, pricing, or business strategy'
  }
];

export function getPlainEnglishSourceCategoryLabel(category: SourceCategoryDto): string {
  const match = PLAIN_ENGLISH_SOURCE_TYPES.find((opt) => opt.category === category);
  if (match) return match.label;
  switch (category) {
    case 'architecture':
      return 'Architecture Notes';
    case 'design':
      return 'Design Notes';
    case 'policy':
      return 'Policy';
    case 'customer-feedback':
      return 'Customer Feedback';
    default:
      return 'Requirements/Notes';
  }
}

export function toProjectSlug(name: string): string {
  const normalized = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/g, '');
  return normalized.length > 0 ? normalized : 'new-project';
}

export type SourceFileValidationResult =
  | { readonly valid: true; readonly mimeType: 'text/markdown' | 'text/plain' }
  | {
      readonly valid: false;
      readonly reason: 'pdf-unsupported' | 'unsupported-type' | 'empty' | 'too-large';
      readonly message: string;
    };

export const DEFAULT_MAX_SOURCE_BYTES = 1024 * 1024;

export function validateGuidedSourceFile(
  file: { readonly name: string; readonly size: number; readonly type?: string },
  maxBytes: number = DEFAULT_MAX_SOURCE_BYTES
): SourceFileValidationResult {
  const lowerName = file.name.trim().toLowerCase();
  if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
    return {
      valid: false,
      reason: 'pdf-unsupported',
      message:
        'PDF extraction is not yet supported for direct file upload. Please paste your document text in the Paste Notes box, or upload a .md or .txt export.'
    };
  }

  const isMd = lowerName.endsWith('.md') || file.type === 'text/markdown';
  const isTxt = lowerName.endsWith('.txt') || file.type === 'text/plain';
  if (!isMd && !isTxt) {
    return {
      valid: false,
      reason: 'unsupported-type',
      message:
        'Only Markdown (.md) and plain text (.txt) files are supported. You can also paste your notes directly.'
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      reason: 'empty',
      message: 'This file is empty. Please choose a file with content or paste your notes.'
    };
  }

  if (file.size > maxBytes) {
    const maxKb = Math.round(maxBytes / 1024);
    return {
      valid: false,
      reason: 'too-large',
      message: `This file is too large (maximum ${maxKb} KB). Try splitting it or pasting the key sections.`
    };
  }

  return {
    valid: true,
    mimeType: isMd ? 'text/markdown' : 'text/plain'
  };
}

export type StackPreferenceChipId =
  'nextjs-tailwind' | 'postgresql' | 'playwright-e2e' | 'typescript-strict' | 'nodejs-api';

export interface StackPreferenceChip {
  readonly id: StackPreferenceChipId;
  readonly label: string;
  readonly description: string;
}

export const STACK_PREFERENCE_CHIPS: readonly StackPreferenceChip[] = [
  {
    id: 'nextjs-tailwind',
    label: 'Next.js + Tailwind',
    description: 'React web app with Tailwind CSS'
  },
  {
    id: 'postgresql',
    label: 'PostgreSQL',
    description: 'Relational database storage'
  },
  {
    id: 'playwright-e2e',
    label: 'Playwright E2E',
    description: 'End-to-end browser verification'
  },
  {
    id: 'typescript-strict',
    label: 'TypeScript Strict',
    description: 'Strict TypeScript type safety'
  },
  {
    id: 'nodejs-api',
    label: 'Node.js API',
    description: 'Node.js backend service'
  }
];

const MANAGED_LANGUAGES = new Set(['TypeScript (strict)']);
const MANAGED_FRAMEWORKS = new Set(['Next.js', 'Tailwind CSS', 'Node.js API']);
const MANAGED_STORAGE = new Set(['PostgreSQL']);
const MANAGED_CHECKS = new Set(['Playwright E2E tests']);

function dedupeStrings(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of values) {
    const trimmed = item.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

export function buildStackPreferenceSpecification(
  baseSpec: ArchitecturePolicySpecificationDto,
  selectedChipIds: readonly StackPreferenceChipId[],
  customConstraint: string,
  hasConnectedRepo: boolean
): ArchitecturePolicySpecificationDto {
  const selected = new Set<StackPreferenceChipId>(selectedChipIds);
  const prevStack = baseSpec.decisions.stackConstraints ?? {};

  const languages = dedupeStrings([
    ...(prevStack.languages ?? []).filter((v) => !MANAGED_LANGUAGES.has(v)),
    ...(selected.has('typescript-strict') ? ['TypeScript (strict)'] : [])
  ]);

  const frameworks = dedupeStrings([
    ...(prevStack.frameworks ?? []).filter((v) => !MANAGED_FRAMEWORKS.has(v)),
    ...(selected.has('nextjs-tailwind') ? ['Next.js', 'Tailwind CSS'] : []),
    ...(selected.has('nodejs-api') ? ['Node.js API'] : [])
  ]);

  const storageConstraints = dedupeStrings([
    ...(prevStack.storageConstraints ?? []).filter((v) => !MANAGED_STORAGE.has(v)),
    ...(selected.has('postgresql') ? ['PostgreSQL'] : [])
  ]);

  const requiredChecks = dedupeStrings([
    ...baseSpec.testAndValidationObligations.requiredChecks.filter((v) => !MANAGED_CHECKS.has(v)),
    ...(selected.has('playwright-e2e') ? ['Playwright E2E tests'] : [])
  ]);

  const trimmedNotes = customConstraint.trim().slice(0, 2000);

  return {
    ...baseSpec,
    applicability: {
      ...baseSpec.applicability,
      targetModes: hasConnectedRepo ? ['greenfield', 'brownfield'] : ['greenfield']
    },
    decisions: {
      ...baseSpec.decisions,
      stackConstraints: {
        ...(languages.length > 0 ? { languages } : {}),
        ...(frameworks.length > 0 ? { frameworks } : {}),
        ...(storageConstraints.length > 0 ? { storageConstraints } : {}),
        ...(trimmedNotes.length > 0 ? { notes: trimmedNotes } : {})
      }
    },
    testAndValidationObligations: {
      ...baseSpec.testAndValidationObligations,
      requiredChecks
    }
  };
}

export function deriveSelectedStackPreferences(revision?: ArchitecturePolicyRevisionDto): {
  readonly selectedChipIds: readonly StackPreferenceChipId[];
  readonly customConstraint: string;
} {
  if (!revision) {
    return { selectedChipIds: [], customConstraint: '' };
  }
  const spec = revision.specification;
  const stack = spec.decisions.stackConstraints;
  const languages = new Set(stack?.languages ?? []);
  const frameworks = new Set(stack?.frameworks ?? []);
  const storage = new Set(stack?.storageConstraints ?? []);
  const checks = new Set(spec.testAndValidationObligations.requiredChecks);

  const selectedChipIds: StackPreferenceChipId[] = [];
  if (frameworks.has('Next.js') || frameworks.has('Tailwind CSS')) {
    selectedChipIds.push('nextjs-tailwind');
  }
  if (storage.has('PostgreSQL')) {
    selectedChipIds.push('postgresql');
  }
  if (checks.has('Playwright E2E tests')) {
    selectedChipIds.push('playwright-e2e');
  }
  if (languages.has('TypeScript (strict)')) {
    selectedChipIds.push('typescript-strict');
  }
  if (frameworks.has('Node.js API')) {
    selectedChipIds.push('nodejs-api');
  }

  return {
    selectedChipIds,
    customConstraint: stack?.notes ?? ''
  };
}

export interface Step1ChecklistInput {
  readonly hasProject: boolean;
  readonly isReadOnly: boolean;
  readonly sourceCount: number;
  readonly designCount: number;
  readonly hasConnectedRepo: boolean;
  readonly hasSnapshot: boolean;
  readonly hasSavedStackPreferences: boolean;
}

export interface Step1ChecklistItemBadge {
  readonly badge: Step1ChecklistBadgeKind;
  readonly label: string;
}

export interface Step1ChecklistState {
  readonly items: {
    readonly sources: Step1ChecklistItemBadge;
    readonly designs: Step1ChecklistItemBadge;
    readonly repository: Step1ChecklistItemBadge;
    readonly stack: Step1ChecklistItemBadge;
  };
  readonly completedCount: number;
  readonly totalCount: 4;
  readonly canAnalyze: boolean;
  readonly disabledHint?: string;
}

export function deriveStep1ChecklistState(input: Step1ChecklistInput): Step1ChecklistState {
  const sourcesDone = input.sourceCount > 0;
  const designsDone = input.designCount > 0;
  const repoDone = input.hasConnectedRepo && input.hasSnapshot;
  const stackDone = input.hasSavedStackPreferences;

  const completedCount = [sourcesDone, designsDone, repoDone, stackDone].filter(Boolean).length;

  let disabledHint: string | undefined;
  if (!input.hasProject) {
    disabledHint = 'Start a new project or resume an existing one above to continue.';
  } else if (input.isReadOnly) {
    disabledHint = 'This project is archived or read-only and cannot start new analysis.';
  } else if (!sourcesDone) {
    disabledHint =
      'Add at least 1 product idea or requirements document in Step 1 above before analyzing.';
  }

  return {
    items: {
      sources: {
        badge: sourcesDone ? 'done' : 'required',
        label: sourcesDone ? 'Done ✓' : 'Required'
      },
      designs: {
        badge: designsDone ? 'done' : 'optional',
        label: designsDone ? 'Done ✓' : 'Optional · Recommended for UI features'
      },
      repository: {
        badge: repoDone ? 'done' : 'optional',
        label: repoDone ? 'Done ✓' : 'Optional'
      },
      stack: {
        badge: stackDone ? 'done' : 'optional',
        label: stackDone ? 'Done ✓' : 'Optional · Recommended'
      }
    },
    completedCount,
    totalCount: 4,
    canAnalyze: !disabledHint,
    disabledHint
  };
}

export function extractRepoStackBadges(snapshot?: RepositoryContextSnapshotDto): readonly string[] {
  if (!snapshot) return [];
  const badges: string[] = [];
  const profile = snapshot.manifest.workspaceProfile;
  if (profile) {
    if (profile.ciWorkflows.some((wf) => wf.provisionsPostgres)) {
      badges.push('Postgres CI');
    }
    if (profile.ciWorkflows.some((wf) => wf.provisionsPlaywright)) {
      badges.push('Playwright CI');
    }
    if (profile.ciWorkflows.length > 0 && !badges.some((b) => b.endsWith('CI'))) {
      badges.push(`${profile.ciWorkflows.length} CI workflow(s)`);
    }
    if (profile.rootScripts.typecheck) {
      badges.push('TypeScript');
    }
    if (profile.rootScripts.test) {
      badges.push('Automated Tests');
    }
    if (profile.rootScripts.lint) {
      badges.push('ESLint');
    }
    if (profile.topLevelApps.length > 0) {
      badges.push(`${profile.topLevelApps.length} App(s)`);
    }
    if (profile.topLevelPackages.length > 0) {
      badges.push(`${profile.topLevelPackages.length} Package(s)`);
    }
  }

  for (const lib of snapshot.designEvidence?.componentLibraries ?? []) {
    badges.push(lib.name);
  }

  return dedupeStrings(badges);
}
