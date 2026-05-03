import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { toast } from 'sonner';
import { Plus, CreditCard, Loader2, AlertCircle, Pencil } from 'lucide-react';
import { formatCurrency, formatDate, getApiErrorMessage } from '../lib/utils';
import { superAdminApi } from '../lib/api';

function pick(s, keys) {
  for (const k of keys) {
    const v = s?.[k];
    if (v != null && v !== '') return v;
  }
  return undefined;
}

function normalizePlans(raw) {
  if (!raw) return [];
  const list = Array.isArray(raw) ? raw : raw.items ?? raw.Items ?? raw.data ?? raw.Data ?? [];
  if (!Array.isArray(list)) return [];
  return list.map((p, idx) => {
    const id = String(pick(p, ['id', 'Id']) ?? idx);
    const name = pick(p, ['name', 'Name', 'title', 'Title']) ?? 'Plan';
    const price = Number(
      pick(p, ['pricePerMonth', 'PricePerMonth', 'price', 'Price', 'monthlyPrice', 'MonthlyPrice', 'amount', 'Amount']) ?? 0
    );
    const duration = Number(
      pick(p, ['durationInDays', 'duration', 'Duration', 'DurationDays', 'durationDays']) ?? 30
    );
    const maxStudents = pick(p, ['maxStudents', 'MaxStudents']);
    const maxStaff = pick(p, ['maxStaff', 'MaxStaff', 'maxTeachers', 'MaxTeachers']);
    const featuresRaw = pick(p, ['features', 'Features']);
    let features = [];
    if (Array.isArray(featuresRaw)) features = featuresRaw.map(String);
    else if (typeof featuresRaw === 'string' && featuresRaw) features = [featuresRaw];
    const activeSchools = pick(p, ['activeSchools', 'ActiveSchools', 'schoolCount', 'SchoolCount']);
    return {
      id,
      name,
      price: Number.isFinite(price) ? price : 0,
      duration: Number.isFinite(duration) ? duration : 30,
      maxStudents: maxStudents != null ? Number(maxStudents) : -1,
      maxStaff: maxStaff != null ? Number(maxStaff) : -1,
      features,
      activeSchools: activeSchools != null ? Number(activeSchools) : null,
    };
  });
}

const SuperAdminSubscriptionsPage = () => {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    price: '',
    duration: '30',
    maxStudents: '',
    maxStaff: '',
  });

  const {
    data: plansRaw,
    isLoading: plansLoading,
    isError: plansError,
    error: plansErr,
  } = useQuery({
    queryKey: ['superadmin-subscription-plans'],
    queryFn: async () => {
      const res = await superAdminApi.getSubscriptionPlans();
      if (res && (res.success === false || res.Success === false)) {
        throw new Error(getApiErrorMessage(res, 'Failed to load plans'));
      }
      const payload = res?.data ?? res?.Data ?? res;
      return payload?.items ?? payload?.Items ?? payload;
    },
    retry: 1,
  });

  const plans = useMemo(() => normalizePlans(plansRaw), [plansRaw]);

  const { data: schoolsData = [], isLoading: schoolsLoading } = useQuery({
    queryKey: ['superadmin-schools'],
    queryFn: async () => {
      const res = await superAdminApi.getSchools();
      const payload = res?.data ?? res?.Data ?? res;
      const list = payload?.items ?? payload?.Items ?? payload;
      return Array.isArray(list) ? list : [];
    },
  });

  const schools = Array.isArray(schoolsData) ? schoolsData : [];

  const schoolsSorted = useMemo(() => {
    return [...schools].sort((a, b) =>
      String(pick(a, ['name', 'Name']) || '').localeCompare(String(pick(b, ['name', 'Name']) || ''))
    );
  }, [schools]);

  const createMutation = useMutation({
    mutationFn: (body) => superAdminApi.createSubscriptionPlan(body),
    onSuccess: (response) => {
      const ok = response?.success ?? response?.Success;
      if (ok) {
        toast.success(response.message || 'Plan created');
        setDialogOpen(false);
        resetForm();
        queryClient.invalidateQueries({ queryKey: ['superadmin-subscription-plans'] });
      } else {
        toast.error(getApiErrorMessage(response, 'Could not create plan'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Could not create plan') : 'Could not create plan');
    },
  });
  const updateMutation = useMutation({
    mutationFn: ({ planId, body }) => superAdminApi.updateSubscriptionPlan(planId, body),
    onSuccess: (response) => {
      const ok = response?.success ?? response?.Success;
      if (ok) {
        toast.success(response.message || 'Plan updated');
        setDialogOpen(false);
        resetForm();
        queryClient.invalidateQueries({ queryKey: ['superadmin-subscription-plans'] });
      } else {
        toast.error(getApiErrorMessage(response, 'Could not update plan'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Could not update plan') : 'Could not update plan');
    },
  });

  const resetForm = () => {
    setFormData({
      name: '',
      price: '',
      duration: '30',
      maxStudents: '',
      maxStaff: '',
    });
    setEditingPlanId(null);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const maxStudents =
      formData.maxStudents === '' ? 0 : Number(formData.maxStudents);
    const maxStaff = formData.maxStaff === '' ? 0 : Number(formData.maxStaff);
    const payload = {
      name: formData.name,
      pricePerMonth: Number(formData.price),
      maxStudents: Number.isFinite(maxStudents) ? maxStudents : 0,
      maxStaff: Number.isFinite(maxStaff) ? maxStaff : 0,
      isActive: true,
    };
    if (editingPlanId) {
      updateMutation.mutate({ planId: editingPlanId, body: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const openEdit = (plan) => {
    setEditingPlanId(plan.id);
    setFormData({
      name: plan.name ?? '',
      price: String(plan.price ?? ''),
      duration: String(plan.duration ?? 30),
      maxStudents: plan.maxStudents == null || plan.maxStudents < 0 ? '' : String(plan.maxStudents),
      maxStaff: plan.maxStaff == null || plan.maxStaff < 0 ? '' : String(plan.maxStaff),
    });
    setDialogOpen(true);
  };

  return (
    <AppLayout>
      <PageHeader
        title="Subscription Plans"
        description="Manage subscription plans and view school assignments from live data"
        action={
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={resetForm} data-testid="create-plan-btn">
                <Plus className="h-4 w-4 mr-2" />
                Create Plan
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingPlanId ? 'Edit Subscription Plan' : 'Create Subscription Plan'}</DialogTitle>
                <DialogDescription>
                  {editingPlanId
                    ? 'Update this plan.'
                    : 'Create a new plan. Field names are sent in common shapes for the API to accept.'}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit}>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Plan Name *</Label>
                    <Input
                      id="name"
                      placeholder="e.g., Basic, Professional"
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                      required
                      data-testid="plan-name-input"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="price">Price (₹/month) *</Label>
                      <Input
                        id="price"
                        type="number"
                        placeholder="9999"
                        value={formData.price}
                        onChange={(e) =>
                          setFormData({ ...formData, price: e.target.value })
                        }
                        required
                        data-testid="plan-price-input"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="duration">Duration (days) *</Label>
                      <Input
                        id="duration"
                        type="number"
                        value={formData.duration}
                        onChange={(e) =>
                          setFormData({ ...formData, duration: e.target.value })
                        }
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="maxStudents">Max Students</Label>
                      <Input
                        id="maxStudents"
                        type="number"
                        placeholder="Unlimited if empty"
                        value={formData.maxStudents}
                        onChange={(e) =>
                          setFormData({ ...formData, maxStudents: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="maxStaff">Max Staff</Label>
                      <Input
                        id="maxStaff"
                        type="number"
                        placeholder="Unlimited if empty"
                        value={formData.maxStaff}
                        onChange={(e) =>
                          setFormData({ ...formData, maxStaff: e.target.value })
                        }
                      />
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
                  <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending} data-testid="plan-submit-btn">
                    {createMutation.isPending || updateMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Saving…
                      </>
                    ) : (
                      editingPlanId ? 'Update' : 'Create'
                    )}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
      />

      {plansError && (
        <div className="mb-6 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <AlertCircle className="h-5 w-5 shrink-0 text-destructive" />
          <div>
            <p className="font-medium text-destructive">Could not load subscription plans</p>
            <p className="text-muted-foreground mt-1">
              {plansErr?.message || 'The API may not expose GET /superadmin/subscription-plans yet.'}
            </p>
          </div>
        </div>
      )}

      {plansLoading ? (
        <div className="flex justify-center py-16 text-muted-foreground">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      ) : plans.length === 0 && !plansError ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-muted-foreground mb-8">
          <CreditCard className="h-10 w-10 mx-auto mb-3 opacity-50" />
          <p>No plans returned from the API.</p>
          <p className="text-sm mt-2">Create a plan or verify backend routes.</p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 mb-8">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="bg-card border rounded-lg p-6 hover:shadow-lg transition-shadow"
              data-testid={`plan-card-${plan.id}`}
            >
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="text-2xl font-bold">{plan.name}</h3>
                  <p className="text-3xl font-bold text-primary mt-2">
                    {formatCurrency(plan.price)}
                    <span className="text-sm font-normal text-muted-foreground">/month</span>
                  </p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => openEdit(plan)} title="Edit plan">
                  <Pencil className="h-4 w-4" />
                </Button>
              </div>

              <div className="space-y-2 mb-6">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Max Students</span>
                  <span className="font-medium">
                    {plan.maxStudents === -1 || plan.maxStudents == null ? 'Unlimited' : plan.maxStudents}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Max Staff</span>
                  <span className="font-medium">
                    {plan.maxStaff === -1 || plan.maxStaff == null ? 'Unlimited' : plan.maxStaff}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Duration</span>
                  <span className="font-medium">{plan.duration} days</span>
                </div>
              </div>

              {plan.features.length > 0 && (
                <div className="border-t pt-4 mb-4">
                  <p className="text-sm font-medium mb-2">Features</p>
                  <ul className="space-y-1">
                    {plan.features.map((feature, idx) => (
                      <li key={idx} className="flex items-center gap-2 text-sm">
                        <div className="h-1.5 w-1.5 rounded-full bg-primary" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {plan.activeSchools != null && (
                <div className="border-t pt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Active Schools</span>
                    <Badge>{plan.activeSchools}</Badge>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="mt-8 bg-card border rounded-lg p-6">
        <h3 className="text-lg font-semibold mb-4">Schools &amp; subscription (from schools API)</h3>
        {schoolsLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>School</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Subscription ends</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {schoolsSorted.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                    No schools registered yet.
                  </TableCell>
                </TableRow>
              ) : (
                schoolsSorted.map((school) => {
                  const sid = school?.id ?? school?.Id;
                  const endRaw = pick(school, ['subscriptionEnd', 'SubscriptionEnd']);
                  const active = Boolean(pick(school, ['isActive', 'IsActive']));
                  return (
                    <TableRow key={sid}>
                      <TableCell className="font-medium">{pick(school, ['name', 'Name'])}</TableCell>
                      <TableCell>{pick(school, ['subscriptionName', 'SubscriptionName']) ?? '—'}</TableCell>
                      <TableCell>{endRaw ? formatDate(endRaw) : '—'}</TableCell>
                      <TableCell>
                        <Badge variant={active ? 'default' : 'secondary'}>
                          {active ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        )}
      </div>
    </AppLayout>
  );
};

export default SuperAdminSubscriptionsPage;
