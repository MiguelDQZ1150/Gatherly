import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { IconComponent, type IconName } from "../icon/icon.component";
import { TONE_STYLES, type Tone } from "./tone";

/** Cifra resumida con icono y etiqueta (por ejemplo, «Por iniciar · 20»). */
@Component({
  selector: "app-stat-card",
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "[attr.data-tone]": "tone()" },
  template: `
    <span class="icon" aria-hidden="true"><app-icon [name]="icon()" /></span>
    <div>
      <small>{{ label() }}</small
      ><strong>{{ value() }}</strong>
    </div>
  `,
  styles: [
    TONE_STYLES,
    `
      :host {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        padding: var(--space-4) var(--space-5);
        border: 1px solid var(--color-border);
        border-radius: var(--radius-lg);
        background: var(--color-surface);
        box-shadow: var(--shadow-sm);
      }
      .icon {
        display: grid;
        flex: none;
        place-items: center;
        width: 44px;
        height: 44px;
        border-radius: var(--radius-md);
        background: var(--tone-bg);
        color: var(--tone-fg);
        font-size: 1.25rem;
      }
      div {
        display: grid;
        line-height: 1.15;
      }
      small {
        color: var(--color-text-muted);
        font-size: var(--text-sm);
      }
      strong {
        color: var(--color-brand-900);
        font-size: var(--text-2xl);
      }
    `,
  ],
})
export class StatCardComponent {
  readonly icon = input.required<IconName>();
  readonly label = input.required<string>();
  readonly value = input<string | number>("");
  readonly tone = input<Tone>("info");
}
