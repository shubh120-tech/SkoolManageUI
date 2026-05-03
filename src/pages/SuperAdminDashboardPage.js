import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { StatsCard } from '../components/StatsCard';
import { Building2, Users, UserCog, DollarSign, TrendingUp, Loader2 } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL, superAdminApi } from '../lib/api';
import { formatCurrency } from '../lib/utils';

function pick(s, keys) {
  for (const k of keys) {
    const v = s?.[k];
    if (v != null && v !== '') return v;
  }
  return undefined;
}

const SuperAdminDashboardPage = () => {
  const navigate = useNavigate();
  const openBackgroundJobs = () => {
    const token = localStorage.getItem('access_token');
    if (!token) return;
    const base = String(API_BASE_URL || '').replace(/\/+$/, '');
    const url = `${base}/hangfire?access_token=${encodeURIComponent(token)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const { data: schoolsData = [], isLoading } = useQuery({
    queryKey: ['superadmin-schools'],
    queryFn: async () => {
      const res = await superAdminApi.getSchools();
      const payload = res?.data ?? res?.Data ?? res;
      const list = payload?.items ?? payload?.Items ?? payload;
      return Array.isArray(list) ? list : [];
    },
  });

  const schools = Array.isArray(schoolsData) ? schoolsData : [];
  const { data: analyticsRaw, isLoading: analyticsLoading } = useQuery({
    queryKey: ['superadmin-analytics-summary'],
    queryFn: async () => {
      const res = await superAdminApi.getAnalytics();
      return res?.data ?? res?.Data ?? res ?? {};
    },
  });

  const recentSchools = useMemo(() => {
    return [...schools]
      .sort((x, y) => String(pick(x, ['name', 'Name']) || '').localeCompare(String(pick(y, ['name', 'Name']) || '')))
      .slice(0, 8);
  }, [schools]);

  const stats = [
    {
      title: 'Total School Registered',
      value: analyticsLoading ? '…' : String(Number(pick(analyticsRaw, ['totalSchoolRegistered', 'TotalSchoolRegistered']) ?? 0)),
      description: 'Total schools onboarded',
      icon: Building2,
    },
    {
      title: 'Total Pending Amount',
      value: analyticsLoading ? '…' : formatCurrency(Number(pick(analyticsRaw, ['totalPendingAmount', 'TotalPendingAmount']) ?? 0)),
      description: 'Outstanding subscription dues',
      icon: TrendingUp,
    },
    {
      title: 'Total Collection',
      value: analyticsLoading ? '…' : formatCurrency(Number(pick(analyticsRaw, ['totalCollection', 'TotalCollection']) ?? 0)),
      description: 'Subscription payments received',
      icon: DollarSign,
    },
    {
      title: 'Total Students',
      value: analyticsLoading ? '…' : String(Number(pick(analyticsRaw, ['totalStudents', 'TotalStudents']) ?? 0)),
      description: 'Across all schools',
      icon: Users,
    },
    {
      title: 'Total Staff',
      value: analyticsLoading ? '…' : String(Number(pick(analyticsRaw, ['totalStaff', 'TotalStaff']) ?? 0)),
      description: 'Across all schools',
      icon: UserCog,
    },
  ];

  return (
    <AppLayout>
      <PageHeader
        title="SuperAdmin Dashboard"
        description="Platform-wide overview from live school data"
      />

      {isLoading || analyticsLoading ? (
        <div className="flex items-center gap-2 text-muted-foreground mb-8">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading dashboard metrics…
        </div>
      ) : null}

      <div className="grid gap-4 md:gap-6 md:grid-cols-2 lg:grid-cols-5 mb-8">
        {stats.map((stat) => (
          <StatsCard key={stat.title} {...stat} />
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="bg-card border rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold">Schools</h3>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/superadmin/schools')}
            >
              View All
            </Button>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>School</TableHead>
                <TableHead>Address</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentSchools.length === 0 && !isLoading ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-center text-muted-foreground py-8">
                    No schools yet. Register one from Schools.
                  </TableCell>
                </TableRow>
              ) : (
                recentSchools.map((school) => {
                  const id = school?.id ?? school?.Id;
                  const active = Boolean(pick(school, ['isActive', 'IsActive']));
                  return (
                    <TableRow key={id}>
                      <TableCell>
                        <div>
                          <p className="font-medium">{pick(school, ['name', 'Name'])}</p>
                          <p className="text-xs text-muted-foreground font-mono">
                            {pick(school, ['code', 'Code', 'schoolCode', 'SchoolCode'])}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm max-w-[200px] truncate" title={pick(school, ['addressLine', 'AddressLine']) || ''}>
                        {pick(school, ['addressLine', 'AddressLine']) ?? '—'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={active ? 'default' : 'secondary'}>
                          {active ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        <div className="bg-card border rounded-lg p-6">
          <h3 className="text-lg font-semibold mb-4">Quick Actions</h3>
          <div className="space-y-3">
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => navigate('/superadmin/schools')}
            >
              <Building2 className="h-4 w-4 mr-2" />
              Manage Schools
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => navigate('/superadmin/subscriptions')}
            >
              <DollarSign className="h-4 w-4 mr-2" />
              Subscription Plans
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => navigate('/superadmin/analytics')}
            >
              <TrendingUp className="h-4 w-4 mr-2" />
              View Analytics
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={openBackgroundJobs}
            >
              <TrendingUp className="h-4 w-4 mr-2" />
              Background Jobs
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-6">
            Revenue and cross-school user totals require analytics APIs when available.
          </p>
        </div>
      </div>
    </AppLayout>
  );
};

export default SuperAdminDashboardPage;
