import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { BrandComponent } from '../brand/brand.component';
import { IconComponent } from '../icon/icon.component';
import { AvatarComponent } from './avatar.component';

/** Barra superior de los paneles de inicio: logo, notificaciones, perfil y salir. */
@Component({
  selector: 'app-app-bar',
  standalone: true,
  imports: [BrandComponent, IconComponent, AvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="inner">
      <a class="brand" href="/" aria-label="Gatherly, inicio"><app-brand [size]="34" /></a>
      <div class="actions">
        <button class="icon-button" type="button" aria-label="Notificaciones" (click)="notifications.emit()">
          <app-icon name="bell" />
          @if (unread() > 0) {
            <span class="dot" aria-hidden="true"></span>
          }
        </button>
        <button class="profile" type="button" aria-label="Abrir mi perfil" (click)="profile.emit()">
          <app-avatar [name]="name()" [size]="36" />
          <span class="profile__copy"
            ><strong>{{ name() }}</strong
            ><small>{{ roleLabel() }}</small></span
          >
        </button>
        @if (showSignOut()) {
          <button class="btn btn--ghost btn--sm signout" type="button" (click)="signOut.emit()">
            <app-icon name="log-out" /><span>Salir</span>
          </button>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      position: sticky;
      top: 0;
      z-index: 20;
      border-bottom: 1px solid var(--color-border);
      background: #ffffffeb;
      backdrop-filter: blur(12px);
    }
    .inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-4);
      width: min(100% - 2 * var(--page-gutter), var(--content-max));
      min-height: 68px;
      margin-inline: auto;
    }
    .brand {
      display: inline-flex;
      text-decoration: none;
    }
    .actions {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }
    .icon-button {
      position: relative;
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-full);
      background: var(--color-surface);
      color: var(--color-brand-900);
      font-size: 1.1rem;
      cursor: pointer;
    }
    .icon-button:hover {
      border-color: var(--color-brand-300);
      background: var(--color-brand-50);
    }
    .dot {
      position: absolute;
      top: 8px;
      right: 9px;
      width: 8px;
      height: 8px;
      border: 2px solid #fff;
      border-radius: 50%;
      background: var(--color-accent);
      box-sizing: content-box;
    }
    .profile {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      padding: 2px var(--space-3) 2px 2px;
      border: 1px solid transparent;
      border-radius: var(--radius-full);
      background: transparent;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .profile:hover {
      border-color: var(--color-border);
      background: var(--color-surface-alt);
    }
    .profile__copy {
      display: grid;
      line-height: 1.2;
    }
    .profile__copy strong {
      color: var(--color-brand-900);
      font-size: var(--text-sm);
    }
    .profile__copy small {
      color: var(--color-text-muted);
      font-size: var(--text-xs);
    }
    @media (max-width: 640px) {
      .inner {
        min-height: 60px;
      }
      .profile {
        padding-right: 2px;
      }
      .profile__copy,
      .signout span {
        display: none;
      }
    }
  `,
})
export class AppBarComponent {
  readonly name = input.required<string>();
  readonly roleLabel = input('');
  readonly unread = input(0);
  readonly showSignOut = input(true);
  readonly notifications = output<void>();
  readonly profile = output<void>();
  readonly signOut = output<void>();
}
