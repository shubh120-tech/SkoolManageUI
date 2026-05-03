import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Label } from '../components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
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
import { Badge } from '../components/ui/badge';
import { academicApi, studentsApi, feesApi, authApi } from '../lib/api';
import { toast } from 'sonner';
import { Loader2, Plus, Trash2, Pencil, ChevronDown, Percent } from 'lucide-react';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../components/ui/collapsible';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Link } from 'react-router-dom';
import { getApiErrorMessage, formatCurrency } from '../lib/utils';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { mergePermissions, shouldRestrictFeesToAssignedClassesInUi } from '../lib/permissions';

const ManageStudentFeesPage = () => {
  const queryClient = useQueryClient();
  const location = useLocation();
  const { user } = useAuth();
  const preselectedStudentId = location.state?.studentId ?? location.state?.studentID ?? null;
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState(preselectedStudentId ?? '');
  const [addOptionalOpen, setAddOptionalOpen] = useState(false);
  const [addFeeTab, setAddFeeTab] = useState('monthly');
  const [optionalForm, setOptionalForm] = useState({ feeHeadId: '', amount: '', dueDate: '' });
  const [discountDialogOpen, setDiscountDialogOpen] = useState(false);
  const [discountAssignment, setDiscountAssignment] = useState(null);
  const [discountForm, setDiscountForm] = useState({ amount: '', reason: '' });
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState(null);
  const [editAmount, setEditAmount] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState({ title: '', description: '', onConfirm: () => {}, variant: 'default', confirmLabel: 'Confirm' });
  const perms = mergePermissions(user?.perm, user?.permissions);
  const canManageFees = perms.includes('Fees.Manage') || perms.includes('Fees.Manage.All');
  const enforceAssignedScope = shouldRestrictFeesToAssignedClassesInUi(user);

  const { data: profile } = useQuery({
    queryKey: ['profile'],
    queryFn: () => authApi.getProfile(),
  });
  const profileData = profile?.data ?? profile?.Data ?? profile;
  const rawAssignmentsFromProfile =
    profileData?.classTeacherAssignments ??
    profileData?.ClassTeacherAssignments ??
    profileData?.class_teacher_assignments ??
    [];
  const assignmentList = Array.isArray(rawAssignmentsFromProfile) ? rawAssignmentsFromProfile : [];

  const { data: sessionsData = [] } = useQuery({
    queryKey: ['academic-sessions'],
    queryFn: async () => {
      const res = await academicApi.getSessions();
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });

  const activeSessionId = useMemo(() => {
    const active = (sessionsData || []).find((s) => s.isActive ?? s.IsActive);
    return active?.id ?? active?.Id ?? (sessionsData || [])[0]?.id ?? (sessionsData || [])[0]?.Id ?? '';
  }, [sessionsData]);
  React.useEffect(() => {
    if (!selectedSessionId && activeSessionId) setSelectedSessionId(String(activeSessionId));
  }, [selectedSessionId, activeSessionId]);

  const { data: classesData = [] } = useQuery({
    queryKey: ['classes', selectedSessionId],
    queryFn: async () => {
      const res = await academicApi.getClasses(selectedSessionId || null);
      const list = res?.data ?? res?.Data;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedSessionId,
  });
  const classesList = Array.isArray(classesData) ? classesData : [];
  const assignedClassIds = Array.from(new Set(
    assignmentList
      .map((a) => String(a?.classId ?? a?.ClassId ?? a?.class_id ?? ''))
      .filter(Boolean)
  ));
  const assignedSectionIdsForSelectedClass = new Set(
    assignmentList
      .filter((a) => String(a?.classId ?? a?.ClassId ?? a?.class_id ?? '') === String(selectedClassId))
      .map((a) => String(a?.sectionId ?? a?.SectionId ?? a?.section_id ?? ''))
      .filter(Boolean)
  );
  const visibleClasses = !enforceAssignedScope
    ? classesList
    : assignedClassIds.length > 0
      ? classesList.filter((c) => assignedClassIds.includes(String(c.id ?? c.Id)))
      : [];

  const { data: sectionsData = [] } = useQuery({
    queryKey: ['sections', selectedClassId, selectedSessionId],
    queryFn: async () => {
      if (!selectedClassId) return [];
      const res = await academicApi.getSections(selectedClassId, selectedSessionId || null);
      const raw = res?.data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
    enabled: !!selectedClassId && !!selectedSessionId,
  });
  const sectionsList = Array.isArray(sectionsData) ? sectionsData : [];
  const visibleSections = enforceAssignedScope && assignedSectionIdsForSelectedClass.size > 0
    ? sectionsList.filter((s) => assignedSectionIdsForSelectedClass.has(String(s.id ?? s.Id)))
    : sectionsList;

  const { data: preselectedStudent } = useQuery({
    queryKey: ['student', preselectedStudentId],
    queryFn: async () => {
      const res = await studentsApi.getStudent(preselectedStudentId);
      const data = res?.data ?? res?.Data ?? res;
      return data;
    },
    enabled: !!preselectedStudentId && !selectedClassId && !selectedSectionId,
  });

  React.useEffect(() => {
    if (preselectedStudent && (preselectedStudent.classId ?? preselectedStudent.ClassId)) {
      const cid = preselectedStudent.classId ?? preselectedStudent.ClassId;
      const sid = preselectedStudent.sectionId ?? preselectedStudent.SectionId ?? '';
      setSelectedClassId(cid);
      setSelectedSectionId(sid);
    }
  }, [preselectedStudent]);
  React.useEffect(() => {
    if (!enforceAssignedScope || assignmentList.length === 0 || selectedClassId) return;
    const firstClassId = assignmentList[0]?.classId ?? assignmentList[0]?.ClassId ?? assignmentList[0]?.class_id;
    const firstSectionId = assignmentList[0]?.sectionId ?? assignmentList[0]?.SectionId ?? assignmentList[0]?.section_id;
    if (firstClassId) setSelectedClassId(String(firstClassId));
    if (firstSectionId) setSelectedSectionId(String(firstSectionId));
  }, [enforceAssignedScope, assignmentList, selectedClassId]);
  React.useEffect(() => {
    if (!enforceAssignedScope || !selectedClassId || visibleSections.length === 0) return;
    const hasSelected = visibleSections.some((s) => String(s.id ?? s.Id) === String(selectedSectionId));
    if (!hasSelected) {
      const firstSectionId = visibleSections[0]?.id ?? visibleSections[0]?.Id;
      if (firstSectionId) setSelectedSectionId(String(firstSectionId));
    }
  }, [enforceAssignedScope, selectedClassId, selectedSectionId, visibleSections]);

  const { data: studentsData = [] } = useQuery({
    queryKey: ['students-by-class-section', selectedClassId, selectedSectionId, selectedSessionId],
    queryFn: async () => {
      const res = await studentsApi.getStudentByClass(selectedClassId, selectedSectionId, false, selectedSessionId || null);
      const list = res?.data ?? res?.Data ?? res?.data?.data ?? res?.Data?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedClassId && !!selectedSectionId && !!selectedSessionId,
  });
  const studentsList = Array.isArray(studentsData) ? studentsData : [];

  const selectedStudent = useMemo(
    () => studentsList.find((s) => (s.id ?? s.Id) === selectedStudentId || String(s.id ?? s.Id) === String(selectedStudentId)),
    [studentsList, selectedStudentId]
  );
  const studentClassId = selectedStudent?.classId ?? selectedStudent?.ClassId ?? '';
  const studentSectionId = selectedStudent?.sectionId ?? selectedStudent?.SectionId ?? '';

  const { data: feeHeadsData = [] } = useQuery({
    queryKey: ['fee-heads'],
    queryFn: async () => {
      const res = await feesApi.getFeeHeads();
      const list = res?.data ?? res?.Data;
      return Array.isArray(list) ? list : [];
    },
  });

  const { data: classStructureData = [] } = useQuery({
    queryKey: ['class-fee-structure', studentClassId],
    queryFn: async () => {
      if (!studentClassId) return [];
      const res = await feesApi.getClassFeeStructure(studentClassId);
      const list = res?.data ?? res?.Data;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!studentClassId,
  });

  const { data: assignmentsData = [], isLoading: assignmentsLoading } = useQuery({
    queryKey: ['student-fee-assignments', selectedStudentId],
    queryFn: async () => {
      if (!selectedStudentId) return [];
      const res = await feesApi.getStudentFeeAssignments(selectedStudentId);
      const list = res?.data ?? res?.Data;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedStudentId,
  });

  const { data: feeSummaryData } = useQuery({
    queryKey: ['student-fee-summary', selectedStudentId],
    queryFn: async () => {
      const res = await feesApi.getStudentFeeSummary(selectedStudentId);
      return res?.data ?? res?.Data ?? null;
    },
    enabled: !!selectedStudentId,
  });

  const feeHeadNameById = useMemo(() => {
    const map = {};
    (feeHeadsData || []).forEach((f) => {
      const id = f.id ?? f.Id;
      map[String(id)] = f.name ?? f.Name ?? id;
    });
    return map;
  }, [feeHeadsData]);

  /** Class fee structure: fee head id → optional flag (for grouping “monthly base” vs transport/extras). */
  const classFeeStructureMap = useMemo(() => {
    const m = {};
    (classStructureData || []).forEach((row) => {
      const fhId = row.feeHeadId ?? row.FeeHeadId;
      if (!fhId) return;
      m[String(fhId)] = {
        isOptional: !!(row.isOptional ?? row.IsOptional),
      };
    });
    return m;
  }, [classStructureData]);

  const recurringByHeadId = useMemo(() => {
    const m = {};
    (feeHeadsData || []).forEach((f) => {
      m[String(f.id ?? f.Id)] = !!(f.isRecurring ?? f.IsRecurring);
    });
    return m;
  }, [feeHeadsData]);

  /** Mandatory fee heads from class structure (typical “monthly tuition” block). */
  const mandatoryClassFeeOptions = useMemo(() => {
    return (classStructureData || [])
      .filter((row) => !(row.isOptional ?? row.IsOptional))
      .map((row) => {
        const fhId = row.feeHeadId ?? row.FeeHeadId;
        const name = feeHeadNameById[String(fhId)] ?? fhId;
        return { id: String(fhId), name };
      })
      .filter((o) => o.id);
  }, [classStructureData, feeHeadNameById]);

  /** Optional class heads + any other heads (transport, custom, etc.). */
  const optionalAndOtherFeeOptions = useMemo(() => {
    const optionalIds = new Set(
      (classStructureData || [])
        .filter((row) => row.isOptional ?? row.IsOptional)
        .map((row) => String(row.feeHeadId ?? row.FeeHeadId))
        .filter(Boolean)
    );
    const ordered = [];
    (feeHeadsData || []).forEach((f) => {
      const id = String(f.id ?? f.Id);
      const name = f.name ?? f.Name ?? id;
      ordered.push({ id, name, isOptionalInClass: optionalIds.has(id) });
    });
    ordered.sort((a, b) => {
      if (a.isOptionalInClass !== b.isOptionalInClass) return a.isOptionalInClass ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    return ordered;
  }, [classStructureData, feeHeadsData]);

  const netForAssignment = (a) => {
    const gross = Number(a.amount ?? a.Amount ?? 0);
    const disc = Number(a.discountAmount ?? a.DiscountAmount ?? 0);
    const late = Number(a.lateFineAmount ?? a.LateFineAmount ?? 0);
    return gross - disc + late;
  };

  /** Group by month; split into “monthly base” vs “transport & other” for clearer management. */
  const assignmentsByMonth = useMemo(() => {
    const list = assignmentsData || [];
    const byMonth = {};
    list.forEach((a) => {
      const due = a.dueDate ?? a.DueDate;
      if (!due) return;
      const d = new Date(due);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (!byMonth[key]) byMonth[key] = [];
      byMonth[key].push(a);
    });
    const sortedKeys = Object.keys(byMonth).sort();
    return sortedKeys.map((key, idx) => {
      const rawItems = byMonth[key];
      const [y, m] = key.split('-').map(Number);
      const monthLabel = new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
      const items = rawItems.map((a) => {
        const fhId = a.feeHeadId ?? a.FeeHeadId;
        const sid = String(fhId);
        const st = classFeeStructureMap[sid];
        const category =
          st && !st.isOptional ? 'monthly_base' : st && st.isOptional ? 'optional_addon' : 'other';
        return {
          raw: a,
          fhId,
          name: feeHeadNameById[String(fhId)] ?? fhId,
          category,
          isRecurring: recurringByHeadId[String(fhId)],
          gross: Number(a.amount ?? a.Amount ?? 0),
          discount: Number(a.discountAmount ?? a.DiscountAmount ?? 0),
          lateFine: Number(a.lateFineAmount ?? a.LateFineAmount ?? 0),
          net: netForAssignment(a),
        };
      });
      const baseLines = items.filter((i) => i.category === 'monthly_base');
      const addonLines = items.filter((i) => i.category !== 'monthly_base');
      const monthNet = items.reduce((sum, i) => sum + i.net, 0);
      const subtotalGross = items.reduce((sum, i) => sum + i.gross, 0);
      return {
        key,
        monthLabel,
        items,
        baseLines,
        addonLines,
        monthNet,
        subtotalGross,
        defaultOpen: idx === sortedKeys.length - 1,
      };
    });
  }, [assignmentsData, feeHeadNameById, classFeeStructureMap, recurringByHeadId]);

  const removeAssignmentMutation = useMutation({
    mutationFn: (assignmentId) => feesApi.removeFeeAssignment(assignmentId),
    onSuccess: (response) => {
      if (response?.success ?? response?.Success) {
        toast.success('Fee assignment removed.');
        queryClient.invalidateQueries(['student-fee-assignments', selectedStudentId]);
        queryClient.invalidateQueries(['student-fee-summary', selectedStudentId]);
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to remove'));
      }
    },
    onError: (err) => toast.error(err?.response?.data?.message ?? err?.message ?? 'Failed to remove assignment'),
  });

  const updateAssignmentMutation = useMutation({
    mutationFn: ({ assignmentId, amount }) => feesApi.updateFeeAssignment(assignmentId, { amount }),
    onSuccess: (response) => {
      if (response?.success ?? response?.Success) {
        toast.success('Fee updated.');
        queryClient.invalidateQueries(['student-fee-assignments', selectedStudentId]);
        queryClient.invalidateQueries(['student-fee-summary', selectedStudentId]);
        setEditDialogOpen(false);
        setEditingAssignment(null);
        setEditAmount('');
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to update fee'));
      }
    },
    onError: (err) => toast.error(err?.response?.data?.message ?? err?.message ?? 'Failed to update fee'),
  });

  const discountMutation = useMutation({
    mutationFn: ({ assignmentId, discountAmount, discountReason }) =>
      feesApi.setFeeAssignmentDiscount(assignmentId, {
        discountAmount,
        discountReason: discountReason || undefined,
      }),
    onSuccess: (response) => {
      if (response?.success ?? response?.Success) {
        toast.success('Discount updated.');
        queryClient.invalidateQueries(['student-fee-assignments', selectedStudentId]);
        queryClient.invalidateQueries(['student-fee-summary', selectedStudentId]);
        setDiscountDialogOpen(false);
        setDiscountAssignment(null);
        setDiscountForm({ amount: '', reason: '' });
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to update discount'));
      }
    },
    onError: (err) => toast.error(err?.response?.data?.message ?? err?.message ?? 'Failed to update discount'),
  });

  const addStudentFeeMutation = useMutation({
    mutationFn: (data) => feesApi.addStudentFee(data),
    onSuccess: (response) => {
      const ok = response?.success ?? response?.Success ?? false;
      if (ok) {
        toast.success('Fee added.');
        queryClient.invalidateQueries(['student-fee-assignments', selectedStudentId]);
        queryClient.invalidateQueries(['student-fee-summary', selectedStudentId]);
        setAddOptionalOpen(false);
        setOptionalForm((prev) => ({ feeHeadId: '', amount: '', dueDate: prev.dueDate || new Date().toISOString().split('T')[0] }));
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to add fee'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data?.message ?? err?.response?.data?.Message ?? err?.message ?? 'Failed to add fee';
      toast.error(msg);
    },
  });

  const handleRemoveAssignment = (assignment) => {
    const id = assignment?.id ?? assignment?.Id;
    const paid = assignment?.isPaid ?? assignment?.IsPaid;
    if (paid) {
      toast.error('Cannot remove a paid assignment.');
      return;
    }
    setConfirmConfig({
      title: 'Remove fee assignment',
      description: 'Remove this fee assignment? This cannot be undone.',
      confirmLabel: 'Remove',
      variant: 'destructive',
      onConfirm: () => removeAssignmentMutation.mutate(id),
    });
    setConfirmOpen(true);
  };

  const openEditDialog = (assignment) => {
    const amt = assignment?.amount ?? assignment?.Amount;
    setEditingAssignment(assignment);
    setEditAmount(amt != null && amt !== '' ? String(amt) : '');
    setEditDialogOpen(true);
  };

  const submitEditFee = () => {
    if (!editingAssignment) return;
    const id = editingAssignment.id ?? editingAssignment.Id;
    const amount = parseFloat(editAmount);
    if (Number.isNaN(amount) || amount <= 0) {
      toast.error('Enter a valid amount (greater than 0).');
      return;
    }
    updateAssignmentMutation.mutate({ assignmentId: id, amount });
  };

  const openDiscountDialog = (assignment) => {
    const disc = assignment.discountAmount ?? assignment.DiscountAmount ?? 0;
    setDiscountAssignment(assignment);
    setDiscountForm({
      amount: disc != null && disc !== '' ? String(disc) : '0',
      reason: assignment.discountReason ?? assignment.DiscountReason ?? '',
    });
    setDiscountDialogOpen(true);
  };

  const submitDiscount = () => {
    if (!discountAssignment) return;
    const id = discountAssignment.id ?? discountAssignment.Id;
    const gross = Number(discountAssignment.amount ?? discountAssignment.Amount ?? 0);
    const disc = parseFloat(discountForm.amount);
    if (Number.isNaN(disc) || disc < 0) {
      toast.error('Enter a valid discount (0 or more).');
      return;
    }
    if (disc > gross) {
      toast.error('Discount cannot exceed the fee amount for this line.');
      return;
    }
    discountMutation.mutate({
      assignmentId: id,
      discountAmount: disc,
      discountReason: discountForm.reason?.trim() || undefined,
    });
  };

  const submitAddOptional = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!selectedStudentId) {
      toast.error('Select a student first.');
      return;
    }
    const fhId = optionalForm.feeHeadId;
    const amount = parseFloat(optionalForm.amount);
    const due = optionalForm.dueDate;
    if (!fhId || !due) {
      toast.error('Select fee head and due date.');
      return;
    }
    if (Number.isNaN(amount) || amount <= 0) {
      toast.error('Enter a valid amount (greater than 0).');
      return;
    }
    if (addFeeTab === 'monthly') {
      if (!mandatoryClassFeeOptions.length) {
        toast.error('No mandatory fee heads for this class. Configure Class fee structure or use Transport & other.');
        return;
      }
      if (!mandatoryClassFeeOptions.some((o) => o.id === String(fhId))) {
        toast.error('Choose a mandatory fee head from the Monthly tuition list.');
        return;
      }
    }
    addStudentFeeMutation.mutate({
      studentId: String(selectedStudentId),
      feeHeadId: String(fhId),
      amount: Number(amount),
      dueDate: new Date(due).toISOString(),
    });
  };

  const categoryBadge = (category) => {
    if (category === 'monthly_base') return <Badge variant="secondary">Monthly base</Badge>;
    if (category === 'optional_addon') return <Badge variant="outline">Optional</Badge>;
    return <Badge variant="outline">Other</Badge>;
  };

  const renderFeeLinesTable = (lines) => (
    <div className="min-w-0 max-w-full overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Fee head</TableHead>
            <TableHead className="whitespace-nowrap">Type</TableHead>
            <TableHead className="text-right">Gross (₹)</TableHead>
            <TableHead className="text-right">Discount</TableHead>
            <TableHead className="text-right">Late</TableHead>
            <TableHead className="text-right">Net (₹)</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-[200px]">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((line) => {
            const a = line.raw;
            const id = a.id ?? a.Id;
            const paid = a.isPaid ?? a.IsPaid;
            return (
              <TableRow key={id}>
                <TableCell className="max-w-[200px] font-medium break-words sm:max-w-xs md:max-w-md">
                  {line.name}
                </TableCell>
                <TableCell>{categoryBadge(line.category)}</TableCell>
                <TableCell className="text-right">{formatCurrency(line.gross)}</TableCell>
                <TableCell className="text-right text-muted-foreground">
                  {line.discount > 0 ? `−${formatCurrency(line.discount)}` : '—'}
                </TableCell>
                <TableCell className="text-right">{line.lateFine > 0 ? formatCurrency(line.lateFine) : '—'}</TableCell>
                <TableCell className="text-right font-medium">{formatCurrency(line.net)}</TableCell>
                <TableCell>
                  <Badge variant={paid ? 'default' : 'secondary'}>{paid ? 'Paid' : 'Due'}</Badge>
                </TableCell>
                <TableCell className="min-w-[11rem]">
                  {paid || !canManageFees ? (
                    <span className="text-xs text-muted-foreground">—</span>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1">
                      <Button variant="ghost" size="sm" onClick={() => openEditDialog(a)} disabled={updateAssignmentMutation.isPending}>
                        <Pencil className="h-4 w-4 mr-1" />
                        Amount
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => openDiscountDialog(a)} disabled={discountMutation.isPending}>
                        <Percent className="h-4 w-4 mr-1" />
                        Discount
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => handleRemoveAssignment(a)} disabled={removeAssignmentMutation.isPending}>
                        <Trash2 className="h-4 w-4 mr-1" />
                        Remove
                      </Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <AppLayout>
      <PageHeader
        title="Manage student fees"
        description="Review fees by month: edit monthly tuition amounts, add optional heads (e.g. transport), and apply discounts per line. Class-wide defaults are set under Class fee structure."
        action={
          <div className="flex min-w-0 flex-wrap justify-end gap-2">
            <Button variant="outline" asChild className="shrink-0">
              <Link to="/fees">Fee Heads</Link>
            </Button>
            <Button variant="outline" asChild className="shrink-0">
              <Link to="/fees/assign">Assign fees to students</Link>
            </Button>
          </div>
        }
      />

      <div className="min-w-0 max-w-full space-y-6">
        <div className="flex min-w-0 flex-wrap items-end gap-4 rounded-lg border bg-card p-4">
          <div className="space-y-2 min-w-[220px]">
            <Label>Working session</Label>
            <Select
              value={selectedSessionId}
              onValueChange={(v) => {
                setSelectedSessionId(v);
                setSelectedClassId('');
                setSelectedSectionId('');
                setSelectedStudentId('');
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
          {activeSessionId && (
            <div className="space-y-2 min-w-[200px]">
              <Label>Default active session</Label>
              <div className="flex h-10 items-center rounded-md border bg-muted/50 px-3 text-sm text-muted-foreground">
                {(sessionsData || []).find((s) => (s.id ?? s.Id) === activeSessionId)?.name ?? (sessionsData || []).find((s) => (s.id ?? s.Id) === activeSessionId)?.Name ?? activeSessionId}
              </div>
            </div>
          )}
          <div className="space-y-2 min-w-[200px]">
            <Label>Class</Label>
            <Select
              value={selectedClassId}
              onValueChange={(v) => { setSelectedClassId(v); setSelectedSectionId(''); setSelectedStudentId(''); }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select class" />
              </SelectTrigger>
              <SelectContent>
                {visibleClasses.map((c) => {
                  const id = c.id ?? c.Id;
                  const name = c.name ?? c.Name ?? id;
                  return <SelectItem key={id} value={id}>{name}</SelectItem>;
                })}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2 min-w-[200px]">
            <Label>Section</Label>
            <Select
              value={selectedSectionId}
              onValueChange={(v) => { setSelectedSectionId(v); setSelectedStudentId(''); }}
              disabled={!selectedClassId}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select section" />
              </SelectTrigger>
              <SelectContent>
                {visibleSections.map((s) => {
                  const id = s.id ?? s.Id;
                  const name = s.name ?? s.Name ?? id;
                  return <SelectItem key={id} value={id}>{name}</SelectItem>;
                })}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2 min-w-[280px]">
            <Label>Student</Label>
            <Select
              value={selectedStudentId}
              onValueChange={setSelectedStudentId}
              disabled={!selectedClassId || !selectedSectionId}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select student" />
              </SelectTrigger>
              <SelectContent>
                {studentsList.map((s) => {
                  const id = s.id ?? s.Id;
                  const name =
                    (s.fullName ?? s.FullName ?? [s.firstName, s.middleName, s.lastName].filter(Boolean).join(' ')) || id;
                  const adm = s.admissionNo ?? s.AdmissionNo ?? '';
                  return (
                    <SelectItem key={id} value={id}>
                      {name} {adm ? `(${adm})` : ''}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
        </div>

        {(!selectedClassId || !selectedSectionId) && (
          <div className="rounded-lg border bg-muted/30 p-8 text-center text-muted-foreground">
            Select <strong>Class</strong> and <strong>Section</strong> to load the student list, then choose a student to manage fees.
          </div>
        )}

        {selectedClassId && selectedSectionId && !selectedStudentId && (
          <div className="rounded-lg border bg-muted/30 p-8 text-center text-muted-foreground">
            Select a student to view fees by month, edit monthly amounts, add transport or other heads, and set discounts.
          </div>
        )}

        {selectedStudentId && (
          <>
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-lg border bg-card p-4">
              <div className="min-w-0">
                <p className="font-medium break-words">
                  {selectedStudent?.fullName ?? selectedStudent?.FullName ?? 'Student'} — {selectedStudent?.admissionNo ?? selectedStudent?.AdmissionNo ?? ''}
                </p>
                <p className="text-sm text-muted-foreground">Class / section from student record</p>
              </div>
              {canManageFees ? (
                <Button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    d.setDate(1);
                    setAddFeeTab('monthly');
                    setOptionalForm({ feeHeadId: '', amount: '', dueDate: d.toISOString().split('T')[0] });
                    setAddOptionalOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add fee
                </Button>
              ) : (
                <Badge variant="secondary">View only</Badge>
              )}
            </div>

            {feeSummaryData != null && (
              <div className="rounded-lg border bg-card p-4">
                <p className="text-sm font-medium text-muted-foreground mb-3">Fee summary</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">Total due</p>
                    <p className="text-lg font-semibold">{formatCurrency(feeSummaryData.totalDue ?? feeSummaryData.TotalDue)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">Total paid</p>
                    <p className="text-lg font-semibold text-green-600 dark:text-green-400">{formatCurrency(feeSummaryData.totalPaid ?? feeSummaryData.TotalPaid)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">Pending</p>
                    <p className="text-lg font-semibold text-amber-600 dark:text-amber-400">{formatCurrency(feeSummaryData.pending ?? feeSummaryData.Pending)}</p>
                  </div>
                </div>
              </div>
            )}

            <div className="min-w-0 max-w-full overflow-hidden rounded-lg border bg-card">
              <div className="border-b bg-muted/50 px-4 py-3">
                <p className="font-medium">Fee assignments by month</p>
                <p className="mt-1 max-w-full text-xs text-muted-foreground break-words sm:max-w-3xl">
                  <strong>Monthly base</strong> = mandatory fee heads from this class&apos;s fee structure (typical tuition).
                  <strong> Optional</strong> = add-ons such as transport. Use <strong>Discount</strong> for scholarships or waivers (no extra fee head needed).
                  Default amounts for the whole class are set on <Link className="underline font-medium" to="/fees/structure">Class fee structure</Link>.
                </p>
              </div>
              {assignmentsLoading ? (
                <div className="flex justify-center p-8">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : (assignmentsData || []).length === 0 ? (
                <div className="p-8 text-center text-muted-foreground">
                  No fee assignments yet. Assign fees from the &quot;Assign fees to students&quot; page first.
                </div>
              ) : assignmentsByMonth.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground">
                  Assignments have no due dates, so they cannot be grouped by month. Check due dates in your data.
                </div>
              ) : (
                <div className="divide-y">
                  {assignmentsByMonth.map(({ key, monthLabel, baseLines, addonLines, monthNet, defaultOpen }) => (
                    <Collapsible key={key} defaultOpen={defaultOpen} className="min-w-0 bg-card">
                      <CollapsibleTrigger className="flex w-full min-w-0 items-center gap-2 overflow-hidden px-4 py-3 text-left hover:bg-muted/40 [&[data-state=open]>svg:first-of-type]:rotate-180">
                        <ChevronDown className="h-4 w-4 shrink-0 transition-transform duration-200" />
                        <span className="min-w-0 flex-1 truncate font-medium">{monthLabel}</span>
                        <span className="shrink-0 text-sm text-muted-foreground">Net due {formatCurrency(monthNet)}</span>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <div className="min-w-0 space-y-4 px-2 pb-4">
                          {baseLines.length > 0 && (
                            <div>
                              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide px-2 mb-2">
                                Monthly tuition & mandatory
                              </p>
                              {renderFeeLinesTable(baseLines)}
                            </div>
                          )}
                          {addonLines.length > 0 && (
                            <div>
                              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide px-2 mb-2">
                                Transport, extras & other
                              </p>
                              {renderFeeLinesTable(addonLines)}
                            </div>
                          )}
                          {baseLines.length === 0 && addonLines.length > 0 && (
                            <p className="text-xs text-muted-foreground px-2">
                              No mandatory lines for this month (class structure may be empty or fees were added only as optional/custom).
                            </p>
                          )}
                        </div>
                      </CollapsibleContent>
                    </Collapsible>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <Dialog open={canManageFees && editDialogOpen} onOpenChange={(open) => { if (!canManageFees) return; setEditDialogOpen(open); if (!open) { setEditingAssignment(null); setEditAmount(''); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit gross fee amount</DialogTitle>
            <DialogDescription>
              {editingAssignment && (feeHeadNameById[String(editingAssignment.feeHeadId ?? editingAssignment.FeeHeadId)] ?? 'Fee')} — change the gross amount (₹) before discount. Use Discount to apply waivers. Only unpaid lines can be edited.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Amount (₹)</Label>
              <Input
                type="number"
                min={0.01}
                step={0.01}
                value={editAmount}
                onChange={(e) => setEditAmount(e.target.value)}
                placeholder="0.00"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setEditDialogOpen(false); setEditingAssignment(null); }}>Cancel</Button>
            <Button onClick={submitEditFee} disabled={updateAssignmentMutation.isPending}>
              {updateAssignmentMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={canManageFees && discountDialogOpen}
        onOpenChange={(open) => {
          if (!canManageFees) return;
          setDiscountDialogOpen(open);
          if (!open) {
            setDiscountAssignment(null);
            setDiscountForm({ amount: '', reason: '' });
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Discount / scholarship</DialogTitle>
            <DialogDescription>
              {discountAssignment &&
                (feeHeadNameById[String(discountAssignment.feeHeadId ?? discountAssignment.FeeHeadId)] ?? 'Fee line')}
              {' — '}reduce what the student owes on this line. Net = gross − discount + late fine (if any).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Discount amount (₹)</Label>
              <Input
                type="number"
                min={0}
                step={0.01}
                value={discountForm.amount}
                onChange={(e) => setDiscountForm((p) => ({ ...p, amount: e.target.value }))}
                placeholder="0"
              />
            </div>
            <div className="space-y-2">
              <Label>Reason (optional)</Label>
              <Textarea
                value={discountForm.reason}
                onChange={(e) => setDiscountForm((p) => ({ ...p, reason: e.target.value }))}
                placeholder="e.g. Sibling discount, merit scholarship"
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setDiscountDialogOpen(false);
                setDiscountAssignment(null);
              }}
            >
              Cancel
            </Button>
            <Button onClick={submitDiscount} disabled={discountMutation.isPending}>
              {discountMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save discount
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={canManageFees && addOptionalOpen} onOpenChange={(open) => canManageFees && setAddOptionalOpen(open)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add fee line</DialogTitle>
            <DialogDescription>
              Use <strong>Monthly tuition</strong> for mandatory class heads (same month as other tuition lines). Use{' '}
              <strong>Transport & other</strong> for optional heads or extras.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); submitAddOptional(e); }}>
            <div className="space-y-4 py-4">
              <Tabs
                value={addFeeTab}
                onValueChange={(v) => {
                  setAddFeeTab(v);
                  setOptionalForm((p) => ({ ...p, feeHeadId: '' }));
                }}
              >
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="monthly">Monthly tuition</TabsTrigger>
                  <TabsTrigger value="optional">Transport & other</TabsTrigger>
                </TabsList>
                <TabsContent value="monthly" className="space-y-2 mt-4">
                  <Label>Fee head (mandatory for this class)</Label>
                  <Select
                    value={optionalForm.feeHeadId || undefined}
                    onValueChange={(v) => setOptionalForm((p) => ({ ...p, feeHeadId: v || '' }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select tuition / mandatory head" />
                    </SelectTrigger>
                    <SelectContent>
                      {mandatoryClassFeeOptions.map(({ id, name }) => (
                        <SelectItem key={id} value={id}>{name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!mandatoryClassFeeOptions.length && (
                    <p className="text-xs text-amber-600">
                      No mandatory fee heads in the class structure for this student&apos;s class. Add them under{' '}
                      <Link className="underline font-medium" to="/fees/structure">Class fee structure</Link> or use the other tab.
                    </p>
                  )}
                </TabsContent>
                <TabsContent value="optional" className="space-y-2 mt-4">
                  <Label>Fee head (optional, transport, or other)</Label>
                  <Select
                    value={optionalForm.feeHeadId || undefined}
                    onValueChange={(v) => setOptionalForm((p) => ({ ...p, feeHeadId: v || '' }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select fee head" />
                    </SelectTrigger>
                    <SelectContent>
                      {optionalAndOtherFeeOptions.map(({ id, name, isOptionalInClass }) => (
                        <SelectItem key={id} value={id}>
                          {isOptionalInClass ? `★ ${name}` : name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {(!feeHeadsData || feeHeadsData.length === 0) && (
                    <p className="text-xs text-amber-600">Create fee heads on the Fee Heads page first.</p>
                  )}
                </TabsContent>
              </Tabs>
              <div className="space-y-2">
                <Label>Gross amount (₹)</Label>
                <Input
                  type="number"
                  min={0.01}
                  step={0.01}
                  value={optionalForm.amount}
                  onChange={(e) => setOptionalForm((p) => ({ ...p, amount: e.target.value }))}
                  placeholder="0.00"
                />
              </div>
              <div className="space-y-2">
                <Label>Due date (1st of month for monthly fees)</Label>
                <Input
                  type="date"
                  value={optionalForm.dueDate || ''}
                  onChange={(e) => setOptionalForm((p) => ({ ...p, dueDate: e.target.value }))}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOptionalOpen(false)}>Cancel</Button>
              <Button
                type="submit"
                disabled={
                  addStudentFeeMutation.isPending ||
                  (addFeeTab === 'monthly' ? !mandatoryClassFeeOptions.length : !(feeHeadsData || []).length)
                }
              >
                {addStudentFeeMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Add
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
        loading={removeAssignmentMutation.isPending}
      />
    </AppLayout>
  );
};

export default ManageStudentFeesPage;
