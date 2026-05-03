import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { StatsCard } from '../components/StatsCard';
import { superAdminApi } from '../lib/api';
import { formatCurrency } from '../lib/utils';
import { DollarSign, TrendingUp, Users, UserCog, Building2, Loader2 } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { Badge } from '../components/ui/badge';
import { useState } from 'react';

function pick(s, keys) {
  for (const k of keys) {
    const v = s?.[k];
    if (v != null && v !== '') return v;
  }
  return undefined;
}

/**
 * SuperAdmin analytics page (live data from API).
 */
const SuperAdminAnalyticsPage = () => {
  const [gstInclusive, setGstInclusive] = useState(true);
  const [gstRate, setGstRate] = useState(18);
  const currentDate = new Date();
  const currentFyStart = currentDate.getMonth() >= 3 ? currentDate.getFullYear() : currentDate.getFullYear() - 1;
  const [fyStartYear, setFyStartYear] = useState(currentFyStart);
  const { data: analyticsRaw, isLoading: analyticsLoading } = useQuery({
    queryKey: ['superadmin-analytics-summary'],
    queryFn: async () => {
      const res = await superAdminApi.getAnalytics();
      return res?.data ?? res?.Data ?? res ?? {};
    },
  });

  const { data: schoolsData = [], isLoading: schoolsLoading } = useQuery({
    queryKey: ['superadmin-schools-analytics'],
    queryFn: async () => {
      const res = await superAdminApi.getSchools({ page: 1, pageSize: 500 });
      const payload = res?.data ?? res?.Data ?? res;
      const list = payload?.items ?? payload?.Items ?? payload;
      return Array.isArray(list) ? list : [];
    },
  });
  const { data: paymentsData = [], isLoading: paymentsLoading } = useQuery({
    queryKey: ['superadmin-payments-analytics'],
    queryFn: async () => {
      const res = await superAdminApi.getSubscriptionPayments(null, { page: 1, pageSize: 500 });
      const payload = res?.data ?? res?.Data ?? res;
      const list = payload?.items ?? payload?.Items ?? payload;
      return Array.isArray(list) ? list : [];
    },
  });
  const { data: expensesSummaryRaw, isLoading: expensesSummaryLoading } = useQuery({
    queryKey: ['superadmin-expenses-summary-analytics'],
    queryFn: async () => {
      const res = await superAdminApi.getExpensesSummary();
      return res?.data ?? res?.Data ?? res ?? {};
    },
  });

  const schools = Array.isArray(schoolsData) ? schoolsData : [];
  const payments = Array.isArray(paymentsData) ? paymentsData : [];
  const totalSchoolRegistered = Number(pick(analyticsRaw, ['totalSchoolRegistered', 'TotalSchoolRegistered']) ?? 0);
  const totalPendingAmount = Number(pick(analyticsRaw, ['totalPendingAmount', 'TotalPendingAmount']) ?? 0);
  const totalCollection = Number(pick(analyticsRaw, ['totalCollection', 'TotalCollection']) ?? 0);
  const totalStudents = Number(pick(analyticsRaw, ['totalStudents', 'TotalStudents']) ?? 0);
  const totalStaff = Number(pick(analyticsRaw, ['totalStaff', 'TotalStaff']) ?? 0);
  const totalExpenses = Number(pick(expensesSummaryRaw, ['totalExpenses', 'TotalExpenses']) ?? 0);
  const netPosition = totalCollection - totalExpenses;
  const now = new Date();
  const schoolsAddedThisMonth = schools.filter((s) => {
    const d = pick(s, ['createdAt', 'CreatedAt']);
    if (!d) return false;
    const dt = new Date(d);
    return dt.getMonth() === now.getMonth() && dt.getFullYear() === now.getFullYear();
  }).length;

  const monthlyCollections = useMemo(() => {
    const map = new Map();
    for (let i = 0; i < 12; i += 1) {
      const dt = new Date(fyStartYear, 3 + i, 1); // Apr (4) .. Mar (3 next year)
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      map.set(key, { label: dt.toLocaleString('default', { month: 'short', year: 'numeric' }), amount: 0 });
    }
    for (const p of payments) {
      const raw = pick(p, ['paymentDate', 'PaymentDate']);
      if (!raw) continue;
      const dt = new Date(raw);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      if (!map.has(key)) continue;
      const entry = map.get(key);
      entry.amount += Number(pick(p, ['amountPaid', 'AmountPaid']) ?? 0);
      map.set(key, entry);
    }
    return Array.from(map.values());
  }, [payments, fyStartYear]);

  const GST_RATE = gstRate / 100;
  const gstSummary = useMemo(() => {
    const totalCollected = totalCollection;
    const taxableValue = gstInclusive
      ? totalCollected / (1 + GST_RATE)
      : totalCollected;
    const gstAmount = gstInclusive
      ? totalCollected - taxableValue
      : taxableValue * GST_RATE;
    const cgst = gstAmount / 2;
    const sgst = gstAmount / 2;
    return {
      totalCollected,
      taxableValue,
      gstAmount,
      cgst,
      sgst,
    };
  }, [totalCollection, gstInclusive]);

  const monthlyGstBreakdown = useMemo(() => {
    return monthlyCollections.map((m) => {
      const taxableValue = gstInclusive
        ? m.amount / (1 + GST_RATE)
        : m.amount;
      const gstAmount = gstInclusive
        ? m.amount - taxableValue
        : taxableValue * GST_RATE;
      return {
        ...m,
        taxableValue,
        gstAmount,
        cgst: gstAmount / 2,
        sgst: gstAmount / 2,
      };
    });
  }, [monthlyCollections, gstInclusive]);

  const exportGstCsv = () => {
    const header = ['Month', 'Collected', 'Taxable Value', 'GST', 'CGST', 'SGST'];
    const rows = monthlyGstBreakdown.map((m) => [
      m.label,
      m.amount.toFixed(2),
      m.taxableValue.toFixed(2),
      m.gstAmount.toFixed(2),
      m.cgst.toFixed(2),
      m.sgst.toFixed(2),
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gst-report-fy-${fyStartYear}-${String((fyStartYear + 1) % 100).padStart(2, '0')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const topPendingSchools = useMemo(() => {
    return [...schools]
      .sort((a, b) => Number(pick(b, ['dueAmount', 'DueAmount']) ?? 0) - Number(pick(a, ['dueAmount', 'DueAmount']) ?? 0))
      .slice(0, 10);
  }, [schools]);

  const loading = analyticsLoading || schoolsLoading || paymentsLoading || expensesSummaryLoading;

  return (
    <AppLayout>
      <PageHeader
        title="SuperAdmin Analytics"
        description="Financial and operational analytics across all schools"
      />

      {loading ? (
        <div className="flex items-center gap-2 text-muted-foreground mb-8">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading analytics...
        </div>
      ) : null}

      <div className="grid gap-4 md:gap-6 md:grid-cols-2 lg:grid-cols-5 mb-8">
        <StatsCard title="Total School Registered" value={String(totalSchoolRegistered)} description="Total schools onboarded" icon={Building2} />
        <StatsCard title="Total Pending Amount" value={formatCurrency(totalPendingAmount)} description="Outstanding subscription due" icon={TrendingUp} />
        <StatsCard title="Total Collection" value={formatCurrency(totalCollection)} description="Subscription payments received" icon={DollarSign} />
        <StatsCard title="Total Students" value={String(totalStudents)} description="Across all schools" icon={Users} />
        <StatsCard title="Total Staff" value={String(totalStaff)} description="Across all schools" icon={UserCog} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3 mb-8">
        <div className="bg-card border rounded-lg p-6">
          <p className="text-sm text-muted-foreground">Schools added this month</p>
          <p className="text-3xl font-bold mt-2">{schoolsAddedThisMonth}</p>
        </div>
        <div className="bg-card border rounded-lg p-6">
          <p className="text-sm text-muted-foreground">Net position</p>
          <p className={`text-3xl font-bold mt-2 ${netPosition >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {formatCurrency(netPosition)}
          </p>
          <p className="text-xs text-muted-foreground mt-1">Collection - Expenses</p>
        </div>
        <div className="bg-card border rounded-lg p-6">
          <p className="text-sm text-muted-foreground">Monthly collection (FY month latest)</p>
          <p className="text-3xl font-bold mt-2">
            {formatCurrency(monthlyCollections.length ? monthlyCollections[monthlyCollections.length - 1].amount : 0)}
          </p>
        </div>
      </div>

      <div className="bg-card border rounded-lg p-6 mb-8">
        <h3 className="text-lg font-semibold mb-4">
          Monthly collection trend (FY {fyStartYear}-{String((fyStartYear + 1) % 100).padStart(2, '0')}, Apr-Mar)
        </h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Month</TableHead>
              <TableHead>Collection</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {monthlyCollections.map((m) => (
              <TableRow key={m.label}>
                <TableCell>{m.label}</TableCell>
                <TableCell>{formatCurrency(m.amount)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="bg-card border rounded-lg p-6 mb-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
          <h3 className="text-lg font-semibold">GST accounting summary</h3>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={gstInclusive}
                onChange={(e) => setGstInclusive(e.target.checked)}
              />
              Collected amount includes GST
            </label>
            <select
              className="border rounded-md h-9 px-2 bg-background text-sm"
              value={gstRate}
              onChange={(e) => setGstRate(Number(e.target.value))}
            >
              <option value={5}>GST 5%</option>
              <option value={12}>GST 12%</option>
              <option value={18}>GST 18%</option>
              <option value={28}>GST 28%</option>
            </select>
            <select
              className="border rounded-md h-9 px-2 bg-background text-sm"
              value={fyStartYear}
              onChange={(e) => setFyStartYear(Number(e.target.value))}
            >
              {Array.from({ length: 6 }).map((_, idx) => {
                const y = currentFyStart - idx;
                return (
                  <option key={y} value={y}>
                    FY {y}-{String((y + 1) % 100).padStart(2, '0')}
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              className="h-9 px-3 rounded-md border text-sm hover:bg-accent"
              onClick={exportGstCsv}
            >
              Export CSV
            </button>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5 mb-4">
          <StatsCard title="Total Collected" value={formatCurrency(gstSummary.totalCollected)} icon={DollarSign} />
          <StatsCard title="Taxable Value" value={formatCurrency(gstSummary.taxableValue)} icon={TrendingUp} />
          <StatsCard title="GST Amount" value={formatCurrency(gstSummary.gstAmount)} icon={TrendingUp} />
          <StatsCard title="CGST" value={formatCurrency(gstSummary.cgst)} icon={TrendingUp} />
          <StatsCard title="SGST" value={formatCurrency(gstSummary.sgst)} icon={TrendingUp} />
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Month</TableHead>
              <TableHead>Collected</TableHead>
              <TableHead>Taxable Value</TableHead>
              <TableHead>GST</TableHead>
              <TableHead>CGST</TableHead>
              <TableHead>SGST</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {monthlyGstBreakdown.map((m) => (
              <TableRow key={`gst-${m.label}`}>
                <TableCell>{m.label}</TableCell>
                <TableCell>{formatCurrency(m.amount)}</TableCell>
                <TableCell>{formatCurrency(m.taxableValue)}</TableCell>
                <TableCell>{formatCurrency(m.gstAmount)}</TableCell>
                <TableCell>{formatCurrency(m.cgst)}</TableCell>
                <TableCell>{formatCurrency(m.sgst)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="bg-card border rounded-lg p-6">
        <h3 className="text-lg font-semibold mb-4">Top pending schools</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>School</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Due Amount</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {topPendingSchools.length > 0 ? (
              topPendingSchools.map((s) => {
                const id = pick(s, ['id', 'Id']);
                const due = Number(pick(s, ['dueAmount', 'DueAmount']) ?? 0);
                const active = Boolean(pick(s, ['isActive', 'IsActive'])) && !Boolean(pick(s, ['isSoftDeleted', 'IsSoftDeleted']));
                return (
                  <TableRow key={id}>
                    <TableCell>
                      <div>
                        <p className="font-medium">{pick(s, ['name', 'Name'])}</p>
                        <p className="text-xs font-mono text-muted-foreground">{pick(s, ['code', 'Code', 'schoolCode', 'SchoolCode'])}</p>
                      </div>
                    </TableCell>
                    <TableCell>{pick(s, ['subscriptionName', 'SubscriptionName']) ?? '—'}</TableCell>
                    <TableCell>{formatCurrency(due)}</TableCell>
                    <TableCell>
                      <Badge variant={active ? 'default' : 'secondary'}>{active ? 'Active' : 'Inactive'}</Badge>
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                  No school data available.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </AppLayout>
  );
};

export default SuperAdminAnalyticsPage;
