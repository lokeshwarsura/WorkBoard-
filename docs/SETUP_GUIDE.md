# WorkBoard — Local Setup & Execution Guide

This guide walks through setting up, running, seeding, and testing **WorkBoard** (`People. Projects. Productivity.`) locally on Windows, macOS, or Linux.

---

## 1. Prerequisites

- **Node.js:** `v18+` LTS (`server/tests` & `client` verified on Node `v24.15.0` on Windows)
- **npm:** `v9+`
- **MongoDB Atlas Cluster (Replica Set Required):** WorkBoard uses multi-document ACID transactions (`mongoose.startSession()` + `session.withTransaction()`). Standalone local `mongod` instances without replica-set initialization (`rs.initiate()`) will fail transactional writes.
- **Git:** To clone the repository cleanly.

---

## 2. Clone & Install Dependencies

```bash
git clone https://github.com/lokeshwarsura/WorkBoard-.git
cd "WorkBoard – Employee & Project Management Platform"

# Install backend and frontend dependencies separately
npm --prefix server install
npm --prefix client install
```

> **Windows Tip:** Notice all scripts in `server/package.json` and `client/package.json` invoke local binaries directly (`node ./node_modules/...`) so paths containing spaces or `&` characters execute safely on Windows PowerShell / `cmd.exe`.

---

## 3. Environment Configuration

Never commit real `.env` files or secrets. Template files are provided cleanly:
- Root reference: [`.env.example`](../.env.example)
- Backend template: [`server/.env.example`](../server/.env.example)
- Frontend template: [`client/.env.example`](../client/.env.example)

### 3.1 Create Backend Environment (`server/.env`)
```bash
cp server/.env.example server/.env
```

Edit `server/.env` with your local development settings:

| Variable | Description | Example (Development Only) |
|---|---|---|
| `NODE_ENV` | Runtime mode (`development`, `test`, `production`) | `development` |
| `PORT` | Express API listening port | `5000` |
| `CLIENT_URL` | Comma-separated CORS origin allowlist | `http://localhost:5173,http://localhost:5174,http://localhost:5175` |
| `MONGO_URI` | MongoDB Atlas replica-set URI pointing to `/workboard` | `mongodb+srv://<user>:<pass>@<cluster>/workboard?retryWrites=true&w=majority` |
| `MONGO_TEST_URI` | Optional isolated test DB URI (defaults to deriving `workboard_test`) | Leave blank or set `/workboard_test` |
| `JWT_SECRET` | Strong random signing secret (`>= 32` chars in production) | Generate 64+ random hex chars |
| `JWT_EXPIRES_IN` | Token lifetime | `1d` |
| `JWT_COOKIE_NAME` | `HttpOnly` JWT cookie identifier | `wb_access_token` |
| `CSRF_COOKIE_NAME` | Readable CSRF cookie identifier | `wb_csrf_token` |
| `COOKIE_SAME_SITE` | `lax` locally; `none` when frontend/backend use separate HTTPS domains | `lax` |
| `COMPANY_TIMEZONE` | IANA timezone used for attendance `workDate` & analytics | `Asia/Kolkata` |
| `ATTENDANCE_LATE_CUTOFF` | Local 24-hour cutoff (`HH:MM`) marking late check-ins | `09:30` |

> **Windows Local DNS / Atlas SRV Troubleshooting:** If your local network DNS resolver returns `127.0.0.1` in Node `dns.getServers()` and `mongodb+srv://` fails with `querySrv ECONNREFUSED`, use the standard `mongodb://<user>:<pass>@<host1>:27017,<host2>:27017,<host3>:27017/workboard?ssl=true&replicaSet=...&authSource=admin&retryWrites=true&w=majority` connection string provided in Atlas **Connect -> Drivers -> View legacy / standard connection string**, without hardcoding DNS servers in application code.

### 3.2 Create Frontend Environment (`client/.env`)
```bash
cp client/.env.example client/.env
```
- Local development can use `VITE_API_BASE_URL=http://localhost:5000/api` (already allowlisted by `server/.env`), or `/api` when relying on `client/vite.config.js` Vite proxy.

---

## 4. Database Seeding (Development Only)

Populate realistic demo departments (`ENG`, `HR`, `PROD`) and role accounts cleanly without wiping existing operational records:

```bash
npm --prefix server run seed
```

- **Guardrails in `server/utils/seed.js`:**
  - Throws immediately if `NODE_ENV=production` (never runs against production data).
  - Reconciles `admin@workboard.io`, `hr@workboard.io`, `manager@workboard.io`, and `employee@workboard.io` with matching `Employee` profiles and manager hierarchy (`Ananya Patel` reports to `Rohan Verma`).
  - Uses documented **development-only** password (`WorkBoard@123`). Change or override for any shared environment.

For initializing a clean production database (`workboard_prod`) without demo credentials, see [`server/utils/bootstrapProd.js`](../server/utils/bootstrapProd.js) and [`docs/DEPLOYMENT_GUIDE.md`](./DEPLOYMENT_GUIDE.md).

---

## 5. Start Development Servers

Run backend and frontend in two separate terminals:

```bash
# Terminal 1 — Express API Server (port 5000)
npm --prefix server run dev
# Or without nodemon:
npm --prefix server start

# Terminal 2 — React / Vite Frontend (port 5173)
npm --prefix client run dev
```

Verify both services:
1. **Health Endpoint:** `http://localhost:5000/api/health` (and `/api/status`) → expects HTTP `200`, `data.database.status === "connected"`, and `replicaSet: true`.
2. **Web UI:** Open `http://localhost:5173/login` or `http://localhost:5173/status`.

---

## 6. Running Automated Tests & Production Build

```bash
# 1. Backend Jest + Supertest Suite (runs against isolated workboard_test DB)
npm --prefix server test

# 2. Frontend Vitest + React Testing Library Suite
npm --prefix client test

# 3. Frontend Production Vite Build
npm --prefix client run build
```

- **Important:** `server/tests/helpers/testDb.js` derives an isolated `_test` database name from `MONGO_URI` (or uses `MONGO_TEST_URI`), ensuring tests **never** touch your `workboard` or `workboard_prod` data.
- **Note on Windows `npm --prefix server test`:** Jest runs serially via `--runInBand` and cleanly closes Mongoose connections (`rateLimit.middleware.js` disables background intervals in `test` mode).
