import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '../components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationPrevious,
  PaginationNext,
} from '../components/ui/pagination';
import { Switch } from '../components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { Checkbox } from '../components/ui/checkbox';
import { staffApi, academicApi, attendanceApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { toast } from 'sonner';
import { Plus, Edit, Trash2, Loader2, Search, UserPlus, DollarSign, Calendar } from 'lucide-react';
import { formatDate, getApiErrorMessage } from '../lib/utils';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PermissionGuard } from '../components/PermissionGuard';

const StaffPage = () => {
  const { hasPermission } = useAuth();
  const canManageStaff = hasPermission('Staff.Manage');
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState({ title: '', description: '', onConfirm: () => {}, variant: 'default', confirmLabel: 'Confirm' });
  const [bankDialogOpen, setBankDialogOpen] = useState(false);
  const [bankDetails, setBankDetails] = useState(null);
  const [bankLoading, setBankLoading] = useState(false);
  const [attendanceDialogOpen, setAttendanceDialogOpen] = useState(false);
  const [attendanceStaff, setAttendanceStaff] = useState(null);
  const [formData, setFormData] = useState({
    staffCode: '',
    fullName: '',
    email: '',
    dateOfBirth: '',
    mobileNo: '',
    isTeaching: false,
    addressLine: '',
    dateOfJoining: '',
    subjectIds: [],
    classId: '',
    sectionId: '',
    academicSessionId: '',
    bankAccountNo: '',
    bankIfsc: '',
    bankName: '',
    bankAccountHolderName: '',
    basic: '',
    allowances: '',
    deductions: '',
  });
  const [page, setPage] = useState(1);
  const pageSize = 10;
  /** When adding (not editing) staff, ask API to send welcome / login email. */
  const [sendWelcomeEmail, setSendWelcomeEmail] = useState(true);
  const currentYear = new Date().getFullYear();
  const [attendanceYear] = useState(currentYear);
  const [attendanceMonth, setAttendanceMonth] = useState(new Date().getMonth() + 1);

  const MONTH_NAMES = [
    '',
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  const { data: staffData = [], isLoading } = useQuery({
    queryKey: ['staff'],
    queryFn: async () => {
      const res = await staffApi.getStaff({ showInactive: false });
      if (res && (res.success === false || res.Success === false)) {
        throw new Error(res.message || res.Message || 'Failed to load staff');
      }
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });

  const { data: subjectsData = [] } = useQuery({
    queryKey: ['subjects'],
    queryFn: async () => {
      const res = await staffApi.getSubjects();
      if (res && (res.success === false || res.Success === false)) return [];
      return res?.data ?? [];
    },
    enabled: dialogOpen,
  });

  const { data: sessionsData = [] } = useQuery({
    queryKey: ['academicSessions'],
    queryFn: async () => {
      const res = await academicApi.getSessions();
      return res?.data ?? res ?? [];
    },
    enabled: dialogOpen,
  });

  const { data: classesData = [] } = useQuery({
    queryKey: ['classes', formData.academicSessionId || 'default'],
    queryFn: async () => {
      const sessionId = formData.academicSessionId || null;
      const res = await academicApi.getClasses(sessionId);
      return res?.data ?? res ?? [];
    },
    enabled: dialogOpen,
  });

  const { data: formSections = [] } = useQuery({
    queryKey: ['sections', formData.classId, formData.academicSessionId],
    queryFn: async () => {
      if (!formData.classId) return [];
      const res = await academicApi.getSections(
        formData.classId,
        formData.academicSessionId || null
      );
      return res?.data ?? res ?? [];
    },
    enabled: !!formData.classId && dialogOpen,
  });

  const subjects = Array.isArray(subjectsData) ? subjectsData : [];
  const sessions = Array.isArray(sessionsData) ? sessionsData : [];
  const classes = Array.isArray(classesData) ? classesData : [];

  const createMutation = useMutation({
    mutationFn: staffApi.createStaff,
    onSuccess: (response, payload) => {
      const ok = response && (response.success === true || response.Success === true);
      const message = response?.message || response?.Message;
      const welcome = payload?.sendWelcomeEmail === true;
      if (ok) {
        const base = message || 'Staff member created successfully';
        toast.success(
          welcome
            ? `${base} A welcome email will be sent to their address.`
            : base
        );
        queryClient.invalidateQueries({ queryKey: ['staff'] });
        setDialogOpen(false);
        resetForm();
      } else {
        toast.error(getApiErrorMessage(response || {}, 'Failed to create staff member'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Failed to create staff member') : 'Failed to create staff member');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => staffApi.updateStaff(id, data),
    onSuccess: (response) => {
      const ok = response && (response.success === true || response.Success === true);
      const message = response?.message || response?.Message;
      if (ok) {
        toast.success(message || 'Staff member updated successfully');
        queryClient.invalidateQueries({ queryKey: ['staff'] });
        setDialogOpen(false);
        resetForm();
      } else {
        toast.error(getApiErrorMessage(response || {}, 'Failed to update staff member'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Failed to update staff member') : 'Failed to update staff member');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => staffApi.deleteStaff(id),
    onSuccess: (response) => {
      const ok = response && (response.success === true || response.Success === true);
      const message = response?.message || response?.Message;
      if (ok || response === undefined) {
        toast.success(message || 'Staff member deleted successfully');
        queryClient.invalidateQueries({ queryKey: ['staff'] });
      } else {
        toast.error(getApiErrorMessage(response || {}, 'Failed to delete staff member'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Failed to delete staff member') : 'Failed to delete staff member');
      queryClient.invalidateQueries({ queryKey: ['staff'] });
    },
  });

  const selectedStaffId = attendanceStaff?.id ?? attendanceStaff?.Id ?? null;

  const { data: staffAttendanceMonthlyRes } = useQuery({
    queryKey: ['staff-attendance-monthly', selectedStaffId, attendanceYear],
    queryFn: async () => {
      const res = await attendanceApi.getStaffMonthlySummary(
        selectedStaffId,
        attendanceYear,
      );
      return res?.data ?? res?.Data ?? res;
    },
    enabled: !!selectedStaffId && attendanceDialogOpen,
  });

  const staffAttendanceMonthlyItems =
    staffAttendanceMonthlyRes?.items ??
    staffAttendanceMonthlyRes?.Items ??
    [];

  const { data: staffAttendanceMonthDetailRes } = useQuery({
    queryKey: [
      'staff-attendance-month-detail',
      selectedStaffId,
      attendanceYear,
      attendanceMonth,
    ],
    queryFn: async () => {
      const res = await attendanceApi.getStaffMonthDetail(
        selectedStaffId,
        attendanceYear,
        attendanceMonth,
      );
      return res?.data ?? res?.Data ?? res;
    },
    enabled: !!selectedStaffId && attendanceDialogOpen && !!attendanceMonth,
  });

  const staffAttendanceDays =
    staffAttendanceMonthDetailRes?.items ??
    staffAttendanceMonthDetailRes?.Items ??
    [];

  const resetForm = () => {
    setFormData({
      staffCode: '',
      fullName: '',
      email: '',
      dateOfBirth: '',
      mobileNo: '',
      isTeaching: false,
      addressLine: '',
      dateOfJoining: '',
      subjectIds: [],
      classId: '',
      sectionId: '',
      academicSessionId: '',
      bankAccountNo: '',
      bankIfsc: '',
      bankName: '',
      bankAccountHolderName: '',
      basic: '',
      allowances: '',
      deductions: '',
    });
    setEditingStaff(null);
    setSendWelcomeEmail(true);
  };

  const buildPayload = () => {
    const payload = {
      staffCode: formData.staffCode,
      fullName: formData.fullName,
      email: formData.email,
      dateOfBirth: formData.dateOfBirth || null,
      mobileNo: formData.mobileNo,
      isTeaching: formData.isTeaching,
      addressLine: formData.addressLine || null,
      dateOfJoining: formData.dateOfJoining || null,
      subjectIds: Array.isArray(formData.subjectIds) ? formData.subjectIds.filter(Boolean) : [],
      classId: formData.classId || null,
      sectionId: formData.sectionId || null,
      academicSessionId: formData.academicSessionId || null,
      basic: formData.basic ? Number(formData.basic) : null,
      allowances: formData.allowances ? Number(formData.allowances) : null,
      deductions: formData.deductions ? Number(formData.deductions) : null,
      bankAccountNo: formData.bankAccountNo || null,
      bankIfsc: formData.bankIfsc || null,
      bankName: formData.bankName || null,
      bankAccountHolderName: formData.bankAccountHolderName || null,
    };
    return payload;
  };

  const handleViewBankDetails = async (staff) => {
    const staffId = staff?.id ?? staff?.Id;
    if (!staffId) {
      toast.error('Invalid staff');
      return;
    }
    setBankDialogOpen(true);
    setBankLoading(true);
    setBankDetails(null);
    try {
      const res = await staffApi.getStaffBankDetails(staffId);
      if (res && (res.success === false || res.Success === false)) {
        toast.error(getApiErrorMessage(res, 'Failed to load bank details'));
      }
      const data = res?.data ?? res?.Data ?? res;
      setBankDetails(data || null);
    } catch (err) {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? getApiErrorMessage(msg, 'Failed to load bank details')
          : 'Failed to load bank details'
      );
      setBankDetails(null);
    } finally {
      setBankLoading(false);
    }
  };

  const handleViewAttendance = (staff) => {
    setAttendanceStaff(staff);
    setAttendanceDialogOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = buildPayload();
    if (editingStaff) {
      const staffId = editingStaff.id ?? editingStaff.Id;
      updateMutation.mutate({ id: staffId, data: payload });
    } else {
      createMutation.mutate({
        ...payload,
        sendWelcomeEmail,
      });
    }
  };

  const handleEdit = async (staff) => {
    setEditingStaff(staff);
    const staffId = staff?.id ?? staff?.Id;
    const toDateStr = (v) => (v == null ? '' : (typeof v === 'string' ? v.split('T')[0] : v) || '');
    const isTeaching = staff.isTeaching ?? staff.IsTeaching ?? false;

    let classId = '';
    let sectionId = '';
    let academicSessionId = '';
    let subjectIds = [];

    let formBankAccountNo = '';
    let formBankIfsc = '';
    let formBankName = '';
    let formBankAccountHolderName = '';
    let formBasic = '';
    let formAllowances = '';
    let formDeductions = '';

    if (staffId) {
      const [assignmentRes, subjectsRes, bankRes, salaryRes] = await Promise.all([
        isTeaching ? staffApi.getStaffClassTeacherAssignment(staffId) : Promise.resolve(null),
        staffApi.getStaffSubjects(staffId),
        staffApi.getStaffBankDetails(staffId),
        staffApi.getStaffSalaryStructure(staffId),
      ]);

      if (subjectsRes?.data && Array.isArray(subjectsRes.data)) {
        subjectIds = subjectsRes.data.map((s) => s.SubjectId ?? s.subjectId ?? s.id ?? s.Id).filter(Boolean);
      }

      if (isTeaching && assignmentRes && assignmentRes.success !== false && assignmentRes.Success !== false) {
        const a = assignmentRes?.data ?? assignmentRes?.Data;
        if (a && typeof a === 'object' && !Array.isArray(a)) {
          const c = [a.classId, a.ClassId].find((v) => v != null);
          const s = [a.sectionId, a.SectionId].find((v) => v != null);
          const sess = [a.academicSessionId, a.AcademicSessionId].find((v) => v != null);
          if (c != null) classId = String(c);
          if (s != null) sectionId = String(s);
          if (sess != null) academicSessionId = String(sess);
        }
      }

      const bankData = bankRes?.data ?? bankRes?.Data ?? bankRes;
      const salaryData = salaryRes?.data ?? salaryRes?.Data ?? salaryRes;

      if (bankData && typeof bankData === 'object') {
        formBankAccountNo = bankData.accountNo ?? bankData.AccountNo ?? '';
        formBankIfsc = bankData.ifscCode ?? bankData.IfscCode ?? '';
        formBankName = bankData.bankName ?? bankData.BankName ?? '';
        formBankAccountHolderName =
          bankData.accountHolderName ?? bankData.AccountHolderName ?? '';
      }

      if (salaryData && typeof salaryData === 'object') {
        formBasic = String(salaryData.basic ?? salaryData.Basic ?? '');
        formAllowances = String(salaryData.allowances ?? salaryData.Allowances ?? '');
        formDeductions = String(salaryData.deductions ?? salaryData.Deductions ?? '');
      }
    }

    setFormData({
      staffCode: staff.staffCode ?? staff.StaffCode ?? '',
      fullName: staff.fullName ?? staff.FullName ?? '',
      email: staff.email ?? staff.Email ?? '',
      dateOfBirth: toDateStr(staff.dateOfBirth ?? staff.DateOfBirth),
      mobileNo: staff.mobileNo ?? staff.MobileNo ?? '',
      isTeaching,
      addressLine: staff.addressLine ?? staff.AddressLine ?? '',
      dateOfJoining: toDateStr(staff.dateOfJoining ?? staff.DateOfJoining),
      subjectIds,
      classId,
      sectionId,
      academicSessionId,
      bankAccountNo: formBankAccountNo,
      bankIfsc: formBankIfsc,
      bankName: formBankName,
      bankAccountHolderName: formBankAccountHolderName,
      basic: formBasic,
      allowances: formAllowances,
      deductions: formDeductions,
    });
    setDialogOpen(true);
  };

  const handleDelete = (staff) => {
    const id = staff?.id ?? staff?.Id ?? staff;
    if (!id) {
      toast.error('Invalid staff');
      return;
    }
    setConfirmConfig({
      title: 'Delete staff member',
      description: 'Are you sure you want to delete this staff member?',
      confirmLabel: 'Delete',
      variant: 'destructive',
      onConfirm: () => deleteMutation.mutate(String(id)),
    });
    setConfirmOpen(true);
  };

  const staffList = Array.isArray(staffData)
    ? staffData
    : Array.isArray(staffData?.data ?? staffData?.Data)
    ? (staffData.data ?? staffData.Data)
    : [];

  const filteredStaff = staffList.filter((staff) => {
    const name = (staff.fullName ?? staff.FullName ?? '').toString();
    const code = (staff.staffCode ?? staff.StaffCode ?? '').toString();
    const email = (staff.email ?? staff.Email ?? '').toString();
    const term = searchTerm.toLowerCase();
    return (
      name.toLowerCase().includes(term) ||
      code.toLowerCase().includes(term) ||
      email.toLowerCase().includes(term)
    );
  });

  const totalStaff = Array.isArray(filteredStaff) ? filteredStaff.length : 0;
  const totalPages = totalStaff > 0 ? Math.ceil(totalStaff / pageSize) : 1;
  const paginatedStaff =
    Array.isArray(filteredStaff)
      ? filteredStaff.slice((page - 1) * pageSize, page * pageSize)
      : [];

  return (
    <AppLayout>
      <PageHeader
        title={canManageStaff ? 'Staff' : 'Staff directory'}
        description={
          canManageStaff
            ? 'Manage teaching and non-teaching staff'
            : 'Teachers and staff (read-only) for choosing instructors when editing timetables. Contact an admin to add or change staff records.'
        }
        action={
          <PermissionGuard permission="Staff.Manage">
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={resetForm} data-testid="create-staff-btn">
                <UserPlus className="h-4 w-4 mr-2" />
                Add Staff
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] flex flex-col gap-0 p-0">
              <DialogHeader className="px-6 pt-6 pb-2 shrink-0">
                <DialogTitle>
                  {editingStaff ? 'Edit Staff' : 'Add Staff'}
                </DialogTitle>
                <DialogDescription>
                  {editingStaff
                    ? 'Update staff member information'
                    : 'Add a new staff member'}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
                <div className="overflow-y-auto px-6 pb-4 flex-1 min-h-0 max-h-[calc(90vh-8rem)]">
                <div className="space-y-4">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Basic details
                  </p>
                  {editingStaff && (
                    <div className="space-y-2">
                      <Label htmlFor="staffCode">Staff Code</Label>
                      <Input
                        id="staffCode"
                        value={formData.staffCode}
                        readOnly
                        className="bg-muted"
                        data-testid="staff-code-input"
                      />
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="fullName">Full Name *</Label>
                    <Input
                      id="fullName"
                      value={formData.fullName}
                      onChange={(e) =>
                        setFormData({ ...formData, fullName: e.target.value })
                      }
                      required
                      data-testid="staff-full-name-input"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email">Email *</Label>
                    <Input
                      id="email"
                      type="email"
                      value={formData.email}
                      onChange={(e) =>
                        setFormData({ ...formData, email: e.target.value })
                      }
                      required
                      data-testid="staff-email-input"
                    />
                  </div>

                  {!editingStaff && (
                    <div className="flex items-start gap-3 rounded-lg border bg-muted/40 px-3 py-3">
                      <Checkbox
                        id="send-welcome-email"
                        checked={sendWelcomeEmail}
                        onCheckedChange={(c) => setSendWelcomeEmail(c === true)}
                        data-testid="staff-send-welcome-email"
                      />
                      <div className="grid gap-1 leading-none">
                        <Label
                          htmlFor="send-welcome-email"
                          className="text-sm font-medium cursor-pointer"
                        >
                          Send welcome email
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          Sends a welcome message to the email above (uses your school’s existing email setup).
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="dateOfBirth">Date of Birth *</Label>
                    <Input
                      id="dateOfBirth"
                      type="date"
                      value={formData.dateOfBirth}
                      onChange={(e) =>
                        setFormData({ ...formData, dateOfBirth: e.target.value })
                      }
                      required
                      data-testid="staff-dob-input"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="mobileNo">Mobile Number *</Label>
                    <Input
                      id="mobileNo"
                      value={formData.mobileNo}
                      onChange={(e) =>
                        setFormData({ ...formData, mobileNo: e.target.value })
                      }
                      required
                      data-testid="staff-mobile-input"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="addressLine">Address</Label>
                    <Input
                      id="addressLine"
                      value={formData.addressLine}
                      onChange={(e) =>
                        setFormData({ ...formData, addressLine: e.target.value })
                      }
                      placeholder="Full address"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="dateOfJoining">Date of Joining</Label>
                    <Input
                      id="dateOfJoining"
                      type="date"
                      value={formData.dateOfJoining}
                      onChange={(e) =>
                        setFormData({ ...formData, dateOfJoining: e.target.value })
                      }
                    />
                  </div>

                  <div className="flex items-center space-x-2">
                    <Switch
                      id="isTeaching"
                      checked={formData.isTeaching}
                      onCheckedChange={(checked) =>
                        setFormData({ ...formData, isTeaching: checked })
                      }
                      data-testid="staff-is-teaching-toggle"
                    />
                    <Label htmlFor="isTeaching">Teaching Staff</Label>
                  </div>

                  {formData.isTeaching && (
                    <div className="space-y-2">
                      <Label>Subjects (select all that apply)</Label>
                      <div className="border rounded-md p-3 max-h-40 overflow-y-auto space-y-2">
                        {subjects.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No subjects found. Add subjects in the system first.</p>
                        ) : (
                          subjects.map((sub) => (
                            <div key={sub.id} className="flex items-center space-x-2">
                              <Checkbox
                                id={`subject-${sub.id}`}
                                checked={(formData.subjectIds || []).includes(sub.id)}
                                onCheckedChange={(checked) => {
                                  const ids = Array.isArray(formData.subjectIds) ? [...formData.subjectIds] : [];
                                  if (checked) ids.push(sub.id); else {
                                    const i = ids.indexOf(sub.id);
                                    if (i !== -1) ids.splice(i, 1);
                                  }
                                  setFormData({ ...formData, subjectIds: ids });
                                }}
                              />
                              <label htmlFor={`subject-${sub.id}`} className="text-sm cursor-pointer">
                                {sub.name || sub.Name}
                              </label>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  <div className="mt-4 space-y-3">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                      Bank details
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="bankAccountHolderName">Account holder name</Label>
                        <Input
                          id="bankAccountHolderName"
                          value={formData.bankAccountHolderName}
                          onChange={(e) =>
                            setFormData({ ...formData, bankAccountHolderName: e.target.value })
                          }
                          placeholder="e.g. John Doe"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="bankAccountNo">Account Number</Label>
                        <Input
                          id="bankAccountNo"
                          value={formData.bankAccountNo}
                          onChange={(e) =>
                            setFormData({ ...formData, bankAccountNo: e.target.value })
                          }
                          placeholder="e.g. 0123456789"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="bankIfsc">IFSC</Label>
                        <Input
                          id="bankIfsc"
                          value={formData.bankIfsc}
                          onChange={(e) =>
                            setFormData({ ...formData, bankIfsc: e.target.value.toUpperCase() })
                          }
                          placeholder="e.g. HDFC0001234"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="bankName">Bank Name</Label>
                        <Input
                          id="bankName"
                          value={formData.bankName}
                          onChange={(e) =>
                            setFormData({ ...formData, bankName: e.target.value })
                          }
                          placeholder="e.g. HDFC Bank"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                      Salary structure
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="basic">Basic</Label>
                        <Input
                          id="basic"
                          type="number"
                          min="0"
                          step="0.01"
                          value={formData.basic}
                          onChange={(e) =>
                            setFormData({ ...formData, basic: e.target.value })
                          }
                          placeholder="0.00"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="allowances">Allowances</Label>
                        <Input
                          id="allowances"
                          type="number"
                          min="0"
                          step="0.01"
                          value={formData.allowances}
                          onChange={(e) =>
                            setFormData({ ...formData, allowances: e.target.value })
                          }
                          placeholder="0.00"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="deductions">Deductions</Label>
                        <Input
                          id="deductions"
                          type="number"
                          min="0"
                          step="0.01"
                          value={formData.deductions}
                          onChange={(e) =>
                            setFormData({ ...formData, deductions: e.target.value })
                          }
                          placeholder="0.00"
                        />
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      These values are optional, but required for payroll generation.
                    </p>
                  </div>

                  {formData.isTeaching && (
                    <div className="space-y-2">
                      <Label className="text-muted-foreground">Class teacher (optional)</Label>
                      <p className="text-xs text-muted-foreground">
                        Select academic session first, then class and section. A teacher can be class teacher for one or more classes; each class/section has only one class teacher.
                      </p>
                      <div className="grid grid-cols-1 gap-2">
                        <div>
                          <Label className="text-xs">Academic session</Label>
                          <Select
                            value={(() => {
                              const sessionId = formData.academicSessionId || '';
                              if (!sessionId) return '';
                              const match = sessions.find((s) => {
                                const id = s.id ?? s.Id;
                                return id != null && String(id).toLowerCase() === String(sessionId).toLowerCase();
                              });
                              return match != null ? (match.id ?? match.Id) : sessionId;
                            })()}
                            onValueChange={(v) =>
                              setFormData({
                                ...formData,
                                academicSessionId: v,
                                classId: '',
                                sectionId: '',
                              })
                            }
                          >
                            <SelectTrigger><SelectValue placeholder="Select session" /></SelectTrigger>
                            <SelectContent>
                              {sessions.map((s) => {
                                const id = s.id ?? s.Id;
                                return <SelectItem key={id} value={id}>{s.name ?? s.Name ?? s.startDate}</SelectItem>;
                              })}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label className="text-xs">Class</Label>
                          <Select
                            value={(() => {
                              const classId = formData.classId || '';
                              if (!classId) return '';
                              const match = classes.find((c) => {
                                const id = c.id ?? c.Id;
                                return id != null && String(id).toLowerCase() === String(classId).toLowerCase();
                              });
                              return match != null ? (match.id ?? match.Id) : classId;
                            })()}
                            onValueChange={(v) => setFormData({ ...formData, classId: v, sectionId: '' })}
                          >
                            <SelectTrigger><SelectValue placeholder="Select class" /></SelectTrigger>
                            <SelectContent>
                              {classes.map((c) => {
                                const id = c.id ?? c.Id;
                                return <SelectItem key={id} value={id}>{c.name ?? c.Name}</SelectItem>;
                              })}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label className="text-xs">Section</Label>
                          <Select
                            value={(() => {
                              const sections = formSections || [];
                              const sectionId = formData.sectionId || '';
                              if (!sectionId) return '';
                              const match = sections.find((s) => {
                                const id = s.id ?? s.Id;
                                return id != null && String(id).toLowerCase() === String(sectionId).toLowerCase();
                              });
                              return match != null ? (match.id ?? match.Id) : sectionId;
                            })()}
                            onValueChange={(v) => setFormData({ ...formData, sectionId: v })}
                            disabled={!formData.classId}
                          >
                            <SelectTrigger><SelectValue placeholder="Select section" /></SelectTrigger>
                            <SelectContent>
                              {(formSections || []).map((s) => {
                                const id = s.id ?? s.Id;
                                return <SelectItem key={id} value={id}>{s.name ?? s.Name}</SelectItem>;
                              })}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                </div>
                <DialogFooter className="px-6 py-4 border-t shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={createMutation.isPending || updateMutation.isPending}
                    data-testid="staff-submit-btn"
                  >
                    {createMutation.isPending || updateMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : editingStaff ? (
                      'Update'
                    ) : (
                      'Add'
                    )}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
            </Dialog>
          </PermissionGuard>
        }
      />

      <div className="mb-4 relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by name, staff code, or email..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-10"
          data-testid="staff-search-input"
        />
      </div>

      <div className="bg-card border rounded-lg">
        {isLoading ? (
          <div className="flex items-center justify-center p-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff Code</TableHead>
                <TableHead>Full Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Mobile</TableHead>
                <TableHead>Date of Joining</TableHead>
                <TableHead>Type</TableHead>
                {canManageStaff ? <TableHead className="text-right">Actions</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
            {paginatedStaff && paginatedStaff.length > 0 ? (
              paginatedStaff.map((staff) => (
                  <TableRow key={staff.id ?? staff.Id}>
                    <TableCell className="font-mono text-sm">
                      {staff.staffCode ?? staff.StaffCode ?? '—'}
                    </TableCell>
                    <TableCell className="font-medium">{staff.fullName ?? staff.FullName ?? '—'}</TableCell>
                    <TableCell>{staff.email ?? staff.Email ?? '—'}</TableCell>
                    <TableCell>{staff.mobileNo ?? staff.MobileNo ?? '—'}</TableCell>
                    <TableCell>
                      {(() => {
                        const d = staff.dateOfJoining ?? staff.DateOfJoining;
                        return d ? (typeof d === 'string' ? d.split('T')[0] : d) : '—';
                      })()}
                    </TableCell>
                    <TableCell>
                      <Badge variant={(staff.isTeaching ?? staff.IsTeaching) ? 'default' : 'secondary'}>
                        {(staff.isTeaching ?? staff.IsTeaching) ? 'Teaching' : 'Non-Teaching'}
                      </Badge>
                    </TableCell>
                    {canManageStaff ? (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleViewBankDetails(staff)}
                            title="View bank details"
                          >
                            <DollarSign className="h-4 w-4" />
                          </Button>
                          <PermissionGuard permission="Staff.Manage">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleEdit(staff)}
                              data-testid={`edit-staff-${staff.id ?? staff.Id}`}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                          </PermissionGuard>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleViewAttendance(staff)}
                            title="View attendance"
                          >
                            <Calendar className="h-4 w-4" />
                          </Button>
                          <PermissionGuard permission="Staff.Manage">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDelete(staff)}
                              disabled={deleteMutation.isPending}
                              data-testid={`delete-staff-${staff.id ?? staff.Id}`}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </PermissionGuard>
                        </div>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))
            ) : (
                <TableRow>
                  <TableCell colSpan={canManageStaff ? 7 : 6} className="text-center py-12">
                    <p className="text-muted-foreground">
                      {searchTerm
                        ? 'No staff found matching your search.'
                        : canManageStaff
                          ? 'No staff found. Add your first staff member to get started.'
                          : 'No staff returned. If the list should not be empty, ask a school admin to confirm timetable permission and API access.'}
                    </p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </div>
      {totalStaff > pageSize && (
        <div className="flex items-center justify-between border-t px-4 py-3 mt-2">
          <p className="text-sm text-muted-foreground">
            Page {page} of {totalPages} ({totalStaff} staff)
          </p>
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious
                  href="#"
                  onClick={(e) => {
                    e.preventDefault();
                    setPage((p) => Math.max(1, p - 1));
                  }}
                  className={page <= 1 ? 'pointer-events-none opacity-50' : ''}
                />
              </PaginationItem>
              <PaginationItem>
                <PaginationNext
                  href="#"
                  onClick={(e) => {
                    e.preventDefault();
                    setPage((p) => Math.min(totalPages, p + 1));
                  }}
                  className={page >= totalPages ? 'pointer-events-none opacity-50' : ''}
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </div>
      )}
      <Dialog open={bankDialogOpen} onOpenChange={setBankDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bank details</DialogTitle>
            <DialogDescription>
              View bank information for this staff member.
            </DialogDescription>
          </DialogHeader>
          {bankLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : !bankDetails ? (
            <p className="text-sm text-muted-foreground py-4">
              No bank details found for this staff member.
            </p>
          ) : (
            <div className="space-y-2 py-2">
              <div className="flex justify-between text-sm">
                <span className="font-medium">Account holder</span>
                <span>{bankDetails.accountHolderName ?? bankDetails.AccountHolderName ?? '—'}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="font-medium">Account number</span>
                <span>{bankDetails.accountNo ?? bankDetails.AccountNo ?? '—'}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="font-medium">IFSC</span>
                <span>{bankDetails.ifscCode ?? bankDetails.IfscCode ?? '—'}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="font-medium">Bank name</span>
                <span>{bankDetails.bankName ?? bankDetails.BankName ?? '—'}</span>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={attendanceDialogOpen} onOpenChange={setAttendanceDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              Staff attendance
              {attendanceStaff && (
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                  ({attendanceStaff.fullName ?? attendanceStaff.FullName ?? '—'})
                </span>
              )}
            </DialogTitle>
            <DialogDescription>
              View monthly summary and day-wise attendance for this staff member.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-sm text-muted-foreground">
                Year: <span className="font-medium text-foreground">{attendanceYear}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">Month</span>
                <select
                  className="border rounded px-2 py-1 text-sm bg-background"
                  value={attendanceMonth}
                  onChange={(e) => setAttendanceMonth(Number(e.target.value))}
                >
                  {MONTH_NAMES.map((name, idx) =>
                    idx === 0 ? null : (
                      <option key={idx} value={idx}>
                        {name}
                      </option>
                    ),
                  )}
                </select>
              </div>
            </div>

            <div className="border rounded-md">
              <div className="px-3 py-2 border-b text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Monthly summary
              </div>
              {Array.isArray(staffAttendanceMonthlyItems) &&
              staffAttendanceMonthlyItems.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="border-b text-xs text-muted-foreground">
                        <th className="px-2 py-1 text-left">Month</th>
                        <th className="px-2 py-1 text-right">Present</th>
                        <th className="px-2 py-1 text-right">Absent</th>
                        <th className="px-2 py-1 text-right">Total days</th>
                        <th className="px-2 py-1 text-right">Percentage</th>
                      </tr>
                    </thead>
                    <tbody>
                      {staffAttendanceMonthlyItems.map((item, idx) => {
                        const m = item.month ?? item.Month;
                        const present = item.presentDays ?? item.PresentDays ?? 0;
                        const total = item.totalDays ?? item.TotalDays ?? 0;
                        const absent =
                          item.absentDays ??
                          item.AbsentDays ??
                          Math.max(total - present, 0);
                        const pct = Number(
                          item.percentage ?? item.Percentage ?? 0,
                        );
                        return (
                          <tr key={idx} className="border-b last:border-b-0">
                            <td className="px-2 py-1">
                              {MONTH_NAMES[m] || m}
                            </td>
                            <td className="px-2 py-1 text-right">{present}</td>
                            <td className="px-2 py-1 text-right">{absent}</td>
                            <td className="px-2 py-1 text-right">{total}</td>
                            <td className="px-2 py-1 text-right">
                              {pct.toFixed(1)}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="px-3 py-2 text-sm text-muted-foreground">
                  No attendance summary available.
                </p>
              )}
            </div>

            <div className="border rounded-md">
              <div className="px-3 py-2 border-b text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Day-wise attendance ({MONTH_NAMES[attendanceMonth]} {attendanceYear})
              </div>
              {Array.isArray(staffAttendanceDays) &&
              staffAttendanceDays.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="border-b text-xs text-muted-foreground">
                        <th className="px-2 py-1 text-left">Date</th>
                        <th className="px-2 py-1 text-left">Day</th>
                        <th className="px-2 py-1 text-left">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {staffAttendanceDays.map((d, idx) => {
                        const raw = d.date ?? d.Date;
                        const dateObj = raw ? new Date(raw) : null;
                        const dateStr = dateObj
                          ? dateObj.toISOString().slice(0, 10)
                          : '—';
                        const dayName = dateObj
                          ? dateObj.toLocaleDateString(undefined, {
                              weekday: 'short',
                            })
                          : '—';
                        const isPresent = d.isPresent ?? d.IsPresent ?? false;
                        return (
                          <tr
                            key={idx}
                            className="border-b last:border-b-0"
                          >
                            <td className="px-2 py-1">{dateStr}</td>
                            <td className="px-2 py-1">{dayName}</td>
                            <td className="px-2 py-1">
                              <span
                                className={
                                  isPresent
                                    ? 'text-green-600 font-medium'
                                    : 'text-red-600 font-medium'
                                }
                              >
                                {isPresent ? 'Present' : 'Absent'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="px-3 py-2 text-sm text-muted-foreground">
                  No attendance records for this month.
                </p>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={confirmConfig.title}
        description={confirmConfig.description}
        confirmLabel={confirmConfig.confirmLabel}
        variant={confirmConfig.variant}
        onConfirm={confirmConfig.onConfirm}
        loading={deleteMutation.isPending}
      />
    </AppLayout>
  );
};

export default StaffPage;
