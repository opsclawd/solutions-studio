import type { ArchitectureStackConstraints } from '../architecture-policy/ArchitecturePolicy.js';
import type { RepositoryContextSnapshot } from '../product/RepositoryContextSnapshot.js';
import type { RequirementRevision } from '../requirements/RequirementRevision.js';
import type {
  BehavioralAcceptanceCriterion,
  StoryArchitectureVerificationCommandOrTest,
  StoryArchitectureStackConstraint
} from '../requirements/Story.js';
import type {
  EpicArchitectureFoundationRevision,
  FoundationLayerKind
} from './EpicArchitectureFoundation.js';
import type { EpicBehavioralSpecRevision } from './EpicBehavioralSpec.js';
import type { EpicStorySliceSpec } from './EpicStorySet.js';
import type { EpicVisualIntentContractRevision } from './EpicVisualIntentContract.js';

export type TargetRepoLayoutGapKind =
  | 'missing-workspace-dir'
  | 'missing-workspace-glob'
  | 'missing-boundary-coverage'
  | 'missing-runnable-entrypoint'
  | 'missing-framework-entrypoint'
  | 'seeded-placeholder-replacement'
  | 'missing-ci-runtime-prereq';

export type TargetRepoLayoutGapOwnerRole =
  'foundation' | 'ui-shell' | 'infrastructure-db' | 'e2e-browser';

export interface ObservedTargetRepoLayout {
  readonly hasSnapshot: boolean;
  readonly topLevelPackages: readonly string[];
  readonly topLevelApps: readonly string[];
  readonly workspaceGlobs: readonly string[];
  readonly rootScripts: Readonly<Record<string, string>>;
  readonly boundaryCheckedRoots: readonly string[];
  readonly ciWorkflows: readonly {
    readonly path: string;
    readonly provisionsPostgres: boolean;
    readonly provisionsPlaywright: boolean;
  }[];
  readonly detectedPlaceholderDomainPaths: readonly string[];
}

export interface TargetRepoLayoutGap {
  readonly gapId: string;
  readonly kind: TargetRepoLayoutGapKind;
  readonly ownerRole: TargetRepoLayoutGapOwnerRole;
  readonly summary: string;
  readonly requiredInScopeItem: string;
  readonly forbiddenOutOfScopePatterns: readonly RegExp[];
  readonly acceptanceCriterion?: {
    readonly acId: string;
    readonly statement: string;
    readonly verificationMethod: string;
  };
  readonly verificationCommand?: StoryArchitectureVerificationCommandOrTest;
}

export interface EpicCiRuntimePrerequisites {
  readonly requiresPostgres: boolean;
  readonly requiresPlaywright: boolean;
  readonly reasons: readonly string[];
}

const POSTGRES_SIGNAL_REGEX =
  /\b(?:postgres(?:ql)?|prisma|initdb|pg_dump|pg_isready|drizzle-orm\/pg)\b/i;
const PLAYWRIGHT_SIGNAL_REGEX =
  /\b(?:playwright|chromium|browser\s+e2e|end-to-end\s+browser|visual\s+regression)\b/i;
const NEXTJS_SIGNAL_REGEX = /\b(?:next\.?js|app\s+router|apps\/web)\b/i;
const TAILWIND_SIGNAL_REGEX = /\b(?:tailwind(?:\s+css)?)\b/i;
const SYNC_WORKER_SIGNAL_REGEX = /\b(?:apps\/sync-worker|sync-worker|sync\s+worker)\b/i;
const CONTRACTS_PKG_SIGNAL_REGEX = /\b(?:packages\/contracts)\b/i;
const START_SCRIPT_SIGNAL_REGEX = /\b(?:pnpm\s+start|runnable\s+server\s+entrypoint|apps\/web)\b/i;

function dedupeSorted(values: readonly string[]): readonly string[] {
  return Object.freeze([...new Set(values.map((v) => v.trim()).filter(Boolean))].sort());
}

function collectCorpusTexts(params: {
  readonly stackConstraints?: ArchitectureStackConstraints;
  readonly architectureFoundation?: EpicArchitectureFoundationRevision;
  readonly behavioralSpec?: EpicBehavioralSpecRevision;
  readonly requirements?: readonly RequirementRevision[];
}): readonly string[] {
  const texts: string[] = [];
  if (params.stackConstraints) {
    texts.push(
      ...(params.stackConstraints.languages ?? []),
      ...(params.stackConstraints.frameworks ?? []),
      ...(params.stackConstraints.runtimeConstraints ?? []),
      ...(params.stackConstraints.storageConstraints ?? []),
      ...(params.stackConstraints.notes ? [params.stackConstraints.notes] : [])
    );
  }
  if (params.architectureFoundation) {
    for (const choice of params.architectureFoundation.technologyChoices) {
      texts.push(choice.category, choice.selection, choice.rationale);
    }
    for (const layer of params.architectureFoundation.layerArchitecture.layers) {
      texts.push(layer.layer, ...layer.responsibilities);
    }
    const cmds =
      params.architectureFoundation.bootstrapSpecification.recommendedTooling?.recommendedCommands;
    if (cmds) {
      texts.push(cmds.build, cmds.lint, cmds.typecheck, cmds.boundaryCheck, cmds.test);
    }
  }
  if (params.behavioralSpec) {
    for (const sec of params.behavioralSpec.sections) {
      texts.push(sec.title, sec.summary);
      for (const clause of sec.clauses) {
        texts.push(clause.statement);
      }
    }
  }
  for (const req of params.requirements ?? []) {
    texts.push(req.statement);
    if (req.rationale) {
      texts.push(req.rationale);
    }
  }
  return texts;
}

export function extractObservedTargetRepoLayout(
  snapshot?: RepositoryContextSnapshot
): ObservedTargetRepoLayout {
  if (!snapshot) {
    return Object.freeze({
      hasSnapshot: false,
      topLevelPackages: [],
      topLevelApps: [],
      workspaceGlobs: [],
      rootScripts: {},
      boundaryCheckedRoots: [],
      ciWorkflows: [],
      detectedPlaceholderDomainPaths: []
    });
  }

  const profile = snapshot.manifest.workspaceProfile;
  if (profile) {
    return Object.freeze({
      hasSnapshot: true,
      topLevelPackages: dedupeSorted(profile.topLevelPackages),
      topLevelApps: dedupeSorted(profile.topLevelApps),
      workspaceGlobs: dedupeSorted(profile.workspaceGlobs),
      rootScripts: profile.rootScripts,
      boundaryCheckedRoots: dedupeSorted(profile.boundaryCheckedRoots),
      ciWorkflows: profile.ciWorkflows,
      detectedPlaceholderDomainPaths: dedupeSorted(profile.detectedPlaceholderDomainPaths)
    });
  }

  const packages = new Set<string>();
  const apps = new Set<string>();
  const ciWorkflows: {
    path: string;
    provisionsPostgres: boolean;
    provisionsPlaywright: boolean;
  }[] = [];
  const placeholderDomainPaths = new Set<string>();

  for (const file of snapshot.manifest.collectedFiles) {
    const p = file.path.replace(/^\/+/, '');
    const pkgMatch = p.match(/^(packages\/[^/]+)\//);
    if (pkgMatch?.[1]) {
      packages.add(pkgMatch[1]);
    }
    const appMatch = p.match(/^(apps\/[^/]+)\//);
    if (appMatch?.[1]) {
      apps.add(appMatch[1]);
    }
    if (/^\.github\/workflows\/.+\.ya?ml$/i.test(p)) {
      ciWorkflows.push({
        path: p,
        provisionsPostgres: false,
        provisionsPlaywright: false
      });
    }
    if (/^packages\/domain\/.*(?:placeholder|sample|example|hello|template)/i.test(p)) {
      placeholderDomainPaths.add(p);
    }
  }

  return Object.freeze({
    hasSnapshot: true,
    topLevelPackages: dedupeSorted([...packages]),
    topLevelApps: dedupeSorted([...apps]),
    workspaceGlobs: [],
    rootScripts: {},
    boundaryCheckedRoots: [],
    ciWorkflows: Object.freeze(ciWorkflows),
    detectedPlaceholderDomainPaths: dedupeSorted([...placeholderDomainPaths])
  });
}

export function detectEpicCiRuntimePrerequisites(params: {
  readonly stackConstraints?: ArchitectureStackConstraints;
  readonly architectureFoundation?: EpicArchitectureFoundationRevision;
  readonly behavioralSpec?: EpicBehavioralSpecRevision;
  readonly requirements?: readonly RequirementRevision[];
  readonly visualIntentContract?: EpicVisualIntentContractRevision;
  readonly designRequired?: boolean;
}): EpicCiRuntimePrerequisites {
  const corpus = collectCorpusTexts(params).join('\n');
  const reasons: string[] = [];

  const requiresPostgres = POSTGRES_SIGNAL_REGEX.test(corpus);
  if (requiresPostgres) {
    reasons.push(
      'Epic stack or requirements reference PostgreSQL/Prisma persistence or integration tests.'
    );
  }

  const requiresPlaywright =
    Boolean(params.visualIntentContract) ||
    Boolean(params.designRequired) ||
    PLAYWRIGHT_SIGNAL_REGEX.test(corpus);
  if (requiresPlaywright) {
    reasons.push(
      'Epic includes UI visual verification or Playwright browser E2E test obligations.'
    );
  }

  return Object.freeze({
    requiresPostgres,
    requiresPlaywright,
    reasons: Object.freeze(reasons)
  });
}

export function detectTargetRepoLayoutGaps(params: {
  readonly snapshot?: RepositoryContextSnapshot;
  readonly stackConstraints?: ArchitectureStackConstraints;
  readonly architectureFoundation?: EpicArchitectureFoundationRevision;
  readonly behavioralSpec?: EpicBehavioralSpecRevision;
  readonly requirements?: readonly RequirementRevision[];
  readonly visualIntentContract?: EpicVisualIntentContractRevision;
  readonly designRequired?: boolean;
}): readonly TargetRepoLayoutGap[] {
  const observed = extractObservedTargetRepoLayout(params.snapshot);
  if (!observed.hasSnapshot) {
    return [];
  }

  const corpus = collectCorpusTexts(params).join('\n');
  const gaps: TargetRepoLayoutGap[] = [];
  const ciPrereqs = detectEpicCiRuntimePrerequisites(params);

  const needsNextWeb = NEXTJS_SIGNAL_REGEX.test(corpus);
  const needsTailwind = TAILWIND_SIGNAL_REGEX.test(corpus);
  const needsSyncWorker = SYNC_WORKER_SIGNAL_REGEX.test(corpus);
  const needsContractsPkg = CONTRACTS_PKG_SIGNAL_REGEX.test(corpus);
  const needsStartScript = START_SCRIPT_SIGNAL_REGEX.test(corpus) || needsNextWeb;

  if (needsContractsPkg && !observed.topLevelPackages.includes('packages/contracts')) {
    gaps.push({
      gapId: 'gap-missing-packages-contracts',
      kind: 'missing-workspace-dir',
      ownerRole: 'foundation',
      summary: 'Target repository does not yet contain packages/contracts workspace package.',
      requiredInScopeItem:
        'Scaffold packages/contracts workspace package and register it in pnpm-workspace.yaml and boundary rules.',
      forbiddenOutOfScopePatterns: [
        /\bworkspace\s+(?:setup|scaffolding|layout|config)\b/i,
        /packages\/contracts/i
      ]
    });
  }

  if (needsNextWeb && !observed.topLevelApps.includes('apps/web')) {
    const frameworkLabel = needsTailwind
      ? 'Next.js App Router + Tailwind CSS'
      : 'Next.js App Router';
    gaps.push({
      gapId: 'gap-missing-apps-web',
      kind: 'missing-framework-entrypoint',
      ownerRole: 'ui-shell',
      summary: `Target repository is missing apps/web (${frameworkLabel}) required by the Architecture Foundation / Behavioral Spec.`,
      requiredInScopeItem: `Scaffold apps/web with ${frameworkLabel} as the web UI entrypoint and wire workspace dependencies.`,
      forbiddenOutOfScopePatterns: [
        /apps\/web/i,
        /\bnext\.?js\b/i,
        /\btailwind\b/i,
        /\b(?:ui|frontend|web)\s+(?:shell|scaffolding|setup|framework)\b/i
      ],
      acceptanceCriterion: {
        acId: 'AC-FRAMEWORK-APPS-WEB',
        statement: `apps/web exists as a runnable ${frameworkLabel} application workspace serving the UI routes.`,
        verificationMethod:
          'Verify apps/web workspace configuration, build, and Playwright/HTTP startup check pass.'
      }
    });
  }

  if (needsSyncWorker && !observed.topLevelApps.includes('apps/sync-worker')) {
    gaps.push({
      gapId: 'gap-missing-apps-sync-worker',
      kind: 'missing-workspace-dir',
      ownerRole: 'foundation',
      summary: 'Target repository does not yet contain apps/sync-worker workspace package.',
      requiredInScopeItem:
        'Scaffold apps/sync-worker workspace package and register it in pnpm-workspace.yaml.',
      forbiddenOutOfScopePatterns: [/apps\/sync-worker/i, /\bworkspace\s+(?:setup|scaffolding)\b/i]
    });
  }

  const requiresAppsWorkspace = needsNextWeb || needsSyncWorker;
  const hasAppsGlob = observed.workspaceGlobs.some(
    (g) => g === 'apps/*' || g === 'apps/**' || g.startsWith('apps/')
  );
  if (requiresAppsWorkspace && !hasAppsGlob) {
    gaps.push({
      gapId: 'gap-missing-apps-workspace-glob',
      kind: 'missing-workspace-glob',
      ownerRole: 'foundation',
      summary: 'pnpm-workspace.yaml does not yet include apps/* workspace glob.',
      requiredInScopeItem:
        'Update pnpm-workspace.yaml to include apps/* alongside packages/* so application workspaces resolve.',
      forbiddenOutOfScopePatterns: [
        /pnpm-workspace\.ya?ml/i,
        /\bworkspace\s+(?:manifest|glob|setup|config(?:uration)?)\b/i
      ]
    });
  }

  const hasAppsBoundaryCoverage = observed.boundaryCheckedRoots.some(
    (r) => r === 'apps' || r.startsWith('apps/')
  );
  if (requiresAppsWorkspace && !hasAppsBoundaryCoverage) {
    gaps.push({
      gapId: 'gap-missing-apps-boundary-coverage',
      kind: 'missing-boundary-coverage',
      ownerRole: 'foundation',
      summary: '.dependency-cruiser.* / pnpm boundaries only covers packages and excludes apps/.',
      requiredInScopeItem:
        'Extend .dependency-cruiser.cjs and pnpm boundaries script to enforce architectural boundaries across apps/ as well as packages/.',
      forbiddenOutOfScopePatterns: [
        /dependency-cruiser/i,
        /pnpm\s+boundaries/i,
        /\bboundary[- ]check(?:er)?\s+(?:setup|config(?:uration)?)\b/i
      ],
      verificationCommand: {
        kind: 'boundary-check',
        target: 'pnpm boundaries',
        description: 'Verify dependency-cruiser boundary checks cover both packages/ and apps/.'
      }
    });
  }

  if (needsStartScript && !observed.rootScripts['start']) {
    gaps.push({
      gapId: 'gap-missing-root-start-script',
      kind: 'missing-runnable-entrypoint',
      ownerRole: 'ui-shell',
      summary: 'Root package.json is missing a runnable start script (pnpm start).',
      requiredInScopeItem:
        'Add a runnable root start script in package.json (pnpm start) launching the compiled web/server entrypoint.',
      forbiddenOutOfScopePatterns: [/pnpm\s+start/i, /\bstart\s+script\b/i],
      acceptanceCriterion: {
        acId: 'AC-ENTRYPOINT-PNPM-START',
        statement:
          'Root package.json defines a runnable start script (pnpm start) that starts the application without manual ad-hoc commands.',
        verificationMethod: 'Run pnpm build && pnpm start smoke check.'
      }
    });
  }

  if (observed.detectedPlaceholderDomainPaths.length > 0) {
    gaps.push({
      gapId: 'gap-seeded-placeholder-domain',
      kind: 'seeded-placeholder-replacement',
      ownerRole: 'foundation',
      summary: `Target repository contains seeded placeholder domain artifact(s) (${observed.detectedPlaceholderDomainPaths.join(', ')}) to replace.`,
      requiredInScopeItem:
        'Replace seeded placeholder domain artifacts in packages/domain with the real epic domain model and tests.',
      forbiddenOutOfScopePatterns: [/\bplaceholder\s+domain\b/i]
    });
  }

  const anyCiPostgres = observed.ciWorkflows.some((w) => w.provisionsPostgres);
  if (ciPrereqs.requiresPostgres && !anyCiPostgres) {
    gaps.push({
      gapId: 'gap-missing-ci-postgres',
      kind: 'missing-ci-runtime-prereq',
      ownerRole: 'infrastructure-db',
      summary:
        'Stories require PostgreSQL integration tests, but captured .github/workflows/*.yml does not provision PostgreSQL.',
      requiredInScopeItem:
        'Update .github/workflows/ci.yml to provision PostgreSQL service/binaries required by database integration tests.',
      forbiddenOutOfScopePatterns: [
        /\.github\/workflows/i,
        /\bci\s+workflow\b/i,
        /\bgithub\s+actions\b/i
      ],
      acceptanceCriterion: {
        acId: 'AC-CI-POSTGRES-PREREQ',
        statement:
          'GitHub Actions CI workflow provisions PostgreSQL runtime/service dependencies so database integration tests run in CI.',
        verificationMethod:
          'Inspect .github/workflows/ci.yml and run database integration test suite.'
      }
    });
  }

  const anyCiPlaywright = observed.ciWorkflows.some((w) => w.provisionsPlaywright);
  if (ciPrereqs.requiresPlaywright && !anyCiPlaywright) {
    gaps.push({
      gapId: 'gap-missing-ci-playwright',
      kind: 'missing-ci-runtime-prereq',
      ownerRole: 'e2e-browser',
      summary:
        'Stories require Playwright browser E2E tests, but captured .github/workflows/*.yml does not install Playwright Chromium.',
      requiredInScopeItem:
        'Update .github/workflows/ci.yml to install Playwright Chromium browser dependencies before running browser E2E tests.',
      forbiddenOutOfScopePatterns: [
        /\.github\/workflows/i,
        /\bci\s+workflow\b/i,
        /\bgithub\s+actions\b/i
      ],
      acceptanceCriterion: {
        acId: 'AC-CI-PLAYWRIGHT-PREREQ',
        statement:
          'GitHub Actions CI workflow installs Playwright Chromium dependencies so browser E2E tests execute cleanly in CI.',
        verificationMethod:
          'Inspect .github/workflows/ci.yml and execute Playwright E2E test suite.'
      }
    });
  }

  return Object.freeze(gaps);
}

function classifyStackConstraintLayers(
  category: string,
  selection: string,
  text: string
): readonly FoundationLayerKind[] {
  const combined = `${category} ${selection} ${text}`.toLowerCase();
  if (
    /\b(?:next\.?js|react|tailwind|css|apps\/web|app\s+router|ui\s+framework|frontend)\b/.test(
      combined
    )
  ) {
    return ['presentation'];
  }
  if (/\b(?:postgres(?:ql)?|prisma|drizzle|sqlite|redis|database|orm|storage)\b/.test(combined)) {
    return ['infrastructure'];
  }
  if (/\b(?:sync-worker|worker|queue|cron|scheduler)\b/.test(combined)) {
    return ['infrastructure', 'application'];
  }
  if (/\b(?:contracts|packages\/contracts|zod|schema)\b/.test(combined)) {
    return ['application', 'infrastructure', 'presentation', 'shared'];
  }
  return ['domain', 'application', 'infrastructure', 'presentation', 'shared'];
}

export function resolveLayerScopedStackConstraints(params: {
  readonly architectureFoundation?: EpicArchitectureFoundationRevision;
  readonly stackConstraints?: ArchitectureStackConstraints;
  readonly requirements?: readonly RequirementRevision[];
}): readonly StoryArchitectureStackConstraint[] {
  const results: StoryArchitectureStackConstraint[] = [];
  const seen = new Set<string>();

  const pushConstraint = (
    category: string,
    selection: string,
    constraintText: string,
    applicableLayers: readonly FoundationLayerKind[]
  ) => {
    const normKey = `${category.toLowerCase()}::${selection.toLowerCase()}`;
    if (!selection.trim() || seen.has(normKey)) {
      return;
    }
    seen.add(normKey);
    results.push(
      Object.freeze({
        category: category.trim(),
        selection: selection.trim(),
        constraintText: constraintText.trim(),
        applicableLayers: Object.freeze([...new Set(applicableLayers)].sort())
      })
    );
  };

  if (params.architectureFoundation) {
    for (const choice of params.architectureFoundation.technologyChoices) {
      const layers = classifyStackConstraintLayers(
        choice.category,
        choice.selection,
        choice.rationale
      );
      pushConstraint(
        choice.category,
        choice.selection,
        `${choice.selection} — ${choice.rationale}`,
        layers
      );
    }
  }

  if (params.stackConstraints) {
    for (const fw of params.stackConstraints.frameworks ?? []) {
      const layers = classifyStackConstraintLayers('framework', fw, fw);
      pushConstraint('framework', fw, `Use mandated framework/entrypoint: ${fw}`, layers);
    }
    for (const storage of params.stackConstraints.storageConstraints ?? []) {
      const layers = classifyStackConstraintLayers('storage', storage, storage);
      pushConstraint('storage', storage, `Use mandated storage/persistence: ${storage}`, layers);
    }
    for (const runtime of params.stackConstraints.runtimeConstraints ?? []) {
      const layers = classifyStackConstraintLayers('runtime', runtime, runtime);
      pushConstraint('runtime', runtime, `Adhere to runtime constraint: ${runtime}`, layers);
    }
  }

  const reqCorpus = (params.requirements ?? [])
    .map((r) => `${r.statement}${r.rationale ? ` ${r.rationale}` : ''}`)
    .join('\n');
  if (NEXTJS_SIGNAL_REGEX.test(reqCorpus)) {
    const hasTailwind = TAILWIND_SIGNAL_REGEX.test(reqCorpus);
    const label = hasTailwind
      ? 'apps/web (Next.js App Router + Tailwind CSS)'
      : 'apps/web (Next.js App Router)';
    pushConstraint(
      'framework',
      label,
      `Implement web UI in ${label} rather than ad-hoc raw HTML/HTTP strings.`,
      ['presentation']
    );
  }
  if (POSTGRES_SIGNAL_REGEX.test(reqCorpus)) {
    pushConstraint(
      'storage',
      'PostgreSQL / Prisma',
      'Implement persistence and database integration tests using PostgreSQL / Prisma.',
      ['infrastructure']
    );
  }

  return Object.freeze(results);
}

export function filterStackConstraintsByLayerScope(
  constraints: readonly StoryArchitectureStackConstraint[],
  layerScope: readonly FoundationLayerKind[],
  options?: { readonly hasVisualCriteria?: boolean }
): readonly StoryArchitectureStackConstraint[] {
  const effectiveLayers = new Set<FoundationLayerKind>(layerScope);
  if (options?.hasVisualCriteria) {
    effectiveLayers.add('presentation');
  }
  if (effectiveLayers.size === 0) {
    return Object.freeze([...constraints]);
  }
  return Object.freeze(
    constraints.filter((c) => c.applicableLayers.some((layer) => effectiveLayers.has(layer)))
  );
}

export function selectOwningSliceKeyByRole(
  slices: readonly EpicStorySliceSpec[],
  ownerRole: TargetRepoLayoutGapOwnerRole
): string | undefined {
  if (slices.length === 0) return undefined;

  if (ownerRole === 'foundation') {
    return slices.find((s) => s.sliceKind === 'foundation')?.sliceKey ?? slices[0]?.sliceKey;
  }

  if (ownerRole === 'ui-shell') {
    return (
      slices.find((s) => s.sliceKind === 'ui-capability')?.sliceKey ??
      slices.find((s) => s.architectureTraceability?.layerScope.includes('presentation'))
        ?.sliceKey ??
      slices.find((s) => s.sliceKind === 'foundation')?.sliceKey ??
      slices[0]?.sliceKey
    );
  }

  if (ownerRole === 'infrastructure-db') {
    return (
      slices.find((s) => s.architectureTraceability?.layerScope.includes('infrastructure'))
        ?.sliceKey ??
      slices.find((s) => s.sliceKind === 'foundation')?.sliceKey ??
      slices[0]?.sliceKey
    );
  }

  if (ownerRole === 'e2e-browser') {
    return (
      slices.find((s) => s.sliceKind === 'ui-capability')?.sliceKey ??
      slices.find((s) => s.architectureTraceability?.layerScope.includes('presentation'))
        ?.sliceKey ??
      slices[slices.length - 1]?.sliceKey
    );
  }

  return slices[0]?.sliceKey;
}

export function reconcileSliceWithLayoutGaps(params: {
  readonly slice: EpicStorySliceSpec;
  readonly allSlices: readonly EpicStorySliceSpec[];
  readonly gaps: readonly TargetRepoLayoutGap[];
}): {
  readonly slice: EpicStorySliceSpec;
  readonly ownedGaps: readonly TargetRepoLayoutGap[];
  readonly extraBehavioralAcs: readonly BehavioralAcceptanceCriterion[];
  readonly extraVerificationCommands: readonly StoryArchitectureVerificationCommandOrTest[];
} {
  const ownedGaps = params.gaps.filter(
    (gap) => selectOwningSliceKeyByRole(params.allSlices, gap.ownerRole) === params.slice.sliceKey
  );

  if (ownedGaps.length === 0) {
    return {
      slice: params.slice,
      ownedGaps: [],
      extraBehavioralAcs: [],
      extraVerificationCommands: []
    };
  }

  const inScope = [...params.slice.inScope];
  for (const gap of ownedGaps) {
    const alreadyPresent = inScope.some(
      (item) => item.toLowerCase().trim() === gap.requiredInScopeItem.toLowerCase().trim()
    );
    if (!alreadyPresent) {
      inScope.push(gap.requiredInScopeItem);
    }
  }

  const forbiddenPatterns = ownedGaps.flatMap((g) => g.forbiddenOutOfScopePatterns);
  const filteredOutOfScope = params.slice.outOfScope.filter(
    (item) => !forbiddenPatterns.some((regex) => regex.test(item))
  );
  const finalOutOfScope =
    filteredOutOfScope.length > 0
      ? filteredOutOfScope
      : params.slice.outOfScope.length > 0
        ? [
            'Capabilities owned by other stories in this epic and manual operator repository bootstrap.'
          ]
        : [];

  const extraBehavioralAcs: BehavioralAcceptanceCriterion[] = [];
  const extraVerificationCommands: StoryArchitectureVerificationCommandOrTest[] = [];
  const primaryReqIds = params.slice.requirementRevisionIds.slice(0, 1);

  for (const gap of ownedGaps) {
    if (gap.acceptanceCriterion && primaryReqIds.length > 0) {
      extraBehavioralAcs.push({
        acId: gap.acceptanceCriterion.acId,
        statement: gap.acceptanceCriterion.statement,
        verificationMethod: gap.acceptanceCriterion.verificationMethod,
        requirementRevisionIds: primaryReqIds
      });
    }
    if (gap.verificationCommand) {
      extraVerificationCommands.push(gap.verificationCommand);
    }
  }

  return {
    slice: {
      ...params.slice,
      inScope,
      outOfScope: finalOutOfScope
    },
    ownedGaps: Object.freeze(ownedGaps),
    extraBehavioralAcs: Object.freeze(extraBehavioralAcs),
    extraVerificationCommands: Object.freeze(extraVerificationCommands)
  };
}
