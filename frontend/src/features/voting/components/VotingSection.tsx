import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Plus,
  Trash2,
  Users,
  Vote,
  XCircle,
} from 'lucide-react';
import { Card, CardBody } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { useToast } from '../../../components/ui/toastContext';
import { ApiError } from '../../../lib/api';
import { useAuth } from '../../auth/authContext';
import { formatFechaHora, toDatetimeLocalValue } from '../../../utils/dateTime';
import { votingApi } from '../votingApi';
import type { AlternativaDto, VotacionDto } from '../types';
import { VotingCreateForm } from './VotingCreateForm';

interface VotingSectionProps {
  actividadId: string;
  organizadorId: string;
  minimoParticipantes?: number;
  maximoParticipantes?: number;
  permiteAbrirVotacion?: boolean;
  onActivityChanged?: () => Promise<void> | void;
}

function badgeParaClima(alternativa: AlternativaDto) {
  if (alternativa.clima === null) {
    return <Badge variant="info">Sin pronóstico</Badge>;
  }
  if (alternativa.cumpleReglasClima === null) {
    return <Badge variant="info">Sin reglas de clima</Badge>;
  }
  return alternativa.cumpleReglasClima
    ? <Badge variant="success">Clima OK</Badge>
    : <Badge variant="error">Clima desfavorable</Badge>;
}

export const VotingSection: React.FC<VotingSectionProps> = ({
  actividadId,
  organizadorId,
  minimoParticipantes,
  maximoParticipantes,
  permiteAbrirVotacion = true,
  onActivityChanged,
}) => {
  const { user, token } = useAuth();
  const { showToast } = useToast();
  const [votacion, setVotacion] = useState<VotacionDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [nuevaFechaAlternativa, setNuevaFechaAlternativa] = useState('');

  const esOrganizador = user?.id === organizadorId;

  const obtenerVotacion = useCallback(async () => {
    if (!token) return;
    return votingApi.buscarPorActividad(actividadId, token);
  }, [actividadId, token]);

  const cargarVotacion = useCallback(async () => {
    try {
      const encontrada = await obtenerVotacion();
      if (encontrada === undefined) return;
      setVotacion(encontrada);
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'No pudimos cargar la votación.');
    } finally {
      setLoading(false);
    }
  }, [obtenerVotacion]);

  useEffect(() => {
    let active = true;

    obtenerVotacion()
      .then((encontrada) => {
        if (!active || encontrada === undefined) return;
        setVotacion(encontrada);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(requestError instanceof ApiError ? requestError.message : 'No pudimos cargar la votación.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [obtenerVotacion]);

  async function handleVotar(numeroAlternativa: number) {
    if (!token || !user || !votacion) return;
    setBusy(true);
    setError('');
    try {
      const actualizada = await votingApi.votar(
        votacion.id,
        { numeroAlternativa },
        token,
      );
      setVotacion(actualizada);
      showToast({
        type: 'success',
        title: 'Voto registrado',
        description: 'Tu preferencia quedó guardada en la votación.',
      });
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'No pudimos registrar tu voto.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAgregarAlternativa() {
    if (!token || !votacion || !nuevaFechaAlternativa) return;
    const normalizada = nuevaFechaAlternativa.slice(0, 16);
    const yaExiste = votacion.alternativasDtos.some(
      (alt) => toDatetimeLocalValue(alt.fecha) === normalizada,
    );
    if (yaExiste) {
      setError('Ya existe una alternativa propuesta para esa misma fecha y hora.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const actualizada = await votingApi.agregarAlternativa(
        votacion.id,
        { fecha: nuevaFechaAlternativa },
        token,
      );
      setVotacion(actualizada);
      setNuevaFechaAlternativa('');
      showToast({ type: 'success', title: 'Alternativa agregada' });
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'No pudimos agregar la alternativa.');
    } finally {
      setBusy(false);
    }
  }

  async function handleEliminarAlternativa(numeroAlternativa: number) {
    if (!token || !votacion) return;
    setBusy(true);
    setError('');
    try {
      await votingApi.eliminarAlternativa(votacion.id, numeroAlternativa, token);
      await cargarVotacion();
      showToast({ type: 'info', title: 'Alternativa eliminada' });
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'No pudimos eliminar la alternativa.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCerrar() {
    if (!token || !votacion) return;
    setBusy(true);
    setError('');
    try {
      const cerrada = await votingApi.cerrar(votacion.id, token);
      setVotacion(cerrada);
      await onActivityChanged?.();
      showToast({
        type: cerrada.alternativaGanadora ? 'success' : 'warning',
        title: 'Votación cerrada',
        description: cerrada.alternativaGanadora
          ? 'La actividad fue reprogramada a la fecha ganadora.'
          : 'No se alcanzó el quórum mínimo.',
      });
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'No pudimos cerrar la votación.');
    } finally {
      setBusy(false);
    }
  }

  async function handleEliminarVotacion() {
    if (!token || !votacion) return;
    setBusy(true);
    setError('');
    try {
      await votingApi.eliminar(votacion.id, token);
      await cargarVotacion();
      showToast({ type: 'info', title: 'Votación eliminada' });
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'No pudimos eliminar la votación.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <Card>
        <CardBody className="space-y-3" role="status" aria-label="Cargando votación">
          <div className="h-5 w-32 bg-slate-200 rounded animate-pulse" />
          <div className="h-16 w-full bg-slate-100 rounded-xl animate-pulse" />
        </CardBody>
      </Card>
    );
  }

  if (showCreateForm) {
    return (
      <VotingCreateForm
        actividadId={actividadId}
        minimoParticipantes={minimoParticipantes}
        maximoParticipantes={maximoParticipantes}
        onCreated={(creada) => {
          setVotacion(creada);
          setShowCreateForm(false);
        }}
        onCancel={() => setShowCreateForm(false)}
      />
    );
  }

  if (!votacion) {
    return (
      <Card>
        <CardBody className="space-y-3">
          <div className="flex items-center gap-2">
            <Vote className="h-5 w-5 text-indigo-600" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">Votación de reprogramación</h2>
          </div>
          <p className="text-sm text-slate-600">
            {permiteAbrirVotacion
              ? 'No hay ninguna votación activa. Si el pronóstico empeora, el sistema puede abrir una automáticamente o el organizador puede iniciarla manualmente.'
              : 'No se registraron votaciones para esta actividad.'}
          </p>
          {esOrganizador && permiteAbrirVotacion && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setError('');
                setShowCreateForm(true);
              }}
            >
              <Vote className="h-4 w-4" aria-hidden="true" />
              <span>Abrir votación manualmente</span>
            </Button>
          )}
        </CardBody>
      </Card>
    );
  }

  const quorumObjetivo = Math.max(1, votacion.quorumMinimo);

  return (
    <Card>
      <CardBody className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Vote className="h-5 w-5 text-indigo-600 shrink-0" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">Votación</h2>
          </div>
          <Badge variant={votacion.abierta ? 'warning' : 'info'}>
            {votacion.abierta ? 'Abierta' : 'Cerrada'}
          </Badge>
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs text-slate-700">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
            <span>
              Quórum mínimo: <strong className="text-slate-900 tabular-nums">{votacion.quorumMinimo}</strong> votos
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">
              {votacion.abierta ? 'Cierra' : 'Cerró'}: {formatFechaHora(votacion.fechaLimite)} hs
            </span>
          </div>
        </div>

        {!votacion.abierta && (
          <div
            className={`rounded-xl p-3.5 border text-sm flex items-start gap-2.5 ${
              votacion.alternativaGanadora
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {votacion.alternativaGanadora ? (
              <>
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="font-medium">
                  Ganó la alternativa del{' '}
                  <strong className="tabular-nums">
                    {formatFechaHora(votacion.alternativaGanadora.fecha)} hs
                  </strong>{' '}
                  — la actividad fue reprogramada.
                </p>
              </>
            ) : (
              <>
                <XCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="font-medium">
                  No se alcanzó el quórum mínimo — la actividad fue cancelada.
                </p>
              </>
            )}
          </div>
        )}

        <ul className="space-y-3">
          {votacion.alternativasDtos.map((alternativa: AlternativaDto) => {
            const esMiVoto = votacion.alternativaVotadaPorUsuario === alternativa.numeroAlternativa;
            const alcanzoQuorum = alternativa.cantidadVotos >= quorumObjetivo;
            const porcentajeQuorum = Math.min(
              100,
              Math.round((alternativa.cantidadVotos / quorumObjetivo) * 100),
            );

            return (
              <li
                key={alternativa.numeroAlternativa}
                className={`border rounded-xl p-3.5 space-y-2.5 transition-colors ${
                  esMiVoto
                    ? 'border-indigo-300 bg-indigo-50/60'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1.5 min-w-0">
                    <p className="font-semibold text-sm text-slate-900 tabular-nums">
                      {formatFechaHora(alternativa.fecha)} hs
                    </p>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {badgeParaClima(alternativa)}
                      {esMiVoto && (
                        <Badge variant="info">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          <span>Tu voto</span>
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {votacion.abierta && (
                      <Button
                        variant={esMiVoto ? 'primary' : 'secondary'}
                        size="sm"
                        disabled={busy || esMiVoto}
                        onClick={() => handleVotar(alternativa.numeroAlternativa)}
                      >
                        {esMiVoto ? 'Votado' : 'Votar'}
                      </Button>
                    )}
                    {votacion.abierta && esOrganizador && (
                      <Button
                        variant="danger"
                        size="sm"
                        aria-label={`Quitar alternativa del ${formatFechaHora(alternativa.fecha)}`}
                        disabled={busy}
                        onClick={() => handleEliminarAlternativa(alternativa.numeroAlternativa)}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                </div>

                {/* Progreso hacia el quórum */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600 tabular-nums">
                      {alternativa.cantidadVotos} / {votacion.quorumMinimo}{' '}
                      {votacion.quorumMinimo === 1 ? 'voto para quórum' : 'votos para quórum'}
                    </span>
                    <span
                      className={`font-semibold tabular-nums ${
                        alcanzoQuorum ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {alcanzoQuorum ? 'Quórum alcanzado' : `${porcentajeQuorum}%`}
                    </span>
                  </div>
                  <ProgressBar
                    label={`Progreso de votos hacia el quórum para ${formatFechaHora(alternativa.fecha)}`}
                    max={quorumObjetivo}
                    value={alternativa.cantidadVotos}
                    variant={alcanzoQuorum ? 'success' : 'primary'}
                    className="h-2"
                  />
                </div>
              </li>
            );
          })}
        </ul>

        {votacion.abierta && esOrganizador && (
          <div className="pt-4 border-t border-slate-100 space-y-2">
            <label htmlFor="voting-new-alternative" className="label-text mb-0">
              Proponer otra alternativa
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="voting-new-alternative"
                type="datetime-local"
                lang="es-AR"
                className="input-field"
                value={nuevaFechaAlternativa}
                onChange={(e) => setNuevaFechaAlternativa(e.target.value)}
              />
              <Button
                variant="secondary"
                disabled={busy || !nuevaFechaAlternativa}
                onClick={handleAgregarAlternativa}
                className="shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Agregar</span>
              </Button>
            </div>
          </div>
        )}

        {votacion.abierta && esOrganizador && (
          <div className="pt-2 flex justify-end">
            <Button variant="primary" size="sm" disabled={busy} onClick={handleCerrar}>
              Cerrar votación ahora
            </Button>
          </div>
        )}

        {!votacion.abierta && esOrganizador && (
          <div className="pt-2 flex flex-wrap justify-end gap-2.5">
            {permiteAbrirVotacion && (
              <Button
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setShowCreateForm(true);
                }}
              >
                Abrir nueva votación
              </Button>
            )}
            <Button variant="danger" size="sm" disabled={busy} onClick={handleEliminarVotacion}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Eliminar votación</span>
            </Button>
          </div>
        )}
      </CardBody>
    </Card>
  );
};
