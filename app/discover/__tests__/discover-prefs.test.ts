import { loadDiscoverPrefs, saveDiscoverPrefs } from '../discover-prefs';

const KEY = 'climbritz:discover:prefs';

beforeEach(() => window.localStorage.clear());

describe('discover prefs (localStorage)', () => {
  it('null when nothing is stored', () => {
    expect(loadDiscoverPrefs()).toBeNull();
  });

  it('round-trips angle, grade range and sort', () => {
    saveDiscoverPrefs({ angle: 30, gradeMin: 18, gradeMax: 22, sort: 'quality' });
    expect(loadDiscoverPrefs()).toEqual({ angle: 30, gradeMin: 18, gradeMax: 22, sort: 'quality' });
  });

  it('a cleared grade is stored as absent', () => {
    saveDiscoverPrefs({ angle: 40, gradeMin: undefined, gradeMax: undefined, sort: 'popularity' });
    expect(loadDiscoverPrefs()).toEqual({
      angle: 40,
      gradeMin: undefined,
      gradeMax: undefined,
      sort: 'popularity',
    });
  });

  it('survives corrupt JSON and drops invalid fields', () => {
    window.localStorage.setItem(KEY, '{not json');
    expect(loadDiscoverPrefs()).toBeNull();
    window.localStorage.setItem(
      KEY,
      JSON.stringify({ angle: 'forty', gradeMin: 18, gradeMax: null, sort: 'random' }),
    );
    expect(loadDiscoverPrefs()).toEqual({
      angle: undefined,
      gradeMin: 18,
      gradeMax: undefined,
      sort: undefined,
    });
  });
});
