import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Briefcase,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Save,
  ShieldCheck,
  UserCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  changePasswordRequest,
  getAccountSettingsRequest,
  updateProfileSettingsRequest,
} from '../services/authService';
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

const buildInitialProfileForm = (data) => {
  const emp = data?.employee;
  const usr = data?.user;
  return {
    name: usr?.name || '',
    firstName: emp?.firstName || '',
    lastName: emp?.lastName || '',
    phone: emp?.phone || '',
    profileImage: emp?.profileImage || '',
    street: emp?.address?.street || '',
    city: emp?.address?.city || '',
    state: emp?.address?.state || '',
    country: emp?.address?.country || '',
    postalCode: emp?.address?.postalCode || '',
  };
};

export default function SettingsPage() {
  const { user: authUser, syncUser } = useAuth();

  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Profile form state
  const [profileForm, setProfileForm] = useState(() => buildInitialProfileForm(null));
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');

  // Password form state
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    next: false,
    confirm: false,
  });
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await getAccountSettingsRequest();
      setSettings(data);
      setProfileForm(buildInitialProfileForm(data));
      if (data?.user) {
        syncUser(data.user);
      }
    } catch (err) {
      setLoadError(err.message || 'Failed to load account settings');
    } finally {
      setLoading(false);
    }
  }, [syncUser]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleProfileChange = (field) => (e) => {
    setProfileForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (profileError) setProfileError('');
    if (profileSuccess) setProfileSuccess('');
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');

    const hasEmployee = Boolean(settings?.employee);
    if (hasEmployee) {
      if (!profileForm.firstName.trim() || !profileForm.lastName.trim()) {
        setProfileError('First name and last name are required.');
        return;
      }
    } else if (profileForm.name.trim().length < 2) {
      setProfileError('Full name must be at least 2 characters.');
      return;
    }

    const trimmedImg = profileForm.profileImage.trim();
    if (trimmedImg && !/^(https?:\/\/|\/)/i.test(trimmedImg)) {
      setProfileError(
        'Profile image must be a valid http(s) URL or relative path.'
      );
      return;
    }

    const payload = hasEmployee
      ? {
          firstName: profileForm.firstName.trim(),
          lastName: profileForm.lastName.trim(),
          phone: profileForm.phone.trim(),
          profileImage: trimmedImg,
          address: {
            street: profileForm.street.trim(),
            city: profileForm.city.trim(),
            state: profileForm.state.trim(),
            country: profileForm.country.trim(),
            postalCode: profileForm.postalCode.trim(),
          },
        }
      : {
          name: profileForm.name.trim(),
        };

    setSavingProfile(true);
    try {
      const updated = await updateProfileSettingsRequest(payload);
      setSettings(updated);
      setProfileForm(buildInitialProfileForm(updated));
      if (updated?.user) {
        syncUser(updated.user);
      }
      setProfileSuccess('Profile settings updated successfully.');
    } catch (err) {
      setProfileError(err.message || 'Failed to update profile settings');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = (field) => (e) => {
    setPasswordForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (passwordError) setPasswordError('');
    if (passwordSuccess) setPasswordSuccess('');
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    const { currentPassword, newPassword, confirmPassword } = passwordForm;
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError('Please fill in all password fields.');
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      setPasswordError('New password must be between 8 and 128 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError(
        'New password must be different from your current password.'
      );
      return;
    }

    setSavingPassword(true);
    try {
      const res = await changePasswordRequest({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setPasswordForm({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      });
      if (res?.user) {
        syncUser(res.user);
      }
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              user: res?.user || prev.user,
              security: {
                ...(prev.security || {}),
                passwordChangedAt:
                  res?.passwordChangedAt || new Date().toISOString(),
              },
            }
          : prev
      );
      setPasswordSuccess(
        'Password changed successfully. Other active sessions have been revoked.'
      );
    } catch (err) {
      setPasswordError(err.message || 'Failed to update password');
    } finally {
      setSavingPassword(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-12 shadow-sm">
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
          Loading account settings...
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-center gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{loadError}</span>
        </div>
        <button
          type="button"
          onClick={loadSettings}
          className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
        >
          Retry
        </button>
      </div>
    );
  }

  const accountUser = settings?.user;
  const employee = settings?.employee;
  const passwordChangedAt = settings?.security?.passwordChangedAt;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">
          Account Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your personal contact information, review account permissions,
          and update your password securely.
        </p>
      </div>

      {(accountUser?.mustChangePassword || authUser?.mustChangePassword) && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">
              Temporary password active — password update required
            </p>
            <p className="mt-0.5 text-xs text-amber-800">
              For account security, please set a new personal password below
              before accessing other WorkBoard modules.
            </p>
          </div>
        </div>
      )}

      {/* Section C: Read-Only Account & Employee Information */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">
              <UserCircle className="h-7 w-7" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  {employee?.fullName || accountUser?.name}
                </h2>
                <StatusBadge
                  variant={ROLE_BADGE_VARIANTS[accountUser?.role] || 'neutral'}
                >
                  {ROLE_LABELS[accountUser?.role] || accountUser?.role}
                </StatusBadge>
                <StatusBadge
                  variant={accountUser?.isActive ? 'success' : 'danger'}
                >
                  {accountUser?.isActive ? 'Active Account' : 'Inactive Account'}
                </StatusBadge>
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                <Mail className="h-3.5 w-3.5" />
                {accountUser?.email}
              </p>
            </div>
          </div>

          <Link
            to="/profile"
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            View Full Profile
          </Link>
        </div>

        <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-slate-500">Account Email</dt>
            <dd className="mt-1 text-sm text-slate-900">{accountUser?.email}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Assigned Role</dt>
            <dd className="mt-1 text-sm text-slate-900">
              {ROLE_LABELS[accountUser?.role] || accountUser?.role}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">
              Account Status
            </dt>
            <dd className="mt-1 text-sm text-slate-900">
              {accountUser?.isActive ? 'Active' : 'Inactive'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Last Login</dt>
            <dd className="mt-1 text-sm text-slate-800">
              {accountUser?.lastLoginAt
                ? formatDate(accountUser.lastLoginAt)
                : 'Current session'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">
              Last Password Change
            </dt>
            <dd className="mt-1 text-sm text-slate-800">
              {passwordChangedAt ? formatDate(passwordChangedAt) : 'Not recorded'}
            </dd>
          </div>
          {employee && (
            <div>
              <dt className="text-xs font-medium text-slate-500">Employee ID</dt>
              <dd className="mt-1 font-mono text-sm text-slate-900">
                {employee.employeeId}
              </dd>
            </div>
          )}
        </dl>

        {employee && (
          <dl className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="flex items-center gap-1 text-xs font-medium text-slate-500">
                <Building2 className="h-3.5 w-3.5" /> Department
              </dt>
              <dd className="mt-1 text-sm text-slate-800">
                {employee.department
                  ? `${employee.department.name} (${employee.department.code})`
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1 text-xs font-medium text-slate-500">
                <Briefcase className="h-3.5 w-3.5" /> Designation
              </dt>
              <dd className="mt-1 text-sm text-slate-800">
                {employee.designation} (
                {EMPLOYMENT_TYPE_LABELS[employee.employmentType] ||
                  employee.employmentType}
                )
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">
                Employment Status
              </dt>
              <dd className="mt-1">
                <StatusBadge
                  variant={
                    EMPLOYMENT_STATUS_VARIANTS[employee.employmentStatus] ||
                    'neutral'
                  }
                >
                  {EMPLOYMENT_STATUS_LABELS[employee.employmentStatus] ||
                    employee.employmentStatus}
                </StatusBadge>
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">
                Reporting Manager
              </dt>
              <dd className="mt-1 text-sm text-slate-800">
                {employee.reportingManager?.fullName || 'None assigned'}
              </dd>
            </div>
          </dl>
        )}

        <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
          <span>
            Role assignments, account activation, work email, department, and
            designation are restricted and can only be updated by authorized
            Admin or HR administrators.
          </span>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Section A: Permitted Personal Profile Form */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <UserCircle className="h-5 w-5 text-brand-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Profile Settings
            </h2>
          </div>

          {profileError && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{profileError}</span>
            </div>
          )}

          {profileSuccess && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{profileSuccess}</span>
            </div>
          )}

          <form onSubmit={handleProfileSubmit} noValidate className="space-y-4">
            {employee ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="settings-first-name"
                      className="block text-xs font-medium text-slate-700"
                    >
                      First Name
                    </label>
                    <input
                      id="settings-first-name"
                      type="text"
                      value={profileForm.firstName}
                      onChange={handleProfileChange('firstName')}
                      maxLength={60}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="settings-last-name"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Last Name
                    </label>
                    <input
                      id="settings-last-name"
                      type="text"
                      value={profileForm.lastName}
                      onChange={handleProfileChange('lastName')}
                      maxLength={60}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="settings-phone"
                      className="flex items-center gap-1 text-xs font-medium text-slate-700"
                    >
                      <Phone className="h-3.5 w-3.5 text-slate-400" /> Phone
                    </label>
                    <input
                      id="settings-phone"
                      type="text"
                      value={profileForm.phone}
                      onChange={handleProfileChange('phone')}
                      maxLength={30}
                      placeholder="+91-9800000000"
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="settings-profile-image"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Profile Image URL
                    </label>
                    <input
                      id="settings-profile-image"
                      type="url"
                      value={profileForm.profileImage}
                      onChange={handleProfileChange('profileImage')}
                      maxLength={500}
                      placeholder="https://example.com/avatar.png"
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    />
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-3">
                  <p className="mb-2.5 flex items-center gap-1 text-xs font-medium text-slate-700">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" /> Contact
                    Address
                  </p>
                  <div className="space-y-3">
                    <div>
                      <label
                        htmlFor="settings-street"
                        className="block text-xs text-slate-600"
                      >
                        Street
                      </label>
                      <input
                        id="settings-street"
                        type="text"
                        value={profileForm.street}
                        onChange={handleProfileChange('street')}
                        maxLength={150}
                        className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="settings-city"
                          className="block text-xs text-slate-600"
                        >
                          City
                        </label>
                        <input
                          id="settings-city"
                          type="text"
                          value={profileForm.city}
                          onChange={handleProfileChange('city')}
                          maxLength={80}
                          className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="settings-state"
                          className="block text-xs text-slate-600"
                        >
                          State
                        </label>
                        <input
                          id="settings-state"
                          type="text"
                          value={profileForm.state}
                          onChange={handleProfileChange('state')}
                          maxLength={80}
                          className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                        />
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="settings-country"
                          className="block text-xs text-slate-600"
                        >
                          Country
                        </label>
                        <input
                          id="settings-country"
                          type="text"
                          value={profileForm.country}
                          onChange={handleProfileChange('country')}
                          maxLength={80}
                          className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="settings-postal"
                          className="block text-xs text-slate-600"
                        >
                          Postal Code
                        </label>
                        <input
                          id="settings-postal"
                          type="text"
                          value={profileForm.postalCode}
                          onChange={handleProfileChange('postalCode')}
                          maxLength={20}
                          className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div>
                <label
                  htmlFor="settings-full-name"
                  className="block text-xs font-medium text-slate-700"
                >
                  Full Name
                </label>
                <input
                  id="settings-full-name"
                  type="text"
                  value={profileForm.name}
                  onChange={handleProfileChange('name')}
                  maxLength={100}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:opacity-60"
            >
              {savingProfile ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving Profile...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Save Profile
                </>
              )}
            </button>
          </form>
        </section>

        {/* Section B: Password Management Form */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-brand-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Password Management
            </h2>
          </div>

          <p className="mb-4 text-xs text-slate-500">
            Updating your password rotates your current session token and
            automatically revokes all previously issued tokens across other
            devices.
          </p>

          {passwordError && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{passwordError}</span>
            </div>
          )}

          {passwordSuccess && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{passwordSuccess}</span>
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="current-password"
                className="block text-xs font-medium text-slate-700"
              >
                Current Password
              </label>
              <div className="relative mt-1">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="current-password"
                  type={showPasswords.current ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={passwordForm.currentPassword}
                  onChange={handlePasswordChange('currentPassword')}
                  className="block w-full rounded-lg border border-slate-300 py-2 pl-9 pr-9 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
                <button
                  type="button"
                  onClick={() =>
                    setShowPasswords((p) => ({ ...p, current: !p.current }))
                  }
                  aria-label={
                    showPasswords.current
                      ? 'Hide current password'
                      : 'Show current password'
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPasswords.current ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="new-password"
                className="block text-xs font-medium text-slate-700"
              >
                New Password
              </label>
              <div className="relative mt-1">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="new-password"
                  type={showPasswords.next ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={passwordForm.newPassword}
                  onChange={handlePasswordChange('newPassword')}
                  placeholder="Minimum 8 characters"
                  className="block w-full rounded-lg border border-slate-300 py-2 pl-9 pr-9 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
                <button
                  type="button"
                  onClick={() =>
                    setShowPasswords((p) => ({ ...p, next: !p.next }))
                  }
                  aria-label={
                    showPasswords.next
                      ? 'Hide new password'
                      : 'Show new password'
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPasswords.next ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="confirm-password"
                className="block text-xs font-medium text-slate-700"
              >
                Confirm New Password
              </label>
              <div className="relative mt-1">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="confirm-password"
                  type={showPasswords.confirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={passwordForm.confirmPassword}
                  onChange={handlePasswordChange('confirmPassword')}
                  className="block w-full rounded-lg border border-slate-300 py-2 pl-9 pr-9 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
                <button
                  type="button"
                  onClick={() =>
                    setShowPasswords((p) => ({ ...p, confirm: !p.confirm }))
                  }
                  aria-label={
                    showPasswords.confirm
                      ? 'Hide confirm password'
                      : 'Show confirm password'
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPasswords.confirm ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2 disabled:opacity-60"
            >
              {savingPassword ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Updating Password...
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" />
                  Update Password
                </>
              )}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
