
---
### Archived 2026-04-10

## Completed

### Phase 1 — Foundation ✅
- FastAPI backend with JWT auth
- SQLite (dev) / PostgreSQL (prod) ready
- Alembic migrations

### Phase 2 — Video Upload + Basic Analysis ✅
- Video upload endpoint (POST /api/videos/upload)
- Gemini 2.5 Flash via google.genai SDK (NOT frame-by-frame)
- Async processing with BackgroundTasks
- Frontend: drag-drop upload, progress bar, mobile-first

### B001–B005 — Cleanup & Migrations ✅
- Codebase rationalization, docs, SDK migration, settings migration
- 161 backend + 91 frontend tests passing (snapshot at B005 completion)
- Backend live on Railway, frontend on Vercel

### B007 — Kilter Board Prompt Rework ✅
- Board detection (non-Kilter videos return error)
- 5 scores: technique, body_tension, footwork, hip_positioning, power_management
- `improvements[]` with issue + fix + drill per item (max 3)
- Calibration guidance (8+ = strong, 9-10 = near-professional)
- Tested on 4 real Kilter Board videos
- See `backend/docs/PROMPT_AUDIT.md`

### B008 — Kilter Board Completion Rules ✅
- Added `KILTER BOARD COMPLETION RULES` section to prompt
- Defines start, send (match on purple/magenta), controlled dismount, and fall
- Fixes Gemini misinterpreting post-match dismount as a fall

---


### Prompt & Output Refinement (D001 → B007 → B008) ✅
- [x] Audit current Gemini prompt in `gemini_service.py` — D001-mini → PROMPT_AUDIT.md
- [x] Define compact structured JSON output schema — B007
- [x] Dual grading: removed AI estimation entirely (comes from DB in Level 2) — B007
- [x] Test with real climbing videos — 4 videos tested in B007
- [x] STOP gate: B007 reviewed and merged; B008 completion rules added
- [x] Kilter Board completion rules (match = send, dismount ≠ fall) — B008


### 3a — BoardLib Database Setup (1 week) (✅ Complete)
- [x] Add `boardlib` to requirements.txt
- [x] Script to download/sync Kilter Board SQLite DB (`backend/data/kilter.db`)
- [x] Add `backend/data/` to .gitignore
- [x] Explore DB schema: climbs, placements, holes, leds tables
- [x] Document available fields and data quality
- [x] Extract Instagram video links from DB — store as viewable links (not downloaded)
- [x] Management command: `python -m scripts.sync_kilter_db`


### A011 — Discovery Frontend (✅ Complete, 8 April 2026)
- [x] `/discover` page: angle selector, search input (300ms debounce),
      filter panel (grade range, min ascents, min stars, sort)
- [x] Filter state mirrored in URL params (shareable)
- [x] Grip-type chips wired but disabled — enable once HC-6 lands
- [x] `/discover/[climb_uuid]` page: title block, board visualization
      (reuses BoardMap with role colors), role legend, other-angles
      links, action bar (Favorite/Coach/BLE — Coach is live, others stub)
- [x] BottomNav (Home / Discover / Coach / Profile) — added across app
- [x] 42 new frontend tests — total 91 frontend, 161 backend
- [x] Backend filter extension (grade_min/max, min_ascents, min_quality, sort)


### B012 — Browse-by-Filter (✅ Complete, 8 April 2026)
- [x] Backend `q` is now optional — omit for pure browse-by-filter mode
- [x] Frontend fetches on mount; "Start typing…" empty state removed
- [x] 4 new backend tests + 2 updated frontend tests


### B013 — Deploy kilter.db to Railway (✅ Complete, 8 April 2026)
- [x] `backend/railway.toml` startCommand downloads kilter.db via
      `boardlib database kilter` on first boot if `$BOARDLIB_DB_PATH` missing
- [x] `POST /api/admin/sync-db` — JWT-protected manual re-sync endpoint
- [x] 5 new backend tests (auth, success, subprocess failure, timeout)
- [x] Requires Railway env var `BOARDLIB_DB_PATH=/data/kilter-up/kilter.db`


### D014 — Poisoned kilter.db on Railway (✅ Complete, 8 April 2026)
- [x] Root cause: pre-B013 deploy left an empty SQLite file at
      `/data/kilter-up/kilter.db` (sqlite3.connect auto-creates on open).
      B013's `[ ! -f ]` check then skipped the download → `no such table: climbs`.
- [x] Startup scripts now also probe `SELECT 1 FROM climbs LIMIT 1` and
      `rm -f` + re-download if the table is missing
- [x] `app/main.py::_validate_boardlib_db()` fails startup in production
      when the BoardLib DB is missing or invalid; warns-only in dev/test
- [x] 5 new backend tests for the validation helper (total 176 backend)


### B016 — Board Visualization Fixes (✅ Complete, 9 April 2026)
- [x] `HoldPosition.set_id` plumbed from BoardLib DB → schema → climb_service → API → frontend types
- [x] Active holds render as hollow colored rings (transparent fill + thick border + glow) so the physical hold photo stays visible
- [x] Screw-on footholds (`set_id=20`) drawn ~half the size of bolt-on handholds (`set_id=1`), matching the real board
- [x] Board bounds extended from y∈[12,156] to y∈[0,156] to include the kickboard row
- [x] `backend/scripts/regenerate_board_assets.py` — reproducible dump of `placements_12x12.json` (514 placements = 361 bolt + 153 screw) and composite `board_original_12x12.png`
- [x] 1 new backend test + 2 new frontend tests (total 177 backend, 92 frontend)


### B010 — Homepage Redesign + Play Store Release Build (✅ Complete, 10 April 2026)
- [x] Homepage rewritten: 4-tile hub (Demo LED, Discover, Classify, Video Analysis with lock icon)
- [x] Privacy policy page at `/privacy` (required for Play Store)
- [x] Gradle signing config from `keystore.properties` (gitignored), versionName `0.1.0`
- [x] Signed AAB + APK built for Play Store upload
- [x] Keystore credentials saved to `~/kilter-up-credentials.txt`


### Capacitor Mobile Fixes (✅ Complete, 10 April 2026)
- [x] API base URL uses `NEXT_PUBLIC_MOBILE` to switch to Railway in mobile builds
- [x] Board preview image: plain `<img>` instead of `next/image` (broken in static export)
- [x] Back buttons added to `/ble-test` and `/classify`
- [x] CORS: `https://localhost` added to allowed origins (Capacitor Android WebView origin)
- [x] Dynamic routes replaced with query-param routes (`/discover/detail?id=`, `/videos/detail?id=`) — dynamic `[param]` segments don't work in Capacitor static export
- [x] Network security config + `usesCleartextTraffic` for Android
- [x] `/debug` diagnostic page for network troubleshooting
- [x] Capacitor Compatibility Rules documented in CLAUDE.md (8 rules)
- [x] Temporary `POST /api/admin/upload-db` endpoint for volume uploads

---
### Archived 2026-11-30

> B-DOCS-SYNC: done sections and done items moved verbatim out of `ROADMAP_ACTIVE.md`. Open items from these sections were carried into Now / Next / Later there.

## Daniele's Action Items (Parallel Track)

> Run alongside Claude Code dev work. Completed deploy items are one-liners; see `PROJECT_STATUS.md` for detail.

**Done:** Apple Developer account ✅ · Clerk dashboard (prod, email+password) ✅ · iOS TestFlight builds 1–5 ✅ · Android AAB builds 4–9 ✅ · B021 Clerk prod auth (Android shipped to Play Console Internal Testing; iOS verified on Xcode debug build) ✅ · **iOS TestFlight build 5** (2026-05-31) — carries the `WKAppBoundDomains` removal (`f435516`) + the Gemini video-analysis `thinking_budget=0` fix; uploaded to App Store Connect (delivery UUID `5034ddc5-…`) ✅

**2026-06-04 BLE pacing fix (`4fae221`):** iOS build 6 ✅ uploaded to App Store Connect (tag `ios-v1.0.0-build6`). Android build 10 AAB signed locally — **still to upload** to Play Console closed testing (`android/app/build/outputs/bundle/release/app-release.aab`).

**2026-06-06 release in volo (B034 v4 + A028 + A027 + admin/alerts):** iOS **build 11** da tagliare (`bash ~/deploy_climbritz.sh 11`; build 10 = A026/A027/B034-v1 già caricato e clippava — B034 v4 è il fix vero, provato sul Simulatore). Android **versionCode 13** AAB ribuildato con v4 (`android/app/build/outputs/bundle/release/app-release.aab`) — **da caricare** su Play Console. ⚠️ Gotcha keychain: il codesign iOS dà `errSecInternalComponent` in automatico → sbloccare il keychain prima del deploy (vedi `docs/ADMIN_RUNBOOK.md`/PROJECT_STATUS).

**2026-06-17 release batched (Android `versionCode 14` / iOS build 12):** primo mobile dopo vc13/iOS11 → porta **B035** (BLE persistente) + **B036** (header Android edge-to-edge) + **A029** (No matching) + **A030** (My Problems) + **A031** (hold editor / "AI Create") + **B037** (filtri Discovery) + **B039** (videos/detail EN). Bump fatto da Claude (vc13→14, iOS 11→12, package 0.1.3), `build:mobile`+`cap sync` validati. **Android:** AAB firmato pronto (`android/app/build/outputs/bundle/release/app-release.aab`, versionCode 14 verificato) → **[ ] caricare su Play Console** (closed testing). **iOS:** **[ ] `bash ~/deploy_climbritz.sh 12` da Terminal.app** (NON dalla shell di Claude — serve la keychain interattiva per il distribution signing; sbloccare il keychain se dà `errSecInternalComponent`). Tag `android-v1.0.0-build14` / `ios-v1.0.0-build12` a upload confermato.

**Recently shipped — June 2026 (ops/polish, fuori dalle fasi):**
- [x] **A027 Contact tile** — homepage "Send feedback" → mailto nativo (zero backend).
- [x] **A028 BLE preset "All White (max)"** — preset #12, tutti i 476 LED a bianco pieno (max luminosità) accanto al rainbow #11.
- [x] **B034 v4 — homepage iOS safe-area** — causa vera: reset `* { padding: 0 }` non-layerizzato azzerava il `pt-[...]` Tailwind del hero; fix = paddingTop inline + `IosSafeArea` floor 62px. Guard di regressione nel test home.
- [x] **B036 — header Android sotto la status bar** (2026-06-12) — edge-to-edge enforced (targetSdk 36) + `env()` inaffidabile nella WebView; fix = safe-area CSS dual-source (`max(env(), var(--safe-area-inset-*))` iniettate dal plugin built-in SystemBars di Capacitor 8) + `SystemBars: {style:'DARK'}`. Verificato su emulatore API 37 via CDP. iOS invariato. Nel prossimo build mobile batched.
- [x] **A029 — filtro "No matching" in Discovery + badge** (2026-06-12) — toggle "No matching only" nel FilterPanel (`climbs.is_nomatch`, audit D019), pill "NO MATCHING" prominente su `/discover/detail`, chip "No match" sulle card. Vedi 3b sotto.
- [x] **A030 — Save AI-generated problems / My Problems v1** (2026-06-12) — salva i problemi generati (nome AI, grade dal seed), lista/detail `/my-problems` con BLE + logging, merge in Discovery col badge MY. Vedi 3f sotto.
- [x] **A031 — Hold editor + name-on-generate + "AI Create"** (2026-06-13) — nome AI a ogni generazione, editor palette+paint `/create` (anche from blank, BLE live), "Edit holds" sui salvati, rename label-only. Vedi 3f sotto.
- [x] **B037 — Discovery filters: scala stelle 0–3 + touch target grade** (2026-06-13) — verificato su `climb_stats` che la qualità Aurora/Kilter è 0–3 (MAX=3.0): i chip "Min stars" 4★/5★ erano filtri morti → scala cappata a 3 e `StarRating` rende su 3 (prop `max` default 3, 3.0 → 3/3). Grade range: `<select>` nativi (non uno slider — assunto dal brief ma inesistente) ingranditi a `min-h-[48px]` per il touch su mobile. Vedi 3b sotto.
- [x] **Admin `GET /api/admin/recent-users`** — chi si iscrive + iOS/Android + attività in-app (Clerk API ⨝ DB). Runbook: `docs/ADMIN_RUNBOOK.md`.
- [x] **Alert nuovi iscritti** — `POST /api/webhooks/clerk` (Svix) → Telegram su `user.created` + welcome email (Gmail SMTP). Serve config one-time (bot/webhook/env Railway).


#### Pre-Phase 3 — Hold Classification: done rows

| # | Task | Owner | Status |
|---|------|-------|--------|
| HC-1 | Install BoardLib, download Kilter DB + hold images | Claude Code | ✅ |
| HC-2 | Canonical 12x12 board map (annotated, `/board-map`) | Claude Code | ✅ |
| HC-5 | Mobile classification UI (`/classify`) | Claude Code | ✅ |

### 3b — Climb Search API + Advanced Filters ✅ (core done)
**Done:** name autocomplete · grade range (B037: `<select>` touch target ≥48px) · angle · min ascents · min stars (B037: scala 0–3, era 0–5 con 4★/5★ morti) · sort · **moves** chip (A019) · **benchmark** toggle (A022) · **no-matching** toggle + badge (A029, `climbs.is_nomatch` per l'audit D019 — 25.5% del pool; pill "NO MATCHING" sul detail + chip "No match" sulle card) · 500-cap + `total_count` envelope (B020) · climb detail with holds · dual Font/V grade · A021 logging overlay (`user_state`, done/project chips) · A023 hold-classification cloud sync · A024 History redesign (drop calendar, richer stats header) · A025 free-tier AI progress comment in History (on-tap, text-only Gemini) · tests.

### 3e — Capacitor + BLE Integration
**Done:** A006 (Android project + `/ble-test` + presets) · B009 (board preview) · B011 (manifest permissions) · B012 (packet transmission, `kilter-protocol.ts` API level 3) · B014/iter/iter-2 (UX polish + pixel-art presets) · A015 (universal nav + BLE on `/discover/detail`) · A014 (Next/Prev auto-illuminate) · B017 (UX fixes) · A016 (iOS Capacitor setup).

- [x] Light up generated problems — A026: `/generate` lights the remixed problem via the existing `ClimbBleControls` + `climb-to-leds` stack
- [x] Connection management — **B035**: connessione persistente globale (`BleProvider` nel root layout, `useBle()`), onDisconnect→UI ovunque, resume check read-only. Contratto: MAI disconnect su navigazione/background (solo tap utente), MAI auto-reconnect (galateo palestra)
- [x] ~~Auto-connect on page load + in-session memory of last device~~ — **droppato** per contratto B035 (nessun auto-(re)connect, mai)
- [x] Tests — suite BLE: kilter-protocol · presets · status · ClimbBleControls · ble-test page · BleProvider (B035)

### 3f — Problem Generation (1-2 weeks)
- [x] **v1 Remix (A026)** — `POST /api/climbs/generate` + `/generate` page. Pick a real climb from the filtered pool (same `_build_search_filters` path as Discovery, `min_ascents=5`), swap ≥2 hand holds with same-role candidates within a corpus-derived ε (Phase 0: grid pitch 8 → ε=24) inside role y-bands (start ≤88 / finish ≥144). Same-role 1:1 swaps preserve move count; feet inherited. Pure logic in `services/problem_generator.py`; ephemeral (no persistence); 422 on pool-too-small / can't-reach-2-swaps. Frontend reuses `ClimbBoardView` + `ClimbBleControls`. Filters: angle / grade / moves (stars + benchmark omitted; grip-type disabled "Coming soon"). pytest + jest green.
- [x] **Save/name + persistenza (A030, 2026-06-12)** — "My Problems": migration 006 `user_generated_climbs` (formato BoardLib-compatibile: frames `p{id}r{role}`, `difficulty` numerica + label, `is_listed` per il publishing futuro, `is_nomatch` parità A029), `POST/GET/PATCH/DELETE /api/my-climbs`, nome AI (`problem_name_service`, Gemini text-only 2s + fallback locale — il save non blocca mai), Save one-tap su `/generate` + toast, pagine `/my-problems` + detail (board + BLE + LogSection + edit inline + delete), loggabile come ogni climb (branch nel guard di `POST /api/logs`, sessions History col nome AI), merge in Discovery (`my_problems=include|only`, badge MY, prepend senza toccare il sort BoardLib). **Note:** consolidamento BoardLib→app-DB da rivalutare alla migrazione PostgreSQL (Phase 7); il publishing community (phase 3 del brief) = flip di `is_listed`, nessuna data migration.
- [x] **v2 editor (A031, 2026-06-13)** — name-on-generate (nome AI grande sopra la board a ogni roll, stale guard, "Save as is" persiste il nome visto), hold editor `/create` (palette+paint, BLE live, validazione 1–2 start / 1–2 finish / ≥3 hold client+server), "Start from blank", "Edit holds" sui salvati (PATCH `frames`, log intatti), rename label-only → **"AI Create"**.
- [x] **GUEST-1 (2026-11-28)** — app aperta senza account, login solo per salvare (`AuthGuard optional`, `SignInPrompt`, return-to dopo il login, `POST /api/climbs/generate` pubblico). Da fare: prova su build Capacitor iOS/Android + dispositivo reale prima del prossimo bump.
- [x] **Corpus-guided remix (GEN-2, 2026-11-28)** — il generatore impara dai problemi reali: prese sostitutive pesate sull'uso reale nel pool (stesso ruolo/angolo/grado), seed pesati √salite + pool allargato oltre i 150 più saliti (campione casuale), seed no-match esclusi, e ogni candidato è valutato prima di essere restituito — reach (gap massimo tra le mani vs seed e p90 del pool), coppie start/finish, deriva del grado (modello per angolo appreso dal corpus, `grade_model_service.py`, MAE held-out ≈1.7 gradi a 40°; usato solo come differenza remix−seed, tolleranza 1). `meta` ora porta `estimated_difficulty` / `grade_drift` / `checks_passed`. Su 300 roll × 5 bucket (`scripts/evaluate_generator.py --baseline`): movimenti più lunghi del normale 21–27% → 0%, deriva stimata >1 grado 45–63% → 0%, quota dei 10 seed più usati 26–54% → 18–28%. Endpoint pubblico (guest mode).
- [x] **Feedback sui problemi generati (GEN-3, 2026-11-28)** — migration 007 `problem_generations`: ogni roll è registrato (filtri, seed, frames, punteggi); 👍/👎 + "Too easy / About right / Too hard" su `/generate` e sul dettaglio My Problems (`PUT /api/climbs/generations/{id}/feedback`, anche da ospiti); il salvataggio collega il roll al problema salvato.
- [x] ~~Algorithm: select classified holds → validate reachability (x/y) → assign roles~~ → from-scratch ora coperto dall'editor manuale "Start from blank" (A031); la generazione AI from-scratch resta superseded dal remix

## A020 — Clerk Auth Integration

✅ Closed (2026-05-10). Replaced custom-JWT with Clerk-hosted sign-in/sign-up + JWKS verification + shadow-row users table. Promoted to production in B021 (see `PROJECT_STATUS.md`). Architecture detail in `ARCHITECTURE.md` (Authentication Flow); Capacitor origin/cookie playbook in `docs/CLERK_CAPACITOR_AUTH.md`.

## Pre-launch Production Prep

> Items that don't block dev but must land before App Store submission / inviting >5 testers.

### A-STORE-PROD-001 — App Store 1.0 production pre-flight ✅ DONE (2026-07-23)
Promotes the app from TestFlight/closed-testing to a submittable public 1.0. See `PROJECT_STATUS.md` + `docs/STORE_RELEASE_RUNBOOK.md`.

- [x] **Phase 1** — `DELETE /api/users/me`: explicit child-first erasure of every user-owned table + video-file purge from the Railway volume + Clerk user delete last. Idempotent; 502/503 on Clerk trouble, never a 500. No migration (explicit deletes cover it).
- [x] **C1** — pre-existing leak fixed: `DELETE /api/videos/{id}` now purges the file, not just the row.
- [x] **Phase 2** — `/settings` page + `Delete account` (two-step, type-DELETE), 1 tap from home via the ⚙️; "Coming Soon" pill removed from the Video Analysis tile (Guideline 2.1); privacy policy rewritten to describe in-app deletion.
- [x] **Phase 3** — Clerk key verification (read-only): Vercel serves `pk_live`, Railway's secret resolves the production instance, no social providers ⇒ **Guideline 4.8 / Sign in with Apple not required**.
- [x] **Phase 4** — versions aligned to 1.0.0 / vc15 / iOS build 13, `build:mobile` + `cap sync` ×2 green, tagged `v1.0.0-build13`.
- [x] **`sk_live` rotated** — old `default` key deleted, `railway-prod-2026-07` live (Daniele, 2026-07-23).
- [ ] **Daniele (dashboard/manual):** iOS archive+upload from Terminal.app (`bash ~/deploy_climbritz.sh 13`); App Store Connect metadata + screenshots + privacy questionnaire (privacy URL = apex `https://climbritz.app/privacy`, the `app.` subdomain does not resolve); screen recordings of BLE + video analysis for App Review Attachments.
- [ ] **Second pass:** Play Store production promotion.

### A-STORE-PROD-002 — Pre-submission automation ✅ DONE (2026-07-23)

- [x] **Phase 1** — free-analysis path audit: **no quota exists anywhere**. Upload is ungated; no tier/credit/counter fields in any model; the only `disabled` on the upload page is during an in-flight upload. No Guideline 2.1 dead end ⇒ the daily-rate-limit decision gate did not fire and nothing was changed.
- [x] **Phase 2** — env verified via CLI (prefixes only). Railway `sk_live_…` + JWKS on `clerk.climbritz.app` + `ENVIRONMENT=production`, Vercel `pk_live_…`, zero `*_test_` on either platform.
- [x] **Phase 3** — `backend/scripts/seed_review_accounts.py`: idempotent, exactly-two-accounts, seeds through the real API (prod DB is unreachable from a laptop), `--dry-run`, refuses `sk_test_` keys, prints a paste-ready App Store Connect block.
- [x] **Phase 4** — runbook gains Part B0 (trademark 5.2.1 / screenshots / App Review Notes) and the never-submit-on-a-Friday rule.
- [ ] **Follow-up — `CLERK_WEBHOOK_SECRET` is NOT set on Railway** ⇒ `POST /api/webhooks/clerk` returns 503 and **new-signup Telegram alerts never fire**. Not a submission blocker. Fix: Clerk dashboard → Webhooks → signing secret → set the var on Railway.
- [ ] **Follow-up — no cost cap on video analysis.** A consequence of Phase 1's finding: with no quota *and* no rate limit, Gemini spend is unbounded per user. Not a review risk, but worth a bound before any Reddit-scale launch.

### Release 1.1.0 — UX polish + Add-On game ✅ code DONE (2026-10-10)
Version 1.1.0 · Android versionCode 16 · iOS build 14 (the previous TestFlight build expired).

- [x] **UX-001** — grip-type "Coming soon" UI hidden on Discovery + Generate (store gate); BLE strings in English.
- [x] **UX-002** — tap polish: press feedback, ≥44pt targets, 48px inputs, loading labels, BottomNav "Videos" tab.
- [x] **UX-003** — log Undo toast replaces the instant Remove button.
- [x] **NATIVE-001** — haptics, keep-awake, synthesized sound cues (muted by default, Settings toggle).
- [x] **GAME-001** — Add-On game at `/play` (Play tile): Fell discards the hold, lives 1 default / 3 "Easy", discreet informative turn timer.
- [x] Version bump, suites green, `build:mobile` + `cap sync`, signed AAB built.
- [ ] **Daniele (manual):** iOS archive+upload (`bash ~/deploy_climbritz.sh 14`); upload the AAB (versionCode 16) to Play Console and roll it out to the closed-testing track.
- [x] **GAME-002** — Add-On owner feedback: optional feet mode (2 hands + 1 foot start, optional foot per turn, r15), big player name + lives, winner fanfare + elimination cue + confetti.
- [ ] **Future:** optional max turn time that auto-fails a turn (timer is informative only for now).
- [x] **B-CSS-RESET (1/3)** — dropped the unlayered global `* { margin: 0; padding: 0 }` reset (it zeroed every Tailwind spacing utility) + the `.play-root` carve-out; tuned home / privacy / play spacing. Remaining pages in steps 2–3.
- [x] **B-CSS-RESET (2/3)** — Discover: only title + angle chips stay sticky (search/Done/Project/Filters scroll with the list), no phantom gap above results; boards on `/discover/detail`, `/my-problems/detail`, `/generate` go full width (the 280px cap dated from the reset era); My Problems detail: Edit holds / Delete as a 2-button row; `/create` placeholder no longer truncates.
- [x] **B-CSS-RESET (3/3)** — History: pyramid/trend filter chips wrap under the title (no clipped "All" at 390pt), pyramid height scales with grade bands; Classify: title above the growth banner; BLE test preset cards top-aligned; Board map detail panel 120px on mobile. Dashboard / upload / video detail / debug needed no changes.
- [x] **UX-POLISH** — home hero + compact tiles (fits ~1 screen); climb detail sticky Prev/Next above BottomNav (UX-004 lite, BLE untouched); /generate filters collapse to a summary after the first generate (UX-005); Videos/Upload on the shared PageHeader + phone-first upload copy.
- [x] **B-CSS-RESET review** — batch review: no 360pt overflow, BottomNav/safe-area/BLE contracts intact; fixes for `/videos/detail` header (shared PageHeader), `/create` grade select width, History session-row icon alignment.
- [x] **UX-QUICK** — search cap includes My Problems (no "first 501"), no per-card ANGLE column, empty-state CTAs (Discover / History / My Problems), line-icon BottomNav, compact BLE card.
- [x] **ARCADE-003** — Deadpoint re-vendored at 0e9d297: **Open Air** (BOARD | CRAG hub, 7 sport routes on two crags, rope + clips + falls, gear rack, crux replicas on the board, outdoor music). Embed contract unchanged; `/gioco` updates with the Pages deploy. On-device check (iOS WKWebView WebGL/audio, frame rate) still open.
- [x] **B-AUTH-PERSIST (P0 + B + D)** — iOS sign-up fixed (clerk-js rejected the `capacitor:` protocol → `allowedRedirectProtocols` + `toAppPath`), last email prefilled on `/sign-in`, Carlos's account created. Needs a new mobile build.
- [x] **B-AUTH-UX** — `/sign-in` shows a plain "New to Climbritz? Create an account" line on a device with no remembered email; `/sign-up` states the password rules (8+ characters, breached passwords rejected, 6-digit email code) under the widget. iOS build 32 / Android vc 29.
- [x] **B-AUTH-PERSIST (C, iOS)** — password AutoFill shipped in build 33/34 (2026-11-28): Apple ID added in Xcode → automatic signing regenerated the profile with Associated Domains; `CODE_SIGN_ENTITLEMENTS = App/App.entitlements` back in both configs; the archived app carries `webcredentials:climbritz.app`. **Still to verify on a real iPhone** that iOS offers the saved password in the Clerk form.
- [ ] **B-AUTH-PERSIST follow-ups** — (A) Clerk session max lifetime stays at 7 days: the setting is **Pro-only** (Hobby plan), revisit if we upgrade; (C, Android) `assetlinks.json` with the Play App Signing SHA-256; confirm sign-up on a real Android device.
- [x] **ARCADE-002** — Deadpoint re-vendored at 529e281 (body-readable timing, Kilter-style board, French grades, English default); embed contract unchanged; `/gioco` now English by default.
- [x] **UX-006** — climb detail sticky action bar: ← · n/N · ✓ Log (scrolls to the log buttons) · 💡 re-light (connected only) · Next →; Log + Light also on deep links.
- [x] **ARCADE-001** — Deadpoint in the mobile app at `/arcade` (Deadpoint tile): vendored single-file build in `public/arcade/` (`scripts/sync-deadpoint.sh`), same-origin iframe with `?lang=en&embed=1`; the web `/gioco` rewrite stays Italian and untouched. Branch `feat/arcade-deadpoint`, not merged yet.
- [ ] **ARCADE-001 follow-up:** on-device check — WebGL frame rate (the game steps quality down on its own) and iframe touch/tap latency on iOS WKWebView + Android WebView; re-run `scripts/sync-deadpoint.sh` after Deadpoint changes before a release.

### B-iOS-oauth-prod — Promote Clerk to Production ✅ DONE (B021, 30 May 2026) — superseded by A-STORE-PROD-001 Phase 3
Executed: custom domain `clerk.climbritz.app`, `pk_live`/`sk_live`, email+password auth, per-platform origin fixes. See `PROJECT_STATUS.md` B021 + `docs/CLERK_CAPACITOR_AUTH.md`. **Closed** — A-STORE-PROD-001 Phase 3 re-verified the live instance (production, `pk_live` on Vercel, prod secret on Railway) and supersedes this item.

### Post-audit UX polish — D017 deferred (B028–B030) → folded into D018 + shipped in B033 ✅
Source: `docs/audit-2026-05-19/AUDIT_REPORT.md` → re-scoped by the D018 audit (`docs/design-audit-2026-06-04/`). The design-system spec (`DESIGN-SYSTEM-DRAFT.md`) was implemented in **B033 (2026-06-04, 5 phases, → `main`)**. See `PROJECT_STATUS.md` B033.

- [x] **B028 — Coming Soon component + FilterPanel idiom sweep** — FilterPanel idiom unified (all options → the `Chip` primitive, B033 Phase 3). **`ComingSoonBadge` dropped** (per Daniele — 3 occurrences, not worth a component; the 3 existing treatments stand). So D18-4 is closed-by-decision, not by a shared badge.
- [x] **B029 — Design system pass** — token layer (`globals.css @theme static`) + `components/ui/` primitives (Button/Chip/Card/PageHeader/EmptyState/LoadingState/StatusDot) + `lib/ble/status.ts`, adopted page-by-page. B033 Phases 1–4.
- [x] **B030 — Typography lift** — Space Grotesk (display) + Inter Tight (body) self-hosted via `next/font` + `text-*` scale tokens. B033 Phase 5.

**Residual (deferred, non-blocking):** D18-10 residual raw state-colour literals in the LogSection result grid / RecentLogs / session-row icons (semantic tokens defined, those icons not migrated); Recharts axis legibility on a 360px viewport (on-device check, no mobile round this brief); BLE preset LED-art thumbnails (D017-P2-4, optional delight).

## Phase 7 — Deploy & Polish
- [x] Backend on Railway · Alembic in startCommand · `/health` · frontend on Vercel

## Backlog — Technical Debt
- [x] Retry with backoff on Gemini 503/429 (B038 — bounded 3-attempt retry on `generate_content`, transient codes only)
- [x] Migrate `google.generativeai` → `google.genai` (B003) · API key → pydantic Settings (B003) · A020 Clerk · clean dead files (B009)

#### Now — closed 2026-11-30
- [x] **App Review — 1.1.0 (build 36)**, submitted 2026-11-29, released automatically on approval. On a rejection, paste Apple's message; known risks: Kilter catalogue (5.2.1), phone-width layout on iPad, empty reviewer accounts (`docs/STORE_RELEASE_RUNBOOK.md` → A2). → **Approved and live on the App Store 2026-11-30** (`apps.apple.com/app/id6770600150`).
