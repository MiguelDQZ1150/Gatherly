import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent, type IconName } from '../icon/icon.component';
import { TONE_STYLES, type Tone } from './tone';

/**
 * Tarjeta de acceso a una sección: icono, textos, cifra opcional y flecha.
 * Se aplica sobre un botón o enlace para conservar su comportamiento nativo:
 * `<button appNavCard icon="users" cardTitle="Usuarios" description="…" (click)="…">`.
 */
@Component({
  selector: 'button[appNavCard], a[appNavCard]',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'nav-card', '[attr.data-tone]': 'tone()', '[class.featured]': 'featured()' },
  template: `
    <span class="icon" aria-hidden="true"><app-icon [name]="icon()" [strokeWidth]="1.75" /></span>
    <span class="copy">
      @if (kicker()) {
        <small class="kicker">{{ kicker() }}</small>
      }
      <strong>{{ cardTitle() }}</strong>
      @if (description()) {
        <span class="description">{{ description() }}</span>
      }
    </span>
    @if (value() !== null) {
      <span class="metric"
        ><strong>{{ value() }}</strong>
        @if (valueLabel()) {
          <small>{{ valueLabel() }}</small>
        }
      </span>
    }
    <span class="arrow" aria-hidden="true"><app-icon name="arrow-right" /></span>
  `,
  styles: [
    TONE_STYLES,
    `
      :host {
        display: flex;
        align-items: center;
        gap: var(--space-4);
        width: 100%;
        min-height: 96px;
        padding: var(--space-5);
        border: 1px solid var(--color-border);
        border-radius: var(--radius-lg);
        background: var(--color-surface);
        box-shadow: var(--shadow-sm);
        color: inherit;
        font: inherit;
        text-align: left;
        text-decoration: none;
        cursor: pointer;
        transition:
          border-color var(--duration-fast) var(--ease),
          box-shadow var(--duration-fast) var(--ease),
          transform var(--duration-fast) var(--ease);
      }
      :host(:hover) {
        border-color: var(--color-brand-300);
        box-shadow: var(--shadow-md);
        transform: translateY(-1px);
      }
      :host(:focus-visible) {
        outline: 3px solid var(--color-brand-300);
        outline-offset: 2px;
      }
      .icon {
        display: grid;
        flex: none;
        place-items: center;
        width: 48px;
        height: 48px;
        border-radius: var(--radius-md);
        background: var(--tone-bg);
        color: var(--tone-fg);
        font-size: 1.4rem;
      }
      .copy {
        display: grid;
        flex: 1;
        gap: 2px;
        min-width: 0;
      }
      .kicker {
        color: var(--color-text-muted);
        font-size: var(--text-xs);
        font-weight: var(--weight-bold);
        letter-spacing: 0.1em;
        text-transform: uppercase;
      }
      .copy strong {
        color: var(--color-brand-900);
        font-size: var(--text-md);
        line-height: 1.3;
      }
      .description {
        color: var(--color-text-muted);
        font-size: var(--text-sm);
        line-height: 1.4;
      }
      .metric {
        display: grid;
        justify-items: end;
        line-height: 1.1;
      }
      .metric strong {
        color: var(--color-brand-900);
        font-size: var(--text-2xl);
      }
      .metric small {
        color: var(--color-text-muted);
        font-size: var(--text-xs);
      }
      .arrow {
        display: grid;
        flex: none;
        place-items: center;
        width: 34px;
        height: 34px;
        border-radius: 50%;
        background: var(--color-brand-50);
        color: var(--color-brand-700);
        font-size: 0.85rem;
        transition:
          background var(--duration-fast) var(--ease),
          color var(--duration-fast) var(--ease);
      }
      :host(:hover) .arrow {
        background: var(--color-brand-700);
        color: #fff;
      }
      /* Variante destacada: fondo de marca y texto blanco. */
      :host(.featured) {
        border-color: transparent;
        background: linear-gradient(110deg, var(--color-brand-900), var(--color-brand-700));
        color: #fff;
      }
      :host(.featured) .icon,
      :host(.featured) .arrow {
        background: #ffffff1f;
        color: #fff;
      }
      :host(.featured) .copy strong,
      :host(.featured) .kicker {
        color: #fff;
      }
      :host(.featured) .description {
        color: #dbe9ff;
      }
    `,
  ],
})
export class NavCardComponent {
  readonly icon = input.required<IconName>();
  readonly cardTitle = input.required<string>();
  readonly description = input('');
  readonly kicker = input('');
  readonly value = input<string | number | null>(null);
  readonly valueLabel = input('');
  readonly tone = input<Tone>('info');
  readonly featured = input(false);
}
