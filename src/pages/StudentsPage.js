import React, { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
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
import { useNavigate, Link } from 'react-router-dom';
import { academicApi, studentsApi, feesApi, authApi } from '../lib/api';
import { toast } from 'sonner';
import { Plus, Edit, Trash2, Loader2, Search, UserPlus, ArrowUpCircle, MoreVertical, DollarSign } from 'lucide-react';
import { formatDate, getApiErrorMessage, cn } from '../lib/utils';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';

const ADMISSION_STEPS = [
  { id: 1, label: 'Basic details' },
  { id: 2, label: 'Academic details' },
  { id: 3, label: 'Bank details' },
];

const initialStudentForm = () => ({
  firstName: '',
  middleName: '',
  lastName: '',
  dateOfBirth: '',
  email: '',
  classId: '',
  sectionId: '',
  parentMobileNo: '',
  fatherName: '',
  motherName: '',
  addressLine: '',
  bloodGroup: '',
  aadharNo: '',
  udiseNo: '',
  fatherAadharNo: '',
  motherAadharNo: '',
  fatherOccupation: '',
  motherOccupation: '',
  penNo: '',
  bankName: '',
  bankAccountNo: '',
  bankIfsc: '',
  bankBranch: '',
});

const StudentsPage = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [promoteDialogOpen, setPromoteDialogOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [promotingStudent, setPromotingStudent] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [selectedClassId, setSelectedClassId] = useState("");
  const [filterClassId, setFilterClassId] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState({ title: '', description: '', onConfirm: () => {}, variant: 'default', confirmLabel: 'Confirm' });
  const [filterSectionId, setFilterSectionId] = useState("");
  const [promoteTargets, setPromoteTargets] = useState({
    toAcademicSessionId: '',
    toClassId: '',
    toSectionId: '',
  });
  const [formData, setFormData] = useState(() => initialStudentForm());
  const [admissionStep, setAdmissionStep] = useState(1);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const { data: profile } = useQuery({
    queryKey: ['profile'],
    queryFn: () => authApi.getProfile(),
  });
  const profileData = profile?.data ?? profile?.Data ?? profile;
  const role = profileData?.role ?? profileData?.Role ?? '';
  const isTeacherOrStaff = role === 'Teacher' || role === 'Staff';
  const hasStudentViewAll =
    Array.isArray(user?.perm) &&
    (user.perm.includes('Student.View.All') || user.perm.includes('Student.Manage'));

  const perm = Array.isArray(user?.perm) ? user.perm : [];
  const canPromote = perm.some((p) =>
    ['Student.Promote', 'Student.Promote.All', 'Student.Manage'].includes(p)
  );
  /** Backend: scoped promotion only when user has Student.Promote without .All or Manage */
  const restrictPromotePicker =
    perm.includes('Student.Promote') &&
    !perm.includes('Student.Promote.All') &&
    !perm.includes('Student.Manage');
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

  const { data: sessions = [] } = useQuery({
  queryKey: ["academicSessions"],
  queryFn: async () => {
    const res = await academicApi.getSessions();
    return res.data || [];
  }
});

  const { data: studentsData, isLoading } = useQuery({
    queryKey: ["students-by-class-section", filterClassId, filterSectionId, selectedSessionId],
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

  const { data: classes = [] } = useQuery({
    queryKey: ["students-classes", selectedSessionId],
    queryFn: async () => {
      const res = await academicApi.getClasses(selectedSessionId || null);
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedSessionId,
  });

  useEffect(() => {
  if (sessions.length > 0 && !selectedSessionId) {
    const activeSession = sessions.find(s => s.isActive);
    if (activeSession) {
      setSelectedSessionId(activeSession.id);
    }
  }
}, [sessions,selectedSessionId]);

  useEffect(() => {
    setFilterClassId('');
    setFilterSectionId('');
    setSelectedClassId('');
    setFormData((prev) => ({ ...prev, classId: '', sectionId: '' }));
  }, [selectedSessionId]);

  /*
  --------------------------------
  LOAD SECTIONS BASED ON CLASS
  --------------------------------
  */

  const { data: sectionsData } = useQuery({
    queryKey: ["students-sections", selectedClassId, selectedSessionId],
    queryFn: async () => {
      const res = await academicApi.getSections(selectedClassId, selectedSessionId || null);
      const raw = res?.data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
    enabled: !!selectedClassId && !!selectedSessionId,
  });

  const { data: filterSectionsData = [] } = useQuery({
    queryKey: ["students-sections", filterClassId, selectedSessionId],
    queryFn: async () => {
      const res = await academicApi.getSections(filterClassId, selectedSessionId || null);
      const raw = res?.data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
    enabled: !!filterClassId && !!selectedSessionId,
  });

  const sections = Array.isArray(sectionsData) ? sectionsData : [];
  const filterSections = useMemo(
    () => (Array.isArray(filterSectionsData) ? filterSectionsData : []),
    [filterSectionsData]
  );

  const { data: formSectionsData } = useQuery({
    queryKey: ["students-sections", formData.classId, selectedSessionId],
    queryFn: async () => {
      const res = await academicApi.getSections(formData.classId, selectedSessionId || null);
      const raw = res?.data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
    enabled: !!formData.classId && !!dialogOpen && !!selectedSessionId,
  });

  const { data: promoteDialogClassesData = [] } = useQuery({
    queryKey: ['promote-dialog-classes', promoteTargets.toAcademicSessionId],
    queryFn: async () => {
      const res = await academicApi.getClasses(promoteTargets.toAcademicSessionId || null);
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    enabled: promoteDialogOpen && !!promoteTargets.toAcademicSessionId,
  });
  const promoteDialogClassesList = Array.isArray(promoteDialogClassesData)
    ? promoteDialogClassesData
    : [];

  const { data: promoteSectionsRaw = [] } = useQuery({
    queryKey: ['promote-dialog-sections', promoteTargets.toClassId, promoteTargets.toAcademicSessionId],
    queryFn: async () => {
      const res = await academicApi.getSections(
        promoteTargets.toClassId,
        promoteTargets.toAcademicSessionId || null
      );
      const raw = res?.data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
    enabled: !!promoteTargets.toClassId && promoteDialogOpen && !!promoteTargets.toAcademicSessionId,
  });

  const formSections = Array.isArray(formSectionsData) ? formSectionsData : [];

  const sectionIdToName = useMemo(() => {
    const map = {};
    filterSections.forEach((sec) => {
      const id = sec.id ?? sec.Id;
      const name = sec.name ?? sec.Name;
      if (id) map[id] = name;
    });
    return map;
  }, [filterSections]);

  const classesList = Array.isArray(classes) ? classes : [];
  const selectedClassValidForSession = classesList.some(
    (c) => String(c.id ?? c.Id) === String(formData.classId)
  );
  const selectedSectionValidForClass = formSections.some(
    (s) => String(s.id ?? s.Id) === String(formData.sectionId)
  );
  const assignedClassIds = Array.from(new Set(
    effectiveAssignments
      .map((a) => String(a?.classId ?? a?.ClassId ?? a?.class_id ?? ''))
      .filter(Boolean)
  ));
  const assignedSectionIdsForSelectedClass = new Set(
    effectiveAssignments
      .filter((a) => String(a?.classId ?? a?.ClassId ?? a?.class_id ?? '') === String(filterClassId))
      .map((a) => String(a?.sectionId ?? a?.SectionId ?? a?.section_id ?? ''))
      .filter(Boolean)
  );
  const enforceAssignedScope = isTeacherOrStaff && !hasStudentViewAll;
  const visibleClasses = enforceAssignedScope && assignedClassIds.length > 0
    ? classesList.filter((c) => assignedClassIds.includes(String(c.id ?? c.Id)))
    : classesList;
  const visibleFilterSections = enforceAssignedScope && assignedSectionIdsForSelectedClass.size > 0
    ? filterSections.filter((s) => assignedSectionIdsForSelectedClass.has(String(s.id ?? s.Id)))
    : filterSections;

  const assignedSessionIds = useMemo(() => {
    const ids = effectiveAssignments
      .map((a) =>
        String(a?.academicSessionId ?? a?.AcademicSessionId ?? a?.academic_session_id ?? '')
      )
      .filter(Boolean);
    return new Set(ids);
  }, [effectiveAssignments]);

  const promoteSessionChoices = useMemo(() => {
    if (!restrictPromotePicker || assignedSessionIds.size === 0) return sessions;
    return sessions.filter((s) => assignedSessionIds.has(String(s.id)));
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

  useEffect(() => {
    if (enforceAssignedScope && effectiveAssignments.length > 0 && !filterClassId) {
      const firstClassId = effectiveAssignments[0]?.classId ?? effectiveAssignments[0]?.ClassId ?? effectiveAssignments[0]?.class_id;
      const firstSectionId = effectiveAssignments[0]?.sectionId ?? effectiveAssignments[0]?.SectionId ?? effectiveAssignments[0]?.section_id;
      if (firstClassId) setFilterClassId(String(firstClassId));
      if (firstSectionId) setFilterSectionId(String(firstSectionId));
    }
  }, [enforceAssignedScope, effectiveAssignments, filterClassId]);

  useEffect(() => {
    if (!enforceAssignedScope) return;
    if (!filterClassId || visibleFilterSections.length === 0) return;
    const hasSelected = visibleFilterSections.some(
      (s) => String(s.id ?? s.Id) === String(filterSectionId)
    );
    if (!hasSelected) {
      const firstSectionId = visibleFilterSections[0]?.id ?? visibleFilterSections[0]?.Id;
      if (firstSectionId) setFilterSectionId(String(firstSectionId));
    }
  }, [enforceAssignedScope, filterClassId, filterSectionId, visibleFilterSections]);

  const createMutation = useMutation({
    mutationFn: studentsApi.admitStudent,
    onSuccess: async (response) => {
      const ok = response?.success ?? response?.Success ?? true;
      if (!ok) {
        toast.error(getApiErrorMessage(response, 'Failed to admit student'));
        return;
      }
      setDialogOpen(false);
      resetForm();
      queryClient.invalidateQueries({ queryKey: ['students-by-class-section', filterClassId, filterSectionId, selectedSessionId] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      // Fee assignment on admission is handled server-side to avoid duplicate assignments.
      toast.success(response?.message || 'Student admitted successfully.');
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? getApiErrorMessage(msg, 'Failed to admit student')
          : 'Failed to admit student'
      );
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => {
      return studentsApi.updateStudent(id, data);
    },
    onSuccess: (response) => {
      if (response.success) {
        toast.success(response.message || 'Student updated successfully');
        queryClient.invalidateQueries({
          queryKey: ['students-by-class-section', filterClassId, filterSectionId, selectedSessionId],
        });
        setDialogOpen(false);
        resetForm();
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to update student'));
      }
    },
  });

  const promoteMutation = useMutation({
    mutationFn: ({ id, body }) => studentsApi.promoteStudent(id, body),
    onSuccess: (response) => {
      const ok = response?.success ?? response?.Success;
      if (!ok) {
        toast.error(getApiErrorMessage(response, 'Failed to promote student'));
        return;
      }
      toast.success(response?.message ?? response?.Message ?? 'Student promoted successfully');
      setPromoteDialogOpen(false);
      setPromotingStudent(null);
      setPromoteTargets({ toAcademicSessionId: '', toClassId: '', toSectionId: '' });
      queryClient.invalidateQueries({
        queryKey: ['students-by-class-section', filterClassId, filterSectionId, selectedSessionId],
      });
      queryClient.invalidateQueries({ queryKey: ['students'] });
    },
    onError: (err) => {
      const data = err?.response?.data;
      toast.error(
        data && typeof data === 'object'
          ? getApiErrorMessage(data, 'Failed to promote student')
          : 'Failed to promote student'
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => studentsApi.deleteStudent(id),
    onSuccess: (response) => {
      const ok = response && (response.success === true || response.Success === true);
      const message = response?.message || response?.Message;
      if (ok || response === undefined) {
        toast.success(message || 'Student deleted successfully');
        queryClient.invalidateQueries({ queryKey: ['students'] });
      } else {
        toast.error(getApiErrorMessage(response || {}, 'Failed to delete student'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Failed to delete student') : 'Failed to delete student');
      queryClient.invalidateQueries({ queryKey: ['students'] });
    },
  });

  const validateAdmissionStep1 = () => {
    if (!formData.firstName?.trim() || !formData.lastName?.trim()) {
      toast.error('First and last name are required');
      return false;
    }
    if (!formData.dateOfBirth) {
      toast.error('Date of birth is required');
      return false;
    }
    if (!formData.email?.trim()) {
      toast.error('Email is required');
      return false;
    }
    if (!formData.parentMobileNo?.trim()) {
      toast.error('Parent mobile is required');
      return false;
    }
    return true;
  };

  const validateAdmissionStep2 = () => {
    if (!editingStudent && !selectedSessionId) {
      toast.error('Select a working session before continuing.');
      return false;
    }
    if (!formData.classId || !selectedClassValidForSession) {
      toast.error('Please select a valid class for the selected session.');
      return false;
    }
    if (!formData.sectionId || !selectedSectionValidForClass) {
      toast.error('Please select a valid section for the selected class.');
      return false;
    }
    return true;
  };

  const goNextAdmissionStep = () => {
    if (admissionStep === 1 && !validateAdmissionStep1()) return;
    if (admissionStep === 2 && !validateAdmissionStep2()) return;
    setAdmissionStep((s) => Math.min(3, s + 1));
  };

  const goPrevAdmissionStep = () => {
    setAdmissionStep((s) => Math.max(1, s - 1));
  };

  const resetForm = () => {
    setFormData(initialStudentForm());
    setEditingStudent(null);
    setAdmissionStep(1);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!editingStudent && !selectedSessionId) {
      toast.error('Select a working session before saving student data.');
      return;
    }
    if (!formData.classId || !selectedClassValidForSession) {
      toast.error('Please reselect class for the selected session.');
      return;
    }
    if (!formData.sectionId || !selectedSectionValidForClass) {
      toast.error('Please reselect section for the selected class.');
      return;
    }
    if (editingStudent) {
      updateMutation.mutate({ id: editingStudent.id, data: formData });
    } else {
      createMutation.mutate({
        ...formData,
        academicSessionId: selectedSessionId,
      });
    }
  };

  const handleEdit = (student) => {
    setEditingStudent(student);
    setAdmissionStep(1);
    const studentSessionId =
      student.academicSessionId ?? student.AcademicSessionId ?? '';
    if (studentSessionId) {
      setSelectedSessionId(String(studentSessionId));
    }
    setFormData({
      ...initialStudentForm(),
      firstName: student.firstName ?? student.FirstName ?? '',
      middleName: student.middleName ?? student.MiddleName ?? '',
      lastName: student.lastName ?? student.LastName ?? '',
      dateOfBirth: (student.dateOfBirth ?? student.DateOfBirth ?? '').split?.('T')?.[0] || '',
      email: student.email ?? student.Email ?? '',
      classId: student.classId ?? student.ClassId ?? '',
      sectionId: student.sectionId ?? student.SectionId ?? '',
      parentMobileNo: student.parentMobileNo ?? student.ParentMobileNo ?? '',
      fatherName: student.fatherName ?? student.FatherName ?? '',
      motherName: student.motherName ?? student.MotherName ?? '',
      addressLine: student.addressLine ?? student.AddressLine ?? '',
      bloodGroup: student.bloodGroup ?? student.BloodGroup ?? '',
      aadharNo: student.aadharNo ?? student.AadharNo ?? '',
      udiseNo: student.udiseNo ?? student.UdiseNo ?? student.UDISENo ?? '',
      fatherAadharNo: student.fatherAadharNo ?? student.FatherAadharNo ?? '',
      motherAadharNo: student.motherAadharNo ?? student.MotherAadharNo ?? '',
      fatherOccupation: student.fatherOccupation ?? student.FatherOccupation ?? '',
      motherOccupation: student.motherOccupation ?? student.MotherOccupation ?? '',
      penNo: student.penNo ?? student.PenNo ?? student.PENNo ?? '',
      bankName: student.bankName ?? student.BankName ?? '',
      bankAccountNo: student.bankAccountNo ?? student.BankAccountNo ?? '',
      bankIfsc: student.bankIfsc ?? student.BankIfsc ?? student.BankIFSC ?? '',
      bankBranch: student.bankBranch ?? student.BankBranch ?? '',
    });
    setDialogOpen(true);
  };

  const handleDelete = (student) => {
    const id = student?.id ?? student;
    if (!id) {
      toast.error('Invalid student');
      return;
    }
    setConfirmConfig({
      title: 'Delete student',
      description: 'Are you sure you want to delete this student?',
      confirmLabel: 'Delete',
      variant: 'destructive',
      onConfirm: () => deleteMutation.mutate(String(id)),
    });
    setConfirmOpen(true);
  };

  const handlePromote = (student) => {
    setPromotingStudent(student);
    const sid =
      student?.academicSessionId ??
      student?.AcademicSessionId ??
      selectedSessionId ??
      '';
    setPromoteTargets({
      toAcademicSessionId: sid ? String(sid) : '',
      toClassId: '',
      toSectionId: '',
    });
    setPromoteDialogOpen(true);
  };

  const handlePromoteSubmit = (e) => {
    e.preventDefault();
    if (!promotingStudent) return;
    const id = promotingStudent.id ?? promotingStudent.Id;
    const { toAcademicSessionId, toClassId, toSectionId } = promoteTargets;
    if (!id || !toAcademicSessionId || !toClassId || !toSectionId) {
      toast.error('Select academic session, class, and section to promote into.');
      return;
    }
    promoteMutation.mutate({
      id: String(id),
      body: {
        toClassId,
        toSectionId,
        toAcademicSessionId,
      },
    });
  };

  const studentsArray = Array.isArray(studentsData) ? studentsData : [];
  const filteredStudents = studentsArray.filter((student) =>
    (student.fullName ?? student.FullName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (student.admissionNo ?? student.AdmissionNo ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (student.email ?? student.Email ?? '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalStudents = Array.isArray(filteredStudents) ? filteredStudents.length : 0;
  const totalPages = totalStudents > 0 ? Math.ceil(totalStudents / pageSize) : 1;
  const paginatedStudents =
    Array.isArray(filteredStudents)
      ? filteredStudents.slice((page - 1) * pageSize, page * pageSize)
      : [];

  const StudentDueCell = ({ studentId }) => {
    const { data, isLoading: loading } = useQuery({
      queryKey: ['student-fee-summary', studentId],
      queryFn: async () => {
        const res = await feesApi.getStudentFeeSummary(studentId);
        return res?.data ?? res?.Data ?? res;
      },
      enabled: !!studentId,
    });

    if (!studentId) return '—';
    if (loading) {
      return <span className="text-xs text-muted-foreground">...</span>;
    }

    const pending =
      data?.pending ??
      data?.Pending ??
      data?.totalPending ??
      data?.TotalPending ??
      null;

    if (pending == null) return '—';

    const value = Number(pending);
    if (Number.isNaN(value)) return '—';

    return (
      <span className={value > 0 ? 'text-red-600 font-semibold' : 'text-muted-foreground'}>
        {value.toFixed(2)}
      </span>
    );
  };

  return (
    <AppLayout>
      <PageHeader
        title="Students"
        description="Manage student admissions and records"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {canPromote ? (
              <Button variant="outline" asChild>
                <Link to="/students/promote">
                  <ArrowUpCircle className="h-4 w-4 mr-2" />
                  Promotion
                </Link>
              </Button>
            ) : null}
            <Dialog
              open={dialogOpen}
              onOpenChange={(open) => {
                setDialogOpen(open);
                if (!open) resetForm();
              }}
            >
            <DialogTrigger asChild>
              <Button onClick={resetForm} data-testid="admit-student-btn">
                <UserPlus className="h-4 w-4 mr-2" />
                Admit Student
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {editingStudent ? 'Edit Student' : 'Admit Student'}
                </DialogTitle>
                <DialogDescription>
                  {editingStudent
                    ? 'Update in three steps: basic, academic, and bank details.'
                    : 'Step 1: basic details → Step 2: academic → Step 3: bank details, then save.'}
                </DialogDescription>
              </DialogHeader>
              <div
                className="mb-4 flex flex-wrap items-center justify-center gap-2 text-xs"
                aria-label="Admission steps"
              >
                {ADMISSION_STEPS.map((step) => (
                  <span
                    key={step.id}
                    className={cn(
                      'rounded-full px-3 py-1.5 font-medium',
                      admissionStep === step.id
                        ? 'bg-primary text-primary-foreground'
                        : admissionStep > step.id
                          ? 'bg-muted text-foreground'
                          : 'bg-muted/60 text-muted-foreground'
                    )}
                  >
                    {step.id}. {step.label}
                  </span>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (admissionStep !== 3) return;
                  handleSubmit(e);
                }}
              >
                <div className="space-y-4">
                  {admissionStep === 1 ? (
                    <>
                      <p className="text-sm font-medium text-muted-foreground">Basic details</p>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="space-y-2">
                          <Label htmlFor="firstName">First Name *</Label>
                          <Input
                            id="firstName"
                            value={formData.firstName}
                            onChange={(e) =>
                              setFormData({ ...formData, firstName: e.target.value })
                            }
                            data-testid="student-first-name-input"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="middleName">Middle Name</Label>
                          <Input
                            id="middleName"
                            value={formData.middleName}
                            onChange={(e) =>
                              setFormData({ ...formData, middleName: e.target.value })
                            }
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="lastName">Last Name *</Label>
                          <Input
                            id="lastName"
                            value={formData.lastName}
                            onChange={(e) =>
                              setFormData({ ...formData, lastName: e.target.value })
                            }
                            data-testid="student-last-name-input"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="dateOfBirth">Date of Birth *</Label>
                          <Input
                            id="dateOfBirth"
                            type="date"
                            value={formData.dateOfBirth}
                            onChange={(e) =>
                              setFormData({ ...formData, dateOfBirth: e.target.value })
                            }
                            data-testid="student-dob-input"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="bloodGroup">Blood Group</Label>
                          <Select
                            value={formData.bloodGroup || '__empty'}
                            onValueChange={(value) =>
                              setFormData({
                                ...formData,
                                bloodGroup: value === '__empty' ? '' : value,
                              })
                            }
                          >
                            <SelectTrigger id="bloodGroup" data-testid="student-blood-group-select">
                              <SelectValue placeholder="Select blood group" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__empty">Not specified</SelectItem>
                              <SelectItem value="A+">A+</SelectItem>
                              <SelectItem value="A-">A-</SelectItem>
                              <SelectItem value="B+">B+</SelectItem>
                              <SelectItem value="B-">B-</SelectItem>
                              <SelectItem value="AB+">AB+</SelectItem>
                              <SelectItem value="AB-">AB-</SelectItem>
                              <SelectItem value="O+">O+</SelectItem>
                              <SelectItem value="O-">O-</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="email">Email *</Label>
                          <Input
                            id="email"
                            type="email"
                            value={formData.email}
                            onChange={(e) =>
                              setFormData({ ...formData, email: e.target.value })
                            }
                            data-testid="student-email-input"
                          />
                          <p className="text-xs text-muted-foreground mt-1">
                            Parent or guardian email may be the same for multiple children.
                          </p>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="parentMobileNo">Parent Mobile *</Label>
                          <Input
                            id="parentMobileNo"
                            value={formData.parentMobileNo}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                parentMobileNo: e.target.value,
                              })
                            }
                            data-testid="student-parent-mobile-input"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="fatherName">Father Name</Label>
                          <Input
                            id="fatherName"
                            value={formData.fatherName}
                            onChange={(e) =>
                              setFormData({ ...formData, fatherName: e.target.value })
                            }
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="motherName">Mother Name</Label>
                          <Input
                            id="motherName"
                            value={formData.motherName}
                            onChange={(e) =>
                              setFormData({ ...formData, motherName: e.target.value })
                            }
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="fatherOccupation">Father occupation</Label>
                          <Input
                            id="fatherOccupation"
                            value={formData.fatherOccupation}
                            onChange={(e) =>
                              setFormData({ ...formData, fatherOccupation: e.target.value })
                            }
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="motherOccupation">Mother occupation</Label>
                          <Input
                            id="motherOccupation"
                            value={formData.motherOccupation}
                            onChange={(e) =>
                              setFormData({ ...formData, motherOccupation: e.target.value })
                            }
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="addressLine">Address</Label>
                        <Input
                          id="addressLine"
                          value={formData.addressLine}
                          onChange={(e) =>
                            setFormData({ ...formData, addressLine: e.target.value })
                          }
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="udiseNo">UDISE No.</Label>
                          <Input
                            id="udiseNo"
                            value={formData.udiseNo}
                            onChange={(e) =>
                              setFormData({ ...formData, udiseNo: e.target.value })
                            }
                            maxLength={32}
                            placeholder="e.g. 11-digit school UDISE"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="penNo">PEN No. (student)</Label>
                          <Input
                            id="penNo"
                            value={formData.penNo}
                            onChange={(e) =>
                              setFormData({ ...formData, penNo: e.target.value })
                            }
                            maxLength={64}
                            placeholder="Permanent Education Number"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="aadharNo">Student Aadhaar No.</Label>
                          <Input
                            id="aadharNo"
                            inputMode="numeric"
                            value={formData.aadharNo}
                            onChange={(e) =>
                              setFormData({ ...formData, aadharNo: e.target.value })
                            }
                            maxLength={12}
                            data-testid="student-aadhar-input"
                          />
                          <p className="text-xs text-muted-foreground mt-1">
                            Must be unique per student in this school (siblings may share email, not
                            Aadhaar).
                          </p>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="fatherAadharNo">Father Aadhaar No.</Label>
                          <Input
                            id="fatherAadharNo"
                            inputMode="numeric"
                            value={formData.fatherAadharNo}
                            onChange={(e) =>
                              setFormData({ ...formData, fatherAadharNo: e.target.value })
                            }
                            maxLength={12}
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="motherAadharNo">Mother Aadhaar No.</Label>
                        <Input
                          id="motherAadharNo"
                          inputMode="numeric"
                          value={formData.motherAadharNo}
                          onChange={(e) =>
                            setFormData({ ...formData, motherAadharNo: e.target.value })
                          }
                          maxLength={12}
                        />
                      </div>
                    </>
                  ) : null}

                  {admissionStep === 2 ? (
                    <>
                      <p className="text-sm font-medium text-muted-foreground">Academic details</p>
                      {!editingStudent ? (
                        <div className="space-y-2">
                          <Label>Academic Session *</Label>
                          <Select value={selectedSessionId} onValueChange={setSelectedSessionId}>
                            <SelectTrigger data-testid="student-admit-session-select">
                              <SelectValue placeholder="Select academic session first" />
                            </SelectTrigger>
                            <SelectContent>
                              {sessions.map((session) => (
                                <SelectItem key={session.id} value={session.id}>
                                  {session.name ?? session.id}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <p className="text-xs text-muted-foreground">
                            Choose class and section for this session.
                          </p>
                        </div>
                      ) : null}

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label>Class *</Label>
                          <Select
                            value={formData.classId || ''}
                            onValueChange={(value) => {
                              setFormData({
                                ...formData,
                                classId: value,
                                sectionId: '',
                              });
                            }}
                            disabled={!selectedSessionId}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Select class" />
                            </SelectTrigger>
                            <SelectContent>
                              {classesList.map((cls) => (
                                <SelectItem key={cls.id} value={String(cls.id)}>
                                  {cls.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label>Section *</Label>
                          <Select
                            value={formData.sectionId || ''}
                            onValueChange={(value) =>
                              setFormData({ ...formData, sectionId: value })
                            }
                            disabled={!formData.classId || !selectedSessionId}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Select section" />
                            </SelectTrigger>
                            <SelectContent>
                              {(formSections || []).map((sec) => (
                                <SelectItem key={sec.id} value={String(sec.id)}>
                                  {sec.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </>
                  ) : null}

                  {admissionStep === 3 ? (
                    <>
                      <p className="text-sm font-medium text-muted-foreground">Bank details (student)</p>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="bankName">Bank name</Label>
                          <Input
                            id="bankName"
                            value={formData.bankName}
                            onChange={(e) =>
                              setFormData({ ...formData, bankName: e.target.value })
                            }
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="bankBranch">Branch</Label>
                          <Input
                            id="bankBranch"
                            value={formData.bankBranch}
                            onChange={(e) =>
                              setFormData({ ...formData, bankBranch: e.target.value })
                            }
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="bankAccountNo">Account number</Label>
                          <Input
                            id="bankAccountNo"
                            value={formData.bankAccountNo}
                            onChange={(e) =>
                              setFormData({ ...formData, bankAccountNo: e.target.value })
                            }
                            autoComplete="off"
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
                            maxLength={11}
                            className="font-mono uppercase"
                          />
                        </div>
                      </div>
                    </>
                  ) : null}
                </div>
                <DialogFooter className="mt-6 flex flex-wrap gap-2 sm:justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <div className="flex flex-wrap gap-2">
                    {admissionStep > 1 ? (
                      <Button type="button" variant="secondary" onClick={goPrevAdmissionStep}>
                        Back
                      </Button>
                    ) : null}
                    {admissionStep < 3 ? (
                      <Button type="button" onClick={goNextAdmissionStep}>
                        Next
                      </Button>
                    ) : null}
                    {admissionStep === 3 ? (
                      <Button
                        type="submit"
                        disabled={
                          createMutation.isPending ||
                          updateMutation.isPending ||
                          (!editingStudent && !selectedSessionId) ||
                          !selectedClassValidForSession ||
                          !selectedSectionValidForClass
                        }
                        data-testid="student-submit-btn"
                      >
                        {createMutation.isPending || updateMutation.isPending ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Saving...
                          </>
                        ) : editingStudent ? (
                          'Update'
                        ) : (
                          'Save admission'
                        )}
                      </Button>
                    ) : null}
                  </div>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          </div>
        }
      />
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label>Class</Label>
            <Select
              value={filterClassId}
              onValueChange={(v) => {
                setFilterClassId(v);
                setFilterSectionId('');
              }}
              disabled={enforceAssignedScope && visibleClasses.length <= 1}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select class" />
              </SelectTrigger>
              <SelectContent>
                {visibleClasses.map((c) => (
                  <SelectItem key={c.id ?? c.Id} value={String(c.id ?? c.Id)}>
                    {c.name ?? c.Name ?? (c.id ?? c.Id)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Section</Label>
            <Select
              value={filterSectionId}
              onValueChange={(v) => {
                setFilterSectionId(v);
              }}
              disabled={!filterClassId || (enforceAssignedScope && visibleFilterSections.length <= 1)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select section" />
              </SelectTrigger>
              <SelectContent>
                {visibleFilterSections.map((sec) => (
                  <SelectItem key={sec.id ?? sec.Id} value={String(sec.id ?? sec.Id)}>
                    {sec.name ?? sec.Name ?? (sec.id ?? sec.Id)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Working Session</Label>
            <Select value={selectedSessionId} onValueChange={setSelectedSessionId}>
              <SelectTrigger>
                <SelectValue placeholder="Academic session" />
              </SelectTrigger>
              <SelectContent>
                {sessions.map((session) => (
                  <SelectItem key={session.id} value={session.id}>
                    {session.name ?? session.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

      <div className="mb-4 relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by name, admission number, or email..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-10"
          data-testid="student-search-input"
        />
      </div>

      <div className="bg-card border rounded-lg overflow-x-auto">
        {!filterClassId || !filterSectionId ? (
          <div className="flex flex-col items-center justify-center p-12 text-center text-muted-foreground">
            <p>Select <strong>Class</strong> and <strong>Section</strong> above to view the student list.</p>
          </div>
        ) : isLoading ? (
          <div className="flex items-center justify-center p-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Roll No</TableHead>
                <TableHead>Admission No</TableHead>
                <TableHead>Full Name</TableHead>
                <TableHead>Class</TableHead>
                <TableHead>Section</TableHead>
                <TableHead>Date of Birth</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Parent Mobile</TableHead>
                <TableHead>Address</TableHead>
                <TableHead>Blood</TableHead>
                <TableHead>Aadhar</TableHead>
                <TableHead>Payment Due</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedStudents && paginatedStudents.length > 0 ? (
                paginatedStudents.map((student) => (
                  <TableRow key={student.id ?? student.Id}>
                    <TableCell className="font-mono text-sm">
                      {student.rollNo ?? student.RollNo ?? '—'}
                    </TableCell>
                    <TableCell className="font-mono text-sm">
                      {student.admissionNo ?? student.AdmissionNo ?? '—'}
                    </TableCell>
                    <TableCell className="font-medium">{student.fullName ?? student.FullName ?? '—'}</TableCell>
                    <TableCell>
                      {classesList.find((c) => (c.id ?? c.Id) === (student.classId ?? student.ClassId))?.name ?? classesList.find((c) => (c.id ?? c.Id) === (student.classId ?? student.ClassId))?.Name ?? '—'}
                    </TableCell>
                    <TableCell>
                      {sectionIdToName[student.sectionId ?? student.SectionId] ?? (student.sectionId ?? student.SectionId) ?? '—'}
                    </TableCell>
                    <TableCell>{formatDate(student.dateOfBirth ?? student.DateOfBirth)}</TableCell>
                    <TableCell>{student.email ?? student.Email ?? '—'}</TableCell>
                    <TableCell>{student.parentMobileNo ?? student.ParentMobileNo ?? '—'}</TableCell>
                    <TableCell className="max-w-[180px] truncate" title={student.addressLine ?? student.AddressLine ?? ''}>
                      {student.addressLine ?? student.AddressLine ?? '—'}
                    </TableCell>
                    <TableCell>{student.bloodGroup ?? student.BloodGroup ?? '—'}</TableCell>
                    <TableCell className="font-mono text-xs">{student.aadharNo ?? student.AadharNo ?? '—'}</TableCell>
                    <TableCell>
                      <StudentDueCell studentId={student.id ?? student.Id} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleEdit(student)}
                          data-testid={`edit-student-${student.id ?? student.Id}`}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        {canPromote ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handlePromote(student)}
                            title="Promote student"
                            data-testid={`promote-student-${student.id ?? student.Id}`}
                          >
                            <ArrowUpCircle className="h-4 w-4" />
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => navigate('/fees/students/manage', { state: { studentId: student.id ?? student.Id } })}
                          title="Manage fees"
                          data-testid={`fees-student-${student.id ?? student.Id}`}
                        >
                          <DollarSign className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(student)}
                          disabled={deleteMutation.isPending}
                          data-testid={`delete-student-${student.id ?? student.Id}`}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={13} className="text-center py-12">
                    <p className="text-muted-foreground">
                      {searchTerm
                        ? 'No students found matching your search.'
                        : 'No students found. Admit your first student to get started.'}
                    </p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </div>
      {totalStudents > pageSize && (
        <div className="flex items-center justify-between border-t px-4 py-3 mt-2">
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
      <Dialog open={promoteDialogOpen} onOpenChange={setPromoteDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Promote student</DialogTitle>
            <DialogDescription>
              Move{' '}
              <strong>
                {promotingStudent?.fullName ?? promotingStudent?.FullName ?? 'this student'}
              </strong>{' '}
              to another class, section, and academic session.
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
                onValueChange={(v) =>
                  setPromoteTargets((t) => ({ ...t, toSectionId: v }))
                }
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
                  setPromotingStudent(null);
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
                ) : (
                  'Promote'
                )}
              </Button>
            </DialogFooter>
          </form>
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

export default StudentsPage;
