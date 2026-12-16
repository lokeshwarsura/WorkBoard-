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
- **Status:** Pending manual execution by developer in VS Code using the Phase 3 & Phase 4 review prompts in `docs/CODE0_USAGE.md`.

---

## Phase 4 — Employee & Department Management

### 1. Previous Phase Verification
- Verified clean `main` synchronized with `origin/main` at `434536a` prior to Phase 4 coding.
- Verified Phase 2 & Phase 3 backend (`31/31`), frontend (`5/5`), Vite build (`2.26 s`), Atlas `GET /api/health` (`HTTP 200`, `replicaSet: true`), `.gitignore` protections, and dev-only seed safety.

### 2. Models & Database Relationships
- **Department Model (`server/models/Department.model.js`):** `name` (case-insensitive unique collation index), `code` (uppercase unique), `description`, `departmentHead` (ref `Employee`), `isActive`, `timestamps`.
- **Employee Model (`server/models/Employee.model.js`):** `employeeId` (uppercase unique), `user` (1:1 unique ref `User`), `firstName`, `lastName`, `email` (unique lowercase), `phone`, `profileImage`, `department` (ref `Department`), `designation`, `employmentType`, `joiningDate`, `reportingManager` (ref `Employee`, self-manager & cycle validation), `employmentStatus`, `workloadLimit`, `address`, `timestamps`, text search & compound indexes.
- **User Model Upgrade (`server/models/User.model.js`):** Replaced `sparse: true` on `employee` index with `partialFilterExpression: { employee: { $type: 'objectId' } }` so multiple users with `employee: null` never collide while enforcing strict 1:1 linkage once assigned.

### 3. APIs & Role-Based Permissions
- **Transactions (`server/utils/transaction.utils.js`):** `createEmployee`, `updateEmployee`, `updateEmployeeStatus`, and `deleteEmployee` run inside `mongoose.startSession()` + `session.withTransaction(...)` on MongoDB Atlas replica set so `User` and `Employee` stay strictly consistent.
- **Department APIs (`/api/departments`):** `GET /`, `GET /:id`, `POST /` (Admin), `PATCH /:id` (Admin full / HR metadata), `PATCH /:id/status` (Admin, blocks active employee deactivation `409`), `DELETE /:id` (Admin, blocks non-empty department deletion `409`).
- **Employee APIs (`/api/employees`):** `GET /` (search, dept/status/type/scope filters, sort, pagination), `GET /me`, `GET /:id`, `POST /` (Admin/HR, defaults strictly to `employee` role), `PATCH /:id` (Admin/HR, syncs User name/email, blocks role/password edits `403` and reporting cycles `400`), `PATCH /:id/status` (Admin/HR, syncs `User.isActive` + revokes `tokenVersion`, blocks HR touching Admin), `DELETE /:id` (Admin, blocks heads/managers with direct reports `409`).
- **Field Scoping:** `Admin`/`HR`/`self`/direct-report `Manager` see full details (`phone`, `address`); peer `Employee` directory omits personal `phone` and `address`.

### 4. Frontend Screens Implemented
- `EmployeesPage` (`/employees`), `EmployeeDetailPage` (`/employees/:id`), `EmployeeFormModal`, `ProfilePage` (`/profile`, linked Employee view), `DepartmentsPage` (`/departments`), `DepartmentDetailPage` (`/departments/:id`), `DepartmentFormModal`, `ConfirmModal`, `useDebounce`.

### 5. Verification Results (Phase 4)
- **Backend Tests (`npm --prefix server test`):** `4/4` suites, `40/40` tests passed (`tests/phase2.test.js` `6`, `tests/auth.service.test.js` `14`, `tests/auth.integration.test.js` `11`, `tests/department-employee.integration.test.js` `9` against isolated `workboard_test` database).
- **Frontend Tests (`npm --prefix client test`):** `2/2` files, `9/9` tests passed (`auth.ui.test.jsx` `5`, `workforce.ui.test.jsx` `4`).
- **Frontend Production Build (`npm --prefix client run build`):** Passed (`1675` modules built).
- **Live Vite-Proxied API Verification (`http://localhost:5173/api` -> `http://localhost:5000/api` -> Atlas `workboard`):** Verified `GET /api/departments` (`200`, `ENG:3`, `HR:1`, `PROD:0`), `GET /api/employees?search=Ananya` (`200`), `GET /api/employees/me` (`accessScope: "self"`), peer view (`accessScope: "directory"`, `phone` omitted), Employee `POST /api/departments` (`403`), and Manager `?scope=team` (`1` direct report with `accessScope: "direct_report"`). Server logs confirmed `0` leaked credentials or hashes.

### 6. Pending Manual Actions & Known Limitations
- **Pending Manual Action — Code0 VS Code Activities #1 & #2:** Ready prompts are prepared in `docs/CODE0_USAGE.md` for developer execution in VS Code.
- **Pending Optional Manual Action — Live Chrome UI Walkthrough:** Start backend & frontend and inspect `/employees`, `/departments`, and role restrictions in Chrome DevTools (`DevToolsActivePort` was unavailable for automated browser subagent).
- **Phase Scope Boundaries:** Attendance, Leave Management, Projects, Tasks, Kanban, and Analytics remain scoped placeholders for Phases 5–8.
