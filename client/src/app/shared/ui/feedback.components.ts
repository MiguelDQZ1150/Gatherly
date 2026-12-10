import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { IconComponent, type IconName } from "../icon/icon.component";
import { TONE_STYLES, type Tone } from "./tone";

/**
 * Aviso en línea. Los errores se anuncian de inmediato (role="alert");
 * el resto, con cortesía (role="status").
 */
@Component({
  selector: "app-alert",
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "[attr.data-tone]": "tone()", "[attr.role]": "tone() === 'danger' ? 'alert' : 'status'" },
  template: `<app-icon [name]="iconName()" />
    <div class="text"><ng-content /></div>
    <ng-content select="[alertAction]" />`,
  styles: [
    TONE_STYLES,
    `
      :host {
        display: flex;
        align-items: flex-start;
        gap: var(--space-2);
        padding: var(--space-3) var(--space-4);
        border: 1px solid color-mix(in srgb, var(--tone-fg) 22%, transparent);
        border-radius: var(--radius-md);
        background: var(--tone-bg);
        color: var(--tone-fg);
        font-size: var(--text-sm);
        line-height: 1.45;
      }
      app-icon {
        margin-top: 1px;
        font-size: 1rem;
      }
      .text {
        flex: 1;
      }
    `,
  ],
})
export class AlertComponent {
  readonly tone = input<Tone>("info");
  protected readonly iconName = computed<IconName>(() =>
    this.tone() === "success"
      ? "circle-check"
      : this.tone() === "danger" || this.tone() === "warning"
        ? "alert"
        : "bell",
  );
}

/** Estado vacío de una lista: icono, título y explicación. Acciones dentro como contenido. */
@Component({
  selector: "app-empty-state",
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="icon" aria-hidden="true"><app-icon [name]="icon()" [strokeWidth]="1.75" /></span>
    <strong>{{ title() }}</strong>
    <div class="text"><ng-content /></div>
  `,
  styles: `
    :host {
      display: grid;
      justify-items: center;
      gap: var(--space-2);
      padding: var(--space-8) var(--space-4);
      border: 1px dashed var(--color-border-strong);
      border-radius: var(--radius-lg);
      background: var(--color-surface-alt);
      color: var(--color-text-muted);
      font-size: var(--text-sm);
      text-align: center;
    }
    .icon {
      display: grid;
      place-items: center;
      width: 48px;
      height: 48px;
      margin-bottom: var(--space-1);
      border-radius: 50%;
      background: var(--color-brand-50);
      color: var(--color-brand-700);
      font-size: 1.35rem;
    }
    strong {
      color: var(--color-brand-900);
      font-size: var(--text-base);
    }
    .text:empty {
      display: none;
    }
    .text {
      max-width: 34rem;
    }
  `,
})
export class EmptyStateComponent {
  readonly icon = input<IconName>("list");
  readonly title = input.required<string>();
}

/** Indicador de carga con texto, anunciado a lectores de pantalla. */
@Component({
  selector: "app-loading",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: "status" },
  template: `<span class="spinner" aria-hidden="true"></span><span><ng-content /></span>`,
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--space-3);
      padding: var(--space-8) var(--space-4);
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    .spinner {
      width: 20px;
      height: 20px;
      border: 2px solid var(--color-brand-100);
      border-top-color: var(--color-brand-500);
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin {
      to {
        transform: rotate(360deg);
      }
    }
  `,
})
export class LoadingComponent {}

/** Mensaje flotante breve en la parte inferior de la pantalla. */
@Component({
  selector: "app-toast",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: "status", "aria-live": "polite", "[class.visible]": "!!message()" },
  template: `{{ message() }}`,
  styles: `
    :host {
      position: fixed;
      left: 50%;
      bottom: calc(var(--bottom-nav-space, 0px) + var(--space-6));
      z-index: 60;
      max-width: min(90vw, 28rem);
      padding: var(--space-3) var(--space-5);
      border-radius: var(--radius-full);
      background: var(--color-ink);
      color: #fff;
      font-size: var(--text-sm);
      box-shadow: var(--shadow-lg);
      opacity: 0;
      pointer-events: none;
      transform: translate(-50%, 8px);
      transition:
        opacity var(--duration-base) var(--ease),
        transform var(--duration-base) var(--ease);
    }
    :host(.visible) {
      opacity: 1;
      transform: translate(-50%, 0);
    }
  `,
})
export class ToastComponent {
  readonly message = input("");
}
