"""Grade model (generator v2) — fit/predict on synthetic data + DB loading."""

import os
import random
from unittest.mock import patch

import pytest

from app.services import grade_model_service as gms

FIXTURE_DB = os.path.join(
    os.path.dirname(__file__), "fixtures", "test_kilter_a026.db"
)


def _synthetic(n=400, seed=0):
    """Holds 1..40 on a line; a hold's true difficulty grows with its id,
    and a climb's grade is the mean of its hand holds' difficulty."""
    rng = random.Random(seed)
    climbs = []
    for _ in range(n):
        centre = rng.randint(5, 35)
        pids = rng.sample(range(centre - 4, centre + 5), 5)
        holds = [
            {"placement_id": p, "role": "middle", "x": p * 8, "y": 96} for p in pids
        ] + [{"placement_id": 100, "role": "foot_only", "x": 0, "y": 8}]
        grade = 10 + sum(pids) / len(pids) / 2 + rng.gauss(0, 0.3)
        climbs.append((holds, grade))
    return climbs


def test_fit_needs_enough_climbs():
    assert gms.fit(_synthetic(n=gms.MIN_CLIMBS - 1)) is None


def test_fit_learns_hold_difficulty_and_beats_the_mean():
    train, test = _synthetic(600, seed=1), _synthetic(150, seed=2)
    model = gms.fit(train)
    assert model is not None and model.n_climbs == 600
    assert model.hand_scores[30] > model.hand_scores[10]

    mean = sum(g for _, g in test) / len(test)
    mae_model = sum(abs(model.predict(h) - g) for h, g in test) / len(test)
    mae_mean = sum(abs(mean - g) for _, g in test) / len(test)
    assert mae_model < mae_mean / 2


def test_swapping_in_a_harder_hold_raises_the_estimate():
    model = gms.fit(_synthetic(600, seed=3))
    holds = [{"placement_id": p, "role": "middle", "x": p * 8, "y": 96} for p in (10, 11, 12, 13, 14)]
    harder = holds[:-1] + [{"placement_id": 16, "role": "middle", "x": 128, "y": 96}]
    assert model.predict(harder) > model.predict(holds)


def test_predict_without_hands_is_none_and_unknown_holds_use_the_mean():
    model = gms.fit(_synthetic(400, seed=4))
    assert model.predict([{"placement_id": 100, "role": "foot_only", "x": 0, "y": 8}]) is None
    unknown = [{"placement_id": 9000 + i, "role": "middle", "x": i * 8, "y": 96} for i in range(5)]
    assert model.predict(unknown) == pytest.approx(model.mean_grade, abs=3)


def test_solve_detects_singular_system():
    assert gms._solve([[1.0, 2.0], [2.0, 4.0]], [1.0, 2.0]) is None
    assert gms._solve([[2.0, 0.0], [0.0, 4.0]], [2.0, 8.0]) == pytest.approx([1.0, 2.0])


def test_load_training_climbs_reads_positions_from_the_db():
    climbs = gms.load_training_climbs(FIXTURE_DB, 40)
    assert len(climbs) == 14
    holds, difficulty = climbs[0]
    assert difficulty == pytest.approx(20, abs=0.5)
    assert all(h["x"] is not None and h["y"] is not None for h in holds)


def test_get_grade_model_is_none_for_a_tiny_corpus_and_cached():
    gms._cache.clear()
    with patch("app.services.grade_model_service.get_settings") as settings, patch(
        "app.services.grade_model_service.load_training_climbs",
        wraps=gms.load_training_climbs,
    ) as load:
        settings.return_value.boardlib_db_path = FIXTURE_DB
        assert gms.get_grade_model(40) is None
        assert gms.get_grade_model(40) is None
        assert load.call_count == 1


def test_get_grade_model_missing_db_is_none():
    with patch("app.services.grade_model_service.get_settings") as settings:
        settings.return_value.boardlib_db_path = "/nonexistent/kilter.db"
        assert gms.get_grade_model(40) is None
