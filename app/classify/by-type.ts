// HC-VERIFY — confirm the AI proposals a whole type at a time.
// Pure helpers (no React): the page shows every pending hold proposed as one
// type (board + thumbnails + LEDs on the wall), the user untags the wrong
// ones, and one tap saves the rest. Untagged holds stay unclassified and go
// to the one-by-one review.

import type { Placement } from '@/components/BoardMap';
import type { EncoderHold } from '@/lib/ble/kilter-protocol';
import ledsMap from '@/app/data/leds_12x12.json';
import { CATEGORIES, type Category } from './state';
import { SUGGESTIONS, type HoldSuggestion } from './review';

/**
 * Pending proposals grouped by proposed type, in board order (the order of
 * `holds`). Pending = has a proposal, not classified yet, not skipped.
 */
export function pendingByType(
  holds: Placement[],
  classifications: Record<number, Category>,
  skipped: number[],
  suggestions: Record<number, HoldSuggestion> = SUGGESTIONS,
): Record<Category, number[]> {
  const skippedSet = new Set(skipped);
  const out = Object.fromEntries(CATEGORIES.map((c) => [c.value, [] as number[]])) as Record<
    Category,
    number[]
  >;
  for (const h of holds) {
    const s = suggestions[h.placement_id];
    if (!s || classifications[h.placement_id] !== undefined || skippedSet.has(h.placement_id)) {
      continue;
    }
    out[s.category].push(h.placement_id);
  }
  return out;
}

/** The holds of a type that will be saved: all pending minus the untagged ones. */
export function toConfirm(pending: number[], rejected: ReadonlySet<number>): number[] {
  return pending.filter((id) => !rejected.has(id));
}

/** Toggle one hold in the untagged set (returns a new Set). */
export function toggleRejected(rejected: ReadonlySet<number>, id: number): Set<number> {
  const next = new Set(rejected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/**
 * Full-brightness LED color per type. The board LEDs only render a few bits
 * per channel, so these are saturated primaries rather than the UI fills.
 */
export const CATEGORY_LED: Record<Category, string> = {
  jug: '00FF00',
  good_crimp: '0000FF',
  crimp: '00FFFF',
  sloper: 'FF00FF',
  undercling: 'FF0000',
  pinch: 'FFFF00',
};

const LED_BY_PLACEMENT = ledsMap as Record<string, number>;

/** Light every hold of `ids` in the type's color (holds without an LED are dropped). */
export function typeLedCommands(ids: number[], category: Category): EncoderHold[] {
  const color = CATEGORY_LED[category];
  const out: EncoderHold[] = [];
  for (const id of ids) {
    const position = LED_BY_PLACEMENT[String(id)];
    if (position !== undefined) out.push({ position, color });
  }
  return out;
}
