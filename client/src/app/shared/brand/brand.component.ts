import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Logo de Gatherly para barras y cabeceras: el símbolo (9 KB) y el nombre en texto.
 * El nombre es texto real, así que se lee en fondos claros y oscuros
 * (el PNG original tiene el nombre en azul marino y desaparecía sobre las barras oscuras).
 */
@Component({
  selector: 'app-brand',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.on-dark]': 'tone() === "dark"', '[style.--brand-size.px]': 'size()' },
  styles: [
    `
      :host {
        --brand-size: 32px;
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        color: var(--color-ink);
        line-height: 1;
      }
      :host(.on-dark) {
        color: #fff;
      }
      img {
        display: block;
        width: calc(var(--brand-size) * 1.15);
        height: var(--brand-size);
        object-fit: contain;
      }
      span {
        font-size: calc(var(--brand-size) * 0.62);
        font-weight: 700;
        letter-spacing: -0.03em;
      }
    `,
  ],
  template: `<img src="/images/logo-mark.webp" alt="" width="128" height="111" /><span>Gatherly</span>`,
})
export class BrandComponent {
  readonly tone = input<'light' | 'dark'>('light');
  readonly size = input(32);
}
