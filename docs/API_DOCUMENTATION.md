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

_Additional endpoint groups (`/api/employees`, `/api/departments`, `/api/attendance`, `/api/leaves`, `/api/projects`, `/api/project-members`, `/api/tasks`, `/api/comments`, `/api/notifications`, `/api/dashboard`, `/api/analytics`) will be documented incrementally as Phases 4–8 are implemented and verified._
