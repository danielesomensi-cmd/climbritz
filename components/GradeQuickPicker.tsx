'use client';

import { useEffect, useRef } from 'react';
import { GRADES } from '@/app/lib/grades';
import {
  gradeRangeLabel,
  isGradeInRange,
  tapGrade,
  type GradeRange,
} from '@/app/discover/grade-pick';
import Chip from '@/components/ui/Chip';

// Discover — always-visible grade strip (replaces the two <select>s that sat
// inside the collapsed Filters panel). One tap = one grade, a second tap =
// a range, tapping the single picked grade again or "Any" clears it.

interface GradeQuickPickerProps {
  gradeMin?: number;
  gradeMax?: number;
  onChange: (next: GradeRange) => void;
}

export default function GradeQuickPicker({ gradeMin, gradeMax, onChange }: GradeQuickPickerProps) {
  const stripRef = useRef<HTMLDivElement>(null);
  const range: GradeRange = { gradeMin, gradeMax };
  const none = gradeMin === undefined && gradeMax === undefined;
  const single = gradeMin !== undefined && gradeMin === gradeMax;
  const label = gradeRangeLabel(range);

  // Centre the picked grade once, on mount (e.g. back from a climb with 7a
  // picked, which would otherwise sit off-screen). Never on a tap: the strip
  // must not move under the finger between the two taps of a range.
  useEffect(() => {
    const strip = stripRef.current;
    const target = gradeMin ?? gradeMax;
    if (!strip || target === undefined) return;
    const chip = strip.querySelector<HTMLElement>(`[data-difficulty="${target}"]`);
    if (!chip) return;
    strip.scrollLeft = chip.offsetLeft - strip.clientWidth / 2 + chip.offsetWidth / 2;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section data-testid="grade-quick-picker" aria-label="Grade">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-zinc-400">Grade</span>
        <span data-testid="grade-summary" className="text-xs text-zinc-400">
          {none ? (
            'Tap one grade, or two for a range'
          ) : single ? (
            <>
              <span className="font-semibold text-orange-300">{label}</span> · tap another for a
              range
            </>
          ) : (
            <span className="font-semibold text-orange-300">{label}</span>
          )}
        </span>
      </div>
      {/* "Any" stays pinned; the grades scroll and bleed to the screen edge so
          a clipped chip reads as "scroll for more". */}
      <div className="-mx-4 flex gap-2 pl-4">
        <Chip
          data-testid="grade-any"
          selected={none}
          onClick={() => onChange({ gradeMin: undefined, gradeMax: undefined })}
          className="shrink-0"
        >
          Any
        </Chip>
        <div
          ref={stripRef}
          data-testid="grade-strip"
          className="relative flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1 pr-4"
        >
          {GRADES.map((g) => (
            <Chip
              key={g.difficulty}
              data-testid={`grade-chip-${g.difficulty}`}
              data-difficulty={g.difficulty}
              aria-label={`${g.font} / ${g.v}`}
              selected={isGradeInRange(range, g.difficulty)}
              onClick={() => onChange(tapGrade(range, g.difficulty))}
              className="min-w-[52px] shrink-0 flex-col px-2 leading-tight"
            >
              <span className="text-sm">{g.font}</span>
              <span className="text-[11px] font-normal opacity-70">{g.v}</span>
            </Chip>
          ))}
        </div>
      </div>
    </section>
  );
}
