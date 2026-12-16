import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/layout/ProtectedRoute';
import RoleRoute from './components/layout/RoleRoute';
import AppLayout from './components/layout/AppLayout';
import LoginPage from './pages/LoginPage';
import SystemStatusPage from './pages/SystemStatusPage';
import DashboardPage from './pages/DashboardPage';
import UsersPage from './pages/UsersPage';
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
                <Route
                  path="/projects"
                  element={
                    <ModulePlaceholderPage
                      title="All Projects"
                      phase="Phase 6"
                      description="Company-wide and managed project creation, deadlines, and team assignments."
                    />
                  }
                />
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

              <Route
                path="/employees"
                element={
                  <ModulePlaceholderPage
                    title="Employee Directory"
                    phase="Phase 4"
                    description="Employee directory, reporting hierarchy, and availability overview."
                  />
                }
              />
              <Route
                path="/departments"
                element={
                  <ModulePlaceholderPage
                    title="Departments"
                    phase="Phase 4"
                    description="Department management, department heads, and team groupings."
                  />
                }
              />
              <Route
                path="/attendance"
                element={
                  <ModulePlaceholderPage
                    title="Attendance"
                    phase="Phase 5"
                    description="Company-timezone check-in/out (Asia/Kolkata) and attendance logs."
                  />
                }
              />
              <Route
                path="/leaves"
                element={
                  <ModulePlaceholderPage
                    title="Leave Management"
                    phase="Phase 5"
                    description="Leave applications, overlap prevention, and HR/Manager approvals."
                  />
                }
              />
              <Route
                path="/projects/my"
                element={
                  <ModulePlaceholderPage
                    title="My Projects"
                    phase="Phase 6"
                    description="Projects where you are a manager or active team member."
                  />
                }
              />
              <Route
                path="/tasks"
                element={
                  <ModulePlaceholderPage
                    title="Tasks"
                    phase="Phase 7"
                    description="Project task list with availability-aware assignments and workload tracking."
                  />
                }
              />
              <Route
                path="/kanban"
                element={
                  <ModulePlaceholderPage
                    title="Kanban Board"
                    phase="Phase 7"
                    description="Interactive task board enforcing role-based status transitions."
                  />
                }
              />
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
