// Set isolated deterministic test JWT secret before requiring env/jwt modules
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET =
  'test_only_workboard_jwt_secret_at_least_64_chars_long_1234567890abcdef';
process.env.JWT_EXPIRES_IN = '1d';

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User.model');
const authService = require('../services/auth.service');
const jwtUtils = require('../utils/jwt.utils');
const { ROLES } = require('../config/constants');

describe('Checkpoint 2 — User Model, JWT/Cookie Utils & Auth Service', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('User Model Schema, Normalization & Serialization', () => {
    it('normalizes email, defaults role to employee and isActive to true, and strips sensitive fields', async () => {
      const hash = await bcrypt.hash('WorkBoard123!', 10);
      const user = new User({
        name: '  Alice Developer  ',
        email: '  Alice.Dev@WorkBoard.IO  ',
        passwordHash: hash,
      });

      const validationError = user.validateSync();
      expect(validationError).toBeUndefined();
      expect(user.name).toBe('Alice Developer');
      expect(user.email).toBe('alice.dev@workboard.io');
      expect(user.role).toBe(ROLES.EMPLOYEE);
      expect(user.isActive).toBe(true);
      expect(user.tokenVersion).toBe(0);

      const json = user.toJSON();
      expect(json.passwordHash).toBeUndefined();
      expect(json.tokenVersion).toBeUndefined();
      expect(json.__v).toBeUndefined();

      const safe = user.toSafeObject();
      expect(safe).not.toHaveProperty('passwordHash');
      expect(safe).not.toHaveProperty('tokenVersion');
      expect(safe.email).toBe('alice.dev@workboard.io');
    });

    it('enforces select: false on passwordHash and tokenVersion and defines unique/sparse indexes', () => {
      expect(User.schema.path('passwordHash').options.select).toBe(false);
      expect(User.schema.path('tokenVersion').options.select).toBe(false);

      const indexes = User.schema.indexes();
      const emailIdx = indexes.find(([fields]) => fields.email === 1);
      const empIdx = indexes.find(([fields]) => fields.employee === 1);

      expect(emailIdx[1]).toMatchObject({ unique: true });
      expect(empIdx[1]).toMatchObject({
        unique: true,
        partialFilterExpression: { employee: { $type: 'objectId' } },
      });
    });

    it('rejects invalid email and unauthorized role values on schema validation', () => {
      const invalidUser = new User({
        name: 'Bob',
        email: 'not-an-email',
        passwordHash: 'hash',
        role: 'superadmin',
      });

      const err = invalidUser.validateSync();
      expect(err).toBeDefined();
      expect(err.errors.email).toBeDefined();
      expect(err.errors.role).toBeDefined();
    });

    it('verifies passwords securely via comparePassword', async () => {
      const hash = await authService.hashPassword('StrongPass99!');
      const user = new User({
        name: 'Carol Tester',
        email: 'carol@workboard.io',
        passwordHash: hash,
      });

      await expect(user.comparePassword('StrongPass99!')).resolves.toBe(true);
      await expect(user.comparePassword('WrongPass!')).resolves.toBe(false);
      await expect(user.comparePassword('')).resolves.toBe(false);
    });
  });

  describe('JWT, Cookie & CSRF Utilities', () => {
    it('signs and verifies valid JWT access tokens', () => {
      const userId = new mongoose.Types.ObjectId().toString();
      const token = jwtUtils.signAccessToken({
        userId,
        role: ROLES.MANAGER,
        tokenVersion: 2,
      });

      const decoded = jwtUtils.verifyAccessToken(token);
      expect(decoded.sub).toBe(userId);
      expect(decoded.role).toBe(ROLES.MANAGER);
      expect(decoded.tv).toBe(2);
      expect(decoded.exp).toBeGreaterThan(decoded.iat);
    });

    it('rejects tampered and expired JWT tokens with AppError 401', async () => {
      const userId = new mongoose.Types.ObjectId().toString();
      const validToken = jwtUtils.signAccessToken({ userId, role: ROLES.EMPLOYEE });
      const tampered = `${validToken.slice(0, -4)}xxxx`;

      expect(() => jwtUtils.verifyAccessToken(tampered)).toThrow(
        'Invalid authentication token'
      );

      const expiredToken = jwtUtils.signAccessToken(
        { userId, role: ROLES.EMPLOYEE },
        { expiresIn: '1ms' }
      );
      await new Promise((r) => setTimeout(r, 20));
      expect(() => jwtUtils.verifyAccessToken(expiredToken)).toThrow(
        'Authentication token expired'
      );
    });

    it('validates CSRF double-submit tokens in constant time and configures HTTP-only cookies', () => {
      const csrf = jwtUtils.generateCsrfToken();
      expect(csrf).toHaveLength(64);
      expect(jwtUtils.verifyCsrfTokenMatch(csrf, csrf)).toBe(true);
      expect(jwtUtils.verifyCsrfTokenMatch(csrf, '0'.repeat(64))).toBe(false);
      expect(jwtUtils.verifyCsrfTokenMatch(csrf, '')).toBe(false);

      const accessCookieOpts = jwtUtils.buildAccessCookieOptions();
      expect(accessCookieOpts.httpOnly).toBe(true);
      expect(accessCookieOpts.sameSite).toBe('lax');

      const mockRes = {
        cookie: jest.fn(),
        clearCookie: jest.fn(),
      };
      jwtUtils.setAuthCookies(mockRes, { accessToken: 'jwt', csrfToken: csrf });
      expect(mockRes.cookie).toHaveBeenCalledTimes(2);
      jwtUtils.clearAuthCookies(mockRes);
      expect(mockRes.clearCookie).toHaveBeenCalledTimes(2);
    });
  });

  describe('Auth Service Workflows & Privilege Escalation Guards', () => {
    it('logs in an active user, updates lastLoginAt, issues tokens, and hides passwordHash', async () => {
      const passwordHash = await authService.hashPassword('ValidPass123!');
      const userDoc = new User({
        name: 'Admin User',
        email: 'admin@workboard.io',
        passwordHash,
        role: ROLES.ADMIN,
        isActive: true,
        tokenVersion: 1,
      });
      userDoc.save = jest.fn().mockResolvedValue(userDoc);

      jest.spyOn(User, 'findOne').mockReturnValue({
        select: jest.fn().mockResolvedValue(userDoc),
      });

      const result = await authService.loginUser({
        email: '  ADMIN@WorkBoard.io ',
        password: 'ValidPass123!',
      });

      expect(userDoc.save).toHaveBeenCalledTimes(1);
      expect(userDoc.lastLoginAt).toBeInstanceOf(Date);
      expect(result.accessToken).toBeTruthy();
      expect(result.csrfToken).toHaveLength(64);
      expect(result.user.role).toBe(ROLES.ADMIN);
      expect(result.user).not.toHaveProperty('passwordHash');
    });

    it('rejects missing credentials, unknown email, invalid password, and inactive users safely', async () => {
      await expect(
        authService.loginUser({ email: '', password: '' })
      ).rejects.toMatchObject({ statusCode: 400, errorCode: 'MISSING_CREDENTIALS' });

      jest.spyOn(User, 'findOne').mockReturnValue({
        select: jest.fn().mockResolvedValue(null),
      });
      await expect(
        authService.loginUser({ email: 'nobody@workboard.io', password: 'Password1!' })
      ).rejects.toMatchObject({
        statusCode: 401,
        message: 'Invalid email or password',
        errorCode: 'INVALID_CREDENTIALS',
      });

      const passwordHash = await authService.hashPassword('RealPassword1!');
      const inactiveUser = new User({
        name: 'Disabled User',
        email: 'disabled@workboard.io',
        passwordHash,
        isActive: false,
      });
      jest.spyOn(User, 'findOne').mockReturnValue({
        select: jest.fn().mockResolvedValue(inactiveUser),
      });

      // Wrong password on inactive account still yields generic 401 without disclosing account status
      await expect(
        authService.loginUser({ email: 'disabled@workboard.io', password: 'WrongPassword1!' })
      ).rejects.toMatchObject({ statusCode: 401, errorCode: 'INVALID_CREDENTIALS' });

      // Valid password on inactive account yields 403 ACCOUNT_INACTIVE
      await expect(
        authService.loginUser({ email: 'disabled@workboard.io', password: 'RealPassword1!' })
      ).rejects.toMatchObject({ statusCode: 403, errorCode: 'ACCOUNT_INACTIVE' });
    });

    it('invalidates prior JWT sessions upon logout via tokenVersion increment', async () => {
      const userId = new mongoose.Types.ObjectId();
      const userDoc = new User({
        _id: userId,
        name: 'Session User',
        email: 'session@workboard.io',
        passwordHash: 'hash',
        role: ROLES.EMPLOYEE,
        isActive: true,
        tokenVersion: 0,
      });

      const token = jwtUtils.signAccessToken({
        userId: userId.toString(),
        role: ROLES.EMPLOYEE,
        tokenVersion: 0,
      });

      jest.spyOn(User, 'findById').mockReturnValue({
        select: jest.fn().mockResolvedValue(userDoc),
      });

      const sessionUser = await authService.verifyUserSessionFromToken(token);
      expect(sessionUser.email).toBe('session@workboard.io');

      jest
        .spyOn(User, 'findByIdAndUpdate')
        .mockResolvedValue({ ...userDoc.toSafeObject(), tokenVersion: 1 });
      const logoutRes = await authService.logoutUser(userId.toString());
      expect(logoutRes.revoked).toBe(true);

      // Simulate updated tokenVersion stored in DB after logout
      userDoc.tokenVersion = 1;
      await expect(
        authService.verifyUserSessionFromToken(token)
      ).rejects.toMatchObject({ statusCode: 401, errorCode: 'SESSION_REVOKED' });
    });

    it('prevents public self-registration and HR privilege escalation on createUser', async () => {
      await expect(
        authService.createUser({
          actor: null,
          name: 'Hacker',
          email: 'hacker@workboard.io',
          password: 'Password123!',
        })
      ).rejects.toMatchObject({ statusCode: 403, errorCode: 'FORBIDDEN' });

      await expect(
        authService.createUser({
          actor: { id: '1', role: ROLES.EMPLOYEE },
          name: 'Peer',
          email: 'peer@workboard.io',
          password: 'Password123!',
        })
      ).rejects.toMatchObject({ statusCode: 403, errorCode: 'FORBIDDEN' });

      // HR attempting to assign Admin role is rejected
      await expect(
        authService.createUser({
          actor: { id: '2', role: ROLES.HR },
          name: 'Escalated',
          email: 'escalated@workboard.io',
          password: 'Password123!',
          role: ROLES.ADMIN,
        })
      ).rejects.toMatchObject({ statusCode: 403, errorCode: 'PRIVILEGE_ESCALATION' });

      // HR creating standard account defaults strictly to employee role
      jest.spyOn(User, 'findOne').mockResolvedValue(null);
      const createSpy = jest.spyOn(User, 'create').mockImplementation(async (data) => {
        return new User({ ...data, _id: new mongoose.Types.ObjectId() });
      });

      const created = await authService.createUser({
        actor: { id: '2', role: ROLES.HR },
        name: 'New Hire',
        email: 'NewHire@WorkBoard.IO',
        password: 'Password123!',
      });

      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'newhire@workboard.io',
          role: ROLES.EMPLOYEE,
        })
      );
      expect(created.role).toBe(ROLES.EMPLOYEE);
      expect(created).not.toHaveProperty('passwordHash');
    });

    it('allows only Admin to change roles and blocks Admin self-demotion', async () => {
      const targetId = new mongoose.Types.ObjectId().toString();

      await expect(
        authService.updateUserRole({
          actor: { id: '2', role: ROLES.HR },
          targetUserId: targetId,
          role: ROLES.ADMIN,
        })
      ).rejects.toMatchObject({ statusCode: 403, errorCode: 'FORBIDDEN' });

      await expect(
        authService.updateUserRole({
          actor: { id: targetId, role: ROLES.ADMIN },
          targetUserId: targetId,
          role: ROLES.EMPLOYEE,
        })
      ).rejects.toMatchObject({ statusCode: 400, errorCode: 'CANNOT_DEMOTE_SELF' });

      const targetDoc = new User({
        _id: targetId,
        name: 'Target User',
        email: 'target@workboard.io',
        passwordHash: 'hash',
        role: ROLES.EMPLOYEE,
        tokenVersion: 0,
      });
      targetDoc.save = jest.fn().mockResolvedValue(targetDoc);

      jest.spyOn(User, 'findById').mockReturnValue({
        select: jest.fn().mockResolvedValue(targetDoc),
      });

      const updated = await authService.updateUserRole({
        actor: { id: new mongoose.Types.ObjectId().toString(), role: ROLES.ADMIN },
        targetUserId: targetId,
        role: ROLES.MANAGER,
      });

      expect(updated.role).toBe(ROLES.MANAGER);
      expect(targetDoc.tokenVersion).toBe(1);
    });

    it('retrieves active current user cleanly and rejects missing or inactive users', async () => {
      const userId = new mongoose.Types.ObjectId();
      const activeUser = new User({
        _id: userId,
        name: 'Current User',
        email: 'current@workboard.io',
        passwordHash: 'hash',
        role: ROLES.HR,
        isActive: true,
      });

      jest.spyOn(User, 'findById').mockResolvedValueOnce(activeUser);
      const result = await authService.getCurrentUser(userId.toString());
      expect(result.email).toBe('current@workboard.io');
      expect(result.role).toBe(ROLES.HR);
      expect(result).not.toHaveProperty('passwordHash');

      jest.spyOn(User, 'findById').mockResolvedValueOnce(null);
      await expect(authService.getCurrentUser(userId.toString())).rejects.toMatchObject({
        statusCode: 401,
        errorCode: 'UNAUTHORIZED',
      });

      const inactive = new User({
        _id: userId,
        name: 'Inactive User',
        email: 'inactive@workboard.io',
        passwordHash: 'hash',
        isActive: false,
      });
      jest.spyOn(User, 'findById').mockResolvedValueOnce(inactive);
      await expect(authService.getCurrentUser(userId.toString())).rejects.toMatchObject({
        statusCode: 403,
        errorCode: 'ACCOUNT_INACTIVE',
      });
    });

    it('rejects tokens issued before passwordChangedAt and redacts auth secrets in logger', async () => {
      const userId = new mongoose.Types.ObjectId();
      const token = jwtUtils.signAccessToken({
        userId: userId.toString(),
        role: ROLES.EMPLOYEE,
        tokenVersion: 0,
      });

      const futureChangedUser = new User({
        _id: userId,
        name: 'Rotated User',
        email: 'rotated@workboard.io',
        passwordHash: 'hash',
        role: ROLES.EMPLOYEE,
        isActive: true,
        tokenVersion: 0,
        passwordChangedAt: new Date(Date.now() + 60_000),
      });

      jest.spyOn(User, 'findById').mockReturnValue({
        select: jest.fn().mockResolvedValue(futureChangedUser),
      });

      await expect(
        authService.verifyUserSessionFromToken(token)
      ).rejects.toMatchObject({ statusCode: 401, errorCode: 'SESSION_REVOKED' });

      const logger = require('../utils/logger');
      const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      logger.error('Auth failure sample', {
        password: 'plain',
        passwordHash: '$2a$10$secret',
        csrfToken: 'csrf123',
        wb_access_token: 'jwt123',
        safeEmail: 'user@workboard.io',
      });

      expect(errSpy).toHaveBeenCalledTimes(1);
      const loggedJson = errSpy.mock.calls[0][0];
      expect(loggedJson).not.toContain('plain');
      expect(loggedJson).not.toContain('$2a$10$secret');
      expect(loggedJson).not.toContain('csrf123');
      expect(loggedJson).not.toContain('jwt123');
      expect(loggedJson).toContain('[REDACTED]');
    });
  });
});
