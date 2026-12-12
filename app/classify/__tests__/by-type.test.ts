import type { Placement } from '@/components/BoardMap';

jest.mock('@/app/data/hold_suggestions.json', () => ({ version: 2, suggestions: {} }));
jest.mock('@/app/data/leds_12x12.json', () => ({ '1': 10, '2': 20, '3': 30 }));

import { pendingByType, toConfirm, toggleRejected, typeLedCommands, CATEGORY_LED } from '../by-type';
import { reducer, CATEGORIES, initialState } from '../state';
import type { HoldSuggestion } from '../review';

const hold = (id: number): Placement =>
  ({ placement_id: id, x: 0, y: 0, hole_id: id, hole_name: '', default_role: 'middle', set_name: 'Bolt Ons', set_id: 1, role_id: 13 }) as Placement;
const sug = (c: HoldSuggestion['category']): HoldSuggestion => ({ category: c, confidence: 'medium', why: '' });

describe('pendingByType', () => {
  const holds = [hold(3), hold(1), hold(2), hold(4), hold(5)];
  const s = { 1: sug('crimp'), 2: sug('jug'), 3: sug('crimp'), 4: sug('crimp'), 5: sug('pinch') };

  it('groups pending proposals by type, in board order', () => {
    const g = pendingByType(holds, {}, [], s);
    expect(g.crimp).toEqual([3, 1, 4]);
    expect(g.jug).toEqual([2]);
    expect(g.sloper).toEqual([]);
    expect(Object.keys(g).sort()).toEqual(CATEGORIES.map((c) => c.value).sort());
  });

  it('leaves out classified, skipped and unproposed holds', () => {
    const g = pendingByType([...holds, hold(9)], { 1: 'jug' }, [4], s);
    expect(g.crimp).toEqual([3]);
  });
});

describe('toConfirm / toggleRejected', () => {
  it('drops the untagged holds', () => {
    expect(toConfirm([1, 2, 3], new Set([2]))).toEqual([1, 3]);
  });

  it('toggles without mutating', () => {
    const a = new Set([1]);
    const b = toggleRejected(a, 2);
    expect([...b].sort()).toEqual([1, 2]);
    expect(toggleRejected(b, 1)).toEqual(new Set([2]));
    expect(a).toEqual(new Set([1]));
  });
});

describe('typeLedCommands', () => {
  it('lights each hold in the type color and drops holds without an LED', () => {
    expect(typeLedCommands([1, 3, 99], 'undercling')).toEqual([
      { position: 10, color: CATEGORY_LED.undercling },
      { position: 30, color: CATEGORY_LED.undercling },
    ]);
  });
});

describe('reducer CLASSIFY_MANY', () => {
  it('stores every item and clears their skip flag', () => {
    const s0 = { ...initialState(), classifications: { 7: 'pinch' as const }, skipped: [1, 5] };
    const s1 = reducer(s0, {
      type: 'CLASSIFY_MANY',
      items: [
        { placementId: 1, category: 'crimp' },
        { placementId: 2, category: 'crimp' },
      ],
    });
    expect(s1.classifications).toEqual({ 7: 'pinch', 1: 'crimp', 2: 'crimp' });
    expect(s1.skipped).toEqual([5]);
  });
});
