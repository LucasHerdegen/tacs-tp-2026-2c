import React, { useCallback, useEffect, useState } from 'react';
import { Card, CardBody } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { ApiError } from '../../../lib/api';
import { useAuth } from '../../auth/authContext';
import type { UserId } from '../../auth/types';
import { formatFechaHora, toDatetimeLocalValue } from '../../../utils/dateTime';
import { votingApi } from '../votingApi';
import type { AlternativaDto, VotacionDto } from '../types';
import { VotingCreateForm } from './VotingCreateForm';

interface VotingSectionProps {
  actividadId: string;
  organizadorId: UserId;
  minimoParticipantes?: number;
  maximoParticipantes?: number;
  permiteAbrirVotacion?: boolean;
  onActivityChanged?: () => Promise<void> | void;
}

function badgeParaClima(cumple: boolean | null) {
  if (cumple === null) return <Badge variant="info">Sin reglas de clima</Badge>;
  return cumple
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
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'No pudimos eliminar la votación.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <Card>
        <CardBody>
          <p className="text-sm text-gray-500">Cargando votación…</p>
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
        <CardBody>
          <h2 className="text-xl font-bold text-gray-900 mb-2">🗳️ Votación</h2>
          <p className="text-sm text-gray-600 mb-4">
            {permiteAbrirVotacion
              ? 'No hay ninguna votación para esta actividad. Si el pronóstico empeora, la aplicación puede abrir una automáticamente — o el organizador puede abrirla manualmente.'
              : 'No se registraron votaciones para esta actividad.'}
          </p>
          {esOrganizador && permiteAbrirVotacion && (
            <Button
              variant="primary"
              onClick={() => {
                setError('');
                setShowCreateForm(true);
              }}
            >
              Abrir votación manualmente
            </Button>
          )}
        </CardBody>
      </Card>
    );
  }

  return (
    <Card>
      <CardBody>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-gray-900">🗳️ Votación</h2>
          <Badge variant={votacion.abierta ? 'warning' : 'info'}>
            {votacion.abierta ? 'Abierta' : 'Cerrada'}
          </Badge>
        </div>

        {error && (
          <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
            {error}
          </div>
        )}

        <div className="text-sm text-gray-600 mb-4 space-y-1">
          <p>Quórum mínimo: <strong>{votacion.quorumMinimo}</strong> votos</p>
          <p>
            {votacion.abierta ? 'Vence' : 'Venció'}:{' '}
            {formatFechaHora(votacion.fechaLimite)} hs
          </p>
        </div>

        {!votacion.abierta && (
          <div className={`rounded-lg p-4 mb-4 border ${votacion.alternativaGanadora ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
            {votacion.alternativaGanadora ? (
              <p className="text-green-800 font-medium">
                ✅ Ganó la alternativa del{' '}
                {formatFechaHora(votacion.alternativaGanadora.fecha)} hs
                — la actividad fue reprogramada.
              </p>
            ) : (
              <p className="text-red-800 font-medium">
                ❌ No se alcanzó el quórum mínimo — la actividad fue cancelada.
              </p>
            )}
          </div>
        )}

        <ul className="space-y-3">
          {votacion.alternativasDtos.map((alternativa: AlternativaDto) => {
            const esMiVoto = votacion.alternativaVotadaPorUsuario === alternativa.numeroAlternativa;
            return (
              <li
                key={alternativa.numeroAlternativa}
                className={`flex items-center justify-between gap-3 border rounded-lg p-3 ${
                  esMiVoto ? 'border-indigo-300 bg-indigo-50/60' : 'border-gray-200'
                }`}
              >
                <div>
                  <p className="font-medium text-gray-900">
                    {formatFechaHora(alternativa.fecha)} hs
                  </p>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    {badgeParaClima(alternativa.cumpleReglasClima)}
                    {esMiVoto && <Badge variant="info">Tu voto</Badge>}
                    <span className="text-xs text-gray-500">{alternativa.cantidadVotos} voto(s)</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {votacion.abierta && (
                    <Button
                      variant={esMiVoto ? 'primary' : 'secondary'}
                      className="text-xs px-3 py-1"
                      disabled={busy || esMiVoto}
                      onClick={() => handleVotar(alternativa.numeroAlternativa)}
                    >
                      {esMiVoto ? 'Votado' : 'Votar'}
                    </Button>
                  )}
                  {votacion.abierta && esOrganizador && (
                    <Button
                      variant="danger"
                      className="text-xs px-3 py-1"
                      disabled={busy}
                      onClick={() => handleEliminarAlternativa(alternativa.numeroAlternativa)}
                    >
                      Quitar
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        {votacion.abierta && esOrganizador && (
          <div className="mt-5 border-t border-gray-100 pt-4">
            <label className="label-text">Proponer otra alternativa</label>
            <div className="flex gap-2">
              <input
                type="datetime-local"
                lang="es-AR"
                className="input-field"
                value={nuevaFechaAlternativa}
                onChange={(e) => setNuevaFechaAlternativa(e.target.value)}
              />
              <Button variant="secondary" disabled={busy || !nuevaFechaAlternativa} onClick={handleAgregarAlternativa}>
                Agregar
              </Button>
            </div>
          </div>
        )}

        {votacion.abierta && esOrganizador && (
          <div className="mt-5 flex justify-end">
            <Button variant="primary" disabled={busy} onClick={handleCerrar}>
              Cerrar votación ahora
            </Button>
          </div>
        )}

        {!votacion.abierta && esOrganizador && (
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            {permiteAbrirVotacion && (
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setShowCreateForm(true);
                }}
              >
                Abrir nueva votación
              </Button>
            )}
            <Button variant="danger" disabled={busy} onClick={handleEliminarVotacion}>
              Eliminar votación
            </Button>
          </div>
        )}
      </CardBody>
    </Card>
  );
};
