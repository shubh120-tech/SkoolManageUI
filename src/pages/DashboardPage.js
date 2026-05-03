import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { StatsCard } from '../components/StatsCard';
import { useAuth } from '../context/AuthContext';
import { Users, UserCog, DollarSign, Calendar, Search } from 'lucide-react';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import { reportingApi } from '../lib/api';

const DashboardPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState(null);

  const { data: summaryRes } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: reportingApi.getDashboardSummary,
  });

  const dashboard = summaryRes?.data ?? summaryRes ?? {};
  const totalStudents = dashboard.totalStudents ?? dashboard.TotalStudents ?? 0;
  const totalStaff = dashboard.totalStaff ?? dashboard.TotalStaff ?? 0;
  const totalCollection = dashboard.totalCollection ?? dashboard.TotalCollection ?? 0;
  const monthlyCollection = dashboard.monthlyCollection ?? dashboard.MonthlyCollection ?? totalCollection;
  const totalPending = dashboard.totalPending ?? dashboard.TotalPending ?? 0;
  const todayAttendancePct =
    dashboard.todayAttendancePercentage ?? dashboard.TodayAttendancePercentage ?? 0;
  const todayPresent =
    dashboard.todayPresentCount ?? dashboard.TodayPresentCount ?? 0;
  const todayMarked =
    dashboard.todayMarkedCount ?? dashboard.TodayMarkedCount ?? 0;

  const { data: recentActivityRes } = useQuery({
    queryKey: ['recent-activity'],
    queryFn: () => reportingApi.getRecentActivity(10),
  });

  const recentActivity = Array.isArray(recentActivityRes?.data ?? recentActivityRes)
    ? (recentActivityRes?.data ?? recentActivityRes)
    : [];

  const stats = [
    {
      title: 'Total Students',
      value: totalStudents.toString(),
      description: 'Active students',
      icon: Users,
      trend: 12,
    },
    {
      title: 'Total Staff',
      value: totalStaff.toString(),
      description: 'Teaching & Non-teaching',
      icon: UserCog,
      trend: 5,
    },
    {
      title: 'Fees Collected',
      value: `₹${monthlyCollection.toLocaleString('en-IN', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      })}`,
      description: 'This month',
      icon: DollarSign,
      trend: 8,
    },
    {
      title: 'Attendance Today',
      value: `${todayAttendancePct.toFixed(1)}%`,
      description:
        todayMarked > 0
          ? `${todayPresent} of ${todayMarked} present`
          : 'No attendance marked today',
      icon: Calendar,
      trend: -2,
    },
  ];

  const searchMutation = useMutation({
    mutationFn: (term) => reportingApi.globalSearch(term, 10),
    onSuccess: (res) => {
      setSearchResults(res?.data ?? res ?? null);
    },
  });

  const handleGlobalSearch = (e) => {
    e.preventDefault();
    const q = searchTerm.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    searchMutation.mutate(q);
  };

  return (
    <AppLayout>
      <PageHeader
        title={`Welcome back, ${user?.fullName || 'Admin'}!`}
        description="Here's what's happening in your school today"
      />

      <div className="min-w-0 max-w-full space-y-6">
        <div className="min-w-0 max-w-full">
          <form
            onSubmit={handleGlobalSearch}
            className="flex min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-4"
          >
            <div className="flex min-w-0 shrink-0 items-center gap-2">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">
                Global search (students & staff)
              </span>
            </div>
            <div className="flex min-w-0 w-full gap-2 md:max-w-[min(100%,36rem)] md:flex-1 md:justify-end">
              <Input
                className="min-w-0 flex-1"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by name, admission no, staff code, email, or mobile"
              />
              <Button
                type="submit"
                variant="default"
                className="shrink-0"
                disabled={searchMutation.isPending}
              >
                Search
              </Button>
            </div>
          </form>
        </div>

        <div className="min-w-0 max-w-full">
          <div className="bg-card border rounded-lg p-4 sm:p-6 min-w-0 overflow-x-auto">
            <h3 className="text-lg font-semibold mb-4">Search results</h3>
            {!searchResults ? (
              <p className="text-sm text-muted-foreground">
                Type a query above to search students and staff.
              </p>
            ) : (
              <div className="grid min-w-0 gap-6 md:grid-cols-2">
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold mb-2">Students</h4>
                  {(!searchResults.students && !searchResults.Students) ||
                  (searchResults.students ?? searchResults.Students)?.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No matching students.</p>
                  ) : (
                    <div className="min-w-0 max-w-full overflow-x-auto rounded-md border border-border/60">
                      <table className="w-full min-w-[520px] text-sm border-collapse">
                        <thead>
                          <tr className="border-b text-xs text-muted-foreground">
                            <th className="px-2 py-1 text-left">Name</th>
                            <th className="px-2 py-1 text-left">Class</th>
                            <th className="px-2 py-1 text-left">Section</th>
                            <th className="px-2 py-1 text-left">Mobile</th>
                            <th className="px-2 py-1 text-right">Pending</th>
                            <th className="px-2 py-1 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(searchResults.students ?? searchResults.Students).map((s) => {
                            const id = s.id ?? s.Id;
                            const name = s.fullName ?? s.FullName ?? '—';
                            const className = s.className ?? s.ClassName ?? '';
                            const sectionName = s.sectionName ?? s.SectionName ?? '';
                            const mobile = s.mobileNo ?? s.MobileNo ?? '';
                            const pending = Number(s.pendingAmount ?? s.PendingAmount ?? 0) || 0;

                            return (
                              <tr key={id} className="border-b last:border-b-0">
                                <td className="max-w-[10rem] px-2 py-1 align-top break-words sm:max-w-[14rem]">
                                  {name}
                                </td>
                                <td className="whitespace-nowrap px-2 py-1">{className}</td>
                                <td className="whitespace-nowrap px-2 py-1">{sectionName}</td>
                                <td className="max-w-[7rem] truncate px-2 py-1">{mobile}</td>
                                <td className="whitespace-nowrap px-2 py-1 text-right">
                                  {pending.toFixed(2)}
                                </td>
                                <td className="whitespace-nowrap px-2 py-1 text-right">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => navigate(`/students/profile/${id}`)}
                                  >
                                    Profile
                                  </Button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold mb-2">Staff</h4>
                  {(!searchResults.staff && !searchResults.Staff) ||
                  (searchResults.staff ?? searchResults.Staff)?.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No matching staff.</p>
                  ) : (
                    <div className="min-w-0 max-w-full overflow-x-auto rounded-md border border-border/60">
                      <table className="w-full min-w-[480px] border-collapse text-sm">
                        <thead>
                          <tr className="border-b text-xs text-muted-foreground">
                            <th className="px-2 py-1 text-left">Name</th>
                            <th className="px-2 py-1 text-left">Code</th>
                            <th className="px-2 py-1 text-left">Email</th>
                            <th className="px-2 py-1 text-left">Mobile</th>
                            <th className="px-2 py-1 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(searchResults.staff ?? searchResults.Staff).map((s) => {
                            const sid = s.id ?? s.Id;
                            return (
                              <tr key={sid} className="border-b last:border-b-0">
                                <td className="max-w-[10rem] px-2 py-1 align-top font-medium break-words sm:max-w-[14rem]">
                                  {s.fullName ?? s.FullName ?? '—'}
                                </td>
                                <td className="whitespace-nowrap px-2 py-1 text-muted-foreground">
                                  {s.staffCode ?? s.StaffCode ?? '—'}
                                </td>
                                <td className="max-w-[8rem] truncate px-2 py-1 text-xs text-muted-foreground sm:max-w-[12rem]">
                                  {s.email ?? s.Email ?? '—'}
                                </td>
                                <td className="max-w-[7rem] truncate px-2 py-1 text-xs text-muted-foreground">
                                  {s.mobileNo ?? s.MobileNo ?? '—'}
                                </td>
                                <td className="whitespace-nowrap px-2 py-1 text-right">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => navigate(`/staff/profile/${sid}`)}
                                  >
                                    Profile
                                  </Button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="grid min-w-0 gap-4 md:gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat) => (
            <StatsCard key={stat.title} className="min-w-0" {...stat} />
          ))}
        </div>

        <div className="grid min-w-0 gap-4 md:gap-6 lg:grid-cols-2">
          <div className="min-w-0 rounded-lg border bg-card p-4 sm:p-6">
            <h3 className="text-lg font-semibold mb-4">Recent Activities</h3>
            <div className="space-y-4 min-w-0">
              {recentActivity.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No recent activity yet.
                </p>
              ) : (
                recentActivity.map((item, idx) => {
                  const type = item.type ?? item.Type ?? '';
                  const title = item.title ?? item.Title ?? '';
                  const description = item.description ?? item.Description ?? '';
                  const occurredAtRaw = item.occurredAt ?? item.OccurredAt;
                  const occurredAt =
                    typeof occurredAtRaw === 'string'
                      ? occurredAtRaw.split('T')[0]
                      : '';
                  return (
                    <div
                      key={`${type}-${idx}-${occurredAt}`}
                      className="flex min-w-0 items-start gap-3"
                    >
                      <div className="h-2 w-2 shrink-0 rounded-full bg-primary mt-2" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium break-words">{title || type}</p>
                        {description && (
                          <p className="text-xs text-muted-foreground break-words">
                            {description}
                          </p>
                        )}
                        {occurredAt && (
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {occurredAt}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="min-w-0 rounded-lg border bg-card p-4 sm:p-6">
            <h3 className="text-lg font-semibold mb-4">Quick Actions</h3>
            <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3">
              <button
                type="button"
                className="min-w-0 rounded-lg border p-4 text-left transition-colors hover:bg-accent"
                onClick={() => navigate('/students')}
              >
                <Users className="h-5 w-5 mb-2 text-primary" />
                <p className="text-sm font-medium break-words">Admit Student</p>
              </button>
              <button
                type="button"
                className="min-w-0 rounded-lg border p-4 text-left transition-colors hover:bg-accent"
                onClick={() => navigate('/attendance')}
              >
                <Calendar className="h-5 w-5 mb-2 text-primary" />
                <p className="text-sm font-medium break-words">Mark Attendance</p>
              </button>
              <button
                type="button"
                className="min-w-0 rounded-lg border p-4 text-left transition-colors hover:bg-accent"
                onClick={() => navigate('/fees/payments')}
              >
                <DollarSign className="h-5 w-5 mb-2 text-primary" />
                <p className="text-sm font-medium break-words">Record Payment</p>
              </button>
              <button
                type="button"
                className="min-w-0 rounded-lg border p-4 text-left transition-colors hover:bg-accent"
                onClick={() => navigate('/staff')}
              >
                <UserCog className="h-5 w-5 mb-2 text-primary" />
                <p className="text-sm font-medium break-words">Add Staff</p>
              </button>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
};

export default DashboardPage;
