# Climbritz — Active Roadmap
> Last updated: 2026-12-12
> Strategy: AI Climbing Companion — Discovery (free) + Coach (paid)
> Forward plan only, ordered Now → Next → Later → Backlog. Completed-brief detail lives in `PROJECT_STATUS.md`; completed roadmap sections are archived in `docs/archive/ROADMAP_ARCHIVE.md`.

---

## Vision

Climbritz is an AI-powered climbing companion for Kilter Board users. Two tiers, one product:

| Tier | Name | What it does | Price |
|------|------|-------------|-------|
| **Free** | Discovery | Search 204,559 climbs (Kilter Original 12x12) by grip type, AI session builder, problem generation, BLE board control, attempt logging | Free |
| **Paid** | Coach | Video upload → AI technique analysis with climb context, move-by-move coaching, training suggestions | €7.99/month |

Three levels of coaching intelligence (Coach tier):

| Level | Name | Input | What AI Knows | Status |
|-------|------|-------|---------------|--------|
| 1 | Solo Analysis | Your video only | General climbing technique | ✅ Working |
| 2 | Contextual Analysis | Your video + climb ID | Grade, holds, angle, grip types, known beta | 🎯 Next |
| 3 | Comparison Analysis | Your video + expert video | Everything from L2 + expert reference | 🔮 Future |

**Key asset:** Proprietary hold classification database — every hold tagged by grip type (jug, good crimp, crimp, sloper, undercling, pinch). No competitor has this.

**Market strategy:** Discovery launches first as free acquisition layer. Coach monetizes serious climbers. BLE via native app (Capacitor). Kilter Board-specific at launch, Aurora expansion later.

---

## Market Context (April 2026)

**Ecosystem split:** Aurora's legacy app (3.3★, laggy) being replaced by kilterboard.io (launched March 2026, early stage). Community fragmented. Neither offers AI, session building, or grip-type filtering.

**Discovery competitors:**

| Tool | What it does | Our advantage |
|------|-------------|---------------|
| Climbdex | Hold filtering, mirrored search. Free, open source. | No grip classification, no session builder, no AI |
| Kilter Lookup | Kilter hold search, campus filter | No AI, no session building, limited filters |
| kilterboard.io | Official new app. Better search, playlists. | No AI, no grip-type filter, no session builder |

**Coach competitors:** Climbah (generic AI), ClimbAI (waitlist), Climbalyzer (3D, beta) — none Kilter-specific with climb context.

**Moat:** No one combines AI + Kilter Board contextual data + proprietary hold classification.

**Target:** Intermediate Kilter Board climbers (V3–V7), train 2–4x/week.

---

## Monetization Strategy

> Council verdict (April 2026).

**Model:** Discovery free (unlimited) → Coach €7.99/month (1 free analysis per signup).

**Why free Discovery:** can't charge for search (Climbdex is free); job is to build habit + funnel to Coach. **Why €7.99:** below the €10 threshold; 1 free analysis removes the need for a trial. Revisit pricing at 50+ paying users.

**Not yet decided:** annual plan, team/gym pricing, refund policy.

---

## 🟢 Now — 1.1.0 live on the App Store, device checks

- [ ] **App Review attachments** — screen recordings of BLE + video analysis (carried over from the A-STORE-PROD-001 Daniele item; its archive/upload, metadata, screenshots and privacy questionnaire parts were done for 1.1.0 on 2026-11-29).
- [ ] **Password AutoFill on a real iPhone** — shipped since build 33 (B-AUTH-PERSIST C); still to verify that iOS offers the saved password in the Clerk form.
- [ ] **1.1.0 on a real Android device** — guest mode, return after sign-in, generator feedback (GUEST-1 / GEN-3 were never tried on Android).
- [ ] **ARCADE-001 follow-up:** on-device check — WebGL frame rate (the game steps quality down on its own) and iframe touch/tap latency on iOS WKWebView + Android WebView; re-run `scripts/sync-deadpoint.sh` after Deadpoint changes before a release.
- [ ] **DISC-GRADE in the next mobile build** — grade strip + filter chips are on the web only; check on a real iPhone that the strip scrolls smoothly and the "Any" chip stays pinned.
- [ ] **Follow-up — `CLERK_WEBHOOK_SECRET` is NOT set on Railway** ⇒ `POST /api/webhooks/clerk` returns 503 and **new-signup Telegram alerts never fire**. Not a submission blocker. Fix: Clerk dashboard → Webhooks → signing secret → set the var on Railway.

---

## 🔵 Next — public launch, generator, hold data, Coach L2

### Store & launch

- [ ] **Play Store production promotion** — needs 12 closed-testing testers for 14 days (carried over from A-STORE-PROD-001 "Second pass").
- [ ] **Play Console** — finish Internal Testing setup (App content / Data safety / Content rating, Store listing assets: 512×512 icon + feature graphic + screenshots).
- [ ] **Follow-up — no cost cap on video analysis.** A consequence of Phase 1's finding: with no quota *and* no rate limit, Gemini spend is unbounded per user. Not a review risk, but worth a bound before any Reddit-scale launch.
- [ ] **B-AUTH-PERSIST follow-ups** — (A) Clerk session max lifetime stays at 7 days: the setting is **Pro-only** (Hobby plan), revisit if we upgrade; (C, Android) `assetlinks.json` with the Play App Signing SHA-256; confirm sign-up on a real Android device.

### Discover — follow-ups from the 2026-12-12 UI audit

- [ ] **"My grade" preset** — one chip on the grade strip that picks the user's range from their logs (e.g. peak send −2 … +1).
- [ ] **Readable search error** — the red box still prints `[API_BASE=…] TypeError: …`; show "Couldn't load climbs — check your connection" + Retry, keep the raw text for `/debug`.
- [ ] **Done / Project rows take two full rows** above the Filters button for signed-in users; fold them into one row (e.g. "Hide done" + "Projects" toggles) or into the panel so the list starts higher.
- [ ] **Sort is counted and cleared as a filter** — move it out of the badge / Clear all (a sort preference should survive Clear all), e.g. a small "Sort" control next to the result count.
- [ ] **Remember the last grade across sessions** — filters live in sessionStorage (24h, per tab), so a cold app start forgets the grade.

### Phase 3.5 — Soft Launch & Community Validation

**Prerequisites:** Phase 3 complete + Validation Gate passed + Apple Developer account active.

#### Discovery Launch (Free — Week 1)
- [ ] Landing page update (value prop, screenshots, CTA)
- [ ] Submit to iOS App Store (TestFlight first) + Android Play Store — iOS live since 2026-11-30 (`apps.apple.com/app/id6770600150`); Play production still pending (see Store & launch)
- [ ] Post r/kilterboard + r/climbharder · 1 Instagram Reel (build session → light board → climb)
- [ ] Share in Kilter Facebook groups / Discord · **Target: 100 signups in 2 weeks**

#### Coach Launch (€7.99/month — Week 3)
- [ ] Stripe: signup → 1 free analysis → paywall
- [ ] Email campaign to Discovery signups · **Target: 5+ paying users in first month**

#### Metrics & Success Criteria
- Discovery signups · DAU · BLE connection rate · free→paid conversion (target >5%) · Coach retention
- 100+ signups in 2 weeks → product has pull · 5+ paying in month 1 → monetization works · organic sharing → viral loop · crickets after 2 weeks → re-evaluate positioning

### 3f — Problem Generation: use the feedback

- [ ] **Usare i feedback** — quando ci sono abbastanza righe: tasso di salvataggio / 👎 per seed e per deriva, ritarare `max_grade_drift` e i pesi; correggere il modello di grado con i "too easy / too hard".

### Pre-Phase 3 — Hold Classification

> **PREREQUISITE for Discovery.** Without it, Discovery = Climbdex clone.

**Taxonomy (6):** Jug, Good Crimp, Crimp, Sloper, Undercling, Pinch.
**Target board:** 12x12 Original Layout (336 handholds + 153 footholds). Smaller boards are subsets.

| # | Task | Owner | Status |
|---|------|-------|--------|
| HC-3 | Validate taxonomy with Christie (20 random holds) | Daniele | ⏳ (>80% agreement → confirmed) |
| HC-6 | Daniele + Christie classify all holds via `/classify` (in gym) | Daniele | ⏳ |
| HC-REVIEW | AI draft for the 336 bolt-ons (drawings + size + DB usage + official hold numbers) + `/classify` review mode: one tap ✓ confirm or pick the right type, 20 at a time near holds already done, AI score at the end | Claude Code | ✅ test batch of 20 → Daniele |
| HC-VERIFY | Draft checked against mounting orientation (install guide) + usage difficulty (13 bolt-ons changed, 12 underclings) + 153 screw-ons proposed (crimp) → 489 proposals; `/classify` **Confirm by type**: all holds of one proposed type on board + thumbnails + lit on the wall, untag the wrong ones, save the rest in one tap (Undo), untagged → one-by-one | Claude Code | ✅ 2026-12-12 → Daniele confirms on the wall |
| HC-7 | Store classifications in canonical DB + apply to board sizes | Claude Code | ⏳ STOP gate |

> HC-4 (AI batch classification) removed — manual classification by experts is faster/cheaper/more accurate for ~336 holds. May revisit AI batch when expanding to other boards. A023 shipped per-user cloud-synced classification (the crowdsource collection layer); HC-7 is the future cross-user canonical aggregation.

- [ ] **Validate hold taxonomy** with Christie — show 20 random hold images, check the 6 categories make sense.
- [ ] **Validate hold classifications** in gym — mobile tool, physically check ambiguous holds (~2-3h).

### 3c — AI Session Builder (1-2 weeks)
- [ ] `POST /api/sessions/build` — natural language OR structured input
- [ ] Gemini Flash parses NL → structured query
- [ ] Session types: warmup, 4x4, power endurance, project rehearsal, cooldown, mixed
- [ ] Session logic: warmup → work sets → cooldown, no duplicate holds, grade progression, rest recs
- [ ] Constraints: grip type, angle, grade range, move count, exclude dynos (best effort)
- [ ] `GET /api/sessions/{id}` · `GET /api/sessions` · frontend (chat + dropdown fallback) · tests

### 3d — Enhanced Video Analysis / Level 2 (1-2 weeks)
- [ ] Video upload: optional `climb_id` + `angle`
- [ ] When provided: fetch climb data + hold classifications from DB
- [ ] Build enriched Gemini prompt with full context (grade, angle, grip types per hold, positions, ascents)
- [ ] Structured JSON coaching output (scores, move-by-move, key improvements, training suggestions)
- [ ] Frontend: climb search before upload, structured feedback display · tests
- [ ] **Validation Gate: L1 vs L2 (MANDATORY before Coach launch)** — run 10-15 test videos through both, document whether L2 is visibly better. If not → fix prompt before launch.

- [ ] **Record 2-3 test videos** at the board for L1 vs L2 validation gate.
- [ ] **Curate 10-15 public test videos** from Instagram (known climbs, known grades).

---

## 🟡 Later

### 3b — Climb Search: remaining filters
**Pending:**
- [ ] Difficulty accuracy filter (deferred) · board size/layout (12x12 only at launch) · setter name (deferred)
- [ ] Additional filters (require hold classification — Pre-Phase 3):
  - **Grip type** (jug/good crimp/crimp/sloper/undercling/pinch)
  - **Session type** (Power 1-4 moves / Power Endurance 5-8 / Endurance 9+)
- [ ] `GET /api/climbs/{id}/similar` — Jaccard on hold sets, same grade/angle different holds

### 3e — BLE: remaining
- [ ] **"Illuminate only [grip type]"** — query hold_classifications → filter hold_ids → LED positions → BLE packet

### 3f — Problem Generation v3
- [ ] **v3 (futuro)** — grip-type filtering (needs HC-7), foot remix, modello di grado con i tipi di presa; community publishing (`is_listed` flip), multi-step undo nell'editor, mirrored problems

### 3g — Recommendation Engine + Attempt Logging (1 week)
- [ ] `GET /api/climbs/recommend` — training queries (hold type, angle, grade, min ascents)
- [ ] Sort by popularity / difficulty accuracy / grip diversity
- [ ] Attempt logging extension: tries, optional note, auto date+session
- [ ] `POST /api/attempts` + `GET /api/attempts` · frontend log button + session history · tests

### 3h — Pro Climber Video Database (1 week)
- [ ] Schema: `pro_climbers` + `curated_videos` (Alembic — STOP gate)
- [ ] Populate with Daniele's list + research
- [ ] Surface pro videos on climb detail ("Watch [climber] send this")
- [ ] Instagram as external links; YouTube via yt-dlp (future) · tests
- [ ] **Write pro climber list** — names + Instagram/YouTube handles of strong Kilter climbers.

### Quick Wins — Video Thumbnails + Replay (B003)
- [ ] Extract frame via ffmpeg → JPEG · serve via API · frontend thumbnail + player · tests

### Play (Add-On game)
- [ ] **Future:** optional max turn time that auto-fails a turn (timer is informative only for now).

### B-FK-ENFORCE — SQLite FK enforcement is off; declared CASCADE constraints are no-ops
Discovered during **A-STORE-PROD-001 Phase 0**. `core/database.py` builds the engine with no `PRAGMA foreign_keys=ON` listener, so every `ondelete="CASCADE"` in migrations 004/005/006 is decorative — deleting a `users` row leaves all child rows behind. `video_uploads` (migration 001) has no `ondelete` at all.

Must be resolved (**pragma listener + orphan audit**) **before** the PostgreSQL migration at ~200 users: Postgres enforces FKs from day one, so any orphans accumulated until then become a data-integrity problem at exactly the wrong moment.

- [ ] Add a `PRAGMA foreign_keys=ON` connect listener + verify no query path depends on the current lax behaviour
- [ ] Audit + purge existing orphaned rows across `climb_logs` / `user_climbs` / `user_hold_classifications` / `user_generated_climbs` / `video_uploads`
- [ ] Add `ondelete="CASCADE"` to `video_uploads.user_id` (migration 001 shipped a bare FK)

> Not a blocker for account deletion: `DELETE /api/users/me` (A-STORE-PROD-001 Phase 1) deletes every table explicitly, child-first, and never relies on cascade.

### Phase 4 — Visual Problem Recognition (Enhancement)

**Goal:** Photo of board with LEDs lit → identify the climb.
**Status (April 2026):** PoC validated — Gemini 2.5 Flash detects LEDs from non-ideal gym photos (start/finish reliable; cyan middle holds hardest). **Approach B (count holds from board edges)** is the leading distortion-immune candidate. Second PoC required before any code. See `RESEARCH.md` → Visual Problem Recognition.

- [ ] **Second PoC — test count-holds prompt** ← PREREQUISITE before any code
- [ ] `POST /api/climbs/identify` (image) · Gemini detects LED positions + colors
- [ ] Filter 1: role fingerprint vs `climbs.frames` · Filter 2: position vs `holes.x/y` · Filter 3: top-3 disambiguation UI
- [ ] Fallback to text search · tests

### Phase 5 — Expert Video Comparison (Level 3)

#### 5a — Curated Benchmark Database
- [ ] Curate 20-50 expert send videos (YouTube via yt-dlp) · store with metadata · auto-suggest comparison · Alembic STOP gate

#### 5b — Dual Video Comparison
- [ ] Upload 2 videos (attempt + reference) · Gemini 2-video + context prompt · side-by-side display · tests

#### 5c — Movement Tagging from Video (enables "no dynos" filter)
- [ ] AI tags movement types (dyno, gaston, heel/toe hook, compression, deadpoint) · store per climb · enables movement-style filter
- [ ] Requires accumulated video data — revisit after 100+ analyzed videos

### Phase 6 — Training Logs + Progress Tracking
- [ ] Schema: training_logs + climb_attempts · progress charts (grade distribution, send rate, grip breakdown) · link to video analysis · session logger + dashboard · tests

### Phase 7 — Deploy & Polish
- [ ] Railway DB SQLite → PostgreSQL · S3 for video storage · mobile responsive polish · dashboard aggregate stats/streaks

---

## ⚪ Backlog

### Phase 8+ — Backlog / Visionary

#### Circuits & Animated Sequences
> ~517 climbs in BoardLib (0.15%) are animated multi-frame sequences (`frames_count > 1`, `frames_pace > 0`), not static boulders. Popular endurance/training circuits (Pump 540°, Driftwood, etc.) currently excluded from Discovery search. Need different UX, BLE handling, and metadata than boulders.

- [ ] DB integration: `climb_type` derived field (boulder/circuit)
- [ ] Discovery Circuits tab: total duration (`frames_count × frames_pace`), frame count, pace, ascents
- [ ] Circuit detail page: parse `frames`, render each frame, "Play preview" stepping at original pace
- [ ] BLE protocol extension: `sendLEDSequence(frames, paceMs)` + state machine + loop-back + cancel-on-disconnect
- [ ] Frames format research (audit-only first — verify separators, per-frame vs global roles)
- [ ] Move count filter: circuits use frame count, not hold transitions
- [ ] Validation: ≥5 popular circuits match official app behavior

**Prerequisite:** D016 audit (frames format verification) before any implementation.

#### Other visionary
- **Outdoor Video → Kilter Movement Matching** — film outdoor → AI describes movement → match annotated Kilter problems (requires Phase 5c + large corpus).
- **Aurora Board Expansion** — Tension Board, Moonboard via BoardLib (hold classification pipeline reusable).
- **Fullride (Homewall) Board Support** — separate hold classification pass (~305 holds).

### Technical debt
- [ ] Recreate API_SPECIFICATION.md / DATABASE_SCHEMA.sql (after Phase 3 stabilizes; old versions in `docs/archive/`)
- [ ] Evaluate a newer model for video analysis. May-2026 scan: **gemini-3.5-flash** (fastest + best video reasoning of the flash tier in an on-video test) and **gemini-3-flash-preview** are the upgrade candidates; **gemini-3.1-pro** leads multimodal overall. All are thinking models — re-verify `thinking_budget=0` behavior on the 3.x family before shipping (current pipeline pins `gemini-2.5-flash`).
- [ ] Update Railway source repo (OpenClawDani → danielesomensi-cmd)
- [ ] Set up Vercel–GitHub auto-deploy
- [ ] B018 — pre/post-task repo-hygiene checks (re-verify `git status` + branch at task start)
- [ ] Abuse guard on the public endpoints — `/api/climbs/search` has always accepted bare GETs, and since GUEST-1 `POST /api/climbs/generate` and the generation-feedback PUT are public too. Add a rate limit if abuse shows up (was "Auth su `/api/climbs/search`" in the old `PROJECT_STATUS.md` backlog).

### Design residuals (D017/D018)
**Residual (deferred, non-blocking):** D18-10 residual raw state-colour literals in the LogSection result grid / RecentLogs / session-row icons (semantic tokens defined, those icons not migrated); Recharts axis legibility on a 360px viewport (on-device check, no mobile round this brief); BLE preset LED-art thumbnails (D017-P2-4, optional delight).

---

## Non-Negotiable Rules
- Gemini File API for video (NEVER frame-by-frame)
- FastAPI BackgroundTasks (NOT Celery/Redis for MVP)
- pytest required for every new endpoint
- Secrets in `.env` only · conventional commits, push after every feature
- Clerk owns identity (don't reintroduce password storage in our DB)
- Kilter DB gitignored (board-only, ~62MB, rebuilt with `build_board_db.py` — C001) · hold classification data is proprietary, not open-sourced
- BLE via Capacitor (Web Bluetooth insufficient for iOS)
- STOP gates on: `gemini_service.py`, `core/clerk.py`, Alembic migrations, video pipeline
