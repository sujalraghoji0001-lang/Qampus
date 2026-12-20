# Master Prompt Contract — Classic Animated Quiz, Form & Voting Platform

This repository implements the three-mode **Classic Editorial Salon / Heritage Academic Ledger** interactive platform specified in `quiz.pdf`.

## Directory Tree
```text
.
├── apps/
│   ├── web/                # Next.js 16 (App Router, React 19, Tailwind v4, Motion)
│   └── realtime/           # Dedicated Fastify + Socket.IO authoritative timer/room server
├── packages/
│   ├── db/                 # Drizzle ORM + PostgreSQL schema & migrations
│   └── shared/             # Shared Zod schemas, validation engine, branching FSM, IRV, Socket.IO contracts
├── docs/
│   └── mobile-secure-wrapper.md
├── .env.example
├── package.json
├── pnpm-workspace.yaml
└── tsconfig.base.json
```

## Non-Negotiable Architecture Rules
1. **Host-only Google OAuth via Better Auth (`socialProviders.google` + `oneTimeToken()` only).** Zero Google login prompts for participants.
2. **Next.js 16 conventions:** `src/proxy.ts` exporting `function proxy` (not `middleware.ts`), server-side `auth.api.getSession({ headers: await headers() })`, and `await` on all dynamic request APIs (`params`, `searchParams`, `cookies()`, `headers()`).
3. **Ephemeral Guest Sessions:** HMAC-SHA256 signed `HttpOnly`, `SameSite=Lax` cookie containing `{ participantId, eventId, displayName, joinedAt }`.
4. **Dedicated Real-Time Engine (`apps/realtime`):** Fastify + Socket.IO with optional Redis adapter interface. Never run Socket.IO inside Next.js Route Handlers.
5. **Mode 1 Timing & Integrity:** 3-ping NTP-like clock sync (lowest-RTT sample), server-authoritative `responseTimeMs`, 150ms grace window, `UNIQUE(sessionId, questionId, participantId)` lock, no answer leakage during `QUESTION_ACTIVE`, layered browser deterrence (Fullscreen, visibility/blur privacy veil, forensic SVG watermark, non-punitive host telemetry, opt-in `<canvas>` anti-DOM shield with Accessible Semantic override, `window.__QUIZ_SECURE_MODE__`).
6. **Mode 2 Google Forms Parity:** All 12 question types in Builder & Runner, shared Zod validation with ReDoS guard, URL-owned branching FSM (`?step=...`) with branch pruning & draft persistence, magic-byte verified unauthenticated file uploads stored outside web root with `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff`, auto/manual grading, analytics & CSV export.
7. **Mode 3 Known vs. Anonymous Voting:** Immutable `KNOWN | ANONYMOUS` lock once status leaves `DRAFT`. Known mode enforces `SERIALIZABLE UNIQUE(eventId, normalizedIdentifier)`. Anonymous mode splits `anonymous_voter_roll` from `anonymous_ballots` via durable `anonymous_ballot_staging` Fisher-Yates batch flushes (batch size 5 and on poll close), UUIDv4 primary keys, zero identity/IP/UA/timestamp columns on `anonymous_ballots`, and SHA-256 post-close receipt verification.
8. **Classic Editorial Design System:** `#FAF8F4` parchment, `#FFFFFF` linen cards, `#D8D1C5` borders, `#141C2B` Oxford ink, `#1B4332` Forest Green, `#B4831D` Brass Gold, `#9B2226` Crimson Wax Seal, `#111622` Dark Mahogany host console toggle, `Fraunces` + `Plus Jakarta Sans` + `JetBrains Mono` (`tabular-nums`), `<MotionConfig reducedMotion="user">`, `LazyMotion` + `m`, 8-state `<ClassicButton>`, and 3 zero-dependency inline SVG/CSS loaders.
