import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient, useQueries } from '@tanstack/react-query';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Badge } from './ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from './ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';
import { academicApi, staffApi, studentsApi } from '../lib/api';
import { getApiErrorMessage } from '../lib/utils';
import { ConfirmDialog } from './ConfirmDialog';
import { toast } from 'sonner';
import { Plus, Edit, Loader2, UserCog, X } from 'lucide-react';

/**
 * Section management + class teacher assign for one class, scoped to working session (from parent).
 */
export function ClassSectionsPanel({
  classId,
  className,
  classCapacity,
  selectedSessionId,
  onClose,
}) {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [teacherDialogOpen, setTeacherDialogOpen] = useState(false);
  const [editingSection, setEditingSection] = useState(null);
  const [selectedSection, setSelectedSection] = useState(null);
  const [formData, setFormData] = useState({ name: '', capacity: '' });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState({
    title: '',
    description: '',
    onConfirm: () => {},
    variant: 'default',
    confirmLabel: 'Confirm',
  });
  const [teacherFormData, setTeacherFormData] = useState({
    teacherId: '',
    academicSessionId: '',
  });

  const { data: sectionsRes, isLoading } = useQuery({
    queryKey: ['sections', classId, selectedSessionId],
    queryFn: async () => {
      const res = await academicApi.getSections(classId, selectedSessionId || null);
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!classId && !!selectedSessionId,
  });
  const sections = useMemo(() => {
    const list = Array.isArray(sectionsRes) ? sectionsRes : [];
    return list
      .map((s) => {
        const id = s.id ?? s.Id;
        if (!id) return null;
        return {
          ...s,
          id,
          name: s.name ?? s.Name ?? '',
          capacity: s.capacity ?? s.Capacity ?? 0,
        };
      })
      .filter(Boolean);
  }, [sectionsRes]);

  const { data: staffListRes } = useQuery({
    queryKey: ['staff'],
    queryFn: () => staffApi.getStaff(),
    enabled: !!classId,
  });
  const staffList = staffListRes?.data ?? staffListRes?.Data ?? [];
  const teachers = Array.isArray(staffList) ? staffList : [];

  const sectionCountQueries = useQueries({
    queries: sections.map((section) => ({
      queryKey: ['students-by-section', classId, section.id, selectedSessionId],
      queryFn: async () => {
        const res = await studentsApi.getStudentByClass(
          classId,
          section.id,
          false,
          selectedSessionId || null
        );
        const list = res?.data ?? res?.Data;
        return Array.isArray(list) ? list.length : 0;
      },
      enabled: !!classId && !!section.id && !!selectedSessionId,
    })),
  });

  const classTeacherQueries = useQueries({
    queries: sections.map((section) => ({
      queryKey: ['class-teacher', classId, section.id, selectedSessionId],
      queryFn: async () => {
        const res = await academicApi.getClassTeacher(classId, section.id, {
          academicSessionId: selectedSessionId,
        });
        const raw = res?.data ?? res?.Data ?? res;
        if (!raw || typeof raw !== 'object') return null;
        const teacherId =
          raw.teacherId ?? raw.TeacherId ?? raw.teacherid ?? raw.Teacherid ?? null;
        const teacherName =
          raw.teacherName ?? raw.TeacherName ?? raw.teachername ?? raw.Teachername ?? null;
        if (!teacherId && !teacherName) return null;
        return {
          teacherId: teacherId ? String(teacherId) : '',
          teacherName: teacherName || '',
          email: raw.email ?? raw.Email ?? '',
          mobileNo: raw.mobileNo ?? raw.mobileno ?? raw.MobileNo ?? '',
        };
      },
      enabled: !!classId && !!section.id && !!selectedSessionId,
    })),
  });

  const sectionIdToCount = sections.reduce((acc, section, i) => {
    acc[section.id] = sectionCountQueries[i]?.data ?? 0;
    return acc;
  }, {});

  const sectionIdToTeacher = sections.reduce((acc, section, i) => {
    acc[section.id] = classTeacherQueries[i]?.data ?? null;
    return acc;
  }, {});

  const totalCapacity =
    sections.reduce((sum, s) => sum + (Number(s.capacity) || 0), 0) || (classCapacity ?? 0);
  const totalCurrent = Object.values(sectionIdToCount).reduce((a, b) => a + b, 0);
  const availableSeats = Math.max(0, totalCapacity - totalCurrent);

  const createMutation = useMutation({
    mutationFn: ({ id, data }) => academicApi.createSection(id, data),
    onSuccess: (response) => {
      if (response.success) {
        toast.success(response.message || 'Section created successfully');
        queryClient.invalidateQueries({ queryKey: ['sections'] });
        setDialogOpen(false);
        resetForm();
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to create section'));
      }
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => academicApi.updateSection(id, data),
    onSuccess: (response) => {
      if (response.success) {
        toast.success(response.message || 'Section updated successfully');
        queryClient.invalidateQueries({ queryKey: ['sections'] });
        setDialogOpen(false);
        resetForm();
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to update section'));
      }
    },
  });

  const resetForm = () => {
    setFormData({ name: '', capacity: '' });
    setEditingSection(null);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (editingSection) {
      updateMutation.mutate({ id: editingSection.id, data: formData });
    } else {
      createMutation.mutate({ id: classId, data: formData });
    }
  };

  const handleEdit = (section) => {
    setEditingSection(section);
    setFormData({
      name: section.name || '',
      capacity: section.capacity != null ? String(section.capacity) : '',
    });
    setDialogOpen(true);
  };

  const assignTeacherMutation = useMutation({
    mutationFn: ({ classId: cid, sectionId, teacherId, academicSessionId }) =>
      academicApi.assignClassTeacher(cid, sectionId, { teacherId, academicSessionId }),
    onSuccess: (response) => {
      if (response?.success) {
        toast.success(response.message || 'Class teacher assigned.');
        queryClient.invalidateQueries({ queryKey: ['class-teacher'] });
        setTeacherDialogOpen(false);
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to assign class teacher'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? getApiErrorMessage(msg, 'Failed to assign class teacher')
          : 'Failed to assign class teacher'
      );
    },
  });

  const unassignTeacherMutation = useMutation({
    mutationFn: ({ classId: cid, sectionId, academicSessionId }) =>
      academicApi.unassignClassTeacher(cid, sectionId, { academicSessionId }),
    onSuccess: (response) => {
      if (response?.success) {
        toast.success(response.message || 'Class teacher unassigned.');
        queryClient.invalidateQueries({ queryKey: ['class-teacher'] });
        setConfirmOpen(false);
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to unassign class teacher'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Failed to unassign') : 'Failed to unassign'
      );
    },
  });

  const handleAssignTeacher = (section) => {
    setSelectedSection(section);
    const current = sectionIdToTeacher[section.id];
    const teacherId = current?.teacherId ?? current?.TeacherId ?? '';
    setTeacherFormData({
      teacherId: teacherId ? String(teacherId) : '',
      academicSessionId: selectedSessionId ? String(selectedSessionId) : '',
    });
    setTeacherDialogOpen(true);
  };

  const handleTeacherSubmit = (e) => {
    e.preventDefault();
    if (!classId || !selectedSection?.id || !teacherFormData.teacherId || !teacherFormData.academicSessionId) {
      toast.error('Select teacher.');
      return;
    }
    assignTeacherMutation.mutate({
      classId,
      sectionId: selectedSection.id,
      teacherId: teacherFormData.teacherId,
      academicSessionId: teacherFormData.academicSessionId,
    });
  };

  const handleUnassignTeacher = (section) => {
    const teacher = sectionIdToTeacher[section.id];
    const name =
      teacher?.teacherName ?? teacher?.TeacherName ?? teacher?.fullName ?? 'Teacher';
    setSelectedSection(section);
    setConfirmConfig({
      title: 'Unassign class teacher',
      description: `Unassign ${name} from ${section.name}?`,
      confirmLabel: 'Unassign',
      variant: 'destructive',
      onConfirm: () => {
        if (classId && section?.id && selectedSessionId) {
          unassignTeacherMutation.mutate({
            classId,
            sectionId: section.id,
            academicSessionId: selectedSessionId,
          });
        }
      },
    });
    setConfirmOpen(true);
  };

  return (
    <div className="border-t bg-muted/30 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">
            Sections — {className}
          </h3>
          <p className="text-sm text-muted-foreground">
            Working session above applies. Add sections and assign class teachers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={resetForm} size="sm" data-testid="create-section-btn">
                <Plus className="h-4 w-4 mr-2" />
                Add Section
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingSection ? 'Edit Section' : 'Add Section'}</DialogTitle>
                <DialogDescription>
                  {editingSection
                    ? 'Update section details'
                    : `Add a new section to class ${className}`}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit}>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="sec-name">Section Name *</Label>
                    <Input
                      id="sec-name"
                      placeholder="e.g., Section A"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      required
                      data-testid="section-name-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="sec-capacity">Capacity *</Label>
                    <Input
                      id="sec-capacity"
                      type="number"
                      placeholder="e.g., 40"
                      value={formData.capacity}
                      onChange={(e) => setFormData({ ...formData, capacity: e.target.value })}
                      required
                      data-testid="section-capacity-input"
                    />
                  </div>
                </div>
                <DialogFooter className="mt-6">
                  <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" data-testid="section-submit-btn">
                    {editingSection ? 'Update' : 'Add'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          <Button variant="outline" size="sm" onClick={onClose} type="button">
            <X className="h-4 w-4 mr-2" />
            Close
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-card border rounded-lg p-4">
          <p className="text-xs text-muted-foreground">Total Sections</p>
          <p className="text-2xl font-bold text-primary mt-1">{sections.length}</p>
        </div>
        <div className="bg-card border rounded-lg p-4">
          <p className="text-xs text-muted-foreground">Total Capacity</p>
          <p className="text-2xl font-bold mt-1">{totalCapacity}</p>
        </div>
        <div className="bg-card border rounded-lg p-4">
          <p className="text-xs text-muted-foreground">Current Strength</p>
          <p className="text-2xl font-bold text-green-600 mt-1">{totalCurrent}</p>
        </div>
        <div className="bg-card border rounded-lg p-4">
          <p className="text-xs text-muted-foreground">Available Seats</p>
          <p className="text-2xl font-bold text-orange-600 mt-1">{availableSeats}</p>
        </div>
      </div>

      <div className="bg-card border rounded-lg overflow-x-auto">
        {isLoading ? (
          <div className="flex items-center justify-center p-8">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Section</TableHead>
                <TableHead>Capacity</TableHead>
                <TableHead>Strength</TableHead>
                <TableHead>Occupancy</TableHead>
                <TableHead>Class Teacher</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sections.length > 0 ? (
                sections.map((section) => {
                  const currentCount = sectionIdToCount[section.id] ?? 0;
                  const cap = Number(section.capacity) || 1;
                  const occupancyPercent = Math.round((currentCount / cap) * 100);
                  return (
                    <TableRow key={section.id}>
                      <TableCell className="font-medium">{section.name}</TableCell>
                      <TableCell>{section.capacity}</TableCell>
                      <TableCell>
                        <span className="font-semibold">{currentCount}</span>
                        <span className="text-muted-foreground"> / {section.capacity}</span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2 min-w-[120px]">
                          <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                            <div
                              className={`h-full ${
                                occupancyPercent >= 100
                                  ? 'bg-red-500'
                                  : occupancyPercent >= 80
                                    ? 'bg-orange-500'
                                    : 'bg-green-500'
                              }`}
                              style={{ width: `${Math.min(occupancyPercent, 100)}%` }}
                            />
                          </div>
                          <span className="text-sm font-medium w-10">{occupancyPercent}%</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {sectionIdToTeacher[section.id] ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="secondary">
                              {sectionIdToTeacher[section.id].teacherName ?? '—'}
                            </Badge>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleUnassignTeacher(section)}
                              className="h-6 px-2 text-xs"
                            >
                              Unassign
                            </Button>
                          </div>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleAssignTeacher(section)}
                            data-testid={`assign-teacher-${section.id}`}
                          >
                            <UserCog className="h-3 w-3 mr-1" />
                            Assign
                          </Button>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleEdit(section)}
                          data-testid={`edit-section-${section.id}`}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                    No sections yet. Use &quot;Add Section&quot; to create one.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </div>

      <Dialog open={teacherDialogOpen} onOpenChange={setTeacherDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign class teacher</DialogTitle>
            <DialogDescription>
              {selectedSection?.name} — session is the working session selected above.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleTeacherSubmit}>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="teacherId">Teacher *</Label>
                <Select
                  value={teacherFormData.teacherId}
                  onValueChange={(value) =>
                    setTeacherFormData({ ...teacherFormData, teacherId: value })
                  }
                  required
                >
                  <SelectTrigger id="teacherId" data-testid="teacher-select">
                    <SelectValue placeholder="Select a teacher" />
                  </SelectTrigger>
                  <SelectContent>
                    {teachers.map((t) => (
                      <SelectItem key={t.id ?? t.Id} value={String(t.id ?? t.Id)}>
                        {(t.fullName ?? t.FullName ?? t.name ?? '—')} (
                        {t.staffCode ?? t.StaffCode ?? t.id ?? ''})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter className="mt-6">
              <Button type="button" variant="outline" onClick={() => setTeacherDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={assignTeacherMutation.isPending}>
                {assignTeacherMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : null}
                Assign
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
      />
    </div>
  );
}
