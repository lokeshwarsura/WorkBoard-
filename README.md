# WorkBoard – Employee & Project Management Platform

**People. Projects. Productivity.**

WorkBoard is an integrated enterprise MERN stack platform combining **WorkEase** (workforce, departments, attendance, leave management, availability) and **TeamBoard** (projects, memberships, tasks, Kanban board, activity tracking) into one unified application.

---

## Key Differentiators & Implemented Features

- **Secure Cookie-Based Authentication & RBAC (Phase 3):**
  - JWT access tokens stored strictly in **`HttpOnly` cookies** (`SameSite=lax`, `Secure` in production) — never exposed in JSON payloads or `localStorage`.
  - **Double-submit CSRF protection** (`wb_csrf_token` + `X-CSRF-Token` validated via `crypto.timingSafeEqual`).
  - **Server-side session revocation** via `User.tokenVersion` on logout, role updates, and account deactivation.
  - **Strict Role-Based & Resource-Level Authorization:** Backend enforcement across `Admin`, `HR`, `Manager`, and `Employee` roles, plus self-or-privileged resource ownership checks and privilege escalation prevention.
  - **Controlled Onboarding:** Public self-registration is disabled; only `Admin` and `HR` can provision new user accounts (defaulting to `Employee`).
- **Employee & Department Management (Phase 4):**
  - Transactional onboarding (`POST /api/employees`) creating `User` (defaulting to `Employee` role) and `Employee` atomically using MongoDB replica-set ACID transactions so partial records cannot persist.
  - Complete Employee Directory (`/employees`), Profile Details (`/employees/:id`, `/profile`), Add/Edit modal, status syncing (`active`/`inactive`/`terminated` revoking linked `User` sessions), and safe deletion blocking heads/managers with direct reports.
  - Department Directory (`/departments`), Details (`/departments/:id`), case-insensitive unique department names, aggregated active/total employee headcounts, and safe deletion/deactivation protection when employees are assigned.
  - Role-scoped field projection (`Admin`/`HR`/self/direct-report Manager see full contact & address fields; peer Employee directory hides personal phone & address).
- **Attendance & Leave Management (Phase 5):**
  - **Server-Derived Timezone Attendance (`/attendance`):** One attendance record per employee per `workDate` (`{ employee, workDate }` unique index) calculated strictly on the backend in `COMPANY_TIMEZONE` (`Asia/Kolkata`) with `ATTENDANCE_LATE_CUTOFF` (`09:30` -> `present` at or before `09:30`, `late` after `09:30`), transactional check-in/check-out guards, work-duration computation (`workDurationMinutes`), and role-scoped history (`Admin`/`HR` org-wide, `Manager` direct reports, `Employee` self).
  - **Transactional Leave Management (`/leaves`):** Supports `annual` (18d), `sick` (10d), `casual` (8d), and uncapped `unpaid`/`other` requests with calendar-day computation, year-to-date balance tracking (`allocated`, `used`, `pending`, `remaining`), overlapping pending/approved date protection inside MongoDB ACID transactions, reporting-line approval rules (`Admin`/`HR` org-wide excluding self, `Manager` direct reports only, blocking self-approvals), and owner-only cancellation of pending requests.
- **Project, Membership, Task & Kanban Management (Phase 6):**
  - **Projects & Teams (`/projects`, `/projects/my`, `/projects/:id`):** Unique `projectCode`, active department/owner validation, automatic owner `lead` membership inside MongoDB transactions, validated status transitions (`planning`, `active`, `on_hold`, `completed`, `cancelled`), member addition/removal guards (protecting leads and members with open tasks), safe deletion when empty, and chronological `ActivityLog` history.
  - **Tasks, Kanban & Unified Availability (`/tasks`, `/kanban`):** Enforces active project membership on task assignment, employee `workloadLimit` checks (`409 WORKLOAD_LIMIT_EXCEEDED`), non-blocking approved leave-conflict warnings (`LEAVE_CONFLICT`) when due dates overlap approved leaves, role-based Kanban transitions (`Employee` assigned tasks through `todo → in_progress → in_review`; `Manager`/`Admin` mark `done` setting `completedAt` and recalculating project progress %), and task comments + activity feeds.
- **Role-Based Dashboards & Analytics (Phase 7):**
  - Role-scoped `/dashboard` (`organization` for `Admin`/`HR`, `team` for `Manager` direct reports & projects, `personal` for `Employee`) powered by MongoDB aggregation pipelines in `Asia/Kolkata`.
  - Interactive **Recharts** analytics & reports (`/reports`, `Admin`/`HR`/`Manager` only) with `YYYY-MM-DD` date-range filtering up to `366` days.
- **Account Settings, In-App Notifications & Polish (Phase 8):**
  - **Self-Service Account Settings (`/settings`):** Atomic personal profile updates across `User`/`Employee` blocking privileged field tampering (`403 PRIVILEGE_ESCALATION`), plus bcrypt password rotation that increments `User.tokenVersion` to immediately revoke prior/other sessions.
  - **In-App Notifications (`NotificationBell` & `/api/notifications`):** Event-driven notifications for leave submissions/approvals/rejections, task assignments & milestone status changes, and project membership/updates with ownership isolation, duplicate suppression, non-blocking error handling, mark-read/read-all, deletion, and entity deep links.
  - **Performance Optimization:** Route-level `React.lazy` + `<Suspense>` splitting and Rollup `manualChunks` (`vendor-react`, `vendor-recharts`, `vendor-d3`, `vendor-icons`, `vendor-http`), cutting the initial JS entry bundle from `1,002.35 kB` to `33.57 kB`.

---

## Authentication & System Architecture

```text
Browser (React + Vite)
  ├── AuthContext restores session via GET /api/auth/me (HttpOnly cookie)
  ├── Axios attaches X-CSRF-Token on POST/PUT/PATCH/DELETE (no JWT in localStorage)
  └── ProtectedRoute + RoleRoute guard UI views (mirrored by backend RBAC)
        │
        ▼ (Vite /api proxy or CORS withCredentials)
Express 4 API (server/)
  ├── Security Middleware: Helmet, CORS, Rate Limiters, express-mongo-sanitize, cookie-parser
  ├── Auth & RBAC Middleware: authenticate -> csrfProtection -> authorizeRoles / authorizeSelfOrRoles
  ├── Validation: express-validator + centralized error normalization
  ├── Service Layer: bcryptjs hashing, timing-safe auth, privilege escalation guards
  └── Mongoose Models -> MongoDB Atlas Replica Set (workboard / isolated workboard_test)
```

---

## Technology Stack

- **Frontend:** React.js 18, Vite 7, JavaScript, Tailwind CSS 3, React Router DOM 7, Axios, Lucide React, Recharts
- **Backend:** Node.js, Express.js 4, Mongoose ODM 8, JSON Web Tokens (`jsonwebtoken`), `bcryptjs`, `cookie-parser`, Helmet, CORS, Express Rate Limit, Express Validator, `express-mongo-sanitize`
- **Database:** MongoDB Atlas (replica set enabled)
- **Testing:** Jest, Supertest, Vitest, React Testing Library

---

## Project Structure

```text
WorkBoard/
├── client/          # React + Vite + Tailwind CSS frontend
├── server/          # Express + Mongoose modular backend
├── docs/            # Verification ledger, API docs, Code0 log, screenshots
├── .env.example     # Environment variable template
└── README.md
```

---

## Local Setup & Running Instructions

### 1. Prerequisites
- Node.js `v18+` (verified locally on `v24.15.0`)
- MongoDB Atlas cluster URI (replica set enabled)

### 2. Backend Setup (`server/`)
```bash
cd server
cp .env.example .env
```
Configure `server/.env`:
- `NODE_ENV=development`
- `PORT=5000`
- `CLIENT_URL=http://localhost:5173`
- `MONGO_URI=` your MongoDB Atlas URI ending with `/workboard`
- `MONGO_TEST_URI=` *(optional; test runner defaults safely to isolated `*_test` database)*
- `JWT_SECRET=` strong random secret (`32+` characters)
- `JWT_EXPIRES_IN=1d` *(or `7d`)*
- `COMPANY_TIMEZONE=Asia/Kolkata`
- `ATTENDANCE_LATE_CUTOFF=09:30`

Install dependencies, seed demo users, and run backend:
```bash
npm install
npm run seed
npm run dev
```

### 3. Frontend Setup (`client/`)
```bash
cd client
cp .env.example .env
npm install
npm run dev
```
Open `http://localhost:5173` in Chrome.

---

## Demo Accounts (Local Development Only)

After running `npm --prefix server run seed` (blocked automatically in `production` mode), the following accounts are available in development:

| Role | Email | Default Dev Password |
| :--- | :--- | :--- |
| **Admin** | `admin@workboard.io` | `WorkBoard@123` *(or `SEED_DEMO_PASSWORD`)* |
| **HR** | `hr@workboard.io` | `WorkBoard@123` *(or `SEED_DEMO_PASSWORD`)* |
| **Manager** | `manager@workboard.io` | `WorkBoard@123` *(or `SEED_DEMO_PASSWORD`)* |
| **Employee** | `employee@workboard.io` | `WorkBoard@123` *(or `SEED_DEMO_PASSWORD`)* |

---

## Running Tests & Production Build

- **Backend unit & isolated-DB integration tests:**
  ```bash
  npm --prefix server test
  ```
- **Frontend UI & route guard tests:**
  ```bash
  npm --prefix client test
  ```
- **Frontend production build:**
  ```bash
  npm --prefix client run build
  ```

---

## Implementation Progress

- [x] **Phase 1:** Requirements, Architecture, Database Schema & RBAC Plan
- [x] **Phase 2:** Project Setup & Backend/Frontend Foundation
- [x] **Phase 3:** Authentication & Role-Based Authorization
- [x] **Phase 4:** Employee & Department Management
- [x] **Phase 5:** Attendance & Leave Management
- [x] **Phase 6:** Project, Membership, Task & Kanban Management
- [x] **Phase 7:** Role-Based Dashboards & Analytics (Recharts + Aggregation Pipelines)
- [x] **Phase 8:** Final Integration, Notifications, Account Settings & Application Polish
- [x] **Phase 9:** End-to-End QA, Bug Fixes, Security Regression & Live Chrome Verification *(Desktop/Tablet/Mobile Chrome QA + 17 screenshots completed)*

---

## Code0 AI-Assisted Development & Known Limitations

- **Code0 (CodeZero) Status:** Awaiting manual developer review runs in the Code0 VS Code extension (`0 / 3–5` completed); suggested Phase 3 through Phase 8 review prompts (`Activities #1–#6`) and logs are prepared in [docs/CODE0_USAGE.md](docs/CODE0_USAGE.md).
- **Known Current Limitations (Phase 9 Verified Scope):**
  - Password reset / forgot-password email delivery and external push/SMS providers are deferred outside MVP scope.
  - Default annual leave quotas (`annual: 18`, `sick: 10`, `casual: 8`) are configured globally via `DEFAULT_LEAVE_QUOTAS` without custom per-employee accrual schedules.
  - In-app notifications use lightweight header polling (`45s` when tab is visible) rather than WebSockets.
  - Developer execution of CodeZero `Activities #1–#6` in VS Code remains pending manual runs (`0 / 3–5` completed in `docs/CODE0_USAGE.md`).
  - On Windows machines running Node.js with `c-ares 1.34.6`, `mongodb+srv://` SRV lookups can fail with `querySrv ECONNREFUSED 127.0.0.1`; using MongoDB Atlas's standard `mongodb://` multi-host URI in `server/.env` resolves this cleanly.

---

## Phase 7: Role-Based Dashboards & Analytics

- **Role-Scoped Overview (`/dashboard` & `GET /api/dashboard/overview`):**
  - **Admin / HR (`organization` scope):** Organization-wide headcount & department distribution, today's attendance KPIs & daily trend in `Asia/Kolkata`, leave request summary, active/completed/overdue projects, task breakdown, overloaded employee watch, and recent activity.
  - **Manager (`team` scope):** Metrics strictly filtered to `reportingManager`-linked direct reports and owned/member projects (attendance, pending leaves awaiting review, team workload, project progress, and team activity).
  - **Employee (`personal` scope):** Today's check-in/check-out summary, personal attendance history stats, annual/sick/casual/unpaid leave balances & recent requests, assigned project progress, personal `workloadLimit` utilization, and upcoming task deadlines.
- **Analytics & Reports (`/reports` & `GET /api/analytics/*`):** Accessible to `Admin`, `HR`, and `Manager` only (`403` for `Employee`). Renders six interactive **Recharts** visualizations (`DepartmentDistributionChart`, `AttendanceTrendChart`, `LeaveTypeChart`, `ProjectStatusChart`, `TaskBreakdownChart`, `WorkloadBarChart`) backed by MongoDB aggregation pipelines with `YYYY-MM-DD` date-range filtering (up to `366` days).

## Phase 8: Final Integration, Account Settings, Notifications & Polish

- **Account Settings (`/settings`):** Exposes `GET /api/auth/settings`, `PATCH /api/auth/profile` (atomic self-service personal contact/name/address updates blocking privileged role/status/department/email edits), and `PATCH /api/auth/change-password` (rotates HTTP-only JWT & CSRF cookies while incrementing `tokenVersion` to revoke prior sessions).
- **In-App Notification Center (`NotificationBell` & `/api/notifications`):** Persists private notifications (`leave_submitted`, `leave_approved`, `leave_rejected`, `task_assigned`, `task_status_changed`, `project_member_added`, `project_updated`) with ownership enforcement (`403`/`404`), duplicate suppression, non-blocking dispatch, unread count badge, All/Unread tabs, mark-read, mark-all-read, delete, and deep navigation.
- **Bundle Splitting & Polish:** Route-level `React.lazy` + Rollup `manualChunks` reduced the initial entry bundle from `1,002.35 kB` (`272.26 kB` gzip) to `33.57 kB` (`10.00 kB` gzip), eliminating Vite `>500 kB` chunk warnings.

## Phase 9: End-to-End QA, Bug Fixes & Chrome Verification

- **Cross-Module & Security Regression (`server/tests/e2e-security.integration.test.js`):** Verifies end-to-end onboarding, check-in/check-out, leave notification & approval lifecycle, project/task Kanban completion & `100%` progress updates, role dashboards vs `/api/analytics/reports` restrictions, settings password rotation & logout revocation, strict `Asia/Kolkata` task overdue calculation across UTC midnight, CSRF enforcement, invalid calendar date rejections (`2026-02-30`), unsafe URI checks, and referential integrity blocks (`12/12` backend Jest suites, `79/79` tests passing).
- **Frontend QA & Polish (`client/src/tests/e2e-qa.ui.test.jsx`):** Hardens employee read-only state for completed (`done`) Kanban/drawer tasks, gracefully transitions unlinked Admins on `/attendance` and `/leaves` to team management views when no employee profile exists, updates `SystemStatusPage` release badge (`WorkBoard v1.0`), removes dead `ModulePlaceholderPage.jsx`, and passes `8/8` Vitest suites (`31/31` tests) + Vite production build (`4.22s`, `0` warnings).
- **Live Chrome Responsive QA & Screenshot Verification:** Verified live against Atlas (`workboard`) across all four demo roles (`Admin`, `HR`, `Manager`, `Employee`) and desktop (`1280x800`), tablet (`768x1024`), and mobile (`375x812`) viewports with `0px` horizontal overflow, `0` console/page errors, SVG favicon (`client/index.html`) eliminating `404 /favicon.ico`, and development `apiLimiter` capacity tuning (`server/middleware/rateLimit.middleware.js`) eliminating multi-role `429` throttling. Full QA details are in [docs/END_TO_END_TEST_REPORT.md](docs/END_TO_END_TEST_REPORT.md).

## Screenshots

17 captured UI screenshots across roles and responsive viewports are stored in [`docs/screenshots/`](docs/screenshots):

| View | Capture |
| :--- | :--- |
| Login Screen (`1280x800`) | [01-login-desktop.png](docs/screenshots/01-login-desktop.png) |
| Admin Organization Dashboard (`1280x800`) | [02-admin-dashboard-desktop.png](docs/screenshots/02-admin-dashboard-desktop.png) |
| Reports & Recharts Analytics (`1280x800`) | [11-reports-desktop.png](docs/screenshots/11-reports-desktop.png) |
| Notification Popover (`1280x800`) | [13-notifications-desktop.png](docs/screenshots/13-notifications-desktop.png) |
| Mobile Dashboard (`375x812`) | [15-dashboard-mobile.png](docs/screenshots/15-dashboard-mobile.png) |
| Mobile Reports (`375x812`) | [17-reports-mobile.png](docs/screenshots/17-reports-mobile.png) |

## Documentation Links

- [API Documentation](docs/API_DOCUMENTATION.md)
- [Phase Verification Ledger](docs/PHASE_VERIFICATION.md)
- [End-to-End Test Report](docs/END_TO_END_TEST_REPORT.md)
- [Code0 Usage Log](docs/CODE0_USAGE.md)
