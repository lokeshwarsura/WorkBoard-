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

### `GET /api/health`
Returns runtime health, configured company timezone, late attendance cutoff, and live MongoDB connection status.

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
- **Token Transport:** JWT access tokens (`HS256`, `sub`, `role`, `tv` token version) are stored strictly in an **`HttpOnly` cookie** (`wb_access_token`, `SameSite=lax`, `Secure=true` in production). Tokens are **never** returned in JSON response bodies or stored in `localStorage`.
- **CSRF Protection:** Cookie-authenticated mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) require header `X-CSRF-Token` matching cookie `wb_csrf_token` (validated in constant time via `crypto.timingSafeEqual`).
- **Session Revocation:** `POST /api/auth/logout`, role updates, and account deactivation increment `User.tokenVersion` so captured pre-logout/stale-role tokens are rejected with `401 SESSION_REVOKED`.
- **Public Registration:** Disabled by design (`/api/auth/register` returns `404`). Only `Admin` and `HR` provision accounts via `POST /api/auth/users`.

### Endpoints

#### `POST /api/auth/login`
Authenticates an active user, updates `lastLoginAt`, sets `wb_access_token` (`HttpOnly`) and `wb_csrf_token` cookies.

- **Auth Required:** No (Rate-limited: `20` requests / `15` min)
- **Request Body:** `{ "email": "admin@workboard.io", "password": "••••••••" }`
- **Responses:**
  - `200 OK` – Returns `{ user, csrfToken }` (never includes `passwordHash` or `accessToken`)
  - `400 VALIDATION_ERROR` – Missing/invalid email or empty password
  - `401 INVALID_CREDENTIALS` – Generic `"Invalid email or password"`
  - `403 ACCOUNT_INACTIVE` – Account deactivated

#### `POST /api/auth/logout`
Revokes the active session (`tokenVersion += 1`) and clears auth/CSRF cookies.

- **Auth Required:** Yes (`authenticate` + `X-CSRF-Token`)
- **Responses:** `200 OK` (`{ loggedOut: true }`), `401 UNAUTHORIZED`, `403 CSRF_VALIDATION_FAILED`

#### `GET /api/auth/me`
Restores the current authenticated user's profile and ensures CSRF token availability for SPA sessions.

- **Auth Required:** Yes (`authenticate`)
- **Responses:** `200 OK` (`{ user, csrfToken }`), `401 UNAUTHORIZED` / `TOKEN_EXPIRED` / `SESSION_REVOKED`, `403 ACCOUNT_INACTIVE`

#### `GET /api/auth/users`
Paginated user account listing with search (`?search=`), role (`?role=`), and status (`?isActive=`) filters.

- **Auth Required:** Yes (`Admin`, `HR`)
- **Responses:** `200 OK` (paginated user list without `passwordHash`), `403 FORBIDDEN`

#### `POST /api/auth/users`
Creates a new user account. Defaults strictly to `employee`. `HR` attempts to pass elevated roles (`admin`, `hr`, `manager`) are rejected with `403 PRIVILEGE_ESCALATION`.

- **Auth Required:** Yes (`Admin`, `HR`) + `X-CSRF-Token`
- **Request Body:** `{ "name": "Kavya Reddy", "email": "kavya@workboard.io", "password": "StrongPassword1!", "role": "employee" }`
- **Responses:** `201 Created`, `400 VALIDATION_ERROR`, `403 FORBIDDEN` / `PRIVILEGE_ESCALATION`, `409 DUPLICATE_EMAIL`

#### `GET /api/auth/users/:id`
Fetches a user record enforcing resource-level ownership (`Admin`, `HR`, or the user's own `id`).

- **Auth Required:** Yes (`Admin`, `HR`, or Self)
- **Responses:** `200 OK`, `400 VALIDATION_ERROR`, `403 FORBIDDEN`, `404 USER_NOT_FOUND`

#### `PATCH /api/auth/users/:id/role`
Updates a user's role (`admin`, `hr`, `manager`, `employee`) and revokes stale sessions (`tokenVersion += 1`). Admin cannot demote themselves.

- **Auth Required:** Yes (`Admin` only) + `X-CSRF-Token`
- **Request Body:** `{ "role": "manager" }`
- **Responses:** `200 OK`, `400 CANNOT_DEMOTE_SELF` / `VALIDATION_ERROR`, `403 FORBIDDEN`, `404 USER_NOT_FOUND`

#### `PATCH /api/auth/users/:id/status`
Activates or deactivates an account (`isActive: boolean`) and revokes sessions when deactivated. Admin cannot deactivate themselves.

- **Auth Required:** Yes (`Admin` only) + `X-CSRF-Token`
- **Request Body:** `{ "isActive": false }`
- **Responses:** `200 OK`, `400 CANNOT_DEACTIVATE_SELF`, `403 FORBIDDEN`, `404 USER_NOT_FOUND`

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
- **`DELETE /api/departments/:id`** — Blocks deletion with `409 DEPARTMENT_HAS_EMPLOYEES` if any employees reference the department.

---

## 4. Employee Management (`/api/employees`)

### Permissions & Field Scoping
- **`Admin`, `HR`:** Full directory visibility, employee creation (`POST`), profile updates (`PATCH`), and status changes (`PATCH /:id/status`; HR cannot modify an Admin user's status).
- **`Manager`:** Views full details (including `phone`, `address`) for self and direct reports (`?scope=team`), and directory-safe projection for other peers (`403` on mutations).
- **`Employee`:** Views complete personal profile (`GET /api/employees/me` or own ID) and directory-safe projection for peers without personal `phone`/`address` (`403` on mutations).
- **`DELETE /api/employees/:id`:** `Admin` only (blocks deleting self, department heads, or managers with direct reports).

### Endpoints

- **`GET /api/employees`** — Paginated directory supporting `?search=` (name, email, employeeId, designation), `?department=`, `?employmentStatus=`, `?employmentType=`, `?scope=team`, `?sortBy=joiningDate|firstName|employeeId`, `?sortOrder=asc|desc`.
- **`GET /api/employees/me`** — Returns the authenticated caller's complete linked Employee profile (`404 EMPLOYEE_PROFILE_NOT_FOUND` if unlinked).
- **`GET /api/employees/:id`** — Role-scoped employee profile (`400 INVALID_ID`, `404 EMPLOYEE_NOT_FOUND`).
- **`POST /api/employees`** — Atomically creates `User` (defaulting strictly to `employee` role, rejecting HR elevation with `403 PRIVILEGE_ESCALATION`) and `Employee` inside a MongoDB ACID transaction (`201`). Validates active `department` and `reportingManager`, never returning `password` or `passwordHash`.
- **`PATCH /api/employees/:id`** — Updates employee fields inside a transaction, prevents circular `reportingManager` hierarchies (`400 CIRCULAR_REPORTING_HIERARCHY`), and synchronizes `User.name` / `User.email`. Blocks changing `role` or `password` (`403`).
- **`PATCH /api/employees/:id/status`** — `{ "employmentStatus": "active" | "inactive" | "terminated" }`. Atomically syncs `User.isActive` and increments `User.tokenVersion` to immediately revoke sessions for inactive/terminated employees.
- **`DELETE /api/employees/:id`** — Blocks `409 EMPLOYEE_IS_DEPARTMENT_HEAD` / `EMPLOYEE_HAS_DIRECT_REPORTS`; when unreferenced, deletes both `Employee` and linked `User` inside a transaction.

---

_Additional endpoint groups (`/api/attendance`, `/api/leaves`, `/api/projects`, `/api/project-members`, `/api/tasks`, `/api/comments`, `/api/notifications`, `/api/dashboard`, `/api/analytics`) will be documented incrementally as Phases 5–8 are implemented and verified._
