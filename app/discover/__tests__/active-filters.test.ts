import { activeFilterItems } from '../active-filters';
import { CLEARED_FILTERS, countActiveFilters, type Filters } from '@/components/FilterPanel';

const ALL_ON: Filters = {
  sort: 'quality',
  gradeMin: 18,
  gradeMax: 22,
  minAscents: 50,
  minQuality: 2,
  moves: '6-7',
  benchmark: true,
  nomatch: true,
  myProblems: true,
  doneFilter: 'exclude',
  projectFilter: 'only',
};

describe('activeFilterItems', () => {
  it('is empty for the default filters', () => {
    expect(activeFilterItems({ ...CLEARED_FILTERS }, { showPersonal: true })).toEqual([]);
  });

  it('never lists the sort (it is not a filter)', () => {
    expect(activeFilterItems({ ...CLEARED_FILTERS, sort: 'grade_desc' }, { showPersonal: true })).toEqual([]);
  });

  it('lists every active filter with a readable label, grade first', () => {
    const labels = activeFilterItems(ALL_ON, { showPersonal: true }).map((i) => i.label);
    expect(labels).toEqual([
      '6b–7a',
      'Hide done',
      'Projects only',
      'Benchmarks',
      'No matching',
      'My problems',
      '50+ ascents',
      '2★+',
      '6–7 moves',
    ]);
  });

  it('agrees with the Filters badge count', () => {
    expect(activeFilterItems(ALL_ON, { showPersonal: true })).toHaveLength(
      countActiveFilters(ALL_ON),
    );
  });

  it('hides the personal filters for a guest', () => {
    const ids = activeFilterItems(ALL_ON, { showPersonal: false }).map((i) => i.id);
    expect(ids).not.toContain('done');
    expect(ids).not.toContain('project');
    expect(ids).not.toContain('my-problems');
  });

  it('each remove() clears only its own filter', () => {
    for (const item of activeFilterItems(ALL_ON, { showPersonal: true })) {
      const after = item.remove(ALL_ON);
      const remaining = activeFilterItems(after, { showPersonal: true }).map((i) => i.id);
      expect(remaining).not.toContain(item.id);
      expect(remaining).toHaveLength(8);
    }
  });

  it('removing the grade clears both bounds', () => {
    const grade = activeFilterItems(ALL_ON, { showPersonal: true }).find((i) => i.id === 'grade')!;
    const after = grade.remove(ALL_ON);
    expect(after.gradeMin).toBeUndefined();
    expect(after.gradeMax).toBeUndefined();
  });
});
