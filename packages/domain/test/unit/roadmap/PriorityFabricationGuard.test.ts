import { describe, expect, it } from 'vitest';
import {
  assertNoUnsupportedFinancialOrScheduleClaims,
  detectUnsupportedFinancialOrScheduleClaims,
  UnsupportedFinancialOrScheduleClaimError
} from '../../../src/roadmap/index.js';

describe('PriorityFabricationGuard', () => {
  it('flags fabricated currency, ARR/MRR, numerical ROI, and calendar/sprint schedules', () => {
    const samples = [
      'This feature will generate $1.5M ARR within 6 months.',
      'Projected 250% ROI and payback in 3 months.',
      'Target delivery in Q4 2026 during Sprint 4 (12 story points).',
      'Estimated EUR 200,000 revenue lift by 2026-09-15.'
    ];

    for (const sample of samples) {
      const violations = detectUnsupportedFinancialOrScheduleClaims(sample);
      expect(violations.length).toBeGreaterThan(0);
      expect(() => assertNoUnsupportedFinancialOrScheduleClaims(sample)).toThrow(
        UnsupportedFinancialOrScheduleClaimError
      );
    }
  });

  it('allows benign technical identifiers and qualitative effort/uncertainty', () => {
    const benign =
      'Requires OAuth 2.0 PKCE, HTTP 401 handling, 2FA, SHA-256 digests, and v2 API compatibility. Qualitative effort is medium with high uncertainty.';

    const violations = detectUnsupportedFinancialOrScheduleClaims(benign);
    expect(violations).toEqual([]);
    expect(() => assertNoUnsupportedFinancialOrScheduleClaims(benign)).not.toThrow();
  });
});
