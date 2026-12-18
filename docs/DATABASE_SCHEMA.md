# WorkBoard — Database Schema

> **Database:** MongoDB Atlas (Replica Set required for multi-document ACID transactions)  
> **ODM:** Mongoose `^8.9.5`  
> **Collections:** `11` (`users`, `employees`, `departments`, `attendances`, `leaverequests`, `projects`, `projectmembers`, `tasks`, `comments`, `notifications`, `activitylogs`)

---

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o| EMPLOYEES : "1:1 linked account"
    DEPARTMENTS ||--o{ EMPLOYEES : "contains"
    DEPARTMENTS }o--o| EMPLOYEES : "departmentHead"
    EMPLOYEES ||--o{ EMPLOYEES : "reportingManager"
    EMPLOYEES ||--o{ ATTENDANCES : "logs"
    EMPLOYEES ||--o{ LEAVEREQUESTS : "submits / reviews"
    DEPARTMENTS ||--o{ PROJECTS : "owns"
    EMPLOYEES ||--o{ PROJECTS : "owner"
    PROJECTS ||--o{ PROJECTMEMBERS : "has"
    EMPLOYEES ||--o{ PROJECTMEMBERS : "participates"
    PROJECTS ||--o{ TASKS : "tracks"
    EMPLOYEES ||--o{ TASKS : "assignee / reporter"
    TASKS ||--o{ COMMENTS : "discusses"
    PROJECTS ||--o{ ACTIVITYLOGS : "audits"
    TASKS ||--o{ ACTIVITYLOGS : "events"
    USERS ||--o{ NOTIFICATIONS : "receives"
```

---

## 2. Collection Specifications

### 2.1 `users` (`server/models/User.model.js`)
Stores authentication credentials, roles, session revocation counters, and soft-delete audit state.

| Field | Type | Constraints / Defaults | Notes |
|---|---|---|---|
| `name` | `String` | Required, trimmed, `2–100` chars | Display name |
| `email` | `String` | Required, `unique`, `lowercase`, regex validated | Unique login identifier |
| `passwordHash` | `String` | Required, `select: false` | bcrypt hash (`12` rounds non-test / `10` test) |
| `role` | `String` | Enum `admin`, `hr`, `manager`, `employee`; default `employee` | Authoritative backend RBAC role |
| `employee` | `ObjectId` | Ref `Employee`, default `null` | Partial unique link when non-null |
| `isActive` | `Boolean` | Default `true` | Login/session gate |
| `lastLoginAt` | `Date` | Default `null` | Last authentication UTC timestamp |
| `passwordChangedAt` | `Date` | Default `null` | Rejects older JWTs |
| `mustChangePassword` | `Boolean` | Default `false` (`true` on provisioned accounts) | Enforces `/settings` password rotation |
| `isProtected` | `Boolean` | Default `false` | Shields primary Admin from demotion/deletion |
| `isDeleted` | `Boolean` | Default `false` | Soft-delete visibility filter |
| `deletedAt` | `Date` | Default `null` | Soft-delete UTC timestamp |
| `deletedBy` | `ObjectId` | Ref `User`, default `null` | Deleting Admin ID |
| `tokenVersion` | `Number` | Default `0`, `min: 0`, `select: false` | Incremented to revoke active JWT sessions |
| `createdAt`, `updatedAt` | `Date` | Mongoose `timestamps: true` | Audit timestamps |

- **Indexes:** `{ email: 1 }` (`unique`), `{ employee: 1 }` (`unique`, `partialFilterExpression: { employee: { $type: 'objectId' } }`), `{ role: 1, isActive: 1 }`, `{ isDeleted: 1, role: 1, isActive: 1 }`.
- **Instance Methods:** `comparePassword(candidatePassword)`, `toSafeObject()` (strips `passwordHash` and `tokenVersion`).

---

### 2.2 `employees` (`server/models/Employee.model.js`)
Stores organizational, reporting-hierarchy, and workload metadata synced 1:1 with `users`.

| Field | Type | Constraints / Defaults | Notes |
|---|---|---|---|
| `employeeId` | `String` | Required, `unique`, uppercase, `/^[A-Z0-9_-]{3,20}$/` | Auto-generated `WB-XXX` if omitted |
| `user` | `ObjectId` | Required, `unique`, ref `User` | 1:1 identity binding |
| `firstName` | `String` | Required, trimmed, `1–60` chars | Used in `fullName` virtual |
| `lastName` | `String` | Required, trimmed, `1–60` chars | Used in `fullName` virtual |
| `email` | `String` | Required, `unique`, `lowercase` | Synced with `User.email` |
| `phone` | `String` | Optional, max `25` chars | Masked on peer directory projection |
| `profileImage` | `String` | Optional, max `500` chars | Avatar URL if provided |
| `department` | `ObjectId` | Required, ref `Department` | Organizational unit |
| `designation` | `String` | Required, `2–100` chars | Job title |
| `employmentType` | `String` | Enum `full_time`, `part_time`, `contract`, `intern`; default `full_time` | Contract class |
| `joiningDate` | `Date` | Default `Date.now` | Date of joining |
| `reportingManager` | `ObjectId` | Ref `Employee`, default `null` | Validator blocks self-reporting (`_id`) |
| `employmentStatus` | `String` | Enum `active`, `inactive`, `terminated`; default `active` | Workforce lifecycle state |
| `workloadLimit` | `Number` | Default `5`, `min: 1`, `max: 25` | Active non-`done` task capacity threshold |
| `address` | Embedded | `{ street, city, state, country, postalCode }` | Optional personal address |
| `isDeleted` | `Boolean` | Default `false` | Set on linked `User` soft-delete |
| `deletedAt` | `Date` | Default `null` | Soft-delete UTC timestamp |

- **Virtual:** `fullName` (`${firstName} ${lastName}`).
- **Indexes:** `{ employeeId: 1 }` (`unique`), `{ user: 1 }` (`unique`), `{ email: 1 }` (`unique`), `{ department: 1, employmentStatus: 1 }`, `{ reportingManager: 1 }`, `{ employmentStatus: 1, employmentType: 1 }`, `{ joiningDate: -1 }`, `{ isDeleted: 1, employmentStatus: 1 }`, text index on `firstName`, `lastName`, `email`, `employeeId`, `designation`.

---

### 2.3 `departments` (`server/models/Department.model.js`)

| Field | Type | Constraints / Defaults | Notes |
|---|---|---|---|
| `name` | `String` | Required, trimmed, `2–80` chars | Case-insensitive unique |
| `code` | `String` | Required, `unique`, uppercase, `/^[A-Z0-9_-]{2,20}$/` | e.g., `ENG`, `HR`, `PROD` |
| `description` | `String` | Default `''`, max `500` chars | Department summary |
| `departmentHead` | `ObjectId` | Ref `Employee`, default `null` | Optional department lead |
| `isActive` | `Boolean` | Default `true` | Active/archived flag |

- **Indexes:** `{ name: 1 }` (`unique`, collation `{ locale: 'en', strength: 2 }`), `{ code: 1 }` (`unique`), `{ isActive: 1, name: 1 }`.

---

### 2.4 `attendances` (`server/models/Attendance.model.js`)

| Field | Type | Constraints / Defaults | Notes |
|---|---|---|---|
| `employee` | `ObjectId` | Required, ref `Employee` | Reporting employee |
| `workDate` | `String` | Required, `/^\d{4}-\d{2}-\d{2}$/` | Canonical `Asia/Kolkata` calendar day |
| `checkInAt` | `Date` | Required | UTC timestamp |
| `checkOutAt` | `Date` | Default `null` | Validated `>= checkInAt` |
| `workDurationMinutes` | `Number` | Default `0`, `min: 0`, `max: 1440` | Computed upon checkout |
| `status` | `String` | Enum `present`, `late`, `half_day`; default `present` | Derived from `ATTENDANCE_LATE_CUTOFF` (`09:30` IST) |
| `notes` | `String` | Default `''`, max `500` chars | Optional shift notes |

- **Indexes:** `{ employee: 1, workDate: 1 }` (`unique`, guarantees 1 attendance record per employee per workday), `{ workDate: -1, status: 1 }`, `{ employee: 1, checkInAt: -1 }`.

---

### 2.5 `leaverequests` (`server/models/LeaveRequest.model.js`)

| Field | Type | Constraints / Defaults | Notes |
|---|---|---|---|
| `employee` | `ObjectId` | Required, ref `Employee` | Applicant |
| `leaveType` | `String` | Enum `annual`, `sick`, `casual`, `unpaid`, `other` | Leave category |
| `startDate` | `Date` | Required | Normalized UTC midnight start |
| `endDate` | `Date` | Required | Validated `>= startDate` |
| `totalDays` | `Number` | Required, `min: 1`, `max: 365` | Inclusive calendar days |
| `reason` | `String` | Required, `3–1000` chars | Hidden from generic team/oversight notifications |
| `status` | `String` | Enum `pending`, `approved`, `rejected`, `cancelled`; default `pending` | Lifecycle state |
| `reviewedBy` | `ObjectId` | Ref `Employee`, default `null` | Reviewing actor employee profile |
| `reviewedByRole` | `String` | Enum `[...ROLE_LIST, null]`, default `null` | Role captured at review time |
| `reviewedAt` | `Date` | Default `null` | UTC decision timestamp |
| `reviewComment` | `String` | Default `''`, max `500` chars | Optional approver remarks |

- **Indexes:** `{ employee: 1, status: 1, startDate: -1 }`, `{ status: 1, createdAt: -1 }`, `{ startDate: 1, endDate: 1, status: 1 }`.

---

### 2.6 `projects` (`server/models/Project.model.js`)

| Field | Type | Constraints / Defaults | Notes |
|---|---|---|---|
| `name` | `String` | Required, `2–120` chars | Project title |
| `projectCode` | `String` | Required, `unique`, uppercase, `/^[A-Z0-9_-]{2,20}$/` | Unique short code |
| `description` | `String` | Default `''`, max `2000` chars | Project summary |
| `owner` | `ObjectId` | Required, ref `Employee` | Automatically enrolled as lead `ProjectMember` |
| `department` | `ObjectId` | Required, ref `Department` | Owning department |
| `startDate` | `Date` | Required | Planned start date |
| `endDate` | `Date` | Required | Validated `>= startDate` |
| `status` | `String` | Enum `planning`, `active`, `on_hold`, `completed`, `cancelled`; default `planning` | Lifecycle status |
| `priority` | `String` | Enum `low`, `medium`, `high`, `urgent`; default `medium` | Urgency tier |
| `progress` | `Number` | Default `0`, `min: 0`, `max: 100` | Dynamically recalculated from tasks |

- **Indexes:** `{ projectCode: 1 }` (`unique`), `{ status: 1, priority: 1, endDate: 1 }`, `{ department: 1, status: 1 }`, `{ owner: 1, status: 1 }`.

---

### 2.7 `projectmembers` (`server/models/ProjectMember.model.js`)

| Field | Type | Constraints / Defaults | Notes |
|---|---|---|---|
| `project` | `ObjectId` | Required, ref `Project` | Parent project |
| `employee` | `ObjectId` | Required, ref `Employee` | Assigned employee |
| `role` | `String` | Enum `lead`, `member`; default `member` | Project-level role |
| `joinedAt` | `Date` | Default `Date.now` | Membership timestamp |
| `isActive` | `Boolean` | Default `true` | Cleared when removed or employee soft-deleted |

- **Indexes:** `{ project: 1, employee: 1 }` (`unique`), `{ project: 1, isActive: 1, role: 1 }`, `{ employee: 1, isActive: 1 }`.

---

### 2.8 `tasks` (`server/models/Task.model.js`)

| Field | Type | Constraints / Defaults | Notes |
|---|---|---|---|
| `title` | `String` | Required, `2–160` chars | Task headline |
| `description` | `String` | Default `''`, max `4000` chars | Task details |
| `project` | `ObjectId` | Required, ref `Project` | Parent project |
| `assignee` | `ObjectId` | Ref `Employee`, default `null` | Must be active project member |
| `reporter` | `ObjectId` | Required, ref `Employee` | Creator/reporter |
| `priority` | `String` | Enum `low`, `medium`, `high`, `urgent`; default `medium` | Urgency |
| `status` | `String` | Enum `todo`, `in_progress`, `in_review`, `done`; default `todo` | Workflow state (`Employee` capped at `in_review`) |
| `dueDate` | `Date` | Default `null` | Drives overdue analytics & leave overlap warnings |
| `estimatedHours` | `Number` | Default `null`, `0–1000` | Planned effort |
| `actualHours` | `Number` | Default `0`, `0–1000` | Logged effort |
| `tags` | `[String]` | Normalized lowercase, max `10` items | Optional labels |
| `completedAt` | `Date` | Default `null` | Managed automatically via `pre('validate')` on `status === 'done'` |

- **Indexes:** `{ project: 1, status: 1, createdAt: -1 }`, `{ assignee: 1, status: 1, dueDate: 1 }`, `{ reporter: 1, createdAt: -1 }`, `{ priority: 1, status: 1, dueDate: 1 }`.

---

### 2.9 `comments` (`server/models/Comment.model.js`)

| Field | Type | Constraints / Defaults | Notes |
|---|---|---|---|
| `task` | `ObjectId` | Required, ref `Task` | Parent task |
| `author` | `ObjectId` | Required, ref `Employee` | Commenting project member/lead/Admin |
| `content` | `String` | Required, `1–2000` chars | Comment body |

- **Index:** `{ task: 1, createdAt: 1 }`.

---

### 2.10 `notifications` (`server/models/Notification.model.js`)

| Field | Type | Constraints / Defaults | Notes |
|---|---|---|---|
| `recipient` | `ObjectId` | Required, ref `User` | Strictly private to owning user |
| `type` | `String` | Enum `leave_submitted`, `leave_approved`, `leave_rejected`, `task_assigned`, `task_status_changed`, `project_member_added`, `project_updated` | Event category |
| `title` | `String` | Required, `1–140` chars | Headline |
| `message` | `String` | Required, `1–500` chars | Context-safe summary |
| `entityType` | `String` | Enum `leave`, `task`, `project`, `employee`, `system` | Target category |
| `entityId` | `ObjectId` | Default `null` | Referenced record ID |
| `actionPath` | `String` | Default `''`, max `200` chars | Deep-link SPA route |
| `isRead` | `Boolean` | Default `false` | Read indicator |
| `readAt` | `Date` | Default `null` | UTC read timestamp |
| `dedupeKey` | `String` | Default `null`, `select: false` (stripped from JSON) | 5-minute duplicate event suppression key |

- **Indexes:** `{ recipient: 1, createdAt: -1 }`, `{ recipient: 1, isRead: 1, createdAt: -1 }`, `{ recipient: 1, dedupeKey: 1, createdAt: -1 }`.

---

### 2.11 `activitylogs` (`server/models/ActivityLog.model.js`)

| Field | Type | Constraints / Defaults | Notes |
|---|---|---|---|
| `actor` | `ObjectId` | Required, ref `Employee` | Acting user's employee record |
| `project` | `ObjectId` | Required, ref `Project` | Audited project |
| `task` | `ObjectId` | Ref `Task`, default `null` | Audited task if applicable |
| `action` | `String` | Enum: `project_created`, `project_updated`, `project_status_changed`, `member_added`, `member_removed`, `task_created`, `task_assigned`, `task_status_changed`, `task_priority_changed`, `task_updated`, `task_deleted`, `comment_added` | Event type |
| `description` | `String` | Required, max `500` chars | Human-readable summary |

- **Indexes:** `{ project: 1, createdAt: -1 }`, `{ task: 1, createdAt: -1 }`, `{ createdAt: -1 }`.
