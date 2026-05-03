import { useAuth } from '../context/AuthContext';

/**
 * Component to conditionally render based on permission
 */
export const PermissionGuard = ({ permission, children, fallback = null }) => {
  const { hasPermission } = useAuth();

  if (!hasPermission(permission)) {
    return fallback;
  }

  return children;
};
