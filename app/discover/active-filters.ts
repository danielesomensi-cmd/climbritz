// Discover — the filters currently narrowing the results, as removable chips
// (shown under the Filters button even when the panel is closed). Pure: each
// item carries the Filters it leaves behind when removed.

import type { Filters } from '@/components/FilterPanel';
import { gradeRangeLabel } from './grade-pick';

export interface ActiveFilterItem {
  id: string;
  label: string;
  remove: (filters: Filters) => Filters;
}

const MOVES_LABELS: Record<string, string> = {
  le5: '≤5 moves',
  '6-7': '6–7 moves',
  '8-10': '8–10 moves',
  gt10: '>10 moves',
};

const SORT_LABELS: Record<string, string> = {
  quality: 'Sort: Stars',
  grade_asc: 'Sort: Grade ↑',
  grade_desc: 'Sort: Grade ↓',
};

export function activeFilterItems(
  f: Filters,
  { showPersonal }: { showPersonal: boolean },
): ActiveFilterItem[] {
  const items: ActiveFilterItem[] = [];

  const grade = gradeRangeLabel({ gradeMin: f.gradeMin, gradeMax: f.gradeMax });
  if (grade) {
    items.push({
      id: 'grade',
      label: grade,
      remove: (x) => ({ ...x, gradeMin: undefined, gradeMax: undefined }),
    });
  }
  if (showPersonal && f.doneFilter && f.doneFilter !== 'all') {
    items.push({
      id: 'done',
      label: f.doneFilter === 'only' ? 'Done only' : 'Hide done',
      remove: (x) => ({ ...x, doneFilter: 'all' }),
    });
  }
  if (showPersonal && f.projectFilter && f.projectFilter !== 'all') {
    items.push({
      id: 'project',
      label: f.projectFilter === 'only' ? 'Projects only' : 'Hide projects',
      remove: (x) => ({ ...x, projectFilter: 'all' }),
    });
  }
  if (f.benchmark) {
    items.push({ id: 'benchmark', label: 'Benchmarks', remove: (x) => ({ ...x, benchmark: false }) });
  }
  if (f.nomatch) {
    items.push({ id: 'nomatch', label: 'No matching', remove: (x) => ({ ...x, nomatch: false }) });
  }
  if (showPersonal && f.myProblems) {
    items.push({ id: 'my-problems', label: 'My problems', remove: (x) => ({ ...x, myProblems: false }) });
  }
  if (f.minAscents !== undefined) {
    items.push({
      id: 'ascents',
      label: `${f.minAscents}+ ascents`,
      remove: (x) => ({ ...x, minAscents: undefined }),
    });
  }
  if (f.minQuality !== undefined) {
    items.push({
      id: 'quality',
      label: `${f.minQuality}★+`,
      remove: (x) => ({ ...x, minQuality: undefined }),
    });
  }
  if (f.moves && f.moves !== 'any') {
    items.push({
      id: 'moves',
      label: MOVES_LABELS[f.moves] ?? f.moves,
      remove: (x) => ({ ...x, moves: 'any' }),
    });
  }
  if (f.sort !== 'popularity') {
    items.push({
      id: 'sort',
      label: SORT_LABELS[f.sort] ?? `Sort: ${f.sort}`,
      remove: (x) => ({ ...x, sort: 'popularity' }),
    });
  }
  return items;
}
