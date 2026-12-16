import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Calendar,
  Loader2,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getMyEmployeeProfileRequest } from '../services/employeeService';
import StatusBadge from '../components/common/StatusBadge';
import {
  ROLE_BADGE_VARIANTS,
  ROLE_LABELS,
} from '../utils/navigationConfig';
import {
  EMPLOYMENT_STATUS_LABELS,
  EMPLOYMENT_STATUS_VARIANTS,
  EMPLOYMENT_TYPE_LABELS,
  formatDate,
} from '../utils/workforceFormatters';

export default function ProfilePage() {
  const { user } = useAuth();
  const [employee, setEmployee] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getMyEmployeeProfileRequest()
      .then((emp) => {
        if (active) setEmployee(emp);
      })
      .catch(() => {
        if (active) setEmployee(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="max-w-3xl space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
            <UserCircle className="h-8 w-8" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-lg font-semibold text-slate-900">
                {employee?.fullName || user?.name}
              </h1>
              <StatusBadge
                variant={ROLE_BADGE_VARIANTS[user?.role] || 'neutral'}
              >
                {ROLE_LABELS[user?.role] || user?.role}
              </StatusBadge>
              {employee && (
                <StatusBadge
                  variant={
                    EMPLOYMENT_STATUS_VARIANTS[employee.employmentStatus] ||
                    'neutral'
                  }
                >
                  {EMPLOYMENT_STATUS_LABELS[employee.employmentStatus]}
                </StatusBadge>
              )}
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
              <Mail className="h-4 w-4" />
              {user?.email}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="mt-6 flex items-center gap-2 border-t border-slate-200 pt-5 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
            Loading linked employee profile...
          </div>
        ) : employee ? (
          <dl className="mt-6 grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-slate-500">Employee ID</dt>
              <dd className="mt-1 font-mono text-sm text-slate-900">
                {employee.employeeId}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Designation</dt>
              <dd className="mt-1 text-sm text-slate-800">
                {employee.designation} (
                {EMPLOYMENT_TYPE_LABELS[employee.employmentType]})
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1 text-xs font-medium text-slate-500">
                <Building2 className="h-3.5 w-3.5" /> Department
              </dt>
              <dd className="mt-1 text-sm text-slate-800">
                {employee.department ? (
                  <Link
                    to={`/departments/${employee.department.id}`}
                    className="text-brand-600 hover:underline"
                  >
                    {employee.department.name} ({employee.department.code})
                  </Link>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1 text-xs font-medium text-slate-500">
                <Calendar className="h-3.5 w-3.5" /> Joining Date
              </dt>
              <dd className="mt-1 text-sm text-slate-800">
                {formatDate(employee.joiningDate)}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1 text-xs font-medium text-slate-500">
                <Phone className="h-3.5 w-3.5" /> Phone
              </dt>
              <dd className="mt-1 text-sm text-slate-800">
                {employee.phone || 'Not provided'}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1 text-xs font-medium text-slate-500">
                <MapPin className="h-3.5 w-3.5" /> Location
              </dt>
              <dd className="mt-1 text-sm text-slate-800">
                {[employee.address?.city, employee.address?.country]
                  .filter(Boolean)
                  .join(', ') || 'Not provided'}
              </dd>
            </div>
          </dl>
        ) : (
          <div className="mt-6 border-t border-slate-200 pt-5 text-sm text-slate-500">
            No employee profile linked to this account yet.
          </div>
        )}
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 shadow-sm">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
        <span>
          Employee records and role permissions are validated by the backend
          REST API. Contact HR or Admin to update organizational assignments.
        </span>
      </div>
    </div>
  );
}
