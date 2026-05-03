import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';

// Pages
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import UnauthorizedPage from './pages/UnauthorizedPage';
import AcademicSessionsPage from './pages/AcademicSessionsPage';
import ClassesPage from './pages/ClassesPage';
import StudentsPage from './pages/StudentsPage';
import StudentPromotionPage from './pages/StudentPromotionPage';
import StaffPage from './pages/StaffPage';
import FeesPage from './pages/FeesPage';
import AttendancePage from './pages/AttendancePage';
import AttendanceLowAlertsPage from './pages/AttendanceLowAlertsPage';
import StaffAttendancePage from './pages/StaffAttendancePage';
import CommunicationPage from './pages/CommunicationPage';
import ProfilePage from './pages/ProfilePage';
import SuperAdminDashboardPage from './pages/SuperAdminDashboardPage';
import SuperAdminSchoolsPage from './pages/SuperAdminSchoolsPage';
import SuperAdminSubscriptionsPage from './pages/SuperAdminSubscriptionsPage';
import SuperAdminSubscriptionPaymentsPage from './pages/SuperAdminSubscriptionPaymentsPage';
import SuperAdminAnalyticsPage from './pages/SuperAdminAnalyticsPage';
import SuperAdminExpensesPage from './pages/SuperAdminExpensesPage';
import SuperAdminHangfirePage from './pages/SuperAdminHangfirePage';
import TeacherDashboardPage from './pages/TeacherDashboardPage';
import TeacherClassesPage from './pages/TeacherClassesPage';
import StudentDashboardPage from './pages/StudentDashboardPage';
import FeePaymentsPage from './pages/FeePaymentsPage';
import ClassFeeStructurePage from './pages/ClassFeeStructurePage';
import AssignFeesToStudentsPage from './pages/AssignFeesToStudentsPage';
import ManageStudentFeesPage from './pages/ManageStudentFeesPage';
import FeePendingByClassPage from './pages/FeePendingByClassPage';
import SectionsPage from './pages/SectionsPage';
import TimetablePage from './pages/TimetablePage';
import SubjectsPage from './pages/SubjectsPage';
import PayrollPage from './pages/PayrollPage';
import StudentProfilePage from './pages/StudentProfilePage';
import StaffProfilePage from './pages/StaffProfilePage';
import MyLeavesPage from './pages/MyLeavesPage';
import AdminLeaveRequestsPage from './pages/AdminLeaveRequestsPage';
import AdminAccessPage from './pages/AdminAccessPage';
import MyAttendancePage from './pages/MyAttendancePage';

/** School admins use Leave Requests, not personal "My Leaves". */
function RedirectSchoolAdminFromMyLeaves({ children }) {
  const { user } = useAuth();
  if (user?.role === 'SchoolAdmin') {
    return <Navigate to="/leave-requests" replace />;
  }
  return children;
}

function App() {
  const { isAuthenticated, loading, user } = useAuth();

  const getDefaultRoute = () => {
    const role = user?.role;
    if (role === 'SuperAdmin') return '/superadmin/dashboard';
    if (role === 'SchoolAdmin') return '/dashboard';
    if (role === 'Teacher') return '/teacher/dashboard';
    if (role === 'Student') return '/student/dashboard';
    if (role === 'Staff') return '/staff/my-attendance';
    return '/dashboard';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        {/* Public Routes */}
        <Route
          path="/login"
          element={isAuthenticated ? <Navigate to={getDefaultRoute()} replace /> : <LoginPage />}
        />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />

        {/* Protected Routes - Dashboard (SchoolAdmin only) */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute requiredRole="SchoolAdmin">
              <DashboardPage />
            </ProtectedRoute>
          }
        />

        {/* Profile */}
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />

        {/* Protected Routes - Academic (Staff/Teacher with View or Manage can access) */}
        <Route
          path="/academics/sessions"
          element={
            <ProtectedRoute requiredPermission={['Academic.Sessions.View', 'Academic.Sessions.Manage']}>
              <AcademicSessionsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/academics/classes"
          element={
            <ProtectedRoute
              requiredPermission={[
                'Academic.Classes.View',
                'Academic.Classes.Manage',
                'Academic.ClassesSections.ManageAll',
                'Academic.Sections.View',
                'Academic.Sections.Manage',
              ]}
            >
              <ClassesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/academics/Sections"
          element={
            <ProtectedRoute requiredPermission={['Academic.Sections.View', 'Academic.Sections.Manage', 'Academic.ClassesSections.ManageAll']}>
              <SectionsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/academics/sections"
          element={
            <ProtectedRoute requiredPermission={['Academic.Sections.View', 'Academic.Sections.Manage', 'Academic.ClassesSections.ManageAll']}>
              <SectionsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/subjects"
          element={
            <ProtectedRoute requiredPermission="Staff.Manage">
              <SubjectsPage />
            </ProtectedRoute>
          }
        />

        {/* Protected Routes - Students */}
        <Route
          path="/students"
          element={
            <ProtectedRoute
              requiredPermission={[
                'Reporting.Students.View',
                'Student.View',
                'Student.View.All',
                'Student.Manage',
                'Student.Admit',
                'Student.Promote',
                'Student.Promote.All',
              ]}
            >
              <StudentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/students/promote"
          element={
            <ProtectedRoute
              requiredPermission={['Student.Promote', 'Student.Promote.All', 'Student.Manage']}
            >
              <StudentPromotionPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/students/profile/:id"
          element={
            <ProtectedRoute requiredPermission="Reporting.Students.View">
              <StudentProfilePage />
            </ProtectedRoute>
          }
        />

        {/* Protected Routes - Staff */}
        <Route
          path="/staff"
          element={
            <ProtectedRoute requiredPermission="Staff.Manage">
              <StaffPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/staff/profile/:id"
          element={
            <ProtectedRoute requiredPermission="Staff.Manage">
              <StaffProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/staff/leaves"
          element={
            <ProtectedRoute requiredPermission="Leave.ViewOwn">
              <MyLeavesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/leaves"
          element={
            <ProtectedRoute requiredPermission="Leave.ViewOwn">
              <RedirectSchoolAdminFromMyLeaves>
                <MyLeavesPage />
              </RedirectSchoolAdminFromMyLeaves>
            </ProtectedRoute>
          }
        />

        <Route
          path="/payroll"
          element={
            <ProtectedRoute requiredPermission={['Payroll.View', 'Payroll.View.All', 'Reporting.Staff.Payroll', 'Payroll.Generate', 'Payroll.Generate.All', 'Payroll.Pay', 'Payroll.Pay.All', 'Payroll.History.View', 'Payroll.History.View.All']}>
              <PayrollPage />
            </ProtectedRoute>
          }
        />

        {/* Protected Routes - Fees */}
        <Route
          path="/fees"
          element={
            <ProtectedRoute requiredPermission={['Fees.Manage', 'Fees.Manage.All']}>
              <FeesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/fees/structure"
          element={
            <ProtectedRoute requiredPermission={['Fees.Manage', 'Fees.Manage.All']}>
              <ClassFeeStructurePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/fees/assign"
          element={
            <ProtectedRoute requiredPermission={['Fees.Manage', 'Fees.Manage.All']}>
              <AssignFeesToStudentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/fees/students/manage"
          element={
            <ProtectedRoute requiredPermission={['Fees.View', 'Fees.View.All', 'Fees.Manage', 'Fees.Manage.All']}>
              <ManageStudentFeesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/fees/pending-by-class"
          element={
            <ProtectedRoute
              requiredPermission={[
                'Fees.View',
                'Fees.View.All',
                'Fees.Manage',
                'Fees.Manage.All',
                'Fees.Payments',
                'Fees.Payments.All',
              ]}
            >
              <FeePendingByClassPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/fees/payments"
          element={
            <ProtectedRoute requiredPermission={['Fees.Manage', 'Fees.Manage.All', 'Fees.Payments', 'Fees.Payments.All']}>
              <FeePaymentsPage />
            </ProtectedRoute>
          }
        />

        {/* Attendance */}
        <Route
          path="/attendance"
          element={
            <ProtectedRoute requiredPermission="Attendance.Student.Manage">
              <AttendancePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/staff/attendance"
          element={
            <ProtectedRoute requiredPermission="Attendance.Staff.Manage">
              <StaffAttendancePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/attendance/low-attendance-alerts"
          element={
            <ProtectedRoute
              requiredPermission={['Attendance.Student.Manage', 'Attendance.Staff.Manage']}
            >
              <AttendanceLowAlertsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/staff/my-attendance"
          element={
            <ProtectedRoute requiredRole="Staff">
              <MyAttendancePage />
            </ProtectedRoute>
          }
        />

        {/* Timetable */}
        <Route
          path="/timetable"
          element={
            <ProtectedRoute requiredPermission={['Timetable.View', 'Timetable.Manage']}>
              <TimetablePage />
            </ProtectedRoute>
          }
        />

        {/* Communication */}
        <Route
          path="/communication"
          element={
            <ProtectedRoute requiredPermission={['Communication.Announcements.View', 'Communication.Announcements.Manage']}>
              <CommunicationPage />
            </ProtectedRoute>
          }
        />

        {/* SuperAdmin Routes */}
        <Route
          path="/superadmin/dashboard"
          element={
            <ProtectedRoute requiredRole="SuperAdmin">
              <SuperAdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/superadmin/schools"
          element={
            <ProtectedRoute requiredRole="SuperAdmin">
              <SuperAdminSchoolsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/superadmin/subscriptions"
          element={
            <ProtectedRoute requiredRole="SuperAdmin">
              <SuperAdminSubscriptionsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/superadmin/subscription-payments"
          element={
            <ProtectedRoute requiredRole="SuperAdmin">
              <SuperAdminSubscriptionPaymentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/superadmin/analytics"
          element={
            <ProtectedRoute requiredRole="SuperAdmin">
              <SuperAdminAnalyticsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/superadmin/expenses"
          element={
            <ProtectedRoute requiredRole="SuperAdmin">
              <SuperAdminExpensesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/superadmin/hangfire"
          element={
            <ProtectedRoute requiredRole="SuperAdmin">
              <SuperAdminHangfirePage />
            </ProtectedRoute>
          }
        />

        {/* Leave requests (admin) */}
        <Route
          path="/leave-requests"
          element={
            <ProtectedRoute requiredPermission={user?.role === 'SchoolAdmin' ? 'Staff.Manage' : ['Leave.Approve', 'Leave.Approve.All', 'Leave.View.All']}>
              <AdminLeaveRequestsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/permissions"
          element={
            <ProtectedRoute requiredRole="SchoolAdmin" requiredPermission="Staff.Manage">
              <AdminAccessPage />
            </ProtectedRoute>
          }
        />

        {/* Teacher Routes */}
        <Route
          path="/teacher/dashboard"
          element={
            <ProtectedRoute requiredRole="Teacher">
              <TeacherDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher/classes"
          element={
            <ProtectedRoute requiredRole="Teacher">
              <TeacherClassesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher/attendance"
          element={
            <ProtectedRoute requiredRole="Teacher" requiredPermission="Attendance.Student.Manage">
              <AttendancePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher/my-attendance"
          element={
            <ProtectedRoute requiredRole="Teacher">
              <MyAttendancePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher/leaves"
          element={
            <ProtectedRoute requiredRole="Teacher" requiredPermission="Leave.ViewOwn">
              <MyLeavesPage />
            </ProtectedRoute>
          }
        />

        {/* Student Routes */}
        <Route
          path="/student/dashboard"
          element={
            <ProtectedRoute requiredRole="Student">
              <StudentDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/fees"
          element={
            <ProtectedRoute requiredRole="Student">
              <div className="p-8">
                <h1 className="text-2xl font-bold">My Fees</h1>
                <p className="text-muted-foreground mt-2">Coming soon...</p>
              </div>
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/attendance"
          element={
            <ProtectedRoute requiredRole="Student">
              <MyAttendancePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/announcements"
          element={
            <ProtectedRoute requiredRole="Student">
              <CommunicationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/leaves"
          element={
            <ProtectedRoute requiredRole="Student" requiredPermission="Leave.ViewOwn">
              <MyLeavesPage />
            </ProtectedRoute>
          }
        />

        {/* Default redirect */}
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
