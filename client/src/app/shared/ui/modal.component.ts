import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  inject,
  input,
  output,
} from '@angular/core';
import { IconComponent } from '../icon/icon.component';

let nextId = 0;

/**
 * Ventana modal estándar. Se muestra con `@if`: `@if (open()) { <app-modal title="…" (close)="…">…</app-modal> }`.
 * Cierra con Esc, con la X y al pulsar fuera (solo si el clic empieza y termina fuera,
 * para no cerrarla al arrastrar una selección de texto). Botones de pie: `<div class="modal-actions">`.
 */
@Component({
  selector: 'app-modal',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="backdrop"
      (pointerdown)="onBackdropDown($event)"
      (pointerup)="onBackdropUp($event)"
    >
      <section
        class="dialog"
        role="dialog"
        aria-modal="true"
        [attr.aria-labelledby]="titleId"
        [attr.data-size]="size()"
      >
        <header class="head">
          <div>
            @if (eyebrow()) {
              <p class="eyebrow">{{ eyebrow() }}</p>
            }
            <h2 [id]="titleId">{{ title() }}</h2>
            @if (description()) {
              <p class="description">{{ description() }}</p>
            }
          </div>
          <button class="close" type="button" aria-label="Cerrar" [disabled]="closeDisabled()" (click)="close.emit()">
            <app-icon name="x" />
          </button>
        </header>
        <div class="body"><ng-content /></div>
      </section>
    </div>
  `,
  styles: `
    .backdrop {
      position: fixed;
      inset: 0;
      z-index: 80;
      display: grid;
      place-items: center;
      padding: var(--space-4);
      overflow-y: auto;
      background: #03173c80;
      backdrop-filter: blur(3px);
      animation: fade var(--duration-base) var(--ease);
    }
    .dialog {
      width: min(100%, 34rem);
      max-height: calc(100dvh - 2 * var(--space-4));
      overflow-y: auto;
      border-radius: var(--radius-xl);
      background: var(--color-surface);
      box-shadow: var(--shadow-lg);
      animation: rise var(--duration-base) var(--ease);
    }
    .dialog[data-size='lg'] {
      width: min(100%, 52rem);
    }
    .dialog[data-size='sm'] {
      width: min(100%, 26rem);
    }
    .head {
      position: sticky;
      top: 0;
      z-index: 1;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--space-4);
      padding: var(--space-6) var(--space-6) var(--space-4);
      border-bottom: 1px solid var(--color-border);
      background: var(--color-surface);
    }
    .eyebrow {
      margin: 0 0 var(--space-1);
      color: var(--color-brand-500);
      font-size: var(--text-xs);
      font-weight: var(--weight-bold);
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }
    h2 {
      margin: 0;
      color: var(--color-brand-900);
      font-size: var(--text-xl);
      letter-spacing: -0.02em;
    }
    .description {
      margin: var(--space-1) 0 0;
      color: var(--color-text-muted);
      font-size: var(--text-sm);
      line-height: 1.45;
    }
    .close {
      display: grid;
      flex: none;
      place-items: center;
      width: 36px;
      height: 36px;
      border: 0;
      border-radius: 50%;
      background: var(--color-surface-alt);
      color: var(--color-text-soft);
      font-size: 1.1rem;
      cursor: pointer;
    }
    .close:hover:not(:disabled) {
      background: var(--color-brand-50);
      color: var(--color-brand-700);
    }
    .close:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .body {
      padding: var(--space-5) var(--space-6) var(--space-6);
    }
    @keyframes fade {
      from {
        opacity: 0;
      }
    }
    @keyframes rise {
      from {
        opacity: 0;
        transform: translateY(12px);
      }
    }
    @media (max-width: 640px) {
      .backdrop {
        place-items: end center;
        padding: 0;
      }
      .dialog,
      .dialog[data-size] {
        width: 100%;
        max-height: 92dvh;
        border-radius: var(--radius-xl) var(--radius-xl) 0 0;
      }
      .head {
        padding: var(--space-5) var(--space-4) var(--space-3);
      }
      .body {
        padding: var(--space-4);
      }
    }
  `,
})
export class ModalComponent implements OnInit, OnDestroy {
  readonly title = input.required<string>();
  readonly eyebrow = input('');
  readonly description = input('');
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  /** Mientras se guarda, la modal no se puede cerrar. */
  readonly closeDisabled = input(false);
  readonly close = output<void>();

  protected readonly titleId = `modal-title-${++nextId}`;
  private downOutside = false;
  private readonly host = inject(ElementRef<HTMLElement>);
  private previousFocus: HTMLElement | null = null;

  ngOnInit() {
    this.previousFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    queueMicrotask(() => {
      const target = this.host.nativeElement.querySelector(
        '.body input, .body select, .body textarea, .body button, .close',
      ) as HTMLElement | null;
      target?.focus();
    });
  }

  ngOnDestroy() {
    document.body.style.overflow = '';
    this.previousFocus?.focus?.();
  }

  protected onBackdropDown(event: PointerEvent): void {
    // Devolver false desde una expresión de Angular cancela el foco nativo del control.
    this.downOutside = event.target === event.currentTarget;
  }

  protected onBackdropUp(event: PointerEvent) {
    if (this.downOutside && event.target === event.currentTarget && !this.closeDisabled()) this.close.emit();
    this.downOutside = false;
  }

  @HostListener('document:keydown.escape')
  protected onEscape() {
    if (!this.closeDisabled()) this.close.emit();
  }
}
