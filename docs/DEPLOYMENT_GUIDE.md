# WorkBoard Production Deployment Guide

**Current Deployment Status:** `PREPARED` *(Hosting configuration, security hardening, environment templates, and account bootstrap scripts are ready; external Render, Vercel, and Atlas production provisioning await developer execution.)*

---

## 1. Deployment Architecture Overview

WorkBoard uses a split MERN hosting topology optimized for **zero-cost free-tier hosting** while preserving **`HttpOnly` + `SameSite=Lax` + `Secure` cookie security** and double-submit **CSRF protection**:

```text
Browser (HTTPS)
  │  Requests both UI routes (/*) and API calls (/api/*) on the SAME Vercel origin
  ▼
Vercel Hobby (Frontend SPA + Edge Rewrite Proxy)
  ├── Static React/Vite bundle (client/dist) + SPA fallback (client/vercel.json)
  └── Rewrite /api/:path* ──▶ Render HTTPS Backend
                                    │
                                    ▼
Render Free Web Service (Node.js + Express 4 API, rootDir: server)
  ├── Helmet, strict CORS allowlist (CLIENT_URL), Trust Proxy = 1, Rate Limiters
  ├── HttpOnly JWT Cookie + Timing-Safe Double-Submit CSRF + RBAC Middleware
  └── Mongoose 8 ODM (MONGO_URI) ──▶ MongoDB Atlas Replica Set (/workboard_prod)
```

### Why Vercel Same-Origin `/api` Rewrite Proxy Is Required

Hosting the frontend on `*.vercel.app` and backend directly on `*.onrender.com` makes them cross-site domains (`.vercel.app` and `.onrender.com` are different public suffixes). Without the proxy, third-party cookie blockers in Safari (ITP) and strict privacy browsers can drop cross-site cookies even when `COOKIE_SAME_SITE=none`. By routing `/api/*` through `client/vercel.json` to Render:

- All browser traffic uses one origin (`https://<your-vercel-app>.vercel.app`), so `HttpOnly` JWT cookies (`wb_access_token`) and double-submit CSRF cookies (`wb_csrf_token`) stay **`SameSite=Lax`** + **`Secure`** reliably across all browsers.
- JWTs are never stored in `localStorage` or returned in JSON response bodies.

---

## 2. Hosting Providers & Build/Startup Configuration

### Backend: Render Web Service (Free Tier)

Configured via [`render.yaml`](../render.yaml):

| Setting | Value |
| :--- | :--- |
| **Root Directory** | `server` |
| **Runtime** | Node.js |
| **Region** | `singapore` *(lowest latency to Asia/Kolkata & ap-south-1 Atlas)* |
| **Plan** | `free` |
| **Build Command** | `npm install --omit=dev` |
| **Start Command** | `npm start` (`node server.js`) |
| **Health Check Path** | `/api/health` |

> **Free-Tier Note:** Render Free web services spin down after `15` minutes of inactivity. The initial API request after idle hibernation takes ~`30–50` seconds while the container wakes.

### Frontend: Vercel (Hobby Tier)

Configured via [`client/vercel.json`](../client/vercel.json):

| Setting | Value |
| :--- | :--- |
| **Framework Preset** | Vite |
| **Root Directory** | `client` |
| **Build Command** | `npm run build` (`node ./node_modules/vite/bin/vite.js build`) |
| **Output Directory** | `dist` |
| **SPA Fallback & Headers** | Configured in `client/vercel.json` (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `/(.*) -> /index.html`) |

**Required Final Step Before Deploying Vercel:** Once Render assigns your live backend URL (`https://<your-render-service>.onrender.com`), prepend the `/api/:path*` proxy rewrite **above** the `/(.*)` SPA catch-all inside [`client/vercel.json`](../client/vercel.json):

```json
{
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://<your-render-service>.onrender.com/api/:path*"
    },
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```

---

## 3. MongoDB Atlas Production Configuration

Keep your existing replica-set cluster while isolating production from local development and automated tests:

| Environment | Database Name | Database User Privileges |
| :--- | :--- | :--- |
| **Production** | `workboard_prod` | Dedicated least-privilege user: `readWrite` on `workboard_prod` only |
| **Local Development** | `workboard` | Existing development credentials *(never reused in production)* |
| **Automated Tests** | `workboard_test` | Isolated test database used exclusively by Jest |

1. In MongoDB Atlas **Database Access**, create a dedicated database user restricted strictly to `readWrite@workboard_prod` (no cluster admin role, no access to `workboard` or `workboard_test`).
2. In Atlas **Network Access**, add Render's static outbound IP addresses (found in your Render service **Connect -> Outbound** tab). If Render free-tier IPs are unavailable or rotate unexpectedly, restrict temporary `0.0.0.0/0` access with strong credentials until outbound IPs are pinned.
3. Ensure your Atlas URI points specifically to `/workboard_prod` with `retryWrites=true&w=majority`. WorkBoard requires a replica set for multi-document ACID transactions.

---

## 4. Production Environment Variables (Names Only)

Never reuse development secrets (`server/.env`) or expose backend secrets in `VITE_*` variables.

### Backend (`server/` on Render Dashboard)

| Variable | Example / Rule |
| :--- | :--- |
| `NODE_ENV` | `production` *(enforces production error masking, `Secure` cookies, DB host redaction, and `seed.js` block)* |
| `PORT` | Injected automatically by Render (`server.js` reads `env.PORT`) |
| `CLIENT_URL` | Exact deployed Vercel origin (`https://<your-vercel-app>.vercel.app`, never `*`) |
| `MONGO_URI` | Standard or SRV Atlas URI for the dedicated `workboard_prod` user/database |
| `JWT_SECRET` | Newly generated cryptographic secret (`>= 64` characters, distinct from dev) |
| `JWT_EXPIRES_IN` | `1d` |
| `JWT_COOKIE_NAME` | `wb_access_token` |
| `CSRF_COOKIE_NAME` | `wb_csrf_token` |
| `COOKIE_SAME_SITE` | `lax` *(used with Vercel `/api` proxy rewrite)* |
| `COMPANY_TIMEZONE` | `Asia/Kolkata` |
| `ATTENDANCE_LATE_CUTOFF` | `09:30` |

### Frontend (`client/` on Vercel Project Settings)

| Variable | Example / Rule |
| :--- | :--- |
| `VITE_API_BASE_URL` | `/api` *(routes through Vercel same-origin proxy)* |

---

## 5. Secure Production Account Bootstrap

- Development demo seeding (`npm --prefix server run seed`) is explicitly disabled in production (`NODE_ENV=production` throws an error inside `server/utils/seed.js`), and public self-registration is disabled (`/api/auth/register` returns `404`).
- To initialize your production Admin account (and optional evaluation HR/Manager/Employee accounts) safely on `workboard_prod`, run [`server/utils/bootstrapProd.js`](../server/utils/bootstrapProd.js) with **unique, strong passwords** (`>= 12` characters with uppercase, lowercase, digit, and symbol; development passwords are rejected):

```bash
# Example operator invocation (provide real production values transiently in shell/Render job)
BOOTSTRAP_ADMIN_EMAIL="admin@yourdomain.com" \
BOOTSTRAP_ADMIN_PASSWORD="<STRONG_UNIQUE_ADMIN_PASSWORD>" \
BOOTSTRAP_HR_EMAIL="hr@yourdomain.com" \
BOOTSTRAP_HR_PASSWORD="<STRONG_UNIQUE_HR_PASSWORD>" \
BOOTSTRAP_MANAGER_EMAIL="manager@yourdomain.com" \
BOOTSTRAP_MANAGER_PASSWORD="<STRONG_UNIQUE_MANAGER_PASSWORD>" \
BOOTSTRAP_EMPLOYEE_EMAIL="employee@yourdomain.com" \
BOOTSTRAP_EMPLOYEE_PASSWORD="<STRONG_UNIQUE_EMPLOYEE_PASSWORD>" \
npm --prefix server run bootstrap:prod
```

- You may also provide only `BOOTSTRAP_ADMIN_EMAIL` + `BOOTSTRAP_ADMIN_PASSWORD`, sign into the deployed UI as Admin, and onboard additional employees securely from `/employees` and `/users`.
- Unset temporary `BOOTSTRAP_*` shell variables immediately after provisioning. Never commit passwords to Git.

---

## 6. Security Architecture Verification Checklist

- **HTTPS:** Automatic TLS on Vercel and Render (`Secure` flag enforced when `NODE_ENV=production`).
- **CORS:** `app.js` enforces strict origin allowlist matching `CLIENT_URL` with `credentials: true` and `X-CSRF-Token`.
- **Cookies & CSRF:** `wb_access_token` (`HttpOnly`) + `wb_csrf_token` validated in constant time (`crypto.timingSafeEqual`) on mutating routes (`csrfProtection`).
- **Session Revocation:** Logout, password change, role updates, and deactivation increment `User.tokenVersion`.
- **Error & Info Exposure:** Stack traces and internal Atlas cluster hostnames/DB names are omitted in `NODE_ENV=production` (`error.middleware.js`, `health.controller.js`).
- **Rate Limiting:** Strict `authLimiter` (`20` requests / `15` min) on login/password change and `apiLimiter` (`1000` requests / `15` min in production) globally.

---

## 7. Health Checks & Post-Deploy Verification

Once deployed:

1. **Backend Health & Status:**
   - `GET https://<render-service>.onrender.com/api/health` -> expects `HTTP 200`, `data.status === "ok"`, `data.database.status === "connected"`, `replicaSet === true`, and zero `host`/`name` leakage.
   - `GET https://<render-service>.onrender.com/api/status` -> identical contract.
2. **Frontend Runtime Check:**
   - Visit `https://<vercel-app>.vercel.app/status` -> confirm `WorkBoard v1.0`, `API Server: Healthy`, `MongoDB Atlas: connected`.
   - Hard-refresh `/login`, `/dashboard`, and `/projects` directly -> confirm `vercel.json` SPA fallback returns `200` with zero `404` responses.
3. **Four-Role Live Matrix:** Sign in sequentially as `Admin`, `HR`, `Manager`, and `Employee` across desktop (`1280x800`), tablet (`768x1024`), and mobile (`375x812`), confirming cookie persistence across page reload, `X-CSRF-Token` acceptance on mutations, `403` isolation for restricted pages (`/reports`, `/users`), password rotation (`tokenVersion` invalidation), and clean logout.

---

## 8. Troubleshooting & Redeployment

- **502 / Slow First Request:** Render Free container is waking up from idle sleep; wait `30–50s` and refresh `/api/health`.
- **`403 CORS_ERROR`:** Ensure `CLIENT_URL` in Render matches the exact Vercel `https://` origin without a trailing slash (`/`).
- **`401 UNAUTHORIZED` or `403 CSRF_VALIDATION_FAILED` After Login:** Verify the `/api/:path*` rewrite in `client/vercel.json` is active **above** `/(.*)` and `VITE_API_BASE_URL=/api`.
- **`503 Degraded` on `/api/health`:** Check MongoDB Atlas Network Access rules for Render outbound IPs and verify `workboard_prod` credentials in `MONGO_URI`.
- **Redeployment Process:** Run `npm --prefix server test`, `npm --prefix client test`, and `npm --prefix client run build` locally, commit and push normally to `main`, and both Render (`autoDeploy: true`) and Vercel rebuild automatically from GitHub `main`.
