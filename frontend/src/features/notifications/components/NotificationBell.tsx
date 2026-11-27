import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Ban, Bell, Clock, CloudLightning, RefreshCw } from 'lucide-react';
import { useAuth } from '../../auth/authContext';
import { ApiError } from '../../../lib/api';
import { formatFechaHora } from '../../../utils/dateTime';
import { notificationsApi } from '../notificationsApi';
import { TIPO_NOTIFICACION_LABEL } from '../notificationLabels';
import type { NotificacionDto, TipoNotificacion } from '../types';

const INTERVALO_POLLING_MS = 30_000;
const TAMANIO_PAGINA_DEFAULT = 20;

function renderNotificationIcon(tipo: TipoNotificacion) {
  switch (tipo) {
    case 'CLIMA_DESFAVORABLE':
      return (
        <span className="h-8 w-8 rounded-lg bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0">
          <CloudLightning className="h-4 w-4" aria-hidden="true" />
        </span>
      );
    case 'RECORDATORIO_INICIO':
      return (
        <span className="h-8 w-8 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center shrink-0">
          <Clock className="h-4 w-4" aria-hidden="true" />
        </span>
      );
    case 'ACTIVIDAD_CANCELADA':
      return (
        <span className="h-8 w-8 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0">
          <Ban className="h-4 w-4" aria-hidden="true" />
        </span>
      );
    case 'REPROGRAMACION':
      return (
        <span className="h-8 w-8 rounded-lg bg-violet-50 text-violet-600 border border-violet-200 flex items-center justify-center shrink-0">
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
        </span>
      );
  }
}

export const NotificationBell: React.FC = () => {
  const { token } = useAuth();
  const navigate = useNavigate();

  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [notificaciones, setNotificaciones] = useState<NotificacionDto[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [errorList, setErrorList] = useState<string | null>(null);
  const contenedorRef = useRef<HTMLDivElement>(null);

  // Polling del contador de no leídas
  useEffect(() => {
    if (!token) return;
    let active = true;

    const consultarNoLeidas = () => {
      notificationsApi
        .contarNoLeidas(token)
        .then(({ cantidad }) => {
          if (active) setCount(cantidad);
        })
        .catch(() => {
          // Silencioso: un fallo puntual del polling no debe romper la UI.
        });
    };

    consultarNoLeidas();
    const intervalo = setInterval(consultarNoLeidas, INTERVALO_POLLING_MS);
    return () => {
      active = false;
      clearInterval(intervalo);
    };
  }, [token]);

  // Cerrar al clickear afuera o presionar Escape
  useEffect(() => {
    if (!open) return;
    function handleClickOutside(event: MouseEvent) {
      if (contenedorRef.current && !contenedorRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  async function handleToggle() {
    const abriendo = !open;
    setOpen(abriendo);
    if (!abriendo || !token) return;

    setLoadingList(true);
    setErrorList(null);
    try {
      const size = Math.max(TAMANIO_PAGINA_DEFAULT, count);
      const pagina = await notificationsApi.misNotificaciones(token, { size });
      setNotificaciones(pagina.content);

      const idsNoLeidas = pagina.content.filter((n) => !n.leida).map((n) => n.id);
      if (idsNoLeidas.length > 0) {
        await notificationsApi.marcarComoLeidas(idsNoLeidas, token);
        const idsMarcados = new Set(idsNoLeidas);
        setNotificaciones((prev) =>
          prev.map((n) => (idsMarcados.has(n.id) ? { ...n, leida: true } : n)),
        );
        try {
          const { cantidad } = await notificationsApi.contarNoLeidas(token);
          setCount(cantidad);
        } catch {
          setCount((prev) => Math.max(0, prev - idsNoLeidas.length));
        }
      }
    } catch (err) {
      setErrorList(
        err instanceof ApiError ? err.message : 'No pudimos cargar tus notificaciones.',
      );
    } finally {
      setLoadingList(false);
    }
  }

  function handleClickNotificacion(notificacion: NotificacionDto) {
    setOpen(false);
    if (notificacion.actividadId) {
      navigate(`/activities/${notificacion.actividadId}`);
    }
  }

  return (
    <div className="relative" ref={contenedorRef}>
      <button
        type="button"
        onClick={handleToggle}
        className="relative inline-flex items-center justify-center p-2 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer min-h-[40px] min-w-[40px]"
        aria-label={count > 0 ? `Notificaciones (${count} sin leer)` : 'Notificaciones'}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {count > 0 && (
          <span className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white ring-2 ring-white tabular-nums">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-96 max-h-[26rem] overflow-y-auto bg-white rounded-2xl shadow-xl border border-slate-200 z-50">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Notificaciones</h3>
            <span className="text-xs text-slate-500">Últimas actualizaciones</span>
          </div>

          {loadingList ? (
            <div className="p-4 space-y-3" role="status" aria-label="Cargando notificaciones">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="flex gap-3 animate-pulse">
                  <div className="h-8 w-8 rounded-lg bg-slate-200 shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3.5 w-full bg-slate-200 rounded" />
                    <div className="h-3 w-24 bg-slate-100 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : errorList ? (
            <p className="text-sm text-rose-700 text-center py-6 px-4" role="alert">
              {errorList}
            </p>
          ) : notificaciones.length === 0 ? (
            <div className="py-8 px-4 text-center">
              <Bell className="h-7 w-7 text-slate-300 mx-auto mb-2" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-700">No tenés notificaciones</p>
              <p className="text-xs text-slate-500 mt-0.5">
                Te avisaremos ante alertas climáticas o votaciones.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {notificaciones.map((notificacion) => (
                <li key={notificacion.id}>
                  <button
                    type="button"
                    onClick={() => handleClickNotificacion(notificacion)}
                    className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex gap-3 cursor-pointer"
                  >
                    {renderNotificationIcon(notificacion.tipo)}
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                        {TIPO_NOTIFICACION_LABEL[notificacion.tipo]}
                      </span>
                      <p className="text-sm text-slate-800 mt-0.5">{notificacion.contenido}</p>
                      <p className="text-xs text-slate-400 mt-1 tabular-nums">
                        {formatFechaHora(notificacion.fechaCreacion)}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
