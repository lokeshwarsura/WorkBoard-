# Code0 AI-Assisted Development Log

This document records genuine development activities performed using the **Code0 VS Code Extension** during the development of **WorkBoard**.

> **Integrity Policy:** Only real Code0 sessions executed by the developer in VS Code are logged below, along with exact prompts, suggestions received, independent verification steps, and final outcomes. Do not fabricate or backfill unexecuted Code0 runs.

---

## Status Overview

- **Completed Code0 Activities:** `0 / 3–5` *(Pending manual execution in VS Code)*
- **Next Recommended Action:** Run **Activity #1** below in the Code0 VS Code extension against the completed Phase 3 authentication & RBAC implementation, review Code0's suggestions, verify any edits with `npm --prefix server test`, and record the real outcome here.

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
