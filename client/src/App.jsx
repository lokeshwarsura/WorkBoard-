import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/layout/ProtectedRoute';
import RoleRoute from './components/layout/RoleRoute';
import AppLayout from './components/layout/AppLayout';
import LoginPage from './pages/LoginPage';
import SystemStatusPage from './pages/SystemStatusPage';
import DashboardPage from './pages/DashboardPage';
import UsersPage from './pages/UsersPage';
import EmployeesPage from './pages/EmployeesPage';
import EmployeeDetailPage from './pages/EmployeeDetailPage';
import DepartmentsPage from './pages/DepartmentsPage';
import DepartmentDetailPage from './pages/DepartmentDetailPage';
import AttendancePage from './pages/AttendancePage';
import LeavesPage from './pages/LeavesPage';
import ProjectsPage from './pages/ProjectsPage';
import ProjectDetailPage from './pages/ProjectDetailPage';
import TasksPage from './pages/TasksPage';
import KanbanPage from './pages/KanbanPage';
import ProfilePage from './pages/ProfilePage';
import UnauthorizedPage from './pages/UnauthorizedPage';
import ModulePlaceholderPage from './pages/ModulePlaceholderPage';
import { ROLES } from './utils/navigationConfig';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/status" element={<SystemStatusPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/unauthorized" element={<UnauthorizedPage />} />

              <Route
                element={<RoleRoute allowedRoles={[ROLES.ADMIN, ROLES.HR]} />}
              >
                <Route path="/users" element={<UsersPage />} />
              </Route>

              <Route
                element={
                  <RoleRoute
                    allowedRoles={[ROLES.ADMIN, ROLES.HR, ROLES.MANAGER]}
                  />
                }
              >
                <Route path="/projects" element={<ProjectsPage myOnly={false} />} />
                <Route
                  path="/reports"
                  element={
                    <ModulePlaceholderPage
                      title="Analytics & Reports"
                      phase="Phase 8"
                      description="Unified workforce, attendance, leave, project progress, and workload analytics."
                    />
                  }
                />
              </Route>

              <Route path="/employees" element={<EmployeesPage />} />
              <Route path="/employees/:id" element={<EmployeeDetailPage />} />
              <Route path="/departments" element={<DepartmentsPage />} />
              <Route path="/departments/:id" element={<DepartmentDetailPage />} />
              <Route path="/attendance" element={<AttendancePage />} />
              <Route path="/leaves" element={<LeavesPage />} />
              <Route path="/projects/my" element={<ProjectsPage myOnly />} />
              <Route path="/projects/:id" element={<ProjectDetailPage />} />
              <Route path="/tasks" element={<TasksPage />} />
              <Route path="/kanban" element={<KanbanPage />} />
              <Route
                path="/settings"
                element={
                  <ModulePlaceholderPage
                    title="Account Settings"
                    phase="Phase 4+"
                    description="Security preferences and account configuration."
                  />
                }
              />
            </Route>
          </Route>

          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
