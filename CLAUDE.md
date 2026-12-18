# 🧗 Claude Code Guidelines — Climbritz

> Last updated: 2026-12-18
>
> Stable reference: how to work on this repo + what the system is **now**.
> For the brief-by-brief history and current status, see `PROJECT_STATUS.md`.
> For the forward plan, see `ROADMAP_ACTIVE.md`.

## Project Overview

**Climbritz** — AI climbing companion for Kilter Board. One product, two tiers:

| Tier | Name | Value prop | Price |
|------|------|------------|-------|
| **Free** | Discovery | Search 204,559 climbs (Kilter Original 12x12) by grip type, AI session builder, problem generation, BLE board control, attempt logging + history | Free |
| **Paid** | Coach | Video upload → Gemini technique analysis with climb context (Levels 1–3), move-by-move coaching | €7.99/month |

**Tech stack:**
- Frontend: Next.js 14 + TypeScript + Tailwind CSS v4 + shadcn/ui (static export, wrapped by Capacitor for iOS/Android)
- Backend: Python 3.11 + FastAPI + SQLAlchemy + Alembic (SQLite dev/prod, PostgreSQL planned)
- AI: Gemini 2.5 Flash (File API, `google.genai` SDK)
- Auth: Clerk (hosted sign-in/sign-up, JWKS-verified)
- Climb data: board-only Kilter DB (Aurora-compatible SQLite, Kilter Original 12x12 with kickboard only, ~62 MB, gitignored), rebuilt with `backend/scripts/build_board_db.py` from the local DB + the public Boardsesh snapshot. The Aurora API that BoardLib synced from has been dead since 2026-03, so `boardlib database` no longer updates it.

**Key asset — hold classification database:** every hold on the Kilter Board tagged by grip type (Jug / Good Crimp / Crimp / Sloper / Undercling / Pinch). No competitor has this. Enables grip-type filtering, session builder, problem generation, and BLE "illuminate only [type]".

**BLE (Phase 3e):** runtime path is `lib/ble/transport.ts` (wrapper over `@capacitor-community/bluetooth-le`) + `lib/ble/kilter-board-service.ts` (Kilter orchestration + UUIDs) + `lib/ble/kilter-protocol.ts` (pure packet encoder, API level 3 + 2). Connection state is **global** (B035): `components/BleProvider.tsx`, mounted in the root layout, owns the single state machine (8 states + promise-chain write serialization); pages consume it via `useBle()` — connect once, stay connected across navigation and app background. Contract: never disconnect except on explicit user tap; **never auto-reconnect** (gym etiquette — manual tap only); app resume runs a read-only `getConnectedDevices` check to re-sync the UI — queried with the advertisement UUID **and** the Nordic UART service (iOS matches GATT services; the ad UUID alone can return empty while the link is alive → false "Disconnected", and a still-connected board doesn't advertise, so the picker can't find it). On a Connect tap, a link the UI already lost (last device of this app session, kept until an explicit Disconnect) is released first so the board advertises again; transport `onDisconnect` events only act on the current device. Web Bluetooth / Grip Connect are NOT on the runtime path — `@hangtime/grip-connect` stays in `package.json` as protocol reference only (never imported). API level comes from an explicit `@N` suffix in the name: when the picked device's name has none, a short `scanForLocalName` reads the live advertisement before connecting (on iOS `device.name` is the cached GAP name after the first connection, e.g. `Kilter Board`, no `@3`). A name without suffix → **level 2** (official-app rule; a bare `Kilter Board` is the newer **Kilter-built LED box**); no name at all → 3. **Write type:** after connect the UART write characteristic's properties pick the mode — the Kilter-built box supports only write-with-response and **iOS silently drops write-without-response** to it (nothing lights, no error), so without-response is used only when the characteristic advertises it (old Aurora boxes, 18ms pacing); otherwise with-response, 100ms apart (what the official app does). Escape hatch: the `API vN ⇄` chip in the BLE card (`components/BleProtocolToggle.tsx`, Discover detail + `/ble-test`) flips v3 ⇄ v2 via `useBle().setProtocol`, persisted per device in localStorage (`climbritz.ble.apiLevel.<deviceId>`) and re-applied on connect. Field debugging: `/ble-test` shows a **Diagnostics** card (picked vs advertised name, API level, write mode, write-characteristic properties, last write OK/FAILED + error) with a write-mode switch and **Try all 4** (API v2/v3 × with/without response, 5 s each) — `getBleDiagnostics` / `setWriteMode` in `kilter-board-service.ts`. Protocol docs: https://github.com/1-max-1/fake_kilter_board

**Competitors:** Climbdex (free, open-source, no AI), Kilter Lookup (limited filters, no AI), kilterboard.io (official, no AI/grip-type filter). None combine AI + Kilter context + proprietary hold classification.

---

## 📦 Current State (high level)

Detailed per-brief history lives in `PROJECT_STATUS.md` (decisions log) and `ROADMAP_ACTIVE.md` (checklist). Summary:

- **Phase 1–2 ✅** — FastAPI backend, Clerk auth, video upload + Gemini File API analysis (Coach Level 1 working).
- **Phase 3a/3b ✅** — BoardLib DB integration; climb search + detail API with grade/ascents/quality/sort/moves/benchmark filters, 500-result cap + `total_count` envelope.
- **Discovery frontend ✅** — `/discover` search + always-visible grade strip (1 tap = a grade, 2 = a range, ★ My grade from your sends) + filter panel, active filters as removable chips with Clear all (sort is not a filter: own control by the result count), angle/grade/sort remembered across launches, `/discover/detail` board visualization, climb logging + `/history` (stats header, sessions, pyramid, trend), per-user hold classification (`/classify`, cloud-synced).
- **BLE ✅** — `/ble-test` (LED presets) + climb illumination on `/discover/detail` (connect → illuminate, Next/Prev auto-send).
- **Mobile ✅** — Capacitor iOS + Android (iOS uses the UIScene life cycle: scene manifest in `Info.plist` + `SceneDelegate` in `AppDelegate.swift` — mandatory on iOS 27, without it the app traps at launch; the simulator may run an older iOS, so check a launch on the paired iPhone with `xcrun devicectl` before uploading); Clerk **production** auth working on both platforms (custom domain `clerk.climbritz.app`, email+password). Android on Play Console closed testing (Alpha track, testers via the `climbritz-testers` Google Group); iOS live on the App Store since 2026-11-30 (`apps.apple.com/app/id6770600150`), TestFlight (external "Public Beta" group) still used for betas. Release state (versions, review status) lives in `PROJECT_STATUS.md`.
- **Social sign-in + save password (iOS)** — `components/SocialSignIn.tsx` (Google / Apple above the Clerk widget, iOS app only, only for providers enabled in Clerk) and `components/PasswordSaver.tsx` ("Save password?" after an email sign-in; password held in memory only) over the in-app plugin `ios/App/App/NativeAuthPlugin.swift`. Google returns through `public/app-callback.html` on the live site. Clerk's in-widget social buttons are hidden in the app; app versions before this do not hide them, so enabling a provider in production shows them a dead button. See `docs/CLERK_CAPACITOR_AUTH.md` Gate 5.
- **Coach tier** — Video Analysis (L1) is live and the homepage tile is a normal entry point. The old "Coming Soon" pill was removed in A-STORE-PROD-001 (factually wrong + an App Store Guideline 2.1 trigger). No pricing or payment surface exists anywhere in the app — keep it that way until an IAP exists, or Guideline 3.1.1 becomes an automatic rejection.
- **Play — Add-On game** — `/play` (home Play tile): pass-and-play party game on the board, 2–6 players. Each turn repeats the sequence and adds one hold; **Sent** keeps it, **Fell** discards it and costs a life (1 life default, 2, or 3 "Easy"). Optional **feet mode** (setup switch, default off): start = 2 hands + 1 foot, each turn 1 hand + an optional foot; feet are yellow (role 15) on screen, wall and saved problem, Fell discards both. Big current-player name + hearts readable from the wall; winner fanfare / sad-trombone elimination cue + confetti on game over (reduced-motion safe). Discreet count-up turn timer (informative only, resets on each turn). Pure reducer in `app/play/game-state.ts`; LEDs via `useBle().sendLEDs` (never auto-connects; once connected the header board chip becomes **💡 Light up** — manual re-send of the current holds — and shows a failed write as "LEDs failed · retry"); game persisted in localStorage (6h TTL) with resume; finished sequence can be saved as a My Problem.
- **Arcade — Deadpoint** — `/arcade` (home Deadpoint tile): 3D deadpoint-timing mini-game from the separate `deadpoint` repo (board mode: one big button that names its action — GO / CATCH / FEET! / MATCH —, SHAKE capped at 4 per jug, tap bubbles for chalk, jumps and foot tricks (heel hook, toe hook, knee bar, drop knee) that are generous on the first grades and tighten with the grade; two halves behind its own BOARD | CRAG dock: the LED board, and **Open Air** — single-pitch sport routes on rock with rope, clips, a gear rack and crux replicas playable on the board; progress in the iframe's `deadpoint:save` localStorage key), vendored as one self-contained HTML file (`public/arcade/deadpoint.html`, refreshed with `scripts/sync-deadpoint.sh`, source SHA in `public/arcade/VERSION`) and shown in a same-origin iframe (`?lang=en&embed=1`). Bundled, offline, no remote code; no BottomNav, no AuthGuard (works even if Clerk cannot load). The web-only `/gioco` rewrite proxies the GitHub Pages build (English by default since deadpoint 529e281; `?lang=it` for Italian). Game grades are French/Font only.
- **Native feedback** — `lib/feedback/`: haptics (log buttons, game), keep-awake during a game, synthesized Web Audio cues (muted by default; toggle in `/settings` and in `/play`). All no-op on web where unsupported and never throw.
- **Logging Undo** — `LogSection` is a 4-button grid (Flash / Send / Attempt / Project); a mis-tap is reverted from the `Toast` Undo action (restores the snapshot of today's row, or deletes it if the tap created it, and restores a cleared project flag). No instant Remove button.
- **Account deletion** — `/settings` → `Delete account` (Guideline 5.1.1(v)), one tap from home via the ⚙️ beside the avatar (signed-in only — guests have no account to delete).
- **Guest mode** — the app opens without an account: home, Discover (+detail), AI Create, the hold editor, Play, Deadpoint, `/ble-test` and `/board-map` all work signed-out. An account is asked for only when saving (log / project / save a problem or a Play sequence) via the inline `SignInPrompt` ("Sign in to save" + "Not now") — never a silent failure, never a redirect mid-use. Personal-data pages (`/history`, `/my-problems`, `/classify`, `/upload`, `/videos/detail`, `/dashboard`, `/settings`) keep the `AuthGuard` redirect. Guest pages use `<AuthGuard optional>` (waits for Clerk at most 4 s, then renders as a guest — poor gym signal must not leave a spinner) and must not call login-only endpoints signed-out (a 401 with no Clerk user hard-redirects to `/sign-in` in `app/lib/api.ts`). After sign-in the user returns to the screen they left (`lib/auth/return-to.ts` + `ReturnToRedirect`; same-origin paths only, 15 min). Signed-out home shows "Create account" / "Sign in" where the ⚙️ + avatar are.

- **Problem Generation (Phase 3f) ✅ v2 + save + feedback** — `/generate` ("AI Create") + `POST /api/climbs/generate`. Corpus-guided remix of a real climb from the filtered pool: swap ≥2 hand holds (same-role, corpus-derived ε + y-bands, weighted by real usage), every candidate checked for reach and grade drift → light it up over BLE. One-tap save → "My Problems" (`/my-problems`, AI-proposed name, loggable, merged into Discovery with a MY badge); hold editor at `/create`; 👍/👎 + perceived-difficulty feedback on every roll (`problem_generations`). Grip-type filtering and feeding the feedback back into the generator are future.

**Next up:** see `ROADMAP_ACTIVE.md` (forward plan, Now → Next → Later → Backlog).

---

## 🌐 API Surface (canonical reference)

Auth: protected routes accept `Authorization: Bearer <Clerk JWT>` (verified in `core/clerk.py` against the Clerk JWKS) or, in non-production only, `X-User-ID: <uuid>` as a dev/test fallback. There are no `/api/auth/*` endpoints — Clerk owns identity.

**Videos**
- `POST /api/videos/upload` → 202 (background Gemini analysis)
- `GET /api/videos/{id}` → video + status/results · `GET /api/videos` → paginated list · `DELETE /api/videos/{id}` → 204, also purges the file from the Railway volume (best-effort; a missing file never blocks the row deletion)

**Climbs** (BoardLib, read-only)
- `GET /api/climbs/search?q=&angle=&grade_min=&grade_max=&min_ascents=&min_quality=&moves=&benchmark=&nomatch=&my_problems=&sort=&limit=&done_filter=&project_filter=`
  - `moves` bucket: `any` | `le5` | `6-7` | `8-10` | `gt10`. `benchmark` (bool): climbs flagged at the selected angle (angle-specific by DB design). `nomatch` (bool, A029): only climbs with the setter's "no matching" rule (`climbs.is_nomatch`, climb-level — audit D019: flag is authoritative, no description heuristics); search results and the detail payload both carry `is_nomatch`. Animated sequences (`frames_count > 1`) excluded globally. `limit` defaults to 500, hard cap 500 (422 above). Response: `{climbs, total_count}` (total_count ignores the cap → drives the "showing the first 500" note on the result count).
  - When authenticated: also accepts `done_filter`/`project_filter` (`all`|`only`|`exclude`) and enriches each climb with `user_state` `{is_project, best_result, last_logged_at}`. **A030:** `my_problems` (`include` default | `only`) merges the user's saved generated problems — prepended, flagged `is_mine: true`, setter "You", `quality_average: null` (schema is `float|None`), ascents = own flash/send count; `only` skips BoardLib. Filters are applied with equivalent semantics Python-side; benchmark/nomatch/min_quality naturally exclude mine.
- `GET /api/climbs/{climb_uuid}?angle=` → full detail with holds · `GET /api/climbs/stats` → DB health
- `POST /api/climbs/generate` (public — no account needed; a JWT, when present, is only logged) → **Problem Generator (corpus-guided remix)**. Body `{angle, grade_min, grade_max, moves?, grip_types?}` (`grip_types` reserved — accepted but ignored). Builds the pool via the same `_build_search_filters()` path as Discovery (`min_ascents=5`): the 150 most-climbed matches plus a random draw from the whole matching set, up to 300. Picks a seed (weighted by √ascents; climbs with the "no matching" rule are never seeds), swaps ≥2 hand holds with same-role candidates within ε=24 board-units inside role y-bands (start ≤88 / finish ≥120), drawn **weighted by how often the pool's climbs use that hold in that role** — same-role 1:1 so move count is preserved; feet inherited from the seed. Each candidate is scored before it is returned: **reach** (widest gap between hand holds = longest edge of their spanning tree, may not exceed both the seed's and the pool's p90), paired starts/finishes, and **grade drift** (per-angle grade model learned from the corpus in `services/grade_model_service.py`: per-hold difficulty scores + a small least-squares fit, lazy, cached in memory, refit when the DB file changes; used only for remix-minus-seed, `|drift| ≤ 1`). First candidate passing wins; if none does the best one is returned with `checks_passed: false`. Returns `{holds: [{placement_id, role}], meta: {seed_uuid, swapped_count, filters, estimated_difficulty, grade_drift, checks_passed, generation_id}}` (the two grade fields are `null` for an angle with too little data to fit a model). The problem itself is not saved, but every roll is recorded in `problem_generations` (migration 007: filters, seed, frames, scores, nullable `user_id`) — best-effort, `generation_id` is `null` if the write fails and the problem is still returned. `422` when the pool is `< 10` climbs or no seed reaches 2 swaps. Pure remix logic in `services/problem_generator.py`; measure a tuning change with `scripts/evaluate_generator.py` (rolls on the real DB, optional `--baseline` older generator file); saving lives in `/api/my-climbs` (A030); grip-type filtering is a future brief.
- `PUT /api/climbs/generations/{generation_id}/feedback` (public — the unguessable id is the only handle) → feedback on a generated problem. Body `{rating?: up|down|null, perceived_difficulty?: too_easy|right|too_hard|null}`, partial (only the keys sent change; `null` clears). Returns `{generation_id, rating, perceived_difficulty}`; `404` unknown id. Stored on the roll's own row (`generation_log_service.py`). Not yet fed back into the generator — it is the data to tune it with.

**My Problems** (A030/A031 — saved AI-generated climbs, JWT, owner-scoped)
- `POST /api/my-climbs` → 201. Body `{frames, angle, seed_climb_uuid?, name?, grade?, generation_id?}` (`generation_id` links the save to its roll in `problem_generations` and gives a guest's roll its owner; unknown / someone else's / already-linked ids are ignored, never an error). Validates the exact BoardLib `p{placement_id}r{role_id}` encoding (roles ∈ {12,13,14,15}, no dup placements, **1–2 start, 1–2 finish, ≥3 holds** (A031) → 422). `name`/`grade` are optional client overrides (A031 — the generate page persists the displayed name, the editor sets both); absent → grade prefilled from the seed's BoardLib stats and name proposed via `problem_name_service` (Gemini 2.5-flash text-only, `thinking_budget=0`, 2s timeout → local adjective+noun fallback; saving never fails/blocks on naming). Stored in `user_generated_climbs` (migration 006, BoardLib-compatible: `is_listed` for future publishing, `is_nomatch` A029 parity).
- `POST /api/my-climbs/propose-name` (A031) → `{name, source: "ai"|"fallback"}`. Body `{angle?, grade?, grip_hints?}` (`grip_hints` reserved). Backs name-on-generate; never fails.
- `GET /api/my-climbs` → list, newest first, each with `ascent_count` (user's flash/send logs) · `GET /api/my-climbs/{uuid}` → detail incl. BoardLib-shaped `holds`, plus `generation_id` + `feedback {rating, perceived_difficulty}` when it was saved from a recorded roll (else both `null`) · `PATCH /api/my-climbs/{uuid}` `{name?, grade?, frames?}` (A031 — frames fully re-validated; logs stay attached, uuid-keyed) · `DELETE` → 204. Cross-user access → 404.
- Generated uuids are loggable: `POST /api/logs` checks `user_generated_climbs` (owner-scoped) before the BoardLib meta guard; `GET /api/logs/sessions` resolves their name/grade too.

**Users** (A-STORE-PROD-001 — App Store Guideline 5.1.1(v))
- `DELETE /api/users/me` (JWT) → 204. Permanently erases the caller's account. **Contract: local data first, Clerk identity last** — a Clerk failure leaves a working login on an empty account (recoverable, retry finishes it) rather than an orphaned Clerk user. Deletes explicitly, child-first (`climb_logs` → `user_climbs` → `user_hold_classifications` → `user_generated_climbs` → `problem_generations` → `video_uploads` → `users`) and **never relies on `ON DELETE CASCADE`** — SQLite FK enforcement is off, so the declared cascades are no-ops (ticket **B-FK-ENFORCE**); explicit deletes are also what the Postgres move needs. Purges video files from the Railway volume. Gemini File API uploads are deliberately *not* deleted (Google's 48h TTL handles them; not worth opening `gemini_service.py`). Idempotent → second call 204. Clerk unreachable → **502**, `CLERK_SECRET_KEY` unset → **503**, both with a generic detail (no stack trace, no Clerk body). Erasure in `services/account_service.py`; the Clerk `DELETE /v1/users/{id}` call lives in `clerk_admin_service.py` — `core/clerk.py` is untouched.

**Holds**
- `GET /api/holds/board-image` · `GET /api/holds/{placement_id}/image`

**Logs** (per-user climb logging)
- `POST /api/logs` → 201. Body `{climb_uuid, angle, result_type}`. Strength flash > send > attempt; same-day same-result re-tap increments `attempts_count`, stronger result upgrades. Rejects animated sequences (422). Reads `X-User-Timezone` (IANA) to resolve `local_date`, UTC fallback.
- `GET /api/logs?climb_uuid=&from=&to=&limit=` · `GET /api/logs/sessions?from=&to=` (grouped by day, enriched with climb_name + grade) · `PATCH /api/logs/{id}` · `DELETE /api/logs/{id}` → 204 (both recompute `user_climbs`)

**User-climbs**
- `GET /api/user-climbs/{climb_uuid}?angle=&recent_limit=` → `{state, recent_logs}` · `PATCH /api/user-climbs/{climb_uuid}/project` → toggle `is_project` (idempotent)

**Stats**
- `GET /api/stats/pyramid?from=&to=&result_filter=` (`flash`|`send_or_better`|`all`) → `[{grade_band, count}]`
- `GET /api/stats/trend?from=&to=` → `[{week_start, flash_count, send_count, attempt_count}]` (ISO-week)

**Coach** (A025 — free-tier AI progress comment, text-only Gemini, on-tap)
- `POST /api/coach/summary?from=&to=` (JWT) → `{summary}`. Assembles the user's real range stats (sessions/volume/flashes/sends/peak/grade-dist/trend) via `log_service` and asks `gemini-2.5-flash` (text-only, `thinking_budget=0`) for a 2–3 sentence factual note. Ephemeral (no persistence/table). 0 sessions → fixed fallback (no Gemini call); Gemini failure → 502 (retryable).

**Classifications** (per-user hold grip-type, cloud-synced, Clerk-gated)
- `GET /api/classifications` · `PUT /api/classifications/{placement_id}` body `{category}` upsert · `DELETE /api/classifications/{placement_id}` → 204 idempotent
- `POST /api/classifications/import` body `{classifications: [{placement_id, category}, …]}` → `{total}`. Merge upsert (preserves unsent rows), cap 1000, tolerates+ignores `x`/`y`. `category` ∈ `jug | good_crimp | crimp | sloper | undercling | pinch`.

**Admin**
- `POST /api/admin/sync-db` (JWT) → runs `boardlib database kilter` (**dead path** — Aurora API shut down 2026-03; refresh with `build_board_db.py` + `upload-db` instead) · `POST /api/admin/upload-db` (ADMIN_SECRET) → upload DB to Railway volume
- `POST /api/admin/notify-recent-users?limit=` (X-Admin-Secret) → pushes a compact summary of the recent sign-ups (same join as below) to Telegram; returns `{sent, count}`, `sent: false` when Telegram is not configured or the send failed (still 200).
- `GET /api/admin/recent-users?limit=&include_devices=` (X-Admin-Secret) → newest Clerk sign-ups joined with in-app activity. Server-side join of the Clerk Backend API (email/name/created/last-sign-in/last-active + device-OS/city from session `latest_activity`) with our DB (climb_logs / videos / classifications / projects via the `users` shadow row; `has_local_row=false` ⇒ never used the app). Read-only. Clerk calls live in `services/clerk_admin_service.py` (httpx) — `core/clerk.py` untouched. Devices are best-effort ([] on any Clerk hiccup). 503 if `CLERK_SECRET_KEY` unset, 502 on Clerk API error.

**Webhooks**
- `POST /api/webhooks/clerk` → Svix-signed Clerk webhook. Verifies the signature against `CLERK_WEBHOOK_SECRET` (svix lib) and on `user.created` pushes a Telegram alert (`TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID`) — automatic new-sign-up notification — and sends the welcome email via Gmail SMTP (`GMAIL_ADDRESS`/`GMAIL_APP_PASSWORD`, skipped when unset). Both best-effort; 503 if secret unset, 400 on bad signature. Separate from `core/clerk.py` (different secret/library, no auth code touched). Setup steps: `docs/ADMIN_RUNBOOK.md`.

**Deploy:** Backend on Railway (SQLite + board-only kilter.db uploaded via `/api/admin/upload-db`; the BoardLib auto-download in `railway.toml` is a dead path since the Aurora shutdown, persistent volume `/data/climbritz`; startup re-downloads if `SELECT 1 FROM climbs` fails, `_validate_boardlib_db()` crashes prod on invalid DB). Frontend on Vercel. Health: `GET /health`.

---

## Core Rules for Claude Development

### 📋 Code Standards
- **Language**: English for code AND rendered UI strings (climbing jargon — flash / send / attempt / project — stays untranslated). Comments + commit bodies can be Italian when natural, but never user-visible text. See `feedback_ui_english.md` in the memory store.
- **Style**: PEP 8 (Python), ESLint (TypeScript). Type hints / TS types always.
- **No secrets in code**: environment variables only.

### ✅ ALWAYS
1. Write tests for every feature — pytest (backend), Jest (frontend).
2. Test locally before push — full suite must pass.
3. Run `npm run build` before every push with frontend changes — pytest/jest do NOT catch Next.js type errors or invalid page exports; only the build does.
4. Conventional commit messages (`feat: add video upload endpoint`).
5. Push after each working feature — small, atomic commits.

### ❌ NEVER
1. Commit broken code.
2. Push credentials, API keys, or .env files.
3. Change DB schema without a new Alembic migration.
4. Skip tests.
5. Add circuit detection as a primary feature (it's Phase 4 — visual LED recognition).

### 📄 Doc Alignment Rule (Non-Negotiable)
When a change touches a fact shared across docs (model version, deploy status, repo URL, endpoint shape, etc.), **update ALL files that reference it in the same commit.** Cross-check: `README.md`, `backend/README.md`, `CLAUDE.md`, `PROJECT_STATUS.md`, `RESEARCH.md`, `ARCHITECTURE.md`.

**Hard-coded numbers (test counts, climb counts, DB size) decay fast.** Prefer descriptions ("tests" not "229 tests") unless the number is the point. If a number must appear, grep all `.md` for the old value before committing.

**Keep this changelog-free.** CLAUDE.md describes how the system works and how to work on it — not what each brief did. Narrate briefs in `PROJECT_STATUS.md`, not here.

---

## 🏗️ Project Structure

```
climbritz/
├── backend/app/
│   ├── api/            videos · climbs · generate(A026) · my_climbs(A030) · holds · admin · logs · user_climbs · users(DELETE /me — account erasure) · stats · coach · classifications · webhooks(clerk→telegram) · circuits(stub)
│   ├── core/           config (prod guard on CLERK_JWKS_URL) · database · clerk (JWKS verify + shadow-row + cache) · deps (get_current_user_id / get_optional_user_id)
│   ├── models/         user (Clerk shadow row) · video · climb_log · user_climb · user_hold_classification · user_generated_climb (A030) · problem_generation (generation log + feedback)
│   ├── schemas/        user · video · climb · generate(A026) · my_climbs(A030) · logs · classifications
│   ├── services/       gemini_service · coach_summary_service (A025 text-only) · problem_name_service (A030 AI naming + local fallback) · account_service (full account erasure + video-file purge) · clerk_admin_service (admin recent-users + user delete, httpx Clerk API) · telegram_service (signup alert) · email_service (Gmail SMTP welcome email, best-effort) · problem_generator (pure corpus-guided remix: usage-weighted swaps + reach / grade-drift scoring) · grade_model_service (per-angle grade estimator learned from the climb DB, in-memory cache) · generation_log_service (records each roll, feedback, save link — best-effort) · my_climbs_service (A030 CRUD + Discovery merge + logs guard) · climb_service (read-only BoardLib) · log_service · classification_service · video_service · storage_service
│   ├── utils/          kilter_parser
│   └── main.py
├── backend/alembic/versions/   001 initial · 002 video_form_analysis · 003 clerk_auth · 004 a021_climb_logging · 005 user_hold_classifications · 006 user_generated_climbs (A030) · 007 problem_generations (generation log + feedback)
├── backend/tests/              one test_*.py per api/service + fixtures/test_kilter.db
├── backend/scripts/            regenerate_board_assets · seed_a019_test_fixtures · seed_a022_test_fixtures · seed_a026_test_fixtures · analyze_a026_corpus (Phase 0 one-shot) · evaluate_generator (offline generator metrics on the real DB, optional `--baseline`) · build_board_db (C001 — board-only Kilter DB from local DB + Boardsesh snapshot; stdlib, self-verifying) · seed_review_accounts (A-STORE-PROD-002 — App Store reviewer accounts; idempotent, seeds via the live API, `--dry-run`, refuses `sk_test_`) · verify_hold_suggestions (HC-VERIFY — checks the hold-type draft against mounting orientation + usage difficulty, adds the screw-ons, `--crops` writes their thumbnails, `--dry-run`)
├── app/ (Next.js frontend)
│   ├── page.tsx · sign-in (prefills the last email used on this device; with none stored shows a "Create an account" entry) · sign-up (password rules stated under the widget) · login(redirect) · dashboard · upload
│   ├── generate/       page ("AI Create": A026 filters → remix → board + BLE → re-roll; A030 one-tap Save; A031 name-on-generate + Edit + Start-from-blank; shows the estimated grade "≈ 6b+/V4" and the feedback row; "Save as is" stores the estimated grade label) · pending-storage (keeps a guest's generation across sign-in)
│   ├── create/         page (A031 hold editor: palette+paint, live BLE, validation) · editor-state (pure transitions) · draft-storage (sessionStorage hand-off)
│   ├── my-problems/    page (A030 — saved problems list) · detail/page (board + BLE + LogSection + inline edit + Edit holds (A031) + delete)
│   ├── discover/       page (always-visible grade strip + search + filters; active filters as removable chips + Clear all) · grade-pick (pure tap rule: 1 tap = grade, 2 = range) · active-filters (pure chip list; sort is not a filter) · my-grade (signed-in "My grade" range from the user's sends) · discover-prefs (angle + grade + sort in localStorage for a cold start) · detail/page (board + BLE + Next/Prev) · detail/climb-to-leds · filtered-list-storage · discover-filters-storage
│   ├── history/        page · coach-comment (A025) · sessions-list · grade-pyramid · trend-chart
│   ├── classify/       page (cloud-synced; ✨ Review AI suggestions mode + **Confirm by type**) · state · review (pure queue: 20 unclassified holds nearest the user's done ones) · by-type (pure: pending proposals per type, untag set, type-colored LED commands) · type-review-panel (type picker → thumbnail grid + BLE + one-tap confirm via the bulk import, Undo) · ble-test/ (presets · board-preview)
│   ├── play/           page (Add-On game) · game-state (pure reducer: setup → pickStarts → pick → climb → over; lives; optional feet mode; informative turn timer) · hold-pick (tap → nearest pickable hold) · led-commands · game-storage (localStorage resume + prefs)
│   ├── arcade/         page (ARCADE-001 — full-screen iframe → /arcade/deadpoint.html?lang=en&embed=1, slim back header, no BottomNav)
│   ├── settings/       page (Delete account: 2-step confirm, type-DELETE, clears web storage + Clerk signOut + hard redirect; Sounds toggle; Invite a friend: static QR `public/invite/get-qr.svg` → `climbritz.app/get` + Share (native sheet where `navigator.share` exists) + Copy link, store-neutral copy. Reached in 1 tap via the ⚙️ next to the avatar on `/`)
│   ├── get/            page (public, no AuthGuard: smart install link — iOS `location.replace`s to the App Store listing; Android stays and shows 2 steps (join tester Google Group → Play opt-in, which refuses non-members); desktop stays; URLs in `lib/installLinks.ts`; never redirects inside the native app)
│   ├── board-map · videos/detail · privacy · debug
│   ├── lib/            api.ts (Clerk JWT per call, 401-retry-once) · clerk.d.ts · grades.ts · angles.ts (shared board angles)
│   ├── data/           placements_12x12.json + leds_12x12.json (generated by backend/scripts/regenerate_board_assets.py) · hold_suggestions.json (proposed grip types for the bolt-ons + the screw-ons used as hands, review-only — never stored until the user confirms, one by one or a whole type at a time; v2 checked by `backend/scripts/verify_hold_suggestions.py`; see backend/data/hold_research/)
│   └── layout.tsx (next/font: Space Grotesk + Inter Tight, self-hosted; mounts IosSafeArea + BleProvider) · globals.css (Tailwind v4 + B033 `@theme static` design tokens + B034/B036 `--safe-top` = max(`env()`, Capacitor-SystemBars-injected `--safe-area-inset-top`) for Android edge-to-edge) · safe-area.css (.pt-safe reads `--safe-top`; .pb-safe/.pb-nav/.bottom-above-nav max() env() with the injected bottom var directly — no token, see B036 note)
├── components/         BoardMap · ClimbBoardView · ClimbCard · StateIcons · LogSection · RecentLogs · FilterPanel (Discover's collapsible panel — no grade, that is the strip) · GradeQuickPicker (Discover grade strip) · GradeDisplay · StarRating · BottomNav · ClimbBleControls · BleProvider (B035 global BLE state + useBle()) · ClerkSpaProvider (allows Clerk redirects on the iOS `capacitor:` origin + `toAppPath`) · SocialSignIn (Google / Apple, iOS app) · PasswordSaver (asks iOS to save the password) · RememberEmail (stores the signed-in email for the `/sign-in` prefill) · AuthGuard (`optional` = render for guests too) · ProblemFeedback (👍/👎 + Too easy / About right / Too hard on a generated problem; optimistic, reverts on failure) · SignInPrompt (inline "Sign in to save" + `useGoToSignIn`) · ReturnToRedirect (back to the remembered screen after sign-in) · AuthShell · IosSafeArea (B034 native-iOS safe-area probe)
│   └── ui/             B033 design-system primitives: Button (keeps label + spinner while loading) · Chip · Card · PageHeader · EmptyState · LoadingState · StatusDot · Toast (auto-dismiss, optional action e.g. Undo, aria-live) · pressable (shared press feedback + touch classes) (no ComingSoonBadge — dropped)
├── lib/                ble/ (kilter-protocol · kilter-board-service · transport · status) · feedback/ (haptics · keep-awake · sound — dynamic native imports, no-op on web, never throw; sound muted by default) · auth/return-to.ts (post-sign-in target: sessionStorage, 15 min, validated same-origin path) · auth/native-auth.ts (NativeAuth plugin bridge) · auth/social-sign-in.ts (Google / Apple flow on clerk-js) · auth/pending-password.ts (typed password, memory only) · auth/last-email.ts (`climbritz:auth:last-email` in localStorage — email only, never the password; cleared by Delete account, kept on sign-out) · installLinks.ts (INVITE_URL + per-platform install URLs + pure detectPlatform/installUrlFor; only the targets change at public launch, never the QR)
├── public/arcade/      deadpoint.html (vendored Deadpoint build, single file) · VERSION (deadpoint git SHA + dates)
├── public/.well-known/ apple-app-site-association (iOS password AutoFill: `webcredentials` for `KSD2RSAZP2.app.climbritz`; pairs with `ios/App/App/App.entitlements`, wired into both build configurations via `CODE_SIGN_ENTITLEMENTS` since build 33 — automatic signing needs an Apple account signed in to Xcode to keep the Associated Domains profile; served as JSON via `vercel.json`)
├── public/invite/      get-qr.svg (static QR for https://climbritz.app/get, generated once with `npx qrcode -t svg -e M`)
├── scripts/            sync-deadpoint.sh (build ~/Projects/deadpoint or a path arg → public/arcade/) · git-hooks/ · trim_roadmap.py
├── capacitor.config.ts · android/ · ios/
├── CLAUDE.md (this) · PROJECT_STATUS.md (decisions log) · ROADMAP_ACTIVE.md (plan) · ARCHITECTURE.md · RESEARCH.md · README.md
└── docs/               README.md (index of every doc) · CLERK_CAPACITOR_AUTH.md · IOS_DEPLOY_RUNBOOK.md · STORE_RELEASE_RUNBOOK.md (App Store/Play pre-submission gate + lessons) · ADMIN_RUNBOOK.md (recent-users check) · DISCOVERY_DESIGN.md · lessons.md · store-assets/ · audits/ · council_reports/ · archive/
```

Legacy redirect pages (`discover/[climb_uuid]/`, `videos/[id]/`) exist for Capacitor compat → query-param routes.

---

## 🔧 Useful Commands

```bash
# Backend
cd backend && source venv/bin/activate
uvicorn app.main:app --reload --port 8001
pytest                 # all tests   ·   pytest --cov   ·   alembic upgrade head

# Frontend
npm run dev   ·   npm test   ·   npm run build   ·   npm run lint

# Mobile (Capacitor) — NEXT_PUBLIC_MOBILE=true is mandatory
npm run build:mobile   # static export to out/
npm run sync:ios | sync:android | open:ios | open:android
```

---

## 📱 Capacitor Compatibility Rules (Non-Negotiable)

The app ships via `next build` with `output: 'export'`. Every frontend change MUST follow these:

1. **NO dynamic routes (`[param]`)** for Capacitor pages — use query params (`/discover/detail?id=xxx`). Dynamic segments produce a `_.html` fallback the WebView can't resolve.
2. **Plain `<img>`, never `next/image`** — the optimizer doesn't exist in static export; images silently fail.
3. **API base URL hardcoded to Railway in mobile builds.** When `NEXT_PUBLIC_MOBILE=true`, `app/lib/api.ts` ignores `NEXT_PUBLIC_API_URL` (else a dev `localhost:8001` leaks into the APK). To target a non-prod backend, edit `app/lib/api.ts`.
4. **CORS must include `https://localhost`** (Android WebView origin), `capacitor://localhost` (iOS), `http://localhost` (dev). Production WebView origin is `https://app.climbritz.app` (Android) / `capacitor://app.climbritz.app` (iOS) — see `docs/CLERK_CAPACITOR_AUTH.md`.
5. **All navigation must be SPA** — no server-side / middleware redirects. Use `router.push()` or `<Link>`.
6. **No Next.js API routes (`app/api/`)** — all calls go to the FastAPI backend.
7. **Test every new page in the Capacitor build**, not just the browser (`npm run build:mobile && npm run sync:android` / `sync:ios`).
8. **Capacitor builds require `NEXT_PUBLIC_MOBILE=true`** — without it `next build` produces `.next/` not `out/`, and `cap sync` silently copies nothing.

---

## 🧪 Testing Requirements
- **Backend:** pytest, >80% coverage on new code. **Frontend:** Jest + React Testing Library.
- **Every commit must leave BOTH suites green** — no exceptions, not even pre-existing failures. Find red tests → fix them this session.
- **CI** (`.github/workflows/test.yml`): backend pytest + frontend jest + tsc + next build on every push/PR. Red CI is a blocker.
- **Pre-commit hook** (optional): `ln -sf ../../scripts/git-hooks/pre-commit .git/hooks/pre-commit` — bypass with `SKIP_TESTS=1` only when strictly needed.
- **Pre-push hook** (active): runs `npm run build` — aborts on build failure (last line of defence against broken Vercel deploys).

---

## 🎬 Development Flow
1. Receive task → understand scope.
2. Plan → files to change + dependencies.
3. Code → implement + tests.
4. Verify → run the FULL suites (`pytest` + `npx jest` + `npx tsc --noEmit`). Any red test, including untouched ones, gets fixed now.
5. Commit → clear message (hooks re-run suites).
6. Push → confirm success; keep GitHub Actions green.
7. **Doc Sync (MANDATORY)** → update affected docs in the same turn: `ROADMAP_ACTIVE.md` (✅/[x]), `PROJECT_STATUS.md` (date + status), `ARCHITECTURE.md`, `README.md`/`backend/README.md`. Commit as `docs: sync after {brief_id}`. **Not optional — do it without being asked.**

---

## High-Risk Modules — STOP Gate Required

These require **Phase 0 audit (read affected files, list call sites) → STOP → explicit OK** before any change:

| File | Why |
|------|-----|
| `backend/app/services/gemini_service.py` | AI pipeline — broken = no analysis |
| `backend/app/core/clerk.py` | Clerk JWT verification — broken = no auth |
| `backend/app/core/deps.py` | Dependency injection — affects all endpoints |
| `backend/app/api/videos.py` | Video pipeline — broken = core feature down |
| `alembic/versions/*.py` | Schema migrations — wrong = data loss |

Read first, print analysis, wait for OK, then implement.

---

**Owner:** Daniele Somensi + Claude Code
