import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CloudLightning,
  Database,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Sun,
} from 'lucide-react';
import { Card, CardBody } from '../../../components/ui/Card';
import { Badge, type BadgeVariant } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { ProgressBar, type ProgressVariant } from '../../../components/ui/ProgressBar';
import { AdminStatsSkeleton } from '../../../components/ui/Skeleton';
import { useToast } from '../../../components/ui/toastContext';
import { useDocumentTitle } from '../../../hooks/useDocumentTitle';
import { ApiError } from '../../../lib/api';
import { useAuth } from '../../auth/authContext';
import { ESTADO_BADGE } from '../../activities/activityLabels';
import type { TipoEstadoActividad } from '../../activities/types';
import { adminApi } from '../adminApi';
import type {
  EstadisticasDto,
  EstadisticasProveedorClimaDto,
  EstadoProveedorClima,
  PuntoEstadoProveedorDto,
} from '../types';

const PROGRESS_VARIANT_MAP: Record<BadgeVariant, ProgressVariant> = {
  success: 'success',
  warning: 'warning',
  error: 'error',
  info: 'info',
  purple: 'purple',
  neutral: 'neutral',
};

const ESTADO_PROVEEDOR_BADGE: Record<
  EstadoProveedorClima,
  { label: string; variant: BadgeVariant; blockClass: string }
> = {
  OK: { label: 'OK · Operativo', variant: 'success', blockClass: 'bg-emerald-500' },
  DEGRADADO: { label: 'DEGRADADO', variant: 'warning', blockClass: 'bg-amber-500' },
  CAIDO: { label: 'CAÍDO', variant: 'error', blockClass: 'bg-rose-500' },
};

function porcentaje(cantidad: number, total: number): number {
  return total === 0 ? 0 : Math.round((cantidad / total) * 100);
}

function badgeCircuitBreaker(estado: string): {
  variant: BadgeVariant;
  icon: React.ReactNode;
} {
  if (estado === 'CLOSED') {
    return {
      variant: 'success',
      icon: <ShieldCheck className="h-3 w-3" aria-hidden="true" />,
    };
  }
  if (estado === 'HALF_OPEN') {
    return {
      variant: 'warning',
      icon: <ShieldAlert className="h-3 w-3" aria-hidden="true" />,
    };
  }
  return {
    variant: 'error',
    icon: <ShieldOff className="h-3 w-3" aria-hidden="true" />,
  };
}

function historialAbarcaVariosDias(puntos: PuntoEstadoProveedorDto[]): boolean {
  const hoy = new Date().toDateString();
  return puntos.some((punto) => new Date(punto.timestamp).toDateString() !== hoy);
}

function formatearTimestampHistorial(timestamp: string, mostrarFecha: boolean): string {
  const fecha = new Date(timestamp);
  if (mostrarFecha) {
    return fecha.toLocaleString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }
  return fecha.toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const CacheRatioGauge: React.FC<{ ratio: number; nombre: string }> = ({ ratio, nombre }) => {
  const clamped = Math.min(100, Math.max(0, ratio));
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <svg
      role="img"
      aria-label={`Cache Hit Ratio de ${nombre}: ${clamped}%`}
      viewBox="0 0 68 68"
      className="h-16 w-16 shrink-0"
    >
      <title>{`Cache Hit Ratio de ${nombre}: ${clamped}%`}</title>
      <circle
        cx="34"
        cy="34"
        r={radius}
        fill="none"
        stroke="#e2e8f0"
        strokeWidth="7"
      />
      <circle
        cx="34"
        cy="34"
        r={radius}
        fill="none"
        stroke="#4f46e5"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={strokeDashoffset}
        transform="rotate(-90 34 34)"
      />
      <text
        x="34"
        y="38"
        textAnchor="middle"
        className="fill-slate-900 text-[13px] font-extrabold tabular-nums"
      >
        {Math.round(clamped)}%
      </text>
    </svg>
  );
};

export const AdminStats: React.FC = () => {
  useDocumentTitle('Estadísticas');
  const { token } = useAuth();
  const { showToast } = useToast();

  const [estadisticas, setEstadisticas] = useState<EstadisticasDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!token) return;
    let ignore = false;

    adminApi
      .estadisticas(token)
      .then((datos) => {
        if (ignore) return;
        setEstadisticas(datos);
        setError('');
        if (refreshKey > 0) {
          showToast({ type: 'success', title: 'Estadísticas actualizadas' });
        }
      })
      .catch((requestError: unknown) => {
        if (ignore) return;
        setError(requestError instanceof ApiError ? requestError.message : 'No pudimos cargar las estadísticas.');
      })
      .finally(() => {
        if (ignore) return;
        setLoading(false);
        setRefreshing(false);
      });

    return () => {
      ignore = true;
    };
  }, [token, refreshKey, showToast]);

  function handleActualizar() {
    setRefreshing(true);
    setRefreshKey((key) => key + 1);
  }

  if (loading) {
    return <AdminStatsSkeleton />;
  }

  const total = estadisticas?.actividadesCreadas ?? 0;
  const porEstado: { estado: TipoEstadoActividad; cantidad: number }[] = estadisticas
    ? [
        {
          estado: 'PROPUESTA',
          cantidad: Math.max(
            0,
            total -
              (estadisticas.actividadesConfirmadas +
                estadisticas.actividadesReprogramadas +
                estadisticas.actividadesCanceladas +
                estadisticas.actividadesFinalizadas),
          ),
        },
        { estado: 'CONFIRMADA', cantidad: estadisticas.actividadesConfirmadas },
        { estado: 'REPROGRAMADA', cantidad: estadisticas.actividadesReprogramadas },
        { estado: 'CANCELADA', cantidad: estadisticas.actividadesCanceladas },
        { estado: 'FINALIZADA', cantidad: estadisticas.actividadesFinalizadas },
      ]
    : [];

  const proveedores: EstadisticasProveedorClimaDto[] =
    estadisticas?.proveedoresClima ?? [];

  return (
    <div className="space-y-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Panel de administración
          </p>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900">
            Estadísticas de la plataforma
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Totales globales de actividades y telemetría de resiliencia climática en tiempo real.
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={handleActualizar}
          disabled={refreshing}
          className="shrink-0"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
            aria-hidden="true"
          />
          <span>{refreshing ? 'Actualizando…' : 'Actualizar'}</span>
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex items-center gap-2.5"
        >
          <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {estadisticas && (
        <>
          <section className="space-y-5">
            <h2 className="text-2xl font-bold text-slate-900">Actividades</h2>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <Card className="border-indigo-200 bg-gradient-to-br from-indigo-50/70 to-white">
                <CardBody className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-indigo-900">Actividades creadas</p>
                    <span className="h-9 w-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                      <Activity className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="text-4xl font-extrabold text-slate-900 tabular-nums">{total}</p>
                  <p className="text-xs text-slate-500">Total histórico registrado</p>
                </CardBody>
              </Card>

              {porEstado.map(({ estado, cantidad }) => {
                const badge = ESTADO_BADGE[estado];
                const pct = porcentaje(cantidad, total);
                return (
                  <Card key={estado}>
                    <CardBody className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-slate-600">Estado</p>
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </div>
                      <p className="text-4xl font-extrabold text-slate-900 tabular-nums">{cantidad}</p>
                      <div className="space-y-1.5">
                        <ProgressBar
                          label={`Porcentaje de actividades en estado ${badge.label}`}
                          value={pct}
                          max={100}
                          variant={PROGRESS_VARIANT_MAP[badge.variant]}
                          className="h-2"
                        />
                        <p className="text-xs font-medium text-slate-500 tabular-nums">
                          {pct}% del total
                        </p>
                      </div>
                    </CardBody>
                  </Card>
                );
              })}
            </div>
          </section>

          {proveedores.length > 0 && (
            <section className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">Proveedores de Clima</h2>
                <p className="text-sm text-slate-600 mt-1">
                  Estado de salud (sondeo periódico y Circuit Breaker), tasa de aciertos de caché, errores y fallbacks persistidos por proveedor.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {proveedores.map((prov) => {
                  const badgeSalud =
                    ESTADO_PROVEEDOR_BADGE[prov.estadoActual] ?? ESTADO_PROVEEDOR_BADGE.OK;
                  const cbBadge = badgeCircuitBreaker(prov.estadoCircuitBreaker);
                  const mostrarFechaHistorial = historialAbarcaVariosDias(prov.historialEstado);
                  const totalLlamadas = Math.max(1, prov.llamadasTotales);
                  const pctExitosas = Math.round((prov.llamadasExitosas / totalLlamadas) * 100);
                  const pctErrores = Math.round((prov.erroresTotales / totalLlamadas) * 100);
                  const pctFallbacks = Math.max(
                    0,
                    Math.min(100 - pctExitosas - pctErrores, Math.round((prov.fallbacksActivados / totalLlamadas) * 100)),
                  );

                  return (
                    <Card key={prov.proveedor} className="border-slate-200">
                      <CardBody className="space-y-5">
                        {/* Header Proveedor */}
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span
                              className={`h-10 w-10 rounded-xl flex items-center justify-center border shrink-0 ${
                                prov.proveedor === 'LEGACY'
                                  ? 'bg-amber-50 text-amber-600 border-amber-200'
                                  : 'bg-sky-50 text-sky-600 border-sky-200'
                              }`}
                            >
                              {prov.proveedor === 'LEGACY' ? (
                                <CloudLightning className="h-5 w-5" aria-hidden="true" />
                              ) : (
                                <Sun className="h-5 w-5" aria-hidden="true" />
                              )}
                            </span>
                            <div>
                              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                                {prov.proveedor}
                              </span>
                              <h3 className="text-lg font-bold text-slate-900">{prov.nombre}</h3>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={badgeSalud.variant}>{badgeSalud.label}</Badge>
                            <Badge variant={cbBadge.variant}>
                              {cbBadge.icon}
                              <span>CB: {prov.estadoCircuitBreaker}</span>
                            </Badge>
                          </div>
                        </div>

                        {/* Cache Hit Ratio con Gauge SVG + Barra */}
                        <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200/80 flex items-center gap-4">
                          <CacheRatioGauge ratio={prov.cacheHitRatio} nombre={prov.nombre} />
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                              <span className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                                <Database className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                                <span>Cache Hit Ratio</span>
                              </span>
                              <span className="font-semibold text-slate-600 tabular-nums">
                                {prov.cacheHits} hits / {prov.cacheMisses} misses
                              </span>
                            </div>
                            <ProgressBar
                              label={`Tasa de aciertos de caché de ${prov.nombre}`}
                              value={prov.cacheHitRatio}
                              max={100}
                              variant="primary"
                              className="h-2"
                            />
                          </div>
                        </div>

                        {/* Distribución visual + Contadores de llamadas */}
                        <div className="space-y-3">
                          {prov.llamadasTotales > 0 && (
                            <div className="space-y-1.5">
                              <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                                <span>Distribución de llamadas</span>
                                <span className="tabular-nums">{prov.llamadasTotales} totales</span>
                              </div>
                              <div
                                className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden flex"
                                role="img"
                                aria-label={`Exitosas ${pctExitosas}%, Errores ${pctErrores}%, Fallbacks ${pctFallbacks}%`}
                              >
                                <div
                                  className="bg-emerald-500 h-full"
                                  style={{ width: `${pctExitosas}%` }}
                                />
                                <div
                                  className="bg-rose-500 h-full"
                                  style={{ width: `${pctErrores}%` }}
                                />
                                <div
                                  className="bg-amber-400 h-full"
                                  style={{ width: `${pctFallbacks}%` }}
                                />
                              </div>
                            </div>
                          )}

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                            <div className="rounded-xl bg-white border border-slate-200 p-2.5">
                              <p className="text-[11px] text-slate-500 font-semibold">Llamadas</p>
                              <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                                {prov.llamadasTotales}
                              </p>
                            </div>
                            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-2.5">
                              <p className="text-[11px] text-emerald-800 font-semibold">Exitosas</p>
                              <p className="text-xl font-extrabold text-emerald-950 tabular-nums mt-0.5">
                                {prov.llamadasExitosas}
                              </p>
                            </div>
                            <div className="rounded-xl bg-rose-50/70 border border-rose-200 p-2.5">
                              <p className="text-[11px] text-rose-800 font-semibold">Errores</p>
                              <p className="text-xl font-extrabold text-rose-950 tabular-nums mt-0.5">
                                {prov.erroresTotales}
                              </p>
                            </div>
                            <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-2.5">
                              <p className="text-[11px] text-amber-800 font-semibold">Fallbacks</p>
                              <p className="text-xl font-extrabold text-amber-950 tabular-nums mt-0.5">
                                {prov.fallbacksActivados}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-xs text-slate-600 bg-slate-50 rounded-xl p-2.5 border border-slate-200/70 text-center tabular-nums">
                            <div>
                              <span className="font-bold text-slate-900">{prov.respuestasInvalidas}</span>{' '}
                              malformadas
                            </div>
                            <div>
                              <span className="font-bold text-slate-900">{prov.timeouts}</span>{' '}
                              timeouts
                            </div>
                            <div>
                              <span className="font-bold text-slate-900">{prov.rechazosRateLimit}</span>{' '}
                              rate-limit
                            </div>
                          </div>
                        </div>

                        {/* Tira visual de historial + Log */}
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                              Historial de estado ({prov.historialEstado.length})
                            </p>
                          </div>

                          {prov.historialEstado.length > 0 && (
                            <div
                              className="flex items-center gap-1 p-2 rounded-xl bg-slate-50 border border-slate-200/70 overflow-x-auto"
                              aria-label={`Línea temporal de salud de ${prov.nombre}`}
                            >
                              {prov.historialEstado.slice(-24).map((punto, idx) => {
                                const info =
                                  ESTADO_PROVEEDOR_BADGE[punto.estado] ?? ESTADO_PROVEEDOR_BADGE.OK;
                                return (
                                  <span
                                    key={`${punto.timestamp}-${idx}`}
                                    title={`${punto.estado} · ${formatearTimestampHistorial(punto.timestamp, mostrarFechaHistorial)} — ${punto.detalle}`}
                                    className={`h-5 min-w-[0.5rem] flex-1 rounded-sm ${info.blockClass}`}
                                  />
                                );
                              })}
                            </div>
                          )}

                          <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                            {prov.historialEstado
                              .slice()
                              .reverse()
                              .map((punto, idx) => {
                                const b =
                                  ESTADO_PROVEEDOR_BADGE[punto.estado] ?? ESTADO_PROVEEDOR_BADGE.OK;
                                return (
                                  <div
                                    key={`${punto.timestamp}-${idx}`}
                                    className="flex items-center justify-between gap-2 text-xs bg-slate-50 rounded-xl px-3 py-2 border border-slate-200/60"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <Badge variant={b.variant} className="text-[10px] px-1.5 py-0 shrink-0">
                                        {punto.estado}
                                      </Badge>
                                      <span className="text-slate-700 truncate" title={punto.detalle}>
                                        {punto.detalle}
                                      </span>
                                    </div>
                                    <span
                                      className="text-[10px] text-slate-400 shrink-0 tabular-nums"
                                      title={new Date(punto.timestamp).toLocaleString('es-AR')}
                                    >
                                      {formatearTimestampHistorial(punto.timestamp, mostrarFechaHistorial)}
                                    </span>
                                  </div>
                                );
                              })}
                          </div>
                        </div>
                      </CardBody>
                    </Card>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
