import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from '../components/ui/select';
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '../components/ui/table';
import { authApi, attendanceApi } from '../lib/api';
import {
  monthRowAttendanceCounts,
  dayRecordToAttendanceDisplay,
} from '../lib/attendanceDisplayUtils';
import { Loader2, Calendar as CalendarIcon } from 'lucide-react';

const yearsBack = 2;

const MyAttendancePage = () => {
  const [year, setYear] = useState(new Date().getFullYear());
  const [month, setMonth] = useState(new Date().getMonth() + 1);

  const { data: profileRes } = useQuery({
    queryKey: ['profile'],
    queryFn: () => authApi.getProfile(),
  });
  const profile = profileRes?.data ?? profileRes?.Data ?? profileRes ?? {};
  const role = profile.role ?? profile.Role ?? profile.roleName ?? '';
  const staffId = profile.staffId ?? profile.StaffId ?? null;
  const studentId = profile.studentId ?? profile.StudentId ?? null;

  const isStudent = role === 'Student';
  const isStaffOrTeacher = role === 'Staff' || role === 'Teacher';

  const years = useMemo(() => {
    const current = new Date().getFullYear();
    return Array.from({ length: yearsBack + 1 }).map((_, idx) => current - idx);
  }, []);

  const { data: summaryRes, isLoading: loadingSummary } = useQuery({
    queryKey: ['my-attendance-summary', role, staffId, studentId, year],
    queryFn: async () => {
      if (isStudent && studentId) {
        return attendanceApi.getStudentMonthlySummary(studentId, year);
      }
      if (isStaffOrTeacher && staffId) {
        return attendanceApi.getStaffMonthlySummary(staffId, year);
      }
      return null;
    },
    enabled: (isStudent && !!studentId) || (isStaffOrTeacher && !!staffId),
  });

  const { data: detailRes, isLoading: loadingDetail } = useQuery({
    queryKey: ['my-attendance-detail', role, staffId, studentId, year, month],
    queryFn: async () => {
      if (isStudent && studentId) {
        return attendanceApi.getStudentMonthDetail(studentId, year, month);
      }
      if (isStaffOrTeacher && staffId) {
        return attendanceApi.getStaffMonthDetail(staffId, year, month);
      }
      return null;
    },
    enabled: ((isStudent && !!studentId) || (isStaffOrTeacher && !!staffId)) && !!month,
  });

  const summary = summaryRes?.data ?? summaryRes?.Data ?? summaryRes ?? {};
  const detail = detailRes?.data ?? detailRes?.Data ?? detailRes ?? {};

  const monthSummary =
    Array.isArray(summary?.items ?? summary?.Items)
      ? summary.items ?? summary.Items
      : [];
  const days =
    Array.isArray(detail?.items ?? detail?.Items)
      ? detail.items ?? detail.Items
      : [];

  const title =
    role === 'Student'
      ? 'My Attendance'
      : role === 'Teacher'
        ? 'My Attendance (Teacher)'
        : 'My Attendance';

  const subtitle =
    role === 'Student'
      ? 'View your attendance summary and daily record.'
      : 'View your own attendance summary and daily record.';

  return (
    <AppLayout>
      <PageHeader title={title} description={subtitle} />

      {!isStudent && !isStaffOrTeacher ? (
        <Card>
          <CardContent className="pt-6">
            <p className="text-muted-foreground text-sm">
              My Attendance is available only for students, teachers, and staff.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid min-w-0 max-w-full gap-6 lg:grid-cols-2">
          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:space-y-0">
              <div className="flex min-w-0 items-center gap-2">
                <CalendarIcon className="h-5 w-5 shrink-0" />
                <CardTitle className="truncate sm:whitespace-normal sm:truncate-none">
                  Summary
                </CardTitle>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
                  <SelectTrigger className="h-8 w-[6.5rem] text-xs sm:w-28">
                    <SelectValue placeholder="Year" />
                  </SelectTrigger>
                  <SelectContent>
                    {years.map((y) => (
                      <SelectItem key={y} value={String(y)}>
                        {y}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
                  <SelectTrigger className="h-8 w-[6.5rem] text-xs sm:w-28">
                    <SelectValue placeholder="Month" />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 12 }).map((_, idx) => {
                      const m = idx + 1;
                      return (
                        <SelectItem key={m} value={String(m)}>
                          {m.toString().padStart(2, '0')}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent className="min-w-0">
              {loadingSummary ? (
                <div className="flex items-center justify-center py-8 text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin mr-2" />
                  Loading summary...
                </div>
              ) : monthSummary.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No attendance summary available for this year.
                </p>
              ) : (
                <div className="-mx-6 overflow-x-auto px-6">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="whitespace-nowrap">Month</TableHead>
                        <TableHead className="whitespace-nowrap text-right">Present</TableHead>
                        <TableHead className="whitespace-nowrap text-right">Leave</TableHead>
                        <TableHead className="whitespace-nowrap text-right">Absent</TableHead>
                        <TableHead className="whitespace-nowrap text-right">Total</TableHead>
                        <TableHead className="whitespace-nowrap text-right">%</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {monthSummary.map((m) => {
                        const name =
                          m.monthName ??
                          m.MonthName ??
                          m.month ??
                          m.Month ??
                          '';
                        const { present, leave, absent, total, pct } =
                          monthRowAttendanceCounts(m);
                        return (
                          <TableRow key={String(name)}>
                            <TableCell className="max-w-[8rem] break-words sm:max-w-none">
                              {name}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{present}</TableCell>
                            <TableCell className="text-right tabular-nums">{leave}</TableCell>
                            <TableCell className="text-right tabular-nums">{absent}</TableCell>
                            <TableCell className="text-right tabular-nums">{total}</TableCell>
                            <TableCell className="text-right tabular-nums">
                              {pct.toFixed(1)}%
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="min-w-0">
              <CardTitle className="break-words text-base leading-snug sm:text-lg">
                Daily details – {year}-{String(month).padStart(2, '0')}
              </CardTitle>
            </CardHeader>
            <CardContent className="min-w-0">
              {loadingDetail ? (
                <div className="flex items-center justify-center py-8 text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin mr-2" />
                  Loading daily record...
                </div>
              ) : days.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No attendance records for this month.
                </p>
              ) : (
                <div className="-mx-6 overflow-x-auto px-6">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="whitespace-nowrap">Date</TableHead>
                        <TableHead className="whitespace-nowrap">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {days.map((d, idx) => {
                        const rawDate = d.date ?? d.Date ?? '';
                        const date =
                          rawDate instanceof Date
                            ? rawDate.toISOString().slice(0, 10)
                            : typeof rawDate === 'string'
                              ? (rawDate.includes('T') ? rawDate.slice(0, 10) : rawDate.slice(0, 10))
                              : '';
                        const { label, className } =
                          dayRecordToAttendanceDisplay(d);
                        return (
                          <TableRow key={date ? `${date}-${idx}` : `day-${idx}`}>
                            <TableCell className="whitespace-nowrap font-mono text-sm">
                              {date}
                            </TableCell>
                            <TableCell className={`whitespace-nowrap ${className}`}>
                              {label}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </AppLayout>
  );
};

export default MyAttendancePage;
