import React, { useMemo, useState } from 'react';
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
import { formatCurrency, formatDate, getApiErrorMessage } from '../lib/utils';
import { Plus, Loader2, History } from 'lucide-react';
import { toast } from 'sonner';

function pick(s, keys) {
  for (const k of keys) {
    const v = s?.[k];
    if (v != null && v !== '') return v;
  }
  return undefined;
}

const SuperAdminSubscriptionPaymentsPage = () => {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedHistorySchool, setSelectedHistorySchool] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('all');
  const [pendingPage, setPendingPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const schoolsPageSize = 10;
  const historyPageSize = 8;
  const [formData, setFormData] = useState({
    schoolId: '',
    amountPaid: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMode: '',
    referenceNo: '',
    remarks: '',
  });

  const { data: schoolsData = [], isLoading: schoolsLoading } = useQuery({
    queryKey: ['superadmin-schools'],
    queryFn: async () => {
      const res = await superAdminApi.getSchools();
      const payload = res?.data ?? res?.Data ?? res;
      const list = payload?.items ?? payload?.Items ?? payload;
      return Array.isArray(list) ? list : [];
    },
  });
  const schools = Array.isArray(schoolsData) ? schoolsData : [];

  const { data: paymentsData = [], isLoading: paymentsLoading } = useQuery({
    queryKey: ['superadmin-subscription-payments'],
    queryFn: async () => {
      const res = await superAdminApi.getSubscriptionPayments();
      const payload = res?.data ?? res?.Data ?? res;
      const list = payload?.items ?? payload?.Items ?? payload;
      return Array.isArray(list) ? list : [];
    },
  });
  const payments = Array.isArray(paymentsData) ? paymentsData : [];

  const filteredSchools = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return schools
      .filter((s) => {
        const due = Number(pick(s, ['dueAmount', 'DueAmount']) ?? 0);
        if (schoolFilter === 'pending' && due <= 0) return false;
        if (!q) return true;
        const name = String(pick(s, ['name', 'Name']) ?? '').toLowerCase();
        const code = String(pick(s, ['code', 'Code', 'schoolCode', 'SchoolCode']) ?? '').toLowerCase();
        return name.includes(q) || code.includes(q);
      })
      .sort((a, b) =>
        String(pick(a, ['name', 'Name']) || '').localeCompare(String(pick(b, ['name', 'Name']) || ''))
      );
  }, [schools, schoolFilter, searchTerm]);
  const pagedSchools = useMemo(() => {
    const start = (pendingPage - 1) * schoolsPageSize;
    return filteredSchools.slice(start, start + schoolsPageSize);
  }, [filteredSchools, pendingPage]);
  const totalSchoolsPages = Math.max(1, Math.ceil(filteredSchools.length / schoolsPageSize));

  const recentPayments = useMemo(() => {
    return [...payments]
      .sort(
        (a, b) =>
          new Date(pick(b, ['paymentDate', 'PaymentDate']) || 0).getTime() -
          new Date(pick(a, ['paymentDate', 'PaymentDate']) || 0).getTime()
      )
      .slice(0, 10);
  }, [payments]);

  const selectedSchoolPayments = useMemo(() => {
    if (!selectedHistorySchool) return [];
    const id = pick(selectedHistorySchool, ['id', 'Id']);
    return payments
      .filter((p) => pick(p, ['schoolId', 'SchoolId']) === id)
      .sort(
        (a, b) =>
          new Date(pick(b, ['paymentDate', 'PaymentDate']) || 0).getTime() -
          new Date(pick(a, ['paymentDate', 'PaymentDate']) || 0).getTime()
      );
  }, [payments, selectedHistorySchool]);
  const pagedSelectedSchoolPayments = useMemo(() => {
    const start = (historyPage - 1) * historyPageSize;
    return selectedSchoolPayments.slice(start, start + historyPageSize);
  }, [selectedSchoolPayments, historyPage]);
  const totalHistoryPages = Math.max(1, Math.ceil(selectedSchoolPayments.length / historyPageSize));

  const openPayDialog = (school) => {
    const schoolId = pick(school, ['id', 'Id']);
    const due = Number(pick(school, ['dueAmount', 'DueAmount']) ?? 0);
    setFormData({
      schoolId: schoolId ?? '',
      amountPaid: due > 0 ? String(due) : '',
      paymentDate: new Date().toISOString().slice(0, 10),
      paymentMode: '',
      referenceNo: '',
      remarks: '',
    });
    setDialogOpen(true);
  };

  const recordMutation = useMutation({
    mutationFn: (payload) => superAdminApi.recordSubscriptionPayment(payload),
    onSuccess: (response) => {
      const ok = response?.success ?? response?.Success;
      if (ok) {
        toast.success(response.message || 'Payment recorded');
        setDialogOpen(false);
        setFormData({
          schoolId: '',
          amountPaid: '',
          paymentDate: new Date().toISOString().slice(0, 10),
          paymentMode: '',
          referenceNo: '',
          remarks: '',
        });
        queryClient.invalidateQueries({ queryKey: ['superadmin-subscription-payments'] });
        queryClient.invalidateQueries({ queryKey: ['superadmin-schools'] });
      } else {
        toast.error(getApiErrorMessage(response, 'Could not record payment'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Could not record payment') : 'Could not record payment');
    },
  });
  const reminderMutation = useMutation({
    mutationFn: (payload) => superAdminApi.sendSubscriptionReminder(payload),
    onSuccess: (response) => {
      const ok = response?.success ?? response?.Success;
      if (ok) toast.success(response.message || 'Reminder sent');
      else toast.error(getApiErrorMessage(response, 'Could not send reminder'));
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Could not send reminder') : 'Could not send reminder');
    },
  });

  return (
    <AppLayout>
      <PageHeader
        title="Subscription Payments"
        description="Record school subscription payments and view payment history"
        action={
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Record Payment
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Record subscription payment</DialogTitle>
                <DialogDescription>Link payment to school's active subscription.</DialogDescription>
              </DialogHeader>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  recordMutation.mutate({
                    schoolId: formData.schoolId,
                    amountPaid: Number(formData.amountPaid),
                    paymentDate: new Date(formData.paymentDate).toISOString(),
                    paymentMode: formData.paymentMode || null,
                    referenceNo: formData.referenceNo || null,
                    remarks: formData.remarks || null,
                  });
                }}
              >
                <div className="space-y-1">
                  <Label htmlFor="pay-school">School *</Label>
                  <select
                    id="pay-school"
                    className="w-full border rounded-md h-10 px-3 bg-background"
                    value={formData.schoolId}
                    onChange={(e) => setFormData({ ...formData, schoolId: e.target.value })}
                    required
                  >
                    <option value="">Select school</option>
                    {schools.map((s) => {
                      const id = pick(s, ['id', 'Id']);
                      const name = pick(s, ['name', 'Name']);
                      const due = Number(pick(s, ['dueAmount', 'DueAmount']) ?? 0);
                      return <option key={id} value={id}>{name} ({formatCurrency(due)} due)</option>;
                    })}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="pay-amount">Amount *</Label>
                    <Input id="pay-amount" type="number" value={formData.amountPaid} onChange={(e) => setFormData({ ...formData, amountPaid: e.target.value })} required />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="pay-date">Payment Date *</Label>
                    <Input id="pay-date" type="date" value={formData.paymentDate} onChange={(e) => setFormData({ ...formData, paymentDate: e.target.value })} required />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="pay-mode">Payment Mode</Label>
                    <Input id="pay-mode" value={formData.paymentMode} onChange={(e) => setFormData({ ...formData, paymentMode: e.target.value })} placeholder="UPI / Bank / Cash" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="pay-ref">Reference</Label>
                    <Input id="pay-ref" value={formData.referenceNo} onChange={(e) => setFormData({ ...formData, referenceNo: e.target.value })} />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pay-remarks">Remarks</Label>
                  <Input id="pay-remarks" value={formData.remarks} onChange={(e) => setFormData({ ...formData, remarks: e.target.value })} />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={recordMutation.isPending}>
                    {recordMutation.isPending ? 'Saving...' : 'Save Payment'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
      />

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              Payment history - {pick(selectedHistorySchool, ['name', 'Name']) ?? 'School'}
            </DialogTitle>
            <DialogDescription>
              Showing payment history for selected school.
            </DialogDescription>
          </DialogHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead>Reference</TableHead>
                <TableHead>Remarks</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagedSelectedSchoolPayments.length > 0 ? (
                pagedSelectedSchoolPayments.map((p) => (
                  <TableRow key={pick(p, ['id', 'Id'])}>
                    <TableCell>{formatDate(pick(p, ['paymentDate', 'PaymentDate']))}</TableCell>
                    <TableCell>{formatCurrency(Number(pick(p, ['amountPaid', 'AmountPaid']) ?? 0))}</TableCell>
                    <TableCell>{pick(p, ['paymentMode', 'PaymentMode']) ?? '—'}</TableCell>
                    <TableCell>{pick(p, ['referenceNo', 'ReferenceNo']) ?? '—'}</TableCell>
                    <TableCell>{pick(p, ['remarks', 'Remarks']) ?? '—'}</TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                    No payments found for this school.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <div className="flex justify-between items-center mt-4">
            <p className="text-xs text-muted-foreground">
              Page {historyPage} of {totalHistoryPages}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={historyPage <= 1} onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}>Prev</Button>
              <Button variant="outline" size="sm" disabled={historyPage >= totalHistoryPages} onClick={() => setHistoryPage((p) => Math.min(totalHistoryPages, p + 1))}>Next</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <div className="bg-card border rounded-lg p-6 mb-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
          <h3 className="font-semibold">School subscriptions</h3>
          <div className="flex gap-2">
            <Input
              placeholder="Search by school name or code..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPendingPage(1);
              }}
              className="md:w-72"
            />
            <select
              className="border rounded-md h-10 px-3 bg-background"
              value={schoolFilter}
              onChange={(e) => {
                setSchoolFilter(e.target.value);
                setPendingPage(1);
              }}
            >
              <option value="all">All schools</option>
              <option value="pending">Only pending schools</option>
            </select>
          </div>
        </div>
        {schoolsLoading ? (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        ) : filteredSchools.length === 0 ? (
          <p className="text-sm text-muted-foreground">No pending due currently.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>School</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Due Amount</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedSchools.map((s) => {
                  const due = Number(pick(s, ['dueAmount', 'DueAmount']) ?? 0);
                  const hasDue = due > 0;
                  return (
                    <TableRow key={pick(s, ['id', 'Id'])}>
                      <TableCell>
                        <div>
                          <p className="font-medium">{pick(s, ['name', 'Name'])}</p>
                          <p className="text-xs text-muted-foreground font-mono">{pick(s, ['code', 'Code', 'schoolCode', 'SchoolCode'])}</p>
                        </div>
                      </TableCell>
                      <TableCell>{pick(s, ['subscriptionName', 'SubscriptionName']) ?? 'No plan'}</TableCell>
                      <TableCell>
                        <Badge variant={hasDue ? 'secondary' : 'outline'}>
                          {formatCurrency(due)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedHistorySchool(s);
                              setHistoryPage(1);
                              setHistoryOpen(true);
                            }}
                          >
                            <History className="h-4 w-4 mr-1" />
                            History
                          </Button>
                          <Button
                            variant="default"
                            size="sm"
                            disabled={!hasDue}
                            onClick={() => openPayDialog(s)}
                          >
                            Pay
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={!hasDue || reminderMutation.isPending}
                            onClick={() => {
                              reminderMutation.mutate({
                                schoolId: pick(s, ['id', 'Id']),
                                message: `Dear ${pick(s, ['name', 'Name'])}, your subscription payment is pending. Please clear the due amount.`,
                              });
                            }}
                          >
                            Reminder
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
        {filteredSchools.length > 0 && (
          <div className="flex justify-between items-center mt-4">
            <p className="text-xs text-muted-foreground">
              Page {pendingPage} of {totalSchoolsPages}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={pendingPage <= 1} onClick={() => setPendingPage((p) => Math.max(1, p - 1))}>Prev</Button>
              <Button variant="outline" size="sm" disabled={pendingPage >= totalSchoolsPages} onClick={() => setPendingPage((p) => Math.min(totalSchoolsPages, p + 1))}>Next</Button>
            </div>
          </div>
        )}
      </div>

      <div className="bg-card border rounded-lg p-6 mb-6">
        <h3 className="font-semibold mb-3">Recent payments (last 10)</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>School</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Mode</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {recentPayments.length > 0 ? (
              recentPayments.map((p) => (
                <TableRow key={pick(p, ['id', 'Id'])}>
                  <TableCell className="font-medium">{pick(p, ['schoolName', 'SchoolName'])}</TableCell>
                  <TableCell>{formatDate(pick(p, ['paymentDate', 'PaymentDate']))}</TableCell>
                  <TableCell>{formatCurrency(Number(pick(p, ['amountPaid', 'AmountPaid']) ?? 0))}</TableCell>
                  <TableCell>{pick(p, ['paymentMode', 'PaymentMode']) ?? '—'}</TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                  No recent payments.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </AppLayout>
  );
};

export default SuperAdminSubscriptionPaymentsPage;
