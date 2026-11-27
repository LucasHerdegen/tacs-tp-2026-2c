import type { BadgeVariant } from '../../components/ui/Badge';
import type { TipoActividad, TipoEstadoActividad } from './types';

export const ESTADO_BADGE: Record<TipoEstadoActividad, { variant: BadgeVariant; label: string }> = {
  PROPUESTA: { variant: 'warning', label: 'Propuesta' },
  CONFIRMADA: { variant: 'success', label: 'Confirmada' },
  REPROGRAMADA: { variant: 'purple', label: 'Reprogramada' },
  CANCELADA: { variant: 'error', label: 'Cancelada' },
  FINALIZADA: { variant: 'neutral', label: 'Finalizada' },
};

export const TIPO_ACTIVIDAD_LABEL: Record<TipoActividad, string> = {
  AIRE_LIBRE: 'Aire libre',
  TECHADA: 'Techada',
  MIXTA: 'Mixta',
};
