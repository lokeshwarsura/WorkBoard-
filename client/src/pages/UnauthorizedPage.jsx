import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ROLE_LABELS } from '../utils/navigationConfig';

export default function UnauthorizedPage({ requiredRoles = [] }) {
  const { user } = useAuth();
  const currentRoleLabel = ROLE_LABELS[user?.role] || user?.role || 'Unknown';
  const requiredLabels = requiredRoles
    .map((r) => ROLE_LABELS[r] || r)
    .join(', ');

  return (
    <div className="mx-auto max-w-lg py-12">
      <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-semibold text-slate-900">
          403 – Access Denied
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Your current role (<strong>{currentRoleLabel}</strong>) does not have
          permission to view this page.
        </p>
        {requiredLabels && (
          <p className="mt-1 text-xs text-slate-500">
            Permitted roles: {requiredLabels}
          </p>
        )}
        <div className="mt-6">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
