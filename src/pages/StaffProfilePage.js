import React, { useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useQueries } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { staffApi, reportingApi, attendanceApi, academicApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatCurrency } from '../lib/utils';
import {
  monthRowAttendanceCounts,
  dayRecordToAttendanceDisplay,
} from '../lib/attendanceDisplayUtils';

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

function academicSessionDisplayName(session) {
  if (!session || typeof session !== 'object') return '';
  const name =
    session.name ??
    session.Name ??
    session.sessionName ??
    session.SessionName ??
    session.title ??
    session.Title;
  if (name != null && String(name).trim() !== '') return String(name).trim();
  const y1 = session.startYear ?? session.StartYear;
  const y2 = session.endYear ?? session.EndYear;
  if (y1 != null && y2 != null) return `${y1}–${y2}`;
  return '';
}

const StaffProfilePage = () => {
  const { id } = useParams();
  const staffId = id;
  const currentYear = new Date().getFullYear();
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const { hasPermission } = useAuth();

  const canViewPayrollSummary =
    hasPermission('Reporting.Staff.Payroll') ||
    hasPermission('Payroll.View.All') ||
    hasPermission('Payroll.Generate.All') ||
    hasPermission('Payroll.Pay.All');

  const { data: staffRes, isLoading: staffLoading, error: staffError } = useQuery({
    queryKey: ['staff-profile', staffId],
    queryFn: async () => {
      const res = await staffApi.getStaffById(staffId);
      if (res && (res.success === false || res.Success === false)) {
        throw new Error(res.message || res.Message || 'Failed to load staff');
      }
      return res?.data ?? res?.Data ?? res;
    },
    enabled: !!staffId,
  });

  const staff = staffRes || {};
  const isTeaching = staff.isTeaching ?? staff.IsTeaching ?? false;

  const { data: subjectsRes } = useQuery({
    queryKey: ['staff-profile-subjects', staffId],
    queryFn: () => staffApi.getStaffSubjects(staffId),
    enabled: !!staffId,
  });

  const { data: assignmentsRes } = useQuery({
    queryKey: ['staff-profile-assignments', staffId],
    queryFn: () => staffApi.getStaffClassTeacherAssignments(staffId),
    enabled: !!staffId && isTeaching,
  });

  const { data: bankRes } = useQuery({
    queryKey: ['staff-profile-bank', staffId],
    queryFn: () => staffApi.getStaffBankDetails(staffId),
    enabled: !!staffId,
  });

  const { data: salaryRes } = useQuery({
    queryKey: ['staff-profile-salary', staffId],
    queryFn: () => staffApi.getStaffSalaryStructure(staffId),
    enabled: !!staffId,
  });

  const { data: attendanceRes } = useQuery({
    queryKey: ['staff-attendance-monthly', staffId, currentYear],
    queryFn: async () => {
      const res = await attendanceApi.getStaffMonthlySummary(staffId, currentYear);
      return res?.data ?? res?.Data ?? res;
    },
    enabled: !!staffId,
  });

  const { data: attendanceDetailRes } = useQuery({
    queryKey: ['staff-attendance-month-detail', staffId, currentYear, selectedMonth],
    queryFn: async () => {
      if (!selectedMonth) return null;
      const res = await attendanceApi.getStaffMonthDetail(staffId, currentYear, selectedMonth);
      return res?.data ?? res?.Data ?? res;
    },
    enabled: !!staffId && !!selectedMonth,
  });

  const { data: payrollRes } = useQuery({
    queryKey: ['staff-profile-payroll', staffId, currentYear],
    queryFn: async () => {
      const res = await reportingApi.getStaffPayroll(staffId, currentYear);
      return res?.data ?? res?.Data ?? res;
    },
    enabled: !!staffId && canViewPayrollSummary,
    retry: false,
  });

  const subjectList = useMemo(() => {
    const raw = subjectsRes?.data ?? subjectsRes?.Data ?? subjectsRes;
    if (!raw) return [];
    const arr = Array.isArray(raw) ? raw : [];
    return arr.map((s) => ({
      id: s.subjectId ?? s.SubjectId ?? s.id ?? s.Id,
      name: s.subjectName ?? s.SubjectName ?? s.name ?? s.Name ?? 'Subject',
    }));
  }, [subjectsRes]);

  const assignmentRows = useMemo(() => {
    const raw = assignmentsRes?.data ?? assignmentsRes?.Data ?? assignmentsRes;
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    const items = raw.items ?? raw.Items;
    if (Array.isArray(items)) return items;
    if (typeof raw === 'object' && (raw.classId != null || raw.ClassId != null)) return [raw];
    return [];
  }, [assignmentsRes]);

  const assignmentsForLookups = useMemo(() => {
    const deduped = [];
    const seen = new Set();
    assignmentRows.forEach((row) => {
      const classId = row.classId ?? row.ClassId ?? row.class_id;
      const sectionId = row.sectionId ?? row.SectionId ?? row.section_id;
      const academicSessionId =
        row.academicSessionId ?? row.AcademicSessionId ?? row.academic_session_id;
      if (!classId || !sectionId) return;
      const key = `${String(classId).toLowerCase()}::${String(sectionId).toLowerCase()}::${String(academicSessionId ?? '').toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      deduped.push({ classId, sectionId, academicSessionId });
    });
    return deduped;
  }, [assignmentRows]);

  const enableAssignmentLookups =
    !!staffId && isTeaching && assignmentsForLookups.length > 0;

  const { data: sessionsListRes } = useQuery({
    queryKey: ['academic-sessions', 'staff-profile', staffId],
    queryFn: async () => {
      const res = await academicApi.getSessions();
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    enabled: enableAssignmentLookups,
  });

  const { data: classesListRes } = useQuery({
    queryKey: ['classes', 'staff-profile', staffId],
    queryFn: async () => {
      const res = await academicApi.getClasses();
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    enabled: enableAssignmentLookups,
  });

  const sectionQueries = useQueries({
    queries: assignmentsForLookups.map((a) => ({
      queryKey: ['sections', a.classId, a.academicSessionId ?? 'default', 'staff-profile', staffId],
      queryFn: async () => {
        const res = await academicApi.getSections(a.classId, a.academicSessionId || null);
        const list = res?.data ?? res?.Data ?? res;
        return Array.isArray(list) ? list : [];
      },
      enabled: enableAssignmentLookups && !!a.classId,
    })),
  });

  const sessionMap = useMemo(() => {
    const map = {};
    const sessions = Array.isArray(sessionsListRes) ? sessionsListRes : [];
    sessions.forEach((s) => {
      const id = s?.id ?? s?.Id;
      if (id == null) return;
      const label = academicSessionDisplayName(s);
      map[String(id).toLowerCase()] = label || `Session ${id}`;
    });
    return map;
  }, [sessionsListRes]);

  const classMap = useMemo(() => {
    const map = {};
    const classes = Array.isArray(classesListRes) ? classesListRes : [];
    classes.forEach((c) => {
      const id = c?.id ?? c?.Id;
      if (id == null) return;
      map[String(id).toLowerCase()] = c?.name ?? c?.Name ?? 'Class';
    });
    return map;
  }, [classesListRes]);

  const sectionMap = useMemo(() => {
    const map = {};
    sectionQueries.forEach((q) => {
      const list = q.data;
      if (!Array.isArray(list)) return;
      list.forEach((sec) => {
        const id = sec?.id ?? sec?.Id;
        if (id == null) return;
        map[String(id).toLowerCase()] = sec?.name ?? sec?.Name ?? 'Section';
      });
    });
    return map;
  }, [sectionQueries]);

  const bank = bankRes?.data ?? bankRes?.Data ?? bankRes;
  const salary = salaryRes?.data ?? salaryRes?.Data ?? salaryRes;

  const attendanceItems =
    attendanceRes?.items ??
    attendanceRes?.Items ??
    [];
  const attendanceDays =
    attendanceDetailRes?.items ??
    attendanceDetailRes?.Items ??
    [];

  const payrollSummary = payrollRes && typeof payrollRes === 'object' ? payrollRes : null;
  const payrollItems =
    payrollSummary?.payroll ??
    payrollSummary?.Payroll ??
    [];

  if (staffLoading) {
    return (
      <AppLayout>
        <div className="text-sm text-muted-foreground">Loading staff profile…</div>
      </AppLayout>
    );
  }

  if (!staffLoading && (staffError || !(staff.id ?? staff.Id))) {
    return (
      <AppLayout>
        <PageHeader title="Staff profile" description="Could not load this staff member." />
        <Button variant="outline" asChild>
          <Link to="/staff">Back to staff directory</Link>
        </Button>
      </AppLayout>
    );
  }

  const fullName = staff.fullName ?? staff.FullName ?? 'Staff';
  const code = staff.staffCode ?? staff.StaffCode ?? '';

  const resolveClassLabel = (row) => {
    const classId = row.classId ?? row.ClassId;
    if (classId != null) {
      const mapped = classMap[String(classId).toLowerCase()];
      if (mapped) return mapped;
    }
    const fromApi = row.className ?? row.ClassName;
    if (fromApi != null && String(fromApi).trim() !== '') return String(fromApi);
    return classId != null ? String(classId) : '—';
  };

  const resolveSectionLabel = (row) => {
    const sectionId = row.sectionId ?? row.SectionId;
    if (sectionId != null) {
      const mapped = sectionMap[String(sectionId).toLowerCase()];
      if (mapped) return mapped;
    }
    const fromApi = row.sectionName ?? row.SectionName;
    if (fromApi != null && String(fromApi).trim() !== '') return String(fromApi);
    return sectionId != null ? String(sectionId) : '—';
  };

  const resolveSessionLabel = (row) => {
    const sessionId =
      row.academicSessionId ?? row.AcademicSessionId ?? row.academic_session_id;
    if (sessionId != null) {
      const mapped = sessionMap[String(sessionId).toLowerCase()];
      if (mapped) return mapped;
    }
    const fromApi =
      row.sessionName ??
      row.SessionName ??
      row.academicSessionName ??
      row.AcademicSessionName;
    if (fromApi != null && String(fromApi).trim() !== '') return String(fromApi);
    return sessionId != null ? String(sessionId) : '—';
  };

  return (
    <AppLayout>
      <PageHeader
        title={fullName}
        description={code ? `Staff code: ${code}` : 'Teacher / staff profile'}
        action={
          <div className="flex min-w-0 flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link to="/staff">Staff directory</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/dashboard">Dashboard</Link>
            </Button>
            {(hasPermission('Leave.Approve') ||
              hasPermission('Leave.Approve.All')) && (
              <Button variant="outline" asChild>
                <Link to="/leave-requests">Leave requests</Link>
              </Button>
            )}
          </div>
        }
      />

      <div className="min-w-0 max-w-full space-y-6">
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-lg border bg-card p-4 lg:col-span-2">
            <h2 className="mb-3 text-sm font-semibold">Contact & employment</h2>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Email</dt>
                <dd className="break-all">{staff.email ?? staff.Email ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Mobile</dt>
                <dd>{staff.mobileNo ?? staff.MobileNo ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Date of birth</dt>
                <dd>{formatDate(staff.dateOfBirth ?? staff.DateOfBirth)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Date of joining</dt>
                <dd>{formatDate(staff.dateOfJoining ?? staff.DateOfJoining)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Role type</dt>
                <dd>
                  {isTeaching ? (
                    <Badge>Teaching</Badge>
                  ) : (
                    <Badge variant="secondary">Non-teaching</Badge>
                  )}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Address</dt>
                <dd className="break-words">{staff.addressLine ?? staff.AddressLine ?? '—'}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-lg border bg-card p-4">
            <h2 className="mb-3 text-sm font-semibold">Salary structure</h2>
            {salary && typeof salary === 'object' ? (
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Basic</dt>
                  <dd>{formatCurrency(Number(salary.basic ?? salary.Basic ?? 0))}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Allowances</dt>
                  <dd>{formatCurrency(Number(salary.allowances ?? salary.Allowances ?? 0))}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Deductions</dt>
                  <dd>{formatCurrency(Number(salary.deductions ?? salary.Deductions ?? 0))}</dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">No salary structure on file.</p>
            )}
          </div>
        </div>

        {isTeaching && (
          <div className="rounded-lg border bg-card p-4">
            <h2 className="mb-3 text-sm font-semibold">Subjects & class assignments</h2>
            {subjectList.length > 0 ? (
              <div className="mb-4 flex flex-wrap gap-2">
                {subjectList.map((s) => (
                  <Badge key={s.id || s.name} variant="outline">
                    {s.name}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="mb-4 text-sm text-muted-foreground">No subjects assigned.</p>
            )}

            {assignmentRows.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b text-xs text-muted-foreground">
                      <th className="px-2 py-1 text-left">Class</th>
                      <th className="px-2 py-1 text-left">Section</th>
                      <th className="px-2 py-1 text-left">Session</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assignmentRows.map((row, idx) => {
                      const classId = row.classId ?? row.ClassId;
                      const sectionId = row.sectionId ?? row.SectionId;
                      const sessionId =
                        row.academicSessionId ?? row.AcademicSessionId ?? row.academic_session_id;
                      const rowKey = [
                        classId != null ? String(classId) : 'c',
                        sectionId != null ? String(sectionId) : 's',
                        sessionId != null ? String(sessionId) : 'sess',
                        idx,
                      ].join('-');
                      return (
                        <tr key={rowKey} className="border-b last:border-b-0">
                          <td className="px-2 py-1">{resolveClassLabel(row)}</td>
                          <td className="px-2 py-1">{resolveSectionLabel(row)}</td>
                          <td className="px-2 py-1">{resolveSessionLabel(row)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No class-teacher assignments.</p>
            )}
          </div>
        )}

        <div className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold">Bank details</h2>
          {bank && typeof bank === 'object' ? (
            <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Account holder</dt>
                <dd>{bank.accountHolderName ?? bank.AccountHolderName ?? bank.bankAccountHolderName ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Bank</dt>
                <dd>{bank.bankName ?? bank.BankName ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Account no.</dt>
                <dd className="font-mono text-xs">{bank.accountNo ?? bank.AccountNo ?? bank.bankAccountNo ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">IFSC</dt>
                <dd className="font-mono text-xs">{bank.ifsc ?? bank.Ifsc ?? bank.bankIfsc ?? '—'}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">No bank details on file.</p>
          )}
        </div>

        {canViewPayrollSummary && (
          <div className="rounded-lg border bg-card p-4">
            <h2 className="mb-3 text-sm font-semibold">Payroll summary — {currentYear}</h2>
            {Array.isArray(payrollItems) && payrollItems.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b text-xs text-muted-foreground">
                      <th className="px-2 py-1 text-left">Month</th>
                      <th className="px-2 py-1 text-right">Gross</th>
                      <th className="px-2 py-1 text-right">Net</th>
                      <th className="px-2 py-1 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payrollItems.map((row, idx) => {
                      const m = row.month ?? row.Month ?? idx + 1;
                      const gross = Number(row.grossAmount ?? row.GrossAmount ?? row.gross ?? 0);
                      const net = Number(row.netAmount ?? row.NetAmount ?? row.net ?? 0);
                      const st = row.status ?? row.Status ?? '—';
                      return (
                        <tr key={idx} className="border-b last:border-b-0">
                          <td className="px-2 py-1">{MONTH_NAMES[m] || m}</td>
                          <td className="px-2 py-1 text-right">{formatCurrency(gross)}</td>
                          <td className="px-2 py-1 text-right">{formatCurrency(net)}</td>
                          <td className="px-2 py-1">{String(st)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No payroll rows for this year (or no access).</p>
            )}
          </div>
        )}

        <div className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold">Attendance — {currentYear}</h2>
          <p className="mb-3 text-xs text-muted-foreground">
            Percentage includes leave as present (same as school reports).
          </p>
          {Array.isArray(attendanceItems) && attendanceItems.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="px-2 py-1 text-left">Month</th>
                    <th className="px-2 py-1 text-right">Present</th>
                    <th className="px-2 py-1 text-right">Leave</th>
                    <th className="px-2 py-1 text-right">Absent</th>
                    <th className="px-2 py-1 text-right">Total days</th>
                    <th className="px-2 py-1 text-right">%</th>
                  </tr>
                </thead>
                <tbody>
                  {attendanceItems.map((item, idx) => {
                    const m = item.month ?? item.Month;
                    const { present, leave, absent, total, pct } =
                      monthRowAttendanceCounts(item);
                    return (
                      <tr key={idx} className="border-b last:border-b-0">
                        <td className="px-2 py-1">{MONTH_NAMES[m] || m}</td>
                        <td className="px-2 py-1 text-right">{present}</td>
                        <td className="px-2 py-1 text-right">{leave}</td>
                        <td className="px-2 py-1 text-right">{absent}</td>
                        <td className="px-2 py-1 text-right">{total}</td>
                        <td className="px-2 py-1 text-right">{pct.toFixed(1)}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No staff attendance for this year.</p>
          )}
        </div>

        <div className="rounded-lg border bg-card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Attendance by day</h2>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Month</span>
              <select
                className="rounded border bg-background px-2 py-1 text-sm"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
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
          {Array.isArray(attendanceDays) && attendanceDays.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="px-2 py-1 text-left">Date</th>
                    <th className="px-2 py-1 text-left">Day</th>
                    <th className="px-2 py-1 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {attendanceDays.map((d, idx) => {
                    const raw = d.date ?? d.Date;
                    const dateObj = raw ? new Date(raw) : null;
                    const dateStr = dateObj ? dateObj.toISOString().slice(0, 10) : '—';
                    const dayName = dateObj
                      ? dateObj.toLocaleDateString(undefined, { weekday: 'short' })
                      : '—';
                    const { label, className } = dayRecordToAttendanceDisplay(d);
                    return (
                      <tr key={idx} className="border-b last:border-b-0">
                        <td className="px-2 py-1">{dateStr}</td>
                        <td className="px-2 py-1">{dayName}</td>
                        <td className="px-2 py-1">
                          <span className={className}>{label}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No records for this month.</p>
          )}
        </div>
      </div>
    </AppLayout>
  );
};

export default StaffProfilePage;
