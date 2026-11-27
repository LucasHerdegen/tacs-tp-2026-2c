import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../features/auth/authContext';
import type { TipoProveedorClima } from '../../features/auth/types';
import { NotificationBell } from '../../features/notifications/components/NotificationBell';

export const Navbar: React.FC = () => {
  const { status, user, logout, cambiarProveedorClima } = useAuth();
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
    } finally {
      setCambiandoProveedor(false);
    }
  }

  function handleLogout() {
    setMenuAbierto(false);
    logout();
  }

  return (
    <header className="bg-indigo-600 text-white shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center gap-2">
          <div className="flex-shrink-0 flex items-center">
            <Link
              to="/"
              onClick={() => setMenuAbierto(false)}
              className="text-lg sm:text-xl font-bold tracking-tight whitespace-nowrap"
            >
              ⛅ 404 Sol not found
            </Link>
          </div>

          {status === 'authenticated' && (
            <>
              <nav className="hidden xl:flex items-center gap-1.5">
                <Link to="/activities" className="hover:bg-indigo-500 px-2.5 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap">
                  Buscar Actividades
                </Link>
                <Link to="/my-activities" className="hover:bg-indigo-500 px-2.5 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap">
                  Mis Actividades
                </Link>
                {user?.rol === 'ADMIN' && (
                  <>
                    <Link to="/admin/usuarios" className="hover:bg-indigo-500 px-2.5 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap">
                      Usuarios
                    </Link>
                    <Link to="/admin/estadisticas" className="hover:bg-indigo-500 px-2.5 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap">
                      Estadísticas
                    </Link>
                  </>
                )}
                <button
                  type="button"
                  onClick={alternarProveedor}
                  disabled={cambiandoProveedor}
                  title="Cambiar proveedor de clima preferido (WeatherAPI vs Legacy)"
                  className={`rounded-full px-3 py-1 text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                    proveedorActual === 'LEGACY'
                      ? 'bg-amber-400 text-amber-950 border-amber-300 hover:bg-amber-300'
                      : 'bg-indigo-700 text-indigo-100 border-indigo-400 hover:bg-indigo-500'
                  }`}
                >
                  {cambiandoProveedor
                    ? 'Cambiando…'
                    : proveedorActual === 'LEGACY'
                      ? '🌩️ Clima: Legacy'
                      : '☀️ Clima: WeatherAPI'}
                </button>
                <NotificationBell />
                <span className="flex items-center border-l border-indigo-400 pl-3 text-sm whitespace-nowrap">
                  <span className="max-w-[140px] truncate" title={user?.username}>
                    {user?.username}
                  </span>
                  {user?.rol === 'ADMIN' && (
                    <span className="ml-2 rounded-full bg-indigo-200 px-2 py-0.5 text-xs font-semibold text-indigo-900">
                      Admin
                    </span>
                  )}
                </span>
                <button
                  className="rounded-md border border-indigo-300 px-3 py-2 text-sm font-medium transition-colors hover:bg-indigo-500 cursor-pointer whitespace-nowrap"
                  onClick={handleLogout}
                  type="button"
                >
                  Salir
                </button>
              </nav>

              <div className="flex items-center gap-1 xl:hidden">
                <NotificationBell />
                <button
                  type="button"
                  onClick={() => setMenuAbierto((prev) => !prev)}
                  className="rounded-md p-2 text-white hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-white cursor-pointer"
                  aria-label={menuAbierto ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
                  aria-expanded={menuAbierto}
                >
                  {menuAbierto ? '✕' : '☰'}
                </button>
              </div>
            </>
          )}

          {status === 'anonymous' && (
            <nav className="flex items-center gap-1.5 sm:gap-2">
              <Link className="rounded-md px-2.5 py-1.5 sm:px-3 sm:py-2 text-sm font-medium hover:bg-indigo-500 whitespace-nowrap" to="/login">
                Ingresar
              </Link>
              <Link className="rounded-md bg-white px-2.5 py-1.5 sm:px-3 sm:py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 whitespace-nowrap" to="/register">
                Crear cuenta
              </Link>
            </nav>
          )}
        </div>

        {status === 'authenticated' && menuAbierto && (
          <nav className="xl:hidden border-t border-indigo-500 py-3 space-y-2" aria-label="Menú móvil">
            <div className="flex flex-col space-y-1">
              <Link
                to="/activities"
                onClick={() => setMenuAbierto(false)}
                className="hover:bg-indigo-500 px-3 py-2 rounded-md text-sm font-medium transition-colors"
              >
                Buscar Actividades
              </Link>
              <Link
                to="/my-activities"
                onClick={() => setMenuAbierto(false)}
                className="hover:bg-indigo-500 px-3 py-2 rounded-md text-sm font-medium transition-colors"
              >
                Mis Actividades
              </Link>
              {user?.rol === 'ADMIN' && (
                <>
                  <Link
                    to="/admin/usuarios"
                    onClick={() => setMenuAbierto(false)}
                    className="hover:bg-indigo-500 px-3 py-2 rounded-md text-sm font-medium transition-colors"
                  >
                    Usuarios
                  </Link>
                  <Link
                    to="/admin/estadisticas"
                    onClick={() => setMenuAbierto(false)}
                    className="hover:bg-indigo-500 px-3 py-2 rounded-md text-sm font-medium transition-colors"
                  >
                    Estadísticas
                  </Link>
                </>
              )}
            </div>

            <div className="pt-2 border-t border-indigo-500 flex flex-wrap items-center justify-between gap-2 px-3">
              <button
                type="button"
                onClick={alternarProveedor}
                disabled={cambiandoProveedor}
                title="Cambiar proveedor de clima preferido (WeatherAPI vs Legacy)"
                className={`rounded-full px-3 py-1 text-xs font-semibold border transition-colors cursor-pointer ${
                  proveedorActual === 'LEGACY'
                    ? 'bg-amber-400 text-amber-950 border-amber-300 hover:bg-amber-300'
                    : 'bg-indigo-700 text-indigo-100 border-indigo-400 hover:bg-indigo-500'
                }`}
              >
                {cambiandoProveedor
                  ? 'Cambiando…'
                  : proveedorActual === 'LEGACY'
                    ? '🌩️ Clima: Legacy'
                    : '☀️ Clima: WeatherAPI'}
              </button>

              <div className="flex items-center gap-3">
                <span className="text-sm font-medium text-indigo-100">
                  {user?.username}
                  {user?.rol === 'ADMIN' && (
                    <span className="ml-2 rounded-full bg-indigo-200 px-2 py-0.5 text-xs font-semibold text-indigo-900">
                      Admin
                    </span>
                  )}
                </span>
                <button
                  className="rounded-md border border-indigo-300 px-3 py-1.5 text-sm font-medium transition-colors hover:bg-indigo-500 cursor-pointer"
                  onClick={handleLogout}
                  type="button"
                >
                  Salir
                </button>
              </div>
            </div>
          </nav>
        )}
      </div>
    </header>
  );
};
