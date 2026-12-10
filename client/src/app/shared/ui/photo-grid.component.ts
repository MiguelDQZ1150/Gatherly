import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IconComponent } from '../icon/icon.component';

export type Photo = string | { url?: string | null; path?: string };

/**
 * Miniaturas de fotos. Las fotos guardadas se abren en otra pestaña;
 * con `removable`, son vistas previas con un botón para quitarlas.
 */
@Component({
  selector: 'app-photo-grid',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (photo of photos(); track $index) {
      @if (src(photo); as url) {
        @if (removable()) {
          <div class="thumb">
            <img [src]="url" [alt]="alt()" />
            <button type="button" aria-label="Quitar foto" (click)="remove.emit($index)"><app-icon name="x" /></button>
          </div>
        } @else {
          <a class="thumb" [href]="url" target="_blank" rel="noopener"><img [src]="url" [alt]="alt()" /></a>
        }
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    :host:empty {
      display: none;
    }
    .thumb {
      position: relative;
      display: block;
      width: 72px;
      height: 72px;
      overflow: hidden;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      background: var(--color-surface-alt);
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    a.thumb:hover {
      border-color: var(--color-brand-300);
    }
    button {
      position: absolute;
      top: 4px;
      right: 4px;
      display: grid;
      place-items: center;
      width: 22px;
      height: 22px;
      border: 0;
      border-radius: 50%;
      background: #03173cc0;
      color: #fff;
      font-size: 0.75rem;
      cursor: pointer;
    }
  `,
})
export class PhotoGridComponent {
  readonly photos = input<Photo[]>([]);
  readonly alt = input('Fotografía');
  readonly removable = input(false);
  readonly remove = output<number>();
  protected src(photo: Photo) {
    return typeof photo === 'string' ? photo : (photo.url ?? null);
  }
}
