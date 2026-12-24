import { describe, expect, it } from 'vitest';
import {
  generateFounderMvpMarkdownReport,
  parseArgs,
  type FounderMvpRunSummary
} from '../../scripts/run-founder-mvp-exit-gate.js';

describe('Founder MVP Exit Gate CLI & Anti-Fabrication Invariants', () => {
  it('parses default and explicit CLI arguments', () => {
    const defaults = parseArgs([]);
    expect(defaults.provider).toBe('fake');
    expect(defaults.runs).toBe(1);
    expect(defaults.silent).toBe(false);

    const parsed = parseArgs([
      '--provider',
      'fake',
      '--model',
      'deterministic-fallback',
      '--candidate-sha',
      'deadbeef',
      '--runs',
      '2',
      '--silent'
    ]);
    expect(parsed.provider).toBe('fake');
    expect(parsed.model).toBe('deterministic-fallback');
    expect(parsed.candidateSha).toBe('deadbeef');
    expect(parsed.runs).toBe(2);
    expect(parsed.silent).toBe(true);
  });

  it('rejects non-fake providers and invalid --runs', () => {
    expect(() => parseArgs(['--provider', 'agy', '--model', 'gemini-3.8-flash-high'])).toThrow(
      /smoke:generation/
    );
    expect(() => parseArgs(['--provider', 'opencode', '--model', 'gpt-5'])).toThrow(
      /smoke:generation/
    );
    expect(() => parseArgs(['--runs', '0'])).toThrow(/--runs/);
    expect(() => parseArgs(['--provider', 'unknown'])).toThrow(/Invalid provider/);
  });

  it('renders Markdown report with explicit FIXTURE_ONLY and anti-fabrication guardrails', () => {
    const args = parseArgs(['--silent']);
    const summaries: FounderMvpRunSummary[] = [
      {
        runIndex: 1,
        runId: 'run-1',
        durationMs: 1200,
        success: false,
        error: 'Simulated failure'
      }
    ];
    const failedMd = generateFounderMvpMarkdownReport(args, summaries, 1200, 'abc123');
    expect(failedMd).toContain('TECHNICAL_FIXTURE_GATE_FAILED');
    expect(failedMd).toContain('FIXTURE_ONLY');
    expect(failedMd).toContain('SYNTHETIC FIXTURE');
    expect(failedMd).toContain('Human Pilot Completed:** `false`');
    expect(failedMd).toContain('Founder Sign-Off Claimed:** `false`');
    expect(failedMd).toContain('AWAITING_HUMAN_PILOT');
    expect(failedMd).not.toContain('PILOT_COMPLETED');
    expect(failedMd).not.toContain('FOUNDER_SIGNED_OFF');
  });
});
