"""Offline evaluation of the problem generator against the real Kilter DB.

Read-only. Prints, per filter bucket, how the generator behaves over N
rolls — and, with ``--baseline``, the same numbers for another version of
``problem_generator.py`` (e.g. ``git show <rev>:backend/app/services/
problem_generator.py > /tmp/old.py``), so a tuning change can be judged on
numbers instead of by eye.

Metrics (all measured with the corpus-learned grade model, even for a
baseline that doesn't use it):

  seeds     distinct seed climbs across the rolls / share of rolls taken
            by the 10 most-used seeds (lower = more variety)
  reach+    % of rolls whose widest hand gap is larger than BOTH the
            seed's and the pool's p90 (a move got longer than normal)
  |drift|   mean absolute estimated grade change vs the seed, and the %
            of rolls drifting by more than 1 grade unit
  passed    % of rolls the generator itself marked as passing its checks

Also prints the grade model's held-out accuracy per angle.

Usage (from backend/, venv active):
    python scripts/evaluate_generator.py [--rolls 300] [--baseline old.py]
"""

from __future__ import annotations

import argparse
import importlib.util
import os
import random
import sys
import time
from collections import Counter

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.core.config import get_settings  # noqa: E402
from app.services import grade_model_service, problem_generator  # noqa: E402
from app.services.climb_service import (  # noqa: E402
    get_holds_for_climbs,
    search_climbs,
)

BUCKETS = [
    ("6a-6c @40", dict(angle=40, grade_min=16, grade_max=20, moves="any")),
    ("7a-7b @40", dict(angle=40, grade_min=22, grade_max=24, moves="any")),
    ("6b-7a @30", dict(angle=30, grade_min=18, grade_max=22, moves="any")),
    ("7a-7c @50", dict(angle=50, grade_min=22, grade_max=26, moves="any")),
    ("5+-6a+ @20, 6-7 moves", dict(angle=20, grade_min=14, grade_max=17, moves="6-7")),
]


def _load(path: str):
    spec = importlib.util.spec_from_file_location("baseline_generator", path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def _pool(module, filters: dict, rng: random.Random) -> list[dict]:
    """Build the pool the way the API does for this generator version."""
    config = module.GeneratorConfig()
    kwargs = dict(min_ascents=config.min_ascents, **filters)
    popular = getattr(config, "popular_limit", None)
    if popular is None:  # v1: top N by popularity only
        climbs = search_climbs(sort="popularity", limit=config.sample_limit, **kwargs)
    else:
        climbs = search_climbs(sort="popularity", limit=popular, **kwargs)
        seen = {c["uuid"] for c in climbs}
        for c in search_climbs(sort="random", limit=config.sample_limit, **kwargs):
            if len(climbs) >= config.sample_limit:
                break
            if c["uuid"] not in seen:
                seen.add(c["uuid"])
                climbs.append(c)
    holds = get_holds_for_climbs([c["uuid"] for c in climbs])
    return [
        {
            "uuid": c["uuid"],
            "ascensionist_count": c["ascensionist_count"],
            "is_nomatch": c["is_nomatch"],
            "holds": holds.get(c["uuid"], []),
        }
        for c in climbs
    ]


def _reach(holds: list[dict]) -> float:
    return problem_generator.hand_bottleneck(
        [
            (h["x"], h["y"])
            for h in holds
            if h["role"] in problem_generator.HAND_ROLES and h.get("x") is not None
        ]
    )


def evaluate(module, filters: dict, rolls: int, model) -> dict:
    rng = random.Random(0)
    xy: dict[int, tuple[int, int]] = {}
    seeds: Counter = Counter()
    reach_exceeded = drifted = passed = failed = 0
    drift_sum = 0.0
    takes_model = "grade_model" in module.remix.__code__.co_varnames
    started = time.perf_counter()
    for i in range(rolls):
        if i % 25 == 0:  # the API redraws the random part of the pool per call
            pool = _pool(module, filters, rng)
            by_uuid = {c["uuid"]: c for c in pool}
            for c in pool:
                for h in c["holds"]:
                    xy[h["placement_id"]] = (h["x"], h["y"])
            reaches = sorted(_reach(c["holds"]) for c in pool)
            pool_p90 = reaches[int(0.9 * (len(reaches) - 1))]
        try:
            kwargs = {"grade_model": model.predict} if takes_model and model else {}
            result = module.remix(pool, rng=rng, **kwargs)
        except Exception:  # noqa: BLE001 — CannotGenerate / PoolTooSmall
            failed += 1
            continue
        seed = by_uuid[result["seed_uuid"]]["holds"]
        new = [{**h, "x": xy[h["placement_id"]][0], "y": xy[h["placement_id"]][1]}
               for h in result["holds"]]
        seeds[result["seed_uuid"]] += 1
        if _reach(new) > max(_reach(seed), pool_p90) + 1e-9:
            reach_exceeded += 1
        if model:
            drift = abs(model.predict(new) - model.predict(seed))
            drift_sum += drift
            drifted += drift > 1.0
        passed += result.get("checks_passed", True)
    done = max(1, rolls - failed)
    return {
        "seeds": len(seeds),
        "top10": sum(n for _, n in seeds.most_common(10)) / done,
        "reach": reach_exceeded / done,
        "drift": drift_sum / done,
        "drift_gt1": drifted / done,
        "passed": passed / done,
        "failed": failed,
        "ms": (time.perf_counter() - started) * 1000 / rolls,
    }


def model_accuracy(angle: int) -> str:
    climbs = grade_model_service.load_training_climbs(
        get_settings().boardlib_db_path, angle
    )
    random.Random(0).shuffle(climbs)
    cut = int(len(climbs) * 0.8)
    train, test = climbs[:cut], climbs[cut:]
    model = grade_model_service.fit(train)
    if model is None or not test:
        return f"  {angle:>2}°  n={len(climbs)}: too little data, no model"
    mean = sum(d for _, d in train) / len(train)
    errors = [abs(model.predict(h) - d) for h, d in test]
    base = sum(abs(mean - d) for _, d in test) / len(test)
    return (
        f"  {angle:>2}°  n={len(climbs):>6}  MAE {sum(errors) / len(errors):.2f} "
        f"(always-the-mean {base:.2f})  within 2 grades "
        f"{sum(e <= 2 for e in errors) / len(errors):.0%}"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--rolls", type=int, default=300)
    parser.add_argument("--baseline", help="path to another problem_generator.py")
    args = parser.parse_args()

    print("Grade model, held-out 20%:")
    for angle in sorted({b[1]["angle"] for b in BUCKETS}):
        print(model_accuracy(angle))

    versions = [("current", problem_generator)]
    if args.baseline:
        versions.insert(0, ("baseline", _load(args.baseline)))

    header = (f"{'':10}{'seeds':>7}{'top10':>7}{'reach+':>8}{'|drift|':>9}"
              f"{'>1':>6}{'passed':>8}{'failed':>8}{'ms/roll':>9}")
    for label, filters in BUCKETS:
        model = grade_model_service.get_grade_model(filters["angle"])
        print(f"\n{label}  ({args.rolls} rolls)\n{header}")
        for name, module in versions:
            r = evaluate(module, filters, args.rolls, model)
            print(f"{name:10}{r['seeds']:>7}{r['top10']:>7.0%}{r['reach']:>8.1%}"
                  f"{r['drift']:>9.2f}{r['drift_gt1']:>6.0%}{r['passed']:>8.0%}"
                  f"{r['failed']:>8}{r['ms']:>9.1f}")


if __name__ == "__main__":
    main()
