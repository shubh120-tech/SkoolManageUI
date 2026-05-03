import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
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
import { communicationApi } from '../lib/api';
import { getApiErrorMessage, invalidateNotificationQueries } from '../lib/utils';
import { toast } from 'sonner';
import { Plus, Edit, Trash2, Loader2, Megaphone } from 'lucide-react';
import { formatDate } from '../lib/utils';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { SCHOOL_FEATURE_KEYS } from '../lib/schoolFeatures';

const CommunicationPage = () => {
  const queryClient = useQueryClient();
  const { hasSchoolFeature } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState(null);
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    forStudents: true,
    forStaff: true,
    validFromDate: '',
    validFromTime: '',
    validToDate: '',
    validToTime: '',
  });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState({
    title: '',
    description: '',
    onConfirm: () => {},
    variant: 'default',
    confirmLabel: 'Confirm',
  });

  const createMutation = useMutation({
    mutationFn: communicationApi.createAnnouncement,
    onSuccess: (response) => {
      if (response.success) {
        toast.success(response.message || 'Announcement created successfully');
        setDialogOpen(false);
        resetForm();
        queryClient.invalidateQueries({ queryKey: ['announcements'] });
        invalidateNotificationQueries(queryClient);
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to create announcement'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Failed to create announcement') : 'Failed to create announcement');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => communicationApi.updateAnnouncement(id, data),
    onSuccess: (response) => {
      if (response.success) {
        toast.success(response.message || 'Announcement updated successfully');
        setDialogOpen(false);
        resetForm();
        queryClient.invalidateQueries({ queryKey: ['announcements'] });
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to update announcement'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? getApiErrorMessage(msg, 'Failed to update announcement')
          : 'Failed to update announcement'
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => communicationApi.deleteAnnouncement(id),
    onSuccess: (response) => {
      if (response.success) {
        toast.success(response.message || 'Announcement deleted successfully');
        queryClient.invalidateQueries({ queryKey: ['announcements'] });
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to delete announcement'));
      }
      setConfirmOpen(false);
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? getApiErrorMessage(msg, 'Failed to delete announcement')
          : 'Failed to delete announcement'
      );
      setConfirmOpen(false);
    },
  });

  const { data: announcements = [], isLoading } = useQuery({
    queryKey: ['announcements'],
    queryFn: async () => {
      const res = await communicationApi.getAnnouncements({
        includeExpired: true,
        limit: 50,
      });
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });

  const resetForm = () => {
    setFormData({
      title: '',
      content: '',
      forStudents: true,
      forStaff: true,
      validFromDate: '',
      validFromTime: '',
      validToDate: '',
      validToTime: '',
    });
    setEditingAnnouncement(null);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const now = new Date();

    // Build start datetime from separate date and time fields
    let from = now;
    if (formData.validFromDate) {
      const base = formData.validFromDate;
      const time = formData.validFromTime || '00:00';
      from = new Date(`${base}T${time}:00`);
    }

    // Build end datetime
    let to = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    if (formData.validToDate) {
      const base = formData.validToDate;
      const time = formData.validToTime || '23:59';
      to = new Date(`${base}T${time}:00`);
    }

    // Restrict back-dated announcements
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    if (from < startOfToday) {
      toast.error('Valid from date/time cannot be in the past.');
      return;
    }
    if (to <= from) {
      toast.error('Valid to must be after valid from.');
      return;
    }
    const payload = {
      title: formData.title,
      message: formData.content,
      validFrom: from.toISOString(),
      validTo: to.toISOString(),
      forStudents: !!formData.forStudents,
      forStaff: !!formData.forStaff,
    };

    if (editingAnnouncement && editingAnnouncement.id) {
      updateMutation.mutate({ id: editingAnnouncement.id, data: payload });
    } else if (editingAnnouncement && editingAnnouncement.Id) {
      updateMutation.mutate({ id: editingAnnouncement.Id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleEdit = (announcement) => {
    setEditingAnnouncement(announcement);
    const title = announcement.title ?? announcement.Title ?? '';
    const message = announcement.message ?? announcement.Message ?? '';
    const vf = announcement.validFrom ?? announcement.ValidFrom ?? null;
    const vt = announcement.validTo ?? announcement.ValidTo ?? null;

    const toLocalDateTime = (value) => {
      if (!value) return { date: '', time: '' };
      const d = typeof value === 'string' ? new Date(value) : value;
      if (Number.isNaN(d.getTime())) return { date: '', time: '' };

      const pad = (n) => String(n).padStart(2, '0');

      // Use local date/time parts so what the user sees in the
      // date/time inputs matches what they previously selected.
      const year = d.getFullYear();
      const month = pad(d.getMonth() + 1);
      const day = pad(d.getDate());
      const hours = pad(d.getHours());
      const minutes = pad(d.getMinutes());

      return {
        date: `${year}-${month}-${day}`,
        time: `${hours}:${minutes}`,
      };
    };

    const fromDT = toLocalDateTime(vf);
    const toDT = toLocalDateTime(vt);

    setFormData({
      title,
      content: message,
      forStudents: announcement.forStudents ?? announcement.ForStudents ?? true,
      forStaff: announcement.forStaff ?? announcement.ForStaff ?? true,
      validFromDate: fromDT.date,
      validFromTime: fromDT.time,
      validToDate: toDT.date,
      validToTime: toDT.time,
    });
    setDialogOpen(true);
  };

  const handleDelete = (announcement) => {
    const id = announcement?.id ?? announcement?.Id;
    if (!id) {
      toast.error('Invalid announcement');
      return;
    }
    setConfirmConfig({
      title: 'Delete announcement',
      description: 'Are you sure you want to delete this announcement?',
      confirmLabel: 'Delete',
      variant: 'destructive',
      onConfirm: () => {
        deleteMutation.mutate(id);
      },
    });
    setConfirmOpen(true);
  };

  return (
    <AppLayout>
      <PageHeader
        title="Communication"
        description="Manage school announcements and notifications"
        action={
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={resetForm} data-testid="create-announcement-btn">
                <Plus className="h-4 w-4 mr-2" />
                New Announcement
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {editingAnnouncement
                    ? 'Edit Announcement'
                    : 'Create Announcement'}
                </DialogTitle>
                <DialogDescription>
                  {editingAnnouncement
                    ? 'Update announcement details'
                    : 'Broadcast a new announcement'}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit}>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="title">Title *</Label>
                    <Input
                      id="title"
                      placeholder="e.g., Annual Sports Day"
                      value={formData.title}
                      onChange={(e) =>
                        setFormData({ ...formData, title: e.target.value })
                      }
                      required
                      data-testid="announcement-title-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="content">Content *</Label>
                    <Textarea
                      id="content"
                      placeholder="Announcement details..."
                      value={formData.content}
                      onChange={(e) =>
                        setFormData({ ...formData, content: e.target.value })
                      }
                      required
                      rows={6}
                      data-testid="announcement-content-input"
                    />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <Label>Audience</Label>
                      <div className="flex items-center gap-3 text-sm">
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={formData.forStudents}
                            onChange={(e) =>
                              setFormData((f) => ({
                                ...f,
                                forStudents: e.target.checked,
                              }))
                            }
                          />
                          <span>Students</span>
                        </label>
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={formData.forStaff}
                            onChange={(e) =>
                              setFormData((f) => ({
                                ...f,
                                forStaff: e.target.checked,
                              }))
                            }
                          />
                          <span>Staff</span>
                        </label>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label>Validity</Label>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="space-y-1">
                          <span className="text-muted-foreground">Start date</span>
                          <Input
                            type="date"
                            value={formData.validFromDate}
                            onChange={(e) =>
                              setFormData((f) => ({
                                ...f,
                                validFromDate: e.target.value,
                              }))
                            }
                            min={new Date().toISOString().slice(0, 10)}
                          />
                          <Input
                            type="time"
                            value={formData.validFromTime}
                            onChange={(e) =>
                              setFormData((f) => ({
                                ...f,
                                validFromTime: e.target.value,
                              }))
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <span className="text-muted-foreground">End date</span>
                          <Input
                            type="date"
                            value={formData.validToDate}
                            onChange={(e) =>
                              setFormData((f) => ({
                                ...f,
                                validToDate: e.target.value,
                              }))
                            }
                            min={new Date().toISOString().slice(0, 10)}
                          />
                          <Input
                            type="time"
                            value={formData.validToTime}
                            onChange={(e) =>
                              setFormData((f) => ({
                                ...f,
                                validToTime: e.target.value,
                              }))
                            }
                          />
                        </div>
                      </div>
                    </div>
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
                    disabled={createMutation.isPending}
                    data-testid="announcement-submit-btn"
                  >
                    {createMutation.isPending ? 'Publishing...' : editingAnnouncement ? 'Update' : 'Publish'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
      />

      {hasSchoolFeature(SCHOOL_FEATURE_KEYS.WhatsAppBasic) && (
        <div className="mb-4 rounded-md border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          <strong className="text-foreground">WhatsApp (Basic)</strong> is enabled for your school. You can open{' '}
          <a
            className="text-primary underline font-medium"
            href="https://wa.me/"
            target="_blank"
            rel="noopener noreferrer"
          >
            wa.me
          </a>{' '}
          and message parents using the mobile numbers on student profiles. No WhatsApp Business API is required.
        </div>
      )}
      {hasSchoolFeature(SCHOOL_FEATURE_KEYS.WhatsAppPremium) && (
        <div className="mb-4 rounded-md border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
          <strong className="text-foreground">WhatsApp (Premium)</strong> is enabled — server-side WhatsApp Cloud API
          delivery may be used for automated or bulk messages where configured.
        </div>
      )}

      <div className="grid gap-4">
        {isLoading && (
          <div className="text-center py-12 bg-card border rounded-lg">
            <Loader2 className="h-6 w-6 mx-auto animate-spin text-muted-foreground mb-2" />
            <p className="text-muted-foreground text-sm">Loading announcements...</p>
          </div>
        )}
        {!isLoading && announcements.map((announcement, index) => (
          <div
            key={announcement.id ?? index}
            className="bg-card border rounded-lg p-6 hover:shadow-md transition-shadow"
            data-testid={`announcement-${announcement.id}`}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-start gap-4 flex-1">
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Megaphone className="h-6 w-6 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2">
                    <h3 className="text-lg font-semibold">
                      {announcement.title ?? announcement.Title}
                    </h3>
                    <Badge variant="outline">
                      {announcement.forStudents ?? announcement.ForStudents ? 'Students' : ''}
                      {announcement.forStudents ?? announcement.ForStudents ? (announcement.forStaff ?? announcement.ForStaff ? ' & ' : '') : ''}
                      {announcement.forStaff ?? announcement.ForStaff ? 'Staff' : ''}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground mb-3">
                    {announcement.message ?? announcement.Message}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Active from {formatDate(announcement.validFrom ?? announcement.ValidFrom)} to{' '}
                    {formatDate(announcement.validTo ?? announcement.ValidTo)}
                  </p>
                </div>
              </div>
              <div className="flex gap-2 ml-4">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleEdit(announcement)}
                  data-testid={`edit-announcement-${announcement.id ?? announcement.Id ?? index}`}
                >
                  <Edit className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleDelete(announcement)}
                  data-testid={`delete-announcement-${announcement.id ?? announcement.Id ?? index}`}
                  disabled={deleteMutation.isPending}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </div>
          </div>
        ))}
        {!isLoading && announcements.length === 0 && (
          <div className="text-center py-12 bg-card border rounded-lg">
            <Megaphone className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-muted-foreground">
              No announcements yet. Create your first announcement to get started.
            </p>
          </div>
        )}
      </div>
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

export default CommunicationPage;
