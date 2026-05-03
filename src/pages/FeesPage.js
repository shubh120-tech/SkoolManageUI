import React, { useState } from 'react';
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
import { Switch } from '../components/ui/switch';
import { feesApi } from '../lib/api';
import { toast } from 'sonner';
import { Plus, Edit, Trash2, Loader2, Link2 } from 'lucide-react';
import { getApiErrorMessage } from '../lib/utils';
import { Link } from 'react-router-dom';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';

const FeesPage = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const role = user?.role ?? '';
  const isTeacherOrStaff = role === 'Teacher' || role === 'Staff';
  const perms = Array.isArray(user?.perm) ? user.perm : [];
  const canMutateSchoolFeeHeads =
    perms.includes('Fees.Manage.All') || (perms.includes('Fees.Manage') && !isTeacherOrStaff);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingFeeHead, setEditingFeeHead] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState({ title: '', description: '', onConfirm: () => {}, variant: 'default', confirmLabel: 'Confirm' });
  const [formData, setFormData] = useState({
    name: '',
    isRecurring: false,
  });

  const { data: feeHeadsData, isLoading } = useQuery({
    queryKey: ['fee-heads'],
    queryFn: async () => {
      const response = await feesApi.getFeeHeads();
      const list = response?.data ?? response?.Data;
      return Array.isArray(list) ? list : [];
    },
  });

  const createMutation = useMutation({
    mutationFn: feesApi.createFeeHead,
    onSuccess: (response) => {
      if (response?.success ?? response?.Success) {
        toast.success(response?.message ?? response?.Message ?? 'Fee head created successfully');
        queryClient.invalidateQueries(['fee-heads']);
        setDialogOpen(false);
        resetForm();
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to create fee head'));
      }
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message ?? err?.message ?? 'Failed to create fee head');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => feesApi.updateFeeHead(id, data),
    onSuccess: (response) => {
      if (response?.success ?? response?.Success) {
        toast.success(response?.message ?? response?.Message ?? 'Fee head updated successfully');
        queryClient.invalidateQueries(['fee-heads']);
        setDialogOpen(false);
        resetForm();
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to update fee head'));
      }
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message ?? err?.message ?? 'Failed to update fee head');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: feesApi.deleteFeeHead,
    onSuccess: (response) => {
      if (response?.success ?? response?.Success) {
        toast.success(response?.message ?? response?.Message ?? 'Fee head deleted successfully');
        queryClient.invalidateQueries(['fee-heads']);
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to delete fee head'));
      }
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message ?? err?.message ?? 'Failed to delete fee head');
    },
  });

  const resetForm = () => {
    setFormData({
      name: '',
      isRecurring: false,
    });
    setEditingFeeHead(null);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (editingFeeHead) {
      const id = editingFeeHead.id ?? editingFeeHead.Id;
      updateMutation.mutate({ id, data: { name: formData.name, isRecurring: formData.isRecurring } });
    } else {
      createMutation.mutate({ name: formData.name, isRecurring: formData.isRecurring });
    }
  };

  const handleEdit = (feeHead) => {
    setEditingFeeHead(feeHead);
    setFormData({
      name: feeHead.name ?? feeHead.Name ?? '',
      isRecurring: feeHead.isRecurring ?? feeHead.IsRecurring ?? false,
    });
    setDialogOpen(true);
  };

  const handleDelete = (feeHead) => {
    const id = feeHead?.id ?? feeHead?.Id;
    if (!id) return;
    setConfirmConfig({
      title: 'Delete fee head',
      description: 'Are you sure you want to delete this fee head?',
      confirmLabel: 'Delete',
      variant: 'destructive',
      onConfirm: () => deleteMutation.mutate(id),
    });
    setConfirmOpen(true);
  };

  return (
    <AppLayout>
      <PageHeader
        title="Fee Heads"
        description="Manage different types of fees (e.g. Tuition, Library). Then set Class Fee Structure and record payments."
        action={
          <div className="flex flex-col sm:flex-row sm:items-center flex-wrap gap-2 w-full">
            <Button variant="outline" className="w-full sm:w-auto whitespace-normal" asChild>
              <Link to="/fees/structure">
                <Link2 className="h-4 w-4 mr-2" />
                Class Fee Structure
              </Link>
            </Button>
            <Button variant="outline" className="w-full sm:w-auto whitespace-normal" asChild>
              <Link to="/fees/assign">Assign fees to students</Link>
            </Button>
            <Button variant="outline" className="w-full sm:w-auto whitespace-normal" asChild>
              <Link to="/fees/payments">Fee Payments</Link>
            </Button>
          {canMutateSchoolFeeHeads ? (
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={resetForm} className="w-full sm:w-auto" data-testid="create-fee-head-btn">
                <Plus className="h-4 w-4 mr-2" />
                Create Fee Head
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {editingFeeHead ? 'Edit Fee Head' : 'Create Fee Head'}
                </DialogTitle>
                <DialogDescription>
                  {editingFeeHead
                    ? 'Update fee head details'
                    : 'Add a new fee head'}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit}>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Fee Head Name *</Label>
                    <Input
                      id="name"
                      placeholder="e.g., Tuition, Library, Lab"
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                      required
                      data-testid="fee-head-name-input"
                    />
                  </div>

                  <div className="flex items-center space-x-2">
                    <Switch
                      id="isRecurring"
                      checked={formData.isRecurring}
                      onCheckedChange={(checked) =>
                        setFormData({ ...formData, isRecurring: checked })
                      }
                      data-testid="fee-head-recurring-toggle"
                    />
                    <Label htmlFor="isRecurring">Recurring Fee</Label>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Recurring fees are charged every term/month
                  </p>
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
                    data-testid="fee-head-submit-btn"
                  >
                    {createMutation.isPending || updateMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : editingFeeHead ? (
                      'Update'
                    ) : (
                      'Create'
                    )}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          ) : null}
          </div>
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
                <TableHead>Fee Head Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {feeHeadsData && feeHeadsData.length > 0 ? (
                feeHeadsData.map((feeHead) => {
                  const id = feeHead.id ?? feeHead.Id;
                  const name = feeHead.name ?? feeHead.Name;
                  const isRecurring = feeHead.isRecurring ?? feeHead.IsRecurring;
                  return (
                    <TableRow key={id}>
                      <TableCell className="font-medium">{name}</TableCell>
                      <TableCell>
                        <Badge variant={isRecurring ? 'default' : 'secondary'}>
                          {isRecurring ? 'Recurring' : 'One-time'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {canMutateSchoolFeeHeads ? (
                          <div className="flex justify-end gap-2">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleEdit(feeHead)}
                              data-testid={`edit-fee-head-${id}`}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDelete(feeHead)}
                              disabled={deleteMutation.isPending}
                              data-testid={`delete-fee-head-${id}`}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">View only</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={3} className="text-center py-12">
                    <p className="text-muted-foreground">
                      No fee heads found. Create your first fee head to get started.
                    </p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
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

export default FeesPage;
