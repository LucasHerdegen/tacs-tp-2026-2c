import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Crown,
  Plus,
  Search,
  Settings,
  Users,
  Vote,
  X,
} from 'lucide-react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardFooter } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ActivityCardSkeleton } from '../../../components/ui/Skeleton';
import { useToast } from '../../../components/ui/toastContext';
import { useDocumentTitle } from '../../../hooks/useDocumentTitle';
import { ApiError } from '../../../lib/api';
import { formatFechaHora } from '../../../utils/dateTime';
import { useAuth } from '../../auth/authContext';
import { votingApi } from '../../voting/votingApi';
import type { VotacionDto } from '../../voting/types';
import { activitiesApi } from '../activitiesApi';
import { ActivityCard } from '../components/ActivityCard';
import { canManageActivity } from '../activityPermissions';
import type { Actividad } from '../types';

export const MyActivities: React.FC = () => {
  useDocumentTitle('Mis Actividades');
  const { user, token } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [organizadas, setOrganizadas] = useState<Actividad[]>([]);
  const [sumadas, setSumadas] = useState<Actividad[]>([]);
  const [votacionesAbiertas, setVotacionesAbiertas] = useState<VotacionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successInfo, setSuccessInfo] = useState<{ message: string; activityId?: string } | null>(() => {
    const state = location.state as { successMessage?: string; newActivityId?: string } | null;
    return state?.successMessage ? { message: state.successMessage, activityId: state.newActivityId } : null;
  });
  const toastFiredRef = useRef(false);

  useEffect(() => {
    const state = location.state as { successMessage?: string } | null;
    if (state?.successMessage) {
      if (!toastFiredRef.current) {
        toastFiredRef.current = true;
        showToast({ type: 'success', title: state.successMessage });
      }
      window.history.replaceState({}, document.title);
    }
  }, [location.state, showToast]);

  useEffect(() => {
    if (!token || !user) return;
    let ignore = false;

    Promise.all([
      activitiesApi.misActividades(true, token),
      activitiesApi.misActividades(false, token),
      votingApi.listar(true, token),
    ])
      .then(([propias, participadas, abiertas]) => {
        if (ignore) return;
        setOrganizadas(propias);
        // El backend agrega al organizador como participante, así que "participadas" incluye las propias.
        setSumadas(participadas.filter((actividad) => !canManageActivity(actividad, user)));
        setVotacionesAbiertas(abiertas);
      })
      .catch((requestError: unknown) => {
        if (ignore) return;
        setError(requestError instanceof ApiError ? requestError.message : 'No pudimos cargar tus actividades.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [token, user]);

  if (loading) {
    return (
      <div className="space-y-8" role="status" aria-label="Cargando mis actividades">
        <div className="h-9 w-56 rounded-lg bg-slate-200 animate-pulse" />
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <ActivityCardSkeleton />
          <ActivityCardSkeleton />
          <ActivityCardSkeleton />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900">Mis Actividades</h1>
          <p className="text-sm text-slate-600 mt-1">
            Gestioná los eventos que organizás, los planes a los que te sumaste y tus votaciones abiertas.
          </p>
        </div>
        <Button variant="primary" onClick={() => navigate('/activities/new')} className="shrink-0">
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Nueva actividad</span>
        </Button>
      </div>

      {/* Mini KPIs resumen */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <a
          href="#sec-organizo"
          className="card p-4 flex items-center gap-3.5 hover:border-indigo-200 transition-colors"
        >
          <span className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0">
            <Crown className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Organizo</p>
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{organizadas.length}</p>
          </div>
        </a>

        <a
          href="#sec-sumadas"
          className="card p-4 flex items-center gap-3.5 hover:border-indigo-200 transition-colors"
        >
          <span className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Me sumé</p>
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{sumadas.length}</p>
          </div>
        </a>

        <a
          href="#sec-votaciones"
          className="card p-4 flex items-center gap-3.5 hover:border-indigo-200 transition-colors"
        >
          <span className="h-10 w-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center shrink-0">
            <Vote className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Votaciones abiertas</p>
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{votacionesAbiertas.length}</p>
          </div>
        </a>
      </div>

      {successInfo && (
        <div
          role="status"
          className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900 shadow-xs"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>{successInfo.message}</span>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-center">
            {successInfo.activityId && (
              <Button
                variant="primary"
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700"
                onClick={() => navigate(`/activities/${successInfo.activityId}/weather-config`)}
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Configurar clima ahora</span>
              </Button>
            )}
            <button
              type="button"
              onClick={() => setSuccessInfo(null)}
              className="rounded-lg p-1.5 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-950 cursor-pointer"
              aria-label="Cerrar notificación"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex items-center gap-2.5"
        >
          <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <section id="sec-organizo" className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-slate-900">Actividades que organizo</h2>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            {organizadas.length} {organizadas.length === 1 ? 'actividad' : 'actividades'}
          </span>
        </div>
        {organizadas.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {organizadas.map((actividad) => (
              <ActivityCard key={actividad.id} actividad={actividad} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<CalendarPlus className="h-6 w-6" />}
            title="Todavía no organizaste ninguna actividad"
            description="Creá tu primer evento y configurá las reglas de clima para recibir alertas automáticas."
            action={
              <Button variant="primary" size="sm" onClick={() => navigate('/activities/new')}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Crear actividad</span>
              </Button>
            }
          />
        )}
      </section>

      <section id="sec-sumadas" className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-slate-900">Actividades a las que me sumé</h2>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            {sumadas.length} {sumadas.length === 1 ? 'actividad' : 'actividades'}
          </span>
        </div>
        {sumadas.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {sumadas.map((actividad) => (
              <ActivityCard key={actividad.id} actividad={actividad} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<CalendarCheck className="h-6 w-6" />}
            title="Todavía no te sumaste a ninguna actividad"
            description="Explorá las actividades disponibles en la comunidad y unite a la que más te guste."
            action={
              <Button variant="secondary" size="sm" onClick={() => navigate('/activities')}>
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>Explorar actividades</span>
              </Button>
            }
          />
        )}
      </section>

      <section id="sec-votaciones" className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-slate-900">Votaciones abiertas</h2>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            {votacionesAbiertas.length} {votacionesAbiertas.length === 1 ? 'votación' : 'votaciones'}
          </span>
        </div>
        {votacionesAbiertas.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {votacionesAbiertas.map((votacion) => (
              <Card key={votacion.id} className="flex flex-col hover:border-amber-300 transition-colors">
                <CardBody className="grow space-y-3">
                  <div className="flex justify-between items-start gap-2">
                    <h3 className="text-lg font-bold text-slate-900 line-clamp-1">
                      {votacion.actividad.titulo}
                    </h3>
                    <Badge variant="warning" className="shrink-0">
                      Votación abierta
                    </Badge>
                  </div>
                  <div className="text-sm text-slate-600 space-y-1.5">
                    <p className="flex items-center gap-2 tabular-nums">
                      <Clock className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                      <span>Cierra el {formatFechaHora(votacion.fechaLimite)} hs</span>
                    </p>
                    <p className="flex items-center gap-2 tabular-nums">
                      <Vote className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                      <span>{votacion.alternativasDtos.length} alternativas disponibles</span>
                    </p>
                  </div>
                </CardBody>
                <CardFooter className="flex justify-end mt-auto">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => navigate(`/activities/${votacion.actividad.id}`)}
                  >
                    <span>Ver actividad</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Vote className="h-6 w-6" />}
            title="No tenés votaciones abiertas"
            description="Cuando el clima empeore o un organizador proponga fechas nuevas, aparecerán acá."
          />
        )}
      </section>
    </div>
  );
};
