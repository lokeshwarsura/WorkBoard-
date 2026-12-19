import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  FolderKanban,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import useDebounce from '../hooks/useDebounce';
import {
  deleteProjectRequest,
  listMyProjectsRequest,
  listProjectsRequest,
} from '../services/projectService';
import { listDepartmentsRequest } from '../services/departmentService';
import { listEmployeesRequest } from '../services/employeeService';
import StatusBadge from '../components/common/StatusBadge';
import ConfirmModal from '../components/common/ConfirmModal';
import ProjectFormModal from '../components/projects/ProjectFormModal';
import { ROLES } from '../utils/navigationConfig';
import {
  formatUtcDate,
  PRIORITY_LABELS,
  PRIORITY_VARIANTS,
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_VARIANTS,
} from '../utils/workforceFormatters';

export default function ProjectsPage({ myOnly = false }) {
  const { user } = useAuth();
  const canCreateProject = [ROLES.ADMIN, ROLES.MANAGER].includes(user?.role);

  const [projects, setProjects] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');

  const [departments, setDepartments] = useState([]);
  const [employees, setEmployees] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const employeesLoadedRef = useRef(false);

  useEffect(() => {
    listDepartmentsRequest({ limit: 100 })
      .then((res) => setDepartments(res.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!createOpen || user?.role !== ROLES.ADMIN || employeesLoadedRef.current) {
      return;
    }
    employeesLoadedRef.current = true;
    listEmployeesRequest({ limit: 100 })
      .then((res) => setEmployees(res.data || []))
      .catch(() => {
        employeesLoadedRef.current = false;
      });
  }, [createOpen, user?.role]);

  const filterKey = `${debouncedSearch}|${statusFilter}|${priorityFilter}|${departmentFilter}|${myOnly}`;
  const prevFilterKeyRef = useRef(filterKey);

  const loadProjects = useCallback(
    async (targetPage = page) => {
      setLoading(true);
      setError('');
      try {
        const params = {
          page: targetPage,
          limit: 9,
          search: debouncedSearch.trim() || undefined,
          status: statusFilter || undefined,
          priority: priorityFilter || undefined,
          department: departmentFilter || undefined,
        };
        const res = myOnly
          ? await listMyProjectsRequest(params)
          : await listProjectsRequest(params);
        setProjects(res.data || []);
        setMeta(res.meta || { page: 1, totalPages: 1, total: 0 });
      } catch (err) {
        setError(err.message || 'Failed to load projects');
      } finally {
        setLoading(false);
      }
    },
    [
      debouncedSearch,
      departmentFilter,
      myOnly,
      page,
      priorityFilter,
      statusFilter,
    ]
  );

  useEffect(() => {
    if (prevFilterKeyRef.current !== filterKey) {
      prevFilterKeyRef.current = filterKey;
      if (page !== 1) {
        setPage(1);
        return;
      }
    }
    loadProjects(page);
  }, [filterKey, loadProjects, page]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    setNotice('');
    try {
      await deleteProjectRequest(deleteTarget.id);
      setNotice(`Project "${deleteTarget.name}" deleted successfully.`);
      setDeleteTarget(null);
      await loadProjects(page);
    } catch (err) {
      setError(err.message || 'Failed to delete project');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleClearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setPriorityFilter('');
    setDepartmentFilter('');
  };

  const hasFilters =
    search || statusFilter || priorityFilter || departmentFilter;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            {myOnly ? 'My Projects' : 'Projects Directory'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {myOnly
              ? 'Projects where you serve as owner or active team member.'
              : 'Track project timelines, active members, task progress, and lifecycle status.'}
          </p>
        </div>

        {canCreateProject && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            New Project
          </button>
        )}
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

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
            onClick={() => loadProjects(page)}
            className="text-xs font-medium underline hover:no-underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or code..."
              aria-label="Search projects"
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <select
            aria-label="Filter by project status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">All Statuses</option>
            <option value="planning">Planning</option>
            <option value="active">Active</option>
            <option value="on_hold">On Hold</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select
            aria-label="Filter by project priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">All Priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>

          <select
            aria-label="Filter by department"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.code})
              </option>
            ))}
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Project Grid */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          <span>Loading projects...</span>
        </div>
      ) : projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
            <FolderKanban className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-slate-900">
            No projects found
          </h3>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            {hasFilters
              ? 'Adjust your filters or search terms.'
              : canCreateProject
              ? 'Create your first project to organize team members and tasks.'
              : 'You have not been added to any active projects yet.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((proj) => {
            const canDelete =
              user?.role === ROLES.ADMIN ||
              (user?.role === ROLES.MANAGER &&
                user?.employee &&
                proj.owner?.id === String(user.employee));

            return (
              <div
                key={proj.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-200"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-xs font-semibold tracking-wide text-indigo-600">
                        {proj.projectCode}
                      </span>
                      <Link
                        to={`/projects/${proj.id}`}
                        className="mt-0.5 block truncate text-base font-semibold text-slate-900 hover:text-indigo-600"
                      >
                        {proj.name}
                      </Link>
                    </div>
                    <StatusBadge
                      variant={
                        PROJECT_STATUS_VARIANTS[proj.status] || 'neutral'
                      }
                    >
                      {PROJECT_STATUS_LABELS[proj.status] || proj.status}
                    </StatusBadge>
                  </div>

                  <p className="mt-2 line-clamp-2 text-xs text-slate-500">
                    {proj.description || 'No project description provided.'}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                    <StatusBadge
                      variant={PRIORITY_VARIANTS[proj.priority] || 'neutral'}
                    >
                      {PRIORITY_LABELS[proj.priority] || proj.priority}
                    </StatusBadge>
                    {proj.department?.name && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                        {proj.department.name}
                      </span>
                    )}
                  </div>

                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>Progress</span>
                      <span className="font-semibold text-slate-900">
                        {proj.progress}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-indigo-600 transition-all"
                        style={{ width: `${proj.progress}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {proj.memberCount || 0}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatUtcDate(proj.endDate)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/projects/${proj.id}`}
                      className="font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      Open →
                    </Link>
                    {canDelete && (
                      <button
                        type="button"
                        aria-label={`Delete ${proj.name}`}
                        onClick={() => setDeleteTarget(proj)}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {meta.total > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Showing page <strong>{meta.page}</strong> of{' '}
            <strong>{meta.totalPages}</strong> ({meta.total} projects)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={meta.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={meta.page >= meta.totalPages}
              onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}

      <ProjectFormModal
        isOpen={createOpen}
        mode="create"
        departments={departments}
        employees={employees}
        currentUser={user}
        onClose={() => setCreateOpen(false)}
        onSuccess={(created) => {
          setCreateOpen(false);
          setNotice(`Project "${created.name}" created successfully.`);
          loadProjects(1);
        }}
      />

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Project"
        message={
          deleteTarget
            ? `Delete project "${deleteTarget.name}" (${deleteTarget.projectCode})? Only projects with zero tasks can be deleted.`
            : ''
        }
        confirmLabel="Delete Project"
        confirmVariant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
