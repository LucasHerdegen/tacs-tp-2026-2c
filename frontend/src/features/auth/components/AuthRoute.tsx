import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../authContext';

function SessionLoader() {
  return (
    <div className="flex min-h-64 flex-col items-center justify-center gap-3" role="status">
      <Loader2
        className="h-7 w-7 text-indigo-600 animate-spin motion-reduce:animate-none"
        aria-hidden="true"
      />
      <span className="text-sm font-medium text-slate-500">Verificando sesión…</span>
    </div>
  );
}

export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <SessionLoader />;
  }

  if (status === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

export function RequireAdmin() {
  const { status, user } = useAuth();

  if (status === 'loading') {
    return <SessionLoader />;
  }

  if (user?.rol !== 'ADMIN') {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}

export function GuestOnly() {
  const { status } = useAuth();

  if (status === 'loading') return null;
  if (status === 'authenticated') return <Navigate to="/" replace />;

  return <Outlet />;
}
