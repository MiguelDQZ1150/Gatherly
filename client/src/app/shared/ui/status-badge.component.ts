import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TONE_STYLES, type Tone } from './tone';

/** Insignia de estado: `<app-status-badge tone="success">Activo</app-status-badge>`. */
@Component({
  selector: 'app-status-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-tone]': 'tone()' },
  template: `<ng-content />`,
  styles: [
    TONE_STYLES,
    `
      :host {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
        padding: 3px var(--space-2);
        border-radius: var(--radius-full);
        background: var(--tone-bg);
        color: var(--tone-fg);
        font-size: var(--text-xs);
        font-weight: var(--weight-semibold);
        line-height: 1.4;
        white-space: nowrap;
      }
      :host::before {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: currentColor;
        content: '';
      }
    `,
  ],
})
export class StatusBadgeComponent {
  readonly tone = input<Tone>('neutral');
}
