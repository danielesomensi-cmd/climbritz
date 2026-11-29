# App Store listing — Climbritz 1.1.0 (en-US)

Source of truth for the text entered in App Store Connect on 2026-11-29 (version 1.1.0, build 36, free, 174 countries without China mainland, category Sports, age rating 9+ for infrequent profanity in community climb names).
Screenshots: `ios-6.1/` (1179×2556 — the size the "iPhone with Dynamic Island" slot accepts; 1290×2796 was rejected), captured from the production web build with
the native shell detected, so they show the in-app BLE card, not the web banner).

## Subtitle (30)
AI climbing board companion

## Promotional text (170)
Open it and climb: search 160k+ board problems, let the AI build new ones, light them up on your board and tell us how they climb. No account needed to start.

## Keywords (100)
climbing,bouldering,board,training,LED,problems,grades,crimp,sloper,gym,session,logbook,beta,dyno

## Description
Climbritz is an AI companion for LED training boards.

FIND THE RIGHT PROBLEM
Search more than 160,000 board problems by name, angle, grade, number of moves, ascents and quality. See every hold on the board before you pull on.

LET THE AI SET FOR YOU
AI Create builds a new problem at your angle and grade by learning from real climbs: natural hold choices, sensible reaches and an estimated grade. Don't like it? Generate again, edit the holds, or start from a blank board.

LIGHT IT UP
Connect to a compatible LED board over Bluetooth and light up any problem, including the ones the AI just made. Step through a list with Next and the board follows.

TELL US HOW IT CLIMBS
Rate every generated problem with one tap. Your feedback is what makes the generator better.

LOG YOUR SESSIONS
Flash, send, attempt, project: one tap to log, with a history of your sessions, a grade pyramid and a weekly trend.

PLAY ON THE WALL
Add-On is a pass-and-play game for 2 to 6 climbers: repeat the sequence, add a hold, don't fall. Deadpoint is a timing mini-game for the rest between burns.

VIDEO ANALYSIS
Upload a video of your attempt and get AI feedback on your technique.

No account is needed to start. Sign in only when you want to save your logs, projects and problems. You can delete your account and all your data from Settings at any time.

Climbritz is an independent app. It is compatible with Kilter Board hardware and is not affiliated with, endorsed by, or sponsored by Setter Closet or Kilter Board. Kilter Board is a trademark of its respective owner.

## URLs
- Support: https://climbritz.app/privacy  (contact address is on the page)
- Marketing: https://climbritz.app
- Privacy policy: https://climbritz.app/privacy

## Copyright
2026 Daniele Somensi

## App Review notes
Thank you for reviewing Climbritz.

1. No account is required. The app opens directly on the home screen; Discover, AI Create, the hold editor, the Add-On game and the Deadpoint mini-game all work signed out. The app asks to sign in only when the user saves something (a log, a project, a generated problem) or opens a personal page (History, My Problems, Classify, Video Analysis, Settings). A demo account is provided above for those pages.

2. Account deletion (Guideline 5.1.1(v)): sign in, tap the gear icon next to the avatar on the home screen, then "Delete account". It erases the account and all associated data.

3. Bluetooth hardware: the "Connect" card lights up a physical LED climbing board over Bluetooth LE. It cannot be exercised without the hardware; without a board nearby the device picker simply stays empty. Every other feature works without it. Bluetooth is used only for this purpose and only after the user taps Connect.

4. Third-party hardware: Climbritz is an independent companion app that is compatible with Kilter Board LED boards. It is not affiliated with, endorsed by, or sponsored by Setter Closet / Kilter Board, and the app name and metadata do not use the trademark other than to state compatibility. The climb catalogue is community-set problems for that board layout.

5. AI features: AI Create remixes existing problems on our server (no user content is sent to a third party). Video Analysis uploads the user's own video to our server and to Google Gemini for analysis, as described in the privacy policy. There are no purchases, subscriptions or prices anywhere in the app.

6. The Deadpoint mini-game is bundled inside the app (a local HTML file); it downloads no code.

## App Privacy answers (entered, not yet published)
Collected, all linked to the user, none used for tracking:
- Name, Email Address — App Functionality (Clerk account)
- Photos or Videos — App Functionality (video analysis uploads)
- Other User Content — App Functionality (logs, projects, saved problems, hold classifications)
- User ID — App Functionality
- Product Interaction — App Functionality + Analytics (generation log and feedback)

## Submission
Submitted for App Review on 2026-11-29 (iOS app 1.1.0, build 36), automatic release after approval.
- Content rights: "Yes, contains third-party content and I have the necessary rights" (the community climb catalogue).
- App Privacy answers published.
- iPad 13" screenshots are required because the app is installable on iPad: `ipad-13/` (2064×2752).
- Demo account: `appreview1@climbritz.app` (spare: `appreview2@…`). The password in App Store Connect was
  chosen by Daniele and both Clerk accounts were set to it. **Re-running `seed_review_accounts.py` resets the
  accounts to the script's own constants** — update App Store Connect (or re-set the accounts) if you do.
  The accounts are empty: Clerk production refuses `POST /sessions`, so the script cannot seed data there.
