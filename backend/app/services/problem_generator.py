"""A026 — AI Problem Generator (Remix v1). Pure, testable remix logic.

No FastAPI, no DB session here: ``remix()`` takes injected pool/hold data
and returns a freshly remixed problem. The API layer
(``app.api.generate``) builds the pool via ``climb_service`` and calls in.

Spatial constants are NOT magic numbers — they were measured on the real
BoardLib corpus in Phase 0 (``scripts/analyze_a026_corpus.py``):

  - the board sits on an 8-unit grid; same-role hand holds are dense, so a
    24-unit (3-cell) swap radius almost always yields candidates while
    staying local;
  - starts cluster low (y p95 = 80), finishes high (y plateau at 152), so
    the y-band guardrails keep ``start_y_max=88`` / ``finish_y_min=144``;
  - ``min_ascents=5`` keeps seeds to real, climbed problems while leaving
    pools in the hundreds–thousands for every sane filter combo;
  - ``min_pool_size=10`` (K) only trips on genuine extremes (e.g. V10 @70°
    with >10 moves), which is exactly the "loosen your filters" case.

Algorithm: pick a seed from the pool, then swap ≥2 hand holds with
same-role candidates drawn from the rest of the pool that sit within ε of
the seed hold and inside the role's y-band. Swaps are same-role 1:1, so the
move count is preserved by construction. Feet are inherited from the seed
unchanged.

v2 — the remix learns from the corpus instead of swapping blindly:

  - replacements are drawn **weighted by how often the pool's real climbs
    use that hold in that role** (the pool is already filtered by angle +
    grade, so this is "usage at this angle and grade");
  - seeds are weighted by sqrt(ascents) — still prefers proven climbs, but
    no longer remixes the same handful of classics — and seeds carrying the
    setter's "no matching" rule are skipped (a remix can't convey the rule);
  - every candidate is scored before it is returned: **reach** (the widest
    gap a climber must cross between hand holds — the bottleneck edge of
    the hand-hold spanning tree — may not exceed both the seed's own and
    the pool's p90), **paired starts/finishes** stay as close as the seed's
    or the pool's p90, and **grade drift** (an injected grade model's
    estimate for the remix minus its estimate for the seed) stays within
    ``max_grade_drift``. The first candidate passing all checks wins; if
    none passes, the best-scoring one is returned with
    ``checks_passed=False`` rather than failing the request.

The finish band floor is 120: on the current corpus 5% of real finishes sit
at y ≤ 120, so the old 144 floor froze those seeds' finish holds.
"""

from __future__ import annotations

import math
import random
from collections import Counter
from collections.abc import Callable
from dataclasses import dataclass

# (holds with x/y) -> estimated numeric difficulty, or None when unknown.
GradeEstimator = Callable[[list[dict]], "float | None"]

# Roles that count as "hands" (swappable). foot_only is inherited as-is.
HAND_ROLES = ("start", "middle", "finish")


@dataclass(frozen=True)
class GeneratorConfig:
    """All generator tunables in one place. Defaults derived in Phase 0."""

    min_ascents: int = 5          # pool seeds must be real climbed problems
    min_pool_size: int = 10       # K — pool guard (PoolTooSmallError below)
    sample_limit: int = 300       # pool climbs sampled for swap candidates
    swap_radius: float = 24.0     # ε — 3 grid cells (grid pitch = 8)
    start_y_max: int = 88         # start band ceiling (p95 start y = 80)
    finish_y_min: int = 120       # finish band floor (corpus finish y p5 = 120)
    swap_fraction: float = 0.25   # target swaps = max(min_swaps, ceil(frac·n))
    reseed_retries: int = 8       # distinct seeds to try before giving up
    attempts_per_seed: int = 4    # remix attempts scored per seed
    min_swaps: int = 2            # HARD CONSTRAINT — at least this many swaps
    popular_limit: int = 150      # most-climbed pool climbs always included
    max_grade_drift: float = 1.0  # |estimated remix − seed| in grade units
    reach_percentile: float = 0.9  # pool percentile for reach / pair limits


class PoolTooSmallError(Exception):
    """The candidate pool has fewer than ``min_pool_size`` climbs."""


class CannotGenerateError(Exception):
    """No seed within the retry budget could yield ``min_swaps`` valid swaps."""


def _within_band(role: str, y: int, config: GeneratorConfig) -> bool:
    """Role y-band guardrail: starts stay low, finishes stay high, middles
    are unconstrained."""
    if role == "start":
        return y <= config.start_y_max
    if role == "finish":
        return y >= config.finish_y_min
    return True


def _build_candidate_index(
    pool: list[dict],
) -> dict[str, list[tuple[int, int, int, int]]]:
    """Aggregate hand holds from the whole pool into a role-keyed spatial
    index, deduped by placement_id. Returns role -> list of
    (pid, x, y, usage) where ``usage`` is the number of pool climbs using
    that hold in that role."""
    by_role: dict[str, dict[int, tuple[int, int]]] = {r: {} for r in HAND_ROLES}
    usage: dict[str, Counter] = {r: Counter() for r in HAND_ROLES}
    for climb in pool:
        for h in climb["holds"]:
            role = h["role"]
            if role in HAND_ROLES and h.get("x") is not None and h.get("y") is not None:
                by_role[role][h["placement_id"]] = (h["x"], h["y"])
                usage[role][h["placement_id"]] += 1
    return {
        role: [(pid, xy[0], xy[1], usage[role][pid]) for pid, xy in pmap.items()]
        for role, pmap in by_role.items()
    }


def _hand_points(holds: list[dict], role: str | None = None) -> list[tuple[int, int]]:
    """x/y of the hand holds (optionally of one role) that have a position."""
    return [
        (h["x"], h["y"])
        for h in holds
        if h["role"] in HAND_ROLES
        and (role is None or h["role"] == role)
        and h.get("x") is not None
        and h.get("y") is not None
    ]


def hand_bottleneck(points: list[tuple[int, int]]) -> float:
    """Widest gap a climber must cross: the longest edge of the minimum
    spanning tree over the hand holds (Prim, O(n²) — n is ~8). Unlike a
    nearest-neighbour check this catches two tight clusters far apart."""
    n = len(points)
    if n < 2:
        return 0.0
    dist = [math.inf] * n
    dist[0] = 0.0
    used = [False] * n
    widest = 0.0
    for _ in range(n):
        i = min((j for j in range(n) if not used[j]), key=dist.__getitem__)
        used[i] = True
        widest = max(widest, dist[i])
        for j in range(n):
            if not used[j]:
                d = math.hypot(points[i][0] - points[j][0], points[i][1] - points[j][1])
                if d < dist[j]:
                    dist[j] = d
    return widest


def _pair_distance(holds: list[dict], role: str) -> float | None:
    """Distance between the two holds of a 2-hold start/finish, else None."""
    pts = _hand_points(holds, role)
    if len(pts) != 2:
        return None
    return math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1])


def _percentile(values: list[float], q: float) -> float | None:
    """Nearest-rank percentile; None for an empty list."""
    if not values:
        return None
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, max(0, math.ceil(q * len(ordered)) - 1))]


@dataclass(frozen=True)
class PoolStats:
    """Reach limits measured on the pool's real climbs."""

    bottleneck: float | None
    start_pair: float | None
    finish_pair: float | None


def _pool_stats(pool: list[dict], config: GeneratorConfig) -> PoolStats:
    q = config.reach_percentile
    bottlenecks = [
        hand_bottleneck(pts)
        for c in pool
        if len(pts := _hand_points(c["holds"])) >= 2
    ]
    pairs: dict[str, list[float]] = {"start": [], "finish": []}
    for c in pool:
        for role in pairs:
            d = _pair_distance(c["holds"], role)
            if d is not None:
                pairs[role].append(d)
    return PoolStats(
        bottleneck=_percentile(bottlenecks, q),
        start_pair=_percentile(pairs["start"], q),
        finish_pair=_percentile(pairs["finish"], q),
    )


def _score_candidate(
    seed_holds: list[dict],
    new_holds: list[dict],
    stats: PoolStats,
    config: GeneratorConfig,
    grade_model: GradeEstimator | None,
) -> tuple[bool, float | None]:
    """Return ``(geometry_ok, grade_drift)`` for a remixed candidate.

    Geometry never has to beat the seed: a limit is the larger of the seed's
    own value and the pool percentile, so a legitimately reachy seed can
    still be remixed without getting reachier."""
    eps = 1e-9
    limit = max(hand_bottleneck(_hand_points(seed_holds)), stats.bottleneck or 0.0)
    geometry_ok = hand_bottleneck(_hand_points(new_holds)) <= limit + eps
    for role, pool_limit in (("start", stats.start_pair), ("finish", stats.finish_pair)):
        new_d = _pair_distance(new_holds, role)
        if new_d is None:
            continue
        seed_d = _pair_distance(seed_holds, role) or 0.0
        if new_d > max(seed_d, pool_limit or 0.0) + eps:
            geometry_ok = False

    drift: float | None = None
    if grade_model is not None:
        before, after = grade_model(seed_holds), grade_model(new_holds)
        if before is not None and after is not None:
            drift = after - before
    return geometry_ok, drift


def _weighted_seed_order(
    pool: list[dict], rng: random.Random, k: int
) -> list[dict]:
    """Return up to ``k`` distinct seeds, sampled without replacement and
    weighted by sqrt(ascensionist_count): proven climbs are still preferred
    seeds, but the square root keeps a few classics from dominating every
    roll. Climbs with the setter's "no matching" rule are never seeds."""
    pool = [c for c in pool if not c.get("is_nomatch")]
    remaining = list(range(len(pool)))
    weights = [
        math.sqrt(max(1, pool[i].get("ascensionist_count") or 1))
        for i in range(len(pool))
    ]
    chosen: list[dict] = []
    for _ in range(min(k, len(pool))):
        total = sum(weights[i] for i in remaining)
        r = rng.uniform(0, total)
        upto = 0.0
        for idx_pos, i in enumerate(remaining):
            upto += weights[i]
            if upto >= r:
                chosen.append(pool[i])
                remaining.pop(idx_pos)
                break
    return chosen


def _pick_replacement(
    hold: dict,
    candidates: dict[str, list[tuple[int, int, int, int]]],
    current_pids: set[int],
    config: GeneratorConfig,
    rng: random.Random,
) -> tuple[int, int, int] | None:
    """Find a same-role replacement within ε and inside the role's y-band,
    not already present in the problem, drawn weighted by how many pool
    climbs use it in that role. Returns (pid, x, y) or None."""
    role = hold["role"]
    hx, hy = hold.get("x"), hold.get("y")
    if hx is None or hy is None:
        return None
    options = []
    weights = []
    for pid, x, y, usage in candidates.get(role, []):
        if pid in current_pids or pid == hold["placement_id"]:
            continue
        if not _within_band(role, y, config):
            continue
        dist = math.hypot(hx - x, hy - y)
        if 0 < dist <= config.swap_radius:
            options.append((pid, x, y))
            weights.append(usage)
    if not options:
        return None
    return rng.choices(options, weights=weights, k=1)[0]


def _try_remix(
    seed: dict,
    candidates: dict[str, list[tuple[int, int, int, int]]],
    config: GeneratorConfig,
    rng: random.Random,
) -> tuple[list[dict], int] | None:
    """Attempt to remix one seed. Returns ``(holds with x/y, swapped)`` on
    success (≥ min_swaps achieved) or None to signal a re-seed."""
    seed_holds = seed["holds"]
    hand_idxs = [i for i, h in enumerate(seed_holds) if h["role"] in HAND_ROLES]
    if not hand_idxs:
        return None

    target = max(config.min_swaps, math.ceil(config.swap_fraction * len(hand_idxs)))
    order = hand_idxs[:]
    rng.shuffle(order)

    new_holds = [dict(h) for h in seed_holds]
    current_pids = {h["placement_id"] for h in seed_holds}
    swapped = 0

    for i in order:
        if swapped >= target:
            break
        hold = new_holds[i]
        repl = _pick_replacement(hold, candidates, current_pids, config, rng)
        if repl is None:
            continue
        pid, x, y = repl
        current_pids.discard(hold["placement_id"])
        current_pids.add(pid)
        new_holds[i] = {
            "placement_id": pid,
            "role": hold["role"],
            "x": x,
            "y": y,
        }
        swapped += 1

    if swapped < config.min_swaps:
        return None

    # Light validation (v1) — defensive asserts; the construction already
    # guarantees these, but a regression should fail loudly, not silently.
    pids = [h["placement_id"] for h in new_holds]
    assert len(pids) == len(set(pids)), "duplicate placement_id after swap"
    assert Counter(h["role"] for h in new_holds) == Counter(
        h["role"] for h in seed_holds
    ), "role multiset changed — move count not preserved"

    return new_holds, swapped


def remix(
    pool: list[dict],
    config: GeneratorConfig | None = None,
    rng: random.Random | None = None,
    grade_model: GradeEstimator | None = None,
) -> dict:
    """Remix a fresh problem from a pool of real climbs.

    Args:
        pool: list of climbs, each ``{uuid, ascensionist_count, holds}``
              (optionally ``is_nomatch``) where ``holds`` is
              ``[{placement_id, role, x, y}, ...]``.
        config: tunables (defaults from Phase 0).
        rng: injectable ``random.Random`` (seed it in tests for determinism;
             omit in prod so each re-roll differs).
        grade_model: optional estimator of a hold list's numeric difficulty
             (``grade_model_service``); without it the grade-drift check is
             skipped and ``grade_drift`` is None.

    Returns:
        ``{holds: [{placement_id, role}], seed_uuid, swapped_count,
        grade_drift, checks_passed}``. The API layer wraps this with
        ``meta.filters``.

    Raises:
        PoolTooSmallError: pool smaller than ``min_pool_size``.
        CannotGenerateError: no seed in the retry budget reached min_swaps.
    """
    config = config or GeneratorConfig()
    rng = rng or random.Random()

    if len(pool) < config.min_pool_size:
        raise PoolTooSmallError(
            f"pool has {len(pool)} climbs, need at least {config.min_pool_size}"
        )

    candidates = _build_candidate_index(pool)
    stats = _pool_stats(pool, config)

    def _result(seed: dict, holds: list[dict], swapped: int,
                drift: float | None, passed: bool) -> dict:
        return {
            "holds": [
                {"placement_id": h["placement_id"], "role": h["role"]}
                for h in holds
            ],
            "seed_uuid": seed["uuid"],
            "swapped_count": swapped,
            "grade_drift": drift,
            "checks_passed": passed,
        }

    # Best candidate that failed a check: geometry first, then least drift.
    fallback: tuple[tuple[bool, float], dict] | None = None
    for seed in _weighted_seed_order(pool, rng, config.reseed_retries):
        for _ in range(config.attempts_per_seed):
            attempt = _try_remix(seed, candidates, config, rng)
            if attempt is None:
                break  # this seed can't reach min_swaps — re-seed
            holds, swapped = attempt
            geometry_ok, drift = _score_candidate(
                seed["holds"], holds, stats, config, grade_model
            )
            grade_ok = drift is None or abs(drift) <= config.max_grade_drift
            if geometry_ok and grade_ok:
                return _result(seed, holds, swapped, drift, True)
            rank = (not geometry_ok, abs(drift or 0.0))
            if fallback is None or rank < fallback[0]:
                fallback = (rank, _result(seed, holds, swapped, drift, False))

    if fallback is not None:
        return fallback[1]

    raise CannotGenerateError(
        f"no seed yielded {config.min_swaps} valid swaps within "
        f"{config.reseed_retries} retries"
    )
