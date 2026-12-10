import { Component, inject, output, signal } from '@angular/core';
import { UI } from '../../shared/ui';
import { HousingService } from './housing.service';

interface HousingRow { torre: string; apartamento: string }

@Component({
  selector: 'app-housing-import',
  imports: [...UI],
  templateUrl: './housing-import.component.html',
})
export class HousingImportComponent {
  readonly back = output<void>();
  readonly housing = inject(HousingService);
  readonly rows = signal<HousingRow[]>([]);
  readonly busy = signal(false);
  readonly message = signal('');

  async selectFile(input: HTMLInputElement) {
    this.rows.set([]);
    this.message.set('');
    const file = input.files?.[0];
    if (!file) return;
    this.busy.set(true);
    try {
      if (!/\.xlsx$/i.test(file.name)) throw new Error('Selecciona un archivo Excel (.xlsx).');
      if (file.size > 5 * 1024 * 1024) throw new Error('El archivo supera los 5 MB.');
      const { default: read } = await import('read-excel-file');
      const sheet = await read(file, { sheet: 'Viviendas' }).catch(() => {
        throw new Error('No se pudo leer la hoja Viviendas. Utiliza la plantilla descargable.');
      });
      const [header, ...data] = sheet;
      if (header?.length !== 2 || (header[0] !== 'Nombre de torre' && header[0] !== 'Código de torre') || header[1] !== 'Código de apartamento') {
        throw new Error('Conserva los dos encabezados originales de la plantilla.');
      }
      const rows: HousingRow[] = [];
      data.forEach((row, i) => {
        if (row.every(value => value == null || value === '')) return;
        const [torre, apartamento] = row.map(value =>
          typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');
        if (!torre || !apartamento || row.slice(2).some(value => value != null && value !== '')) {
          throw new Error('Revisa la fila ' + (i + 2) + '. Escribe el nombre de la torre y el código del apartamento.');
        }
        rows.push({ torre, apartamento });
      });
      if (!rows.length || rows.length > 5000) throw new Error('Incluye entre 1 y 5000 filas en la hoja Viviendas.');
      this.rows.set(rows);
    } catch (error) {
      this.message.set(error instanceof Error ? error.message : 'No se pudo leer el archivo.');
      input.value = '';
    } finally { this.busy.set(false); }
  }

  async save(input: HTMLInputElement) {
    if (this.busy() || !this.rows().length) return;
    this.busy.set(true);
    this.message.set('');
    try {
      const result = await this.housing.importRows(this.rows());
      this.message.set('Torres creadas: ' + result.torres + '. Apartamentos creados: ' +
        result.apartamentos + '. Filas duplicadas o existentes: ' + result.omitidos + '.');
      this.rows.set([]);
      input.value = '';
    } catch {
      this.message.set('No se pudo confirmar la importación. Puedes reintentar sin duplicar viviendas.');
    } finally { this.busy.set(false); }
  }
}
