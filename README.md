# WorkBoard — Employee & Project Management Platform

**People. Projects. Productivity.**

![MongoDB](https://img.shields.io/badge/MongoDB-Atlas%20Replica%20Set-47A248?style=flat-square&logo=mongodb&logoColor=white)
![Express.js](https://img.shields.io/badge/Express.js-4.21-000000?style=flat-square&logo=express&logoColor=white)
![React](https://img.shields.io/badge/React-18.3%20(Vite)-61DAFB?style=flat-square&logo=react&logoColor=111827)
![Node.js](https://img.shields.io/badge/Node.js-Express%20REST%20API-339933?style=flat-square&logo=node.js&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-3.4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Frontend Tests](https://img.shields.io/badge/Vitest-36%2F36%20Passed-16A34A?style=flat-square&logo=vitest&logoColor=white)
![Build](https://img.shields.io/badge/Vite%20Build-0%20Warnings-2563EB?style=flat-square&logo=vite&logoColor=white)

> Developed as a full-stack **MERN-stack** engineering solution integrating workforce HR operations (**WorkEase**) with project and Kanban task execution (**TeamBoard**) inside a single role-based platform.

---

## 1. Problem Statement & Overview

Small and mid-sized teams often split employee administration, attendance/leave governance, and project delivery across disconnected tools—meaning a manager assigning urgent project work has no immediate visibility into who is overloaded or away on approved leave, while HR lacks a unified operational overview.

**WorkBoard** solves this by connecting both domains over shared MongoDB schemas, ACID transactions, and role-scoped authorization:
- **WorkEase Module:** Closed account onboarding (`Admin` / `HR` / scoped `Manager`), employee directory, departments, timezone-aware attendance check-in/check-out (`Asia/Kolkata`, `09:30` IST late cutoff), calendar-year leave balances, and a 4-tier leave approval hierarchy.
- **TeamBoard Module:** Projects, lead/member rosters, task creation, Kanban board (`todo` → `in_progress` → `in_review` → `done`), task comments, activity audit trail, and automatic project progress tracking.
- **Unified Cross-Module Intelligence:** Enforces `Employee.workloadLimit` (`409 WORKLOAD_LIMIT_EXCEEDED`) and surfaces non-blocking approved `LEAVE_CONFLICT` warnings before task assignment, backed by MongoDB aggregation pipelines powering role-specific dashboards and Recharts reports.

---

## 2. Core Platform Capabilities

- **Security-First Authentication & Session Control:** Public registration disabled (`404` on `/api/auth/register`), JWT signed into `HttpOnly` cookies (`wb_access_token`) with timing-safe double-submit CSRF (`wb_csrf_token` + `X-CSRF-Token`), constant-time bcrypt hashing (`12` rounds), server-side `tokenVersion` revocation, mandatory first-login password rotation (`mustChangePassword: true` → `/settings`), protected Admin safeguards, and transactional user soft-deletion (`DELETE /api/auth/users/:id`).
- **Role-Based & Resource-Scoped Authorization:** Strictly enforced on the Express API (`Admin`, `HR`, `Manager`, `Employee`) for directory fields, team-scoped attendance/leaves, project memberships, task completion ceilings (`Employee` capped at `in_review`), and cross-user notification isolation.
- **Attendance & Leave Management:** Server-clock `Asia/Kolkata` `workDate` (`YYYY-MM-DD`) and `09:30` late classification paired with UTC timestamps, unique `{ employee, workDate }` check-in indexing, overlapping-leave checks, capped calendar quotas (`annual: 18`, `sick: 10`, `casual: 8`), atomic concurrent review guards, and explicit 4-tier leave approvals (`Employee` → Manager/HR/Admin; `Manager` → HR/Admin; `HR` → Admin; `Admin` self-approval exception).
- **Projects, Kanban & Availability Protection:** Multi-document ACID transactions for project + owner lead creation, role-gated status transitions, project member workload tracking, non-blocking leave conflict warnings, comment threads, and real-time `ActivityLog` history.
- **Dashboards & Analytics:** MongoDB aggregation pipelines (`$match`, `$group`, `$lookup`, `$facet`) over validated `<= 366`-day filters feeding organization (`Admin`/`HR`), direct-report team (`Manager`), and personal (`Employee`) dashboards plus lazy-loaded Recharts visualizations on `/reports`.
- **Self-Service Settings & In-App Notifications:** Profile management with privilege-escalation field blocklists (`403 PRIVILEGE_ESCALATION`), password rotation revoking prior sessions, and non-fatal event notifications with 5-minute duplicate suppression (`dedupeKey`) and header popover polling.

---

## 3. Role-Based Access & Leave Hierarchy Matrix

### Feature Permissions by Role
| Capability | Admin | HR | Manager | Employee |
|---|---|---|---|---|
| **User Account Provisioning (`/users`)** | Create any role, toggle role/status, soft-delete non-protected profiles | Create `employee` accounts, read directory (`403` on Admin mutations) | Denied (`403 FORBIDDEN`) | Denied (`403 FORBIDDEN`) |
| **Employees (`/employees`)** | Full CRUD, view sensitive details, soft-delete via `/users` or delete unreferenced records | Create/update employees (`employee` role only), view directory | Read team/directory; create `employee` in own dept as direct report | Read peer directory; view own full profile (`/profile`) |
| **Departments (`/departments`)** | Full CRUD, toggle status, assign heads | Edit permitted department metadata (`name`, `description`, `departmentHead`) | Read active departments | Read active departments |
| **Attendance (`/attendance`)** | Check in/out; view organization-wide logs | Check in/out; view organization-wide logs | Check in/out; view direct reports' attendance | Check in/out; view personal attendance |
| **Projects (`/projects`, `/projects/my`)** | Full CRUD, members, tasks, completion (`done`) | Read-only organization project visibility (`403` on mutations) | Create/manage owned or lead projects & tasks; mark `done` | Read assigned projects; move own tasks up to `in_review` |
| **Analytics & Reports (`/reports`)** | Organization-wide metrics & exports | Organization-wide metrics & exports | Direct-report & member-project team metrics only | Personal dashboard only (`/reports` → `403`) |
| **Notifications & Settings (`/settings`)** | Own settings, password change, own notification inbox | Own settings, password change, own notification inbox | Own settings, password change, own notification inbox | Own settings, password change, own notification inbox |

### Four-Tier Leave Approval Hierarchy (`/leaves`)
| Applicant Role | Authorized Approvers / Rejectors | Self-Approval Allowed? |
|---|---|---|
| **Employee** | Assigned `Reporting Manager`, `HR`, or `Admin` *(higher tiers need not wait for Manager review)* | Blocked (`403 SELF_LEAVE_REVIEW_FORBIDDEN`) |
| **Manager** | `HR` or `Admin` | Blocked (`403 SELF_LEAVE_REVIEW_FORBIDDEN`) |
| **HR** | `Admin` | Blocked (`403 SELF_LEAVE_REVIEW_FORBIDDEN`) |
| **Admin** | `Admin` | Yes *(explicit business exception)* |

- `Organization Oversight` (`GET /api/leaves?scope=oversight`) lets `HR` and `Admin` monitor organization leaves while keeping approval buttons locked strictly to rows authorized by `evaluateLeaveReviewAuthority`.

---

## 4. System Architecture

```mermaid
flowchart TD
    UI["React 18 + Vite SPA (Lazy Routes + Recharts)"] -->|HttpOnly Cookie + X-CSRF-Token| Edge["Helmet + CORS Allowlist + Rate Limiters"]
    Edge --> Auth["authenticate (JWT + tokenVersion Check)"]
    Auth --> CSRF["csrfProtection (crypto.timingSafeEqual)"]
    CSRF --> RBAC["authorizeRoles / Service Scoping"]
    RBAC --> Val["express-validator + validateRequest"]
    Val --> Ctrl["Domain Controllers -> Business Services"]
    Ctrl --> Models["Mongoose 8 ODM (11 Collections)"]
    Models --> DB["MongoDB Atlas Replica Set (ACID Transactions + Pipelines)"]
    Ctrl --> Notif["notificationService (Post-Commit, 5m Dedupe)"]
```

- **Detailed Architecture Guide:** [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)
- **Complete Database Schema (11 Collections + ER Diagram):** [docs/DATABASE_SCHEMA.md](./docs/DATABASE_SCHEMA.md)
- **REST API Reference:** [docs/API_DOCUMENTATION.md](./docs/API_DOCUMENTATION.md)

---

## 5. Technology Stack

| Layer | Technologies | Responsibility |
|---|---|---|
| **Frontend** | React `18.3`, Vite `7.3`, React Router `7.1`, Tailwind CSS `3.4`, Axios `1.7`, Recharts `3.11`, Lucide Icons `0.469` | Responsive SPA UI, lazy route/chart splitting, cookie-credentialed HTTP client, analytics charts |
| **Backend** | Node.js, Express `4.21`, Mongoose `8.9`, JSON Web Token (`jsonwebtoken`), `bcryptjs`, `express-validator`, `helmet`, `cors`, `express-rate-limit`, `express-mongo-sanitize` | Layered REST API, RBAC/resource authorization, MongoDB transactions, aggregation pipelines, security hardening |
| **Database** | MongoDB Atlas (Replica Set) | Transactional persistence across `users`, `employees`, `departments`, `attendances`, `leaverequests`, `projects`, `projectmembers`, `tasks`, `comments`, `notifications`, `activitylogs` |
| **Testing** | Jest `29.7`, Supertest `7.0`, Vitest `5.1`, React Testing Library `16.3`, `jsdom` | Isolated `_test` database API integration suites and React component/RBAC tests |

---

## 6. Screenshot Gallery (Verified Phase 9 Dev Chrome QA)

> Captured from live headless Chrome sessions against the local development server and MongoDB Atlas `workboard` cluster (`1280x800` desktop, `768x1024` tablet, `375x812` mobile; zero fabricated screenshots).

| Login (Desktop) | Admin Dashboard (Desktop) | HR Dashboard (Desktop) |
| :---: | :---: | :---: |
| ![Login Desktop](docs/screenshots/01-login-desktop.png) | ![Admin Dashboard Desktop](docs/screenshots/02-admin-dashboard-desktop.png) | ![HR Dashboard Desktop](docs/screenshots/03-hr-dashboard-desktop.png) |

| Manager Dashboard (Desktop) | Employee Dashboard (Desktop) | Employees Directory (Desktop) |
| :---: | :---: | :---: |
| ![Manager Dashboard Desktop](docs/screenshots/04-manager-dashboard-desktop.png) | ![Employee Dashboard Desktop](docs/screenshots/05-employee-dashboard-desktop.png) | ![Employees Desktop](docs/screenshots/06-employees-desktop.png) |

| Attendance (Desktop) | Leave Management (Desktop) | Projects (Desktop) |
| :---: | :---: | :---: |
| ![Attendance Desktop](docs/screenshots/07-attendance-desktop.png) | ![Leaves Desktop](docs/screenshots/08-leaves-desktop.png) | ![Projects Desktop](docs/screenshots/09-projects-desktop.png) |

| Tasks & Kanban (Desktop) | Analytics & Reports (Desktop) | Account Settings (Desktop) |
| :---: | :---: | :---: |
| ![Tasks Desktop](docs/screenshots/10-tasks-desktop.png) | ![Reports Desktop](docs/screenshots/11-reports-desktop.png) | ![Settings Desktop](docs/screenshots/12-settings-desktop.png) |

| Notification Popover (Desktop) | Tablet Dashboard (`768px`) | Mobile Dashboard (`375px`) |
| :---: | :---: | :---: |
| ![Notifications Desktop](docs/screenshots/13-notifications-desktop.png) | ![Dashboard Tablet](docs/screenshots/14-dashboard-tablet.png) | ![Dashboard Mobile](docs/screenshots/15-dashboard-mobile.png) |

| Mobile Drawer (`375px`) | Mobile Reports (`375px`) |
| :---: | :---: |
| ![Mobile Navigation](docs/screenshots/16-navigation-mobile.png) | ![Mobile Reports](docs/screenshots/17-reports-mobile.png) |

---

## 7. Quick Start (Local Development Only)

See the full setup instructions in [docs/SETUP_GUIDE.md](./docs/SETUP_GUIDE.md).

```bash
# 1. Install dependencies
npm --prefix server install
npm --prefix client install

# 2. Configure environment files from templates (never commit .env files)
cp server/.env.example server/.env
cp client/.env.example client/.env

# 3. Seed DEVELOPMENT demo accounts & departments (automatically disabled when NODE_ENV=production)
npm --prefix server run seed

# 4. Run API (port 5000) & Vite SPA (port 5173)
npm --prefix server run dev
npm --prefix client run dev
```

### Seeded Development Demo Accounts (`NODE_ENV=development` Only)
Defined in [`server/utils/seed.js`](./server/utils/seed.js) strictly for local testing—never enabled in production (`NODE_ENV=production` throws an explicit guard error; use [`server/utils/bootstrapProd.js`](./server/utils/bootstrapProd.js) for production initialization):
- `admin@workboard.io` (`admin`)
- `hr@workboard.io` (`hr`)
- `manager@workboard.io` (`manager`)
- `employee@workboard.io` (`employee`)
- Default **local-development** seed password configured inside `seed.js`: `WorkBoard@123`.

---

## 8. Verification, Testing & Honest Project Status

| Check | Command | Current Observed Status | Notes |
|---|---|---|---|
| **Frontend UI Tests** | `npm --prefix client test` | **PASSED (`8/8` files, `36/36` tests, `2.93s`)** | Auth, RBAC routes, workforce, attendance/leaves, projects/tasks, analytics, settings, notifications, E2E UI flows |
| **Frontend Prod Build** | `npm --prefix client run build` | **PASSED (`2310` modules, `4.33s`, `0` warnings)** | `index-*.js` entry bundle `34.34 kB`; lazy `vendor-recharts` `420.70 kB` |
| **Backend Unit & API Suites** | `npm --prefix server test` | **PARTIAL / ATLAS BLOCKED (`2/12` suites, `22/85` passed)** | `phase2.test.js` & `auth.service.test.js` passed (`22` tests); 10 integration suites (`63` tests) failed with `MongooseServerSelectionError` (`SSL alert number 80` because current workspace IP is not allowlisted in Atlas Network Access). Re-run after updating Atlas IP whitelist. |
| **Deployment Status** | [`render.yaml`](./render.yaml) & [`client/vercel.json`](./client/vercel.json) | **LIVE BACKEND VERIFIED** | Frontend `https://workboard-brown.vercel.app` + backend `https://workboard-api-8lha.onrender.com`; `GET /api/health` returned `HTTP 200` (`database.status: "connected"`, `replicaSet: true`) and CORS preflight returned `HTTP 204` for `https://workboard-brown.vercel.app`. |
| **CodeZero (`Code0`) Evidence** | [`docs/CODE0_USAGE.md`](./docs/CODE0_USAGE.md) & [`docs/evidence/codezero/`](./docs/evidence/codezero/) | **DOCUMENTED (`3` Sessions, `28` Screenshots)** | Genuine read-only VS Code CodeZero sessions recorded across architecture exploration (Session 1), a combined Auth/Employee-Dept/Attendance-Leave review (Session 2), and Dynamic Provisioning/RBAC verification (Session 3). See [Section 13](#13-codezero-usage-and-evidence). |

---

## 9. Documentation Index

| Document | Purpose |
|---|---|
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Layered MERN architecture, security model, ACID transactions, domain workflows |
| [docs/DATABASE_SCHEMA.md](./docs/DATABASE_SCHEMA.md) | Complete schemas, indexes, validation rules, and ER diagram for all 11 collections |
| [docs/API_DOCUMENTATION.md](./docs/API_DOCUMENTATION.md) | Full REST API specification, role guards, query filters, and error codes |
| [docs/SETUP_GUIDE.md](./docs/SETUP_GUIDE.md) | Local development installation, env setup, seeding, and test runner commands |
| [docs/DEPLOYMENT_GUIDE.md](./docs/DEPLOYMENT_GUIDE.md) | Render + Vercel + Atlas production topology, cookie settings, and bootstrap guide |
| [docs/DEMO_SCRIPT.md](./docs/DEMO_SCRIPT.md) | 8–10 minute structured live presentation walkthrough across all four roles |
| [docs/INTERVIEW_PREPARATION.md](./docs/INTERVIEW_PREPARATION.md) | Technical Q&A defense sheet covering architecture, security, DB design, and testing |
| [docs/ASSESSMENT_REQUIREMENTS_CHECKLIST.md](./docs/ASSESSMENT_REQUIREMENTS_CHECKLIST.md) | Complete checklist against Frigga Cloud intern evaluation criteria |
| [docs/CODE0_USAGE.md](./docs/CODE0_USAGE.md) | CodeZero (Code0) VS Code extension prompts and execution log (`PENDING`) |
| [docs/PHASE_VERIFICATION.md](./docs/PHASE_VERIFICATION.md) | Phase-by-phase build, test, and QA verification ledger |
| [docs/END_TO_END_TEST_REPORT.md](./docs/END_TO_END_TEST_REPORT.md) | Phase 9 QA audit and responsive Chrome verification summary |

---

## 10. Known Limitations & Scope Boundaries

- Email-based password reset tokens, outbound SMTP/push notifications, and WebSockets are outside MVP scope (`NotificationBell` polls every `45s` on visible tabs).
- Backend database integration suites require an active MongoDB Atlas replica-set IP allowlist entry for the running workstation IP.
- Live public URL verification and interactive VS Code CodeZero sessions require developer execution prior to final evaluation handoff.
- Detailed scope boundaries and verification notes are tracked in [docs/PHASE_VERIFICATION.md](./docs/PHASE_VERIFICATION.md#L240) *(no standalone `LIMITATIONS.md` file exists in `docs/`)*.

---

## 11. Application Demo

- **Demo Video (Google Drive):** [Watch the WorkBoard Application Demo](https://drive.google.com/drive/folders/1XxEnQ9oQZWCpucUJFz7ek1EN_qF98CEz?usp=drive_link)
- **Live Deployed Endpoints:** Frontend [`https://workboard-brown.vercel.app`](https://workboard-brown.vercel.app) · Backend API [`https://workboard-api-8lha.onrender.com`](https://workboard-api-8lha.onrender.com) *(see [Section 8](#8-verification-testing--honest-project-status) for live health and CORS checks; free-tier Render services may cold-start)*.
- **What the Demo Covers:** Follows the structured walkthrough in [docs/DEMO_SCRIPT.md](./docs/DEMO_SCRIPT.md), demonstrating platform architecture and `/status` readiness, Admin user provisioning and protected-account safeguards, HR read-only project oversight and onboarding password rotation, Employee attendance check-in/check-out and leave applications, and Manager approvals, workload limits, and leave-conflict intelligence.

---

## 12. Demo Instructions and Seed Accounts

Follow the full step-by-step presenter guide in [docs/DEMO_SCRIPT.md](./docs/DEMO_SCRIPT.md) (8–10 minutes across all four roles).

| Role | Development Seed Account | Key Workflows Demonstrated |
|---|---|---|
| **Admin** | `admin@workboard.io` | Organization dashboard, atomic `User + Employee` provisioning (`/users`), protected Admin safeguards, departments, full project/task/leave control |
| **HR** | `hr@workboard.io` | Organization oversight, employee directory and `employee` account creation, attendance/leave monitoring, read-only project visibility |
| **Manager** | `manager@workboard.io` | Direct-report team dashboard, team attendance & leave approvals, owned/lead projects, workload limits & task completion (`done`) |
| **Employee** | `employee@workboard.io` | Personal dashboard, `Asia/Kolkata` attendance check-in/check-out, leave balances & applications, assigned projects & Kanban tasks (up to `in_review`) |

> **Security Note:** The accounts above are **local development seed accounts only** (`server/utils/seed.js`, `NODE_ENV=development`; default local seed password listed in [Section 7](#7-quick-start-local-development-only)). Production seeding is disabled by design—no production credentials, passwords, or secrets are included in this repository.

---

## 13. CodeZero Usage and Evidence

During WorkBoard development, the **CodeZero (`Code0`) VS Code extension** (`OpenRouter - free`) was used for **read-only architecture exploration** and **independent multi-module code and security reviews** without modifying application files or exposing secrets. All three recorded sessions were captured as original PNG screenshots and preserved in [`docs/evidence/codezero/`](./docs/evidence/codezero/) (`28` unique screenshots across 3 sessions; SHA-256 verified against the originals).

### Summary of Recorded CodeZero Sessions

| Session | Date | Focus & Scope | Observed CodeZero Metrics | Screenshots |
|---|---|---|---|---|
| **Session 1** | `2026-12-16` | **Repository Architecture & Data-Flow Exploration** — Read-only analysis of frontend/backend structure, Express middleware, API routes, and `/api/health` request flow. | `12m 42s` · `524k` tokens · `88` tools | [`session-1-architecture-exploration/`](./docs/evidence/codezero/session-1-architecture-exploration/) (`5` PNGs) |
| **Session 2** | `2026-12-17` | **Multi-Module Code Review (Activities 1–3)** — Reviewed Authentication & RBAC, Employee & Department Management, and Attendance & Leave Management, producing severity-rated findings, strengths, and verification plans. | `10m 41s` · `748k` tokens · `81` tools · `50+` files | [`session-2-auth-workforce-attendance-review/`](./docs/evidence/codezero/session-2-auth-workforce-attendance-review/) (`14` PNGs) |
| **Session 3** | `2026-12-19` | **Dynamic User Provisioning & RBAC Verification** — Audited 12 requirements covering Admin/HR/Manager provisioning rules, `WB-XXX` ID generation, atomic `User + Employee` writes, `mustChangePassword`, protected Admin safeguards, and `tokenVersion` revocation; noted transparently that Jest could not run inside CodeZero's environment. | `6m 33s` · `1.2M` tokens · `67` tools · `12/12` criteria inspected | [`session-3-dynamic-provisioning-rbac-review/`](./docs/evidence/codezero/session-3-dynamic-provisioning-rbac-review/) (`9` PNGs) |

### Representative CodeZero Screenshots

| Session 1 — Architecture Summary | Session 2 — Auth & Security Findings | Session 3 — 12-Point Provisioning Checklist |
| :---: | :---: | :---: |
| ![CodeZero Session 1 Architecture Summary](docs/evidence/codezero/session-1-architecture-exploration/04-architecture-summary.png) | ![CodeZero Session 2 Auth Controls and Findings](docs/evidence/codezero/session-2-auth-workforce-attendance-review/07-activity1-auth-controls-and-findings.png) | ![CodeZero Session 3 Provisioning Checklist](docs/evidence/codezero/session-3-dynamic-provisioning-rbac-review/05-frontend-files-and-12-point-checklist.png) |

- **Complete Screenshot Evidence Folder:** [docs/evidence/codezero/](./docs/evidence/codezero/) (`28` PNGs across 3 session folders)
- **Detailed CodeZero Documentation Log:** [docs/CODE0_USAGE.md](./docs/CODE0_USAGE.md) *(documents each session's scope, prompts, findings, independent verification, and key learnings alongside the 28 screenshots).*

---

## 14. Future Enhancements

The items below are **planned future enhancements**—they are **not** currently implemented in WorkBoard (deferred outside the current assessment MVP or flagged as improvement opportunities during CodeZero reviews):

- **Short-Lived Access + Rotating Refresh Tokens:** Add silent token rotation alongside the existing `1d` `HttpOnly` JWT + `tokenVersion` revocation flow.
- **Email, Password-Reset Tokens & Push Delivery:** Add SMTP-based password-reset/onboarding emails and optional browser push notifications to complement mandatory first-login password rotation.
- **Real-Time WebSocket Notifications:** Replace the current `45s` `NotificationBell` polling loop with WebSocket/SSE push delivery for live updates.
- **Expanded Audit Trail & Account Lockout:** Add persistent mutation audit logs for Employee/Department changes and progressive failed-login lockout alongside existing rate limiters.
- **Attendance & Leave Policy Extensions:** Implement automated half-day status computation and stricter atomic concurrency safeguards/UX polish for simultaneous leave approvals.
- **Reference:** Related deferred-scope notes and improvement candidates are recorded in [docs/PHASE_VERIFICATION.md](./docs/PHASE_VERIFICATION.md#L240) and [docs/CODE0_USAGE.md](./docs/CODE0_USAGE.md) *(no standalone `FUTURE_ENHANCEMENTS.md` file exists in `docs/`)*.

---

## Important Submission Resources

> [!IMPORTANT]
> **Quick links for assessment reviewers:**

| # | Resource | Direct Link |
|---|---|---|
| **1** | **WorkBoard Demo Video** | **[▶ Watch WorkBoard Project Demo Video](https://drive.google.com/file/d/13LG7io0ALNkltwY5BdeFvLuQ6HQ9OW8_/view?usp=drive_link)** |
| **2** | **CodeZero Usage Documentation** | **[📄 View CodeZero Usage Documentation (Google Docs)](https://docs.google.com/document/d/13aQ4CcbXmUd5Ga3aLMT-BWJthclzE3ad/edit?usp=drive_link&ouid=113609347642575617867&rtpof=true&sd=true)**<br>[View CodeZero Usage Documentation (Markdown)](./docs/CODE0_USAGE.md) |
