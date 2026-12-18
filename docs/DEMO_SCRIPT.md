# WorkBoard — Interview & Presentation Demo Script (8–10 Minutes)

> **Purpose:** Structured live walkthrough demonstrating **WorkBoard** (`People. Projects. Productivity.`) end-to-end across all four RBAC roles without improvising or rushing critical workflows.

---

## Pre-Demo Checklist (2 Minutes Before Presenting)

1. Confirm backend and frontend servers are running locally (`http://localhost:5000/api/health` → `HTTP 200`, `database.status: connected`, `replicaSet: true`; frontend open at `http://localhost:5173/login` or active deployed URL).
2. Have the seeded development demo accounts ready in `server/utils/seed.js` (`admin@workboard.io`, `hr@workboard.io`, `manager@workboard.io`, `employee@workboard.io` with dev password `WorkBoard@123`).
3. Keep browser DevTools Network tab clean/ready if asked to show `HttpOnly` cookie sessions (`wb_access_token`) and `X-CSRF-Token` headers.

---

## Segment 1 — Problem Statement & Platform Architecture (`0:00 – 1:15`)

- **Open [`/status`](http://localhost:5173/status) & [`/login`](http://localhost:5173/login):**
  - Show live API + MongoDB Atlas replica-set readiness on `/status` (`WorkBoard v1.0`, `Asia/Kolkata`, `09:30` late cutoff).
  - Explain WorkBoard's core differentiator: unifying **WorkEase** (HR, attendance, leaves) and **TeamBoard** (projects, Kanban tasks, comments, activity history) so leave availability and active task workloads talk directly to each other.
  - Highlight **disabled public signup** and **`HttpOnly` JWT + double-submit CSRF** authentication (`0` tokens in `localStorage`).

---

## Segment 2 — Admin Onboarding, Provisioning & Soft-Delete Safeguards (`1:15 – 3:00`)

- **Sign in as Admin (`admin@workboard.io`):**
  1. Show the **Organization Dashboard** (`/dashboard`): total/active employees, department split, live attendance rate, pending leaves, and project health.
  2. Navigate to **User Accounts & Roles** (`/users`):
     - Click **`Add User`** to show atomic **`User` + `Employee`** account provisioning (`mustChangePassword: true` for onboarding security) and copyable login credentials banner.
     - Point out the **`Protected`** indicator on seeded primary Admin protection (preventing accidental demotion/deletion) alongside **`Delete Profile`** (`DELETE /api/auth/users/:id`) for removing non-protected users safely without corrupting historical records.
  3. Open **Employees** (`/employees`) & **Departments** (`/departments`): show search/filters, **`Add Employee`**, and reporting-manager hierarchy.

---

## Segment 3 — HR Oversight & First-Login Onboarding (`3:00 – 4:15`)

- **Sign out (`Sign out` button) and sign in as HR (`hr@workboard.io`):**
  1. Contrast navigation: HR retains `/users`, `/employees`, `/departments`, `/attendance`, `/leaves`, `/projects`, `/reports`, but **All Projects** is strictly read-only (`New Project` & task mutations disabled by backend RBAC).
  2. Briefly mention the mandatory first-login onboarding security flow: any newly provisioned account (`mustChangePassword: true`) is redirected by `ProtectedRoute` to **Account Settings** (`/settings`) until it sets its own permanent password via `PATCH /api/auth/change-password`, which also increments `tokenVersion` to invalidate stale sessions.

---

## Segment 4 — Unified Employee + Manager Workflow (`4:15 – 7:00`)

### 4A. Employee Check-In, Leave Application & Notification (`employee@workboard.io`)
1. Sign in as **Employee (`ananya` / `employee@workboard.io`)** and view the **Personal Dashboard** (`/dashboard`) showing today's check-in state, personal balances, and assigned tasks.
2. Open **Attendance** (`/attendance`): click **`Check In`** — point out the server-derived `Asia/Kolkata` `workDate` and `09:30` IST cutoff classification (`present` vs `late`), then click **`Check Out`** later or show live elapsed duration.
3. Open **Leave Management** (`/leaves`): show capped annual balances (`annual: 18`, `sick: 10`, `casual: 8`), click **`Apply Leave`**, submit a leave request, and show how overlapping dates are rejected by transactional validation.

### 4B. Manager Review, Workload Cap & Leave Conflict Intelligence (`manager@workboard.io`)
1. Sign out and sign in as **Manager (`rohan` / `manager@workboard.io`)**:
   - Click the **Notification Bell** (`NotificationBell`) in the header to show real-time `leave_submitted` notification with private reason kept confidential → click it to jump to `/leaves`.
   - Demonstrate WorkBoard's **4-Tier Leave Approval Hierarchy** (`Employee -> Reporting Manager / HR / Admin`, `Manager -> HR / Admin`, `HR -> Admin`, `Admin -> Admin` self-approval exception): approve or reject Ananya's leave with a remark (recording `reviewedByRole`), while explaining **`Organization Oversight`** is strictly read-only for unpermitted tiers.
2. Navigate to **All Projects** (`/projects`) → open a project (`/projects/:id`):
   - Click **`Create Task`** (`TaskFormModal`): pick a team member whose approved leave overlaps the due date to display the live **`Approved Leave Conflict Warning`** (non-blocking), and explain how `Employee.workloadLimit` prevents overload (`409 WORKLOAD_LIMIT_EXCEEDED`).
3. Switch to **Kanban Board** (`/kanban` or project Kanban tab):
   - Contrast **Employee** status limits (`todo → in_progress → in_review`, blocked from `done`) against **Manager/Admin** final sign-off moving `in_review → done`, automatically stamping `completedAt` and updating `Project.progress`.

---

## Segment 5 — Role-Scoped Analytics, Settings & Closing (`7:00 – 9:00`)

1. Open **Analytics & Reports** (`/reports`):
   - Filter by date range and highlight the lazy-loaded **Recharts** visualizations powered by real MongoDB aggregation pipelines (`Department Distribution`, `Attendance Trend`, `Leave Statistics`, `Project Status`, `Employee Workload & Availability Breakdown`).
   - Show that Manager views strictly their direct reports & owned/member projects (`scope: team`), whereas Employee navigation hides `/reports` and returns `403` on `/api/analytics/*`.
2. Open **Account Settings** (`/settings`) + **Responsive Check**:
   - Show profile editing with privilege-escalation field protection and current/new password rotation (`PATCH /api/auth/change-password`).
   - Briefly toggle Chrome DevTools responsive mode (`375px` mobile drawer + notification popover) to confirm mobile usability.
3. Wrap up by summarizing verified test coverage (Jest + Supertest + Vitest + React Testing Library) and the GitHub repository documentation (`README.md` + `docs/`).
