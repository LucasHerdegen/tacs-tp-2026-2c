import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, Link, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  CloudRain,
  CloudSun,
  Crown,
  ExternalLink,
  Flag,
  MapPin,
  RefreshCw,
  Settings,
  ShieldAlert,
  Sun,
  Thermometer,
  UserMinus,
  UserPlus,
  Users,
  Wind,
  X,
  XCircle,
} from 'lucide-react';
import { Card, CardBody } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { ActivityDetailSkeleton } from '../../../components/ui/Skeleton';
import { useToast } from '../../../components/ui/toastContext';
import { useDocumentTitle } from '../../../hooks/useDocumentTitle';
import { useAuth } from '../../auth/authContext';
import { ApiError } from '../../../lib/api';
import { activitiesApi } from '../activitiesApi';
import { ESTADO_BADGE, TIPO_ACTIVIDAD_LABEL } from '../activityLabels';
import { ActivityLocationMap } from '../components/ActivityLocationMap';
import { VotingSection } from '../../voting/components/VotingSection';
import { ARGENTINA_TIMEZONE, parseFechaArgentina } from '../../../utils/dateTime';
import type { Actividad, PronosticoRespuesta } from '../types';
import {
  canManageActivity,
  isParticipant,
  isActivityCanceled,
  isActivityTerminal,
} from '../activityPermissions';

export const ActivityDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const actividadId = id ?? '';
  const { user, token } = useAuth();
  const { showToast } = useToast();

  const [activity, setActivity] = useState<Actividad | null>(null);
  const [pronostico, setPronostico] = useState<PronosticoRespuesta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState<string | null>(() => {
    const state = location.state as { successMessage?: string } | null;
    return state?.successMessage ?? null;
  });
  const [busy, setBusy] = useState(false);
  const toastShownRef = useRef(false);

  useEffect(() => {
    const state = location.state as { successMessage?: string } | null;
    if (state?.successMessage) {
      if (!toastShownRef.current) {
        toastShownRef.current = true;
        showToast({ type: 'success', title: state.successMessage });
      }
      window.history.replaceState({}, document.title);
    }
  }, [location.state, showToast]);

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [mostrarTodosParticipantes, setMostrarTodosParticipantes] = useState(false);
  const [mostrarHistorialReprogramaciones, setMostrarHistorialReprogramaciones] = useState(false);

  useDocumentTitle(activity ? activity.titulo : 'Detalle de Actividad');

  const esParticipante = isParticipant(activity, user);
  const esOrganizador = canManageActivity(activity, user);
  const estaCancelada = isActivityCanceled(activity);
  const esEstadoTerminal = isActivityTerminal(activity);

  const cargarClimaSiAplica = useCallback(
    async (actividadEncontrada: Actividad | null, isActive: () => boolean) => {
      if (!token || !user || !actividadEncontrada) {
        if (isActive()) setPronostico(null);
        return;
      }
      const yaParticipa = actividadEncontrada.participantes.some((p) => p.id === user.id);
      const esOrg = actividadEncontrada.organizador?.id === user.id;

      if ((yaParticipa || esOrg) && actividadEncontrada.estadoActividad !== 'CANCELADA') {
        try {
          const pronosticoEncontrado = await activitiesApi.clima(actividadId, token);
          if (isActive()) setPronostico(pronosticoEncontrado);
        } catch (err) {
          console.error('Error al obtener el pronóstico del clima:', err);
        }
      } else if (isActive()) {
        setPronostico(null);
      }
    },
    [actividadId, token, user],
  );

  const cargarTodo = useCallback(async () => {
    if (!actividadId || !token || !user) return;
    try {
      const actividadEncontrada = await activitiesApi.obtener(actividadId, token);
      setActivity(actividadEncontrada);
      setLoading(false);
      void cargarClimaSiAplica(actividadEncontrada, () => true);
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'No pudimos cargar la actividad.');
      setLoading(false);
    }
  }, [actividadId, cargarClimaSiAplica, token, user]);

  useEffect(() => {
    let active = true;
    if (!actividadId || !token || !user) return;

    activitiesApi
      .obtener(actividadId, token)
      .then((actividadEncontrada) => {
        if (!active) return;
        setActivity(actividadEncontrada);
        setLoading(false);
        void cargarClimaSiAplica(actividadEncontrada, () => active);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(requestError instanceof ApiError ? requestError.message : 'No pudimos cargar la actividad.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [actividadId, cargarClimaSiAplica, token, user]);

  async function handleJoin() {
    if (!token || !user || !activity || esEstadoTerminal) return;
    setBusy(true);
    setError('');
    try {
      await activitiesApi.unirse(activity.id, token);
      await cargarTodo();
      showToast({
        type: 'success',
        title: 'Te sumaste a la actividad',
        description: `Ya sos parte de "${activity.titulo}".`,
      });
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'No pudimos sumarte a la actividad.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmLeave() {
    if (!token || !user || !activity || esEstadoTerminal) return;
    setLeaving(true);
    setError('');
    try {
      await activitiesApi.bajarse(activity.id, token);
      setShowLeaveModal(false);
      await cargarTodo();
      showToast({
        type: 'info',
        title: 'Te diste de baja',
        description: `Liberaste tu lugar en "${activity.titulo}".`,
      });
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'No pudimos darte de baja de la actividad.');
    } finally {
      setLeaving(false);
    }
  }

  function handleParticipationClick() {
    if (esParticipante) {
      setShowLeaveModal(true);
    } else {
      void handleJoin();
    }
  }

  async function handleCancelActivity() {
    if (!token || !activity || esEstadoTerminal) return;
    setCanceling(true);
    setError('');
    try {
      await activitiesApi.cancelar(activity.id, token);
      setShowCancelModal(false);
      await cargarTodo();
      showToast({
        type: 'warning',
        title: 'Actividad cancelada',
        description: 'Se notificó a los participantes.',
      });
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'No pudimos cancelar la actividad.');
      setShowCancelModal(false);
    } finally {
      setCanceling(false);
    }
  }

  const getFormattedSchedule = () => {
    if (!activity) return { fechaTexto: '', horarioTexto: '', duracionTexto: '' };
    try {
      const inicio = parseFechaArgentina(activity.fecha);
      const duracion = activity.duracionEstimada || 1;
      const fin = new Date(inicio.getTime() + duracion * 3600 * 1000);

      const fechaRaw = inicio.toLocaleDateString('es-AR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: ARGENTINA_TIMEZONE,
      });
      const fechaTexto = fechaRaw.charAt(0).toUpperCase() + fechaRaw.slice(1);

      const horaInicio = inicio.toLocaleTimeString('es-AR', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: ARGENTINA_TIMEZONE,
      });
      const horaFin = fin.toLocaleTimeString('es-AR', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: ARGENTINA_TIMEZONE,
      });

      return {
        fechaTexto,
        horarioTexto: `${horaInicio} a ${horaFin} hs`,
        duracionTexto: `${duracion} ${duracion === 1 ? 'hora' : 'horas'}`,
      };
    } catch {
      return {
        fechaTexto: activity.fecha,
        horarioTexto: '',
        duracionTexto: `${activity.duracionEstimada || 1} hs`,
      };
    }
  };

  const checkWeatherStatus = () => {
    if (!pronostico?.pronosticoFuturo || !activity?.reglasClima) return null;
    const { probabilidadLluvia, viento, temperatura } = pronostico.pronosticoFuturo;
    const { maxProbabilidadLluvia, maxViento, minTemperatura, maxTemperatura } = activity.reglasClima;

    const alertas: string[] = [];

    const lluviaOk = maxProbabilidadLluvia == null || probabilidadLluvia <= maxProbabilidadLluvia;
    if (!lluviaOk) {
      alertas.push(`Lluvia (${probabilidadLluvia}%) supera el máx. pactado de ${maxProbabilidadLluvia}%`);
    }

    const vientoOk = maxViento == null || viento <= maxViento;
    if (!vientoOk) {
      alertas.push(`Viento (${viento} km/h) supera el límite de ${maxViento} km/h`);
    }

    const tempMinOk = minTemperatura == null || temperatura >= minTemperatura;
    if (!tempMinOk) {
      alertas.push(`Temperatura (${temperatura}°C) es menor a la mínima de ${minTemperatura}°C`);
    }

    const tempMaxOk = maxTemperatura == null || temperatura <= maxTemperatura;
    if (!tempMaxOk) {
      alertas.push(`Temperatura (${temperatura}°C) supera la máxima de ${maxTemperatura}°C`);
    }

    const apto = alertas.length === 0;

    return {
      apto,
      alertas,
      lluviaOk,
      vientoOk,
      tempOk: tempMinOk && tempMaxOk,
    };
  };

  const estadoBadge = activity ? ESTADO_BADGE[activity.estadoActividad] : null;

  const getParticipationButtonConfig = () => {
    if (estaCancelada) {
      return { text: 'Actividad Cancelada', disabled: true, variant: 'secondary' as const };
    }
    if (activity?.estadoActividad === 'FINALIZADA') {
      return { text: 'Actividad Finalizada', disabled: true, variant: 'secondary' as const };
    }
    if (esParticipante) {
      return { text: 'Bajarme de la actividad', disabled: busy || leaving, variant: 'danger' as const };
    }
    const isFull = activity ? activity.participantes.length >= activity.maximoParticipantes : false;
    if (isFull) {
      return { text: 'Actividad Completa (Sin cupos)', disabled: true, variant: 'secondary' as const };
    }
    return { text: 'Sumarme a la actividad', disabled: busy || leaving, variant: 'primary' as const };
  };

  if (!actividadId) {
    return (
      <div className="max-w-2xl mx-auto py-12">
        <EmptyState
          icon={<AlertCircle className="h-6 w-6" />}
          title="Actividad no encontrada"
          description="El identificador solicitado no es válido."
          action={
            <Link to="/activities" className="btn btn-secondary">
              Volver al buscador
            </Link>
          }
        />
      </div>
    );
  }

  if (loading) {
    return <ActivityDetailSkeleton />;
  }

  if (!activity) {
    return (
      <div className="max-w-2xl mx-auto py-12">
        <EmptyState
          icon={<AlertCircle className="h-6 w-6" />}
          title={error || 'Actividad no encontrada'}
          description="No pudimos encontrar la actividad solicitada o no tenés acceso a ella."
          action={
            <Link to="/activities" className="btn btn-secondary">
              Volver al buscador
            </Link>
          }
        />
      </div>
    );
  }

  const isFull = activity.participantes.length >= activity.maximoParticipantes;
  const participationBtn = getParticipationButtonConfig();
  const schedule = getFormattedSchedule();
  const weatherStatus = checkWeatherStatus();
  const hasCoordinates =
    activity.ubicacion.latitud != null && activity.ubicacion.longitud != null;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Navegación de retorno */}
      <div>
        <Link
          to="/activities"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-800 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Volver al listado de actividades</span>
        </Link>
      </div>

      {successMessage && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900 shadow-xs"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-950 cursor-pointer"
            aria-label="Cerrar notificación"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {error && (
        <div
          className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex items-center gap-2.5"
          role="alert"
        >
          <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Banners de Estado de la Actividad */}
      {estaCancelada && (
        <div className="bg-rose-50 border border-rose-200 text-rose-900 p-4 rounded-2xl flex items-start gap-3">
          <Ban className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="font-bold text-sm">Actividad Cancelada</h2>
            <p className="text-sm text-rose-800 mt-0.5">
              El organizador ha cancelado esta actividad. No se permiten nuevas inscripciones ni modificaciones.
            </p>
          </div>
        </div>
      )}

      {activity.estadoActividad === 'FINALIZADA' && (
        <div className="bg-slate-100 border border-slate-200 text-slate-800 p-4 rounded-2xl flex items-start gap-3">
          <Flag className="h-5 w-5 text-slate-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="font-bold text-sm">Actividad Finalizada</h2>
            <p className="text-sm text-slate-600 mt-0.5">Esta actividad ya se ha realizado.</p>
          </div>
        </div>
      )}

      {activity.estadoActividad === 'REPROGRAMADA' && (
        <div className="bg-violet-50 border border-violet-200 text-violet-950 p-4 rounded-2xl flex items-start gap-3">
          <RefreshCw className="h-5 w-5 text-violet-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1.5 w-full">
            <h2 className="font-bold text-sm">Actividad Reprogramada</h2>
            <p className="text-sm text-violet-900">
              Esta actividad fue reprogramada debido a condiciones climáticas u organizativas. Nueva fecha pactada:{' '}
              <strong>
                {schedule.fechaTexto} ({schedule.horarioTexto})
              </strong>
              .
            </p>
            {activity.cambiosFecha && activity.cambiosFecha.length > 0 && (
              <div className="pt-1">
                <button
                  type="button"
                  aria-expanded={mostrarHistorialReprogramaciones}
                  onClick={() => setMostrarHistorialReprogramaciones((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-950 underline cursor-pointer"
                >
                  <span>
                    {mostrarHistorialReprogramaciones
                      ? 'Ocultar historial de reprogramaciones'
                      : `Ver historial de reprogramaciones (${activity.cambiosFecha.length})`}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${mostrarHistorialReprogramaciones ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
                {mostrarHistorialReprogramaciones && (
                  <div className="mt-2 space-y-1.5 bg-white/90 border border-violet-200 rounded-xl p-3 text-xs">
                    {activity.cambiosFecha.map((cambio, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col sm:flex-row sm:justify-between text-violet-900 py-1 border-b border-violet-100 last:border-b-0 gap-1"
                      >
                        <span className="text-violet-700 font-medium tabular-nums">
                          Reprogramado el{' '}
                          {parseFechaArgentina(cambio.fecha).toLocaleDateString('es-AR', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false,
                            timeZone: ARGENTINA_TIMEZONE,
                          })}{' '}
                          hs:
                        </span>
                        <span className="tabular-nums">
                          De{' '}
                          <span className="line-through text-violet-400">
                            {parseFechaArgentina(cambio.fechaAntigua).toLocaleString('es-AR', {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                              hour12: false,
                              timeZone: ARGENTINA_TIMEZONE,
                            })}{' '}
                            hs
                          </span>{' '}
                          a{' '}
                          <span className="font-bold text-violet-950">
                            {parseFechaArgentina(cambio.fechaNueva).toLocaleString('es-AR', {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                              hour12: false,
                              timeZone: ARGENTINA_TIMEZONE,
                            })}{' '}
                            hs
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Header Principal */}
      <Card>
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              {estadoBadge && (
                <Badge variant={estadoBadge.variant} className="px-3 py-1">
                  {estadoBadge.label}
                </Badge>
              )}
              <Badge variant="info" className="px-3 py-1">
                {TIPO_ACTIVIDAD_LABEL[activity.tipoActividad] ?? activity.tipoActividad}
              </Badge>
            </div>

            {esOrganizador && !esEstadoTerminal && (
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/activities/${activity.id}/weather-config`}
                  className="btn btn-secondary btn-sm"
                >
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Configurar clima</span>
                </Link>
                <Button
                  variant="danger"
                  size="sm"
                  type="button"
                  onClick={() => setShowCancelModal(true)}
                >
                  <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cancelar</span>
                </Button>
              </div>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            {activity.titulo}
          </h1>

          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <span>Organizado por</span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
              <span
                aria-hidden="true"
                className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-bold"
              >
                {(activity.organizador?.username || 'U').charAt(0).toUpperCase()}
              </span>
              <span>{activity.organizador?.username}</span>
              {user?.id === activity.organizador?.id && (
                <Badge variant="neutral" className="text-[11px]">
                  Vos
                </Badge>
              )}
            </span>
          </div>
        </CardBody>
      </Card>

      {/* Layout en 2 Columnas Balanceado */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Columna Izquierda: Detalle + Mapa + Cupos y Participantes */}
        <div className="lg:col-span-7 space-y-6">
          {/* Detalle y Mapa */}
          <Card>
            <CardBody className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900 mb-2">Detalle de la actividad</h2>
                <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                  {activity.descripcion || 'Sin descripción adicional.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                <div className="flex items-start gap-3 rounded-xl bg-slate-50 border border-slate-200/70 p-3.5">
                  <span className="h-9 w-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                    <Calendar className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500 uppercase font-bold tracking-wider">
                      Fecha y Horario
                    </p>
                    <p className="font-semibold text-sm text-slate-900 mt-0.5">{schedule.fechaTexto}</p>
                    <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                      {schedule.horarioTexto}{' '}
                      <span className="text-slate-400">({schedule.duracionTexto})</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl bg-slate-50 border border-slate-200/70 p-3.5">
                  <span className="h-9 w-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500 uppercase font-bold tracking-wider">
                      Lugar
                    </p>
                    <p className="font-semibold text-sm text-slate-900 mt-0.5 break-words">
                      {activity.ubicacion.ciudad}
                    </p>
                    {!hasCoordinates && (
                      <p className="text-xs text-slate-500 mt-0.5">Sin coordenadas en mapa</p>
                    )}
                  </div>
                </div>
              </div>

              {hasCoordinates && (
                <ActivityLocationMap
                  ciudad={activity.ubicacion.ciudad}
                  latitud={activity.ubicacion.latitud!}
                  longitud={activity.ubicacion.longitud!}
                />
              )}

              {!hasCoordinates && (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 border border-dashed border-slate-200 px-4 py-3 text-xs text-slate-600">
                  <span>Esta actividad no tiene coordenadas exactas cargadas en el mapa.</span>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(activity.ubicacion.ciudad)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline shrink-0"
                  >
                    <span>Buscar lugar</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              )}
            </CardBody>
          </Card>

          {/* Cupos, Quórum y Lista de Inscriptos */}
          <Card>
            <CardBody className="space-y-5">
              {esOrganizador && (
                <div className="p-3.5 bg-indigo-50/80 border border-indigo-200/80 rounded-xl text-xs text-indigo-950 flex items-start gap-2.5">
                  <Crown className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <span className="font-bold block text-sm">Sos el organizador</span>
                    <p className="text-indigo-800 mt-0.5">
                      Gestionás los cupos, las reglas de clima y la coordinación de esta actividad.
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <Users className="h-5 w-5 text-indigo-600" aria-hidden="true" />
                    <span>Cupos y Quórum</span>
                  </h2>
                  <span className="text-xs font-semibold text-slate-600 tabular-nums">
                    {activity.participantes.length} / {activity.maximoParticipantes} inscriptos
                  </span>
                </div>

                <ProgressBar
                  label="Ocupación de cupos de la actividad"
                  max={activity.maximoParticipantes}
                  value={activity.participantes.length}
                  variant={estaCancelada ? 'neutral' : isFull ? 'error' : 'primary'}
                  className="h-2.5"
                />

                {!estaCancelada && activity.estadoActividad !== 'FINALIZADA' && (
                  <div>
                    {activity.participantes.length >= activity.minimoParticipantes ? (
                      <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2.5">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                        <div>
                          <span className="font-bold">Quórum asegurado</span>
                          <p className="text-emerald-800 mt-0.5 tabular-nums">
                            Se alcanzó el mínimo de {activity.minimoParticipantes} inscriptos.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2.5">
                        <Clock className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
                        <div>
                          <span className="font-bold tabular-nums">
                            Faltan {activity.minimoParticipantes - activity.participantes.length} inscriptos
                          </span>
                          <p className="text-amber-800 mt-0.5 tabular-nums">
                            Mínimo para confirmar: {activity.minimoParticipantes} personas.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {!esOrganizador && (
                  <Button
                    variant={participationBtn.variant}
                    size="lg"
                    onClick={handleParticipationClick}
                    loading={busy}
                    disabled={participationBtn.disabled}
                    className="w-full"
                  >
                    {!busy && (esParticipante ? (
                      <UserMinus className="h-4 w-4" aria-hidden="true" />
                    ) : !isFull && !esEstadoTerminal ? (
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                    ) : null)}
                    <span>{busy ? 'Procesando…' : participationBtn.text}</span>
                  </Button>
                )}
              </div>

              {/* Participantes */}
              <div className="pt-4 border-t border-slate-100">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="text-xs uppercase font-bold tracking-wider text-slate-500">
                    Inscriptos ({activity.participantes.length})
                  </h3>
                  {activity.participantes.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setMostrarTodosParticipantes((prev) => !prev)}
                      className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer"
                    >
                      {mostrarTodosParticipantes
                        ? 'Ver menos'
                        : `Ver todos (${activity.participantes.length})`}
                    </button>
                  )}
                </div>

                {activity.participantes.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">
                    Aún no hay inscriptos. ¡Sé el primero en sumarte!
                  </p>
                ) : (
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(mostrarTodosParticipantes
                      ? activity.participantes
                      : activity.participantes.slice(0, 4)
                    ).map((participante) => {
                      const isCreator = participante.id === activity.organizador?.id;
                      const isMe = user?.id === participante.id;
                      const initial = (participante.username || 'U').charAt(0).toUpperCase();

                      return (
                        <li
                          key={participante.id}
                          className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              aria-hidden="true"
                              className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs shrink-0"
                            >
                              {initial}
                            </span>
                            <span className="font-semibold text-slate-900 truncate">
                              {participante.username}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0 ml-2">
                            {isCreator && (
                              <Badge variant="warning" className="text-[10px] px-1.5 py-0">
                                <Crown className="h-3 w-3" aria-hidden="true" />
                                <span>Org.</span>
                              </Badge>
                            )}
                            {isMe && (
                              <Badge variant="info" className="text-[10px] px-1.5 py-0">
                                Vos
                              </Badge>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </CardBody>
          </Card>
        </div>

        {/* Columna Derecha: Pronóstico con Semáforo + Panel de Votación */}
        <div className="lg:col-span-5 space-y-6">
          <Card>
            <CardBody className="space-y-4">
              <div className="flex flex-wrap justify-between items-start gap-2">
                <div className="space-y-1.5">
                  <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <CloudSun className="h-5 w-5 text-indigo-600" aria-hidden="true" />
                    <span>Estado del Clima</span>
                  </h2>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {pronostico?.proveedorUtilizado && (
                      <Badge
                        variant={pronostico.proveedorUtilizado === 'LEGACY' ? 'warning' : 'info'}
                        className="text-[11px]"
                      >
                        Fuente:{' '}
                        {pronostico.proveedorUtilizado === 'LEGACY'
                          ? 'Legacy (Humedad S.A.)'
                          : 'WeatherAPI'}
                      </Badge>
                    )}
                    {pronostico?.degradado && (
                      <Badge variant="warning" className="text-[11px]">
                        Modo degradado
                      </Badge>
                    )}
                  </div>
                </div>

                {esOrganizador && !esEstadoTerminal && (
                  <Link
                    to={`/activities/${activity.id}/weather-config`}
                    className="text-xs text-indigo-600 hover:underline font-semibold"
                  >
                    Ajustar
                  </Link>
                )}
              </div>

              {estaCancelada ? (
                <p className="text-sm text-slate-500 italic">
                  El pronóstico no está disponible para actividades canceladas.
                </p>
              ) : !esParticipante && !esOrganizador ? (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 text-center space-y-2">
                  <CloudSun className="h-7 w-7 text-slate-400 mx-auto" aria-hidden="true" />
                  <p className="text-sm text-slate-600">
                    Sumate a la actividad para ver el pronóstico detallado y participar de votaciones si el clima empeora.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Banner de Fallback si el proveedor Legacy falló */}
                  {pronostico?.fallbackActivo && (
                    <div
                      role="status"
                      className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 flex items-start gap-2.5"
                    >
                      <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <span className="font-bold">Respaldo automático activado:</span>{' '}
                        {pronostico.mensajeEstado ??
                          'El proveedor Legacy no respondió correctamente; se muestran datos de WeatherAPI.'}
                      </div>
                    </div>
                  )}

                  {/* Banner de degradación parcial o total */}
                  {(pronostico?.degradado && !pronostico?.fallbackActivo) ||
                  (!pronostico?.climaActual && !pronostico?.pronosticoFuturo) ? (
                    <div
                      role="status"
                      className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 flex items-start gap-2.5"
                    >
                      <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <span className="font-bold">
                          {pronostico?.climaActual && !pronostico?.pronosticoFuturo
                            ? 'Pronóstico para la actividad no disponible:'
                            : !pronostico?.climaActual && pronostico?.pronosticoFuturo
                              ? 'Clima actual temporalmente no disponible:'
                              : 'Servicio climático temporalmente degradado:'}
                        </span>{' '}
                        {pronostico?.mensajeEstado ??
                          'No fue posible obtener el pronóstico en este momento. Podés seguir gestionando la actividad y sus votaciones con normalidad.'}
                      </div>
                    </div>
                  ) : null}

                  {/* Clima actual */}
                  {pronostico?.climaActual && (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-[11px] uppercase font-bold tracking-wider text-slate-500">
                          Clima actual en {activity.ubicacion.ciudad}
                        </h3>
                        <Badge variant="neutral" className="text-[10px]">
                          Ahora
                        </Badge>
                      </div>
                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="p-2.5 rounded-xl border bg-slate-50 border-slate-200/80">
                          <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
                            <span>Temp.</span>
                            <Thermometer className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          </div>
                          <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
                            {pronostico.climaActual.temperatura}°C
                          </p>
                        </div>

                        <div className="p-2.5 rounded-xl border bg-slate-50 border-slate-200/80">
                          <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
                            <span>Viento</span>
                            <Wind className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          </div>
                          <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
                            {pronostico.climaActual.viento}{' '}
                            <span className="text-xs font-normal text-slate-500">km/h</span>
                          </p>
                        </div>

                        <div className="p-2.5 rounded-xl border bg-slate-50 border-slate-200/80">
                          <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
                            <span>Lluvia</span>
                            <CloudRain className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          </div>
                          <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
                            {pronostico.climaActual.probabilidadLluvia}%
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Pronóstico futuro + Semáforo de reglas climáticas */}
                  {pronostico?.pronosticoFuturo && (
                    <div
                      className={`space-y-3 ${pronostico.climaActual ? 'pt-3 border-t border-slate-100' : ''}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-[11px] uppercase font-bold tracking-wider text-slate-500">
                          Pronóstico para el evento
                        </h3>
                        <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full tabular-nums">
                          {schedule.horarioTexto}
                        </span>
                      </div>

                      {weatherStatus &&
                        (weatherStatus.apto ? (
                          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-950 flex items-start gap-2.5">
                            <Sun className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                            <div>
                              <span className="font-bold">Condiciones Óptimas:</span> El pronóstico cumple con todas las reglas climáticas acordadas.
                            </div>
                          </div>
                        ) : (
                          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-950 space-y-1.5">
                            <div className="flex items-center gap-2 font-bold text-rose-900">
                              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" aria-hidden="true" />
                              <span>Condiciones Desfavorables Detectadas</span>
                            </div>
                            <ul className="list-disc list-inside space-y-0.5 text-[11px] text-rose-800 pl-1">
                              {weatherStatus.alertas.map((alerta, idx) => (
                                <li key={idx}>{alerta}</li>
                              ))}
                            </ul>
                            <p className="text-[11px] text-rose-700 italic pt-0.5">
                              Si persisten con {activity.horasAnticipacion ?? 24} hs de anticipación, se habilitará la votación para reprogramar.
                            </p>
                          </div>
                        ))}

                      {/* 3 Métricas con Semáforo Individual */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {/* Temperatura */}
                        <div
                          className={`p-3 rounded-xl border ${
                            weatherStatus
                              ? weatherStatus.tempOk
                                ? 'bg-emerald-50/70 border-emerald-200'
                                : 'bg-rose-50 border-rose-200'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="flex justify-between items-center text-[11px] uppercase font-semibold tracking-wider text-slate-500">
                            <span>Temp.</span>
                            <Thermometer className="h-3.5 w-3.5" aria-hidden="true" />
                          </div>
                          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                            {pronostico.pronosticoFuturo.temperatura}°C
                          </p>
                          {weatherStatus && (
                            <p
                              className={`text-[11px] font-semibold mt-1 inline-flex items-center gap-1 ${
                                weatherStatus.tempOk ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {weatherStatus.tempOk ? (
                                <Check className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <XCircle className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>{weatherStatus.tempOk ? 'En rango' : 'Fuera de rango'}</span>
                            </p>
                          )}
                        </div>

                        {/* Viento */}
                        <div
                          className={`p-3 rounded-xl border ${
                            weatherStatus
                              ? weatherStatus.vientoOk
                                ? 'bg-emerald-50/70 border-emerald-200'
                                : 'bg-rose-50 border-rose-200'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="flex justify-between items-center text-[11px] uppercase font-semibold tracking-wider text-slate-500">
                            <span>Viento</span>
                            <Wind className="h-3.5 w-3.5" aria-hidden="true" />
                          </div>
                          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                            {pronostico.pronosticoFuturo.viento}{' '}
                            <span className="text-xs font-normal text-slate-500">km/h</span>
                          </p>
                          {weatherStatus && (
                            <p
                              className={`text-[11px] font-semibold mt-1 inline-flex items-center gap-1 ${
                                weatherStatus.vientoOk ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {weatherStatus.vientoOk ? (
                                <Check className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <XCircle className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>{weatherStatus.vientoOk ? 'Aceptable' : 'Supera límite'}</span>
                            </p>
                          )}
                        </div>

                        {/* Lluvia */}
                        <div
                          className={`p-3 rounded-xl border ${
                            weatherStatus
                              ? weatherStatus.lluviaOk
                                ? 'bg-emerald-50/70 border-emerald-200'
                                : 'bg-rose-50 border-rose-200'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="flex justify-between items-center text-[11px] uppercase font-semibold tracking-wider text-slate-500">
                            <span>Lluvia</span>
                            <CloudRain className="h-3.5 w-3.5" aria-hidden="true" />
                          </div>
                          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                            {pronostico.pronosticoFuturo.probabilidadLluvia}%
                          </p>
                          {weatherStatus && (
                            <p
                              className={`text-[11px] font-semibold mt-1 inline-flex items-center gap-1 ${
                                weatherStatus.lluviaOk ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {weatherStatus.lluviaOk ? (
                                <Check className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <XCircle className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>{weatherStatus.lluviaOk ? 'Aceptable' : 'Supera límite'}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Reglas climáticas configuradas */}
              <div className="pt-4 border-t border-slate-100">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="text-[11px] uppercase font-bold tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reglas Configuradas</span>
                  </h3>
                  {esOrganizador && !esEstadoTerminal && (
                    <Link
                      to={`/activities/${activity.id}/weather-config`}
                      className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold hover:underline"
                    >
                      {activity.reglasClima ? 'Modificar' : 'Configurar'}
                    </Link>
                  )}
                </div>

                {activity.reglasClima ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-500">
                        Lluvia Máx.
                      </p>
                      <p className="text-sm font-bold text-slate-900 mt-0.5 tabular-nums">
                        {activity.reglasClima.maxProbabilidadLluvia}%
                      </p>
                    </div>

                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-500">
                        Viento Máx.
                      </p>
                      <p className="text-sm font-bold text-slate-900 mt-0.5 tabular-nums">
                        {activity.reglasClima.maxViento != null ? (
                          `${activity.reglasClima.maxViento} km/h`
                        ) : (
                          <span className="text-slate-500 font-medium text-xs">Sin límite</span>
                        )}
                      </p>
                    </div>

                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-500">
                        Temp. Aceptable
                      </p>
                      <p className="text-xs font-bold text-slate-900 mt-1 tabular-nums">
                        {activity.reglasClima.minTemperatura != null ||
                        activity.reglasClima.maxTemperatura != null ? (
                          `${
                            activity.reglasClima.minTemperatura != null
                              ? `${activity.reglasClima.minTemperatura}°C`
                              : '-∞'
                          } a ${
                            activity.reglasClima.maxTemperatura != null
                              ? `${activity.reglasClima.maxTemperatura}°C`
                              : '+∞'
                          }`
                        ) : (
                          <span className="text-slate-500 font-medium">Sin límite</span>
                        )}
                      </p>
                    </div>

                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-500">
                        Reprogramación
                      </p>
                      <p
                        className="text-xs font-bold text-slate-900 mt-1 truncate tabular-nums"
                        title={
                          activity.rangoReprogramacion
                            ? `Hasta ${activity.rangoReprogramacion.dias}d (${activity.rangoReprogramacion.horaInicio} a ${activity.rangoReprogramacion.horaFinal} hs)`
                            : `${activity.horasAnticipacion ?? 24}h aviso`
                        }
                      >
                        {activity.rangoReprogramacion
                          ? `Hasta ${activity.rangoReprogramacion.dias}d (${activity.rangoReprogramacion.horaInicio}-${activity.rangoReprogramacion.horaFinal}h)`
                          : `${activity.horasAnticipacion ?? 24}h aviso`}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="bg-slate-50 border border-dashed border-slate-200 rounded-xl p-3 text-center">
                    <p className="text-xs text-slate-600">
                      Usa monitoreo estándar del sistema.
                      {esOrganizador && !esEstadoTerminal && (
                        <Link
                          to={`/activities/${activity.id}/weather-config`}
                          className="text-indigo-600 font-semibold hover:underline ml-1"
                        >
                          Personalizar reglas
                        </Link>
                      )}
                    </p>
                  </div>
                )}
              </div>
            </CardBody>
          </Card>

          {/* Panel de Votación */}
          {!estaCancelada && (esParticipante || esOrganizador) && (
            <VotingSection
              actividadId={activity.id}
              organizadorId={activity.organizador.id}
              minimoParticipantes={activity.minimoParticipantes}
              maximoParticipantes={activity.maximoParticipantes}
              permiteAbrirVotacion={!esEstadoTerminal}
              onActivityChanged={cargarTodo}
            />
          )}
        </div>
      </div>

      {/* Diálogo Nativo: Baja de Participante */}
      <ConfirmDialog
        open={showLeaveModal}
        onClose={() => setShowLeaveModal(false)}
        onConfirm={handleConfirmLeave}
        title="¿Querés bajarte de la actividad?"
        subtitle="Confirmación de desinscripción"
        confirmLabel="Sí, darme de baja"
        cancelLabel="Volver"
        confirmVariant="danger"
        busy={leaving}
        busyLabel="Bajándome…"
        icon={
          <span className="h-10 w-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center">
            <AlertTriangle className="h-5 w-5" />
          </span>
        }
      >
        <p>
          Vas a darte de baja de{' '}
          <strong className="text-slate-900 font-semibold">&ldquo;{activity.titulo}&rdquo;</strong>.
        </p>
        {activity.participantes.length >= activity.maximoParticipantes ? (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-950">
            <span className="font-bold">Atención:</span> La actividad está completa ({activity.participantes.length}/{activity.maximoParticipantes}). Si te bajás ahora, liberás tu lugar y otro usuario podrá ocuparlo.
          </div>
        ) : (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-600">
            Vas a liberar tu cupo ({activity.participantes.length}/{activity.maximoParticipantes}). Si decidís volver más tarde, dependerá de la disponibilidad.
          </div>
        )}
      </ConfirmDialog>

      {/* Diálogo Nativo: Cancelar Actividad */}
      <ConfirmDialog
        open={showCancelModal}
        onClose={() => setShowCancelModal(false)}
        onConfirm={handleCancelActivity}
        title="¿Cancelar esta actividad?"
        subtitle="Acción irreversible"
        confirmLabel="Sí, cancelar actividad"
        cancelLabel="Volver"
        confirmVariant="danger"
        busy={canceling}
        busyLabel="Cancelando…"
        icon={
          <span className="h-10 w-10 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center">
            <Ban className="h-5 w-5" />
          </span>
        }
      >
        <p>
          Esta acción no se puede deshacer. Se cancelará definitivamente la actividad{' '}
          <strong className="text-slate-900 font-semibold">&ldquo;{activity.titulo}&rdquo;</strong>.
        </p>
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-900">
          Se notificará a todos los inscriptos ({activity.participantes.length}{' '}
          {activity.participantes.length === 1 ? 'persona' : 'personas'}) y se cerrarán las votaciones asociadas.
        </div>
      </ConfirmDialog>
    </div>
  );
};
