import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  CloudSun,
  Home as HomeIcon,
  MapPin,
  Trees,
  Users,
} from 'lucide-react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardFooter } from '../../../components/ui/Card';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { formatFechaHora } from '../../../utils/dateTime';
import { ESTADO_BADGE, TIPO_ACTIVIDAD_LABEL } from '../activityLabels';
import type { Actividad, TipoActividad } from '../types';

function renderTipoIcon(tipo: TipoActividad) {
  switch (tipo) {
    case 'AIRE_LIBRE':
      return <Trees className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />;
    case 'TECHADA':
      return <HomeIcon className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />;
    case 'MIXTA':
      return <CloudSun className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />;
  }
}

interface ActivityCardProps {
  actividad: Actividad;
}

export const ActivityCard: React.FC<ActivityCardProps> = ({ actividad }) => {
  const navigate = useNavigate();
  const estadoBadge = ESTADO_BADGE[actividad.estadoActividad];
  const inscriptos = actividad.participantes.length;
  const max = actividad.maximoParticipantes;
  const isFull = max > 0 && inscriptos >= max;

  return (
    <Card className="flex flex-col hover:border-indigo-200 hover:shadow-md transition-all duration-200">
      <CardBody className="flex-grow flex flex-col">
        <div className="flex justify-between items-start gap-3 mb-3">
          <h3 className="text-lg font-bold text-slate-900 line-clamp-1" title={actividad.titulo}>
            {actividad.titulo}
          </h3>
          <Badge variant={estadoBadge.variant} className="shrink-0">
            {estadoBadge.label}
          </Badge>
        </div>

        <p className="text-sm text-slate-600 mb-4 line-clamp-2 min-h-[2.5rem]">
          {actividad.descripcion || 'Sin descripción adicional.'}
        </p>

        <div className="text-sm text-slate-600 space-y-2 mt-auto">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{actividad.ubicacion.ciudad}</span>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">{formatFechaHora(actividad.fecha)} hs</span>
          </div>
          <div className="flex items-center gap-2">
            {renderTipoIcon(actividad.tipoActividad)}
            <span>{TIPO_ACTIVIDAD_LABEL[actividad.tipoActividad] ?? actividad.tipoActividad}</span>
          </div>
        </div>
      </CardBody>

      <CardFooter className="space-y-2.5 mt-auto">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 tabular-nums">
              <Users className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span>
                {inscriptos} / {max} participantes
              </span>
            </div>
            <ProgressBar
              label={`Ocupación de ${actividad.titulo}`}
              max={max}
              value={inscriptos}
              variant={
                actividad.estadoActividad === 'CANCELADA'
                  ? 'neutral'
                  : isFull
                    ? 'error'
                    : 'primary'
              }
              className="h-1.5"
            />
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/activities/${actividad.id}`)}
            className="shrink-0"
          >
            <span>Ver detalles</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
};
