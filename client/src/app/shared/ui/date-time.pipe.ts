import { Pipe, type PipeTransform } from '@angular/core';

const formatters = {
  datetime: new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' }),
  date: new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' }),
  time: new Intl.DateTimeFormat('es-CO', { timeStyle: 'short' }),
};

/**
 * Fecha en español de Colombia, igual en todas las vistas.
 * `{{ visita.solicitada_en | dateTime }}`, `{{ valor | dateTime: 'Sin programar' }}`, `{{ dia | dateTime: '—' : 'date' }}`.
 */
@Pipe({ name: 'dateTime', standalone: true })
export class DateTimePipe implements PipeTransform {
  transform(
    value: string | Date | null | undefined,
    fallback = '—',
    mode: keyof typeof formatters = 'datetime',
  ): string {
    if (!value) return fallback;
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? fallback : formatters[mode].format(date);
  }
}
