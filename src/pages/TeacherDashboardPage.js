import React, { useMemo } from 'react';
import { useQuery, useQueries } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { StatsCard } from '../components/StatsCard';
import { Book, Calendar, Users, Clock } from 'lucide-react';
import { Badge } from '../components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { authApi, staffApi, timetableApi, studentsApi, academicApi } from '../lib/api';
import { Loader2 } from 'lucide-react';

const formatTime = (str) => {
  if (str == null) return '—';
  const s = String(str);
  if (s.includes(':')) {
    const [h, m] = s.split(':');
    return `${(h || '00').padStart(2, '0')}:${(m || '00').padStart(2, '0')}`;
  }
  return s;
};

const TeacherDashboardPage = () => {
  const todayDayOfWeek = new Date().getDay();

  const { data: profile, isLoading: profileLoading } = useQuery({
    queryKey: ['profile'],
    queryFn: () => authApi.getProfile(),
  });
  const profileData = profile?.data ?? profile?.Data ?? profile;
  const staffId =
    profileData?.staffId ??
    profileData?.StaffId ??
    profileData?.staff_id ??
    null;

  const profileAssignmentsRaw =
    profileData?.classTeacherAssignments ??
    profileData?.ClassTeacherAssignments ??
    profileData?.class_teacher_assignments;
  const profileAssignments = Array.isArray(profileAssignmentsRaw) ? profileAssignmentsRaw : [];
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
  const fallbackAcademicSessionId =
    profileData?.classTeacherAcademicSessionId ??
    profileData?.ClassTeacherAcademicSessionId ??
    profileData?.class_teacher_academic_session_id ??
    null;
  const assignments = useMemo(() => {
    const list =
      profileAssignments.length > 0
        ? profileAssignments
        : fallbackClassId && fallbackSectionId
          ? [{ classId: fallbackClassId, sectionId: fallbackSectionId, academicSessionId: fallbackAcademicSessionId }]
          : [];
    const deduped = [];
    const seen = new Set();
    list.forEach((a) => {
      const classId = a?.classId ?? a?.ClassId ?? a?.class_id ?? null;
      const sectionId = a?.sectionId ?? a?.SectionId ?? a?.section_id ?? null;
      const academicSessionId = a?.academicSessionId ?? a?.AcademicSessionId ?? a?.academic_session_id ?? null;
      if (!classId || !sectionId) return;
      const key = `${String(classId).toLowerCase()}::${String(sectionId).toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      deduped.push({ classId, sectionId, academicSessionId });
    });
    return deduped;
  }, [profileAssignments, fallbackClassId, fallbackSectionId, fallbackAcademicSessionId]);

  const timetableQueries = useQueries({
    queries: assignments.map((a) => ({
      queryKey: ['timetable', a.classId, a.sectionId],
      queryFn: () => timetableApi.getTimetable(a.classId, a.sectionId),
      enabled: !!a.classId && !!a.sectionId,
    })),
  });

  const studentQueries = useQueries({
    queries: assignments.map((a) => ({
      queryKey: ['students-by-class-section', a.classId, a.sectionId],
      queryFn: () => studentsApi.getStudentByClass(a.classId, a.sectionId),
      enabled: !!a.classId && !!a.sectionId,
    })),
  });
  const totalStudents = useMemo(() => {
    return studentQueries.reduce((sum, q) => {
      const studentsData = q.data?.data ?? q.data?.Data ?? q.data;
      const list = Array.isArray(studentsData) ? studentsData : [];
      return sum + list.length;
    }, 0);
  }, [studentQueries]);

  const { data: classesRes } = useQuery({
    queryKey: ['classes'],
    queryFn: () => academicApi.getClasses(),
  });
  const classesList = classesRes?.data ?? classesRes?.Data ?? classesRes;
  const classes = Array.isArray(classesList) ? classesList : [];

  const sectionQueries = useQueries({
    queries: assignments.map((a) => ({
      queryKey: ['sections', a.classId, a.academicSessionId ?? 'default'],
      queryFn: () => academicApi.getSections(a.classId, a.academicSessionId || null),
      enabled: !!a.classId,
    })),
  });
  const entries = useMemo(() => {
    const assignedEntries = timetableQueries.flatMap((q) => {
      const timetableData = q.data?.data ?? q.data?.Data ?? q.data;
      const list = timetableData?.entries ?? timetableData?.Entries;
      return Array.isArray(list) ? list : [];
    });
    const seen = new Set();
    return assignedEntries.filter((e) => {
      const id = e?.id ?? e?.Id;
      if (!id) return true;
      const key = String(id).toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [timetableQueries]);
  const sectionMap = useMemo(() => {
    const map = {};
    sectionQueries.forEach((q) => {
      const list = q.data?.data ?? q.data?.Data ?? q.data;
      if (!Array.isArray(list)) return;
      list.forEach((s) => {
        const id = s?.id ?? s?.Id;
        if (id) map[String(id).toLowerCase()] = s?.name ?? s?.Name ?? 'Section';
      });
    });
    return map;
  }, [sectionQueries]);

  const { data: subjectsRes } = useQuery({
    queryKey: ['subjects'],
    queryFn: () => staffApi.getSubjects(),
  });
  const subjectsList = subjectsRes?.data ?? subjectsRes?.Data ?? subjectsRes;
  const subjects = Array.isArray(subjectsList) ? subjectsList : [];

  const classMap = useMemo(() => {
    const map = {};
    classes.forEach((c) => {
      const id = c?.id ?? c?.Id;
      if (id) map[String(id).toLowerCase()] = c?.name ?? c?.Name ?? 'Class';
    });
    return map;
  }, [classes]);

  const subjectMap = useMemo(() => {
    const map = {};
    subjects.forEach((s) => {
      const id = s?.id ?? s?.Id;
      if (id) map[String(id).toLowerCase()] = s?.name ?? s?.Name ?? String(id);
    });
    return map;
  }, [subjects]);

  const getSubjectName = (id) => {
    if (id == null) return '—';
    return subjectMap[String(id).toLowerCase()] ?? String(id);
  };

  const todaySlots = useMemo(() => {
    if (!staffId || !entries.length) return [];
    const staffIdStr = String(staffId).toLowerCase();
    return entries
      .filter((e) => {
        const tid = e.teacherId ?? e.TeacherId;
        const day = e.dayOfWeek ?? e.DayOfWeek;
        return tid != null && String(tid).toLowerCase() === staffIdStr && Number(day) === todayDayOfWeek;
      })
      .map((e) => ({
        id: e.id ?? e.Id,
        startTime: e.startTime ?? e.StartTime,
        endTime: e.endTime ?? e.EndTime,
        subjectId: e.subjectId ?? e.SubjectId,
        subjectName: getSubjectName(e.subjectId ?? e.SubjectId),
        className: classMap[String(e.classId ?? e.ClassId ?? '').toLowerCase()] ?? 'Class',
        sectionName: sectionMap[String(e.sectionId ?? e.SectionId ?? '').toLowerCase()] ?? 'Section',
      }))
      .sort((a, b) => {
        const t1 = String(a.startTime ?? '');
        const t2 = String(b.startTime ?? '');
        return t1.localeCompare(t2);
      });
  }, [entries, staffId, todayDayOfWeek, classMap, sectionMap, subjectMap]);

  const ancillaryLoading =
    assignments.length > 0 &&
    (timetableQueries.some((q) => q.isLoading) ||
      studentQueries.some((q) => q.isLoading));
  const isLoading = profileLoading || ancillaryLoading;
  const hasAssignment = assignments.length > 0;
  const assignmentLabel =
    assignments.length === 1
      ? (() => {
          const a = assignments[0];
          const cName = classMap[String(a.classId).toLowerCase()] ?? 'Class';
          const sName = sectionMap[String(a.sectionId).toLowerCase()] ?? 'Section';
          return `${cName} ${sName}`;
        })()
      : `${assignments.length} assigned classes`;

  const stats = [
    {
      title: 'My Classes',
      value: String(assignments.length),
      description: 'Class teacher assignments',
      icon: Book,
    },
    {
      title: 'Total Students',
      value: String(totalStudents),
      description: hasAssignment ? assignmentLabel : 'No class assigned',
      icon: Users,
    },
    {
      title: "Today's Slots",
      value: String(todaySlots.length),
      description: 'Scheduled for today',
      icon: Calendar,
    },
    {
      title: 'Pending Tasks',
      value: '—',
      description: 'Assignments to grade',
      icon: Clock,
    },
  ];

  return (
    <AppLayout>
      <PageHeader
        title="Teacher Dashboard"
        description={
          profileData?.fullName ?? profileData?.FullName
            ? `Welcome back, ${profileData.fullName ?? profileData.FullName}!`
            : "Welcome back! Here's your teaching overview."
        }
      />

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          <div className="grid gap-4 md:gap-6 md:grid-cols-2 lg:grid-cols-4 mb-8">
            {stats.map((stat) => (
              <StatsCard key={stat.title} {...stat} />
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="bg-card border rounded-lg p-6">
              <h3 className="text-lg font-semibold mb-4">Today's Schedule</h3>
              {todaySlots.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {hasAssignment
                    ? 'No slots scheduled for today.'
                    : 'Assign yourself as class teacher and add timetable slots to see your schedule.'}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Time</TableHead>
                      <TableHead>Class</TableHead>
                      <TableHead>Subject</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {todaySlots.map((slot, idx) => (
                      <TableRow key={slot.id ?? idx}>
                        <TableCell className="font-medium">
                          {formatTime(slot.startTime)} – {formatTime(slot.endTime)}
                        </TableCell>
                        <TableCell>{slot.className} {slot.sectionName}</TableCell>
                        <TableCell>{slot.subjectName}</TableCell>
                        <TableCell>
                          <Badge variant="default">Scheduled</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>

            <div className="bg-card border rounded-lg p-6">
              <h3 className="text-lg font-semibold mb-4">Quick Info</h3>
              <div className="space-y-4">
                {hasAssignment ? (
                  <>
                    <div className="flex items-start gap-3 p-3 border rounded-lg">
                      <div className="h-2 w-2 rounded-full bg-primary mt-2 shrink-0" />
                      <div className="flex-1">
                        <p className="font-medium">
                          Class teacher assignments: {assignments.length}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {totalStudents} student{totalStudents !== 1 ? 's' : ''} across assigned classes
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 p-3 border rounded-lg">
                      <div className="h-2 w-2 rounded-full bg-primary mt-2 shrink-0" />
                      <div className="flex-1">
                        <p className="font-medium">Timetable</p>
                        <p className="text-sm text-muted-foreground">
                          {entries.length} slot{entries.length !== 1 ? 's' : ''} this week
                        </p>
                      </div>
                    </div>
                  </>
                ) : !staffId ? (
                  <p className="text-sm text-muted-foreground">
                    Could not find your staff record. Ensure your login email matches the email on your staff profile (ask admin to update Staff if needed).
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    You are not assigned as class teacher yet. Ask your admin to assign you to a class/section from Staff or Academics.
                  </p>
                )}
                <div className="flex items-start gap-3 p-3 border rounded-lg">
                  <div className="h-2 w-2 rounded-full bg-primary mt-2 shrink-0" />
                  <div className="flex-1">
                    <p className="font-medium">Use the menu</p>
                    <p className="text-sm text-muted-foreground">
                      Go to My Classes, Attendance, or My Leaves from the sidebar.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </AppLayout>
  );
};

export default TeacherDashboardPage;
