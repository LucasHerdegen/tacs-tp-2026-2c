import React, { useMemo, useState } from 'react';
import { AlertCircle, Plus, Trash2, Vote } from 'lucide-react';
import { Card, CardBody } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { FormField } from '../../../components/ui/FormField';
import { useToast } from '../../../components/ui/toastContext';
import { ApiError } from '../../../lib/api';
import { useAuth } from '../../auth/authContext';
import { votingApi } from '../votingApi';
import type { VotacionDto } from '../types';

interface VotingCreateFormProps {
  actividadId: string;
  minimoParticipantes?: number;
  maximoParticipantes?: number;
  onCreated: (votacion: VotacionDto) => void;
  onCancel: () => void;
}

export const VotingCreateForm: React.FC<VotingCreateFormProps> = ({
  actividadId,
  minimoParticipantes,
  maximoParticipantes,
  onCreated,
  onCancel,
}) => {
  const { token } = useAuth();
  const { showToast } = useToast();
  const [quorumMinimo, setQuorumMinimo] = useState(() => String(minimoParticipantes ?? 2));
  const [fechaLimite, setFechaLimite] = useState('');
  const [fechasAlternativas, setFechasAlternativas] = useState<string[]>(['']);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const minDateTime = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }, []);

  function actualizarFecha(index: number, valor: string) {
    setFechasAlternativas((prev) => prev.map((f, i) => (i === index ? valor : f)));
    setFieldErrors((prev) => ({ ...prev, alternativas: '' }));
  }

  function agregarFila() {
    setFechasAlternativas((prev) => [...prev, '']);
  }

  function quitarFila(index: number) {
    setFechasAlternativas((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!token) return;

    setError('');
    const nextFieldErrors: Record<string, string> = {};

    const quorum = Number(quorumMinimo);
    if (!quorumMinimo.trim() || !Number.isInteger(quorum) || quorum < 1) {
      nextFieldErrors.quorumMinimo = 'Ingresá un quórum mínimo entero mayor o igual a 1.';
    } else if (minimoParticipantes !== undefined && quorum < minimoParticipantes) {
      nextFieldErrors.quorumMinimo = `El quórum mínimo no puede ser menor al mínimo de participantes (${minimoParticipantes}).`;
    } else if (maximoParticipantes !== undefined && quorum > maximoParticipantes) {
      nextFieldErrors.quorumMinimo = `El quórum mínimo no puede superar el máximo de participantes (${maximoParticipantes}).`;
    }

    const ahora = new Date();
    if (!fechaLimite) {
      nextFieldErrors.fechaLimite = 'Ingresá una fecha límite para la votación.';
    } else {
      const limiteDate = new Date(fechaLimite);
      if (isNaN(limiteDate.getTime())) {
        nextFieldErrors.fechaLimite = 'La fecha límite ingresada no es válida.';
      } else if (limiteDate <= ahora) {
        nextFieldErrors.fechaLimite = 'La fecha límite debe ser posterior al momento actual.';
      }
    }

    const alternativas = fechasAlternativas.filter(Boolean).map((fecha) => ({ fecha }));
    if (alternativas.length === 0) {
      nextFieldErrors.alternativas = 'Proponé al menos una alternativa de fecha.';
    } else {
      const tieneFechaPasada = alternativas.some((alt) => {
        const d = new Date(alt.fecha);
        return isNaN(d.getTime()) || d <= ahora;
      });
      if (tieneFechaPasada) {
        nextFieldErrors.alternativas = 'Todas las fechas alternativas deben ser posteriores al momento actual.';
      } else {
        const fechasNormalizadas = new Set(alternativas.map((alt) => alt.fecha.slice(0, 16)));
        if (fechasNormalizadas.size !== alternativas.length) {
          nextFieldErrors.alternativas = 'No podés proponer alternativas con fecha y hora duplicadas.';
        }
      }
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError('Revisá los campos señalados antes de abrir la votación.');
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const creada = await votingApi.crear(
        actividadId,
        { quorumMinimo: quorum, fechaLimite, alternativas },
        token,
      );
      showToast({
        type: 'success',
        title: 'Votación abierta',
        description: 'Los participantes ya pueden votar las fechas propuestas.',
      });
      onCreated(creada);
    } catch (requestError) {
      if (requestError instanceof ApiError) {
        if (requestError.fieldErrors) {
          setFieldErrors(requestError.fieldErrors);
        }
        setError(requestError.message);
      } else {
        setError('No pudimos abrir la votación.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardBody className="space-y-5">
        <div className="flex items-center gap-2.5">
          <span className="h-9 w-9 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0">
            <Vote className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Abrir votación manualmente</h2>
            <p className="text-xs text-slate-500">Definí quórum, cierre y fechas alternativas.</p>
          </div>
        </div>

        {error && (
          <div
            className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 flex items-start gap-2"
            role="alert"
          >
            <AlertCircle className="h-4 w-4 text-rose-600 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form className="space-y-4" onSubmit={handleSubmit} noValidate>
          <FormField
            id="voting-quorum"
            label="Quórum mínimo"
            required
            hint={
              minimoParticipantes !== undefined && maximoParticipantes !== undefined
                ? `Permitido entre ${minimoParticipantes} y ${maximoParticipantes} votos.`
                : undefined
            }
            error={fieldErrors.quorumMinimo}
          >
            {(inputProps) => (
              <input
                {...inputProps}
                type="number"
                min={1}
                max={maximoParticipantes}
                className={`input-field ${fieldErrors.quorumMinimo ? 'input-field-error' : ''}`}
                value={quorumMinimo}
                onChange={(e) => {
                  setQuorumMinimo(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, quorumMinimo: '' }));
                }}
                required
              />
            )}
          </FormField>

          <FormField
            id="voting-deadline"
            label="Fecha límite para votar"
            required
            error={fieldErrors.fechaLimite}
          >
            {(inputProps) => (
              <input
                {...inputProps}
                type="datetime-local"
                lang="es-AR"
                min={minDateTime}
                className={`input-field ${fieldErrors.fechaLimite ? 'input-field-error' : ''}`}
                value={fechaLimite}
                onChange={(e) => {
                  setFechaLimite(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, fechaLimite: '' }));
                }}
                required
              />
            )}
          </FormField>

          <fieldset className="space-y-2">
            <legend className="label-text">
              Alternativas propuestas <span className="text-rose-600">*</span>
            </legend>
            <div className="space-y-2">
              {fechasAlternativas.map((fecha, index) => (
                <div key={index} className="flex gap-2 items-center">
                  <input
                    aria-label={`Alternativa ${index + 1}`}
                    type="datetime-local"
                    lang="es-AR"
                    min={minDateTime}
                    aria-invalid={Boolean(fieldErrors.alternativas) || undefined}
                    className={`input-field ${fieldErrors.alternativas ? 'input-field-error' : ''}`}
                    value={fecha}
                    onChange={(e) => actualizarFecha(index, e.target.value)}
                  />
                  {fechasAlternativas.length > 1 && (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      aria-label={`Quitar alternativa ${index + 1}`}
                      onClick={() => quitarFila(index)}
                      className="shrink-0"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
            {fieldErrors.alternativas && (
              <p className="text-xs font-semibold text-rose-700 flex items-start gap-1">
                <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{fieldErrors.alternativas}</span>
              </p>
            )}
            <button
              type="button"
              className="inline-flex items-center gap-1.5 mt-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
              onClick={agregarFila}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Agregar otra alternativa</span>
            </button>
          </fieldset>

          <div className="flex flex-wrap gap-2.5 justify-end pt-3 border-t border-slate-100">
            <Button type="button" variant="secondary" size="sm" onClick={onCancel} disabled={submitting}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={submitting} disabled={submitting}>
              {submitting ? 'Abriendo…' : 'Abrir votación'}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
};
