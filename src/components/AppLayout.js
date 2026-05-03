import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeProvider';
import { cn, getInitials } from '../lib/utils';
import { communicationApi, authApi, notificationsApi } from '../lib/api';
import {
  hasTeachingNavContext,
  shouldRestrictFeesToAssignedClassesInUi,
} from '../lib/permissions';
import {
  LayoutDashboard,
  GraduationCap,
  Users,
  UserCog,
  DollarSign,
  Calendar,
  Bell,
  BellRing,
  Settings,
  LogOut,
  Menu,
  X,
  Moon,
  Sun,
  Building2,
  BarChart3,
  CreditCard,
  CalendarClock,
  BookOpen,
  Shield,
  ArrowUpCircle,
  Wallet,
  Download,
} from 'lucide-react';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { Avatar, AvatarFallback } from './ui/avatar';
import { ScrollArea } from './ui/scroll-area';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from './ui/accordion';

/** Match JWT / API role casing to navigationConfig keys (e.g. "teacher" → "Teacher"). */
const NAV_ROLE_ALIASES = {
  teacher: 'Teacher',
  staff: 'Staff',
  schooladmin: 'SchoolAdmin',
  superadmin: 'SuperAdmin',
  student: 'Student',
};

function toNavigationRole(role) {
  if (role == null || role === '') return '';
  const s = String(role).trim();
  const lower = s.toLowerCase();
  return NAV_ROLE_ALIASES[lower] ?? s;
}

const navigationConfig = {
  SuperAdmin: [
    {
      name: 'Dashboard',
      href: '/superadmin/dashboard',
      icon: LayoutDashboard,
      permission: null,
    },
    {
      name: 'Schools',
      href: '/superadmin/schools',
      icon: Building2,
      permission: 'SuperAdmin.RegisterSchool',
    },
    {
      name: 'Subscriptions',
      href: '/superadmin/subscriptions',
      icon: CreditCard,
      permission: 'SuperAdmin.ManageSubscriptions',
    },
    {
      name: 'Subscription Payments',
      href: '/superadmin/subscription-payments',
      icon: DollarSign,
      permission: 'SuperAdmin.ManageSubscriptions',
    },
    {
      name: 'Analytics',
      href: '/superadmin/analytics',
      icon: BarChart3,
      permission: 'SuperAdmin.ViewAnalytics',
    },
    {
      name: 'Expenses',
      href: '/superadmin/expenses',
      icon: Wallet,
      permission: 'SuperAdmin.ViewAnalytics',
    },
    {
      name: 'Background Jobs',
      href: '/superadmin/hangfire',
      icon: CalendarClock,
      permission: null,
    },
  ],
  SchoolAdmin: [
    {
      name: 'Dashboard',
      href: '/dashboard',
      icon: LayoutDashboard,
      permission: null,
    },
    {
      name: 'Academic',
      href: '/academics/sessions',
      icon: GraduationCap,
      permission: 'Academic.Sessions.Manage',
    },
    {
      name: 'Classes & sections',
      href: '/academics/classes',
      icon: GraduationCap,
      permissionAnyOf: [
        'Academic.Classes.Manage',
        'Academic.ClassesSections.ManageAll',
        'Academic.Sections.Manage',
        'Academic.Sections.View',
      ],
    },
    {
      name: 'Students',
      href: '/students',
      icon: Users,
      permission: 'Reporting.Students.View',
    },
    {
      name: 'Promote students',
      href: '/students/promote',
      icon: ArrowUpCircle,
      permissionAnyOf: ['Student.Promote', 'Student.Promote.All', 'Student.Manage'],
    },
    {
      name: 'Staff',
      href: '/staff',
      icon: UserCog,
      permission: 'Staff.Manage',
    },
    {
      name: 'Payroll',
      href: '/payroll',
      icon: DollarSign,
      permissionAnyOf: ['Reporting.Staff.Payroll', 'Payroll.View.All'],
    },
    {
      name: 'Subjects',
      href: '/subjects',
      icon: BookOpen,
      permission: 'Staff.Manage',
    },
    {
      name: 'Fee Heads',
      href: '/fees',
      icon: DollarSign,
      permission: 'Fees.Manage',
    },
    {
      name: 'Class Fee Structure',
      href: '/fees/structure',
      icon: DollarSign,
      permission: 'Fees.Manage',
    },
    {
      name: 'Assign fees to students',
      href: '/fees/assign',
      icon: DollarSign,
      permission: 'Fees.Manage',
    },
    {
      name: 'Manage student fees',
      href: '/fees/students/manage',
      icon: DollarSign,
      permission: 'Fees.Manage',
    },
    {
      name: 'Pending fees by class',
      href: '/fees/pending-by-class',
      icon: DollarSign,
      permissionAnyOf: [
        'Fees.View',
        'Fees.View.All',
        'Fees.Manage',
        'Fees.Manage.All',
        'Fees.Payments',
        'Fees.Payments.All',
      ],
    },
    {
      name: 'Fee Payments',
      href: '/fees/payments',
      icon: DollarSign,
      permission: 'Fees.Manage',
    },
    {
      name: 'Attendance',
      href: '/attendance',
      icon: Calendar,
      permission: 'Attendance.Student.Manage',
    },
    {
      name: 'Staff Attendance',
      href: '/staff/attendance',
      icon: Calendar,
      permission: 'Attendance.Staff.Manage',
    },
    {
      name: 'Attendance alerts',
      href: '/attendance/low-attendance-alerts',
      icon: BellRing,
      permissionAnyOf: ['Attendance.Student.Manage', 'Attendance.Staff.Manage'],
    },
    {
      name: 'Leave Requests',
      href: '/leave-requests',
      icon: Calendar,
      permission: 'Staff.Manage',
    },
    {
      name: 'User Access',
      href: '/admin/permissions',
      icon: Shield,
      permission: 'Staff.Manage',
    },
    {
      name: 'Timetable',
      href: '/timetable',
      icon: CalendarClock,
      permission: 'Timetable.Manage',
    },
    {
      name: 'Communication',
      href: '/communication',
      icon: Bell,
      permission: null,
    },
  ],
  Teacher: [
    {
      name: 'Dashboard',
      href: '/teacher/dashboard',
      icon: LayoutDashboard,
      permission: null,
    },
    {
      name: 'My Classes',
      href: '/teacher/classes',
      icon: GraduationCap,
      permission: null,
      requireTeachingContext: true,
    },
    {
      name: 'Mark Attendance',
      href: '/teacher/attendance',
      icon: Calendar,
      permission: 'Attendance.Student.Manage',
      requireTeachingContext: true,
    },
    {
      name: 'My Attendance',
      href: '/teacher/my-attendance',
      icon: Calendar,
      permission: 'Reporting.Staff.View',
    },
    {
      name: 'My Leaves',
      href: '/teacher/leaves',
      icon: Calendar,
      permission: 'Leave.ViewOwn',
    },
    {
      name: 'Profile',
      href: '/profile',
      icon: UserCog,
      permission: 'Profile.Manage',
    },
  ],
  Student: [
    {
      name: 'Dashboard',
      href: '/student/dashboard',
      icon: LayoutDashboard,
      permission: null,
    },
    {
      name: 'My Fees',
      href: '/student/fees',
      icon: DollarSign,
      permission: null,
    },
    {
      name: 'My Attendance',
      href: '/student/attendance',
      icon: Calendar,
      permission: null,
    },
    {
      name: 'My Leaves',
      href: '/student/leaves',
      icon: Calendar,
      permission: null,
    },
    {
      name: 'Announcements',
      href: '/student/announcements',
      icon: Bell,
      permission: null,
    },
  ],
  Staff: [
    {
      name: 'Dashboard',
      href: '/staff/my-attendance',
      icon: LayoutDashboard,
      permission: null,
    },
    {
      name: 'My Profile',
      href: '/profile',
      icon: UserCog,
      permission: null,
    },
    {
      name: 'My Leaves',
      href: '/staff/leaves',
      icon: Calendar,
      permission: 'Leave.ViewOwn',
    },
  ],
};

// Extra nav items shown to Teacher/Staff when they have the required permission (assigned by SchoolAdmin).
// For items with permissionAnyOf, show if user has any of those permissions (deduped by href).
const permissionBasedNavItems = [
  {
    name: 'Students',
    href: '/students',
    icon: Users,
    // Show Students page in nav if user can either view or manage/admit students
    permissionAnyOf: [
      'Reporting.Students.View',
      'Student.View',
      'Student.Manage',
      'Student.Admit',
      'Student.Promote',
      'Student.Promote.All',
    ],
    /** Scoped class lists need an assignment unless user has school-wide student access. */
    requireTeachingContextUnlessPermissionAnyOf: [
      'Student.View.All',
      'Student.Admit.All',
      'Student.Manage',
      'Student.Promote.All',
    ],
  },
  {
    name: 'Promote students',
    href: '/students/promote',
    icon: ArrowUpCircle,
    permissionAnyOf: ['Student.Promote', 'Student.Promote.All', 'Student.Manage'],
  },
  {
    name: 'Classes & sections',
    href: '/academics/classes',
    icon: GraduationCap,
    permissionAnyOf: [
      'Academic.Classes.View',
      'Academic.Classes.Manage',
      'Academic.ClassesSections.ManageAll',
      'Academic.Sections.View',
      'Academic.Sections.Manage',
    ],
  },
  { name: 'Payroll', href: '/payroll', icon: DollarSign, permissionAnyOf: ['Payroll.View', 'Payroll.View.All', 'Reporting.Staff.Payroll', 'Payroll.Generate', 'Payroll.Generate.All', 'Payroll.Pay', 'Payroll.Pay.All', 'Payroll.History.View', 'Payroll.History.View.All'] },
  { name: 'Fee Heads', href: '/fees', icon: DollarSign, permissionAnyOf: ['Fees.Manage', 'Fees.Manage.All'] },
  { name: 'Class Fee Structure', href: '/fees/structure', icon: DollarSign, permissionAnyOf: ['Fees.Manage', 'Fees.Manage.All'] },
  { name: 'Assign fees to students', href: '/fees/assign', icon: DollarSign, permissionAnyOf: ['Fees.Manage', 'Fees.Manage.All'] },
  { name: 'Manage student fees', href: '/fees/students/manage', icon: DollarSign, permissionAnyOf: ['Fees.View', 'Fees.View.All', 'Fees.Manage', 'Fees.Manage.All'] },
  {
    name: 'Pending fees by class',
    href: '/fees/pending-by-class',
    icon: DollarSign,
    permissionAnyOf: [
      'Fees.View',
      'Fees.View.All',
      'Fees.Manage',
      'Fees.Manage.All',
      'Fees.Payments',
      'Fees.Payments.All',
    ],
    requireTeachingContextIfScopedFees: true,
  },
  { name: 'Fee Payments', href: '/fees/payments', icon: DollarSign, permissionAnyOf: ['Fees.Manage', 'Fees.Manage.All', 'Fees.Payments', 'Fees.Payments.All'] },
  // For staff/teachers we only expose the dedicated Staff Attendance page here (avoid duplicate student attendance menu).
  { name: 'Staff Attendance', href: '/staff/attendance', icon: Calendar, permission: 'Attendance.Staff.Manage' },
  {
    name: 'Attendance alerts',
    href: '/attendance/low-attendance-alerts',
    icon: BellRing,
    permissionAnyOf: ['Attendance.Student.Manage', 'Attendance.Staff.Manage'],
    /** Office users with staff attendance see it immediately; class-scoped student alerts need a class assignment. */
    requireTeachingContextUnlessPermissionAnyOf: ['Attendance.Staff.Manage'],
  },
  { name: 'Leave Requests', href: '/leave-requests', icon: Calendar, permissionAnyOf: ['Leave.Approve', 'Leave.Approve.All', 'Leave.View.All'] },
  {
    name: 'Timetable',
    href: '/timetable',
    icon: CalendarClock,
    permissionAnyOf: ['Timetable.View', 'Timetable.Manage'],
    requireTeachingContext: true,
  },
  { name: 'Communication', href: '/communication', icon: Bell, permissionAnyOf: ['Communication.Announcements.View', 'Communication.Announcements.Manage'] },
];

function evaluateTeachingNavVisibility(hasTeaching, profileLoading, profileError) {
  if (profileError) return true;
  if (profileLoading) return false;
  return hasTeaching;
}

function itemPassesTeachingNavGates(item, ctx) {
  const { role, user, hasPermission, hasTeaching, profileLoading, profileError } = ctx;
  const isTeacherStaff = role === 'Teacher' || role === 'Staff';
  if (!isTeacherStaff) return true;

  const gateUnless = item.requireTeachingContextUnlessPermissionAnyOf;
  if (Array.isArray(gateUnless) && gateUnless.length > 0) {
    if (gateUnless.some((p) => hasPermission(p))) return true;
    return evaluateTeachingNavVisibility(hasTeaching, profileLoading, profileError);
  }

  if (item.requireTeachingContext) {
    return evaluateTeachingNavVisibility(hasTeaching, profileLoading, profileError);
  }

  if (
    item.requireTeachingContextIfScopedFees &&
    shouldRestrictFeesToAssignedClassesInUi(user)
  ) {
    return evaluateTeachingNavVisibility(hasTeaching, profileLoading, profileError);
  }

  return true;
}

function groupNavItems(role, items) {
  const groups = [];
  const add = (label, list) => {
    const arr = list.filter(Boolean);
    if (arr.length > 0) groups.push({ label, items: arr });
  };
  const by = (pred) => items.filter(pred);

  const isFees = (i) => String(i.href || '').startsWith('/fees');
  const isAcademic =
    (i) => String(i.href || '').startsWith('/academics') || i.href === '/subjects';
  const isPeople =
    (i) => i.href === '/students' || i.href === '/staff' || i.href === '/students/promote';
  const isAttendance =
    (i) =>
      i.href === '/attendance' ||
      i.href === '/staff/attendance' ||
      i.href === '/attendance/low-attendance-alerts' ||
      i.href === '/student/attendance' ||
      i.href === '/teacher/attendance' ||
      i.href === '/staff/my-attendance';
  const isLeaves =
    (i) => String(i.href || '').includes('leave') || i.href === '/leaves' || i.href === '/staff/leaves' || i.href === '/teacher/leaves' || i.href === '/student/leaves' || i.href === '/leave-requests';
  const isPayroll = (i) => i.href === '/payroll';
  const isCommunication =
    (i) => i.href === '/communication' || i.href === '/student/announcements';
  const isTimetable = (i) => i.href === '/timetable';
  const isAccess = (i) => i.href === '/admin/permissions';

  const used = new Set();
  const take = (pred) => {
    const picked = [];
    items.forEach((i) => {
      if (!used.has(i.href) && pred(i)) {
        used.add(i.href);
        picked.push(i);
      }
    });
    return picked;
  };

  // Common
  add('Overview', take((i) => String(i.href || '').includes('dashboard')));

  if (role === 'SchoolAdmin' || role === 'Teacher' || role === 'Staff') {
    add('Academic', take(isAcademic));
    add('Fee management', take(isFees));
    add('People', take(isPeople));
    add('Attendance', take(isAttendance));
    add('Leaves', take(isLeaves));
    add('Payroll', take(isPayroll));
    add('Timetable', take(isTimetable));
    add('Communication', take(isCommunication));
    add('Access', take(isAccess));
  } else if (role === 'Student') {
    add('Academics', take((i) => i.href === '/student/attendance' || i.href === '/student/leaves' || i.href === '/student/announcements' || i.href === '/student/dashboard'));
  } else {
    // SuperAdmin or any other role: keep a single group
    add('Menu', take(() => true));
  }

  // Anything ungrouped (future routes)
  add('More', take(() => true));
  return groups;
}

function parseNotificationListResponse(res) {
  if (res && res.success === false) return [];
  const d = res?.data ?? res?.Data ?? res;
  if (Array.isArray(d)) return d;
  const list = d?.items ?? d?.Items ?? d?.notifications ?? d?.Notifications;
  return Array.isArray(list) ? list : [];
}

function parseUnreadCount(res) {
  if (res && res.success === false) return 0;
  const d = res?.data ?? res?.Data ?? res;
  if (typeof d === 'number' && !Number.isNaN(d)) return d;
  const n = d?.unreadCount ?? d?.UnreadCount ?? d?.count ?? d?.Count;
  return typeof n === 'number' && !Number.isNaN(n) ? n : 0;
}

function NotificationBell() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data: unreadCount = 0 } = useQuery({
    queryKey: ['notifications-unread-count'],
    queryFn: async () => {
      const res = await notificationsApi.unreadCount();
      return parseUnreadCount(res);
    },
    refetchInterval: 30_000,
    staleTime: 15_000,
    retry: 1,
  });

  const { data: notificationItems = [], isFetching: notificationsLoading } = useQuery({
    queryKey: ['notifications-list'],
    queryFn: async () => {
      const res = await notificationsApi.list({ page: 1, pageSize: 30 });
      return parseNotificationListResponse(res);
    },
    enabled: open,
    staleTime: 0,
    retry: 1,
  });

  const markReadMutation = useMutation({
    mutationFn: (id) => notificationsApi.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications-unread-count'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-list'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications-unread-count'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-list'] });
    },
  });

  const handleItemClick = (n) => {
    const id = n.id ?? n.Id;
    const link = n.linkUrl ?? n.LinkUrl ?? '';
    if (id) markReadMutation.mutate(id);
    if (link) {
      const path = link.startsWith('/') ? link : `/${link}`;
      navigate(path);
    }
    setOpen(false);
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label="Notifications"
          data-testid="notifications-bell"
        >
          <BellRing className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-medium text-destructive-foreground">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0" onCloseAutoFocus={(e) => e.preventDefault()}>
        <div className="flex items-center justify-between border-b px-3 py-2">
          <span className="text-sm font-semibold">Notifications</span>
          {unreadCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              disabled={markAllMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                markAllMutation.mutate();
              }}
            >
              Mark all read
            </Button>
          )}
        </div>
        <ScrollArea className="h-[min(20rem,50vh)]">
          {notificationsLoading ? (
            <p className="p-4 text-sm text-muted-foreground text-center">Loading…</p>
          ) : notificationItems.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground text-center">No notifications yet</p>
          ) : (
            <div className="py-1">
              {notificationItems.map((n) => {
                const id = n.id ?? n.Id;
                const title = n.title ?? n.Title ?? '';
                const message = n.message ?? n.Message ?? '';
                const isRead = n.isRead ?? n.IsRead ?? false;
                const created = n.createdAt ?? n.CreatedAt ?? '';
                return (
                  <button
                    key={id || title + message}
                    type="button"
                    className={cn(
                      'w-full text-left px-3 py-2.5 text-sm border-b border-border/60 last:border-0 transition-colors hover:bg-accent',
                      !isRead && 'bg-muted/40'
                    )}
                    onClick={() => handleItemClick(n)}
                  >
                    <p className="font-medium leading-snug pr-1">{title}</p>
                    {message ? (
                      <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{message}</p>
                    ) : null}
                    {created ? (
                      <p className="text-[10px] text-muted-foreground mt-1">
                        {new Date(created).toLocaleString()}
                      </p>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export const AppLayout = ({ children }) => {
  const { user, logout, hasPermission } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);

  useEffect(() => {
    const onBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    return () =>
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
  }, []);

  const handleInstallApp = async () => {
    if (!installPromptEvent) return;
    installPromptEvent.prompt();
    await installPromptEvent.userChoice.catch(() => {});
    setInstallPromptEvent(null);
  };

  const role = toNavigationRole(user?.role);
  let filterForStudents = null;
  let filterForStaff = null;
  let enableAnnouncements = false;

  if (role === 'SchoolAdmin') {
    filterForStudents = null;
    filterForStaff = true;
    enableAnnouncements = true;
  } else if (role === 'Student') {
    filterForStudents = true;
    filterForStaff = null;
    enableAnnouncements = true;
  } else if (role === 'Teacher' || role === 'Staff') {
    filterForStudents = null;
    filterForStaff = true;
    enableAnnouncements = true;
  }

  const { data: announcements = [] } = useQuery({
    queryKey: ['role-announcements', role],
    queryFn: async () => {
      const res = await communicationApi.getAnnouncements({
        forStudents: filterForStudents,
        forStaff: filterForStaff,
        includeExpired: false,
        limit: 3,
      });
      const list = res?.data ?? res?.Data ?? res;
      return Array.isArray(list) ? list : [];
    },
    enabled: enableAnnouncements,
    staleTime: 60_000,
  });

  const latestAnnouncement = Array.isArray(announcements) && announcements.length > 0
    ? announcements[0]
    : null;

  const needsTeachingProfile = role === 'Teacher' || role === 'Staff';
  const {
    data: navProfileRes,
    isLoading: navProfileLoading,
    isError: navProfileError,
  } = useQuery({
    queryKey: ['auth-profile-nav', user?.id],
    queryFn: () => authApi.getProfile(),
    enabled: Boolean(user) && needsTeachingProfile,
    staleTime: 5 * 60_000,
  });
  const navProfileData = navProfileRes?.data ?? navProfileRes?.Data ?? navProfileRes;
  const hasTeaching = hasTeachingNavContext(navProfileData);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // Base nav from role config
  let navItems = navigationConfig[role] || [];
  // For Teacher and Staff, add any extra items they can see by permission (assigned by SchoolAdmin)
  if (role === 'Teacher' || role === 'Staff') {
    const extraByPermission = permissionBasedNavItems.filter((item) => {
      if (item.permissionAnyOf) {
        return item.permissionAnyOf.some((p) => hasPermission(p));
      }
      return hasPermission(item.permission);
    });
    // Dedupe by href so same page doesn't appear twice
    const baseHrefs = new Set(navItems.map((i) => i.href));
    const dedupedExtra = extraByPermission.filter((i) => !baseHrefs.has(i.href));
    navItems = [...navItems, ...dedupedExtra];
  }
  const visibleNavItems = navItems.filter((item) => {
    if (item.permissionAnyOf) {
      if (!item.permissionAnyOf.some((p) => hasPermission(p))) return false;
    } else if (item.permission && !hasPermission(item.permission)) {
      return false;
    }
    return itemPassesTeachingNavGates(item, {
      role,
      user,
      hasPermission,
      hasTeaching,
      profileLoading: needsTeachingProfile && navProfileLoading,
      profileError: needsTeachingProfile && navProfileError,
    });
  });
  const groupedNav = groupNavItems(role, visibleNavItems);

  return (
    <div className="min-h-screen bg-background">
      {/* Sidebar - Desktop */}
      <aside className="hidden md:fixed md:inset-y-0 md:flex md:w-64 md:flex-col print:hidden">
        <div className="flex min-h-0 flex-1 flex-col border-r bg-card">
          <div className="flex flex-1 flex-col overflow-y-auto pt-5 pb-4">
            <div className="flex flex-shrink-0 items-center px-4 mb-6">
              <h1 className="text-2xl font-bold tracking-tight text-primary">
                SkoolManage
              </h1>
            </div>
            <ScrollArea className="flex-1 px-3">
              <nav className="space-y-2">
                <Accordion type="multiple" className="w-full">
                  {groupedNav.map((g) => (
                    <AccordionItem key={g.label} value={g.label} className="border-0">
                      <AccordionTrigger className="px-3 py-2 rounded-lg hover:bg-accent no-underline">
                        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {g.label}
                        </span>
                      </AccordionTrigger>
                      <AccordionContent className="pb-2">
                        <div className="space-y-1">
                          {g.items.map((item) => {
                            const Icon = item.icon;
                            const isActive = location.pathname === item.href;
                            return (
                              <Link
                                key={item.name}
                                to={item.href}
                                data-testid={`nav-${item.name.toLowerCase().replace(/\s+/g, '-')}`}
                                className={cn(
                                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all',
                                  isActive
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-muted-foreground hover:text-foreground hover:bg-accent'
                                )}
                              >
                                <Icon className="h-5 w-5" />
                                {item.name}
                              </Link>
                            );
                          })}
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </nav>
            </ScrollArea>
          </div>
          <div className="flex flex-shrink-0 border-t p-4">
            <div className="flex items-center gap-3 w-full">
              <Avatar>
                <AvatarFallback className="bg-primary text-primary-foreground">
                  {getInitials(
                    user?.fullName ||
                      user?.FullName ||
                      user?.name ||
                      user?.email ||
                      user?.Email ||
                      'U'
                  )}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">
                  {user?.fullName ||
                    user?.FullName ||
                    user?.name ||
                    user?.email ||
                    user?.Email ||
                    'User'}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {user?.role}
                </p>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content — min-w-0 lets nested tables/flex rows shrink instead of overflowing horizontally */}
      <div className="md:pl-64 flex min-w-0 flex-1 flex-col print:pl-0">
        {/* Top Header */}
        <header className="sticky top-0 z-40 flex h-14 items-center gap-4 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 px-4 sm:px-6 print:hidden">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            data-testid="mobile-menu-toggle"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </Button>

          <div className="flex-1" />

          <NotificationBell />

          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            data-testid="theme-toggle"
          >
            {theme === 'dark' ? (
              <Sun className="h-5 w-5" />
            ) : (
              <Moon className="h-5 w-5" />
            )}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="rounded-full"
                data-testid="user-menu"
              >
                <Avatar>
                  <AvatarFallback className="bg-primary text-primary-foreground">
                    {getInitials(
                      user?.fullName ||
                        user?.FullName ||
                        user?.name ||
                        user?.email ||
                        user?.Email ||
                        'U'
                    )}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div>
                  <p className="font-medium">
                    {user?.fullName ||
                      user?.FullName ||
                      user?.name ||
                      user?.email ||
                      user?.Email ||
                      'User'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {user?.email || user?.Email}
                  </p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate('/profile')}>
                <Settings className="mr-2 h-4 w-4" />
                Settings
              </DropdownMenuItem>
              {installPromptEvent ? (
                <DropdownMenuItem
                  onClick={(e) => {
                    e.preventDefault();
                    handleInstallApp();
                  }}
                >
                  <Download className="mr-2 h-4 w-4" />
                  Install app
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onClick={handleLogout} data-testid="logout-btn">
                <LogOut className="mr-2 h-4 w-4" />
                Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden fixed inset-0 z-50 bg-background print:hidden">
            <div className="flex items-center justify-between p-4 border-b">
              <h1 className="text-xl font-bold tracking-tight text-primary">
                SkoolManage
              </h1>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileMenuOpen(false)}
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
            <ScrollArea className="h-[calc(100vh-4rem)] p-4">
              <nav className="space-y-2">
                <Accordion type="multiple" className="w-full">
                  {groupedNav.map((g) => (
                    <AccordionItem key={g.label} value={`m-${g.label}`} className="border-0">
                      <AccordionTrigger className="px-3 py-2 rounded-lg hover:bg-accent no-underline">
                        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {g.label}
                        </span>
                      </AccordionTrigger>
                      <AccordionContent className="pb-2">
                        <div className="space-y-1">
                          {g.items.map((item) => {
                            const Icon = item.icon;
                            const isActive = location.pathname === item.href;
                            return (
                              <Link
                                key={item.name}
                                to={item.href}
                                onClick={() => setMobileMenuOpen(false)}
                                className={cn(
                                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all',
                                  isActive
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-muted-foreground hover:text-foreground hover:bg-accent'
                                )}
                              >
                                <Icon className="h-5 w-5" />
                                {item.name}
                              </Link>
                            );
                          })}
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </nav>
            </ScrollArea>
          </div>
        )}

        {/* Announcement board for School Admin / Staff / Student */}
        {enableAnnouncements && latestAnnouncement && (
          <div className="px-4 sm:px-6 lg:px-8 py-2 border-b bg-amber-50 text-amber-900 flex items-start gap-3 print:hidden">
            <Bell className="h-4 w-4 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide truncate">
                {latestAnnouncement.title ?? latestAnnouncement.Title ?? 'Announcement'}
              </p>
              <p className="text-xs truncate">
                {latestAnnouncement.message ?? latestAnnouncement.Message ?? ''}
              </p>
            </div>
            {role === 'SchoolAdmin' && (
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => navigate('/communication')}
              >
                View all
              </Button>
            )}
          </div>
        )}

        {/* Page Content */}
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
};
