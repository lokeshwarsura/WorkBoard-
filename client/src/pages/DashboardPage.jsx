import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  LockKeyhole,
  Shield,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/common/StatusBadge';
import {
  ROLE_BADGE_VARIANTS,
  ROLE_LABELS,
} from '../utils/navigationConfig';

const ROLE_CAPABILITIES = {
  admin: [
    'Manage user accounts, assign roles, and control account status',
    'Manage departments, employees, projects, and company analytics (Phases 4–8)',
    'Approve or reject leave requests across the organization (Phase 5)',
  ],
  hr: [
    'View user directory and provision new Employee accounts',
    'Manage employee profiles, attendance monitoring, and leave approvals (Phases 4–5)',
    'Access workforce, attendance, and leave analytics (Phase 8)',
  ],
  manager: [
    'Create and manage assigned projects and team memberships (Phase 6)',
    'Assign tasks with live employee availability & workload checks (Phase 7)',
    'Review leave requests for direct reports (Phase 5)',
  ],
  employee: [
    'Check in / check out and inspect personal attendance history (Phase 5)',
    'Apply for leave and cancel own pending requests (Phase 5)',
    'View assigned projects/tasks and move tasks up to In Review (Phases 6–7)',
  ],
};

export default function DashboardPage() {
  const { user } = useAuth();
  const capabilities = ROLE_CAPABILITIES[user?.role] || [];
  const canManageUsers = ['admin', 'hr'].includes(user?.role);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-semibold text-slate-900">
                Welcome back, {user?.name}
              </h1>
              <StatusBadge
                variant={ROLE_BADGE_VARIANTS[user?.role] || 'neutral'}
              >
                {ROLE_LABELS[user?.role] || user?.role}
              </StatusBadge>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Signed in as {user?.email}. Navigation and actions are scoped by
              verified backend role permissions.
            </p>
          </div>

          {canManageUsers && (
            <Link
              to="/users"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700"
            >
              <Users className="h-4 w-4" />
              Manage User Accounts
            </Link>
          )}
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Session Security</span>
            <LockKeyhole className="h-4 w-4 text-brand-600" />
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-900">
            HTTP-Only JWT Cookie
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Protected with double-submit CSRF validation and server-side token
            versioning.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Account Status</span>
            <Shield className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-3">
            <StatusBadge variant={user?.isActive ? 'success' : 'danger'}>
              {user?.isActive ? 'Active Account' : 'Inactive'}
            </StatusBadge>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Role verified directly from MongoDB on every protected request.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Last Login</span>
            <Clock className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-900">
            {user?.lastLoginAt
              ? new Date(user.lastLoginAt).toLocaleString()
              : 'Current session'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Company timezone: Asia/Kolkata
          </p>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">
          Permitted Capabilities for {ROLE_LABELS[user?.role] || user?.role}
        </h2>
        <ul className="mt-3 space-y-2.5">
          {capabilities.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2.5 text-sm text-slate-600"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
