'use client';

import type { DoneFilter, MovesFilter, ProjectFilter, SortField } from '@/app/lib/api';
import Chip from '@/components/ui/Chip';
import Card from '@/components/ui/Card';

export interface Filters {
  gradeMin?: number;
  gradeMax?: number;
  minAscents?: number;
  minQuality?: number;
  moves?: MovesFilter;
  /** A022 — when true, show only benchmark climbs at the selected angle.
   *  Benchmark status is angle-specific by DB design (climb_stats keyed by
   *  (climb_uuid, angle)). A simple boolean: "exclude benchmarks" isn't a
   *  real user need, so no tri-state. */
  benchmark?: boolean;
  /** A029 — when true, show only climbs with the setter's "no matching"
   *  rule (climbs.is_nomatch, audit D019). Same boolean idiom as
   *  benchmark: "exclude no-matching climbs" isn't a real user need. */
  nomatch?: boolean;
  /** A030 — when true, show ONLY the user's saved generated problems
   *  (my_problems=only). Off (default) = include: BoardLib results plus
   *  mine prepended with the MY badge. */
  myProblems?: boolean;
  sort: SortField;
  /** A021.4 — tri-state chip filters surfaced ABOVE this panel on
   *  /discover, not inside it. The panel doesn't render UI for them
   *  (the chips are in the page header) but the Filters object is the
   *  single source of truth — countActiveFilters / search params /
   *  sessionStorage all flow through here. Default 'all'. */
  doneFilter?: DoneFilter;
  projectFilter?: ProjectFilter;
}

interface FilterPanelProps {
  value: Filters;
  onChange: (next: Filters) => void;
  expanded: boolean;
  /** Guest mode — hide filters that need an account (My Problems). */
  showPersonal?: boolean;
}

const ASCENT_PRESETS: Array<{ label: string; value: number | undefined }> = [
  { label: 'Any', value: undefined },
  { label: '10+', value: 10 },
  { label: '50+', value: 50 },
  { label: '100+', value: 100 },
  { label: '500+', value: 500 },
];

const SORT_OPTIONS: Array<{ label: string; value: SortField }> = [
  { label: 'Popularity', value: 'popularity' },
  { label: 'Stars', value: 'quality' },
  { label: 'Grade ↑', value: 'grade_asc' },
  { label: 'Grade ↓', value: 'grade_desc' },
];

// A019 — move-count buckets. "any" is the default; the others are
// (cyan_holds + 2): le5 = ≤5, 6-7 = 6 or 7, 8-10 = 8 to 10, gt10 = >10.
const MOVES_OPTIONS: Array<{ label: string; value: MovesFilter }> = [
  { label: 'Any', value: 'any' },
  { label: '≤5', value: 'le5' },
  { label: '6–7', value: '6-7' },
  { label: '8–10', value: '8-10' },
  { label: '>10', value: 'gt10' },
];

/** Every filter at its default — "Clear filters" and the Discover empty state. */
export const CLEARED_FILTERS: Filters = {
  sort: 'popularity',
  gradeMin: undefined,
  gradeMax: undefined,
  minAscents: undefined,
  minQuality: undefined,
  moves: 'any',
  benchmark: false,
  nomatch: false,
  myProblems: false,
  doneFilter: 'all',
  projectFilter: 'all',
};

export function countActiveFilters(value: Filters): number {
  return (
    // A grade range is one filter (one chip, one tap to remove), not two.
    (value.gradeMin !== undefined || value.gradeMax !== undefined ? 1 : 0) +
    (value.minAscents !== undefined ? 1 : 0) +
    (value.minQuality !== undefined ? 1 : 0) +
    (value.moves !== undefined && value.moves !== 'any' ? 1 : 0) +
    (value.benchmark ? 1 : 0) +
    (value.nomatch ? 1 : 0) +
    (value.myProblems ? 1 : 0) +
    (value.sort !== 'popularity' ? 1 : 0) +
    (value.doneFilter !== undefined && value.doneFilter !== 'all' ? 1 : 0) +
    (value.projectFilter !== undefined && value.projectFilter !== 'all' ? 1 : 0)
  );
}

export default function FilterPanel({
  value,
  onChange,
  expanded,
  showPersonal = true,
}: FilterPanelProps) {
  const activeCount = countActiveFilters(value);

  const reset = () => onChange({ ...CLEARED_FILTERS });

  if (!expanded) return null;

  return (
    <Card
      data-testid="filter-panel"
      className="p-4 space-y-5"
    >
      {/* One "Show" row for the three on/off toggles (was three labelled
          sections). Benchmarks (A022) are angle-specific; No matching (A029)
          is a climb-level setter rule; My problems (A030): off = BoardLib +
          mine prepended with the MY badge, on = only the user's saved
          problems. The grade moved out of this panel to the always-visible
          strip on /discover (GradeQuickPicker). */}
      <div>
        <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">
          Show
        </label>
        <div className="flex flex-wrap gap-2">
          <Chip
            data-testid="filter-benchmark"
            selected={!!value.benchmark}
            onClick={() => onChange({ ...value, benchmark: !value.benchmark })}
          >
            Benchmarks only
          </Chip>
          <Chip
            data-testid="filter-nomatch"
            selected={!!value.nomatch}
            onClick={() => onChange({ ...value, nomatch: !value.nomatch })}
          >
            No matching only
          </Chip>
          {showPersonal && (
            <Chip
              data-testid="filter-my-problems"
              selected={!!value.myProblems}
              onClick={() => onChange({ ...value, myProblems: !value.myProblems })}
            >
              My problems only
            </Chip>
          )}
        </div>
      </div>

      {/* Min ascents */}
      <div>
        <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">
          Min ascents
        </label>
        <div className="flex flex-wrap gap-2">
          {ASCENT_PRESETS.map((p) => (
            <Chip
              key={p.label}
              data-testid={`filter-ascents-${p.label}`}
              selected={value.minAscents === p.value}
              onClick={() => onChange({ ...value, minAscents: p.value })}
            >
              {p.label}
            </Chip>
          ))}
        </div>
      </div>

      {/* Min quality — Aurora/Kilter uses a 0–3 quality scale (B037, verified
          against climb_stats: MAX(quality_average) = 3). 4★/5★ were dead
          filters (always zero results), so the scale caps at 3. Deselecting
          the active chip = "Any" (no explicit Any chip — toggle-off idiom). */}
      <div>
        <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">
          Min stars
        </label>
        <div className="flex flex-wrap gap-2">
          {[1, 2, 3].map((n) => {
            const active = value.minQuality === n;
            return (
              <Chip
                key={n}
                data-testid={`filter-quality-${n}`}
                selected={active}
                onClick={() => onChange({ ...value, minQuality: active ? undefined : n })}
              >
                {n}★+
              </Chip>
            );
          })}
        </div>
      </div>

      {/* Moves (A019) */}
      <div>
        <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">
          Moves
        </label>
        <div className="flex flex-wrap gap-2">
          {MOVES_OPTIONS.map((opt) => {
            const current = value.moves ?? 'any';
            return (
              <Chip
                key={opt.value}
                data-testid={`filter-moves-${opt.value}`}
                selected={current === opt.value}
                onClick={() =>
                  onChange({ ...value, moves: opt.value === 'any' ? 'any' : opt.value })
                }
              >
                {opt.label}
              </Chip>
            );
          })}
        </div>
      </div>

      {/* Sort */}
      <div>
        <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">
          Sort by
        </label>
        <div className="grid grid-cols-2 gap-2">
          {SORT_OPTIONS.map((o) => (
            <Chip
              key={o.value}
              data-testid={`filter-sort-${o.value}`}
              selected={value.sort === o.value}
              onClick={() => onChange({ ...value, sort: o.value })}
            >
              {o.label}
            </Chip>
          ))}
        </div>
      </div>

      {activeCount > 0 && (
        <button
          type="button"
          data-testid="filter-reset"
          onClick={reset}
          className="inline-flex min-h-[44px] items-center touch-manipulation text-sm font-semibold text-orange-400 hover:text-orange-300"
        >
          Clear filters
        </button>
      )}
    </Card>
  );
}
