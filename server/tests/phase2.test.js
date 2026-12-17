const request = require('supertest');
const app = require('../app');
const {
  getCompanyWorkDate,
  evaluateAttendanceStatus,
} = require('../utils/timezone');
const { ATTENDANCE_STATUS } = require('../config/constants');

describe('Phase 2 Backend Foundation', () => {
  describe('GET /api/health and GET /api/status', () => {
    it('returns structured health payload with security headers and company timezone config', async () => {
      const res = await request(app).get('/api/health');

      // Without an active MongoDB connection in unit tests, health returns 503 degraded status cleanly
      expect([200, 503]).toContain(res.statusCode);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toMatchObject({
        companyTimezone: 'Asia/Kolkata',
        attendanceLateCutoff: '09:30',
      });
      expect(res.body.data).toHaveProperty('database.status');
    });

    it('exposes GET /api/status with the same runtime health contract', async () => {
      const res = await request(app).get('/api/status');

      expect([200, 503]).toContain(res.statusCode);
      expect(res.body).toHaveProperty('data.companyTimezone', 'Asia/Kolkata');
      expect(res.body).toHaveProperty('data.database.status');
    });

    it('allows credentialed CORS for configured localhost:5175 origin and blocks untrusted origins', async () => {
      const allowedRes = await request(app)
        .options('/api/auth/login')
        .set('Origin', 'http://localhost:5175')
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'Content-Type,X-CSRF-Token');

      expect(allowedRes.statusCode).toBe(204);
      expect(allowedRes.headers['access-control-allow-origin']).toBe(
        'http://localhost:5175'
      );
      expect(allowedRes.headers['access-control-allow-credentials']).toBe(
        'true'
      );

      const blockedRes = await request(app)
        .get('/api/health')
        .set('Origin', 'https://untrusted.example.com');

      expect(blockedRes.statusCode).toBe(403);
      expect(blockedRes.body.errorCode).toBe('CORS_ERROR');
    });
  });

  describe('404 & Error Handling Middleware', () => {
    it('returns standardized 404 JSON envelope for unknown endpoints', async () => {
      const res = await request(app).get('/api/non-existent-endpoint');

      expect(res.statusCode).toBe(404);
      expect(res.body).toEqual({
        success: false,
        message: 'Route not found: GET /api/non-existent-endpoint',
        errorCode: 'ROUTE_NOT_FOUND',
      });
    });

    it('returns standardized 400 JSON error for malformed JSON payloads', async () => {
      const res = await request(app)
        .post('/api/health')
        .set('Content-Type', 'application/json')
        .send('{"invalidJson": ');

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.errorCode).toBe('INVALID_JSON');
    });
  });

  describe('Company Timezone & Attendance Cutoff Utility (Asia/Kolkata, 09:30)', () => {
    it('computes workDate in Asia/Kolkata across UTC midnight boundary', () => {
      // 2026-12-16T19:00:00Z is 2026-12-17 00:30:00 IST
      const utcLateEvening = new Date('2026-12-16T19:00:00.000Z');
      expect(getCompanyWorkDate(utcLateEvening, 'Asia/Kolkata')).toBe(
        '2026-12-17'
      );
    });

    it('marks check-ins at or before 09:30 IST as present', () => {
      // 09:30 IST = 04:00 UTC
      const exactCutoff = new Date('2026-12-16T04:00:00.000Z');
      expect(
        evaluateAttendanceStatus(exactCutoff, '09:30', 'Asia/Kolkata')
      ).toBe(ATTENDANCE_STATUS.PRESENT);

      // 09:15 IST = 03:45 UTC
      const earlyCheckIn = new Date('2026-12-16T03:45:00.000Z');
      expect(
        evaluateAttendanceStatus(earlyCheckIn, '09:30', 'Asia/Kolkata')
      ).toBe(ATTENDANCE_STATUS.PRESENT);
    });

    it('marks check-ins after 09:30 IST as late', () => {
      // 09:31 IST = 04:01 UTC
      const lateCheckIn = new Date('2026-12-16T04:01:00.000Z');
      expect(
        evaluateAttendanceStatus(lateCheckIn, '09:30', 'Asia/Kolkata')
      ).toBe(ATTENDANCE_STATUS.LATE);
    });
  });
});
