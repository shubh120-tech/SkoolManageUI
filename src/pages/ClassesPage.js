import React, { useEffect, useState, Fragment } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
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
import { academicApi, staffApi } from '../lib/api';
import { getApiErrorMessage } from '../lib/utils';
import { toast } from 'sonner';
import { Plus, Edit, Loader2, List, BookOpen, ChevronDown, ChevronRight } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { ClassSectionsPanel } from '../components/ClassSectionsPanel';

const ClassesPage = () => {
  const location = useLocation();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingClass, setEditingClass] = useState(null);
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [subjectsDialogOpen, setSubjectsDialogOpen] = useState(false);
  const [selectedClassForSubjects, setSelectedClassForSubjects] = useState(null);
  const [selectedClassSubjects, setSelectedClassSubjects] = useState([]);
  const [formData, setFormData] = useState({
    name: '',
    capacity: '',
    academicSessionId: '',
  });
  /** When set, section details panel is open for this class (same page). */
  const [sectionsPanelClass, setSectionsPanelClass] = useState(null);

  const { data: sessionsData = [] } = useQuery({
    queryKey: ['academic-sessions'],
    queryFn: async () => {
      const response = await academicApi.getSessions();
      const list = response?.data ?? response?.Data ?? response;
      return Array.isArray(list) ? list : [];
    },
  });

  const sessions =
    Array.isArray(sessionsData) ? sessionsData : [];
  const activeSession =
    sessions.find((s) => (s.isActive ?? s.IsActive)) || sessions[0];

  useEffect(() => {
    if (selectedSessionId || !activeSession) return;
    const sid = activeSession?.id ?? activeSession?.Id ?? '';
    if (sid) setSelectedSessionId(String(sid));
  }, [selectedSessionId, activeSession]);

  useEffect(() => {
    setSectionsPanelClass(null);
  }, [selectedSessionId]);

  useEffect(() => {
    const open = location.state?.openSectionsForClass;
    if (!open?.id || !selectedSessionId) return;
    const wantSessionRaw = open.sessionId ?? open.academicSessionId;
    const wantSession = wantSessionRaw != null ? String(wantSessionRaw) : null;
    if (wantSession && wantSession !== String(selectedSessionId)) return;
    setSectionsPanelClass({
      id: open.id,
      name: open.name ?? 'Class',
      capacity: open.capacity,
    });
  }, [location.state, selectedSessionId]);

  const { data: classesData, isLoading } = useQuery({
    queryKey: ['classes', selectedSessionId],
    queryFn: async () => {
      const response = await academicApi.getClasses(selectedSessionId || null);
      const list = response?.data ?? response?.Data ?? response;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedSessionId,
  });

  const totalClasses = Array.isArray(classesData) ? classesData.length : 0;
  const totalPages = totalClasses > 0 ? Math.ceil(totalClasses / pageSize) : 1;
  const paginatedClasses =
    Array.isArray(classesData)
      ? classesData.slice((page - 1) * pageSize, page * pageSize)
      : [];

  /** Jump to the page that contains the class when opening sections via deep link */
  useEffect(() => {
    const open = location.state?.openSectionsForClass;
    if (!open?.id || !Array.isArray(classesData) || classesData.length === 0) return;
    const idx = classesData.findIndex(
      (c) => String(c.id ?? c.Id) === String(open.id)
    );
    if (idx < 0) return;
    const targetPage = Math.floor(idx / pageSize) + 1;
    setPage(targetPage);
  }, [location.state, classesData, pageSize]);

  const { data: allSubjectsRes } = useQuery({
    queryKey: ['subjects'],
    queryFn: async () => {
      const res = await staffApi.getSubjects();
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });
  const allSubjects = Array.isArray(allSubjectsRes) ? allSubjectsRes : [];

  const createMutation = useMutation({
    mutationFn: academicApi.createClass,
    onSuccess: (response) => {
      if (response.success) {
        toast.success(response.message || 'Class created successfully');
        queryClient.invalidateQueries({ queryKey: ['classes'] });
        setDialogOpen(false);
        resetForm();
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to create class'));
      }
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => academicApi.updateClass(id, data),
    onSuccess: (response) => {
      if (response.success) {
        toast.success(response.message || 'Class updated successfully');
        queryClient.invalidateQueries({ queryKey: ['classes'] });
        setDialogOpen(false);
        resetForm();
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to update class'));
      }
    },
  });

  const resetForm = () => {
    const fallbackSessionId = activeSession?.id ?? activeSession?.Id ?? '';
    setFormData({
      name: '',
      capacity: '',
      academicSessionId: selectedSessionId || fallbackSessionId,
    });
    setEditingClass(null);
  };

  const openSubjectsDialog = async (classItem) => {
    setSelectedClassForSubjects(classItem);
    setSubjectsDialogOpen(true);
    try {
      const res = await academicApi.getClassSubjects(classItem.id);
      const list = res?.data ?? res?.Data ?? res;
      const ids = Array.isArray(list) ? list.map((s) => s.id ?? s.Id).filter(Boolean) : [];
      setSelectedClassSubjects(ids);
    } catch {
      setSelectedClassSubjects([]);
    }
  };

  const toggleSubjectForClass = (subjectId) => {
    setSelectedClassSubjects((prev) =>
      prev.includes(subjectId)
        ? prev.filter((id) => id !== subjectId)
        : [...prev, subjectId]
    );
  };

  const saveClassSubjects = async () => {
    if (!selectedClassForSubjects) return;
    try {
      const ids = selectedClassSubjects;
      const res = await academicApi.setClassSubjects(selectedClassForSubjects.id, ids);
      if (res?.success === false || res?.Success === false) {
        toast.error(getApiErrorMessage(res, 'Failed to save class subjects'));
        return;
      }
      toast.success(res?.message || res?.Message || 'Class subjects updated.');
      setSubjectsDialogOpen(false);
      setSelectedClassForSubjects(null);
    } catch (err) {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Failed to save class subjects') : 'Failed to save class subjects');
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const academicSessionId = formData.academicSessionId || selectedSessionId || activeSession?.id;
    if (!academicSessionId) {
      return;
    }
    const payload = { name: formData.name, capacity: Number(formData.capacity), academicSessionId };
    if (editingClass) {
      updateMutation.mutate({ id: editingClass.id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleEdit = (classItem) => {
    const fallbackSessionForEdit =
      selectedSessionId || (activeSession?.id ?? activeSession?.Id ?? '');
    setEditingClass(classItem);
    setFormData({
      name: classItem.name || '',
      capacity: classItem.capacity ?? '',
      academicSessionId:
        (classItem.academicSessionId ?? classItem.AcademicSessionId) ?? fallbackSessionForEdit,
    });
    setDialogOpen(true);
  };

  const toggleSectionsPanel = (classItem) => {
    const cid = classItem.id ?? classItem.Id;
    const cname = classItem.name ?? classItem.Name ?? '';
    const cap = classItem.capacity ?? classItem.Capacity;
    if (sectionsPanelClass && String(sectionsPanelClass.id) === String(cid)) {
      setSectionsPanelClass(null);
    } else {
      setSectionsPanelClass({ id: cid, name: cname, capacity: cap });
    }
  };

  return (
    <AppLayout>
      <PageHeader
        title="Classes & sections"
        description="Choose a working session, then open Sections for a class to manage sections and class teachers."
        action={
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={resetForm} data-testid="create-class-btn">
                <Plus className="h-4 w-4 mr-2" />
                Create Class
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {editingClass ? 'Edit Class' : 'Create Class'}
                </DialogTitle>
                <DialogDescription>
                  {editingClass ? 'Update class details' : 'Add a new class'}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit}>
                <div className="space-y-4">
                  {!editingClass && sessionsData.length > 0 && (
                    <div className="space-y-2">
                      <Label>Academic Session *</Label>
                      <select
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={formData.academicSessionId || activeSession?.id || ''}
                        onChange={(e) =>
                          setFormData({ ...formData, academicSessionId: e.target.value })
                        }
                        required={!editingClass}
                      >
                        <option value="">Select session</option>
                        {sessionsData.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} {s.isActive ? '(Active)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="name">Class Name *</Label>
                    <Input
                      id="name"
                      placeholder="e.g., Class 10, Grade 5"
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                      required
                      data-testid="class-name-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="capacity">Capacity *</Label>
                    <Input
                      id="capacity"
                      type="number"
                      placeholder="e.g., 40"
                      value={formData.capacity}
                      onChange={(e) =>
                        setFormData({ ...formData, capacity: e.target.value })
                      }
                      required
                      data-testid="class-capacity-input"
                    />
                  </div>
                </div>
                <DialogFooter className="mt-6">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={createMutation.isPending || updateMutation.isPending}
                    data-testid="class-submit-btn"
                  >
                    {createMutation.isPending || updateMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : editingClass ? (
                      'Update'
                    ) : (
                      'Create'
                    )}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div className="space-y-2 min-w-[220px]">
          <Label>Working Session</Label>
          <Select
            value={selectedSessionId}
            onValueChange={(v) => {
              setSelectedSessionId(v);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select session" />
            </SelectTrigger>
            <SelectContent>
              {sessions.map((s) => {
                const sid = s.id ?? s.Id;
                const sname = s.name ?? s.Name ?? sid;
                return (
                  <SelectItem key={sid} value={String(sid)}>
                    {sname}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="bg-card border rounded-lg">
        {isLoading ? (
          <div className="flex items-center justify-center p-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Class Name</TableHead>
                <TableHead>Capacity</TableHead>
                <TableHead className="w-[140px]">Sections</TableHead>
                <TableHead>Subjects</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedClasses && paginatedClasses.length > 0 ? (
                paginatedClasses.map((classItem) => {
                  const cid = classItem.id ?? classItem.Id;
                  const expanded =
                    sectionsPanelClass && String(sectionsPanelClass.id) === String(cid);
                  return (
                    <Fragment key={cid}>
                      <TableRow>
                        <TableCell className="font-medium">{classItem.name}</TableCell>
                        <TableCell>{classItem.capacity}</TableCell>
                        <TableCell>
                          <Button
                            variant={expanded ? 'secondary' : 'ghost'}
                            size="sm"
                            className="gap-2"
                            onClick={() => toggleSectionsPanel(classItem)}
                            data-testid={`open-sections-${cid}`}
                          >
                            {expanded ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                            <List className="h-4 w-4" />
                            <span className="hidden sm:inline">Details</span>
                          </Button>
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openSubjectsDialog(classItem)}
                            title="Manage class subjects"
                          >
                            <BookOpen className="h-4 w-4" />
                          </Button>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleEdit(classItem)}
                              data-testid={`edit-class-${cid}`}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                      {expanded && selectedSessionId && (
                        <TableRow>
                          <TableCell colSpan={5} className="p-0 align-top">
                            <ClassSectionsPanel
                              classId={cid}
                              className={sectionsPanelClass.name}
                              classCapacity={sectionsPanelClass.capacity}
                              selectedSessionId={selectedSessionId}
                              onClose={() => setSectionsPanelClass(null)}
                            />
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-12">
                    <p className="text-muted-foreground">
                      No classes found. Create your first class to get started.
                    </p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </div>
      {totalClasses > pageSize && (
        <div className="flex items-center justify-between border-t px-4 py-3 mt-2">
          <p className="text-sm text-muted-foreground">
            Page {page} of {totalPages} ({totalClasses} classes)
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
                    setSectionsPanelClass(null);
                    setPage((p) => Math.min(totalPages, p + 1));
                  }}
                  className={page >= totalPages ? 'pointer-events-none opacity-50' : ''}
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </div>
      )}

      <Dialog open={subjectsDialogOpen} onOpenChange={setSubjectsDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {selectedClassForSubjects ? `Subjects for ${selectedClassForSubjects.name}` : 'Class subjects'}
            </DialogTitle>
            <DialogDescription>
              Select the subjects that belong to this class. These will be used as options when creating timetables.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1 py-2">
            {allSubjects.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No subjects found. Add subjects first in the Subjects page.
              </p>
            ) : (
              allSubjects.map((s) => {
                const id = s.id ?? s.Id;
                const name = s.name ?? s.Name ?? '—';
                const code = s.code ?? s.Code ?? '';
                const checked = selectedClassSubjects.includes(id);
                return (
                  <label
                    key={id}
                    className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm cursor-pointer hover:bg-accent/40"
                  >
                    <div className="flex flex-col">
                      <span className="font-medium">{name}</span>
                      {code && <span className="text-xs text-muted-foreground">{code}</span>}
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSubjectForClass(id)}
                    />
                  </label>
                );
              })
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSubjectsDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={saveClassSubjects}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default ClassesPage;
