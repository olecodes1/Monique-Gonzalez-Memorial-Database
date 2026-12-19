import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import type { Role } from '../lib/types';

export function Loading() {
  return (
    <div className="d-flex justify-content-center align-items-center py-5 text-muted">
      <div className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
      Loading…
    </div>
  );
}

interface ProtectedRouteProps {
  roles?: Role[];
  children: ReactNode;
}

/** Requires a signed-in user; redirects to login, forced password change, or blocks by role. */
export function ProtectedRoute({ roles, children }: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center min-vh-100">
        <Loading />
      </div>
    );
  }
  if (!user) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/login" state={{ from }} replace />;
  }
  if (user.must_change_password && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="card mg-card">
        <div className="card-body text-center py-5">
          <h2 className="mg-page-title mb-2">Access denied</h2>
          <p className="text-muted mb-0">You do not have permission to view this page.</p>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
