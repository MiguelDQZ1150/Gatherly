import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { IconComponent } from '../icon/icon.component';

/** Paginación de tablas: «Mostrando 1–10 de 30» y botones Anterior / Siguiente. */
@Component({
  selector: 'app-pagination',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="summary">Mostrando {{ start() }}–{{ end() }} de {{ total() }}</span>
    <div class="controls">
      <button
        class="btn btn--secondary btn--sm"
        type="button"
        [disabled]="page() <= 1"
        (click)="pageChange.emit(page() - 1)"
      >
        <app-icon name="arrow-left" /> Anterior
      </button>
      <span
        >Página <strong>{{ page() }}</strong> de {{ pages() }}</span
      >
      <button
        class="btn btn--secondary btn--sm"
        type="button"
        [disabled]="page() >= pages()"
        (click)="pageChange.emit(page() + 1)"
      >
        Siguiente <app-icon name="arrow-right" />
      </button>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      padding: var(--space-4) var(--space-6);
      border-top: 1px solid var(--color-border);
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    .controls {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }
    strong {
      color: var(--color-brand-900);
    }
    @media (max-width: 640px) {
      :host {
        justify-content: center;
        padding: var(--space-4);
      }
    }
  `,
})
export class PaginationComponent {
  readonly page = input(1);
  readonly pageSize = input(10);
  readonly total = input(0);
  readonly pageChange = output<number>();
  protected readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  protected readonly start = computed(() => (this.total() ? (this.page() - 1) * this.pageSize() + 1 : 0));
  protected readonly end = computed(() => Math.min(this.page() * this.pageSize(), this.total()));
}
