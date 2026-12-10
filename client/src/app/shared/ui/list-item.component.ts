import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { AvatarComponent } from './avatar.component';

/**
 * Fila de una lista (visitas, paquetes, solicitudes): avatar, título, datos y estado a la derecha.
 * Estado o cifra a la derecha: `<app-status-badge itemEnd>`. Botones y formularios en línea: contenido normal.
 */
@Component({
  selector: 'app-list-item',
  standalone: true,
  imports: [AvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="row">
      @if (avatar()) {
        <app-avatar [name]="avatar()" [size]="40" tone="soft" />
      }
      <div class="copy">
        <strong>{{ title() }}</strong>
        @if (subtitle()) {
          <span>{{ subtitle() }}</span>
        }
        @if (meta()) {
          <small>{{ meta() }}</small>
        }
      </div>
      <div class="end"><ng-content select="[itemEnd]" /></div>
    </div>
    <div class="extra"><ng-content /></div>
  `,
  styles: `
    :host {
      display: block;
      padding: var(--space-4) 0;
      border-bottom: 1px solid var(--color-border);
    }
    :host(:last-child) {
      border-bottom: 0;
    }
    .row {
      display: flex;
      align-items: flex-start;
      gap: var(--space-3);
    }
    .copy {
      display: grid;
      flex: 1;
      gap: 2px;
      min-width: 0;
    }
    strong {
      color: var(--color-brand-900);
      font-size: var(--text-base);
      overflow-wrap: anywhere;
    }
    span {
      color: var(--color-text-soft);
      font-size: var(--text-sm);
    }
    small {
      color: var(--color-text-muted);
      font-size: var(--text-xs);
    }
    .end {
      display: flex;
      flex: none;
      flex-direction: column;
      align-items: flex-end;
      gap: var(--space-1);
    }
    .end:empty {
      display: none;
    }
    .extra:empty {
      display: none;
    }
    .extra {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--space-2);
      margin-top: var(--space-3);
    }
    .extra > form,
    .extra > .inline-form {
      flex-basis: 100%;
    }
  `,
})
export class ListItemComponent {
  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly meta = input('');
  /** Nombre del que se sacan las iniciales; vacío para no mostrar avatar. */
  readonly avatar = input('');
}
