# 🔐 Clerk + Capacitor Auth — Runbook & Lessons Learned

> **Why this exists:** B021 (Clerk Dev→Prod promotion, 29–30 May 2026) burned a
> full night on auth that *looked* broken in a dozen different ways but was
> really a small set of origin/cookie/CORS rules interacting badly with mobile
> WebViews. This is the map so we never re-walk it blind. Read it before touching
> Clerk keys, the Capacitor `server` block, or auth origins.

---

## TL;DR — the mental model

There are **three independent gates** an authenticated mobile request passes
through. A failure in any one looks like "auth is broken", but the symptom and
the fix are different for each:

| Gate | Who enforces it | Failure symptom | Fix |
|------|-----------------|-----------------|-----|
| **1. Clerk FAPI origin check** | Clerk (`pk_live` is domain-locked) | `origin_invalid` 400 on `/v1/environment` + `/v1/client` → **infinite spinner** | Add the exact WebView origin to Clerk **`allowed_origins`** |
| **2. Session persistence** | The WebView (cookie / token) | login succeeds then **"You are signed out"** | Same-site origin (Android) / native origin in `allowed_origins` (iOS) |
| **3. Backend CORS** | Our FastAPI (`main.py`) | login works but **API calls fail** ("Import failed", empty Discover) | Add the exact origin to **backend CORS** |

**The crux: the WebView origin differs per platform, and BOTH allowlists
(Clerk `allowed_origins` AND backend CORS) must contain BOTH origins.**

| Platform | `capacitor.config` | Actual WebView origin (`window.location.origin`) |
|----------|--------------------|--------------------------------------------------|
| Android  | `androidScheme: 'https'` + `hostname` | `https://app.climbritz.app` ✅ (real https, honored) |
| iOS      | `iosScheme: 'https'` + `hostname` | `capacitor://app.climbritz.app` ⚠️ (**`https` is IGNORED** — WKWebView reserves it) |

So the canonical allowlists (Clerk `allowed_origins` **and** backend CORS) are:
```
https://app.climbritz.app        # Android
capacitor://app.climbritz.app    # iOS
https://localhost                # Android dev / old builds
capacitor://localhost            # iOS dev / old builds
http://localhost                 # dev
```

---

## Why each thing is the way it is

- **`pk_test` (dev) "just worked" on mobile; `pk_live` (prod) didn't.** Dev
  instances are permissive and use a **URL-based dev-browser token** (no cookie,
  no origin allowlist). Production enforces the origin allowlist *and* relies on
  a **cookie**. Promotion flips both on at once → mobile breaks in two ways.

- **Clerk session cookie is `SameSite=Lax` on `Domain=climbritz.app`.** A
  cross-site WebView origin (`https://localhost`) can't send it → "You are
  signed out". **Android fix:** `androidScheme=https` + `hostname=app.climbritz.app`
  makes the origin a real `https://` subdomain of `climbritz.app` → same-site →
  cookie sent. **iOS:** can't get a real `https` origin (see below), but adding
  `capacitor://app.climbritz.app` to `allowed_origins` was enough — Clerk treats
  a registered native origin without relying on the same-site cookie.

- **iOS ignores `iosScheme: 'https'`.** WKWebView reserves `http`/`https` for
  real network loads; you cannot register a `WKURLSchemeHandler` for them. So the
  iOS WebView stays on `capacitor://` regardless. `hostname` *is* honored (the
  host becomes `app.climbritz.app`), but the scheme stays `capacitor://`. There
  is no way to give iOS a bundled-asset `https://` origin short of loading the app
  from a **real hosted URL** (`server.url`) — which we did NOT do.

- **`WKAppBoundDomains` is a trap.** It does **not** cover subdomains, and if the
  WebView's own origin isn't listed it silently **refuses user-script injection**
  ("Ignoring user script injection for non-app bound domain") → Capacitor bridge +
  clerk-js never load → spinner. It was added in A020 for an OAuth-handshake-to-
  Safari concern that doesn't apply to email/password. **We removed it.** (Safari
  redirects are handled by Capacitor `allowNavigation`, not this key.)

- **Bot protection / Turnstile CAPTCHA** is ON by default on Clerk production and
  **fails inside WebViews** (`captcha_missing_token`) → blocks sign-up *before any
  OTP is sent*. Looks like "the email never arrives". **Disable it** for native.

- **Email-code-only is fragile on a brand-new sender domain.** Codes land in
  spam / get throttled. We chose **email + password, with the email code only at
  sign-up** — daily login no longer depends on email delivery at all.

---

## Gate 4 — clerk-js navigation on a non-http origin (B-AUTH-PERSIST, Nov 2026)

Not an allowlist problem, so none of the three gates above catches it:

- **clerk-js only navigates to `http:`/`https:` URLs.** Anything else is replaced
  with `/` and a console warning (`"capacitor:" is not a valid protocol.
  Redirecting to "/" instead`). On iOS (`capacitor://app.climbritz.app`) the
  **Sign up** link therefore went `/` → `AuthGuard` → `/sign-in`: nobody could
  register from the iOS app. Sign-in "worked" only because its redirect target
  *is* `/`. **Fix:** `allowedRedirectProtocols={['capacitor:']}` on
  `ClerkProvider` (`components/ClerkSpaProvider.tsx`).
- **The origin-only URL has an empty path.** Once the protocol is allowed, the
  post-sign-in target is `capacitor://app.climbritz.app` (no trailing slash);
  clerk-js strips the origin and calls `routerPush("")`, which leaves the user on
  `/sign-in` with a blank widget. **Fix:** `toAppPath()` maps `""` to `/`.
- **Session persistence is fine as-is.** Measured on an iOS debug build: the Clerk
  `client` id and the session survive an app kill (cookie-based, no Native API
  needed). Being asked to log in again comes from the Clerk **session maximum
  lifetime (7 days)** — a dashboard setting, not an app bug.

- **Password AutoFill (iOS) — filling shipped since build 33, not yet verified on
  a device; saving: see Gate 5.** The entitlement is wired into both build configurations; it needs
  an Apple account signed in to Xcode so automatic signing can keep a profile
  with Associated Domains (build 31 failed to archive without one).
  `ios/App/App/App.entitlements` declares
  `webcredentials:climbritz.app`; the site answers at
  `/.well-known/apple-app-site-association` (`KSD2RSAZP2.app.climbritz`, JSON
  content type set in `vercel.json`). A password saved in Safari on
  `climbritz.app` is then offered inside the app. The app never stores it.
  The 7-day session lifetime cannot be raised on the Hobby plan (Pro-only).

---

## Gate 5 — Google / Apple sign-in and "Save password?" on iOS (AUTH-GOOGLE, Dec 2026)

A WKWebView cannot do any of these three by itself, so the app has its own small
plugin (`ios/App/App/NativeAuthPlugin.swift`, registered by `MainViewController`,
JS side `lib/auth/native-auth.ts`; AuthenticationServices only, no SDK):

- **Google.** Google blocks OAuth in embedded WebViews (`disallowed_useragent`),
  so the page opens in `ASWebAuthenticationSession`. clerk-js creates the attempt
  in the WebView, the sheet completes it, `attempt.reload()` in the WebView then
  reads the finished session (the two browsers share no cookies — not needed).
  **Trap:** Clerk answers `invalid_url_scheme` at the *end* of the flow if the
  redirect is `app.climbritz://…` (browser clients get http/https only), while the
  session is already created — it looks like success from the API and leaves the
  sheet open. Hence `https://climbritz.app/app-callback.html`, a static page that
  bounces to `app.climbritz://sso-callback`. It must be live on the website.
- **Apple.** Native sheet → identity token → `signIn.create({strategy:
  'oauth_token_apple'})`. Required next to Google by App Store Guideline 4.8.
  Needs the `com.apple.developer.applesignin` entitlement and, in Clerk, the
  Apple connection with the app's Bundle ID.
- **Save password.** iOS shows no prompt for a form in a WKWebView.
  `components/PasswordSaver.tsx` keeps the typed password in memory until the
  sign-in succeeds, then calls `savePassword` for `climbritz.app`; iOS asks the
  user. It is never written to storage.

**Buttons follow the Clerk dashboard:** `<SocialSignIn>` lists only the enabled
providers. In the app Clerk's own in-widget social buttons are hidden
(`nativeClerkAppearance`); on the web they are used, minus Apple.
⚠️ **App versions older than this one do not hide them:** enabling a provider on
the production instance makes a button appear there that cannot work.

**Android:** no Google/Apple yet (buttons hidden, email + password only).

How Gate 4 was reproduced without Safari Web Inspector: debug build on the iOS
Simulator with a temporary script injected into the synced `ios/App/App/public`
copy (never committed) that logs Clerk fetches + `history` calls to a local
server. Android has a real `https` origin, so this gate does not apply there.

---

## Pre-flight checklist — ANY change to Clerk keys / origins / capacitor server

1. [ ] Confirm the **exact** WebView origin per platform: in the WebView console
       run `window.location.origin`. Don't assume — iOS ≠ Android.
2. [ ] That exact origin is in **Clerk `allowed_origins`** (`PATCH /v1/instance`)
       — verify with `GET /v1/instance`.
3. [ ] That exact origin is in **backend CORS** (`backend/app/main.py`) — verify
       with a preflight: `curl -X OPTIONS <backend>/api/... -H "Origin: <origin>"
       -H "Access-Control-Request-Method: POST"` → expect
       `access-control-allow-origin: <origin>`.
4. [ ] Clerk FAPI loads: no `origin_invalid` 400 on `/v1/environment`.
5. [ ] Login **HOLDS** (kill + reopen → still signed in) — not just "login screen
       renders".
6. [ ] An **authenticated backend call** works (not just login) — CORS is a
       separate gate. Test a real data page (Discover) or an action (Import JSON).
7. [ ] iOS only: `WKAppBoundDomains` removed (or lists the exact origin host);
       bot protection off.
8. [ ] Both allowlists changed are **server-side** (Clerk dashboard/API + Railway
       env/redeploy) — no app rebuild needed for origin changes; only
       `capacitor.config.ts` / `Info.plist` changes need a rebuild.

---

## Debugging mobile WebViews

- **Android — fully inspectable, no excuses.** `adb` over Wi-Fi/USB gives you
  everything: `adb logcat` (incl. `Capacitor/Console` JS logs on a **debug**
  build), `adb exec-out screencap`, and `adb shell input tap/text` to drive the
  UI yourself. Release builds suppress `console.*` → build/install the **debug**
  APK to read JS errors. Wi-Fi adb drops often: re-pair via
  `adb mdns services` → `adb pair <ip:port> <code>` / `adb connect <ip:port>`.

- **iOS — NOT remotely inspectable.** No adb. **TestFlight (release) builds are
  not web-inspectable.** To read the WebView console you must run a **debug build
  from Xcode** on a tethered iPhone (`npm run open:ios` → Run), then Mac **Safari
  → Develop → [iPhone] → [the WebView]** (enable *Web Inspector* on the iPhone +
  *Develop menu* in Safari first). `window.location.origin` in that console is the
  single most useful fact. **Don't blind-loop TestFlight deploys** — each one is
  slow and only Daniele can run the signing; get the console once, fix once.

---

## What the final working setup is (B021, as of 30 May 2026)

- Clerk **production** instance, custom domain `clerk.climbritz.app` (`pk_live`/`sk_live`).
- Auth: **email + password**, 6-digit email code **only at sign-up**. Google
  OAuth, magic links, and bot protection all **disabled** (Google: see Gate 5).
- `capacitor.config.ts`: `server.hostname = app.climbritz.app`,
  `androidScheme: 'https'`, `iosScheme: 'https'` (iOS ignores the scheme but the
  hostname is what matters), `allowNavigation` includes the Clerk hosts.
- `Info.plist`: **no** `WKAppBoundDomains`.
- Clerk `allowed_origins` **and** backend CORS both list:
  `https://app.climbritz.app`, `capacitor://app.climbritz.app`, and the three
  localhost variants.
- Backend JWKS issuer env-driven (`CLERK_JWKS_URL` → `clerk.climbritz.app`);
  `core/clerk.py` itself was never modified.

**Verified end-to-end on-device:** Android (Galaxy Tab A11, release build 8) and
iOS (iPhone, Xcode debug build) — login + cold-start persistence + authenticated
backend calls (Discover, Import JSON) all working.
