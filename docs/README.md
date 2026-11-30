# docs/ — index

> Last updated: 2026-11-30
>
> One line per file in `docs/` and `backend/docs/`. The root docs (`README.md`, `CLAUDE.md`,
> `ARCHITECTURE.md`, `PROJECT_STATUS.md`, `ROADMAP_ACTIVE.md`, `RESEARCH.md`) stay at the repo root.

## Runbooks

- `IOS_DEPLOY_RUNBOOK.md` — cutting an iOS build: prerequisites, `~/deploy_climbritz.sh`, real-iPhone smoke test, TestFlight "Public Beta", common failures.
- `STORE_RELEASE_RUNBOOK.md` — release path for App Store / Play: keys and where they live, quick release steps, pre-submission gate, reviewer accounts, version bump, submission, lessons log.
- `ADMIN_RUNBOOK.md` — operational checks: who signed up (iOS/Android, activity), Telegram alerts, welcome email setup.
- `CLERK_CAPACITOR_AUTH.md` — Clerk + Capacitor auth: per-platform WebView origins, allowlists, cookies, iOS redirect fix, password AutoFill, debugging WebViews.
- `lessons.md` — append-only lessons learned, one line per lesson.

## Store

- `store-assets/APP_STORE_LISTING.md` — App Store listing text, privacy answers and review notes as submitted for 1.1.0 (record of what Apple received).
- `store-assets/ios-6.1/` — 6 iPhone screenshots, 1179×2556 (used for 1.1.0).
- `store-assets/ipad-13/` — 6 iPad 13" screenshots, 2064×2752 (used for 1.1.0).

## Design

- `DISCOVERY_DESIGN.md` — Discovery (free tier) product design doc, v0.2 of April 2026: hold taxonomy, feature breakdown, risks, pricing.

## Audits

- `audits/audit-2026-05-19/AUDIT_REPORT.md` — D017 frontend design audit (5 primary + 8 secondary pages).
- `audits/audit-2026-05-19/preview*.webp` — the 10 iPhone screenshots the D017 audit was run on.
- `audits/design-audit-2026-06-04/AUDIT.md` — D018 design / layout / usability audit.
- `audits/design-audit-2026-06-04/DELTA-VS-D017.md` — what D017 found vs what Sprint #1 fixed.
- `audits/design-audit-2026-06-04/DESIGN-SYSTEM-DRAFT.md` — D018 mini design-system spec (implemented in B033).
- `audits/D019_MATCHING_SCHEMA_AUDIT.md` — D019 BoardLib schema audit: the "matching allowed" flag + full climbs schema.
- `audits/audit-2026-06-12/AUDIT_REPORT.md` — D020 full-app coherence audit (pre-Reddit launch).
- `audits/audit-2026-06-12/VIDEO_ANALYSIS_DEEPDIVE.md` — D020 deep dive on the video-analysis pipeline (Coach tier).
- `../backend/docs/BOARDLIB_SCHEMA_ANALYSIS.md` — D005 BoardLib Kilter DB schema analysis.
- `../backend/docs/D015_CIRCUITS_AUDIT.md` — D015 how BoardLib tells circuits, routes, drafts and unlisted climbs apart.
- `../backend/docs/HC1_HOLD_INVENTORY.md` — HC-1 hold inventory of the Original 12x12 board.
- `../backend/docs/PROMPT_AUDIT.md` — Gemini video-analysis prompt audit (B007/B008).
- `../backend/docs/B007_TEST_RESULTS.md` — B007 prompt test results on real Kilter videos.
- `../backend/docs/C001_BOARD_DB_REPORT.json` — C001 board-only DB build report (sizes, counts, top climbs, angles).

## Council

- `council_reports/council_2026-04-01_23-39.md` — Strategic Advisory Council: one product vs a two-product split.
- `council_reports/council_2026-04-02_test-peer-review.md` — Strategic Advisory Council, full mode with anonymised peer review.

## Archive

Historical, kept verbatim — not maintained.

- `archive/PROJECT_STATUS_HISTORY.md` — STATO ATTUALE rows of May–July 2026 and sections moved out of `PROJECT_STATUS.md`.
- `archive/ROADMAP_ARCHIVE.md` — completed roadmap sections, appended per archiving date.
- `archive/API_SPECIFICATION.md` — Kilter Up API spec of March 2026 (pre-Clerk, outdated).
- `archive/DATABASE_SCHEMA.sql` — Kilter Up PostgreSQL schema draft of February 2026 (outdated).
- `archive/BACKEND_DAY1_REPORT.md` — Day 1 backend sprint report (February 2026).
- `archive/DAY1_SPRINT_STATUS.md` — Day 1 sprint completion status.
- `archive/DAY_2_REPORT.md` — Day 2 sprint report.
- `archive/DAY3_CLOUDCODE_PROMPT.md` — Day 3 kickoff prompt for Claude Code.
- `archive/CLOUDCODE_PLANNING.md` — week-1 sprint plan (February 2026).
- `archive/KILTER_IMPLEMENTATION_PLAN.md` — implementation plan from before the 2026-02-21 pivot (obsolete).
- `archive/PRESENTATION_12_00.md` — 18 February 2026 presentation: plan and technical decisions.
- `archive/INNOVATION_BRAINSTORM.md` — February 2026 brainstorm on differentiating features.
- `archive/REPORT_VIDEO_ANALYSIS.md` — February 2026 video-analysis feasibility report.
- `archive/CLIMB_AGENT_AUDIT.md` — reusable patterns from the climb-agent project (March 2026).
