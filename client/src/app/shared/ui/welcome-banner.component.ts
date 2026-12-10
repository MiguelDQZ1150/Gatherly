import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Banda de bienvenida de los paneles de inicio, con la ilustración de edificios. */
@Component({
  selector: 'app-welcome-banner',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="copy">
      @if (kicker()) {
        <p class="kicker"><span></span>{{ kicker() }}</p>
      }
      <h1>{{ title() }}</h1>
      @if (description()) {
        <p class="description">{{ description() }}</p>
      }
      <ng-content />
    </div>
    <div class="art" aria-hidden="true">
      <span class="sun"></span>
      <span class="building back"><i></i><i></i><i></i><i></i><i></i><i></i></span>
      <span class="building front"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>
      <span class="hill"></span>
    </div>
  `,
  styles: `
    :host {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-between;
      overflow: hidden;
      min-height: 190px;
      padding: var(--space-8);
      border-radius: var(--radius-xl);
      background: linear-gradient(110deg, var(--color-brand-900), var(--color-brand-700));
      color: #fff;
      box-shadow: var(--shadow-md);
    }
    :host::after {
      position: absolute;
      right: -8rem;
      bottom: -12rem;
      width: 28rem;
      height: 20rem;
      border: 2rem solid #2b8aed33;
      border-radius: 50%;
      content: '';
    }
    .copy {
      position: relative;
      z-index: 1;
      max-width: 36rem;
    }
    .kicker {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin: 0 0 var(--space-2);
      color: var(--color-brand-100);
      font-size: var(--text-xs);
      font-weight: var(--weight-bold);
      letter-spacing: 0.14em;
      text-transform: uppercase;
    }
    .kicker span {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--color-accent);
      box-shadow: 0 0 0 4px #36c68e33;
    }
    h1 {
      margin: 0;
      font-size: clamp(1.75rem, 4vw, 2.5rem);
      line-height: 1.1;
      letter-spacing: -0.035em;
    }
    .description {
      margin: var(--space-2) 0 0;
      color: #e0edff;
      line-height: 1.5;
    }
    .art {
      position: relative;
      z-index: 1;
      width: 200px;
      height: 150px;
      margin: calc(-1 * var(--space-8)) calc(-1 * var(--space-8)) calc(-1 * var(--space-8)) 0;
      align-self: flex-end;
    }
    .sun {
      position: absolute;
      top: 24px;
      right: 54px;
      width: 38px;
      height: 38px;
      border-radius: 50%;
      background: #62a6f3aa;
    }
    .building {
      position: absolute;
      bottom: 18px;
      display: grid;
      grid-template-columns: repeat(2, 9px);
      gap: 10px 12px;
      padding: 14px;
      border: 1px solid #ffffff40;
      border-radius: 6px 6px 0 0;
      background: #ffffff1f;
    }
    .building i {
      width: 9px;
      height: 11px;
      border-radius: 2px;
      background: #ffffffd0;
    }
    .back {
      right: 96px;
      height: 70px;
    }
    .front {
      right: 28px;
      height: 110px;
    }
    .hill {
      position: absolute;
      right: -30px;
      bottom: -30px;
      width: 260px;
      height: 64px;
      border-radius: 50% 50% 0 0;
      background: linear-gradient(90deg, var(--color-teal), var(--color-accent));
    }
    @media (max-width: 640px) {
      :host {
        min-height: 0;
        padding: var(--space-6);
      }
      .art {
        display: none;
      }
    }
  `,
})
export class WelcomeBannerComponent {
  readonly kicker = input('');
  readonly title = input.required<string>();
  readonly description = input('');
}
