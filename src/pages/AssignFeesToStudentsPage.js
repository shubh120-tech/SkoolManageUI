import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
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
import { academicApi, studentsApi, feesApi } from '../lib/api';
import { toast } from 'sonner';
import { Loader2, UserCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../lib/utils';

/**
 * Assign fee structure to students (month by month).
 * 1. Set fee structure per class (Class Fee Structure page) first.
 * 2. Here: choose a month, then generate for one class (and section) or for all classes. Fees are due on the 1st of the selected month.
 * 3. Each month is generated separately; next month can include pending dues from previous months (see Fee Payments).
 */
/** Current month as YYYY-MM. Assignments are not allowed for past months. */
function getCurrentMonthYYYYMM() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const ALL_SECTIONS_VALUE = '__ALL__';
const SCOPE_ALL_CLASSES = '__ALL_CLASSES__';

const AssignFeesToStudentsPage = () => {
  const queryClient = useQueryClient();
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [scope, setScope] = useState('one'); // 'one' | 'all'
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [assigning, setAssigning] = useState(false);

  const { data: sessionsData = [] } = useQuery({
    queryKey: ['academic-sessions'],
    queryFn: async () => {
      const res = await academicApi.getSessions();
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });

  React.useEffect(() => {
    if (selectedSessionId || sessionsData.length === 0) return;
    const active = sessionsData.find((s) => s.isActive ?? s.IsActive);
    const sid = active?.id ?? active?.Id ?? sessionsData[0]?.id ?? sessionsData[0]?.Id ?? '';
    if (sid) setSelectedSessionId(String(sid));
  }, [selectedSessionId, sessionsData]);

  const { data: classesData = [] } = useQuery({
    queryKey: ['classes', selectedSessionId],
    queryFn: async () => {
      const res = await academicApi.getClasses(selectedSessionId || null);
      const list = res?.data ?? res?.Data;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedSessionId,
  });

  const { data: sectionsData = [] } = useQuery({
    queryKey: ['sections', selectedClassId, selectedSessionId],
    queryFn: async () => {
      if (!selectedClassId) return [];
      const res = await academicApi.getSections(selectedClassId, selectedSessionId || null);
      const list = res?.data ?? res?.Data;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedClassId && !!selectedSessionId,
  });

  const { data: studentsData = [], isLoading: studentsLoading } = useQuery({
    queryKey: ['students-by-class-section', selectedClassId, selectedSectionId, selectedSessionId],
    queryFn: async () => {
      if (!selectedClassId || !selectedSectionId || selectedSectionId === ALL_SECTIONS_VALUE) return [];
      const res = await studentsApi.getStudentByClass(selectedClassId, selectedSectionId, false, selectedSessionId || null);
      const list = res?.data ?? res?.Data;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedClassId && !!selectedSectionId && selectedSectionId !== ALL_SECTIONS_VALUE && !!selectedSessionId,
  });

  const { data: studentsAllSectionsData = [], isLoading: studentsAllSectionsLoading } = useQuery({
    queryKey: ['students-by-class-all-sections', selectedClassId, sectionsData, selectedSessionId],
    queryFn: async () => {
      if (!selectedClassId || !sectionsData?.length) return [];
      const sections = sectionsData;
      const results = await Promise.all(
        sections.map((sec) => {
          const sectionId = sec.id ?? sec.Id;
          return studentsApi.getStudentByClass(selectedClassId, sectionId, false, selectedSessionId || null);
        })
      );
      const seen = new Set();
      const merged = [];
      for (const res of results) {
        const list = res?.data ?? res?.Data;
        const arr = Array.isArray(list) ? list : [];
        for (const s of arr) {
          const id = s.id ?? s.Id;
          if (id && !seen.has(id)) {
            seen.add(id);
            merged.push(s);
          }
        }
      }
      return merged;
    },
    enabled: !!selectedClassId && selectedSectionId === ALL_SECTIONS_VALUE && (sectionsData?.length ?? 0) > 0 && !!selectedSessionId,
  });

  const isAllSections = selectedSectionId === ALL_SECTIONS_VALUE;
  const studentsList = isAllSections ? (studentsAllSectionsData || []) : (studentsData || []);

  const handleAssignToAll = async () => {
    const currentMonth = getCurrentMonthYYYYMM();
    if (!selectedMonth || selectedMonth < currentMonth) {
      toast.error('Select current or future month only.');
      return;
    }
    const dueDateIso = new Date(`${selectedMonth}-01`).toISOString();

    if (scope === 'all') {
      setAssigning(true);
      let done = 0;
      let failed = 0;
      const classes = classesData || [];
      for (const cls of classes) {
        const classId = cls.id ?? cls.Id;
        if (!classId) continue;
        let sections = [];
        try {
          const secRes = await academicApi.getSections(classId, selectedSessionId || null);
          const raw = secRes?.data ?? secRes?.Data ?? secRes;
          sections = Array.isArray(raw) ? raw : [];
        } catch {
          continue;
        }
        for (const sec of sections) {
          const sectionId = sec.id ?? sec.Id;
          if (!sectionId) continue;
          let students = [];
          try {
            const stuRes = await studentsApi.getStudentByClass(classId, sectionId, false, selectedSessionId || null);
            const list = stuRes?.data ?? stuRes?.Data;
            students = Array.isArray(list) ? list : [];
          } catch {
            continue;
          }
          for (const s of students) {
            const id = s.id ?? s.Id;
            if (!id) continue;
            try {
              const res = await feesApi.assignFeeToStudent({
                studentId: id,
                classId,
                dueDate: dueDateIso,
              });
              if (res?.success ?? res?.Success) done++;
              else failed++;
            } catch {
              failed++;
            }
          }
        }
      }
      setAssigning(false);
      if (done > 0) toast.success(`Fees generated for ${selectedMonth}: ${done} assignment(s) created.`);
      if (failed > 0) toast.error(`${failed} assignment(s) failed (may already exist).`);
      if (done > 0) queryClient.invalidateQueries(['students-by-class-section']);
      return;
    }

    if (!selectedClassId || !selectedSectionId) {
      toast.error('Select class and section (or All sections).');
      return;
    }
    const students = studentsList;
    if (students.length === 0) {
      toast.info(isAllSections ? 'No students in this class.' : 'No students in this class/section.');
      return;
    }

    setAssigning(true);
    let done = 0;
    let failed = 0;
    for (const s of students) {
      const id = s.id ?? s.Id;
      if (!id) continue;
      try {
        const res = await feesApi.assignFeeToStudent({
          studentId: id,
          classId: selectedClassId,
          dueDate: dueDateIso,
        });
        if (res?.success ?? res?.Success) done++;
        else failed++;
      } catch {
        failed++;
      }
    }
    setAssigning(false);
    if (done > 0) {
      toast.success(`Fees generated for ${selectedMonth}: ${done} student(s) assigned.`);
      queryClient.invalidateQueries(['students-by-class-section', selectedClassId, selectedSectionId]);
      queryClient.invalidateQueries(['students-by-class-all-sections', selectedClassId]);
    }
    if (failed > 0) toast.error(`${failed} assignment(s) failed (may already be assigned).`);
  };

  const selectedClass = classesData.find(
    (c) => (c.id ?? c.Id) === selectedClassId || String(c.id ?? c.Id) === String(selectedClassId)
  );
  const selectedSection = sectionsData.find(
    (s) => (s.id ?? s.Id) === selectedSectionId || String(s.id ?? s.Id) === String(selectedSectionId)
  );
  const className = selectedClass ? (selectedClass.name ?? selectedClass.Name ?? '') : '';
  const sectionName = isAllSections ? 'All sections' : (selectedSection ? (selectedSection.name ?? selectedSection.Name ?? '') : '');

  return (
    <AppLayout>
      <PageHeader
        title="Assign fees to students (monthly)"
        description="Generate fees month by month. Select a month, then generate for one class or for all classes. Due date is the 1st of the selected month."
        action={
          <div className="flex flex-col sm:flex-row flex-wrap gap-2 w-full">
            <Button variant="outline" className="w-full sm:w-auto whitespace-normal" asChild>
              <Link to="/fees">Fee Heads</Link>
            </Button>
            <Button variant="outline" className="w-full sm:w-auto whitespace-normal" asChild>
              <Link to="/fees/structure">Class Fee Structure</Link>
            </Button>
            <Button variant="outline" className="w-full sm:w-auto whitespace-normal" asChild>
              <Link to="/fees/students/manage">Manage student fees</Link>
            </Button>
            <Button variant="outline" className="w-full sm:w-auto whitespace-normal" asChild>
              <Link to="/fees/payments">Fee Payments</Link>
            </Button>
          </div>
        }
      />

      <div className="space-y-6">
        <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 text-sm">
          <p className="font-medium mb-1">Generate fees month by month</p>
          <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
            <li>Select a <strong>month</strong>; fees are due on the 1st of that month.</li>
            <li>Choose <strong>One class</strong> (then pick class and section) or <strong>All classes</strong> to generate for every student.</li>
            <li>Next month’s dues can include pending from previous months (see Fee Payments).</li>
            <li><strong>Discount/Scholarship</strong>: set per assignment in Manage student fees.</li>
          </ul>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <h3 className="mb-4 font-medium">Step 1: Select month (due date = 1st)</h3>
          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-2 w-full sm:min-w-[220px] sm:w-auto">
              <Label>Working session</Label>
              <Select
                value={selectedSessionId}
                onValueChange={(v) => {
                  setSelectedSessionId(v);
                  setSelectedClassId('');
                  setSelectedSectionId('');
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
            <div className="space-y-2 w-full sm:min-w-[180px] sm:w-auto">
              <Label>Month (current or future only)</Label>
              <Input
                type="month"
                value={selectedMonth}
                min={getCurrentMonthYYYYMM()}
                onChange={(e) => setSelectedMonth(e.target.value)}
                data-testid="assign-due-date"
              />
              <p className="text-xs text-muted-foreground">Fees due on the 1st of this month.</p>
            </div>
          </div>

          <h3 className="mb-3 mt-6 font-medium">Step 2: Generate for one class or all classes</h3>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="scope"
                checked={scope === 'one'}
                onChange={() => setScope('one')}
              />
              <span>One class</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="scope"
                checked={scope === 'all'}
                onChange={() => setScope('all')}
              />
              <span>All classes</span>
            </label>
          </div>

          {scope === 'one' && (
            <div className="flex flex-wrap items-end gap-4 mt-4">
              <div className="space-y-2 w-full sm:min-w-[180px] sm:w-auto">
                <Label>Class</Label>
                <Select
                  value={selectedClassId}
                  onValueChange={(v) => {
                    setSelectedClassId(v);
                    setSelectedSectionId('');
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select class" />
                  </SelectTrigger>
                  <SelectContent>
                    {classesData.map((c) => {
                      const id = c.id ?? c.Id;
                      const name = c.name ?? c.Name ?? id;
                      return (
                        <SelectItem key={id} value={id}>
                          {name}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 w-full sm:min-w-[180px] sm:w-auto">
                <Label>Section</Label>
                <Select
                  value={selectedSectionId}
                  onValueChange={setSelectedSectionId}
                  disabled={!selectedClassId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select section" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_SECTIONS_VALUE}>
                      All sections (entire class)
                    </SelectItem>
                    {sectionsData.map((s) => {
                      const id = s.id ?? s.Id;
                      const name = s.name ?? s.Name ?? id;
                      return (
                        <SelectItem key={id} value={id}>
                          {name}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-lg border bg-card">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b px-4 py-3">
            <h3 className="font-medium min-w-0 break-words">
              {scope === 'all'
                ? `Generate fees for ${selectedMonth || 'selected month'} for all classes`
                : `Students in ${className} ${sectionName ? `- ${sectionName}` : ''}`}
            </h3>
            <Button
              onClick={handleAssignToAll}
              className="w-full sm:w-auto"
              disabled={
                assigning ||
                !selectedSessionId ||
                !selectedMonth ||
                selectedMonth < getCurrentMonthYYYYMM() ||
                (scope === 'one' && (!selectedClassId || !selectedSectionId)) ||
                (scope === 'one' && studentsList.length === 0)
              }
              data-testid="assign-all-btn"
            >
              {assigning ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <UserCheck className="h-4 w-4 mr-2" />
              )}
              {scope === 'all' ? `Generate for ${selectedMonth}` : 'Assign for this month'}
            </Button>
          </div>
          {scope === 'all' ? (
            <div className="p-8 text-center text-muted-foreground">
              Click &quot;Generate for {selectedMonth || 'month'}&quot; to create fee assignments for the 1st of {selectedMonth || 'selected month'} for every student in every class.
            </div>
          ) : !selectedClassId || !selectedSectionId ? (
            <div className="p-8 text-center text-muted-foreground">
              Select class and section (or All sections) to load students.
            </div>
          ) : (isAllSections ? studentsAllSectionsLoading : studentsLoading) ? (
            <div className="flex items-center justify-center p-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : studentsList.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              {isAllSections ? 'No students in this class.' : 'No students in this class/section.'}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Admission No</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Class / Section</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {studentsList.map((s) => {
                  const id = s.id ?? s.Id;
                  const admissionNo = s.admissionNo ?? s.AdmissionNo ?? '-';
                  const name =
                    (s.fullName ?? s.FullName ?? [s.firstName, s.middleName, s.lastName].filter(Boolean).join(' ')) || '-';
                  const secName = s.sectionName ?? s.SectionName ?? (isAllSections ? (sectionsData?.find(sec => (sec.id ?? sec.Id) === (s.sectionId ?? s.SectionId))?.name ?? '') : null) ?? (sectionName || '');
                  return (
                    <TableRow key={id}>
                      <TableCell className="font-mono text-sm">{admissionNo}</TableCell>
                      <TableCell className="font-medium">{name}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {className}{secName ? ` / ${secName}` : ''}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      </div>
    </AppLayout>
  );
};

export default AssignFeesToStudentsPage;
