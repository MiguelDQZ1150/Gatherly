import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Círculo con las iniciales (nombre y primer apellido) de una persona. */
@Component({
  selector: 'app-avatar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[style.--avatar-size.px]': 'size()', '[attr.data-tone]': 'tone()' },
  template: `{{ initials() }}`,
  styles: `
    :host {
      --avatar-size: 40px;
      display: inline-grid;
      flex: none;
      place-items: center;
      width: var(--avatar-size);
      height: var(--avatar-size);
      border-radius: 50%;
      background: var(--gradient-primary);
      color: #fff;
      font-size: calc(var(--avatar-size) * 0.38);
      font-weight: var(--weight-bold);
      letter-spacing: 0.02em;
      line-height: 1;
    }
    :host([data-tone='soft']) {
      background: var(--color-brand-50);
      color: var(--color-brand-700);
    }
  `,
})
export class AvatarComponent {
  readonly name = input('');
  readonly size = input(40);
  readonly tone = input<'solid' | 'soft'>('solid');
  protected readonly initials = computed(() => {
    const words = this.name().trim().split(/\s+/).filter(Boolean);
    const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 1);
    return letters.toUpperCase();
  });
}
