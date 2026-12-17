import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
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
import { getDashboardOverviewRequest } from '../services/analyticsService';
import {
  EmployeeDashboardView,
  ManagerDashboardView,
  OrganizationDashboardView,
} from '../components/analytics/DashboardSections';

export default function DashboardPage() {
  const { user } = useAuth();
  const canManageUsers = ['admin', 'hr'].includes(user?.role);

  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getDashboardOverviewRequest();
      setOverview(data);
    } catch (err) {
      setError(err.message || '');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-semibold text-slate-900">
                Welcome back, {user?.name}
              </h1>
              <StatusBadge
                variant={ROLE_BADGE_VARIANTS[user?.role] || 'neutral'}
              >
                {ROLE_LABELS[user?.role] || user?.role}
              </StatusBadge>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {overview?.scope === 'organization'
                ? 'Organization-wide workforce, attendance, leave, project, and workload telemetry.'
                : overview?.scope === 'team'
                ? 'Team overview scoped strictly to your direct reports and assigned projects.'
                : 'Personal workspace tracking attendance, leave balances, assigned projects, and deadlines.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {['admin', 'hr', 'manager'].includes(user?.role) && (
              <Link
                to="/reports"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Analytics &amp; Reports
              </Link>
            )}
            {canManageUsers && (
              <Link
                to="/users"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
              >
                <Users className="h-4 w-4" />
                Manage Users
              </Link>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <LockKeyhole className="h-3.5 w-3.5 text-indigo-600" />
            HTTP-Only JWT + CSRF
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Shield className="h-3.5 w-3.5 text-emerald-600" />
            {user?.isActive ? 'Active Account' : 'Inactive'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-slate-400" />
            Company Timezone: {overview?.dateRange?.timezone || 'Asia/Kolkata'}
          </span>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={loadDashboard}
            className="text-xs font-medium underline hover:no-underline"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          <span>Aggregating dashboard metrics...</span>
        </div>
      ) : overview?.scope === 'organization' ? (
        <OrganizationDashboardView data={overview} />
      ) : overview?.scope === 'team' ? (
        <ManagerDashboardView data={overview} />
      ) : overview?.scope === 'personal' ? (
        <EmployeeDashboardView data={overview} />
      ) : null}
    </div>
  );
}
