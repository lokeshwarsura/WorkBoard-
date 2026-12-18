# WorkBoard REST API Documentation

**Base URL (Development):** `http://localhost:5000/api`

---

## Standard Response Envelopes

### Success Response
```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": {}
}
```

### Paginated List Response
```json
{
  "success": true,
  "message": "Records fetched successfully",
  "data": [],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 42,
    "totalPages": 5
  }
}
```

### Error Response
```json
{
  "success": false,
  "message": "Human-readable error description",
  "errorCode": "ERROR_CODE",
  "errors": [
    {
      "field": "fieldName",
      "message": "Validation error detail"
    }
  ]
}
```

---

## 1. System & Health

### `GET /api/health` and `GET /api/status`
Returns runtime health, configured company timezone, late attendance cutoff, and live MongoDB connection status. When `NODE_ENV=production`, internal database hostnames (`database.host`) and database names (`database.name`) are omitted to prevent environment leakage.

- **Auth Required:** No
- **Status Codes:**
  - `200 OK` – API is running and MongoDB is connected
  - `503 Service Unavailable` – API is running in degraded mode (`database.status !== "connected"`)

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "WorkBoard API is healthy",
  "data": {
    "status": "ok",
    "environment": "development",
    "companyTimezone": "Asia/Kolkata",
    "attendanceLateCutoff": "09:30",
    "uptimeSeconds": 12.4,
    "timestamp": "2026-12-16T16:35:00.000Z",
    "database": {
      "status": "connected",
      "host": "cluster0.example.mongodb.net",
      "name": "workboard",
      "replicaSet": true
    }
  }
}
```

---

## 2. Authentication & User Access Control (`/api/auth`)

### Security Strategy
- **Token Transport:** JWT access tokens (`HS256`, `sub`, `role`, `tv` token version) are stored strictly in an **`HttpOnly` cookie** (`wb_access_token`, `SameSite` configurable via `COOKIE_SAME_SITE`—`lax` locally or `none` with `Secure=true` for cross-origin Vercel + Render HTTPS in production). Tokens are **never** returned in JSON response bodies or stored in `localStorage`.
- **CSRF Protection:** Cookie-authenticated mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) require header `X-CSRF-Token` matching cookie `wb_csrf_token` (validated in constant time via `crypto.timingSafeEqual`).
- **Session Revocation:** `POST /api/auth/logout`, password changes, role updates, account deactivation, and soft-deletion increment `User.tokenVersion` so captured pre-logout/stale tokens are rejected with `401 SESSION_REVOKED`.
- **Public Registration:** Disabled by design (`/api/auth/register` returns `404`). Accounts are provisioned internally by `Admin`, `HR`, or scoped `Manager`s.
- **First-Login Onboarding:** Provisioned accounts set `mustChangePassword: true`; the SPA redirects authenticated users to `/settings` until they complete `PATCH /api/auth/change-password`.

### Endpoints

#### `POST /api/auth/login`
Authenticates an active non-deleted user (`email` trimmed and lowercased, preserving email dots), updates `lastLoginAt`, sets `wb_access_token` (`HttpOnly`) and `wb_csrf_token` cookies.

- **Auth Required:** No (Rate-limited: `20` requests / `15` min)
- **Request Body:** `{ "email": "admin@workboard.io", "password": "••••••••" }`
- **Responses:**
  - `200 OK` – Returns `{ user, csrfToken }` including `mustChangePassword` and `isProtected` flags (never includes `passwordHash` or `accessToken`)
  - `400 VALIDATION_ERROR` – Missing/invalid email or empty password
  - `401 INVALID_CREDENTIALS` – Generic `"Invalid email or password"`
  - `403 ACCOUNT_INACTIVE` – Account deactivated or soft-deleted

#### `POST /api/auth/logout`
Revokes the active session (`tokenVersion += 1`) and clears auth/CSRF cookies.

- **Auth Required:** Yes (`authenticate` + `X-CSRF-Token`)
- **Responses:** `200 OK` (`{ loggedOut: true }`), `401 UNAUTHORIZED`, `403 CSRF_VALIDATION_FAILED`

#### `GET /api/auth/me`
Restores the current authenticated user's profile and ensures CSRF token availability for SPA sessions.

- **Auth Required:** Yes (`authenticate`)
- **Responses:** `200 OK` (`{ user, csrfToken }`), `401 UNAUTHORIZED` / `TOKEN_EXPIRED` / `SESSION_REVOKED`, `403 ACCOUNT_INACTIVE`

#### `GET /api/auth/users`
Paginated non-deleted user account listing with search (`?search=`), role (`?role=`), department (`?department=`), and status (`?isActive=`) filters.

- **Auth Required:** Yes (`Admin`, `HR`)
- **Responses:** `200 OK` (paginated user list with populated employee summary, excluding `passwordHash`), `403 FORBIDDEN`

#### `POST /api/auth/users`
Atomically provisions a new `User` (`mustChangePassword: true`) and linked `Employee` profile (generating a unique `WB-XXX` `employeeId` when omitted). `Admin` may assign `admin`, `hr`, `manager`, or `employee`; `HR` is strictly limited to creating `employee` accounts (`403 PRIVILEGE_ESCALATION` on elevated roles).

- **Auth Required:** Yes (`Admin`, `HR`) + `X-CSRF-Token`
- **Request Body:** `{ "name": "Kavya Reddy", "email": "kavya@workboard.io", "password": "TempPassword1!", "role": "employee", "department": "<departmentId>", "designation": "Software Engineer", "reportingManager": "<managerEmployeeId>" }`
- **Responses:** `201 Created` (`{ user, employee }`), `400 VALIDATION_ERROR`, `403 FORBIDDEN` / `PRIVILEGE_ESCALATION`, `409 DUPLICATE_EMAIL` / `DUPLICATE_EMPLOYEE_ID`

#### `GET /api/auth/users/:id`
Fetches a non-deleted user record enforcing resource-level ownership (`Admin`, `HR`, or the user's own `id`).

- **Auth Required:** Yes (`Admin`, `HR`, or Self)
- **Responses:** `200 OK`, `400 VALIDATION_ERROR`, `403 FORBIDDEN`, `404 USER_NOT_FOUND`

#### `PATCH /api/auth/users/:id/role`
Updates a user's role (`admin`, `hr`, `manager`, `employee`) and revokes stale sessions (`tokenVersion += 1`). Blocks self-demotion, demoting `isProtected` accounts (`403 PROTECTED_ADMIN_ACCOUNT`), and demoting the last active Admin (`409 PROTECTED_ADMIN_ACCOUNT`).

- **Auth Required:** Yes (`Admin` only) + `X-CSRF-Token`
- **Request Body:** `{ "role": "manager" }`
- **Responses:** `200 OK`, `400 CANNOT_DEMOTE_SELF` / `VALIDATION_ERROR`, `403 FORBIDDEN` / `PROTECTED_ADMIN_ACCOUNT`, `404 USER_NOT_FOUND`, `409 PROTECTED_ADMIN_ACCOUNT`

#### `PATCH /api/auth/users/:id/status`
Activates or deactivates an account (`isActive: boolean`) and revokes sessions when deactivated. Blocks self-deactivation, deactivating protected Admin accounts, and deactivating the last active Admin.

- **Auth Required:** Yes (`Admin` only) + `X-CSRF-Token`
- **Request Body:** `{ "isActive": false }`
- **Responses:** `200 OK`, `400 CANNOT_DEACTIVATE_SELF`, `403 FORBIDDEN` / `PROTECTED_ADMIN_ACCOUNT`, `404 USER_NOT_FOUND`, `409 PROTECTED_ADMIN_ACCOUNT`

#### `DELETE /api/auth/users/:id`
Soft-deletes a user profile inside a MongoDB ACID transaction: sets `User.isDeleted = true`, `isActive = false`, increments `tokenVersion`, sets linked `Employee.employmentStatus = "terminated"` & `isDeleted = true`, deactivates active `ProjectMember` memberships, and clears `departmentHead` / `reportingManager` links while preserving historical audit/attendance/leave records. Blocks self-deletion (`400 CANNOT_DELETE_SELF`), `isProtected` accounts (`403 PROTECTED_ADMIN_ACCOUNT`), and deleting the last active Admin (`409 PROTECTED_ADMIN_ACCOUNT`).

- **Auth Required:** Yes (`Admin` only) + `X-CSRF-Token`
- **Responses:** `200 OK` (`{ deleted: true, softDeleted: true, id, employeeId }`), `400 INVALID_ID` / `CANNOT_DELETE_SELF`, `403 FORBIDDEN` / `PROTECTED_ADMIN_ACCOUNT`, `404 USER_NOT_FOUND`, `409 PROTECTED_ADMIN_ACCOUNT`

---

## 3. Department Management (`/api/departments`)

### Permissions
- **`GET /api/departments`, `GET /api/departments/:id`:** All authenticated users (`Admin`, `HR`, `Manager`, `Employee`). Non-Admin/HR users view active departments only.
- **`POST /api/departments`, `PATCH /api/departments/:id/status`, `DELETE /api/departments/:id`:** `Admin` only.
- **`PATCH /api/departments/:id`:** `Admin` (all fields) and `HR` (permitted metadata: `name`, `description`, `departmentHead`; blocked from altering `code` or `isActive`).

### Endpoints

- **`GET /api/departments`** — Paginated list with `?search=`, `?isActive=true|false`, `?sortBy=name|code|createdAt`, `?sortOrder=asc|desc`, returning aggregated `employeeCount` and `activeEmployeeCount` plus populated `departmentHead`.
- **`GET /api/departments/:id`** — Department details with head profile, employee counts, and assigned employee summary list (`400 INVALID_ID`, `403 FORBIDDEN` on inactive dept for non-Admin/HR, `404 DEPARTMENT_NOT_FOUND`).
- **`POST /api/departments`** — Creates department (`code` uppercase unique, `name` case-insensitive unique). Returns `201`, `409 DUPLICATE_DEPARTMENT_NAME` / `DUPLICATE_DEPARTMENT_CODE`.
- **`PATCH /api/departments/:id`** — Updates department details and validates `departmentHead` is an active employee.
- **`PATCH /api/departments/:id/status`** — `{ "isActive": boolean }`. Blocks deactivation with `409 DEPARTMENT_HAS_ACTIVE_EMPLOYEES` if active employees remain assigned.
- **`DELETE /api/departments/:id`** — Blocks deletion with `409 DEPARTMENT_HAS_EMPLOYEES` if employees reference it, or `409 DEPARTMENT_HAS_PROJECTS` if any projects reference the department.

---

## 4. Employee Management (`/api/employees`)

### Permissions & Field Scoping
- **`Admin`, `HR`:** Full directory visibility, employee creation (`POST`), profile updates (`PATCH`), and status changes (`PATCH /:id/status`; HR cannot modify an Admin user's status). `Admin` may assign `admin`/`hr`/`manager`/`employee` roles on creation; `HR` may create `employee` accounts only.
- **`Manager`:** Views full details (including `phone`, `address`) for self and direct reports (`?scope=team`), directory-safe projection for other peers, and may create new `employee` accounts strictly locked to their own `department` and reporting directly to themselves (`reportingManager === managerEmployee._id`).
- **`Employee`:** Views complete personal profile (`GET /api/employees/me` or own ID) and directory-safe projection for peers without personal `phone`/`address` (`403` on mutations).
- **`DELETE /api/employees/:id`:** `Admin` only (blocks deleting self, department heads, or managers with direct reports).

### Endpoints

- **`GET /api/employees`** — Paginated non-deleted directory supporting `?search=` (name, email, employeeId, designation), `?department=`, `?role=`, `?employmentStatus=`, `?employmentType=`, `?scope=team`, `?sortBy=joiningDate|firstName|employeeId`, `?sortOrder=asc|desc`.
- **`GET /api/employees/me`** — Returns the authenticated caller's complete linked Employee profile (`404 EMPLOYEE_PROFILE_NOT_FOUND` if unlinked).
- **`GET /api/employees/:id`** — Role-scoped employee profile (`400 INVALID_ID`, `404 EMPLOYEE_NOT_FOUND`).
- **`POST /api/employees`** *(Admin, HR, Manager + `X-CSRF-Token`)* — Atomically creates `User` (`mustChangePassword: true`) and `Employee` (auto-generating `WB-XXX` `employeeId` when omitted) inside a MongoDB ACID transaction (`201`). Validates active `department`, `reportingManager`, and safe `http(s)`/`/` `profileImage` URLs, never returning `password` or `passwordHash`. Rejects HR/Manager privilege escalation (`403 PRIVILEGE_ESCALATION`) and out-of-team Manager creation (`403 FORBIDDEN`).
- **`PATCH /api/employees/:id`** — Updates employee fields inside a transaction, prevents circular `reportingManager` hierarchies (`400 CIRCULAR_REPORTING_HIERARCHY`), and synchronizes `User.name` / `User.email`. Blocks changing `role` or `password` (`403`).
- **`PATCH /api/employees/:id/status`** — `{ "employmentStatus": "active" | "inactive" | "terminated" }`. Atomically syncs `User.isActive`, increments `User.tokenVersion` to immediately revoke sessions, and deactivates active `ProjectMember` rows for inactive/terminated employees.
- **`DELETE /api/employees/:id`** — Blocks `409 EMPLOYEE_IS_DEPARTMENT_HEAD`, `EMPLOYEE_HAS_DIRECT_REPORTS`, or `EMPLOYEE_HAS_REFERENCES` (projects, memberships, tasks, attendance, leaves, comments, activity history); when unreferenced, deletes both `Employee` and linked `User` inside a transaction.

---

## 5. Attendance Management (`/api/attendance`)

### Timezone & Business Rules
- **Server-Side Authority:** All timestamps (`checkInAt`, `checkOutAt`), canonical dates (`workDate` in `YYYY-MM-DD`), and late evaluations use the backend clock and `COMPANY_TIMEZONE` (`Asia/Kolkata`) + `ATTENDANCE_LATE_CUTOFF` (`09:30`). Client-supplied `employee`, `workDate`, or `status` fields are ignored.
- **Uniqueness:** Enforced by compound unique index `{ employee: 1, workDate: 1 }`. Only active linked employees may record attendance.
- **Permissions:** `Admin` and `HR` access organization-wide records; `Manager` accesses direct reports (`reportingManager === managerEmployee._id`); `Employee` accesses personal attendance only.

### Endpoints

- **`POST /api/attendance/check-in`** *(Auth + `X-CSRF-Token`)* — Optional body `{ "notes": "..." }`. Marks `present` (`<= 09:30` local company time) or `late` (`> 09:30`). Returns `201`, `409 ALREADY_CHECKED_IN`, or `403 EMPLOYEE_NOT_ACTIVE`.
- **`POST /api/attendance/check-out`** *(Auth + `X-CSRF-Token`)* — Optional body `{ "notes": "..." }`. Closes today's open check-in and computes `workDurationMinutes`. Returns `200`, `400 NOT_CHECKED_IN`, or `409 ALREADY_CHECKED_OUT`.
- **`GET /api/attendance/me/today`** *(Auth)* — Returns `{ workDate, timezone, lateCutoff, hasEmployeeProfile, attendance }` for the authenticated caller.
- **`GET /api/attendance/me`** *(Auth)* — Paginated personal attendance history supporting valid calendar dates `?startDate=YYYY-MM-DD`, `?endDate=YYYY-MM-DD`, `?status=present|late|half_day`, `?sortBy=`, `?sortOrder=`.
- **`GET /api/attendance`** *(Admin, HR, Manager)* — Organization-wide (`Admin`/`HR`) or direct-report scoped (`Manager`) attendance history supporting `?department=`, `?employee=`, `?startDate=`, `?endDate=`, `?status=`, `?page=`, `?limit=`. Passing a non-report `?employee=` as `Manager` returns `403 FORBIDDEN`.
- **`GET /api/attendance/:id`** *(Admin, HR, Self, Direct-Report Manager)* — Fetches a single record (`400 VALIDATION_ERROR`, `403 FORBIDDEN`, `404 ATTENDANCE_NOT_FOUND`).

---

## 6. Leave Management (`/api/leaves`)

### Quota, Overlap & Hierarchy Approval Rules
- **Leave Types:** `annual` (18 days/year), `sick` (10 days/year), `casual` (8 days/year), plus uncapped `unpaid` and `other`.
- **Transactional & Concurrency Integrity:** Submissions (`POST /api/leaves`), approvals/rejections (`PATCH /:id/approve|reject`), and cancellations (`PATCH /:id/cancel`) execute inside MongoDB ACID transactions (`runInTransaction`), blocking overlapping `pending` or `approved` dates (`409 OVERLAPPING_LEAVE_REQUEST`) and capped-type quota exhaustion (`400 INSUFFICIENT_LEAVE_BALANCE`). Reviews perform an atomic conditional update on `status: 'pending'` returning `409 INVALID_LEAVE_STATUS_TRANSITION` if processed concurrently.
- **4-Tier Approval Hierarchy:**
  - `Employee` leave → assigned `Reporting Manager`, `HR`, or `Admin` (higher authorities do not need to wait for Manager sign-off).
  - `Manager` leave → `HR` or `Admin`.
  - `HR` leave → `Admin`.
  - `Admin` leave → `Admin` (explicit self-approval exception).
  - Self-approval/rejection is blocked (`403 SELF_LEAVE_REVIEW_FORBIDDEN`) for `HR`, `Manager`, and `Employee`. Records `reviewedBy`, `reviewedByRole`, `reviewedAt`, and `reviewComment`.
  - `Employee` may cancel only their own `pending` requests.

### Endpoints

- **`POST /api/leaves`** *(Auth + `X-CSRF-Token`)* — Body `{ "leaveType", "startDate", "endDate", "reason" }`. Returns `201` with `{ leaveRequest, balances }`. Rejects invalid ranges (`400 INVALID_DATE_RANGE`), overlaps (`409`), and insufficient quota (`400`).
- **`GET /api/leaves/balances`** *(Auth)* — Returns annual quota usage `{ year, employeeId, balances }` (`allocated`, `used`, `pending`, `remaining`, `availableAfterPending`, `isCapped`). Optional `?employeeId=&year=` enforces Admin/HR/self/direct-Manager authorization.
- **`GET /api/leaves/my`** *(alias `/api/leaves/me`, Auth)* — Paginated personal leave requests supporting `?status=`, `?leaveType=`, `?startDate=`, `?endDate=`, `?page=`, `?limit=`.
- **`GET /api/leaves`** *(Admin, HR, Manager)* — Supports `?scope=approvals` (default: requests the caller has authority to approve/reject, excluding Manager peer/HR requests) or `?scope=oversight` (read-only organization view for `Admin`/`HR`, returning `canReview: false` on unauthorized rows, e.g. `HR` viewing `HR`/`Admin` requests). Supports `?status=`, `?leaveType=`, `?department=`, `?employee=`, `?startDate=`, `?endDate=`, `?page=`, `?limit=`.
- **`GET /api/leaves/:id`** *(Admin, HR, Self, Direct-Report Employee's Manager)* — Fetches a single leave request including `canReview` and `expectedApprover` metadata.
- **`PATCH /api/leaves/:id/approve`** *(Authorized Reviewer + `X-CSRF-Token`)* — Approves a pending request with optional `{ "reviewComment": "..." }`, capturing `reviewedByRole`.
- **`PATCH /api/leaves/:id/reject`** *(Authorized Reviewer + `X-CSRF-Token`)* — Rejects a pending request with optional `{ "reviewComment": "..." }`, capturing `reviewedByRole`.
- **`PATCH /api/leaves/:id/cancel`** *(Owner + `X-CSRF-Token`)* — Cancels the caller's own `pending` leave request and restores pending quota availability (`409 INVALID_LEAVE_STATUS_TRANSITION` if already reviewed).

---

## 7. Project & Membership Management (`/api/projects`)

### Lifecycle, Membership & RBAC Rules
- **Statuses & Priorities:** Status transitions follow `planning → active/on_hold/cancelled`, `active → planning/on_hold/completed/cancelled`, `on_hold → active/completed/cancelled`, `completed → active`, `cancelled` (terminal). Priorities: `low`, `medium`, `high`, `urgent`.
- **Automatic Lead Membership:** Creating a project atomically creates an active `lead` record in `ProjectMembers` for the project `owner` inside a MongoDB ACID transaction and writes `PROJECT_CREATED` to `ActivityLogs`.
- **Authorization:** `Admin` and `HR` read organization-wide projects (`HR` is read-only: `403` on mutations); `Admin` and `Manager` create/manage owned/lead projects; `Employee` reads only assigned active projects and cannot view unrelated project data.

### Endpoints

- **`GET /api/projects`** & **`GET /api/projects/my`** — Role-scoped project listing supporting `?search=`, `?status=`, `?priority=`, `?department=`, `?scope=my`, `?page=`, `?limit=`, `?sortBy=`, `?sortOrder=`. Includes aggregated `memberCount` and `taskStats`.
- **`GET /api/projects/:id`** — Full project details, `taskStats` breakdown, and `canManage` flag (`403 FORBIDDEN` for non-members/unrelated managers).
- **`POST /api/projects`** *(Admin, Manager + `X-CSRF-Token`)* — Creates a project with active `Department` & active `owner` validation (`409 DUPLICATE_PROJECT_CODE`).
- **`PATCH /api/projects/:id`** *(Admin or Project Lead Manager + `X-CSRF-Token`)* — Updates metadata, timeline, priority, or ownership (`Admin` only for owner transfer).
- **`PATCH /api/projects/:id/status`** *(Admin or Project Lead Manager + `X-CSRF-Token`)* — Enforces valid lifecycle transitions (`400 INVALID_STATUS_TRANSITION`).
- **`DELETE /api/projects/:id`** *(Admin or Project Lead Manager + `X-CSRF-Token`)* — Safely deletes projects with `0` tasks; rejects non-empty projects (`409 PROJECT_HAS_TASKS`).
- **`GET /api/projects/:id/members`** — Lists active project members enriched with live task `workload` and `onLeaveToday` / `activeLeaves` availability.
- **`GET /api/projects/:id/assignee-insights`** *(Admin, HR, Project Lead)* — Returns assignee `workload` metrics and non-blocking `leaveConflicts` for `?employeeId=&dueDate=YYYY-MM-DD`.
- **`POST /api/projects/:id/members`** *(Admin or Project Lead Manager + `X-CSRF-Token`)* — Adds active employee (`role`: `lead` or `member`; rejects duplicates `409` and inactive employees `400`).
- **`DELETE /api/projects/:id/members/:employeeId`** *(Admin or Project Lead Manager + `X-CSRF-Token`)* — Protects owner/last lead (`409 CANNOT_REMOVE_PROJECT_LEAD`) and members holding active open tasks (`409 MEMBER_HAS_ACTIVE_TASKS`).
- **`GET /api/projects/:id/activity`** — Paginated chronological `ActivityLog` history for the project.
- **`GET /api/projects/:id/tasks`** — Paginated tasks scoped to `:id` supporting all task filters.

---

## 8. Task Management, Kanban & Comments (`/api/tasks`)

### Workload Limit, Leave Warning & Completion Rules
- **Project Membership Requirement:** Task `assignee` (when set) must be an `active` employee and an active `ProjectMember` of `project` (`400 ASSIGNEE_NOT_PROJECT_MEMBER`).
- **Workload Enforcement:** Active tasks (`status !== "done"`) count toward `Employee.workloadLimit` (default `5`). Assigning an additional open task beyond `workloadLimit` returns `409 WORKLOAD_LIMIT_EXCEEDED`.
- **Non-Blocking Leave Conflict Warning:** If an assignee has an `approved` leave overlapping `dueDate` (or today if no due date), task creation/update still succeeds and returns `warnings: [{ code: "LEAVE_CONFLICT", message, leave }]`.
- **Kanban Transitions & `completedAt`:** Employees may move only their own assigned non-completed tasks across `todo`, `in_progress`, and `in_review` (`done` transitions and reopening `done` tasks rejected with `403 TASK_COMPLETION_FORBIDDEN`). Authorized project `Manager`s or `Admin`s may mark tasks `done` (automatically setting `completedAt` and clearing it if reopened) and recalculating `Project.progress` (`0–100%`) atomically. Task mutations on `cancelled` projects are blocked (`400 PROJECT_CANCELLED`). Overdue flags (`isOverdue` and `?overdue=true`) align with `Asia/Kolkata` workday boundaries.

### Endpoints

- **`GET /api/tasks`** — Accessible task listing supporting `?project=`, `?assignee=`, `?status=`, `?priority=`, `?overdue=true`, `?dueBefore=`, `?dueAfter=`, `?search=`, `?scope=my`, `?page=`, `?limit=`.
- **`GET /api/tasks/:id`** — Full task detail plus live `workload` and `warnings`.
- **`POST /api/tasks`** *(Admin or Project Member Manager + `X-CSRF-Token`)* — Creates task, enforces member/workload rules, logs `TASK_CREATED`/`TASK_ASSIGNED`, updates project progress, and returns `{ task, workload, warnings, projectProgress }`.
- **`PATCH /api/tasks/:id`** *(Admin or Project Member Manager + `X-CSRF-Token`)* — Edits task details, assignee, priority, due date, and hours.
- **`PATCH /api/tasks/:id/status`** *(Admin, Project Member Manager, or Assigned Employee up to `in_review` + `X-CSRF-Token`)* — Moves Kanban status (`todo`, `in_progress`, `in_review`, `done`), manages `completedAt`, and recalculates `projectProgress`.
- **`DELETE /api/tasks/:id`** *(Admin or Project Member Manager + `X-CSRF-Token`)* — Removes task & comments, logs `TASK_DELETED`, and updates `projectProgress`.
- **`GET /api/tasks/:id/comments`** — Lists task comments for authorized project readers (`403` for non-members).
- **`POST /api/tasks/:id/comments`** *(Admin or Active Project Member + `X-CSRF-Token`)* — Adds comment (`400` if blank) and appends `COMMENT_ADDED` activity log.
- **`GET /api/tasks/:id/activity`** — Returns chronological task activity history.

---

## 9. Role-Based Dashboards & Analytics (`/api/dashboard`, `/api/analytics`)

### Timezone, Date Validation & Scoping Rules
- **Timezone (`COMPANY_TIMEZONE`):** All daily attendance windows, "today" leave overlaps, overdue project/task cutoffs (`< todayUtc`), and report boundaries evaluate in `Asia/Kolkata`.
- **Date Range Filter (`?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD`):** Optional bounds defaulting to a 7-day rolling window ending on today's company workDate. Rejects malformed or invalid calendar dates (`400 VALIDATION_ERROR`), inverted ranges (`startDate > endDate`, `400 INVALID_DATE_RANGE`), and windows exceeding `366` days (`400 INVALID_DATE_RANGE`).
- **Role Scoping:**
  - `Admin` & `HR` -> `scope: "organization"` across the entire company.
  - `Manager` -> `scope: "team"`, strictly bounded to employees where `reportingManager` equals the manager's `Employee._id` plus projects where the manager is `owner` or an active `ProjectMember`.
  - `Employee` -> `scope: "personal"` on `/api/dashboard/overview`, showing only their own attendance, leave balances/requests, assigned tasks, and member projects. All `/api/analytics/*` routes return `403 FORBIDDEN` for `Employee`.

### Endpoints

- **`GET /api/dashboard/overview`** *(Authenticated: Admin, HR, Manager, Employee)* — Returns the role-scoped KPI summary, breakdowns, workload metrics, upcoming deadlines/project progress, and recent `ActivityLog` items computed via MongoDB aggregation pipelines. Supports `?startDate=&endDate=`.
- **`GET /api/analytics/reports`** *(Admin, HR, Manager)* — Returns full role-scoped aggregation payload (`scope`, `dateRange`, `employees`, `attendance`, `leaves`, `projects`, `tasks`, `workload`, `recentActivity`) powering the `/reports` Recharts visualizations.
- **`GET /api/analytics/workforce`** *(Admin, HR, Manager)* — Returns `{ scope, employees }` (totals, `byDepartment`, `byEmploymentType`).
- **`GET /api/analytics/attendance`** *(Admin, HR, Manager)* — Returns `{ scope, dateRange, attendance }` (today's present/late/checked-out/not-checked-in counts, percentage, daily `trends`).
- **`GET /api/analytics/leaves`** *(Admin, HR, Manager)* — Returns `{ scope, dateRange, leaves }` (`pendingRequests`, `onLeaveToday`, `byStatus`, `byType`).
- **`GET /api/analytics/projects`** *(Admin, HR, Manager)* — Returns `{ scope, projects, tasks }` (active/completed/overdue counts, `averageProgress`, `byStatus`, `byPriority`).
- **`GET /api/analytics/workload`** *(Admin, HR, Manager)* — Returns `{ scope, workload }` (top active employees ranked by `totalActiveTasks`, `highUrgentTasks`, `overdueTasks`, `utilizationPct`, `atOrOverLimit`, and today's attendance/leave availability).

---

## 10. Self-Service Account Settings (`/api/auth/settings`, `/profile`, `/change-password`)

### Security & Field Scoping Rules
- **Permitted Self-Service Profile Fields:** `firstName`, `lastName`, `phone`, `profileImage` (`http(s)` or relative `/` path only), `address` (`street`, `city`, `state`, `country`, `postalCode`), and `name` (when unlinked; synced cleanly when linked Employee names update).
- **Privileged Field Blocklist (`403 PRIVILEGE_ESCALATION`):** Any self-service payload containing `role`, `isActive`, `email`, `employeeId`, `department`, `designation`, `reportingManager`, `employmentType`, `employmentStatus`, `joiningDate`, `workloadLimit`, `password*`, or `tokenVersion` is rejected with `403`.
- **Password Rotation & Session Revocation:** Changing password requires verifying `currentPassword`, hashes with `bcrypt`, updates `passwordChangedAt`, increments `User.tokenVersion` (`+1`) so all previously issued JWT cookies/Bearer tokens fail immediately with `401 SESSION_REVOKED`, and rotates `wb_access_token` + `wb_csrf_token` cookies for the active caller session.

### Endpoints

- **`GET /api/auth/settings`** *(Authenticated)* — Returns `{ user, employee, security: { passwordChangedAt } }` without internal security fields (`passwordHash`, `tokenVersion`).
- **`PATCH /api/auth/profile`** *(Authenticated + `X-CSRF-Token`)* — Atomically updates permitted personal profile fields across `User` and linked `Employee` inside a MongoDB ACID transaction (`200 OK`, `400 VALIDATION_ERROR`, `403 PRIVILEGE_ESCALATION`).
- **`PATCH /api/auth/change-password`** *(Authenticated + `X-CSRF-Token` + `authLimiter`)* — Body `{ "currentPassword", "newPassword", "confirmPassword" }`. Returns `200 OK` with `{ user, passwordChangedAt, csrfToken, sessionsRevoked: true }`, `400 INVALID_CURRENT_PASSWORD` / `SAME_PASSWORD` / `VALIDATION_ERROR`.

---

## 11. In-App Notifications (`/api/notifications`)

### Model, Ownership & Workflow Triggers
- **Schema (`Notification`):** `{ recipient (User ObjectId), type, title, message, entityType, entityId, actionPath, isRead, readAt, timestamps }` with compound indexes `{ recipient: 1, createdAt: -1 }`, `{ recipient: 1, isRead: 1, createdAt: -1 }`, and `{ recipient: 1, dedupeKey: 1, createdAt: -1 }`.
- **Notification Types (`type`):** `leave_submitted`, `leave_approved`, `leave_rejected`, `task_assigned`, `task_status_changed` (milestone review/completion notifications), `project_member_added`, `project_updated` (material priority/timeline/status/ownership updates).
- **Privacy, Duplicate Suppression & Resilience:** Recipients see strictly their own notifications (`recipient === req.user.id`); cross-user read/delete attempts return `403 FORBIDDEN`; duplicate events within the active unread/5-minute dedupe window are suppressed; notification write failures are logged safely without aborting primary Leave/Task/Project operations; private leave reason notes are never leaked in notifications.

### Endpoints

- **`GET /api/notifications`** *(Authenticated)* — Paginated list sorted newest-first supporting `?page=1&limit=15&unreadOnly=true|false` (`meta.unreadCount` included).
- **`GET /api/notifications/unread-count`** *(Authenticated)* — Returns `{ unreadCount }` for the authenticated caller.
- **`PATCH /api/notifications/read-all`** *(Authenticated + `X-CSRF-Token`)* — Marks all unread caller notifications read (`{ modifiedCount, unreadCount: 0 }`).
- **`PATCH /api/notifications/:id/read`** *(Authenticated + `X-CSRF-Token`)* — Marks single caller-owned notification read (`400 INVALID_ID`, `403 FORBIDDEN`, `404 NOTIFICATION_NOT_FOUND`).
- **`DELETE /api/notifications/:id`** *(Authenticated + `X-CSRF-Token`)* — Deletes single caller-owned notification (`400 INVALID_ID`, `403 FORBIDDEN`, `404 NOTIFICATION_NOT_FOUND`).
