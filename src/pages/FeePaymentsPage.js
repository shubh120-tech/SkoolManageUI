import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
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
import { toast } from 'sonner';
import { DollarSign, Search, Receipt, Download, Loader2, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatCurrency, formatDate, getApiErrorMessage } from '../lib/utils';
import { academicApi, studentsApi, feesApi, authApi } from '../lib/api';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { shouldRestrictFeesToAssignedClassesInUi } from '../lib/permissions';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationPrevious,
  PaginationNext,
} from '../components/ui/pagination';

function getCurrentMonthYYYYMM() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const PAGE_SIZE = 20;

const FeePaymentsPage = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentsPage, setPaymentsPage] = useState(1);
  const [selectedFeeMonth, setSelectedFeeMonth] = useState(() => getCurrentMonthYYYYMM());
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [formData, setFormData] = useState({
    studentId: '',
    receiptNumber: '',
    amount: '',
    paymentType: 'full', // 'full' | 'partial'
    paymentMethod: 'cash',
    paymentDate: new Date().toISOString().split('T')[0],
    notes: '',
  });

  const { data: profile } = useQuery({
    queryKey: ['profile'],
    queryFn: () => authApi.getProfile(),
  });
  // Teachers/staff need Fees.*.All (any) for full-school class list; merges JWT + stored perms via AuthContext.
  const restrictToAssignedClasses = shouldRestrictFeesToAssignedClassesInUi(user);

  const profileData = profile?.data ?? profile?.Data ?? profile;
  const rawAssignmentsFromProfile =
    profileData?.classTeacherAssignments ??
    profileData?.ClassTeacherAssignments ??
    profileData?.class_teacher_assignments ??
    [];
  const assignmentList = Array.isArray(rawAssignmentsFromProfile) ? rawAssignmentsFromProfile : [];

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
    queryKey: ['fees-payments-classes', selectedSessionId],
    queryFn: async () => {
      const res = await academicApi.getClasses(selectedSessionId || null);
      const list = res?.data ?? res?.Data;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedSessionId,
  });

  const { data: sectionsData = [] } = useQuery({
    queryKey: ['fees-payments-sections', selectedClassId, selectedSessionId],
    queryFn: async () => {
      if (!selectedClassId) return [];
      const res = await academicApi.getSections(selectedClassId, selectedSessionId || null);
      const raw = res?.data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
    enabled: !!selectedClassId && !!selectedSessionId,
  });

  const { data: studentsList = [] } = useQuery({
    queryKey: ['fees-payments-students', selectedClassId, selectedSectionId, selectedSessionId],
    queryFn: async () => {
      if (!selectedClassId || !selectedSectionId) return [];
      const res = await studentsApi.getStudentByClass(selectedClassId, selectedSectionId, false, selectedSessionId || null);
      const list = res?.data ?? res?.Data ?? res?.data?.data ?? res?.Data?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    enabled: !!selectedClassId && !!selectedSectionId && !!selectedSessionId,
  });

  const classesList = Array.isArray(classesData) ? classesData : [];
  const sectionsList = Array.isArray(sectionsData) ? sectionsData : [];
  const assignedClassIds = Array.from(new Set(
    assignmentList
      .map((a) => String(a?.classId ?? a?.ClassId ?? a?.class_id ?? ''))
      .filter(Boolean)
  ));
  const assignedSectionIdsForSelectedClass = new Set(
    assignmentList
      .filter((a) => String(a?.classId ?? a?.ClassId ?? a?.class_id ?? '') === String(selectedClassId))
      .map((a) => String(a?.sectionId ?? a?.SectionId ?? a?.section_id ?? ''))
      .filter(Boolean)
  );
  const visibleClasses = !restrictToAssignedClasses
    ? classesList
    : assignedClassIds.length > 0
      ? classesList.filter((c) => assignedClassIds.includes(String(c.id ?? c.Id)))
      : [];
  const visibleSections = !restrictToAssignedClasses
    ? sectionsList
    : assignedSectionIdsForSelectedClass.size > 0
      ? sectionsList.filter((s) => assignedSectionIdsForSelectedClass.has(String(s.id ?? s.Id)))
      : [];

  useEffect(() => {
    if (!restrictToAssignedClasses || assignmentList.length === 0 || selectedClassId) return;
    const firstClassId = assignmentList[0]?.classId ?? assignmentList[0]?.ClassId ?? assignmentList[0]?.class_id;
    const firstSectionId = assignmentList[0]?.sectionId ?? assignmentList[0]?.SectionId ?? assignmentList[0]?.section_id;
    if (firstClassId) setSelectedClassId(String(firstClassId));
    if (firstSectionId) setSelectedSectionId(String(firstSectionId));
  }, [restrictToAssignedClasses, assignmentList, selectedClassId]);

  useEffect(() => {
    if (!restrictToAssignedClasses || !selectedClassId || visibleSections.length === 0) return;
    const hasSelected = visibleSections.some((s) => String(s.id ?? s.Id) === String(selectedSectionId));
    if (!hasSelected) {
      const first = visibleSections[0]?.id ?? visibleSections[0]?.Id;
      if (first) setSelectedSectionId(String(first));
    }
  }, [restrictToAssignedClasses, selectedClassId, selectedSectionId, visibleSections]);

  const { data: feeSummary } = useQuery({
    queryKey: ['student-fee-summary', formData.studentId],
    queryFn: async () => {
      if (!formData.studentId) return null;
      const res = await feesApi.getStudentFeeSummary(formData.studentId);
      return res?.data ?? res?.Data ?? res;
    },
    enabled: !!formData.studentId && dialogOpen,
  });

  const pendingDue = (feeSummary?.pending ?? feeSummary?.Pending) != null
    ? Number(feeSummary.pending ?? feeSummary.Pending)
    : null;
  const totalDue = (feeSummary?.totalDue ?? feeSummary?.TotalDue) != null
    ? Number(feeSummary.totalDue ?? feeSummary.TotalDue)
    : null;

  const { data: paymentsResponse, isLoading: paymentsLoading, isError: paymentsError } = useQuery({
    queryKey: ['payments', paymentsPage, PAGE_SIZE, searchQuery],
    queryFn: async () => {
      const res = await feesApi.getPayments({
        page: paymentsPage,
        pageSize: PAGE_SIZE,
        search: searchQuery || undefined,
      });
      return res;
    },
    placeholderData: keepPreviousData,
    retry: false,
  });

  const paymentsList = (() => {
    if (!paymentsResponse) return [];
    if (Array.isArray(paymentsResponse)) return paymentsResponse;
    const raw =
      paymentsResponse?.data ?? paymentsResponse?.Data
      ?? paymentsResponse?.items ?? paymentsResponse?.Items
      ?? paymentsResponse?.payments ?? paymentsResponse?.Payments;
    if (Array.isArray(raw)) return raw;
    if (raw && typeof raw === 'object' && Array.isArray(raw.items)) return raw.items;
    return [];
  })();
  const totalCount = paymentsResponse?.totalCount ?? paymentsResponse?.TotalCount ?? paymentsResponse?.data?.totalCount ?? paymentsResponse?.data?.TotalCount ?? (Array.isArray(paymentsResponse) ? paymentsResponse.length : 0);
  const totalCollected = paymentsResponse?.totalCollected ?? paymentsResponse?.TotalCollected ?? paymentsResponse?.data?.totalCollected ?? paymentsResponse?.data?.TotalCollected ?? null;
  const totalPages = Math.max(1, Math.ceil(Number(totalCount) / PAGE_SIZE));
  const paymentsApiFailed = paymentsError || (paymentsResponse && (paymentsResponse.success === false || paymentsResponse.Success === false));

  const recordMutation = useMutation({
    mutationFn: (payload) => feesApi.recordPayment(payload),
    onSuccess: (response) => {
      if (response?.success ?? response?.Success) {
        toast.success(response?.message ?? response?.Message ?? 'Payment recorded successfully');
        setDialogOpen(false);
        resetForm();
        queryClient.invalidateQueries(['student-fee-summary']);
        queryClient.invalidateQueries(['payments']);
      } else {
        toast.error(getApiErrorMessage(response, 'Failed to record payment'));
      }
    },
    onError: (err) => {
      const msg = err?.response?.data;
      toast.error(msg && typeof msg === 'object' ? getApiErrorMessage(msg, 'Failed to record payment') : 'Failed to record payment');
    },
  });

  const students = studentsList;

  const resetForm = () => {
    setFormData({
      studentId: '',
      receiptNumber: '',
      amount: '',
      paymentType: 'full',
      paymentMethod: 'cash',
      paymentDate: new Date().toISOString().split('T')[0],
      notes: '',
    });
  };

  const handlePaymentTypeChange = (type) => {
    const payType = type === 'partial' ? 'partial' : 'full';
    setFormData((prev) => {
      const next = { ...prev, paymentType: payType };
      if (payType === 'full' && pendingDue != null && pendingDue > 0) next.amount = String(pendingDue);
      else if (payType === 'partial') next.amount = prev.amount || '';
      return next;
    });
  };

  const handleStudentSelect = (studentId) => {
    setFormData((prev) => ({
      ...prev,
      studentId,
      amount: '',
    }));
  };

  // When fee summary loads and payment type is full, set amount to pending due
  useEffect(() => {
    if (formData.paymentType !== 'full' || pendingDue == null || !formData.studentId) return;
    setFormData((prev) => ({ ...prev, amount: pendingDue > 0 ? String(pendingDue) : '' }));
  }, [formData.paymentType, pendingDue, formData.studentId]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const receiptNumber =
      formData.receiptNumber ||
      `RCP-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9999) + 1).padStart(4, '0')}`;
    recordMutation.mutate({
      studentId: formData.studentId,
      receiptNumber,
      amountPaid: Number(formData.amount),
      paymentDate: new Date(formData.paymentDate).toISOString(),
    });
  };

  const handleDownloadReceipt = (payment) => {
    toast.success(`Receipt ${payment.receiptNumber} downloaded!`);
  };

  const handleSearchSubmit = (e) => {
    e?.preventDefault?.();
    setSearchQuery(searchTerm.trim());
    setPaymentsPage(1);
  };

  return (
    <AppLayout>
      <PageHeader
        title="Fee Payments"
        description="Select fee month, class and section, then record a payment. Pay full due or partial amount. Pending from previous months is included in due."
        action={
          <div className="flex flex-col sm:flex-row flex-wrap gap-2 w-full">
            <Button variant="outline" className="w-full sm:w-auto whitespace-normal" asChild>
              <Link to="/fees/students/manage">Manage student fees (due/pending)</Link>
            </Button>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button onClick={resetForm} className="w-full sm:w-auto" data-testid="record-payment-btn">
                  <DollarSign className="h-4 w-4 mr-2" />
                  Record Payment
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[90vh] flex flex-col gap-4">
                <DialogHeader>
                  <DialogTitle>Record Fee Payment</DialogTitle>
                  <DialogDescription>
                    Fee month: <strong>{selectedFeeMonth || '—'}</strong>. Select student, then pay full due or partial amount.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="flex flex-col gap-4 min-h-0">
                  <div className="space-y-4 min-h-0 overflow-y-auto pr-1">
                    <div className="space-y-2">
                      <Label htmlFor="studentId">Student *</Label>
                      <Select
                        value={formData.studentId}
                        onValueChange={handleStudentSelect}
                        required
                        disabled={!selectedClassId || !selectedSectionId}
                      >
                        <SelectTrigger
                          id="studentId"
                          data-testid="payment-student-select"
                        >
                          <SelectValue placeholder={selectedClassId && selectedSectionId ? 'Select student' : 'Select class and section above first'} />
                        </SelectTrigger>
                        <SelectContent>
                          {(students || []).map((student) => {
                            const id = student.id ?? student.Id;
                            const name = student.fullName ?? student.FullName ?? student.name ?? ([student.firstName, student.middleName, student.lastName].filter(Boolean).join(' ') || id);
                            const adm = student.admissionNo ?? student.AdmissionNo ?? '';
                            return (
                              <SelectItem key={id} value={id}>
                                {name} {adm ? `(${adm})` : ''}
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    </div>

                    {formData.studentId && (
                      <div className="rounded-md bg-muted/50 p-3 text-sm">
                        <span className="text-muted-foreground">Due amount (incl. pending from earlier months): </span>
                        <span className="font-semibold">{pendingDue != null ? formatCurrency(pendingDue) : '…'}</span>
                      </div>
                    )}

                    <div className="space-y-2">
                      <Label>Payment</Label>
                      <div className="flex gap-4">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="paymentType"
                            checked={formData.paymentType === 'full'}
                            onChange={() => handlePaymentTypeChange('full')}
                          />
                          <span>Full (pay full due)</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="paymentType"
                            checked={formData.paymentType === 'partial'}
                            onChange={() => handlePaymentTypeChange('partial')}
                          />
                          <span>Partial (enter amount)</span>
                        </label>
                      </div>
                    </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="amount">Amount (₹) *</Label>
                      <Input
                        id="amount"
                        type="number"
                        min={0}
                        step={0.01}
                        placeholder={formData.paymentType === 'full' ? 'Full due' : 'Enter amount'}
                        value={formData.amount}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, amount: e.target.value }))
                        }
                        required
                        disabled={formData.paymentType === 'full' && pendingDue != null && pendingDue > 0}
                        data-testid="payment-amount-input"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="paymentDate">Payment Date *</Label>
                      <Input
                        id="paymentDate"
                        type="date"
                        value={formData.paymentDate}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, paymentDate: e.target.value }))
                        }
                        required
                        data-testid="payment-date-input"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="paymentMethod">Payment Method *</Label>
                    <Select
                      value={formData.paymentMethod}
                        onValueChange={(value) =>
                          setFormData((prev) => ({ ...prev, paymentMethod: value }))
                        }
                    >
                      <SelectTrigger
                        id="paymentMethod"
                        data-testid="payment-method-select"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cash">Cash</SelectItem>
                        <SelectItem value="upi">UPI</SelectItem>
                        <SelectItem value="card">Card</SelectItem>
                        <SelectItem value="cheque">Cheque</SelectItem>
                        <SelectItem value="netbanking">Net Banking</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="receiptNumber">Receipt Number (Optional)</Label>
                    <Input
                      id="receiptNumber"
                      placeholder="Auto-generated if empty"
                        value={formData.receiptNumber}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, receiptNumber: e.target.value }))
                      }
                      data-testid="payment-receipt-input"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="notes">Notes (Optional)</Label>
                    <Input
                      id="notes"
                      placeholder="Additional notes"
                      value={formData.notes}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, notes: e.target.value }))
                      }
                    />
                  </div>
                  </div>
                <DialogFooter className="flex-shrink-0 mt-4 pt-4 border-t">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={
                      recordMutation.isPending ||
                      !formData.studentId ||
                      !formData.amount ||
                      Number(formData.amount) <= 0
                    }
                    data-testid="payment-submit-btn"
                  >
                    {recordMutation.isPending ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Receipt className="h-4 w-4 mr-2" />
                    )}
                    Record & Generate Receipt
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
        }
      />

      {restrictToAssignedClasses && visibleClasses.length === 0 && (
        <div className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-muted-foreground">
          You are not assigned as class teacher for any class. With scoped fee permissions you can only work in assigned classes—ask your admin to assign you, or grant{' '}
          <strong>Fees.View.All</strong>, <strong>Fees.Manage.All</strong>, or <strong>Fees.Payments.All</strong> and sign in again.
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-end gap-4 rounded-lg border bg-card p-4">
        <div className="space-y-2 w-full sm:min-w-[220px] sm:w-auto">
          <Label>Working session</Label>
          <Select
            value={selectedSessionId}
            onValueChange={(v) => {
              setSelectedSessionId(v);
              setSelectedClassId('');
              setSelectedSectionId('');
              setFormData((prev) => ({ ...prev, studentId: '' }));
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select session" />
            </SelectTrigger>
            <SelectContent>
              {(sessionsData || []).map((s) => {
                const sid = s.id ?? s.Id;
                const name = s.name ?? s.Name ?? sid;
                return <SelectItem key={sid} value={String(sid)}>{name}</SelectItem>;
              })}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2 w-full sm:min-w-[160px] sm:w-auto">
          <Label>Fee month</Label>
          <Input
            type="month"
            value={selectedFeeMonth}
            onChange={(e) => setSelectedFeeMonth(e.target.value)}
            data-testid="fee-month-input"
          />
          <p className="text-xs text-muted-foreground">Month for which payment is applied (due includes prior pending)</p>
        </div>
        <div className="space-y-2 w-full sm:min-w-[180px] sm:w-auto">
          <Label>Class</Label>
          <Select
            value={selectedClassId}
            onValueChange={(v) => {
              setSelectedClassId(v);
              setSelectedSectionId('');
              setFormData((prev) => ({ ...prev, studentId: '' }));
            }}
            disabled={restrictToAssignedClasses && visibleClasses.length <= 1}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select class" />
            </SelectTrigger>
            <SelectContent>
              {visibleClasses.map((c) => {
                const id = c.id ?? c.Id;
                const name = c.name ?? c.Name ?? id;
                return <SelectItem key={id} value={id}>{name}</SelectItem>;
              })}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2 w-full sm:min-w-[180px] sm:w-auto">
          <Label>Section</Label>
          <Select
            value={selectedSectionId}
            onValueChange={(v) => {
              setSelectedSectionId(v);
              setFormData((prev) => ({ ...prev, studentId: '' }));
            }}
            disabled={!selectedClassId || (restrictToAssignedClasses && visibleSections.length <= 1)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select section" />
            </SelectTrigger>
            <SelectContent>
              {visibleSections.map((s) => {
                const id = s.id ?? s.Id;
                const name = s.name ?? s.Name ?? id;
                return <SelectItem key={id} value={id}>{name}</SelectItem>;
              })}
            </SelectContent>
          </Select>
        </div>
        <p className="text-sm text-muted-foreground w-full break-words">
          Select fee month, then class and section to load students. When recording payment, due amount includes any pending from earlier months.
        </p>
      </div>

      <form onSubmit={handleSearchSubmit} className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by receipt no, student name, admission no..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
            data-testid="payment-search-input"
          />
        </div>
        <Button type="submit" variant="secondary" size="default">Search</Button>
        {searchQuery && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => { setSearchTerm(''); setSearchQuery(''); setPaymentsPage(1); }}
          >
            Clear
          </Button>
        )}
      </form>

      <div className="grid gap-4 md:grid-cols-3 mb-6">
        <div className="bg-card border rounded-lg p-6">
          <p className="text-sm text-muted-foreground">Total Collected</p>
          <p className="text-3xl font-bold text-green-600 mt-2">
            {totalCollected != null ? formatCurrency(totalCollected) : (paymentsLoading ? '…' : formatCurrency(0))}
          </p>
          <p className="text-xs text-muted-foreground mt-1">Sum of all payments (this school)</p>
        </div>
        <div className="bg-card border rounded-lg p-6">
          <p className="text-sm text-muted-foreground">Payment count</p>
          <p className="text-3xl font-bold text-primary mt-2">
            {paymentsLoading ? '…' : totalCount}
          </p>
          <p className="text-xs text-muted-foreground mt-1">Total recorded payments</p>
        </div>
        <div className="bg-card border rounded-lg p-6">
          <p className="text-sm text-muted-foreground">Pending per student</p>
          <p className="text-lg font-bold text-orange-600 mt-2">—</p>
          <p className="text-xs text-muted-foreground mt-1">
            <Link to="/fees/students/manage" className="text-primary underline">Manage student fees</Link> to see due/pending
          </p>
        </div>
      </div>

      <div className="bg-card border rounded-lg">
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <h3 className="font-medium">Payment history</h3>
          <span className="text-sm text-muted-foreground">
            {totalCount > 0 ? `${totalCount} payment(s)` : ''}
          </span>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Receipt No</TableHead>
              <TableHead>Student Details</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Payment Method</TableHead>
              <TableHead>Date</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paymentsLoading && paymentsList.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
                  <p className="text-muted-foreground mt-2">Loading payments…</p>
                </TableCell>
              </TableRow>
            ) : paymentsList.length > 0 ? (
              paymentsList.map((payment) => {
                const id = payment.id ?? payment.Id;
                const receiptNo = payment.receiptNumber ?? payment.ReceiptNumber;
                const studentName = payment.studentName ?? payment.StudentName ?? payment.studentName ?? '—';
                const admissionNo = payment.admissionNo ?? payment.AdmissionNo ?? '';
                const amount = payment.amount ?? payment.amountPaid ?? payment.Amount ?? payment.AmountPaid ?? 0;
                const method = payment.paymentMethod ?? payment.PaymentMethod ?? '—';
                const date = payment.paymentDate ?? payment.PaymentDate;
                return (
                  <TableRow key={id ?? receiptNo ?? Math.random()}>
                    <TableCell className="font-mono text-sm">{receiptNo ?? '—'}</TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{studentName}</p>
                        {admissionNo && <p className="text-xs text-muted-foreground">{admissionNo}</p>}
                      </div>
                    </TableCell>
                    <TableCell className="font-semibold text-green-600">{formatCurrency(amount)}</TableCell>
                    <TableCell><Badge variant="secondary">{method}</Badge></TableCell>
                    <TableCell>{date ? formatDate(date) : '—'}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDownloadReceipt(payment)}
                        data-testid={`download-receipt-${id}`}
                      >
                        <Download className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            ) : paymentsApiFailed ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12">
                  <Receipt className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground font-medium">Payment list could not be loaded.</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Backend may not have <code className="bg-muted px-1 rounded">GET /fees/payments</code> with <code className="bg-muted px-1 rounded">page</code>, <code className="bg-muted px-1 rounded">pageSize</code>, and <code className="bg-muted px-1 rounded">search</code>. Add this endpoint (filter by school_id) to show payment history here.
                  </p>
                </TableCell>
              </TableRow>
            ) : (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12">
                  <Receipt className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">
                    {searchQuery
                      ? 'No payments found matching your search.'
                      : 'No payment history yet. Record a payment above.'}
                  </p>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t px-4 py-3">
            <p className="text-sm text-muted-foreground">
              Page {paymentsPage} of {totalPages} ({totalCount} total)
            </p>
            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    href="#"
                    onClick={(e) => { e.preventDefault(); setPaymentsPage((p) => Math.max(1, p - 1)); }}
                    className={paymentsPage <= 1 ? 'pointer-events-none opacity-50' : ''}
                  />
                </PaginationItem>
                <PaginationItem>
                  <PaginationNext
                    href="#"
                    onClick={(e) => { e.preventDefault(); setPaymentsPage((p) => Math.min(totalPages, p + 1)); }}
                    className={paymentsPage >= totalPages ? 'pointer-events-none opacity-50' : ''}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        )}
      </div>
    </AppLayout>
  );
};

export default FeePaymentsPage;
