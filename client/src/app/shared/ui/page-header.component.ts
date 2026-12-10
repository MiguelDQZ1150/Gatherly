import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { BrandComponent } from '../brand/brand.component';
import { IconComponent, type IconName } from '../icon/icon.component';

/** Nombre visible de cada rol, para el chip de la barra superior. */
export const ROLE_LABELS: Record<string, string> = {
  administrador: 'Administración',
  portero: 'Portería',
  residente: 'Residente',
  mantenimiento: 'Mantenimiento',
};

/**
 * Cabecera estándar de las vistas internas: barra oscura (volver, logo, rol)
 * y banda con antetítulo, título, descripción e icono o acciones.
 *
 * Acciones a la derecha del título: `<button headerActions class="btn btn--light">`.
 * Contenido que monta sobre el borde inferior (pestañas): `<nav headerBelow>`.
 */
@Component({
  selector: 'app-page-header',
  standalone: true,
  imports: [BrandComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="bar">
      <div class="inner bar__inner">
        <button
          class="bar__back"
          type="button"
          [disabled]="backDisabled()"
          [attr.aria-label]="backLabel()"
          (click)="back.emit()"
        >
          <app-icon name="arrow-left" /><span>{{ backLabel() }}</span>
        </button>
        <a class="bar__brand" href="/" aria-label="Gatherly, inicio"><app-brand tone="dark" [size]="30" /></a>
        <div class="bar__end">
          @if (role(); as r) {
            <span class="bar__chip">{{ roleLabel(r) }}</span>
          }
        </div>
      </div>
    </div>
    <section class="hero">
      <div class="inner hero__inner">
        <div class="hero__copy">
          @if (eyebrow()) {
            <p class="hero__eyebrow">{{ eyebrow() }}</p>
          }
          <h1>{{ title() }}</h1>
          @if (description()) {
            <p class="hero__description">{{ description() }}</p>
          }
        </div>
        <div class="hero__aside">
          <ng-content select="[headerActions]" />
          @if (icon(); as name) {
            <span class="hero__icon" aria-hidden="true"><app-icon [name]="name" [strokeWidth]="1.6" /></span>
          }
        </div>
      </div>
    </section>
    <div class="inner below"><ng-content select="[headerBelow]" /></div>
  `,
  styles: `
    :host {
      display: block;
    }
    .inner {
      width: min(100% - 2 * var(--page-gutter), var(--content-max));
      margin-inline: auto;
    }
    .bar {
      background: var(--color-ink);
      color: #fff;
    }
    .bar__inner {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: var(--space-4);
      min-height: 68px;
    }
    .bar__back {
      justify-self: start;
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      min-height: 40px;
      padding: 0 var(--space-3) 0 var(--space-2);
      margin-left: calc(-1 * var(--space-2));
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--color-brand-100);
      font: inherit;
      font-size: var(--text-sm);
      font-weight: var(--weight-semibold);
      cursor: pointer;
      transition:
        background var(--duration-fast) var(--ease),
        color var(--duration-fast) var(--ease);
    }
    .bar__back:hover:not(:disabled) {
      background: #ffffff14;
      color: #fff;
    }
    .bar__back:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .bar__brand {
      display: inline-flex;
      text-decoration: none;
    }
    .bar__end {
      justify-self: end;
    }
    .bar__chip {
      display: inline-flex;
      padding: var(--space-1) var(--space-3);
      border: 1px solid #ffffff38;
      border-radius: var(--radius-full);
      color: var(--color-brand-100);
      font-size: var(--text-xs);
      font-weight: var(--weight-semibold);
    }
    .hero {
      position: relative;
      overflow: hidden;
      background: linear-gradient(110deg, var(--color-brand-900), var(--color-brand-700));
      color: #fff;
    }
    .hero::after {
      position: absolute;
      right: -9rem;
      bottom: -13rem;
      width: 30rem;
      height: 22rem;
      border: 2rem solid #2b8aed40;
      border-radius: 50%;
      content: '';
      pointer-events: none;
    }
    .hero__inner {
      position: relative;
      z-index: 1;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-6);
      min-height: 176px;
      padding-block: var(--space-8);
    }
    .hero__copy {
      max-width: 46rem;
    }
    .hero__eyebrow {
      margin: 0 0 var(--space-2);
      color: var(--color-brand-100);
      font-size: var(--text-xs);
      font-weight: var(--weight-bold);
      letter-spacing: 0.14em;
      text-transform: uppercase;
    }
    h1 {
      margin: 0;
      font-size: clamp(1.9rem, 4vw, 2.75rem);
      line-height: 1.1;
      letter-spacing: -0.035em;
    }
    .hero__description {
      margin: var(--space-3) 0 0;
      color: #e0edff;
      font-size: var(--text-base);
      line-height: 1.5;
    }
    .hero__aside {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: var(--space-2);
    }
    .hero__icon {
      display: grid;
      place-items: center;
      width: 88px;
      height: 88px;
      border: 1px solid #ffffff3d;
      border-radius: var(--radius-xl);
      background: #ffffff14;
      font-size: 2.75rem;
    }
    .below:empty {
      display: none;
    }
    .below {
      position: relative;
      z-index: 2;
      margin-top: calc(-1 * var(--space-6));
    }
    @media (max-width: 640px) {
      .bar__inner {
        min-height: 60px;
      }
      .bar__back span {
        display: none;
      }
      .bar__chip {
        display: none;
      }
      .hero__inner {
        flex-direction: column;
        align-items: flex-start;
        min-height: 0;
        padding-block: var(--space-6);
      }
      .hero__icon {
        display: none;
      }
      .hero__aside {
        justify-content: flex-start;
      }
    }
  `,
})
export class PageHeaderComponent {
  readonly title = input.required<string>();
  readonly eyebrow = input('');
  readonly description = input('');
  readonly icon = input<IconName | null>(null);
  readonly backLabel = input('Volver al inicio');
  readonly backDisabled = input(false);
  /** Rol de quien navega (clave de la base de datos o texto libre). */
  readonly role = input<string | null>(null);
  readonly back = output<void>();

  protected roleLabel(role: string): string {
    return ROLE_LABELS[role] ?? role;
  }
}
