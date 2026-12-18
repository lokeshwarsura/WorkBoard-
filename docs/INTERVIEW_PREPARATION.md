# WorkBoard — Technical Interview & Assessment Defense Q&A

> **Purpose:** Concise, accurate reference for explaining every architectural choice, security control, database trade-off, and business rule implemented in **WorkBoard**.

---

## Section A — MERN Architecture & Design

### 1. Why did you choose a layered modular structure (`routes -> validators -> controllers -> services -> models`) instead of writing logic inside Express route callbacks?
Each layer has one responsibility: `routes/` wires middleware chains (`authenticate`, `csrfProtection`, `authorizeRoles`), `validators/` normalizes and validates request shapes via `express-validator`, `controllers/` extracts HTTP inputs and sends uniform JSON (`sendSuccess`), `services/` holds pure business rules, ACID transactions, and scoping, and `models/` defines schemas and indexes. That separation makes Supertest integration testing clean and lets services reuse logic safely (for example, `auth.service.provisionUserAccount` delegating employee creation to `employee.service.createEmployee`).

### 2. How do your backend and frontend communicate seamlessly without duplicating auth or API configuration?
The frontend uses a centralized Axios client (`client/src/services/apiClient.js`) configured with `withCredentials: true` and `VITE_API_BASE_URL` (supporting `/api` through Vite's dev proxy or a deployed backend URL). Domain service wrappers (`authService`, `employeeService`, `leaveService`, etc.) map directly onto backend route modules (`/api/auth`, `/api/employees`, `/api/leaves`, etc.), and backend responses follow one shared `{ success, message, data, meta }` / `{ success: false, message, errorCode }` contract (`apiResponse.js` & `error.middleware.js`).

### 3. Why did you use MongoDB Atlas with a Replica Set instead of a standalone local `mongod`?
Multi-document workflows in WorkBoard—such as creating a paired `User` and `Employee`, soft-deleting a user across `User`/`Employee`/`ProjectMember`/`Department`, creating a `Project` + lead `ProjectMember` + `ActivityLog`, and transactional leave reviews—must succeed or roll back atomically. MongoDB only supports multi-document ACID transactions (`session.withTransaction`) on replica sets.

### 4. How did you optimize frontend bundle performance once Recharts and 15+ pages were added?
Initially the bundled Vite chunk exceeded `500 kB` (`~1,002 kB`). By converting page routes in `client/src/App.jsx` and charts in `DashboardSections.jsx` to `React.lazy()` + `<Suspense>`, plus defining Rollup `manualChunks` in `client/vite.config.js` (`vendor-react`, `vendor-recharts`, `vendor-d3`, `vendor-icons`, `vendor-http`), the initial entry bundle shrank to ~`33.6 kB` with zero Vite chunk size warnings, while Recharts only loads on `/dashboard` and `/reports`.

---

## Section B — Authentication, Sessions & Security

### 5. Why do you store JWTs in `HttpOnly` cookies rather than `localStorage`?
Storing tokens in `localStorage` exposes them to any injected JavaScript (XSS). By signing an `HS256` JWT into an `HttpOnly` cookie (`wb_access_token`), browser JavaScript cannot read the token (`document.cookie` only sees `wb_csrf_token`), while Express still enforces `SameSite` (`lax` locally or `none` with `Secure: true` in production HTTPS) and `expiresIn`.

### 6. If cookies are sent automatically by browsers, how do you stop CSRF attacks?
WorkBoard uses a **double-submit CSRF token** (`wb_csrf_token` cookie paired with an `X-CSRF-Token` request header attached automatically by `apiClient.js`). The `csrfProtection` middleware checks both values using constant-time `crypto.timingSafeEqual` on every cookie-authenticated `POST`, `PUT`, `PATCH`, and `DELETE` route (`login` itself establishes the initial CSRF cookie).

### 7. Since JWTs are stateless, how does WorkBoard immediately invalidate sessions on logout, password change, role change, deactivation, or soft-delete?
`User` maintains a hidden (`select: false`) `tokenVersion` integer and `passwordChangedAt` date. Every JWT carries `tv` (`tokenVersion`). On protected requests, `authenticate` queries the current `User` record from MongoDB and verifies `user.isActive`, `!user.isDeleted`, `decoded.tv === user.tokenVersion`, and `passwordChangedAt <= decoded.iat`. Incrementing `tokenVersion` on logout, password change, role updates, deactivation, or soft-delete invalidates every prior session immediately with `401 SESSION_REVOKED`.

### 8. How does first-login mandatory password change (`mustChangePassword`) work?
Accounts provisioned via `POST /api/auth/users` or `POST /api/employees` start with `mustChangePassword: true`. On login or `/auth/me`, the React `ProtectedRoute.jsx` checks `user?.mustChangePassword` and redirects any route other than `/settings` straight to `/settings`. Once the user calls `PATCH /api/auth/change-password`, `mustChangePassword` flips to `false`, `tokenVersion` increments, and fresh cookies are issued.

### 9. How do you prevent privilege escalation, timing attacks, NoSQL injection, and ReDoS?
- **Privilege Escalation:** Public registration (`/api/auth/register`) is omitted (`404`); `HR` is blocked (`403 PRIVILEGE_ESCALATION`) from creating non-employee roles; Managers can only create direct-report `employee` accounts in their own department; `PATCH /api/auth/profile` blocks role/status/workplace fields with `403`.
- **Admin Safeguards:** `User.isProtected`, self-demotion, self-deactivation, self-delete, and removing the last active Admin are explicitly blocked.
- **Timing & Enumeration:** Unknown login emails still execute `bcrypt.compare` against `DUMMY_BCRYPT_HASH` and return a generic `"Invalid email or password"`.
- **Injection & ReDoS:** Global `express-mongo-sanitize` strips `$`/`.` keys, and search filters escape user regex characters via `escapeRegex`.

---

## Section C — Core Domain Logic & Cross-Module Integration

### 10. How are WorkEase (HR/Attendance/Leave) and TeamBoard (Projects/Tasks) unified rather than acting as two disconnected apps?
1. `TaskFormModal` and `GET /api/projects/:id/assignee-insights` query `availability.service.js`, which cross-checks each candidate's **active tasks (`Task`)** against `Employee.workloadLimit` (blocking overload with `409 WORKLOAD_LIMIT_EXCEEDED`) and cross-checks **approved `LeaveRequest` overlaps** on the task due date / today (showing a live non-blocking `LEAVE_CONFLICT` badge/warning).
2. `DashboardPage` and `ReportsPage` aggregate employees, departments, attendance, leaves, projects, tasks, and member utilization together inside `analytics.service.js`.
3. `User` soft-deletion cascades cleanly across `Employee`, `ProjectMember`, `Department.departmentHead`, and `reportingManager` inside one ACID transaction.

### 11. Explain the 4-Tier Leave Approval Hierarchy and how you prevent double approvals.
- `Employee` leave can be approved/rejected by their assigned `Reporting Manager`, `HR`, or `Admin` (higher authorities can review immediately without waiting on Manager review).
- `Manager` leave requires `HR` or `Admin`.
- `HR` leave requires `Admin`.
- `Admin` leave requires `Admin` (an explicit business exception allowing Admin self-approval while `HR`, `Manager`, and `Employee` are strictly blocked from reviewing their own leaves with `403 SELF_LEAVE_REVIEW_FORBIDDEN`).
- To stop concurrent race conditions, `reviewLeaveRequest` updates the document atomically via `LeaveRequest.findOneAndUpdate({ _id, status: 'pending' }, { $set: { status: decision, reviewedBy, reviewedByRole, reviewedAt, reviewComment } })` inside a transaction—a concurrent second reviewer receives `null` and gets `409 INVALID_LEAVE_STATUS_TRANSITION`.

### 12. Why calculate attendance workdates in `Asia/Kolkata` while storing UTC timestamps?
MongoDB stores native `Date` values in UTC (`checkInAt`, `checkOutAt`), ensuring consistent sorting and duration math (`checkOutAt - checkInAt`). However, midnight in India (`00:00 IST`) is `18:30 UTC` of the previous calendar day. Computing `workDate` (`YYYY-MM-DD`) and comparing against `09:30` IST using `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', hourCycle: 'h23' })` guarantees check-ins at e.g. `01:00 IST` (`19:30 UTC` previous day) never fall onto the wrong workday.

### 13. How does Analytics avoid pulling entire collections into Node.js memory?
`analytics.service.js` runs MongoDB aggregation pipelines (`$match`, `$group`, `$lookup`, `$facet`, `$sort`, `$limit`) scoped by role (`Admin`/`HR` org-wide; `Manager` strictly direct-report IDs and owned/member projects; `Employee` personal dashboard only) over validated `<= 366`-day date windows (`resolveDateWindow`). Only summarized KPI numbers and chart series return to Express.

### 14. Why do in-app notifications execute outside the primary ACID transaction and include a `dedupeKey`?
If a notification write failed due to a transient error, rolling back a valid leave approval or task completion would hurt user reliability. Instead, `notificationService` dispatches post-commit (after the transaction commits), ignores inactive recipients, hides private leave `reason` strings from oversight notifications, and queries `{ recipient, dedupeKey, createdAt >= now - 5m }` to avoid alert fatigue from rapid retries.

---

## Section D — Testing, QA & AI Tooling

### 15. How did you verify WorkBoard without polluting development or production databases?
- **Backend (`Jest` + `Supertest`):** `server/tests/helpers/testDb.js` derives an isolated `_test` database (`workboard_test`) from `MONGO_URI` / `MONGO_TEST_URI`, wipes test collections between test suites without touching `workboard` or `workboard_prod`, disables `express-rate-limit` background intervals in `test` mode (`rateLimit.middleware.js`), and cleanly disconnects Mongoose (`await mongoose.disconnect()`) so `npm --prefix server test` exits cleanly without `--forceExit`.
- **Frontend (`Vitest` + `React Testing Library`):** Component and role-guard tests run in `jsdom` mocking Axios boundaries deterministically.
- **Browser QA:** Live Chrome QA validated all 4 roles across `1280x800`, `768x1024`, and `375x812` viewports with `17` genuine screenshots saved in `docs/screenshots/`.

### 16. What is your CodeZero (Code0) workflow policy and current status?
As documented in [`docs/CODE0_USAGE.md`](./CODE0_USAGE.md), WorkBoard tracks CodeZero reviews with strict engineering integrity: zero sessions are fabricated in documentation. Prompts covering Activities #1–#6 (Auth/RBAC, Workforce, Attendance/Leave Hierarchy, Projects/Kanban, Analytics Pipelines, and Settings/Notifications) are prepared for genuine interactive execution in VS Code alongside independent test verification before submission.
