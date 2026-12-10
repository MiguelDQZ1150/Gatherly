import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Título de un bloque fuera de tarjeta: antetítulo, título y descripción, con acciones a la derecha. */
@Component({
  selector: 'app-section-title',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="copy">
      @if (eyebrow()) {
        <p class="eyebrow">{{ eyebrow() }}</p>
      }
      <h2>{{ title() }}</h2>
      @if (description()) {
        <p class="description">{{ description() }}</p>
      }
    </div>
    <div class="actions"><ng-content /></div>
  `,
  styles: `
    :host {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: var(--space-4);
      margin-bottom: var(--space-4);
    }
    .eyebrow {
      margin: 0 0 var(--space-1);
      color: var(--color-brand-500);
      font-size: var(--text-xs);
      font-weight: var(--weight-bold);
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }
    h2 {
      margin: 0;
      color: var(--color-brand-900);
      font-size: var(--text-xl);
      letter-spacing: -0.02em;
    }
    .description {
      margin: var(--space-1) 0 0;
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    .actions:empty {
      display: none;
    }
  `,
})
export class SectionTitleComponent {
  readonly title = input.required<string>();
  readonly eyebrow = input('');
  readonly description = input('');
}
