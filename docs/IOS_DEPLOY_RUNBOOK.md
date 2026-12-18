# 🍏 iOS Deploy Runbook — Climbritz → TestFlight

> **Why this file exists:** the 2026-05-29 session (build 3 upload) burned ~2 hours
> debugging a code-signing failure because the deploy convention lived only in one
> person's head + a shell script comment. This runbook is the single source of
> truth for shipping a TestFlight build. Read it before every deploy.

**App:** Climbritz · **Bundle ID:** `app.climbritz` · **Team ID:** `KSD2RSAZP2`
**Apple ID:** `daniele.somensi@icloud.com` · **Deploy script:** `~/deploy_climbritz.sh`

---

## ✅ Prerequisites — verify before EVERY deploy

1. **Apple Developer Program active** — check `developer.apple.com/account` (membership
   must not be expired/lapsed).
2. **Xcode is signed in** — Xcode → Settings → **Apple Accounts** shows
   `daniele.somensi@icloud.com` signed in.
3. **Both signing certificates exist** — in that same pane, select the account →
   **Manage Certificates** must show **BOTH**:
   - `Apple Development`
   - `Apple Distribution`  ← **this is the one that breaks app-store export when missing**
   The **Distribution cert lasts ~12 months** — regenerate it when it expires
   (see Common failures below).
4. **App-specific password is current** — `~/deploy_climbritz.sh` has a working
   `APP_PASSWORD`.
   **Convention changed 2026-05-29:** we now keep a **stable** app-specific password
   and reuse it across uploads (we no longer revoke-after-each-upload). Only rotate
   it if Apple invalidates it.

---

## 🚀 Standard flow

1. **(Optional) Bump `package.json` patch** — semver hygiene; not required for the build to upload.
2. **Open `Terminal.app` on the Mac** — **NOT** Claude Code's shell, **NOT** a
   background SSH/tmux session. Code signing needs the **interactive login session's
   keychain** (see "Why Terminal.app" below).
3. **Run the deploy script** with the build number as a single positional arg:
   ```bash
   bash ~/deploy_climbritz.sh <build-number>
   ```
   e.g. `bash ~/deploy_climbritz.sh 3`
4. **Wait ~10–15 min.** The script builds web assets, syncs Capacitor, archives,
   exports the IPA, and uploads via `altool`.
5. **Capture the `Delivery UUID:`** from the output — record it in `PROJECT_STATUS.md`
   + `ROADMAP_ACTIVE.md` for the build.
6. **Apple processing** takes ~10–45 min before the build shows as
   "Ready to Test" in TestFlight.
7. **Distribute to external testers.** App Store Connect → TestFlight → External
   Testing → group **"Public Beta"** → Builds → **+** → pick the new build →
   What to Test → Submit. The first build of a **new marketing version**
   (e.g. 1.0.0 → 1.1.0) goes through **Beta App Review** (usually < 24h). Until a
   build is approved in this group, the public link shows "This beta isn't
   accepting any new testers". Internal testers (Daniele) see every build
   immediately, which hides the problem. Builds expire after **90 days**.

The export-compliance prompt is auto-resolved by `ITSAppUsesNonExemptEncryption=false`
in `ios/App/App/Info.plist` — no manual "Missing Compliance" click expected (true since build 3).

---

## 📱 Smoke-test on the real iPhone before uploading

The simulator can run an older iOS than testers' phones (2026-11-28: simulator
iOS 26.4, phone iOS 27.0.1 — builds 33/34 opened in the simulator and crashed
on launch on the phone). With the iPhone paired:

```bash
cd ios/App
xcodebuild -project App.xcodeproj -scheme App -configuration Debug \
  -destination "id=<device UDID>" -derivedDataPath /tmp/dd-dev -allowProvisioningUpdates build
xcrun devicectl device install app --device <UDID> /tmp/dd-dev/Build/Products/Debug-iphoneos/App.app
xcrun devicectl device process launch --device <UDID> app.climbritz
xcrun devicectl device info processes --device <UDID> | grep "/App.app/App"      # still alive?
xcrun devicectl device info files --device <UDID> --domain-type systemCrashLogs | grep "App-"   # new .ips?
```

`xcrun devicectl list devices` gives the UDID. A crash report is copied with
`devicectl device copy from --domain-type systemCrashLogs --source <name>.ips`.
This replaces the TestFlight install with a development build; update from
TestFlight afterwards.

---

## 🔧 Common failures and fixes

| Symptom | Root cause | Fix |
|---------|-----------|-----|
| `exportArchive: No Accounts` | No Apple account logged into Xcode in this session | Xcode → Settings → Apple Accounts → **add account** |
| `exportArchive: No signing certificate "iOS Distribution" found` | No Distribution cert available | Manage Certificates → **`+`** → **Apple Distribution** |
| `Team: Unknown Name (KSD2RSAZP2)` shown **in red** in Signing & Capabilities | Same root cause — no account logged into Xcode | Add the account (as above) |
| Build worked before but **fails now** | **Distribution cert expired** (~12-month lifetime) | Regenerate: Manage Certificates → `+` → Apple Distribution |
| `altool` **rejects the app-specific password** | Password revoked/invalidated by Apple | Generate a fresh one at `appleid.apple.com` → update the `APP_PASSWORD` line in `~/deploy_climbritz.sh` |
| Public TestFlight link (`testflight.apple.com/join/m61nAQ53`; `climbritz.app/get` pointed there until 2026-11-30, now → App Store) shows **"This beta isn't accepting any new testers"**, while Daniele (internal tester) installs fine | No build is approved in the external **"Public Beta"** group: the new build was never added to it, it is still in Beta App Review (first build of a new marketing version), or the last added build expired (90 days) | Standard flow step 7: External Testing → "Public Beta" → Builds → **+** → pick the build → Submit; wait for Beta App Review approval |

---

## ❗ Running from Claude Code vs Terminal.app

Since build 22 (2026-10-11) the script runs fine from Claude Code's shell, in
the background — Claude launches it itself after a bump. The one requirement
is an **unlocked login keychain**: if the archive fails with
`errSecInternalComponent`, run `security unlock-keychain ~/Library/Keychains/login.keychain-db`
(asks for the Mac password — in Claude Code use `! <command>`) and re-run.
`security show-keychain-info ~/Library/Keychains/login.keychain-db` prints
`no-timeout` when it is unlocked. Terminal.app stays the fallback if the export
step ever fails on Xcode account state.

---

## 📌 Concrete example — 2026-05-29 session (build 3)

The failure modes above are not hypothetical. On 2026-05-29, shipping build 3:

1. **First attempt ran from Claude Code's (non-interactive) shell.** Phases 0–6
   succeeded — the archive built and signed with `Apple Development: daniele somensi`.
   Then **Phase 7 (export IPA) failed** with:
   ```
   error: exportArchive No Accounts
   error: exportArchive No signing certificate "iOS Distribution" found
   ** EXPORT FAILED **   (exit code 70)
   ```
   `security find-identity -v -p codesigning` confirmed the keychain held **only**
   the `Apple Development` cert — no `Apple Distribution`. Phase 8 (`altool` upload)
   never ran, so **no upload attempt was burned** and the app-specific password was
   never even exercised.
2. **Re-run by Daniele in Terminal.app succeeded** — the interactive login session
   carries the Xcode account + distribution signing. The export + upload completed:
   **Delivery UUID `ef01e812-fb0c-49cb-ba95-03d1a687bb19`**, uploaded 10:39:31 CEST.
3. **Lesson:** the password was *not* the problem (the initial suspicion). The real
   issue was running in a background shell that can't see Xcode's account. → Always
   run from `Terminal.app`. Also documented here: the password convention switched
   to "keep a stable password" the same day.

## Xcode just updated itself and `simctl` / `devicectl` hang

Seen on 2026-12-18 (Xcode 27.3): `xcodebuild -checkFirstLaunchStatus` returns 69
and the log says *CoreSimulator is out of date*. The component installer needs the
Mac password (open Xcode → Install), so it cannot be done remotely. Until then:

- `-destination 'generic/platform=iOS'` builds, signs and archives normally.
- The simulator still works through the already installed tool:
  `/Library/Developer/PrivateFrameworks/CoreSimulator.framework/Versions/A/Resources/bin/simctl`
  (build with `-sdk iphonesimulator -destination 'generic/platform=iOS Simulator'`,
  then `boot` / `install` / `launch --console-pty` / `io … screenshot`).
- The real-iPhone launch check is **not** possible: say so in the release row.
