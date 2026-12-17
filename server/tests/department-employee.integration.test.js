process.env.NODE_ENV = 'test';

const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User.model');
const Department = require('../models/Department.model');
const Employee = require('../models/Employee.model');
const { hashPassword } = require('../services/auth.service');
const { ROLES, EMPLOYMENT_STATUS } = require('../config/constants');
const {
  connectTestDB,
  clearTestCollections,
  disconnectTestDB,
} = require('./helpers/testDb');

jest.setTimeout(30000);

const TEST_PASS = 'WorkBoardTest@2026';

describe('Phase 4 Checkpoint 4 — Employee & Department Management Integration Tests', () => {
  let ctx = {};

  beforeAll(async () => {
    const dbName = await connectTestDB();
    expect(dbName).toMatch(/_test$/);
  });

  beforeEach(async () => {
    await clearTestCollections();
    const passwordHash = await hashPassword(TEST_PASS);

    const [engDept, hrDept, emptyDept] = await Department.create([
      {
        name: 'Engineering',
        code: 'ENG',
        description: 'Software engineering team',
        isActive: true,
      },
      {
        name: 'Human Resources',
        code: 'HR',
        description: 'People operations',
        isActive: true,
      },
      {
        name: 'Operations',
        code: 'OPS',
        description: 'Empty department for lifecycle tests',
        isActive: true,
      },
    ]);

    const adminId = new mongoose.Types.ObjectId();
    const hrId = new mongoose.Types.ObjectId();
    const mgrId = new mongoose.Types.ObjectId();
    const empId = new mongoose.Types.ObjectId();

    const adminEmpId = new mongoose.Types.ObjectId();
    const hrEmpId = new mongoose.Types.ObjectId();
    const mgrEmpId = new mongoose.Types.ObjectId();
    const empEmpId = new mongoose.Types.ObjectId();

    await User.create([
      {
        _id: adminId,
        name: 'Admin User',
        email: 'admin@workboard.io',
        passwordHash,
        role: ROLES.ADMIN,
        employee: adminEmpId,
        isActive: true,
      },
      {
        _id: hrId,
        name: 'HR User',
        email: 'hr@workboard.io',
        passwordHash,
        role: ROLES.HR,
        employee: hrEmpId,
        isActive: true,
      },
      {
        _id: mgrId,
        name: 'Manager User',
        email: 'manager@workboard.io',
        passwordHash,
        role: ROLES.MANAGER,
        employee: mgrEmpId,
        isActive: true,
      },
      {
        _id: empId,
        name: 'Employee User',
        email: 'employee@workboard.io',
        passwordHash,
        role: ROLES.EMPLOYEE,
        employee: empEmpId,
        isActive: true,
      },
    ]);

    const [adminEmp, hrEmp, mgrEmp, empEmp] = await Employee.create([
      {
        _id: adminEmpId,
        employeeId: 'WB-100',
        user: adminId,
        firstName: 'Admin',
        lastName: 'User',
        email: 'admin@workboard.io',
        phone: '+91-9000000100',
        department: engDept._id,
        designation: 'System Admin',
        employmentType: 'full_time',
        joiningDate: new Date('2024-01-01T00:00:00.000Z'),
        employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
        address: { city: 'Hyderabad', country: 'India' },
      },
      {
        _id: hrEmpId,
        employeeId: 'WB-101',
        user: hrId,
        firstName: 'HR',
        lastName: 'User',
        email: 'hr@workboard.io',
        phone: '+91-9000000101',
        department: hrDept._id,
        designation: 'HR Lead',
        employmentType: 'full_time',
        joiningDate: new Date('2024-02-01T00:00:00.000Z'),
        employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
        address: { city: 'Bengaluru', country: 'India' },
      },
      {
        _id: mgrEmpId,
        employeeId: 'WB-102',
        user: mgrId,
        firstName: 'Manager',
        lastName: 'User',
        email: 'manager@workboard.io',
        phone: '+91-9000000102',
        department: engDept._id,
        designation: 'Engineering Manager',
        employmentType: 'full_time',
        joiningDate: new Date('2024-03-01T00:00:00.000Z'),
        employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
        address: { city: 'Hyderabad', country: 'India' },
      },
      {
        _id: empEmpId,
        employeeId: 'WB-103',
        user: empId,
        firstName: 'Employee',
        lastName: 'User',
        email: 'employee@workboard.io',
        phone: '+91-9000000103',
        department: engDept._id,
        designation: 'Software Engineer',
        employmentType: 'contract',
        joiningDate: new Date('2025-01-15T00:00:00.000Z'),
        reportingManager: mgrEmpId,
        employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
        address: { city: 'Pune', country: 'India' },
      },
    ]);

    engDept.departmentHead = mgrEmp._id;
    await engDept.save();

    ctx = {
      departments: { engDept, hrDept, emptyDept },
      employees: { adminEmp, hrEmp, mgrEmp, empEmp },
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
    const res = await agent
      .post('/api/auth/login')
      .send({ email, password: TEST_PASS });
    return {
      agent,
      csrfToken: res.body?.data?.csrfToken,
    };
  };

  describe('Department Management APIs & RBAC', () => {
    it('creates a department as Admin and rejects duplicate name (case-insensitive) and duplicate code', async () => {
      const admin = await loginAs('admin@workboard.io');

      const createRes = await admin.agent
        .post('/api/departments')
        .set('X-CSRF-Token', admin.csrfToken)
        .send({
          name: 'Quality Assurance',
          code: 'qa',
          description: 'Automated testing & reliability',
          departmentHead: ctx.employees.mgrEmp._id.toString(),
        });

      expect(createRes.statusCode).toBe(201);
      expect(createRes.body.data.department).toMatchObject({
        name: 'Quality Assurance',
        code: 'QA',
        isActive: true,
        employeeCount: 0,
      });

      const dupNameRes = await admin.agent
        .post('/api/departments')
        .set('X-CSRF-Token', admin.csrfToken)
        .send({ name: 'quality assurance', code: 'QA2' });
      expect(dupNameRes.statusCode).toBe(409);
      expect(dupNameRes.body.errorCode).toBe('DUPLICATE_DEPARTMENT_NAME');

      const dupCodeRes = await admin.agent
        .post('/api/departments')
        .set('X-CSRF-Token', admin.csrfToken)
        .send({ name: 'QA Platform', code: 'QA' });
      expect(dupCodeRes.statusCode).toBe(409);
      expect(dupCodeRes.body.errorCode).toBe('DUPLICATE_DEPARTMENT_CODE');
    });

    it('lists departments with accurate employee counts, search, and detail view', async () => {
      const admin = await loginAs('admin@workboard.io');

      const listRes = await admin.agent.get('/api/departments?search=eng');
      expect(listRes.statusCode).toBe(200);
      expect(listRes.body.data).toHaveLength(1);
      expect(listRes.body.data[0]).toMatchObject({
        code: 'ENG',
        employeeCount: 3,
        activeEmployeeCount: 3,
      });

      const detailRes = await admin.agent.get(
        `/api/departments/${ctx.departments.engDept._id}`
      );
      expect(detailRes.statusCode).toBe(200);
      expect(detailRes.body.data.department.employees).toHaveLength(3);
      expect(detailRes.body.data.department.departmentHead.employeeId).toBe(
        'WB-102'
      );
    });

    it('enforces department RBAC across Admin, HR, Manager, and Employee', async () => {
      const hr = await loginAs('hr@workboard.io');
      const mgr = await loginAs('manager@workboard.io');
      const emp = await loginAs('employee@workboard.io');

      // HR cannot create or delete departments
      const hrCreate = await hr.agent
        .post('/api/departments')
        .set('X-CSRF-Token', hr.csrfToken)
        .send({ name: 'Design', code: 'DES' });
      expect(hrCreate.statusCode).toBe(403);

      // HR can update permitted department info (description)
      const hrPatch = await hr.agent
        .patch(`/api/departments/${ctx.departments.hrDept._id}`)
        .set('X-CSRF-Token', hr.csrfToken)
        .send({ description: 'Updated people & culture operations' });
      expect(hrPatch.statusCode).toBe(200);

      // HR cannot change department code
      const hrCodePatch = await hr.agent
        .patch(`/api/departments/${ctx.departments.hrDept._id}`)
        .set('X-CSRF-Token', hr.csrfToken)
        .send({ code: 'NEWCODE' });
      expect(hrCodePatch.statusCode).toBe(403);

      // Manager & Employee can view departments but cannot mutate
      expect((await mgr.agent.get('/api/departments')).statusCode).toBe(200);
      expect((await emp.agent.get('/api/departments')).statusCode).toBe(200);
      expect(
        (
          await mgr.agent
            .patch(`/api/departments/${ctx.departments.engDept._id}`)
            .set('X-CSRF-Token', mgr.csrfToken)
            .send({ description: 'Blocked' })
        ).statusCode
      ).toBe(403);
      expect(
        (
          await emp.agent
            .delete(`/api/departments/${ctx.departments.emptyDept._id}`)
            .set('X-CSRF-Token', emp.csrfToken)
        ).statusCode
      ).toBe(403);
    });

    it('prevents unsafe deletion or deactivation of departments with employees and allows safe empty lifecycle', async () => {
      const admin = await loginAs('admin@workboard.io');

      const delOccupied = await admin.agent
        .delete(`/api/departments/${ctx.departments.engDept._id}`)
        .set('X-CSRF-Token', admin.csrfToken);
      expect(delOccupied.statusCode).toBe(409);
      expect(delOccupied.body.errorCode).toBe('DEPARTMENT_HAS_EMPLOYEES');

      const deactOccupied = await admin.agent
        .patch(`/api/departments/${ctx.departments.engDept._id}/status`)
        .set('X-CSRF-Token', admin.csrfToken)
        .send({ isActive: false });
      expect(deactOccupied.statusCode).toBe(409);
      expect(deactOccupied.body.errorCode).toBe('DEPARTMENT_HAS_ACTIVE_EMPLOYEES');

      const deactEmpty = await admin.agent
        .patch(`/api/departments/${ctx.departments.emptyDept._id}/status`)
        .set('X-CSRF-Token', admin.csrfToken)
        .send({ isActive: false });
      expect(deactEmpty.statusCode).toBe(200);
      expect(deactEmpty.body.data.department.isActive).toBe(false);

      const delEmpty = await admin.agent
        .delete(`/api/departments/${ctx.departments.emptyDept._id}`)
        .set('X-CSRF-Token', admin.csrfToken);
      expect(delEmpty.statusCode).toBe(200);
      expect(delEmpty.body.data.deleted).toBe(true);
    });
  });

  describe('Employee Management APIs, Transactions, Search & RBAC', () => {
    it('atomically creates Employee and linked Employee-role User without leaking password hashes', async () => {
      const hr = await loginAs('hr@workboard.io');

      const res = await hr.agent
        .post('/api/employees')
        .set('X-CSRF-Token', hr.csrfToken)
        .send({
          employeeId: 'wb-205',
          firstName: 'Kavya',
          lastName: 'Reddy',
          email: 'Kavya.Reddy@WorkBoard.IO',
          password: 'InitialPass@2026',
          phone: '+91-9888888888',
          department: ctx.departments.engDept._id.toString(),
          designation: 'Backend Engineer',
          employmentType: 'full_time',
          joiningDate: '2026-06-01',
          reportingManager: ctx.employees.mgrEmp._id.toString(),
          address: { city: 'Chennai', country: 'India' },
        });

      expect(res.statusCode).toBe(201);
      const created = res.body.data.employee;
      expect(created.employeeId).toBe('WB-205');
      expect(created.email).toBe('kavya.reddy@workboard.io');
      expect(JSON.stringify(res.body)).not.toContain('passwordHash');
      expect(JSON.stringify(res.body)).not.toContain('InitialPass@2026');

      const createdUser = await User.findOne({
        email: 'kavya.reddy@workboard.io',
      });
      expect(createdUser).toBeTruthy();
      expect(createdUser.role).toBe(ROLES.EMPLOYEE);
      expect(String(createdUser.employee)).toBe(created.id);

      // Verify newly provisioned employee can immediately authenticate
      const newEmpLogin = await loginAs('kavya.reddy@workboard.io');
      // Uses TEST_PASS helper -> should fail, so test actual InitialPass@2026
      expect(newEmpLogin.csrfToken).toBeUndefined();
      const validEmpLogin = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'kavya.reddy@workboard.io',
          password: 'InitialPass@2026',
        });
      expect(validEmpLogin.statusCode).toBe(200);
      expect(validEmpLogin.body.data.user.role).toBe(ROLES.EMPLOYEE);
    });

    it('rejects duplicate employeeId, duplicate email, invalid refs, and invalid payloads without leaving partial Users', async () => {
      const admin = await loginAs('admin@workboard.io');
      const usersBefore = await User.countDocuments();

      // Duplicate employeeId
      const dupEmpId = await admin.agent
        .post('/api/employees')
        .set('X-CSRF-Token', admin.csrfToken)
        .send({
          employeeId: 'WB-103',
          firstName: 'Dup',
          lastName: 'Id',
          email: 'unique1@workboard.io',
          password: 'Password@123',
          department: ctx.departments.engDept._id.toString(),
          designation: 'QA',
          joiningDate: '2026-06-01',
        });
      expect(dupEmpId.statusCode).toBe(409);
      expect(dupEmpId.body.errorCode).toBe('DUPLICATE_EMPLOYEE_ID');

      // Duplicate email
      const dupEmail = await admin.agent
        .post('/api/employees')
        .set('X-CSRF-Token', admin.csrfToken)
        .send({
          employeeId: 'WB-900',
          firstName: 'Dup',
          lastName: 'Email',
          email: 'employee@workboard.io',
          password: 'Password@123',
          department: ctx.departments.engDept._id.toString(),
          designation: 'QA',
          joiningDate: '2026-06-01',
        });
      expect(dupEmail.statusCode).toBe(409);
      expect(dupEmail.body.errorCode).toBe('DUPLICATE_EMAIL');

      // Non-existent department (would fail inside transaction -> must rollback cleanly)
      const missingDept = await admin.agent
        .post('/api/employees')
        .set('X-CSRF-Token', admin.csrfToken)
        .send({
          employeeId: 'WB-901',
          firstName: 'Bad',
          lastName: 'Dept',
          email: 'baddept@workboard.io',
          password: 'Password@123',
          department: new mongoose.Types.ObjectId().toString(),
          designation: 'QA',
          joiningDate: '2026-06-01',
        });
      expect(missingDept.statusCode).toBe(404);

      // Non-existent reporting manager (would fail inside transaction -> must rollback cleanly)
      const missingMgr = await admin.agent
        .post('/api/employees')
        .set('X-CSRF-Token', admin.csrfToken)
        .send({
          employeeId: 'WB-902',
          firstName: 'Bad',
          lastName: 'Mgr',
          email: 'badmgr@workboard.io',
          password: 'Password@123',
          department: ctx.departments.engDept._id.toString(),
          designation: 'QA',
          joiningDate: '2026-06-01',
          reportingManager: new mongoose.Types.ObjectId().toString(),
        });
      expect(missingMgr.statusCode).toBe(404);

      // Validation error on malformed fields & invalid ObjectId
      const badPayload = await admin.agent
        .post('/api/employees')
        .set('X-CSRF-Token', admin.csrfToken)
        .send({ employeeId: 'x', email: 'not-email' });
      expect(badPayload.statusCode).toBe(400);
      expect(badPayload.body.errorCode).toBe('VALIDATION_ERROR');

      const badObjId = await admin.agent.get('/api/employees/not-a-mongo-id');
      expect(badObjId.statusCode).toBe(400);

      // Confirm zero orphaned Users left behind
      expect(await User.countDocuments()).toBe(usersBefore);
    });

    it('supports search, filtering, sorting, and pagination on Employee directory', async () => {
      const admin = await loginAs('admin@workboard.io');

      const searchById = await admin.agent.get('/api/employees?search=WB-103');
      expect(searchById.statusCode).toBe(200);
      expect(searchById.body.data).toHaveLength(1);
      expect(searchById.body.data[0].email).toBe('employee@workboard.io');

      const filterByDeptAndType = await admin.agent.get(
        `/api/employees?department=${ctx.departments.engDept._id}&employmentType=contract`
      );
      expect(filterByDeptAndType.statusCode).toBe(200);
      expect(filterByDeptAndType.body.data).toHaveLength(1);
      expect(filterByDeptAndType.body.data[0].employeeId).toBe('WB-103');

      const paged = await admin.agent.get(
        '/api/employees?page=1&limit=2&sortBy=firstName&sortOrder=asc'
      );
      expect(paged.statusCode).toBe(200);
      expect(paged.body.data).toHaveLength(2);
      expect(paged.body.meta).toMatchObject({
        page: 1,
        limit: 2,
        total: 4,
        totalPages: 2,
      });
    });

    it('updates employee fields + synced User identity, detects circular manager, and syncs status/session revocation', async () => {
      const admin = await loginAs('admin@workboard.io');
      const empSession = await loginAs('employee@workboard.io');

      // Update employee name/email -> syncs linked User
      const updateRes = await admin.agent
        .patch(`/api/employees/${ctx.employees.empEmp._id}`)
        .set('X-CSRF-Token', admin.csrfToken)
        .send({
          firstName: 'Ananya',
          lastName: 'Patel',
          email: 'ananya.patel@workboard.io',
          designation: 'Senior Engineer',
        });
      expect(updateRes.statusCode).toBe(200);
      expect(updateRes.body.data.employee.designation).toBe('Senior Engineer');

      const updatedUser = await User.findById(ctx.employees.empEmp.user);
      expect(updatedUser.name).toBe('Ananya Patel');
      expect(updatedUser.email).toBe('ananya.patel@workboard.io');

      // Circular reporting manager prevented (mgrEmp -> empEmp -> mgrEmp)
      const cycleRes = await admin.agent
        .patch(`/api/employees/${ctx.employees.mgrEmp._id}`)
        .set('X-CSRF-Token', admin.csrfToken)
        .send({ reportingManager: ctx.employees.empEmp._id.toString() });
      expect(cycleRes.statusCode).toBe(400);
      expect(cycleRes.body.errorCode).toBe('CIRCULAR_REPORTING_HIERARCHY');

      // Deactivating employee syncs User.isActive=false and revokes session immediately
      const statusRes = await admin.agent
        .patch(`/api/employees/${ctx.employees.empEmp._id}/status`)
        .set('X-CSRF-Token', admin.csrfToken)
        .send({ employmentStatus: EMPLOYMENT_STATUS.INACTIVE });
      expect(statusRes.statusCode).toBe(200);
      expect(statusRes.body.data.employee.employmentStatus).toBe('inactive');

      const revokedMe = await empSession.agent.get('/api/auth/me');
      expect(revokedMe.statusCode).toBe(403);
      expect(revokedMe.body.errorCode).toBe('ACCOUNT_INACTIVE');
    });

    it('enforces Employee/Manager/HR authorization, privilege escalation blocks, field scoping, and safe deletion', async () => {
      const hr = await loginAs('hr@workboard.io');
      const mgr = await loginAs('manager@workboard.io');
      const emp = await loginAs('employee@workboard.io');
      const admin = await loginAs('admin@workboard.io');

      // HR cannot assign Admin role during employee creation
      const hrEscalate = await hr.agent
        .post('/api/employees')
        .set('X-CSRF-Token', hr.csrfToken)
        .send({
          employeeId: 'WB-555',
          firstName: 'Escalate',
          lastName: 'Try',
          email: 'escalate@workboard.io',
          password: 'Password@123',
          department: ctx.departments.engDept._id.toString(),
          designation: 'Staff',
          joiningDate: '2026-06-01',
          role: ROLES.ADMIN,
        });
      expect(hrEscalate.statusCode).toBe(403);
      expect(hrEscalate.body.errorCode).toBe('PRIVILEGE_ESCALATION');

      // HR cannot deactivate an Admin employee or delete employees
      expect(
        (
          await hr.agent
            .patch(`/api/employees/${ctx.employees.adminEmp._id}/status`)
            .set('X-CSRF-Token', hr.csrfToken)
            .send({ employmentStatus: EMPLOYMENT_STATUS.INACTIVE })
        ).statusCode
      ).toBe(403);
      expect(
        (
          await hr.agent
            .delete(`/api/employees/${ctx.employees.empEmp._id}`)
            .set('X-CSRF-Token', hr.csrfToken)
        ).statusCode
      ).toBe(403);

      // Manager & Employee blocked from mutating employee records
      expect(
        (
          await mgr.agent
            .patch(`/api/employees/${ctx.employees.empEmp._id}`)
            .set('X-CSRF-Token', mgr.csrfToken)
            .send({ designation: 'Lead' })
        ).statusCode
      ).toBe(403);
      expect(
        (
          await emp.agent
            .post('/api/employees')
            .set('X-CSRF-Token', emp.csrfToken)
            .send({ employeeId: 'WB-999' })
        ).statusCode
      ).toBe(403);

      // Field scoping: Employee sees own phone/address on /me, but not peer's phone/address
      const ownMe = await emp.agent.get('/api/employees/me');
      expect(ownMe.statusCode).toBe(200);
      expect(ownMe.body.data.employee.phone).toBe('+91-9000000103');
      expect(ownMe.body.data.employee.accessScope).toBe('self');

      const peerView = await emp.agent.get(
        `/api/employees/${ctx.employees.hrEmp._id}`
      );
      expect(peerView.statusCode).toBe(200);
      expect(peerView.body.data.employee.accessScope).toBe('directory');
      expect(peerView.body.data.employee.phone).toBeUndefined();
      expect(peerView.body.data.employee.address).toBeUndefined();

      // Manager sees full direct report scope
      const directReportView = await mgr.agent.get(
        `/api/employees/${ctx.employees.empEmp._id}`
      );
      expect(directReportView.statusCode).toBe(200);
      expect(directReportView.body.data.employee.accessScope).toBe(
        'direct_report'
      );
      expect(directReportView.body.data.employee.phone).toBe('+91-9000000103');

      // Safe deletion: cannot delete department head or manager with direct reports
      const delHead = await admin.agent
        .delete(`/api/employees/${ctx.employees.mgrEmp._id}`)
        .set('X-CSRF-Token', admin.csrfToken);
      expect(delHead.statusCode).toBe(409);

      // Deleting unreferenced leaf employee removes both Employee & linked User
      const leafId = ctx.employees.empEmp._id.toString();
      const leafUserId = ctx.employees.empEmp.user.toString();
      const delLeaf = await admin.agent
        .delete(`/api/employees/${leafId}`)
        .set('X-CSRF-Token', admin.csrfToken);
      expect(delLeaf.statusCode).toBe(200);
      expect(await Employee.findById(leafId)).toBeNull();
      expect(await User.findById(leafUserId)).toBeNull();
    });

    it('supports auto-generated employeeId, role creation & filtering, Manager direct-report creation, and Admin account protection', async () => {
      const admin = await loginAs('admin@workboard.io');
      const hr = await loginAs('hr@workboard.io');
      const mgr = await loginAs('manager@workboard.io');

      // Mark admin user protected to simulate bootstrapped Admin safeguard
      await User.findByIdAndUpdate(ctx.employees.adminEmp.user, {
        isProtected: true,
      });

      // Admin creates an HR employee with omitted employeeId -> auto-generated WB-XXX + mustChangePassword=true
      const createHrRes = await admin.agent
        .post('/api/employees')
        .set('X-CSRF-Token', admin.csrfToken)
        .send({
          firstName: 'Neha',
          lastName: 'Kulkarni',
          email: 'neha.hr@workboard.io',
          password: 'TempPassword@123',
          department: ctx.departments.hrDept._id.toString(),
          designation: 'HR Generalist',
          role: ROLES.HR,
          isActive: true,
        });
      expect(createHrRes.statusCode).toBe(201);
      expect(createHrRes.body.data.employee.employeeId).toMatch(/^WB-\d+$/);
      expect(createHrRes.body.data.employee.user.role).toBe(ROLES.HR);
      expect(createHrRes.body.data.employee.user.mustChangePassword).toBe(true);

      // Admin can also create inactive employee
      const createInactiveRes = await admin.agent
        .post('/api/employees')
        .set('X-CSRF-Token', admin.csrfToken)
        .send({
          firstName: 'Inactive',
          lastName: 'Member',
          email: 'inactive.new@workboard.io',
          password: 'TempPassword@123',
          department: ctx.departments.engDept._id.toString(),
          designation: 'QA Contractor',
          role: ROLES.EMPLOYEE,
          isActive: false,
        });
      expect(createInactiveRes.statusCode).toBe(201);
      expect(createInactiveRes.body.data.employee.employmentStatus).toBe(
        EMPLOYMENT_STATUS.INACTIVE
      );
      expect(createInactiveRes.body.data.employee.user.isActive).toBe(false);

      // Manager can create direct-report Employee strictly in own department
      const mgrCreateDirect = await mgr.agent
        .post('/api/employees')
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({
          firstName: 'Karan',
          lastName: 'Mehta',
          email: 'karan.dev@workboard.io',
          password: 'TempPassword@123',
          department: ctx.departments.engDept._id.toString(),
          designation: 'Frontend Engineer',
          reportingManager: ctx.employees.mgrEmp._id.toString(),
        });
      expect(mgrCreateDirect.statusCode).toBe(201);
      expect(mgrCreateDirect.body.data.employee.user.role).toBe(ROLES.EMPLOYEE);
      expect(mgrCreateDirect.body.data.employee.reportingManager.id).toBe(
        ctx.employees.mgrEmp._id.toString()
      );

      // Manager blocked from creating employee in another department or non-employee role
      const mgrWrongDept = await mgr.agent
        .post('/api/employees')
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({
          firstName: 'Cross',
          lastName: 'Dept',
          email: 'cross.dept@workboard.io',
          password: 'TempPassword@123',
          department: ctx.departments.hrDept._id.toString(),
          designation: 'Recruiter',
        });
      expect(mgrWrongDept.statusCode).toBe(403);

      const mgrEscalate = await mgr.agent
        .post('/api/employees')
        .set('X-CSRF-Token', mgr.csrfToken)
        .send({
          firstName: 'Role',
          lastName: 'Escalate',
          email: 'role.escalate@workboard.io',
          password: 'TempPassword@123',
          department: ctx.departments.engDept._id.toString(),
          designation: 'Lead',
          role: ROLES.MANAGER,
        });
      expect(mgrEscalate.statusCode).toBe(403);
      expect(mgrEscalate.body.errorCode).toBe('PRIVILEGE_ESCALATION');

      // Filter employees by role=hr returns HR employees
      const hrFiltered = await admin.agent.get('/api/employees?role=hr');
      expect(hrFiltered.statusCode).toBe(200);
      expect(
        hrFiltered.body.data.every((item) => item.user?.role === ROLES.HR)
      ).toBe(true);
      expect(hrFiltered.body.data.length).toBeGreaterThanOrEqual(2);

      // Protected Admin employee cannot be edited by HR, self-deleted, or deleted by another Admin
      const hrEditAdmin = await hr.agent
        .patch(`/api/employees/${ctx.employees.adminEmp._id}`)
        .set('X-CSRF-Token', hr.csrfToken)
        .send({ designation: 'Modified Admin' });
      expect(hrEditAdmin.statusCode).toBe(403);

      const selfDeleteAdmin = await admin.agent
        .delete(`/api/employees/${ctx.employees.adminEmp._id}`)
        .set('X-CSRF-Token', admin.csrfToken);
      expect(selfDeleteAdmin.statusCode).toBe(400);
      expect(selfDeleteAdmin.body.errorCode).toBe('CANNOT_DELETE_SELF');

      const secondAdminEmp = await admin.agent
        .post('/api/employees')
        .set('X-CSRF-Token', admin.csrfToken)
        .send({
          firstName: 'Second',
          lastName: 'Admin',
          email: 'second.admin.emp@workboard.io',
          password: 'TempPassword@123',
          department: ctx.departments.engDept._id.toString(),
          designation: 'Co-Admin',
          role: ROLES.ADMIN,
        });
      expect(secondAdminEmp.statusCode).toBe(201);

      const adminDeleteOtherAdmin = await admin.agent
        .delete(`/api/employees/${secondAdminEmp.body.data.employee.id}`)
        .set('X-CSRF-Token', admin.csrfToken);
      expect(adminDeleteOtherAdmin.statusCode).toBe(403);
      expect(adminDeleteOtherAdmin.body.errorCode).toBe(
        'PROTECTED_ADMIN_ACCOUNT'
      );
    });
  });
});
