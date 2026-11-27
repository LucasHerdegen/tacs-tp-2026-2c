import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Search, Shield, User as UserIcon, Users } from 'lucide-react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { AdminUsersSkeleton } from '../../../components/ui/Skeleton';
import { useToast } from '../../../components/ui/toastContext';
import { useDocumentTitle } from '../../../hooks/useDocumentTitle';
import { ApiError } from '../../../lib/api';
import { useAuth } from '../../auth/authContext';
import type { User, UserId, UserRole } from '../../auth/types';
import { adminApi } from '../adminApi';

function mensajeDeError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'No tenés permisos para gestionar usuarios.';
    return error.message;
  }

  return 'No pudimos conectarnos con el servidor.';
}

export function AdminUsers() {
  useDocumentTitle('Gestión de roles');
  const { token, user: authenticatedUser } = useAuth();
  const { showToast } = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatingUserId, setUpdatingUserId] = useState<UserId | null>(null);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    if (!token) return;
    let active = true;

    adminApi
      .usuarios(token)
      .then((foundUsers) => {
        if (!active) return;
        setUsers([...foundUsers].sort((first, second) => first.username.localeCompare(second.username)));
      })
      .catch((requestError: unknown) => {
        if (active) setError(mensajeDeError(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  async function handleRoleChange(targetUser: User, nextRole: UserRole) {
    if (!token || targetUser.rol === nextRole || targetUser.id === authenticatedUser?.id) return;

    setUpdatingUserId(targetUser.id);
    setError('');
    setSuccessMessage('');

    try {
      const updatedUser = await adminApi.actualizarRol(targetUser.id, nextRole, token);
      setUsers((currentUsers) =>
        currentUsers.map((currentUser) =>
          currentUser.id === updatedUser.id ? updatedUser : currentUser,
        ),
      );
      const msg = `El rol de ${updatedUser.username} ahora es ${updatedUser.rol}.`;
      setSuccessMessage(msg);
      showToast({ type: 'success', title: 'Rol actualizado', description: msg });
    } catch (requestError) {
      setError(mensajeDeError(requestError));
    } finally {
      setUpdatingUserId(null);
    }
  }

  const filteredUsers = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return users;
    return users.filter((u) => u.username.toLowerCase().includes(query));
  }, [users, searchTerm]);

  const adminCount = useMemo(
    () => users.filter((u) => u.rol === 'ADMIN').length,
    [users],
  );

  if (loading) {
    return <AdminUsersSkeleton />;
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Administración
          </p>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900">Gestión de roles</h1>
          <p className="mt-1 text-sm text-slate-600">
            Elegí qué usuarios tienen acceso a las funciones administrativas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 px-3 py-2 text-slate-700 tabular-nums">
            <Users className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>{users.length} usuarios</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-2 text-indigo-800 tabular-nums">
            <Shield className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <span>{adminCount} admins</span>
          </span>
        </div>
      </div>

      {error && (
        <div
          className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex items-center gap-2.5"
          role="alert"
        >
          <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {successMessage && (
        <div
          className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 flex items-center gap-2.5"
          role="status"
        >
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}

      <search>
        <div className="max-w-sm">
          <label htmlFor="admin-users-search" className="sr-only">
            Filtrar usuarios por nombre
          </label>
          <div className="relative">
            <Search
              className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="admin-users-search"
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filtrar por usuario…"
              className="input-field pl-10"
            />
          </div>
        </div>
      </search>

      {filteredUsers.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title={users.length === 0 ? 'No hay usuarios registrados' : 'No encontramos usuarios con ese filtro'}
          description={
            users.length === 0
              ? 'Cuando se registren nuevos usuarios aparecerán en este listado.'
              : 'Probá limpiando el texto de búsqueda.'
          }
          action={
            searchTerm ? (
              <Button variant="secondary" size="sm" onClick={() => setSearchTerm('')}>
                Mostrar todos
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <CardBody className="p-0">
            {/* Vista Mobile */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredUsers.map((listedUser) => {
                const nextRole: UserRole = listedUser.rol === 'ADMIN' ? 'USER' : 'ADMIN';
                const isUpdating = updatingUserId === listedUser.id;
                const isCurrentUser = listedUser.id === authenticatedUser?.id;

                return (
                  <div key={listedUser.id} className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className="h-8 w-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-bold shrink-0"
                        >
                          {listedUser.username.charAt(0).toUpperCase()}
                        </span>
                        <span className="font-semibold text-slate-900 truncate">
                          {listedUser.username}
                          {isCurrentUser && (
                            <span className="ml-1.5 text-xs font-normal text-slate-500">(vos)</span>
                          )}
                        </span>
                      </div>
                      <Badge variant={listedUser.rol === 'ADMIN' ? 'info' : 'neutral'} className="shrink-0">
                        {listedUser.rol === 'ADMIN' ? (
                          <Shield className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <UserIcon className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>{listedUser.rol}</span>
                      </Badge>
                    </div>
                    {isCurrentUser ? (
                      <p className="text-xs text-slate-500">No podés cambiar tu propio rol</p>
                    ) : (
                      <Button
                        className="w-full"
                        size="sm"
                        loading={isUpdating}
                        disabled={isUpdating}
                        onClick={() => handleRoleChange(listedUser, nextRole)}
                        variant={nextRole === 'ADMIN' ? 'primary' : 'secondary'}
                      >
                        {isUpdating
                          ? 'Actualizando…'
                          : nextRole === 'ADMIN'
                            ? 'Convertir en ADMIN'
                            : 'Convertir en USER'}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Vista Desktop */}
            <div
              tabIndex={0}
              role="region"
              aria-label="Listado de usuarios"
              className="hidden md:block overflow-x-auto"
            >
              <table className="w-full text-left text-sm">
                <caption className="sr-only">
                  Listado de usuarios registrados y gestión de roles administrativos
                </caption>
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th scope="col" className="px-6 py-3.5 font-bold">
                      Usuario
                    </th>
                    <th scope="col" className="px-6 py-3.5 font-bold">
                      Rol actual
                    </th>
                    <th scope="col" className="px-6 py-3.5 font-bold text-right">
                      Acción
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((listedUser) => {
                    const nextRole: UserRole = listedUser.rol === 'ADMIN' ? 'USER' : 'ADMIN';
                    const isUpdating = updatingUserId === listedUser.id;
                    const isCurrentUser = listedUser.id === authenticatedUser?.id;

                    return (
                      <tr key={listedUser.id} className="hover:bg-slate-50/80 transition-colors">
                        <th scope="row" className="px-6 py-4 font-semibold text-slate-900">
                          <div className="flex items-center gap-3">
                            <span
                              aria-hidden="true"
                              className="h-8 w-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-bold shrink-0"
                            >
                              {listedUser.username.charAt(0).toUpperCase()}
                            </span>
                            <span>
                              {listedUser.username}
                              {isCurrentUser && (
                                <span className="ml-2 text-xs font-normal text-slate-500">(vos)</span>
                              )}
                            </span>
                          </div>
                        </th>
                        <td className="px-6 py-4">
                          <Badge variant={listedUser.rol === 'ADMIN' ? 'info' : 'neutral'}>
                            {listedUser.rol === 'ADMIN' ? (
                              <Shield className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <UserIcon className="h-3 w-3" aria-hidden="true" />
                            )}
                            <span>{listedUser.rol}</span>
                          </Badge>
                        </td>
                        <td className="px-6 py-4 text-right">
                          {isCurrentUser ? (
                            <span className="text-xs text-slate-500">No podés cambiar tu rol</span>
                          ) : (
                            <Button
                              size="sm"
                              loading={isUpdating}
                              disabled={isUpdating}
                              onClick={() => handleRoleChange(listedUser, nextRole)}
                              variant={nextRole === 'ADMIN' ? 'primary' : 'secondary'}
                            >
                              {isUpdating
                                ? 'Actualizando…'
                                : nextRole === 'ADMIN'
                                  ? 'Convertir en ADMIN'
                                  : 'Convertir en USER'}
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardBody>
        </Card>
      )}
    </section>
  );
}
