process.env.NODE_ENV = 'test';

const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User.model');
const Department = require('../models/Department.model');
const Employee = require('../models/Employee.model');
const LeaveRequest = require('../models/LeaveRequest.model');
const ProjectMember = require('../models/ProjectMember.model');
const { hashPassword } = require('../services/auth.service');
const {
  ROLES,
  EMPLOYMENT_STATUS,
  LEAVE_STATUS,
  PROJECT_STATUS,
  TASK_STATUS,
} = require('../config/constants');
const {
  connectTestDB,
  clearTestCollections,
  disconnectTestDB,
} = require('./helpers/testDb');

jest.setTimeout(30000);

const TEST_PASS = 'WorkBoardTest@2026';

describe('Phase 6 — Project, Membership, Task, Comments & Integration Tests', () => {
  let ctx = {};

  beforeAll(async () => {
    const dbName = await connectTestDB();
    expect(dbName).toMatch(/_test$/);
  });

  beforeEach(async () => {
    await clearTestCollections();
    const passwordHash = await hashPassword(TEST_PASS);

    const [engDept, hrDept, inactiveDept] = await Department.create([
      { name: 'Engineering', code: 'ENG', description: 'Platform engineering', isActive: true },
      { name: 'Human Resources', code: 'HR', description: 'People ops', isActive: true },
      { name: 'Legacy Ops', code: 'OLD', description: 'Deactivated dept', isActive: false },
    ]);

    const ids = {
      adminU: new mongoose.Types.ObjectId(),
      hrU: new mongoose.Types.ObjectId(),
      mgrU: new mongoose.Types.ObjectId(),
      otherMgrU: new mongoose.Types.ObjectId(),
      empU: new mongoose.Types.ObjectId(),
      otherEmpU: new mongoose.Types.ObjectId(),
      inactiveU: new mongoose.Types.ObjectId(),
      adminE: new mongoose.Types.ObjectId(),
      hrE: new mongoose.Types.ObjectId(),
      mgrE: new mongoose.Types.ObjectId(),
      otherMgrE: new mongoose.Types.ObjectId(),
      empE: new mongoose.Types.ObjectId(),
      otherEmpE: new mongoose.Types.ObjectId(),
      inactiveE: new mongoose.Types.ObjectId(),
    };

    await User.create([
      { _id: ids.adminU, name: 'Admin', email: 'admin@workboard.io', passwordHash, role: ROLES.ADMIN, employee: ids.adminE, isActive: true },
      { _id: ids.hrU, name: 'HR', email: 'hr@workboard.io', passwordHash, role: ROLES.HR, employee: ids.hrE, isActive: true },
      { _id: ids.mgrU, name: 'Manager', email: 'manager@workboard.io', passwordHash, role: ROLES.MANAGER, employee: ids.mgrE, isActive: true },
      { _id: ids.otherMgrU, name: 'Other Manager', email: 'mgr2@workboard.io', passwordHash, role: ROLES.MANAGER, employee: ids.otherMgrE, isActive: true },
      { _id: ids.empU, name: 'Developer', email: 'employee@workboard.io', passwordHash, role: ROLES.EMPLOYEE, employee: ids.empE, isActive: true },
      { _id: ids.otherEmpU, name: 'Unrelated Emp', email: 'peer@workboard.io', passwordHash, role: ROLES.EMPLOYEE, employee: ids.otherEmpE, isActive: true },
      { _id: ids.inactiveU, name: 'Inactive Emp', email: 'inactive@workboard.io', passwordHash, role: ROLES.EMPLOYEE, employee: ids.inactiveE, isActive: true },
    ]);

    const [adminEmp, hrEmp, mgrEmp, otherMgrEmp, empEmp, otherEmp, inactiveEmp] =
      await Employee.create([
        { _id: ids.adminE, employeeId: 'WB-300', user: ids.adminU, firstName: 'Admin', lastName: 'User', email: 'admin@workboard.io', department: engDept._id, designation: 'VP Ops', employmentType: 'full_time', joiningDate: new Date('2024-01-01T00:00:00Z'), employmentStatus: EMPLOYMENT_STATUS.ACTIVE },
        { _id: ids.hrE, employeeId: 'WB-301', user: ids.hrU, firstName: 'HR', lastName: 'User', email: 'hr@workboard.io', department: hrDept._id, designation: 'HR Lead', employmentType: 'full_time', joiningDate: new Date('2024-02-01T00:00:00Z'), employmentStatus: EMPLOYMENT_STATUS.ACTIVE },
        { _id: ids.mgrE, employeeId: 'WB-302', user: ids.mgrU, firstName: 'Rohan', lastName: 'Verma', email: 'manager@workboard.io', department: engDept._id, designation: 'Eng Manager', employmentType: 'full_time', joiningDate: new Date('2024-03-01T00:00:00Z'), employmentStatus: EMPLOYMENT_STATUS.ACTIVE },
        { _id: ids.otherMgrE, employeeId: 'WB-303', user: ids.otherMgrU, firstName: 'Kiran', lastName: 'Rao', email: 'mgr2@workboard.io', department: hrDept._id, designation: 'Ops Manager', employmentType: 'full_time', joiningDate: new Date('2024-04-01T00:00:00Z'), employmentStatus: EMPLOYMENT_STATUS.ACTIVE },
        { _id: ids.empE, employeeId: 'WB-304', user: ids.empU, firstName: 'Ananya', lastName: 'Patel', email: 'employee@workboard.io', department: engDept._id, designation: 'Software Eng', employmentType: 'full_time', joiningDate: new Date('2025-01-10T00:00:00Z'), reportingManager: ids.mgrE, workloadLimit: 2, employmentStatus: EMPLOYMENT_STATUS.ACTIVE },
        { _id: ids.otherEmpE, employeeId: 'WB-305', user: ids.otherEmpU, firstName: 'Peer', lastName: 'Staff', email: 'peer@workboard.io', department: hrDept._id, designation: 'Specialist', employmentType: 'full_time', joiningDate: new Date('2025-02-01T00:00:00Z'), employmentStatus: EMPLOYMENT_STATUS.ACTIVE },
        { _id: ids.inactiveE, employeeId: 'WB-306', user: ids.inactiveU, firstName: 'Former', lastName: 'Contractor', email: 'inactive@workboard.io', department: engDept._id, designation: 'Contractor', employmentType: 'contract', joiningDate: new Date('2024-05-01T00:00:00Z'), employmentStatus: EMPLOYMENT_STATUS.INACTIVE },
      ]);

    ctx = {
      depts: { engDept, hrDept, inactiveDept },
      emps: { adminEmp, hrEmp, mgrEmp, otherMgrEmp, empEmp, otherEmp, inactiveEmp },
    };
  });

  afterAll(async () => {
    try {
      if (mongoose.connection.readyState === 1) {
        await clearTestCollections();
      }
    } finally {
      await disconnectTestDB();
    }
  });

  const loginAs = async (email) => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email, password: TEST_PASS });
    return { agent, csrfToken: res.body?.data?.csrfToken };
  };

  describe('Projects, Lifecycle Transitions & Memberships', () => {
    it('creates project, auto-adds owner as lead, enforces validation/duplicates/status transitions, filters, and blocks unsafe deletion', async () => {
      const mgr = await loginAs('manager@workboard.io');
      const admin = await loginAs('admin@workboard.io');
      const hr = await loginAs('hr@workboard.io');
      const emp = await loginAs('employee@workboard.io');
      const otherMgr = await loginAs('mgr2@workboard.io');

      // Employee & HR cannot create projects
      const empCreate = await emp.agent
        .post('/api/projects')
        .set('X-CSRF-Token', emp.csrfToken)
        .send({
          name: 'Blocked Project',
          projectCode: 'BLK-1',
          department: ctx.depts.engDept._id.toString(),
          startDate: '2026-12-01',
          endDate: '2026-12-30',
        });
      expect(empCreate.statusCode).toBe(403);

      const hrCreate = await hr.agent
        .post('/api/projects')
        .set('X-CSRF-Token', hr.csrfToken)
        .send({
          name: 'Blocked HR Project',
          projectCode: 'BLK-2',
          department: ctx.depts.engDept._id.toString(),
          startDate: '2026-12-01',
          endDate: '2026-12-30',
        });
      expect(hrCreate.statusCode).toBe(403);

      // Invalid date range & inactive department rejected
      const badDate = await mgr.agent
        .post('/api/projects')
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({
          name: 'Date Error Project',
          projectCode: 'BAD-DATE',
          department: ctx.depts.engDept._id.toString(),
          startDate: '2026-12-20',
          endDate: '2026-12-10',
        });
      expect(badDate.statusCode).toBe(400);

      const inactiveDeptRes = await mgr.agent
        .post('/api/projects')
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({
          name: 'Inactive Dept Project',
          projectCode: 'OLD-1',
          department: ctx.depts.inactiveDept._id.toString(),
          startDate: '2026-12-01',
          endDate: '2026-12-30',
        });
      expect(inactiveDeptRes.statusCode).toBe(400);

      // Valid project creation by Manager
      const createRes = await mgr.agent
        .post('/api/projects')
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({
          name: 'WorkBoard Core API',
          projectCode: 'wb-core',
          description: 'Core REST platform delivery',
          department: ctx.depts.engDept._id.toString(),
          startDate: '2026-12-01',
          endDate: '2027-02-28',
          priority: 'high',
        });

      expect(createRes.statusCode).toBe(201);
      const projectId = createRes.body.data.project.id;
      expect(createRes.body.data.project).toMatchObject({
        projectCode: 'WB-CORE',
        status: PROJECT_STATUS.PLANNING,
        priority: 'high',
        progress: 0,
        memberCount: 1,
      });

      // Verify owner auto-added as active 'lead' in ProjectMember
      const leadMem = await ProjectMember.findOne({
        project: projectId,
        employee: ctx.emps.mgrEmp._id,
      });
      expect(leadMem).toBeTruthy();
      expect(leadMem.role).toBe('lead');
      expect(leadMem.isActive).toBe(true);

      // Reject duplicate project code
      const dupRes = await admin.agent
        .post('/api/projects')
        .set('X-CSRF-Token', admin.csrfToken)
        .send({
          name: 'Duplicate Code',
          projectCode: 'WB-CORE',
          department: ctx.depts.engDept._id.toString(),
          startDate: '2026-12-01',
          endDate: '2027-01-15',
        });
      expect(dupRes.statusCode).toBe(409);
      expect(dupRes.body.errorCode).toBe('DUPLICATE_PROJECT_CODE');

      // Update project metadata
      const updateRes = await mgr.agent
        .patch(`/api/projects/${projectId}`)
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({ priority: 'urgent', description: 'Updated description' });
      expect(updateRes.statusCode).toBe(200);
      expect(updateRes.body.data.project.priority).toBe('urgent');

      // Reject invalid transition planning -> completed; allow planning -> active
      const badTransition = await mgr.agent
        .patch(`/api/projects/${projectId}/status`)
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({ status: PROJECT_STATUS.COMPLETED });
      expect(badTransition.statusCode).toBe(400);

      const goodTransition = await mgr.agent
        .patch(`/api/projects/${projectId}/status`)
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({ status: PROJECT_STATUS.ACTIVE });
      expect(goodTransition.statusCode).toBe(200);
      expect(goodTransition.body.data.project.status).toBe(PROJECT_STATUS.ACTIVE);

      // Unrelated manager & non-member employee denied access
      const otherMgrGet = await otherMgr.agent.get(`/api/projects/${projectId}`);
      expect(otherMgrGet.statusCode).toBe(403);
      const empGet = await emp.agent.get(`/api/projects/${projectId}`);
      expect(empGet.statusCode).toBe(403);

      // HR can list & view all projects, Admin can list/filter
      const hrList = await hr.agent.get('/api/projects?priority=urgent&search=Core');
      expect(hrList.statusCode).toBe(200);
      expect(hrList.body.data).toHaveLength(1);

      // Create an empty project as Admin and verify safe deletion works when 0 tasks exist
      const draftRes = await admin.agent
        .post('/api/projects')
        .set('X-CSRF-Token', admin.csrfToken)
        .send({
          name: 'Temp Draft',
          projectCode: 'DRAFT-1',
          department: ctx.depts.hrDept._id.toString(),
          startDate: '2026-12-01',
          endDate: '2026-12-10',
        });
      const draftId = draftRes.body.data.project.id;
      const deleteDraft = await admin.agent
        .delete(`/api/projects/${draftId}`)
        .set('X-CSRF-Token', admin.csrfToken);
      expect(deleteDraft.statusCode).toBe(200);
    });

    it('manages project membership, prevents duplicates/inactive/lead removal/unauthorized changes', async () => {
      const mgr = await loginAs('manager@workboard.io');
      const emp = await loginAs('employee@workboard.io');
      const hr = await loginAs('hr@workboard.io');
      const otherMgr = await loginAs('mgr2@workboard.io');

      const projRes = await mgr.agent
        .post('/api/projects')
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({
          name: 'Mobile App',
          projectCode: 'MOB-1',
          department: ctx.depts.engDept._id.toString(),
          startDate: '2026-12-01',
          endDate: '2027-01-30',
        });
      const projectId = projRes.body.data.project.id;

      // Add active member
      const addRes = await mgr.agent
        .post(`/api/projects/${projectId}/members`)
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({ employee: ctx.emps.empEmp._id.toString(), role: 'member' });
      expect(addRes.statusCode).toBe(201);
      expect(addRes.body.data.member.role).toBe('member');

      // Duplicate membership rejected
      const dupMem = await mgr.agent
        .post(`/api/projects/${projectId}/members`)
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({ employee: ctx.emps.empEmp._id.toString(), role: 'member' });
      expect(dupMem.statusCode).toBe(409);

      // Inactive & invalid employees rejected
      const inactiveMem = await mgr.agent
        .post(`/api/projects/${projectId}/members`)
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({ employee: ctx.emps.inactiveEmp._id.toString(), role: 'member' });
      expect(inactiveMem.statusCode).toBe(400);

      const missingMem = await mgr.agent
        .post(`/api/projects/${projectId}/members`)
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({ employee: new mongoose.Types.ObjectId().toString() });
      expect(missingMem.statusCode).toBe(404);

      // Unauthorized roles cannot remove members
      const empRemove = await emp.agent
        .delete(`/api/projects/${projectId}/members/${ctx.emps.empEmp._id.toString()}`)
        .set('X-CSRF-Token', emp.csrfToken);
      expect(empRemove.statusCode).toBe(403);

      const hrRemove = await hr.agent
        .delete(`/api/projects/${projectId}/members/${ctx.emps.empEmp._id.toString()}`)
        .set('X-CSRF-Token', hr.csrfToken);
      expect(hrRemove.statusCode).toBe(403);

      const otherMgrAdd = await otherMgr.agent
        .post(`/api/projects/${projectId}/members`)
        .set('X-CSRF-Token', otherMgr.csrfToken)
        .send({ employee: ctx.emps.otherEmp._id.toString() });
      expect(otherMgrAdd.statusCode).toBe(403);

      // Project lead/owner removal protected
      const removeOwner = await mgr.agent
        .delete(`/api/projects/${projectId}/members/${ctx.emps.mgrEmp._id.toString()}`)
        .set('X-CSRF-Token', mgr.csrfToken);
      expect(removeOwner.statusCode).toBe(409);
      expect(removeOwner.body.errorCode).toBe('CANNOT_REMOVE_PROJECT_LEAD');

      // Authorized removal of member succeeds when they hold no open tasks
      const removeMember = await mgr.agent
        .delete(`/api/projects/${projectId}/members/${ctx.emps.empEmp._id.toString()}`)
        .set('X-CSRF-Token', mgr.csrfToken);
      expect(removeMember.statusCode).toBe(200);
    });
  });

  describe('Tasks, Kanban Transitions, Comments, ActivityLogs & Leave/Workload Integration', () => {
    let projectId;

    beforeEach(async () => {
      const mgr = await loginAs('manager@workboard.io');
      const projRes = await mgr.agent
        .post('/api/projects')
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({
          name: 'WorkBoard Integrations',
          projectCode: 'WB-INT',
          department: ctx.depts.engDept._id.toString(),
          startDate: '2026-12-01',
          endDate: '2027-03-31',
          status: 'active',
        });
      projectId = projRes.body.data.project.id;

      await mgr.agent
        .post(`/api/projects/${projectId}/members`)
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({ employee: ctx.emps.empEmp._id.toString(), role: 'member' });
    });

    it('enforces project membership on assignment, task completion RBAC, completedAt, progress %, filtering & pagination, and unsafe project deletion guard', async () => {
      const mgr = await loginAs('manager@workboard.io');
      const emp = await loginAs('employee@workboard.io');
      const peer = await loginAs('peer@workboard.io');
      const admin = await loginAs('admin@workboard.io');
      const hr = await loginAs('hr@workboard.io');
      const otherMgr = await loginAs('mgr2@workboard.io');

      // Invalid task data (negative hours) rejected
      const badTask = await mgr.agent
        .post('/api/tasks')
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({ title: 'X', project: projectId, estimatedHours: -5 });
      expect(badTask.statusCode).toBe(400);

      // Assignee who is NOT a project member rejected
      const nonMemberAssign = await mgr.agent
        .post('/api/tasks')
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({
          title: 'Invalid Assignee Task',
          project: projectId,
          assignee: ctx.emps.otherEmp._id.toString(),
        });
      expect(nonMemberAssign.statusCode).toBe(400);
      expect(nonMemberAssign.body.errorCode).toBe('ASSIGNEE_NOT_PROJECT_MEMBER');

      // Unrelated Manager cannot create tasks on this project
      const otherMgrCreate = await otherMgr.agent
        .post('/api/tasks')
        .set('X-CSRF-Token', otherMgr.csrfToken)
        .send({ title: 'Cross-project intrusion', project: projectId });
      expect(otherMgrCreate.statusCode).toBe(403);

      // HR cannot create tasks
      const hrCreate = await hr.agent
        .post('/api/tasks')
        .set('X-CSRF-Token', hr.csrfToken)
        .send({ title: 'HR Blocked Task', project: projectId });
      expect(hrCreate.statusCode).toBe(403);

      // Create 2 tasks inside the project
      const t1Res = await mgr.agent
        .post('/api/tasks')
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({
          title: 'Implement OAuth Flow',
          description: 'Build cookie token endpoints',
          project: projectId,
          assignee: ctx.emps.empEmp._id.toString(),
          priority: 'high',
          dueDate: '2026-12-01', // overdue relative to current date (2026-12-17)
          estimatedHours: 8,
          tags: ['Backend', 'Auth'],
        });
      expect(t1Res.statusCode).toBe(201);
      const t1Id = t1Res.body.data.task.id;

      const t2Res = await mgr.agent
        .post('/api/tasks')
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({
          title: 'Build Kanban UI',
          project: projectId,
          assignee: ctx.emps.empEmp._id.toString(),
          priority: 'medium',
          dueDate: '2027-02-15',
          estimatedHours: 12,
        });
      expect(t2Res.statusCode).toBe(201);
      const t2Id = t2Res.body.data.task.id;

      // Project cannot be deleted while tasks exist
      const unsafeDeleteProj = await admin.agent
        .delete(`/api/projects/${projectId}`)
        .set('X-CSRF-Token', admin.csrfToken);
      expect(unsafeDeleteProj.statusCode).toBe(409);
      expect(unsafeDeleteProj.body.errorCode).toBe('PROJECT_HAS_TASKS');

      // Employee moves assigned task todo -> in_progress -> in_review
      const moveInProg = await emp.agent
        .patch(`/api/tasks/${t1Id}/status`)
        .set('X-CSRF-Token', emp.csrfToken)
        .send({ status: TASK_STATUS.IN_PROGRESS, actualHours: 4 });
      expect(moveInProg.statusCode).toBe(200);
      expect(moveInProg.body.data.task.status).toBe(TASK_STATUS.IN_PROGRESS);
      expect(moveInProg.body.data.task.completedAt).toBeNull();

      const moveReview = await emp.agent
        .patch(`/api/tasks/${t1Id}/status`)
        .set('X-CSRF-Token', emp.csrfToken)
        .send({ status: TASK_STATUS.IN_REVIEW });
      expect(moveReview.statusCode).toBe(200);

      // Employee CANNOT mark their own task done
      const empDoneDenied = await emp.agent
        .patch(`/api/tasks/${t1Id}/status`)
        .set('X-CSRF-Token', emp.csrfToken)
        .send({ status: TASK_STATUS.DONE });
      expect(empDoneDenied.statusCode).toBe(403);
      expect(empDoneDenied.body.errorCode).toBe('TASK_COMPLETION_FORBIDDEN');

      // Non-member peer Employee cannot view project tasks
      const peerTaskRead = await peer.agent.get(`/api/tasks/${t1Id}`);
      expect(peerTaskRead.statusCode).toBe(403);

      // Manager CAN mark task done -> sets completedAt and updates Project progress to 50%
      const mgrDone = await mgr.agent
        .patch(`/api/tasks/${t1Id}/status`)
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({ status: TASK_STATUS.DONE });
      expect(mgrDone.statusCode).toBe(200);
      expect(mgrDone.body.data.task.completedAt).toBeTruthy();
      expect(mgrDone.body.data.projectProgress).toBe(50);

      // Reopening clears completedAt & drops progress to 0%
      const reopenRes = await admin.agent
        .patch(`/api/tasks/${t1Id}/status`)
        .set('X-CSRF-Token', admin.csrfToken)
        .send({ status: TASK_STATUS.IN_PROGRESS });
      expect(reopenRes.statusCode).toBe(200);
      expect(reopenRes.body.data.task.completedAt).toBeNull();
      expect(reopenRes.body.data.projectProgress).toBe(0);

      // Filter overdue & paginate tasks
      const overdueFilter = await mgr.agent.get(
        `/api/projects/${projectId}/tasks?overdue=true&page=1&limit=1`
      );
      expect(overdueFilter.statusCode).toBe(200);
      expect(overdueFilter.body.data).toHaveLength(1);
      expect(overdueFilter.body.data[0].id).toBe(t1Id);

      // Update task priority & check comments + activity logs
      await mgr.agent
        .patch(`/api/tasks/${t2Id}`)
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({ priority: 'urgent' });

      const emptyComment = await emp.agent
        .post(`/api/tasks/${t1Id}/comments`)
        .set('X-CSRF-Token', emp.csrfToken)
        .send({ content: '   ' });
      expect(emptyComment.statusCode).toBe(400);

      const peerCommentDenied = await peer.agent
        .post(`/api/tasks/${t1Id}/comments`)
        .set('X-CSRF-Token', peer.csrfToken)
        .send({ content: 'Should fail' });
      expect(peerCommentDenied.statusCode).toBe(403);

      const addCommentRes = await emp.agent
        .post(`/api/tasks/${t1Id}/comments`)
        .set('X-CSRF-Token', emp.csrfToken)
        .send({ content: 'Ready for security review on PR #12.' });
      expect(addCommentRes.statusCode).toBe(201);

      const commentsList = await emp.agent.get(`/api/tasks/${t1Id}/comments`);
      expect(commentsList.statusCode).toBe(200);
      expect(commentsList.body.data.comments).toHaveLength(1);

      const activityRes = await mgr.agent.get(`/api/projects/${projectId}/activity`);
      expect(activityRes.statusCode).toBe(200);
      const actions = activityRes.body.data.map((a) => a.action);
      expect(actions).toEqual(
        expect.arrayContaining([
          'PROJECT_CREATED',
          'MEMBER_ADDED',
          'TASK_CREATED',
          'TASK_ASSIGNED',
          'TASK_STATUS_CHANGED',
          'TASK_PRIORITY_CHANGED',
          'COMMENT_ADDED',
        ])
      );
    });

    it('surfaces non-blocking approved leave-conflict warnings and enforces employee workloadLimit & workload calculations', async () => {
      const mgr = await loginAs('manager@workboard.io');

      // Approved leave overlapping 2027-01-15..2027-01-17
      await LeaveRequest.create({
        employee: ctx.emps.empEmp._id,
        leaveType: 'annual',
        startDate: new Date('2027-01-15T00:00:00.000Z'),
        endDate: new Date('2027-01-17T00:00:00.000Z'),
        totalDays: 3,
        reason: 'Scheduled winter break',
        status: LEAVE_STATUS.APPROVED,
        reviewedBy: ctx.emps.mgrEmp._id,
        reviewedAt: new Date(),
      });

      // Candidate insights reflect leave overlap cleanly before task creation
      const insightsRes = await mgr.agent.get(
        `/api/projects/${projectId}/assignee-insights?employeeId=${ctx.emps.empEmp._id.toString()}&dueDate=2027-01-16`
      );
      expect(insightsRes.statusCode).toBe(200);
      expect(insightsRes.body.data.hasLeaveConflict).toBe(true);
      expect(insightsRes.body.data.leaveConflicts).toHaveLength(1);

      // Assign task 1 with dueDate on approved leave -> succeeds with non-blocking leave warning
      const task1 = await mgr.agent
        .post('/api/tasks')
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({
          title: 'Sprint Feature 1',
          project: projectId,
          assignee: ctx.emps.empEmp._id.toString(),
          priority: 'high',
          dueDate: '2026-11-10', // overdue + overlaps? wait dueDate in Jan tests leave warning:
        });
      expect(task1.statusCode).toBe(201);

      // Assign task 2 on exact approved leave date -> allowed with warning; hits workloadLimit (2)
      const task2 = await mgr.agent
        .post('/api/tasks')
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({
          title: 'Sprint Feature 2',
          project: projectId,
          assignee: ctx.emps.empEmp._id.toString(),
          priority: 'urgent',
          status: 'in_progress',
          dueDate: '2027-01-16',
        });
      expect(task2.statusCode).toBe(201);
      expect(task2.body.data.warnings).toHaveLength(1);
      expect(task2.body.data.warnings[0].code).toBe('LEAVE_CONFLICT');
      expect(task2.body.data.workload).toMatchObject({
        totalActiveTasks: 2,
        workloadLimit: 2,
      });

      // Detailed workload stats reflect overdue (1), high/urgent (2), inProgress (1)
      const wlAfterTwo = await mgr.agent.get(
        `/api/projects/${projectId}/assignee-insights?employeeId=${ctx.emps.empEmp._id.toString()}`
      );
      expect(wlAfterTwo.statusCode).toBe(200);
      expect(wlAfterTwo.body.data.workload).toMatchObject({
        totalActiveTasks: 2,
        highUrgentTasks: 2,
        overdueTasks: 1,
        inProgressTasks: 1,
        isAtLimit: true,
      });

      // Assigning task 3 while workloadLimit === 2 is enforced with 409 WORKLOAD_LIMIT_EXCEEDED
      const task3Blocked = await mgr.agent
        .post('/api/tasks')
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({
          title: 'Overload Task 3',
          project: projectId,
          assignee: ctx.emps.empEmp._id.toString(),
          priority: 'low',
        });
      expect(task3Blocked.statusCode).toBe(409);
      expect(task3Blocked.body.errorCode).toBe('WORKLOAD_LIMIT_EXCEEDED');
    });
  });
});
