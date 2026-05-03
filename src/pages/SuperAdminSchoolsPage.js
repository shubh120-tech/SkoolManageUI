import React, { useEffect, useMemo, useState } from 'react';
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
import { superAdminApi } from '../lib/api';
import { toast } from 'sonner';
import { Plus, Trash2, Loader2, Building2, Search, Eye, Power, PowerOff, Pencil, CircleDollarSign, SlidersHorizontal } from 'lucide-react';
import { formatCurrency, formatDate, getApiErrorMessage } from '../lib/utils';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { Switch } from '../components/ui/switch';
import { buildSchoolFeatureCatalogFromApi } from '../lib/schoolFeatures';

function schoolId(s) {
  return s?.id ?? s?.Id;
}

function pick(s, keys) {
  for (const k of keys) {
    const v = s?.[k];
    if (v != null && v !== '') return v;
  }
  return undefined;
}

const SuperAdminSchoolsPage = () => {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [detailSchool, setDetailSchool] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showDeletedSchools, setShowDeletedSchools] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [subscriptionOpen, setSubscriptionOpen] = useState(false);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const [featureSchoolId, setFeatureSchoolId] = useState(null);
  const [featureDraft, setFeatureDraft] = useState({});
  const [selectedSchoolId, setSelectedSchoolId] = useState(null);
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    adminName: '',
    adminEmail: '',
    adminPassword: '',
    adminMobile: '',
    addressLine: '',
    subscriptionPlanId: '',
    subscriptionStartDate: '',
    subscriptionEndDate: '',
    autoRenew: false,
  });
  const [editData, setEditData] = useState({
    code: '',
    name: '',
    adminName: '',
    adminEmail: '',
    contactPhone: '',
    addressLine: '',
  });
  const [subscriptionData, setSubscriptionData] = useState({
    subscriptionPlanId: '',
    startDate: '',
    endDate: '',
    autoRenew: false,
  });

  const canActivate = hasPermission('SuperAdmin.ActivateSchool');
  const canDeactivate = hasPermission('SuperAdmin.DeactivateSchool');
  const canSoftDelete = hasPermission('SuperAdmin.SoftDeleteSchool');
  const canManageFeatures = hasPermission('SuperAdmin.RegisterSchool');

  const { data: schoolsData = [], isLoading } = useQuery({
    queryKey: ['superadmin-schools'],
    queryFn: async () => {
      const res = await superAdminApi.getSchools();
      const payload = res?.data ?? res?.Data ?? res;
      const list = payload?.items ?? payload?.Items ?? payload;
      return Array.isArray(list) ? list : [];
    },
  });

  const schools = Array.isArray(schoolsData) ? schoolsData : [];
  const { data: plansData = [] } = useQuery({
    queryKey: ['superadmin-subscription-plans'],
    queryFn: async () => {
      const res = await superAdminApi.getSubscriptionPlans();
      const payload = res?.data ?? res?.Data ?? res;
      const list = payload?.items ?? payload?.Items ?? payload;
      return Array.isArray(list) ? list : [];
    },
  });
  const subscriptionPlans = Array.isArray(plansData) ? plansData : [];

  const registerMutation = useMutation({
    mutationFn: superAdminApi.registerSchool,
    onSuccess: (response) => {
      const ok = response?.success ?? response?.Success;
      if (ok) {
        toast.success(response.message || 'School registered successfully');
        setDialogOpen(false);
        resetForm();
        queryClient.invalidateQueries({ queryKey: ['superadmin-schools'] });
      } else {
        toast.error(getApiErrorMessage(response, 'Registration failed'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Failed to register school') : 'Failed to register school');
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, action }) => {
      if (action === 'activate') return superAdminApi.activateSchool(id);
      if (action === 'deactivate') return superAdminApi.deactivateSchool(id);
      throw new Error('Unknown action');
    },
    onSuccess: (response) => {
      const ok = response?.success ?? response?.Success;
      if (ok) {
        toast.success(response.message || 'Success');
        queryClient.invalidateQueries({ queryKey: ['superadmin-schools'] });
      } else {
        toast.error(getApiErrorMessage(response, 'Request failed'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Request failed') : 'Request failed');
    },
  });
  const updateSchoolMutation = useMutation({
    mutationFn: ({ id, payload }) => superAdminApi.updateSchool(id, payload),
    onSuccess: (response) => {
      const ok = response?.success ?? response?.Success;
      if (ok) {
        toast.success(response.message || 'School updated');
        setEditOpen(false);
        queryClient.invalidateQueries({ queryKey: ['superadmin-schools'] });
      } else {
        toast.error(getApiErrorMessage(response, 'Could not update school'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Could not update school') : 'Could not update school');
    },
  });
  const assignSubscriptionMutation = useMutation({
    mutationFn: ({ schoolId, payload }) => superAdminApi.assignSubscription(schoolId, payload),
    onSuccess: (response) => {
      const ok = response?.success ?? response?.Success;
      if (ok) {
        toast.success(response.message || 'Subscription assigned');
        setSubscriptionOpen(false);
        queryClient.invalidateQueries({ queryKey: ['superadmin-schools'] });
      } else {
        toast.error(getApiErrorMessage(response, 'Could not assign subscription'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Could not assign subscription') : 'Could not assign subscription');
    },
  });

  const { data: featuresPayload, isLoading: featuresLoading, isSuccess: featuresSuccess } = useQuery({
    queryKey: ['superadmin-school-features', featureSchoolId],
    queryFn: async () => superAdminApi.getSchoolFeatures(featureSchoolId),
    enabled: Boolean(featuresOpen && featureSchoolId),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (!featuresOpen || !featuresSuccess || !featuresPayload) return;
    const items = buildSchoolFeatureCatalogFromApi(featuresPayload);
    if (items.length === 0) return;
    const d = {};
    for (const i of items) {
      if (i.key) d[i.key] = Boolean(i.isEnabled);
    }
    setFeatureDraft(d);
  }, [featuresOpen, featureSchoolId, featuresSuccess, featuresPayload]);

  const saveFeaturesMutation = useMutation({
    mutationFn: ({ id, features }) => superAdminApi.updateSchoolFeatures(id, { features }),
    onSuccess: (response) => {
      const ok = response?.success ?? response?.Success;
      if (ok) {
        toast.success(response.message || 'Features updated');
        setFeaturesOpen(false);
        setFeatureSchoolId(null);
        queryClient.invalidateQueries({ queryKey: ['superadmin-school-features'] });
      } else {
        toast.error(getApiErrorMessage(response, 'Could not update features'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Could not update features') : 'Could not update features');
    },
  });

  const resetForm = () => {
    setFormData({
      code: '',
      name: '',
      adminName: '',
      adminEmail: '',
      adminPassword: '',
      adminMobile: '',
      addressLine: '',
      subscriptionPlanId: '',
      subscriptionStartDate: '',
      subscriptionEndDate: '',
      autoRenew: false,
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    registerMutation.mutate({
      code: formData.code,
      name: formData.name,
      adminName: formData.adminName,
      adminEmail: formData.adminEmail,
      adminPassword: formData.adminPassword,
      adminMobile: formData.adminMobile,
      addressLine: formData.addressLine,
      subscriptionPlanId: formData.subscriptionPlanId,
      subscriptionStartDate: formData.subscriptionStartDate ? new Date(formData.subscriptionStartDate).toISOString() : null,
      subscriptionEndDate: formData.subscriptionEndDate ? new Date(formData.subscriptionEndDate).toISOString() : null,
      autoRenew: formData.autoRenew,
    });
  };

  const openDeleteConfirm = (id) => {
    setPendingDeleteId(id);
    setConfirmOpen(true);
  };

  const runSoftDelete = async () => {
    if (!pendingDeleteId) return;
    setConfirmLoading(true);
    try {
      const res = await superAdminApi.softDeleteSchool(pendingDeleteId);
      const ok = res?.success ?? res?.Success;
      if (ok) {
        toast.success(res.message || 'School removed');
        queryClient.invalidateQueries({ queryKey: ['superadmin-schools'] });
        setConfirmOpen(false);
        setPendingDeleteId(null);
        setDetailOpen(false);
        setDetailSchool(null);
      } else {
        toast.error(getApiErrorMessage(res, 'Could not remove school'));
      }
    } catch (e) {
      toast.error('Could not remove school');
    } finally {
      setConfirmLoading(false);
    }
  };

  const filteredSchools = schools.filter((school) => {
    const isSoftDeleted = Boolean(pick(school, ['isSoftDeleted', 'IsSoftDeleted']));
    if (!showDeletedSchools && isSoftDeleted) return false;
    const name = String(pick(school, ['name', 'Name']) ?? '').toLowerCase();
    const code = String(pick(school, ['code', 'Code', 'schoolCode', 'SchoolCode']) ?? '').toLowerCase();
    const addr = String(pick(school, ['addressLine', 'AddressLine']) ?? '').toLowerCase();
    const q = searchTerm.toLowerCase();
    return name.includes(q) || code.includes(q) || addr.includes(q);
  });
  const selectedSchool = useMemo(
    () => schools.find((s) => schoolId(s) === selectedSchoolId) ?? null,
    [schools, selectedSchoolId]
  );

  const openEdit = (school) => {
    setSelectedSchoolId(schoolId(school));
    setEditData({
      code: pick(school, ['code', 'Code', 'schoolCode', 'SchoolCode']) ?? '',
      name: pick(school, ['name', 'Name']) ?? '',
      adminName: pick(school, ['adminName', 'AdminName']) ?? '',
      adminEmail: pick(school, ['email', 'Email', 'adminEmail', 'AdminEmail']) ?? '',
      contactPhone: pick(school, ['contactPhone', 'ContactPhone']) ?? '',
      addressLine: pick(school, ['addressLine', 'AddressLine']) ?? '',
    });
    setEditOpen(true);
  };

  const openSubscription = (school) => {
    const now = new Date();
    const start = now.toISOString().slice(0, 10);
    const end = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    setSelectedSchoolId(schoolId(school));
    setSubscriptionData({
      subscriptionPlanId: '',
      startDate: start,
      endDate: end,
      autoRenew: false,
    });
    setSubscriptionOpen(true);
  };

  const openSchoolFeatures = (school) => {
    setFeatureSchoolId(schoolId(school));
    setFeatureDraft({});
    setFeaturesOpen(true);
  };

  const featureItems = useMemo(() => {
    if (!featuresPayload) return [];
    return buildSchoolFeatureCatalogFromApi(featuresPayload);
  }, [featuresPayload]);

  const renderSchoolDetails = (school) => {
    const id = schoolId(school);
    const endRaw = pick(school, ['subscriptionEnd', 'SubscriptionEnd']);
    const isSoftDeleted = Boolean(pick(school, ['isSoftDeleted', 'IsSoftDeleted']));
    const active = Boolean(pick(school, ['isActive', 'IsActive'])) && !isSoftDeleted;
    const email = pick(school, ['email', 'Email', 'adminEmail', 'AdminEmail']);

    return (
      <div className="space-y-3 text-sm">
        <div>
          <p className="text-muted-foreground text-xs">School</p>
          <p className="font-medium">{pick(school, ['name', 'Name'])}</p>
          <p className="text-xs font-mono text-muted-foreground">{pick(school, ['code', 'Code', 'schoolCode', 'SchoolCode'])}</p>
        </div>
        <div>
          <p className="text-muted-foreground text-xs">Admin</p>
          <p>{pick(school, ['adminName', 'AdminName']) ?? '—'}</p>
          <p className="text-xs">{email ?? '—'}</p>
          <p className="text-xs text-muted-foreground">{pick(school, ['contactPhone', 'ContactPhone']) ?? '—'}</p>
        </div>
        <div>
          <p className="text-muted-foreground text-xs">Address</p>
          <p>{pick(school, ['addressLine', 'AddressLine']) ?? '—'}</p>
        </div>
        <div>
          <p className="text-muted-foreground text-xs">Subscription</p>
          <p>{pick(school, ['subscriptionName', 'SubscriptionName']) ?? '—'}</p>
          <p className="text-xs">{endRaw ? formatDate(endRaw) : '—'}</p>
        </div>
        <div>
          <p className="text-muted-foreground text-xs">Registered</p>
          <p>{pick(school, ['createdAt', 'CreatedAt']) ? formatDate(pick(school, ['createdAt', 'CreatedAt'])) : '—'}</p>
        </div>
        <div>
          <p className="text-muted-foreground text-xs">Due amount</p>
          <p>{formatCurrency(Number(pick(school, ['dueAmount', 'DueAmount']) ?? 0))}</p>
        </div>
        <div className="flex flex-wrap gap-2 pt-2">
          {isSoftDeleted && (
            <Badge variant="destructive">Deleted school (inactive)</Badge>
          )}
          <Button size="sm" variant="outline" onClick={() => openEdit(school)}>
            <Pencil className="h-4 w-4 mr-1" />
            Edit
          </Button>
          <Button size="sm" variant="outline" onClick={() => openSubscription(school)}>
            <CircleDollarSign className="h-4 w-4 mr-1" />
            Assign/Upgrade Plan
          </Button>
          {canManageFeatures && (
            <Button size="sm" variant="outline" onClick={() => openSchoolFeatures(school)}>
              <SlidersHorizontal className="h-4 w-4 mr-1" />
              Features
            </Button>
          )}
          {!active && canActivate && (
            <Button
              size="sm"
              variant="outline"
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate({ id, action: 'activate' })}
            >
              <Power className="h-4 w-4 mr-1" />
              Activate
            </Button>
          )}
          {active && canDeactivate && (
            <Button
              size="sm"
              variant="outline"
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate({ id, action: 'deactivate' })}
            >
              <PowerOff className="h-4 w-4 mr-1" />
              Deactivate
            </Button>
          )}
          {canSoftDelete && (
            <Button
              size="sm"
              variant="destructive"
              disabled={statusMutation.isPending}
              onClick={() => {
                setDetailOpen(false);
                openDeleteConfirm(id);
              }}
            >
              <Trash2 className="h-4 w-4 mr-1" />
              Remove
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <AppLayout>
      <PageHeader
        title="Schools Management"
        description="Register and manage schools on the platform"
        action={
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={resetForm} data-testid="register-school-btn">
                <Plus className="h-4 w-4 mr-2" />
                Register School
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Register School</DialogTitle>
                <DialogDescription>
                  Register a new school (code, name, admin email &amp; password)
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit}>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="code">School Code *</Label>
                    <Input
                      id="code"
                      placeholder="e.g., DPS-001"
                      value={formData.code}
                      onChange={(e) =>
                        setFormData({ ...formData, code: e.target.value })
                      }
                      required
                      data-testid="school-code-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="name">School Name *</Label>
                    <Input
                      id="name"
                      placeholder="e.g., Delhi Public School"
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                      required
                      data-testid="school-name-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="adminName">Admin Name *</Label>
                    <Input
                      id="adminName"
                      placeholder="Principal / Admin name"
                      value={formData.adminName}
                      onChange={(e) =>
                        setFormData({ ...formData, adminName: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="adminEmail">Admin Email *</Label>
                    <Input
                      id="adminEmail"
                      type="email"
                      placeholder="admin@school.edu"
                      value={formData.adminEmail}
                      onChange={(e) =>
                        setFormData({ ...formData, adminEmail: e.target.value })
                      }
                      required
                      data-testid="school-email-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="adminMobile">Admin Mobile</Label>
                    <Input
                      id="adminMobile"
                      placeholder="+91-9876543210"
                      value={formData.adminMobile}
                      onChange={(e) =>
                        setFormData({ ...formData, adminMobile: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="addressLine">Address</Label>
                    <Input
                      id="addressLine"
                      placeholder="School address"
                      value={formData.addressLine}
                      onChange={(e) =>
                        setFormData({ ...formData, addressLine: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="register-subscription-plan">Subscription Plan *</Label>
                    <select
                      id="register-subscription-plan"
                      className="w-full border rounded-md h-10 px-3 bg-background"
                      value={formData.subscriptionPlanId}
                      onChange={(e) => setFormData({ ...formData, subscriptionPlanId: e.target.value })}
                      required
                    >
                      <option value="">Select a plan</option>
                      {subscriptionPlans.map((p) => {
                        const id = pick(p, ['id', 'Id']);
                        const name = pick(p, ['name', 'Name']);
                        const price = pick(p, ['pricePerMonth', 'PricePerMonth', 'price', 'Price']);
                        return (
                          <option key={id} value={id}>
                            {name} {price != null ? `(₹${price}/month)` : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="register-subscription-start">Subscription Start *</Label>
                      <Input
                        id="register-subscription-start"
                        type="date"
                        value={formData.subscriptionStartDate}
                        onChange={(e) => setFormData({ ...formData, subscriptionStartDate: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="register-subscription-end">Subscription End *</Label>
                      <Input
                        id="register-subscription-end"
                        type="date"
                        value={formData.subscriptionEndDate}
                        onChange={(e) => setFormData({ ...formData, subscriptionEndDate: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={formData.autoRenew}
                      onChange={(e) => setFormData({ ...formData, autoRenew: e.target.checked })}
                    />
                    Auto renew
                  </label>
                  <div className="space-y-2">
                    <Label htmlFor="adminPassword">Admin Password *</Label>
                    <Input
                      id="adminPassword"
                      type="password"
                      placeholder="••••••••"
                      value={formData.adminPassword}
                      onChange={(e) =>
                        setFormData({ ...formData, adminPassword: e.target.value })
                      }
                      required
                      data-testid="school-password-input"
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
                    disabled={registerMutation.isPending}
                    data-testid="school-submit-btn"
                  >
                    {registerMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Registering...
                      </>
                    ) : (
                      'Register'
                    )}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
      />

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>School details</DialogTitle>
            <DialogDescription>View information and change status.</DialogDescription>
          </DialogHeader>
          {detailSchool ? renderSchoolDetails(detailSchool) : null}
        </DialogContent>
      </Dialog>
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit school details</DialogTitle>
            <DialogDescription>Update school profile information.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!selectedSchoolId) return;
              updateSchoolMutation.mutate({
                id: selectedSchoolId,
                payload: {
                  code: editData.code,
                  name: editData.name,
                  adminName: editData.adminName,
                  adminEmail: editData.adminEmail,
                  contactPhone: editData.contactPhone,
                  addressLine: editData.addressLine,
                },
              });
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="edit-code">School Code *</Label>
              <Input id="edit-code" value={editData.code} onChange={(e) => setEditData({ ...editData, code: e.target.value })} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-name">School Name *</Label>
              <Input id="edit-name" value={editData.name} onChange={(e) => setEditData({ ...editData, name: e.target.value })} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-admin">Admin Name</Label>
              <Input id="edit-admin" value={editData.adminName} onChange={(e) => setEditData({ ...editData, adminName: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-admin-email">Admin Email</Label>
              <Input id="edit-admin-email" type="email" value={editData.adminEmail} onChange={(e) => setEditData({ ...editData, adminEmail: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-phone">Contact Phone</Label>
              <Input id="edit-phone" value={editData.contactPhone} onChange={(e) => setEditData({ ...editData, contactPhone: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-address">Address</Label>
              <Input id="edit-address" value={editData.addressLine} onChange={(e) => setEditData({ ...editData, addressLine: e.target.value })} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={updateSchoolMutation.isPending}>
                {updateSchoolMutation.isPending ? 'Saving...' : 'Save'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={subscriptionOpen} onOpenChange={setSubscriptionOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Assign / upgrade subscription</DialogTitle>
            <DialogDescription>{pick(selectedSchool, ['name', 'Name']) ?? 'Selected school'}</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!selectedSchoolId) return;
              assignSubscriptionMutation.mutate({
                schoolId: selectedSchoolId,
                payload: {
                  subscriptionPlanId: subscriptionData.subscriptionPlanId,
                  startDate: new Date(subscriptionData.startDate).toISOString(),
                  endDate: new Date(subscriptionData.endDate).toISOString(),
                  autoRenew: subscriptionData.autoRenew,
                },
              });
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="sub-plan">Plan *</Label>
              <select
                id="sub-plan"
                className="w-full border rounded-md h-10 px-3 bg-background"
                value={subscriptionData.subscriptionPlanId}
                onChange={(e) => setSubscriptionData({ ...subscriptionData, subscriptionPlanId: e.target.value })}
                required
              >
                <option value="">Select a plan</option>
                {subscriptionPlans.map((p) => {
                  const id = pick(p, ['id', 'Id']);
                  const name = pick(p, ['name', 'Name']);
                  const price = pick(p, ['pricePerMonth', 'PricePerMonth', 'price', 'Price']);
                  return <option key={id} value={id}>{name} {price != null ? `(₹${price}/month)` : ''}</option>;
                })}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="sub-start">Start</Label>
                <Input id="sub-start" type="date" value={subscriptionData.startDate} onChange={(e) => setSubscriptionData({ ...subscriptionData, startDate: e.target.value })} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sub-end">End</Label>
                <Input id="sub-end" type="date" value={subscriptionData.endDate} onChange={(e) => setSubscriptionData({ ...subscriptionData, endDate: e.target.value })} required />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={subscriptionData.autoRenew} onChange={(e) => setSubscriptionData({ ...subscriptionData, autoRenew: e.target.checked })} />
              Auto renew
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSubscriptionOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={assignSubscriptionMutation.isPending}>
                {assignSubscriptionMutation.isPending ? 'Assigning...' : 'Assign'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={featuresOpen}
        onOpenChange={(open) => {
          setFeaturesOpen(open);
          if (!open) setFeatureSchoolId(null);
        }}
      >
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>School features</DialogTitle>
            <DialogDescription>
              Turn capabilities on or off for this school (WhatsApp Basic / Premium, etc.).
            </DialogDescription>
          </DialogHeader>
          {featuresLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : featureItems.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">
              No features to configure. Check the API response for GET school features.
            </p>
          ) : (
            <ul className="space-y-4 py-2">
              {featureItems.map((item) => {
                const k = item.key ?? item.Key;
                const name = item.displayName ?? item.DisplayName ?? k;
                const desc = item.description ?? item.Description ?? '';
                if (!k) return null;
                return (
                  <li key={k} className="flex gap-3 items-start justify-between border rounded-md p-3">
                    <div className="min-w-0 pr-2">
                      <p className="font-medium text-sm">{name}</p>
                      {desc ? <p className="text-xs text-muted-foreground mt-1">{desc}</p> : null}
                    </div>
                    <Switch
                      checked={!!featureDraft[k]}
                      onCheckedChange={(v) => setFeatureDraft((prev) => ({ ...prev, [k]: v }))}
                      aria-label={name}
                    />
                  </li>
                );
              })}
            </ul>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setFeaturesOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={saveFeaturesMutation.isPending || !featureSchoolId || featureItems.length === 0}
              onClick={() => {
                if (!featureSchoolId) return;
                saveFeaturesMutation.mutate({ id: featureSchoolId, features: featureDraft });
              }}
            >
              {saveFeaturesMutation.isPending ? 'Saving...' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="mb-4 relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by name, school code, or address..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-10"
          data-testid="school-search-input"
        />
      </div>
      <div className="mb-4 flex items-center gap-2">
        <input
          id="show-deleted-schools"
          type="checkbox"
          checked={showDeletedSchools}
          onChange={(e) => setShowDeletedSchools(e.target.checked)}
        />
        <Label htmlFor="show-deleted-schools">Show deleted schools</Label>
      </div>

      <div className="bg-card border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>School</TableHead>
              <TableHead>Address</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Subscription</TableHead>
              <TableHead>Renews / ends</TableHead>
              <TableHead>Registered</TableHead>
              <TableHead>Due amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground mx-auto" />
                </TableCell>
              </TableRow>
            ) : filteredSchools && filteredSchools.length > 0 ? (
              filteredSchools.map((school) => {
                const id = schoolId(school);
                const endRaw = pick(school, ['subscriptionEnd', 'SubscriptionEnd']);
                const isSoftDeleted = Boolean(pick(school, ['isSoftDeleted', 'IsSoftDeleted']));
                const active = Boolean(pick(school, ['isActive', 'IsActive'])) && !isSoftDeleted;
                const email = pick(school, ['email', 'Email', 'adminEmail', 'AdminEmail']);
                return (
                  <TableRow key={id}>
                    <TableCell>
                      <div>
                        <p className="font-medium">{pick(school, ['name', 'Name'])}</p>
                        <p className="text-xs font-mono text-muted-foreground">
                          {pick(school, ['code', 'Code', 'schoolCode', 'SchoolCode'])}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <p className="text-sm">{pick(school, ['addressLine', 'AddressLine']) ?? '—'}</p>
                    </TableCell>
                    <TableCell>
                      <div>
                        <p className="text-sm font-medium">{pick(school, ['adminName', 'AdminName']) ?? '—'}</p>
                        <p className="text-xs">{email ?? '—'}</p>
                        <p className="text-xs text-muted-foreground">
                          {pick(school, ['contactPhone', 'ContactPhone']) ?? '—'}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">
                      {pick(school, ['subscriptionName', 'SubscriptionName']) ?? '—'}
                    </TableCell>
                    <TableCell className="text-sm">
                      {endRaw ? formatDate(endRaw) : '—'}
                    </TableCell>
                    <TableCell className="text-sm">
                      {pick(school, ['createdAt', 'CreatedAt']) ? formatDate(pick(school, ['createdAt', 'CreatedAt'])) : '—'}
                    </TableCell>
                    <TableCell className="text-sm">
                      {formatCurrency(Number(pick(school, ['dueAmount', 'DueAmount']) ?? 0))}
                    </TableCell>
                    <TableCell>
                      <Badge variant={isSoftDeleted ? 'secondary' : active ? 'default' : 'secondary'}>
                        {isSoftDeleted ? 'Inactive (Deleted)' : active ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1 flex-wrap">
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Edit school"
                          onClick={() => openEdit(school)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Assign or upgrade subscription"
                          onClick={() => openSubscription(school)}
                        >
                          <CircleDollarSign className="h-4 w-4 text-primary" />
                        </Button>
                        {canManageFeatures && (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="School features"
                            onClick={() => openSchoolFeatures(school)}
                          >
                            <SlidersHorizontal className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          title="View details"
                          onClick={() => {
                            setDetailSchool(school);
                            setDetailOpen(true);
                          }}
                          data-testid={`view-school-${id}`}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {!active && canActivate && (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Activate"
                            disabled={statusMutation.isPending}
                            onClick={() => statusMutation.mutate({ id, action: 'activate' })}
                          >
                            <Power className="h-4 w-4 text-green-600" />
                          </Button>
                        )}
                        {active && canDeactivate && (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Deactivate"
                            disabled={statusMutation.isPending}
                            onClick={() => statusMutation.mutate({ id, action: 'deactivate' })}
                          >
                            <PowerOff className="h-4 w-4 text-amber-600" />
                          </Button>
                        )}
                        {canSoftDelete && (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Remove school"
                            onClick={() => openDeleteConfirm(id)}
                            data-testid={`delete-school-${id}`}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-12">
                  <Building2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">
                    {searchTerm
                      ? 'No schools found matching your search.'
                      : 'No schools registered yet.'}
                  </p>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          setConfirmOpen(open);
          if (!open) setPendingDeleteId(null);
        }}
        title="Remove school"
        description="This soft-deletes the school from the platform. Continue?"
        confirmLabel="Remove"
        variant="destructive"
        loading={confirmLoading}
        onConfirm={runSoftDelete}
      />
    </AppLayout>
  );
};

export default SuperAdminSchoolsPage;
