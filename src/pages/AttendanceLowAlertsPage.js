import React, { useMemo, useState, useEffect } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { academicApi, attendanceApi, authApi, staffApi, studentsApi } from '../lib/api';
import { toast } from 'sonner';
import { AlertCircle, Loader2, MessageCircle, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { canShowWhatsAppBasicClientUi } from '../lib/schoolFeatures';
import {
  attendancePercentForCalendarMonth,
  buildAcademicSessionMonthPlan,
  mapInBatches,
  parseMonthlyAttendanceItems,
  weightedAttendancePercentForSessionMonths,
} from '../lib/attendanceAlertUtils';
import {
  buildStaffLowAttendanceWhatsAppText,
  buildStaffMonthlyLowAttendanceWhatsAppText,
  buildStudentLowAttendanceWhatsAppText,
  buildStudentMonthlyLowAttendanceWhatsAppText,
  buildWhatsAppUrl,
  normalizePhoneForWhatsApp,
} from '../lib/whatsappReminder';
import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert';

const PAGE_SIZE = 15;
const BATCH = 8;
/** Whole-session student scan: refuse above this so the UI does not load thousands of rows × many attendance API calls. */
const MAX_STUDENTS_ATTENDANCE_ALERT_RUN = 400;
/** Whole-staff scan cap (same pattern as students). */
const MAX_STAFF_ATTENDANCE_ALERT_RUN = 300;

const MONTH_ITEMS = [
  { value: '1', label: 'January' },
  { value: '2', label: 'February' },
  { value: '3', label: 'March' },
  { value: '4', label: 'April' },
  { value: '5', label: 'May' },
  { value: '6', label: 'June' },
  { value: '7', label: 'July' },
  { value: '8', label: 'August' },
  { value: '9', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

async function fetchSessionAttendancePercent(getMonthlySummary, entityId, calendarYears, monthKeys) {
  const summariesByYear = {};
  for (const calYear of calendarYears) {
    const res = await getMonthlySummary(entityId, calYear);
    summariesByYear[calYear] = parseMonthlyAttendanceItems(res);
  }
  return weightedAttendancePercentForSessionMonths(summariesByYear, monthKeys);
}

async function fetchMonthAttendancePercent(getMonthlySummary, entityId, calendarYear, month1to12) {
  const res = await getMonthlySummary(entityId, calendarYear);
  const items = parseMonthlyAttendanceItems(res);
  return attendancePercentForCalendarMonth(items, month1to12);
}

function pick(obj, keys) {
  for (const k of keys) {
    const v = obj?.[k];
    if (v != null && v !== '') return v;
  }
  return undefined;
}

function formatPeriodLabel(calendarYear, month1to12) {
  const y = Number(calendarYear);
  const m = Number(month1to12);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return '';
  return new Date(y, m - 1, 1).toLocaleString(undefined, { month: 'long', year: 'numeric' });
}

const AttendanceLowAlertsPage = () => {
  const { user } = useAuth();
  const perms = Array.isArray(user?.perm) ? user.perm : [];
  const canStudent = perms.includes('Attendance.Student.Manage');
  const canStaff = perms.includes('Attendance.Staff.Manage');
  const canAccess = canStudent || canStaff;

  const [mode, setMode] = useState(canStudent ? 'students' : 'staff');
  const [periodBasis, setPeriodBasis] = useState('session');
  const [sessionId, setSessionId] = useState('');
  const [reportYear, setReportYear] = useState(() => String(new Date().getFullYear()));
  const [reportMonth, setReportMonth] = useState(() => String(new Date().getMonth() + 1));
  const [thresholdInput, setThresholdInput] = useState('75');
  const [page, setPage] = useState(1);
  const [reportRows, setReportRows] = useState([]);
  /** School admin / full access: narrow roster; both set → getStudentByClass (efficient). Empty → whole session with cap. */
  const [filterClassId, setFilterClassId] = useState('');
  const [filterSectionId, setFilterSectionId] = useState('');

  useEffect(() => {
    if (mode === 'students' && !canStudent && canStaff) setMode('staff');
    if (mode === 'staff' && !canStaff && canStudent) setMode('students');
  }, [mode, canStudent, canStaff]);

  const { data: profile } = useQuery({
    queryKey: ['profile'],
    queryFn: () => authApi.getProfile(),
  });
  const profileData = profile?.data ?? profile?.Data ?? profile;

  const showWhatsApp = useMemo(() => {
    const merged =
      user?.schoolFeatures && typeof user.schoolFeatures === 'object'
        ? user.schoolFeatures
        : (profileData?.schoolFeatures ?? profileData?.SchoolFeatures);
    const has = (key) =>
      Boolean(key && merged && typeof merged === 'object' && merged[key] === true);
    return canShowWhatsAppBasicClientUi(has);
  }, [user?.schoolFeatures, profileData]);

  const schoolDisplayName =
    user?.schoolName ?? user?.SchoolName ?? profileData?.schoolName ?? profileData?.SchoolName ?? '';

  const { data: sessionsData = [] } = useQuery({
    queryKey: ['academic-sessions'],
    queryFn: async () => {
      const res = await academicApi.getSessions();
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    enabled: canAccess,
  });

  const activeSessionId = useMemo(() => {
    const active = (sessionsData || []).find((s) => s.isActive ?? s.IsActive);
    return active?.id ?? active?.Id ?? (sessionsData || [])[0]?.id ?? (sessionsData || [])[0]?.Id ?? '';
  }, [sessionsData]);

  useEffect(() => {
    if (!sessionId && activeSessionId) setSessionId(String(activeSessionId));
  }, [sessionId, activeSessionId]);

  useEffect(() => {
    setFilterSectionId('');
  }, [filterClassId, sessionId]);

  useEffect(() => {
    if (mode === 'staff') {
      setFilterClassId('');
      setFilterSectionId('');
    }
  }, [mode]);

  const selectedSession = useMemo(
    () => (sessionsData || []).find((s) => String(s.id ?? s.Id) === String(sessionId)),
    [sessionsData, sessionId]
  );

  const sessionLabel = useMemo(() => {
    const n = (selectedSession?.name ?? selectedSession?.Name ?? '').trim();
    return n || sessionId || '—';
  }, [selectedSession, sessionId]);

  const sessionPlan = useMemo(() => {
    if (!selectedSession) {
      return { monthKeys: null, calendarYears: null, error: sessionId ? 'Session not found.' : 'Select an academic session.' };
    }
    return buildAcademicSessionMonthPlan(selectedSession);
  }, [selectedSession, sessionId]);

  const calendarYearNum = Number(reportYear);
  const calendarMonthNum = Number(reportMonth);
  const periodLabel = useMemo(
    () => formatPeriodLabel(calendarYearNum, calendarMonthNum),
    [calendarYearNum, calendarMonthNum]
  );

  const monthOutsideSession = useMemo(() => {
    if (periodBasis !== 'monthly') return false;
    const keys = sessionPlan.monthKeys;
    if (!keys || !(keys instanceof Set) || keys.size === 0) return false;
    if (!Number.isFinite(calendarYearNum) || !Number.isFinite(calendarMonthNum)) return false;
    return !keys.has(`${calendarYearNum}-${calendarMonthNum}`);
  }, [periodBasis, sessionPlan.monthKeys, calendarYearNum, calendarMonthNum]);

  const yearOptions = useMemo(() => {
    const y = new Date().getFullYear();
    const out = [];
    for (let i = y - 6; i <= y + 1; i += 1) out.push(String(i));
    return out;
  }, []);

  const yearMonthValid =
    Number.isFinite(calendarYearNum) &&
    Number.isFinite(calendarMonthNum) &&
    calendarMonthNum >= 1 &&
    calendarMonthNum <= 12;

  const { data: classesList = [] } = useQuery({
    queryKey: ['attendance-alert-classes', sessionId],
    queryFn: async () => {
      const res = await academicApi.getClasses(sessionId || null);
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!sessionId && canAccess && mode === 'students',
  });

  const classNameById = useMemo(() => {
    const m = new Map();
    for (const c of classesList) {
      const id = c?.id ?? c?.Id;
      if (id != null) m.set(String(id), c?.name ?? c?.Name ?? String(id));
    }
    return m;
  }, [classesList]);

  const { data: filterSectionsData = [], isPending: filterSectionsPending } = useQuery({
    queryKey: ['attendance-alert-filter-sections', filterClassId, sessionId],
    queryFn: async () => {
      const res = await academicApi.getSections(filterClassId, sessionId || null);
      const raw = res?.data ?? res?.Data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
    enabled: !!sessionId && !!filterClassId && canAccess && mode === 'students',
  });

  const sectionNameById = useMemo(() => {
    const m = {};
    const list = Array.isArray(filterSectionsData) ? filterSectionsData : [];
    for (const sec of list) {
      const sid = sec?.id ?? sec?.Id;
      if (sid != null) m[String(sid)] = sec?.name ?? sec?.Name ?? String(sid);
    }
    return m;
  }, [filterSectionsData]);

  const filterSectionsBusy = mode === 'students' && !!filterClassId && filterSectionsPending;
  const adminStudentSelectionIncomplete =
    mode === 'students' && !!filterClassId && !filterSectionId;
  const studentSectionMapsLoading = filterSectionsBusy || adminStudentSelectionIncomplete;

  const thresholdNum = useMemo(() => {
    const n = Number(thresholdInput);
    if (!Number.isFinite(n) || n < 0 || n > 100) return null;
    return n;
  }, [thresholdInput]);

  const runReportMutation = useMutation({
    mutationFn: async () => {
      if (thresholdNum == null) {
        throw new Error('Enter a valid threshold between 0 and 100.');
      }
      const isMonthly = periodBasis === 'monthly';
      if (isMonthly) {
        if (!yearMonthValid) throw new Error('Select a valid calendar year and month.');
      } else {
        const { monthKeys, calendarYears, error: planError } = sessionPlan;
        if (!monthKeys || !calendarYears || planError) {
          throw new Error(planError || 'Select an academic session with valid start and end dates.');
        }
      }

      if (mode === 'students') {
        if (!sessionId) throw new Error('Select an academic session.');
        if (!canStudent) throw new Error('You do not have permission to run student attendance reports.');
        let students = [];
        if (filterClassId && filterSectionId) {
          const res = await studentsApi.getStudentByClass(filterClassId, filterSectionId, false, sessionId);
          const raw = res?.data ?? res?.Data ?? res;
          students = Array.isArray(raw) ? raw : [];
        } else {
          if (filterClassId && !filterSectionId) {
            throw new Error('Select a section, or set class back to “All classes” to scan the whole session.');
          }
          const res = await studentsApi.getStudents(sessionId, false);
          const raw = res?.data ?? res?.Data ?? res;
          students = Array.isArray(raw)
            ? raw
            : Array.isArray(raw?.items ?? raw?.Items)
              ? raw.items ?? raw.Items
              : [];
          if (students.length > MAX_STUDENTS_ATTENDANCE_ALERT_RUN) {
            throw new Error(
              `Too many students in this session (${students.length}). Select a class and section above to run ` +
                `one group at a time, or the limit is ${MAX_STUDENTS_ATTENDANCE_ALERT_RUN} when scanning the whole session.`
            );
          }
        }
        if (students.length === 0) return [];

        const enriched = await mapInBatches(students, BATCH, async (s) => {
          const id = s.id ?? s.Id;
          let pct;
          if (isMonthly) {
            pct = await fetchMonthAttendancePercent(
              attendanceApi.getStudentMonthlySummary,
              id,
              calendarYearNum,
              calendarMonthNum
            );
          } else {
            const { monthKeys, calendarYears } = sessionPlan;
            pct = await fetchSessionAttendancePercent(
              attendanceApi.getStudentMonthlySummary,
              id,
              calendarYears,
              monthKeys
            );
          }
          return { s, id, pct };
        });

        return enriched
          .filter(({ pct }) => pct != null && pct < thresholdNum)
          .map(({ s, id, pct }) => {
            const name = pick(s, ['fullName', 'FullName']) ?? '—';
            const adm = pick(s, ['admissionNo', 'AdmissionNo']) ?? '—';
            const cid = String(pick(s, ['classId', 'ClassId']) ?? '');
            const sectionId = String(pick(s, ['sectionId', 'SectionId']) ?? '').trim();
            const nameFromApi = pick(s, ['sectionName', 'SectionName']);
            const nameTrimmed = nameFromApi != null ? String(nameFromApi).trim() : '';
            const secLabel =
              nameTrimmed ||
              (sectionId && sectionNameById[sectionId]) ||
              sectionId ||
              '—';
            const classLabel = cid ? classNameById.get(cid) ?? cid : '—';
            const classSectionLabel = `${classLabel} / ${secLabel}`;
            const mobile = String(pick(s, ['parentMobileNo', 'ParentMobileNo']) ?? '').trim();
            return {
              kind: 'student',
              id,
              name,
              admissionNo: adm,
              classSectionLabel,
              sessionPct: pct,
              mobile,
            };
          });
      }

      if (!sessionId) throw new Error('Select an academic session.');
      if (!canStaff) throw new Error('You do not have permission to run staff attendance reports.');
      const res = await staffApi.getStaff({ showInactive: false });
      const raw = res?.data ?? res?.Data ?? res;
      const staffList = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.items ?? raw?.Items)
          ? raw.items ?? raw.Items
          : [];
      if (staffList.length === 0) return [];
      if (staffList.length > MAX_STAFF_ATTENDANCE_ALERT_RUN) {
        throw new Error(
          `Too many staff records (${staffList.length}). Contact support for bulk reporting; current limit is ${MAX_STAFF_ATTENDANCE_ALERT_RUN} per run.`
        );
      }

      const enriched = await mapInBatches(staffList, BATCH, async (st) => {
        const id = st.id ?? st.Id;
        let pct;
        if (isMonthly) {
          pct = await fetchMonthAttendancePercent(
            attendanceApi.getStaffMonthlySummary,
            id,
            calendarYearNum,
            calendarMonthNum
          );
        } else {
          const { monthKeys, calendarYears } = sessionPlan;
          pct = await fetchSessionAttendancePercent(
            attendanceApi.getStaffMonthlySummary,
            id,
            calendarYears,
            monthKeys
          );
        }
        return { st, id, pct };
      });

      return enriched
        .filter(({ pct }) => pct != null && pct < thresholdNum)
        .map(({ st, id, pct }) => {
          const name = pick(st, ['fullName', 'FullName']) ?? '—';
          const code = pick(st, ['staffCode', 'StaffCode', 'code', 'Code']) ?? '—';
          const mobile = String(pick(st, ['mobileNo', 'MobileNo']) ?? '').trim();
          return {
            kind: 'staff',
            id,
            name,
            staffCode: code,
            sessionPct: pct,
            mobile,
          };
        });
    },
    onSuccess: (rows) => {
      setReportRows(rows);
      setPage(1);
      toast.success(rows.length ? `Found ${rows.length} below threshold` : 'No one is below that threshold');
    },
    onError: (e) => {
      toast.error(e?.message || 'Could not run report');
    },
  });

  const totalPages = Math.max(1, Math.ceil(reportRows.length / PAGE_SIZE));
  const paginatedRows = reportRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  useEffect(() => {
    setReportRows([]);
    setPage(1);
  }, [mode, sessionId, thresholdInput, periodBasis, reportYear, reportMonth, filterClassId, filterSectionId]);

  const sessionRunBlocked =
    periodBasis === 'session' && (!sessionPlan.monthKeys || !!sessionPlan.error);
  const monthlyRunBlocked = periodBasis === 'monthly' && !yearMonthValid;
  const pctColumnLabel = periodBasis === 'monthly' ? 'Month %' : 'Session %';

  if (!canAccess) {
    return (
      <AppLayout>
        <PageHeader
          title="Attendance alerts"
          description="Low attendance WhatsApp alerts for students and staff."
        />
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>No access</AlertTitle>
          <AlertDescription>
            You need <strong>Attendance.Student.Manage</strong> and/or{' '}
            <strong>Attendance.Staff.Manage</strong> to use this page.
          </AlertDescription>
        </Alert>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageHeader
        title="Attendance alerts"
        description="Compare attendance to a threshold using the full academic session or a single calendar month, then send WhatsApp alerts (Basic)."
      />

      {monthOutsideSession && selectedSession ? (
        <Alert className="mb-4">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Outside session range</AlertTitle>
          <AlertDescription>
            <strong>{periodLabel}</strong> is not within the selected session’s start–end months (
            <strong>{sessionLabel}</strong>). The percentage still uses that calendar month; the session only scopes
            which students are listed.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="rounded-lg border bg-card p-4 space-y-4 mb-6">
        <div className="flex flex-wrap gap-6">
          <div className="space-y-2 min-w-[200px]">
            <Label>Attendance period</Label>
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="radio"
                  name="att-alert-period"
                  checked={periodBasis === 'session'}
                  onChange={() => {
                    setPeriodBasis('session');
                    setReportRows([]);
                  }}
                />
                Full academic session
              </label>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="radio"
                  name="att-alert-period"
                  checked={periodBasis === 'monthly'}
                  onChange={() => {
                    setPeriodBasis('monthly');
                    setReportRows([]);
                  }}
                />
                Single calendar month
              </label>
            </div>
          </div>

          {periodBasis === 'monthly' ? (
            <>
              <div className="space-y-2 min-w-[130px]">
                <Label>Year</Label>
                <Select value={reportYear} onValueChange={setReportYear}>
                  <SelectTrigger>
                    <SelectValue placeholder="Year" />
                  </SelectTrigger>
                  <SelectContent>
                    {yearOptions.map((y) => (
                      <SelectItem key={y} value={y}>
                        {y}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 min-w-[150px]">
                <Label>Month</Label>
                <Select value={reportMonth} onValueChange={setReportMonth}>
                  <SelectTrigger>
                    <SelectValue placeholder="Month" />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTH_ITEMS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          ) : null}

          <div className="space-y-2">
            <Label>Report for</Label>
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="radio"
                  name="att-alert-mode"
                  checked={mode === 'students'}
                  disabled={!canStudent}
                  onChange={() => {
                    setMode('students');
                    setReportRows([]);
                  }}
                />
                Students (message to parent)
              </label>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="radio"
                  name="att-alert-mode"
                  checked={mode === 'staff'}
                  disabled={!canStaff}
                  onChange={() => {
                    setMode('staff');
                    setReportRows([]);
                  }}
                />
                Teachers / staff (message to their mobile)
              </label>
            </div>
          </div>

          <div className="space-y-2 min-w-[220px]">
            <Label>Academic session</Label>
            <Select value={sessionId} onValueChange={(v) => setSessionId(v)}>
              <SelectTrigger>
                <SelectValue placeholder="Session" />
              </SelectTrigger>
              <SelectContent>
                {(sessionsData || []).map((s) => {
                  const sid = s.id ?? s.Id;
                  return (
                    <SelectItem key={sid} value={String(sid)}>
                      {s.name ?? s.Name ?? sid}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
            {periodBasis === 'session' ? (
              sessionPlan.error ? (
                <p className="text-xs text-amber-600 dark:text-amber-500">{sessionPlan.error}</p>
              ) : selectedSession ? (
                <p className="text-xs text-muted-foreground">
                  Attendance is summed from the session start through the end date (all months in range).
                </p>
              ) : null
            ) : selectedSession ? (
              <p className="text-xs text-muted-foreground">
                Session scopes the student roster. Staff mode still lists all active staff.
              </p>
            ) : null}
          </div>

          {mode === 'students' ? (
            <div className="space-y-2 min-w-[220px]">
              <Label>Class & section (recommended)</Label>
              <Select
                value={filterClassId || '__all__'}
                onValueChange={(v) => {
                  setFilterClassId(v === '__all__' ? '' : v);
                  setReportRows([]);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Class" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All classes (session — max {MAX_STUDENTS_ATTENDANCE_ALERT_RUN} students)</SelectItem>
                  {(classesList || []).map((c) => {
                    const cid = c.id ?? c.Id;
                    return (
                      <SelectItem key={cid} value={String(cid)}>
                        {c.name ?? c.Name ?? cid}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              <Select
                value={filterSectionId || '__none__'}
                onValueChange={(v) => {
                  setFilterSectionId(v === '__none__' ? '' : v);
                  setReportRows([]);
                }}
                disabled={!filterClassId}
              >
                <SelectTrigger>
                  <SelectValue placeholder={filterClassId ? 'Section' : 'Pick a class first'} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Select section…</SelectItem>
                  {(Array.isArray(filterSectionsData) ? filterSectionsData : []).map((s) => {
                    const sid = s.id ?? s.Id;
                    return (
                      <SelectItem key={sid} value={String(sid)}>
                        {s.name ?? s.Name ?? sid}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Narrowing to one class/section loads only that roster and avoids heavy whole-school scans.
              </p>
            </div>
          ) : null}

          <div className="space-y-2 min-w-[160px]">
            <Label htmlFor="att-threshold">Below attendance % (strict &lt;)</Label>
            <Input
              id="att-threshold"
              type="number"
              min={0}
              max={100}
              step={1}
              value={thresholdInput}
              onChange={(e) => setThresholdInput(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {periodBasis === 'monthly'
                ? `Example: 80 lists everyone under 80% for ${periodLabel || 'the chosen month'}.`
                : 'Example: 75 lists everyone with session attendance under 75%.'}
            </p>
          </div>
        </div>

        <Button
          type="button"
          onClick={() => runReportMutation.mutate()}
          disabled={
            runReportMutation.isPending ||
            thresholdNum == null ||
            !sessionId ||
            sessionRunBlocked ||
            monthlyRunBlocked ||
            studentSectionMapsLoading
          }
        >
          {runReportMutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Scanning…
            </>
          ) : (
            <>
              <Search className="h-4 w-4 mr-2" />
              Run report
            </>
          )}
        </Button>

        {!showWhatsApp ? (
          <p className="text-sm text-muted-foreground">
            WhatsApp buttons are hidden because <strong>WhatsApp Basic</strong> is not enabled for your school.
          </p>
        ) : null}
      </div>

      {reportRows.length > 0 ? (
        <>
          <div className="rounded-lg border bg-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  {mode === 'students' ? (
                    <>
                      <TableHead>Admission</TableHead>
                      <TableHead>Class / section</TableHead>
                    </>
                  ) : (
                    <TableHead>Staff code</TableHead>
                  )}
                  <TableHead className="text-right">{pctColumnLabel}</TableHead>
                  <TableHead>Mobile</TableHead>
                  {showWhatsApp ? (
                    <TableHead className="w-[52px] text-center">WhatsApp</TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedRows.map((row) => {
                  const waDigits = showWhatsApp ? normalizePhoneForWhatsApp(row.mobile) : '';
                  const canWa = showWhatsApp && waDigits.length >= 10;
                  const isMonthly = periodBasis === 'monthly';
                  const text =
                    row.kind === 'student'
                      ? isMonthly
                        ? buildStudentMonthlyLowAttendanceWhatsAppText({
                            studentName: row.name,
                            admissionNo: row.admissionNo,
                            classSectionLabel: row.classSectionLabel,
                            periodLabel,
                            attendancePercent: row.sessionPct,
                            thresholdPercent: thresholdNum,
                            schoolName: schoolDisplayName,
                          })
                        : buildStudentLowAttendanceWhatsAppText({
                            studentName: row.name,
                            admissionNo: row.admissionNo,
                            classSectionLabel: row.classSectionLabel,
                            sessionLabel,
                            attendancePercent: row.sessionPct,
                            thresholdPercent: thresholdNum,
                            schoolName: schoolDisplayName,
                          })
                      : isMonthly
                        ? buildStaffMonthlyLowAttendanceWhatsAppText({
                            staffName: row.name,
                            staffCode: row.staffCode,
                            periodLabel,
                            attendancePercent: row.sessionPct,
                            thresholdPercent: thresholdNum,
                            schoolName: schoolDisplayName,
                          })
                        : buildStaffLowAttendanceWhatsAppText({
                            staffName: row.name,
                            staffCode: row.staffCode,
                            sessionLabel,
                            attendancePercent: row.sessionPct,
                            thresholdPercent: thresholdNum,
                            schoolName: schoolDisplayName,
                          });
                  const waHref = canWa ? buildWhatsAppUrl(waDigits, text) : '';
                  return (
                    <TableRow key={`${row.kind}-${row.id}`}>
                      <TableCell className="font-medium">{row.name}</TableCell>
                      {mode === 'students' ? (
                        <>
                          <TableCell className="font-mono text-sm">{row.admissionNo}</TableCell>
                          <TableCell className="text-sm">{row.classSectionLabel}</TableCell>
                        </>
                      ) : (
                        <TableCell className="font-mono text-sm">{row.staffCode}</TableCell>
                      )}
                      <TableCell className="text-right font-semibold text-amber-600 dark:text-amber-400">
                        {row.sessionPct != null ? `${row.sessionPct.toFixed(1)}%` : '—'}
                      </TableCell>
                      <TableCell className="text-sm">{row.mobile || '—'}</TableCell>
                      {showWhatsApp ? (
                        <TableCell className="text-center p-1">
                          {canWa ? (
                            <Button variant="outline" size="icon" className="h-8 w-8 text-[#25D366]" asChild>
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Send WhatsApp attendance alert"
                                aria-label={`WhatsApp alert for ${row.name}`}
                              >
                                <MessageCircle className="h-4 w-4" />
                              </a>
                            </Button>
                          ) : (
                            <Button variant="ghost" size="icon" className="h-8 w-8" disabled title="No mobile on file">
                              <MessageCircle className="h-4 w-4 opacity-30" />
                            </Button>
                          )}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 mt-4 text-sm text-muted-foreground">
            <span>
              Page {page} of {totalPages} · {reportRows.length} result{reportRows.length === 1 ? '' : 's'}
              {periodBasis === 'monthly' ? (
                <>
                  {' '}
                  · <span className="font-medium text-foreground">{periodLabel}</span>
                </>
              ) : null}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      ) : null}
    </AppLayout>
  );
};

export default AttendanceLowAlertsPage;
