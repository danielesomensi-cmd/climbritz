# Climbritz — Active Roadmap
> Last updated: 2026-11-30
> Strategy: AI Climbing Companion — Discovery (free) + Coach (paid)
> Completed-brief detail lives in `PROJECT_STATUS.md`; this file is the forward plan + checklist.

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

**Open:**
- [ ] **Play Console** — finish Internal Testing setup (App content / Data safety / Content rating, Store listing assets: 512×512 icon + feature graphic + screenshots).
- [ ] **Write pro climber list** — names + Instagram/YouTube handles of strong Kilter climbers.
- [ ] **Validate hold taxonomy** with Christie — show 20 random hold images, check the 6 categories make sense.
- [ ] **Validate hold classifications** in gym — mobile tool, physically check ambiguous holds (~2-3h).
- [ ] **Record 2-3 test videos** at the board for L1 vs L2 validation gate.
- [ ] **Curate 10-15 public test videos** from Instagram (known climbs, known grades).

---

## Pre-Phase 3 — Hold Classification

> **PREREQUISITE for Discovery.** Without it, Discovery = Climbdex clone.

**Taxonomy (6):** Jug, Good Crimp, Crimp, Sloper, Undercling, Pinch.
**Target board:** 12x12 Original Layout (336 handholds + 153 footholds). Smaller boards are subsets.

| # | Task | Owner | Status |
|---|------|-------|--------|
| HC-1 | Install BoardLib, download Kilter DB + hold images | Claude Code | ✅ |
| HC-2 | Canonical 12x12 board map (annotated, `/board-map`) | Claude Code | ✅ |
| HC-3 | Validate taxonomy with Christie (20 random holds) | Daniele | ⏳ (>80% agreement → confirmed) |
| HC-5 | Mobile classification UI (`/classify`) | Claude Code | ✅ |
| HC-6 | Daniele + Christie classify all holds via `/classify` (in gym) | Daniele | ⏳ |
| HC-REVIEW | AI draft for the 336 bolt-ons (drawings + size + DB usage + official hold numbers) + `/classify` review mode: one tap ✓ confirm or pick the right type, 20 at a time near holds already done, AI score at the end | Claude Code | ✅ test batch of 20 → Daniele |
| HC-7 | Store classifications in canonical DB + apply to board sizes | Claude Code | ⏳ STOP gate |

> HC-4 (AI batch classification) removed — manual classification by experts is faster/cheaper/more accurate for ~336 holds. May revisit AI batch when expanding to other boards. A023 shipped per-user cloud-synced classification (the crowdsource collection layer); HC-7 is the future cross-user canonical aggregation.

### Quick Wins — Video Thumbnails + Replay (B003)
- [ ] Extract frame via ffmpeg → JPEG · serve via API · frontend thumbnail + player · tests

---

## Phase 3 — Discovery + Coach Build (~8 weeks)

### 3b — Climb Search API + Advanced Filters ✅ (core done)
**Done:** name autocomplete · grade range (B037: `<select>` touch target ≥48px) · angle · min ascents · min stars (B037: scala 0–3, era 0–5 con 4★/5★ morti) · sort · **moves** chip (A019) · **benchmark** toggle (A022) · **no-matching** toggle + badge (A029, `climbs.is_nomatch` per l'audit D019 — 25.5% del pool; pill "NO MATCHING" sul detail + chip "No match" sulle card) · 500-cap + `total_count` envelope (B020) · climb detail with holds · dual Font/V grade · A021 logging overlay (`user_state`, done/project chips) · A023 hold-classification cloud sync · A024 History redesign (drop calendar, richer stats header) · A025 free-tier AI progress comment in History (on-tap, text-only Gemini) · tests.

**Pending:**
- [ ] Difficulty accuracy filter (deferred) · board size/layout (12x12 only at launch) · setter name (deferred)
- [ ] Additional filters (require hold classification — Pre-Phase 3):
  - **Grip type** (jug/good crimp/crimp/sloper/undercling/pinch)
  - **Session type** (Power 1-4 moves / Power Endurance 5-8 / Endurance 9+)
- [ ] `GET /api/climbs/{id}/similar` — Jaccard on hold sets, same grade/angle different holds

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

### 3e — Capacitor + BLE Integration
**Done:** A006 (Android project + `/ble-test` + presets) · B009 (board preview) · B011 (manifest permissions) · B012 (packet transmission, `kilter-protocol.ts` API level 3) · B014/iter/iter-2 (UX polish + pixel-art presets) · A015 (universal nav + BLE on `/discover/detail`) · A014 (Next/Prev auto-illuminate) · B017 (UX fixes) · A016 (iOS Capacitor setup).

**Pending:**
- [ ] **"Illuminate only [grip type]"** — query hold_classifications → filter hold_ids → LED positions → BLE packet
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
- [ ] **Usare i feedback** — quando ci sono abbastanza righe: tasso di salvataggio / 👎 per seed e per deriva, ritarare `max_grade_drift` e i pesi; correggere il modello di grado con i "too easy / too hard".
- [ ] **v3 (futuro)** — grip-type filtering (needs HC-7), foot remix, modello di grado con i tipi di presa; community publishing (`is_listed` flip), multi-step undo nell'editor, mirrored problems
- [x] ~~Algorithm: select classified holds → validate reachability (x/y) → assign roles~~ → from-scratch ora coperto dall'editor manuale "Start from blank" (A031); la generazione AI from-scratch resta superseded dal remix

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

---

## Phase 3.5 — Soft Launch & Community Validation

**Prerequisites:** Phase 3 complete + Validation Gate passed + Apple Developer account active.

### Discovery Launch (Free — Week 1)
- [ ] Landing page update (value prop, screenshots, CTA)
- [ ] Submit to iOS App Store (TestFlight first) + Android Play Store
- [ ] Post r/kilterboard + r/climbharder · 1 Instagram Reel (build session → light board → climb)
- [ ] Share in Kilter Facebook groups / Discord · **Target: 100 signups in 2 weeks**

### Coach Launch (€7.99/month — Week 3)
- [ ] Stripe: signup → 1 free analysis → paywall
- [ ] Email campaign to Discovery signups · **Target: 5+ paying users in first month**

### Metrics & Success Criteria
- Discovery signups · DAU · BLE connection rate · free→paid conversion (target >5%) · Coach retention
- 100+ signups in 2 weeks → product has pull · 5+ paying in month 1 → monetization works · organic sharing → viral loop · crickets after 2 weeks → re-evaluate positioning

---

## A020 — Clerk Auth Integration

✅ Closed (2026-05-10). Replaced custom-JWT with Clerk-hosted sign-in/sign-up + JWKS verification + shadow-row users table. Promoted to production in B021 (see `PROJECT_STATUS.md`). Architecture detail in `ARCHITECTURE.md` (Authentication Flow); Capacitor origin/cookie playbook in `docs/CLERK_CAPACITOR_AUTH.md`.

---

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

### B-FK-ENFORCE — SQLite FK enforcement is off; declared CASCADE constraints are no-ops
Discovered during **A-STORE-PROD-001 Phase 0**. `core/database.py` builds the engine with no `PRAGMA foreign_keys=ON` listener, so every `ondelete="CASCADE"` in migrations 004/005/006 is decorative — deleting a `users` row leaves all child rows behind. `video_uploads` (migration 001) has no `ondelete` at all.

Must be resolved (**pragma listener + orphan audit**) **before** the PostgreSQL migration at ~200 users: Postgres enforces FKs from day one, so any orphans accumulated until then become a data-integrity problem at exactly the wrong moment.

- [ ] Add a `PRAGMA foreign_keys=ON` connect listener + verify no query path depends on the current lax behaviour
- [ ] Audit + purge existing orphaned rows across `climb_logs` / `user_climbs` / `user_hold_classifications` / `user_generated_climbs` / `video_uploads`
- [ ] Add `ondelete="CASCADE"` to `video_uploads.user_id` (migration 001 shipped a bare FK)

> Not a blocker for account deletion: `DELETE /api/users/me` (A-STORE-PROD-001 Phase 1) deletes every table explicitly, child-first, and never relies on cascade.

### Post-audit UX polish — D017 deferred (B028–B030) → folded into D018 + shipped in B033 ✅
Source: `docs/audit-2026-05-19/AUDIT_REPORT.md` → re-scoped by the D018 audit (`docs/design-audit-2026-06-04/`). The design-system spec (`DESIGN-SYSTEM-DRAFT.md`) was implemented in **B033 (2026-06-04, 5 phases, → `main`)**. See `PROJECT_STATUS.md` B033.

- [x] **B028 — Coming Soon component + FilterPanel idiom sweep** — FilterPanel idiom unified (all options → the `Chip` primitive, B033 Phase 3). **`ComingSoonBadge` dropped** (per Daniele — 3 occurrences, not worth a component; the 3 existing treatments stand). So D18-4 is closed-by-decision, not by a shared badge.
- [x] **B029 — Design system pass** — token layer (`globals.css @theme static`) + `components/ui/` primitives (Button/Chip/Card/PageHeader/EmptyState/LoadingState/StatusDot) + `lib/ble/status.ts`, adopted page-by-page. B033 Phases 1–4.
- [x] **B030 — Typography lift** — Space Grotesk (display) + Inter Tight (body) self-hosted via `next/font` + `text-*` scale tokens. B033 Phase 5.

**Residual (deferred, non-blocking):** D18-10 residual raw state-colour literals in the LogSection result grid / RecentLogs / session-row icons (semantic tokens defined, those icons not migrated); Recharts axis legibility on a 360px viewport (on-device check, no mobile round this brief); BLE preset LED-art thumbnails (D017-P2-4, optional delight).

---

## Phase 4 — Visual Problem Recognition (Enhancement)

**Goal:** Photo of board with LEDs lit → identify the climb.
**Status (April 2026):** PoC validated — Gemini 2.5 Flash detects LEDs from non-ideal gym photos (start/finish reliable; cyan middle holds hardest). **Approach B (count holds from board edges)** is the leading distortion-immune candidate. Second PoC required before any code. See `RESEARCH.md` → Visual Problem Recognition.

- [ ] **Second PoC — test count-holds prompt** ← PREREQUISITE before any code
- [ ] `POST /api/climbs/identify` (image) · Gemini detects LED positions + colors
- [ ] Filter 1: role fingerprint vs `climbs.frames` · Filter 2: position vs `holes.x/y` · Filter 3: top-3 disambiguation UI
- [ ] Fallback to text search · tests

---

## Phase 5 — Expert Video Comparison (Level 3)

### 5a — Curated Benchmark Database
- [ ] Curate 20-50 expert send videos (YouTube via yt-dlp) · store with metadata · auto-suggest comparison · Alembic STOP gate

### 5b — Dual Video Comparison
- [ ] Upload 2 videos (attempt + reference) · Gemini 2-video + context prompt · side-by-side display · tests

### 5c — Movement Tagging from Video (enables "no dynos" filter)
- [ ] AI tags movement types (dyno, gaston, heel/toe hook, compression, deadpoint) · store per climb · enables movement-style filter
- [ ] Requires accumulated video data — revisit after 100+ analyzed videos

---

## Phase 6 — Training Logs + Progress Tracking
- [ ] Schema: training_logs + climb_attempts · progress charts (grade distribution, send rate, grip breakdown) · link to video analysis · session logger + dashboard · tests

## Phase 7 — Deploy & Polish
- [x] Backend on Railway · Alembic in startCommand · `/health` · frontend on Vercel
- [ ] Railway DB SQLite → PostgreSQL · S3 for video storage · mobile responsive polish · dashboard aggregate stats/streaks

---

## Phase 8+ — Backlog / Visionary

### Circuits & Animated Sequences
> ~517 climbs in BoardLib (0.15%) are animated multi-frame sequences (`frames_count > 1`, `frames_pace > 0`), not static boulders. Popular endurance/training circuits (Pump 540°, Driftwood, etc.) currently excluded from Discovery search. Need different UX, BLE handling, and metadata than boulders.

- [ ] DB integration: `climb_type` derived field (boulder/circuit)
- [ ] Discovery Circuits tab: total duration (`frames_count × frames_pace`), frame count, pace, ascents
- [ ] Circuit detail page: parse `frames`, render each frame, "Play preview" stepping at original pace
- [ ] BLE protocol extension: `sendLEDSequence(frames, paceMs)` + state machine + loop-back + cancel-on-disconnect
- [ ] Frames format research (audit-only first — verify separators, per-frame vs global roles)
- [ ] Move count filter: circuits use frame count, not hold transitions
- [ ] Validation: ≥5 popular circuits match official app behavior

**Prerequisite:** D016 audit (frames format verification) before any implementation.

### Other visionary
- **Outdoor Video → Kilter Movement Matching** — film outdoor → AI describes movement → match annotated Kilter problems (requires Phase 5c + large corpus).
- **Aurora Board Expansion** — Tension Board, Moonboard via BoardLib (hold classification pipeline reusable).
- **Fullride (Homewall) Board Support** — separate hold classification pass (~305 holds).

---

## Backlog — Technical Debt
- [ ] Recreate API_SPECIFICATION.md / DATABASE_SCHEMA.sql (after Phase 3 stabilizes; old versions in `docs/archive/`)
- [x] Retry with backoff on Gemini 503/429 (B038 — bounded 3-attempt retry on `generate_content`, transient codes only)
- [ ] Evaluate a newer model for video analysis. May-2026 scan: **gemini-3.5-flash** (fastest + best video reasoning of the flash tier in an on-video test) and **gemini-3-flash-preview** are the upgrade candidates; **gemini-3.1-pro** leads multimodal overall. All are thinking models — re-verify `thinking_budget=0` behavior on the 3.x family before shipping (current pipeline pins `gemini-2.5-flash`).
- [ ] Update Railway source repo (OpenClawDani → danielesomensi-cmd)
- [ ] Set up Vercel–GitHub auto-deploy
- [ ] B018 — pre/post-task repo-hygiene checks (re-verify `git status` + branch at task start)
- [ ] Abuse guard on the public endpoints — `/api/climbs/search` has always accepted bare GETs, and since GUEST-1 `POST /api/climbs/generate` and the generation-feedback PUT are public too. Add a rate limit if abuse shows up (was "Auth su `/api/climbs/search`" in the old `PROJECT_STATUS.md` backlog).
- [x] Migrate `google.generativeai` → `google.genai` (B003) · API key → pydantic Settings (B003) · A020 Clerk · clean dead files (B009)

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
