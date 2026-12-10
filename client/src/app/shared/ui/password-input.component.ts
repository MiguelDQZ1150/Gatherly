import { ChangeDetectionStrategy, Component, forwardRef, input, signal } from '@angular/core';
import { NG_VALUE_ACCESSOR, type ControlValueAccessor } from '@angular/forms';
import { IconComponent } from '../icon/icon.component';

/**
 * Contraseña con botón para mostrarla u ocultarla. Funciona con ngModel y sus validadores:
 * `<app-password-input name="password" [(ngModel)]="password" required autocomplete="current-password" />`.
 */
@Component({
  selector: 'app-password-input',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => PasswordInputComponent), multi: true }],
  template: `
    <app-icon class="lead" name="lock" />
    <input
      [type]="visible() ? 'text' : 'password'"
      [attr.id]="inputId() || null"
      [attr.autocomplete]="autocomplete()"
      [placeholder]="placeholder()"
      [value]="value()"
      [disabled]="disabled()"
      (input)="update($any($event.target).value)"
      (blur)="onTouched()"
    />
    <button
      type="button"
      [attr.aria-label]="visible() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
      [attr.aria-pressed]="visible()"
      (click)="visible.set(!visible())"
    >
      <app-icon [name]="visible() ? 'eye-off' : 'eye'" />
    </button>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
    }
    .lead {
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
      padding: var(--space-2) 2.75rem var(--space-2) 2.4rem;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      color: var(--color-text);
      font: inherit;
      font-size: var(--text-base);
      font-weight: var(--weight-regular);
    }
    input:focus {
      border-color: var(--color-brand-400);
      outline: none;
      box-shadow: 0 0 0 3px #2b8aed29;
    }
    button {
      position: absolute;
      top: 50%;
      right: var(--space-1);
      display: grid;
      place-items: center;
      width: 34px;
      height: 34px;
      border: 0;
      border-radius: var(--radius-sm);
      background: transparent;
      color: var(--color-text-muted);
      cursor: pointer;
      transform: translateY(-50%);
    }
    button:hover {
      background: var(--color-brand-50);
      color: var(--color-brand-700);
    }
  `,
})
export class PasswordInputComponent implements ControlValueAccessor {
  readonly placeholder = input('Contraseña');
  readonly autocomplete = input('current-password');
  readonly inputId = input('');
  protected readonly value = signal('');
  protected readonly visible = signal(false);
  protected readonly disabled = signal(false);
  private onChange: (value: string) => void = () => {};
  protected onTouched: () => void = () => {};

  protected update(value: string) {
    this.value.set(value);
    this.onChange(value);
  }
  writeValue(value: string | null) {
    this.value.set(value ?? '');
  }
  registerOnChange(fn: (value: string) => void) {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void) {
    this.onTouched = fn;
  }
  setDisabledState(disabled: boolean) {
    this.disabled.set(disabled);
  }
}
