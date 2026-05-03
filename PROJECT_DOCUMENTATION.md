# SclmngFrontend – Project Documentation

**Document version:** Fresh (as of current codebase)  
**Project:** SkoolManage – School Management Frontend  
**Stack:** React 19, React Router 7, TanStack Query, Axios, Tailwind CSS, Radix UI, React Hook Form + Zod

---

## 1. Overview

This is the frontend application for **SkoolManage**, a school management SaaS. It supports multiple roles (SuperAdmin, SchoolAdmin, Teacher, Student, Staff) with permission-based routing, JWT auth with refresh, and modules for academics, students, staff, fees, attendance, timetable, payroll, leaves, and communication.

---

## 2. Tech Stack

| Category | Technology |
|----------|------------|
| Framework | React 19 (Create React App + CRACO) |
| Routing | React Router DOM v7 |
| Data fetching | TanStack React Query v5 |
| HTTP client | Axios |
| Forms & validation | React Hook Form, Zod, @hookform/resolvers |
| UI | Tailwind CSS, Radix UI primitives, Lucide React, shadcn/ui-style components |
| Auth | JWT (access + refresh), jwt-decode |
| Notifications | Sonner (toast) |
| Build | CRACO, react-scripts |

---

## 3. Project Structure (src)

```
src/
├── App.js                 # Route definitions, protected/public split
├── index.js               # Entry: QueryClient, ThemeProvider, AuthProvider, Toaster
├── index.css              # Global styles
├── context/
│   ├── AuthContext.js     # Auth state, login/logout, permissions, token expiry
│   └── ThemeProvider.js   # Theme (light/dark) context
├── lib/
│   ├── api.js             # Axios client, interceptors, all API modules
│   ├── permissions.js     # Permission categories, keys, teacher/staff defaults
│   └── utils.js           # cn(), getInitials(), getApiErrorMessage(), etc.
├── hooks/
│   └── use-toast.js       # Toast hook (if used)
├── components/
│   ├── AppLayout.js       # Sidebar, nav by role, theme toggle, announcements, logout
│   ├── ProtectedRoute.js  # Auth + role/permission guard
│   ├── PermissionGuard.js # Permission-based UI guard
│   ├── PageHeader.js      # Page title/actions
│   ├── StatsCard.js       # Dashboard stat cards
│   ├── ConfirmDialog.jsx  # Reusable confirm dialog
│   └── ui/                # Radix-based UI primitives (button, card, dialog, table, etc.)
└── pages/                 # Route-level pages (see Routes below)
```

---

## 4. Authentication & Authorization

### 4.1 Auth flow

- **Login:** `authApi.login(credentials)` → backend returns `accessToken`, `refreshToken`, `role`, `permissions`.
- **Storage:** `access_token`, `refresh_token`, `role`, `permissions` in `localStorage`.
- **Token refresh:** Axios response interceptor on 401 calls `/auth/refresh` with `refreshToken`, then retries original request; on refresh failure clears storage and redirects to `/login`.
- **Expiry:** `AuthContext` uses `decodeToken(accessToken).exp` to schedule a client-side logout when the access token expires.

### 4.2 AuthContext API

- `user` – decoded JWT + `perm` / `permissions`
- `loading` – initial auth check
- `login(accessToken, refreshToken, role, permissions)`
- `logout()`
- `hasPermission(permission)` – checks `user.perm`
- `isAuthenticated` – boolean

### 4.3 ProtectedRoute

- **No auth:** redirect to `/login` (state `from` for return URL).
- **requiredRole:** must match `user.role`; else redirect to `/unauthorized`.
- **requiredPermission:** must be in `user.perm`; else redirect to `/unauthorized`.

### 4.4 PermissionGuard (UI-level)

Conditionally render UI based on permission (e.g. hide a button for users who can’t perform the action):

```jsx
import { PermissionGuard } from '../components/PermissionGuard';

<PermissionGuard permission="Fees.Manage">
  <Button onClick={handleCreateFee}>Create fee head</Button>
</PermissionGuard>

<PermissionGuard permission="Communication.Create" fallback={<span>No access</span>}>
  <AnnouncementForm />
</PermissionGuard>
```

---

## 5. API Layer (src/lib/api.js)

- **Base URL:** `process.env.REACT_APP_API_URL` or `https://localhost:7173`
- **Interceptors:** Request adds `Authorization: Bearer <access_token>`; response handles 401 and refresh (see above).
- **Helper:** `handleApiResponse(promise)` normalizes success/error and returns `{ success, message, data, errorCode }`.
- **Token:** `decodeToken(token)` via jwt-decode.

### API modules

| Module | Purpose |
|--------|--------|
| **authApi** | login, logout, changePassword, forgotPassword, resetPassword, updateProfile, getProfile |
| **superAdminApi** | registerSchool, getSchools, updateSchool, getSubscriptionPlans, createSubscriptionPlan, assignSubscription, getAnalytics |
| **schoolApi** | getCurrentSchool |
| **academicApi** | Sessions (CRUD), Classes (CRUD), Sections (CRUD per class), Class subjects, Class teacher assign/unassign/get |
| **studentsApi** | admitStudent, getStudents, getStudent, getStudentByClass, updateStudent, deleteStudent, promoteStudent |
| **staffApi** | createStaff, getStaff, getStaffById, updateStaff, deleteStaff, setStaffSubjects, getStaffSubjects, getStaffClassTeacherAssignment, getStaffBankDetails, getStaffSalaryStructure, **getStaffPermissions**, **updateStaffPermissions**, getSubjects, createSubject, updateSubject, deleteSubject |
| **reportingApi** | getDashboardSummary, globalSearch, getRecentActivity, getStudentOverview, getStaffPayroll, getPayrollList |
| **payrollApi** | generatePayroll, recordStaffPayment |
| **feesApi** | Fee heads (CRUD), class fee structure (get/create), student fee assign/summary/optional/discount/remove/update, recordPayment, getPayments (paginated, filters) |
| **attendanceApi** | getAttendanceDay, markAttendance (student); getStaffAttendanceDay, markStaffAttendanceDay; getStudentMonthlySummary, getStudentMonthDetail, getStaffMonthlySummary, getStaffMonthDetail |
| **leaveApi** | applyLeave, getMyLeaves, getAllLeaves, approveLeave, rejectLeave |
| **timetableApi** | getTimetable, upsertEntry, deleteEntry |
| **communicationApi** | createAnnouncement, getAnnouncements, updateAnnouncement, deleteAnnouncement |

---

## 6. Routes & Pages

### 6.1 Public

| Path | Page | Notes |
|------|------|------|
| `/login` | LoginPage | Redirects to `/dashboard` if already authenticated |
| `/unauthorized` | UnauthorizedPage | Shown when role/permission check fails |

### 6.2 Protected (any authenticated user)

| Path | Page | Guard |
|------|------|--------|
| `/dashboard` | DashboardPage | — |
| `/profile` | ProfilePage | — |
| `/communication` | CommunicationPage | — |
| `/staff/leaves` | MyLeavesPage | — |

### 6.3 Academic (permission-based)

| Path | Page | Required permission |
|------|------|----------------------|
| `/academics/sessions` | AcademicSessionsPage | Academic.Sessions.Manage |
| `/academics/classes` | ClassesPage | Academic.Classes.Manage |
| `/academics/Sections` | SectionsPage | Academic.Sections.Manage |
| `/subjects` | SubjectsPage | Staff.Manage |

### 6.4 Students & staff

| Path | Page | Required permission |
|------|------|----------------------|
| `/students` | StudentsPage | Any of: Reporting.Students.View, Student.View, Student.View.All, Student.Manage, Student.Admit, **Student.Promote**, **Student.Promote.All** |
| `/students/promote` | StudentPromotionPage | **Student.Promote**, **Student.Promote.All**, or **Student.Manage** |
| `/students/profile/:id` | StudentProfilePage | Reporting.Students.View |
| `/staff` | StaffPage | Staff.Manage |
| `/payroll` | PayrollPage | Any payroll-related permission (see §8.7) |
| `/leave-requests` | AdminLeaveRequestsPage | Staff.Manage |
| `/admin/permissions` | AdminPermissionsPage | Staff.Manage |

### 6.5 Fees

| Path | Page | Required permission |
|------|------|----------------------|
| `/fees` | FeesPage | Fees.Manage |
| `/fees/structure` | ClassFeeStructurePage | Fees.Manage |
| `/fees/assign` | AssignFeesToStudentsPage | Fees.Manage |
| `/fees/students/manage` | ManageStudentFeesPage | Fees.Manage |
| `/fees/payments` | FeePaymentsPage | Fees.Manage |

### 6.6 Attendance & timetable

| Path | Page | Required permission |
|------|------|----------------------|
| `/attendance` | AttendancePage | Attendance.Manage |
| `/staff/attendance` | StaffAttendancePage | Attendance.Manage |
| `/timetable` | TimetablePage | Timetable.Manage |

### 6.7 SuperAdmin (role-based)

| Path | Page | Guard |
|------|------|--------|
| `/superadmin/dashboard` | SuperAdminDashboardPage | requiredRole: SuperAdmin |
| `/superadmin/schools` | SuperAdminSchoolsPage | SuperAdmin |
| `/superadmin/subscriptions` | SuperAdminSubscriptionsPage | SuperAdmin |
| `/superadmin/analytics` | Placeholder “Coming soon” | SuperAdmin |

### 6.8 Teacher (role-based)

| Path | Page | Guard |
|------|------|--------|
| `/teacher/dashboard` | TeacherDashboardPage | requiredRole: Teacher |
| `/teacher/classes` | TeacherClassesPage | Teacher |
| `/teacher/attendance` | AttendancePage | Teacher |

### 6.9 Student (role-based)

| Path | Page | Guard |
|------|------|--------|
| `/student/dashboard` | StudentDashboardPage | requiredRole: Student |
| `/student/fees` | Placeholder “Coming soon” | Student |
| `/student/attendance` | Placeholder “Coming soon” | Student |
| `/student/announcements` | CommunicationPage | Student |
| `/student/leaves` | MyLeavesPage | Student |

### 6.10 Defaults

- `/` and `*` → redirect to `/dashboard`.

---

## 7. App Layout & Navigation

- **AppLayout** wraps protected content: sidebar (desktop) and mobile menu, role-based nav items, theme toggle (light/dark), latest announcements, user avatar menu (profile, logout).
- **Sidebar config** in `AppLayout.js`: `navigationConfig` by role (SuperAdmin, SchoolAdmin, Teacher, Student, Staff). Items can have an optional `permission`; only items whose permission is satisfied (or null) are shown.
- **Profile** link goes to `/profile`; **Logout** calls `logout()` and navigates to `/login`.

---

## 8. Key Implemented Features (by area)

### 8.1 Auth & profile

- Login with email/password; JWT storage and refresh; permission and role checks.
- Profile page (view/update profile, change password if backend supports).
- Unauthorized page for failed permission/role access.

### 8.2 Dashboard (SchoolAdmin)

- Stats: total students, total staff, fees collected (monthly), attendance today (% and present/marked).
- Global search (reporting API).
- Recent activity list.

### 8.3 Permission Management (SchoolAdmin)

- **Page:** `/admin/permissions` (sidebar: **User Access**, under Staff.Manage).
- **Features:** List all teachers and staff; search and filter by role (All / Teachers / Staff); click a user to open a sheet with permission checkboxes grouped by category; save changes via API.
- **Permission categories** (see `src/lib/permissions.js`): Students, Fees, Attendance, Academics, Payroll, Communication, Timetable, Leaves, Profile, Staff & Admin. Each category has granular permissions (e.g. Students.View, Students.Create, Attendance.Mark, Timetable.Manage).
- **API:** `staffApi.getStaffPermissions(userId)` (GET), `staffApi.updateStaffPermissions(userId, permissions)` (PUT). Backend is expected to scope by school.
- **Teacher default permissions (reference):** Students.ViewClassStudents, Attendance.Mark, Attendance.View, Timetable.View, Communication.View, Leave.Apply, Leave.ViewOwn, Profile.Manage. **Staff default (reference):** Students.View, Students.Create, Students.Update, Fees.View, Fees.Manage, Fees.Payments, Payroll.View, Communication.View, Leave.Apply, Leave.ViewOwn, Profile.Manage. SchoolAdmin can add or remove any permission per user.
- **UX:** Unsaved changes prompt on sheet close; loading states; “(default)” hint for role defaults; design works for multi-school SaaS (permissions are per user per school on the backend).
- **UX suggestions:** Optional: bulk “Apply defaults for role” per user; export/import permission templates; audit log of permission changes (backend).
- **Multi-school:** Backend should scope GET/PUT permissions by current school (e.g. from JWT). Frontend does not switch school context on this page; user sees only staff for their current school.

### 8.4 Academics

- **Sessions:** CRUD academic sessions. **Creating a session:** optional `copyClassStructureFromSessionId` copies all **classes and sections** from an existing session (default in UI: current active session). Implemented in DB (`sp_copy_classes_sections_from_session`) in one transaction with session create. **Classes** can be added to inactive sessions (relaxed `sp_class_create`) so structure can be prepared before activation.
- **Classes:** CRUD classes; navigate to sections per class.
- **Sections:** List/add/edit/delete sections per class; class teacher assignment.
- **Subjects:** CRUD subjects; link to classes and staff where applicable.

### 8.5 Students

- List/filter students (class/section, inactive toggle); add/edit/delete.
- **Promote:** Row action (arrow icon) on Students page, or use **Promote students** (`/students/promote`) in the sidebar. Dedicated page: working session + class/section filters; **assigned scope** for teachers/staff with only `Student.Promote` (classes/sections limited to class-teacher assignments); **all classes** when the user has `Student.Promote.All`, `Student.Manage`, or `Student.View.All`. Dialog selects **academic session**, **class** (loaded for the chosen target session), and **section**; calls `POST /students/{id}/promote` with `{ toClassId, toSectionId, toAcademicSessionId }`. Users with `Student.Promote` only (no `.All` / `Manage`) see destination options limited to their assignments; backend should enforce the same.
- Student profile page (overview by id).

### 8.6 Staff

- List staff (with inactive); add/edit/delete; subjects, class-teacher assignment, bank details, salary structure where API supports.
- Leave requests: list, approve/reject (AdminLeaveRequestsPage).
- My leaves: apply and view own leaves (MyLeavesPage).

### 8.7 Payroll

- Payroll list (reporting); generate payroll; record staff salary payments; salary payment history (payroll + reporting APIs).
- **Permission model (simple):** four areas, each with **individual** vs **all staff**:
  - **View:** `Payroll.View` (own) · `Payroll.View.All` (all staff)
  - **Generate:** `Payroll.Generate` · `Payroll.Generate.All`
  - **Record payment:** `Payroll.Pay` · `Payroll.Pay.All`
  - **Payment history:** `Payroll.History.View` · `Payroll.History.View.All`
- **`Reporting.Staff.Payroll`** is still accepted by the API (legacy). Prefer **`Payroll.View.All`** (and other `Payroll.*` as needed) for new assignments; it is not shown as a separate checkbox in User Access.

### 8.8 Fees

- Fee heads CRUD.
- Class fee structure (per class).
- Assign fees to students (by class/section); manage per-student fees (assignments, discounts, optional fees).
- Fee payments: list (paginated/filtered) and record payments.

**Full school fees (bundle for accountant / trusted Teacher–Staff):** grant all three:

| Permission | Purpose |
|------------|---------|
| `Fees.View.All` | Read fee data for **any** class/student. |
| `Fees.Manage.All` | Fee heads, class structure, assign/manage student fees for **any** class. |
| `Fees.Payments.All` | Record payments and view payment history school-wide. |

- Without `.All`, `Fees.View` / `Fees.Manage` / `Fees.Payments` are **scoped** to classes where the user is **class teacher** (UI + API).
- **Payroll** is not included: use `Payroll.View.All`, `Payroll.Generate.All`, `Payroll.Pay.All`, etc.

### 8.9 Attendance

- Student attendance: select class/section/date; load/save day attendance.
- Staff attendance: select date; load/save staff day attendance (`Attendance.Staff.Manage` on `/attendance/staff/day`).
- **`GET /staff`** (school roster) is allowed with **`Staff.View`**, **`Staff.Manage`**, or **`Attendance.Staff.Manage`**, so teachers who only mark staff attendance do not need **`Staff.View`** to load the list on Staff Attendance.
- Teacher: same AttendancePage for marking student attendance.

### 8.10 Timetable

- Select class/section; view/edit timetable entries (upsert/delete via API).

### 8.11 Communication

- Announcements: create, list, update, delete; filters (e.g. for students/ staff, includeExpired).
- Shown in layout and on CommunicationPage (and student announcements route).

### 8.12 SuperAdmin

- Dashboard; schools (register, list, update); subscriptions (plans, assign to school); analytics placeholder.

### 8.13 Teacher

- Dashboard; my classes; mark attendance (same as main attendance module).

### 8.14 Student

- Dashboard; announcements; my leaves; fees and attendance placeholders (“Coming soon”).

---

## 9. Environment

- **API base URL:** `REACT_APP_API_URL` (default `https://localhost:7173`).
- Ensure backend CORS and auth endpoints match this base URL.

---

## 10. Scripts

- `yarn start` – development (CRACO).
- `yarn build` – production build (CRACO).
- `yarn test` – run tests (CRACO).

---

## 11. Completed vs placeholder

- **Completed:** Login, dashboard, profile, academics (sessions, classes, sections), subjects, students, staff, payroll, fee heads, class fee structure, assign/manage student fees, fee payments, student & staff attendance, timetable, communication/announcements, leave (apply, my leaves, admin approve/reject), **permission management (User Access page: list staff/teachers, assign/remove permissions by category, save via API)**, SuperAdmin schools & subscriptions, teacher dashboard/classes/attendance, student dashboard/announcements/leaves, protected routes and role/permission guards.
- **Placeholder (UI only):** SuperAdmin analytics, Student “My Fees”, Student “My Attendance”.

This document reflects the current codebase and functionality as implemented in the project.
