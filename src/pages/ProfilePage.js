import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { useAuth } from '../context/AuthContext';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { authApi, schoolApi } from '../lib/api';
import { toast } from 'sonner';
import { Avatar, AvatarFallback } from '../components/ui/avatar';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { getInitials } from '../lib/utils';
import { User, Mail, Phone, MapPin, Shield, Edit } from 'lucide-react';

const ProfilePage = () => {
  const { user, hasPermission } = useAuth();
  const [editOpen, setEditOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [fullName, setFullName] = useState(user?.fullName ?? user?.FullName ?? '');
  const [schoolInfo, setSchoolInfo] = useState(null);
  const [profile, setProfile] = useState(null);

  React.useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const profRes = await authApi.getProfile();
        const profData = profRes?.data ?? profRes?.Data ?? profRes;
        if (active) {
          setProfile(profData || null);
          if (profData?.schoolCode || profData?.schoolName) {
            setSchoolInfo((prev) => ({
              ...(prev || {}),
              code: profData.schoolCode ?? prev?.code,
              name: profData.schoolName ?? prev?.name,
            }));
          }
        }
      } catch {
        if (active) setProfile(null);
      }

      try {
        const res = await schoolApi.getCurrentSchool();
        const data = res?.data ?? res?.Data ?? res;
        if (active) setSchoolInfo(data || null);
      } catch {
        if (active) setSchoolInfo((prev) => prev || null);
      }
    };

    load();

    return () => {
      active = false;
    };
  }, []);
  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const handleProfileSave = async (e) => {
    e.preventDefault();
    const name = fullName.trim();
    if (!name) {
      toast.error('Full name is required');
      return;
    }
    const res = await authApi.updateProfile({ fullName: name });
    if (res?.success ?? res?.Success ?? true) {
      toast.success(res?.message ?? res?.Message ?? 'Profile updated');
      setEditOpen(false);
    } else {
      toast.error(res?.message ?? res?.Message ?? 'Failed to update profile');
    }
  };

  const handlePasswordSave = async (e) => {
    e.preventDefault();
    if (!passwordData.currentPassword || !passwordData.newPassword) {
      toast.error('Please fill all fields');
      return;
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast.error('New password and confirm password do not match');
      return;
    }
    const res = await authApi.changePassword({
      currentPassword: passwordData.currentPassword,
      newPassword: passwordData.newPassword,
    });
    if (res?.success ?? res?.Success ?? true) {
      toast.success(res?.message ?? res?.Message ?? 'Password changed');
      setPasswordOpen(false);
      setPasswordData({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      });
    } else {
      toast.error(res?.message ?? res?.Message ?? 'Failed to change password');
    }
  };

  const displayName =
    profile?.fullName ??
    profile?.FullName ??
    (fullName || user?.fullName || user?.name || 'User');

  const displayEmail = profile?.email ?? profile?.Email ?? user?.email ?? 'Not set';

  const displayRole =
    profile?.role ??
    profile?.Role ??
    profile?.entityType ??
    profile?.EntityType ??
    user?.role;

  return (
    <AppLayout>
      <PageHeader
        title="My Profile"
        description="View and manage your profile information"
        action={
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setPasswordOpen(true)}
            >
              Change Password
            </Button>
            <Button
              data-testid="edit-profile-btn"
              onClick={() => setEditOpen(true)}
            >
              <Edit className="h-4 w-4 mr-2" />
              Edit Profile
            </Button>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <Card>
            <CardContent className="pt-6">
              <div className="flex flex-col items-center">
                <Avatar className="h-32 w-32 mb-4">
                  <AvatarFallback className="bg-primary text-primary-foreground text-4xl">
                    {getInitials(displayName || displayEmail || 'U')}
                  </AvatarFallback>
                </Avatar>
                <h2 className="text-2xl font-bold mb-1">
                  {displayName}
                </h2>
                <Badge variant="secondary" className="mb-4">
                  {displayRole}
                </Badge>
                <p className="text-sm text-muted-foreground text-center">
                  {displayEmail}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="mt-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5" />
                Permissions
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {user?.permissions && user.permissions.length > 0 ? (
                  user.permissions.map((permission) => (
                    <div
                      key={permission}
                      className="flex items-center gap-2 text-sm"
                    >
                      <div className="h-2 w-2 rounded-full bg-primary" />
                      <span>{permission}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No permissions assigned
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          {(hasPermission('Leave.ViewOwn') || hasPermission('Leave.Apply')) &&
            user?.role !== 'SchoolAdmin' && (
            <Card className="mt-6">
              <CardHeader>
                <CardTitle>Leave</CardTitle>
              </CardHeader>
              <CardContent>
                <Button asChild variant="outline" className="w-full">
                  <Link
                    to={
                      user?.role === 'Teacher'
                        ? '/teacher/leaves'
                        : user?.role === 'Staff'
                          ? '/staff/leaves'
                          : user?.role === 'Student'
                            ? '/student/leaves'
                            : '/leaves'
                    }
                  >
                    My leaves
                  </Link>
                </Button>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Personal Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label className="text-sm font-medium flex items-center gap-2">
                    <Mail className="h-4 w-4" />
                    Email
                  </Label>
                  <p className="text-sm">{displayEmail}</p>
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium flex items-center gap-2">
                    <Phone className="h-4 w-4" />
                    School Code
                  </Label>
                  <p className="text-sm font-mono">
                    {schoolInfo?.code ??
                      schoolInfo?.Code ??
                      user?.schoolCode ??
                      user?.school_code ??
                      'Not set'}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium flex items-center gap-2">
                    <Phone className="h-4 w-4" />
                    {profile?.entityType === 'Staff' || profile?.EntityType === 'Staff'
                      ? 'Staff Name'
                      : profile?.entityType === 'Student' ||
                        profile?.EntityType === 'Student'
                      ? 'Student Name'
                      : 'Admin Name'}
                  </Label>
                  <p className="text-sm">
                    {profile?.entityType === 'Staff' || profile?.EntityType === 'Staff'
                      ? displayName
                      : profile?.entityType === 'Student' ||
                        profile?.EntityType === 'Student'
                      ? displayName
                      : schoolInfo?.adminName ??
                        schoolInfo?.AdminName ??
                        displayName ??
                        'Not set'}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium flex items-center gap-2">
                    <Phone className="h-4 w-4" />
                    {profile?.entityType === 'Staff' || profile?.EntityType === 'Staff'
                      ? 'Staff Mobile'
                      : profile?.entityType === 'Student' ||
                        profile?.EntityType === 'Student'
                      ? 'Parent Mobile'
                      : 'Admin Mobile'}
                  </Label>
                  <p className="text-sm">
                    {profile?.entityType === 'Staff' || profile?.EntityType === 'Staff'
                      ? profile?.staffMobileNo ??
                        profile?.StaffMobileNo ??
                        'Not set'
                      : profile?.entityType === 'Student' ||
                        profile?.EntityType === 'Student'
                      ? profile?.parentMobileNo ??
                        profile?.ParentMobileNo ??
                        'Not set'
                      : schoolInfo?.contactPhone ??
                        schoolInfo?.ContactPhone ??
                        'Not set'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Account Security</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium">Password</Label>
                <div className="flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">••••••••</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPasswordOpen(true)}
                  >
                    Change Password
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium">Two-Factor Authentication</Label>
                <div className="flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">Not enabled</p>
                  <Button variant="outline" size="sm">
                    Enable 2FA
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {editOpen && (
            <Card>
              <CardHeader>
                <CardTitle>Edit Profile</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  className="space-y-4"
                  onSubmit={handleProfileSave}
                >
                  <div className="space-y-2">
                    <Label htmlFor="fullName">Full Name</Label>
                    <Input
                      id="fullName"
                      value={fullName}
                      onChange={(e) =>
                        setFullName(e.target.value)
                      }
                      required
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setEditOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button type="submit">Save</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {passwordOpen && (
            <Card>
              <CardHeader>
                <CardTitle>Change Password</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  className="space-y-4"
                  onSubmit={handlePasswordSave}
                >
                  <div className="space-y-2">
                    <Label htmlFor="currentPassword">
                      Current Password
                    </Label>
                    <Input
                      id="currentPassword"
                      type="password"
                      value={passwordData.currentPassword}
                      onChange={(e) =>
                        setPasswordData((prev) => ({
                          ...prev,
                          currentPassword: e.target.value,
                        }))
                      }
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="newPassword">
                      New Password
                    </Label>
                    <Input
                      id="newPassword"
                      type="password"
                      value={passwordData.newPassword}
                      onChange={(e) =>
                        setPasswordData((prev) => ({
                          ...prev,
                          newPassword: e.target.value,
                        }))
                      }
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword">
                      Confirm New Password
                    </Label>
                    <Input
                      id="confirmPassword"
                      type="password"
                      value={passwordData.confirmPassword}
                      onChange={(e) =>
                        setPasswordData((prev) => ({
                          ...prev,
                          confirmPassword: e.target.value,
                        }))
                      }
                      required
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setPasswordOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button type="submit">Save</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Activity Log</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex items-start gap-3 pb-3 border-b">
                  <div className="h-2 w-2 rounded-full bg-green-500 mt-2" />
                  <div>
                    <p className="text-sm font-medium">Login successful</p>
                    <p className="text-xs text-muted-foreground">Today at 9:30 AM</p>
                  </div>
                </div>
                <div className="flex items-start gap-3 pb-3 border-b">
                  <div className="h-2 w-2 rounded-full bg-blue-500 mt-2" />
                  <div>
                    <p className="text-sm font-medium">Profile updated</p>
                    <p className="text-xs text-muted-foreground">Yesterday at 3:15 PM</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="h-2 w-2 rounded-full bg-blue-500 mt-2" />
                  <div>
                    <p className="text-sm font-medium">Password changed</p>
                    <p className="text-xs text-muted-foreground">3 days ago</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppLayout>
  );
};

export default ProfilePage;
