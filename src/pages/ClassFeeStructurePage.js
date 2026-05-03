import React, { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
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
import { academicApi, feesApi, authApi } from '../lib/api';
import { toast } from 'sonner';
import { Loader2, Save, Link2 } from 'lucide-react';
import { Checkbox } from '../components/ui/checkbox';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import { shouldRestrictFeesToAssignedClassesInUi } from '../lib/permissions';

const STORAGE_KEY_ASSIGN_ON_ADMISSION = 'class-fee-structure-assign-on-admission';

function getStoredAssignOnAdmission(classId) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ASSIGN_ON_ADMISSION);
    const map = raw ? JSON.parse(raw) : {};
    return map[classId] || {};
  } catch {
    return {};
  }
}

function setStoredAssignOnAdmission(classId, byFeeHeadId) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ASSIGN_ON_ADMISSION);
    const map = raw ? JSON.parse(raw) : {};
    map[classId] = byFeeHeadId;
    localStorage.setItem(STORAGE_KEY_ASSIGN_ON_ADMISSION, JSON.stringify(map));
  } catch {}
}

const ClassFeeStructurePage = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const enforceAssignedScope = shouldRestrictFeesToAssignedClassesInUi(user);

  const { data: profile } = useQuery({
    queryKey: ['profile'],
    queryFn: () => authApi.getProfile(),
  });
  const profileData = profile?.data ?? profile?.Data ?? profile;
  const rawAssignmentsFromProfile =
    profileData?.classTeacherAssignments ??
    profileData?.ClassTeacherAssignments ??
    profileData?.class_teacher_assignments ??
    [];
  const assignmentList = Array.isArray(rawAssignmentsFromProfile) ? rawAssignmentsFromProfile : [];

  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [amountsByFeeHeadId, setAmountsByFeeHeadId] = useState({});
  const [optionalByFeeHeadId, setOptionalByFeeHeadId] = useState({});
  const [assignOnAdmissionByFeeHeadId, setAssignOnAdmissionByFeeHeadId] = useState({});

  const { data: sessionsData = [] } = useQuery({
    queryKey: ['academic-sessions'],
    queryFn: async () => {
      const res = await academicApi.getSessions();
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });

  useEffect(() => {
    if (selectedSessionId || sessionsData.length === 0) return;
    const active = sessionsData.find((s) => s.isActive ?? s.IsActive);
    const sid = active?.id ?? active?.Id ?? sessionsData[0]?.id ?? sessionsData[0]?.Id ?? '';
    if (sid) setSelectedSessionId(String(sid));
  }, [selectedSessionId, sessionsData]);

  const { data: classesData = [] } = useQuery({
    queryKey: ['classes', selectedSessionId],
    queryFn: async () => {
      const res = await academicApi.getClasses(selectedSessionId || null);
      const list = res?.data ?? res?.Data;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedSessionId,
  });

  const classesList = Array.isArray(classesData) ? classesData : [];
  const assignedClassIds = Array.from(
    new Set(
      assignmentList
        .map((a) => String(a?.classId ?? a?.ClassId ?? a?.class_id ?? ''))
        .filter(Boolean)
    )
  );
  const visibleClasses = !enforceAssignedScope
    ? classesList
    : assignedClassIds.length > 0
      ? classesList.filter((c) => assignedClassIds.includes(String(c.id ?? c.Id)))
      : [];

  const { data: feeHeadsData = [], isLoading: feeHeadsLoading } = useQuery({
    queryKey: ['fee-heads'],
    queryFn: async () => {
      const res = await feesApi.getFeeHeads();
      const list = res?.data ?? res?.Data;
      return Array.isArray(list) ? list : [];
    },
  });

  const { data: structureData = [], isLoading: structureLoading } = useQuery({
    queryKey: ['class-fee-structure', selectedClassId],
    queryFn: async () => {
      if (!selectedClassId) return [];
      const res = await feesApi.getClassFeeStructure(selectedClassId);
      const list = res?.data ?? res?.Data;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedClassId,
  });

  useEffect(() => {
    if (!enforceAssignedScope || assignmentList.length === 0 || selectedClassId) return;
    const firstClassId = assignmentList[0]?.classId ?? assignmentList[0]?.ClassId ?? assignmentList[0]?.class_id;
    if (firstClassId) setSelectedClassId(String(firstClassId));
  }, [enforceAssignedScope, assignmentList, selectedClassId]);

  useEffect(() => {
    if (!enforceAssignedScope || !selectedClassId || visibleClasses.length === 0) return;
    const stillVisible = visibleClasses.some(
      (c) => String(c.id ?? c.Id) === String(selectedClassId)
    );
    if (!stillVisible) {
      const firstId = visibleClasses[0]?.id ?? visibleClasses[0]?.Id;
      if (firstId) {
        setSelectedClassId(String(firstId));
        setAmountsByFeeHeadId({});
        setOptionalByFeeHeadId({});
        setAssignOnAdmissionByFeeHeadId({});
      }
    }
  }, [enforceAssignedScope, selectedClassId, visibleClasses]);

  const structureByFeeHeadId = useMemo(() => {
    const map = {};
    (structureData || []).forEach((row) => {
      const id = row.feeHeadId ?? row.FeeHeadId;
      const amt = row.amount ?? row.Amount;
      if (id != null) map[String(id)] = amt != null ? Number(amt) : '';
    });
    return map;
  }, [structureData]);

  const structureOptionalByFeeHeadId = useMemo(() => {
    const map = {};
    (structureData || []).forEach((row) => {
      const id = row.feeHeadId ?? row.FeeHeadId;
      const opt = row.isOptional ?? row.IsOptional;
      if (id != null) map[String(id)] = !!opt;
    });
    return map;
  }, [structureData]);

  const structureAssignOnAdmissionByFeeHeadId = useMemo(() => {
    const map = {};
    (structureData || []).forEach((row) => {
      const id = row.feeHeadId ?? row.FeeHeadId;
      const flag = row.assignOnAdmission ?? row.AssignOnAdmission;
      if (id != null) map[String(id)] = !!flag;
    });
    return map;
  }, [structureData]);

  // Hydrate "Assign on admission" from localStorage after refresh (backend may not return it yet)
  useEffect(() => {
    if (!selectedClassId || !structureData?.length) return;
    const stored = getStoredAssignOnAdmission(selectedClassId);
    const merged = {};
    (structureData || []).forEach((row) => {
      const id = row.feeHeadId ?? row.FeeHeadId;
      if (id == null) return;
      const sid = String(id);
      const fromApi = row.assignOnAdmission ?? row.AssignOnAdmission;
      merged[sid] = typeof fromApi === 'boolean' ? fromApi : !!stored[sid];
    });
    Object.keys(stored).forEach((sid) => {
      if (merged[sid] === undefined) merged[sid] = !!stored[sid];
    });
    if (Object.keys(merged).some((sid) => merged[sid])) {
      setAssignOnAdmissionByFeeHeadId((prev) => ({ ...merged, ...prev }));
    }
  }, [selectedClassId, structureData]);

  const amounts = useMemo(() => {
    const next = { ...structureByFeeHeadId };
    Object.keys(amountsByFeeHeadId).forEach((id) => {
      next[id] = amountsByFeeHeadId[id];
    });
    return next;
  }, [structureByFeeHeadId, amountsByFeeHeadId]);

  const optionalFlags = useMemo(() => {
    const next = { ...structureOptionalByFeeHeadId };
    Object.keys(optionalByFeeHeadId).forEach((id) => {
      next[id] = optionalByFeeHeadId[id];
    });
    return next;
  }, [structureOptionalByFeeHeadId, optionalByFeeHeadId]);

  const assignOnAdmissionFlags = useMemo(() => {
    const next = { ...structureAssignOnAdmissionByFeeHeadId };
    Object.keys(assignOnAdmissionByFeeHeadId).forEach((id) => {
      next[id] = assignOnAdmissionByFeeHeadId[id];
    });
    return next;
  }, [structureAssignOnAdmissionByFeeHeadId, assignOnAdmissionByFeeHeadId]);

  const setAmount = (feeHeadId, value) => {
    const id = String(feeHeadId ?? '');
    setAmountsByFeeHeadId((prev) => ({
      ...prev,
      [id]: value === '' ? '' : (typeof value === 'number' ? value : Number(value)),
    }));
  };

  const setOptional = (feeHeadId, value) => {
    const id = String(feeHeadId ?? '');
    setOptionalByFeeHeadId((prev) => ({ ...prev, [id]: !!value }));
  };

  const setAssignOnAdmission = (feeHeadId, value) => {
    const id = String(feeHeadId ?? '');
    const flag = !!value;
    setAssignOnAdmissionByFeeHeadId((prev) => {
      const next = { ...prev, [id]: flag };
      if (selectedClassId) setStoredAssignOnAdmission(selectedClassId, next);
      return next;
    });
  };

  const saveMutation = useMutation({
    mutationFn: (payload) => feesApi.createClassFeeStructure(payload),
    onSuccess: (response) => {
      if (response?.success ?? response?.Success) {
        toast.success(response?.message ?? response?.Message ?? 'Class fee structure saved.');
        queryClient.invalidateQueries(['class-fee-structure', selectedClassId]);
        setAmountsByFeeHeadId({});
        // Persist current "Assign on admission" to localStorage so it survives refresh
        setAssignOnAdmissionByFeeHeadId((prev) => {
          if (selectedClassId) setStoredAssignOnAdmission(selectedClassId, prev);
          return prev;
        });
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to save fee structure'));
      }
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message ?? err?.message ?? 'Failed to save fee structure');
    },
  });

  const handleSave = () => {
    if (!selectedClassId) {
      toast.error('Please select a class.');
      return;
    }
    const feeHeadIds = [];
    const amountValues = [];
    const isOptional = [];
    const assignOnAdmission = [];
    feeHeadsData.forEach((fh) => {
      const id = fh.id ?? fh.Id;
      if (!id) return;
      const amt = amounts[String(id)];
      const num = amt === '' || amt == null ? 0 : Number(amt);
      if (num > 0) {
        feeHeadIds.push(id);
        amountValues.push(num);
        isOptional.push(!!optionalFlags[String(id)]);
        assignOnAdmission.push(!!assignOnAdmissionFlags[String(id)]);
      }
    });
    if (feeHeadIds.length === 0) {
      toast.error('Add at least one fee head with amount greater than 0.');
      return;
    }
    saveMutation.mutate({
      classId: selectedClassId,
      feeHeadIds,
      amounts: amountValues,
      isOptional,
      assignOnAdmission,
    });
  };

  const selectedClass = visibleClasses.find(
    (c) => (c.id ?? c.Id) === selectedClassId || String(c.id ?? c.Id) === String(selectedClassId)
  );
  const className = selectedClass ? (selectedClass.name ?? selectedClass.Name ?? selectedClassId) : '';

  return (
    <AppLayout>
      <PageHeader
        title="Class Fee Structure (monthly)"
        description="Set fee heads and amounts per month for each class. Amounts are ₹/month (not annual). Assign fees each month from the Assign fees page."
        action={
          <div className="flex flex-col sm:flex-row flex-wrap gap-2 w-full">
            <Button variant="outline" className="w-full sm:w-auto whitespace-normal" asChild>
              <Link to="/fees">Fee Heads</Link>
            </Button>
            <Button variant="outline" className="w-full sm:w-auto whitespace-normal" asChild>
              <Link to="/fees/assign">Assign fees to students</Link>
            </Button>
            <Button variant="outline" className="w-full sm:w-auto whitespace-normal" asChild>
              <Link to="/fees/payments">Fee Payments</Link>
            </Button>
          </div>
        }
      />

      <div className="space-y-6">
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-2 w-full sm:min-w-[200px] sm:w-auto">
            <Label>Session</Label>
            <Select
              value={selectedSessionId}
              onValueChange={(v) => {
                setSelectedSessionId(v);
                setSelectedClassId('');
                setAmountsByFeeHeadId({});
                setOptionalByFeeHeadId({});
                setAssignOnAdmissionByFeeHeadId({});
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select session" />
              </SelectTrigger>
              <SelectContent>
                {(sessionsData || []).map((s) => {
                  const id = s.id ?? s.Id;
                  const name = s.name ?? s.Name ?? id;
                  return (
                    <SelectItem key={id} value={String(id)}>
                      {name}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2 w-full sm:min-w-[200px] sm:w-auto">
            <Label>Class</Label>
            {enforceAssignedScope && (
              <p className="text-xs text-muted-foreground max-w-sm">
                You can set fee structure only for classes where you are assigned as class teacher.
              </p>
            )}
            <Select
              value={selectedClassId}
              onValueChange={(v) => {
                setSelectedClassId(v);
                setAmountsByFeeHeadId({});
                setOptionalByFeeHeadId({});
                setAssignOnAdmissionByFeeHeadId({});
              }}
              disabled={!selectedSessionId || visibleClasses.length === 0}
            >
              <SelectTrigger>
                <SelectValue placeholder={visibleClasses.length === 0 ? 'No eligible classes' : 'Select class'} />
              </SelectTrigger>
              <SelectContent>
                {visibleClasses.map((c) => {
                  const id = c.id ?? c.Id;
                  const name = c.name ?? c.Name ?? id;
                  return (
                    <SelectItem key={id} value={String(id)}>
                      {name}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
          <Button
            onClick={handleSave}
            disabled={!selectedClassId || visibleClasses.length === 0 || saveMutation.isPending || feeHeadsLoading}
            data-testid="save-fee-structure-btn"
          >
            {saveMutation.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Save Fee Structure
          </Button>
        </div>

        {enforceAssignedScope && visibleClasses.length === 0 && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-6 text-sm text-muted-foreground">
            You are not assigned as class teacher for any class, so you cannot edit class fee structure. Ask your school admin to assign you to a class/section.
          </div>
        )}

        {!selectedClassId && !(enforceAssignedScope && visibleClasses.length === 0) && (
          <div className="bg-muted/50 border rounded-lg p-8 text-center text-muted-foreground">
            <Link2 className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>Select a class to set or edit its fee structure.</p>
          </div>
        )}

        {selectedClassId && (
          <div className="bg-card border rounded-lg">
            <div className="px-4 py-3 border-b">
              <h3 className="font-medium">Fee heads for {className}</h3>
              <p className="text-sm text-muted-foreground">
                Amounts are <strong>per month (₹/month)</strong> or one-time. Mark <strong>Optional</strong> (e.g. Transport) so only students who opt in get it. <strong>Assign on admission</strong>: these fee heads are auto-assigned when a student is admitted to this class (e.g. Admission Fee, Annual Fee).
              </p>
            </div>
            {structureLoading && !structureData?.length && feeHeadsData.length > 0 ? (
              <div className="flex items-center justify-center p-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : feeHeadsData.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">
                <p>No fee heads found. Create fee heads first from the Fee Heads page.</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fee Head</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="w-[180px]">Amount (₹/month)</TableHead>
                    <TableHead className="w-[100px]">Optional</TableHead>
                    <TableHead className="w-[140px]">Assign on admission</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {feeHeadsData.map((fh) => {
                    const id = fh.id ?? fh.Id;
                    const name = fh.name ?? fh.Name;
                    const isRecurring = fh.isRecurring ?? fh.IsRecurring;
                    const currentAmount = amounts[String(id)];
                    const value = currentAmount === undefined || currentAmount === null ? '' : currentAmount;
                    const isOpt = optionalFlags[String(id)];
                    const isAssignOnAdm = assignOnAdmissionFlags[String(id)];
                    return (
                      <TableRow key={id}>
                        <TableCell className="font-medium">{name}</TableCell>
                        <TableCell>
                          {isRecurring ? 'Recurring' : 'One-time'}
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min={0}
                            step={0.01}
                            placeholder="0"
                            value={value}
                            onChange={(e) => setAmount(id, e.target.value)}
                            data-testid={`amount-${id}`}
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Checkbox
                              id={`opt-${id}`}
                              checked={!!isOpt}
                              onCheckedChange={(checked) => setOptional(id, checked)}
                            />
                            <label htmlFor={`opt-${id}`} className="text-sm cursor-pointer">Optional</label>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Checkbox
                              id={`adm-${id}`}
                              checked={!!isAssignOnAdm}
                              onCheckedChange={(checked) => setAssignOnAdmission(id, checked)}
                            />
                            <label htmlFor={`adm-${id}`} className="text-sm cursor-pointer">On admission</label>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>
        )}
      </div>
    </AppLayout>
  );
};

export default ClassFeeStructurePage;
