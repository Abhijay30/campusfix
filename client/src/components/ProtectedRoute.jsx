import { Navigate, Outlet, useLocation } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import { Spinner } from './ui';

/** Renders child routes only for a logged-in user (optionally with one of `roles`). */
export default function ProtectedRoute({ roles }) {
  const { user, isReady } = useAuth();
  const location = useLocation();

  if (!isReady) return <Spinner label="Checking your session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <Outlet />;
}
