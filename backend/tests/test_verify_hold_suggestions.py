"""Pure helpers of scripts/verify_hold_suggestions.py (HC-VERIFY)."""

from __future__ import annotations

import importlib.util
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parent.parent / "scripts" / "verify_hold_suggestions.py"


@pytest.fixture(scope="module")
def mod():
    spec = importlib.util.spec_from_file_location("verify_hold_suggestions", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_angle_diff_wraps(mod):
    assert mod.angle_diff(350, 10) == 20
    assert mod.angle_diff(0, 180) == 180
    assert mod.angle_diff(90, 90) == 0


def test_parse_angle(mod):
    assert mod.parse_angle("172°") == 172
    assert mod.parse_angle("-") is None


def test_pack_direction_ignores_the_flipped_minority(mod):
    # 6 holds pulled down (~170°), 3 flipped (~350°): the axis is clear and
    # the majority sets the direction.
    d = mod.pack_direction([160, 165, 170, 175, 180, 172, 350, 355, 345])
    assert mod.angle_diff(d, 170) < 15


def test_pack_direction_none_without_a_clear_axis(mod):
    assert mod.pack_direction([0, 90, 180, 270]) is None
    # Even split along the axis: no majority.
    assert mod.pack_direction([0, 0, 180, 180]) is None


def _row(pid, sku, angle):
    return {"placement_id": pid, "sku": sku, "angle_deg": angle}


def test_flipped_holds(mod):
    guide = [_row(str(i), "KB1", "180°") for i in range(6)] + [
        _row("9", "KB1", "2°"),
        _row("10", "KB1", "-"),
        _row("11", "KB2", "0°"),  # whole pack at 0°: that is its direction
        _row("12", "KB2", "5°"),
    ]
    flips = mod.flipped_holds(guide)
    assert set(flips) == {"9"}
    assert flips["9"]["sku"] == "KB1"


def test_apply_checks(mod):
    sugg = {
        "1": {"category": "jug", "confidence": "high", "why": "x"},        # flipped → undercling
        "2": {"category": "pinch", "confidence": "low", "why": "x"},       # flipped pinch stays
        "3": {"category": "good_crimp", "confidence": "low", "why": "x"},  # much easier → jug
        "4": {"category": "jug", "confidence": "low", "why": "x"},         # harder → good crimp
        "5": {"category": "crimp", "confidence": "low", "why": "x"},       # in range → unchanged
    }
    flips = {k: {"sku": "KB1", "angle": 0.0, "pack_mean": 180.0} for k in ("1", "2")}
    residuals = {"3": -3.0, "4": 0.8, "5": -1.0}
    out, log = mod.apply_checks(sugg, flips, residuals)
    assert out["1"]["category"] == "undercling"
    assert "KB1" in out["1"]["why"]
    assert out["2"]["category"] == "pinch"
    assert out["3"]["category"] == "jug"
    assert out["4"]["category"] == "good_crimp"
    assert out["5"] == sugg["5"]
    assert len(log) == 3
    assert sugg["1"]["category"] == "jug"  # input not mutated


def test_neighbour_residuals(mod):
    placements = {str(i): {"y": 40} for i in range(4)}
    usage = {
        "0": {"hand": 500, "hand_diff": 20.0},
        "1": {"hand": 500, "hand_diff": 20.0},
        "2": {"hand": 500, "hand_diff": 23.0},
        "3": {"hand": 5, "hand_diff": 10.0},  # too few uses: ignored
    }
    res = mod.neighbour_residuals(usage, placements)
    assert set(res) == {"0", "1", "2"}
    assert res["2"] == pytest.approx(3.0)


def test_screw_on_proposal(mod):
    assert mod.screw_on_proposal(5, 400, 22.0, "7a") is None
    p = mod.screw_on_proposal(100, 300, 22.0, "7a")
    assert p["category"] == "crimp"
    assert "25% hand use" in p["why"]
    assert "7a" in p["why"]
