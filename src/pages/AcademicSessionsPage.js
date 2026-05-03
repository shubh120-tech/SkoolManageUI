import React, { useState, useMemo, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { academicApi } from '../lib/api';
import { toast } from 'sonner';
import { Plus, Edit, Loader2 } from 'lucide-react';
import { formatDate, getApiErrorMessage } from '../lib/utils';
import { Switch } from '../components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';

const AcademicSessionsPage = () => {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSession, setEditingSession] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    startDate: '',
    endDate: '',
    isActive: true,
    copyClassStructureFromSessionId: '',
  });

  const { data: sessionsData, isLoading } = useQuery({
    queryKey: ['academic-sessions'],
    queryFn: async () => {
      const response = await academicApi.getSessions();
      return response.data || [];
    },
  });

  const createMutation = useMutation({
    mutationFn: academicApi.createSession,
    onSuccess: (response) => {
      if (response.success) {
        toast.success(response.message || 'Session created successfully');
        queryClient.invalidateQueries(['academic-sessions']);
        queryClient.invalidateQueries(['classes']);
        queryClient.invalidateQueries(['students-classes']);
        setDialogOpen(false);
        resetForm();
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to create session'));
      }
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => academicApi.updateSession(id, data),
    onSuccess: (response) => {
      if (response.success) {
        toast.success(response.message || 'Session updated successfully');
        queryClient.invalidateQueries(['academic-sessions']);
        setDialogOpen(false);
        resetForm();
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to update session'));
      }
    },
  });

  const sessionsList = Array.isArray(sessionsData) ? sessionsData : [];

  /** Prefer active session, else most recent (API orders by start date desc). */
  const defaultCopySourceSessionId = useMemo(() => {
    const active = sessionsList.find((s) => s.isActive ?? s.IsActive);
    const id = active?.id ?? active?.Id;
    if (id) return String(id);
    const first = sessionsList[0];
    const fid = first?.id ?? first?.Id;
    return fid ? String(fid) : '';
  }, [sessionsList]);

  const resetForm = useCallback(() => {
    setFormData({
      name: '',
      startDate: '',
      endDate: '',
      isActive: true,
      copyClassStructureFromSessionId: defaultCopySourceSessionId,
    });
    setEditingSession(null);
  }, [defaultCopySourceSessionId]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (editingSession) {
      const { copyClassStructureFromSessionId: _c, ...updatePayload } = formData;
      updateMutation.mutate({ id: editingSession.id, data: updatePayload });
    } else {
      const payload = {
        name: formData.name,
        startDate: formData.startDate,
        endDate: formData.endDate,
        isActive: formData.isActive,
      };
      if (formData.copyClassStructureFromSessionId) {
        payload.copyClassStructureFromSessionId = formData.copyClassStructureFromSessionId;
      }
      createMutation.mutate(payload);
    }
  };

  const handleEdit = (session) => {
    setEditingSession(session);
    setFormData({
      name: session.name,
      startDate: session.startDate?.split('T')[0] || '',
      endDate: session.endDate?.split('T')[0] || '',
      isActive: session.isActive,
      copyClassStructureFromSessionId: '',
    });
    setDialogOpen(true);
  };

  return (
    <AppLayout>
      <PageHeader
        title="Academic Sessions"
        description="Manage academic years and sessions"
        action={
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={resetForm} data-testid="create-session-btn">
                <Plus className="h-4 w-4 mr-2" />
                Create Session
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {editingSession ? 'Edit Session' : 'Create Session'}
                </DialogTitle>
                <DialogDescription>
                  {editingSession
                    ? 'Update the academic session details'
                    : 'Add a new academic session'}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit}>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Session Name *</Label>
                    <Input
                      id="name"
                      placeholder="e.g., 2025-2026"
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                      required
                      data-testid="session-name-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="startDate">Start Date *</Label>
                    <Input
                      id="startDate"
                      type="date"
                      value={formData.startDate}
                      onChange={(e) =>
                        setFormData({ ...formData, startDate: e.target.value })
                      }
                      required
                      data-testid="session-start-date-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="endDate">End Date *</Label>
                    <Input
                      id="endDate"
                      type="date"
                      value={formData.endDate}
                      onChange={(e) =>
                        setFormData({ ...formData, endDate: e.target.value })
                      }
                      required
                      data-testid="session-end-date-input"
                    />
                  </div>
                  <div className="flex items-center space-x-2">
                    <Switch
                      id="isActive"
                      checked={formData.isActive}
                      onCheckedChange={(checked) =>
                        setFormData({ ...formData, isActive: checked })
                      }
                      data-testid="session-active-toggle"
                    />
                    <Label htmlFor="isActive">Active</Label>
                  </div>
                  {!editingSession && sessionsList.length > 0 ? (
                    <div className="space-y-2 rounded-md border bg-muted/40 p-3">
                      <Label htmlFor="copyStructure">Classes &amp; sections</Label>
                      <p className="text-xs text-muted-foreground">
                        New sessions reuse the structure from an existing session so you don&apos;t
                        have to recreate classes and sections from scratch.
                      </p>
                      <Select
                        value={formData.copyClassStructureFromSessionId || '__none__'}
                        onValueChange={(v) =>
                          setFormData({
                            ...formData,
                            copyClassStructureFromSessionId: v === '__none__' ? '' : v,
                          })
                        }
                      >
                        <SelectTrigger id="copyStructure" data-testid="session-copy-structure-select">
                          <SelectValue placeholder="Copy from session" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">Do not copy (empty structure)</SelectItem>
                          {sessionsList.map((s) => {
                            const sid = s.id ?? s.Id;
                            const label = s.name ?? s.Name ?? sid;
                            return (
                              <SelectItem key={sid} value={String(sid)}>
                                {label}
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}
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
                    data-testid="session-submit-btn"
                  >
                    {createMutation.isPending || updateMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : editingSession ? (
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

      <div className="bg-card border rounded-lg">
        {isLoading ? (
          <div className="flex items-center justify-center p-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Session Name</TableHead>
                <TableHead>Start Date</TableHead>
                <TableHead>End Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessionsData && sessionsData.length > 0 ? (
                sessionsData.map((session) => (
                  <TableRow key={session.id}>
                    <TableCell className="font-medium">{session.name}</TableCell>
                    <TableCell>{formatDate(session.startDate)}</TableCell>
                    <TableCell>{formatDate(session.endDate)}</TableCell>
                    <TableCell>
                      <Badge variant={session.isActive ? 'default' : 'secondary'}>
                        {session.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleEdit(session)}
                          data-testid={`edit-session-${session.id}`}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-12">
                    <p className="text-muted-foreground">
                      No sessions found. Create your first session to get started.
                    </p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </div>
    </AppLayout>
  );
};

export default AcademicSessionsPage;
