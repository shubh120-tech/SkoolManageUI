import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Label } from '../components/ui/label';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { toast } from 'sonner';
import { CheckCircle2, XCircle, Loader2, Undo2 } from 'lucide-react';
import { leaveApi } from '../lib/api';
import { invalidateNotificationQueries } from '../lib/utils';
import { Badge } from '../components/ui/badge';
import { eachYmdInRange, getIndiaTodayYmd, compareYmd } from '../lib/indiaDate';

const PAGE_SIZE = 10;

const AdminLeaveRequestsPage = () => {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('Pending');
  const [monthFilter, setMonthFilter] = useState(0);
  const [yearFilter] = useState(new Date().getFullYear());
  const [decisionDialog, setDecisionDialog] = useState({
    open: false,
    id: null,
    mode: 'approve',
  });
  const [remarks, setRemarks] = useState('');
  const [withdrawRejectDialog, setWithdrawRejectDialog] = useState({
    open: false,
    id: null,
  });
  const [withdrawRejectRemarks, setWithdrawRejectRemarks] = useState('');
  const [withdrawApproveDialog, setWithdrawApproveDialog] = useState({
    open: false,
    leave: null,
    attendanceByDate: {},
  });
  const [withdrawApproveRemarks, setWithdrawApproveRemarks] = useState('');

  const { data: listRes, isLoading } = useQuery({
    queryKey: ['admin-leaves', page, statusFilter, monthFilter, yearFilter],
    queryFn: async () => {
      const params = {
        page,
        pageSize: PAGE_SIZE,
        status: statusFilter || undefined,
        year: yearFilter,
        month: monthFilter || undefined,
      };
      const res = await leaveApi.getAllLeaves(params);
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

  const approveMutation = useMutation({
    mutationFn: ({ id, remarks: r }) =>
      leaveApi.approveLeave(id, { remarks: r }),
    onSuccess: (res) => {
      const ok = res?.success ?? res?.Success ?? true;
      if (ok) {
        toast.success(
          res?.message ??
            res?.Message ??
            'Leave approved',
        );
        setDecisionDialog({ open: false, id: null, mode: 'approve' });
        setRemarks('');
        queryClient.invalidateQueries({ queryKey: ['admin-leaves'] });
        invalidateNotificationQueries(queryClient);
      } else {
        toast.error(
          res?.message ??
            res?.Message ??
            'Failed to approve leave',
        );
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? msg.message ??
              msg.Message ??
              'Failed to approve leave'
          : 'Failed to approve leave',
      );
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, remarks: r }) =>
      leaveApi.rejectLeave(id, { remarks: r }),
    onSuccess: (res) => {
      const ok = res?.success ?? res?.Success ?? true;
      if (ok) {
        toast.success(
          res?.message ??
            res?.Message ??
            'Leave rejected',
        );
        setDecisionDialog({ open: false, id: null, mode: 'reject' });
        setRemarks('');
        queryClient.invalidateQueries({ queryKey: ['admin-leaves'] });
        invalidateNotificationQueries(queryClient);
      } else {
        toast.error(
          res?.message ??
            res?.Message ??
            'Failed to reject leave',
        );
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? msg.message ??
              msg.Message ??
              'Failed to reject leave'
          : 'Failed to reject leave',
      );
    },
  });

  const rejectWithdrawMutation = useMutation({
    mutationFn: ({ id, remarks: r }) =>
      leaveApi.rejectWithdrawLeave(id, { remarks: r }),
    onSuccess: (res) => {
      const ok = res?.success ?? res?.Success ?? true;
      if (ok) {
        toast.success(res?.message ?? res?.Message ?? 'Withdraw request rejected');
        setWithdrawRejectDialog({ open: false, id: null });
        setWithdrawRejectRemarks('');
        queryClient.invalidateQueries({ queryKey: ['admin-leaves'] });
        invalidateNotificationQueries(queryClient);
      } else {
        toast.error(res?.message ?? res?.Message ?? 'Failed');
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? msg.message ?? msg.Message ?? 'Failed'
          : 'Failed',
      );
    },
  });

  const approveWithdrawMutation = useMutation({
    mutationFn: ({ id, body }) => leaveApi.approveWithdrawLeave(id, body),
    onSuccess: (res) => {
      const ok = res?.success ?? res?.Success ?? true;
      if (ok) {
        toast.success(res?.message ?? res?.Message ?? 'Leave withdrawn');
        setWithdrawApproveDialog({ open: false, leave: null, attendanceByDate: {} });
        setWithdrawApproveRemarks('');
        queryClient.invalidateQueries({ queryKey: ['admin-leaves'] });
        invalidateNotificationQueries(queryClient);
      } else {
        toast.error(res?.message ?? res?.Message ?? 'Failed');
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? msg.message ?? msg.Message ?? 'Failed'
          : 'Failed',
      );
    },
  });

  const openDecision = (id, mode) => {
    setDecisionDialog({ open: true, id, mode });
    setRemarks('');
  };

  const handleDecisionSubmit = (e) => {
    e?.preventDefault?.();
    if (!decisionDialog.id) return;
    if (decisionDialog.mode === 'approve') {
      approveMutation.mutate({
        id: decisionDialog.id,
        remarks,
      });
    } else {
      rejectMutation.mutate({
        id: decisionDialog.id,
        remarks,
      });
    }
  };

  const openWithdrawApprove = (lr) => {
    const from =
      typeof lr.fromDate === 'string'
        ? lr.fromDate.split('T')[0]
        : lr.FromDate?.split?.('T')?.[0] ?? '';
    const to =
      typeof lr.toDate === 'string'
        ? lr.toDate.split('T')[0]
        : lr.ToDate?.split?.('T')?.[0] ?? '';
    const today = getIndiaTodayYmd();
    const all = eachYmdInRange(from, to);
    const attendanceByDate = {};
    for (const ymd of all) {
      if (compareYmd(ymd, today) <= 0) {
        attendanceByDate[ymd] = 'Present';
      }
    }
    setWithdrawApproveRemarks('');
    setWithdrawApproveDialog({ open: true, leave: lr, attendanceByDate });
  };

  const withdrawRequiredDates = useMemo(() => {
    const { leave, attendanceByDate } = withdrawApproveDialog;
    if (!leave) return [];
    return Object.keys(attendanceByDate).sort();
  }, [withdrawApproveDialog]);

  const handleWithdrawApproveSubmit = (e) => {
    e.preventDefault();
    const id = withdrawApproveDialog.leave?.id ?? withdrawApproveDialog.leave?.Id;
    if (!id) return;
    const staffAttendanceByDate = { ...withdrawApproveDialog.attendanceByDate };
    for (const ymd of withdrawRequiredDates) {
      const v = staffAttendanceByDate[ymd];
      if (!v || (v !== 'Present' && v !== 'Absent')) {
        toast.error(`Set Present or Absent for ${ymd}`);
        return;
      }
    }
    approveWithdrawMutation.mutate({
      id,
      body: {
        remarks: withdrawApproveRemarks || undefined,
        staffAttendanceByDate,
      },
    });
  };

  return (
    <AppLayout>
      <PageHeader
        title="Leave Requests"
        description="Approve or reject applications; process withdraw requests for approved leave (set staff attendance for past/today in IST)."
      />

      <div className="bg-card border rounded-lg p-4 mb-4 flex flex-wrap gap-4 items-end">
        <div className="space-y-1">
          <Label>Status</Label>
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v === 'ALL' ? '' : v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-[180px]">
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
        <div className="space-y-1">
          <Label>Month</Label>
          <Select
            value={String(monthFilter)}
            onValueChange={(v) => {
              const num = Number(v);
              setMonthFilter(num);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-[160px]">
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

      <div className="bg-card border rounded-lg">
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
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Applicant</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>From</TableHead>
                  <TableHead>To</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Withdrawal</TableHead>
                  <TableHead>Admin remarks</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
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
                  const remarksText =
                    lr.adminRemarks ?? lr.AdminRemarks ?? '';
                  const type =
                    lr.leaveType ?? lr.LeaveType ?? 'General';
                  const name =
                    lr.applicantName ?? lr.ApplicantName ?? '';
                  const role =
                    lr.applicantRole ?? lr.ApplicantRole ?? '';
                  const id = lr.id ?? lr.Id;
                  const isPending = status === 'Pending';
                  const wStatus = lr.withdrawalStatus ?? lr.WithdrawalStatus ?? '';
                  const withdrawPending =
                    status === 'Approved' && wStatus === 'Pending';
                  return (
                    <TableRow key={id}>
                      <TableCell>{name}</TableCell>
                      <TableCell>{role}</TableCell>
                      <TableCell>{from}</TableCell>
                      <TableCell>{to}</TableCell>
                      <TableCell>{type}</TableCell>
                      <TableCell>{lr.reason ?? lr.Reason ?? ''}</TableCell>
                      <TableCell>{status}</TableCell>
                      <TableCell>
                        {wStatus === 'Pending' ? (
                          <Badge variant="secondary">Pending</Badge>
                        ) : wStatus === 'Approved' ? (
                          <Badge variant="outline">Done</Badge>
                        ) : wStatus === 'Rejected' ? (
                          <span className="text-muted-foreground text-xs">Rejected</span>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell>{remarksText}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1 flex-wrap">
                          {isPending && (
                            <>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => openDecision(id, 'approve')}
                                title="Approve"
                              >
                                <CheckCircle2 className="h-4 w-4 text-green-600" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => openDecision(id, 'reject')}
                                title="Reject"
                              >
                                <XCircle className="h-4 w-4 text-red-600" />
                              </Button>
                            </>
                          )}
                          {withdrawPending && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8"
                                onClick={() => openWithdrawApprove(lr)}
                                title="Approve withdraw"
                              >
                                <Undo2 className="h-3.5 w-3.5 mr-1" />
                                Approve withdraw
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8"
                                onClick={() => {
                                  setWithdrawRejectDialog({ open: true, id });
                                  setWithdrawRejectRemarks('');
                                }}
                                title="Reject withdraw"
                              >
                                Reject withdraw
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t px-4 py-3 mt-2">
                <p className="text-sm text-muted-foreground">
                  Page {page} of {totalPages} ({totalCount} records)
                </p>
                <Pagination>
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

      <Dialog
        open={decisionDialog.open}
        onOpenChange={(open) =>
          setDecisionDialog((prev) => ({
            ...prev,
            open,
          }))
        }
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {decisionDialog.mode === 'approve'
                ? 'Approve leave'
                : 'Reject leave'}
            </DialogTitle>
            <DialogDescription>
              Add an optional remark for this decision.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4 mt-2"
            onSubmit={handleDecisionSubmit}
          >
            <div className="space-y-2">
              <Label htmlFor="remarks">Remarks</Label>
              <Input
                id="remarks"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setDecisionDialog({
                    open: false,
                    id: null,
                    mode: 'approve',
                  })
                }
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  approveMutation.isPending ||
                  rejectMutation.isPending
                }
              >
                {(approveMutation.isPending ||
                  rejectMutation.isPending) && (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                )}
                {decisionDialog.mode === 'approve'
                  ? 'Approve'
                  : 'Reject'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={withdrawRejectDialog.open}
        onOpenChange={(open) =>
          setWithdrawRejectDialog((prev) => ({ ...prev, open }))
        }
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject withdraw request</DialogTitle>
            <DialogDescription>
              Leave stays approved. Optional remark.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!withdrawRejectDialog.id) return;
              rejectWithdrawMutation.mutate({
                id: withdrawRejectDialog.id,
                remarks: withdrawRejectRemarks,
              });
            }}
          >
            <div className="space-y-2">
              <Label>Remarks</Label>
              <Input
                value={withdrawRejectRemarks}
                onChange={(e) => setWithdrawRejectRemarks(e.target.value)}
                placeholder="Optional"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setWithdrawRejectDialog({ open: false, id: null })
                }
              >
                Cancel
              </Button>
              <Button type="submit" disabled={rejectWithdrawMutation.isPending}>
                {rejectWithdrawMutation.isPending && (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                )}
                Reject withdraw
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={withdrawApproveDialog.open}
        onOpenChange={(open) => {
          if (!open) {
            setWithdrawApproveDialog({ open: false, leave: null, attendanceByDate: {} });
            setWithdrawApproveRemarks('');
          }
        }}
      >
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Approve withdraw leave</DialogTitle>
            <DialogDescription>
              For each date in the leave range that is today or earlier (India time), set staff attendance to Present or Absent. Future dates in the range will have the leave mark removed automatically.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={handleWithdrawApproveSubmit}>
            {withdrawRequiredDates.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No past/today dates in this range — submit to complete withdrawal for future dates only.
              </p>
            ) : (
              <div className="space-y-3 border rounded-md p-3">
                {withdrawRequiredDates.map((ymd) => (
                  <div
                    key={ymd}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="text-sm font-medium w-28">{ymd}</span>
                    <Select
                      value={withdrawApproveDialog.attendanceByDate[ymd] ?? 'Present'}
                      onValueChange={(v) =>
                        setWithdrawApproveDialog((prev) => ({
                          ...prev,
                          attendanceByDate: {
                            ...prev.attendanceByDate,
                            [ymd]: v,
                          },
                        }))
                      }
                    >
                      <SelectTrigger className="w-[140px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Present">Present</SelectItem>
                        <SelectItem value="Absent">Absent</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            )}
            <div className="space-y-2">
              <Label>Remarks (optional)</Label>
              <Input
                value={withdrawApproveRemarks}
                onChange={(e) => setWithdrawApproveRemarks(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setWithdrawApproveDialog({
                    open: false,
                    leave: null,
                    attendanceByDate: {},
                  })
                }
              >
                Cancel
              </Button>
              <Button type="submit" disabled={approveWithdrawMutation.isPending}>
                {approveWithdrawMutation.isPending && (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                )}
                Confirm withdraw
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default AdminLeaveRequestsPage;
