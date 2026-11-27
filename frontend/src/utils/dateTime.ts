// Conversión entre el formato que espera <input type="datetime-local">
// (YYYY-MM-DDTHH:mm) y los ISO LocalDateTime que devuelve/espera el backend.

export const ARGENTINA_TIMEZONE = 'America/Argentina/Buenos_Aires';

export function parseFechaArgentina(isoString: string): Date {
  const normalizado = isoString.replace(/(\.\d{3})\d+/, '$1');
  const tieneZona = /(?:Z|[+-]\d{2}:\d{2})$/i.test(normalizado);
  return new Date(tieneZona ? normalizado : `${normalizado}-03:00`);
}

export function toDatetimeLocalValue(isoString: string): string {
  // "2026-10-01T18:57:18.194" -> "2026-10-01T18:57"
  return isoString.slice(0, 16);
}

export function formatFechaHora(isoString: string): string {
  return parseFechaArgentina(isoString).toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: ARGENTINA_TIMEZONE,
  });
}

export function fromDatetimeLocalValue(value: string): string {
  // El input da "2026-10-01T18:57" (sin segundos); el backend espera
  // LocalDateTime, que acepta bien un ISO con o sin segundos.
  return value;
}
