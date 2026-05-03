import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Label } from '../components/ui/label';
import { Input } from '../components/ui/input';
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { toast } from 'sonner';
import { Plus, Loader2, CalendarClock, Pencil, Trash2 } from 'lucide-react';
import { getApiErrorMessage } from '../lib/utils';
import { academicApi, staffApi, timetableApi } from '../lib/api';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const formatTime = (str) => {
  if (!str) return '—';
  if (typeof str === 'string' && str.includes(':')) {
    const part = str.split(':');
    const h = part[0];
    const m = part[1] || '00';
    return `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
  }
  return str;
};

const TimetablePage = () => {
  const queryClient = useQueryClient();
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [form, setForm] = useState({
    dayOfWeek: 1,
    startTime: '08:00',
    endTime: '09:00',
    subjectId: '',
    teacherId: '',
  });

  const { data: classesData = [] } = useQuery({
    queryKey: ['classes'],
    queryFn: async () => {
      const res = await academicApi.getClasses();
      const list = res?.data ?? res?.Data;
      return Array.isArray(list) ? list : [];
    },
  });

  const { data: sectionsData = [] } = useQuery({
    queryKey: ['sections', selectedClass],
    queryFn: async () => {
      const res = await academicApi.getSections(selectedClass);
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedClass,
  });

  const { data: subjectsData = [] } = useQuery({
    queryKey: ['subjects'],
    queryFn: async () => {
      const res = await staffApi.getSubjects();
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });

  const { data: classSubjectsRes } = useQuery({
    queryKey: ['class-subjects', selectedClass],
    queryFn: async () => {
      const res = await academicApi.getClassSubjects(selectedClass);
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedClass,
  });

  const { data: staffData = [] } = useQuery({
    queryKey: ['staff'],
    queryFn: async () => {
      const res = await staffApi.getStaff({ showInactive: false });
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });

  const staffList = Array.isArray(staffData)
    ? staffData
    : Array.isArray(staffData?.data ?? staffData?.Data)
    ? (staffData.data ?? staffData.Data)
    : [];

  /** Teaching staff only for slot assignment; if none flagged, fall back to full list. */
  const teachersForSlots = useMemo(() => {
    const teaching = staffList.filter(
      (s) => s.isTeaching === true || s.IsTeaching === true || s.isTeaching === 'true'
    );
    return teaching.length > 0 ? teaching : staffList;
  }, [staffList]);
  const classesList = Array.isArray(classesData)
    ? classesData
    : Array.isArray(classesData?.data ?? classesData?.Data)
    ? (classesData.data ?? classesData.Data)
    : [];
  const sectionsList = Array.isArray(sectionsData)
    ? sectionsData
    : Array.isArray(sectionsData?.data ?? sectionsData?.Data)
    ? (sectionsData.data ?? sectionsData.Data)
    : [];

  const { data: timetableResponse, isLoading: timetableLoading } = useQuery({
    queryKey: ['timetable', selectedClass, selectedSection],
    queryFn: async () => timetableApi.getTimetable(selectedClass, selectedSection),
    enabled: !!selectedClass && !!selectedSection,
  });

  const entries =
    timetableResponse?.data?.entries ??
    timetableResponse?.data?.Entries ??
    timetableResponse?.Data?.entries ??
    timetableResponse?.Data?.Entries ??
    [];

  const upsertMutation = useMutation({
    mutationFn: (payload) => timetableApi.upsertEntry(payload),
    onSuccess: (response) => {
      if (response?.success) {
        toast.success(response.message || 'Slot saved.');
        setDialogOpen(false);
        setForm({ dayOfWeek: 1, startTime: '08:00', endTime: '09:00', subjectId: '', teacherId: '' });
        setEditingEntry(null);
        queryClient.invalidateQueries({ queryKey: ['timetable', selectedClass, selectedSection] });
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to save slot'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Failed to save slot') : 'Failed to save slot');
    },
  });

  const handleAddSlot = () => {
    if (!selectedClass || !selectedSection) {
      toast.error('Select class and section first');
      return;
    }
    if (!form.subjectId || !form.teacherId) {
      toast.error('Select subject and teacher');
      return;
    }
    const start = form.startTime.length === 5 ? `${form.startTime}:00` : form.startTime;
    const end = form.endTime.length === 5 ? `${form.endTime}:00` : form.endTime;
    upsertMutation.mutate({
      classId: selectedClass,
      sectionId: selectedSection,
      subjectId: form.subjectId,
      teacherId: form.teacherId,
      dayOfWeek: Number(form.dayOfWeek),
      startTime: start,
      endTime: end,
    });
  };

  const handleEditClick = (entry) => {
    const day = entry.dayOfWeek ?? entry.DayOfWeek ?? 0;
    const start = (entry.startTime ?? entry.StartTime ?? '').toString();
    const end = (entry.endTime ?? entry.EndTime ?? '').toString();
    const subId = entry.subjectId ?? entry.SubjectId;
    const teachId = entry.teacherId ?? entry.TeacherId;

    setEditingEntry(entry);
    setForm({
      dayOfWeek: day,
      startTime: start.slice(0, 5),
      endTime: end.slice(0, 5),
      subjectId: subId ? String(subId) : '',
      teacherId: teachId ? String(teachId) : '',
    });
    setDialogOpen(true);
  };

  const deleteMutation = useMutation({
    mutationFn: (id) => timetableApi.deleteEntry(id),
    onSuccess: (response) => {
      if (response?.success) {
        toast.success(response.message || 'Slot deleted.');
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to delete slot'));
      }
      queryClient.invalidateQueries({ queryKey: ['timetable', selectedClass, selectedSection] });
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? getApiErrorMessage(msg, 'Failed to delete slot')
          : 'Failed to delete slot'
      );
    },
  });

  const effectiveSubjects = Array.isArray(classSubjectsRes) && classSubjectsRes.length > 0
    ? classSubjectsRes
    : Array.isArray(subjectsData)
      ? subjectsData
      : [];

  const getSubjectName = (id) => {
    const s = effectiveSubjects.find((x) => x.id === id || x.Id === id);
    return s?.name ?? s?.Name ?? id ?? '—';
  };
  const getStaffName = (id) => {
    const idStr = id != null ? String(id) : '';
    const s = staffList.find((x) => {
      const xIdStr = x?.id != null ? String(x.id) : (x?.Id != null ? String(x.Id) : '');
      return xIdStr && xIdStr === idStr;
    });
    return s?.fullName ?? s?.FullName ?? '—';
  };

  return (
    <AppLayout>
      <PageHeader
        title="Timetable"
        description="Create and manage class timetable by section"
      />

      <div className="bg-card border rounded-lg p-6 space-y-6">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Class</Label>
            <Select
              value={selectedClass}
              onValueChange={(v) => {
                setSelectedClass(v);
                setSelectedSection('');
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select class" />
              </SelectTrigger>
              <SelectContent>
                {classesList.map((c) => {
                  const id = c.id ?? c.Id;
                  return (
                  <SelectItem key={String(id)} value={String(id)}>
                    {c.name ?? c.Name ?? '—'}
                  </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Section</Label>
            <Select value={selectedSection} onValueChange={setSelectedSection}>
              <SelectTrigger>
                <SelectValue placeholder="Select section" />
              </SelectTrigger>
              <SelectContent>
                {sectionsList.map((s) => {
                  const id = s.id ?? s.Id;
                  return (
                  <SelectItem key={String(id)} value={String(id)}>
                    {s.name ?? s.Name ?? '—'}
                  </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
        </div>

        {selectedClass && selectedSection && (
          <>
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Add slots for this class and section. Each slot has a day, time range, subject, and teacher.
              </p>
              <Button
                onClick={() => {
                  setEditingEntry(null);
                  setForm({
                    dayOfWeek: 1,
                    startTime: '08:00',
                    endTime: '09:00',
                    subjectId: '',
                    teacherId: '',
                  });
                  setDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4 mr-2" />
                Add slot
              </Button>
            </div>

            {timetableLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <div className="border rounded-lg">
                {entries.length === 0 ? (
                  <div className="p-12 text-center text-muted-foreground flex flex-col items-center gap-2">
                    <CalendarClock className="h-12 w-12" />
                    <p>No slots yet. Click &quot;Add slot&quot; to create the timetable.</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Day</TableHead>
                        <TableHead>Start</TableHead>
                        <TableHead>End</TableHead>
                        <TableHead>Subject</TableHead>
                        <TableHead>Teacher</TableHead>
                        <TableHead className="w-[140px] text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {entries
                        .slice()
                        .sort((a, b) => {
                          const d = (a.dayOfWeek ?? a.DayOfWeek ?? 0) - (b.dayOfWeek ?? b.DayOfWeek ?? 0);
                          if (d !== 0) return d;
                          const sa = (a.startTime ?? a.StartTime ?? '').toString();
                          const sb = (b.startTime ?? b.StartTime ?? '').toString();
                          return sa.localeCompare(sb);
                        })
                        .map((entry, idx) => {
                          const day = entry.dayOfWeek ?? entry.DayOfWeek ?? 0;
                          const start = entry.startTime ?? entry.StartTime ?? '';
                          const end = entry.endTime ?? entry.EndTime ?? '';
                          const subId = entry.subjectId ?? entry.SubjectId;
                          const teachId = entry.teacherId ?? entry.TeacherId;
                          // Prefer backend-provided teacher name to avoid requiring `Staff.View` permission.
                          const teacherName =
                            entry.teacherName ??
                            entry.TeacherName ??
                            entry.teacherFullName ??
                            entry.TeacherFullName;
                          const teacherLabel =
                            typeof teacherName === 'string' && teacherName.trim()
                              ? teacherName
                              : getStaffName(teachId);
                          const id = entry.id ?? entry.Id;
                          return (
                            <TableRow key={`${day}-${start}-${idx}`}>
                              <TableCell className="font-medium">{DAY_NAMES[day] ?? `Day ${day}`}</TableCell>
                              <TableCell>{formatTime(start)}</TableCell>
                              <TableCell>{formatTime(end)}</TableCell>
                              <TableCell>{getSubjectName(subId)}</TableCell>
                              <TableCell>{teacherLabel}</TableCell>
                              <TableCell className="text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <Button
                                    variant="outline"
                                    size="icon"
                                    onClick={() => handleEditClick(entry)}
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="icon"
                                    className="text-destructive border-destructive"
                                    onClick={() => {
                                      if (!id) {
                                        toast.error('Missing timetable id for this slot.');
                                        return;
                                      }
                                      deleteMutation.mutate(id);
                                    }}
                                    disabled={deleteMutation.isPending}
                                  >
                                    {deleteMutation.isPending ? (
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                      <Trash2 className="h-4 w-4" />
                                    )}
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                    </TableBody>
                  </Table>
                )}
              </div>
            )}
          </>
        )}

        {(!selectedClass || !selectedSection) && (
          <p className="text-sm text-muted-foreground">Select class and section to view or create timetable.</p>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingEntry ? 'Edit timetable slot' : 'Add timetable slot'}</DialogTitle>
            <DialogDescription>
              Subjects come from this class’s subject list (or all school subjects if none are linked). Teachers
              are teaching staff only. No separate Subjects or Staff pages are required.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label>Day</Label>
              <Select
                value={String(form.dayOfWeek)}
                onValueChange={(v) => setForm((f) => ({ ...f, dayOfWeek: Number(v) }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DAY_NAMES.map((name, i) => (
                    <SelectItem key={i} value={String(i)}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Start time</Label>
                <Input
                  type="time"
                  value={form.startTime}
                  onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>End time</Label>
                <Input
                  type="time"
                  value={form.endTime}
                  onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Subject</Label>
              <Select
                value={form.subjectId}
                onValueChange={(v) => setForm((f) => ({ ...f, subjectId: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select subject" />
                </SelectTrigger>
                <SelectContent>
                  {effectiveSubjects.map((s) => {
                    const id = s.id ?? s.Id;
                    const name = s.name ?? s.Name ?? '—';
                    const code = s.code ?? s.Code ?? '';
                    return (
                      <SelectItem key={id} value={String(id)}>
                        {name}{code ? ` (${code})` : ''}
                    </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              {effectiveSubjects.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No subjects for this class yet. A school admin can link subjects under Classes and sections, or add subjects on the Subjects page.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Teacher</Label>
              <Select
                value={form.teacherId}
                onValueChange={(v) => setForm((f) => ({ ...f, teacherId: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select teacher" />
                </SelectTrigger>
                <SelectContent>
                  {teachersForSlots.map((s) => (
                    <SelectItem key={s.id ?? s.Id} value={String(s.id ?? s.Id)}>
                      {s.fullName ?? s.FullName ?? s.name ?? '—'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {teachersForSlots.length === 0 && (
                <p className="text-xs text-muted-foreground">No staff loaded. Check your account can access the staff list API.</p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddSlot} disabled={upsertMutation.isPending}>
              {upsertMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save slot
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default TimetablePage;
