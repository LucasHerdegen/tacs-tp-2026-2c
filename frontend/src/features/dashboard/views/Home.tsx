import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarPlus,
  CloudSun,
  CloudSunRain,
  Plus,
  PlusCircle,
  Search,
  ShieldCheck,
  Vote,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ActivityCardSkeleton } from '../../../components/ui/Skeleton';
import { useDocumentTitle } from '../../../hooks/useDocumentTitle';
import { useAuth } from '../../auth/authContext';
import { activitiesApi } from '../../activities/activitiesApi';
import { ActivityCard } from '../../activities/components/ActivityCard';
import type { Actividad } from '../../activities/types';

export const Home: React.FC = () => {
  useDocumentTitle('Inicio');
  const navigate = useNavigate();
  const { user, token } = useAuth();

  const [actividades, setActividades] = useState<Actividad[]>([]);
  const [loadedToken, setLoadedToken] = useState<string | null>(null);
  const loading = Boolean(token) && loadedToken !== token;

  useEffect(() => {
    if (!token) return;

    let ignore = false;

    activitiesApi
      .buscar(null, null, null, null, null, 0, 5, token)
      .then((res) => {
        if (!ignore) {
          setActividades(res.content);
        }
      })
      .catch(() => {
        if (!ignore) {
          setActividades([]);
        }
      })
      .finally(() => {
        if (!ignore) {
          setLoadedToken(token);
        }
      });

    return () => {
      ignore = true;
    };
  }, [token]);

  return (
    <div className="space-y-10">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-indigo-100 bg-gradient-to-br from-white via-indigo-50/50 to-sky-50/70 px-5 py-10 sm:px-10 sm:py-14 shadow-xs">
        <div className="relative z-10 max-w-3xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/90 px-3.5 py-1 text-xs font-semibold text-indigo-700 shadow-2xs">
            <CloudSun className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <span>Monitoreo climático inteligente para tus juntadas</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight">
            Que el clima no arruine tus planes
          </h1>

          <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto">
            Organizá asados, partidos o salidas al aire libre. Controlamos el pronóstico por vos, te avisamos si empeora y coordinamos la reprogramación en equipo.
          </p>

          <div className="flex flex-col sm:flex-row justify-center items-stretch sm:items-center gap-3 pt-1">
            {user ? (
              <>
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => navigate('/activities/new')}
                >
                  <Plus className="h-5 w-5" aria-hidden="true" />
                  <span>Crear Actividad</span>
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => navigate('/activities')}
                >
                  <Search className="h-5 w-5" aria-hidden="true" />
                  <span>Buscar Actividades</span>
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => navigate('/register')}
                >
                  <span>Sumate a la comunidad</span>
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => navigate('/login')}
                >
                  <span>Iniciar Sesión</span>
                </Button>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-indigo-100/80 text-xs font-medium text-slate-600">
            <div className="inline-flex items-center justify-center gap-1.5">
              <CloudSunRain className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
              <span>Alertas automáticas de lluvia y viento</span>
            </div>
            <div className="inline-flex items-center justify-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>Respaldo climático ante fallas</span>
            </div>
            <div className="inline-flex items-center justify-center gap-1.5">
              <Vote className="h-4 w-4 text-violet-600 shrink-0" aria-hidden="true" />
              <span>Votación de fechas con quórum</span>
            </div>
          </div>
        </div>
      </section>

      {/* Actividades Reales o Cómo Funciona */}
      {user ? (
        <section className="space-y-6">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">Actividades Recientes</h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Explorá los próximos planes publicados en la comunidad.
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => navigate('/activities')}>
              <span>Ver todas</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Cargando actividades recientes">
              <ActivityCardSkeleton />
              <ActivityCardSkeleton />
              <ActivityCardSkeleton />
            </div>
          ) : actividades.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {actividades.map((actividad) => (
                <ActivityCard key={actividad.id} actividad={actividad} />
              ))}

              {/* Tarjeta CTA para crear nueva actividad */}
              <Card className="border-indigo-200/80 bg-gradient-to-br from-indigo-50/60 to-white flex flex-col justify-center">
                <CardBody className="flex flex-col items-center justify-center text-center py-8">
                  <div className="h-12 w-12 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center mb-3">
                    <PlusCircle className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mb-1">¿Tenés un plan?</h3>
                  <p className="text-sm text-slate-600 mb-5 max-w-xs">
                    Invitá a tus amigos y dejá que el sistema controle el pronóstico.
                  </p>
                  <Button variant="primary" size="sm" onClick={() => navigate('/activities/new')}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Nueva actividad</span>
                  </Button>
                </CardBody>
              </Card>
            </div>
          ) : (
            <EmptyState
              icon={<CalendarPlus className="h-6 w-6" />}
              title="No hay actividades registradas todavía"
              description="Sé el primero en organizar un evento deportivo, social o al aire libre."
              action={
                <Button variant="primary" onClick={() => navigate('/activities/new')}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Crear primera actividad</span>
                </Button>
              }
            />
          )}
        </section>
      ) : (
        <section className="space-y-6">
          <div className="text-center max-w-xl mx-auto">
            <h2 className="text-2xl font-bold text-slate-900">¿Cómo funciona la plataforma?</h2>
            <p className="text-sm text-slate-600 mt-1">
              Tres pasos simples para organizar eventos sin sorpresas climáticas.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <Card className="hover:border-indigo-200 transition-colors">
              <CardBody className="space-y-3 py-6">
                <div className="flex items-center justify-between">
                  <span className="h-11 w-11 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center">
                    <CalendarPlus className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-bold text-slate-400 tabular-nums">PASO 01</span>
                </div>
                <h3 className="text-lg font-bold text-slate-900">Organizá tu actividad</h3>
                <p className="text-sm text-slate-600">
                  Definí fecha, ubicación en el mapa, cupos mínimos y máximos, y el rango horario permitido para tu evento.
                </p>
              </CardBody>
            </Card>

            <Card className="hover:border-indigo-200 transition-colors">
              <CardBody className="space-y-3 py-6">
                <div className="flex items-center justify-between">
                  <span className="h-11 w-11 rounded-2xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center">
                    <CloudSunRain className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-bold text-slate-400 tabular-nums">PASO 02</span>
                </div>
                <h3 className="text-lg font-bold text-slate-900">Monitoreo meteorológico</h3>
                <p className="text-sm text-slate-600">
                  El sistema evalúa el pronóstico periódicamente según tus reglas y envía alertas automáticas si el clima empeora.
                </p>
              </CardBody>
            </Card>

            <Card className="hover:border-indigo-200 transition-colors sm:col-span-2 lg:col-span-1">
              <CardBody className="space-y-3 py-6">
                <div className="flex items-center justify-between">
                  <span className="h-11 w-11 rounded-2xl bg-violet-50 text-violet-600 border border-violet-100 flex items-center justify-center">
                    <Vote className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-bold text-slate-400 tabular-nums">PASO 03</span>
                </div>
                <h3 className="text-lg font-bold text-slate-900">Votaciones democráticas</h3>
                <p className="text-sm text-slate-600">
                  Si llueve o hay viento fuerte, se proponen fechas alternativas automáticamente para que el grupo vote con quórum.
                </p>
              </CardBody>
            </Card>
          </div>
        </section>
      )}
    </div>
  );
};
