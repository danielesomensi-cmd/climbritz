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

/** 5c — first grade in view when nothing is picked. */
const DEFAULT_FIRST_VISIBLE = 15;
const PEEK_PX = 24;

/** Horizontal chip rows: swipe on touch, no desktop scrollbar track. */
export const HIDE_SCROLLBAR = '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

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

  // Position the strip once, on mount — never on a tap: it must not move
  // under the finger between the two taps of a range. A picked grade is
  // centred (back from a climb with 7a picked); with none picked the strip
  // opens on 5c so the common board grades (6a–7a) are on screen, with a
  // sliver of 5b peeking on the left to say "scroll for easier".
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const picked = gradeMin ?? gradeMax;
    const target = picked ?? DEFAULT_FIRST_VISIBLE;
    const chip = strip.querySelector<HTMLElement>(`[data-difficulty="${target}"]`);
    if (!chip) return;
    strip.scrollLeft =
      picked !== undefined
        ? chip.offsetLeft - strip.clientWidth / 2 + chip.offsetWidth / 2
        : chip.offsetLeft - PEEK_PX;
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
          className={`relative flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1 pr-4 ${HIDE_SCROLLBAR}`}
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
