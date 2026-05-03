import React, { useMemo } from 'react';
import { useQuery, useQueries } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { authApi, studentsApi, academicApi } from '../lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Loader2, GraduationCap, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/button';

const TeacherClassesPage = () => {
  const { data: profile } = useQuery({
    queryKey: ['profile'],
    queryFn: () => authApi.getProfile(),
  });
  const profileData = profile?.data ?? profile?.Data ?? profile;
  const staffId =
    profileData?.staffId ?? profileData?.StaffId ?? profileData?.staff_id ?? null;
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

  const { data: classesRes } = useQuery({
    queryKey: ['classes'],
    queryFn: () => academicApi.getClasses(),
    enabled: assignments.length > 0,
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
  const sectionMap = useMemo(() => {
    const map = {};
    sectionQueries.forEach((q) => {
      const list = q.data?.data ?? q.data?.Data ?? q.data;
      if (!Array.isArray(list)) return;
      list.forEach((sec) => {
        const id = sec?.id ?? sec?.Id;
        if (id) map[String(id).toLowerCase()] = sec?.name ?? sec?.Name ?? 'Section';
      });
    });
    return map;
  }, [sectionQueries]);

  const idMatch = (a, b) =>
    a != null && b != null && String(a).toLowerCase() === String(b).toLowerCase();

  const classMap = useMemo(() => {
    const map = {};
    classes.forEach((c) => {
      const id = c?.id ?? c?.Id;
      if (id) map[String(id).toLowerCase()] = c?.name ?? c?.Name ?? 'Class';
    });
    return map;
  }, [classes]);

  const studentsQueries = useQueries({
    queries: assignments.map((a) => ({
      queryKey: ['students-by-class-section', a.classId, a.sectionId],
      queryFn: () => studentsApi.getStudentByClass(a.classId, a.sectionId),
      enabled: !!a.classId && !!a.sectionId,
    })),
  });

  const classCards = useMemo(() => {
    return assignments.map((a, idx) => {
      const classId = a.classId;
      const sectionId = a.sectionId;
      const className = classMap[String(classId).toLowerCase()] ?? 'Class';
      const sectionName = sectionMap[String(sectionId).toLowerCase()] ?? 'Section';
      const studentsRes = studentsQueries[idx]?.data;
      const studentsList = studentsRes?.data ?? studentsRes?.Data ?? studentsRes;
      const students = Array.isArray(studentsList) ? studentsList : [];
      return {
        classId,
        sectionId,
        className,
        sectionName,
        studentsCount: students.length,
      };
    });
  }, [assignments, classMap, sectionMap, studentsQueries]);

  const hasAssignment = assignments.length > 0;

  return (
    <AppLayout>
      <PageHeader
        title="My Classes"
        description="Your class teacher assignment and class details"
      />

      {!staffId ? (
        <Card>
          <CardContent className="pt-6">
            <p className="text-muted-foreground">
              Could not find your staff record. Ensure your login email matches the
              email on your staff profile.
            </p>
          </CardContent>
        </Card>
      ) : !hasAssignment ? (
        <Card>
          <CardContent className="pt-6">
            <p className="text-muted-foreground">
              You are not assigned as class teacher yet. Ask your admin to assign you
              to a class/section from Staff or Academics.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {classCards.map((item) => (
            <Card key={`${item.classId}-${item.sectionId}`}>
              <CardHeader className="flex flex-row items-center gap-2">
                <GraduationCap className="h-5 w-5" />
                <CardTitle>{item.className} – {item.sectionName}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  You are the class teacher for this class and section.
                </p>
                <div className="flex items-center gap-2 text-sm">
                  <Users className="h-4 w-4 text-muted-foreground" />
                  <span>{item.studentsCount} student{item.studentsCount !== 1 ? 's' : ''} in class</span>
                </div>
                <div className="flex gap-2 pt-2">
                  <Button asChild variant="outline" size="sm">
                    <Link to="/teacher/attendance">Mark attendance</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AppLayout>
  );
};

export default TeacherClassesPage;
