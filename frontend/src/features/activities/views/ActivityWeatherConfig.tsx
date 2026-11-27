import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  CloudSun,
  Droplets,
  Home as HomeIcon,
  Sparkles,
  Thermometer,
  Trees,
  Wind,
} from 'lucide-react';
import { Card, CardBody } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { FormField } from '../../../components/ui/FormField';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useToast } from '../../../components/ui/toastContext';
import { useDocumentTitle } from '../../../hooks/useDocumentTitle';
import type { ConfigurarCondiciones, TipoActividad } from '../types';
import { ApiError } from '../../../lib/api';
import { useAuth } from '../../auth/authContext';
import { activitiesApi } from '../activitiesApi';
import { canManageActivity } from '../activityPermissions';

interface WeatherPreset {
  nombre: string;
  descripcion: string;
  badge: string;
  horasAnticipacion: number;
  diasReprogramacion: number;
  horaInicio: number;
  horaFinal: number;
  maxProbabilidadLluvia: number;
  maxViento: number | '';
  minTemperatura: number | '';
  maxTemperatura: number | '';
}

const PRESETS_POR_TIPO: Record<TipoActividad, WeatherPreset> = {
  AIRE_LIBRE: {
    nombre: 'Aire Libre',
    descripcion: 'Eventos al aire libre (ej: fútbol, running, picnic). Tolerancia baja a lluvia y viento moderado.',
    badge: 'AIRE LIBRE',
    horasAnticipacion: 24,
    diasReprogramacion: 3,
    horaInicio: 10,
    horaFinal: 18,
    maxProbabilidadLluvia: 30,
    maxViento: 35,
    minTemperatura: 12,
    maxTemperatura: 32,
  },
  TECHADA: {
    nombre: 'Techada / Interior',
    descripcion: 'Espacios cerrados (ej: gimnasio, cancha cubierta). La lluvia no afecta el evento y el viento no tiene restricción.',
    badge: 'TECHADA',
    horasAnticipacion: 12,
    diasReprogramacion: 3,
    horaInicio: 10,
    horaFinal: 22,
    maxProbabilidadLluvia: 100,
    maxViento: '',
    minTemperatura: 10,
    maxTemperatura: 35,
  },
  MIXTA: {
    nombre: 'Mixta',
    descripcion: 'Espacios semicubiertos o con áreas combinadas. Tolerancia intermedia a lluvia y viento.',
    badge: 'MIXTA',
    horasAnticipacion: 24,
    diasReprogramacion: 3,
    horaInicio: 10,
    horaFinal: 20,
    maxProbabilidadLluvia: 40,
    maxViento: 45,
    minTemperatura: 12,
    maxTemperatura: 32,
  },
};

function renderPresetIcon(tipo: TipoActividad) {
  switch (tipo) {
    case 'AIRE_LIBRE':
      return <Trees className="h-4 w-4 text-emerald-600" aria-hidden="true" />;
    case 'TECHADA':
      return <HomeIcon className="h-4 w-4 text-indigo-600" aria-hidden="true" />;
    case 'MIXTA':
      return <CloudSun className="h-4 w-4 text-amber-600" aria-hidden="true" />;
  }
}

const FIELD_ID_MAP: Record<string, string> = {
  horasAnticipacion: 'wc-horas-anticipacion',
  maxProbabilidadLluvia: 'wc-max-lluvia',
  maxViento: 'wc-max-viento',
  minTemperatura: 'wc-min-temp',
  maxTemperatura: 'wc-max-temp',
  diasReprogramacion: 'wc-dias-reprogramacion',
  horaInicio: 'wc-hora-inicio',
  horaFinal: 'wc-hora-final',
};

export const WeatherConfig: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  useDocumentTitle('Configuración de Clima');

  const [tipoActividad, setTipoActividad] = useState<TipoActividad | null>(null);
  const [duracionEstimada, setDuracionEstimada] = useState<number>(0);
  const [actividadTitulo, setActividadTitulo] = useState<string>('');

  const [horasAnticipacion, setHorasAnticipacion] = useState<number | ''>(24);
  const [diasReprogramacion, setDiasReprogramacion] = useState<number | ''>(3);
  const [horaInicio, setHoraInicio] = useState<number | ''>(12);
  const [horaFinal, setHoraFinal] = useState<number | ''>(18);

  const [maxProbabilidadLluvia, setMaxProbabilidadLluvia] = useState<number | ''>(50);
  const [minTemperatura, setMinTemperatura] = useState<number | ''>('');
  const [maxTemperatura, setMaxTemperatura] = useState<number | ''>('');
  const [maxViento, setMaxViento] = useState<number | ''>('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [sinPermiso, setSinPermiso] = useState<boolean>(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const { token, user } = useAuth();

  useEffect(() => {
    const cargarConfiguracion = async () => {
      if (!token || !id) {
        setIsLoading(false);
        return;
      }

      try {
        const actividad = await activitiesApi.obtener(id, token);

        if (!actividad) {
          setMessage({
            type: 'error',
            text: 'No se encontró la actividad.',
          });
          return;
        }

        if (!canManageActivity(actividad, user)) {
          setSinPermiso(true);
          return;
        }

        if (actividad.tipoActividad) {
          setTipoActividad(actividad.tipoActividad);
        }
        if (actividad.duracionEstimada != null) {
          setDuracionEstimada(actividad.duracionEstimada);
        }
        if (actividad.titulo) {
          setActividadTitulo(actividad.titulo);
        }

        if (actividad.horasAnticipacion != null) {
          setHorasAnticipacion(actividad.horasAnticipacion);
        }

        if (actividad.rangoReprogramacion) {
          setDiasReprogramacion(actividad.rangoReprogramacion.dias ?? 3);
          setHoraInicio(actividad.rangoReprogramacion.horaInicio ?? 12);
          setHoraFinal(actividad.rangoReprogramacion.horaFinal ?? 18);
        }

        if (actividad.reglasClima) {
          if (actividad.reglasClima.maxProbabilidadLluvia != null) {
            setMaxProbabilidadLluvia(actividad.reglasClima.maxProbabilidadLluvia);
          }
          setMinTemperatura(
            actividad.reglasClima.minTemperatura != null ? actividad.reglasClima.minTemperatura : '',
          );
          setMaxTemperatura(
            actividad.reglasClima.maxTemperatura != null
              ? actividad.reglasClima.maxTemperatura
              : '',
          );
          setMaxViento(
            actividad.reglasClima.maxViento != null
              ? actividad.reglasClima.maxViento
              : '',
          );
        } else {
          setMinTemperatura('');
          setMaxTemperatura('');
          setMaxViento('');
        }
      } catch (err) {
        setMessage({
          type: 'error',
          text:
            err instanceof ApiError
              ? err.message
              : 'Error al cargar la configuración del clima.',
        });
      } finally {
        setIsLoading(false);
      }
    };

    void cargarConfiguracion();
  }, [id, token, user]);

  const clearFieldError = (name: string) => {
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const handleApplyPreset = (tipo: TipoActividad) => {
    const preset = PRESETS_POR_TIPO[tipo];
    if (!preset) return;

    setHorasAnticipacion(preset.horasAnticipacion);
    setDiasReprogramacion(preset.diasReprogramacion);

    let hInicio = preset.horaInicio;
    let hFinal = preset.horaFinal;
    if (duracionEstimada > 0 && hFinal - hInicio < duracionEstimada) {
      hFinal = Math.min(23, hInicio + duracionEstimada);
      if (hFinal - hInicio < duracionEstimada) {
        hInicio = Math.max(0, hFinal - duracionEstimada);
      }
    }
    setHoraInicio(hInicio);
    setHoraFinal(hFinal);

    setMaxProbabilidadLluvia(preset.maxProbabilidadLluvia);
    setMaxViento(preset.maxViento);
    setMinTemperatura(preset.minTemperatura);
    setMaxTemperatura(preset.maxTemperatura);

    setFieldErrors({});
    const texto = `Se cargaron los valores sugeridos para "${preset.nombre}". Revisalos antes de guardar.`;
    setMessage({ type: 'success', text: texto });
    showToast({ type: 'info', title: `Plantilla "${preset.nombre}" aplicada` });
  };

  const handleNumberChange =
    (setter: (val: number | '') => void, fieldName: string) =>
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      if (raw === '') {
        setter('');
      } else {
        const num = Number(raw);
        setter(isNaN(num) ? '' : num);
      }
      clearFieldError(fieldName);
      if (message) setMessage(null);
    };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (horasAnticipacion === '') {
      errors.horasAnticipacion = 'Las horas de anticipación son requeridas.';
    } else if (!Number.isInteger(Number(horasAnticipacion))) {
      errors.horasAnticipacion = 'Las horas de anticipación deben ser un número entero.';
    } else if (Number(horasAnticipacion) < 1) {
      errors.horasAnticipacion = 'Debe haber al menos 1 hora de anticipación.';
    } else if (Number(horasAnticipacion) > 72) {
      errors.horasAnticipacion = 'Las horas de anticipación no pueden superar las 72 horas (3 días).';
    }

    if (diasReprogramacion === '') {
      errors.diasReprogramacion = 'El rango máximo de días es requerido.';
    } else if (!Number.isInteger(Number(diasReprogramacion))) {
      errors.diasReprogramacion = 'Los días de reprogramación deben ser un número entero.';
    } else if (Number(diasReprogramacion) < 1) {
      errors.diasReprogramacion = 'El rango de días debe ser de al menos 1 día.';
    } else if (Number(diasReprogramacion) > 3) {
      errors.diasReprogramacion = 'El rango de reprogramación no puede superar los 3 días (límite del pronóstico meteorológico).';
    }

    if (horaInicio === '') {
      errors.horaInicio = 'La hora de inicio es requerida.';
    } else if (!Number.isInteger(Number(horaInicio)) || Number(horaInicio) < 0 || Number(horaInicio) > 23) {
      errors.horaInicio = 'La hora de inicio debe ser un número entero entre 0 y 23 hs.';
    }

    if (horaFinal === '') {
      errors.horaFinal = 'La hora final es requerida.';
    } else if (!Number.isInteger(Number(horaFinal)) || Number(horaFinal) < 0 || Number(horaFinal) > 23) {
      errors.horaFinal = 'La hora final debe ser un número entero entre 0 y 23 hs.';
    } else if (horaInicio !== '') {
      const inicio = Number(horaInicio);
      const fin = Number(horaFinal);
      if (fin <= inicio) {
        errors.horaFinal = 'La hora final permitida debe ser mayor que la hora de inicio.';
      } else if (duracionEstimada > 0) {
        const ventana = fin - inicio;
        if (ventana < duracionEstimada) {
          errors.horaFinal = `La franja horaria permitida (${ventana} hs) no cubre la duración estimada de la actividad (${duracionEstimada} hs).`;
        }
      }
    }

    if (maxProbabilidadLluvia === '') {
      errors.maxProbabilidadLluvia = 'La probabilidad máxima de lluvia es requerida.';
    } else if (Number(maxProbabilidadLluvia) < 0 || Number(maxProbabilidadLluvia) > 100) {
      errors.maxProbabilidadLluvia = 'La probabilidad de lluvia debe ser un porcentaje entre 0% y 100%.';
    }

    if (maxViento !== '') {
      if (Number(maxViento) < 0) {
        errors.maxViento = 'El viento máximo no puede ser negativo.';
      } else if (Number(maxViento) > 150) {
        errors.maxViento = 'El viento máximo no puede superar los 150 km/h.';
      }
    }

    if (minTemperatura !== '') {
      if (Number(minTemperatura) < -30 || Number(minTemperatura) > 60) {
        errors.minTemperatura = 'La temperatura mínima debe estar entre -30°C y 60°C.';
      }
    }

    if (maxTemperatura !== '') {
      if (Number(maxTemperatura) < -30 || Number(maxTemperatura) > 60) {
        errors.maxTemperatura = 'La temperatura máxima debe estar entre -30°C y 60°C.';
      }
    }

    if (minTemperatura !== '' && maxTemperatura !== '') {
      if (Number(minTemperatura) > Number(maxTemperatura)) {
        errors.maxTemperatura = 'La temperatura máxima no puede ser menor a la temperatura mínima.';
      }
    }

    setFieldErrors(errors);
    const firstKey = Object.keys(errors)[0];
    if (firstKey) {
      setMessage({
        type: 'error',
        text: 'Por favor, revisá los campos del formulario marcados con errores.',
      });
      const targetId = FIELD_ID_MAP[firstKey];
      if (targetId) {
        window.requestAnimationFrame(() => {
          document.getElementById(targetId)?.focus();
        });
      }
      return false;
    }
    return true;
  };

  const handleOpenConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (validateForm()) {
      setShowConfirmModal(true);
    }
  };

  const handleConfirmSave = async () => {
    setIsSubmitting(true);
    setMessage(null);

    if (!token) {
      setMessage({
        type: 'error',
        text: 'No estás autenticado.',
      });
      setIsSubmitting(false);
      setShowConfirmModal(false);
      return;
    }

    const payload: ConfigurarCondiciones = {
      horasAnticipacion: Number(horasAnticipacion),
      rangoReprogramacion: {
        dias: Number(diasReprogramacion),
        horaInicio: Number(horaInicio),
        horaFinal: Number(horaFinal),
      },
      reglasClima: {
        maxProbabilidadLluvia: Number(maxProbabilidadLluvia),
        minTemperatura: minTemperatura !== '' ? Number(minTemperatura) : null,
        maxTemperatura: maxTemperatura !== '' ? Number(maxTemperatura) : null,
        maxViento: maxViento !== '' ? Number(maxViento) : null,
      },
    };

    try {
      await activitiesApi.configurarClima(id!, payload, token);

      setShowConfirmModal(false);
      navigate(`/activities/${id}`, {
        state: {
          successMessage: '¡Configuración de clima guardada exitosamente!',
        },
      });
    } catch (err) {
      setShowConfirmModal(false);
      if (err instanceof ApiError) {
        if (err.fieldErrors) {
          setFieldErrors((prev) => ({ ...prev, ...err.fieldErrors }));
        }
        setMessage({
          type: 'error',
          text: err.message || 'Error al guardar la configuración del clima.',
        });
      } else {
        setMessage({
          type: 'error',
          text: 'Error inesperado al guardar la configuración del clima.',
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-3xl mx-auto space-y-6" role="status" aria-label="Cargando configuración de clima">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-72" />
        <Card>
          <CardBody className="space-y-4">
            <Skeleton className="h-10 w-64" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
            <Skeleton className="h-32 w-full rounded-xl" />
          </CardBody>
        </Card>
      </div>
    );
  }

  if (sinPermiso) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <Link
            to={`/activities/${id}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-800 mb-2"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Volver al detalle</span>
          </Link>

          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <CloudSun className="h-6 w-6 text-indigo-600" aria-hidden="true" />
            <span>Configurar Monitoreo de Clima</span>
          </h1>
        </div>

        <Card>
          <CardBody className="space-y-4">
            <div
              role="alert"
              className="p-4 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl text-sm font-medium flex items-center gap-2.5"
            >
              <Ban className="h-5 w-5 text-rose-600 shrink-0" aria-hidden="true" />
              <span>Solo el organizador puede configurar el monitoreo climático de esta actividad.</span>
            </div>
            <Link to={`/activities/${id}`} className="btn btn-secondary">
              Volver al detalle
            </Link>
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <Link
          to={`/activities/${id}`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-800 mb-2"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Volver al detalle</span>
        </Link>

        <h1 className="text-3xl font-extrabold text-slate-900 flex items-center gap-2.5">
          <CloudSun className="h-7 w-7 text-indigo-600 shrink-0" aria-hidden="true" />
          <span>Configurar Monitoreo de Clima</span>
        </h1>

        <p className="text-slate-600 text-sm mt-1">
          Habilitá el chequeo periódico del pronóstico y las reglas de reprogramación para{' '}
          {actividadTitulo ? <strong className="text-slate-800">{actividadTitulo}</strong> : 'la actividad'}.
        </p>
      </div>

      {message && (
        <div
          role={message.type === 'error' ? 'alert' : 'status'}
          className={`p-4 border rounded-2xl text-sm font-medium flex items-center gap-2.5 ${
            message.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {message.type === 'success' ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" aria-hidden="true" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* Banner de Plantilla Sugerida */}
      {tipoActividad && PRESETS_POR_TIPO[tipoActividad] && (
        <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-2xs">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-800 bg-white border border-indigo-200 px-2.5 py-0.5 rounded-full">
                {renderPresetIcon(tipoActividad)}
                <span>{PRESETS_POR_TIPO[tipoActividad].badge}</span>
              </span>
              <h2 className="text-sm font-bold text-slate-900">
                Plantilla sugerida según tipo de actividad
              </h2>
            </div>
            <p className="text-xs text-slate-600 max-w-xl">
              {PRESETS_POR_TIPO[tipoActividad].descripcion}
            </p>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => handleApplyPreset(tipoActividad)}
            className="border-indigo-300 text-indigo-700 hover:bg-indigo-50 shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cargar sugeridos ({PRESETS_POR_TIPO[tipoActividad].nombre})</span>
          </Button>
        </div>
      )}

      <form onSubmit={handleOpenConfirm} noValidate>
        <Card>
          <CardBody className="space-y-8">
            {/* Anticipación del Aviso */}
            <section className="space-y-4">
              <h2 className="text-base font-bold text-slate-900 pb-2 border-b border-slate-100 flex items-center gap-2">
                <Clock className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <span>Anticipación del Aviso</span>
              </h2>

              <div className="max-w-sm">
                <FormField
                  id="wc-horas-anticipacion"
                  label="Horas de anticipación para chequear el clima"
                  required
                  hint="Con cuántas horas de anticipación se te avisará si el clima va a estar mal (1 a 72 hs)."
                  error={fieldErrors.horasAnticipacion}
                >
                  {(inputProps) => (
                    <input
                      {...inputProps}
                      type="number"
                      name="horasAnticipacion"
                      min="1"
                      max="72"
                      value={horasAnticipacion}
                      onChange={handleNumberChange(setHorasAnticipacion, 'horasAnticipacion')}
                      className={`input-field ${fieldErrors.horasAnticipacion ? 'input-field-error' : ''}`}
                      required
                    />
                  )}
                </FormField>
              </div>
            </section>

            {/* Condiciones Climáticas Aceptables */}
            <section className="space-y-4">
              <h2 className="text-base font-bold text-slate-900 pb-2 border-b border-slate-100 flex items-center gap-2">
                <Thermometer className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <span>Condiciones Climáticas Aceptables</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {/* Lluvia */}
                <div className="space-y-2">
                  <FormField
                    id="wc-max-lluvia"
                    label="Probabilidad Máxima de Lluvia (%)"
                    required
                    hint="Porcentaje máximo tolerado antes de sugerir reprogramación (0 a 100%)."
                    error={fieldErrors.maxProbabilidadLluvia}
                  >
                    {(inputProps) => (
                      <input
                        {...inputProps}
                        type="number"
                        name="maxProbabilidadLluvia"
                        min="0"
                        max="100"
                        value={maxProbabilidadLluvia}
                        onChange={handleNumberChange(setMaxProbabilidadLluvia, 'maxProbabilidadLluvia')}
                        className={`input-field ${fieldErrors.maxProbabilidadLluvia ? 'input-field-error' : ''}`}
                        required
                      />
                    )}
                  </FormField>

                  <div className="text-xs bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 text-slate-600">
                    <p className="font-semibold text-slate-700 flex items-center gap-1.5 mb-1">
                      <Droplets className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                      <span>Referencia de precipitaciones</span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 text-[11px]">
                      <span className="text-emerald-700 font-medium">≤ 20%: Muy bajo</span>
                      <span className="text-amber-700 font-medium">21–50%: Moderado</span>
                      <span className="text-rose-700 font-medium">&gt; 50%: Probable</span>
                    </div>
                  </div>
                </div>

                {/* Viento */}
                <div className="space-y-2">
                  <FormField
                    id="wc-max-viento"
                    label="Viento Máximo (km/h)"
                    hint="Opcional. Dejá vacío si no querés límite de velocidad de viento."
                    error={fieldErrors.maxViento}
                    headerRight={
                      maxViento === '' ? (
                        <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
                          No definido
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setMaxViento('')}
                          className="text-xs text-indigo-600 hover:text-indigo-800 underline cursor-pointer font-medium"
                        >
                          Quitar límite
                        </button>
                      )
                    }
                  >
                    {(inputProps) => (
                      <input
                        {...inputProps}
                        type="number"
                        name="maxViento"
                        min="0"
                        max="150"
                        value={maxViento}
                        placeholder="No definido"
                        onChange={handleNumberChange(setMaxViento, 'maxViento')}
                        className={`input-field ${fieldErrors.maxViento ? 'input-field-error' : ''}`}
                      />
                    )}
                  </FormField>

                  <div className="text-xs bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 text-slate-600">
                    <p className="font-semibold text-slate-700 flex items-center gap-1.5 mb-1">
                      <Wind className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      <span>Escala de intensidad de viento</span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 text-[11px]">
                      <span className="text-emerald-700 font-medium">&lt; 20 km/h: Brisa</span>
                      <span className="text-amber-700 font-medium">20–45: Moderado</span>
                      <span className="text-rose-700 font-medium">&gt; 45 km/h: Fuerte</span>
                    </div>
                  </div>
                </div>

                {/* Temp Mínima */}
                <FormField
                  id="wc-min-temp"
                  label="Temperatura Mínima Aceptable (°C)"
                  hint="Opcional. Temperatura más baja tolerable para la actividad."
                  error={fieldErrors.minTemperatura}
                  headerRight={
                    minTemperatura === '' ? (
                      <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
                        No definido
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setMinTemperatura('')}
                        className="text-xs text-indigo-600 hover:text-indigo-800 underline cursor-pointer font-medium"
                      >
                        Quitar límite
                      </button>
                    )
                  }
                >
                  {(inputProps) => (
                    <input
                      {...inputProps}
                      type="number"
                      name="minTemperatura"
                      min="-30"
                      max="60"
                      value={minTemperatura}
                      placeholder="No definido"
                      onChange={handleNumberChange(setMinTemperatura, 'minTemperatura')}
                      className={`input-field ${fieldErrors.minTemperatura ? 'input-field-error' : ''}`}
                    />
                  )}
                </FormField>

                {/* Temp Máxima */}
                <FormField
                  id="wc-max-temp"
                  label="Temperatura Máxima Aceptable (°C)"
                  hint="Opcional. Temperatura más alta tolerable para la actividad."
                  error={fieldErrors.maxTemperatura}
                  headerRight={
                    maxTemperatura === '' ? (
                      <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
                        No definido
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setMaxTemperatura('')}
                        className="text-xs text-indigo-600 hover:text-indigo-800 underline cursor-pointer font-medium"
                      >
                        Quitar límite
                      </button>
                    )
                  }
                >
                  {(inputProps) => (
                    <input
                      {...inputProps}
                      type="number"
                      name="maxTemperatura"
                      min="-30"
                      max="60"
                      value={maxTemperatura}
                      placeholder="No definido"
                      onChange={handleNumberChange(setMaxTemperatura, 'maxTemperatura')}
                      className={`input-field ${fieldErrors.maxTemperatura ? 'input-field-error' : ''}`}
                    />
                  )}
                </FormField>
              </div>

              <div className="text-xs bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-slate-600 flex items-start gap-2">
                <Thermometer className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong className="text-slate-800">Referencia de confort térmico:</strong> menos de 10°C suele sentirse como frío riguroso; 15°C a 25°C es confort templado ideal; más de 30°C puede requerir hidratación extra o resguardo.
                </span>
              </div>
            </section>

            {/* Rango para Reprogramar */}
            <section className="space-y-4">
              <h2 className="text-base font-bold text-slate-900 pb-2 border-b border-slate-100 flex items-center gap-2">
                <Calendar className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <span>Rango para Reprogramar</span>
              </h2>

              <div className="max-w-sm">
                <FormField
                  id="wc-dias-reprogramacion"
                  label="Rango Máximo de Días"
                  required
                  hint="Máximo 3 días hacia adelante para buscar fechas alternativas (límite del pronóstico)."
                  error={fieldErrors.diasReprogramacion}
                >
                  {(inputProps) => (
                    <input
                      {...inputProps}
                      type="number"
                      name="diasReprogramacion"
                      min="1"
                      max="3"
                      value={diasReprogramacion}
                      onChange={handleNumberChange(setDiasReprogramacion, 'diasReprogramacion')}
                      className={`input-field ${fieldErrors.diasReprogramacion ? 'input-field-error' : ''}`}
                      required
                    />
                  )}
                </FormField>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  id="wc-hora-inicio"
                  label="Hora de Inicio Permitida (0 a 23 hs)"
                  required
                  error={fieldErrors.horaInicio}
                >
                  {(inputProps) => (
                    <input
                      {...inputProps}
                      type="number"
                      name="horaInicio"
                      min="0"
                      max="23"
                      value={horaInicio}
                      onChange={handleNumberChange(setHoraInicio, 'horaInicio')}
                      className={`input-field ${fieldErrors.horaInicio ? 'input-field-error' : ''}`}
                      required
                    />
                  )}
                </FormField>

                <FormField
                  id="wc-hora-final"
                  label="Hora Final Permitida (0 a 23 hs)"
                  required
                  error={fieldErrors.horaFinal}
                >
                  {(inputProps) => (
                    <input
                      {...inputProps}
                      type="number"
                      name="horaFinal"
                      min="0"
                      max="23"
                      value={horaFinal}
                      onChange={handleNumberChange(setHoraFinal, 'horaFinal')}
                      className={`input-field ${fieldErrors.horaFinal ? 'input-field-error' : ''}`}
                      required
                    />
                  )}
                </FormField>
              </div>

              {duracionEstimada > 0 && (
                <div className="p-3.5 bg-indigo-50/70 border border-indigo-200/80 rounded-xl text-xs text-indigo-950 flex items-start gap-2.5">
                  <Clock className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-bold">
                      Duración estimada: {duracionEstimada} {duracionEstimada === 1 ? 'hora' : 'horas'}.
                    </p>
                    <p className="mt-0.5 text-indigo-800">
                      La franja horaria permitida debe abarcar al menos {duracionEstimada}{' '}
                      {duracionEstimada === 1 ? 'hora completa' : 'horas completas'} para poder reprogramar.
                      {horaInicio !== '' &&
                        horaFinal !== '' &&
                        Number(horaFinal) > Number(horaInicio) && (
                          <span className="font-semibold ml-1 tabular-nums">
                            (Ventana actual: {Number(horaFinal) - Number(horaInicio)} hs).
                          </span>
                        )}
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* Botones de acción */}
            <div className="pt-4 flex flex-wrap justify-end gap-3 border-t border-slate-100">
              <Button
                variant="secondary"
                type="button"
                disabled={isSubmitting}
                onClick={() => navigate(`/activities/${id}`)}
              >
                Cancelar
              </Button>
              <Button variant="primary" type="submit" disabled={isSubmitting}>
                Guardar Configuración
              </Button>
            </div>
          </CardBody>
        </Card>
      </form>

      {/* Diálogo Nativo de Confirmación */}
      <ConfirmDialog
        open={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        onConfirm={handleConfirmSave}
        title="Confirmar Configuración de Clima"
        subtitle="Resumen de monitoreo climático"
        confirmLabel="Confirmar y Guardar"
        cancelLabel="Cancelar"
        busy={isSubmitting}
        busyLabel="Guardando…"
        icon={
          <span className="h-10 w-10 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center">
            <CloudSun className="h-5 w-5" />
          </span>
        }
      >
        <p className="font-medium text-slate-700">
          ¿Confirmás estos parámetros de monitoreo climático para la actividad?
        </p>

        <dl className="bg-slate-50 rounded-xl p-4 space-y-2.5 border border-slate-200 text-xs sm:text-sm">
          {actividadTitulo && (
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500 font-medium">Actividad</dt>
              <dd className="font-semibold text-slate-900 text-right truncate max-w-[220px]">
                {actividadTitulo}
              </dd>
            </div>
          )}
          {tipoActividad && (
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500 font-medium">Tipo</dt>
              <dd className="font-semibold text-slate-900">
                {PRESETS_POR_TIPO[tipoActividad]?.nombre ?? tipoActividad}
              </dd>
            </div>
          )}
          {duracionEstimada > 0 && (
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500 font-medium">Duración estimada</dt>
              <dd className="font-semibold text-slate-900 tabular-nums">{duracionEstimada} hs</dd>
            </div>
          )}
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 font-medium">Anticipación del aviso</dt>
            <dd className="font-semibold text-slate-900 tabular-nums">{horasAnticipacion} horas</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 font-medium">Rango de reprogramación</dt>
            <dd className="font-semibold text-slate-900 tabular-nums">Hasta {diasReprogramacion} días</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 font-medium">Franja horaria</dt>
            <dd className="font-medium text-slate-900 tabular-nums">
              {horaInicio}:00 hs a {horaFinal}:00 hs
            </dd>
          </div>
          <div className="border-t border-slate-200 pt-2">
            <span className="text-[11px] uppercase font-bold text-slate-400 tracking-wider">
              Reglas meteorológicas
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 font-medium">Prob. máx. de lluvia</dt>
            <dd className="font-semibold text-slate-900 tabular-nums">{maxProbabilidadLluvia}%</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 font-medium">Viento máximo</dt>
            <dd
              className={`font-semibold tabular-nums ${
                maxViento !== '' ? 'text-slate-900' : 'text-slate-500 italic'
              }`}
            >
              {maxViento !== '' ? `${maxViento} km/h` : 'No definido'}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 font-medium">Temp. mínima aceptable</dt>
            <dd
              className={`font-semibold tabular-nums ${
                minTemperatura !== '' ? 'text-slate-900' : 'text-slate-500 italic'
              }`}
            >
              {minTemperatura !== '' ? `${minTemperatura} °C` : 'No definido'}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 font-medium">Temp. máxima aceptable</dt>
            <dd
              className={`font-semibold tabular-nums ${
                maxTemperatura !== '' ? 'text-slate-900' : 'text-slate-500 italic'
              }`}
            >
              {maxTemperatura !== '' ? `${maxTemperatura} °C` : 'No definido'}
            </dd>
          </div>
        </dl>
      </ConfirmDialog>
    </div>
  );
};
