import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { StatsCard } from '../components/StatsCard';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { superAdminApi } from '../lib/api';
import { formatCurrency, formatDate, getApiErrorMessage } from '../lib/utils';
import { DollarSign, Wallet, TrendingUp, Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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

function pick(s, keys) {
  for (const k of keys) {
    const v = s?.[k];
    if (v != null && v !== '') return v;
  }
  return undefined;
}

const currentYear = new Date().getFullYear();

const SuperAdminExpensesPage = () => {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [search, setSearch] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState(String(currentYear));
  const [formData, setFormData] = useState({
    expenseType: '',
    frequency: 'Monthly',
    amount: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    vendor: '',
    remarks: '',
  });

  const queryParams = useMemo(
    () => ({
      page,
      pageSize,
      search: search.trim() || undefined,
      month: month ? Number(month) : undefined,
      year: year ? Number(year) : undefined,
    }),
    [page, pageSize, search, month, year]
  );

  const { data: expensePayload, isLoading } = useQuery({
    queryKey: ['superadmin-expenses', queryParams],
    queryFn: async () => {
      const res = await superAdminApi.getExpenses(queryParams);
      return res?.data ?? res?.Data ?? res ?? {};
    },
  });

  const { data: summaryRaw } = useQuery({
    queryKey: ['superadmin-expenses-summary', month, year],
    queryFn: async () => {
      const res = await superAdminApi.getExpensesSummary({
        month: month ? Number(month) : undefined,
        year: year ? Number(year) : undefined,
      });
      return res?.data ?? res?.Data ?? res ?? {};
    },
  });

  const createMutation = useMutation({
    mutationFn: (payload) => superAdminApi.createExpense(payload),
    onSuccess: (response) => {
      const ok = response?.success ?? response?.Success;
      if (!ok) {
        toast.error(getApiErrorMessage(response, 'Could not save expense'));
        return;
      }
      toast.success(response?.message || 'Expense added');
      setDialogOpen(false);
      setFormData({
        expenseType: '',
        frequency: 'Monthly',
        amount: '',
        expenseDate: new Date().toISOString().slice(0, 10),
        vendor: '',
        remarks: '',
      });
      queryClient.invalidateQueries({ queryKey: ['superadmin-expenses'] });
      queryClient.invalidateQueries({ queryKey: ['superadmin-expenses-summary'] });
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Could not save expense') : 'Could not save expense');
    },
  });

  const items = expensePayload?.items ?? expensePayload?.Items ?? [];
  const totalCount = Number(expensePayload?.totalCount ?? expensePayload?.TotalCount ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const totalCollection = Number(pick(summaryRaw, ['totalCollection', 'TotalCollection']) ?? 0);
  const totalExpenses = Number(pick(summaryRaw, ['totalExpenses', 'TotalExpenses']) ?? 0);
  const netProfitLoss = Number(pick(summaryRaw, ['netProfitLoss', 'NetProfitLoss']) ?? 0);

  return (
    <AppLayout>
      <PageHeader
        title="Expenses"
        description="Track platform expenses (domain, hosting, commission, CA, and others) and monitor profit/loss"
        action={
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Add Expense
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add expense</DialogTitle>
                <DialogDescription>Record a platform expense entry.</DialogDescription>
              </DialogHeader>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  createMutation.mutate({
                    expenseType: formData.expenseType,
                    frequency: formData.frequency,
                    amount: Number(formData.amount),
                    expenseDate: new Date(formData.expenseDate).toISOString(),
                    vendor: formData.vendor || null,
                    remarks: formData.remarks || null,
                  });
                }}
              >
                <div className="space-y-1">
                  <Label htmlFor="exp-type">Expense Type *</Label>
                  <Input
                    id="exp-type"
                    placeholder="Domain / Hosting / Commission / CA Fee / Other"
                    value={formData.expenseType}
                    onChange={(e) => setFormData({ ...formData, expenseType: e.target.value })}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="exp-frequency">Frequency *</Label>
                    <select
                      id="exp-frequency"
                      className="w-full border rounded-md h-10 px-3 bg-background"
                      value={formData.frequency}
                      onChange={(e) => setFormData({ ...formData, frequency: e.target.value })}
                    >
                      <option value="Monthly">Monthly</option>
                      <option value="Annually">Annually</option>
                      <option value="OneTime">OneTime</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="exp-amount">Amount *</Label>
                    <Input
                      id="exp-amount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={formData.amount}
                      onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="exp-date">Expense Date *</Label>
                    <Input
                      id="exp-date"
                      type="date"
                      value={formData.expenseDate}
                      onChange={(e) => setFormData({ ...formData, expenseDate: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="exp-vendor">Vendor / Payee</Label>
                    <Input
                      id="exp-vendor"
                      value={formData.vendor}
                      onChange={(e) => setFormData({ ...formData, vendor: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="exp-remarks">Remarks</Label>
                  <Input
                    id="exp-remarks"
                    value={formData.remarks}
                    onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                  />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createMutation.isPending}>
                    {createMutation.isPending ? 'Saving...' : 'Save'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
      />

      <div className="grid gap-4 md:gap-6 md:grid-cols-3 mb-6">
        <StatsCard title="Total Collection" value={formatCurrency(totalCollection)} icon={DollarSign} />
        <StatsCard title="Total Expenses" value={formatCurrency(totalExpenses)} icon={Wallet} />
        <StatsCard
          title="Net Profit / Loss"
          value={formatCurrency(netProfitLoss)}
          icon={TrendingUp}
          description={netProfitLoss >= 0 ? 'Profit' : 'Loss'}
        />
      </div>

      <div className="bg-card border rounded-lg p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
          <h3 className="font-semibold">Expense entries</h3>
          <div className="flex gap-2 flex-wrap">
            <Input
              placeholder="Search type, vendor, remarks..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="md:w-72"
            />
            <select
              className="border rounded-md h-10 px-3 bg-background"
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Months</option>
              {Array.from({ length: 12 }).map((_, i) => (
                <option key={i + 1} value={i + 1}>
                  {new Date(2000, i, 1).toLocaleString('default', { month: 'long' })}
                </option>
              ))}
            </select>
            <Input
              type="number"
              className="w-32"
              placeholder="Year"
              value={year}
              onChange={(e) => {
                setYear(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading expenses...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Expense Type</TableHead>
                  <TableHead>Frequency</TableHead>
                  <TableHead>Vendor</TableHead>
                  <TableHead>Remarks</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {Array.isArray(items) && items.length > 0 ? (
                  items.map((row) => (
                    <TableRow key={pick(row, ['id', 'Id'])}>
                      <TableCell>{formatDate(pick(row, ['expenseDate', 'ExpenseDate']))}</TableCell>
                      <TableCell className="font-medium">{pick(row, ['expenseType', 'ExpenseType'])}</TableCell>
                      <TableCell>{pick(row, ['frequency', 'Frequency'])}</TableCell>
                      <TableCell>{pick(row, ['vendor', 'Vendor']) ?? '—'}</TableCell>
                      <TableCell>{pick(row, ['remarks', 'Remarks']) ?? '—'}</TableCell>
                      <TableCell className="text-right">{formatCurrency(Number(pick(row, ['amount', 'Amount']) ?? 0))}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      No expense entries found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}

        <div className="flex justify-between items-center mt-4">
          <p className="text-xs text-muted-foreground">
            Page {page} of {totalPages} ({totalCount} records)
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              Prev
            </Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
              Next
            </Button>
          </div>
        </div>
      </div>
    </AppLayout>
  );
};

export default SuperAdminExpensesPage;
