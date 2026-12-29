import { describe, expect, it } from 'vitest';
import { formatElapsedDuration } from '../../src/features/discovery/components/JobProgressPanel';

describe('formatElapsedDuration', () => {
  it('formats seconds, minutes, and hours cleanly', () => {
    expect(formatElapsedDuration(-1000)).toBe('0s');
    expect(formatElapsedDuration(0)).toBe('0s');
    expect(formatElapsedDuration(45_000)).toBe('45s');
    expect(formatElapsedDuration(102_000)).toBe('1m 42s');
    expect(formatElapsedDuration(3_725_000)).toBe('1h 2m 5s');
  });
});
