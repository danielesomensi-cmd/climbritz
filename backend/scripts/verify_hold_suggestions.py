"""HC-VERIFY — check the AI hold-type draft against the data and fill the gaps.

Reads ``app/data/hold_suggestions.json`` (the HC-REVIEW draft), checks every
bolt-on suggestion against two signals that don't depend on the drawings,
adds a proposal for the screw-ons, and writes the file back (version 2).
Nothing here is a classification: the user still confirms every hold in
``/classify`` (one by one, or a whole type at a time).

Checks:

1. **Mounting orientation** — the Kilter install guide gives each hold's
   rotation (``backend/data/hold_research/placement_to_hold_number_12x12.csv``).
   The holds of one pack (SKU) are designed to be pulled the same way, so a
   hold mounted ~180° away from the rest of a consistent pack is pulled
   upward → proposed as **undercling**. Pinches stay pinches (a flipped pinch
   is still a pinch).
2. **Usage difficulty** — per hold, the mean grade (40°) of the climbs that
   use it as a hand, minus the mean of the holds in the same band of rows
   (so height on the wall doesn't count). A "crimp" or "good crimp" that sits
   ≥ 2.2 grade units below its neighbours is promoted one step; a "jug" that
   sits ≥ 0.5 above them is demoted to good crimp.
3. **Screw-ons** (no drawings, not in the v1 draft) — small chips: proposed
   as **crimp** when the DB uses them as a hand at least ``MIN_HAND_USES``
   times. Pure feet (kicker, rarely-a-hand chips) get no proposal.

``--crops`` also writes a thumbnail per proposed screw-on to
``public/holds/{placement_id}.png`` (cut from the board composite) so the
review screens have a picture for them.

Usage (from the repo root, needs the local board DB):
    backend/venv/bin/python backend/scripts/verify_hold_suggestions.py [--crops] [--dry-run]
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import re
import sqlite3
import statistics
from collections import defaultdict
from datetime import date
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
SUGGESTIONS_JSON = REPO_ROOT / "app" / "data" / "hold_suggestions.json"
PLACEMENTS_JSON = REPO_ROOT / "app" / "data" / "placements_12x12.json"
GUIDE_CSV = REPO_ROOT / "backend" / "data" / "hold_research" / "placement_to_hold_number_12x12.csv"
BOARD_DB = REPO_ROOT / "backend" / "data" / "kilter.board.db"
BOARD_PNG = REPO_ROOT / "public" / "holds" / "board_original_12x12.png"
HOLDS_DIR = REPO_ROOT / "public" / "holds"

ANGLE = 40
FLIP_MIN_DEG = 150          # this far from the pack's direction = pulled the other way
PACK_MIN_CONCENTRATION = 0.6  # mean resultant length: below it the pack has no clear direction
PROMOTE_BELOW = -2.2        # grade units vs neighbours
DEMOTE_ABOVE = 0.5
NEIGHBOUR_ROWS = 8          # ± board units in y
MIN_HAND_USES_FOR_RESIDUAL = 100
MIN_HAND_USES = 20          # screw-ons used less than this as a hand are feet

ONE_STEP_UP = {"crimp": "good_crimp", "good_crimp": "jug"}
HAND_ROLES = {12, 13, 14}
FOOT_ROLE = 15


# ── pure helpers (unit-tested) ────────────────────────────────────────────────

def angle_diff(a: float, b: float) -> float:
    """Smallest absolute difference between two angles, in degrees (0–180)."""
    d = abs(a - b) % 360
    return min(d, 360 - d)


def circular_mean(angles: list[float]) -> tuple[float, float]:
    """(mean direction in degrees [0, 360), mean resultant length 0–1)."""
    if not angles:
        return 0.0, 0.0
    sx = sum(math.cos(math.radians(a)) for a in angles)
    sy = sum(math.sin(math.radians(a)) for a in angles)
    mean = math.degrees(math.atan2(sy, sx)) % 360
    return mean, math.hypot(sx, sy) / len(angles)


def parse_angle(raw: str) -> float | None:
    raw = raw.strip().rstrip("°")
    try:
        return float(raw)
    except ValueError:
        return None


def pack_direction(angles: list[float]) -> float | None:
    """The direction most holds of a pack are mounted in, or None if the pack
    has no clear axis.

    Axial statistics: doubling the angles makes 0° and 180° coincide, so the
    flipped holds themselves don't blur the pack's axis. Of the two
    directions along that axis, the one holding more holds wins.
    """
    axis2, concentration = circular_mean([2 * a for a in angles])
    if concentration < PACK_MIN_CONCENTRATION:
        return None
    axis = axis2 / 2
    fwd = sum(1 for a in angles if angle_diff(a, axis) < 90)
    back = len(angles) - fwd
    if fwd == back:
        return None
    return axis if fwd > back else (axis + 180) % 360


def flipped_holds(guide: list[dict]) -> dict[str, dict]:
    """placement_id → {sku, angle, pack_mean} for holds mounted against their pack."""
    by_pack: dict[str, list[float]] = defaultdict(list)
    for row in guide:
        a = parse_angle(row["angle_deg"])
        if a is not None:
            by_pack[row["sku"]].append(a)
    directions = {sku: pack_direction(a) for sku, a in by_pack.items()}
    out = {}
    for row in guide:
        a = parse_angle(row["angle_deg"])
        direction = directions.get(row["sku"])
        if a is None or direction is None:
            continue
        if angle_diff(a, direction) >= FLIP_MIN_DEG:
            out[row["placement_id"]] = {"sku": row["sku"], "angle": a, "pack_mean": direction}
    return out


def neighbour_residuals(
    usage: dict[str, dict], placements: dict[str, dict]
) -> dict[str, float]:
    """Hand difficulty of each hold minus the mean of the holds in its band of rows."""
    pts = [
        (pid, placements[pid]["y"], u["hand_diff"])
        for pid, u in usage.items()
        if pid in placements
        and u["hand_diff"] is not None
        and u["hand"] >= MIN_HAND_USES_FOR_RESIDUAL
    ]
    out = {}
    for pid, y, d in pts:
        band = [dd for p2, y2, dd in pts if p2 != pid and abs(y2 - y) <= NEIGHBOUR_ROWS]
        if band:
            out[pid] = d - statistics.mean(band)
    return out


def apply_checks(
    suggestions: dict[str, dict],
    flips: dict[str, dict],
    residuals: dict[str, float],
) -> tuple[dict[str, dict], list[str]]:
    """Return (new suggestions, human-readable change log). Pure."""
    out = {pid: dict(s) for pid, s in suggestions.items()}
    log = []
    for pid, s in out.items():
        before = s["category"]
        flip = flips.get(pid)
        if flip and before not in ("pinch", "undercling"):
            s["category"] = "undercling"
            s["confidence"] = "medium"
            s["why"] = (
                f"Mounted upside-down vs the rest of its Kilter pack {flip['sku']} "
                f"({flip['angle']:.0f}° vs ~{flip['pack_mean']:.0f}°) — pulled upward."
            )
        else:
            r = residuals.get(pid)
            if r is not None and before in ONE_STEP_UP and r <= PROMOTE_BELOW:
                s["category"] = ONE_STEP_UP[before]
                s["confidence"] = "low"
                s["why"] = f"Used on much easier climbs than its neighbours ({r:+.1f} grades)."
            elif r is not None and before == "jug" and r >= DEMOTE_ABOVE:
                s["category"] = "good_crimp"
                s["confidence"] = "low"
                s["why"] = f"Used on harder climbs than its neighbours ({r:+.1f} grades)."
        if s["category"] != before:
            log.append(f"{pid}: {before} → {s['category']} ({s['why']})")
    return out, log


def screw_on_proposal(hand: int, foot: int, hand_diff: float | None, grade: str | None) -> dict | None:
    if hand < MIN_HAND_USES:
        return None
    share = round(100 * hand / (hand + foot)) if hand + foot else 0
    when = f" on hard climbs (≈{grade})" if grade else ""
    return {
        "category": "crimp",
        "confidence": "low",
        "why": f"Screw-on chip, mostly a foot ({share}% hand use) — a hand only{when}.",
    }


# ── I/O ───────────────────────────────────────────────────────────────────────

def load_usage(db_path: Path) -> tuple[dict[str, dict], dict[int, str]]:
    db = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    stats = {
        u: (d, a)
        for u, d, a in db.execute(
            "SELECT climb_uuid, display_difficulty, ascensionist_count "
            "FROM climb_stats WHERE angle = ?",
            (ANGLE,),
        )
    }
    grades = {
        int(d): name.split("/")[0]
        for d, name in db.execute("SELECT difficulty, boulder_name FROM difficulty_grades")
    }
    acc: dict[str, dict] = defaultdict(lambda: {"hand": 0, "foot": 0, "dsum": 0.0, "w": 0.0})
    rx = re.compile(r"p(\d+)r(\d+)")
    for uuid, frames in db.execute(
        "SELECT uuid, frames FROM climbs WHERE frames_count = 1 AND is_listed = 1"
    ):
        st = stats.get(uuid)
        for pid, role in rx.findall(frames):
            a = acc[pid]
            if int(role) == FOOT_ROLE:
                a["foot"] += 1
                continue
            a["hand"] += 1
            if st and st[0] is not None and st[1]:
                w = math.sqrt(min(st[1], 1000))
                a["dsum"] += st[0] * w
                a["w"] += w
    db.close()
    usage = {
        pid: {
            "hand": a["hand"],
            "foot": a["foot"],
            "hand_diff": a["dsum"] / a["w"] if a["w"] else None,
        }
        for pid, a in acc.items()
    }
    return usage, grades


def write_crops(placement_ids: list[str], placements: dict[str, dict]) -> int:
    from PIL import Image  # lazy: only for --crops

    board = Image.open(BOARD_PNG).convert("RGB")
    px_per_unit = board.width / 144  # composite spans x 0–144, y 0–156
    half = 6 * px_per_unit           # screw-ons are small: tighter than the bolt-on crops
    n = 0
    for pid in placement_ids:
        p = placements[pid]
        cx, cy = p["x"] * px_per_unit, (156 - p["y"]) * px_per_unit
        crop = board.crop((int(cx - half), int(cy - half), int(cx + half), int(cy + half)))
        crop.resize((120, 120), Image.LANCZOS).save(HOLDS_DIR / f"{pid}.png", optimize=True)
        n += 1
    return n


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--crops", action="store_true", help="write screw-on thumbnails")
    ap.add_argument("--dry-run", action="store_true", help="print changes, write nothing")
    args = ap.parse_args()

    data = json.loads(SUGGESTIONS_JSON.read_text())
    placements = {str(p["placement_id"]): p for p in json.loads(PLACEMENTS_JSON.read_text())}
    with GUIDE_CSV.open() as f:
        guide = list(csv.DictReader(f))
    usage, grades = load_usage(BOARD_DB)

    bolt_on = {pid: s for pid, s in data["suggestions"].items()
               if placements.get(pid, {}).get("set_name") != "Screw Ons"}
    checked, log = apply_checks(bolt_on, flipped_holds(guide), neighbour_residuals(usage, placements))

    screw_added = []
    for pid, p in placements.items():
        if p["set_name"] != "Screw Ons":
            continue
        u = usage.get(pid, {"hand": 0, "foot": 0, "hand_diff": None})
        grade = grades.get(round(u["hand_diff"])) if u["hand_diff"] is not None else None
        prop = screw_on_proposal(u["hand"], u["foot"], u["hand_diff"], grade)
        if prop:
            checked[pid] = prop
            screw_added.append(pid)

    print("\n".join(log))
    print(f"\n{len(log)} bolt-on changes · {len(screw_added)} screw-on proposals · "
          f"{len(checked)} proposals total")
    counts: dict[str, int] = defaultdict(int)
    for s in checked.values():
        counts[s["category"]] += 1
    print(dict(sorted(counts.items(), key=lambda kv: -kv[1])))
    if args.dry_run:
        return

    ordered = dict(sorted(checked.items(), key=lambda kv: int(kv[0])))
    out = {
        "version": 2,
        "generated": date.today().isoformat(),
        "method": (
            "v1: AI draft from hold drawings + size + Kilter DB usage. "
            "v2 (HC-VERIFY, backend/scripts/verify_hold_suggestions.py): "
            "flipped-vs-pack holds → undercling, usage-difficulty outliers moved one step, "
            "screw-ons used as hands → crimp. Confirm or correct in /classify "
            "(one by one or a whole type at a time)."
        ),
        "suggestions": ordered,
    }
    SUGGESTIONS_JSON.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")
    print(f"wrote {SUGGESTIONS_JSON.relative_to(REPO_ROOT)}")
    if args.crops:
        print(f"wrote {write_crops(screw_added, placements)} screw-on thumbnails")


if __name__ == "__main__":
    main()
