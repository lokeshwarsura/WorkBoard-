# WorkBoard – Employee & Project Management Platform

**People. Projects. Productivity.**

WorkBoard is an integrated enterprise MERN stack platform combining **WorkEase** (workforce, departments, attendance, leave management, availability) and **TeamBoard** (projects, memberships, tasks, Kanban board, activity tracking) into one unified application.

---

## Key Differentiators

- **Unified Availability-Aware Task Assignment:** Managers see employee attendance status, approved leave conflicts, and active task workload before assigning tasks.
- **Strict Role-Based Access Control (RBAC):** Backend-enforced permissions across `Admin`, `HR`, `Manager`, and `Employee` roles, including object-level reporting-line and project-membership checks.
- **Company Timezone Accuracy:** Server-side `Asia/Kolkata` workday boundary calculation (`09:30` cutoff) with UTC timestamp storage.
- **Transactional Data Integrity:** Designed for MongoDB Atlas replica-set multi-document ACID transactions.

---

## Technology Stack

- **Frontend:** React.js, Vite, JavaScript, Tailwind CSS, React Router DOM, Axios, Lucide React, Recharts
- **Backend:** Node.js, Express.js, Mongoose ODM, JWT, bcrypt, Helmet, CORS, Express Rate Limit, Express Validator
- **Database:** MongoDB Atlas

---

## Project Structure

```text
WorkBoard/
├── client/          # React + Vite + Tailwind CSS frontend
├── server/          # Express + Mongoose modular backend
├── docs/            # Architecture diagrams, screenshots, API & Code0 docs
├── .env.example     # Environment variable template
└── README.md
```

---

## Local Setup Instructions

### 1. Prerequisites
- Node.js `v18+` (verified locally on `v24.15.0`)
- MongoDB Atlas cluster URI (replica set enabled)

### 2. Backend Setup
```bash
cd server
cp .env.example .env
# Edit server/.env with your MONGO_URI and JWT_SECRET
npm install
npm run dev
```

### 3. Frontend Setup
```bash
cd client
cp .env.example .env
npm install
npm run dev
```

---

## Implementation Progress

- [x] **Phase 1:** Requirements, Architecture, Database Schema & RBAC Plan
- [x] **Phase 2:** Project Setup & Backend/Frontend Foundation
- [ ] **Phase 3:** Authentication & RBAC
- [ ] **Phase 4:** Employee & Department Management
- [ ] **Phase 5:** Attendance & Leave Management
- [ ] **Phase 6:** Project & Team Management
- [ ] **Phase 7:** Task Management, Kanban & Unified Availability
- [ ] **Phase 8:** Unified Dashboard & Analytics
- [ ] **Phase 9:** Frontend Polish & Responsive Design
- [ ] **Phase 10:** Testing, Security Review & Documentation
- [ ] **Phase 11:** GitHub Preparation & Deployment

---

## Documentation Links

- [API Documentation](docs/API_DOCUMENTATION.md)
- [Code0 Usage Log](docs/CODE0_USAGE.md)
