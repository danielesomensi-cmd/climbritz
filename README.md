# Climbritz — AI Climbing Companion for Kilter Board

> Last updated: 2026-11-30

AI climbing companion for Kilter Board — search 204,559 climbs (Kilter Original 12x12), generate new problems with AI and rate them, light them up on your board via Bluetooth, log your sends, play the Add-On party game on the board LEDs and the Deadpoint mini-game (Discovery, free — no account needed until you save something) + video technique analysis powered by Gemini 2.5 Flash (Coach, planned at €7.99/month; no payment exists in the app yet).

## Quick Start

### Backend
```bash
cd backend
python3.11 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env  # then edit with GEMINI_API_KEY + CLERK_JWKS_URL/CLERK_SECRET_KEY/CLERK_PUBLISHABLE_KEY (from your Clerk dashboard)
alembic upgrade head
uvicorn app.main:app --reload --port 8001
```

### Frontend
```bash
npm install
cp .env.example .env.local  # then set NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY from your Clerk dashboard
npm run dev  # http://localhost:3000
```

### Tests
```bash
cd backend && pytest -v
npm test               # frontend (Jest)
```

## Tech Stack
- **Frontend:** Next.js 14 (static export) + TypeScript + Tailwind CSS + shadcn/ui
- **Mobile:** Capacitor (iOS + Android) wrapping the static export
- **Backend:** Python 3.11 + FastAPI + SQLAlchemy + Alembic
- **AI:** Gemini 2.5 Flash (File API, google.genai SDK)
- **Auth:** Clerk (hosted sign-in / sign-up)
- **DB:** SQLite in dev and in production (Railway volume); PostgreSQL planned
- **Climb data:** board-only Kilter DB (Original 12x12 with kickboard, 204,559 climbs, ~62 MB, gitignored), built with `backend/scripts/build_board_db.py`

## Deployment
- **Backend:** Railway (FastAPI + SQLite on the persistent volume `/data/climbritz`, auto-migrates on deploy)
- **Frontend:** Vercel — climbritz.app
- **CI:** Alembic migrations run automatically via `startCommand` in `backend/railway.toml`
- **Climb DB refresh:** rebuild with `build_board_db.py`, then `POST /api/admin/upload-db`. The BoardLib re-download in the `startCommand` and `POST /api/admin/sync-db` are dead paths (the Aurora API shut down in March 2026).
- **Mobile:** iOS through App Store Connect (TestFlight + App Store), Android through Play Console closed testing. Current release state: `PROJECT_STATUS.md`.

## API Endpoints

Core endpoints: videos (upload/list/get/delete), climbs (search/detail/stats/generate + generation feedback), my-climbs, logs, user-climbs, stats, coach, classifications, users (delete account), holds (board-image/hold-image), admin (upload-db, recent-users; `sync-db` is a dead path), webhooks (Clerk). Auth is owned by Clerk (hosted sign-in/sign-up); backend verifies Clerk JWTs via JWKS.

See `CLAUDE.md` for the complete API surface with parameters and response codes.

## Repo
https://github.com/danielesomensi-cmd/climbritz
