import { MAX_FEATURE_STABLE_KEY_LENGTH } from './FeatureInventory.js';
import type { FeatureOverlapKind } from './FeatureOverlap.js';

const STOPWORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'for',
  'from',
  'in',
  'into',
  'is',
  'it',
  'of',
  'on',
  'or',
  'should',
  'that',
  'the',
  'their',
  'this',
  'to',
  'users',
  'user',
  'with'
]);

const NEGATIVE_POLARITY_PATTERNS = [
  /\bnever\b/,
  /\bdisable\b/,
  /\bdisabled\b/,
  /\bdisallow\b/,
  /\bdisallowed\b/,
  /\bforbid\b/,
  /\bforbidden\b/,
  /\bprohibit\b/,
  /\bprohibited\b/,
  /\bprevent\b/,
  /\bremove\b/,
  /\bno\s+offline\b/,
  /\bno\s+export\b/,
  /\bblock\b/,
  /\brestrict\b/,
  /\bmust\s+not\b/,
  /\bdo\s+not\b/,
  /\bcannot\b/
];

const POSITIVE_POLARITY_PATTERNS = [
  /\benable\b/,
  /\ballow\b/,
  /\brequire\b/,
  /\bmust\s+support\b/,
  /\bsupport\b/,
  /\balways\b/,
  /\bprovide\b/,
  /\boffline\s+mode\b/,
  /\bexport\b/
];

export const EXACT_DUPLICATE_SIMILARITY_THRESHOLD = 0.9;
export const NEAR_DUPLICATE_SIMILARITY_THRESHOLD = 0.62;
export const CONFLICT_SIMILARITY_THRESHOLD = 0.42;

export function normalizeFeatureText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function deriveFeatureStableKey(title: string, scopeHint?: string): string {
  const baseSlug = normalizeFeatureText(title)
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '');
  const hintSlug = scopeHint
    ? normalizeFeatureText(scopeHint)
        .replace(/\s+/g, '-')
        .replace(/^-+|-+$/g, '')
    : '';
  const combined = hintSlug ? `feat-${baseSlug}-${hintSlug}` : `feat-${baseSlug || 'untitled'}`;
  return combined.slice(0, MAX_FEATURE_STABLE_KEY_LENGTH).replace(/-+$/g, '') || 'feat-untitled';
}

export function tokenizeFeatureText(text: string): readonly string[] {
  const normalized = normalizeFeatureText(text);
  if (!normalized) {
    return [];
  }
  return normalized.split(' ').filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

export function computeTokenJaccardSimilarity(a: string, b: string): number {
  const setA = new Set(tokenizeFeatureText(a));
  const setB = new Set(tokenizeFeatureText(b));
  if (setA.size === 0 && setB.size === 0) {
    return 1;
  }
  if (setA.size === 0 || setB.size === 0) {
    return 0;
  }
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) {
      intersection += 1;
    }
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function computeCharNgramJaccardSimilarity(a: string, b: string, n = 3): number {
  const normA = normalizeFeatureText(a).replace(/\s+/g, ' ');
  const normB = normalizeFeatureText(b).replace(/\s+/g, ' ');
  if (normA.length === 0 && normB.length === 0) {
    return 1;
  }
  if (normA.length < n || normB.length < n) {
    return normA === normB ? 1 : 0;
  }
  const gramsA = new Set<string>();
  for (let i = 0; i <= normA.length - n; i += 1) {
    gramsA.add(normA.slice(i, i + n));
  }
  const gramsB = new Set<string>();
  for (let i = 0; i <= normB.length - n; i += 1) {
    gramsB.add(normB.slice(i, i + n));
  }
  let intersection = 0;
  for (const g of gramsA) {
    if (gramsB.has(g)) {
      intersection += 1;
    }
  }
  const union = gramsA.size + gramsB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export interface FeatureTextTarget {
  readonly title: string;
  readonly conciseOutcome: string;
}

export function computeFeatureSimilarity(a: FeatureTextTarget, b: FeatureTextTarget): number {
  const textA = `${a.title} ${a.conciseOutcome}`;
  const textB = `${b.title} ${b.conciseOutcome}`;
  const titleTokenSim = computeTokenJaccardSimilarity(a.title, b.title);
  const fullTokenSim = computeTokenJaccardSimilarity(textA, textB);
  const fullNgramSim = computeCharNgramJaccardSimilarity(textA, textB, 3);
  const weighted = titleTokenSim * 0.4 + fullTokenSim * 0.35 + fullNgramSim * 0.25;
  return Number(Math.min(1, Math.max(0, weighted)).toFixed(4));
}

function classifyPolarity(text: string): 'positive' | 'negative' | 'neutral' {
  const normalized = normalizeFeatureText(text);
  const hasNegative = NEGATIVE_POLARITY_PATTERNS.some((pattern) => pattern.test(normalized));
  if (hasNegative) {
    return 'negative';
  }
  const hasPositive = POSITIVE_POLARITY_PATTERNS.some((pattern) => pattern.test(normalized));
  if (hasPositive) {
    return 'positive';
  }
  return 'neutral';
}

export function detectConflictingIntentPolarity(
  a: FeatureTextTarget,
  b: FeatureTextTarget,
  similarityScore: number
): boolean {
  if (similarityScore < CONFLICT_SIMILARITY_THRESHOLD) {
    return false;
  }
  const polarityA = classifyPolarity(`${a.title} ${a.conciseOutcome}`);
  const polarityB = classifyPolarity(`${b.title} ${b.conciseOutcome}`);
  return (
    (polarityA === 'positive' && polarityB === 'negative') ||
    (polarityA === 'negative' && polarityB === 'positive')
  );
}

export interface DeterministicOverlapMatch {
  readonly relationshipKind: FeatureOverlapKind;
  readonly similarityScore: number;
  readonly rationale: string;
}

export function classifyDeterministicOverlap(
  a: FeatureTextTarget,
  b: FeatureTextTarget
): DeterministicOverlapMatch | undefined {
  const similarityScore = computeFeatureSimilarity(a, b);
  if (detectConflictingIntentPolarity(a, b, similarityScore)) {
    return {
      relationshipKind: 'conflicting-intent',
      similarityScore,
      rationale: `Detected opposing intent polarity on overlapping feature scope (similarity=${similarityScore})`
    };
  }
  if (similarityScore >= EXACT_DUPLICATE_SIMILARITY_THRESHOLD) {
    return {
      relationshipKind: 'exact-duplicate',
      similarityScore,
      rationale: `High lexical similarity (${similarityScore}) indicates exact or near-verbatim duplicate`
    };
  }
  if (similarityScore >= NEAR_DUPLICATE_SIMILARITY_THRESHOLD) {
    return {
      relationshipKind: 'near-duplicate',
      similarityScore,
      rationale: `Lexical similarity (${similarityScore}) indicates overlapping or rephrased feature intent`
    };
  }
  return undefined;
}
