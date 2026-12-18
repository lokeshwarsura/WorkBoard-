# WorkBoard — System Architecture

> **Project:** WorkBoard (`People. Projects. Productivity.`)  
> **Stack:** MongoDB Atlas (Mongoose ODM), Express.js, React 18 (Vite + Tailwind CSS), Node.js  
> **Architecture Style:** Layered Modular Monolith (REST API + Single-Page Application)

---

## 1. Architectural Overview

WorkBoard unifies **WorkEase** (workforce directory, departments, IST attendance, and leave governance) and **TeamBoard** (projects, team membership, tasks, Kanban board, comments, and activity audit logs) into a single full-stack platform powered by shared identity, role-based access control, workload enforcement, and real-time analytics.

```mermaid
flowchart TD
    Browser["Browser Client (React 18 + Vite SPA)"] -->|HTTPS + HttpOnly Cookie + X-CSRF-Token| Edge["Cors + Helmet + Rate Limit"]
    Edge --> Sanitizers["Cookie Parser + Mongo Sanitize + Express JSON"]
    Sanitizers --> Health["Health & Status Routes (/api/health, /api/status)"]
    Sanitizers --> AuthMW["authenticate (JWT + tokenVersion Check)"]
    AuthMW --> CSRF["csrfProtection (Double-Submit Timing-Safe Match)"]
    CSRF --> RBAC["authorizeRoles / authorizeSelfOrRoles"]
    RBAC --> Validate["express-validator + validateRequest"]
    Validate --> Controllers["Domain Controllers (11 Modules)"]
    Controllers --> Services["Business Services (Transactions, Scoping, Aggregations)"]
    Services --> Notif["notificationService (Post-Commit, Non-Fatal, 5m Dedupe)"]
    Services --> Models["Mongoose Models (11 Collections)"]
    Models --> Atlas["MongoDB Atlas Replica Set (ACID Transactions + Pipelines)"]
    Controllers --> ErrorMW["Global errorHandler (Normalized JSON Errors)"]
```

---

## 2. Frontend Architecture (`client/src`)

### 2.1 Core Infrastructure
- **Entry & Routing (`client/src/App.jsx`):** Uses `React.lazy()` and `<Suspense>` to code-split 15 domain pages outside the initial login/unauthorized shell, keeping the entry bundle lightweight (`<500 kB` per chunk, zero Vite size warnings).
- **Bundle Splitting (`client/vite.config.js`):** Manual Rollup chunks separate `vendor-react`, `vendor-recharts`, `vendor-d3`, `vendor-icons`, and `vendor-http` (`axios`).
- **Authentication State (`client/src/context/AuthContext.jsx`):** Restores sessions on startup via `GET /api/auth/me`, tracks `mustChangePassword`, synchronizes role updates via `syncUser`, and signs out via `POST /api/auth/logout`.
- **HTTP Client (`client/src/services/apiClient.js`):** Preconfigured Axios instance with `withCredentials: true`, environment-driven `VITE_API_BASE_URL` (defaulting to `/api` via Vite dev proxy in development), and automatic `X-CSRF-Token` injection on mutating methods (`POST`, `PUT`, `PATCH`, `DELETE`) read from the `wb_csrf_token` cookie.
- **Route Guards:**
  - `ProtectedRoute.jsx` blocks unauthenticated users to `/login` and enforces mandatory password rotation by redirecting users with `mustChangePassword: true` to `/settings`.
  - `RoleRoute.jsx` enforces client-side route visibility aligned with backend `authorizeRoles` permissions (`/users` for `admin`/`hr`; `/projects` and `/reports` for `admin`/`hr`/`manager`).

### 2.2 Feature Modules & Component Organization
- **Layout (`components/layout/`):** `AppLayout.jsx` (responsive desktop sidebar + mobile drawer with `Escape` handling, dynamic breadcrumbs including project names, header user pill, and `NotificationBell.jsx` with `45s` visible-tab polling), `ProtectedRoute.jsx`, `RoleRoute.jsx`.
- **Shared Controls (`components/common/`):** `ConfirmModal.jsx`, `StatusBadge.jsx`.
- **Analytics (`components/analytics/`):** `AnalyticsCharts.jsx` (lazy-loaded Recharts bar/pie/area/line visualizations), `DashboardSections.jsx`, `KpiStatCard.jsx`.
- **Workforce & Operations (`components/departments/`, `components/employees/`, `components/projects/`):** `DepartmentFormModal.jsx`, `EmployeeFormModal.jsx`, `ProjectFormModal.jsx`, `TaskFormModal.jsx` (pre-checks member workload limits and overlapping approved leave conflicts), `KanbanBoardView.jsx`, `TaskDetailDrawer.jsx`.
- **Pages (`client/src/pages/`):** `LoginPage`, `SystemStatusPage`, `DashboardPage`, `UsersPage`, `EmployeesPage`, `EmployeeDetailPage`, `DepartmentsPage`, `DepartmentDetailPage`, `AttendancePage`, `LeavesPage`, `ProjectsPage`, `ProjectDetailPage`, `TasksPage`, `KanbanPage`, `ReportsPage`, `ProfilePage`, `SettingsPage`, `UnauthorizedPage`.

---

## 3. Backend Architecture (`server/`)

### 3.1 Layered Request Pipeline
Every API request traverses a deterministic Express middleware and layer boundary:

1. **HTTP Security & Parsing (`server/app.js`):** `helmet()`, strict origin allowlist `cors({ origin, credentials: true })`, `morgan` request logging, `cookieParser()`, `express.json({ limit: '100kb' })`, `expressMongoSanitize()`, and environment-aware `apiLimiter` (`rateLimit.middleware.js`).
2. **Authentication (`server/middleware/auth.middleware.js`):** Verifies the `wb_access_token` `HttpOnly` cookie using `JWT_SECRET`, loads the active non-deleted `User` record from MongoDB, verifies `payload.tokenVersion === user.tokenVersion` (instant session revocation), and rejects stale tokens issued before `passwordChangedAt`.
3. **CSRF Protection (`server/middleware/auth.middleware.js`):** Validates `X-CSRF-Token` header against the readable `wb_csrf_token` cookie on `POST`, `PUT`, `PATCH`, and `DELETE` requests using constant-time `crypto.timingSafeEqual`.
4. **Authorization (`server/middleware/rbac.middleware.js` + Services):** `authorizeRoles(...roles)` and `authorizeSelfOrRoles` enforce coarse route roles using database-backed `req.user.role`; domain services enforce fine-grained reporting-manager, project-membership, and field-level scoping.
5. **Input Validation (`server/validators/*.validator.js` + `validate.middleware.js`):** Strict `express-validator` schemas trim and normalize inputs (preserving dots in email local parts via `.trim().toLowerCase()`) and reject unexpected payloads with `400 VALIDATION_ERROR`.
6. **Controllers (`server/controllers/*.controller.js`):** Wrapped in `asyncHandler`, extract validated request params/body/query alongside `req.user`, invoke domain services, manage cookies on auth/password transitions, and respond through standardized `sendSuccess` (`server/utils/apiResponse.js`).
7. **Services (`server/services/*.service.js`):** Pure business logic, MongoDB ACID transactions, aggregation pipelines, authorization checks, and post-commit notifications.
8. **Global Error Normalization (`server/middleware/error.middleware.js`):** Maps `AppError`, Mongoose `CastError` (`400 INVALID_ID`), Mongoose `ValidationError` (`400 VALIDATION_ERROR`), MongoDB duplicate key `11000` (`409 DUPLICATE_ENTRY`), JSON syntax errors, and `JsonWebTokenError` / `TokenExpiredError` (`401`) into uniform JSON while stripping stack traces when `NODE_ENV=production`.

### 3.2 Fail-Closed Configuration (`server/config/env.js`)
- Validates `MONGO_URI`, `JWT_SECRET` (minimum 32 characters enforced in production), `COMPANY_TIMEZONE`, and `ATTENDANCE_LATE_CUTOFF` (`HH:MM` format) on startup.
- Automatically falls back to safe local defaults (`CLIENT_URL`, `COOKIE_SAME_SITE=lax`) in development while requiring explicit configuration in production.

---

## 4. Security, Session & Identity Design

| Control | Implementation | Purpose |
|---|---|---|
| **Password Hashing** | `bcryptjs` (`12` rounds non-test / `10` test) + `DUMMY_BCRYPT_HASH` on unknown emails | Prevents plaintext leaks and timing-based email enumeration |
| **Token Storage** | Signed JWT in `HttpOnly`, `SameSite`, `Secure` (prod) cookie (`wb_access_token`) | Eliminates XSS token theft compared to `localStorage` |
| **CSRF Defense** | Double-submit cookie (`wb_csrf_token`) + `X-CSRF-Token` + `timingSafeEqual` | Protects cookie-authenticated state mutations |
| **Session Revocation** | `User.tokenVersion` increment + `passwordChangedAt` check | Immediately invalidates all prior sessions on password change, role update, deactivation, or soft-delete |
| **Onboarding Lock** | `mustChangePassword: true` for provisioned accounts + `ProtectedRoute` guard | Forces first-time password rotation before accessing WorkBoard features |
| **Admin Safeguards** | `User.isProtected`, self-demotion/self-delete blocks, last active Admin guard | Prevents accidental platform lockout |
| **Soft-Delete Lifecycle** | `DELETE /api/auth/users/:id` sets `isDeleted: true`, deactivates user, terminates employee, preserves logs | Supports staff removal without corrupting attendance, leave, project, or audit history |
| **Query & Regex Safety** | `express-mongo-sanitize` + `escapeRegex` helper | Blocks NoSQL operator injection (`$gt`, `$ne`) and ReDoS regex payloads |

---

## 5. Multi-Document Consistency & Core Business Rules

### 5.1 MongoDB Replica Set ACID Transactions (`server/utils/transaction.utils.js`)
`runInTransaction(work)` wraps multi-collection writes inside `session.withTransaction(...)`:
- **Employee & Account Provisioning (`employee.service.js`, `auth.service.js`):** Atomically creates paired `User` and `Employee` documents (assigning unique auto-generated `WB-XXX` IDs when omitted) so neither orphan can exist without the other.
- **User Soft-Delete (`auth.service.js`):** Atomically marks `User.isDeleted = true`, revokes `tokenVersion`, sets linked `Employee.employmentStatus = 'terminated'` and `isDeleted = true`, deactivates active `ProjectMember` memberships, and clears `Department.departmentHead` / `Employee.reportingManager` pointers pointing to that employee.
- **Project Creation & Membership (`project.service.js`):** Atomically creates the `Project`, adds the owner as `ProjectMember` (`role: 'lead'`), and records `ActivityLog`; removing a project member optionally unassigns their active project tasks cleanly inside the transaction.
- **Leave Review Concurrency Guard (`leave.service.js`):** Uses transactional reads paired with conditional atomic `LeaveRequest.findOneAndUpdate({ _id, status: 'pending' }, ...)` to prevent concurrent double-approval race conditions (`409 INVALID_LEAVE_STATUS_TRANSITION`).

### 5.2 Timezone-Aware Attendance (`server/utils/timezone.js`)
- Evaluates local wall-clock time via `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', hourCycle: 'h23' })`.
- Derives canonical `workDate` (`YYYY-MM-DD`) in `Asia/Kolkata` while persisting `checkInAt` and `checkOutAt` timestamps strictly in UTC.
- Marks check-ins strictly after `09:30` IST (`ATTENDANCE_LATE_CUTOFF`) as `late` and at or before `09:30` IST as `present`.

### 5.3 Four-Tier Leave Approval Hierarchy (`server/services/leave.service.js`)
| Applicant Role | Authorized Approvers / Rejectors | Self-Approval Allowed? |
|---|---|---|
| `employee` | Assigned `reportingManager`, `hr`, or `admin` | No (`403 SELF_LEAVE_REVIEW_FORBIDDEN`) |
| `manager` | `hr` or `admin` | No (`403 SELF_LEAVE_REVIEW_FORBIDDEN`) |
| `hr` | `admin` | No (`403 SELF_LEAVE_REVIEW_FORBIDDEN`) |
| `admin` | `admin` | Yes (explicit business exception) |

- Higher authorities (`HR` / `Admin`) can review employee leaves directly without waiting for manager sign-off.
- `Organization Oversight` (`GET /api/leaves?scope=oversight`) gives `HR` and `Admin` visibility across requests while strictly reserving review buttons/mutations for requests where `evaluateLeaveReviewAuthority` passes.
- Tracks annual calendar-year quotas (`annual: 18`, `sick: 10`, `casual: 8`; unlimited `unpaid` / `other`) and prevents overlapping pending/approved leaves.

### 5.4 Project Progress, Workload & Cross-Module Integration (`availability.service.js`, `task.service.js`, `project.service.js`)
- **Employee Task Ceiling:** Employees may move their own assigned tasks across `todo` → `in_progress` → `in_review`, but only `Manager` (project lead/owner) or `Admin` may complete tasks to `done` (`403 TASK_COMPLETION_FORBIDDEN`).
- **Workload Protection:** Before task assignment, `availability.service.js` sums active non-`done` tasks and blocks overload beyond `Employee.workloadLimit` (`409 WORKLOAD_LIMIT_EXCEEDED`).
- **Leave Overlap Warnings:** Assigning a task checks for approved overlapping `LeaveRequest` periods on `dueDate` (or today) and returns non-blocking `LEAVE_CONFLICT` metadata without breaking project delivery.
- **Progress Rollup:** Task mutations recompute parent `Project.progress` (`Math.round((doneCount / totalTasks) * 100)`).

### 5.5 Analytics & In-App Notifications
- **MongoDB Aggregation Pipelines (`analytics.service.js`):** Computes workforce distribution, attendance trends, leave breakdowns, project health, task distribution, overdue items, and utilization scores directly inside MongoDB (`$match`, `$group`, `$lookup`, `$facet`) over validated `startDate`/`endDate` windows (`<= 366` days), enforcing team scoping for Managers and personal scoping for Employees.
- **Event Notifications (`notification.service.js`):** Emits role-safe notifications (`leave_submitted` excluding private reason text, `leave_approved`, `leave_rejected`, `task_assigned`, milestone `task_status_changed`, `project_member_added`, material `project_updated`) with 5-minute `dedupeKey` suppression outside core DB transactions so notification failures never abort primary operations.

---

## 6. Deployment Topology Notes

- **Frontend (`client/vercel.json`):** Static Vite SPA deployed on Vercel with catch-all SPA fallback (`/(.*) -> /index.html`).
- **Backend (`render.yaml`):** Node/Express web service (`workboard-api`) deployed on Render running `npm start` against production MongoDB Atlas database (`workboard_prod`).
- **Cross-Origin Sessions:** Because Vercel and Render may sit on separate origins (`*.vercel.app` and `*.onrender.com`), `render.yaml` sets `COOKIE_SAME_SITE: none` (`Secure: true` in production) and strict `CLIENT_URL` allowlisting, OR a same-origin `/api/:path*` rewrite proxy can be configured in `client/vercel.json` with `VITE_API_BASE_URL=/api`.
