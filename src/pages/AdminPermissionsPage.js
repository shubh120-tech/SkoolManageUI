import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { staffApi } from '../lib/api';
import {
  PERMISSION_CATEGORIES,
  getDefaultPermissionsForRole,
  PERMISSION_PRESETS,
  expandPresetPermissions,
} from '../lib/permissions';
import { getApiErrorMessage } from '../lib/utils';
import { toast } from 'sonner';
import {
  Shield,
  Loader2,
  UserCog,
  GraduationCap,
  ChevronRight,
  Save,
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Checkbox } from '../components/ui/checkbox';
import { Badge } from '../components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '../components/ui/sheet';
import { ScrollArea } from '../components/ui/scroll-area';
import { cn } from '../lib/utils';

const AdminPermissionsPage = () => {
  const queryClient = useQueryClient();
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('all'); // 'all' | 'teacher' | 'staff'
  const [localPermissions, setLocalPermissions] = useState([]);
  const [permissionsDirty, setPermissionsDirty] = useState(false);

  const { data: staffList = [], isLoading: staffLoading } = useQuery({
    queryKey: ['staff', 'permissions-page'],
    queryFn: async () => {
      const res = await staffApi.getStaff({ showInactive: false });
      if (res && (res.success === false || res.Success === false))
        throw new Error(res.message || res.Message || 'Failed to load staff');
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });

  const selectedUser = useMemo(
    () =>
      (staffList || []).find(
        (s) => String(s.id ?? s.Id ?? '') === String(selectedUserId ?? '')
      ),
    [staffList, selectedUserId]
  );

  const {
    data: permissionsResponse,
    isLoading: permissionsLoading,
    isError: permissionsLoadError,
  } = useQuery({
    queryKey: ['staff-permissions', selectedUserId],
    queryFn: async () => {
      const res = await staffApi.getStaffPermissions(selectedUserId);
      return res;
    },
    enabled: !!selectedUserId && sheetOpen,
    retry: false,
  });

  const savedPermissions = useMemo(() => {
    if (permissionsLoadError) return [];
    if (!permissionsResponse || permissionsResponse.success === false) return [];
    const raw = permissionsResponse?.data ?? permissionsResponse?.Data ?? permissionsResponse;
    if (Array.isArray(raw)) return raw;
    if (raw && typeof raw === 'object' && Array.isArray(raw.permissions))
      return raw.permissions;
    return [];
  }, [permissionsResponse, permissionsLoadError]);

  const currentPermissions = permissionsDirty ? localPermissions : savedPermissions;

  const updateMutation = useMutation({
    mutationFn: ({ userId, permissions }) =>
      staffApi.updateStaffPermissions(userId, permissions),
    onSuccess: async (response, variables) => {
      const ok = response && (response.success === true || response.Success === true);
      if (ok) {
        const requested = Array.isArray(variables?.permissions)
          ? variables.permissions.map((p) => String(p).trim()).filter(Boolean)
          : [];

        // Refetch from backend and compare to detect silently skipped permission names.
        let persisted = [];
        try {
          const refreshed = await queryClient.fetchQuery({
            queryKey: ['staff-permissions', selectedUserId],
            queryFn: async () => staffApi.getStaffPermissions(selectedUserId),
          });
          const raw = refreshed?.data ?? refreshed?.Data ?? refreshed;
          const list =
            Array.isArray(raw)
              ? raw
              : Array.isArray(raw?.permissions)
                ? raw.permissions
                : [];
          persisted = list.map((p) => String(p).trim()).filter(Boolean);
        } catch {
          // If refetch fails, still keep success behavior below.
        }

        const missing = requested.filter((p) => !persisted.includes(p));
        if (missing.length > 0) {
          const preview =
            missing.length <= 3 ? missing.join(', ') : `${missing.slice(0, 3).join(', ')} (+${missing.length - 3} more)`;
          toast.warning(`Some permissions were not saved in backend: ${preview}. Please verify permission seed/migrations.`);
        } else {
          toast.success('Permissions saved successfully');
        }

        queryClient.invalidateQueries({ queryKey: ['staff-permissions', selectedUserId] });
        setPermissionsDirty(false);
        setLocalPermissions([]);
      } else {
        toast.error(getApiErrorMessage(response || {}, 'Failed to save permissions'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? getApiErrorMessage(msg, 'Failed to save permissions')
          : 'Failed to save permissions'
      );
    },
  });

  const openUser = (user) => {
    const id = user.id ?? user.Id;
    setSelectedUserId(id != null ? String(id) : null);
    setLocalPermissions([]);
    setPermissionsDirty(false);
    setSheetOpen(true);
  };

  const applyDefaultPermissions = () => {
    const defaults = selectedUser
      ? getDefaultPermissionsForRole(roleLabel(selectedUser))
      : [];
    setLocalPermissions([...defaults]);
    setPermissionsDirty(true);
    toast.success('Default permissions applied. Click Save to update.');
  };

  const togglePermission = (value, checked) => {
    setLocalPermissions((prev) => {
      const base = permissionsDirty ? prev : savedPermissions;
      if (checked) return base.includes(value) ? base : [...base, value];
      return base.filter((p) => p !== value);
    });
    setPermissionsDirty(true);
  };

  const handleSave = () => {
    if (!selectedUserId) return;
    updateMutation.mutate({ userId: selectedUserId, permissions: currentPermissions });
  };

  const handleCloseSheet = () => {
    if (permissionsDirty) {
      const discard = window.confirm(
        'You have unsaved changes. Discard?'
      );
      if (!discard) return;
    }
    setSheetOpen(false);
    setSelectedUserId(null);
    setPermissionsDirty(false);
    setLocalPermissions([]);
  };

  const filteredStaff = useMemo(() => {
    let list = staffList || [];
    const isTeacher = (s) => s.isTeaching === true || s.isTeaching === 'true' || s.IsTeaching === true;
    if (roleFilter === 'teacher') list = list.filter(isTeacher);
    if (roleFilter === 'staff') list = list.filter((s) => !isTeacher(s));
    const term = (searchTerm || '').trim().toLowerCase();
    if (term) {
      list = list.filter((s) => {
        const name = (s.fullName ?? s.FullName ?? '').toLowerCase();
        const email = (s.email ?? s.Email ?? '').toLowerCase();
        const code = (s.staffCode ?? s.StaffCode ?? '').toLowerCase();
        return name.includes(term) || email.includes(term) || code.includes(term);
      });
    }
    return list;
  }, [staffList, roleFilter, searchTerm]);

  const roleLabel = (user) =>
    user?.isTeaching === true || user?.isTeaching === 'true' || user?.IsTeaching === true
      ? 'Teacher'
      : 'Staff';
  const defaultForSelected = selectedUser
    ? getDefaultPermissionsForRole(roleLabel(selectedUser))
    : [];

  const presetsForSelectedUser = useMemo(() => {
    if (!selectedUser) return [];
    const isTeacher =
      selectedUser.isTeaching === true ||
      selectedUser.isTeaching === 'true' ||
      selectedUser.IsTeaching === true;
    if (isTeacher) {
      return PERMISSION_PRESETS.filter((p) => p.id !== 'staff-office');
    }
    return PERMISSION_PRESETS.filter((p) => p.id === 'staff-office');
  }, [selectedUser]);

  const applyPreset = (preset) => {
    setLocalPermissions(expandPresetPermissions(preset));
    setPermissionsDirty(true);
    toast.success(`Applied “${preset.label}”. Click Save to persist.`);
  };

  return (
    <AppLayout>
      <div className="p-6">
        <PageHeader
          title="User Access & Permissions"
          description="Assign or remove permissions for teachers and staff. Changes apply per user and per school."
        />

        <div className="flex flex-col sm:flex-row gap-4 mb-6">
          <Input
            placeholder="Search by name, email or code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="max-w-sm"
          />
          <div className="flex gap-2">
            <Button
              variant={roleFilter === 'all' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setRoleFilter('all')}
            >
              All
            </Button>
            <Button
              variant={roleFilter === 'teacher' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setRoleFilter('teacher')}
            >
              <GraduationCap className="h-4 w-4 mr-1" />
              Teachers
            </Button>
            <Button
              variant={roleFilter === 'staff' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setRoleFilter('staff')}
            >
              <UserCog className="h-4 w-4 mr-1" />
              Staff
            </Button>
          </div>
        </div>

        <div className="rounded-lg border bg-card">
          {staffLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead className="w-[120px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredStaff.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                      No staff or teachers found.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredStaff.map((user) => {
                    const id = user.id ?? user.Id;
                    const idStr = id != null ? String(id) : '';
                    const name = user.fullName ?? user.FullName ?? '—';
                    const email = user.email ?? user.Email ?? '—';
                    const code = user.staffCode ?? user.StaffCode ?? '—';
                    const isTeacher = user.isTeaching === true || user.isTeaching === 'true' || user.IsTeaching === true;
                    return (
                      <TableRow
                        key={idStr || email}
                        className={cn(
                          'cursor-pointer hover:bg-muted/50',
                          selectedUserId === idStr && 'bg-muted/50'
                        )}
                        onClick={() => openUser(user)}
                      >
                        <TableCell className="font-medium">{name}</TableCell>
                        <TableCell>{email}</TableCell>
                        <TableCell>
                          <Badge variant={isTeacher ? 'default' : 'secondary'}>
                            {isTeacher ? 'Teacher' : 'Staff'}
                          </Badge>
                        </TableCell>
                        <TableCell>{code}</TableCell>
                        <TableCell onClick={(e) => e.stopPropagation()}>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openUser(user)}
                            className="gap-1"
                          >
                            <Shield className="h-4 w-4" />
                            Permissions
                            <ChevronRight className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          )}
        </div>

        <Sheet open={sheetOpen} onOpenChange={(open) => !open && handleCloseSheet()}>
          <SheetContent
            side="right"
            className="w-full sm:max-w-lg flex flex-col p-0"
          >
            <SheetHeader className="p-6 pb-4 border-b">
              <SheetTitle className="flex items-center gap-2">
                {selectedUser ? (
                  <>
                    <span>{selectedUser.fullName ?? selectedUser.FullName ?? 'User'}</span>
                    <Badge variant={selectedUser.isTeaching ? 'default' : 'secondary'}>
                      {roleLabel(selectedUser)}
                    </Badge>
                  </>
                ) : (
                  'Permissions'
                )}
              </SheetTitle>
              <SheetDescription>
                Toggle permissions for this user. Changes are saved when you click Save.
              </SheetDescription>
            </SheetHeader>

            <ScrollArea className="flex-1 px-6">
              {permissionsLoadError && (
                <p className="text-sm text-amber-600 dark:text-amber-500 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-md p-3 mb-4">
                  Could not load current permissions. You can still assign permissions below and save.
                </p>
              )}
              {permissionsLoading && !permissionsDirty ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <div className="py-4 space-y-6">
                  {selectedUser && (
                    <div className="space-y-3 pb-2">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={applyDefaultPermissions}
                        >
                          Defaults ({roleLabel(selectedUser)})
                        </Button>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-muted-foreground mb-2">
                          Quick presets
                        </p>
                        <div className="flex flex-col gap-2">
                          {presetsForSelectedUser.map((preset) => (
                            <Button
                              key={preset.id}
                              type="button"
                              variant="secondary"
                              size="sm"
                              className="h-auto min-h-9 py-2 px-3 justify-start text-left whitespace-normal"
                              title={preset.description}
                              onClick={() => applyPreset(preset)}
                            >
                              <span className="font-medium">{preset.label}</span>
                              <span className="block text-xs font-normal text-muted-foreground mt-0.5">
                                {preset.description}
                              </span>
                            </Button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                  {PERMISSION_CATEGORIES.map((category) => (
                    <div key={category.id}>
                      <h4 className="text-sm font-semibold text-foreground mb-2">
                        {category.label}
                      </h4>
                      <div className="space-y-2 pl-1">
                        {category.permissions.map((perm, idx) => {
                          if (perm.kind === 'section') {
                            return (
                              <p
                                key={perm.id ?? `${category.id}-section-${idx}`}
                                className="text-xs font-semibold text-muted-foreground uppercase tracking-wide pt-3 first:pt-0 border-t border-border/60 first:border-0 mt-1 first:mt-0"
                              >
                                {perm.label}
                              </p>
                            );
                          }
                          const checked = currentPermissions.includes(perm.value);
                          const isDefault = defaultForSelected.includes(perm.value);
                          return (
                            <label
                              key={perm.value}
                              className={cn(
                                'flex items-center gap-2 rounded-md px-2 py-1.5 cursor-pointer hover:bg-muted/50',
                                isDefault && 'text-muted-foreground'
                              )}
                            >
                              <Checkbox
                                checked={checked}
                                onCheckedChange={(c) =>
                                  togglePermission(perm.value, c === true)
                                }
                              />
                              <span className="text-sm">{perm.label}</span>
                              {isDefault && (
                                <span className="text-xs text-muted-foreground">(default)</span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>

            <div className="p-6 border-t flex justify-end gap-2">
              <Button variant="outline" onClick={handleCloseSheet}>
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={
                  !permissionsDirty ||
                  updateMutation.isPending ||
                  !selectedUserId
                }
              >
                {updateMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Save className="h-4 w-4 mr-2" />
                    Save permissions
                  </>
                )}
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </AppLayout>
  );
};

export default AdminPermissionsPage;
