import React from 'react';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { StatsCard } from '../components/StatsCard';
import { GraduationCap, Calendar, DollarSign, BookOpen } from 'lucide-react';
import { Avatar, AvatarFallback } from '../components/ui/avatar';
import { Badge } from '../components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { formatCurrency } from '../lib/utils';

const StudentDashboardPage = () => {
  const stats = [
    {
      title: 'My Class',
      value: '10-A',
      description: 'Academic Session 2025-26',
      icon: GraduationCap,
    },
    {
      title: 'Attendance',
      value: '92%',
      description: 'This month',
      icon: Calendar,
    },
    {
      title: 'Pending Fees',
      value: '₹5,000',
      description: 'Due: March 31',
      icon: DollarSign,
    },
    {
      title: 'Subjects',
      value: '8',
      description: 'This semester',
      icon: BookOpen,
    },
  ];

  const feeHistory = [
    {
      id: '1',
      feeHead: 'Tuition Fee',
      amount: 10000,
      dueDate: '2026-04-01',
      status: 'paid',
      paidDate: '2026-03-28',
    },
    {
      id: '2',
      feeHead: 'Library Fee',
      amount: 1000,
      dueDate: '2026-04-01',
      status: 'paid',
      paidDate: '2026-03-28',
    },
    {
      id: '3',
      feeHead: 'Lab Fee',
      amount: 2000,
      dueDate: '2026-04-15',
      status: 'pending',
      paidDate: null,
    },
  ];

  return (
    <AppLayout>
      <PageHeader
        title="Student Portal"
        description="Welcome back! Here's your academic overview"
      />

      <div className="grid gap-4 md:gap-6 md:grid-cols-2 lg:grid-cols-4 mb-8">
        {stats.map((stat) => (
          <StatsCard key={stat.title} {...stat} />
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="bg-card border rounded-lg p-6">
          <h3 className="text-lg font-semibold mb-4">My Profile</h3>
          <div className="flex items-start gap-4">
            <Avatar className="h-20 w-20">
              <AvatarFallback className="bg-primary text-primary-foreground text-2xl">
                RS
              </AvatarFallback>
            </Avatar>
            <div className="space-y-2">
              <h4 className="font-semibold text-lg">Ravi K Sharma</h4>
              <p className="text-sm text-muted-foreground">
                Admission No: ADM-000001
              </p>
              <p className="text-sm text-muted-foreground">Class: 10-A</p>
              <p className="text-sm text-muted-foreground">
                Email: ravi.sharma@student.school.com
              </p>
              <p className="text-sm text-muted-foreground">
                Parent Mobile: 9876543210
              </p>
            </div>
          </div>
        </div>

        <div className="bg-card border rounded-lg p-6">
          <h3 className="text-lg font-semibold mb-4">Recent Announcements</h3>
          <div className="space-y-3">
            <div className="flex items-start gap-3 p-3 border rounded-lg">
              <div className="h-2 w-2 rounded-full bg-primary mt-2" />
              <div className="flex-1">
                <p className="font-medium">Annual Sports Day</p>
                <p className="text-sm text-muted-foreground">
                  March 15, 2026 - All students must report at 8:00 AM
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 border rounded-lg">
              <div className="h-2 w-2 rounded-full bg-primary mt-2" />
              <div className="flex-1">
                <p className="font-medium">Parent-Teacher Meeting</p>
                <p className="text-sm text-muted-foreground">
                  March 20, 2026 from 2:00 PM to 5:00 PM
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 bg-card border rounded-lg p-6">
        <h3 className="text-lg font-semibold mb-4">Fee Payment History</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fee Head</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Due Date</TableHead>
              <TableHead>Paid Date</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {feeHistory.map((fee) => (
              <TableRow key={fee.id}>
                <TableCell className="font-medium">{fee.feeHead}</TableCell>
                <TableCell>{formatCurrency(fee.amount)}</TableCell>
                <TableCell>
                  {new Date(fee.dueDate).toLocaleDateString('en-IN')}
                </TableCell>
                <TableCell>
                  {fee.paidDate
                    ? new Date(fee.paidDate).toLocaleDateString('en-IN')
                    : '-'}
                </TableCell>
                <TableCell>
                  <Badge
                    variant={fee.status === 'paid' ? 'default' : 'destructive'}
                  >
                    {fee.status}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </AppLayout>
  );
};

export default StudentDashboardPage;
