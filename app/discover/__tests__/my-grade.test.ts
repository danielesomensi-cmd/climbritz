jest.mock('@/app/lib/api', () => ({
  getPyramid: jest.fn(),
}));

import { getPyramid } from '@/app/lib/api';
import { difficultyFromGradeBand, fetchMyGradeRange, myGradeRange } from '../my-grade';

const getPyramidMock = getPyramid as jest.MockedFunction<typeof getPyramid>;

describe('difficultyFromGradeBand', () => {
  it('maps the BoardLib "font/V" string to a difficulty', () => {
    expect(difficultyFromGradeBand('6a/V3')).toBe(16);
    expect(difficultyFromGradeBand('6b+/V4')).toBe(19);
    expect(difficultyFromGradeBand('8b/V13')).toBe(30);
  });

  it('null for an unknown grade', () => {
    expect(difficultyFromGradeBand('9z/V99')).toBeNull();
    expect(difficultyFromGradeBand('')).toBeNull();
  });

  it('real BoardLib bands above the table count as 8b; below it are ignored', () => {
    expect(difficultyFromGradeBand('8b+/V14')).toBe(30);
    expect(difficultyFromGradeBand('8c+/V16')).toBe(30);
    expect(difficultyFromGradeBand('1a/V0')).toBeNull();
  });
});

describe('myGradeRange', () => {
  it('null when there are no sends', () => {
    expect(myGradeRange([])).toBeNull();
    expect(myGradeRange([{ grade_band: '6a/V3', count: 0 }])).toBeNull();
  });

  it('anchors on the hardest grade sent at least twice: anchor −2 … +1', () => {
    // 7a sent once (a fluke), 6b+ sent 3× → anchor 6b+ (19) → 6a+ (17) … 6c (20)
    expect(
      myGradeRange([
        { grade_band: '6a/V3', count: 5 },
        { grade_band: '6b+/V4', count: 3 },
        { grade_band: '7a/V6', count: 1 },
      ]),
    ).toEqual({ gradeMin: 17, gradeMax: 20 });
  });

  it('falls back to the hardest single send when nothing is sent twice', () => {
    expect(
      myGradeRange([
        { grade_band: '6a/V3', count: 1 },
        { grade_band: '6c/V5', count: 1 },
      ]),
    ).toEqual({ gradeMin: 18, gradeMax: 21 });
  });

  it('clamps to the grade table at both ends', () => {
    expect(myGradeRange([{ grade_band: '4a/V0', count: 4 }])).toEqual({ gradeMin: 10, gradeMax: 11 });
    expect(myGradeRange([{ grade_band: '8b/V13', count: 2 }])).toEqual({ gradeMin: 28, gradeMax: 30 });
  });

  it('a climber sending above 8b gets the top of the table, not "no sends"', () => {
    expect(myGradeRange([{ grade_band: '8b+/V14', count: 2 }])).toEqual({ gradeMin: 28, gradeMax: 30 });
    // 8b+ ×3 and 8a ×2: anchor near the top, not on 8a
    expect(
      myGradeRange([
        { grade_band: '8a/V11', count: 2 },
        { grade_band: '8b+/V14', count: 3 },
      ]),
    ).toEqual({ gradeMin: 28, gradeMax: 30 });
  });

  it('ignores bands it cannot read', () => {
    expect(
      myGradeRange([
        { grade_band: '???', count: 9 },
        { grade_band: '6a/V3', count: 2 },
      ]),
    ).toEqual({ gradeMin: 14, gradeMax: 17 });
  });
});

describe('fetchMyGradeRange', () => {
  beforeEach(() => getPyramidMock.mockReset());

  it('uses the last 90 days of sends first', async () => {
    getPyramidMock.mockResolvedValueOnce([{ grade_band: '6b/V4', count: 2 }]);
    const range = await fetchMyGradeRange(new Date(2026, 11, 12));
    expect(range).toEqual({ gradeMin: 16, gradeMax: 19 });
    expect(getPyramidMock).toHaveBeenCalledTimes(1);
    expect(getPyramidMock).toHaveBeenCalledWith('2026-09-13', undefined, 'send_or_better');
  });

  it('falls back to all-time sends when the recent window is empty', async () => {
    getPyramidMock
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ grade_band: '7a/V6', count: 2 }]);
    expect(await fetchMyGradeRange(new Date(2026, 11, 12))).toEqual({ gradeMin: 20, gradeMax: 23 });
    expect(getPyramidMock).toHaveBeenLastCalledWith(undefined, undefined, 'send_or_better');
  });

  it('null when the user has never sent anything', async () => {
    getPyramidMock.mockResolvedValue([]);
    expect(await fetchMyGradeRange()).toBeNull();
  });

  it('propagates an API error', async () => {
    getPyramidMock.mockRejectedValueOnce(new Error('offline'));
    await expect(fetchMyGradeRange()).rejects.toThrow('offline');
  });
});
