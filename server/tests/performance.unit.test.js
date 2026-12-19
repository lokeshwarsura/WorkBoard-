const http = require('http');
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const User = require('../models/User.model');
const Employee = require('../models/Employee.model');
const Attendance = require('../models/Attendance.model');
const Project = require('../models/Project.model');
const ProjectMember = require('../models/ProjectMember.model');
const Task = require('../models/Task.model');
const LeaveRequest = require('../models/LeaveRequest.model');
const authService = require('../services/auth.service');
const leaveService = require('../services/leave.service');
const projectService = require('../services/project.service');
const {
  aggregateTaskMetrics,
  aggregateWorkloadMetrics,
  resolveDateWindow,
} = require('../services/analytics.service');
const {
  getEmployeesWorkloadMap,
  getApprovedLeaveConflictsMap,
} = require('../services/availability.service');
const {
  TARGET_INDEX_KEYS,
  TARGET_INDEX_NAME,
  ensureAttendanceSortIndex,
} = require('../utils/migrateAttendanceIndex');
const { signAccessToken } = require('../utils/jwt.utils');
const env = require('../config/env');

const buildChain = (value) => {
  const chain = {
    select: jest.fn(() => chain),
    populate: jest.fn(() => chain),
    sort: jest.fn(() => chain),
    skip: jest.fn(() => chain),
    limit: jest.fn(() => chain),
    session: jest.fn(() => chain),
    lean: jest.fn(() => chain),
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  };
  return chain;
};

describe('Backend Performance Optimizations & Regression Guards', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sets CORS Access-Control-Max-Age header while still blocking disallowed origins', async () => {
    const allowedOrigin = env.CLIENT_URL.split(',')[0].trim();

    const preflightRes = await request(app)
      .options('/api/dashboard/overview')
      .set('Origin', allowedOrigin)
      .set('Access-Control-Request-Method', 'POST');

    expect([200, 204]).toContain(preflightRes.status);
    expect(preflightRes.headers['access-control-max-age']).toBe('86400');

    const blockedRes = await request(app)
      .get('/api/health')
      .set('Origin', 'https://unauthorized.example.com');

    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.errorCode).toBe('CORS_ERROR');
  });

  it('executes only 1 User lookup on GET /api/auth/me without exposing passwordHash or tokenVersion', async () => {
    const userId = new mongoose.Types.ObjectId();
    const empId = new mongoose.Types.ObjectId();
    const leanUserDoc = {
      _id: userId,
      name: 'Performance Tester',
      email: 'perf@workboard.io',
      role: 'admin',
      employee: empId,
      isActive: true,
      mustChangePassword: false,
      isProtected: false,
      isDeleted: false,
      tokenVersion: 3,
      passwordHash: '$2a$12$hiddenHashShouldNeverLeak',
      lastLoginAt: new Date('2026-12-19T06:00:00Z'),
    };

    const findByIdSpy = jest
      .spyOn(User, 'findById')
      .mockImplementation(() => buildChain(leanUserDoc));

    const token = signAccessToken({
      userId,
      role: 'admin',
      tokenVersion: 3,
    });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', [`${env.JWT_COOKIE_NAME}=${token}`]);

    expect(res.status).toBe(200);
    expect(findByIdSpy).toHaveBeenCalledTimes(1);
    expect(res.body.data.user.email).toBe('perf@workboard.io');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.user.tokenVersion).toBeUndefined();
    expect(res.body.data.csrfToken).toBeTruthy();
  });

  it('gzip-compresses responses larger than 1 KB over HTTP when client accepts gzip', async () => {
    const userId = new mongoose.Types.ObjectId();
    const empId = new mongoose.Types.ObjectId();
    const leanUserDoc = {
      _id: userId,
      name: 'A'.repeat(1200),
      email: 'compress@workboard.io',
      role: 'admin',
      employee: empId,
      isActive: true,
      mustChangePassword: false,
      isProtected: false,
      isDeleted: false,
      tokenVersion: 0,
    };

    jest.spyOn(User, 'findById').mockImplementation(() => buildChain(leanUserDoc));

    const token = signAccessToken({
      userId,
      role: 'admin',
      tokenVersion: 0,
    });

    const server = app.listen(0);
    try {
      const { port } = server.address();
      const result = await new Promise((resolve, reject) => {
        const req = http.get(
          {
            hostname: '127.0.0.1',
            port,
            path: '/api/auth/me',
            headers: {
              Cookie: `${env.JWT_COOKIE_NAME}=${token}`,
              'Accept-Encoding': 'gzip',
            },
          },
          (res) => {
            const chunks = [];
            res.on('data', (c) => chunks.push(c));
            res.on('end', () => {
              resolve({
                status: res.statusCode,
                encoding: res.headers['content-encoding'],
                compressedLength: Buffer.concat(chunks).length,
              });
            });
          }
        );
        req.on('error', reject);
      });

      expect(result.status).toBe(200);
      expect(result.encoding).toBe('gzip');
      expect(result.compressedLength).toBeLessThan(600);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('computes batch workload & leave conflict maps in constant query count across N employees', async () => {
    const emp1 = new mongoose.Types.ObjectId();
    const emp2 = new mongoose.Types.ObjectId();

    const empFindSpy = jest.spyOn(Employee, 'find');
    const taskAggSpy = jest.spyOn(Task, 'aggregate').mockResolvedValue([
      {
        _id: emp1,
        totalActiveTasks: 5,
        todoTasks: 2,
        inProgressTasks: 2,
        inReviewTasks: 1,
        highUrgentTasks: 3,
        overdueTasks: 1,
      },
    ]);

    const leaveFindSpy = jest.spyOn(LeaveRequest, 'find').mockImplementation(() =>
      buildChain([
        {
          _id: new mongoose.Types.ObjectId(),
          employee: emp2,
          leaveType: 'annual',
          startDate: new Date('2026-12-18T00:00:00Z'),
          endDate: new Date('2026-12-22T00:00:00Z'),
          totalDays: 5,
        },
      ])
    );

    const workloadMap = await getEmployeesWorkloadMap(
      [
        { _id: emp1, workloadLimit: 5 },
        { _id: emp2, workloadLimit: 4 },
      ],
      { now: new Date('2026-12-19T06:00:00Z') }
    );

    const conflictMap = await getApprovedLeaveConflictsMap([emp1, emp2], {
      dueDate: '2026-12-20',
      now: new Date('2026-12-19T06:00:00Z'),
    });

    expect(empFindSpy).not.toHaveBeenCalled();
    expect(taskAggSpy).toHaveBeenCalledTimes(1);
    expect(leaveFindSpy).toHaveBeenCalledTimes(1);

    expect(workloadMap.get(emp1.toString())).toEqual({
      totalActiveTasks: 5,
      todoTasks: 2,
      inProgressTasks: 2,
      inReviewTasks: 1,
      highUrgentTasks: 3,
      overdueTasks: 1,
      workloadLimit: 5,
      isAtLimit: true,
      isNearLimit: true,
    });
    expect(workloadMap.get(emp2.toString()).totalActiveTasks).toBe(0);
    expect(workloadMap.get(emp2.toString()).isAtLimit).toBe(false);

    expect(conflictMap.get(emp1.toString())).toEqual([]);
    expect(conflictMap.get(emp2.toString())).toHaveLength(1);
    expect(conflictMap.get(emp2.toString())[0]).toMatchObject({
      leaveType: 'annual',
      overlapsDueDate: true,
      isOnLeaveToday: true,
    });
  });

  it('preserves bcrypt security salt rounds without weakening hashing strength', () => {
    expect(authService.BCRYPT_SALT_ROUNDS).toBeGreaterThanOrEqual(10);
  });

  it('indexes Attendance with default sort keys { workDate: -1, checkInAt: -1, _id: 1 }', () => {
    const indexKeys = Attendance.schema.indexes().map(([keys]) => keys);
    expect(indexKeys).toContainEqual({ workDate: -1, checkInAt: -1, _id: 1 });
    expect(indexKeys).not.toContainEqual({ workDate: -1, createdAt: -1 });
  });

  it('checks dueDate BSON type === date across overdue-task aggregations', async () => {
    const empId = new mongoose.Types.ObjectId();
    jest.spyOn(Employee, 'find').mockImplementation(() => buildChain([]));
    const taskAggSpy = jest.spyOn(Task, 'aggregate').mockResolvedValue([]);
    const empAggSpy = jest.spyOn(Employee, 'aggregate').mockResolvedValue([]);
    const window = resolveDateWindow({ now: new Date('2026-12-19T06:00:00Z') });

    await getEmployeesWorkloadMap([empId], {
      now: new Date('2026-12-19T06:00:00Z'),
    });
    await aggregateTaskMetrics({ matchFilter: {}, window });
    await aggregateWorkloadMetrics({ window });

    const workloadPipeline = JSON.stringify(taskAggSpy.mock.calls[0][0]);
    const taskMetricsPipeline = JSON.stringify(taskAggSpy.mock.calls[1][0]);
    const empWorkloadPipeline = JSON.stringify(empAggSpy.mock.calls[0][0]);

    expect(workloadPipeline).toContain('{"$eq":[{"$type":"$dueDate"},"date"]}');
    expect(workloadPipeline).not.toContain('{"$ne":["$dueDate",null]}');

    expect(taskMetricsPipeline).toContain('{"$eq":[{"$type":"$dueDate"},"date"]}');
    expect(taskMetricsPipeline).not.toContain('{"$ne":["$dueDate",null]}');

    expect(empWorkloadPipeline).toContain('{"$eq":[{"$type":"$$t.dueDate"},"date"]}');
    expect(empWorkloadPipeline).not.toContain('{"$ne":["$$t.dueDate",null]}');
  });

  it('blocks Admin from reviewing or listing pending leaves of soft-deleted employees', async () => {
    const adminActor = {
      id: new mongoose.Types.ObjectId().toString(),
      role: 'admin',
      employee: new mongoose.Types.ObjectId().toString(),
    };
    const deletedEmpId = new mongoose.Types.ObjectId();
    const leaveId = new mongoose.Types.ObjectId();

    const mockSession = {
      withTransaction: jest.fn(async (fn) => fn()),
      endSession: jest.fn(async () => {}),
    };
    jest.spyOn(mongoose, 'startSession').mockResolvedValue(mockSession);
    jest.spyOn(Employee, 'findById').mockImplementation(() =>
      buildChain({ _id: adminActor.employee })
    );
    jest.spyOn(LeaveRequest, 'findById').mockImplementation(() =>
      buildChain({
        _id: leaveId,
        status: 'pending',
        employee: {
          _id: deletedEmpId,
          isDeleted: true,
          user: { role: 'employee' },
        },
      })
    );

    await expect(
      leaveService.reviewLeaveRequest({
        actor: adminActor,
        leaveId: leaveId.toString(),
        decision: 'approved',
      })
    ).rejects.toMatchObject({
      statusCode: 403,
      errorCode: 'EMPLOYEE_DELETED',
    });

    jest.spyOn(Employee, 'find').mockImplementation(() =>
      buildChain([{ _id: deletedEmpId }])
    );
    const leaveFindSpy = jest
      .spyOn(LeaveRequest, 'find')
      .mockImplementation(() => buildChain([]));
    jest.spyOn(LeaveRequest, 'countDocuments').mockResolvedValue(0);

    await leaveService.listLeaves({ actor: adminActor, scope: 'approvals' });
    const approvalsFilter = leaveFindSpy.mock.calls[0][0];
    expect(approvalsFilter.$and).toEqual(
      expect.arrayContaining([
        { status: 'pending' },
        { employee: { $nin: [deletedEmpId] } },
      ])
    );

    await leaveService.listLeaves({ actor: adminActor });
    const defaultFilter = leaveFindSpy.mock.calls[1][0];
    expect(defaultFilter.$and).toEqual(
      expect.arrayContaining([
        {
          $or: [
            { status: { $ne: 'pending' } },
            { status: 'pending', employee: { $nin: [deletedEmpId] } },
          ],
        },
      ])
    );
  });

  it('handles mixed populated, unpopulated, and deleted employee refs in listProjectMembers', async () => {
    const projectId = new mongoose.Types.ObjectId();
    const ownerId = new mongoose.Types.ObjectId();
    const populatedEmpId = new mongoose.Types.ObjectId();
    const unpopulatedEmpId = new mongoose.Types.ObjectId();

    jest.spyOn(Project, 'findById').mockImplementation(() =>
      buildChain({
        _id: projectId,
        owner: ownerId,
      })
    );
    jest.spyOn(Employee, 'findOne').mockImplementation(() => buildChain(null));
    jest.spyOn(ProjectMember, 'find').mockImplementation(() =>
      buildChain([
        {
          _id: new mongoose.Types.ObjectId(),
          project: projectId,
          role: 'lead',
          joinedAt: new Date('2026-01-01T00:00:00Z'),
          isActive: true,
          employee: {
            _id: populatedEmpId,
            employeeId: 'WB-101',
            firstName: 'Populated',
            lastName: 'User',
            workloadLimit: 6,
          },
        },
        {
          _id: new mongoose.Types.ObjectId(),
          project: projectId,
          role: 'member',
          joinedAt: new Date('2026-01-02T00:00:00Z'),
          isActive: true,
          employee: unpopulatedEmpId,
        },
        {
          _id: new mongoose.Types.ObjectId(),
          project: projectId,
          role: 'member',
          joinedAt: new Date('2026-01-03T00:00:00Z'),
          isActive: true,
          employee: null,
        },
      ])
    );
    const empFindSpy = jest
      .spyOn(Employee, 'find')
      .mockImplementation(() =>
        buildChain([{ _id: unpopulatedEmpId, workloadLimit: 4 }])
      );
    jest.spyOn(Task, 'aggregate').mockResolvedValue([
      {
        _id: unpopulatedEmpId,
        totalActiveTasks: 2,
        todoTasks: 1,
        inProgressTasks: 1,
        inReviewTasks: 0,
        highUrgentTasks: 0,
        overdueTasks: 0,
      },
    ]);
    jest
      .spyOn(LeaveRequest, 'find')
      .mockImplementation(() => buildChain([]));

    const members = await projectService.listProjectMembers({
      actor: { id: new mongoose.Types.ObjectId().toString(), role: 'admin' },
      projectId: projectId.toString(),
    });

    expect(empFindSpy).toHaveBeenCalledWith({
      _id: { $in: [unpopulatedEmpId] },
    });
    expect(members[0].workload.workloadLimit).toBe(6);
    expect(members[1].workload).toMatchObject({
      totalActiveTasks: 2,
      workloadLimit: 4,
    });
    expect(members[2].employee).toBeNull();
    expect(members[2].workload).toEqual({
      totalActiveTasks: 0,
      todoTasks: 0,
      inProgressTasks: 0,
      inReviewTasks: 0,
      highUrgentTasks: 0,
      overdueTasks: 0,
      workloadLimit: 5,
      isAtLimit: false,
      isNearLimit: false,
    });
  });

  it('migrateAttendanceIndex is strictly additive, dry-run by default, and db-guarded', async () => {
    const mockCollection = {
      indexes: jest.fn().mockResolvedValue([
        { name: '_id_', key: { _id: 1 }, unique: true },
        { name: 'workDate_-1_createdAt_-1', key: { workDate: -1, createdAt: -1 } },
      ]),
      createIndex: jest.fn().mockResolvedValue(TARGET_INDEX_NAME),
      dropIndex: jest.fn(),
      dropIndexes: jest.fn(),
    };
    const mockDb = {
      databaseName: 'workboard_prod',
      listCollections: jest.fn(() => ({
        toArray: jest.fn().mockResolvedValue([{ name: 'attendances' }]),
      })),
      collection: jest.fn(() => mockCollection),
    };

    const dryRunRes = await ensureAttendanceSortIndex({ db: mockDb, apply: false });
    expect(dryRunRes.created).toBe(false);
    expect(mockCollection.createIndex).not.toHaveBeenCalled();

    await expect(
      ensureAttendanceSortIndex({
        db: mockDb,
        apply: true,
        confirmDb: 'workboard',
      })
    ).rejects.toThrow(/Safety check failed/);
    expect(mockCollection.createIndex).not.toHaveBeenCalled();

    const applyRes = await ensureAttendanceSortIndex({
      db: mockDb,
      apply: true,
      confirmDb: 'workboard_prod',
    });
    expect(applyRes.created).toBe(true);
    expect(mockCollection.createIndex).toHaveBeenCalledWith(TARGET_INDEX_KEYS, {
      name: TARGET_INDEX_NAME,
    });
    expect(mockCollection.dropIndex).not.toHaveBeenCalled();
    expect(mockCollection.dropIndexes).not.toHaveBeenCalled();

    mockCollection.indexes.mockResolvedValueOnce([
      { name: '_id_', key: { _id: 1 }, unique: true },
      { name: TARGET_INDEX_NAME, key: TARGET_INDEX_KEYS },
    ]);
    mockCollection.createIndex.mockClear();
    const rerunRes = await ensureAttendanceSortIndex({
      db: mockDb,
      apply: true,
      confirmDb: 'workboard_prod',
    });
    expect(rerunRes.alreadyExists).toBe(true);
    expect(rerunRes.created).toBe(false);
    expect(mockCollection.createIndex).not.toHaveBeenCalled();
  });
});
