import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Label } from '../components/ui/label';
import { Input } from '../components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from '../components/ui/pagination';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Checkbox } from '../components/ui/checkbox';
import { toast } from 'sonner';
import { Plus, Loader2, Undo2, Mail, MessageCircle } from 'lucide-react';
import { leaveApi, schoolApi } from '../lib/api';
import { canRequestLeaveWithdrawIndia } from '../lib/indiaDate';
import { invalidateNotificationQueries } from '../lib/utils';
import { PermissionGuard } from '../components/PermissionGuard';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/badge';
import { canShowWhatsAppBasicClientUi } from '../lib/schoolFeatures';
import {
  buildLeaveAdminReminderWhatsAppText,
  buildLeaveAdminReminderEmailSubject,
  buildLeaveAdminReminderEmailBody,
  buildMailtoHref,
  buildWhatsAppUrl,
  normalizePhoneForWhatsApp,
} from '../lib/whatsappReminder';

const PAGE_SIZE = 10;

const MyLeavesPage = () => {
  const queryClient = useQueryClient();
  const { hasPermission, hasSchoolFeature, user } = useAuth();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState(0);
  const [yearFilter] = useState(new Date().getFullYear());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [formData, setFormData] = useState({
    fromDate: '',
    toDate: '',
    leaveType: 'General',
    reason: '',
    isHalfDay: false,
    halfDaySession: 'FirstHalf',
  });

  const { data: schoolRes } = useQuery({
    queryKey: ['current-school'],
    queryFn: () => schoolApi.getCurrentSchool(),
    staleTime: 60_000,
  });
  const schoolPayload = schoolRes?.data ?? schoolRes?.Data ?? null;
  const school =
    schoolPayload && typeof schoolPayload === 'object' ? schoolPayload : {};
  const schoolName = school.name ?? school.Name ?? '';
  const adminEmail = String(school.email ?? school.Email ?? '').trim();
  const adminPhoneRaw = school.contactPhone ?? school.ContactPhone ?? '';
  const showWhatsAppReminder = canShowWhatsAppBasicClientUi(hasSchoolFeature);
  const adminWaDigits = showWhatsAppReminder ? normalizePhoneForWhatsApp(adminPhoneRaw) : '';
  const canWaRemind = showWhatsAppReminder && adminWaDigits.length >= 10;
  const applicantName =
    user?.fullName ?? user?.FullName ?? user?.name ?? user?.Name ?? '';

  const { data: listRes, isLoading } = useQuery({
    queryKey: ['my-leaves', page, statusFilter, monthFilter, yearFilter],
    queryFn: async () => {
      const params = {
        page,
        pageSize: PAGE_SIZE,
        status: statusFilter || undefined,
        year: yearFilter,
        month: monthFilter || undefined,
      };
      const res = await leaveApi.getMyLeaves(params);
      return res?.data ?? res?.Data ?? res;
    },
    keepPreviousData: true,
  });

  const items =
    listRes?.items ??
    listRes?.Items ??
    listRes?.data ??
    listRes?.Data ??
    [];
  const totalCount =
    listRes?.totalCount ??
    listRes?.TotalCount ??
    0;
  const totalPages = Math.max(
    1,
    Math.ceil(Number(totalCount || 0) / PAGE_SIZE),
  );

  const createMutation = useMutation({
    mutationFn: (payload) => leaveApi.applyLeave(payload),
    onSuccess: (res) => {
      const ok = res?.success ?? res?.Success ?? true;
      if (ok) {
        toast.success(
          res?.message ??
            res?.Message ??
            'Leave request submitted',
        );
        setDialogOpen(false);
        setFormData({
          fromDate: '',
          toDate: '',
          leaveType: 'General',
          reason: '',
          isHalfDay: false,
          halfDaySession: 'FirstHalf',
        });
        queryClient.invalidateQueries({ queryKey: ['my-leaves'] });
        invalidateNotificationQueries(queryClient);
      } else {
        toast.error(
          res?.message ??
            res?.Message ??
            'Failed to submit leave request',
        );
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? msg.message ??
              msg.Message ??
              'Failed to submit leave request'
          : 'Failed to submit leave request',
      );
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: (id) => leaveApi.requestWithdrawLeave(id),
    onSuccess: (res) => {
      const ok = res?.success ?? res?.Success ?? true;
      if (ok) {
        toast.success(res?.message ?? res?.Message ?? 'Withdraw request sent to admin');
        queryClient.invalidateQueries({ queryKey: ['my-leaves'] });
        invalidateNotificationQueries(queryClient);
      } else {
        toast.error(res?.message ?? res?.Message ?? 'Failed to request withdraw');
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? msg.message ?? msg.Message ?? 'Failed to request withdraw'
          : 'Failed to request withdraw',
      );
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.fromDate || !formData.toDate || !formData.reason) {
      toast.error('Please fill required fields');
      return;
    }
    if (formData.isHalfDay && formData.fromDate !== formData.toDate) {
      toast.error('Half-day leave must be for a single date');
      return;
    }
    createMutation.mutate({
      fromDate: formData.fromDate,
      toDate: formData.toDate,
      leaveType: formData.leaveType,
      reason: formData.reason,
      isHalfDay: formData.isHalfDay,
      halfDaySession: formData.isHalfDay ? formData.halfDaySession : null,
    });
  };

  return (
    <AppLayout>
      <div className="min-w-0 max-w-full space-y-4 sm:space-y-6">
      <PageHeader
        title="My Leaves"
        description="Apply for leave (including half-day). Withdraw only before leave starts (India date). Use Email / WhatsApp to remind admins when a request or withdraw is pending (WhatsApp uses school contact phone when WhatsApp Basic is on)."
        action={
          <PermissionGuard permission="Leave.Apply">
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4 mr-2" />
                  Apply Leave
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Apply for leave</DialogTitle>
                  <DialogDescription>
                    Select dates and reason. Use half-day for a single date only.
                  </DialogDescription>
                </DialogHeader>
                <form
                  className="space-y-4 mt-2"
                  onSubmit={handleSubmit}
                >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="fromDate">From date *</Label>
                    <Input
                      id="fromDate"
                      type="date"
                      value={formData.fromDate}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          fromDate: e.target.value,
                          toDate: prev.isHalfDay ? e.target.value : prev.toDate,
                        }))
                      }
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="toDate">To date *</Label>
                    <Input
                      id="toDate"
                      type="date"
                      value={formData.toDate}
                      disabled={formData.isHalfDay}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          toDate: e.target.value,
                        }))
                      }
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="isHalfDay"
                      checked={formData.isHalfDay}
                      onCheckedChange={(checked) =>
                        setFormData((prev) => ({
                          ...prev,
                          isHalfDay: !!checked,
                          toDate: !!checked ? prev.fromDate : prev.toDate,
                        }))
                      }
                    />
                    <Label htmlFor="isHalfDay">Half-day leave</Label>
                  </div>
                  {formData.isHalfDay && (
                    <Select
                      value={formData.halfDaySession}
                      onValueChange={(value) =>
                        setFormData((prev) => ({
                          ...prev,
                          halfDaySession: value,
                          toDate: prev.fromDate,
                        }))
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select half-day session" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="FirstHalf">First half</SelectItem>
                        <SelectItem value="SecondHalf">Second half</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="leaveType">Leave type</Label>
                  <Input
                    id="leaveType"
                    value={formData.leaveType}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        leaveType: e.target.value,
                      }))
                    }
                    placeholder="e.g. Sick, Casual"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reason">Reason *</Label>
                  <Input
                    id="reason"
                    value={formData.reason}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        reason: e.target.value,
                      }))
                    }
                    required
                  />
                </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createMutation.isPending}>
                    {createMutation.isPending ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Submitting...
                      </>
                    ) : (
                      'Submit'
                    )}
                  </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </PermissionGuard>
        }
      />
      {!hasPermission('Leave.Apply') ? (
        <p className="text-sm text-muted-foreground mb-4">
          You can view leave history, but you do not have permission to apply for leave.
        </p>
      ) : null}

      <div className="bg-card border rounded-lg p-4 flex flex-wrap gap-4 items-end min-w-0">
        <div className="space-y-1 min-w-0 flex-1 basis-[140px] sm:flex-none sm:basis-auto">
          <Label>Status</Label>
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v === 'ALL' ? '' : v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-[160px]">
              <SelectValue placeholder="All" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All</SelectItem>
              <SelectItem value="Pending">Pending</SelectItem>
              <SelectItem value="Approved">Approved</SelectItem>
              <SelectItem value="Rejected">Rejected</SelectItem>
              <SelectItem value="Withdrawn">Withdrawn</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1 min-w-0 flex-1 basis-[140px] sm:flex-none sm:basis-auto">
          <Label>Month</Label>
          <Select
            value={String(monthFilter)}
            onValueChange={(v) => {
              const num = Number(v);
              setMonthFilter(num);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-[160px]">
              <SelectValue placeholder="All months" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">All</SelectItem>
              <SelectItem value="1">Jan</SelectItem>
              <SelectItem value="2">Feb</SelectItem>
              <SelectItem value="3">Mar</SelectItem>
              <SelectItem value="4">Apr</SelectItem>
              <SelectItem value="5">May</SelectItem>
              <SelectItem value="6">Jun</SelectItem>
              <SelectItem value="7">Jul</SelectItem>
              <SelectItem value="8">Aug</SelectItem>
              <SelectItem value="9">Sep</SelectItem>
              <SelectItem value="10">Oct</SelectItem>
              <SelectItem value="11">Nov</SelectItem>
              <SelectItem value="12">Dec</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="bg-card border rounded-lg min-w-0 overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center p-8 text-muted-foreground gap-2">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Loading leave requests...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">
            No leave requests found.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto min-w-0">
            <Table className="min-w-[880px] table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[88px]">From</TableHead>
                  <TableHead className="w-[88px]">To</TableHead>
                  <TableHead className="w-[96px]">Type</TableHead>
                  <TableHead className="w-[128px]">Duration</TableHead>
                  <TableHead className="min-w-0">Reason</TableHead>
                  <TableHead className="w-[100px]">Status</TableHead>
                  <TableHead className="w-[120px]">Withdrawal</TableHead>
                  <TableHead className="min-w-0">Admin remarks</TableHead>
                  <TableHead className="w-[140px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((lr) => {
                  const from =
                    typeof lr.fromDate === 'string'
                      ? lr.fromDate.split('T')[0]
                      : lr.FromDate?.split?.('T')?.[0] ?? lr.FromDate ?? '';
                  const to =
                    typeof lr.toDate === 'string'
                      ? lr.toDate.split('T')[0]
                      : lr.ToDate?.split?.('T')?.[0] ?? lr.ToDate ?? '';
                  const status =
                    lr.status ?? lr.Status ?? 'Pending';
                  const remarks =
                    lr.adminRemarks ?? lr.AdminRemarks ?? '';
                  const type =
                    lr.leaveType ?? lr.LeaveType ?? 'General';
                  const isHalfDay =
                    lr.isHalfDay ?? lr.IsHalfDay ?? false;
                  const halfDaySessionRaw =
                    lr.halfDaySession ?? lr.HalfDaySession ?? '';
                  const halfDaySession =
                    halfDaySessionRaw === 'SecondHalf'
                      ? 'Second half'
                      : halfDaySessionRaw === 'FirstHalf'
                        ? 'First half'
                        : '';
                  const durationLabel = isHalfDay
                    ? `Half day${halfDaySession ? ` - ${halfDaySession}` : ''}`
                    : 'Full day';
                  const durationBadgeClass = isHalfDay
                    ? 'bg-blue-100 text-blue-700 border border-blue-200'
                    : 'bg-muted text-muted-foreground border border-border';
                  const wStatus = lr.withdrawalStatus ?? lr.WithdrawalStatus ?? '';
                  const withdrawDateOk = canRequestLeaveWithdrawIndia(from);
                  const canRequestWithdraw =
                    status === 'Approved' &&
                    (wStatus === '' || wStatus == null || wStatus === 'Rejected') &&
                    withdrawDateOk;
                  const id = lr.id ?? lr.Id;
                  const leavePendingApproval = status === 'Pending';
                  const withdrawPendingApproval = wStatus === 'Pending';
                  const showAdminReminder =
                    hasPermission('Leave.Apply') &&
                    (leavePendingApproval || withdrawPendingApproval);
                  const reminderKind = withdrawPendingApproval
                    ? 'withdraw_pending'
                    : 'pending_approval';
                  const reminderParams = {
                    reminderKind,
                    applicantName,
                    fromYmd: from,
                    toYmd: to,
                    leaveType: type,
                    schoolName,
                    requestId: id,
                  };
                  const reminderBody = buildLeaveAdminReminderEmailBody(reminderParams);
                  const reminderSubject = buildLeaveAdminReminderEmailSubject({
                    reminderKind,
                    schoolName,
                  });
                  const mailtoHref = adminEmail
                    ? buildMailtoHref(adminEmail, reminderSubject, reminderBody)
                    : '';
                  const waText = buildLeaveAdminReminderWhatsAppText(reminderParams);
                  const waHref = canWaRemind
                    ? buildWhatsAppUrl(adminWaDigits, waText)
                    : '';

                  return (
                    <TableRow key={id}>
                      <TableCell className="align-top whitespace-nowrap">{from}</TableCell>
                      <TableCell className="align-top whitespace-nowrap">{to}</TableCell>
                      <TableCell className="align-top break-words">{type}</TableCell>
                      <TableCell className="align-top">
                        <span className={`inline-flex max-w-full items-center rounded-full px-2 py-0.5 text-xs font-medium break-words ${durationBadgeClass}`}>
                          {durationLabel}
                        </span>
                      </TableCell>
                      <TableCell className="align-top min-w-0 max-w-[200px] sm:max-w-[280px] break-words">
                        {lr.reason ?? lr.Reason ?? ''}
                      </TableCell>
                      <TableCell className="align-top break-words">{status}</TableCell>
                      <TableCell className="align-top break-words">
                        {wStatus === 'Pending' ? (
                          <Badge variant="secondary">Pending admin</Badge>
                        ) : wStatus === 'Approved' ? (
                          <Badge variant="outline">Withdrawn</Badge>
                        ) : wStatus === 'Rejected' ? (
                          <span className="text-muted-foreground text-sm">Rejected</span>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell className="align-top min-w-0 max-w-[180px] sm:max-w-[240px] break-words">
                        {remarks}
                      </TableCell>
                      <TableCell className="text-right align-top min-w-0">
                        <div className="flex flex-col items-stretch sm:items-end gap-2 min-w-0">
                          {showAdminReminder ? (
                            <div className="flex flex-wrap justify-end gap-1">
                              {mailtoHref ? (
                                <Button variant="outline" size="icon" className="h-8 w-8 shrink-0" asChild>
                                  <a
                                    href={mailtoHref}
                                    title="Email reminder to school (office email)"
                                    aria-label="Email reminder to school admin"
                                  >
                                    <Mail className="h-4 w-4" />
                                  </a>
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon"
                                  className="h-8 w-8 shrink-0"
                                  disabled
                                  title="School office email is not set — ask Super Admin to add it on the school record"
                                >
                                  <Mail className="h-4 w-4 opacity-50" />
                                </Button>
                              )}
                              {showWhatsAppReminder ? (
                                waHref ? (
                                  <Button variant="outline" size="icon" className="h-8 w-8 shrink-0" asChild>
                                    <a
                                      href={waHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title="WhatsApp reminder to school contact number"
                                      aria-label="WhatsApp reminder to school admin"
                                    >
                                      <MessageCircle className="h-4 w-4" />
                                    </a>
                                  </Button>
                                ) : (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="icon"
                                    className="h-8 w-8 shrink-0"
                                    disabled
                                    title="School contact phone missing or invalid for WhatsApp"
                                  >
                                    <MessageCircle className="h-4 w-4 opacity-50" />
                                  </Button>
                                )
                              ) : null}
                            </div>
                          ) : null}
                          {hasPermission('Leave.Apply') &&
                          status === 'Approved' &&
                          (wStatus === '' || wStatus == null || wStatus === 'Rejected') &&
                          !withdrawDateOk ? (
                            <span className="text-xs text-muted-foreground max-w-[10rem] inline-block text-right">
                              Withdraw closed after leave start (India date)
                            </span>
                          ) : null}
                          {hasPermission('Leave.Apply') && canRequestWithdraw ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={withdrawMutation.isPending}
                              onClick={() => {
                                if (!window.confirm('Request to withdraw this approved leave? An admin must approve.')) return;
                                withdrawMutation.mutate(id);
                              }}
                            >
                              <Undo2 className="h-3.5 w-3.5 mr-1" />
                              Withdraw leave
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            </div>
            {totalPages > 1 && (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t px-4 py-3 mt-2 min-w-0">
                <p className="text-sm text-muted-foreground break-words min-w-0">
                  Page {page} of {totalPages} ({totalCount} records)
                </p>
                <Pagination className="mx-auto sm:mx-0 w-full sm:w-auto justify-center">
                  <PaginationContent>
                    <PaginationItem>
                      <PaginationPrevious
                        href="#"
                        onClick={(e) => {
                          e.preventDefault();
                          setPage((p) => Math.max(1, p - 1));
                        }}
                        className={
                          page <= 1
                            ? 'pointer-events-none opacity-50'
                            : ''
                        }
                      />
                    </PaginationItem>
                    <PaginationItem>
                      <PaginationNext
                        href="#"
                        onClick={(e) => {
                          e.preventDefault();
                          setPage((p) =>
                            p < totalPages ? p + 1 : p,
                          );
                        }}
                        className={
                          page >= totalPages
                            ? 'pointer-events-none opacity-50'
                            : ''
                        }
                      />
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
              </div>
            )}
          </>
        )}
      </div>
      </div>
    </AppLayout>
  );
};

export default MyLeavesPage;

