import { savePendingGeneration, takePendingGeneration } from '../pending-storage';

const RESULT = {
  holds: [
    { placement_id: 1, role: 'start' },
    { placement_id: 2, role: 'finish' },
  ],
  meta: {
    seed_uuid: 'S',
    swapped_count: 2,
    filters: { angle: 40, grade_min: 16, grade_max: 20, moves: 'any' as const },
  },
};
const KEY = 'climbritz:generate:pending';

describe('pending generation hand-off (guest mode)', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    jest.restoreAllMocks();
  });

  it('round-trips once', () => {
    savePendingGeneration(RESULT, 'Spicy Crux');
    const got = takePendingGeneration();
    expect(got?.result).toEqual(RESULT);
    expect(got?.name).toBe('Spicy Crux');
    expect(takePendingGeneration()).toBeNull();
  });

  it('drops stale entries (1h)', () => {
    const now = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(now);
    savePendingGeneration(RESULT, null);
    jest.spyOn(Date, 'now').mockReturnValue(now + 61 * 60 * 1000);
    expect(takePendingGeneration()).toBeNull();
  });

  it.each([
    ['garbage', 'not json'],
    ['no holds', JSON.stringify({ result: { holds: [], meta: RESULT.meta }, name: null, timestamp: Date.now() })],
    [
      'unknown role',
      JSON.stringify({
        result: { holds: [{ placement_id: 1, role: 'wizard' }], meta: RESULT.meta },
        name: null,
        timestamp: Date.now(),
      }),
    ],
    ['no meta', JSON.stringify({ result: { holds: RESULT.holds }, name: null, timestamp: Date.now() })],
  ])('rejects malformed storage: %s', (_label, raw) => {
    window.sessionStorage.setItem(KEY, raw);
    expect(takePendingGeneration()).toBeNull();
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });
});
