import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { reportingApi, feesApi, attendanceApi, studentsApi } from '../lib/api';
import { formatDate, formatCurrency } from '../lib/utils';
import {
  monthRowAttendanceCounts,
  dayRecordToAttendanceDisplay,
} from '../lib/attendanceDisplayUtils';
import { Button } from '../components/ui/button';
import { Link } from 'react-router-dom';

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

const StudentProfilePage = () => {
  const { id } = useParams();
  const studentId = id;
  const currentYear = new Date().getFullYear();
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [txMonth, setTxMonth] = useState(0);
  const [txPage, setTxPage] = useState(1);
  const TX_PAGE_SIZE = 10;

  const { data: overviewRes } = useQuery({
    queryKey: ['student-profile', studentId],
    queryFn: async () => {
      const res = await reportingApi.getStudentOverview(studentId);
      return res?.data ?? res?.Data ?? res;
    },
    enabled: !!studentId,
  });

  const { data: recordRes } = useQuery({
    queryKey: ['student-record', studentId],
    queryFn: async () => {
      try {
        const res = await studentsApi.getStudent(studentId);
        if (res && (res.success === false || res.Success === false)) {
          return null;
        }
        return res?.data ?? res?.Data ?? res ?? null;
      } catch {
        return null;
      }
    },
    enabled: !!studentId,
    retry: false,
  });

  const overview = overviewRes || {};
  const record = recordRes && typeof recordRes === 'object' ? recordRes : {};
  /** Prefer reporting overview for class/section names; full record for extended fields */
  const student = { ...record, ...overview };

  const { data: feeSummaryRes } = useQuery({
    queryKey: ['student-fee-summary', studentId],
    queryFn: async () => {
      const res = await feesApi.getStudentFeeSummary(studentId);
      return res?.data ?? res?.Data ?? res;
    },
    enabled: !!studentId,
  });

  const feeSummary = feeSummaryRes || {};
  const totalDue = Number(feeSummary.totalDue ?? feeSummary.TotalDue ?? 0);
  const totalPaid = Number(feeSummary.totalPaid ?? feeSummary.TotalPaid ?? 0);
  const pending = Number(feeSummary.pending ?? feeSummary.Pending ?? 0);

  const { data: attendanceRes } = useQuery({
    queryKey: ['student-attendance-monthly', studentId, currentYear],
    queryFn: async () => {
      const res = await attendanceApi.getStudentMonthlySummary(studentId, currentYear);
      const data = res?.data ?? res?.Data ?? res;
      return data;
    },
    enabled: !!studentId,
  });

  const attendanceItems =
    attendanceRes?.items ??
    attendanceRes?.Items ??
    [];

  const { data: attendanceDetailRes } = useQuery({
    queryKey: ['student-attendance-month-detail', studentId, currentYear, selectedMonth],
    queryFn: async () => {
      if (!selectedMonth) return null;
      const res = await attendanceApi.getStudentMonthDetail(
        studentId,
        currentYear,
        selectedMonth
      );
      return res?.data ?? res?.Data ?? res;
    },
    enabled: !!studentId && !!selectedMonth,
  });

  const attendanceDays =
    attendanceDetailRes?.items ??
    attendanceDetailRes?.Items ??
    [];

  const { data: txRes } = useQuery({
    queryKey: ['student-transactions', studentId, txMonth, txPage],
    queryFn: async () => {
      const params = {
        page: txPage,
        pageSize: TX_PAGE_SIZE,
        studentId,
      };
      if (txMonth && Number.isFinite(txMonth)) {
        params.year = currentYear;
        params.month = txMonth;
      }
      const res = await feesApi.getPayments(params);
      return res;
    },
    enabled: !!studentId,
    keepPreviousData: true,
  });

  const txList = (() => {
    if (!txRes) return [];
    if (Array.isArray(txRes)) return txRes;
    const raw =
      txRes?.data ??
      txRes?.Data ??
      txRes?.items ??
      txRes?.Items ??
      txRes?.payments ??
      txRes?.Payments;
    if (Array.isArray(raw)) return raw;
    if (raw && typeof raw === 'object' && Array.isArray(raw.items)) return raw.items;
    return [];
  })();

  const txTotalCount =
    txRes?.totalCount ??
    txRes?.TotalCount ??
    txRes?.data?.totalCount ??
    txRes?.data?.TotalCount ??
    (Array.isArray(txRes) ? txRes.length : 0);
  const txTotalPages = Math.max(
    1,
    Math.ceil(Number(txTotalCount || 0) / TX_PAGE_SIZE),
  );

  const className = student.className ?? student.ClassName ?? '';
  const sectionName = student.sectionName ?? student.SectionName ?? '';
  const rollNo = student.rollNo ?? student.RollNo;

  return (
    <AppLayout>
      <PageHeader
        title={student.fullName ?? student.FullName ?? 'Student profile'}
        description={student.admissionNo ?? student.AdmissionNo ?? ''}
        action={
          <Button variant="outline" asChild>
            <Link to="/students">Students</Link>
          </Button>
        }
      />

      <div className="min-w-0 max-w-full space-y-6">
        <div className="grid gap-6 md:grid-cols-3">
          <div className="rounded-lg border bg-card p-4 md:col-span-2">
            <h2 className="mb-3 text-sm font-semibold">Basic details</h2>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Name</dt>
                <dd>{student.fullName ?? student.FullName ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Admission No</dt>
                <dd>{student.admissionNo ?? student.AdmissionNo ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Roll no.</dt>
                <dd>{rollNo != null && rollNo !== '' ? rollNo : '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Date of birth</dt>
                <dd>{formatDate(student.dateOfBirth ?? student.DateOfBirth)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Class</dt>
                <dd>{className || '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Section</dt>
                <dd>{sectionName || '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Blood group</dt>
                <dd>{student.bloodGroup ?? student.BloodGroup ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Parent mobile</dt>
                <dd>{student.parentMobileNo ?? student.ParentMobileNo ?? '—'}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="break-all">{student.email ?? student.Email ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Father</dt>
                <dd>{student.fatherName ?? student.FatherName ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Mother</dt>
                <dd>{student.motherName ?? student.MotherName ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Father occupation</dt>
                <dd>{student.fatherOccupation ?? student.FatherOccupation ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Mother occupation</dt>
                <dd>{student.motherOccupation ?? student.MotherOccupation ?? '—'}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Address</dt>
                <dd className="break-words">{student.addressLine ?? student.AddressLine ?? '—'}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-lg border bg-card p-4">
            <h2 className="mb-3 text-sm font-semibold">Fee summary</h2>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total due</span>
                <span>{formatCurrency(totalDue)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total paid</span>
                <span>{formatCurrency(totalPaid)}</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span className="text-muted-foreground">Pending</span>
                <span className={pending > 0 ? 'text-red-600' : ''}>{formatCurrency(pending)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold">Identity & academics</h2>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-muted-foreground">Student Aadhaar</dt>
              <dd className="font-mono text-xs">{student.aadharNo ?? student.AadharNo ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Father Aadhaar</dt>
              <dd className="font-mono text-xs">{student.fatherAadharNo ?? student.FatherAadharNo ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Mother Aadhaar</dt>
              <dd className="font-mono text-xs">{student.motherAadharNo ?? student.MotherAadharNo ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">UDISE</dt>
              <dd>{student.udiseNo ?? student.UdiseNo ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">PEN</dt>
              <dd>{student.penNo ?? student.PenNo ?? '—'}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold">Bank (student)</h2>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Bank name</dt>
              <dd>{student.bankName ?? student.BankName ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Branch</dt>
              <dd>{student.bankBranch ?? student.BankBranch ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Account no.</dt>
              <dd className="font-mono text-xs">{student.bankAccountNo ?? student.BankAccountNo ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">IFSC</dt>
              <dd className="font-mono text-xs">{student.bankIfsc ?? student.BankIfsc ?? '—'}</dd>
            </div>
          </dl>
        </div>

      <div className="rounded-lg border bg-card p-4">
        <h2 className="mb-3 text-sm font-semibold">
          Attendance – {currentYear}
        </h2>
        <p className="mb-3 text-xs text-muted-foreground">
          Percentage includes leave as present (same as school reports).
        </p>
        {Array.isArray(attendanceItems) && attendanceItems.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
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
                      <td className="px-2 py-1">
                        {MONTH_NAMES[m] || m}
                      </td>
                      <td className="px-2 py-1 text-right">{present}</td>
                      <td className="px-2 py-1 text-right">{leave}</td>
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
          <p className="text-sm text-muted-foreground">
            No attendance records for this year.
          </p>
        )}
      </div>

      <div className="rounded-lg border bg-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Fee payments (transactions)</h2>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Month</span>
            <select
              className="border rounded px-2 py-1 text-sm bg-background"
              value={txMonth}
              onChange={(e) => {
                setTxMonth(Number(e.target.value));
                setTxPage(1);
              }}
            >
              <option value={0}>All</option>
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

        {Array.isArray(txList) && txList.length > 0 ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="px-2 py-1 text-left">Date</th>
                    <th className="px-2 py-1 text-left">Receipt</th>
                    <th className="px-2 py-1 text-right">Amount (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {txList.map((p, idx) => {
                    const rawDate = p.paymentDate ?? p.PaymentDate;
                    const d = rawDate ? new Date(rawDate) : null;
                    const dateStr = d
                      ? d.toISOString().slice(0, 10)
                      : '—';
                    const receipt = p.receiptNumber ?? p.ReceiptNumber ?? '—';
                    const amt = Number(
                      p.amountPaid ?? p.AmountPaid ?? 0,
                    );
                    return (
                      <tr key={idx} className="border-b last:border-b-0">
                        <td className="px-2 py-1">{dateStr}</td>
                        <td className="px-2 py-1">{receipt}</td>
                        <td className="px-2 py-1 text-right">
                          {amt.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-end gap-3 mt-3 text-xs">
              <span className="text-muted-foreground">
                Page {txPage} of {txTotalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="border rounded px-2 py-1 disabled:opacity-50"
                  onClick={() => setTxPage((p) => Math.max(1, p - 1))}
                  disabled={txPage <= 1}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="border rounded px-2 py-1 disabled:opacity-50"
                  onClick={() =>
                    setTxPage((p) =>
                      p < txTotalPages ? p + 1 : p,
                    )
                  }
                  disabled={txPage >= txTotalPages}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            No fee payments found for this student.
          </p>
        )}
      </div>

      <div className="rounded-lg border bg-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Attendance detail by day</h2>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Month</span>
            <select
              className="border rounded px-2 py-1 text-sm bg-background"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
            >
              {MONTH_NAMES.map((name, idx) =>
                idx === 0 ? null : (
                  <option key={idx} value={idx}>
                    {name}
                  </option>
                )
              )}
            </select>
          </div>
        </div>

        {Array.isArray(attendanceDays) && attendanceDays.length > 0 ? (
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
                {attendanceDays.map((d, idx) => {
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
          <p className="text-sm text-muted-foreground">
            No attendance records for this month.
          </p>
        )}
      </div>
      </div>
    </AppLayout>
  );
};

export default StudentProfilePage;

