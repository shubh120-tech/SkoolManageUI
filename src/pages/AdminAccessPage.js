import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { accessApi } from '../lib/api';
import { PERMISSION_CATEGORIES } from '../lib/permissions';
import { getApiErrorMessage } from '../lib/utils';
import { toast } from 'sonner';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import { Checkbox } from '../components/ui/checkbox';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '../components/ui/tabs';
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
import { ScrollArea } from '../components/ui/scroll-area';
import { Loader2, Shield, Users, Plus, Save } from 'lucide-react';

const SYSTEM_ROLE_NAMES = new Set(['SchoolAdmin', 'Teacher', 'Staff', 'Student', 'SuperAdmin']);
const DISALLOWED_ASSIGN_SYSTEM_ROLES = new Set(['SuperAdmin', 'SchoolAdmin', 'Student']);
const DISALLOWED_LIST_SYSTEM_ROLES = new Set(['SuperAdmin']);

function normalizeApiData(res) {
  if (!res) return null;
  return res?.data ?? res?.Data ?? res;
}

function safeString(v) {
  return v == null ? '' : String(v);
}

function isSystemRole(role) {
  const name = safeString(role?.name ?? role?.Name).trim();
  const isSystem = role?.isSystem ?? role?.IsSystem;
  return Boolean(isSystem) || SYSTEM_ROLE_NAMES.has(name);
}

function roleDisplayName(role) {
  return safeString(role?.name ?? role?.Name);
}

function roleId(role) {
  return safeString(role?.id ?? role?.Id);
}

function categoryKeyList() {
  const out = [];
  for (const cat of PERMISSION_CATEGORIES) {
    for (const p of cat.permissions || []) {
      if (p != null && p.value != null) out.push(p.value);
    }
  }
  return out;
}

export default function AdminAccessPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = React.useState('roles');

  const [roleSearch, setRoleSearch] = React.useState('');
  const [selectedRoleId, setSelectedRoleId] = React.useState('');
  const [localRolePerms, setLocalRolePerms] = React.useState([]);
  const [rolePermsDirty, setRolePermsDirty] = React.useState(false);

  const [createRoleOpen, setCreateRoleOpen] = React.useState(false);
  const [newRoleName, setNewRoleName] = React.useState('');
  const [newRoleDesc, setNewRoleDesc] = React.useState('');

  const { data: rolesRes, isLoading: rolesLoading } = useQuery({
    queryKey: ['access-roles'],
    queryFn: () => accessApi.getRoles(),
  });
  const roles = React.useMemo(() => {
    const raw = normalizeApiData(rolesRes);
    return Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
  }, [rolesRes]);

  React.useEffect(() => {
    if (!selectedRoleId && roles.length > 0) {
      const firstCustom = roles.find((r) => !isSystemRole(r));
      setSelectedRoleId(roleId(firstCustom ?? roles[0]));
    }
  }, [roles, selectedRoleId]);

  const selectedRole = React.useMemo(
    () => roles.find((r) => roleId(r) === selectedRoleId) || null,
    [roles, selectedRoleId]
  );

  const { data: catalogRes } = useQuery({
    queryKey: ['access-permissions-catalog'],
    queryFn: () => accessApi.getPermissionsCatalog(),
  });
  const catalog = React.useMemo(() => {
    const raw = normalizeApiData(catalogRes);
    return Array.isArray(raw) ? raw : [];
  }, [catalogRes]);
  const catalogSet = React.useMemo(() => new Set(catalog.map((p) => p.name ?? p.Name)), [catalog]);

  const {
    data: rolePermsRes,
    isLoading: rolePermsLoading,
    isError: rolePermsError,
  } = useQuery({
    queryKey: ['access-role-permissions', selectedRoleId],
    queryFn: () => accessApi.getRolePermissions(selectedRoleId),
    enabled: !!selectedRoleId,
    retry: false,
  });
  const savedRolePerms = React.useMemo(() => {
    if (rolePermsError) return [];
    const raw = normalizeApiData(rolePermsRes);
    if (Array.isArray(raw)) return raw;
    if (raw && Array.isArray(raw.permissions)) return raw.permissions;
    return [];
  }, [rolePermsRes, rolePermsError]);
  const currentRolePerms = rolePermsDirty ? localRolePerms : savedRolePerms;

  const filteredRoles = React.useMemo(() => {
    const term = roleSearch.trim().toLowerCase();
    const base = roles.filter((r) => {
      if (!isSystemRole(r)) return true;
      const name = roleDisplayName(r).trim();
      return !DISALLOWED_LIST_SYSTEM_ROLES.has(name);
    });
    if (!term) return base;
    return base.filter((r) => roleDisplayName(r).toLowerCase().includes(term));
  }, [roles, roleSearch]);

  const createRoleMutation = useMutation({
    mutationFn: (payload) => accessApi.createRole(payload),
    onSuccess: (res) => {
      if (res?.success ?? res?.Success) {
        toast.success('Role created');
        queryClient.invalidateQueries({ queryKey: ['access-roles'] });
        setCreateRoleOpen(false);
        setNewRoleName('');
        setNewRoleDesc('');
      } else {
        toast.error(getApiErrorMessage(res || {}, 'Failed to create role'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? getApiErrorMessage(msg, 'Failed to create role')
          : 'Failed to create role'
      );
    },
  });

  const updateRolePermsMutation = useMutation({
    mutationFn: ({ roleId, permissions }) =>
      accessApi.updateRolePermissions(roleId, permissions),
    onSuccess: (res) => {
      if (res?.success ?? res?.Success) {
        toast.success('Role permissions saved');
        queryClient.invalidateQueries({
          queryKey: ['access-role-permissions', selectedRoleId],
        });
        setRolePermsDirty(false);
        setLocalRolePerms([]);
      } else {
        toast.error(getApiErrorMessage(res || {}, 'Failed to save'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? getApiErrorMessage(msg, 'Failed to save')
          : 'Failed to save'
      );
    },
  });

  const canEditSelectedRole = selectedRole && !isSystemRole(selectedRole);

  const toggleRolePermission = (perm, checked) => {
    if (!canEditSelectedRole) return;
    if (!catalogSet.has(perm)) return;
    setLocalRolePerms((prev) => {
      const base = rolePermsDirty ? prev : savedRolePerms;
      const set = new Set(base);
      if (checked) set.add(perm);
      else set.delete(perm);
      return Array.from(set).sort();
    });
    setRolePermsDirty(true);
  };

  const handleSaveRolePerms = () => {
    if (!selectedRoleId || !canEditSelectedRole) return;
    updateRolePermsMutation.mutate({
      roleId: selectedRoleId,
      permissions: currentRolePerms,
    });
  };

  // Users tab
  const { data: staffUsersRes, isLoading: staffUsersLoading } = useQuery({
    queryKey: ['access-staff-users'],
    queryFn: () => accessApi.getStaffUsers({ showInactive: false }),
    enabled: tab === 'users',
  });
  const staffUsers = React.useMemo(() => {
    const raw = normalizeApiData(staffUsersRes);
    return Array.isArray(raw) ? raw : [];
  }, [staffUsersRes]);

  const assignRoleMutation = useMutation({
    mutationFn: ({ staffId, roleId }) => accessApi.assignStaffRole(staffId, roleId),
    onSuccess: (res) => {
      if (res?.success ?? res?.Success) {
        toast.success('Role assigned');
        queryClient.invalidateQueries({ queryKey: ['access-staff-users'] });
      } else {
        toast.error(getApiErrorMessage(res || {}, 'Failed to assign role'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? getApiErrorMessage(msg, 'Failed to assign role')
          : 'Failed to assign role'
      );
    },
  });

  const roleOptions = React.useMemo(() => {
    // Prefer custom roles first, then system roles
    const sorted = [...roles].sort((a, b) => {
      const sa = isSystemRole(a) ? 1 : 0;
      const sb = isSystemRole(b) ? 1 : 0;
      if (sa !== sb) return sa - sb;
      return roleDisplayName(a).localeCompare(roleDisplayName(b));
    });
    return sorted
      .filter((r) => roleId(r))
      .filter((r) => {
        const name = roleDisplayName(r).trim();
        const sys = isSystemRole(r);
        if (!sys) return true; // custom roles are OK
        // Hide dangerous system roles from SchoolAdmin role assignment UI.
        return !DISALLOWED_ASSIGN_SYSTEM_ROLES.has(name);
      });
  }, [roles]);

  const knownPermissions = React.useMemo(() => new Set(categoryKeyList()), []);

  return (
    <AppLayout>
      <div className="p-6">
        <PageHeader
          title="User Access"
          description="ERP-style access control: assign roles to staff and edit permissions on custom roles. System roles are locked to prevent accidental over-permissioning."
        />

        <Tabs value={tab} onValueChange={setTab} className="mt-4">
          <TabsList>
            <TabsTrigger value="roles">
              <Shield className="h-4 w-4 mr-2" />
              Roles
            </TabsTrigger>
            <TabsTrigger value="users">
              <Users className="h-4 w-4 mr-2" />
              Users
            </TabsTrigger>
          </TabsList>

          <TabsContent value="roles" className="mt-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-4 border rounded-lg p-4">
                <div className="flex items-center gap-2">
                  <Input
                    placeholder="Search roles..."
                    value={roleSearch}
                    onChange={(e) => setRoleSearch(e.target.value)}
                  />
                  <Button
                    variant="outline"
                    onClick={() => setCreateRoleOpen(true)}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    New
                  </Button>
                </div>
                <div className="mt-3 space-y-1">
                  {rolesLoading ? (
                    <div className="text-sm text-muted-foreground flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading roles...
                    </div>
                  ) : filteredRoles.length === 0 ? (
                    <div className="text-sm text-muted-foreground">
                      No roles found.
                    </div>
                  ) : (
                    filteredRoles.map((r) => {
                      const id = roleId(r);
                      const active = id === selectedRoleId;
                      const sys = isSystemRole(r);
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            if (rolePermsDirty) {
                              const ok = window.confirm(
                                'You have unsaved permission changes. Discard and switch role?'
                              );
                              if (!ok) return;
                            }
                            setSelectedRoleId(id);
                            setRolePermsDirty(false);
                            setLocalRolePerms([]);
                          }}
                          className={[
                            'w-full flex items-center justify-between rounded-md px-3 py-2 text-left',
                            active
                              ? 'bg-primary text-primary-foreground'
                              : 'hover:bg-muted',
                          ].join(' ')}
                        >
                          <div className="min-w-0">
                            <div className="font-medium truncate">
                              {roleDisplayName(r)}
                            </div>
                            {r.description || r.Description ? (
                              <div className="text-xs opacity-80 truncate">
                                {safeString(r.description ?? r.Description)}
                              </div>
                            ) : null}
                          </div>
                          <Badge variant={sys ? 'secondary' : 'default'}>
                            {sys ? 'System' : 'Custom'}
                          </Badge>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="lg:col-span-8 border rounded-lg p-4">
                {!selectedRole ? (
                  <div className="text-sm text-muted-foreground">
                    Select a role to edit permissions.
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-lg font-semibold truncate">
                          {roleDisplayName(selectedRole)}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {isSystemRole(selectedRole)
                            ? 'System role (locked). Create a custom role for extra access.'
                            : 'Custom role (editable).'}
                        </div>
                      </div>
                      <Button
                        onClick={handleSaveRolePerms}
                        disabled={
                          !canEditSelectedRole ||
                          !rolePermsDirty ||
                          updateRolePermsMutation.isPending
                        }
                      >
                        {updateRolePermsMutation.isPending ? (
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4 mr-2" />
                        )}
                        Save
                      </Button>
                    </div>

                    <div className="mt-4">
                      {rolePermsLoading ? (
                        <div className="text-sm text-muted-foreground flex items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Loading permissions...
                        </div>
                      ) : (
                        <ScrollArea className="h-[520px] pr-3">
                          <div className="space-y-6">
                            {PERMISSION_CATEGORIES.map((cat) => (
                              <div key={cat.id}>
                                <div className="font-semibold mb-2">
                                  {cat.label}
                                </div>
                                <div className="space-y-2">
                                  {(cat.permissions || []).map((p) => {
                                    if (p.kind === 'section') {
                                      return (
                                        <div
                                          key={p.id}
                                          className="text-sm font-semibold text-foreground pt-3 first:pt-0 border-t first:border-t-0 border-border mt-1 first:mt-0"
                                        >
                                          {p.label}
                                        </div>
                                      );
                                    }
                                    if (p.kind === 'info') {
                                      return (
                                        <p
                                          key={p.id}
                                          className="text-xs text-muted-foreground leading-relaxed py-1 pl-0.5"
                                        >
                                          {p.text}
                                        </p>
                                      );
                                    }
                                    const value = p.value;
                                    if (value == null) return null;
                                    const label = p.label ?? value;
                                    const checked = currentRolePerms.includes(value);
                                    const disabled =
                                      !canEditSelectedRole ||
                                      !catalogSet.has(value);
                                    return (
                                      <label
                                        key={value}
                                        className={[
                                          'flex items-start gap-3 rounded-md border p-3',
                                          disabled
                                            ? 'opacity-60'
                                            : 'hover:bg-muted/50',
                                        ].join(' ')}
                                      >
                                        <Checkbox
                                          checked={checked}
                                          disabled={disabled}
                                          onCheckedChange={(c) =>
                                            toggleRolePermission(
                                              value,
                                              Boolean(c)
                                            )
                                          }
                                        />
                                        <div className="min-w-0">
                                          <div className="font-medium break-words">
                                            {label}
                                          </div>
                                          <div className="text-xs text-muted-foreground break-words">
                                            {value}
                                            {!knownPermissions.has(value) ? (
                                              <span className="ml-2">
                                                (unlisted in UI categories)
                                              </span>
                                            ) : null}
                                            {!catalogSet.has(value) ? (
                                              <span className="ml-2">
                                                (not in backend catalog)
                                              </span>
                                            ) : null}
                                          </div>
                                        </div>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </ScrollArea>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="users" className="mt-4">
            <div className="border rounded-lg p-4">
              {staffUsersLoading ? (
                <div className="text-sm text-muted-foreground flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading users...
                </div>
              ) : staffUsers.length === 0 ? (
                <div className="text-sm text-muted-foreground">
                  No staff found.
                </div>
              ) : (
                <div className="space-y-3">
                  {staffUsers.map((u) => {
                    const staffId = safeString(u.staffId ?? u.StaffId);
                    const fullName = safeString(u.fullName ?? u.FullName);
                    const email = safeString(u.email ?? u.Email);
                    const roleName = safeString(u.roleName ?? u.RoleName);
                    const roleIdValue = safeString(u.roleId ?? u.RoleId);
                    const isTeaching = Boolean(u.isTeaching ?? u.IsTeaching);
                    const linked = !!(u.userId ?? u.UserId);
                    return (
                      <div
                        key={staffId}
                        className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-md border p-3"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{fullName}</div>
                          <div className="text-sm text-muted-foreground truncate">
                            {email || 'No email'}
                            {isTeaching ? ' • Teacher' : ' • Staff'}
                            {!linked ? ' • No login linked' : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <Select
                            value={roleIdValue || ''}
                            onValueChange={(v) => {
                              if (!staffId || !v) return;
                              assignRoleMutation.mutate({ staffId, roleId: v });
                            }}
                            disabled={!linked || assignRoleMutation.isPending}
                          >
                            <SelectTrigger className="w-[220px]">
                              <SelectValue
                                placeholder={
                                  linked ? 'Select role' : 'No login user'
                                }
                              />
                            </SelectTrigger>
                            <SelectContent>
                              {roleOptions.map((r) => (
                                <SelectItem key={roleId(r)} value={roleId(r)}>
                                  {roleDisplayName(r)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {roleName ? <Badge variant="secondary">{roleName}</Badge> : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>

        <Dialog open={createRoleOpen} onOpenChange={setCreateRoleOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create role</DialogTitle>
              <DialogDescription>
                Create a custom role (recommended). System roles like Teacher/Staff
                are locked so you don’t accidentally give extra permissions.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <div className="text-sm font-medium mb-1">Role name</div>
                <Input
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="e.g. Accountant"
                />
              </div>
              <div>
                <div className="text-sm font-medium mb-1">Description</div>
                <Input
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  placeholder="Optional"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setCreateRoleOpen(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={() =>
                  createRoleMutation.mutate({
                    name: newRoleName.trim(),
                    description: newRoleDesc.trim() || undefined,
                  })
                }
                disabled={createRoleMutation.isPending || !newRoleName.trim()}
              >
                {createRoleMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : null}
                Create
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AppLayout>
  );
}

