'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@clerk/clerk-react';
import {
  getClimbDetail,
  getUserClimb,
  type ClimbDetail,
  type UserClimbDetail,
} from '@/app/lib/api';
import ClimbBoardView, { ROLE_COLORS } from '@/components/ClimbBoardView';
import ClimbBleControls from '@/components/ClimbBleControls';
import { useBle } from '@/components/BleProvider';
import GradeDisplay from '@/components/GradeDisplay';
import StarRating from '@/components/StarRating';
import BottomNav from '@/components/BottomNav';
import AuthGuard from '@/components/AuthGuard';
import PageHeader from '@/components/ui/PageHeader';
import LoadingState from '@/components/ui/LoadingState';
import LogSection from '@/components/LogSection';
import RecentLogs from '@/components/RecentLogs';
import { climbToLedCommands } from './climb-to-leds';
import { resolvePosition } from '../filtered-list-storage';

const ROLE_LABELS: Record<string, string> = {
  start: 'Start',
  middle: 'Middle',
  finish: 'Finish',
  foot_only: 'Foot',
};

// UX-006 — shared look for the sticky action-bar buttons (56pt tall).
const BAR_BTN =
  'min-h-14 touch-manipulation select-none rounded-lg text-lg font-bold transition-[background-color,border-color,transform] active:scale-[0.97] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40';

function formatAscents(count: number): string {
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`;
  return String(count);
}

export default function ClimbDetailPage() {
  return (
    <AuthGuard optional>
      <Suspense fallback={<div className="min-h-dvh bg-zinc-950" />}>
        <ClimbDetailPageInner />
      </Suspense>
    </AuthGuard>
  );
}

function ClimbDetailPageInner() {
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const searchParams = useSearchParams();
  const uuid = searchParams?.get('id') ?? '';
  const angleParam = searchParams?.get('angle');
  const angle = angleParam ? Number(angleParam) : undefined;

  const [climb, setClimb] = useState<ClimbDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // A021 — user_climb detail (state + recent_logs) for the LogSection +
  // RecentLogs components. null while loading or for unauth users.
  const [userClimb, setUserClimb] = useState<UserClimbDetail | null>(null);

  // A014: Resolve Next/Prev navigation context from the sessionStorage list
  // saved by /discover. Recomputed on every uuid change (nav updates query
  // params, not the mounted component).
  const position = useMemo(() => (uuid ? resolvePosition(uuid) : null), [uuid]);
  const hasNav = position !== null;
  const canPrev = hasNav && position.index > 0;
  const canNext = hasNav && position.index < position.list.climbIds.length - 1;

  // Flipped once the user taps Next/Prev. Stays true for the rest of the
  // session so subsequent neighbour climbs also auto-illuminate when
  // connected. ClimbBleControls debounces the actual BLE write (300ms) and
  // uses climb.uuid as the dedup key.
  const [autoSendOnNav, setAutoSendOnNav] = useState(false);

  const navigateToNeighbour = (delta: -1 | 1) => {
    if (!position) return;
    const targetIndex = position.index + delta;
    if (targetIndex < 0 || targetIndex >= position.list.climbIds.length) return;
    const nextUuid = position.list.climbIds[targetIndex];
    setAutoSendOnNav(true);
    router.push(`/discover/detail?id=${nextUuid}&angle=${position.list.angle}`);
  };

  useEffect(() => {
    if (!uuid) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    getClimbDetail(uuid, angle)
      .then((data) => {
        if (!cancelled) setClimb(data);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load climb');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [uuid, angle]);

  // A021 — fetch user_climb state alongside the climb detail. Reads
  // the angle that the page is currently viewing; if no angle param,
  // wait for the climb to load so we can use its primary stats[0].angle.
  useEffect(() => {
    // Guest mode: /api/user-climbs is login-only — a signed-out call 401s and
    // apiFetch would bounce the visitor to /sign-in. Skip it entirely.
    if (!uuid || !climb || !isSignedIn) {
      setUserClimb(null);
      return;
    }
    const resolvedAngle = angle ?? climb.stats[0]?.angle;
    if (resolvedAngle === undefined) return;
    let cancelled = false;
    getUserClimb(uuid, resolvedAngle)
      .then((data) => {
        if (!cancelled) setUserClimb(data);
      })
      .catch(() => {
        // Silent: an unauth user or a transient failure shouldn't block
        // the rest of the detail page. The LogSection itself surfaces
        // mutation errors when the user actually tries to log.
        if (!cancelled) setUserClimb(null);
      });
    return () => {
      cancelled = true;
    };
  }, [uuid, angle, climb, isSignedIn]);

  const stats = climb?.stats[0];
  const roleCounts = climb
    ? climb.holds.reduce<Record<string, number>>((acc, h) => {
        acc[h.role] = (acc[h.role] ?? 0) + 1;
        return acc;
      }, {})
    : {};
  const ledCommands = useMemo(
    () => (climb ? climbToLedCommands(climb.holds) : []),
    [climb],
  );

  // UX-006 — action bar: Light re-sends this climb (connected only; never
  // connects on its own), Log scrolls back to the log buttons above the board.
  const { status: bleStatus, sendLEDs } = useBle();
  const bleConnected = bleStatus === 'connected' || bleStatus === 'sending';
  const logRef = useRef<HTMLDivElement>(null);
  const scrollToLog = () =>
    logRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });

  return (
    <div className="min-h-dvh bg-zinc-950 text-white pb-nav">
      <PageHeader back={{ href: '/discover', label: 'Discover', testid: 'back-link' }} />

      <main className="max-w-2xl mx-auto px-4 py-4 space-y-5">
        {loading && (
          <div data-testid="detail-loading">
            <LoadingState />
          </div>
        )}

        {error && (
          <div data-testid="detail-error" className="text-center py-12 text-red-400">
            {error}
          </div>
        )}

        {climb && stats && (
          <>
            {/* Title block */}
            <div className="flex items-start gap-4">
              <GradeDisplay grade={stats.grade} size="lg" />
              <div className="flex-1 min-w-0">
                <h1 className="text-xl font-bold truncate" data-testid="climb-name">
                  {climb.name}
                </h1>
                <div className="text-sm text-zinc-400">by {climb.setter}</div>
                <div className="mt-1 flex items-center gap-3 text-sm">
                  <StarRating value={stats.quality_average} size={14} />
                  <span className="text-zinc-400">
                    {formatAscents(stats.ascensionist_count)} ascents
                  </span>
                  <span className="text-zinc-400">{stats.angle}°</span>
                </div>
                {/* A029 — setter's "no matching" rule. Deliberately loud:
                    the user must see it BEFORE getting on the wall. Own
                    line so the 360px header never wraps badly. */}
                {climb.is_nomatch && (
                  <div
                    data-testid="nomatch-badge"
                    className="mt-2 inline-flex items-center rounded-full bg-feedback-error px-3 py-1 text-xs font-bold uppercase tracking-widest text-zinc-950"
                  >
                    No matching
                  </div>
                )}
              </div>
            </div>

            {climb.description && (
              <p className="text-sm text-zinc-300 whitespace-pre-line" data-testid="climb-description">
                {climb.description}
              </p>
            )}

            {/* BLE control bar — connect + illuminate this climb on the board */}
            <ClimbBleControls
              ledCommands={ledCommands}
              climbKey={climb.uuid}
              autoSendOnKeyChange={autoSendOnNav}
            />

            {/* A021 — log section: record what the user did, plus the
                project toggle. Mounted above the board so it's reachable
                without scrolling on a phone. */}
            <div ref={logRef} className="scroll-mt-24">
              <LogSection
                climbUuid={climb.uuid}
                angle={angle ?? climb.stats[0].angle}
                detail={userClimb}
                onMutated={setUserClimb}
                signedIn={!!isSignedIn}
              />
            </div>

            {/* Board visualization — full content width (358pt on a 390pt
                phone), capped at max-w-md on tablets. The old 280px cap
                dated from the global CSS reset era (no page gutter); at
                the wall, readable holds beat a compact layout. BoardMap
                uses width:100% + aspectRatio, so the wrapper is enough. */}
            <div className="mx-auto w-full max-w-md">
              <ClimbBoardView holds={climb.holds} />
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

            {/* Other angles available */}
            {climb.stats.length > 1 && (
              <div>
                <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">
                  Other angles
                </div>
                <div className="flex flex-wrap gap-2" data-testid="other-angles">
                  {climb.stats.slice(1).map((s) => (
                    <Link
                      key={s.angle}
                      href={`/discover/detail?id=${uuid}&angle=${s.angle}`}
                      className="px-3 py-1.5 rounded-full text-sm border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-orange-500/50 hover:text-orange-400 transition-colors"
                    >
                      {s.angle}° · {s.grade.split('/')[0]}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* A021 — last N logs on this climb for the user, descending. */}
            {userClimb && (
              <RecentLogs logs={userClimb.recent_logs} limit={10} />
            )}

            {/* Actions:
                B033 (2026-06-04): the lone disabled "❤️ Favorite" row was
                removed — a single greyed-out control with no enabled sibling
                reads as "broken" rather than "coming soon" (D018). It returns
                when Favorite actually works.
                B021 (2026-05-19): "Analyze with Coach" CTA removed pending
                Coach tier production readiness. Future revert re-adds the
                Link to /upload below the Next/Prev row.
                "Light up" already lives in ClimbBleControls above. */}

            {/* A014: Next/Prev through the saved filtered list. Hidden on
                deep links (no saved list OR current uuid not in it).
                UX-004 (lite): the row is sticky just above the BottomNav, so
                "Next →" is always under the thumb — at the wall the loop is
                look → (auto) light up → Next, and scrolling past the board
                every time was the main friction. Sticky (not fixed) keeps it
                in flow: it settles at the end of the page when scrolled
                there, and it never overlaps the log buttons at the top.
                BLE is untouched — Next still only flips autoSendOnNav. */}
            {/* UX-006 — full sticky action bar (was Prev/Next only). Always
                shown: on deep links (no saved list) it carries just Log +
                Light. Sticky (not fixed) above the BottomNav, in flow. */}
            <div
              data-testid="action-bar"
              className="bottom-above-nav sticky z-20 -mx-4 flex items-center gap-2 border-t border-zinc-800 bg-zinc-950/95 px-4 py-2 backdrop-blur"
            >
              {hasNav && (
                <>
                  <button
                    type="button"
                    data-testid="list-nav-prev"
                    onClick={() => navigateToNeighbour(-1)}
                    disabled={!canPrev}
                    aria-label="Previous climb"
                    className={`${BAR_BTN} w-12 shrink-0 border border-zinc-800 bg-zinc-900 text-zinc-100 hover:border-zinc-600`}
                  >
                    ←
                  </button>
                  <span
                    data-testid="list-nav-position"
                    className="shrink-0 text-center text-xs font-semibold text-zinc-400 tabular-nums"
                  >
                    {position.index + 1}/{position.list.climbIds.length}
                  </span>
                </>
              )}
              <button
                type="button"
                data-testid="action-log"
                onClick={scrollToLog}
                className={`${BAR_BTN} border border-zinc-800 bg-zinc-900 px-3 text-base text-zinc-100 hover:border-zinc-600 ${hasNav ? 'shrink-0' : 'flex-1'}`}
              >
                ✓ Log
              </button>
              {bleConnected && (
                <button
                  type="button"
                  data-testid="action-light"
                  onClick={() => sendLEDs(ledCommands)}
                  disabled={bleStatus === 'sending' || ledCommands.length === 0}
                  aria-label="Light up this climb"
                  className={`${BAR_BTN} border border-orange-500/60 bg-zinc-900 px-3 text-orange-300 ${hasNav ? 'w-12 shrink-0' : 'flex-1'}`}
                >
                  {hasNav ? '💡' : '💡 Light up'}
                </button>
              )}
              {hasNav && (
                <button
                  type="button"
                  data-testid="list-nav-next"
                  onClick={() => navigateToNeighbour(1)}
                  disabled={!canNext}
                  aria-label="Next climb"
                  className={`${BAR_BTN} flex-1 bg-orange-500 px-3 text-zinc-950 hover:bg-orange-400`}
                >
                  Next →
                </button>
              )}
            </div>
          </>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
