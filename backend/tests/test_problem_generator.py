"""A026 — pure problem_generator.remix tests (no DB, no FastAPI).

Synthetic pools built inline; rng seeded for determinism.
"""

import random
from collections import Counter

import pytest

from app.services.problem_generator import (
    CannotGenerateError,
    GeneratorConfig,
    PoolTooSmallError,
    _build_candidate_index,
    _pick_replacement,
    _weighted_seed_order,
    hand_bottleneck,
    remix,
)

CONFIG = GeneratorConfig()


def _grid_pool(n_climbs=14):
    """A pool of distinct climbs on an 8-unit grid whose union covers many
    same-role placements — every hand hold has neighbours within epsilon."""
    xs = [48, 56, 64, 72, 80, 88, 96]
    starts = [(2000 + i, x, 48) for i, x in enumerate(xs)]          # y=48
    middles = [(2100 + i, x, 96) for i, x in enumerate(xs)]         # y=96
    finishes = [(2200 + i, x, 152) for i, x in enumerate(xs)]       # y=152
    foot = (2300, 56, 32)

    pool = []
    for i in range(n_climbs):
        s = starts[i % len(starts)]
        m = [
            middles[(i * 3 + 0) % len(middles)],
            middles[(i * 3 + 1) % len(middles)],
            middles[(i * 3 + 2) % len(middles)],
        ]
        f = finishes[i % len(finishes)]
        holds = (
            [{"placement_id": s[0], "role": "start", "x": s[1], "y": s[2]}]
            + [{"placement_id": mm[0], "role": "middle", "x": mm[1], "y": mm[2]} for mm in m]
            + [{"placement_id": f[0], "role": "finish", "x": f[1], "y": f[2]}]
            + [{"placement_id": foot[0], "role": "foot_only", "x": foot[1], "y": foot[2]}]
        )
        pool.append({"uuid": f"P{i:02d}", "ascensionist_count": 50 + i, "holds": holds})
    return pool


def _seed_holds(pool, uuid):
    return next(c["holds"] for c in pool if c["uuid"] == uuid)


def test_returns_valid_structure():
    result = remix(_grid_pool(), config=CONFIG, rng=random.Random(1))
    assert set(result) == {
        "holds", "seed_uuid", "swapped_count", "grade_drift", "checks_passed",
    }
    assert result["grade_drift"] is None  # no grade model injected
    assert result["checks_passed"] is True
    assert result["seed_uuid"].startswith("P")
    for h in result["holds"]:
        assert set(h) == {"placement_id", "role"}
        assert h["role"] in ("start", "middle", "finish", "foot_only")


def test_at_least_two_holds_differ_from_seed():
    pool = _grid_pool()
    result = remix(pool, config=CONFIG, rng=random.Random(7))
    seed = _seed_holds(pool, result["seed_uuid"])
    seed_pids = [h["placement_id"] for h in seed]
    new_pids = [h["placement_id"] for h in result["holds"]]
    differing = sum(1 for a, b in zip(seed_pids, new_pids) if a != b)
    assert differing >= 2
    assert result["swapped_count"] >= CONFIG.min_swaps


def test_no_duplicate_placement_ids():
    for seed in range(20):
        result = remix(_grid_pool(), config=CONFIG, rng=random.Random(seed))
        pids = [h["placement_id"] for h in result["holds"]]
        assert len(pids) == len(set(pids))


def test_move_count_preserved():
    pool = _grid_pool()
    result = remix(pool, config=CONFIG, rng=random.Random(3))
    seed = _seed_holds(pool, result["seed_uuid"])
    assert Counter(h["role"] for h in result["holds"]) == Counter(
        h["role"] for h in seed
    )
    assert len(result["holds"]) == len(seed)


def test_role_and_yband_preserved():
    for seed in range(15):
        result = remix(_grid_pool(), config=CONFIG, rng=random.Random(seed))
        # Reconstruct y via a pid->y map from the pool.
        pool = _grid_pool()
        ymap = {
            h["placement_id"]: h["y"]
            for c in pool for h in c["holds"]
        }
        for h in result["holds"]:
            if h["role"] == "start":
                assert ymap[h["placement_id"]] <= CONFIG.start_y_max
            elif h["role"] == "finish":
                assert ymap[h["placement_id"]] >= CONFIG.finish_y_min


def test_feet_inherited_from_seed():
    pool = _grid_pool()
    result = remix(pool, config=CONFIG, rng=random.Random(5))
    seed = _seed_holds(pool, result["seed_uuid"])
    seed_feet = {h["placement_id"] for h in seed if h["role"] == "foot_only"}
    new_feet = {h["placement_id"] for h in result["holds"] if h["role"] == "foot_only"}
    assert new_feet == seed_feet


def test_pool_too_small_raises():
    with pytest.raises(PoolTooSmallError):
        remix(_grid_pool(n_climbs=3), config=CONFIG, rng=random.Random(1))


def test_cannot_generate_when_no_candidates():
    """A pool of identical climbs: every same-role hold is already in the
    problem, so no valid swap exists → reseed exhausts → CannotGenerateError."""
    one = _grid_pool(n_climbs=1)[0]["holds"]
    pool = [
        {"uuid": f"SAME{i}", "ascensionist_count": 10, "holds": [dict(h) for h in one]}
        for i in range(12)
    ]
    with pytest.raises(CannotGenerateError):
        remix(pool, config=CONFIG, rng=random.Random(1))


def test_deterministic_with_seeded_rng():
    a = remix(_grid_pool(), config=CONFIG, rng=random.Random(42))
    b = remix(_grid_pool(), config=CONFIG, rng=random.Random(42))
    assert a == b


# ---------------------------------------------------------------- v2 ----


def _xy(pool):
    return {
        h["placement_id"]: (h["x"], h["y"]) for c in pool for h in c["holds"]
    }


def _with_xy(holds, xy):
    return [{**h, "x": xy[h["placement_id"]][0], "y": xy[h["placement_id"]][1]} for h in holds]


def test_hand_bottleneck_is_widest_mst_edge():
    assert hand_bottleneck([]) == 0.0
    assert hand_bottleneck([(0, 0)]) == 0.0
    # Two tight clusters 40 apart: nearest-neighbour gaps are 8, but the
    # climber still has to cross 40.
    assert hand_bottleneck([(0, 0), (8, 0), (48, 0), (56, 0)]) == 40.0


def test_replacement_is_weighted_by_pool_usage():
    hold = {"placement_id": 1, "role": "middle", "x": 0, "y": 96}
    pool = [{"uuid": "seed", "ascensionist_count": 1, "holds": [hold]}]
    rare = {"placement_id": 2, "role": "middle", "x": 8, "y": 96}
    common = {"placement_id": 3, "role": "middle", "x": -8, "y": 96}
    pool.append({"uuid": "r", "ascensionist_count": 1, "holds": [rare]})
    pool += [
        {"uuid": f"c{i}", "ascensionist_count": 1, "holds": [common]}
        for i in range(19)
    ]
    index = _build_candidate_index(pool)
    rng = random.Random(7)
    picks = Counter(
        _pick_replacement(hold, index, {1}, CONFIG, rng)[0] for _ in range(400)
    )
    # 19:1 usage → the common hold is picked ~95% of the time.
    assert picks[3] > 340 and picks[2] > 0


def test_nomatch_climbs_are_never_seeds():
    pool = _grid_pool()
    for c in pool[1:]:
        c["is_nomatch"] = True
    for s in range(20):
        assert remix(pool, config=CONFIG, rng=random.Random(s))["seed_uuid"] == "P00"


def test_seed_weighting_is_flattened_by_sqrt():
    pool = [
        {"uuid": "classic", "ascensionist_count": 10_000, "holds": []},
        {"uuid": "obscure", "ascensionist_count": 100, "holds": []},
    ]
    rng = random.Random(3)
    first = Counter(_weighted_seed_order(pool, rng, 1)[0]["uuid"] for _ in range(2000))
    # sqrt weights are 100:10 → ~9% obscure (linear would be ~1%).
    assert 120 < first["obscure"] < 260


def test_reach_never_exceeds_seed_or_pool_limit():
    pool = _grid_pool()
    xy = _xy(pool)

    def reach(holds):
        return hand_bottleneck(
            [(h["x"], h["y"]) for h in holds if h["role"] != "foot_only"]
        )

    pool_limit = sorted(reach(c["holds"]) for c in pool)[-1]
    for s in range(40):
        result = remix(pool, config=CONFIG, rng=random.Random(s))
        if result["checks_passed"]:
            seed = _seed_holds(pool, result["seed_uuid"])
            assert reach(_with_xy(result["holds"], xy)) <= max(reach(seed), pool_limit) + 1e-9


def test_grade_drift_within_tolerance_when_checks_pass():
    pool = _grid_pool()
    xy = _xy(pool)

    # Toy model: difficulty rises with the mean x of the hand holds.
    def model(holds):
        hands = [h for h in holds if h["role"] != "foot_only"]
        return sum(h["x"] for h in hands) / len(hands) / 8

    for s in range(40):
        result = remix(pool, config=CONFIG, rng=random.Random(s), grade_model=model)
        seed = _seed_holds(pool, result["seed_uuid"])
        expected = model(_with_xy(result["holds"], xy)) - model(seed)
        assert result["grade_drift"] == pytest.approx(expected)
        if result["checks_passed"]:
            assert abs(result["grade_drift"]) <= CONFIG.max_grade_drift


def test_falls_back_to_least_drift_when_nothing_passes():
    pool = _grid_pool()
    calls = {"n": 0}

    # Every remix "drifts" by a different, always-too-large amount.
    def model(holds):
        calls["n"] += 1
        return 0.0 if calls["n"] % 2 else 5.0 + calls["n"]

    result = remix(pool, config=CONFIG, rng=random.Random(2), grade_model=model)
    assert result["checks_passed"] is False
    assert result["swapped_count"] >= 2
    # First scored candidate has the smallest drift (5 + 2) and is kept.
    assert result["grade_drift"] == pytest.approx(7.0)


def test_grade_model_returning_none_skips_the_check():
    result = remix(
        _grid_pool(), config=CONFIG, rng=random.Random(4), grade_model=lambda h: None
    )
    assert result["grade_drift"] is None and result["checks_passed"] is True
