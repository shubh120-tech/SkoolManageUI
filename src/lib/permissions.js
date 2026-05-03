/**
 * Permission definitions and categories for the School Management system.
 * Used for PermissionGuard, ProtectedRoute, and Admin Permission Management.
 * Designed for multi-school SaaS: permissions are scoped by school (backend).
 */

/**
 * Normalize permissions from JWT / storage (array, JSON array string, or comma-separated).
 */
export function normalizeUserPermissions(decoded, fallback) {
  const coalesce = (v) => {
    if (v == null) return null;
    if (Array.isArray(v)) {
      const arr = v.map((x) => (typeof x === 'string' ? x.trim() : String(x))).filter(Boolean);
      return arr.length ? arr : null;
    }
    if (typeof v === 'string') {
      const t = v.trim();
      if (!t) return null;
      if (t.startsWith('[')) {
        try {
          const p = JSON.parse(t);
          if (Array.isArray(p)) return p.map(String).map((s) => s.trim()).filter(Boolean);
        } catch {
          return null;
        }
      }
      return t.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
    }
    return null;
  };
  return (
    coalesce(decoded?.perm) ??
    coalesce(decoded?.permissions) ??
    coalesce(decoded?.Permissions) ??
    coalesce(decoded?.Permission) ??
    coalesce(fallback) ??
    []
  );
}

/**
 * Parse permission list from API wrappers (login, /auth/me, GET /staff/:id/permissions, etc.).
 * Accepts string[], or objects with name/Name/permission/Permission, or nested data.permissions.
 */
export function parsePermissionsApiPayload(res) {
  if (res == null) return [];
  const failed = res.success === false || res.Success === false;
  if (failed) return [];
  const d = res?.data ?? res?.Data ?? res;
  if (Array.isArray(d)) {
    return normalizePermissionStringList(d);
  }
  if (typeof d !== 'object') return [];
  const inner =
    d.permissions ??
    d.Permissions ??
    d.permissionNames ??
    d.PermissionNames ??
    d.items ??
    d.Items ??
    d.values ??
    d.Values;
  if (Array.isArray(inner)) {
    return normalizePermissionStringList(inner);
  }
  return [];
}

function normalizePermissionStringList(arr) {
  const out = [];
  for (const x of arr) {
    if (x == null) continue;
    if (typeof x === 'string') {
      const t = x.trim();
      if (t) out.push(t);
      continue;
    }
    if (typeof x === 'object') {
      const n =
        x.name ??
        x.Name ??
        x.permission ??
        x.Permission ??
        x.permissionName ??
        x.PermissionName ??
        x.code ??
        x.Code;
      if (n != null && String(n).trim()) out.push(String(n).trim());
    }
  }
  return out;
}

/** Merge permission lists (e.g. JWT + login API) without duplicates. */
export function mergePermissions(...lists) {
  const out = [];
  const seen = new Set();
  for (const list of lists) {
    if (list == null) continue;
    const arr = Array.isArray(list) ? list : [list];
    for (const x of arr) {
      const s = String(x).trim();
      if (!s || seen.has(s)) continue;
      seen.add(s);
      out.push(s);
    }
  }
  return out;
}

/**
 * JWT may expose role as `role`, `Role`, or a long claim type URI (duplicate role claims = array).
 */
export function normalizeJwtRole(decoded) {
  if (!decoded || typeof decoded !== 'object') return '';
  const short = decoded.role ?? decoded.Role;
  if (Array.isArray(short)) {
    const t = short.find((x) => x != null && String(x).trim());
    return t != null ? String(t).trim() : '';
  }
  if (short != null && String(short).trim()) return String(short).trim();
  const uri = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role';
  const longClaim = decoded[uri];
  if (Array.isArray(longClaim)) {
    const t = longClaim.find((x) => x != null && String(x).trim());
    return t != null ? String(t).trim() : '';
  }
  if (longClaim != null && String(longClaim).trim()) return String(longClaim).trim();
  return '';
}

/**
 * Grant all three to a user (including Teacher/Staff) for **full-school fees**:
 * - **Fees.View.All** — read fee assignments/summary for any student; load class fee structure for any class.
 * - **Fees.Manage.All** — fee heads CRUD; class fee structure for any class; assign/manage student fees (API enforced).
 * - **Fees.Payments.All** — record payments and view payment history for the whole school (API enforced).
 *
 * Any **one** of the three is enough for the UI to stop limiting class/section dropdowns to “assigned class teacher” only.
 * For real access, the specific action still needs the matching permission (e.g. recording payments needs Payments or Manage).
 */
export const FEES_ALL_CLASSES_BUNDLE = Object.freeze([
  'Fees.View.All',
  'Fees.Manage.All',
  'Fees.Payments.All',
]);

/** True only if the user has every permission in {@link FEES_ALL_CLASSES_BUNDLE}. */
export function hasFullSchoolFeesBundle(perms) {
  const p = new Set(Array.isArray(perms) ? perms : []);
  return FEES_ALL_CLASSES_BUNDLE.every((key) => p.has(key));
}

/** Teacher/staff with any of these treats fees as school-wide in the UI (matches backend). */
export function hasGlobalFeesScopeInUi(perms) {
  const p = Array.isArray(perms) ? perms : [];
  return (
    p.includes('Fees.View.All') ||
    p.includes('Fees.Manage.All') ||
    p.includes('Fees.Payments.All')
  );
}

/** True if user should see full-school fee UI (not limited to class-teacher assignments). */
export function shouldRestrictFeesToAssignedClassesInUi(user) {
  const role = normalizeJwtRole(user) || user?.role || user?.Role || '';
  const isTeacherOrStaff =
    String(role).toLowerCase() === 'teacher' || String(role).toLowerCase() === 'staff';
  const perms = mergePermissions(user?.perm, user?.permissions, user?.Permissions);
  if (!isTeacherOrStaff) return false;
  return !hasGlobalFeesScopeInUi(perms);
}

/** All permission keys used in the app (for validation and UI) */
export const PERMISSION_KEYS = {
  // Students
  Students_View: 'Student.View',
  Students_View_All: 'Student.View.All',
  // Admit/create
  Students_Create: 'Student.Admit',
  Students_Create_All: 'Student.Admit.All',
  // Update
  Students_Update: 'Student.Update',
  Students_Update_All: 'Student.Update.All',
  // Promote
  Students_Promote: 'Student.Promote',
  Students_Promote_All: 'Student.Promote.All',
  /** Broad student operations in UI (promotion, admit flows). */
  Students_Manage: 'Student.Manage',
  // Delete — backend policy; not exposed as a School Admin checkbox
  Students_Delete: 'Student.Delete',
  // For "view class students" we also support Reporting.Students.View for compatibility.
  Students_ViewClassStudents: 'Reporting.Students.View',

  // Fees
  Fees_View: 'Fees.View',
  Fees_View_All: 'Fees.View.All',
  Fees_Manage: 'Fees.Manage',
  Fees_Manage_All: 'Fees.Manage.All',
  Fees_Payments: 'Fees.Payments',
  Fees_Payments_All: 'Fees.Payments.All',

  // Attendance
  Attendance_View: 'Attendance.View',
  Attendance_Mark: 'Attendance.Mark',
  Attendance_Manage: 'Attendance.Manage',
  Attendance_ManageAll: 'Attendance.ManageAll',
  // Split attendance permissions
  Attendance_Student_Manage: 'Attendance.Student.Manage',
  Attendance_Staff_Manage: 'Attendance.Staff.Manage',
  /** Edit student/staff attendance for dates before today (India calendar); backend-enforced. */
  CanEditPastAttendance: 'CanEditPastAttendance',

  // Academics (View allows seeing sessions/classes/sections; Manage allows edit)
  Academic_Sessions_View: 'Academic.Sessions.View',
  Academic_Sessions_Manage: 'Academic.Sessions.Manage',
  Academic_Classes_View: 'Academic.Classes.View',
  Academic_Classes_Manage: 'Academic.Classes.Manage',
  Academic_ClassesSections_ManageAll: 'Academic.ClassesSections.ManageAll',
  Academic_Sections_View: 'Academic.Sections.View',
  Academic_Sections_Manage: 'Academic.Sections.Manage',
  Academic_Subjects_Manage: 'Academic.Subjects.Manage',

  // Payroll / Reporting
  Payroll_View: 'Payroll.View',
  Payroll_View_All: 'Payroll.View.All',
  Payroll_Generate: 'Payroll.Generate',
  Payroll_Generate_All: 'Payroll.Generate.All',
  Payroll_Pay: 'Payroll.Pay',
  Payroll_Pay_All: 'Payroll.Pay.All',
  Payroll_History_View: 'Payroll.History.View',
  Payroll_History_View_All: 'Payroll.History.View.All',
  Reporting_Students_View: 'Reporting.Students.View',
  Reporting_Staff_Payroll: 'Reporting.Staff.Payroll',
  Reporting_Staff_View: 'Reporting.Staff.View',

  // Communication
  Communication_View: 'Communication.Announcements.View',
  Communication_Manage: 'Communication.Announcements.Manage',

  // Timetable
  Timetable_View: 'Timetable.View',
  Timetable_Manage: 'Timetable.Manage',

  // Leaves
  Leave_Apply: 'Leave.Apply',
  Leave_ViewOwn: 'Leave.ViewOwn',
  Leave_View_All: 'Leave.View.All',
  Leave_Approve: 'Leave.Approve',
  Leave_Approve_All: 'Leave.Approve.All',

  // Profile
  Profile_Manage: 'Profile.Manage',

  // Staff (admin)
  Staff_View: 'Staff.View',
  Staff_Manage: 'Staff.Manage',

  // Admin (permission management)
  Admin_Permissions: 'Admin.Permissions',
};

/**
 * Permission categories for the Permission Management UI.
 * Each category has a label and an array of { value, label }.
 */
export const PERMISSION_CATEGORIES = [
  {
    id: 'students',
    label: 'Students',
    permissions: [
      {
        value: PERMISSION_KEYS.Students_ViewClassStudents,
        label: 'View class roster (teachers / reporting)',
      },
      { value: PERMISSION_KEYS.Students_View, label: 'View students (assigned scope)' },
      { value: PERMISSION_KEYS.Students_View_All, label: 'View students (all classes)' },
      { value: PERMISSION_KEYS.Students_Create, label: 'Admit/create students (assigned scope)' },
      { value: PERMISSION_KEYS.Students_Create_All, label: 'Admit/create students (all classes)' },
      { value: PERMISSION_KEYS.Students_Promote, label: 'Promote students (assigned scope)' },
      { value: PERMISSION_KEYS.Students_Promote_All, label: 'Promote students (all classes)' },
      { value: PERMISSION_KEYS.Students_Update, label: 'Update student records (assigned scope)' },
      { value: PERMISSION_KEYS.Students_Update_All, label: 'Update student records (all classes)' },
      { value: PERMISSION_KEYS.Students_Manage, label: 'Student admin (promote/admit across scope; use with care)' },
    ],
  },
  {
    id: 'fees',
    label: 'Fees',
    permissions: [
      { value: PERMISSION_KEYS.Fees_View, label: 'View fees (assigned scope)' },
      { value: PERMISSION_KEYS.Fees_View_All, label: 'View fees (all classes)' },
      { value: PERMISSION_KEYS.Fees_Manage, label: 'Manage fee heads & structure (assigned scope)' },
      { value: PERMISSION_KEYS.Fees_Manage_All, label: 'Manage fee heads & structure (all classes)' },
      { value: PERMISSION_KEYS.Fees_Payments, label: 'Record & view payments (assigned classes)' },
      { value: PERMISSION_KEYS.Fees_Payments_All, label: 'Record & view payments (all classes)' },
    ],
  },
  {
    id: 'attendance',
    label: 'Attendance',
    permissions: [
      { kind: 'section', id: 'att-sec-rosters', label: 'Student & staff rosters' },
      {
        value: PERMISSION_KEYS.Attendance_Student_Manage,
        label: 'Student attendance — mark/manage class attendance',
      },
      {
        value: PERMISSION_KEYS.Attendance_Staff_Manage,
        label: 'Staff attendance — mark/manage staff day roster (includes staff list)',
      },
      { kind: 'section', id: 'att-sec-policy', label: 'Rules & self-service' },
      {
        value: PERMISSION_KEYS.CanEditPastAttendance,
        label: 'Edit attendance for past dates (India calendar)',
      },
      {
        value: PERMISSION_KEYS.Reporting_Staff_View,
        label: 'View own attendance — My Attendance & monthly summaries',
      },
      { kind: 'section', id: 'att-sec-reports', label: 'Attendance reports' },
      {
        kind: 'info',
        id: 'att-info-alerts',
        text: 'Low attendance alerts (menu: Attendance alerts): uses the same student and/or staff attendance permissions above — no extra key.',
      },
      { kind: 'section', id: 'att-sec-legacy', label: 'Legacy keys (older APIs / migrations)' },
      { value: PERMISSION_KEYS.Attendance_View, label: 'Attendance.View' },
      { value: PERMISSION_KEYS.Attendance_Mark, label: 'Attendance.Mark' },
      { value: PERMISSION_KEYS.Attendance_Manage, label: 'Attendance.Manage' },
      { value: PERMISSION_KEYS.Attendance_ManageAll, label: 'Attendance.ManageAll' },
    ],
  },
  {
    id: 'academics',
    label: 'Academics',
    permissions: [
      { value: PERMISSION_KEYS.Academic_Sessions_View, label: 'View sessions' },
      { value: PERMISSION_KEYS.Academic_Sessions_Manage, label: 'Manage sessions' },
      { value: PERMISSION_KEYS.Academic_Classes_View, label: 'View classes' },
      { value: PERMISSION_KEYS.Academic_Classes_Manage, label: 'Manage classes' },
      { value: PERMISSION_KEYS.Academic_ClassesSections_ManageAll, label: 'Manage all classes & sections' },
      { value: PERMISSION_KEYS.Academic_Sections_View, label: 'View sections' },
      { value: PERMISSION_KEYS.Academic_Sections_Manage, label: 'Manage sections' },
      {
        value: PERMISSION_KEYS.Academic_Subjects_Manage,
        label: 'Manage class subjects (curriculum on classes; if seeded in your school)',
      },
    ],
  },
  {
    id: 'payroll',
    label: 'Payroll',
    permissions: [
      { kind: 'section', id: 'payroll-sec-view', label: 'View payroll' },
      { value: PERMISSION_KEYS.Payroll_View, label: 'Individual — own payroll only' },
      { value: PERMISSION_KEYS.Payroll_View_All, label: 'All staff' },
      {
        value: PERMISSION_KEYS.Reporting_Staff_Payroll,
        label: 'School payroll reporting (Reporting.Staff.Payroll — legacy broad access)',
      },
      { kind: 'section', id: 'payroll-sec-generate', label: 'Generate payroll' },
      { value: PERMISSION_KEYS.Payroll_Generate, label: 'Individual — selected / one staff' },
      { value: PERMISSION_KEYS.Payroll_Generate_All, label: 'All staff (school-wide)' },
      { kind: 'section', id: 'payroll-sec-pay', label: 'Record salary payment' },
      { value: PERMISSION_KEYS.Payroll_Pay, label: 'Individual — selected / one staff' },
      { value: PERMISSION_KEYS.Payroll_Pay_All, label: 'All staff' },
      { kind: 'section', id: 'payroll-sec-history', label: 'Salary payment history' },
      { value: PERMISSION_KEYS.Payroll_History_View, label: 'Individual — own history' },
      { value: PERMISSION_KEYS.Payroll_History_View_All, label: 'All staff' },
    ],
  },
  {
    id: 'communication',
    label: 'Communication',
    permissions: [
      { value: PERMISSION_KEYS.Communication_View, label: 'View announcements' },
      { value: PERMISSION_KEYS.Communication_Manage, label: 'Manage announcements' },
    ],
  },
  {
    id: 'timetable',
    label: 'Timetable',
    permissions: [
      { value: PERMISSION_KEYS.Timetable_View, label: 'View timetable' },
      { value: PERMISSION_KEYS.Timetable_Manage, label: 'Manage timetable' },
    ],
  },
  {
    id: 'leaves',
    label: 'Leaves',
    permissions: [
      { value: PERMISSION_KEYS.Leave_Apply, label: 'Apply leave' },
      { value: PERMISSION_KEYS.Leave_ViewOwn, label: 'View own leaves' },
      { value: PERMISSION_KEYS.Leave_View_All, label: 'View all leave requests' },
      { value: PERMISSION_KEYS.Leave_Approve, label: 'Approve/reject leave requests' },
      { value: PERMISSION_KEYS.Leave_Approve_All, label: 'Approve/reject all leave requests' },
    ],
  },
  {
    id: 'profile',
    label: 'Profile',
    permissions: [
      { value: PERMISSION_KEYS.Profile_Manage, label: 'Manage own profile' },
    ],
  },
  {
    id: 'staff',
    label: 'Staff & Admin',
    permissions: [
      {
        value: PERMISSION_KEYS.Staff_View,
        label: 'View staff directory (read-only; if your API defines this key)',
      },
      { value: PERMISSION_KEYS.Staff_Manage, label: 'Manage staff (includes subjects & directory)' },
      { value: PERMISSION_KEYS.Admin_Permissions, label: 'Manage user permissions' },
    ],
  },
];

/** Flat list of all assignable permission keys (excludes section headers in categories). */
export const ALL_PERMISSIONS = PERMISSION_CATEGORIES.flatMap((cat) =>
  cat.permissions.filter((p) => p != null && p.value != null).map((p) => p.value)
);

/**
 * Default “standard teacher” bundle: assigned-class students, timetable read-only, own payroll
 * & salary history, own attendance, class attendance, pending fees (assigned scope), leaves.
 */
export const TEACHER_DEFAULT_PERMISSIONS = [
  PERMISSION_KEYS.Students_View,
  PERMISSION_KEYS.Reporting_Students_View,
  PERMISSION_KEYS.Academic_Sessions_View,
  PERMISSION_KEYS.Academic_Classes_View,
  PERMISSION_KEYS.Academic_Sections_View,
  PERMISSION_KEYS.Attendance_Student_Manage,
  PERMISSION_KEYS.Timetable_View,
  PERMISSION_KEYS.Communication_View,
  PERMISSION_KEYS.Leave_Apply,
  PERMISSION_KEYS.Leave_ViewOwn,
  PERMISSION_KEYS.Profile_Manage,
  PERMISSION_KEYS.Payroll_View,
  PERMISSION_KEYS.Payroll_History_View,
  PERMISSION_KEYS.Reporting_Staff_View,
  PERMISSION_KEYS.Fees_View,
];

/**
 * Default permissions for new Staff (non-teaching).
 */
export const STAFF_DEFAULT_PERMISSIONS = [
  PERMISSION_KEYS.Students_View,
  PERMISSION_KEYS.Students_Create,
  PERMISSION_KEYS.Students_Update,
  PERMISSION_KEYS.Fees_View,
  PERMISSION_KEYS.Fees_Manage,
  PERMISSION_KEYS.Fees_Payments,
  PERMISSION_KEYS.Payroll_View,
  PERMISSION_KEYS.Communication_View,
  // Staff attendance (for staff/teachers)
  PERMISSION_KEYS.Attendance_Staff_Manage,
  // My Attendance page (reporting endpoints)
  PERMISSION_KEYS.Reporting_Staff_View,
  PERMISSION_KEYS.Leave_Apply,
  PERMISSION_KEYS.Leave_ViewOwn,
  PERMISSION_KEYS.Profile_Manage,
];

/** One-click bundles for User Access page (merge into selected user). */
export const PERMISSION_PRESETS = [
  {
    id: 'teacher-standard',
    label: 'Standard teacher',
    description: 'My classes, attendance, timetable, leaves, own payroll & attendance view',
    permissions: [...TEACHER_DEFAULT_PERMISSIONS],
  },
  {
    id: 'teacher-fees',
    label: 'Teacher + class fees',
    description: 'Standard teacher + record payments for assigned classes',
    permissions: [...TEACHER_DEFAULT_PERMISSIONS, PERMISSION_KEYS.Fees_Payments],
  },
  {
    id: 'teacher-fees-all',
    label: 'Teacher + fees (all classes)',
    description: 'Standard teacher + school-wide fee view / manage / payments (use carefully)',
    permissions: [...TEACHER_DEFAULT_PERMISSIONS, ...FEES_ALL_CLASSES_BUNDLE],
  },
  {
    id: 'teacher-admit-assigned',
    label: 'Teacher + admit (assigned)',
    description: 'Admit students to classes you are assigned to',
    permissions: [...TEACHER_DEFAULT_PERMISSIONS, PERMISSION_KEYS.Students_Create],
  },
  {
    id: 'teacher-admit-all',
    label: 'Teacher + admit (any class)',
    description: 'Admit students to any class (includes academic structure view)',
    permissions: [
      ...TEACHER_DEFAULT_PERMISSIONS,
      PERMISSION_KEYS.Students_Create_All,
    ],
  },
  {
    id: 'teacher-timetable-edit',
    label: 'Teacher + edit timetable',
    description:
      'Create or change slots; subject and teacher pickers are on the Timetable page (class subjects + teaching staff). API must allow timetable editor to read subjects and staff.',
    permissions: [...TEACHER_DEFAULT_PERMISSIONS, PERMISSION_KEYS.Timetable_Manage],
  },
  {
    id: 'staff-office',
    label: 'Office staff',
    description: 'Non-teaching defaults (fees, students, staff attendance, etc.)',
    permissions: [...STAFF_DEFAULT_PERMISSIONS],
  },
];

/** True when sidebar should show class/timetable teaching items (assignment or timetable row). */
export function hasTeachingNavContext(profile) {
  if (!profile || typeof profile !== 'object') return false;
  const a = profile.hasClassTeacherAssignment ?? profile.HasClassTeacherAssignment;
  const t = profile.hasTimetableSlots ?? profile.HasTimetableSlots;
  return Boolean(a || t);
}

/**
 * Get default permissions for a role (for UI hints when creating users).
 */
export function getDefaultPermissionsForRole(role) {
  if (role === 'Teacher') return [...TEACHER_DEFAULT_PERMISSIONS];
  if (role === 'Staff') return [...STAFF_DEFAULT_PERMISSIONS];
  return [];
}

/** Deduped sorted list for preset application. */
export function expandPresetPermissions(preset) {
  if (!preset?.permissions) return [];
  return [...new Set(preset.permissions.map((p) => String(p).trim()).filter(Boolean))].sort();
}
