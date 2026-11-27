import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  FilterX,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ActivityCardSkeleton } from '../../../components/ui/Skeleton';
import { useDocumentTitle } from '../../../hooks/useDocumentTitle';
import { useAuth } from '../../auth/authContext';
import { activitiesApi } from '../activitiesApi';
import { TIPO_ACTIVIDAD_LABEL } from '../activityLabels';
import { ActivityCard } from '../components/ActivityCard';
import type { Actividad, TipoActividad } from '../types';
import { ApiError } from '../../../lib/api';
import { ejecutarConSpanBusqueda } from '../../../telemetry';

const ESTADO_OPTIONS = [
  { value: '', label: 'Activas (sin canceladas)' },
  { value: 'PROPUESTA', label: 'Propuesta' },
  { value: 'CONFIRMADA', label: 'Confirmada' },
  { value: 'REPROGRAMADA', label: 'Reprogramada' },
  { value: 'FINALIZADA', label: 'Finalizada' },
  { value: 'CANCELADA', label: 'Cancelada' },
];

export const ActivitySearch: React.FC = () => {
  useDocumentTitle('Buscar Actividades');

  const [appliedSearchTerm, setAppliedSearchTerm] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterFechaInicio, setFilterFechaInicio] = useState('');
  const [filterFechaFin, setFilterFechaFin] = useState('');
  const [filterEstado, setFilterEstado] = useState('');
  const [soloConCupo, setSoloConCupo] = useState(false);
  const [sort, setSort] = useState('');

  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [totalPages, setTotalPages] = useState(0);

  const [activities, setActivities] = useState<Actividad[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const navigate = useNavigate();
  const { token } = useAuth();

  useEffect(() => {
    const buscarActividades = async () => {
      if (!token) {
        setError('No estás autenticado.');
        return;
      }

      if (filterFechaInicio && filterFechaFin && filterFechaInicio > filterFechaFin) {
        setIsLoading(false);
        setError('La fecha de inicio no puede ser posterior a la fecha de fin.');
        setActivities([]);
        setTotalPages(0);
        return;
      }

      setIsLoading(true);
      setError(null);

      try {
        await ejecutarConSpanBusqueda(
          {
            tipo: filterType || 'TODOS',
            estado: filterEstado || 'ACTIVAS',
            conTexto: Boolean(appliedSearchTerm),
            conFechas: Boolean(filterFechaInicio || filterFechaFin),
            pagina: page,
            tamano: pageSize,
          },
          async (span) => {
            const data = await activitiesApi.buscar(
              filterType || null,
              appliedSearchTerm || null,
              filterFechaInicio || null,
              filterFechaFin || null,
              filterEstado || null,
              page,
              pageSize,
              token,
              soloConCupo ? true : null,
              sort || null,
            );

            span.setAttribute('actividad.resultados.cantidad_pagina', data.content?.length ?? 0);
            setActivities(data.content || []);
            setTotalPages(data.totalPages || 0);

            if (data.totalPages > 0 && page >= data.totalPages) {
              setPage(data.totalPages - 1);
            }
          },
        );
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Error al buscar actividades.',
        );
      } finally {
        setIsLoading(false);
      }
    };

    buscarActividades();
  }, [filterType, appliedSearchTerm, filterFechaInicio, filterFechaFin, filterEstado, soloConCupo, sort, page, pageSize, token]);

  const handlePageChange = (newPage: number) => {
    if (newPage >= 0 && newPage < totalPages) {
      setPage(newPage);
    }
  };

  const handleApplySearch = () => {
    setAppliedSearchTerm(searchTerm);
    setPage(0);
  };

  const handleClearFilters = () => {
    setSearchTerm('');
    setAppliedSearchTerm('');
    setFilterType('');
    setFilterEstado('');
    setFilterFechaInicio('');
    setFilterFechaFin('');
    setSoloConCupo(false);
    setSort('');
    setPage(0);
  };

  const hayFiltrosActivos = Boolean(
    searchTerm ||
    appliedSearchTerm ||
    filterType ||
    filterEstado ||
    filterFechaInicio ||
    filterFechaFin ||
    soloConCupo ||
    sort,
  );

  const activeChips: { key: string; label: string; onClear: () => void }[] = [];
  if (appliedSearchTerm) {
    activeChips.push({
      key: 'texto',
      label: `Texto: "${appliedSearchTerm}"`,
      onClear: () => {
        setSearchTerm('');
        setAppliedSearchTerm('');
        setPage(0);
      },
    });
  }
  if (filterType) {
    activeChips.push({
      key: 'tipo',
      label: `Tipo: ${TIPO_ACTIVIDAD_LABEL[filterType as TipoActividad] ?? filterType}`,
      onClear: () => {
        setFilterType('');
        setPage(0);
      },
    });
  }
  if (filterEstado) {
    const found = ESTADO_OPTIONS.find((o) => o.value === filterEstado);
    activeChips.push({
      key: 'estado',
      label: `Estado: ${found?.label ?? filterEstado}`,
      onClear: () => {
        setFilterEstado('');
        setPage(0);
      },
    });
  }
  if (filterFechaInicio || filterFechaFin) {
    activeChips.push({
      key: 'fechas',
      label: `Fechas: ${filterFechaInicio || '…'} a ${filterFechaFin || '…'}`,
      onClear: () => {
        setFilterFechaInicio('');
        setFilterFechaFin('');
        setPage(0);
      },
    });
  }
  if (soloConCupo) {
    activeChips.push({
      key: 'cupo',
      label: 'Solo con cupo',
      onClear: () => {
        setSoloConCupo(false);
        setPage(0);
      },
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900">Buscar Actividades</h1>
          <p className="text-sm text-slate-600 mt-1">
            Filtrá por lugar, tipo, estado o fechas para encontrar tu próximo plan.
          </p>
        </div>
        <Button variant="primary" onClick={() => navigate('/activities/new')} className="shrink-0">
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Nueva actividad</span>
        </Button>
      </div>

      <search>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleApplySearch();
          }}
          className="bg-white p-4 sm:p-5 rounded-2xl shadow-xs border border-slate-200/80 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-5">
              <label className="label-text" htmlFor="search-text">
                Buscar por nombre o lugar
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search
                    className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="search-text"
                    type="search"
                    placeholder="Ej: Asado, Parque Sarmiento..."
                    className="input-field pl-10 pr-9"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onBlur={handleApplySearch}
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm('');
                        setAppliedSearchTerm('');
                        setPage(0);
                      }}
                      aria-label="Limpiar texto de búsqueda"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <Button type="submit" variant="primary" className="shrink-0">
                  Buscar
                </Button>
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="label-text" htmlFor="search-type">
                Tipo
              </label>
              <select
                id="search-type"
                className="input-field"
                value={filterType}
                onChange={(e) => {
                  setFilterType(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">Todos</option>
                <option value="AIRE_LIBRE">Aire libre</option>
                <option value="TECHADA">Techada</option>
                <option value="MIXTA">Mixta</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="label-text" htmlFor="search-status">
                Estado
              </label>
              <select
                id="search-status"
                className="input-field"
                value={filterEstado}
                onChange={(e) => {
                  setFilterEstado(e.target.value);
                  setPage(0);
                }}
              >
                {ESTADO_OPTIONS.map((opt) => (
                  <option key={opt.value || 'activas'} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="label-text" htmlFor="search-sort">
                Ordenar por
              </label>
              <select
                id="search-sort"
                className="input-field"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">Predeterminado</option>
                <option value="fecha,asc">Fecha más próxima</option>
                <option value="fecha,desc">Fecha más lejana</option>
                <option value="titulo,asc">Título (A–Z)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end pt-3 border-t border-slate-100">
            <div className="lg:col-span-3">
              <label className="label-text" htmlFor="search-date-start">
                Fecha desde
              </label>
              <input
                id="search-date-start"
                type="date"
                className="input-field"
                value={filterFechaInicio}
                onChange={(e) => {
                  setFilterFechaInicio(e.target.value);
                  setPage(0);
                }}
              />
            </div>

            <div className="lg:col-span-3">
              <label className="label-text" htmlFor="search-date-end">
                Fecha hasta
              </label>
              <input
                id="search-date-end"
                type="date"
                className="input-field"
                value={filterFechaFin}
                onChange={(e) => {
                  setFilterFechaFin(e.target.value);
                  setPage(0);
                }}
              />
            </div>

            <div className="lg:col-span-4 flex items-center min-h-[42px]">
              <label
                htmlFor="search-cupo"
                className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer select-none py-1.5"
              >
                <input
                  id="search-cupo"
                  type="checkbox"
                  checked={soloConCupo}
                  onChange={(e) => {
                    setSoloConCupo(e.target.checked);
                    setPage(0);
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Solo con cupo disponible</span>
              </label>
            </div>

            <div className="lg:col-span-2 flex justify-start lg:justify-end">
              <Button
                type="button"
                variant="secondary"
                onClick={handleClearFilters}
                disabled={!hayFiltrosActivos}
                className="w-full lg:w-auto"
              >
                <FilterX className="h-4 w-4" aria-hidden="true" />
                <span>Limpiar</span>
              </Button>
            </div>
          </div>

          {activeChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Filtros activos:</span>
              </span>
              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onClear}
                  className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-1 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 cursor-pointer transition-colors"
                >
                  <span>{chip.label}</span>
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </form>
      </search>

      {/* Barra de resultados y paginación */}
      <div className="flex flex-wrap justify-between items-center gap-3 bg-white px-4 py-3 rounded-2xl shadow-xs border border-slate-200/80">
        <div className="flex items-center gap-2">
          <label htmlFor="search-page-size" className="text-sm text-slate-600 font-medium">
            Por página:
          </label>
          <select
            id="search-page-size"
            className="rounded-lg border border-slate-300 bg-white text-sm py-1.5 px-2.5 text-slate-800 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20"
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(0);
            }}
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
        </div>

        {totalPages > 0 && (
          <div className="flex items-center gap-2 text-sm text-slate-600 tabular-nums">
            <label htmlFor="search-page-input">Página</label>
            <input
              id="search-page-input"
              type="number"
              min={1}
              max={totalPages}
              value={page + 1}
              onChange={(e) => {
                const val = parseInt(e.target.value, 10);
                if (!isNaN(val)) {
                  handlePageChange(val - 1);
                }
              }}
              className="w-16 rounded-lg border border-slate-300 py-1 px-2 text-center text-sm text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20"
            />
            <span>de {totalPages}</span>
          </div>
        )}
      </div>

      {isLoading ? (
        <div
          className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
          role="status"
          aria-label="Buscando actividades"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <ActivityCardSkeleton key={idx} />
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 flex items-start gap-3"
        >
          <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold">No pudimos completar la búsqueda</p>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
      ) : (
        <>
          {activities.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {activities.map((activity) => (
                <ActivityCard key={activity.id} actividad={activity} />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title="No se encontraron actividades con esos filtros"
              description="Probá ampliando el rango de fechas, quitando algún filtro o creando una nueva actividad."
              action={
                <div className="flex flex-wrap justify-center gap-3">
                  {hayFiltrosActivos && (
                    <Button variant="secondary" onClick={handleClearFilters}>
                      <FilterX className="h-4 w-4" aria-hidden="true" />
                      <span>Limpiar filtros</span>
                    </Button>
                  )}
                  <Button variant="primary" onClick={() => navigate('/activities/new')}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Crear actividad</span>
                  </Button>
                </div>
              }
            />
          )}

          {totalPages > 1 && (
            <nav aria-label="Paginación de actividades" className="flex justify-center items-center gap-3 pt-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 0}
                onClick={() => handlePageChange(page - 1)}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Anterior</span>
              </Button>
              <span className="text-sm font-medium text-slate-600 px-2 tabular-nums">
                {page + 1} / {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages - 1}
                onClick={() => handlePageChange(page + 1)}
              >
                <span>Siguiente</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
};
