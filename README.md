# WorkBoard — Employee & Project Management Platform

**People. Projects. Productivity.**

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express.js-4.x-000000?style=flat-square&logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB_Atlas-Mongoose_8-47A248?style=flat-square&logo=mongodb&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)

**WorkBoard** is a unified MERN-stack web application built for the **Frigga Cloud Software Developer Intern practical assessment**. It solves the operational disconnect between HR administration and engineering delivery by uniting **WorkEase** (employee directory, departments, timezone-enforced attendance, leave workflows) and **TeamBoard** (projects, team memberships, workload-aware task assignment, Kanban workflows, activity audit logs) into one role-secured platform backed by MongoDB Atlas ACID transactions.

---

## Table of Contents

- [Project Highlights](#project-highlights)
- [Screenshots and Demo](#screenshots-and-demo)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [User Roles and Permissions](#user-roles-and-permissions)
- [Core Application Workflows](#core-application-workflows)
- [Project Structure](#project-structure)
- [Database Design](#database-design)
- [Installation and Setup](#installation-and-setup)
- [Running the Application](#running-the-application)
- [API Documentation](#api-documentation)
- [Testing and Quality Assurance](#testing-and-quality-assurance)
- [Security Implementation](#security-implementation)
- [AI-Assisted Development — CodeZero](#ai-assisted-development--codezero)
- [Deployment](#deployment)
- [Known Limitations](#known-limitations)
- [Future Improvements](#future-improvements)
- [Author and Project Information](#author-and-project-information)

---

## Project Highlights

- **Authentication & Role-Based Access:** Cookie-backed JWT authentication (`HttpOnly`), double-submit CSRF protection, disabled public self-registration, and server-side RBAC across `Admin`, `HR`, `Manager`, and `Employee`.
- **Workforce Management:** Transactional employee onboarding (creating `User` + `Employee` atomically), directory search/filtering/sorting/pagination, circular reporting-line prevention, department headcounts, and referential integrity deletion guards.
- **Attendance & Leave Management:** Server-clock check-in/check-out in configured `Asia/Kolkata` timezone with automatic `09:30` late classification, duplicate daily record index enforcement, reporting-line leave approval rules, quota balances, and overlap checks.
- **Project, Task & Kanban Delivery:** Project lifecycle governance, automatic owner `lead` membership, employee `workloadLimit` checks, non-blocking approved-leave conflict warnings on assignment, interactive Kanban workflow transitions, comments, and `ActivityLog` history.
- **Role-Based Dashboards & Analytics:** MongoDB aggregation pipelines powering tailored `organization`, `team`, and `personal` dashboards plus six interactive Recharts analytics visualizations (`/reports`) with validated `YYYY-MM-DD` date windows.
- **Account Settings & In-App Notifications:** Self-service profile editing with privileged field tamper blocking, password change with `tokenVersion` session revocation, and real-time-polled private `NotificationBell` alerts with deep linking.

---

## Screenshots and Demo

All 17 captures in [`docs/screenshots/`](docs/screenshots/) were recorded directly from live headless Chrome (`Chrome/159.0.8154.107`) QA sessions connected to the MongoDB Atlas development database across desktop (`1280×800`), tablet (`768×1024`), and mobile (`375×812`) viewports.

### Desktop Core Views (`1280×800`)

| Login & Session Auth | Admin Organization Dashboard |
| :---: | :---: |
| ![WorkBoard Login Screen](docs/screenshots/01-login-desktop.png) | ![Admin Organization Dashboard](docs/screenshots/02-admin-dashboard-desktop.png) |

| HR Dashboard | Manager Team Dashboard |
| :---: | :---: |
| ![HR Organization Dashboard](docs/screenshots/03-hr-dashboard-desktop.png) | ![Manager Team Dashboard](docs/screenshots/04-manager-dashboard-desktop.png) |

| Employee Personal Dashboard | Employee Directory |
| :---: | :---: |
| ![Employee Personal Dashboard](docs/screenshots/05-employee-dashboard-desktop.png) | ![Employee Directory](docs/screenshots/06-employees-desktop.png) |

| Attendance Tracking (`Asia/Kolkata`) | Leave Management |
| :---: | :---: |
| ![Attendance Tracking](docs/screenshots/07-attendance-desktop.png) | ![Leave Management](docs/screenshots/08-leaves-desktop.png) |

| Projects & Progress | Task Board View |
| :---: | :---: |
| ![Projects Overview](docs/screenshots/09-projects-desktop.png) | ![Tasks View](docs/screenshots/10-tasks-desktop.png) |

| Analytics & Reports (Recharts) | Account Settings |
| :---: | :---: |
| ![Analytics Reports](docs/screenshots/11-reports-desktop.png) | ![Account Settings](docs/screenshots/12-settings-desktop.png) |

### Notifications & Responsive Layouts (`768×1024` & `375×812`)

| In-App Notifications (`1280×800`) | Tablet Dashboard (`768×1024`) |
| :---: | :---: |
| ![Notification Popover](docs/screenshots/13-notifications-desktop.png) | ![Tablet Dashboard](docs/screenshots/14-dashboard-tablet.png) |

| Mobile Dashboard (`375×812`) | Mobile Navigation Drawer (`375×812`) | Mobile Reports (`375×812`) |
| :---: | :---: | :---: |
| ![Mobile Dashboard](docs/screenshots/15-dashboard-mobile.png) | ![Mobile Navigation](docs/screenshots/16-navigation-mobile.png) | ![Mobile Reports](docs/screenshots/17-reports-mobile.png) |

> **Note:** Standalone screenshots specifically dedicated to the Department Detail modal and the `/kanban` board drag/column screen were not captured in the 17-image set (both routes are covered in automated UI tests and were verified interactively during Chrome QA; dedicated static captures can be added if needed). Public live deployment screenshots await external Vercel/Render deployment.

---

## Technology Stack

| Layer | Technologies | Purpose in WorkBoard |
| :--- | :--- | :--- |
| **Database** | MongoDB Atlas (Replica Set), Mongoose 8 | Schema modeling, compound indexes, aggregation pipelines, and multi-document ACID transactions (`startSession` / `withTransaction`). |
| **Backend** | Node.js, Express.js 4, `express-validator`, `morgan` | Modular layered REST API (`Routes → Middleware → Validators → Controllers → Services → Models`), centralized error normalization, request validation, and structured logging. |
| **Frontend** | React 18, Vite 7, JavaScript, Tailwind CSS 3, React Router DOM 7 | Component-based SPA, lazy route code-splitting (`React.lazy` + Rollup `manualChunks`), responsive Tailwind layouts, and protected role routing. |
| **UI & Charts** | Lucide React, Recharts 3, Axios | Consistent iconography, live backend-driven analytics charts, and credentialed HTTP client with automatic `X-CSRF-Token` injection. |
| **Security** | `jsonwebtoken`, `bcryptjs`, `helmet`, `cors`, `cookie-parser`, `express-rate-limit`, `express-mongo-sanitize` | `HttpOnly` JWT session cookies, constant-time double-submit CSRF checks, password hashing, strict origin CORS allowlist, rate limiting, and NoSQL operator sanitization. |
| **Testing** | Jest 29, Supertest, Vitest 5, React Testing Library | Backend unit & isolated Atlas integration suites (`workboard_test`) plus frontend route/component regression suites. |

---

## System Architecture

WorkBoard separates transport, validation, business logic, and persistence cleanly on the backend while using credentialed same-origin/CORS HTTP communication from the React frontend:

```mermaid
flowchart LR
    subgraph Client["React + Vite Frontend (client/)"]
        UI["Pages & Lazy Views"]
        AC["AuthContext & ProtectedRoute / RoleRoute"]
        API["Axios apiClient (withCredentials + X-CSRF-Token)"]
        UI --> AC --> API
    end

    subgraph Edge["Production Reverse Proxy (Optional)"]
        PX["Vercel /api/* Rewrite Proxy"]
    end

    subgraph Server["Express 4 API (server/)"]
        MW["Helmet · CORS · Cookie Parser · Sanitizer · Rate Limit"]
        AUTH["authenticate (JWT Cookie) + csrfProtection + authorizeRoles"]
        VAL["express-validator Middleware"]
        CTRL["Controllers (HTTP Envelope Formatting)"]
        SVC["Services (Business Rules + ACID Transactions)"]
        MDL["Mongoose Models (11 Schemas)"]
        MW --> AUTH --> VAL --> CTRL --> SVC --> MDL
    end

    DB[("MongoDB Atlas Replica Set\nworkboard / workboard_prod / workboard_test")]

    API -->|HTTPS /api/*| PX
    PX --> MW
    API -.->|Dev Vite Proxy| MW
    MDL <--> DB
```

### Request / Response Lifecycle

1. **Client Dispatch:** React Context and page services call `apiClient` (`VITE_API_BASE_URL` or `/api` via proxy) with `withCredentials: true`, attaching `X-CSRF-Token` automatically on `POST`, `PUT`, `PATCH`, and `DELETE` requests.
2. **Security Gate:** Express verifies CORS origin allowlist (`CLIENT_URL`), sanitizes `$`/`.` keys, enforces rate limits, validates the `HttpOnly` JWT (`wb_access_token`) + `User.tokenVersion`, and verifies double-submit CSRF tokens in constant time.
3. **Validation & Business Execution:** Validators reject malformed IDs, invalid calendar dates, and missing fields before controllers invoke transactional services and Mongoose pipelines.
4. **Standardized Response Envelope:** Every response returns `{ success, message, data, meta? }` or normalized `{ success: false, message, errorCode, errors? }` with stack traces suppressed in production.

---

## User Roles and Permissions

Authorization is enforced on every Express route and service layer; UI hiding is strictly supplementary.

| Capability | Admin | HR | Manager | Employee |
| :--- | :---: | :---: | :---: | :---: |
| User accounts provisioning (`/users`, default role `employee`) | Create / View / Update Role & Status | Create / View (`employee` role only) | Denied (`403`) | Denied (`403`) |
| Department create / deactivate / delete | Full CRUD | Edit metadata only | Read active | Read active |
| Employee onboarding & lifecycle updates | Full CRUD & status | Full CRUD & status (except Admin status) | Read team full profile / peer directory | Read self full profile / peer directory |
| Attendance check-in/out & history | Org-wide history + self check-in | Org-wide history + self check-in | Direct reports + self check-in | Personal attendance only |
| Leave approval / rejection | Org-wide (non-self) | Org-wide (non-self) | Direct reports only (non-self) | Apply & cancel own pending only |
| Projects & membership management | All projects & ownership | Read-only org visibility | Create & manage owned/lead projects | Read assigned projects only |
| Tasks & Kanban transitions | All transitions (`todo` → `done`) | Read-only | Project tasks (`todo` → `done`) | Assigned tasks (`todo` → `in_review` only; cannot mark `done`) |
| Dashboards & Recharts analytics (`/reports`) | Organization scope + Reports | Organization scope + Reports | Team/project scope + Reports | Personal dashboard only (`403` on `/reports`) |
| Self-service settings & private notifications | Own settings & own notifications | Own settings & own notifications | Own settings & own notifications | Own settings & own notifications |

---

## Core Application Workflows

1. **Authentication & Session Lifecycle:** Users authenticate via `POST /api/auth/login`. The backend sets `wb_access_token` (`HttpOnly`) and `wb_csrf_token`, updates `lastLoginAt`, and restores sessions via `GET /api/auth/me`. Logging out (`POST /api/auth/logout`) or changing password increments `User.tokenVersion`, invalidating previously issued tokens immediately.
2. **Employee Onboarding:** `Admin` or `HR` creates employees (`POST /api/employees`), atomically provisioning both `User` (strictly defaulting to `employee`) and `Employee` inside a MongoDB ACID transaction while validating department existence and preventing reporting hierarchy cycles.
3. **Attendance Check-In / Check-Out:** Employees check in once per canonical `Asia/Kolkata` workday (`{ employee, workDate }` unique index). Check-ins at or before `09:30` are stamped `present`; check-ins after `09:30` are stamped `late`. Check-out records closing timestamps and calculates `workDurationMinutes`.
4. **Leave Submission & Approval:** Submitting a leave validates calendar bounds, blocks overlapping `pending`/`approved` dates, verifies annual quota headroom inside a transaction, and notifies the reporting manager. Approvals/rejections block self-review (`403 SELF_LEAVE_REVIEW_FORBIDDEN`) and notify the requester.
5. **Project, Membership, Task & Kanban Delivery:** Creating a project auto-enrolls the owner as `lead`. Task assignment verifies active project membership, enforces `Employee.workloadLimit` (`409 WORKLOAD_LIMIT_EXCEEDED`), surfaces non-blocking approved-leave conflict warnings (`LEAVE_CONFLICT`), notifies the assignee, and recalculates project `progress` % atomically as tasks reach `done`.
6. **In-App Notifications:** Leave decisions, task assignments, milestone transitions (`in_review`, `done`), project additions, and material project updates dispatch suppressed/deduplicated private notifications (`Notification`) without aborting primary workflows if a non-critical notification write fails.
7. **Analytics & Reporting:** MongoDB `$match`, `$group`, and `$lookup` aggregation pipelines compute live workforce, attendance trends, leave breakdowns, project delivery, and workload metrics scoped cleanly by caller role and `Asia/Kolkata` workday boundaries.

---

## Project Structure

```text
WorkBoard/
├── .env.example                 # Root environment template (reference only)
├── .gitignore                   # Excludes .env*, node_modules/, dist/, logs/, coverage/
├── render.yaml                  # Render Free web service blueprint (rootDir: server)
├── README.md                    # Project documentation
├── client/                      # React + Vite + Tailwind CSS SPA
│   ├── .env.example             # Frontend env template (VITE_API_BASE_URL)
│   ├── index.html               # HTML shell + inline SVG favicon
│   ├── package.json             # Client dependencies & build/test scripts
│   ├── vercel.json              # Vercel SPA rewrites + security response headers
│   ├── vite.config.js           # Dev /api proxy, Vitest config, Rollup chunk splitting
│   └── src/
│       ├── components/          # Reusable UI, modals, Kanban board, Recharts charts, layout
│       ├── context/             # AuthContext (session restore & state sync)
│       ├── hooks/               # Custom hooks (useDebounce)
│       ├── pages/               # Route-level pages (lazy-loaded in App.jsx)
│       ├── services/            # Axios apiClient (CSRF interceptor) & domain API modules
│       ├── tests/               # 8 Vitest + React Testing Library suites
│       └── utils/               # Navigation RBAC matrix & formatting helpers
├── server/                      # Node.js + Express + Mongoose REST API
│   ├── .env.example             # Backend env template (no real secrets)
│   ├── app.js                   # Express middleware pipeline (Helmet, CORS, sanitize, routes)
│   ├── server.js                # HTTP listener & graceful SIGINT/SIGTERM/rejection shutdown
│   ├── package.json             # Server scripts (start, dev, seed, bootstrap:prod, test)
│   ├── config/                  # env.js validation, db.js connection, domain constants.js
│   ├── controllers/             # Thin HTTP controller layer
│   ├── middleware/              # authenticate, csrfProtection, authorizeRoles, rateLimit, errors
│   ├── models/                  # 11 Mongoose models + compound indexes
│   ├── routes/                  # Modular Express routers mounted under /api
│   ├── services/                # Business logic & MongoDB ACID transactions
│   ├── tests/                   # 12 Jest + Supertest suites (isolated *_test DB)
│   ├── utils/                   # jwt.utils, timezone, logger, seed.js, bootstrapProd.js
│   └── validators/              # express-validator rules per resource
└── docs/
    ├── API_DOCUMENTATION.md     # Complete REST endpoint & error-code specification
    ├── CODE0_USAGE.md           # Code0 (CodeZero) prompt & verification log
    ├── DEPLOYMENT_GUIDE.md      # Production Vercel + Render + Atlas deployment runbook
    ├── END_TO_END_TEST_REPORT.md# Phase 9 QA audit, fixes & Chrome walkthrough ledger
    ├── PHASE_VERIFICATION.md    # Phase 1–9 cumulative verification record
    └── screenshots/             # 17 live Chrome desktop/tablet/mobile captures
```

---

## Database Design

WorkBoard uses **11 MongoDB collections** managed via Mongoose schemas with schema-level hooks, field redaction (`toJSON`), and query indexes:

| Collection / Model | Key Fields | Primary Relationships & Indexes |
| :--- | :--- | :--- |
| **`Users`** (`User`) | `name`, `email`, `passwordHash` (`select: false`), `role`, `isActive`, `lastLoginAt`, `passwordChangedAt`, `tokenVersion` | `1:1` partial unique `employee` → `Employee`; `{ email }` unique, `{ role, isActive }`. |
| **`Employees`** (`Employee`) | `employeeId`, `firstName`, `lastName`, `email`, `phone`, `profileImage`, `designation`, `employmentType`, `joiningDate`, `employmentStatus`, `workloadLimit`, `address` | `1:1` `user` → `User`, `N:1` `department` → `Department`, self-ref `reportingManager` → `Employee`; text search + `{ department, employmentStatus }`. |
| **`Departments`** (`Department`) | `name`, `code`, `description`, `isActive` | `departmentHead` → `Employee`; unique `code`, case-insensitive unique `name` collation. |
| **`Attendances`** (`Attendance`) | `workDate` (`YYYY-MM-DD`), `checkInAt`, `checkOutAt`, `workDurationMinutes`, `status`, `notes` | `employee` → `Employee`; unique compound `{ employee, workDate }`, `{ workDate, status }`. |
| **`LeaveRequests`** (`LeaveRequest`) | `leaveType`, `startDate`, `endDate`, `totalDays`, `reason`, `status`, `reviewedAt`, `reviewComment` | `employee` → `Employee`, `reviewedBy` → `Employee`; `{ employee, status, startDate }`. |
| **`Projects`** (`Project`) | `name`, `projectCode`, `description`, `startDate`, `endDate`, `status`, `priority`, `progress` | `owner` → `Employee`, `department` → `Department`; unique `projectCode`, `{ status, priority, endDate }`. |
| **`ProjectMembers`** (`ProjectMember`) | `role` (`lead` \| `member`), `joinedAt`, `isActive` | `project` → `Project`, `employee` → `Employee`; unique `{ project, employee }`. |
| **`Tasks`** (`Task`) | `title`, `description`, `priority`, `status`, `dueDate`, `estimatedHours`, `actualHours`, `tags`, `completedAt` | `project` → `Project`, `assignee` → `Employee`, `reporter` → `Employee`; `{ project, status, createdAt }`, `{ assignee, status, dueDate }`. |
| **`Comments`** (`Comment`) | `content` | `task` → `Task`, `author` → `Employee`; `{ task, createdAt }`. |
| **`Notifications`** (`Notification`) | `type`, `title`, `message`, `entityType`, `entityId`, `actionPath`, `isRead`, `readAt`, `dedupeKey` | `recipient` → `User`; `{ recipient, createdAt }`, `{ recipient, isRead, createdAt }`, `{ recipient, dedupeKey, createdAt }`. |
| **`ActivityLogs`** (`ActivityLog`) | `action`, `description` | `actor` → `Employee`, `project` → `Project`, optional `task` → `Task`; `{ project, createdAt }`, `{ task, createdAt }`. |

---

## Installation and Setup

### 1. Prerequisites

- **Node.js `v18+`** (verified locally on `v24.15.0`) and **npm**
- **MongoDB Atlas cluster** with replica set enabled (required for ACID multi-document transactions)

### 2. Clone Repository & Install Dependencies

```bash
git clone https://github.com/lokeshwarsura/WorkBoard-.git
cd WorkBoard-
npm --prefix server install
npm --prefix client install
```

### 3. Configure Environment Files

Copy the templates without committing real credentials:

```bash
# Backend
cp server/.env.example server/.env

# Frontend (optional locally because Vite proxies /api to http://localhost:5000)
cp client/.env.example client/.env
```

Required **backend environment variable names** (`server/.env`):

| Variable | Description | Example / Default |
| :--- | :--- | :--- |
| `NODE_ENV` | Runtime mode (`development`, `test`, or `production`) | `development` |
| `PORT` | HTTP server port | `5000` |
| `CLIENT_URL` | Comma-separated allowed CORS origins (never `*`) | `http://localhost:5173` |
| `MONGO_URI` | MongoDB Atlas replica-set URI (`/workboard` dev, `/workboard_prod` prod) | `mongodb+srv://...` *(or standard `mongodb://...` hosts)* |
| `MONGO_TEST_URI` | Optional isolated test DB URI (defaults automatically to `*_test`) | *(empty)* |
| `JWT_SECRET` | Cryptographic secret (`>= 32` chars required in production) | `<64-char-random-secret>` |
| `JWT_EXPIRES_IN` | JWT & cookie lifetime | `1d` |
| `JWT_COOKIE_NAME` | `HttpOnly` auth cookie identifier | `wb_access_token` |
| `CSRF_COOKIE_NAME` | Double-submit CSRF cookie identifier | `wb_csrf_token` |
| `COOKIE_SAME_SITE` | Cookie `SameSite` policy | `lax` |
| `COMPANY_TIMEZONE` | IANA company timezone for attendance & analytics | `Asia/Kolkata` |
| `ATTENDANCE_LATE_CUTOFF` | 24-hour late arrival cutoff | `09:30` |

Required **frontend environment variable name** (`client/.env`):

- `VITE_API_BASE_URL` — `http://localhost:5000/api` for local dev (or `/api` when hosted with a same-origin proxy rewrite). Never store backend secrets in `VITE_*` variables.

> **Windows Atlas Note:** On Windows environments running Node.js `c-ares` where `mongodb+srv://` lookups fail with `querySrv ECONNREFUSED 127.0.0.1`, use MongoDB Atlas's standard multi-host `mongodb://` connection string in `server/.env`.

---

## Running the Application

1. **Seed Local Development Data (Development/Test Only — automatically blocked when `NODE_ENV=production`):**
   ```bash
   npm --prefix server run seed
   ```
   Seeds 3 departments (`ENG`, `HR`, `PROD`) and 4 role accounts (`admin@workboard.io`, `hr@workboard.io`, `manager@workboard.io`, `employee@workboard.io`) using `SEED_DEMO_PASSWORD` or the development fallback password (`WorkBoard@123`).

2. **Start Backend & Frontend Development Servers:**
   ```bash
   # Terminal 1 — Express REST API (http://localhost:5000)
   npm --prefix server run dev

   # Terminal 2 — React + Vite SPA (http://localhost:5173)
   npm --prefix client run dev
   ```

3. **Verify Local URLs:**
   - Application UI: `http://localhost:5173/login`
   - System Connectivity Page: `http://localhost:5173/status`
   - API Health & Status Endpoints: `http://localhost:5000/api/health`, `http://localhost:5000/api/status`

---

## API Documentation

Full endpoint specs, request/response envelopes, RBAC permissions, and error codes are documented in **[`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md)**.

| Module | Base Path | Key Capabilities |
| :--- | :--- | :--- |
| **System & Health** | `/api/health`, `/api/status` | Live MongoDB Atlas status (`200`/`503`), timezone policy, prod DB metadata redaction |
| **Auth & Settings** | `/api/auth` | Login, logout, `/me` session restore, Admin/HR user provisioning, `/settings`, `/profile`, `/change-password` |
| **Departments** | `/api/departments` | Unique code/name CRUD, active headcounts, deactivation & project reference guards |
| **Employees** | `/api/employees` | Transactional onboarding, `/me`, role-scoped projections, cycle-safe manager checks, status sync |
| **Attendance** | `/api/attendance` | `Asia/Kolkata` check-in/out, `09:30` late marking, work duration calculation, scoped logs |
| **Leaves** | `/api/leaves` | Transactional requests, annual/sick/casual balances, overlap blocks, reporting-line approval |
| **Projects** | `/api/projects` | Code uniqueness, auto owner `lead`, status lifecycle, member workload/leave insights, activity log |
| **Tasks** | `/api/tasks` | Membership enforcement, `workloadLimit`, leave warnings, role Kanban status rules, comments |
| **Dashboards** | `/api/dashboard` | `GET /api/dashboard/overview` scoped to `organization`, `team`, or `personal` |
| **Analytics** | `/api/analytics` | Date-filtered Recharts aggregations (`reports`, `workforce`, `attendance`, `leaves`, `projects`, `workload`) |
| **Notifications** | `/api/notifications` | Caller-owned alerts, unread count, mark-read, mark-all-read, delete |

---

## Testing and Quality Assurance

### Automated Test Suites & Build Commands

```bash
# Backend unit & isolated Atlas integration suite (uses *_test database cleanly)
npm --prefix server test

# Frontend Vitest component & route guard suite
npm --prefix client test

# Frontend Vite production bundle
npm --prefix client run build
```

### Verification Summary

| Check Type | Scope & Execution Method | Result Status |
| :--- | :--- | :--- |
| **Backend Automated (`Jest + Supertest`)** | Unit tests (`phase2`, `auth.service`, prod bootstrap checks) + integration/security suites (`workboard_test`) covering auth, CSRF, RBAC, ACID transactions, IST timezones, dashboards, settings, notifications, E2E scenarios 1–10 | `12/12` suites, `81/81` tests passed *(see [`docs/END_TO_END_TEST_REPORT.md`](docs/END_TO_END_TEST_REPORT.md))* |
| **Frontend Automated (`Vitest + RTL`)** | Mocked API/component suites covering login/guards, Admin/HR/Manager/Employee screens, dashboards, reports, settings, notifications, Kanban restrictions | `8/8` files, `31/31` tests passed |
| **Frontend Production Build (`Vite`)** | Lazy route splitting + Rollup `manualChunks` production bundle | `2310` modules built with `0` warnings (`33.57 kB` entry JS) |
| **Browser Responsive QA (`Headless Chrome 159`)** | Executed via CDP against local Node + MongoDB Atlas `workboard` across all 4 demo accounts and `1280×800`, `768×1024`, `375×812` viewports | Passed (`0px` overflow, `0` console/page/404/429/500 errors, `17` PNG captures) |
| **Live Production Deployment Check** | Public Render + Vercel + `workboard_prod` live verification | **Pending External Hosting Setup** *(local/dev verified only; not yet deployed publicly)* |
| **CodeZero VS Code Activities** | Genuine developer CodeZero prompts and verification in VS Code | **Pending Manual Developer Runs** (`0 / 3–5` logged in [`docs/CODE0_USAGE.md`](docs/CODE0_USAGE.md)) |

---

## Security Implementation

- **Token Transport:** `HS256` JWT stored exclusively in **`HttpOnly`** cookie (`wb_access_token`) with `SameSite=Lax` (or configured policy) and `Secure=true` in production; never persisted in `localStorage` or returned in JSON response bodies.
- **Double-Submit CSRF Protection:** Mutating cookie-authenticated endpoints verify header `X-CSRF-Token` against cookie `wb_csrf_token` using constant-time `crypto.timingSafeEqual`.
- **Password & Session Revocation:** Passwords are salted and hashed with `bcryptjs` (`12` rounds outside test mode). Logout, password change, role modification, and account deactivation increment `User.tokenVersion` to immediately invalidate stale tokens (`401 SESSION_REVOKED`).
- **Authorization & Input Safety:** Public `/api/auth/register` is disabled (`404`); privileged fields (`role`, `isActive`, `workloadLimit`, etc.) are rejected on self-service routes (`403 PRIVILEGE_ESCALATION`); inputs are validated via `express-validator`, sanitized with `express-mongo-sanitize`, throttled with `express-rate-limit` (`authLimiter` + `apiLimiter`), hardened via `helmet` and strict CORS origin allowlisting, and scrubbed of internal stack traces and Atlas cluster hostnames in production.
- **Environment Protection:** `.env` files remain excluded by `.gitignore`, secret values are redacted from logs (`logger.js`), and `seed.js` refuses execution when `NODE_ENV=production`.

---

## AI-Assisted Development — CodeZero

- **Planned Role:** Use the **Code0 (CodeZero) VS Code extension** alongside engineering implementation to perform `3–5` genuine code reviews and security/architecture checks, verifying suggestions against automated tests.
- **Current Honest Status (`0 / 3–5` Executed):** Six ready-to-run review prompts covering Phases 3–8 (`Activities #1–#6`) and the documentation template are prepared in **[`docs/CODE0_USAGE.md`](docs/CODE0_USAGE.md)**. None are marked complete because the actual CodeZero extension sessions remain pending manual developer execution in VS Code; no AI outputs have been fabricated.

---

## Deployment

- **Deployment Status:** **`PREPARED`** *(Repository configurations, security templates, `GET /api/status`, and secure bootstrap scripts are ready; external Render, Vercel, and Atlas production provisioning has not yet been executed.)*
- **Target Architecture:** **Vercel (Hobby)** React SPA with `client/vercel.json` same-origin `/api/*` rewrite proxy → **Render (Free)** Node/Express API (`render.yaml`, `rootDir: server`) → **MongoDB Atlas** isolated `workboard_prod` database with a dedicated least-privilege database user.
- Full step-by-step setup, environment variables, Render/Vercel configuration, `npm --prefix server run bootstrap:prod` account provisioning, and troubleshooting instructions are documented in **[`docs/DEPLOYMENT_GUIDE.md`](docs/DEPLOYMENT_GUIDE.md)**.

---

## Known Limitations

- **Hosting & Infrastructure Pending:** WorkBoard is verified locally and against development/test MongoDB Atlas databases; live Vercel + Render public URLs will be added only after external provisioning and post-deploy verification succeed.
- **Render Free Tier Cold Starts:** Render Free web services hibernate after `15` minutes without traffic, causing an initial `~30–50s` startup delay on the first request after idle periods.
- **MVP Scope Deferrals:** Forgot-password / email reset links, SMS/push delivery, WebSocket real-time notification streaming (uses `45s` visible-tab header polling), and custom per-employee leave accrual rules are intentionally outside the assessment MVP.
- **Pending Manual CodeZero Runs:** `Activities #1–#6` in [`docs/CODE0_USAGE.md`](docs/CODE0_USAGE.md) await genuine developer execution in VS Code before assessment submission.

---

## Future Improvements

- Real-time notifications via WebSockets (`Socket.IO`) backed by Redis/Mongo adapter.
- Transactional email integration for password reset tokens and leave decision digests.
- Per-department holiday calendars and customizable per-employee annual leave accrual policies.
- Automated GitHub Actions CI pipeline executing Jest, Vitest, and Vite build verification on pull requests.

---

## Author and Project Information

- **Author:** Lokeshwar Sura
- **Project Context:** Software Developer Intern Practical Assessment (Frigga Cloud)
- **Repository:** [https://github.com/lokeshwarsura/WorkBoard-](https://github.com/lokeshwarsura/WorkBoard-)
- **License:** ISC (`server/package.json`)
