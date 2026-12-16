import {
  BarChart3,
  Building2,
  CalendarClock,
  CalendarOff,
  CheckSquare,
  FolderKanban,
  Folders,
  Kanban,
  LayoutDashboard,
  Settings,
  Shield,
  UserCircle,
  Users,
} from 'lucide-react';

export const ROLES = Object.freeze({
  ADMIN: 'admin',
  HR: 'hr',
  MANAGER: 'manager',
  EMPLOYEE: 'employee',
});

export const ROLE_LABELS = Object.freeze({
  admin: 'Admin',
  hr: 'HR',
  manager: 'Manager',
  employee: 'Employee',
});

export const ROLE_BADGE_VARIANTS = Object.freeze({
  admin: 'brand',
  hr: 'success',
  manager: 'warning',
  employee: 'neutral',
});

export const NAV_SECTIONS = [
  {
    title: 'OVERVIEW',
    items: [
      {
        label: 'Dashboard',
        path: '/dashboard',
        icon: LayoutDashboard,
        allowedRoles: ['admin', 'hr', 'manager', 'employee'],
      },
    ],
  },
  {
    title: 'ADMINISTRATION',
    items: [
      {
        label: 'User Accounts',
        path: '/users',
        icon: Shield,
        allowedRoles: ['admin', 'hr'],
      },
    ],
  },
  {
    title: 'WORKFORCE',
    items: [
      {
        label: 'Employees',
        path: '/employees',
        icon: Users,
        allowedRoles: ['admin', 'hr', 'manager', 'employee'],
      },
      {
        label: 'Departments',
        path: '/departments',
        icon: Building2,
        allowedRoles: ['admin', 'hr', 'manager', 'employee'],
      },
      {
        label: 'Attendance',
        path: '/attendance',
        icon: CalendarClock,
        allowedRoles: ['admin', 'hr', 'manager', 'employee'],
      },
      {
        label: 'Leave Management',
        path: '/leaves',
        icon: CalendarOff,
        allowedRoles: ['admin', 'hr', 'manager', 'employee'],
      },
    ],
  },
  {
    title: 'PROJECTS',
    items: [
      {
        label: 'All Projects',
        path: '/projects',
        icon: Folders,
        allowedRoles: ['admin', 'hr', 'manager'],
      },
      {
        label: 'My Projects',
        path: '/projects/my',
        icon: FolderKanban,
        allowedRoles: ['admin', 'hr', 'manager', 'employee'],
      },
      {
        label: 'Tasks',
        path: '/tasks',
        icon: CheckSquare,
        allowedRoles: ['admin', 'hr', 'manager', 'employee'],
      },
      {
        label: 'Kanban Board',
        path: '/kanban',
        icon: Kanban,
        allowedRoles: ['admin', 'hr', 'manager', 'employee'],
      },
    ],
  },
  {
    title: 'ANALYTICS',
    items: [
      {
        label: 'Reports',
        path: '/reports',
        icon: BarChart3,
        allowedRoles: ['admin', 'hr', 'manager'],
      },
    ],
  },
  {
    title: 'SETTINGS',
    items: [
      {
        label: 'Profile',
        path: '/profile',
        icon: UserCircle,
        allowedRoles: ['admin', 'hr', 'manager', 'employee'],
      },
      {
        label: 'Account Settings',
        path: '/settings',
        icon: Settings,
        allowedRoles: ['admin', 'hr', 'manager', 'employee'],
      },
    ],
  },
];

export const ROUTE_TITLES = {
  '/dashboard': 'Dashboard',
  '/users': 'User Accounts & Roles',
  '/employees': 'Employees',
  '/departments': 'Departments',
  '/attendance': 'Attendance',
  '/leaves': 'Leave Management',
  '/projects': 'All Projects',
  '/projects/my': 'My Projects',
  '/tasks': 'Tasks',
  '/kanban': 'Kanban Board',
  '/reports': 'Analytics & Reports',
  '/profile': 'Profile',
  '/settings': 'Account Settings',
  '/unauthorized': 'Unauthorized Access',
};
