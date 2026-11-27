import type { TipoNotificacion } from './types';

export const TIPO_NOTIFICACION_LABEL: Record<TipoNotificacion, string> = {
  CLIMA_DESFAVORABLE: 'Alerta climática',
  RECORDATORIO_INICIO: 'Recordatorio',
  ACTIVIDAD_CANCELADA: 'Actividad cancelada',
  REPROGRAMACION: 'Reprogramación',
};
