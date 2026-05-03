import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Label } from '../components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '../components/ui/toggle-group';
import { Calendar } from '../components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '../components/ui/popover';
import { toast } from 'sonner';
import { CalendarIcon, Save, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import { cn, getApiErrorMessage } from '../lib/utils';
import { academicApi, studentsApi, attendanceApi, authApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { normalizeUserPermissions } from '../lib/permissions';
import {
  formatDateToIndiaYmd,
  getIndiaTodayYmd,
  compareYmd,
} from '../lib/indiaDate';

const STATUS_API = { present: 'Present', absent: 'Absent', leave: 'Leave' };

function recordToStatus(r) {
  const st = (r.status ?? r.Status ?? '').toString().trim();
  const low = st.toLowerCase();
  if (low === 'leave') return 'leave';
  if (low === 'absent') return 'absent';
  if (low === 'present') return 'present';
  const ip = r.isPresent ?? r.IsPresent;
  return ip ? 'present' : 'absent';
}

function permissionListIncludes(list, key) {
  const k = String(key).trim().toLowerCase();
  if (!k || !Array.isArray(list)) return false;
  return list.some((p) => String(p).trim().toLowerCase() === k);
}

const AttendancePage = () => {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [attendance, setAttendance] = useState({});

  const { data: profile } = useQuery({
    queryKey: ['profile'],
    queryFn: () => authApi.getProfile(),
  });
  const profileData = profile?.data ?? profile?.Data ?? profile;
  const profilePermissionList = normalizeUserPermissions(profileData, null);
  const canEditPast =
    hasPermission('CanEditPastAttendance') ||
    permissionListIncludes(profilePermissionList, 'CanEditPastAttendance');
  const role = profileData?.role ?? profileData?.Role ?? '';
  const isTeacher = role === 'Teacher';
  const rawAssignmentsFromProfile =
    profileData?.classTeacherAssignments ??
    profileData?.ClassTeacherAssignments ??
    profileData?.class_teacher_assignments;
  const assignmentList = Array.isArray(rawAssignmentsFromProfile) ? rawAssignmentsFromProfile : [];
  const fallbackClassId =
    profileData?.classTeacherClassId ??
    profileData?.ClassTeacherClassId ??
    profileData?.class_teacher_class_id ??
    null;
  const fallbackSectionId =
    profileData?.classTeacherSectionId ??
    profileData?.ClassTeacherSectionId ??
    profileData?.class_teacher_section_id ??
    null;
  const effectiveAssignments =
    assignmentList.length > 0
      ? assignmentList
      : fallbackClassId && fallbackSectionId
        ? [{ classId: fallbackClassId, sectionId: fallbackSectionId }]
        : [];

  const { data: sessionsData = [] } = useQuery({
    queryKey: ['academic-sessions'],
    queryFn: async () => {
      const res = await academicApi.getSessions();
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });
  useEffect(() => {
    if (selectedSessionId || sessionsData.length === 0) return;
    const active = sessionsData.find((s) => s.isActive ?? s.IsActive);
    const sid = active?.id ?? active?.Id ?? sessionsData[0]?.id ?? sessionsData[0]?.Id ?? '';
    if (sid) setSelectedSessionId(String(sid));
  }, [selectedSessionId, sessionsData]);

  const { data: classesData = [] } = useQuery({
    queryKey: ['attendance-classes', selectedSessionId],
    queryFn: async () => {
      const res = await academicApi.getClasses(selectedSessionId || null);
      const list = res?.data ?? res?.Data;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedSessionId,
  });

  const { data: sectionsData = [] } = useQuery({
    queryKey: ['attendance-sections', selectedClass, selectedSessionId],
    queryFn: async () => {
      const res = await academicApi.getSections(selectedClass, selectedSessionId || null);
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedClass && !!selectedSessionId,
  });

  const assignedClassIds = Array.from(new Set(
    effectiveAssignments
      .map((a) => String(a?.classId ?? a?.ClassId ?? a?.class_id ?? ''))
      .filter(Boolean)
  ));
  const assignedSectionIdsForSelectedClass = new Set(
    effectiveAssignments
      .filter((a) => String(a?.classId ?? a?.ClassId ?? a?.class_id ?? '') === String(selectedClass))
      .map((a) => String(a?.sectionId ?? a?.SectionId ?? a?.section_id ?? ''))
      .filter(Boolean)
  );

  // Defensive normalization: query cache for shared keys may contain non-array shapes.
  const classesList = Array.isArray(classesData)
    ? classesData
    : Array.isArray(classesData?.items)
      ? classesData.items
      : Array.isArray(classesData?.Items)
        ? classesData.Items
        : [];
  const sectionsList = Array.isArray(sectionsData)
    ? sectionsData
    : Array.isArray(sectionsData?.items)
      ? sectionsData.items
      : Array.isArray(sectionsData?.Items)
        ? sectionsData.Items
        : [];

  useEffect(() => {
    if (isTeacher && effectiveAssignments.length > 0 && !selectedClass) {
      const firstClassId = effectiveAssignments[0]?.classId ?? effectiveAssignments[0]?.ClassId ?? effectiveAssignments[0]?.class_id;
      const firstSectionId = effectiveAssignments[0]?.sectionId ?? effectiveAssignments[0]?.SectionId ?? effectiveAssignments[0]?.section_id;
      if (firstClassId) setSelectedClass(String(firstClassId));
      if (firstSectionId) setSelectedSection(String(firstSectionId));
    }
  }, [isTeacher, effectiveAssignments, selectedClass]);

  const visibleClasses = isTeacher && assignedClassIds.length > 0
    ? classesList.filter((c) => assignedClassIds.includes(String(c.id ?? c.Id)))
    : classesList;
  const visibleSections = isTeacher && assignedSectionIdsForSelectedClass.size > 0
    ? sectionsList.filter((s) => assignedSectionIdsForSelectedClass.has(String(s.id ?? s.Id)))
    : sectionsList;

  useEffect(() => {
    if (!isTeacher) return;
    if (!selectedClass || visibleSections.length === 0) return;
    const hasSelected = visibleSections.some(
      (s) => String(s.id ?? s.Id) === String(selectedSection)
    );
    if (!hasSelected) {
      const firstSectionId = visibleSections[0]?.id ?? visibleSections[0]?.Id;
      if (firstSectionId) setSelectedSection(String(firstSectionId));
    }
  }, [isTeacher, selectedClass, selectedSection, visibleSections]);

  const { data: studentsList = [] } = useQuery({
    queryKey: ['students-by-class', selectedClass, selectedSection, selectedSessionId],
    queryFn: async () => {
      const res = await studentsApi.getStudentByClass(selectedClass, selectedSection, false, selectedSessionId || null);
      const list = res?.data ?? res?.Data;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedClass && !!selectedSection && !!selectedSessionId,
  });

  const dateStr = selectedDate ? formatDateToIndiaYmd(selectedDate) : '';
  const todayIndia = getIndiaTodayYmd();
  const dateIsPastIndia =
    dateStr && compareYmd(dateStr, todayIndia) < 0;
  const attendanceReadOnly = dateIsPastIndia && !canEditPast;
  const { data: attendanceDayResponse } = useQuery({
    queryKey: ['attendance-day', selectedClass, selectedSection, dateStr],
    queryFn: async () => attendanceApi.getAttendanceDay(selectedClass, selectedSection, dateStr),
    enabled: !!selectedClass && !!selectedSection && !!dateStr,
  });

  // Sync attendance: load saved present/absent when we have students and (optionally) existing attendance for this day
  const studentIdsKey = studentsList.map((s) => s.id).join(',');
  const attendanceDayRecords =
    attendanceDayResponse?.data?.records ??
    attendanceDayResponse?.data?.Records ??
    attendanceDayResponse?.Data?.records ??
    attendanceDayResponse?.Data?.Records ??
    attendanceDayResponse?.records ??
    attendanceDayResponse?.Records ??
    [];
  const savedRecordsKey = attendanceDayRecords
    .map(
      (r) =>
        `${r.studentId ?? r.StudentId}:${recordToStatus(r)}`,
    )
    .join('|');
  useEffect(() => {
    const byId = {};
    attendanceDayRecords.forEach((r) => {
      const id = r.studentId ?? r.StudentId;
      if (id) byId[id] = recordToStatus(r);
    });
    setAttendance(
      studentsList.reduce((acc, s) => ({ ...acc, [s.id]: byId[s.id] ?? 'present' }), {}),
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentIdsKey, savedRecordsKey]);

  const setStudentStatus = (studentId, status) => {
    if (attendanceReadOnly) return;
    setAttendance((prev) => ({
      ...prev,
      [studentId]: status,
    }));
  };

  const saveMutation = useMutation({
    mutationFn: (payload) => attendanceApi.markAttendance(payload),
    onSuccess: (response) => {
      if (response.success) {
        toast.success(response.message || 'Attendance saved successfully');
        queryClient.invalidateQueries({ queryKey: ['attendance-day', selectedClass, selectedSection, dateStr] });
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to save attendance'));
      }
    },
    onError: (err) => {
      const status = err?.response?.status;
      const msg = err?.response?.data;
      if (status === 403) {
        toast.error(
          getApiErrorMessage(msg, 'You cannot edit attendance for this date. Ask a user with CanEditPastAttendance.'),
        );
        return;
      }
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Failed to save attendance') : 'Failed to save attendance');
    },
  });

  const handleSaveAttendance = () => {
    if (!selectedClass || !selectedSection) {
      toast.error('Select class and section first');
      return;
    }
    if (attendanceReadOnly) {
      toast.error('Past dates (IST) can only be changed by users with past-date permission.');
      return;
    }
    const records = studentsList.map((s) => {
      const key = attendance[s.id] ?? 'present';
      return {
        studentId: s.id,
        attendanceStatus: STATUS_API[key] ?? STATUS_API.present,
      };
    });
    saveMutation.mutate({
      classId: selectedClass,
      sectionId: selectedSection,
      attendanceDate: dateStr,
      records,
    });
  };

  const students = studentsList;
  const presentLikeCount =
    Object.keys(attendance).length > 0
      ? Object.values(attendance).filter((v) => v === 'present' || v === 'leave').length
      : 0;
  const absentCount = students.length > 0
    ? students.filter((s) => (attendance[s.id] ?? 'present') === 'absent').length
    : 0;
  const leaveCount =
    students.length > 0
      ? students.filter((s) => (attendance[s.id] ?? 'present') === 'leave').length
      : 0;

  return (
    <AppLayout>
      <PageHeader
        title="Attendance"
        description="Mark Present, Absent, or Leave (leave counts like present for reports). Dates use India (IST); past dates need permission."
      />

      {attendanceReadOnly ? (
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 mb-4">
          This date is before today in India time. View only — use an account with &quot;Edit attendance for past dates&quot; to change marks.
        </p>
      ) : null}

      <div className="grid gap-6 md:grid-cols-4 mb-6">
        <div className="bg-card border rounded-lg p-6">
          <p className="text-sm text-muted-foreground">Present + Leave</p>
          <p className="text-3xl font-bold text-green-600 mt-2">{presentLikeCount}</p>
        </div>
        <div className="bg-card border rounded-lg p-6">
          <p className="text-sm text-muted-foreground">Absent</p>
          <p className="text-3xl font-bold text-red-600 mt-2">{absentCount}</p>
        </div>
        <div className="bg-card border rounded-lg p-6">
          <p className="text-sm text-muted-foreground">On leave</p>
          <p className="text-3xl font-bold text-blue-600 mt-2">{leaveCount}</p>
        </div>
        <div className="bg-card border rounded-lg p-6">
          <p className="text-sm text-muted-foreground">Rate (incl. leave)</p>
          <p className="text-3xl font-bold text-primary mt-2">
            {students.length > 0
              ? Math.round((presentLikeCount / students.length) * 100)
              : 0}
            %
          </p>
        </div>
      </div>

      <div className="bg-card border rounded-lg p-4 sm:p-6 space-y-6 min-w-0 max-w-full">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 min-w-0">
          <div className="space-y-2">
            <Label>Working session</Label>
            <Select
              value={selectedSessionId}
              onValueChange={(v) => {
                setSelectedSessionId(v);
                setSelectedClass('');
                setSelectedSection('');
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select session" />
              </SelectTrigger>
              <SelectContent>
                {(sessionsData || []).map((s) => {
                  const sid = s.id ?? s.Id;
                  const name = s.name ?? s.Name ?? sid;
                  return <SelectItem key={sid} value={String(sid)}>{name}</SelectItem>;
                })}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Date</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    'w-full justify-start text-left font-normal',
                    !selectedDate && 'text-muted-foreground'
                  )}
                  data-testid="attendance-date-picker"
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {selectedDate ? format(selectedDate, 'PPP') : 'Pick a date'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={selectedDate}
                  onSelect={setSelectedDate}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-2">
            <Label>Class</Label>
            <Select
              value={selectedClass}
              onValueChange={(v) => {
                setSelectedClass(v);
                setSelectedSection('');
              }}
              disabled={isTeacher && visibleClasses.length <= 1}
            >
              <SelectTrigger data-testid="attendance-class-select">
                <SelectValue placeholder="Select class" />
              </SelectTrigger>
              <SelectContent>
                {visibleClasses.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name ?? c.Name ?? '—'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Section</Label>
            <Select
              value={selectedSection}
              onValueChange={(v) => {
                setSelectedSection(v);
              }}
              disabled={isTeacher && visibleSections.length <= 1}
            >
              <SelectTrigger data-testid="attendance-section-select">
                <SelectValue placeholder="Select section" />
              </SelectTrigger>
              <SelectContent>
                {visibleSections.map((s) => (
                  <SelectItem key={s.id} value={String(s.id)}>
                    {s.name ?? s.Name ?? '—'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="rounded-lg border min-w-0 -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto">
          <div className="w-full min-w-0">
            <div className="hidden sm:grid sm:grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)_auto] sm:gap-3 p-4 bg-muted/50 font-semibold border-b text-sm">
              <div className="truncate">Admission No</div>
              <div className="min-w-0">Student Name</div>
              <div className="text-center whitespace-nowrap shrink-0">Present / Absent / Leave</div>
            </div>
            <div className="divide-y">
              {students.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground">
                  {selectedClass && selectedSection
                    ? 'No students in this class/section.'
                    : 'Select class and section to load students.'}
                </div>
              ) : (
                students.map((student) => {
                  const displayName =
                    (student.fullName ??
                      student.FullName ??
                      student.full_name ??
                      [student.firstName, student.middleName, student.lastName].filter(Boolean).join(' ')) ||
                    '—';
                  return (
                    <div
                      key={student.id}
                      className="flex flex-col gap-3 p-4 hover:bg-accent/50 transition-colors sm:grid sm:grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)_auto] sm:items-center sm:gap-3"
                      data-testid={`attendance-row-${student.id}`}
                    >
                      <div className="flex items-baseline justify-between gap-2 sm:block sm:min-w-0">
                        <span className="text-xs text-muted-foreground sm:hidden shrink-0">Admission</span>
                        <span className="font-mono text-sm truncate sm:max-w-full text-right sm:text-left">
                          {student.admissionNo ?? student.AdmissionNo ?? student.admission_no ?? '—'}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs text-muted-foreground sm:hidden">Name</span>
                        <div className="font-medium break-words">{displayName}</div>
                      </div>
                      <div className="flex w-full justify-center sm:w-auto sm:justify-center sm:shrink-0 pt-1 sm:pt-0">
                        {attendanceReadOnly ? (
                          <span className="text-sm capitalize text-muted-foreground">
                            {(attendance[student.id] ?? 'present')}
                          </span>
                        ) : (
                          <ToggleGroup
                            type="single"
                            variant="outline"
                            size="sm"
                            className="flex-wrap justify-center gap-0.5 rounded-md border border-input bg-background p-0.5 max-w-full"
                            value={attendance[student.id] ?? 'present'}
                            onValueChange={(v) => {
                              if (v) setStudentStatus(student.id, v);
                            }}
                            data-testid={`attendance-status-${student.id}`}
                          >
                            <ToggleGroupItem value="present" className="h-8 px-2 text-xs data-[state=on]:bg-emerald-600 data-[state=on]:text-white">
                              Present
                            </ToggleGroupItem>
                            <ToggleGroupItem value="absent" className="h-8 px-2 text-xs data-[state=on]:bg-red-600 data-[state=on]:text-white">
                              Absent
                            </ToggleGroupItem>
                            <ToggleGroupItem value="leave" className="h-8 px-2 text-xs data-[state=on]:bg-blue-600 data-[state=on]:text-white">
                              Leave
                            </ToggleGroupItem>
                          </ToggleGroup>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-3 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-muted-foreground">
            {presentLikeCount} of {students.length} counted present (incl. leave)
          </div>
          <Button
            onClick={handleSaveAttendance}
            disabled={
              attendanceReadOnly ||
              !selectedClass ||
              !selectedSection ||
              students.length === 0 ||
              saveMutation.isPending
            }
            data-testid="save-attendance-btn"
          >
            {saveMutation.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Save Attendance
          </Button>
        </div>
      </div>
    </AppLayout>
  );
};

export default AttendancePage;
