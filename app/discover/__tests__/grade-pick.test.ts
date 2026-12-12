import { gradeRangeLabel, isGradeInRange, tapGrade } from '../grade-pick';

describe('tapGrade — one tap = one grade, two taps = a range', () => {
  it('first tap picks exactly that grade', () => {
    expect(tapGrade({}, 18)).toEqual({ gradeMin: 18, gradeMax: 18 });
  });

  it('tapping the single picked grade again clears it', () => {
    expect(tapGrade({ gradeMin: 18, gradeMax: 18 }, 18)).toEqual({
      gradeMin: undefined,
      gradeMax: undefined,
    });
  });

  it('a second, higher grade makes a range', () => {
    expect(tapGrade({ gradeMin: 18, gradeMax: 18 }, 22)).toEqual({ gradeMin: 18, gradeMax: 22 });
  });

  it('a second, lower grade makes a range too (order does not matter)', () => {
    expect(tapGrade({ gradeMin: 22, gradeMax: 22 }, 16)).toEqual({ gradeMin: 16, gradeMax: 22 });
  });

  it('a tap on an existing range starts over with one grade', () => {
    expect(tapGrade({ gradeMin: 16, gradeMax: 22 }, 20)).toEqual({ gradeMin: 20, gradeMax: 20 });
  });

  it('an open-ended bound (old URL) is replaced by the tapped grade', () => {
    expect(tapGrade({ gradeMin: 18 }, 24)).toEqual({ gradeMin: 24, gradeMax: 24 });
    expect(tapGrade({ gradeMax: 18 }, 12)).toEqual({ gradeMin: 12, gradeMax: 12 });
  });
});

describe('isGradeInRange', () => {
  it('nothing picked → no grade chip is selected', () => {
    expect(isGradeInRange({}, 18)).toBe(false);
  });

  it('closed range includes both ends', () => {
    const r = { gradeMin: 16, gradeMax: 20 };
    expect(isGradeInRange(r, 15)).toBe(false);
    expect(isGradeInRange(r, 16)).toBe(true);
    expect(isGradeInRange(r, 20)).toBe(true);
    expect(isGradeInRange(r, 21)).toBe(false);
  });

  it('missing bound is open-ended', () => {
    expect(isGradeInRange({ gradeMin: 20 }, 30)).toBe(true);
    expect(isGradeInRange({ gradeMax: 14 }, 10)).toBe(true);
    expect(isGradeInRange({ gradeMax: 14 }, 15)).toBe(false);
  });
});

describe('gradeRangeLabel', () => {
  it('null when nothing is picked', () => {
    expect(gradeRangeLabel({})).toBeNull();
  });

  it('single grade → Font label', () => {
    expect(gradeRangeLabel({ gradeMin: 19, gradeMax: 19 })).toBe('6b+');
  });

  it('range → "low–high"', () => {
    expect(gradeRangeLabel({ gradeMin: 19, gradeMax: 22 })).toBe('6b+–7a');
  });

  it('open-ended bounds', () => {
    expect(gradeRangeLabel({ gradeMin: 22 })).toBe('≥ 7a');
    expect(gradeRangeLabel({ gradeMax: 16 })).toBe('≤ 6a');
  });
});
