import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function userHasAnyPermission(userPerms, required) {
  if (!Array.isArray(userPerms) || !required) return false;
  const list = Array.isArray(required) ? required : [required];
  return list.some((p) => {
    const need = String(p).trim();
    if (!need) return false;
    if (userPerms.includes(need)) return true;
    const low = need.toLowerCase();
    return userPerms.some((x) => String(x).trim().toLowerCase() === low);
  });
}

export const ProtectedRoute = ({ children, requiredPermission, requiredRole }) => {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Check role if required
  if (requiredRole && user?.role !== requiredRole) {
    return <Navigate to="/unauthorized" replace />;
  }

  // Check permission if required (single string or array - user needs any of them)
  if (requiredPermission) {
    const hasAny = userHasAnyPermission(user?.perm, requiredPermission);
    if (!hasAny) return <Navigate to="/unauthorized" replace />;
  }

  return children;
};
