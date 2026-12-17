# Code0 AI-Assisted Development Log

This document records genuine development activities performed using the **Code0 VS Code Extension** during the development of **WorkBoard**.

> **Integrity Policy:** Only real Code0 sessions executed by the developer in VS Code are logged below, along with exact prompts, suggestions received, independent verification steps, and final outcomes. Do not fabricate or backfill unexecuted Code0 runs.

---

## Status Overview

- **Completed Code0 Activities:** `0 / 3–5` *(Pending manual execution in VS Code)*
- **Next Recommended Action:** Run **3–5 activities** from **Activity #1 through Activity #6** below in the Code0 VS Code extension, review Code0's suggestions, verify any edits with `npm --prefix server test` and `npm --prefix client test`, and record the real outcomes here without fabricating runs.

---

## Ready-to-Run Code0 Prompts

### Activity #1 – Phase 3 Authentication & RBAC Security Review *(Pending Execution)*
- **Phase / Branch:** Phase 3 (`main`)
- **Objective:** Independently review the Phase 3 JWT cookie authentication, CSRF double-submit verification, `User` schema, and RBAC/resource-ownership enforcement for subtle edge cases or security regressions.
- **Suggested Prompt to Submit in Code0:**
  > Review `server/models/User.model.js`, `server/utils/jwt.utils.js`, `server/services/auth.service.js`, `server/middleware/auth.middleware.js`, `server/middleware/rbac.middleware.js`, and `server/routes/auth.routes.js`. Check for: (1) passwordHash leakage paths, (2) privilege escalation risks in user creation or role updates, (3) CSRF or HTTP-only cookie flaws, (4) timing attacks or inactive-user bypasses, and (5) missing edge-case tests in `server/tests/auth.integration.test.js`. List concrete findings with file and line references.
- **Code0 Assistance & Suggestions Received:** _Pending developer execution in VS Code._
- **Independent Verification:** _Pending._
- **Final Outcome:** _Pending._

### Activity #2 – Phase 4 Employee & Department Implementation Review *(Pending Execution)*
- **Phase / Branch:** Phase 4 (`main`)
- **Objective:** Review Employee & Department Mongoose models, MongoDB ACID transaction boundaries, role-based field projection, circular reporting-manager prevention, and React directory UX.
- **Suggested Prompt to Submit in Code0:**
  > Review `server/models/Department.model.js`, `server/models/Employee.model.js`, `server/services/department.service.js`, `server/services/employee.service.js`, `client/src/pages/EmployeesPage.jsx`, and `client/src/pages/DepartmentsPage.jsx`. Check for: (1) transaction rollback safety and orphan User/Employee edge cases, (2) HR/Manager/Employee authorization or sensitive-field leakage in directory/detail endpoints, (3) unsafe department or reporting-manager deletion edge cases, and (4) search/pagination or form-validation bugs. Provide concrete findings and test suggestions.
- **Code0 Assistance & Suggestions Received:** _Pending developer execution in VS Code._
- **Independent Verification:** _Pending._
- **Final Outcome:** _Pending._

### Activity #3 – Phase 5 Attendance & Leave Management Review *(Pending Execution)*
- **Phase / Branch:** Phase 5 (`main`)
- **Objective:** Independently review the Phase 5 Attendance & Leave schemas, company-timezone (`Asia/Kolkata`, `09:30` cutoff) evaluation, MongoDB transaction boundaries, overlapping/quota enforcement, reporting-line leave approval guards, and integration tests.
- **Suggested Prompt to Submit in Code0:**
  > Review `server/models/Attendance.model.js`, `server/models/LeaveRequest.model.js`, `server/utils/timezone.js`, `server/services/attendance.service.js`, `server/services/leave.service.js`, `client/src/pages/AttendancePage.jsx`, and `client/src/pages/LeavesPage.jsx`. Check for: (1) UTC/Asia/Kolkata workDate rollover bugs or late-cutoff off-by-one errors, (2) race conditions in duplicate check-in, overlapping leave requests, or capped leave quota approvals, (3) Manager direct-report vs self-approval authorization flaws, and (4) missing integration or React UI edge-case tests in `server/tests/attendance.integration.test.js`, `server/tests/leave.integration.test.js`, and `client/src/tests/attendance-leave.ui.test.jsx`. Provide concrete findings with file and line references.
- **Code0 Assistance & Suggestions Received:** _Pending developer execution in VS Code._
- **Independent Verification:** _Pending._
- **Final Outcome:** _Pending._

### Activity #4 – Phase 6 Project, Membership, Task & Kanban Review *(Pending Execution)*
- **Phase / Branch:** Phase 6 (`main`)
- **Objective:** Independently review Phase 6 Project/ProjectMember/Task/Comment/ActivityLog schemas, membership authorization, `workloadLimit` & approved-leave conflict integration, Kanban role transition limits, and automated integration/UI tests.
- **Suggested Prompt to Submit in Code0:**
  > Review `server/models/Project.model.js`, `server/models/ProjectMember.model.js`, `server/models/Task.model.js`, `server/models/Comment.model.js`, `server/models/ActivityLog.model.js`, `server/services/availability.service.js`, `server/services/project.service.js`, `server/services/task.service.js`, `client/src/pages/ProjectDetailPage.jsx`, `client/src/pages/KanbanPage.jsx`, and `client/src/components/projects/TaskFormModal.jsx`. Check for: (1) lead/owner protection edge cases on member removal and project deletion, (2) Employee Kanban completion enforcement (`todo/in_progress/in_review` only vs Admin/Manager `done`), (3) `workloadLimit` enforcement, leave-conflict warning accuracy, `completedAt` handling, and project `progress` recalculation inside transactions, and (4) missing integration or React UI edge-case tests in `server/tests/project-task.integration.test.js` and `client/src/tests/project-task.ui.test.jsx`. Provide concrete findings with file and line references.
- **Code0 Assistance & Suggestions Received:** _Pending developer execution in VS Code._
- **Independent Verification:** _Pending._
- **Final Outcome:** _Pending._

### Activity #5 – Phase 7 Analytics Pipelines & Role-Based Dashboard Review *(Pending Execution)*
- **Phase / Branch:** Phase 7 (`main`)
- **Objective:** Independently review Phase 7 MongoDB aggregation pipelines, `Asia/Kolkata` date window normalization, strict Manager/Employee data isolation, Recharts chart components, and automated analytics tests.
- **Suggested Prompt to Submit in Code0:**
  > Review `server/services/analytics.service.js`, `server/controllers/analytics.controller.js`, `server/routes/dashboard.routes.js`, `server/routes/analytics.routes.js`, `client/src/components/analytics/AnalyticsCharts.jsx`, `client/src/pages/DashboardPage.jsx`, and `client/src/pages/ReportsPage.jsx`. Check for: (1) MongoDB `$lookup` collection name mismatches or unbounded queries, (2) Manager direct-report or Employee personal-scope data leakage across endpoints, (3) `Asia/Kolkata` timezone / inverted date-range edge cases in `resolveDateWindow`, (4) frontend empty/error/loading states and role guards on `/reports`, and (5) missing test coverage in `server/tests/analytics.integration.test.js` and `client/src/tests/analytics-dashboard.ui.test.jsx`. Provide concrete findings with file and line references.
- **Code0 Assistance & Suggestions Received:** _Pending developer execution in VS Code._
- **Independent Verification:** _Pending._
- **Final Outcome:** _Pending._

### Activity #6 – Phase 8 Account Settings, In-App Notifications, Security & Bundle Optimization Review *(Pending Execution)*
- **Phase / Branch:** Phase 8 (`main`)
- **Objective:** Independently review Phase 8 self-service Account Settings (`/settings`), password change `tokenVersion` revocation, in-app notification ownership/duplicate-suppression architecture, workflow notification triggers, Jest open-handle fixes, and Vite/Recharts route splitting.
- **Suggested Prompt to Submit in Code0:**
  > Review `server/services/settings.service.js`, `server/services/auth.service.js`, `server/models/Notification.model.js`, `server/services/notification.service.js`, `server/routes/notification.routes.js`, `server/services/leave.service.js`, `server/services/project.service.js`, `server/services/task.service.js`, `client/src/pages/SettingsPage.jsx`, `client/src/components/layout/NotificationBell.jsx`, `client/src/App.jsx`, and `client/vite.config.js`. Check for: (1) notification ownership bypass or cross-user read/delete vulnerabilities, (2) self-service privilege escalation or missing CSRF protection on profile/password updates, (3) `tokenVersion` session invalidation or notification write non-fatal error edge cases, (4) `NotificationBell` polling timer leaks or XSS/open-redirect risks in `actionPath`, and (5) route/chunk splitting correctness across `App.jsx` and `vite.config.js`. List concrete findings with file and line references.
- **Code0 Assistance & Suggestions Received:** _Pending developer execution in VS Code._
- **Independent Verification:** _Pending._
- **Final Outcome:** _Pending._

---

## Activity Template (For Subsequent Activities #2–#5)

```markdown
### Activity #N – <Short Title>
- **Phase / Branch:** Phase X (`branch-name`)
- **Date:** YYYY-MM-DD
- **Objective:** What we aimed to analyze, build, debug, or review.
- **Actual Prompt Used:**
  > Exact prompt submitted in Code0.
- **Code0 Assistance & Suggestions Received:** Summary of Code0 output/diff/guidance.
- **Independent Verification:** How the suggestions were tested, reviewed, or adjusted manually.
- **Final Outcome:** Accepted / Modified / Rejected and resulting files.
```
