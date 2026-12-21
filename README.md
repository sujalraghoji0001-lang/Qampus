<div align="center">

![Qampus — Live Arcade Quizzes, 12-Type Smart Forms & Verified Voting](docs/assets/qampus-banner.svg)

<br />

<a href="https://qampus-three.vercel.app">
  <img src="https://img.shields.io/badge/Live_Demo-qampus--three.vercel.app-1B4332?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo" />
</a>
<img src="https://img.shields.io/badge/Next.js-16-141C2B?style=for-the-badge&logo=next.js&logoColor=white" alt="Next.js 16" />
<img src="https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" />
<img src="https://img.shields.io/badge/Auth-Google_OAuth_Only-B4831D?style=for-the-badge&logo=google&logoColor=white" alt="Google OAuth Only" />
<img src="https://img.shields.io/badge/Anti--Cheat-Fair--Only_Leaderboard-9B2226?style=for-the-badge" alt="Fair-Only Leaderboard" />

<p>
  <strong>No sign-up needed for participants.</strong><br />
  Just paste a 6-character code to play live quizzes, fill smart forms, or cast verified votes.
</p>

</div>

---

## Architecture Flow

<div align="center">

![Qampus 3-Mode Architecture Flow](docs/assets/qampus-flow.svg)

</div>

---

## Three Interactive Modes

### 1. Live Arcade Quiz (`/arena/[code]`)
- **Synchronized server-authoritative timers** and real-time updates (SSE & dedicated Fastify + Socket.IO server).
- **Isolated per-participant anti-cheat:** When tab switching, blur, fullscreen exit, copy, or print is detected, **only that participant** is affected — everyone else keeps playing undisturbed.
- **Fair-Only Leaderboard:** Public leaderboards and round rankings display **only participants with fair answers and zero integrity flags**. Flagged attempts are isolated in a private host-only review panel.
- **Opt-in Canvas Text Shield** with a self-service plain-text screen-reader toggle for accessibility.
- **Forensic watermark** and privacy veil during active questions.

### 2. Smart Form Filling (`/form/[code]`)
- **All 12 question types** with shared Zod validation (including ReDoS-safe regex guards).
- **Branching FSM**, per-question or all-at-once view modes, auto-grading, analytics summary, and CSV export.
- **Magic-byte verified file uploads** stored outside the web root with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
- **Full WCAG 2.1 AA form semantics** (`htmlFor`/`id`, `<fieldset>`/`<legend>`, `aria-invalid`, `aria-describedby`, `role="alert"`).

### 3. Known & Anonymous Voting (`/poll/[code]`)
- **Instant single-tap live polls** with GPU-composited animated vote bars and one-tap percentage toggles.
- **Known roll-call mode** or **Anonymous double-envelope mode** (separated eligibility roll + Fisher-Yates shuffled ballot flushes + SHA-256 receipts).
- **Ranked-choice IRV tallying** support in the shared package.

---

## Security & Integrity Highlights

- **Host-only Google OAuth** via Better Auth (`socialProviders.google` + `oneTimeToken()`). Demo/bypass login is permanently disabled (`403`), and participants never face a login screen.
- **Server-root host profiles & audit logs** stored outside `public/` and the static web root (`HOST_LOGS_ROOT_DIR`, defaulting to `server-root/host-data`) as `hosts.json` + append-only `host-audit.jsonl` with automatic secret/token redaction.
  - Supports optional forwarding to a dedicated subdomain via `HOST_LOGS_SUBDOMAIN_URL` and `HOST_LOGS_INGEST_TOKEN`.
- **Protected host streams:** `/api/arenas/[code]/stream?role=host` requires a verified Google host session before exposing answer keys or integrity logs.
- **Accessible & reduced-motion friendly:** Skip-to-content link, valid landmarks, WCAG AA contrast tokens (`--accent-brass-text: #8A6312`), 44px minimum touch targets, zero nested `<button>` inside `<a>`, and `prefers-reduced-motion: reduce` support across both app animations and README SVGs.

---

## Monorepo Structure

```text
.
├── apps/
│   ├── web/                # Next.js 16 (App Router, React 19, Tailwind v4, Motion)
│   └── realtime/           # Fastify + Socket.IO authoritative timer/room engine
├── packages/
│   ├── db/                 # Drizzle ORM + PostgreSQL schema & migrations
│   └── shared/             # Zod schemas, validation, branching FSM, IRV & WS contracts
├── docs/
│   ├── assets/             # Animated self-hosted SVG README visuals
│   └── mobile-secure-wrapper.md
└── .env.example
```

---

## Quick Start (Local)

### 1. Install dependencies
```bash
pnpm install
```

### 2. Configure environment variables
Copy `.env.example` to `apps/web/.env.local` and fill in your values:

```env
BETTER_AUTH_URL=http://localhost:3000
BETTER_AUTH_SECRET=<32-byte-hex-secret>
GUEST_SESSION_SECRET=<32-byte-hex-secret>
GOOGLE_CLIENT_ID=<your-client-id>.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=<your-client-secret>
NEXT_PUBLIC_APP_URL=http://localhost:3000
HOST_LOGS_ROOT_DIR=./server-root/host-data
```

In **Google Cloud Console → Google Auth Platform → Clients**, add:
- **Authorized JavaScript origins:** `http://localhost:3000` and `https://qampus-three.vercel.app`
- **Authorized redirect URIs:**
  - `http://localhost:3000/api/auth/callback/google`
  - `https://qampus-three.vercel.app/api/auth/callback/google`

Generate a random secret anytime with:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 3. Run the app
```bash
pnpm dev:web       # Web app on http://localhost:3000
pnpm dev:realtime  # Optional Fastify + Socket.IO engine on http://localhost:4000
```

---

## Scripts & Verification

| Command | Description |
| :--- | :--- |
| `pnpm dev:web` | Start Next.js 16 dev server (Turbopack) |
| `pnpm dev:realtime` | Start Fastify + Socket.IO realtime server |
| `pnpm typecheck` | Type-check all workspace packages |
| `pnpm test` | Run Vitest suites across `shared`, `db`, and `realtime` |
| `pnpm build` | Build all packages and production Next.js bundle |

---

<div align="center">

<sub>Built with care · Hosted on <a href="https://qampus-three.vercel.app">Vercel</a> · Animated SVGs respect <code>prefers-reduced-motion</code></sub>

</div>
