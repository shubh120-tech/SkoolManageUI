import React, { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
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
import { academicApi, feesApi, authApi, studentsApi } from '../lib/api';
import { toast } from 'sonner';
import { Loader2, AlertCircle, Printer, MessageCircle } from 'lucide-react';
import { formatCurrency, getApiErrorMessage } from '../lib/utils';
import {
  buildFeePendingReminderText,
  buildWhatsAppUrl,
  normalizePhoneForWhatsApp,
} from '../lib/whatsappReminder';
import { useAuth } from '../context/AuthContext';
import { shouldRestrictFeesToAssignedClassesInUi } from '../lib/permissions';
import { canShowWhatsAppBasicClientUi } from '../lib/schoolFeatures';
import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert';

const FEE_PENDING_PERMS = [
  'Fees.View',
  'Fees.View.All',
  'Fees.Manage',
  'Fees.Manage.All',
  'Fees.Payments',
  'Fees.Payments.All',
];

/**
 * List students with pending fees (> 0) for a class/section and session.
 * Admins / users with Fees.*.All see all classes; teachers/staff see assigned class/section only (UI + API).
 */
const FeePendingByClassPage = () => {
  const { user } = useAuth();
  const perms = Array.isArray(user?.perm) ? user.perm : [];
  const canAccess = FEE_PENDING_PERMS.some((p) => perms.includes(p));

  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [filterClassId, setFilterClassId] = useState('');
  const [filterSectionId, setFilterSectionId] = useState('');

  const enforceAssignedScope = shouldRestrictFeesToAssignedClassesInUi(user);

  const { data: profile } = useQuery({
    queryKey: ['profile'],
    queryFn: () => authApi.getProfile(),
  });
  const profileData = profile?.data ?? profile?.Data ?? profile;

  const showWhatsAppFeeReminder = useMemo(() => {
    const merged =
      user?.schoolFeatures && typeof user.schoolFeatures === 'object'
        ? user.schoolFeatures
        : (profileData?.schoolFeatures ?? profileData?.SchoolFeatures);
    const has = (key) =>
      Boolean(key && merged && typeof merged === 'object' && merged[key] === true);
    return canShowWhatsAppBasicClientUi(has);
  }, [user?.schoolFeatures, profileData]);

  const rawAssignmentsFromProfile =
    profileData?.classTeacherAssignments ??
    profileData?.ClassTeacherAssignments ??
    profileData?.class_teacher_assignments ??
    [];
  const assignmentList = Array.isArray(rawAssignmentsFromProfile) ? rawAssignmentsFromProfile : [];
  const fallbackClassId =
    profileData?.classTeacherClassId ?? profileData?.ClassTeacherClassId ?? profileData?.class_teacher_class_id ?? null;
  const fallbackSectionId =
    profileData?.classTeacherSectionId ?? profileData?.ClassTeacherSectionId ?? profileData?.class_teacher_section_id ?? null;
  const effectiveAssignments =
    assignmentList.length > 0
      ? assignmentList
      : fallbackClassId && fallbackSectionId
        ? [{ classId: fallbackClassId, sectionId: fallbackSectionId }]
        : [];

  const assignedClassIds = Array.from(
    new Set(
      effectiveAssignments
        .map((a) => String(a?.classId ?? a?.ClassId ?? a?.class_id ?? ''))
        .filter(Boolean)
    )
  );
  const assignedSectionIdsForSelectedClass = new Set(
    effectiveAssignments
      .filter((a) => String(a?.classId ?? a?.ClassId ?? a?.class_id ?? '') === String(filterClassId))
      .map((a) => String(a?.sectionId ?? a?.SectionId ?? a?.section_id ?? ''))
      .filter(Boolean)
  );

  const { data: sessionsData = [] } = useQuery({
    queryKey: ['academic-sessions'],
    queryFn: async () => {
      const res = await academicApi.getSessions();
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
  });

  const activeSessionId = useMemo(() => {
    const active = (sessionsData || []).find((s) => s.isActive ?? s.IsActive);
    return active?.id ?? active?.Id ?? (sessionsData || [])[0]?.id ?? (sessionsData || [])[0]?.Id ?? '';
  }, [sessionsData]);

  useEffect(() => {
    if (!selectedSessionId && activeSessionId) setSelectedSessionId(String(activeSessionId));
  }, [selectedSessionId, activeSessionId]);

  useEffect(() => {
    setFilterClassId('');
    setFilterSectionId('');
  }, [selectedSessionId]);

  const { data: classesData = [] } = useQuery({
    queryKey: ['pending-fee-classes', selectedSessionId],
    queryFn: async () => {
      const res = await academicApi.getClasses(selectedSessionId || null);
      const list = res?.data ?? res?.Data;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedSessionId,
  });
  const classesList = Array.isArray(classesData) ? classesData : [];
  const visibleClasses = !enforceAssignedScope
    ? classesList
    : assignedClassIds.length > 0
      ? classesList.filter((c) => assignedClassIds.includes(String(c.id ?? c.Id)))
      : [];

  const { data: sectionsData = [] } = useQuery({
    queryKey: ['pending-fee-sections', filterClassId, selectedSessionId],
    queryFn: async () => {
      if (!filterClassId) return [];
      const res = await academicApi.getSections(filterClassId, selectedSessionId || null);
      const raw = res?.data ?? res?.Data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
    enabled: !!filterClassId && !!selectedSessionId,
  });
  const sectionsList = Array.isArray(sectionsData) ? sectionsData : [];
  const visibleSections =
    enforceAssignedScope && assignedSectionIdsForSelectedClass.size > 0
      ? sectionsList.filter((s) => assignedSectionIdsForSelectedClass.has(String(s.id ?? s.Id)))
      : sectionsList;

  useEffect(() => {
    if (!enforceAssignedScope || assignmentList.length === 0 || filterClassId) return;
    const firstClassId =
      effectiveAssignments[0]?.classId ?? effectiveAssignments[0]?.ClassId ?? effectiveAssignments[0]?.class_id;
    const firstSectionId =
      effectiveAssignments[0]?.sectionId ?? effectiveAssignments[0]?.SectionId ?? effectiveAssignments[0]?.section_id;
    if (firstClassId) setFilterClassId(String(firstClassId));
    if (firstSectionId) setFilterSectionId(String(firstSectionId));
  }, [enforceAssignedScope, assignmentList, filterClassId, effectiveAssignments]);

  useEffect(() => {
    if (!enforceAssignedScope || !filterClassId || visibleSections.length === 0) return;
    const hasSelected = visibleSections.some((s) => String(s.id ?? s.Id) === String(filterSectionId));
    if (!hasSelected) {
      const firstId = visibleSections[0]?.id ?? visibleSections[0]?.Id;
      if (firstId) setFilterSectionId(String(firstId));
    }
  }, [enforceAssignedScope, filterClassId, filterSectionId, visibleSections]);

  const { data: studentsForClass = [] } = useQuery({
    queryKey: ['fee-pending-students-phones', filterClassId, filterSectionId, selectedSessionId],
    queryFn: async () => {
      const res = await studentsApi.getStudentByClass(
        filterClassId,
        filterSectionId,
        false,
        selectedSessionId || null
      );
      const list = res?.data ?? res?.Data ?? res?.data?.data ?? res?.Data?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    enabled:
      !!filterClassId &&
      !!filterSectionId &&
      !!selectedSessionId &&
      canAccess &&
      showWhatsAppFeeReminder,
  });

  const parentMobileByStudentId = useMemo(() => {
    const m = new Map();
    for (const s of studentsForClass) {
      const sid = s?.id ?? s?.Id;
      if (sid == null) continue;
      const mob = (s?.parentMobileNo ?? s?.ParentMobileNo ?? '').trim();
      m.set(String(sid), mob);
    }
    return m;
  }, [studentsForClass]);

  const schoolDisplayName =
    user?.schoolName ?? user?.SchoolName ?? profileData?.schoolName ?? profileData?.SchoolName ?? '';

  const {
    data: pendingResponse,
    isLoading: pendingLoading,
    isError: pendingError,
    error: pendingErr,
    refetch,
  } = useQuery({
    queryKey: ['fee-pending-class-section', filterClassId, filterSectionId, selectedSessionId],
    queryFn: async () => {
      const res = await feesApi.getClassSectionFeePending({
        classId: filterClassId,
        sectionId: filterSectionId,
        academicSessionId: selectedSessionId,
      });
      const ok = res?.success ?? res?.Success;
      if (!ok) {
        throw new Error(getApiErrorMessage(res, 'Failed to load pending fees'));
      }
      const raw = res?.data ?? res?.Data;
      return Array.isArray(raw) ? raw : [];
    },
    enabled: !!filterClassId && !!filterSectionId && !!selectedSessionId && canAccess,
    retry: false,
  });

  useEffect(() => {
    if (!pendingError) return;
    const msg = pendingErr?.message ?? 'Failed to load pending fees';
    toast.error(msg);
  }, [pendingError, pendingErr]);

  const rows = Array.isArray(pendingResponse) ? pendingResponse : [];
  const totalPending = useMemo(
    () => rows.reduce((s, r) => s + Number(r.pending ?? r.Pending ?? 0), 0),
    [rows]
  );

  const sessionLabel = useMemo(() => {
    const s = (sessionsData || []).find((x) => String(x.id ?? x.Id) === String(selectedSessionId));
    return (s?.name ?? s?.Name ?? selectedSessionId) || '—';
  }, [sessionsData, selectedSessionId]);

  const classLabel = useMemo(() => {
    const c = visibleClasses.find((x) => String(x.id ?? x.Id) === String(filterClassId));
    return (c?.name ?? c?.Name ?? filterClassId) || '—';
  }, [visibleClasses, filterClassId]);

  const sectionLabel = useMemo(() => {
    const sec = visibleSections.find((x) => String(x.id ?? x.Id) === String(filterSectionId));
    return (sec?.name ?? sec?.Name ?? filterSectionId) || '—';
  }, [visibleSections, filterSectionId]);

  const handlePrint = () => {
    if (!filterClassId || !filterSectionId || !selectedSessionId) {
      toast.error('Select academic session, class, and section before printing.');
      return;
    }
    if (pendingLoading) {
      toast.error('Wait for the list to finish loading.');
      return;
    }
    window.print();
  };

  if (!canAccess) {
    return (
      <AppLayout>
        <PageHeader
          title="Pending fees by class"
          description="You need fee view, manage, or payments permission to use this report."
        />
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>No access</AlertTitle>
          <AlertDescription>
            Ask your admin for <strong>Fees.View</strong>, <strong>Fees.Payments</strong>, or{' '}
            <strong>Fees.Manage</strong> (or the corresponding <strong>.All</strong> permissions for school-wide
            class lists).
          </AlertDescription>
        </Alert>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="print:hidden">
        <PageHeader
          title="Pending fees by class"
          description={
            enforceAssignedScope
              ? 'Students with balance due in your assigned class and section. Grant Fees.View.All / Manage.All / Payments.All for all classes.'
              : 'Students with pending fee balance for the selected class, section, and academic session.'
          }
          action={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link to="/fees/payments">Record payment</Link>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link to="/fees/students/manage">Manage student fees</Link>
              </Button>
            </div>
          }
        />
      </div>

      <div className="flex flex-wrap items-end gap-4 rounded-lg border bg-card p-4 mb-6 print:hidden">
        <div className="space-y-2 min-w-[200px]">
          <Label>Academic session</Label>
          <Select
            value={selectedSessionId}
            onValueChange={(v) => {
              setSelectedSessionId(v);
              setFilterClassId('');
              setFilterSectionId('');
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Session" />
            </SelectTrigger>
            <SelectContent>
              {(sessionsData || []).map((s) => {
                const sid = s.id ?? s.Id;
                return (
                  <SelectItem key={sid} value={String(sid)}>
                    {s.name ?? s.Name ?? sid}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2 min-w-[180px]">
          <Label>Class</Label>
          <Select
            value={filterClassId}
            onValueChange={(v) => {
              setFilterClassId(v);
              setFilterSectionId('');
            }}
            disabled={!selectedSessionId || visibleClasses.length === 0}
          >
            <SelectTrigger>
              <SelectValue placeholder="Class" />
            </SelectTrigger>
            <SelectContent>
              {visibleClasses.map((c) => {
                const id = c.id ?? c.Id;
                return (
                  <SelectItem key={id} value={String(id)}>
                    {c.name ?? c.Name ?? id}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2 min-w-[180px]">
          <Label>Section</Label>
          <Select
            value={filterSectionId}
            onValueChange={setFilterSectionId}
            disabled={!filterClassId || visibleSections.length === 0}
          >
            <SelectTrigger>
              <SelectValue placeholder="Section" />
            </SelectTrigger>
            <SelectContent>
              {visibleSections.map((s) => {
                const id = s.id ?? s.Id;
                return (
                  <SelectItem key={id} value={String(id)}>
                    {s.name ?? s.Name ?? id}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
        <Button type="button" variant="secondary" onClick={() => refetch()} disabled={pendingLoading}>
          Refresh
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={handlePrint}
          disabled={pendingLoading || !filterClassId || !filterSectionId}
          data-testid="fee-pending-print"
        >
          <Printer className="h-4 w-4 mr-2" />
          Print list
        </Button>
      </div>

      {enforceAssignedScope && (
        <p className="text-sm text-muted-foreground mb-4 print:hidden">
          Class and section lists are limited to your <strong>assigned</strong> teaching slots. Same rule applies on
          the server.
        </p>
      )}
      {showWhatsAppFeeReminder ? (
        <p className="text-sm text-muted-foreground mb-4 print:hidden">
          Use the WhatsApp column to open a chat with the parent using a prefilled fee reminder (uses saved parent
          mobile; opens WhatsApp Web or the app).
        </p>
      ) : null}

      <div className="rounded-lg border bg-card overflow-hidden print:border-0 print:shadow-none print:rounded-none">
        {/* Visible only when printing — report title & context */}
        <div className="hidden print:block px-4 pt-2 pb-4 border-b border-black/20">
          <h1 className="text-xl font-bold">Pending fees — student list</h1>
          <p className="text-sm mt-1">
            <span className="font-medium">Session:</span> {sessionLabel}
            {' · '}
            <span className="font-medium">Class:</span> {classLabel}
            {' · '}
            <span className="font-medium">Section:</span> {sectionLabel}
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            Printed {new Date().toLocaleString()} {user?.schoolName || user?.SchoolName ? ` · ${user.schoolName ?? user.SchoolName}` : ''}
          </p>
        </div>

        {pendingLoading ? (
          <div className="flex justify-center py-16 print:hidden">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : !filterClassId || !filterSectionId ? (
          <div className="p-8 text-center text-muted-foreground print:hidden">
            Select class and section to load pending fees.
          </div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">
            <span className="print:hidden">No students with pending fees in this class/section for the selected session.</span>
            <span className="hidden print:inline">
              No students with pending fees for this class, section, and session.
            </span>
          </div>
        ) : (
          <>
            <div className="px-4 py-3 border-b bg-muted/40 flex flex-wrap justify-between gap-2 text-sm print:bg-transparent print:border-black/20">
              <span>
                <strong>{rows.length}</strong> student{rows.length === 1 ? '' : 's'} with pending fees
              </span>
              <span className="font-semibold">Total pending: {formatCurrency(totalPending)}</span>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Admission</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead className="text-right">Total due</TableHead>
                  <TableHead className="text-right">Total paid</TableHead>
                  <TableHead className="text-right">Pending</TableHead>
                  {showWhatsAppFeeReminder ? (
                    <TableHead className="w-[52px] text-center print:hidden" title="WhatsApp fee reminder">
                      <MessageCircle className="h-4 w-4 mx-auto text-[#25D366]" aria-hidden />
                    </TableHead>
                  ) : null}
                  <TableHead className="w-[140px] print:hidden"> </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const id = r.studentId ?? r.StudentId;
                  const name = r.studentName ?? r.StudentName ?? '—';
                  const adm = r.admissionNo ?? r.AdmissionNo ?? '—';
                  const due = Number(r.totalDue ?? r.TotalDue ?? 0);
                  const paid = Number(r.totalPaid ?? r.TotalPaid ?? 0);
                  const pend = Number(r.pending ?? r.Pending ?? 0);
                  const mobileRaw = showWhatsAppFeeReminder
                    ? (
                        (r.parentMobileNo ?? r.ParentMobileNo ?? '').toString().trim() ||
                        parentMobileByStudentId.get(String(id)) ||
                        ''
                      ).trim()
                    : '';
                  const waDigits = showWhatsAppFeeReminder ? normalizePhoneForWhatsApp(mobileRaw) : '';
                  const canWa = showWhatsAppFeeReminder && waDigits.length >= 10;
                  const reminderText =
                    showWhatsAppFeeReminder && canWa
                      ? buildFeePendingReminderText({
                          studentName: name,
                          admissionNo: adm,
                          classLabel,
                          sectionLabel,
                          sessionLabel,
                          pendingFormatted: formatCurrency(pend),
                          schoolName: schoolDisplayName,
                        })
                      : '';
                  const waHref = canWa ? buildWhatsAppUrl(waDigits, reminderText) : '';
                  return (
                    <TableRow key={id}>
                      <TableCell className="font-mono text-sm">{adm}</TableCell>
                      <TableCell className="font-medium">{name}</TableCell>
                      <TableCell className="text-right">{formatCurrency(due)}</TableCell>
                      <TableCell className="text-right">{formatCurrency(paid)}</TableCell>
                      <TableCell className="text-right font-semibold text-amber-600 dark:text-amber-400 print:text-black">
                        {formatCurrency(pend)}
                      </TableCell>
                      {showWhatsAppFeeReminder ? (
                        <TableCell className="print:hidden text-center p-1">
                          {canWa ? (
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-8 w-8 text-[#25D366] border-[#25D366]/35 hover:bg-[#25D366]/10"
                              asChild
                            >
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Send WhatsApp fee reminder"
                                aria-label={`WhatsApp fee reminder for ${name}`}
                              >
                                <MessageCircle className="h-4 w-4" />
                              </a>
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              disabled
                              title="Parent mobile not on file"
                              aria-label="Parent mobile not available"
                              type="button"
                            >
                              <MessageCircle className="h-4 w-4 opacity-30" />
                            </Button>
                          )}
                        </TableCell>
                      ) : null}
                      <TableCell className="print:hidden">
                        <Button variant="outline" size="sm" asChild>
                          <Link to="/fees/students/manage" state={{ studentId: id }}>
                            Details
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </>
        )}
      </div>
    </AppLayout>
  );
};

export default FeePendingByClassPage;
