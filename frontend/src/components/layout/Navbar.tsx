import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  BarChart3,
  CalendarCheck,
  CloudLightning,
  CloudSun,
  LogOut,
  Menu,
  Search,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../features/auth/authContext';
import type { TipoProveedorClima } from '../../features/auth/types';
import { NotificationBell } from '../../features/notifications/components/NotificationBell';
import { useToast } from '../ui/toastContext';

const desktopNavLinkClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm transition-colors whitespace-nowrap ${
    isActive
      ? 'bg-indigo-50 text-indigo-700 font-semibold ring-1 ring-inset ring-indigo-200/80'
      : 'text-slate-600 font-medium hover:bg-slate-100 hover:text-slate-900'
  }`;

const mobileNavLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm transition-colors ${
    isActive
      ? 'bg-indigo-50 text-indigo-700 font-semibold ring-1 ring-inset ring-indigo-200/80'
      : 'text-slate-700 font-medium hover:bg-slate-100'
  }`;

export const Navbar: React.FC = () => {
  const { status, user, logout, cambiarProveedorClima } = useAuth();
  const { showToast } = useToast();
  const [cambiandoProveedor, setCambiandoProveedor] = useState(false);
  const [menuAbierto, setMenuAbierto] = useState(false);

  const proveedorActual: TipoProveedorClima = user?.proveedorClima ?? 'WEATHER_API';

  async function alternarProveedor() {
    if (cambiandoProveedor) return;
    const siguiente: TipoProveedorClima =
      proveedorActual === 'LEGACY' ? 'WEATHER_API' : 'LEGACY';
    setCambiandoProveedor(true);
    try {
      await cambiarProveedorClima(siguiente);
      showToast({
        type: 'info',
        title: `Proveedor de clima: ${siguiente === 'LEGACY' ? 'Legacy (Humedad S.A.)' : 'WeatherAPI'}`,
        description: 'Las consultas meteorológicas usarán este proveedor como preferencia.',
      });
    } catch {
      showToast({
        type: 'error',
        title: 'No pudimos cambiar el proveedor',
        description: 'Intentá nuevamente en unos instantes.',
      });
    } finally {
      setCambiandoProveedor(false);
    }
  }

  function handleLogout() {
    setMenuAbierto(false);
    logout();
  }

  const renderProviderButton = (compact = false) => (
    <button
      type="button"
      onClick={alternarProveedor}
      disabled={cambiandoProveedor}
      title="Cambiar proveedor de clima preferido (WeatherAPI vs Legacy)"
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
        proveedorActual === 'LEGACY'
          ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
          : 'bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100'
      } ${compact ? '' : ''}`}
    >
      {proveedorActual === 'LEGACY' ? (
        <CloudLightning className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />
      ) : (
        <Sun className="h-3.5 w-3.5 text-amber-500 shrink-0" aria-hidden="true" />
      )}
      <span>
        {cambiandoProveedor
          ? 'Cambiando…'
          : proveedorActual === 'LEGACY'
            ? 'Clima: Legacy'
            : 'Clima: WeatherAPI'}
      </span>
    </button>
  );

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center gap-3">
          <div className="flex-shrink-0 flex items-center">
            <Link
              to="/"
              onClick={() => setMenuAbierto(false)}
              className="inline-flex items-center gap-2.5 text-slate-900 font-bold tracking-tight whitespace-nowrap rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <span className="h-9 w-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                <CloudSun className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-base sm:text-lg font-extrabold font-display">
                404 Sol not found
              </span>
            </Link>
          </div>

          {status === 'authenticated' && (
            <>
              <nav aria-label="Navegación principal" className="hidden lg:flex items-center gap-1">
                <NavLink to="/activities" className={desktopNavLinkClass}>
                  <Search className="h-4 w-4" aria-hidden="true" />
                  <span>Buscar</span>
                </NavLink>
                <NavLink to="/my-activities" className={desktopNavLinkClass}>
                  <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Mis Actividades</span>
                </NavLink>
                {user?.rol === 'ADMIN' && (
                  <>
                    <NavLink to="/admin/usuarios" className={desktopNavLinkClass}>
                      <Users className="h-4 w-4" aria-hidden="true" />
                      <span>Usuarios</span>
                    </NavLink>
                    <NavLink to="/admin/estadisticas" className={desktopNavLinkClass}>
                      <BarChart3 className="h-4 w-4" aria-hidden="true" />
                      <span>Estadísticas</span>
                    </NavLink>
                  </>
                )}
              </nav>

              <div className="hidden lg:flex items-center gap-2.5">
                {renderProviderButton()}
                <NotificationBell />

                <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
                  <span
                    aria-hidden="true"
                    className="h-7 w-7 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-bold shrink-0"
                  >
                    {(user?.username || 'U').charAt(0).toUpperCase()}
                  </span>
                  <span
                    className="text-sm font-semibold text-slate-800 max-w-[120px] truncate"
                    title={user?.username}
                  >
                    {user?.username}
                  </span>
                  {user?.rol === 'ADMIN' && (
                    <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                      Admin
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <LogOut className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>Salir</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 lg:hidden">
                <NotificationBell />
                <button
                  type="button"
                  onClick={() => setMenuAbierto((prev) => !prev)}
                  className="inline-flex items-center justify-center rounded-xl p-2 text-slate-700 hover:bg-slate-100 cursor-pointer min-h-[40px] min-w-[40px]"
                  aria-label={menuAbierto ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
                  aria-expanded={menuAbierto}
                  aria-controls="mobile-nav-menu"
                >
                  {menuAbierto ? (
                    <X className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Menu className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </>
          )}

          {status === 'anonymous' && (
            <nav aria-label="Acceso" className="flex items-center gap-2">
              <Link
                className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap transition-colors"
                to="/login"
              >
                Ingresar
              </Link>
              <Link
                className="rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 whitespace-nowrap transition-colors"
                to="/register"
              >
                Crear cuenta
              </Link>
            </nav>
          )}
        </div>

        {status === 'authenticated' && menuAbierto && (
          <nav
            id="mobile-nav-menu"
            className="lg:hidden border-t border-slate-200 py-3 space-y-3"
            aria-label="Menú móvil"
          >
            <div className="flex flex-col space-y-1">
              <NavLink
                to="/activities"
                onClick={() => setMenuAbierto(false)}
                className={mobileNavLinkClass}
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>Buscar Actividades</span>
              </NavLink>
              <NavLink
                to="/my-activities"
                onClick={() => setMenuAbierto(false)}
                className={mobileNavLinkClass}
              >
                <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                <span>Mis Actividades</span>
              </NavLink>
              {user?.rol === 'ADMIN' && (
                <>
                  <NavLink
                    to="/admin/usuarios"
                    onClick={() => setMenuAbierto(false)}
                    className={mobileNavLinkClass}
                  >
                    <Users className="h-4 w-4" aria-hidden="true" />
                    <span>Usuarios</span>
                  </NavLink>
                  <NavLink
                    to="/admin/estadisticas"
                    onClick={() => setMenuAbierto(false)}
                    className={mobileNavLinkClass}
                  >
                    <BarChart3 className="h-4 w-4" aria-hidden="true" />
                    <span>Estadísticas</span>
                  </NavLink>
                </>
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5 px-1">
              {renderProviderButton(true)}

              <div className="flex items-center gap-2.5">
                <span className="text-sm font-semibold text-slate-800 max-w-[140px] truncate">
                  {user?.username}
                </span>
                {user?.rol === 'ADMIN' && (
                  <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                    Admin
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <LogOut className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>Salir</span>
                </button>
              </div>
            </div>
          </nav>
        )}
      </div>
    </header>
  );
};
