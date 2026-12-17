import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Layers,
  Lock,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import StatusBadge from '../common/StatusBadge';
import NotificationBell from './NotificationBell';
import {
  NAV_SECTIONS,
  ROLE_BADGE_VARIANTS,
  ROLE_LABELS,
  ROUTE_TITLES,
} from '../../utils/navigationConfig';

export default function AppLayout() {
  const { user, logout, isSubmitting } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const visibleSections = useMemo(() => {
    if (!user?.role) return [];
    return NAV_SECTIONS.map((section) => ({
      ...section,
      items: section.items.filter((item) =>
        item.allowedRoles.includes(user.role)
      ),
    })).filter((section) => section.items.length > 0);
  }, [user?.role]);

  const pageTitle =
    ROUTE_TITLES[location.pathname] ||
    (location.pathname.startsWith('/employees/')
      ? 'Employee Profile'
      : location.pathname.startsWith('/departments/')
      ? 'Department Details'
      : location.pathname.startsWith('/projects/')
      ? 'Project Details'
      : 'WorkBoard');

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const requiresPasswordChange = Boolean(user?.mustChangePassword);

  const renderNavLinks = (collapsed) => (
    <nav aria-label="Primary Navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {visibleSections.map((section) => (
        <div key={section.title}>
          {!collapsed && (
            <p className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wider text-slate-400">
              {section.title}
            </p>
          )}
          <div className="space-y-0.5">
            {section.items.map((item) => {
              const Icon = item.icon;
              if (requiresPasswordChange && item.path !== '/settings') {
                return (
                  <span
                    key={item.path}
                    aria-disabled="true"
                    title="Update your temporary password in Account Settings to unlock"
                    className={`flex cursor-not-allowed items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-400 opacity-60 ${
                      collapsed ? 'justify-center' : ''
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!collapsed && (
                      <span className="flex flex-1 items-center justify-between gap-2">
                        <span>{item.label}</span>
                        <Lock className="h-3 w-3 shrink-0" />
                      </span>
                    )}
                  </span>
                );
              }
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/projects'}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-brand-500/30 ${
                      isActive
                        ? 'bg-brand-50 text-brand-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    } ${collapsed ? 'justify-center' : ''}`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span>{item.label}</span>}
                </NavLink>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden border-r border-slate-200 bg-white lg:flex lg:flex-col ${
          isCollapsed ? 'w-16' : 'w-64'
        } transition-all duration-150`}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-3">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white">
              <Layers className="h-4 w-4" />
            </div>
            {!isCollapsed && (
              <span className="truncate text-sm font-semibold tracking-tight text-slate-900">
                WORKBOARD
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!isCollapsed}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
          >
            {isCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        {renderNavLinks(isCollapsed)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            aria-label="Mobile Navigation"
            className="relative z-50 flex w-64 flex-col border-r border-slate-200 bg-white"
          >
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
                  <Layers className="h-4 w-4" />
                </div>
                <span className="text-sm font-semibold tracking-tight text-slate-900">
                  WORKBOARD
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(false)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500/30 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-400 sm:inline">WorkBoard</span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <span className="truncate font-semibold text-slate-900">
                {pageTitle}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            <NotificationBell userId={user?.id} />
            <div className="hidden text-right sm:block">
              <p className="text-xs font-medium text-slate-900">{user?.name}</p>
              <p className="text-[11px] text-slate-500">{user?.email}</p>
            </div>
            <StatusBadge
              variant={ROLE_BADGE_VARIANTS[user?.role] || 'neutral'}
            >
              {ROLE_LABELS[user?.role] || user?.role}
            </StatusBadge>
            <button
              type="button"
              onClick={handleLogout}
              disabled={isSubmitting}
              aria-label="Sign out"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-500/30 disabled:opacity-50 sm:px-3"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
