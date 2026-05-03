import React, { useState } from 'react';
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
import { staffApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../lib/utils';
import { toast } from 'sonner';
import { Plus, Edit, Loader2, BookOpen } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';

const SubjectsPage = () => {
  const { hasPermission } = useAuth();
  const canManageSubjects = hasPermission('Staff.Manage');
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState(null);
  const [formData, setFormData] = useState({ name: '', code: '' });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [subjectToDelete, setSubjectToDelete] = useState(null);

  const { data: subjectsData = [], isLoading } = useQuery({
    queryKey: ['subjects'],
    queryFn: async () => {
      const res = await staffApi.getSubjects();
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });

  const createMutation = useMutation({
    mutationFn: staffApi.createSubject,
    onSuccess: (response) => {
      if (response?.success) {
        toast.success(response.message || 'Subject created.');
        queryClient.invalidateQueries({ queryKey: ['subjects'] });
        setDialogOpen(false);
        resetForm();
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to create subject'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Failed to create subject') : 'Failed to create subject');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => staffApi.updateSubject(id, data),
    onSuccess: (response) => {
      if (response?.success) {
        toast.success(response.message || 'Subject updated.');
        queryClient.invalidateQueries({ queryKey: ['subjects'] });
        setDialogOpen(false);
        resetForm();
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to update subject'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Failed to update subject') : 'Failed to update subject');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: staffApi.deleteSubject,
    onSuccess: (response) => {
      if (response?.success) {
        toast.success(response.message || 'Subject deleted.');
        queryClient.invalidateQueries({ queryKey: ['subjects'] });
        setConfirmOpen(false);
        setSubjectToDelete(null);
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to delete subject'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Failed to delete subject') : 'Failed to delete subject');
    },
  });

  const resetForm = () => {
    setFormData({ name: '', code: '' });
    setEditingSubject(null);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const name = (formData.name || '').trim();
    if (!name) {
      toast.error('Subject name is required');
      return;
    }
    const payload = { name, code: (formData.code || '').trim() || undefined };
    if (editingSubject) {
      const id = editingSubject.id ?? editingSubject.Id;
      updateMutation.mutate({ id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleEdit = (sub) => {
    setEditingSubject(sub);
    setFormData({
      name: sub.name ?? sub.Name ?? '',
      code: sub.code ?? sub.Code ?? '',
    });
    setDialogOpen(true);
  };

  const handleDeleteClick = (sub) => {
    setSubjectToDelete(sub);
    setConfirmOpen(true);
  };

  const handleConfirmDelete = () => {
    if (subjectToDelete) {
      const id = subjectToDelete.id ?? subjectToDelete.Id;
      deleteMutation.mutate(id);
    }
  };

  const subjects = subjectsData;

  return (
    <AppLayout>
      <PageHeader
        title="Subjects"
        description={
          canManageSubjects
            ? 'Manage all subjects offered in the school. Add subjects here to use them in timetables and staff assignments.'
            : 'School subjects (read-only). Use these names and IDs when building timetable slots. Ask an admin to add or change subjects.'
        }
      />

      <div className="bg-card border rounded-lg p-6">
        {canManageSubjects ? (
          <div className="flex justify-end mb-4">
            <Button onClick={() => { resetForm(); setDialogOpen(true); }}>
              <Plus className="h-4 w-4 mr-2" />
              Add subject
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground mb-4">
            You can view subjects for timetable setup. Editing requires <span className="font-medium">Manage staff</span>.
          </p>
        )}

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : subjects.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground flex flex-col items-center gap-2">
            <BookOpen className="h-12 w-12" />
            <p>
              {canManageSubjects
                ? 'No subjects yet. Add subjects (e.g. Mathematics, Science, English) to use in timetables and staff.'
                : 'No subjects returned. If the list should not be empty, ask a school admin to confirm your timetable permission and API access.'}
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Code</TableHead>
                {canManageSubjects ? <TableHead className="w-[120px]">Actions</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {subjects.map((sub) => (
                <TableRow key={sub.id ?? sub.Id}>
                  <TableCell className="font-medium">{sub.name ?? sub.Name ?? '—'}</TableCell>
                  <TableCell className="text-muted-foreground">{sub.code ?? sub.Code ?? '—'}</TableCell>
                  {canManageSubjects ? (
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Button variant="ghost" size="sm" onClick={() => handleEdit(sub)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteClick(sub)}
                          className="text-destructive hover:text-destructive"
                        >
                          Delete
                        </Button>
                      </div>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {canManageSubjects ? (
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingSubject ? 'Edit subject' : 'Add subject'}</DialogTitle>
            <DialogDescription>
              {editingSubject ? 'Update the subject name and code.' : 'Add a new subject (e.g. Mathematics, Science, English).'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="subject-name">Name *</Label>
              <Input
                id="subject-name"
                value={formData.name}
                onChange={(e) => setFormData((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Mathematics"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="subject-code">Code (optional)</Label>
              <Input
                id="subject-code"
                value={formData.code}
                onChange={(e) => setFormData((f) => ({ ...f, code: e.target.value }))}
                placeholder="e.g. MATH"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                {(createMutation.isPending || updateMutation.isPending) && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {editingSubject ? 'Update' : 'Add'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      ) : null}

      {canManageSubjects ? (
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Delete subject"
        description={subjectToDelete ? `Are you sure you want to delete "${subjectToDelete.name ?? subjectToDelete.Name ?? 'this subject'}"? This cannot be undone.` : ''}
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={handleConfirmDelete}
      />
      ) : null}
    </AppLayout>
  );
};

export default SubjectsPage;
