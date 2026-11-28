'use client';

// A026 — AI Problem Generator (Remix v1). Set sensible Discovery filters
// (angle / grade range / moves), generate a remixed problem from the
// matching pool, render it on the board, and light it up over BLE. Ephemeral
// — nothing is saved; "Generate again" re-rolls. Capacitor-safe: query-param
// route (no dynamic segments), static data imported.
// Guest mode: usable signed-out (generate + light up); only Save needs an
// account — a signed-out Save shows the inline sign-in prompt and the current
// generation is kept across the trip to /sign-in (pending-storage.ts).

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@clerk/clerk-react';
import {
  generateProblem,
  proposeName,
  saveMyClimb,
  ApiError,
  type GenerateResponse,
  type HoldPosition,
  type MovesFilter,
} from '@/app/lib/api';
import { saveCreateDraft } from '../create/draft-storage';
import { savePendingGeneration, takePendingGeneration } from './pending-storage';
import SignInPrompt from '@/components/SignInPrompt';
import ProblemFeedback from '@/components/ProblemFeedback';
import { GRADES, gradeLabelForDifficulty } from '@/app/lib/grades';
import AuthGuard from '@/components/AuthGuard';
import BottomNav from '@/components/BottomNav';
import PageHeader from '@/components/ui/PageHeader';
import Card from '@/components/ui/Card';
import Chip from '@/components/ui/Chip';
import Button from '@/components/ui/Button';
import ClimbBoardView, { ROLE_COLORS } from '@/components/ClimbBoardView';
import ClimbBleControls from '@/components/ClimbBleControls';
import {
  climbToLedCommands,
  ROLE_STRING_TO_ID,
} from '../discover/detail/climb-to-leds';

const ANGLES = [20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70];
const DEFAULT_ANGLE = 40;

const MOVES_OPTIONS: Array<{ label: string; value: MovesFilter }> = [
  { label: 'Any', value: 'any' },
  { label: '≤5', value: 'le5' },
  { label: '6–7', value: '6-7' },
  { label: '8–10', value: '8-10' },
  { label: '>10', value: 'gt10' },
];

// Grip-type filtering is reserved in the API (grip_types) but has no UI until
// canonical hold classification (HC-7) lands.

const ROLE_LABELS: Record<string, string> = {
  start: 'Start',
  middle: 'Middle',
  finish: 'Finish',
  foot_only: 'Foot',
};

// Sensible default band: 6a/V3 → 6c/V5 (intermediate target).
const DEFAULT_GRADE_MIN = 16;
const DEFAULT_GRADE_MAX = 20;

// A031 — client-side fallback names when /propose-name itself errors.
// Tiny on purpose; the server has the richer corpus + the Gemini path.
const FALLBACK_ADJECTIVES = ['Sneaky', 'Crimpy', 'Spicy', 'Pumpy', 'Rowdy', 'Velvet'];
const FALLBACK_NOUNS = ['Gaston', 'Deadpoint', 'Crux', 'Kneebar', 'Mantle', 'Traverse'];

function localFallbackName(): string {
  const a = FALLBACK_ADJECTIVES[Math.floor(Math.random() * FALLBACK_ADJECTIVES.length)];
  const n = FALLBACK_NOUNS[Math.floor(Math.random() * FALLBACK_NOUNS.length)];
  return `${a} ${n}`;
}

export default function GeneratePage() {
  return (
    <AuthGuard optional>
      <GeneratePageInner />
    </AuthGuard>
  );
}

function GeneratePageInner() {
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const [angle, setAngle] = useState(DEFAULT_ANGLE);
  const [gradeMin, setGradeMin] = useState(DEFAULT_GRADE_MIN);
  const [gradeMax, setGradeMax] = useState(DEFAULT_GRADE_MAX);
  const [moves, setMoves] = useState<MovesFilter>('any');
  // UX-005: after the first successful generate the filter card collapses
  // to a one-line summary + "Generate again", so the board (the thing you
  // actually look at from the mat) sits near the top. "Edit" re-opens it.
  const [filtersOpen, setFiltersOpen] = useState(true);

  const [result, setResult] = useState<GenerateResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bumped on every successful generation so ClimbBleControls re-illuminates
  // the new problem (debounced) when the board is connected.
  const [genCount, setGenCount] = useState(0);

  // A030 — one-tap save. savedGen remembers which generation is already
  // saved (dedupe: re-tapping Save on the same problem is a no-op), the
  // toast is non-blocking and the generate loop stays untouched.
  const [saving, setSaving] = useState(false);
  const [savedGen, setSavedGen] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // A031 — name-on-generate. The board NEVER waits for the name: the name
  // request fires in parallel and fades in. genRef is the stale guard —
  // rapid re-rolls discard any response that isn't for the latest gen.
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [nameLoading, setNameLoading] = useState(false);
  const genRef = useRef(0);
  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  // Guest mode — a signed-out Save shows this prompt instead of calling the
  // (login-only) API.
  const [signInPrompt, setSignInPrompt] = useState(false);

  // Guest mode — back from /sign-in: restore the generation the user wanted
  // to save, so "Save as is" is one tap away again.
  useEffect(() => {
    const pending = takePendingGeneration();
    if (!pending) return;
    setResult(pending.result);
    setFiltersOpen(false);
    setAngle(pending.result.meta.filters.angle);
    const gen = genRef.current + 1;
    genRef.current = gen;
    setGenCount(gen);
    setSavedGen(null);
    setDisplayName(pending.name ?? localFallbackName());
    setNameLoading(false);
  }, []);

  const gradeInvalid = gradeMin > gradeMax;

  // GEN-2 — the grade model's estimate for this remix ("6b+/V4"), when the
  // angle has enough data for one.
  const estimatedGrade = gradeLabelForDifficulty(result?.meta.estimated_difficulty);
  // The drift caveat only stays when the server could not vouch for the
  // result: no estimate, or the reach / grade checks did not pass.
  const showDriftCaveat = !estimatedGrade || result?.meta.checks_passed === false;

  const handleGenerate = async () => {
    if (gradeInvalid) return;
    setLoading(true);
    setError(null);
    try {
      const res = await generateProblem({
        angle,
        grade_min: gradeMin,
        grade_max: gradeMax,
        moves,
      });
      setResult(res);
      setFiltersOpen(false);
      const gen = genRef.current + 1;
      genRef.current = gen;
      setGenCount(gen);
      setSavedGen(null); // fresh generation → saveable again
      setSignInPrompt(false);

      // A031 — fire the name request in parallel (board already rendered).
      // Guest mode: /propose-name is login-only (a 401 would bounce the user
      // to /sign-in), so signed-out generations get a local name.
      if (!isSignedIn) {
        setDisplayName(localFallbackName());
        setNameLoading(false);
        return;
      }
      setDisplayName(null);
      setNameLoading(true);
      const midDifficulty = Math.round((gradeMin + gradeMax) / 2);
      const gradeHint = GRADES.find((g) => g.difficulty === midDifficulty);
      proposeName({
        angle,
        grade: gradeHint ? `${gradeHint.font}/${gradeHint.v}` : undefined,
      })
        .then((r) => {
          if (genRef.current !== gen) return; // stale — a newer roll exists
          setDisplayName(r.name);
          setNameLoading(false);
        })
        .catch(() => {
          if (genRef.current !== gen) return;
          setDisplayName(localFallbackName());
          setNameLoading(false);
        });
    } catch (e) {
      // 422 carries the "loosen your filters" message from the backend.
      if (e instanceof ApiError) setError(e.message);
      else setError(e instanceof Error ? e.message : 'Generation failed');
    } finally {
      setLoading(false);
    }
  };

  // Generated holds carry only placement_id + role; ClimbBoardView and
  // climbToLedCommands look up positions / LEDs from static data, so the
  // x/y/set_id are unused here (nulled to satisfy the HoldPosition type).
  const holdsForView: HoldPosition[] = useMemo(
    () =>
      (result?.holds ?? []).map((h) => ({
        placement_id: h.placement_id,
        role: h.role,
        x: null,
        y: null,
        set_id: null,
      })),
    [result],
  );

  const ledCommands = useMemo(
    () => climbToLedCommands(holdsForView),
    [holdsForView],
  );

  // A030 — one tap, optimistic, never blocks the loop. The frames string
  // is the exact BoardLib encoding rebuilt from the generated holds.
  const handleSave = async () => {
    if (!result || saving || savedGen === genCount) return;
    if (!isSignedIn) {
      savePendingGeneration(result, displayName);
      setSignInPrompt(true);
      return;
    }
    setSaving(true);
    try {
      const frames = result.holds
        .map((h) => `p${h.placement_id}r${ROLE_STRING_TO_ID[h.role]}`)
        .join('');
      const saved = await saveMyClimb({
        frames,
        angle: result.meta.filters.angle,
        seed_climb_uuid: result.meta.seed_uuid,
        // A031 — persist the name the user is LOOKING at; when it hasn't
        // resolved yet, the server names it (v1 behavior).
        ...(displayName ? { name: displayName } : {}),
        // Save the grade the user is looking at (the estimate for THIS
        // remix); without one the server falls back to the seed's grade.
        ...(estimatedGrade ? { grade: estimatedGrade } : {}),
        ...(result.meta.generation_id
          ? { generation_id: result.meta.generation_id }
          : {}),
      });
      setSavedGen(genCount);
      setToast(`Saved as “${saved.name}”`);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(null), 5000);
    } catch (e) {
      setToast(e instanceof ApiError ? `Save failed: ${e.message}` : 'Save failed');
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(null), 5000);
    } finally {
      setSaving(false);
    }
  };

  // A031 — hand the current generation to the hold editor (sessionStorage,
  // not query string: frames can be long).
  const handleEdit = () => {
    if (!result) return;
    saveCreateDraft({
      mode: 'new',
      name: displayName ?? '',
      // Prefill the estimate for this remix; the editor can change it (and
      // with none the server prefills from the seed).
      grade: estimatedGrade,
      angle: result.meta.filters.angle,
      holds: result.holds.map((h) => ({
        placement_id: h.placement_id,
        role: h.role,
      })),
      seed_climb_uuid: result.meta.seed_uuid,
      generation_id: result.meta.generation_id ?? null,
    });
    router.push('/create');
  };

  // A031 — blank-board entry point.
  const handleStartBlank = () => {
    saveCreateDraft({
      mode: 'new',
      name: '',
      grade: null,
      angle,
      holds: [],
    });
    router.push('/create');
  };

  const gradeLabel = (difficulty: number) =>
    GRADES.find((g) => g.difficulty === difficulty)?.font ?? String(difficulty);
  const movesLabel = MOVES_OPTIONS.find((o) => o.value === moves)?.label ?? 'Any';
  const filterSummary = `${angle}° · ${gradeLabel(gradeMin)}–${gradeLabel(gradeMax)} · ${
    moves === 'any' ? 'any moves' : `${movesLabel} moves`
  }`;
  const showFilters = filtersOpen || !result;

  const roleCounts = holdsForView.reduce<Record<string, number>>((acc, h) => {
    acc[h.role] = (acc[h.role] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="min-h-dvh bg-zinc-950 text-white pb-nav">
      <PageHeader back={{ href: '/', label: 'Home', testid: 'back-link' }} title="AI Create" />

      <main className="max-w-2xl mx-auto px-4 py-4 space-y-5">
        {/* ── Filters ───────────────────────────────────────────────── */}
        <Card className="p-4 space-y-5" data-testid="generate-filters">
          {showFilters ? (
            <>
            {/* Angle */}
            <div>
              <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">
                Angle
              </label>
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" data-testid="angle-selector">
                {ANGLES.map((a) => (
                  <Chip
                    key={a}
                    data-testid={`angle-${a}`}
                    selected={angle === a}
                    onClick={() => setAngle(a)}
                    className="shrink-0"
                  >
                    {a}°
                  </Chip>
                ))}
              </div>
            </div>

            {/* Grade range */}
            <div>
              <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">
                Grade range
              </label>
              <div className="grid grid-cols-2 gap-2">
                <select
                  data-testid="grade-min"
                  value={gradeMin}
                  onChange={(e) => setGradeMin(Number(e.target.value))}
                  className="min-h-[48px] bg-zinc-800 border border-zinc-700 rounded px-2 py-2 text-base text-white"
                >
                  {GRADES.map((g) => (
                    <option key={g.difficulty} value={g.difficulty}>
                      {g.font} / {g.v}
                    </option>
                  ))}
                </select>
                <select
                  data-testid="grade-max"
                  value={gradeMax}
                  onChange={(e) => setGradeMax(Number(e.target.value))}
                  className="min-h-[48px] bg-zinc-800 border border-zinc-700 rounded px-2 py-2 text-base text-white"
                >
                  {GRADES.map((g) => (
                    <option key={g.difficulty} value={g.difficulty}>
                      {g.font} / {g.v}
                    </option>
                  ))}
                </select>
              </div>
              {gradeInvalid && (
                <p data-testid="grade-invalid" className="mt-2 text-xs text-red-400">
                  Min grade must be ≤ max grade.
                </p>
              )}
            </div>

            {/* Moves */}
            <div>
              <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">
                Moves
              </label>
              <div className="flex flex-wrap gap-2">
                {MOVES_OPTIONS.map((opt) => (
                  <Chip
                    key={opt.value}
                    data-testid={`moves-${opt.value}`}
                    selected={moves === opt.value}
                    onClick={() => setMoves(opt.value)}
                  >
                    {opt.label}
                  </Chip>
                ))}
              </div>
            </div>
            </>
          ) : (
            <div className="flex items-center gap-3" data-testid="filter-summary">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                  Filters
                </div>
                <div className="truncate text-base font-semibold text-zinc-100">
                  {filterSummary}
                </div>
              </div>
              <Chip data-testid="edit-filters-btn" onClick={() => setFiltersOpen(true)} className="shrink-0">
                Edit
              </Chip>
            </div>
          )}

          <Button
            variant="primary"
            size="lg"
            className="w-full"
            data-testid="generate-btn"
            onClick={handleGenerate}
            loading={loading}
            disabled={gradeInvalid}
          >
            {result ? 'Generate again' : 'Generate'}
          </Button>

          {/* A031 — second creation path: paint a problem from scratch.
              Hidden while the filter card is collapsed (UX-005). */}
          {showFilters && (
            <Button
              variant="secondary"
              size="lg"
              className="w-full"
              data-testid="start-blank-btn"
              onClick={handleStartBlank}
            >
              Start from blank
            </Button>
          )}

          {error && (
            <p data-testid="generate-error" className="text-sm text-red-400 text-center">
              {error}
            </p>
          )}
        </Card>

        {/* ── Result ────────────────────────────────────────────────── */}
        {result && (
          <div data-testid="generate-result" className="space-y-5">
            {/* A031 — name-on-generate: big display name above the board,
                shimmer while the (parallel) request resolves. The board
                itself renders immediately. */}
            <div className="text-center min-h-[2.25rem]" aria-live="polite">
              {displayName ? (
                <h2
                  data-testid="generated-name"
                  className="text-2xl font-bold text-orange-400"
                >
                  {displayName}
                </h2>
              ) : nameLoading ? (
                <div
                  data-testid="generated-name-skeleton"
                  className="mx-auto h-8 w-48 rounded bg-zinc-800 animate-pulse"
                />
              ) : null}
              {estimatedGrade && (
                <p
                  data-testid="estimated-grade"
                  className="mt-1 text-sm font-semibold text-zinc-300"
                  aria-label={`Estimated grade ${estimatedGrade}`}
                  title="Estimated from the holds — not a consensus grade"
                >
                  ≈ {estimatedGrade}
                </p>
              )}
            </div>

            {/* A030/A031 — Save as is keeps the one-tap loop; Edit opens
                the hold editor pre-loaded with this generation. */}
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="lg"
                className="flex-1"
                data-testid="save-btn"
                onClick={handleSave}
                loading={saving}
                disabled={savedGen === genCount}
              >
                {savedGen === genCount ? 'Saved ✓' : 'Save as is'}
              </Button>
              <Button
                variant="secondary"
                size="lg"
                className="flex-1"
                data-testid="edit-btn"
                onClick={handleEdit}
              >
                Edit
              </Button>
            </div>

            {signInPrompt && !isSignedIn && (
              <SignInPrompt
                testid="generate-sign-in"
                message="Sign in to save this problem to My Problems. It will still be here when you come back."
                onDismiss={() => setSignInPrompt(false)}
              />
            )}

            {/* Feedback on this roll — anonymous, so guests rate too. Keyed
                by the roll so every new generation starts blank. */}
            {result.meta.generation_id && (
              <ProblemFeedback
                key={result.meta.generation_id}
                generationId={result.meta.generation_id}
              />
            )}

            {/* BLE — light up the generated problem. genCount drives the
                auto-send on re-roll when the board is connected. */}
            <ClimbBleControls
              ledCommands={ledCommands}
              climbKey={String(genCount)}
              autoSendOnKeyChange
            />

            <div className="mx-auto w-full max-w-md">
              <ClimbBoardView holds={holdsForView} />
            </div>

            {/* Role legend */}
            <div className="flex flex-wrap gap-3 text-xs">
              {Object.entries(ROLE_LABELS).map(([role, label]) => (
                <div key={role} className="flex items-center gap-1.5">
                  <span
                    className="inline-block w-3 h-3 rounded-full"
                    style={{ backgroundColor: ROLE_COLORS[role] }}
                  />
                  <span className="text-zinc-300">
                    {label}
                    {roleCounts[role] ? ` (${roleCounts[role]})` : ''}
                  </span>
                </div>
              ))}
            </div>

            <p data-testid="generate-note" className="text-xs text-zinc-500 text-center">
              {showDriftCaveat
                ? 'Freshly remixed from real climbs. This one may feel harder or easier than the grade you picked.'
                : 'Freshly remixed from real climbs. The grade is an estimate — tell us how it feels.'}
            </p>
          </div>
        )}

        {/* A030 — entry point to the saved list. */}
        <Link
          href="/my-problems"
          data-testid="my-problems-link"
          className="block text-center text-sm text-orange-400 hover:text-orange-300 py-2"
        >
          My Problems →
        </Link>
      </main>

      {/* A030 — non-blocking save toast (auto-hides). */}
      {toast && (
        <div
          data-testid="save-toast"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] rounded-full bg-zinc-800 border border-zinc-700 px-4 py-2 text-sm text-white shadow-lg"
        >
          {toast}{' '}
          <Link href="/my-problems" className="text-orange-400 font-semibold">
            View
          </Link>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
