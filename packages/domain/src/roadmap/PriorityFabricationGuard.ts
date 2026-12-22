import { UnsupportedFinancialOrScheduleClaimError } from './errors.js';

export type FabricationViolationKind =
  'fabricated-financial' | 'fabricated-roi' | 'fabricated-schedule';

export interface FabricationViolation {
  readonly kind: FabricationViolationKind;
  readonly matchedText: string;
  readonly reason: string;
}

interface FabricationRule {
  readonly kind: FabricationViolationKind;
  readonly pattern: RegExp;
  readonly reason: string;
}

const FABRICATION_RULES: readonly FabricationRule[] = [
  {
    kind: 'fabricated-financial',
    pattern:
      /(?:[$€£¥]\s*\d[\d,]*(?:\.\d+)?(?:\s*[kKmMbB](?:illion)?)?|\b(?:USD|EUR|GBP)\s+\d[\d,]*(?:\.\d+)?(?:\s*[kKmMbB])?)/g,
    reason: 'Currency or monetary figure is not permitted in advisory priority rationale'
  },
  {
    kind: 'fabricated-financial',
    pattern:
      /\b(?:\d[\d,]*(?:\.\d+)?%?\s*(?:ARR|MRR|ACV|LTV|CAC|revenue|profit|margin|savings)|(?:ARR|MRR|ACV|LTV|CAC|revenue|profit|margin)\s*(?:of|by|increase|growth|lift|target|:)?\s*[$€£¥]?\s*\d[\d,]*(?:\.\d+)?(?:\s*[kKmMbB%])?)\b/gi,
    reason: 'Quantified revenue, ARR/MRR, or unit-economics claim is not permitted'
  },
  {
    kind: 'fabricated-roi',
    pattern:
      /\b(?:\d+(?:\.\d+)?\s*(?:%|x)\s*(?:ROI|return on investment|conversion\s+lift|churn\s+reduction|revenue\s+lift|retention\s+lift|uplift)|(?:ROI|return on investment)\s*(?:of|:)?\s*\d+(?:\.\d+)?\s*(?:%|x)|payback\s+(?:in|within|period\s+of)\s+\d+\s+(?:days?|weeks?|months?|quarters?|years?))\b/gi,
    reason: 'Numerical ROI, payback period, or lift metric is not permitted'
  },
  {
    kind: 'fabricated-schedule',
    pattern:
      /\b(?:Q[1-4]\s*20\d{2}|20\d{2}-Q[1-4]|20\d{2}-\d{2}-\d{2}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?,?\s+20\d{2}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+20\d{2})\b/gi,
    reason: 'Fabricated calendar date or quarter target is not permitted'
  },
  {
    kind: 'fabricated-schedule',
    pattern:
      /\b(?:Sprint\s+\d+|\d+\s*(?:story\s+points?|person-days?|man-days?|man-weeks?|sprint\s+cycles?|weeks?|months?)\s*(?:to\s+ship|to\s+deliver|estimate|duration|timeline|effort|of\s+work)?)\b/gi,
    reason: 'Sprint schedule, story-point estimate, or time-duration estimate is not permitted'
  }
];

export function detectUnsupportedFinancialOrScheduleClaims(
  text: string
): readonly FabricationViolation[] {
  if (typeof text !== 'string' || text.trim().length === 0) {
    return Object.freeze([]);
  }

  const violations: FabricationViolation[] = [];
  const seen = new Set<string>();

  for (const rule of FABRICATION_RULES) {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const matchedText = match[0].trim();
      const dedupeKey = `${rule.kind}:${matchedText.toLowerCase()}`;
      if (!seen.has(dedupeKey)) {
        seen.add(dedupeKey);
        violations.push(
          Object.freeze({
            kind: rule.kind,
            matchedText,
            reason: rule.reason
          })
        );
      }
    }
  }

  return Object.freeze(violations);
}

export function assertNoUnsupportedFinancialOrScheduleClaims(
  text: string,
  fieldName = 'rationale'
): void {
  const violations = detectUnsupportedFinancialOrScheduleClaims(text);
  if (violations.length > 0) {
    const summary = violations.map((v) => `'${v.matchedText}' (${v.kind})`).join(', ');
    throw new UnsupportedFinancialOrScheduleClaimError(
      `Unsupported financial or schedule claim detected in ${fieldName}: ${summary}`,
      violations
    );
  }
}
