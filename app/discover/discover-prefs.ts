// Discover preferences that survive an app restart (localStorage, no TTL):
// the board angle, the grade range and the sort. The full filter state still
// lives in sessionStorage (discover-filters-storage.ts, per tab, 24h); these
// prefs are only the fallback for a cold start, so a climber who always
// trains 6b–7a at 40° doesn't re-pick it every session.
//
// Cleared with everything else by Settings → Delete account (localStorage.clear()).

import type { SortField } from '@/app/lib/api';

const KEY = 'climbritz:discover:prefs';

export interface DiscoverPrefs {
  angle?: number;
  gradeMin?: number;
  gradeMax?: number;
  sort?: SortField;
}

const SORT_VALUES: SortField[] = ['popularity', 'quality', 'grade_asc', 'grade_desc'];

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function finiteOrUndefined(x: unknown): number | undefined {
  return typeof x === 'number' && Number.isFinite(x) ? x : undefined;
}

export function loadDiscoverPrefs(): DiscoverPrefs | null {
  const s = storage();
  if (!s) return null;
  let raw: string | null;
  try {
    raw = s.getItem(KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const o = parsed as Record<string, unknown>;
  const prefs: DiscoverPrefs = {
    angle: finiteOrUndefined(o.angle),
    gradeMin: finiteOrUndefined(o.gradeMin),
    gradeMax: finiteOrUndefined(o.gradeMax),
    sort: SORT_VALUES.includes(o.sort as SortField) ? (o.sort as SortField) : undefined,
  };
  return prefs;
}

export function saveDiscoverPrefs(prefs: DiscoverPrefs): void {
  const s = storage();
  if (!s) return;
  try {
    s.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Quota / private mode: the prefs are a convenience, drop silently.
  }
}
