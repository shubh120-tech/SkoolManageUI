import React, { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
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
import { academicApi, studentsApi, authApi } from '../lib/api';
import { toast } from 'sonner';
import { Loader2, ArrowUpCircle, Users } from 'lucide-react';
import { formatDate, getApiErrorMessage } from '../lib/utils';
import { useAuth } from '../context/AuthContext';

/**
 * Dedicated promotion workflow for teachers/staff (assigned scope) and admins (all classes).
 */
const StudentPromotionPage = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [filterClassId, setFilterClassId] = useState('');
  const [filterSectionId, setFilterSectionId] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [promoteDialogOpen, setPromoteDialogOpen] = useState(false);
  /** One or more students to promote (single row = length 1). */
  const [studentsToPromote, setStudentsToPromote] = useState([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [promoteTargets, setPromoteTargets] = useState({
    toAcademicSessionId: '',
    toClassId: '',
    toSectionId: '',
  });

  const perm = Array.isArray(user?.perm) ? user.perm : [];
  const canPromote = perm.some((p) =>
    ['Student.Promote', 'Student.Promote.All', 'Student.Manage'].includes(p)
  );
  /** Destination picker: only assigned slots when user has Promote but not Promote.All / Manage */
  const restrictPromotePicker =
    perm.includes('Student.Promote') &&
    !perm.includes('Student.Promote.All') &&
    !perm.includes('Student.Manage');

  /** List filters: all classes if admin, or Promote.All/Manage, or View.All; else assigned only */
  const hasPromoteOrViewAllScope =
    perm.includes('Student.Promote.All') ||
    perm.includes('Student.Manage') ||
    perm.includes('Student.View.All');

  const { data: profile } = useQuery({
    queryKey: ['profile'],
    queryFn: () => authApi.getProfile(),
  });
  const profileData = profile?.data ?? profile?.Data ?? profile;
  const role = profileData?.role ?? profileData?.Role ?? '';
  const isTeacherOrStaff = role === 'Teacher' || role === 'Staff';

  const rawAssignmentsFromProfile =
    profileData?.classTeacherAssignments ??
    profileData?.ClassTeacherAssignments ??
    profileData?.class_teacher_assignments;
  const assignmentList = Array.isArray(rawAssignmentsFromProfile) ? rawAssignmentsFromProfile : [];
  const fallbackClassId =
    profileData?.classTeacherClassId ?? profileData?.ClassTeacherClassId ?? profileData?.class_teacher_class_id ?? null;
  const fallbackSectionId =
    profileData?.classTeacherSectionId ?? profileData?.ClassTeacherSectionId ?? profileData?.class_teacher_section_id ?? null;
  const effectiveAssignments =
    assignmentList.length > 0
      ? assignmentList
      : fallbackClassId && fallbackSectionId
        ? [{ classId: fallbackClassId, sectionId: fallbackSectionId }]
        : [];

  const assignedClassIds = Array.from(
    new Set(
      effectiveAssignments
        .map((a) => String(a?.classId ?? a?.ClassId ?? a?.class_id ?? ''))
        .filter(Boolean)
    )
  );

  const assignedSessionIds = useMemo(() => {
    const ids = effectiveAssignments
      .map((a) =>
        String(a?.academicSessionId ?? a?.AcademicSessionId ?? a?.academic_session_id ?? '')
      )
      .filter(Boolean);
    return new Set(ids);
  }, [effectiveAssignments]);

  const restrictListToAssigned = isTeacherOrStaff && !hasPromoteOrViewAllScope;

  const { data: sessions = [] } = useQuery({
    queryKey: ['academic-sessions'],
    queryFn: async () => {
      const res = await academicApi.getSessions();
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });

  useEffect(() => {
    if (sessions.length > 0 && !selectedSessionId) {
      const active = sessions.find((s) => s.isActive ?? s.IsActive);
      const sid = active?.id ?? active?.Id ?? sessions[0]?.id ?? sessions[0]?.Id;
      if (sid) setSelectedSessionId(String(sid));
    }
  }, [sessions, selectedSessionId]);

  useEffect(() => {
    setFilterClassId('');
    setFilterSectionId('');
    setPage(1);
    setSelectedStudentIds([]);
  }, [selectedSessionId]);

  useEffect(() => {
    setSelectedStudentIds([]);
    setPage(1);
  }, [filterClassId, filterSectionId]);

  const { data: classes = [] } = useQuery({
    queryKey: ['promotion-classes', selectedSessionId],
    queryFn: async () => {
      const res = await academicApi.getClasses(selectedSessionId || null);
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedSessionId,
  });

  const classesList = Array.isArray(classes) ? classes : [];
  const visibleClasses =
    restrictListToAssigned && assignedClassIds.length > 0
      ? classesList.filter((c) => assignedClassIds.includes(String(c.id ?? c.Id)))
      : classesList;

  const { data: filterSectionsData = [] } = useQuery({
    queryKey: ['promotion-sections', filterClassId, selectedSessionId],
    queryFn: async () => {
      const res = await academicApi.getSections(filterClassId, selectedSessionId || null);
      const raw = res?.data ?? res?.Data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
    enabled: !!filterClassId && !!selectedSessionId,
  });

  const filterSections = Array.isArray(filterSectionsData) ? filterSectionsData : [];
  const assignedSectionIdsForSelectedClass = new Set(
    effectiveAssignments
      .filter(
        (a) => String(a?.classId ?? a?.ClassId ?? a?.class_id ?? '') === String(filterClassId)
      )
      .map((a) => String(a?.sectionId ?? a?.SectionId ?? a?.section_id ?? ''))
      .filter(Boolean)
  );

  const visibleFilterSections =
    restrictListToAssigned && assignedSectionIdsForSelectedClass.size > 0
      ? filterSections.filter((s) =>
          assignedSectionIdsForSelectedClass.has(String(s.id ?? s.Id))
        )
      : filterSections;

  useEffect(() => {
    if (restrictListToAssigned && effectiveAssignments.length > 0 && !filterClassId) {
      const firstClassId =
        effectiveAssignments[0]?.classId ??
        effectiveAssignments[0]?.ClassId ??
        effectiveAssignments[0]?.class_id;
      const firstSectionId =
        effectiveAssignments[0]?.sectionId ??
        effectiveAssignments[0]?.SectionId ??
        effectiveAssignments[0]?.section_id;
      if (firstClassId) setFilterClassId(String(firstClassId));
      if (firstSectionId) setFilterSectionId(String(firstSectionId));
    }
  }, [restrictListToAssigned, effectiveAssignments, filterClassId]);

  useEffect(() => {
    if (!restrictListToAssigned) return;
    if (!filterClassId || visibleFilterSections.length === 0) return;
    const hasSelected = visibleFilterSections.some(
      (s) => String(s.id ?? s.Id) === String(filterSectionId)
    );
    if (!hasSelected) {
      const firstId = visibleFilterSections[0]?.id ?? visibleFilterSections[0]?.Id;
      if (firstId) setFilterSectionId(String(firstId));
    }
  }, [restrictListToAssigned, filterClassId, filterSectionId, visibleFilterSections]);

  const { data: studentsData, isLoading } = useQuery({
    queryKey: ['students-by-class-section', filterClassId, filterSectionId, selectedSessionId],
    queryFn: async () => {
      const res = await studentsApi.getStudentByClass(
        filterClassId,
        filterSectionId,
        false,
        selectedSessionId || null
      );
      const list = res?.data ?? res?.Data;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!filterClassId && !!filterSectionId && !!selectedSessionId,
  });

  const { data: promoteDialogClasses = [] } = useQuery({
    queryKey: ['promote-dialog-classes', promoteTargets.toAcademicSessionId],
    queryFn: async () => {
      const res = await academicApi.getClasses(promoteTargets.toAcademicSessionId || null);
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    enabled: promoteDialogOpen && !!promoteTargets.toAcademicSessionId,
  });

  const promoteDialogClassesList = Array.isArray(promoteDialogClasses) ? promoteDialogClasses : [];

  const { data: promoteSectionsRaw = [] } = useQuery({
    queryKey: ['promote-dialog-sections', promoteTargets.toClassId, promoteTargets.toAcademicSessionId],
    queryFn: async () => {
      const res = await academicApi.getSections(
        promoteTargets.toClassId,
        promoteTargets.toAcademicSessionId || null
      );
      const raw = res?.data ?? res?.Data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
    enabled: !!promoteTargets.toClassId && promoteDialogOpen && !!promoteTargets.toAcademicSessionId,
  });

  const promoteSessionChoices = useMemo(() => {
    if (!restrictPromotePicker || assignedSessionIds.size === 0) return sessions;
    return sessions.filter((s) => assignedSessionIds.has(String(s.id ?? s.Id)));
  }, [restrictPromotePicker, assignedSessionIds, sessions]);

  const promoteClassChoices = useMemo(() => {
    if (!restrictPromotePicker || assignedClassIds.length === 0) return promoteDialogClassesList;
    return promoteDialogClassesList.filter((c) =>
      assignedClassIds.includes(String(c.id ?? c.Id))
    );
  }, [restrictPromotePicker, assignedClassIds, promoteDialogClassesList]);

  const promoteSectionChoices = useMemo(() => {
    const raw = Array.isArray(promoteSectionsRaw) ? promoteSectionsRaw : [];
    if (!restrictPromotePicker) return raw;
    const allowed = new Set(
      effectiveAssignments
        .filter(
          (a) =>
            String(a?.classId ?? a?.ClassId ?? a?.class_id ?? '') ===
            String(promoteTargets.toClassId)
        )
        .map((a) => String(a?.sectionId ?? a?.SectionId ?? a?.section_id ?? ''))
        .filter(Boolean)
    );
    if (allowed.size === 0) return raw;
    return raw.filter((s) => allowed.has(String(s.id ?? s.Id)));
  }, [restrictPromotePicker, effectiveAssignments, promoteTargets.toClassId, promoteSectionsRaw]);

  const sectionIdToName = useMemo(() => {
    const map = {};
    visibleFilterSections.forEach((sec) => {
      const id = sec.id ?? sec.Id;
      const name = sec.name ?? sec.Name;
      if (id) map[id] = name;
    });
    return map;
  }, [visibleFilterSections]);

  const promoteManyMutation = useMutation({
    mutationFn: async (vars) => {
      const body = vars.body;
      const ids =
        Array.isArray(vars.ids) && vars.ids.length > 0
          ? vars.ids.map(String)
          : vars.id != null
            ? [String(vars.id)]
            : [];
      const outcomes = [];
      for (const id of ids) {
        const response = await studentsApi.promoteStudent(id, body);
        const ok = response?.success ?? response?.Success;
        outcomes.push({ id, ok, response });
      }
      return outcomes;
    },
    onSuccess: (outcomes) => {
      const okCount = outcomes.filter((o) => o.ok).length;
      const failCount = outcomes.length - okCount;
      if (okCount > 0) {
        toast.success(
          outcomes.length === 1
            ? outcomes[0].response?.message ??
              outcomes[0].response?.Message ??
              'Student promoted successfully'
            : `Successfully promoted ${okCount} student(s).`
        );
        queryClient.invalidateQueries({
          queryKey: ['students-by-class-section', filterClassId, filterSectionId, selectedSessionId],
        });
        queryClient.invalidateQueries({ queryKey: ['students'] });
        setPromoteDialogOpen(false);
        setStudentsToPromote([]);
        setSelectedStudentIds([]);
        setPromoteTargets({ toAcademicSessionId: '', toClassId: '', toSectionId: '' });
      }
      if (failCount > 0) {
        const firstFail = outcomes.find((o) => !o.ok);
        toast.error(
          outcomes.length === 1
            ? getApiErrorMessage(firstFail?.response, 'Failed to promote student')
            : `${failCount} of ${outcomes.length} failed. ${getApiErrorMessage(firstFail?.response, 'Error')}`
        );
      }
    },
    onError: (err) => {
      const data = err?.response?.data;
      toast.error(
        data && typeof data === 'object'
          ? getApiErrorMessage(data, 'Failed to promote students')
          : 'Failed to promote students'
      );
    },
  });

  const studentsArray = Array.isArray(studentsData) ? studentsData : [];
  const filteredStudents = studentsArray.filter(
    (student) =>
      (student.fullName ?? student.FullName ?? '')
        .toLowerCase()
        .includes(searchTerm.toLowerCase()) ||
      (student.admissionNo ?? student.AdmissionNo ?? '')
        .toLowerCase()
        .includes(searchTerm.toLowerCase()) ||
      (student.email ?? student.Email ?? '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalStudents = filteredStudents.length;
  const totalPages = totalStudents > 0 ? Math.ceil(totalStudents / pageSize) : 1;
  const paginatedStudents = filteredStudents.slice(
    (page - 1) * pageSize,
    page * pageSize
  );

  const selectedIdSet = useMemo(
    () => new Set(selectedStudentIds.map(String)),
    [selectedStudentIds]
  );

  const pageStudentIds = useMemo(
    () => paginatedStudents.map((s) => String(s.id ?? s.Id)).filter(Boolean),
    [paginatedStudents]
  );

  const allOnPageSelected =
    pageStudentIds.length > 0 && pageStudentIds.every((id) => selectedIdSet.has(id));
  const someOnPageSelected = pageStudentIds.some((id) => selectedIdSet.has(id));

  const toggleStudentSelected = (studentId) => {
    const id = String(studentId);
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllOnPage = () => {
    if (pageStudentIds.length === 0) return;
    setSelectedStudentIds((prev) => {
      const set = new Set(prev.map(String));
      const allOnPage = pageStudentIds.every((id) => set.has(id));
      if (allOnPage) {
        return prev.filter((id) => !pageStudentIds.includes(String(id)));
      }
      return Array.from(new Set([...prev.map(String), ...pageStudentIds]));
    });
  };

  const selectAllFiltered = () => {
    const ids = filteredStudents.map((s) => String(s.id ?? s.Id)).filter(Boolean);
    setSelectedStudentIds(ids);
  };

  const openPromoteDialog = (studentList) => {
    if (!studentList?.length) return;
    setStudentsToPromote(studentList);
    const first = studentList[0];
    const sid =
      first?.academicSessionId ??
      first?.AcademicSessionId ??
      selectedSessionId ??
      '';
    setPromoteTargets({
      toAcademicSessionId: sid ? String(sid) : '',
      toClassId: '',
      toSectionId: '',
    });
    setPromoteDialogOpen(true);
  };

  const handlePromote = (student) => {
    openPromoteDialog([student]);
  };

  const handlePromoteSelected = () => {
    if (selectedStudentIds.length === 0) {
      toast.error('Select at least one student.');
      return;
    }
    const list = selectedStudentIds.map((id) => {
      const s = filteredStudents.find((st) => String(st.id ?? st.Id) === id);
      return (
        s ?? {
          id,
          fullName: `Student ${id.slice(0, 8)}…`,
          FullName: `Student ${id.slice(0, 8)}…`,
        }
      );
    });
    openPromoteDialog(list);
  };

  const handlePromoteSubmit = (e) => {
    e.preventDefault();
    const ids = studentsToPromote.map((s) => String(s.id ?? s.Id)).filter(Boolean);
    const { toAcademicSessionId, toClassId, toSectionId } = promoteTargets;
    if (!ids.length || !toAcademicSessionId || !toClassId || !toSectionId) {
      toast.error('Select academic session, class, and section to promote into.');
      return;
    }
    promoteManyMutation.mutate({
      ids,
      body: {
        toClassId,
        toSectionId,
        toAcademicSessionId,
      },
    });
  };

  /** Legacy names kept for stale HMR / older snippets; prefer studentsToPromote + promoteManyMutation */
  const promotingStudent = studentsToPromote[0] ?? null;
  const promoteMutation = promoteManyMutation;

  if (!canPromote) {
    return (
      <AppLayout>
        <PageHeader title="Student promotion" description="You do not have permission to promote students." />
        <div className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
          Ask your school admin to grant <strong>Student.Promote</strong> or{' '}
          <strong>Student.Promote.All</strong>.
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageHeader
        title="Student promotion"
        description={
          restrictListToAssigned
            ? 'Select one or more students (or use Select all), then promote in one step. Scoped to your assigned class/section unless you have Promote.All.'
            : 'Select students with checkboxes, use Select all for everyone in the list, or promote one at a time. Choose destination session, class, and section.'
        }
        action={
          <Button variant="outline" asChild>
            <Link to="/students">
              <Users className="h-4 w-4 mr-2" />
              Students
            </Link>
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div className="space-y-2 min-w-[200px]">
          <Label>Working session</Label>
          <Select value={selectedSessionId} onValueChange={setSelectedSessionId}>
            <SelectTrigger>
              <SelectValue placeholder="Select session" />
            </SelectTrigger>
            <SelectContent>
              {sessions.map((s) => {
                const sid = s.id ?? s.Id;
                const name = s.name ?? s.Name ?? sid;
                return (
                  <SelectItem key={sid} value={String(sid)}>
                    {name}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2 min-w-[180px]">
          <Label>Class</Label>
          <Select
            value={filterClassId}
            onValueChange={(v) => {
              setFilterClassId(v);
              setFilterSectionId('');
              setPage(1);
            }}
            disabled={!selectedSessionId || visibleClasses.length === 0}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select class" />
            </SelectTrigger>
            <SelectContent>
              {visibleClasses.map((c) => {
                const id = c.id ?? c.Id;
                return (
                  <SelectItem key={id} value={String(id)}>
                    {c.name ?? c.Name ?? id}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2 min-w-[180px]">
          <Label>Section</Label>
          <Select
            value={filterSectionId}
            onValueChange={(v) => {
              setFilterSectionId(v);
              setPage(1);
            }}
            disabled={!filterClassId || visibleFilterSections.length === 0}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select section" />
            </SelectTrigger>
            <SelectContent>
              {visibleFilterSections.map((s) => {
                const id = s.id ?? s.Id;
                return (
                  <SelectItem key={id} value={String(id)}>
                    {s.name ?? s.Name ?? id}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2 min-w-[220px] flex-1">
          <Label>Search</Label>
          <Input
            placeholder="Name, admission no, email…"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      {restrictListToAssigned && (
        <p className="text-sm text-muted-foreground mb-4">
          Showing <strong>assigned</strong> classes/sections only. Admins can grant{' '}
          <strong>Student.Promote.All</strong> or <strong>Student.View.All</strong> for school-wide access.
        </p>
      )}

      {filterClassId && filterSectionId && !isLoading && (
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={selectAllFiltered}
            disabled={totalStudents === 0}
            data-testid="promote-select-all-filtered"
          >
            Select all ({totalStudents})
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setSelectedStudentIds([])}
            disabled={selectedStudentIds.length === 0}
          >
            Clear selection
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handlePromoteSelected}
            disabled={selectedStudentIds.length === 0}
            data-testid="promote-selected-btn"
          >
            <ArrowUpCircle className="h-4 w-4 mr-2" />
            Promote selected ({selectedStudentIds.length})
          </Button>
          {selectedStudentIds.length > 0 && (
            <span className="text-sm text-muted-foreground">
              {selectedStudentIds.length} selected
              {totalStudents > pageSize ? ' (across pages)' : ''}
            </span>
          )}
        </div>
      )}

      <div className="bg-card border rounded-lg">
        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox
                    checked={
                      allOnPageSelected ? true : someOnPageSelected ? 'indeterminate' : false
                    }
                    onCheckedChange={toggleSelectAllOnPage}
                    disabled={paginatedStudents.length === 0}
                    aria-label="Select all students on this page"
                  />
                </TableHead>
                <TableHead>Admission</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Class</TableHead>
                <TableHead>Section</TableHead>
                <TableHead>Date of birth</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedStudents.length > 0 ? (
                paginatedStudents.map((student) => (
                  <TableRow key={student.id ?? student.Id}>
                    <TableCell className="w-10">
                      <Checkbox
                        checked={selectedIdSet.has(String(student.id ?? student.Id))}
                        onCheckedChange={() => toggleStudentSelected(student.id ?? student.Id)}
                        aria-label={`Select ${student.fullName ?? student.FullName ?? 'student'}`}
                      />
                    </TableCell>
                    <TableCell className="font-mono text-sm">
                      {student.admissionNo ?? student.AdmissionNo ?? '—'}
                    </TableCell>
                    <TableCell className="font-medium">
                      {student.fullName ?? student.FullName ?? '—'}
                    </TableCell>
                    <TableCell>
                      {classesList.find(
                        (c) => String(c.id ?? c.Id) === String(student.classId ?? student.ClassId)
                      )?.name ??
                        classesList.find(
                          (c) => String(c.id ?? c.Id) === String(student.classId ?? student.ClassId)
                        )?.Name ??
                        '—'}
                    </TableCell>
                    <TableCell>
                      {sectionIdToName[student.sectionId ?? student.SectionId] ?? '—'}
                    </TableCell>
                    <TableCell>{formatDate(student.dateOfBirth ?? student.DateOfBirth)}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handlePromote(student)}
                        data-testid={`promote-${student.id ?? student.Id}`}
                      >
                        <ArrowUpCircle className="h-4 w-4 mr-2" />
                        Promote
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
                    {!filterClassId || !filterSectionId
                      ? 'Select class and section to load students.'
                      : searchTerm
                        ? 'No students match your search.'
                        : 'No students in this class/section.'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </div>

      {totalStudents > pageSize && (
        <div className="flex items-center justify-between border rounded-lg px-4 py-3 mt-4">
          <p className="text-sm text-muted-foreground">
            Page {page} of {totalPages} ({totalStudents} students)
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

      <Dialog
        open={promoteDialogOpen}
        onOpenChange={(open) => {
          setPromoteDialogOpen(open);
          if (!open) setStudentsToPromote([]);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {studentsToPromote.length > 1
                ? `Promote ${studentsToPromote.length} students`
                : 'Promote student'}
            </DialogTitle>
            <DialogDescription>
              {studentsToPromote.length <= 1 ? (
                <>
                  Move{' '}
                  <strong>
                    {promotingStudent?.fullName ??
                      promotingStudent?.FullName ??
                      'this student'}
                  </strong>{' '}
                  to the selected class, section, and academic session.
                </>
              ) : (
                <>
                  Move{' '}
                  <strong>{studentsToPromote.length}</strong> students to the same class, section, and
                  academic session:{' '}
                  {studentsToPromote
                    .slice(0, 3)
                    .map((s) => s.fullName ?? s.FullName ?? '—')
                    .join(', ')}
                  {studentsToPromote.length > 3 ? ` and ${studentsToPromote.length - 3} more` : ''}.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePromoteSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Academic session *</Label>
              <Select
                value={promoteTargets.toAcademicSessionId || ''}
                onValueChange={(v) =>
                  setPromoteTargets((t) => ({
                    ...t,
                    toAcademicSessionId: v,
                    toClassId: '',
                    toSectionId: '',
                  }))
                }
              >
                <SelectTrigger data-testid="promote-session-select">
                  <SelectValue placeholder="Select session" />
                </SelectTrigger>
                <SelectContent>
                  {promoteSessionChoices.map((session) => {
                    const sid = session.id ?? session.Id;
                    return (
                      <SelectItem key={sid} value={String(sid)}>
                        {session.name ?? session.Name ?? sid}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Class *</Label>
              <Select
                value={promoteTargets.toClassId || ''}
                onValueChange={(v) =>
                  setPromoteTargets((t) => ({ ...t, toClassId: v, toSectionId: '' }))
                }
                disabled={!promoteTargets.toAcademicSessionId}
              >
                <SelectTrigger data-testid="promote-class-select">
                  <SelectValue
                    placeholder={
                      promoteTargets.toAcademicSessionId
                        ? 'Select class'
                        : 'Select session first'
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {promoteClassChoices.map((cls) => (
                    <SelectItem key={cls.id ?? cls.Id} value={String(cls.id ?? cls.Id)}>
                      {cls.name ?? cls.Name ?? cls.id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Section *</Label>
              <Select
                value={promoteTargets.toSectionId || ''}
                onValueChange={(v) => setPromoteTargets((t) => ({ ...t, toSectionId: v }))}
                disabled={!promoteTargets.toClassId}
              >
                <SelectTrigger data-testid="promote-section-select">
                  <SelectValue placeholder="Select section" />
                </SelectTrigger>
                <SelectContent>
                  {promoteSectionChoices.map((sec) => (
                    <SelectItem key={sec.id ?? sec.Id} value={String(sec.id ?? sec.Id)}>
                      {sec.name ?? sec.Name ?? sec.id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setPromoteDialogOpen(false);
                  setStudentsToPromote([]);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={promoteMutation.isPending} data-testid="promote-submit-btn">
                {promoteMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Promoting…
                  </>
                ) : studentsToPromote.length > 1 ? (
                  `Promote ${studentsToPromote.length}`
                ) : (
                  'Promote'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default StudentPromotionPage;
