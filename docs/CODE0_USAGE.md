# CodeZero (`Code0`) AI-Assisted Development Log

This document records the **three genuine sessions** executed inside the **CodeZero (`Code0`) VS Code extension** (`OpenRouter - free`) during WorkBoard development, backed by **28 original, SHA-256-verified PNG screenshots** in [`docs/evidence/codezero/`](./evidence/codezero/).

> **Evidence Integrity Note:** All three sessions were executed as **read-only** analysis/review prompts (no source files were modified by CodeZero). CodeZero's static observations are kept **strictly separate** from independently executed automated tests and live checks. Session 2 is a **single combined prompt** covering three review areas (Authentication & Security, Employee & Department Management, and Attendance & Leave Management)—it is recorded accurately as **one combined session**, not three separate prompts.

---

## Status Overview

| Session | Date *(screenshot timestamp)* | Focus | Session Type | CodeZero Metrics *(shown in UI)* | Evidence |
|---|---|---|---|---|---|
| **Session 1** | `2026-12-16` | Repository Architecture & Data-Flow Exploration | Read-only exploration | `12m 42s` · `524k` tokens · `88` tools | [`session-1-architecture-exploration/`](./evidence/codezero/session-1-architecture-exploration/) (`5` PNGs) |
| **Session 2** | `2026-12-17` | Authentication, Employee/Department & Attendance/Leave Review *(combined Activities 1–3)* | Read-only multi-module code review | `10m 41s` · `748k` tokens · `81` tools · `50+` files | [`session-2-auth-workforce-attendance-review/`](./evidence/codezero/session-2-auth-workforce-attendance-review/) (`14` PNGs) |
| **Session 3** | `2026-12-19` | Dynamic User Provisioning & RBAC Verification | Read-only security & feature audit | `6m 33s` · `1.2M` tokens · `67` tools · `12/12` criteria inspected | [`session-3-dynamic-provisioning-rbac-review/`](./evidence/codezero/session-3-dynamic-provisioning-rbac-review/) (`9` PNGs) |

- **Total Documented Sessions:** `3` genuine VS Code CodeZero sessions (`28` unique PNG screenshots; zero duplicates, zero fabricated outputs).
- **Complete Screenshot Folder:** [`docs/evidence/codezero/`](./evidence/codezero/)
- **Note on Timestamps:** Session dates above reflect the actual Windows screenshot capture timestamps (`2026-12-16`, `2026-12-17`, `2026-12-19`). In Session 2's generated footer (`14-activity-summary-and-metrics.png`), the model printed `Date: 2025` inside its text summary; the actual capture timestamp is `2026-12-17`.

---

## Session 1 — Architecture Exploration (`2026-12-16`)

- **Purpose:** Build a verified, read-only mental map of the WorkBoard frontend, backend, middleware, routes, and `/api/health` request flow early in development without changing any files.
- **Evidence Folder:** [`docs/evidence/codezero/session-1-architecture-exploration/`](./evidence/codezero/session-1-architecture-exploration/) (`5` PNGs)
  - `01-prompt-and-start.png` — Prompt submitted (including initial OpenRouter connection warning prior to retry) and start of exploration.
  - `02-file-inspection-progress.png` — Directory listing and file inspection steps.
  - `03-frontend-backend-dataflow.png` — Frontend/backend structure and data-flow breakdown.
  - `04-architecture-summary.png` — `WorkBoard Repository Exploration — Summary`.
  - `05-api-diagram-and-observations.png` — API routes, ASCII data-flow diagram, key observations, and run metrics (`12m 42s · 524k tokens · 88 tools`; `54 of 50 free-model requests used today`).

### Prompt Submitted *(visible verbatim in `01-prompt-and-start.png`)*
> Explore the WorkBoard repository.
>
> Identify the frontend structure, backend structure, database models, API routes and major components.
>
> Explain how these parts connect and how data flows through the application.
>
> Do not modify any files.

### CodeZero's Contribution & Observations *(read-only static output)*
- Mapped the separation between `client/` (Vite + React 18, React Router v7, `apiClient.js`, Tailwind CSS) and `server/` (Express, `server.js`, `app.js`, `routes/index.js`, `health.controller.js`, CORS, rate limiting, `express-mongo-sanitize`, `config/env.js`, `config/db.js`).
- Produced an ASCII data-flow diagram tracing `Frontend (React) -> apiClient (axios) -> /api/* -> Server (Express) -> Middleware -> MongoDB Atlas`.
- Reported accurately that at that early snapshot, `server/models/` only showed `.gitkeep` in its checked view (no explicit model files visible yet in that tree check).
- Minor static-analysis inaccuracy spotted during verification: CodeZero labeled `client/` as `(TypeScript)` in `03-frontend-backend-dataflow.png`, whereas WorkBoard's frontend uses JavaScript/JSX (`.jsx` / `.js`).

### Independent Verification *(performed outside CodeZero)*
- Confirmed full architecture, 11 Mongoose models, and all route/controller/service boundaries directly against the repository in [`docs/ARCHITECTURE.md`](./ARCHITECTURE.md) and [`docs/DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md).
- Confirmed WorkBoard frontend source is React JavaScript/JSX (`client/src/main.jsx`, `client/src/App.jsx`), not TypeScript.
- **Outcome:** Accepted as an early architecture orientation reference; zero code modified by CodeZero.

---

## Session 2 — Authentication, Workforce & Attendance Review (`2026-12-17`)

- **Purpose:** Run a **single combined** read-only code review covering three completed modules:
  - **Activity 1:** Authentication & Role-Based Authorization (Phase 3)
  - **Activity 2:** Employee & Department Management (Phase 4)
  - **Activity 3:** Attendance & Leave Management (Phase 5)
- **Evidence Folder:** [`docs/evidence/codezero/session-2-auth-workforce-attendance-review/`](./evidence/codezero/session-2-auth-workforce-attendance-review/) (`14` PNGs)
  - Prompts & inspection: `01-prompt-auth-security-scope.png`, `02-prompt-workforce-attendance-scope.png`, `03-prompt-report-structure.png`, `04-backend-file-inspection.png`, `05-frontend-file-inspection.png`
  - Activity 1 (Auth & Security): `06-activity1-auth-files-inspected.png`, `07-activity1-auth-controls-and-findings.png`
  - Activity 2 (Employee & Department): `08-activity2-employee-dept-inspection.png`, `09-activity2-findings-and-recommendations.png`
  - Activity 3 (Attendance & Leave): `10-activity3-attendance-leave-inspection.png`, `11-activity3-recommendations-and-strengths.png`
  - Summary & metrics: `12-overall-assessment-and-priorities.png`, `13-verification-commands-and-log-start.png`, `14-activity-summary-and-metrics.png` (`10m 41s · 748k tokens · 81 tools · 50+ files`; `42 of 50 free-model requests used today`).

### Prompt Submitted *(visible verbatim excerpts from `01`–`03`; middle sections scrolled between captures)*
> `# WorkBoard — Comprehensive AI-Assisted Code Review (Activities 1–3)`
>
> I am developing WorkBoard, a MERN-based Employee and Project Management Platform for my Figga Labs Software Developer Intern assessment.
>
> I need a comprehensive, independent code review covering three development activities:
> - Activity 1: Authentication & Role-Based Authorization (Phase 3)
> - Activity 2: Employee & Department Management (Phase 4)
> - Activity 3: Attendance & Leave Management (Phase 5)
>
> IMPORTANT: Perform a genuine review of the existing repository. Do not assume functionality exists without inspecting the implementation.

*(The prompt also listed specific files to inspect and review criteria across all three activities—partially captured in `01-prompt-auth-security-scope.png` and `02-prompt-workforce-attendance-scope.png`—and requested a 6-section final report in `03-prompt-report-structure.png` covering Findings with Severity, Overall Assessment, Independent Verification Plan, and Code0 Activity Documentation.)*

### CodeZero's Contribution & Static Findings *(not test executions)*
CodeZero inspected `50+` files across backend, frontend, tests, and config and reported *"Pass with improvements needed"* across all three reviewed areas:

- **Activity 1 — Authentication & Security (`07-activity1-auth-controls-and-findings.png`):**
  - Confirmed controls: `bcryptjs` (`12` rounds, `10` in test), HS256 JWT with `tokenVersion` revocation, `HttpOnly` auth cookie, timing-safe double-submit CSRF (`X-CSRF-Token`), `/auth/me` session restoration, inactive-account blocking (`403 ACCOUNT_INACTIVE`), closed registration, rate limiting, and `express-validator`.
  - Findings cited: `A1-1` no refresh token / silent re-auth *(Medium)*; `A1-2` CSRF cookie readable by JS by design *(Low)*; `A1-3` no password history/rotation policy *(Low)*; `A1-4` `env.js:36` defaults `COOKIE_SAME_SITE=lax` *(Low — note: `render.yaml` explicitly sets `none` in production)*; `A1-5` no progressive lockout/CAPTCHA beyond rate limit *(Low)*; `A1-6` CSRF token stored in memory only *(Low — falls back to reading `wb_csrf_token` cookie in `apiClient.js`)*. *(Row `A1-7` was partially truncated in the capture.)*
- **Activity 2 — Employee & Department Management (`09-activity2-findings-and-recommendations.png`):**
  - Confirmed controls: transactional `User + Employee` creation, `name`/`email` sync on `updateEmployee`, atomic `isActive` + `tokenVersion` toggle, department deletion/deactivation guards, cycle detection in `validateReportingManagerRef`, and role-based field projection.
  - Findings cited: `A2-1` partial unique index note on `User.employee` *(Low)*; `A2-2` no reverse sync if `User.email` changed directly *(Medium)*; `A2-3` department head not restricted to same department *(Low)*; `A2-4` circular manager check is per-request, not bulk *(Medium)*; `A2-5` no dedicated Employee/Department mutation audit trail *(Low)*; `A2-6` undebounced search on `EmployeesPage` / `DepartmentsPage` *(Low — **subsequently addressed** with debounced search & single-request filter resets)*; `A2-7` `updateEmployee` service check on `employmentStatus` *(Low)*; `A2-8` additional edge-case tests *(Medium)*.
- **Activity 3 — Attendance & Leave Management (`10`–`12`, `14`):**
  - Confirmed controls: server-derived `Asia/Kolkata` `workDate` and `09:30` IST cutoff, UTC midnight rollover handling, unique `{ employee, workDate }` duplicate prevention, overlap and quota checks, and transactional `reviewLeaveRequest`.
  - Visible findings: `A3-1` `HALF_DAY` status defined but not auto-computed *(Medium)*; `A3-2` concurrent leave approval race condition *(Medium)*; `A3-3` no max consecutive days per leave type *(Low)*; `A3-7` frontend optimistic-lock UX on concurrent `409` *(Low)*; `A3-8` additional edge-case tests *(Medium)*. *(Rows `A3-4`–`A3-6` scrolled above the visible viewport.)*
- **Prioritized Risks & Verification Plan:** Flagged refresh tokens, half-day attendance logic, concurrent leave approvals, audit logging, and debounced filters (`12-overall-assessment-and-priorities.png`), plus concrete verification commands (`13-verification-commands-and-log-start.png`).

### Independent Verification *(performed outside CodeZero)*
- **Did not treat CodeZero's report as test proof.** Independently checked real repo config and later fixes:
  - Verified `render.yaml` explicitly sets `COOKIE_SAME_SITE=none` in production (qualifying `A1-4`).
  - Verified later performance and audit updates added debounced search/filter resets (addressing `A2-6`), hardened `leave.service.js` soft-deleted employee review guards, and updated `Attendance.model.js` index to `{ workDate: -1, checkInAt: -1, _id: 1 }`.
  - Executed real automated suites locally after final changes:
    - `npm --prefix client test` → **`9/9` files, `42/42` tests passed** (`2.80s`).
    - `npm --prefix client run build` → **`2310` modules, `4.28s`, `0` warnings**.
    - `npm --prefix server test` (against `workboard_test`) → **`13/13` suites, `95/95` tests passed** (`83.635s`, exit `0`).
  - Verified live endpoints separately: `GET https://workboard-api-8lha.onrender.com/api/health` → `HTTP 200` (`database.status: "connected"`, `replicaSet: true`), and CORS preflight `OPTIONS /api/auth/login` → `HTTP 204` for `https://workboard-brown.vercel.app` / `HTTP 403` for disallowed origins.
- **Outcome:** Accepted as a prioritized review checklist; deferred items (`refresh tokens`, `half-day logic`, `audit trail`, `progressive lockout`) are transparently documented under **Future Enhancements** in [`README.md`](../README.md).

---

## Session 3 — Dynamic User Provisioning & RBAC Review (`2026-12-19`)

- **Purpose:** Verify the 12 functional and security requirements of the Dynamic User Provisioning and RBAC workflow before final deployment.
- **Evidence Folder:** [`docs/evidence/codezero/session-3-dynamic-provisioning-rbac-review/`](./evidence/codezero/session-3-dynamic-provisioning-rbac-review/) (`9` PNGs)
  - Prompts & inspection: `01-prompt-scope-and-criteria.png`, `02-prompt-rules-and-report-format.png`, `03-repository-inspection-steps.png`
  - Files & 12-point verification: `04-backend-files-inspected.png`, `05-frontend-files-and-12-point-checklist.png`
  - Bugs, risks, manual checks & learnings: `06-bugs-risks-and-test-status.png`, `07-manual-verification-steps.png`, `08-admin-safeguards-and-learnings.png`, `09-areas-for-improvement-and-metrics.png` (`6m 33s · 1.2M tokens · 67 tools`; `54 of 50 free-model requests used today`).

### Prompt Submitted *(visible verbatim in `01`–`02`)*
> I am developing WorkBoard, a MERN-based Employee and Project Management Platform for my Figga Labs Software Developer Intern assessment.
>
> Perform a comprehensive review and verification of the Dynamic User Provisioning and Role-Based Access Control functionality.
>
> Scope: `User.model.js`, `Employee.model.js`, `auth.service.js`, `employee.service.js`, auth/employee controllers, routes, validators, `UsersPage.jsx`, `EmployeesPage.jsx`, `AuthContext`, `ProtectedRoute`, password hashing and first-login password-change enforcement, and related backend/frontend tests.
>
> Verify 12 requirements (Admin/HR/Manager creation rules, safe employee ID generation, atomic `User + Employee` creation, hashed temporary passwords never exposed, forced first-login password change, protected Admin safeguards, inactive/deleted login blocks, backend-enforced RBAC, duplicate email/ID handling, validation & errors). Do not modify any files, do not expose secrets, distinguish confirmed defects from potential risks, and do not invent test results.

### CodeZero's Contribution & Static Findings *(not test executions)*
- Marked **12 / 12** provisioning and RBAC verification criteria as passing static code inspection with file and line citations (`05-frontend-files-and-12-point-checklist.png`).
- Flagged **4 medium/low bugs/improvement areas** (`06-bugs-risks-and-test-status.png`, `09-areas-for-improvement-and-metrics.png`):
  1. No explicit `password` validator on `createEmployee` role field for Manager actors *(Medium — `employee.validator.js:81-87`)*.
  2. `mustChangePassword` parameter accepted as `false` in `provisionUserAccount` Admin calls *(Low — `auth.service.js:386-400`)*.
  3. `reportingManager` on `User` model not synced when `Employee.reportingManager` changes *(Low — `employee.service.js:731-738`)*.
  4. Non-atomic check-then-return race window inside `generateNextEmployeeId` *(Medium — `employee.service.js:49-59`)*.
- **Honest Test Execution Reporting (`06-bugs-risks-and-test-status.png`):** CodeZero explicitly reported **Could not run** for `auth.service.test.js`, `auth.integration.test.js`, and `e2e-security.integration.test.js` because the `jest` binary was not accessible at the path it checked inside its tool environment, and **Not attempted** for client Vitest tests. It provided step-by-step manual verification scenarios instead (`07`–`08`).

### Independent Verification *(performed outside CodeZero)*
- Ran the full backend and frontend suites directly from the workspace against isolated `workboard_test` (not `workboard_prod`):
  - `npm --prefix server test` → **`13/13` suites, `95/95` tests passed** (`83.635s`, exit `0`), including `auth.service.test.js`, `auth.integration.test.js`, and `e2e-security.integration.test.js`.
  - `npm --prefix client test` → **`9/9` files, `42/42` tests passed** (`2.80s`).
  - `npm --prefix client run build` → **`2310` modules, `4.28s`, `0` warnings**.
- Confirmed commit `2e7a7fe` deployed cleanly on Render (`https://workboard-api-8lha.onrender.com`) and Vercel (`https://workboard-brown.vercel.app`), with unauthenticated `/api/auth/me` returning `401 UNAUTHORIZED` and empty `/api/auth/login` returning `400 VALIDATION_ERROR`. Authenticated production login/cookie round-trip remains a manual developer check (no production credentials stored or guessed).
- **Outcome:** Accepted as a read-only security audit; confirmed the 4 noted items are medium/low hardening opportunities rather than broken security guarantees.

---

## Development Experience & Key Learnings

- **Where CodeZero Helped Most:**
  - Accelerating structured architectural onboarding (Session 1) and generating systematic, line-referenced audit checklists across 50+ files (Sessions 2 and 3).
  - Surfacing realistic defense-in-depth improvements (e.g., atomic counter-based employee ID generation, debounced frontend filter inputs, concurrent leave-review locking UX, and mutation audit trails).
  - Reinforcing clean WorkBoard design patterns worth replicating: pre-generated `ObjectId`s for atomic `User + Employee` creation inside `runInTransaction`, `tokenVersion` revocation across privileged mutations, dummy `bcrypt.compare` timing protection, and schema-level `toJSON` secret stripping.
- **Practical Limitations Observed (Why Human Verification Matters):**
  - Static AI analysis can misstate details (Session 1 called the JS/JSX client "TypeScript"; Session 2 printed `Date: 2025` in its footer; Session 2 flagged the `env.js` `lax` default without reading `render.yaml`'s production `none` override).
  - Environment constraints prevented CodeZero from executing Jest in Session 3 (`Could not run`), proving AI review output must **never** replace running the real test suite locally.
  - Free-tier usage limits (`OpenRouter - free`) were tight (`42`–`54` of `50` daily requests reported across turns with heavy tool usage), encouraging concise, focused review prompts.
- **Takeaway:** Treating CodeZero as an independent, read-only code reviewer—and verifying every observation against real source code, automated tests (`95/95` backend, `42/42` frontend), and live endpoints—produced reliable engineering outcomes with zero fabricated evidence.
