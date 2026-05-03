import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/button';
import { Label } from '../components/ui/label';
import { Calendar } from '../components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '../components/ui/popover';
import { ToggleGroup, ToggleGroupItem } from '../components/ui/toggle-group';
import { toast } from 'sonner';
import { CalendarIcon, Save, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import { cn, getApiErrorMessage } from '../lib/utils';
import { staffApi, attendanceApi, authApi } from '../lib/api';
import { normalizeUserPermissions } from '../lib/permissions';
import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert';
import { useAuth } from '../context/AuthContext';
import {
  formatDateToIndiaYmd,
  getIndiaTodayYmd,
  compareYmd,
} from '../lib/indiaDate';

const STATUS_API = { present: 'Present', absent: 'Absent', leave: 'Leave' };

function recordToStatus(r) {
  const st = (r.status ?? r.Status ?? '').toString().trim();
  const low = st.toLowerCase();
  if (low === 'leave') return 'leave';
  if (low === 'absent') return 'absent';
  if (low === 'present') return 'present';
  const ip = r.isPresent ?? r.IsPresent;
  return ip ? 'present' : 'absent';
}

function permissionListIncludes(list, key) {
  const k = String(key).trim().toLowerCase();
  if (!k || !Array.isArray(list)) return false;
  return list.some((p) => String(p).trim().toLowerCase() === k);
}

const StaffAttendancePage = () => {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const { data: profile } = useQuery({
    queryKey: ['profile'],
    queryFn: () => authApi.getProfile(),
  });
  const profileData = profile?.data ?? profile?.Data ?? profile;
  const profilePermissionList = normalizeUserPermissions(profileData, null);
  const canEditPast =
    hasPermission('CanEditPastAttendance') ||
    permissionListIncludes(profilePermissionList, 'CanEditPastAttendance');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [attendance, setAttendance] = useState({});

  const {
    data: staffList = [],
    isLoading,
    isError: staffListError,
    error: staffListQueryError,
  } = useQuery({
    queryKey: ['staff-for-attendance'],
    queryFn: async () => {
      const res = await staffApi.getStaff({ showInactive: false });
      const ok = res?.success ?? res?.Success ?? true;
      if (ok === false) {
        throw new Error(getApiErrorMessage(res, 'Could not load staff list'));
      }
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    retry: false,
  });

  const staffListErrorMessage = staffListError
    ? staffListQueryError instanceof Error
      ? staffListQueryError.message
      : typeof staffListQueryError === 'string'
        ? staffListQueryError
        : 'Could not load staff. Ensure you have Attendance.Staff.Manage and the API allows GET /staff for that permission.'
    : null;

  const dateStr = selectedDate ? formatDateToIndiaYmd(selectedDate) : '';
  const todayIndia = getIndiaTodayYmd();
  const dateIsPastIndia = dateStr && compareYmd(dateStr, todayIndia) < 0;
  const attendanceReadOnly = dateIsPastIndia && !canEditPast;

  const { data: staffAttendanceDayRes, isFetching: loadingDay } = useQuery({
    queryKey: ['staff-attendance-day', dateStr],
    queryFn: async () => {
      if (!dateStr) return null;
      return attendanceApi.getStaffAttendanceDay(dateStr);
    },
    enabled: !!dateStr && staffList.length > 0,
  });

  const staffAttendanceDayRecords =
    staffAttendanceDayRes?.data?.records ??
    staffAttendanceDayRes?.data?.Records ??
    staffAttendanceDayRes?.Data?.records ??
    staffAttendanceDayRes?.Data?.Records ??
    staffAttendanceDayRes?.records ??
    staffAttendanceDayRes?.Records ??
    [];

  const staffIdsKey = staffList
    .map((s) => s.id ?? s.Id)
    .filter(Boolean)
    .join(',');
  const savedRecordsKey = staffAttendanceDayRecords
    .map(
      (r) =>
        `${r.staffId ?? r.StaffId}:${recordToStatus(r)}`,
    )
    .join('|');

  useEffect(() => {
    const byId = {};
    staffAttendanceDayRecords.forEach((r) => {
      const id = r.staffId ?? r.StaffId;
      if (id) byId[id] = recordToStatus(r);
    });
    const next = {};
    staffList.forEach((s) => {
      const id = s.id ?? s.Id;
      if (!id) return;
      next[id] = byId[id] ?? 'present';
    });
    setAttendance(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staffIdsKey, savedRecordsKey]);

  const setStaffStatus = (staffId, status) => {
    if (attendanceReadOnly) return;
    setAttendance((prev) => ({
      ...prev,
      [staffId]: status,
    }));
  };

  const saveMutation = useMutation({
    mutationFn: (payload) =>
      attendanceApi.markStaffAttendanceDay(payload),
    onSuccess: (response) => {
      if (response.success ?? response.Success ?? true) {
        toast.success(
          response.message ??
            response.Message ??
            'Staff attendance saved successfully',
        );
        queryClient.invalidateQueries({
          queryKey: ['staff-attendance-day', dateStr],
        });
      } else {
        toast.error(
          getApiErrorMessage(
            response,
            'Failed to save staff attendance',
          ),
        );
      }
    },
    onError: (err) => {
      const status = err?.response?.status;
      const msg = err?.response?.data;
      if (status === 403) {
        toast.error(
          getApiErrorMessage(
            msg,
            'You cannot edit staff attendance for this date without past-date permission.',
          ),
        );
        return;
      }
      toast.error(
        msg && typeof msg === 'object'
          ? getApiErrorMessage(
              msg,
              'Failed to save staff attendance',
            )
          : 'Failed to save staff attendance',
      );
    },
  });

  const handleSaveAttendance = () => {
    if (!dateStr) {
      toast.error('Select a date first');
      return;
    }
    if (attendanceReadOnly) {
      toast.error('Past dates (IST) require CanEditPastAttendance.');
      return;
    }
    const records = staffList
      .map((s) => {
        const id = s.id ?? s.Id;
        const key = attendance[id] ?? 'present';
        return {
          staffId: id,
          attendanceStatus: STATUS_API[key] ?? STATUS_API.present,
        };
      })
      .filter((x) => x.staffId);

    if (records.length === 0) {
      toast.error('No staff to mark attendance for');
      return;
    }

    saveMutation.mutate({
      attendanceDate: dateStr,
      records,
    });
  };

  const presentLikeCount =
    Object.keys(attendance).length > 0
      ? Object.values(attendance).filter((v) => v === 'present' || v === 'leave').length
      : 0;
  const totalStaff = staffList.length;
  const absentCount =
    totalStaff > 0
      ? staffList.filter((s) => (attendance[s.id ?? s.Id] ?? 'present') === 'absent').length
      : 0;
  const leaveCount =
    totalStaff > 0
      ? staffList.filter((s) => (attendance[s.id ?? s.Id] ?? 'present') === 'leave').length
      : 0;

  return (
    <AppLayout>
      <PageHeader
        title="Staff Attendance"
        description="Present, Absent, or Leave per staff (IST calendar; past dates need permission)."
      />

      {attendanceReadOnly ? (
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 mb-4">
          This date is before today in India time — view only unless you have past-date edit permission.
        </p>
      ) : null}

      {staffListErrorMessage ? (
        <Alert variant="destructive" className="mb-6">
          <AlertTitle>Could not load staff list</AlertTitle>
          <AlertDescription>{staffListErrorMessage}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 md:grid-cols-4 mb-6">
        <div className="bg-card border rounded-lg p-6">
          <p className="text-sm text-muted-foreground">
            Present + Leave
          </p>
          <p className="text-3xl font-bold text-green-600 mt-2">
            {presentLikeCount}
          </p>
        </div>
        <div className="bg-card border rounded-lg p-6">
          <p className="text-sm text-muted-foreground">
            Absent
          </p>
          <p className="text-3xl font-bold text-red-600 mt-2">
            {absentCount}
          </p>
        </div>
        <div className="bg-card border rounded-lg p-6">
          <p className="text-sm text-muted-foreground">
            On leave
          </p>
          <p className="text-3xl font-bold text-blue-600 mt-2">
            {leaveCount}
          </p>
        </div>
        <div className="bg-card border rounded-lg p-6">
          <p className="text-sm text-muted-foreground">
            Rate (incl. leave)
          </p>
          <p className="text-3xl font-bold text-primary mt-2">
            {totalStaff > 0
              ? Math.round(
                  (presentLikeCount / totalStaff) * 100,
                )
              : 0}
            %
          </p>
        </div>
      </div>

      <div className="bg-card border rounded-lg p-6 space-y-6">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2">
            <Label>Date</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    'w-full justify-start text-left font-normal',
                    !selectedDate && 'text-muted-foreground',
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {selectedDate
                    ? format(selectedDate, 'PPP')
                    : 'Pick a date'}
                </Button>
              </PopoverTrigger>
              <PopoverContent
                className="w-auto p-0"
                align="start"
              >
                <Calendar
                  mode="single"
                  selected={selectedDate}
                  onSelect={setSelectedDate}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>
        </div>

        <div className="border rounded-lg">
          <div className="grid grid-cols-[2fr_minmax(220px,1fr)] gap-4 p-4 bg-muted/50 font-semibold border-b">
            <div>Staff Name</div>
            <div className="text-center">Present / Absent / Leave</div>
          </div>
          <div className="divide-y">
            {isLoading || loadingDay ? (
              <div className="p-8 flex items-center justify-center text-muted-foreground gap-2">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Loading staff...</span>
              </div>
            ) : staffListError ? (
              <div className="p-8 text-center text-muted-foreground">
                Fix the error above to load the staff roster.
              </div>
            ) : staffList.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">
                No staff found.
              </div>
            ) : (
              staffList.map((staff) => {
                const id = staff.id ?? staff.Id;
                const name =
                  staff.fullName ??
                  staff.FullName ??
                  staff.name ??
                  '—';
                return (
                  <div
                    key={id}
                    className="grid grid-cols-[2fr_minmax(220px,1fr)] gap-4 p-4 items-center hover:bg-accent/50 transition-colors"
                  >
                    <div className="font-medium">{name}</div>
                    <div className="flex justify-center">
                      {attendanceReadOnly ? (
                        <span className="text-sm capitalize text-muted-foreground">
                          {attendance[id] ?? 'present'}
                        </span>
                      ) : (
                        <ToggleGroup
                          type="single"
                          variant="outline"
                          size="sm"
                          className="flex-wrap justify-center gap-0 rounded-md border border-input bg-background p-0.5"
                          value={attendance[id] ?? 'present'}
                          onValueChange={(v) => {
                            if (v) setStaffStatus(id, v);
                          }}
                        >
                          <ToggleGroupItem value="present" className="h-8 px-2.5 text-xs data-[state=on]:bg-emerald-600 data-[state=on]:text-white">
                            Present
                          </ToggleGroupItem>
                          <ToggleGroupItem value="absent" className="h-8 px-2.5 text-xs data-[state=on]:bg-red-600 data-[state=on]:text-white">
                            Absent
                          </ToggleGroupItem>
                          <ToggleGroupItem value="leave" className="h-8 px-2.5 text-xs data-[state=on]:bg-blue-600 data-[state=on]:text-white">
                            Leave
                          </ToggleGroupItem>
                        </ToggleGroup>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            onClick={handleSaveAttendance}
            disabled={
              attendanceReadOnly ||
              saveMutation.isPending ||
              staffListError ||
              staffList.length === 0
            }
          >
            {saveMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-2" />
                Save Attendance
              </>
            )}
          </Button>
        </div>
      </div>
    </AppLayout>
  );
};

export default StaffAttendancePage;
