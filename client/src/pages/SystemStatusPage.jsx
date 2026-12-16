import { useEffect, useState, useCallback } from 'react';
import {
  Activity,
  Clock,
  Database,
  Layers,
  RefreshCw,
  ShieldCheck,
  Users,
  FolderKanban,
} from 'lucide-react';
import StatusBadge from '../components/common/StatusBadge';
import { fetchHealthStatus } from '../services/healthService';

export default function SystemStatusPage() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchHealthStatus();
      setHealth(result.data);
    } catch (err) {
      setError(err.message || 'Unable to reach WorkBoard API');
      setHealth(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  const dbConnected = health?.database?.status === 'connected';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-slate-900">
                WorkBoard
              </h1>
              <p className="text-xs text-slate-500">
                People. Projects. Productivity.
              </p>
            </div>
          </div>

          <StatusBadge variant="brand">Phase 2 Foundation</StatusBadge>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-6 py-10">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Platform Runtime & Connectivity
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Verifying frontend build, Express API gateway, company timezone
                configuration, and MongoDB Atlas connectivity.
              </p>
            </div>

            <button
              type="button"
              onClick={loadHealth}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
              />
              Refresh Status
            </button>
          </div>

          {error && (
            <div className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              Backend API unreachable: {error}
            </div>
          )}

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>API Server</span>
                <Activity className="h-4 w-4 text-slate-400" />
              </div>
              <div className="mt-3">
                {loading ? (
                  <span className="text-sm text-slate-400">Checking...</span>
                ) : health ? (
                  <StatusBadge
                    variant={health.status === 'ok' ? 'success' : 'warning'}
                  >
                    {health.status === 'ok' ? 'Healthy' : 'Degraded'}
                  </StatusBadge>
                ) : (
                  <StatusBadge variant="danger">Offline</StatusBadge>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>MongoDB Atlas</span>
                <Database className="h-4 w-4 text-slate-400" />
              </div>
              <div className="mt-3">
                {loading ? (
                  <span className="text-sm text-slate-400">Checking...</span>
                ) : (
                  <StatusBadge variant={dbConnected ? 'success' : 'warning'}>
                    {health?.database?.status || 'Unknown'}
                  </StatusBadge>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Company Timezone</span>
                <Clock className="h-4 w-4 text-slate-400" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-900">
                {health?.companyTimezone || 'Asia/Kolkata'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Late cutoff: {health?.attendanceLateCutoff || '09:30'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Security Layer</span>
                <ShieldCheck className="h-4 w-4 text-slate-400" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-900">
                Helmet · CORS · Rate Limit
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                NoSQL Sanitizer Active
              </p>
            </div>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2.5">
              <Users className="h-5 w-5 text-brand-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Solution A – WorkEase
              </h3>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Employee directory, departments, timezone-aware attendance
              check-in/out, and reporting-line leave approvals.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2.5">
              <FolderKanban className="h-5 w-5 text-brand-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Solution B – TeamBoard
              </h3>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Projects, team memberships, availability-aware task assignment,
              Kanban workflow, and unified analytics.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
