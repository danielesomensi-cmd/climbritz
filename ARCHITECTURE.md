# Climbritz — Architecture

> Last updated: 2026-12-18

---

## System Overview

Climbritz is an AI climbing companion for Kilter Board users. Two tiers:

- **Discovery (free):** Search 204,559 climbs (Kilter Original 12x12) by grip type, AI session builder, problem generation, BLE board connection, attempt logging. Usable without an account (guest mode); sign-in is asked only to save. Powered by a proprietary hold classification database (every hold tagged: jug/good crimp/crimp/sloper/undercling/pinch).
- **Coach (planned at €7.99/month — no payment surface exists yet; Level 1 analysis is live and free):** Video technique analysis with Gemini 2.5 Flash, enriched with climb context (grade, holds, angle) from BoardLib DB. Move-by-move coaching feedback.

The native app wraps the Next.js frontend via Capacitor (iOS + Android), enabling BLE connection to the Kilter Board.

---

## High-Level Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│  Capacitor Native App (iOS / Android — Phase 3e)                     │
│  ┌─────────────────┐                          ┌────────────────────┐ │
│  │   Next.js 14    │──────────────────────────▶  Kilter Board      │ │
│  │   (Frontend)    │  BLE (kilter-protocol.ts │  (Hardware)        │ │
│  │   Port 3000     │   + @cap-community/ble)  │  LED control       │ │
│  └────────┬────────┘                          └────────────────────┘ │
└───────────┼──────────────────────────────────────────────────────────┘
            │ HTTP
            ▼
┌──────────────────────────┐     ┌─────────────────┐
│    FastAPI Backend        │────▶│  Gemini 2.5     │
│    (Python 3.11)          │◀────│  Flash File API │
│    Port 8001 (dev)        │     │  (Coach tier)   │
│    Railway (prod)         │     └─────────────────┘
└──────────┬────────────────┘
           │
┌──────────┴────────────────────────────────────────────┐
│  SQLite (dev + prod*)          Board-only Kilter DB    │
│  users + video_uploads         ~62MB, gitignored       │
│  *PostgreSQL planned           kilter.db (12x12 only)  │
│                                # hold_classifications   │
│                                # (planned — HC-7)       │
└───────────────────────────────────────────────────────┘
```

---

## Request Flow — Video Analysis

```
1. User uploads video via drag-drop UI
   │
2. POST /api/videos/upload (JWT auth required)
   │  → File saved to local filesystem (dev) / S3 (prod, planned)
   │  → VideoUpload record created (status: "pending")
   │  → Returns 202 Accepted immediately
   │
3. FastAPI BackgroundTask starts
   │  → Status: "pending" → "processing"
   │  → Upload video to Gemini File API
   │  → Wait for Gemini to process the file
   │  → Send analysis prompt + video reference to Gemini
   │  → Parse structured coaching response
   │  → Store results in form_analysis JSON column
   │  → Status: "processing" → "completed" (or "failed")
   │
4. Frontend polls GET /api/videos/{id}
   │  → Shows progress indicator while processing
   │  → Displays structured coaching feedback when completed
```

---

## Component Map

### Backend (`backend/app/`)

| Component | Path | Responsibility |
|-----------|------|----------------|
| **Video API** | `api/videos.py` | Upload, list, get, delete + background analysis |
| **Climb API** | `api/climbs.py` | Search, detail, stats (BoardLib DB queries). Search excludes animated sequences (`frames_count > 1`) globally; A019 `moves` query param applies a SQL WHERE on the cyan-hold count. **A022:** `benchmark` bool param adds `AND cs.benchmark_difficulty IS NOT NULL` — angle-specific, since the `cs` join is already constrained to the selected angle. **A029:** `nomatch` bool param adds `AND c.is_nomatch = 1` (climb-level setter rule, audit D019 — flag is authoritative, no description heuristics); `is_nomatch` is included in every search result and in the detail payload. B020: `limit` defaults to 500 with hard cap 500 (422 above); response is the envelope `{climbs, total_count}` so the UI can surface an overflow banner without a second request — `total_count` reflects all matching climbs ignoring the cap. **A021.4 overlay:** when the request is authenticated, search now also accepts `done_filter` and `project_filter` chip params (`all`/`only`/`exclude`) and enriches each climb with a `user_state` object. The overlay is a Python merge (Option A) — BoardLib lives in a separate SQLite file from the app DB, so the API layer pre-fetches matching uuids from `user_climbs` and threads them as include/exclude lists into `_build_search_filters`. |
| **Generate API** | `api/generate.py` | `POST /api/climbs/generate` (public; optional JWT only logged). Thin wiring: builds the candidate pool via the same `_build_search_filters` path as Discovery (`min_ascents=5`; 150 most-climbed + a random draw, up to 300), then hands injected hold data and the angle's grade model to the pure `problem_generator.remix`. `meta` carries `estimated_difficulty` / `grade_drift` / `checks_passed` / `generation_id`; each roll is recorded in `problem_generations`. Same router: `PUT /api/climbs/generations/{id}/feedback` (public). 422 on pool-too-small / can't-reach-2-swaps. The problem itself is not saved — only the roll's log row (saving is A030's `/api/my-climbs`). |
| **My Problems API** | `api/my_climbs.py` | A030 — CRUD for saved AI-generated problems (JWT, owner-scoped: cross-user → 404). POST validates the exact BoardLib `p{id}r{role}` frames encoding (roles {12,13,14,15}, no dup placements), prefills grade/difficulty from the seed's BoardLib stats and names the problem via `problem_name_service`. Storage `user_generated_climbs` (migration 006) is BoardLib-compatible by design (`is_listed` = future publishing flag flip, `is_nomatch` = A029 parity). Discovery merge: `my_problems=include` (default) prepends the user's problems flagged `is_mine` Python-side (Option A, BoardLib query untouched; `quality_average` → `float\|None`); `only` skips BoardLib. `POST /api/logs` branches to an owner-scoped `user_generated_climbs` lookup before the BoardLib guard; the sessions resolver falls back there for name/grade. **A031:** `POST /propose-name` (name-on-generate, `{name, source}`), optional `name`/`grade` overrides on POST, `frames` editable via PATCH (re-validated; logs stay attached), structural rules enforced everywhere (1–2 start, 1–2 finish, ≥3 holds). |
| **Problem naming** | `services/problem_name_service.py` | A030 — Gemini 2.5-flash text-only (`thinking_budget=0`, ~50 tokens, 2s http timeout) proposes one witty 2–4 word name; ANY failure → local adjective+noun fallback. Separate module (A025 precedent): reuses `gemini_service._get_client`, the high-risk video module is untouched. Saving never fails or blocks on naming. |
| **Holds API** | `api/holds.py` | Board composite image + individual hold images |
| **Admin API** | `api/admin.py` | Board DB upload (`upload-db`, Railway maintenance) + recent sign-ups (`recent-users`, `notify-recent-users` → Telegram). `sync-db` (BoardLib sync) is a dead path since the Aurora API shutdown (2026-03) |
| **Logs API** | `api/logs.py` | A021 — POST/GET/PATCH/DELETE `/api/logs` + `GET /api/logs/sessions`. Reads `X-User-Timezone` (IANA) to resolve `local_date`. Rejects animated sequences with 422. The `/sessions` endpoint memoises a BoardLib lookup so each session climb arrives with `climb_name + grade` already attached. |
| **User-climbs API** | `api/user_climbs.py` | A021 — `GET /api/user-climbs/{uuid}` returns `{state, recent_logs}`; `PATCH /api/user-climbs/{uuid}/project` toggles the project flag. |
| **Stats API** | `api/stats.py` | A021 — `/pyramid` (counts by grade band, flash/send_or_better/all filter) + `/trend` (ISO-week buckets, flash/send/attempt counts). Uses memoised BoardLib grade resolver to keep BoardLib hits sub-linear. |
| **Circuits API** | `api/circuits.py` | Stub (legacy) |
| **Gemini Service** | `services/gemini_service.py` | File API upload + Kilter Board-specific prompt (B007+B008) |
| **Climb Service** | `services/climb_service.py` | Read-only sqlite3 queries against BoardLib DB. A021: `get_climb_meta()` for the POST-/api/logs animated-sequence guard; `include_uuids` / `exclude_uuids` params on `_build_search_filters` for the Discovery chip-filter pipeline. A026: `get_holds_for_climbs()` bulk-fetches parsed holds + positions for the generator pool (2 queries regardless of pool size). |
| **Problem Generator** | `services/problem_generator.py` | Pure, DB-free remix logic. `remix(pool, config, rng, grade_model)` picks a seed (weighted by √ascents, never a no-match climb), swaps ≥2 same-role hand holds with candidates within ε of the seed inside role y-bands, drawn weighted by pool usage, then scores each candidate: reach (`hand_bottleneck` — longest spanning-tree edge over the hand holds — vs the seed's and the pool's p90), paired starts/finishes, grade drift (`|remix − seed| ≤ 1` via the injected estimator). First pass wins, else best-scoring with `checks_passed=False`. `GeneratorConfig` holds all tunables (corpus-derived: ε=24, start_y_max=88, finish_y_min=120, min_ascents=5, K=10). `PoolTooSmallError` / `CannotGenerateError` → 422. Injectable `rng` for deterministic tests. |
| **Grade Model** | `services/grade_model_service.py` | Corpus-learned grade estimator for the generator. Per angle (lazy, in-memory, keyed on the DB file's mtime): per-hold difficulty scores (mean grade of the climbs using the hold, hands/feet separate, shrunk to the mean) + a least-squares fit on mean hand score, mean foot score, hold counts and reach. Held-out MAE ≈ 1.7 grade units at 40° (3.3 for always-the-mean), so it is only used for remix-minus-seed drift, never to grade from scratch. Pure Python; `None` below 200 climbs. |
| **Generation Log** | `services/generation_log_service.py` | GEN-3 — persistence for `problem_generations` (migration 007): `record_generation` on every roll, `set_feedback` (rating + perceived difficulty, on the roll's own row), `link_saved_climb` on save (gives a guest's roll its owner), `get_for_saved_climb` for the My Problems detail. Recording and linking are best-effort — a DB error never fails a generation or a save. Rows are deleted by account erasure. |
| **Log Service** | `services/log_service.py` | A021 — owns the climb_logs / user_climbs sync contract. `resolve_local_date(received_at, tz_header)`, `create_or_upgrade_log`, `_recompute_user_climb` (best_result via SQL existence probes, avoiding identity-map staleness), `list_sessions / compute_pyramid / compute_trend`. Decoupled from BoardLib — accepts injected resolvers for grade lookups. |
| **Storage Service** | `services/storage_service.py` | Local filesystem (dev), S3 planned (prod) |
| **Video Service** | `services/video_service.py` | ffmpeg utilities |
| **Kilter Parser** | `utils/kilter_parser.py` | Layout string parser for BoardLib data |
| **Config** | `core/config.py` | Pydantic Settings (env vars, BOARDLIB_DB_PATH). A020: production guard refuses to boot without `CLERK_JWKS_URL` |
| **Database** | `core/database.py` | SQLAlchemy engine + SessionLocal |
| **Clerk Auth** | `core/clerk.py` | A020 — Clerk JWT verification via JWKS, shadow-row upsert, in-process clerk_id cache (5-min TTL) |
| **Dependencies** | `core/deps.py` | FastAPI dependency injection (get_db, `get_current_user_id`) |

### Frontend (`app/`)

| Page | Path | What it does |
|------|------|-------------|
| Homepage | `page.tsx` | Tile hub: AI Create + Discover as hero tiles, then compact tiles Play, Deadpoint, History, Contact, Classify, Demo LED Light, Video Analysis (+ Debug, hidden in production builds). Signed out, "Create account" / "Sign in" replace the ⚙️ + avatar (GUEST-1). Video Analysis tile is a normal entry point (the B021 COMING SOON pill was removed in A-STORE-PROD-001 — Guideline 2.1). **GAME-001:** Play tile → `/play`. **ARCADE-001:** Deadpoint tile → `/arcade`. **B032 (2026-06-04):** Clerk `<UserButton>` account/sign-out control added top-right (the only homepage account entry point; homepage stays a launcher with no BottomNav). **B033:** ported off 100% inline styles → Tailwind classes + design tokens (D18-12); odd tile count now spans the last tile full-width to kill the orphan; wordmark uses the Space Grotesk display face. |
| Sign in | `app/sign-in/page.tsx` | Clerk widget (hash routing, SPA mode) |
| Sign up | `app/sign-up/page.tsx` | Clerk widget (hash routing, SPA mode) |
| Login | `login/page.tsx` | Redirect alias to `/sign-in` (backward compat) |
| Upload | `upload/page.tsx` | Drag-drop video upload, progress bar. **B032:** mounts universal `BottomNav`. |
| Dashboard | `dashboard/page.tsx` | User overview (the Profile BottomNav target; Clerk `<UserButton>` for sign-out). **B032:** mounts universal `BottomNav` so the Profile tab keeps the nav bar. |
| Generate | `generate/page.tsx` | AI problem generator (corpus-guided remix). Query-param route, open to guests (`AuthGuard optional`; Save asks for sign-in and the generation is restored afterwards via `pending-storage.ts`). Filters (angle / grade range / moves; grip-type UI hidden until HC-7 (UX-001; `grip_types` stays reserved in the API); stars + benchmark omitted) → `generateProblem()` → renders the remix via `ClimbBoardView` + lights it up via `ClimbBleControls` (the `{placement_id, role}` output maps straight through `climb-to-leds`). "Generate again" re-rolls. **A031:** the section is labeled "AI Create"; every roll fires `/propose-name` in parallel (board never waits; stale guard on the generation counter) and shows the name big above the board; "Save as is" persists the displayed name; "Edit" / "Start from blank" hand a draft to the `/create` hold editor via sessionStorage (`climbritz:create:draft`, 1h TTL — never the query string). The editor (`app/create/`) paints roles on `BoardMap` (palette colors from `kilter-protocol.PLACEMENT_ROLES`; bolt-ons take all roles per real-corpus semantics, screw-ons Foot only), live-sends LEDs debounced 300ms while connected, and mirrors the server validation client-side. |
| Discover | `discover/page.tsx` | Climb search + filter panel (A011). **DISC-GRADE:** the grade is an always-visible strip at the top (`components/GradeQuickPicker.tsx`, rule in `grade-pick.ts`: 1 tap = that grade, 2nd tap = range, tap again / Any = clear), not inside the panel; active filters render as removable chips under the Filters button with **Clear all** (filters + search, angle kept; list in `active-filters.ts`, a grade range counts as one filter); search has a × clear; a result count sits above the list and the previous results stay dimmed while a new search loads (spinner only on a cold load). **DISC-2:** signed-in users get **★ My grade** on the strip (`my-grade.ts`: `GET /api/stats/pyramid` send_or_better, last 90 days then all-time; anchor = hardest grade sent ≥2× else hardest sent; range anchor−2…+1; never called for guests); Done/Project are one scrolling row of four toggles (Hide done / Projects only / Done only / Hide projects — tap the active one again = all); **sort is not a filter** — a `<select>` next to the count, not on the badge, not in the chips, kept by Clear all / panel reset; a failed search shows a sentence + **Try again**, raw text under a closed **Details**; angle + grade + sort persist in localStorage (`discover-prefs.ts`, `climbritz:discover:prefs`) for a cold start — precedence URL > sessionStorage > prefs > defaults. B020: renders the full result set (no internal slice) up to the backend's 500-result cap; when `total_count > climbs.length` the result-count line says "· showing the first 500 — narrow the filters" (it was a separate orange banner repeating the count) |
| Climb detail | `discover/detail/page.tsx` | Board visualization + BLE control bar (A015) + Next/Prev row through the filtered list (A014, sessionStorage-backed). Reuses `/ble-test` BLE stack via `ClimbBleControls` + `climb-to-leds.ts`. **A021.3:** mounts `<LogSection>` (4-col grid Flash / Send / Attempt / Project — **UX-003** replaced the instant Remove with an Undo `Toast` that restores today's row snapshot via `patchLog()` or deletes a row the tap created, and restores a cleared project flag; light haptic on success; project-removal modal w/ Android back-button via `@capacitor/app`) + `<RecentLogs>` mini-list. Board full width, capped at `max-w-md` on tablets (B-CSS-RESET 2/3 dropped the old 280px cap). **B021 (2026-05-19):** "🎬 Analyze with Coach" CTA removed pending Coach tier production readiness. |
| Classify | `classify/page.tsx` | Hold classification UI (HC-5): tap a hold, ✨ one-by-one review of the proposals, or **Confirm by type** (HC-VERIFY — every hold proposed as one type, untag the wrong ones, save the rest in one bulk import) |
| Board map | `board-map/page.tsx` | Annotated 12x12 board map (HC-2) |
| BLE test | `ble-test/page.tsx` | 12 LED presets (10 pixel-art + #11 all-LEDs rainbow stress test + #12 "All White (max)", A028) + Diagnostics card (B-BLE-DIAG), auto-apply on tap with 200ms debounce (A006/B009/B012/B014/B014-iter-2) |
| Video detail | `videos/detail/page.tsx` | Analysis results display (query-param route). **B032:** mounts universal `BottomNav`. |
| **History** | `history/page.tsx` | A021.5 + A024 + A025 — single-scroll page: sticky date range picker (7d/30d/90d/1y/All, default 90d) + A025 AI progress-comment card (on-tap, free; `coach-comment.tsx` → `POST /api/coach/summary`) + stats header (A024 + B033: uniform 2+3 grid — Climbs volume / Sessions / Sends / Flashes / Peak grade; Climbs summed from the sessions payload, no extra endpoint. B033: SENDS = send-or-better, i.e. plain sends + flashes — a flash is a send; FLASHES is the flash-only subset) + sessions list (cards desc, climb rows link to `/discover/detail`) + Recharts horizontal-bar grade pyramid (flash/send_or_better/all filter) + Recharts line trend chart (per-series toggle for flash/send/attempt). A024 dropped the hand-rolled calendar heatmap. Recharts 3.8.1 pulled in for the two chart sections. |
| **Coach summary** | `services/coach_summary_service.py`, `api/coach.py` | A025 — free-tier, text-only Gemini progress comment. `POST /api/coach/summary?from=&to=` (Clerk-gated) → `{summary}`. Reuses `log_service` aggregations for the range stats + `gemini_service._get_client()` (text-only, `thinking_budget=0`, no File API/JSON). Ephemeral — no model/table/migration. 0 sessions → fixed fallback (no Gemini call); Gemini failure → 502. |
| **Play** | `play/page.tsx` | GAME-001 — Add-On pass-and-play game, 2–6 players. Pure reducer `game-state.ts` (setup → pickStarts → pick → climb → over): Sent keeps the added hold (+1), Fell discards it and costs a life (lives 1 default / 2 / 3 "Easy"); undo last turn, remove player, rematch. Discreet count-up turn timer, informative only, resets on each new turn (auto-fail on timeout is a possible future option). Tap overlay snaps to the nearest pickable hold (`hold-pick.ts`, BoardMap untouched). LEDs via `useBle().sendLEDs` (300ms debounce, latest-only; never auto-connects/disconnects). localStorage persistence (6h TTL) + resume prompt; sound toggle, haptics, keep-awake; finished sequence saveable as a My Problem (validated with `validateDraft`). **GAME-002:** optional feet mode (setup switch, prefs-persisted): exactly 2 start hands + 1 start foot (guided 2-step picker), each turn 1 hand + optional foot (Hand/Foot segmented picker); feet sent as role 15 and saved as `r15` (never start/finish), Fell discards hand + foot, undo restores both. Huge current-player name + hearts; `winner` fanfare / `eliminated` sad-trombone cues (`lib/feedback/sound.ts`, compressor bus) + CSS confetti hidden under reduced motion. |
| **Arcade** | `arcade/page.tsx` | ARCADE-001 — Deadpoint mini-game (separate `deadpoint` repo: Vite + three.js, one self-contained HTML). Vendored into `public/arcade/deadpoint.html` by `scripts/sync-deadpoint.sh` (source SHA in `public/arcade/VERSION`); `public/` is copied as-is to `out/` so it ships inside the Capacitor bundle (offline, no remote code). The page is a slim back header + a full-height same-origin iframe `/arcade/deadpoint.html?lang=en&embed=1` (`.pt-safe`/`.pb-safe`, no BottomNav, no AuthGuard); unmounting the iframe stops the game loop and audio. Game state lives in the iframe's own localStorage (`deadpoint:` prefix). Since ARCADE-003 the game has two halves behind its own BOARD \| CRAG dock (the board, and Open Air: sport routes on rock); nothing changes on the host side. |
| Settings | `settings/page.tsx` | Delete account (A-STORE-PROD-001) + Sounds toggle (NATIVE-001) + Invite a friend (A032: static QR `public/invite/get-qr.svg` → `climbritz.app/get`, Copy link; store-neutral copy). |
| Get | `get/page.tsx` | A032 — public smart install link (no AuthGuard). Detects iOS/Android (`lib/installLinks.ts`) and `location.replace`s to the install URL; desktop stays on the page with both links; never redirects inside the native app. |
| Privacy | `privacy/page.tsx` | Privacy policy (Play Store requirement) |
| Debug | `debug/page.tsx` | Network diagnostics (dev tool — hidden from homepage in prod builds) |

Legacy redirect pages (`discover/[climb_uuid]/`, `videos/[id]/`) redirect to the query-param routes above for Capacitor compatibility.

### Design system (B033, 2026-06-04 — implements D018)

- **Token layer** — `app/globals.css`. Brand orange `#ff6b35` is a `:root`-override of Tailwind's built-in `orange-*` ramp (B032; required because `@theme` overrides of built-in ramps don't take in this v4 setup without `@config`). All *other* tokens are new namespaces declared in `@theme static` (forces every var to emit to `:root` so author-CSS / inline `var()` consumers don't get tree-shaken; utilities stay on-demand): `surface-base/raised/overlay`, `border-default/strong`, `text-primary/secondary/tertiary/muted`, `state-*` (flash/send/attempt/project), `feedback-*` (success/warn/error/info), `category-*` (data palette — crimp moved off-brand to teal), `radius-pill/card/control`, `shadow-elev-raised/overlay`, the `text-*` type scale, and the `--hero-gradient` / `--brand-orange` plain-`:root` vars for inline consumers. Mirrored (documentary) in `tailwind.config.ts`.
- **Primitive library** — `components/ui/`: `Button` (primary brand-500/near-black `zinc-950` for AA contrast, secondary, destructive, ghost), `Chip` (one soft-outline selected style, 44px target), `Card` (default + interactive hover), `PageHeader` (top-level + nested-with-back variants, sticky/blur), `EmptyState`, `LoadingState` ("Loading…"), `StatusDot`, `Toast` (UX-003 — auto-dismiss, optional action, aria-live polite, sits above BottomNav). **UX-002:** shared `pressable.ts` classes (press scale, touch-manipulation, no text selection) on Button / Chip / interactive Card, motion tokens with a reduced-motion guard, ≥44pt targets, 48px inputs (no iOS focus zoom), Button keeps its label beside the spinner while loading; BottomNav 4th tab is "Videos" with an active indicator. **No `ComingSoonBadge`** (dropped). Adopted on ble-test, classify, history, discover (+`FilterPanel`), discover/detail.
- **Native feedback (NATIVE-001)** — `lib/feedback/`: `haptics.ts` (@capacitor/haptics), `keep-awake.ts` (@capacitor-community/keep-awake, Screen Wake Lock best-effort on web), `sound.ts` (synthesized Web Audio cues, unlocked on tap, per-device mute in localStorage, muted by default). Dynamic imports, no-op on web, never throw.
- **BLE status** — `lib/ble/status.ts` is the single source for `STATUS_COLORS`/`STATUS_LABELS`/`BUSY_STATUSES`, consumed by `StatusDot`, `/ble-test`, and `ClimbBleControls` (was duplicated in the latter two).
- **Typography** — Space Grotesk (display, `.font-display`) + Inter Tight (body) self-hosted via `next/font` in `app/layout.tsx` (build-time download, no runtime fetch, metric-matched fallback). Body face set in `globals.css`; display applied to the wordmark + every page title.

**Auth gating (GUEST-1, 2026-11-28 — supersedes A019.16):** the app opens without an account. `/`, Discover (+detail), Generate, Create, Play, Arcade, BLE test, Board map, Privacy, Debug and Get render signed-out; an account is asked for only at a save action (log / project / save a problem or a Play sequence) through the inline `SignInPrompt`. Pages that are only personal data — History, My Problems (+detail), Classify, Upload, Videos detail, Dashboard, Settings — keep the `<AuthGuard>` redirect to `/sign-in`. Guest pages use `<AuthGuard optional>` (waits for Clerk to hydrate — at most 4 s — so a signed-in user's first calls carry the JWT, then renders for everyone) and never call login-only endpoints. The screen the user left is remembered (`lib/auth/return-to.ts`: sessionStorage, 15 min, same-origin path only) and `ReturnToRedirect` goes back to it after sign-in. Backend JWT verification remains the security boundary.

**Clerk navigation on iOS (B-AUTH-PERSIST):** `ClerkSpaProvider` passes `allowedRedirectProtocols={['capacitor:']}` — clerk-js otherwise rewrites every redirect on the `capacitor://app.climbritz.app` origin to `/` (the Sign up link bounced back to `/sign-in`). `toAppPath()` turns the origin-only post-sign-in target (empty path) into `/`. `RememberEmail` (mounted in the provider) stores the signed-in primary email in `localStorage` `climbritz:auth:last-email`; `/sign-in` passes it to `<SignIn initialValues>` after the first client effect. Only the email is stored, never the password; Delete account clears it, a normal sign-out keeps it.

### Database (SQLite in dev and production; PostgreSQL planned)

| Table | Key Columns | Notes |
|-------|-------------|-------|
| `users` | id, clerk_id, created_at, updated_at | A020 — Clerk shadow row, no PII (email/name/etc. live in Clerk). UUID as String(36) |
| `video_uploads` | id, user_id, filename, file_path, processing_status, form_analysis, gemini_file_id | form_analysis is JSON |
| `climb_logs` | id, user_id, climb_uuid, angle, local_date, result_type (CHECK flash/send/attempt), attempts_count | A021 — append-mostly source of truth. UNIQUE on (user_id, climb_uuid, angle, local_date) so same-day re-taps upgrade in place. FK to users with ON DELETE CASCADE. |
| `user_climbs` | id, user_id, climb_uuid, angle, is_project, best_result (CHECK flash/send/null), last_logged_at | A021 — derived state cache kept in sync by `log_service`. UNIQUE on (user_id, climb_uuid, angle). FK to users with ON DELETE CASCADE. |
| `user_hold_classifications` | id, user_id, placement_id, category | Migration 005 (A023) — per-user grip-type tag per hold, cloud-synced from `/classify`. |
| `user_generated_climbs` | uuid, user_id, name, frames, angle, grade, difficulty, seed_climb_uuid, is_listed, is_nomatch | Migration 006 (A030) — saved AI-generated / hand-made problems, BoardLib-compatible frames encoding. |
| `problem_generations` | id, user_id (nullable), angle, grade_min/max, moves, seed_climb_uuid, frames, swapped_count, estimated_difficulty, grade_drift, checks_passed, saved_climb_uuid, rating, perceived_difficulty | Migration 007 (GEN-3) — one row per generator roll, guests included; feedback and the save link live on the same row. |

Processing statuses: `pending` → `processing` → `completed` / `failed`

SQLite FK enforcement is off, so the declared `ON DELETE CASCADE` constraints are no-ops (ticket B-FK-ENFORCE); account erasure deletes every table explicitly, child-first.

> **Planned:** a canonical cross-user `hold_classifications` table (HC-7) — will aggregate grip-type tags per hold for Discovery features.

---

## Request Flow — Climb Logging (A021)

```
1. User taps result button on /discover/detail LogSection
   │
2. POST /api/logs (Clerk JWT + X-User-Timezone)
   │  → climb_service.get_climb_meta(climb_uuid) confirms frames_count==1
   │     (animated sequences rejected with 422)
   │  → log_service.resolve_local_date(now_utc, tz_header)
   │     • valid IANA tz (e.g. Europe/Rome) → date in that zone
   │     • missing or unparseable → UTC fallback
   │  → log_service.create_or_upgrade_log:
   │     • UNIQUE conflict on (user, climb, angle, local_date)
   │       → existing row: attempts_count++, result_type upgrades if stronger
   │       → new row inserted otherwise
   │     • _recompute_user_climb runs in the SAME transaction:
   │       — best_result = strongest flash/send across all logs
   │       — last_logged_at = max(created_at)
   │       — is_project preserved (independent toggle)
   │  → 201 with { log, user_state } envelope
   │
3. Frontend caches the new user_state at the page level
   │  → LogSection refetches /api/user-climbs/{uuid}?angle= for the
   │    Storico section (recent_logs list)
   │  → /discover overlay picks up the new state on next search

POST /api/logs (Flash on a project climb):
   ProjectRemovalModal opens client-side BEFORE the POST.
   ├─ "Yes, remove"   → POST /api/logs, THEN PATCH project=false
   ├─ "No, keep it"   → POST /api/logs only
   └─ "Cancel"        → no request

Android system back button (Capacitor App.addListener('backButton'))
dismisses the modal cleanly without navigating away from the page.
```

## /history page composition (A021.5)

```
┌──────────────────────────────────────────────────────────┐
│  Sticky header: back link + date range picker            │
├──────────────────────────────────────────────────────────┤
│  AI progress comment (A025): "Generate comment" → text   │
│  Stats header (A024): hero row Climbs/Sessions           │
│   over secondary row Flashes / Sends / Peak grade        │
│                                                          │
│  ── Sessions ──                                          │
│  <SessionCard> per local_date (desc)                      │
│   each: date · totals · per-climb mini-list (Link → /detail)│
│                                                          │
│  ── Grade pyramid ──                                     │
│  Recharts horizontal BarChart                             │
│  Filter chips: Flash only / Send or better / All          │
│                                                          │
│  ── Send-rate trend ──                                   │
│  Recharts LineChart                                       │
│  Series toggles: Flash / Send / Attempt                   │
└──────────────────────────────────────────────────────────┘
```

Three GET fetches drive the page (`/api/logs/sessions`, `/api/stats/pyramid`, `/api/stats/trend`), all tied to the same date range and refetched atomically when the range changes.

---

## Deployment Topology (Current)

```
┌──────────────────────────────────────────┐
│               Railway                     │
│  URL: web-production-cea9.up.railway.app  │
│  Config: backend/railway.toml             │
│  ┌────────────────────────────────────┐  │
│  │  FastAPI (uvicorn)                 │  │
│  │  Port: $PORT (8080)                │  │
│  │  startCommand:                     │  │
│  │    1. Check BoardLib DB (download  │  │
│  │       fallback = dead path, C001)  │  │
│  │    2. alembic upgrade head         │  │
│  │    3. uvicorn app.main:app         │  │
│  │  Health: GET /health → 200         │  │
│  ├────────────────────────────────────┤  │
│  │  SQLite (file-based, on Railway)   │  │
│  │  Persistent volume: /data/climbritz│  │
│  │  ✅ Data survives redeploys        │  │
│  └────────────────────────────────────┘  │
└──────────────────────────────────────────┘

Frontend: climbritz.app (deployed via Vercel)
  └─ /gioco → Next.js rewrite (web build only) → danielesomensi-cmd.github.io/deadpoint (browser game, own repo, English default, `?lang=it` for Italian)
  └─ /arcade → same game, vendored copy in public/arcade/ (English via ?lang=en; also in the mobile bundle)
Video storage: local filesystem (S3 planned)
```

**Note:** SQLite is on a persistent Railway volume (`/data/climbritz`) — data survives redeploys. The startup command (in `backend/railway.toml`) checks for a valid BoardLib DB (`SELECT 1 FROM climbs`), re-downloads if missing or invalid (D014), then runs migrations and starts uvicorn. **Since C001 (2026-10) the re-download is a dead path** (Aurora API shut down 2026-03): the DB is a board-only subset (Kilter Original 12x12 with kickboard, ~62 MB) built locally with `backend/scripts/build_board_db.py` from the previous DB + the public Boardsesh snapshot, then pushed with `POST /api/admin/upload-db` (atomic, no redeploy). Migration to PostgreSQL is planned for Phase 7.

**Native app (Phase 3e):** Capacitor wraps the Next.js frontend → iOS App Store + Android Play Store. **iOS uses the UIScene life cycle** (B-IOS27-SCENE): `UIApplicationSceneManifest` in `ios/App/App/Info.plist` + a `SceneDelegate` in `AppDelegate.swift` that keeps `AppDelegate.window` (read by Capacitor) in sync and forwards URL / user-activity events to `ApplicationDelegateProxy`. Mandatory for apps built with the iOS 27 SDK — without it the app traps at launch on iOS 27; the simulator may run an older iOS, so a launch on the paired iPhone (`xcrun devicectl`, `docs/IOS_DEPLOY_RUNBOOK.md`) is the check. BLE connection via a custom protocol stack:

```
app/ble-test/page.tsx + ClimbBleControls   UI — preset grid / climb controls, auto-apply debounce, error banner
  └─ components/BleProvider.tsx  Global React context (B035, mounted in the root layout) — owns the single
       │                         state machine (8 states) + promise-chain write serialization; consumed via useBle()
       └─ kilter-board-service  Kilter-specific orchestration — connect, sendLEDPreset, sendAllOff
            ├─ kilter-protocol  Pure encoder (API level 3 + 2) — holds → BLE-ready Uint8Array chunks
            │                   Color compression: 24-bit RGB → 8-bit 0bRRRGGGBB
            │                   Packet format: [SOH, len, checksum, STX, body, ETX]
            │                   Chunked to 20-byte BLE writes
            └─ transport.ts     Generic @capacitor-community/bluetooth-le wrapper
```

**B035 — persistent connection across navigation:** BLE state used to live in page-level components (one `useKilterBle()` state machine per page) so navigating away dropped the connection. `BleProvider` lifts the single state machine to the root layout (stable across SPA navigation, same pattern that keeps ClerkProvider alive): connect once, stay connected anywhere in the app and across app background. Behavior contract: (1) never actively disconnect except on the user's explicit Disconnect tap — no disconnect on route change, unmount, or background; (2) **never auto-reconnect** — if the OS or another user (board takeover) drops the link, reconnection is a manual tap only (gym etiquette: auto-reconnect on resume would kick off whoever connected in the meantime); (3) UI always reflects true state — the transport `onDisconnect` callback updates the shared state on live drops, and on app resume a strictly read-only `BleClient.getConnectedDevices` check re-syncs the UI. The check queries the advertisement UUID **and** the Nordic UART service: iOS `retrieveConnectedPeripherals` matches GATT services, and the ad UUID alone can come back empty while the link is alive → false "Disconnected" with the OS still holding the link, so the board stops advertising and the picker can't find it until the app is killed. Safety net (B-BLE-RESUME): on a Connect tap, the last device of this app session (cleared only by an explicit Disconnect) is released before scanning — it never touches a live link, since Connect is a no-op while connected — and transport `onDisconnect` events only act on the current device, so the stale link's event doesn't reset an in-flight connect.

`@hangtime/grip-connect` remains in `package.json` as protocol reference only (never imported at runtime). API level 2 boards get the 2-byte v2 encoding (N/M/O/P markers). The level is parsed from the advertised name (`scanForLocalName` when the picked name has no `@N` suffix — iOS caches the GAP name after the first connection): no suffix → 2 (the bare-name Kilter-built LED box), no name → 3. Writes use with-response unless the UART write characteristic advertises write-without-response (iOS silently drops no-response writes to the Kilter-built box). A manual `API vN ⇄` toggle (`BleProtocolToggle` → `setProtocol`) overrides the guess, persisted per device. Protocol docs: https://github.com/1-max-1/fake_kilter_board

**A015 — climb illumination on `/discover/detail`:** The same BLE stack is reused via the shared `useBle()` context. A static `app/data/leds_12x12.json` (476 entries, generated by `backend/scripts/regenerate_board_assets.py` from BoardLib's `leds` table, `product_size_id=10`) maps `placement_id → LED position`. The `climb-to-leds.ts` helper translates a climb's `HoldPosition[]` into `EncoderHold[]` by looking up LED positions + converting role strings (`start`/`middle`/`finish`/`foot_only`) to `role_id` (12/13/14/15). Colors are NOT declared frontend-side — resolution happens in `kilter-protocol.PLACEMENT_ROLES`, preserving a single source of truth.

**A014 — Next/Prev through the filtered list:** `/discover` writes the current result set's uuid list + angle + timestamp to sessionStorage on every search completion (`app/discover/filtered-list-storage.ts`, key `climbritz:discover:filtered-list`, 24h TTL, self-cleaning on corrupt/stale reads). `/discover/detail` reads that list on mount, matches the current uuid to an index, and renders a Next/Prev row. Tapping Next/Prev calls `router.push` — the page stays mounted (same route, different query params); BLE state is global anyway since B035 (`BleProvider`). The parent flips `autoSendOnKeyChange=true` on the first Next/Prev tap and passes the climb uuid as `climbKey`; `ClimbBleControls` then debounces (300ms) a `sendLEDs` on each key change when the board is connected, so rapid taps coalesce into one packet on the last climb.

---

## AI Pipeline Detail

```
Video file (MP4, MOV, etc.)
  │
  ▼
Gemini File API: client.files.upload(path)   # google.genai SDK
  │  → Returns file reference
  │  → Polls until state != PROCESSING
  │
  ▼
Gemini 2.5 Flash: client.models.generate_content(
    model="gemini-2.5-flash",
    contents=[video_file, prompt],
    config=GenerateContentConfig(
        response_mime_type="application/json",
        max_output_tokens=8192,
        thinking_config=ThinkingConfig(thinking_budget=0),  # see note
    )
  )
  │  → ONE API call per video (not frame-by-frame)
  │  → thinking DISABLED: 2.5-flash dynamic-thinking tokens count against
  │     max_output_tokens; on real videos they ate the whole budget →
  │     truncated/empty JSON → analysis silently failed. budget=0 gives the
  │     full 8192 to the structured answer (the B007/B008 prompt was
  │     validated without thinking).
  │  → Kilter Board-specific prompt (B007): board detection, 5 scores,
  │     max 3 improvements with drills, overall impression
  │  → JSON repair fallback if response is malformed
  │  → Pydantic validation (FormFeedbackResponse, warning-only)
  │
  ▼
Structured response stored as JSON in video_uploads.form_analysis
```

**Cost:** ~$0.001–0.003 per video analyzed (Gemini 2.5 Flash pricing)

---

## Authentication Flow (A020)

Sign-in / sign-up: Clerk-hosted widget at /sign-in (and /sign-up).
  → email + password, with a 6-digit email code only at sign-up (B021). Magic links disabled. Google / Apple (AUTH-GOOGLE): in the iOS app through an in-app plugin (`ios/App/App/NativeAuthPlugin.swift`) because OAuth cannot run in the WebView; buttons appear only for providers enabled in Clerk. Details: docs/CLERK_CAPACITOR_AUTH.md, Gate 5.
  → Production Clerk on custom domain clerk.climbritz.app (pk_live). The Capacitor WebView is served on app.climbritz.app so the SameSite=Lax session cookie stays same-site. Per-platform origin gotchas: docs/CLERK_CAPACITOR_AUTH.md.
  → after sign-in, ClerkProvider establishes a session and redirects to / ; ReturnToRedirect then replaces the route with the screen the user came from, when one was remembered.

Each frontend API call:
  → app/lib/api.ts fetches a fresh JWT via window.Clerk.session.getToken().
  → Authorization: Bearer <token> attached to the fetch.
  → On 401: retry once after 500ms (covers Clerk mid-refresh), then redirect to /sign-in.

Backend (each protected request):
  → deps.get_current_user_id() reads Authorization header.
  → core/clerk.verify_clerk_token() validates against Clerk's JWKS endpoint.
  → core/clerk.lookup_or_create_user() returns the local users.id (UUID v4) shadowing the Clerk subject. First-seen clerk_ids get a fresh row; subsequent requests hit a 5-min in-process cache.

Production guard: core/config.py raises RuntimeError if ENVIRONMENT=production and CLERK_JWKS_URL is empty — the X-User-ID dev fallback is also gated behind environment != "production" so a misconfigured prod container can't be impersonated by header.

Route protection: client-side via components/AuthGuard.tsx using useAuth() from @clerk/clerk-react. NO middleware.ts — clerkMiddleware is incompatible with output: 'export' (Clerk issue #4647 closed "not planned"). Backend JWT verification is the actual security boundary; AuthGuard is UX glue.

Protected page coverage (GUEST-1): only the personal-data pages require login — /history, /my-problems (+detail), /classify, /upload, /videos/detail, /dashboard, /settings. Everything else is usable signed-out; saving asks for sign-in inline. (A019.16 gated every page because logging needs a user_id; the gate now sits on the save action instead of on app entry.)

---

## 3-Level Intelligence System (Roadmap)

| Level | Status | What it adds |
|-------|--------|-------------|
| **Level 1: Solo Analysis** | ✅ Working | Gemini analyzes video with general climbing knowledge |
| **Level 2: Contextual Analysis** | 🎯 Phase 3d | + climb data from BoardLib DB (grade, holds, angle) |
| **Level 3: Expert Comparison** | 🔮 Phase 5 | + expert reference video for side-by-side comparison |

Level 2 architecture (Phase 3):
```
Board-only Kilter SQLite DB (~62MB, local, gitignored — C001)
  │  ~205k 12x12 climbs with grade, holds, angle, ascents
  │
  ▼
GET /api/climbs/search?q={name}&angle={angle}
  │  → Autocomplete from local DB
  │
  ▼
POST /api/videos/upload + climb_id + angle
  │  → Fetch climb data from BoardLib DB
  │  → Build enriched Gemini prompt with climb context
  │  → Structured JSON output with technique scores, move-by-move analysis
```

---

## Key Technical Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Video analysis | Gemini File API (whole video, 1 call) | Frame-by-frame = rate limit disaster (15 req/min) |
| Background processing | FastAPI BackgroundTasks | Celery/Redis too complex for MVP |
| Climb data | Board-only Kilter SQLite DB (Aurora/BoardLib schema) | BoardLib downloaded the official DB until the Aurora API shut down (2026-03); since C001 the DB is rebuilt with `build_board_db.py` from the frozen local DB + the public Boardsesh snapshot (204,559 Original 12x12 climbs) |
| Climb identification | Search/autocomplete first | Visual LED recognition deferred to Phase 4 |
| UUID storage | String(36) | SQLite + PostgreSQL compatibility |
| App database | SQLite in dev and in production (Railway persistent volume) | Simple, no setup; PostgreSQL planned (Phase 7) |
| Native app | Capacitor (wraps Next.js) | BLE plugin available, zero frontend rewrite, iOS + Android |
| BLE | Custom encoder (`kilter-protocol.ts`) over `@capacitor-community/bluetooth-le` | Pure encoder reimplemented from grip-connect reference. API level 3 + 2. grip-connect stays as reference, not imported. Web Bluetooth insufficient for iOS Safari |
| Hold classification | Manual classification via `/classify` UI | HC-4 (AI batch) removed — manual-first by Daniele + Christie in gym. Proprietary asset, prerequisite for Discovery |
| Routing (Capacitor) | Query-param routes (`/discover/detail?id=`) | Dynamic `[param]` segments don't work in Capacitor static export |
| Safe-area CSS (B017) | Plain utilities in `app/safe-area.css`, imported separately from `globals.css` | Tailwind v4's postcss pipeline strips plain class rules from the Tailwind entrypoint (even inside `@utility`/`@layer`). Separate CSS import survives. `.pt-safe`/`.pb-safe`/`.pb-nav`/`.bottom-above-nav` (sticky bars parked above BottomNav) read the `--safe-top`/`--safe-bottom` tokens (globals.css); `viewport-fit=cover` set via Next `viewport` export in `app/layout.tsx` |
| Safe-area insets on Android (B036) | Every safe-area rule = `max(env(safe-area-inset-*), var(--safe-area-inset-*))` | targetSdk 36 → Android 15+ enforces edge-to-edge and the WebView's `env()` is unreliable (0 on Samsung S22/S24 → header under the status bar). Capacitor 8's built-in SystemBars plugin injects the real insets as `--safe-area-inset-*` on `<html>`; `--safe-top` (globals.css) and the bottom utilities (safe-area.css) max() both sources. Bottom stays env()-direct at the usage site (no `--safe-bottom` token) per B034's iOS env()-through-custom-property caution. iOS unaffected: `IosSafeArea.tsx` overrides `--safe-top` inline on native iOS (beats the `:root` rule); on web the injected vars don't exist → 0px fallback. `SystemBars: { style: 'DARK' }` in `capacitor.config.ts` keeps status-bar icons light over the dark app (Android-only option). Verified live on an API-37 emulator via CDP (injected top=44px/bottom=24px, `--safe-top`→45px) |
| Discovery filter persistence (B017) | sessionStorage (`climbritz:discover:filters`, 24h TTL) | Mirrors `filtered-list-storage.ts`. Initial-state priority: URL params > sessionStorage > defaults — preserves shareable-link intent while fixing back-nav reset |
| Identity provider | Clerk (hosted) | Outsource password storage, MFA, OAuth, password reset, email verification — saves ~2 weeks vs in-house |
| Clerk Provider variant | `@clerk/clerk-react` SPA-mode | `@clerk/nextjs`'s ClerkProvider transitively requires server-actions.js, incompatible with `output: 'export'` |
| Route protection (Clerk) | Client-side `useAuth()` | `clerkMiddleware` silently dropped from static-export bundles per Clerk issue #4647 |

---

## Environment Variables

| Variable | Purpose | Default | Where |
|----------|---------|---------|-------|
| `DATABASE_URL` | SQLAlchemy connection string | — (required) | `.env` |
| `CLERK_JWKS_URL` | Clerk JWKS endpoint for JWT verification (REQUIRED in production — startup guard) | `""` | `.env`, Railway |
| `CLERK_SECRET_KEY` | Clerk Backend API secret — used by account deletion (`DELETE /api/users/me`) and the admin recent-users endpoints; JWT verification itself only needs JWKS | `""` | `.env`, Railway |
| `CLERK_WEBHOOK_SECRET` | Svix signing secret for `POST /api/webhooks/clerk` (503 when unset) | `""` | Railway |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` | New-sign-up alert + on-request admin summary (skipped when unset) | `""` | Railway |
| `GMAIL_ADDRESS` / `GMAIL_APP_PASSWORD` | Welcome email via Gmail SMTP (Google App Password; skipped when unset) | `""` | Railway |
| `CLERK_PUBLISHABLE_KEY` | Clerk publishable key (also as `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` for frontend) | `""` | `.env`, Vercel |
| `GEMINI_API_KEY` | Google AI Studio API key | `""` | `.env`, Railway |
| `GEMINI_MODEL` | Gemini model to use | `gemini-2.5-flash` | `.env` |
| `UPLOAD_DIR` | Video file storage path | `uploads` | `.env` |
| `BOARDLIB_DB_PATH` | Path to BoardLib SQLite DB | `data/kilter.db` | `.env`, Railway |
| `ENVIRONMENT` | `development` / `production` | `development` | `.env`, Railway |
| `ALLOWED_ORIGINS` | Comma-separated CORS origins | `http://localhost:3000` | Railway |
| `ADMIN_SECRET` | Secret for admin upload-db endpoint | `""` | Railway |
| `NEXT_PUBLIC_MOBILE` | Force API base URL to Railway prod, ignoring `NEXT_PUBLIC_API_URL` (frontend) | unset | Capacitor build |
| `NEXT_PUBLIC_API_URL` | Backend URL for web/dev builds. Ignored when `NEXT_PUBLIC_MOBILE=true` | `http://localhost:8001` | `.env.local` |

See `backend/app/core/config.py` for the full Pydantic Settings model.

---

For the complete API endpoint list and project structure tree, see `CLAUDE.md`.
For strategy, pricing, and phase plan, see `ROADMAP_ACTIVE.md`.

*Architecture doc created: March 2026 (B002)*
