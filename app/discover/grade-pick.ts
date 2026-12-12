// Discover quick grade picker — pure tap logic, kept out of the component so
// the two-tap range rule is unit-tested on its own.
//
//   nothing picked   + tap X        → exactly X
//   X picked         + tap X again  → cleared (Any)
//   X picked         + tap Y        → range X..Y (either order)
//   a range (or an open-ended bound from an old URL) + tap Y → exactly Y
//
// So any single grade is one tap and any range is two.

import { gradeByDifficulty } from '@/app/lib/grades';

export interface GradeRange {
  gradeMin?: number;
  gradeMax?: number;
}

export function tapGrade(current: GradeRange, tapped: number): GradeRange {
  const { gradeMin, gradeMax } = current;
  const single = gradeMin !== undefined && gradeMin === gradeMax;
  if (single) {
    if (tapped === gradeMin) return { gradeMin: undefined, gradeMax: undefined };
    return { gradeMin: Math.min(gradeMin, tapped), gradeMax: Math.max(gradeMin, tapped) };
  }
  return { gradeMin: tapped, gradeMax: tapped };
}

/** Whether a grade chip falls inside the picked range. Nothing picked → false
 *  (the "Any" chip is the selected one then). A missing bound is open-ended. */
export function isGradeInRange({ gradeMin, gradeMax }: GradeRange, difficulty: number): boolean {
  if (gradeMin === undefined && gradeMax === undefined) return false;
  if (gradeMin !== undefined && difficulty < gradeMin) return false;
  if (gradeMax !== undefined && difficulty > gradeMax) return false;
  return true;
}

function fontLabel(difficulty: number): string {
  return gradeByDifficulty(difficulty)?.font ?? String(difficulty);
}

/** "6b+", "6b+–7a", "≥ 6b+", "≤ 7a", or null when no grade is picked. */
export function gradeRangeLabel({ gradeMin, gradeMax }: GradeRange): string | null {
  if (gradeMin === undefined && gradeMax === undefined) return null;
  if (gradeMin !== undefined && gradeMax !== undefined) {
    if (gradeMin === gradeMax) return fontLabel(gradeMin);
    return `${fontLabel(gradeMin)}–${fontLabel(gradeMax)}`;
  }
  if (gradeMin !== undefined) return `≥ ${fontLabel(gradeMin)}`;
  return `≤ ${fontLabel(gradeMax as number)}`;
}
