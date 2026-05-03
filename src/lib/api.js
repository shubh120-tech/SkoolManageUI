import axios from 'axios';
import { jwtDecode } from 'jwt-decode';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'https://skoolmanageapi-prod-h7e7adecd9bma8dv.centralindia-01.azurewebsites.net/';
//const API_BASE_URL = process.env.REACT_APP_API_URL || 'https://localhost:7173';
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add JWT token
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle token refresh
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const refreshToken = localStorage.getItem('refresh_token');
        const response = await axios.post(`${API_BASE_URL}/auth/refresh`, {
          refreshToken,
        });
        const payload = response.data?.data || response.data?.Data || response.data;
        const accessToken = payload.accessToken ?? payload.AccessToken;
        const newRefreshToken = payload.refreshToken ?? payload.RefreshToken;
        const role = payload.role ?? payload.Role;
        const permissions = payload.permissions ?? payload.Permissions;
        localStorage.setItem('access_token', accessToken);
        localStorage.setItem('refresh_token', newRefreshToken || refreshToken);
        if (role != null) localStorage.setItem('role', typeof role === 'string' ? role : JSON.stringify(role));
        if (permissions != null) localStorage.setItem('permissions', Array.isArray(permissions) ? JSON.stringify(permissions) : permissions);

        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('role');
        localStorage.removeItem('permissions');
        window.location.href = '/login';
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export { apiClient, API_BASE_URL };

/**
 * Parse API response wrapper
 * @param {Promise} promise - Axios promise
 * @returns {Promise<{success: boolean, message: string, data: any, errorCode: string|null}>}
 */
export async function handleApiResponse(promise) {
  try {
    const response = await promise;
    return response.data;
  } catch (error) {
    if (error.response?.data) {
      return error.response.data;
    }
    return {
      success: false,
      message: error.message || 'An unexpected error occurred',
      data: null,
      errorCode: 'NETWORK_ERROR',
    };
  }
}

/**
 * Decode JWT token
 * @param {string} token
 * @returns {{userId: string, role: string, schoolId: string, schoolCode: string, permissions: string[]}|null}
 */
export function decodeToken(token) {
  try {
    return jwtDecode(token);
  } catch (error) {
    return null;
  }
}

// Auth API
export const authApi = {
  login: (credentials) =>
       handleApiResponse(apiClient.post('/auth/login', credentials)),
  logout: () => handleApiResponse(apiClient.post('/auth/logout')),
  changePassword: (data) =>
    handleApiResponse(apiClient.post('/auth/change-password', data)),
  forgotPassword: (email) =>
    handleApiResponse(apiClient.post('/auth/forgot-password', { email })),
  resetPassword: (data) =>
    handleApiResponse(apiClient.post('/auth/reset-password', data)),
  updateProfile: (data) =>
    handleApiResponse(apiClient.post('/auth/update-profile', data)),
  getProfile: () => handleApiResponse(apiClient.get('/auth/me')),
  /**
   * Effective permission names for the current user (when JWT omits `perm`).
   * Backend may implement GET /auth/permissions; if 404, callers should ignore.
   */
  getMyPermissions: () => handleApiResponse(apiClient.get('/auth/permissions')),
};

// SuperAdmin API
export const superAdminApi = {
  registerSchool: (data) =>
    handleApiResponse(apiClient.post('/superadmin/register-school', data)),
  getSchools: (params = {}) =>
    handleApiResponse(apiClient.get('/superadmin/schools', { params })),
  updateSchool: (schoolId, data) =>
    handleApiResponse(apiClient.put(`/superadmin/schools/${schoolId}`, data)),
  /** Backend: POST /superadmin/activate-school/{schoolId} */
  activateSchool: (schoolId) =>
    handleApiResponse(apiClient.post(`/superadmin/activate-school/${schoolId}`)),
  /** Backend: POST /superadmin/deactivate-school/{schoolId} */
  deactivateSchool: (schoolId) =>
    handleApiResponse(apiClient.post(`/superadmin/deactivate-school/${schoolId}`)),
  /** Backend: POST /superadmin/soft-delete-school/{schoolId} */
  softDeleteSchool: (schoolId) =>
    handleApiResponse(apiClient.post(`/superadmin/soft-delete-school/${schoolId}`)),
  getSubscriptionPlans: (params = {}) =>
    handleApiResponse(apiClient.get('/superadmin/subscription-plans', { params })),
  createSubscriptionPlan: (data) =>
    handleApiResponse(apiClient.post('/superadmin/subscription-plans', data)),
  updateSubscriptionPlan: (planId, data) =>
    handleApiResponse(apiClient.put(`/superadmin/subscription-plans/${planId}`, data)),
  getSubscriptionPayments: (schoolId = null, params = {}) =>
    handleApiResponse(
      apiClient.get('/superadmin/subscription-payments', {
        params: schoolId ? { ...params, schoolId } : params,
      })
    ),
  recordSubscriptionPayment: (data) =>
    handleApiResponse(apiClient.post('/superadmin/subscription-payments', data)),
  sendSubscriptionReminder: (data) =>
    handleApiResponse(apiClient.post('/superadmin/subscription-reminders', data)),
  getAnalytics: () =>
    handleApiResponse(apiClient.get('/superadmin/analytics')),
  getExpenses: (params = {}) =>
    handleApiResponse(apiClient.get('/superadmin/expenses', { params })),
  createExpense: (data) =>
    handleApiResponse(apiClient.post('/superadmin/expenses', data)),
  getExpensesSummary: (params = {}) =>
    handleApiResponse(apiClient.get('/superadmin/expenses-summary', { params })),
  assignSubscription: (schoolId, data) =>
    handleApiResponse(
      apiClient.post(`/superadmin/schools/${schoolId}/subscriptions`, data)
    ),
  getSchoolFeatures: (schoolId) =>
    handleApiResponse(apiClient.get(`/superadmin/schools/${schoolId}/features`)),
  /** body: { features: { 'WhatsApp.Basic': true, 'WhatsApp.Premium': false } } */
  updateSchoolFeatures: (schoolId, body) =>
    handleApiResponse(apiClient.put(`/superadmin/schools/${schoolId}/features`, body)),
};

// School API (for SchoolAdmin)
export const schoolApi = {
  getCurrentSchool: () =>
    handleApiResponse(apiClient.get('/school/current')),
};

// Academic API
export const academicApi = {
  // Sessions
  createSession: (data) =>
      handleApiResponse(apiClient.post('/academic-sessions', data)),
  getSessions: () =>
      handleApiResponse(apiClient.get('/academic-sessions')),
  updateSession: (id, data) =>
      handleApiResponse(apiClient.put(`/academic-sessions/${id}`, data)),
  deleteSession: (id) =>
      handleApiResponse(apiClient.delete(`/academic-sessions/${id}`)),

  // Classes
  createClass: (data) =>
    handleApiResponse(apiClient.post('/academics/classes', data)),
  getClasses: (academicSessionId = null) =>
    handleApiResponse(
      apiClient.get('/academics/classes', {
        params: academicSessionId ? { academicSessionId } : {},
      })
    ),
  updateClass: (id, data) =>
    handleApiResponse(apiClient.put(`/academics/classes/${id}`, data)),
  deleteClass: (id) =>
    handleApiResponse(apiClient.delete(`/academics/classes/${id}`)),

  // Sections
  createSection: (classId, data) =>
    handleApiResponse(
      apiClient.post(`/academics/classes/${classId}/sections`, data)
    ),
  getSections: (classId, academicSessionId = null) =>
    handleApiResponse(
      apiClient.get(`/academics/classes/${classId}/sections`, {
        params: academicSessionId ? { academicSessionId } : {},
      })
    ),
  updateSection: (sectionId, data) =>
    handleApiResponse(apiClient.put(`/academics/sections/${sectionId}`, data)),
  deleteSection: (sectionId) =>
    handleApiResponse(apiClient.delete(`/academics/sections/${sectionId}`)),

  // Class subjects
  getClassSubjects: (classId) =>
    handleApiResponse(
      apiClient.get(`/academics/classes/${classId}/subjects`)
    ),
  setClassSubjects: (classId, subjectIds) =>
    handleApiResponse(
      apiClient.post(`/academics/classes/${classId}/subjects`, subjectIds)
    ),

  // Class Teacher
  assignClassTeacher: (classId, sectionId, params) =>
    handleApiResponse(
      apiClient.post(
        `/academics/classes/${classId}/sections/${sectionId}/class-teacher`,
        null,
        { params }
      )
    ),
  unassignClassTeacher: (classId, sectionId, params) =>
    handleApiResponse(
      apiClient.delete(
        `/academics/classes/${classId}/sections/${sectionId}/class-teacher`,
        { params }
      )
    ),
  getClassTeacher: (classId, sectionId, params) =>
    handleApiResponse(
      apiClient.get(
        `/academics/classes/${classId}/sections/${sectionId}/class-teacher`,
        { params }
      )
    ),
};

// Students API
export const studentsApi = {
  admitStudent: (data) =>
    handleApiResponse(apiClient.post('/students', data)),
  getStudents: (academicSessionId, showInactive = false) =>
    handleApiResponse(
      apiClient.get('/students', {
        params: { academicSessionId, showInactive },
      })
    ),
  getStudent: (id) => handleApiResponse(apiClient.get(`/students/${id}`)),
  getStudentByClass: (classId, sectionId, showInactive = false, academicSessionId = null) =>
    handleApiResponse(
      apiClient.get('/students/by-class-section', {
        params: {
          classId,
          sectionId,
          showInactive,
          ...(academicSessionId ? { academicSessionId } : {}),
        },
      })
    ),
  updateStudent: (id, data) =>
    handleApiResponse(apiClient.put(`/students/${id}`, data)),
  deleteStudent: (id) =>
    handleApiResponse(apiClient.delete(`/students/${id}`)),
  promoteStudent: (id, data) =>
    handleApiResponse(apiClient.post(`/students/${id}/promote`, data)),
};

// Staff API
export const staffApi = {
  /**
   * Create staff/teacher. Optional `sendWelcomeEmail` (boolean): when true, backend sends welcome/login email to `email`.
   */
  createStaff: (data) =>
    handleApiResponse(apiClient.post('/staff', data)),
  getStaff: (params = {}) =>
    handleApiResponse(apiClient.get('/staff', { params: { showInactive: params.showInactive ?? false } })),
  getStaffById: (id) => handleApiResponse(apiClient.get(`/staff/${id}`)),
  updateStaff: (id, data) =>
    handleApiResponse(apiClient.put(`/staff/${id}`, data)),
  deleteStaff: (id) =>
    handleApiResponse(apiClient.delete(`/staff/${id}`)),
  setStaffSubjects: (id, subjectIds) =>
    handleApiResponse(apiClient.post(`/staff/${id}/subjects`, subjectIds)),
  getStaffSubjects: (id) =>
    handleApiResponse(apiClient.get(`/staff/${id}/subjects`)),
  getStaffClassTeacherAssignment: (id) =>
    handleApiResponse(apiClient.get(`/staff/${id}/class-teacher-assignment`)),
  getStaffClassTeacherAssignments: (id) =>
    handleApiResponse(apiClient.get(`/staff/${id}/class-teacher-assignments`)),
  getStaffBankDetails: (id) =>
    handleApiResponse(apiClient.get(`/staff/${id}/bank-details`)),
  getStaffSalaryStructure: (id) =>
    handleApiResponse(apiClient.get(`/staff/${id}/salary-structure`)),
  /** Get permissions for a staff/teacher user. Backend: GET /staff/:id/permissions */
  getStaffPermissions: (id) =>
    handleApiResponse(apiClient.get(`/staff/${id}/permissions`)),
  /** Update permissions for a staff/teacher. Backend: PUT /staff/:id/permissions body: { permissions: string[] } */
  updateStaffPermissions: (id, permissions) =>
    handleApiResponse(apiClient.put(`/staff/${id}/permissions`, { permissions })),
  getSubjects: () =>
    handleApiResponse(apiClient.get('/subjects')),
  createSubject: (data) =>
    handleApiResponse(apiClient.post('/subjects', data)),
  updateSubject: (id, data) =>
    handleApiResponse(apiClient.put(`/subjects/${id}`, data)),
  deleteSubject: (id) =>
    handleApiResponse(apiClient.delete(`/subjects/${id}`)),
};

// Access / Roles / Permissions (School Admin)
export const accessApi = {
  getRoles: () => handleApiResponse(apiClient.get('/access/roles')),
  createRole: (data) => handleApiResponse(apiClient.post('/access/roles', data)),
  getPermissionsCatalog: () => handleApiResponse(apiClient.get('/access/permissions')),
  getRolePermissions: (roleId) =>
    handleApiResponse(apiClient.get(`/access/roles/${roleId}/permissions`)),
  updateRolePermissions: (roleId, permissions) =>
    handleApiResponse(
      apiClient.put(`/access/roles/${roleId}/permissions`, { permissions })
    ),
  getStaffUsers: (params = {}) =>
    handleApiResponse(
      apiClient.get('/access/staff-users', {
        params: { showInactive: params.showInactive ?? false },
      })
    ),
  assignStaffRole: (staffId, roleId) =>
    handleApiResponse(apiClient.put(`/access/staff/${staffId}/role`, { roleId })),
};

// Reporting API
export const reportingApi = {
  getDashboardSummary: () =>
    handleApiResponse(apiClient.get('/reporting/dashboard-summary')),
  globalSearch: (query, limit = 10) =>
    handleApiResponse(
      apiClient.get('/reporting/global-search', {
        params: { query, limit },
      })
    ),
  getRecentActivity: (limit = 10) =>
    handleApiResponse(
      apiClient.get('/reporting/recent-activity', {
        params: { limit },
      })
    ),
  getStudentOverview: (studentId) =>
    handleApiResponse(
      apiClient.get(`/reporting/students/${studentId}/overview`)
    ),
  getStaffPayroll: (staffId, year) =>
    handleApiResponse(
      apiClient.get(`/reporting/staff/${staffId}/payroll`, {
        params: { year },
      })
    ),
  getPayrollList: (params = {}) =>
    handleApiResponse(
      apiClient.get('/reporting/payroll-list', {
        params: {
          year: params.year,
          month: params.month ?? undefined,
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 10,
        },
      })
    ),
};

// Payroll API
export const payrollApi = {
  generatePayroll: (data) =>
    handleApiResponse(apiClient.post('/payroll/generate', data)),
  recordStaffPayment: (data) =>
    handleApiResponse(apiClient.post('/payroll/staff-payments', data)),
  /** Paged salary payment lines (staff_payments). Teachers: own rows only. */
  getSalaryPaymentHistory: (params = {}) =>
    handleApiResponse(
      apiClient.get('/payroll/salary-payment-history', {
        params: {
          year:
            params.year != null && params.year !== '' && Number(params.year) > 0
              ? Number(params.year)
              : undefined,
          month:
            params.month != null && Number(params.month) > 0
              ? Number(params.month)
              : undefined,
          staffId: params.staffId || undefined,
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 20,
          search: params.search?.trim() || undefined,
        },
      })
    ),
};

// Fees API
export const feesApi = {
  createFeeHead: (data) =>
    handleApiResponse(apiClient.post('/fees/heads', data)),
  getFeeHeads: (params = {}) =>
    handleApiResponse(apiClient.get('/fees/heads', { params: { showInactive: params.showInactive ?? false } })),
  updateFeeHead: (id, data) =>
    handleApiResponse(apiClient.put(`/fees/heads/${id}`, data)),
  deleteFeeHead: (id) =>
    handleApiResponse(apiClient.delete(`/fees/heads/${id}`)),

  createClassFeeStructure: (data) =>
    handleApiResponse(apiClient.post('/fees/class-structures', data)),
  getClassFeeStructure: (classId) =>
    handleApiResponse(apiClient.get(`/fees/class-structures/${classId}`)),

  assignFeeToStudent: (data) =>
    handleApiResponse(apiClient.post('/fees/students/assign-from-class', data)),
  getStudentFeeAssignments: (studentId) =>
    handleApiResponse(apiClient.get(`/fees/students/${studentId}/assignments`)),
  getStudentFeeSummary: (studentId) =>
    handleApiResponse(apiClient.get(`/fees/students/${studentId}/summary`)),
  /** Students with pending > 0 for class/section/session (scoped for teachers on server). */
  getClassSectionFeePending: (params) =>
    handleApiResponse(
      apiClient.get('/fees/class-section/pending', {
        params: {
          classId: params.classId,
          sectionId: params.sectionId,
          academicSessionId: params.academicSessionId,
        },
      })
    ),
  addOptionalFee: (data) =>
    handleApiResponse(apiClient.post('/fees/students/add-optional-fee', data)),
  addStudentFee: (data) =>
    handleApiResponse(apiClient.post('/fees/students/add-fee', data)),
  setFeeAssignmentDiscount: (assignmentId, data) =>
    handleApiResponse(apiClient.put(`/fees/students/assignments/${assignmentId}/discount`, data)),
  removeFeeAssignment: (assignmentId) =>
    handleApiResponse(apiClient.delete(`/fees/students/assignments/${assignmentId}`)),
  updateFeeAssignment: (assignmentId, data) =>
    handleApiResponse(apiClient.put(`/fees/students/assignments/${assignmentId}`, data)),

  recordPayment: (data) =>
    handleApiResponse(apiClient.post('/fees/payments', data)),
  /** List payments with server-side pagination (backend filters by school_id). */
  getPayments: (params = {}) =>
    handleApiResponse(
      apiClient.get('/fees/payments', {
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 20,
          search: params.search ?? undefined,
          dateFrom: params.dateFrom ?? undefined,
          dateTo: params.dateTo ?? undefined,
          studentId: params.studentId ?? undefined,
          year: params.year ?? undefined,
          month: params.month ?? undefined,
        },
      })
    ),
};

// Attendance API
export const attendanceApi = {
  /** GET existing attendance for a class/section/date (to show saved present/absent after refresh). */
  getAttendanceDay: (classId, sectionId, date) =>
    handleApiResponse(
      apiClient.get('/attendance/day', {
        params: { classId, sectionId, date: date instanceof Date ? date.toISOString().slice(0, 10) : date },
      })
    ),
  markAttendance: (data) =>
    handleApiResponse(apiClient.post('/attendance/day', data)),
  getStaffAttendanceDay: (date) =>
    handleApiResponse(
      apiClient.get('/attendance/staff/day', {
        params: {
          date:
            date instanceof Date
              ? date.toISOString().slice(0, 10)
              : date,
        },
      })
    ),
  markStaffAttendanceDay: (data) =>
    handleApiResponse(apiClient.post('/attendance/staff/day', data)),
  getStudentMonthlySummary: (studentId, year) =>
    handleApiResponse(
      apiClient.get(`/reporting/students/${studentId}/attendance-monthly`, {
        params: { year },
      })
    ),
  getStudentMonthDetail: (studentId, year, month) =>
    handleApiResponse(
      apiClient.get(
        `/reporting/students/${studentId}/attendance-month-detail`,
        {
          params: { year, month },
        }
      )
    ),
  getStaffMonthlySummary: (staffId, year) =>
    handleApiResponse(
      apiClient.get(`/reporting/staff/${staffId}/attendance-monthly`, {
        params: { year },
      })
    ),
  getStaffMonthDetail: (staffId, year, month) =>
    handleApiResponse(
      apiClient.get(
        `/reporting/staff/${staffId}/attendance-month-detail`,
        {
          params: { year, month },
        }
      )
    ),
};

// Leave API
export const leaveApi = {
  applyLeave: (data) =>
    handleApiResponse(apiClient.post('/leave-requests', data)),
  getMyLeaves: (params = {}) =>
    handleApiResponse(
      apiClient.get('/leave-requests/my', {
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 20,
          status: params.status ?? undefined,
          year: params.year ?? undefined,
          month: params.month ?? undefined,
        },
      }),
    ),
  getAllLeaves: (params = {}) =>
    handleApiResponse(
      apiClient.get('/leave-requests', {
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 20,
          status: params.status ?? undefined,
          year: params.year ?? undefined,
          month: params.month ?? undefined,
        },
      }),
    ),
  approveLeave: (id, data) =>
    handleApiResponse(
      apiClient.post(`/leave-requests/${id}/approve`, data),
    ),
  rejectLeave: (id, data) =>
    handleApiResponse(
      apiClient.post(`/leave-requests/${id}/reject`, data),
    ),
  requestWithdrawLeave: (id) =>
    handleApiResponse(apiClient.post(`/leave-requests/${id}/request-withdraw`)),
  rejectWithdrawLeave: (id, data) =>
    handleApiResponse(
      apiClient.post(`/leave-requests/${id}/reject-withdraw`, data),
    ),
  approveWithdrawLeave: (id, data) =>
    handleApiResponse(
      apiClient.post(`/leave-requests/${id}/approve-withdraw`, data),
    ),
};

// Timetable API
export const timetableApi = {
  getTimetable: (classId, sectionId) =>
    handleApiResponse(
      apiClient.get('/reporting/timetable', { params: { classId, sectionId } })
    ),
  upsertEntry: (data) =>
    handleApiResponse(apiClient.post('/timetable', data)),
  deleteEntry: (id) =>
    handleApiResponse(apiClient.delete(`/timetable/${id}`)),
};

// Communication API
export const communicationApi = {
  createAnnouncement: (data) =>
    handleApiResponse(apiClient.post('/communication/announcements', data)),
  getAnnouncements: (params) =>
    handleApiResponse(apiClient.get('/communication/announcements', { params })),
  updateAnnouncement: (id, data) =>
    handleApiResponse(
      apiClient.put(`/communication/announcements/${id}`, data)
    ),
  deleteAnnouncement: (id) =>
    handleApiResponse(
      apiClient.delete(`/communication/announcements/${id}`)
    ),
};

// In-app notifications (bell in header; leave, announcements, payroll, etc.)
export const notificationsApi = {
  list: (params = {}) =>
    handleApiResponse(
      apiClient.get('/notifications', {
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 30,
          unreadOnly: params.unreadOnly ?? undefined,
        },
      })
    ),
  unreadCount: () =>
    handleApiResponse(apiClient.get('/notifications/unread-count')),
  markRead: (id) =>
    handleApiResponse(apiClient.post(`/notifications/${id}/read`)),
  markAllRead: () =>
    handleApiResponse(apiClient.post('/notifications/read-all')),
};
