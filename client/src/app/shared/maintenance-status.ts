import type { Tone } from './ui/tone';

/** Estados de un trabajo de mantenimiento: el mismo nombre y color en Mantenimiento y en Mi apartamento. */
const STATES: Record<string, { label: string; tone: Tone }> = {
  reportada: { label: 'Sin asignar', tone: 'neutral' },
  en_revision: { label: 'Sin asignar', tone: 'neutral' },
  pendiente_informacion: { label: 'Pendiente', tone: 'warning' },
  pendiente: { label: 'Pendiente', tone: 'warning' },
  asignada: { label: 'Por iniciar', tone: 'info' },
  en_proceso: { label: 'En ejecución', tone: 'teal' },
  pendiente_verificacion: { label: 'Por verificar', tone: 'warning' },
  cerrada: { label: 'Cerrada', tone: 'success' },
};

export const maintenanceStateLabel = (state: string) => STATES[state]?.label ?? state;
export const maintenanceStateTone = (state: string): Tone => STATES[state]?.tone ?? 'neutral';

const LOG_TYPES: Record<string, string> = {
  diagnostico: 'Diagnóstico',
  actividad: 'Actividad',
  impedimento: 'Impedimento',
  resultado: 'Resultado',
};
export const maintenanceLogLabel = (type: string) => LOG_TYPES[type] ?? type;
