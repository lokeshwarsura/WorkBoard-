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

_Additional endpoint groups (`/api/auth`, `/api/employees`, `/api/departments`, `/api/attendance`, `/api/leaves`, `/api/projects`, `/api/project-members`, `/api/tasks`, `/api/comments`, `/api/notifications`, `/api/dashboard`, `/api/analytics`) will be documented incrementally as each phase is implemented and verified._
