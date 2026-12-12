# Hold research (HC-REVIEW)

`placement_to_hold_number_12x12.csv`: maps every 12x12 Original hand placement
(306 bolt-ons, rows y=16…152) to the **physical Kilter hold number** moulded on
the hold, its pack SKU (`KB0nn` = 10 consecutive numbers) and its mounting
rotation. Parsed from Kilter's official "Handhold Guide" install PDF
(Drive folder linked from settercloset.com/pages/kilter-board-installation-handbooks).
Rule: guide row r ↔ y = 8 + 8r, column index i (A=0) ↔ x = 8·(i+1).
Validated: centre SKUs land in columns D–N, wing SKUs elsewhere, all numbers unique.

There is no trustworthy public per-hold grip-type dataset (the one community CSV
found, Rundstedtzz/climbology, contradicts Kilter's own setting notes).

`app/data/hold_suggestions.json` is the AI **draft** built from the hold drawings
(`/holds/{placement_id}.png`), hold size, and Kilter DB usage stats (hand vs foot
share, difficulty of the climbs using the hold). It is only shown in `/classify`
review mode; nothing is stored until the user confirms or corrects a hold.

## v2 check (HC-VERIFY, 2026-12-12)

`backend/scripts/verify_hold_suggestions.py` checks the draft with two signals
that don't come from the drawings and rewrites `hold_suggestions.json` (v2):

- **Mounting orientation.** The holds of one Kilter pack are mounted mostly
  in one direction (axial mean of the guide angles, so the flipped holds don't
  blur it). A hold ~180° away from its pack's direction is pulled upward →
  proposed as undercling (pinches excluded). The guide's angle convention is
  inferred, not documented: these are the proposals to check first on the wall.
- **Usage difficulty.** Per hold, the mean 40° grade of the climbs using it as a
  hand minus the mean of the holds within ±8 rows. A crimp / good crimp at
  ≤ −2.2 moves one step up; a jug at ≥ +0.5 moves to good crimp.
- **Screw-ons** used as a hand ≥ 20 times → crimp (low confidence), thumbnail cut
  from the board composite (`--crops` → `public/holds/{id}.png`).

The v1 draft was already consistent with the usage data (mean residual: jug
−2.1, good crimp −0.3, crimp +0.4, sloper +1.0, pinch +1.2, screw-ons +1.9).
