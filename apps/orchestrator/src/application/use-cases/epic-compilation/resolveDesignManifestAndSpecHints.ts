import type { DesignScreenMetadata, EpicBehavioralSpecRevision } from '@solutions-studio/domain';

const UNSAFE_URL_OR_PATH_REGEX =
  /(^https?:\/\/|^\/\/|^javascript:|^data:text\/html|(^|[\\/])\.\.([\\/]|$))/i;

export interface ParsedScreenManifestEntry {
  readonly screenId: string;
  readonly label?: string;
  readonly route?: string;
  readonly viewports: readonly string[];
  readonly states: readonly string[];
  readonly parentScreenId?: string;
  readonly assetPaths: readonly string[];
}

export interface ParsedScreenManifest {
  readonly topLevelViewports: readonly string[];
  readonly screens: readonly ParsedScreenManifestEntry[];
}

export interface BehavioralSpecDesignHints {
  readonly viewports: readonly string[];
  readonly routes: readonly string[];
  readonly routeTextEntries: readonly { readonly route: string; readonly text: string }[];
}

function normalizeStringArray(val: unknown): string[] {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed ? [trimmed] : [];
  }
  if (Array.isArray(val)) {
    return val
      .filter((item): item is string => typeof item === 'string')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeViewportToken(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) {
    return undefined;
  }
  const lower = trimmed.toLowerCase();
  if (/^(desktop|tablet|mobile)-\d{3,4}(?:x\d{3,4})?$/i.test(lower)) {
    return lower;
  }
  if (/^\d{3,4}x\d{3,4}$/i.test(lower)) {
    return lower;
  }
  const pxMatch = /^(\d{3,4})\s*px$/i.exec(lower);
  if (pxMatch) {
    const width = Number(pxMatch[1]);
    if (width >= 1024) {
      return `desktop-${width}`;
    }
    if (width >= 600) {
      return `tablet-${width}`;
    }
    return `mobile-${width}`;
  }
  return trimmed;
}

function extractTopLevelViewports(obj: Record<string, unknown>): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  const add = (v: string | undefined) => {
    if (v && !seen.has(v)) {
      seen.add(v);
      result.push(v);
    }
  };

  for (const raw of normalizeStringArray(obj.viewports ?? obj.viewport)) {
    add(normalizeViewportToken(raw));
  }

  const bp = obj.breakpoints;
  if (Array.isArray(bp)) {
    for (const item of bp) {
      if (typeof item === 'string') {
        add(normalizeViewportToken(item));
      } else if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        const name = typeof rec.name === 'string' ? rec.name.trim().toLowerCase() : undefined;
        const width =
          typeof rec.width === 'number'
            ? rec.width
            : typeof rec.viewport === 'string'
              ? rec.viewport
              : undefined;
        if (typeof width === 'number' && Number.isFinite(width)) {
          add(name ? `${name}-${width}` : normalizeViewportToken(`${width}px`));
        } else if (typeof width === 'string') {
          add(normalizeViewportToken(width));
        } else if (name) {
          add(name);
        }
      }
    }
  } else if (bp && typeof bp === 'object') {
    for (const [key, val] of Object.entries(bp as Record<string, unknown>)) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        add(`${key.toLowerCase()}-${val}`);
      } else if (typeof val === 'string') {
        const normalized = normalizeViewportToken(val);
        add(
          normalized && /^\d{3,4}px$/i.test(val.trim())
            ? `${key.toLowerCase()}-${val.trim().replace(/px$/i, '')}`
            : normalized
        );
      }
    }
  }

  return result;
}

export function parseScreenManifestJson(rawJson: string): ParsedScreenManifest | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return undefined;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return undefined;
  }

  const root = parsed as Record<string, unknown>;
  const topLevelViewports = extractTopLevelViewports(root);
  const rawScreens = Array.isArray(root.screens) ? root.screens : [];

  const entries: ParsedScreenManifestEntry[] = [];
  for (const item of rawScreens) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue;
    }
    const rec = item as Record<string, unknown>;
    const rawId = rec.screenId ?? rec.id;
    if (typeof rawId !== 'string' || !rawId.trim()) {
      continue;
    }
    const screenId = rawId.trim();
    const rawLabel = rec.label ?? rec.name ?? rec.title;
    const label = typeof rawLabel === 'string' && rawLabel.trim() ? rawLabel.trim() : undefined;

    const rawRoute = rec.route ?? rec.path;
    const trimmedRoute = typeof rawRoute === 'string' ? rawRoute.trim() : undefined;
    const safeRoute =
      trimmedRoute && !UNSAFE_URL_OR_PATH_REGEX.test(trimmedRoute) ? trimmedRoute : undefined;

    const rawViewports = normalizeStringArray(rec.viewports ?? rec.viewport)
      .map(normalizeViewportToken)
      .filter((v): v is string => Boolean(v));
    const states = normalizeStringArray(rec.states ?? rec.state);

    const rawParent = rec.parentScreenId ?? rec.variantOf;
    const parentScreenId =
      typeof rawParent === 'string' && rawParent.trim() ? rawParent.trim() : undefined;

    const assetPaths = [
      ...normalizeStringArray(rec.assetPaths),
      ...normalizeStringArray(rec.assetPath ?? rec.file ?? rec.screenshot)
    ];

    entries.push({
      screenId,
      ...(label ? { label } : {}),
      ...(safeRoute ? { route: safeRoute } : {}),
      viewports: rawViewports,
      states,
      ...(parentScreenId ? { parentScreenId } : {}),
      assetPaths
    });
  }

  // Inherit parent route for state-variant screens that omit an explicit route
  const routeById = new Map<string, string>();
  for (const entry of entries) {
    if (entry.route) {
      routeById.set(entry.screenId, entry.route);
    }
  }
  const resolvedEntries = entries.map((entry) => {
    if (!entry.route && entry.parentScreenId) {
      const parentRoute = routeById.get(entry.parentScreenId);
      if (parentRoute) {
        return { ...entry, route: parentRoute };
      }
    }
    return entry;
  });

  return {
    topLevelViewports,
    screens: resolvedEntries
  };
}

function extractRoutesFromText(text: string): string[] {
  const routes: string[] = [];
  const seen = new Set<string>();
  const add = (r: string) => {
    if (!seen.has(r)) {
      seen.add(r);
      routes.push(r);
    }
  };

  // Match explicit root route `/` in route contexts like `` `/` ``, `(/)`, `route /`, `on /`
  if (/(?:`\/`|\(\/\)|(?:route|path|render(?:ed)?\s+on|at)\s+\/(?=[\s,.;:)]|$))/i.test(text)) {
    add('/');
  }

  // Match path routes like `/tasks`, `/reference`, `/handled`, `/api/...` (avoiding URLs and file paths)
  const pathRegex = /(?:^|[\s(`"'])(\/[a-z][a-z0-9-]*(?:\/[a-z0-9-]+)*)(?=$|[\s)`"',.;:])/g;
  let match: RegExpExecArray | null;
  while ((match = pathRegex.exec(text)) !== null) {
    const candidate = match[1];
    if (candidate && !UNSAFE_URL_OR_PATH_REGEX.test(candidate)) {
      add(candidate);
    }
  }

  return routes;
}

function extractViewportsFromText(text: string): string[] {
  const viewports: string[] = [];
  const seen = new Set<string>();
  const add = (v: string) => {
    if (!seen.has(v)) {
      seen.add(v);
      viewports.push(v);
    }
  };

  // Explicit named viewport tokens e.g. desktop-1280, tablet-820, mobile-375
  const namedRegex = /\b((?:desktop|tablet|mobile)-\d{3,4}(?:x\d{3,4})?)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = namedRegex.exec(text)) !== null) {
    add(m[1]!.toLowerCase());
  }

  // Explicit WxH tokens
  const wxhRegex = /\b(\d{3,4}x\d{3,4})\b/gi;
  while ((m = wxhRegex.exec(text)) !== null) {
    add(m[1]!.toLowerCase());
  }

  const mobileExcluded =
    /\b(?:no\s+mobile|not\s+mobile|excluding\s+mobile|without\s+mobile|desktop\s*(?:and|\/)\s*tablet\s+only)\b/i.test(
      text
    );

  // Desktop breakpoint widths
  if (/\b1280\s*px\b/i.test(text) || />=?\s*1024\s*px/i.test(text)) {
    if (!viewports.some((v) => v.startsWith('desktop-'))) {
      add(
        /\b1440\s*px\b/i.test(text) && !/\b1280\s*px\b/i.test(text)
          ? 'desktop-1440'
          : 'desktop-1280'
      );
    }
  }

  // Tablet breakpoint widths
  if (/\b820\s*px\b/i.test(text) || /\b768\s*[–-]\s*1023\s*px\b/i.test(text)) {
    if (!viewports.some((v) => v.startsWith('tablet-'))) {
      add(/\b820\s*px\b/i.test(text) || !/\b768\s*px\b/i.test(text) ? 'tablet-820' : 'tablet-768');
    }
  }

  // Mobile breakpoint widths (only if explicitly mentioned and not excluded)
  if (!mobileExcluded && /\b375\s*px\b/i.test(text)) {
    if (!viewports.some((v) => v.startsWith('mobile-'))) {
      add('mobile-375');
    }
  }

  return viewports;
}

export function extractBehavioralSpecRouteAndViewportHints(
  spec?: EpicBehavioralSpecRevision
): BehavioralSpecDesignHints {
  if (!spec) {
    return { viewports: [], routes: [], routeTextEntries: [] };
  }

  const textChunks: string[] = [];
  for (const section of spec.sections) {
    if (section.applicability !== 'applicable') {
      continue;
    }
    textChunks.push(section.summary);
    for (const clause of section.clauses) {
      if (clause.isExplicitExclusion) {
        continue;
      }
      textChunks.push(clause.statement);
      if (clause.observedBehaviorSummary) {
        textChunks.push(clause.observedBehaviorSummary);
      }
      if (clause.failureAndRecoveryPaths) {
        textChunks.push(...clause.failureAndRecoveryPaths);
      }
    }
  }
  for (const interaction of spec.uiContext.knownInteractions) {
    textChunks.push(
      `${interaction.screenId} ${interaction.trigger} ${interaction.expectedBehavior} ${interaction.stateRequirements.join(' ')}`
    );
  }

  const fullText = textChunks.join('\n');
  const viewports = extractViewportsFromText(fullText);

  const routes: string[] = [];
  const seenRoutes = new Set<string>();
  const routeTextEntries: { route: string; text: string }[] = [];

  for (const chunk of textChunks) {
    const chunkRoutes = extractRoutesFromText(chunk);
    for (const r of chunkRoutes) {
      if (!seenRoutes.has(r)) {
        seenRoutes.add(r);
        routes.push(r);
      }
      routeTextEntries.push({ route: r, text: chunk.toLowerCase() });
    }
  }

  return { viewports, routes, routeTextEntries };
}

function normalizeToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function findMatchingManifestScreen(
  manifest: ParsedScreenManifest | undefined,
  criteria: {
    readonly screenId?: string;
    readonly label?: string;
    readonly assetRelativePath?: string;
  }
): ParsedScreenManifestEntry | undefined {
  if (!manifest || manifest.screens.length === 0) {
    return undefined;
  }

  const targetId = criteria.screenId ? normalizeToken(criteria.screenId) : undefined;
  const targetLabel = criteria.label ? normalizeToken(criteria.label) : undefined;
  const assetPath = criteria.assetRelativePath;
  const assetBase = assetPath ? normalizeToken(assetPath.replace(/^.*[\\/]/, '')) : undefined;

  for (const entry of manifest.screens) {
    if (targetId && normalizeToken(entry.screenId) === targetId) {
      return entry;
    }
    if (assetPath && entry.assetPaths.some((p) => p === assetPath)) {
      return entry;
    }
    if (
      assetBase &&
      entry.assetPaths.some((p) => normalizeToken(p.replace(/^.*[\\/]/, '')) === assetBase)
    ) {
      return entry;
    }
    if (targetLabel && entry.label && normalizeToken(entry.label) === targetLabel) {
      return entry;
    }
  }

  return undefined;
}

function matchSpecRouteForScreen(
  hints: BehavioralSpecDesignHints,
  screenId: string,
  label?: string
): string | undefined {
  if (hints.routeTextEntries.length === 0) {
    return undefined;
  }
  const tokens = new Set(
    `${screenId} ${label ?? ''}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3)
  );
  if (tokens.size === 0) {
    return undefined;
  }

  // Exact segment match first (e.g. /tasks for all-tasks-overview, /handled for handled-list)
  for (const r of hints.routes) {
    if (r === '/') {
      continue;
    }
    const segments = r.split('/').filter(Boolean);
    if (segments.some((seg) => tokens.has(seg))) {
      return r;
    }
  }

  // Contextual clause match (e.g. `/` associated with morning/dashboard/overview/sync)
  let bestRoute: string | undefined;
  let bestScore = 0;
  for (const entry of hints.routeTextEntries) {
    let score = 0;
    for (const tok of tokens) {
      if (entry.text.includes(tok)) {
        score++;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestRoute = entry.route;
    }
  }

  return bestScore > 0 ? bestRoute : undefined;
}

export function resolveScreenRouteAndViewports(params: {
  readonly screenId: string;
  readonly label?: string;
  readonly screenMetadata?: DesignScreenMetadata;
  readonly manifest?: ParsedScreenManifest;
  readonly manifestEntry?: ParsedScreenManifestEntry;
  readonly specHints: BehavioralSpecDesignHints;
  readonly fallbackRoute?: string;
}): { readonly route: string; readonly viewports: readonly string[] } {
  const { screenId, label, screenMetadata, manifest, manifestEntry, specHints, fallbackRoute } =
    params;

  const metaRoute =
    screenMetadata?.route && !UNSAFE_URL_OR_PATH_REGEX.test(screenMetadata.route)
      ? screenMetadata.route
      : undefined;

  const route =
    metaRoute ??
    manifestEntry?.route ??
    matchSpecRouteForScreen(specHints, screenId, label ?? screenMetadata?.label) ??
    fallbackRoute ??
    `/${screenId}`;

  const metaViewports = screenMetadata?.viewport
    ? [normalizeViewportToken(screenMetadata.viewport)].filter((v): v is string => Boolean(v))
    : [];

  let viewports: readonly string[];
  if (manifestEntry && manifestEntry.viewports.length > 0) {
    viewports = manifestEntry.viewports;
  } else if (metaViewports.length > 0) {
    viewports = metaViewports;
  } else if (manifest && manifest.topLevelViewports.length > 0) {
    viewports = manifest.topLevelViewports;
  } else if (specHints.viewports.length > 0) {
    viewports = specHints.viewports;
  } else {
    viewports = ['mobile-375', 'desktop-1280'];
  }

  return { route, viewports };
}
