// Discover "My grade" — the grade range a climber is working at, from their
// own sends (GET /api/stats/pyramid, send_or_better). Signed-in only: the
// endpoint is login-only and must never be called for a guest.
//
// Anchor = the hardest grade sent at least twice (one lucky send, or a
// soft-for-the-grade climb, shouldn't set it); with no grade sent twice, the
// hardest grade sent. Range = anchor − 2 … anchor + 1 (e.g. 6b+ → 6a+–6c):
// mileage below, a project just above.

import { getPyramid, type PyramidEntry } from '@/app/lib/api';
import { GRADES, MAX_DIFFICULTY, MIN_DIFFICULTY } from '@/app/lib/grades';
import type { GradeRange } from './grade-pick';

export const MY_GRADE_BELOW = 2;
export const MY_GRADE_ABOVE = 1;
/** Recent sends first: today's level, not last year's peak. */
export const MY_GRADE_WINDOW_DAYS = 90;

// BoardLib's full Font ladder (difficulty_grades: difficulty = index + 1).
// Our GRADES table only spans 4a–8b, but real climbs also carry 1a/V0 and
// 8b+/V14 … 8c+/V16 — a send above the table must still count (as 8b).
const BOARDLIB_FONTS = [
  '1a', '1b', '1c', '2a', '2b', '2c', '3a', '3b', '3c',
  '4a', '4b', '4c', '5a', '5b', '5c', '6a', '6a+', '6b', '6b+', '6c', '6c+',
  '7a', '7a+', '7b', '7b+', '7c', '7c+', '8a', '8a+', '8b', '8b+', '8c', '8c+',
  '9a', '9a+', '9b', '9b+', '9c', '9c+',
];

/** "6a/V3" (BoardLib grade string) → difficulty 16. Above the table → 8b
 *  (30); below it (1a…3c) or unknown → null (not on the grade strip). */
export function difficultyFromGradeBand(band: string): number | null {
  const font = band.split('/')[0]?.trim().toLowerCase();
  const g = GRADES.find((x) => x.font.toLowerCase() === font);
  if (g) return g.difficulty;
  const idx = BOARDLIB_FONTS.indexOf(font ?? '');
  if (idx < 0) return null;
  const d = idx + 1;
  if (d > MAX_DIFFICULTY) return MAX_DIFFICULTY;
  return null;
}

export function myGradeRange(pyramid: PyramidEntry[]): Required<GradeRange> | null {
  const counts = new Map<number, number>();
  for (const entry of pyramid) {
    const d = difficultyFromGradeBand(entry.grade_band);
    if (d === null || entry.count <= 0) continue;
    counts.set(d, (counts.get(d) ?? 0) + entry.count);
  }
  if (counts.size === 0) return null;
  const sent = Array.from(counts.keys()).sort((a, b) => b - a);
  const anchor = sent.find((d) => (counts.get(d) ?? 0) >= 2) ?? sent[0];
  return {
    gradeMin: Math.max(MIN_DIFFICULTY, anchor - MY_GRADE_BELOW),
    gradeMax: Math.min(MAX_DIFFICULTY, anchor + MY_GRADE_ABOVE),
  };
}

// The last range My grade applied, for this tab session only (sessionStorage):
// lets the button stay lit after a visit to a climb and back. Not kept across
// app restarts — by then the user's sends may have moved the range.
const SESSION_KEY = 'climbritz:discover:my-grade';

export function saveMyGradeRange(range: Required<GradeRange>): void {
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(range));
  } catch {
    // private mode / quota — the highlight is cosmetic
  }
}

export function loadMyGradeRange(): Required<GradeRange> | null {
  try {
    const raw = typeof window !== 'undefined' ? window.sessionStorage.getItem(SESSION_KEY) : null;
    if (!raw) return null;
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (typeof o.gradeMin === 'number' && typeof o.gradeMax === 'number') {
      return { gradeMin: o.gradeMin, gradeMax: o.gradeMax };
    }
    return null;
  } catch {
    return null;
  }
}

function isoDaysAgo(days: number, now: Date): string {
  const d = new Date(now.getTime());
  d.setDate(d.getDate() - days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Recent window first, all-time when there are no recent sends. null =
 *  no sends at all yet. Throws on a network / API error (caller shows it). */
export async function fetchMyGradeRange(now: Date = new Date()): Promise<Required<GradeRange> | null> {
  const recent = myGradeRange(
    await getPyramid(isoDaysAgo(MY_GRADE_WINDOW_DAYS, now), undefined, 'send_or_better'),
  );
  if (recent) return recent;
  return myGradeRange(await getPyramid(undefined, undefined, 'send_or_better'));
}
