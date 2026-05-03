import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const UnauthorizedPage = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const getHomeRoute = () => {
    const role = user?.role;
    if (role === 'SuperAdmin') return '/superadmin/dashboard';
    if (role === 'SchoolAdmin') return '/dashboard';
    if (role === 'Teacher') return '/teacher/dashboard';
    if (role === 'Student') return '/student/dashboard';
    if (role === 'Staff') return '/staff/my-attendance';
    return '/login';
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="text-center">
        <div className="flex justify-center mb-4">
          <div className="h-20 w-20 rounded-full bg-destructive/10 flex items-center justify-center">
            <AlertTriangle className="h-10 w-10 text-destructive" />
          </div>
        </div>
        <h1 className="text-4xl font-bold tracking-tight mb-2">403</h1>
        <h2 className="text-xl font-semibold mb-4">Access Denied</h2>
        <p className="text-muted-foreground mb-6 max-w-md">
          You don't have permission to access this page. Please contact your
          administrator if you believe this is an error.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link to={getHomeRoute()}>
            <Button variant="outline">Go to dashboard</Button>
          </Link>
          <Button
            onClick={() => {
              logout();
              navigate('/login', { replace: true });
            }}
          >
            Logout
          </Button>
        </div>
      </div>
    </div>
  );
};

export default UnauthorizedPage;
