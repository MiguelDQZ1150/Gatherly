import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { maintenanceLogLabel } from '../maintenance-status';
import { DateTimePipe } from './date-time.pipe';
import { PhotoGridComponent, type Photo } from './photo-grid.component';

export interface WorkLogEntry {
  id: string;
  tipo: string;
  registrada_en: string;
  descripcion: string;
  materiales?: string | null;
  fotos: Photo[];
}

/** Bitácora de un trabajo de mantenimiento, plegable: «Ver 3 actividades registradas». */
@Component({
  selector: 'app-work-log',
  standalone: true,
  imports: [DateTimePipe, PhotoGridComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (entries().length) {
      <details>
        <summary>
          {{
            summary() ||
              'Ver ' +
                entries().length +
                (entries().length === 1 ? ' actividad registrada' : ' actividades registradas')
          }}
        </summary>
        <ol>
          @for (entry of entries(); track entry.id) {
            <li>
              <div class="head">
                <strong>{{ label(entry.tipo) }}</strong
                ><time>{{ entry.registrada_en | dateTime }}</time>
              </div>
              <p>{{ entry.descripcion }}</p>
              @if (entry.materiales) {
                <small>Materiales: {{ entry.materiales }}</small>
              }
              <app-photo-grid [photos]="entry.fotos" alt="Evidencia fotográfica del avance" />
            </li>
          }
        </ol>
      </details>
    } @else {
      <span class="none">{{ emptyLabel() }}</span>
    }
  `,
  styles: `
    :host {
      display: block;
      font-size: var(--text-sm);
    }
    summary {
      color: var(--color-brand-700);
      font-weight: var(--weight-semibold);
      cursor: pointer;
    }
    ol {
      display: grid;
      gap: var(--space-3);
      margin: var(--space-3) 0 0;
      padding: 0 0 0 var(--space-4);
      border-left: 2px solid var(--color-brand-100);
      list-style: none;
    }
    li {
      display: grid;
      gap: var(--space-1);
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: var(--space-2);
    }
    strong {
      color: var(--color-brand-900);
    }
    time,
    small,
    .none {
      color: var(--color-text-muted);
      font-size: var(--text-xs);
    }
    p {
      margin: 0;
      color: var(--color-text-soft);
    }
  `,
})
export class WorkLogComponent {
  readonly entries = input<WorkLogEntry[]>([]);
  readonly summary = input('');
  readonly emptyLabel = input('Sin registros');
  protected label = maintenanceLogLabel;
}
