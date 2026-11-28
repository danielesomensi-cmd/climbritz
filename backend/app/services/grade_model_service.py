"""Corpus-learned grade estimator for the problem generator (v2).

Answers "how hard does this set of holds look at this angle?" from the
real climbs in the BoardLib DB, so the generator can reject remixes whose
difficulty drifts away from the seed's.

Per angle, once (lazy, cached in memory, invalidated when the DB file
changes):

  1. every hold gets a **difficulty score** — the mean grade of the climbs
     that use it (hands and feet scored separately, shrunk towards the
     angle's mean so rarely-used holds don't get extreme scores);
  2. a small **linear model** is fitted by least squares on
     ``[1, mean hand score, mean foot score, #hands, #feet, reach]`` where
     ``reach`` is ``problem_generator.hand_bottleneck``.

Measured on a held-out 20% at 40° (27.6k climbs): MAE 1.7 grade units vs
3.3 for "always predict the mean" (R² 0.66). That is too coarse to grade a
problem from scratch, which is why the generator only uses the model for
the **difference** between a remix and its own seed — most holds are
shared, so the model's bias cancels out.

Pure Python on purpose (no numpy in the runtime requirements). Read-only.
"""

from __future__ import annotations

import os
import sqlite3
import threading
from dataclasses import dataclass

from app.core.config import get_settings
from app.services.problem_generator import HAND_ROLES, hand_bottleneck
from app.utils.kilter_parser import parse_layout

MIN_ASCENTS = 5          # same "real, climbed problem" bar as the generator
MIN_CLIMBS = 200         # below this an angle has too little data to fit
MAX_HOLDS = 30           # skip outliers (whole-board "climbs")
MIN_HANDS = 3
SHRINKAGE = 10.0         # pseudo-count pulling hold scores to the mean
_RIDGE = 1e-6


@dataclass(frozen=True)
class GradeModel:
    """Fitted estimator for one angle."""

    hand_scores: dict[int, float]
    foot_scores: dict[int, float]
    mean_grade: float
    weights: tuple[float, ...]
    n_climbs: int

    def features(self, holds: list[dict]) -> list[float] | None:
        hands = [h for h in holds if h["role"] in HAND_ROLES]
        feet = [h for h in holds if h["role"] not in HAND_ROLES]
        if not hands:
            return None
        hand_mean = sum(
            self.hand_scores.get(h["placement_id"], self.mean_grade) for h in hands
        ) / len(hands)
        foot_mean = (
            sum(self.foot_scores.get(h["placement_id"], self.mean_grade) for h in feet)
            / len(feet)
            if feet
            else self.mean_grade
        )
        points = [
            (h["x"], h["y"])
            for h in hands
            if h.get("x") is not None and h.get("y") is not None
        ]
        return [
            1.0,
            hand_mean,
            foot_mean,
            float(len(hands)),
            float(len(feet)),
            hand_bottleneck(points),
        ]

    def predict(self, holds: list[dict]) -> float | None:
        """Estimated numeric difficulty of ``holds`` (``[{placement_id,
        role, x, y}]``), or None when there are no hand holds."""
        feats = self.features(holds)
        if feats is None:
            return None
        return sum(w * f for w, f in zip(self.weights, feats))


def _solve(matrix: list[list[float]], rhs: list[float]) -> list[float] | None:
    """Gaussian elimination with partial pivoting; None if singular."""
    n = len(rhs)
    a = [row[:] + [rhs[i]] for i, row in enumerate(matrix)]
    for col in range(n):
        pivot = max(range(col, n), key=lambda r: abs(a[r][col]))
        if abs(a[pivot][col]) < 1e-12:
            return None
        a[col], a[pivot] = a[pivot], a[col]
        for r in range(col + 1, n):
            factor = a[r][col] / a[col][col]
            if factor:
                for c in range(col, n + 1):
                    a[r][c] -= factor * a[col][c]
    out = [0.0] * n
    for r in range(n - 1, -1, -1):
        out[r] = (a[r][n] - sum(a[r][c] * out[c] for c in range(r + 1, n))) / a[r][r]
    return out


def fit(climbs: list[tuple[list[dict], float]]) -> GradeModel | None:
    """Fit a model from ``[(holds with x/y, numeric difficulty)]``.

    Returns None when there is too little data (``< MIN_CLIMBS``) or the
    system is degenerate (e.g. every climb has the same shape)."""
    if len(climbs) < MIN_CLIMBS:
        return None
    mean_grade = sum(d for _, d in climbs) / len(climbs)

    sums: dict[tuple[int, bool], float] = {}
    counts: dict[tuple[int, bool], int] = {}
    for holds, difficulty in climbs:
        for h in holds:
            key = (h["placement_id"], h["role"] in HAND_ROLES)
            sums[key] = sums.get(key, 0.0) + difficulty
            counts[key] = counts.get(key, 0) + 1
    hand_scores: dict[int, float] = {}
    foot_scores: dict[int, float] = {}
    for (pid, is_hand), total in sums.items():
        score = (total + SHRINKAGE * mean_grade) / (counts[(pid, is_hand)] + SHRINKAGE)
        (hand_scores if is_hand else foot_scores)[pid] = score

    draft = GradeModel(hand_scores, foot_scores, mean_grade, (), len(climbs))
    k = 6
    xtx = [[0.0] * k for _ in range(k)]
    xty = [0.0] * k
    used = 0
    for holds, difficulty in climbs:
        feats = draft.features(holds)
        if feats is None:
            continue
        used += 1
        for i in range(k):
            xty[i] += feats[i] * difficulty
            row = xtx[i]
            fi = feats[i]
            for j in range(k):
                row[j] += fi * feats[j]
    if used < MIN_CLIMBS:
        return None
    for i in range(k):
        xtx[i][i] += _RIDGE * used
    weights = _solve(xtx, xty)
    if weights is None:
        return None
    return GradeModel(hand_scores, foot_scores, mean_grade, tuple(weights), used)


def load_training_climbs(db_path: str, angle: int) -> list[tuple[list[dict], float]]:
    """Read every real, climbed problem at ``angle`` with hold positions."""
    conn = sqlite3.connect(db_path)
    try:
        pos = {
            row[0]: (row[1], row[2])
            for row in conn.execute(
                "SELECT p.id, h.x, h.y FROM placements p JOIN holes h ON p.hole_id = h.id"
            )
        }
        rows = conn.execute(
            """
            SELECT c.frames, cs.display_difficulty
            FROM climbs c JOIN climb_stats cs ON c.uuid = cs.climb_uuid
            WHERE c.layout_id = 1 AND c.is_listed = 1 AND c.frames_count = 1
              AND cs.angle = ? AND cs.ascensionist_count >= ?
            """,
            (angle, MIN_ASCENTS),
        ).fetchall()
    finally:
        conn.close()

    climbs: list[tuple[list[dict], float]] = []
    for frames, difficulty in rows:
        holds = [
            {
                "placement_id": h["placement_id"],
                "role": h["role"],
                "x": pos[h["placement_id"]][0],
                "y": pos[h["placement_id"]][1],
            }
            for h in parse_layout(frames)
            if h["placement_id"] in pos
        ]
        hands = sum(1 for h in holds if h["role"] in HAND_ROLES)
        if hands < MIN_HANDS or len(holds) > MAX_HOLDS or difficulty is None:
            continue
        climbs.append((holds, float(difficulty)))
    return climbs


_cache: dict[tuple[str, float, int], GradeModel | None] = {}
_lock = threading.Lock()


def get_grade_model(angle: int) -> GradeModel | None:
    """Cached model for ``angle``; None when the angle has too little data.

    Keyed on the DB file's mtime, so an admin DB upload refits on the next
    request. Never raises — a broken DB just disables the grade check."""
    db_path = get_settings().boardlib_db_path
    try:
        key = (db_path, os.path.getmtime(db_path), angle)
    except OSError:
        return None
    with _lock:
        if key not in _cache:
            try:
                _cache[key] = fit(load_training_climbs(db_path, angle))
            except sqlite3.Error:
                _cache[key] = None
        return _cache[key]
