import { ChangeDetectionStrategy, Component, input } from "@angular/core";

let nextId = 0;

/**
 * Tarjeta de sección: encabezado (número de paso, título, descripción y acciones) y contenido.
 * Acciones del encabezado: `<button panelActions class="btn btn--secondary btn--sm">`.
 * Con `flush`, el contenido llega a los bordes (tablas y listas).
 */
@Component({
  selector: "app-panel",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: "region", "[attr.aria-labelledby]": "title() ? headingId : null", "[class.flush]": "flush()" },
  template: `
    @if (title()) {
      <header class="head">
        @if (step()) {
          <span class="step" aria-hidden="true">{{ step() }}</span>
        }
        <div class="head__copy">
          @if (eyebrow()) {
            <p class="eyebrow">{{ eyebrow() }}</p>
          }
          <h2 [id]="headingId">{{ title() }}</h2>
          @if (description()) {
            <p class="description">{{ description() }}</p>
          }
        </div>
        <div class="head__actions"><ng-content select="[panelActions]" /></div>
      </header>
    }
    <div class="body"><ng-content /></div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-lg);
      background: var(--color-surface);
      box-shadow: var(--shadow-sm);
    }
    .head {
      display: flex;
      align-items: flex-start;
      gap: var(--space-3);
      padding: var(--space-5) var(--space-6) 0;
    }
    .step {
      display: grid;
      flex: none;
      place-items: center;
      width: 32px;
      height: 32px;
      border-radius: var(--radius-md);
      background: var(--color-brand-50);
      color: var(--color-brand-700);
      font-size: var(--text-xs);
      font-weight: var(--weight-bold);
    }
    .head__copy {
      flex: 1;
      min-width: 0;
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
      font-size: var(--text-lg);
      line-height: 1.25;
      letter-spacing: -0.015em;
    }
    .description {
      margin: var(--space-1) 0 0;
      color: var(--color-text-muted);
      font-size: var(--text-sm);
      line-height: 1.45;
    }
    .head__actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .head__actions:empty {
      display: none;
    }
    .body {
      padding: var(--space-5) var(--space-6) var(--space-6);
    }
    :host(.flush) .body {
      padding: var(--space-4) 0 0;
    }
    @media (max-width: 640px) {
      .head {
        flex-wrap: wrap;
        padding: var(--space-4) var(--space-4) 0;
      }
      .body {
        padding: var(--space-4);
      }
    }
  `,
})
export class PanelComponent {
  readonly title = input("");
  readonly eyebrow = input("");
  readonly description = input("");
  readonly step = input("");
  readonly flush = input(false);
  protected readonly headingId = `panel-title-${++nextId}`;
}
