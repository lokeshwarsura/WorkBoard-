const mongoose = require('mongoose');
const Department = require('../models/Department.model');
const Employee = require('../models/Employee.model');
const Project = require('../models/Project.model');
const AppError = require('../utils/AppError');
const { ROLES, EMPLOYMENT_STATUS } = require('../config/constants');

const ALLOWED_SORT_FIELDS = new Set(['name', 'code', 'createdAt', 'updatedAt']);

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const validateDepartmentHead = async (headId) => {
  if (!headId) return null;

  if (!mongoose.Types.ObjectId.isValid(headId)) {
    throw new AppError('Invalid department head ID', 400, 'INVALID_ID');
  }

  const head = await Employee.findById(headId);
  if (!head) {
    throw new AppError(
      'Selected department head employee was not found',
      404,
      'EMPLOYEE_NOT_FOUND'
    );
  }

  if (head.employmentStatus !== EMPLOYMENT_STATUS.ACTIVE) {
    throw new AppError(
      'Department head must be an active employee',
      400,
      'INVALID_DEPARTMENT_HEAD'
    );
  }

  return head._id;
};

/**
 * Lists departments with aggregated employee counts, search, active filter, sorting, and pagination.
 */
const listDepartments = async ({
  actor,
  page = 1,
  limit = 10,
  search = '',
  isActive,
  sortBy = 'name',
  sortOrder = 'asc',
}) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));
  const safeSortField = ALLOWED_SORT_FIELDS.has(sortBy) ? sortBy : 'name';
  const safeSortDir = String(sortOrder).toLowerCase() === 'desc' ? -1 : 1;

  const isPrivileged = [ROLES.ADMIN, ROLES.HR].includes(actor?.role);
  const match = {};

  if (!isPrivileged) {
    match.isActive = true;
  } else if (isActive === 'true' || isActive === true) {
    match.isActive = true;
  } else if (isActive === 'false' || isActive === false) {
    match.isActive = false;
  }

  if (search && typeof search === 'string' && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    match.$or = [{ name: regex }, { code: regex }, { description: regex }];
  }

  const pipeline = [
    { $match: match },
    { $sort: { [safeSortField]: safeSortDir, _id: 1 } },
    {
      $facet: {
        items: [
          { $skip: (safePage - 1) * safeLimit },
          { $limit: safeLimit },
          {
            $lookup: {
              from: 'employees',
              let: { deptId: '$_id' },
              pipeline: [
                {
                  $match: {
                    $expr: {
                      $and: [
                        { $eq: ['$department', '$$deptId'] },
                        { $ne: ['$isDeleted', true] },
                      ],
                    },
                  },
                },
                { $project: { _id: 1, employmentStatus: 1 } },
              ],
              as: 'deptEmployees',
            },
          },
          {
            $lookup: {
              from: 'employees',
              localField: 'departmentHead',
              foreignField: '_id',
              as: 'headDoc',
            },
          },
          {
            $addFields: {
              employeeCount: { $size: '$deptEmployees' },
              activeEmployeeCount: {
                $size: {
                  $filter: {
                    input: '$deptEmployees',
                    as: 'emp',
                    cond: {
                      $eq: ['$$emp.employmentStatus', EMPLOYMENT_STATUS.ACTIVE],
                    },
                  },
                },
              },
              departmentHeadInfo: {
                $let: {
                  vars: { head: { $arrayElemAt: ['$headDoc', 0] } },
                  in: {
                    $cond: [
                      { $ifNull: ['$$head', false] },
                      {
                        id: { $toString: '$$head._id' },
                        employeeId: '$$head.employeeId',
                        firstName: '$$head.firstName',
                        lastName: '$$head.lastName',
                        designation: '$$head.designation',
                      },
                      null,
                    ],
                  },
                },
              },
            },
          },
          {
            $project: {
              deptEmployees: 0,
              headDoc: 0,
              __v: 0,
            },
          },
        ],
        totalCount: [{ $count: 'count' }],
      },
    },
  ];

  const [result] = await Department.aggregate(pipeline);
  const total = result?.totalCount?.[0]?.count || 0;
  const departments = (result?.items || []).map((dept) => ({
    id: dept._id.toString(),
    name: dept.name,
    code: dept.code,
    description: dept.description || '',
    departmentHead: dept.departmentHeadInfo,
    isActive: dept.isActive,
    employeeCount: dept.employeeCount,
    activeEmployeeCount: dept.activeEmployeeCount,
    createdAt: dept.createdAt,
    updatedAt: dept.updatedAt,
  }));

  return {
    departments,
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
};

/**
 * Fetches a single department with head info, employee counts, and member directory summary.
 */
const getDepartmentById = async ({ actor, departmentId }) => {
  const department = await Department.findById(departmentId)
    .populate(
      'departmentHead',
      'employeeId firstName lastName designation employmentStatus'
    )
    .lean();

  if (!department) {
    throw new AppError('Department not found', 404, 'DEPARTMENT_NOT_FOUND');
  }

  const isPrivileged = [ROLES.ADMIN, ROLES.HR].includes(actor?.role);
  if (!department.isActive && !isPrivileged) {
    throw new AppError(
      'You do not have permission to view this inactive department',
      403,
      'FORBIDDEN'
    );
  }

  const employeeFilter = isPrivileged
    ? { department: department._id, isDeleted: { $ne: true } }
    : {
        department: department._id,
        employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
        isDeleted: { $ne: true },
      };

  const [totalEmployees, activeEmployees, members] = await Promise.all([
    Employee.countDocuments({
      department: department._id,
      isDeleted: { $ne: true },
    }),
    Employee.countDocuments({
      department: department._id,
      employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
      isDeleted: { $ne: true },
    }),
    Employee.find(employeeFilter)
      .select('employeeId firstName lastName email designation employmentType employmentStatus')
      .sort({ firstName: 1, lastName: 1 })
      .limit(50)
      .lean(),
  ]);

  return {
    id: department._id.toString(),
    name: department.name,
    code: department.code,
    description: department.description || '',
    departmentHead: department.departmentHead
      ? {
          id: department.departmentHead._id.toString(),
          employeeId: department.departmentHead.employeeId,
          firstName: department.departmentHead.firstName,
          lastName: department.departmentHead.lastName,
          designation: department.departmentHead.designation,
          employmentStatus: department.departmentHead.employmentStatus,
        }
      : null,
    isActive: department.isActive,
    employeeCount: totalEmployees,
    activeEmployeeCount: activeEmployees,
    employees: members.map((emp) => ({
      id: emp._id.toString(),
      employeeId: emp.employeeId,
      firstName: emp.firstName,
      lastName: emp.lastName,
      fullName: `${emp.firstName || ''} ${emp.lastName || ''}`.trim(),
      email: emp.email,
      designation: emp.designation,
      employmentType: emp.employmentType,
      employmentStatus: emp.employmentStatus,
    })),
    createdAt: department.createdAt,
    updatedAt: department.updatedAt,
  };
};

/**
 * Creates a new department (Admin only).
 */
const createDepartment = async ({
  actor,
  name,
  code,
  description = '',
  departmentHead = null,
}) => {
  if (!actor || actor.role !== ROLES.ADMIN) {
    throw new AppError(
      'Only Admin users can create departments',
      403,
      'FORBIDDEN'
    );
  }

  const trimmedName = String(name || '').trim();
  const normalizedCode = String(code || '').trim().toUpperCase();

  const [dupName, dupCode] = await Promise.all([
    Department.findOne({
      name: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i'),
    }),
    Department.findOne({ code: normalizedCode }),
  ]);

  if (dupName) {
    throw new AppError(
      'A department with this name already exists',
      409,
      'DUPLICATE_DEPARTMENT_NAME'
    );
  }
  if (dupCode) {
    throw new AppError(
      'A department with this code already exists',
      409,
      'DUPLICATE_DEPARTMENT_CODE'
    );
  }

  const validatedHeadId = await validateDepartmentHead(departmentHead);

  const created = await Department.create({
    name: trimmedName,
    code: normalizedCode,
    description: String(description || '').trim(),
    departmentHead: validatedHeadId,
    isActive: true,
  });

  return getDepartmentById({ actor, departmentId: created._id.toString() });
};

/**
 * Updates department details.
 * Admin can update all fields; HR can update permitted metadata (description, departmentHead, name)
 * but cannot modify department code or status.
 */
const updateDepartment = async ({ actor, departmentId, updates }) => {
  if (!actor || ![ROLES.ADMIN, ROLES.HR].includes(actor.role)) {
    throw new AppError(
      'You do not have permission to update departments',
      403,
      'FORBIDDEN'
    );
  }

  const department = await Department.findById(departmentId);
  if (!department) {
    throw new AppError('Department not found', 404, 'DEPARTMENT_NOT_FOUND');
  }

  if (
    actor.role !== ROLES.ADMIN &&
    (updates.code !== undefined || updates.isActive !== undefined)
  ) {
    throw new AppError(
      'Only Admin users can modify department code or active status',
      403,
      'FORBIDDEN'
    );
  }

  if (updates.name !== undefined) {
    const trimmedName = String(updates.name).trim();
    const dupName = await Department.findOne({
      _id: { $ne: department._id },
      name: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i'),
    });
    if (dupName) {
      throw new AppError(
        'A department with this name already exists',
        409,
        'DUPLICATE_DEPARTMENT_NAME'
      );
    }
    department.name = trimmedName;
  }

  if (updates.code !== undefined && actor.role === ROLES.ADMIN) {
    const normalizedCode = String(updates.code).trim().toUpperCase();
    const dupCode = await Department.findOne({
      _id: { $ne: department._id },
      code: normalizedCode,
    });
    if (dupCode) {
      throw new AppError(
        'A department with this code already exists',
        409,
        'DUPLICATE_DEPARTMENT_CODE'
      );
    }
    department.code = normalizedCode;
  }

  if (updates.description !== undefined) {
    department.description = String(updates.description || '').trim();
  }

  if (updates.departmentHead !== undefined) {
    department.departmentHead = updates.departmentHead
      ? await validateDepartmentHead(updates.departmentHead)
      : null;
  }

  await department.save();
  return getDepartmentById({ actor, departmentId: department._id.toString() });
};

/**
 * Activates or deactivates a department (Admin only).
 * Blocks deactivation if active employees remain assigned.
 */
const updateDepartmentStatus = async ({ actor, departmentId, isActive }) => {
  if (!actor || actor.role !== ROLES.ADMIN) {
    throw new AppError(
      'Only Admin users can change department status',
      403,
      'FORBIDDEN'
    );
  }

  const department = await Department.findById(departmentId);
  if (!department) {
    throw new AppError('Department not found', 404, 'DEPARTMENT_NOT_FOUND');
  }

  if (isActive === false) {
    const activeCount = await Employee.countDocuments({
      department: department._id,
      employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
      isDeleted: { $ne: true },
    });
    if (activeCount > 0) {
      throw new AppError(
        `Cannot deactivate department while ${activeCount} active employee(s) are assigned. Reassign them first.`,
        409,
        'DEPARTMENT_HAS_ACTIVE_EMPLOYEES'
      );
    }
  }

  department.isActive = isActive;
  await department.save();

  return getDepartmentById({ actor, departmentId: department._id.toString() });
};

/**
 * Safely deletes an empty department (Admin only).
 * Blocks deletion when any employees reference the department.
 */
const deleteDepartment = async ({ actor, departmentId }) => {
  if (!actor || actor.role !== ROLES.ADMIN) {
    throw new AppError(
      'Only Admin users can delete departments',
      403,
      'FORBIDDEN'
    );
  }

  const department = await Department.findById(departmentId);
  if (!department) {
    throw new AppError('Department not found', 404, 'DEPARTMENT_NOT_FOUND');
  }

  const [assignedCount, projectCount] = await Promise.all([
    Employee.countDocuments({ department: department._id }),
    Project.countDocuments({ department: department._id }),
  ]);
  if (assignedCount > 0) {
    throw new AppError(
      `Cannot delete department containing ${assignedCount} employee(s). Reassign employees first.`,
      409,
      'DEPARTMENT_HAS_EMPLOYEES'
    );
  }
  if (projectCount > 0) {
    throw new AppError(
      `Cannot delete department referenced by ${projectCount} project(s). Reassign projects or deactivate instead.`,
      409,
      'DEPARTMENT_HAS_PROJECTS'
    );
  }

  await Department.deleteOne({ _id: department._id });
  return { deleted: true, id: department._id.toString() };
};

module.exports = {
  listDepartments,
  getDepartmentById,
  createDepartment,
  updateDepartment,
  updateDepartmentStatus,
  deleteDepartment,
};
