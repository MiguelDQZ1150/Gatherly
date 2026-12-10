import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { IconComponent, type IconName } from '../icon/icon.component';

/**
 * Campo de formulario. Se aplica sobre la etiqueta para que el control quede asociado sin ids:
 * `<label appField label="Nombre" hint="…" [error]="…"><input name="nombre" [(ngModel)]="…" /></label>`.
 * El estilo de los controles está en styles/components.css (`.field input`, `.field select`…).
 */
@Component({
  selector: 'label[appField]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'field', '[class.field--invalid]': '!!error()' },
  template: `
    <span class="field__label"
      >{{ label() }}
      @if (optional()) {
        <span class="field__optional">opcional</span>
      }
    </span>
    <ng-content />
    @if (error()) {
      <small class="field__error">{{ error() }}</small>
    } @else if (hint()) {
      <small class="field__hint">{{ hint() }}</small>
    }
  `,
})
export class FieldComponent {
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly error = input('');
  readonly optional = input(false);
}

/** Buscador con icono: `<app-search-field [(value)]="search" placeholder="Buscar…" />`. */
@Component({
  selector: 'app-search-field',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-icon name="search" />
    <input
      type="search"
      [attr.aria-label]="label() || placeholder()"
      [placeholder]="placeholder()"
      [value]="value()"
      (input)="value.set($any($event.target).value)"
    />
  `,
  styles: `
    :host {
      position: relative;
      display: block;
    }
    app-icon {
      position: absolute;
      top: 50%;
      left: var(--space-3);
      color: var(--color-text-muted);
      transform: translateY(-50%);
      pointer-events: none;
    }
    input {
      width: 100%;
      min-height: var(--control-height);
      padding: var(--space-2) var(--space-3) var(--space-2) 2.4rem;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      color: var(--color-text);
      font: inherit;
      font-size: var(--text-base);
    }
    input:focus {
      border-color: var(--color-brand-400);
      outline: none;
      box-shadow: 0 0 0 3px #2b8aed29;
    }
  `,
})
export class SearchFieldComponent {
  readonly value = model('');
  readonly placeholder = input('Buscar…');
  readonly label = input('');
}

export interface TabItem {
  key: string;
  label: string;
  icon?: IconName;
  count?: number | null;
}

/** Pestañas segmentadas; en móvil se desplazan en horizontal. */
@Component({
  selector: 'app-tabs',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="list" role="tablist" [attr.aria-label]="label()">
      @for (item of items(); track item.key) {
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="item.key === selected()"
          [class.selected]="item.key === selected()"
          (click)="select(item.key)"
        >
          @if (item.icon) {
            <app-icon [name]="item.icon" />
          }
          <span>{{ item.label }}</span>
          @if (item.count !== undefined && item.count !== null) {
            <small>{{ item.count }}</small>
          }
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .list {
      display: flex;
      gap: var(--space-1);
      overflow-x: auto;
      padding: var(--space-1);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-lg);
      background: var(--color-surface);
      box-shadow: var(--shadow-sm);
      scrollbar-width: none;
    }
    .list::-webkit-scrollbar {
      display: none;
    }
    button {
      display: inline-flex;
      flex: none;
      align-items: center;
      gap: var(--space-2);
      min-height: 40px;
      padding: 0 var(--space-4);
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--color-text-soft);
      font: inherit;
      font-size: var(--text-sm);
      font-weight: var(--weight-semibold);
      white-space: nowrap;
      cursor: pointer;
      transition:
        background var(--duration-fast) var(--ease),
        color var(--duration-fast) var(--ease);
    }
    button:hover:not(.selected) {
      background: var(--color-surface-alt);
      color: var(--color-brand-900);
    }
    button.selected {
      background: var(--color-brand-50);
      color: var(--color-brand-700);
    }
    small {
      min-width: 1.4rem;
      padding: 0 var(--space-1);
      border-radius: var(--radius-full);
      background: var(--color-brand-100);
      color: var(--color-brand-800);
      font-size: var(--text-xs);
      text-align: center;
    }
  `,
})
export class TabsComponent {
  readonly items = input.required<TabItem[]>();
  readonly selected = input<string>('');
  readonly label = input('Secciones');
  readonly selectedChange = output<string>();
  protected select(key: string) {
    if (key !== this.selected()) this.selectedChange.emit(key);
  }
}
