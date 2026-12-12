'use client';

// HC-VERIFY — "Confirm by type" panel. Presentational: the page owns the
// state (chosen type, untagged holds) and the save; this renders the type
// picker, the hold grid for one type and the confirm button.

import { getHoldImageUrl } from '@/components/BoardMap';
import ClimbBleControls from '@/components/ClimbBleControls';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import { CATEGORIES, CATEGORY_FILL, type Category } from './state';
import { SUGGESTIONS } from './review';
import { toConfirm, typeLedCommands } from './by-type';

interface TypeReviewPanelProps {
  pending: Record<Category, number[]>;
  /** null = type picker. */
  category: Category | null;
  rejected: ReadonlySet<number>;
  /** Holds untagged in earlier types, waiting for the one-by-one review. */
  untagged: number[];
  saving: boolean;
  onPickType: (category: Category) => void;
  onBack: () => void;
  onClose: () => void;
  onToggle: (placementId: number) => void;
  onConfirm: () => void;
  onReviewUntagged: () => void;
}

const labelOf = (c: Category) => CATEGORIES.find((x) => x.value === c)?.label ?? c;

export default function TypeReviewPanel({
  pending,
  category,
  rejected,
  untagged,
  saving,
  onPickType,
  onBack,
  onClose,
  onToggle,
  onConfirm,
  onReviewUntagged,
}: TypeReviewPanelProps) {
  const ids = category ? pending[category] : [];
  const confirmIds = toConfirm(ids, rejected);
  const ledKey = category ? `${category}:${confirmIds.join(',')}` : undefined;

  return (
    <Card data-testid="type-review-panel" className="border-orange-500/60 p-4 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {category && (
            <button
              data-testid="type-back"
              onClick={onBack}
              className="text-sm text-zinc-400 hover:text-zinc-100 min-h-11 -my-2"
            >
              ← All types
            </button>
          )}
          <h2 className="font-semibold text-lg">
            {category ? `${labelOf(category)} — ${ids.length} proposed` : 'Confirm by type'}
          </h2>
        </div>
        <button
          onClick={onClose}
          className="text-zinc-400 hover:text-zinc-100 text-2xl leading-none min-h-11 min-w-11"
          aria-label="Close confirm by type"
        >
          ×
        </button>
      </div>

      {category === null ? (
        <>
          <p className="text-sm text-zinc-400">
            Pick a type to see every hold proposed as that type — here, on the board and lit on
            the wall. Untag the wrong ones, then confirm the rest in one tap.
          </p>
          <div className="grid grid-cols-2 gap-2" data-testid="type-picker">
            {CATEGORIES.map((c) => {
              const n = pending[c.value].length;
              return (
                <button
                  key={c.value}
                  data-testid={`type-pick-${c.value}`}
                  onClick={() => onPickType(c.value)}
                  disabled={n === 0}
                  className="min-h-14 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-left transition active:scale-[0.98] touch-manipulation select-none disabled:opacity-40"
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="inline-block w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: c.fill }}
                    />
                    <span className="font-semibold">{c.label}</span>
                  </span>
                  <span className="text-xs text-zinc-400">
                    {n === 0 ? 'nothing to check' : `${n} to check`}
                  </span>
                </button>
              );
            })}
          </div>
          {untagged.length > 0 && (
            <Button variant="secondary" data-testid="btn-review-untagged" onClick={onReviewUntagged}>
              Review the {untagged.length} you untagged, one by one
            </Button>
          )}
        </>
      ) : (
        <>
          <p className="text-sm text-zinc-400">
            Tap every hold that is <strong>not</strong> a {labelOf(category).toLowerCase()} (here
            or on the board). The rest is saved as {labelOf(category)}. <span aria-hidden>?</span>{' '}
            marks a rough guess.
          </p>

          <ClimbBleControls
            ledCommands={typeLedCommands(confirmIds, category)}
            climbKey={ledKey}
            autoSendOnKeyChange
          />

          <div className="grid grid-cols-4 sm:grid-cols-5 gap-2" data-testid="type-grid">
            {ids.map((id) => {
              const off = rejected.has(id);
              const rough = SUGGESTIONS[id]?.confidence === 'low';
              return (
                <button
                  key={id}
                  data-testid={`type-tile-${id}`}
                  aria-pressed={off}
                  aria-label={`Hold ${id}${off ? ` — not a ${labelOf(category)}` : ''}`}
                  title={SUGGESTIONS[id]?.why}
                  onClick={() => onToggle(id)}
                  className={`relative rounded-lg border-2 overflow-hidden bg-zinc-800 transition active:scale-95 touch-manipulation select-none ${
                    off ? 'border-red-500' : 'border-transparent'
                  }`}
                  style={off ? undefined : { borderColor: CATEGORY_FILL[category] }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getHoldImageUrl(id)}
                    alt=""
                    loading="lazy"
                    className={`w-full aspect-square object-contain ${off ? 'opacity-30' : ''}`}
                  />
                  <span className="absolute bottom-0 inset-x-0 bg-black/60 text-[10px] text-zinc-200 text-center leading-4">
                    #{id}
                  </span>
                  {rough && !off && (
                    <span className="absolute top-0.5 right-1 text-xs font-bold text-amber-300">?</span>
                  )}
                  {off && (
                    <span className="absolute inset-0 flex items-center justify-center text-3xl font-bold text-red-400">
                      ✗
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="sticky bottom-24 space-y-1 bg-zinc-950/90 pt-2">
            <button
              data-testid="btn-type-confirm"
              onClick={onConfirm}
              disabled={confirmIds.length === 0 || saving}
              className="min-h-14 w-full rounded-lg text-base font-bold text-white transition active:scale-[0.98] touch-manipulation select-none disabled:opacity-40"
              style={{ backgroundColor: CATEGORY_FILL[category] }}
            >
              {saving ? 'Saving…' : `✓ Confirm ${confirmIds.length} as ${labelOf(category)}`}
            </button>
            {rejected.size > 0 && (
              <p className="text-xs text-zinc-400 text-center" data-testid="type-untagged-note">
                {rejected.size} untagged — you&apos;ll pick their type one by one.
              </p>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
