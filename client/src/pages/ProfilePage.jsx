import { Mail, ShieldCheck, UserCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/common/StatusBadge';
import {
  ROLE_BADGE_VARIANTS,
  ROLE_LABELS,
} from '../utils/navigationConfig';

export default function ProfilePage() {
  const { user } = useAuth();

  return (
    <div className="max-w-2xl space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
            <UserCircle className="h-8 w-8" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-lg font-semibold text-slate-900">
                {user?.name}
              </h1>
              <StatusBadge
                variant={ROLE_BADGE_VARIANTS[user?.role] || 'neutral'}
              >
                {ROLE_LABELS[user?.role] || user?.role}
              </StatusBadge>
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
              <Mail className="h-4 w-4" />
              {user?.email}
            </p>
          </div>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-slate-500">Account ID</dt>
            <dd className="mt-1 font-mono text-xs text-slate-800">
              {user?.id}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Status</dt>
            <dd className="mt-1">
              <StatusBadge variant={user?.isActive ? 'success' : 'danger'}>
                {user?.isActive ? 'Active' : 'Inactive'}
              </StatusBadge>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">
              Employee Profile Link
            </dt>
            <dd className="mt-1 text-sm text-slate-700">
              {user?.employee || 'Pending Phase 4 Employee Profile'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Last Login</dt>
            <dd className="mt-1 text-sm text-slate-700">
              {user?.lastLoginAt
                ? new Date(user.lastLoginAt).toLocaleString()
                : 'Current session'}
            </dd>
          </div>
        </dl>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 shadow-sm">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
        <span>
          Role permissions are enforced by the Express backend. Extended HR
          profile fields (department, designation, reporting manager) will be
          added in Phase 4.
        </span>
      </div>
    </div>
  );
}
