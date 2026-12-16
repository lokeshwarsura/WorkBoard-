# WorkBoard Phase Verification Ledger

This document records verified test executions, build outputs, live environment checks, and remaining manual items across project phases.

---

## Phase 1 — Requirements, Architecture & Database Design
- **Status:** Completed & Approved
- **Artifacts:** Engineering plan covering functional/non-functional requirements, layered MERN architecture, 11 MongoDB schemas and indexes, RBAC matrix, REST API specification, frontend layout/routes, 11-phase roadmap, and 72-hour MVP scope.
- **Confirmed Product Decisions:**
  - Public self-registration disabled; only `Admin` and `HR` provision accounts (defaulting to `employee`).
  - Company timezone: `Asia/Kolkata`; late cutoff: `09:30`.
  - MVP leave tracking without annual balance quotas; `Manager` approvals restricted to direct reports.
  - Employees may transition assigned tasks across `todo -> in_progress -> in_review`; only `Manager`/`Admin` mark `done`.

---

## Phase 2 — Project Setup & Foundation
- **Status:** Completed, Verified & Pushed (`748b5c4` on `main`)
- **Verified Checks:**
  - Modular Express 4 backend + React/Vite/Tailwind CSS frontend foundation.
  - Security stack: `helmet`, credentialed `cors`, `express-rate-limit`, `express-mongo-sanitize`, centralized error handler, secret-redacting logger.
  - Windows `&`-safe npm execution (`node ./node_modules/...`) and explicit Tailwind/PostCSS config paths.
  - Phase 2 Jest tests (`6/6` passed) and Vite production build verified.
  - Live MongoDB Atlas (`workboard` database, `replicaSet: true`) verified via `GET /api/health` (`HTTP 200`, `database.status: "connected"`) plus non-mutating ACID transaction readiness (`mongoose.startSession()` + `startTransaction()` + `abortTransaction()`).

---

## Phase 3 — Authentication & Role-Based Authorization

### Backend & Security Verification
- **Token & CSRF Strategy:**
  - JWT access tokens stored exclusively in `HttpOnly` cookie (`wb_access_token`, `SameSite=lax`, `Secure=true` in production) — never stored in `localStorage` or returned in JSON response bodies.
  - Double-submit CSRF protection (`wb_csrf_token` cookie paired with `X-CSRF-Token` header verified via constant-time `crypto.timingSafeEqual`) on state-changing cookie-authenticated requests.
  - Server-side session revocation via `tokenVersion` incremented on logout, role updates, and account deactivation, plus `passwordChangedAt` check.
- **Database & Demo Seed:**
  - `npm --prefix server run seed` verified against MongoDB Atlas `workboard` (`admin@workboard.io`, `hr@workboard.io`, `manager@workboard.io`, `employee@workboard.io`).
- **Automated Backend Tests (`npm --prefix server test`):**
  - `tests/phase2.test.js` (`6` tests): Passed (health, 404/400 middleware, `Asia/Kolkata` timezone & `09:30` cutoff).
  - `tests/auth.service.test.js` (`14` tests): Passed (`User` schema normalization/indexes/`select: false`/`toJSON`, `bcryptjs`, JWT/CSRF utilities, auth service flows, privilege escalation guards, logger secret redaction).
  - `tests/auth.integration.test.js` (`11` tests against isolated MongoDB Atlas `workboard_test` database): Passed (login, invalid/unknown/missing credentials, invalid/expired tokens, unauthenticated access, session restoration, inactive account + deactivation, CSRF validation + logout session revocation, disabled `/register` `404`, Admin/HR/Manager/Employee RBAC, resource-level self-or-privileged guard, HR escalation rejection, `passwordHash` omission).
  - **Total Backend Suite:** `3/3` suites, `31/31` tests passed.
- **Live Full-Stack Proxy Smoke Check (`http://localhost:5173/api` -> `http://localhost:5000/api` -> Atlas):**
  - Verified live HTTP requests through Vite proxy for unauthenticated `GET /api/auth/me` (`401`), invalid login (`401`), and all 4 seeded accounts (`admin`, `hr`, `manager`, `employee`) covering login (`200`, `HttpOnly` cookie, no `passwordHash`), `/me` (`200`), `/users` (`200` for Admin/HR, `403` for Manager/Employee), `POST /api/auth/logout` with CSRF (`200`), and post-logout replay (`401`).
  - Inspected Express server logs: zero plaintext passwords, passwordHashes, JWTs, or secrets logged.

### Frontend & Browser Verification
- **Production Build (`npm --prefix client run build`):** Passed (`1664` modules built in `2.24s`; `dist/index.html`, `17.09 kB` CSS, `290.91 kB` JS).
- **Automated Frontend UI Tests (`npm --prefix client test`):** `1/1` suite, `5/5` tests passed (`src/tests/auth.ui.test.jsx` via Vitest + React Testing Library: unauthenticated redirect to `/login`, form validation & invalid error alert + clean login with `0` `localStorage` entries, `/auth/me` session restoration + logout, `Manager` `/users` `403` guard & sidebar links, `Employee` `/reports` `403` guard & sidebar links).
- **Live Chrome DevTools Verification:** Blocked in automated subagent run because Chrome remote debugging (`DevToolsActivePort`) was not active on the host machine; manual walkthrough steps are documented for user verification in Chrome.

### Code0 Verification Status
- **Status:** Pending manual execution by developer in VS Code using the Phase 3 review prompt in `docs/CODE0_USAGE.md`.
