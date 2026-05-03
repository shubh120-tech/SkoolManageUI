import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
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
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationPrevious,
  PaginationNext,
} from '../components/ui/pagination';
import { Loader2, DollarSign, History } from 'lucide-react';
import { toast } from 'sonner';
import { staffApi, reportingApi, payrollApi, authApi } from '../lib/api';
import { formatDate, getApiErrorMessage, invalidateNotificationQueries } from '../lib/utils';
import { useAuth } from '../context/AuthContext';

const MONTHS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];

const PayrollPage = () => {
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const currentYear = new Date().getFullYear();
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [year, setYear] = useState(String(currentYear));
  const [month, setMonth] = useState(String(new Date().getMonth() + 1));
  const [historySearch, setHistorySearch] = useState('');
  const [listPage, setListPage] = useState(1);
  const listPageSize = 10;
  const [salaryPayYear, setSalaryPayYear] = useState('');
  const [salaryPayMonth, setSalaryPayMonth] = useState('0');
  const [salaryPayStaffId, setSalaryPayStaffId] = useState('');
  const [salaryPaySearch, setSalaryPaySearch] = useState('');
  const [salaryPayPage, setSalaryPayPage] = useState(1);
  const salaryPayPageSize = 15;
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [selectedPayrollRow, setSelectedPayrollRow] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    date: '',
    mode: 'cash',
    referenceNo: '',
    remarks: '',
  });
  const canViewOwnPayroll =
    hasPermission('Payroll.View') || hasPermission('Payroll.History.View');
  /**
   * School-wide: staff picker, payroll-list for all staff, salary-history staff filter.
   * Only *.All (and Staff.Manage) — NOT individual Payroll.Pay / Payroll.View / Payroll.History.View.
   */
  const canViewAllPayroll =
    hasPermission('Payroll.View.All') ||
    hasPermission('Payroll.History.View.All') ||
    hasPermission('Payroll.Pay.All') ||
    hasPermission('Payroll.Generate.All') ||
    hasPermission('Staff.Manage');
  const canGeneratePayroll =
    hasPermission('Payroll.Generate') || hasPermission('Payroll.Generate.All');
  /** Can open “Record payment” (still only on rows the user is allowed to see). */
  const canRecordPayrollPayment =
    hasPermission('Payroll.Pay') ||
    hasPermission('Payroll.Pay.All') ||
    hasPermission('Staff.Manage');
  /** Monthly payroll list across all staff (reporting API) — school-wide roles only. */
  const canViewSchoolWidePayrollList = canViewAllPayroll;

  const { data: staffData = [], isLoading: staffLoading } = useQuery({
    queryKey: ['staff', { showInactive: false }],
    queryFn: async () => {
      const res = await staffApi.getStaff({ showInactive: false });
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    enabled: canViewAllPayroll,
  });
  const { data: profileRes } = useQuery({
    queryKey: ['profile'],
    queryFn: () => authApi.getProfile(),
  });
  const profileData = profileRes?.data ?? profileRes?.Data ?? profileRes ?? null;
  const profileStaffId =
    profileData?.staffId ??
    profileData?.StaffId ??
    profileData?.staff_id ??
    '';

  const ownStaff = staffData.find((s) => {
    const staffEmail = String(s.email ?? s.Email ?? '').toLowerCase();
    return !!staffEmail && staffEmail === String(user?.email ?? '').toLowerCase();
  });
  const ownStaffId = ownStaff
    ? String(ownStaff.id ?? ownStaff.Id ?? '')
    : profileStaffId
      ? String(profileStaffId)
      : '';
  const effectiveStaffId = canViewAllPayroll ? selectedStaffId : ownStaffId;
  /** Salary payment history block (API already scopes staffId when not school-wide). */
  const canViewSalaryPaymentHistory =
    hasPermission('Payroll.History.View') ||
    hasPermission('Payroll.History.View.All') ||
    canViewAllPayroll ||
    canRecordPayrollPayment ||
    (hasPermission('Payroll.View') && !!ownStaffId);
  const showSalaryPaymentHistory =
    canViewSalaryPaymentHistory && (!!ownStaffId || canViewAllPayroll);

  React.useEffect(() => {
    if (!canViewAllPayroll && ownStaffId && selectedStaffId !== ownStaffId) {
      setSelectedStaffId(ownStaffId);
    }
  }, [canViewAllPayroll, ownStaffId, selectedStaffId]);

  const {
    data: payrollSummaryRes,
    isLoading: payrollLoading,
  } = useQuery({
    queryKey: ['staff-payroll', effectiveStaffId, year],
    queryFn: async () => reportingApi.getStaffPayroll(effectiveStaffId, Number(year)),
    enabled: !!effectiveStaffId && !!year && (canViewAllPayroll || canViewOwnPayroll),
  });

  const summary =
    payrollSummaryRes?.data ??
    payrollSummaryRes?.Data ??
    payrollSummaryRes ??
    null;
  const payrollItems =
    summary?.payroll ??
    summary?.Payroll ??
    [];

  const {
    data: payrollListRes,
    isLoading: listLoading,
  } = useQuery({
    queryKey: ['payroll-list', year, month, listPage],
    queryFn: async () => {
      const res = await reportingApi.getPayrollList({
        year: Number(year),
        month: Number(month) > 0 ? Number(month) : undefined,
        page: listPage,
        pageSize: listPageSize,
      });
      return res?.data ?? res?.Data ?? res;
    },
    enabled: canViewSchoolWidePayrollList,
  });

  const payrollListItems =
    payrollListRes?.items ??
    payrollListRes?.Items ??
    [];
  const filteredPayrollHistory = Array.isArray(payrollListItems)
    ? payrollListItems.filter((row) => {
        const term = historySearch.trim().toLowerCase();
        if (!term) return true;
        const name = String(row.fullName ?? row.FullName ?? '').toLowerCase();
        const code = String(row.staffCode ?? row.StaffCode ?? '').toLowerCase();
        return name.includes(term) || code.includes(term);
      })
    : [];
  const totalCount =
    payrollListRes?.totalCount ??
    payrollListRes?.TotalCount ??
    0;
  const totalPages =
    totalCount > 0 ? Math.ceil(totalCount / listPageSize) : 1;

  const {
    data: salaryPayRes,
    isLoading: salaryPayLoading,
  } = useQuery({
    queryKey: [
      'salary-payment-history',
      salaryPayYear,
      salaryPayMonth,
      salaryPayStaffId,
      salaryPaySearch,
      salaryPayPage,
      canViewAllPayroll,
      ownStaffId,
    ],
    queryFn: async () => {
      const y =
        salaryPayYear.trim() === '' ? NaN : Number(salaryPayYear);
      const m =
        salaryPayMonth === '0' ? NaN : Number(salaryPayMonth);
      const res = await payrollApi.getSalaryPaymentHistory({
        year: Number.isFinite(y) && y > 0 ? y : undefined,
        month: Number.isFinite(m) && m >= 1 && m <= 12 ? m : undefined,
        staffId:
          canViewAllPayroll
            ? (salaryPayStaffId || undefined)
            : (ownStaffId || undefined),
        page: salaryPayPage,
        pageSize: salaryPayPageSize,
        search: salaryPaySearch.trim() || undefined,
      });
      return res?.data ?? res?.Data ?? res;
    },
    enabled: showSalaryPaymentHistory,
  });

  const salaryPayItems =
    salaryPayRes?.items ?? salaryPayRes?.Items ?? [];
  const salaryPayTotal =
    salaryPayRes?.totalCount ?? salaryPayRes?.TotalCount ?? 0;
  const salaryPayTotalPages =
    salaryPayTotal > 0 ? Math.ceil(salaryPayTotal / salaryPayPageSize) : 1;

  React.useEffect(() => {
    setSalaryPayPage(1);
  }, [salaryPayYear, salaryPayMonth, salaryPayStaffId, salaryPaySearch]);

  const generateMutation = useMutation({
    mutationFn: (payload) => payrollApi.generatePayroll(payload),
    onSuccess: (response) => {
      const ok = response?.success ?? response?.Success;
      if (ok) {
        toast.success(response?.message || 'Payroll generated successfully.');
        queryClient.invalidateQueries({
          queryKey: ['staff-payroll', effectiveStaffId, year],
        });
        queryClient.invalidateQueries({
          queryKey: ['payroll-list', year, month],
        });
        queryClient.invalidateQueries({ queryKey: ['salary-payment-history'] });
        invalidateNotificationQueries(queryClient);
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to generate payroll'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? getApiErrorMessage(msg, 'Failed to generate payroll')
          : 'Failed to generate payroll'
      );
    },
  });

  const paymentMutation = useMutation({
    mutationFn: (payload) => payrollApi.recordStaffPayment(payload),
    onSuccess: (response) => {
      if (response?.success ?? response?.Success) {
        toast.success(response?.message || 'Payment recorded.');
        setPaymentDialogOpen(false);
        setSelectedPayrollRow(null);
        setPaymentForm({
          amount: '',
          date: '',
          mode: 'cash',
          referenceNo: '',
          remarks: '',
        });
        queryClient.invalidateQueries({ queryKey: ['payroll-list', year, month] });
        queryClient.invalidateQueries({ queryKey: ['salary-payment-history'] });
        if (selectedPayrollRow?.staffId ?? selectedPayrollRow?.StaffId) {
          queryClient.invalidateQueries({
            queryKey: ['staff-payroll', String(selectedPayrollRow.staffId ?? selectedPayrollRow.StaffId), year],
          });
        }
        invalidateNotificationQueries(queryClient);
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to record payment'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(
        msg && typeof msg === 'object'
          ? getApiErrorMessage(msg, 'Failed to record payment')
          : 'Failed to record payment'
      );
    },
  });

  const handleGenerate = () => {
    if (!canGeneratePayroll) {
      toast.error('You do not have permission to generate payroll.');
      return;
    }
    if (!year || Number.isNaN(Number(year))) {
      toast.error('Enter a valid year.');
      return;
    }
    if (!month || Number(month) < 1) {
      toast.error('Select a month.');
      return;
    }

    const staffIdForGenerate = canViewAllPayroll
      ? (selectedStaffId || null)
      : (ownStaffId || null);
    if (!staffIdForGenerate && !hasPermission('Payroll.Generate.All')) {
      toast.error('Select a staff member or link your staff profile to generate payroll.');
      return;
    }
    const generateForAllStaff =
      hasPermission('Payroll.Generate.All') &&
      canViewAllPayroll &&
      !selectedStaffId;

    const payload = {
      staffId: staffIdForGenerate,
      year: Number(year),
      month: Number(month),
      generateForAllStaff,
    };

    generateMutation.mutate(payload);
  };

  const selectedStaff =
    staffData.find((s) => String(s.id ?? s.Id) === String(selectedStaffId)) ?? null;

  return (
    <AppLayout>
      <PageHeader
        title="Payroll"
        description="Generate and view payroll for staff."
      />

      <div className="bg-card border rounded-lg p-6 space-y-6">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2">
            <label className="text-sm font-medium">Staff</label>
            <Select
              value={canViewAllPayroll ? selectedStaffId : effectiveStaffId}
              onValueChange={(v) => setSelectedStaffId(v)}
              disabled={!canViewAllPayroll}
            >
              <SelectTrigger>
                <SelectValue placeholder={staffLoading ? 'Loading staff...' : 'Select staff'} />
              </SelectTrigger>
              <SelectContent>
                {(canViewAllPayroll ? staffData : ownStaff ? [ownStaff] : []).map((s) => (
                  <SelectItem key={s.id ?? s.Id} value={String(s.id ?? s.Id)}>
                    {s.fullName ?? s.FullName ?? s.name ?? s.Name ?? '—'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Year</label>
            <Input
              type="number"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              min="2000"
              max="2100"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Month (for generation)</label>
            <Select value={month} onValueChange={(v) => setMonth(v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">All months (history)</SelectItem>
                {MONTHS.map((m) => (
                  <SelectItem key={m.value} value={String(m.value)}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {canGeneratePayroll ? (
            <Button
              onClick={handleGenerate}
              disabled={generateMutation.isPending}
            >
              {generateMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <DollarSign className="h-4 w-4 mr-2" />
              )}
              Generate payroll
            </Button>
          ) : null}
          {selectedStaff && (
            <p className="text-sm text-muted-foreground">
              Viewing payroll for{' '}
              <span className="font-medium">
                {selectedStaff.fullName ?? selectedStaff.FullName ?? selectedStaff.name}
              </span>{' '}
              ({year})
            </p>
          )}
        </div>

        <div className="border rounded-lg">
          {payrollLoading && effectiveStaffId ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : !effectiveStaffId ? (
            <div className="p-8 text-center text-muted-foreground">
              {canViewAllPayroll ? 'Select a staff member to view payroll.' : 'No linked staff profile found for this user.'}
            </div>
          ) : Array.isArray(payrollItems) && payrollItems.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Month</TableHead>
                  <TableHead>Gross Amount</TableHead>
                  <TableHead>Net Amount</TableHead>
                  <TableHead>Pending</TableHead>
                  <TableHead>Generated On</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payrollItems.map((item, idx) => (
                  <TableRow key={idx}>
                    <TableCell>
                      {MONTHS.find((m) => m.value === (item.month ?? item.Month))?.label ??
                        (item.month ?? item.Month)}
                    </TableCell>
                    <TableCell>{Number(item.grossAmount ?? item.GrossAmount ?? 0).toFixed(2)}</TableCell>
                    <TableCell>{Number(item.netAmount ?? item.NetAmount ?? 0).toFixed(2)}</TableCell>
                    <TableCell>
                      {Number(item.pendingAmount ?? item.PendingAmount ?? 0).toFixed(2)}
                    </TableCell>
                    <TableCell>
                      {formatDate(item.generatedOn ?? item.GeneratedOn)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="p-8 text-center text-muted-foreground">
              No payroll records found for this staff and year.
            </div>
          )}
        </div>

        {showSalaryPaymentHistory ? (
          <div className="mt-8 border rounded-lg">
            <div className="px-4 py-3 border-b flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold flex items-center gap-2">
                  <History className="h-4 w-4" />
                  Salary payment history
                </h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Each row is a recorded payment (cash, bank, etc.) toward a payroll month.
                  {!canViewAllPayroll
                    ? ' Showing your payments only.'
                    : null}
                </p>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Year</label>
                  <Input
                    type="number"
                    className="h-8 w-[100px]"
                    placeholder="All"
                    value={salaryPayYear}
                    onChange={(e) => setSalaryPayYear(e.target.value)}
                    min="2000"
                    max="2100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Month</label>
                  <Select
                    value={salaryPayMonth}
                    onValueChange={(v) => setSalaryPayMonth(v)}
                  >
                    <SelectTrigger className="h-8 w-[140px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">All months</SelectItem>
                      {MONTHS.map((m) => (
                        <SelectItem key={m.value} value={String(m.value)}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {canViewAllPayroll ? (
                  <div className="space-y-1 min-w-[160px]">
                    <label className="text-xs text-muted-foreground">Staff</label>
                    <Select
                      value={salaryPayStaffId || '__all__'}
                      onValueChange={(v) =>
                        setSalaryPayStaffId(v === '__all__' ? '' : v)
                      }
                    >
                      <SelectTrigger className="h-8">
                        <SelectValue placeholder="All staff" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__all__">All staff</SelectItem>
                        {staffData.map((s) => (
                          <SelectItem
                            key={s.id ?? s.Id}
                            value={String(s.id ?? s.Id)}
                          >
                            {s.fullName ?? s.FullName ?? '—'}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Search</label>
                  <Input
                    className="h-8 w-[180px]"
                    placeholder="Name or code"
                    value={salaryPaySearch}
                    onChange={(e) => setSalaryPaySearch(e.target.value)}
                  />
                </div>
              </div>
            </div>
            {salaryPayLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : Array.isArray(salaryPayItems) && salaryPayItems.length > 0 ? (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Payment date</TableHead>
                      {canViewAllPayroll ? <TableHead>Staff</TableHead> : null}
                      <TableHead>Code</TableHead>
                      <TableHead>For period</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead>Reference</TableHead>
                      <TableHead>Remarks</TableHead>
                      <TableHead>Recorded</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {salaryPayItems.map((row, idx) => (
                      <TableRow key={row.id ?? row.Id ?? idx}>
                        <TableCell className="text-sm whitespace-nowrap">
                          {formatDate(
                            row.paymentDate ?? row.PaymentDate
                          )}
                        </TableCell>
                        {canViewAllPayroll ? (
                          <TableCell className="text-sm">
                            {row.fullName ?? row.FullName ?? '—'}
                          </TableCell>
                        ) : null}
                        <TableCell className="font-mono text-xs">
                          {row.staffCode ?? row.StaffCode ?? '—'}
                        </TableCell>
                        <TableCell className="text-sm whitespace-nowrap">
                          {MONTHS.find(
                            (m) =>
                              m.value === (row.month ?? row.Month)
                          )?.label ?? (row.month ?? row.Month)}{' '}
                          {row.year ?? row.Year}
                        </TableCell>
                        <TableCell className="font-medium">
                          {Number(
                            row.amountPaid ?? row.AmountPaid ?? 0
                          ).toFixed(2)}
                        </TableCell>
                        <TableCell className="text-sm capitalize">
                          {row.paymentMode ?? row.PaymentMode ?? '—'}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground max-w-[120px] truncate" title={row.referenceNo ?? row.ReferenceNo ?? ''}>
                          {row.referenceNo ?? row.ReferenceNo ?? '—'}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground max-w-[140px] truncate" title={row.remarks ?? row.Remarks ?? ''}>
                          {row.remarks ?? row.Remarks ?? '—'}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {formatDate(row.recordedAt ?? row.RecordedAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {salaryPayTotalPages > 1 ? (
                  <div className="flex items-center justify-between border-t px-4 py-3">
                    <p className="text-xs text-muted-foreground">
                      Page {salaryPayPage} of {salaryPayTotalPages} ({salaryPayTotal}{' '}
                      payments)
                    </p>
                    <Pagination>
                      <PaginationContent>
                        <PaginationItem>
                          <PaginationPrevious
                            href="#"
                            onClick={(e) => {
                              e.preventDefault();
                              setSalaryPayPage((p) => Math.max(1, p - 1));
                            }}
                            className={
                              salaryPayPage <= 1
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
                              setSalaryPayPage((p) =>
                                Math.min(salaryPayTotalPages, p + 1)
                              );
                            }}
                            className={
                              salaryPayPage >= salaryPayTotalPages
                                ? 'pointer-events-none opacity-50'
                                : ''
                            }
                          />
                        </PaginationItem>
                      </PaginationContent>
                    </Pagination>
                  </div>
                ) : (
                  <div className="px-4 py-2 border-t text-xs text-muted-foreground">
                    {salaryPayTotal} payment{salaryPayTotal === 1 ? '' : 's'} total
                  </div>
                )}
              </>
            ) : (
              <div className="p-8 text-center text-muted-foreground text-sm">
                No salary payments recorded yet for these filters.
              </div>
            )}
          </div>
        ) : null}

        {canViewSchoolWidePayrollList ? (
        <div className="mt-8 border rounded-lg">
          <div className="px-4 py-3 border-b flex items-center justify-between">
            <h2 className="text-sm font-semibold">All staff payroll</h2>
            <div className="flex items-center gap-2">
              <Input
                placeholder="Search teacher/staff..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                className="h-8 w-[220px]"
              />
              <p className="text-xs text-muted-foreground">
                Showing {filteredPayrollHistory.length} of {totalCount} records (this page)
              </p>
            </div>
          </div>
          {listLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : Array.isArray(filteredPayrollHistory) && filteredPayrollHistory.length > 0 ? (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Staff Code</TableHead>
                    <TableHead>Staff Name</TableHead>
                    <TableHead>Month</TableHead>
                    <TableHead>Year</TableHead>
                    <TableHead>Gross</TableHead>
                    <TableHead>Deduction</TableHead>
                    <TableHead>Net</TableHead>
                    <TableHead>Generated On</TableHead>
                    <TableHead>Pending</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPayrollHistory.map((row, idx) => {
                    const pending =
                      Number(row.pendingAmount ?? row.PendingAmount ?? 0) || 0;
                    const payrollRecordId =
                      row.payrollRecordId ?? row.PayrollRecordId;
                    const staffId = row.staffId ?? row.StaffId;
                    return (
                      <TableRow key={idx}>
                        <TableCell className="font-mono text-xs">
                          {row.staffCode ?? row.StaffCode ?? '—'}
                        </TableCell>
                        <TableCell className="text-sm">
                          {row.fullName ?? row.FullName ?? '—'}
                        </TableCell>
                        <TableCell>
                          {MONTHS.find((m) => m.value === (row.month ?? row.Month))?.label ??
                            (row.month ?? row.Month)}
                        </TableCell>
                        <TableCell>{row.year ?? row.Year}</TableCell>
                        <TableCell>
                          {Number(row.grossAmount ?? row.GrossAmount ?? 0).toFixed(2)}
                        </TableCell>
                        <TableCell>
                          {Number(row.deduction ?? row.Deduction ?? 0).toFixed(2)}
                        </TableCell>
                        <TableCell>
                          {Number(row.netAmount ?? row.NetAmount ?? 0).toFixed(2)}
                        </TableCell>
                        <TableCell>
                          {formatDate(row.generatedOn ?? row.GeneratedOn)}
                        </TableCell>
                        <TableCell>
                          {pending > 0 ? (
                            <span className="text-red-600 font-semibold">
                              {pending.toFixed(2)}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">0.00</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {canRecordPayrollPayment && pending > 0 && payrollRecordId != null && payrollRecordId !== '' && staffId ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                const today = new Date();
                                const dateStr = today.toISOString().slice(0, 10);
                                setSelectedPayrollRow(row);
                                setPaymentForm({
                                  amount: pending.toFixed(2),
                                  date: dateStr,
                                  mode: 'cash',
                                  referenceNo: '',
                                  remarks: '',
                                });
                                setPaymentDialogOpen(true);
                              }}
                            >
                              Record payment
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t px-4 py-3">
                  <p className="text-xs text-muted-foreground">
                    Page {listPage} of {totalPages}
                  </p>
                  <Pagination>
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            setListPage((p) => Math.max(1, p - 1));
                          }}
                          className={listPage <= 1 ? 'pointer-events-none opacity-50' : ''}
                        />
                      </PaginationItem>
                      <PaginationItem>
                        <PaginationNext
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            setListPage((p) => Math.min(totalPages, p + 1));
                          }}
                          className={listPage >= totalPages ? 'pointer-events-none opacity-50' : ''}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                </div>
              )}
            </>
          ) : (
            <div className="p-8 text-center text-muted-foreground">
              {historySearch
                ? 'No payroll history found for that teacher/staff search.'
                : 'No payroll records found for the selected year/month.'}
            </div>
          )}
        </div>
        ) : null}
      </div>

      {paymentDialogOpen && selectedPayrollRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-card border rounded-lg shadow-lg w-full max-w-md p-6 space-y-4">
            <h2 className="text-lg font-semibold">Record payment</h2>
            <p className="text-sm text-muted-foreground">
              {selectedPayrollRow.fullName ?? selectedPayrollRow.FullName ?? 'Staff'} –{' '}
              {MONTHS.find((m) => m.value === (selectedPayrollRow.month ?? selectedPayrollRow.Month))?.label ??
                (selectedPayrollRow.month ?? selectedPayrollRow.Month)}{' '}
              {selectedPayrollRow.year ?? selectedPayrollRow.Year}
            </p>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-sm font-medium">Amount</label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={paymentForm.amount}
                  onChange={(e) =>
                    setPaymentForm((f) => ({ ...f, amount: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Payment date</label>
                <Input
                  type="date"
                  value={paymentForm.date}
                  onChange={(e) =>
                    setPaymentForm((f) => ({ ...f, date: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Mode</label>
                <Input
                  value={paymentForm.mode}
                  onChange={(e) =>
                    setPaymentForm((f) => ({ ...f, mode: e.target.value }))
                  }
                  placeholder="cash / bank / UPI"
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Reference no</label>
                <Input
                  value={paymentForm.referenceNo}
                  onChange={(e) =>
                    setPaymentForm((f) => ({ ...f, referenceNo: e.target.value }))
                  }
                  placeholder="Transaction or cheque no (optional)"
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Remarks</label>
                <Input
                  value={paymentForm.remarks}
                  onChange={(e) =>
                    setPaymentForm((f) => ({ ...f, remarks: e.target.value }))
                  }
                  placeholder="Optional"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => {
                  setPaymentDialogOpen(false);
                  setSelectedPayrollRow(null);
                }}
              >
                Cancel
              </Button>
              <Button
                onClick={() => {
                  const payrollRecordId =
                    selectedPayrollRow.payrollRecordId ??
                    selectedPayrollRow.PayrollRecordId;
                  const staffId =
                    selectedPayrollRow.staffId ?? selectedPayrollRow.StaffId;
                  if (!payrollRecordId || !staffId) {
                    toast.error('Missing payroll record id or staff id');
                    return;
                  }
                  const amount = Number(paymentForm.amount);
                  if (!amount || amount <= 0) {
                    toast.error('Enter a valid amount.');
                    return;
                  }
                  const paymentDate = paymentForm.date
                    ? new Date(paymentForm.date)
                    : new Date();
                  paymentMutation.mutate({
                    payrollRecordId,
                    staffId,
                    amountPaid: amount,
                    paymentDate: paymentDate.toISOString(),
                    paymentMode: paymentForm.mode || 'cash',
                    referenceNo: paymentForm.referenceNo || null,
                    remarks: paymentForm.remarks || null,
                  });
                }}
                disabled={paymentMutation.isPending}
              >
                {paymentMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : null}
                Save
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
};

export default PayrollPage;

