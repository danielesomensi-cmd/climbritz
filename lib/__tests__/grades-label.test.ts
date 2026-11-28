import { gradeLabelForDifficulty } from '@/app/lib/grades';

describe('gradeLabelForDifficulty', () => {
  it('rounds to the nearest grade and uses the API label format', () => {
    expect(gradeLabelForDifficulty(18.6)).toBe('6b+/V4');
    expect(gradeLabelForDifficulty(18.4)).toBe('6b/V4');
    expect(gradeLabelForDifficulty(22)).toBe('7a/V6');
  });

  it('clamps to the grade table', () => {
    expect(gradeLabelForDifficulty(3)).toBe('4a/V0');
    expect(gradeLabelForDifficulty(99)).toBe('8b/V13');
  });

  it('returns null for a missing or non-finite value', () => {
    expect(gradeLabelForDifficulty(null)).toBeNull();
    expect(gradeLabelForDifficulty(undefined)).toBeNull();
    expect(gradeLabelForDifficulty(Number.NaN)).toBeNull();
  });
});
