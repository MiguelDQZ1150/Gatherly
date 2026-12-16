import { Component, input, output } from '@angular/core';
import { UI } from '../../shared/ui';

@Component({
  selector: 'app-maintenance-photos',
  imports: [...UI],
  template: `
  <fieldset class="plain-fieldset evidence" [disabled]="saving() || processing()">
    <legend>{{ required() ? 'Fotografías de la novedad' : 'Registro fotográfico (opcional)' }}</legend>
    <small class="field__hint">{{ required() ? 'Adjunta entre 1 y 3 fotos' : 'Hasta 3 fotos' }} en JPG, PNG o WebP. Se comprimen automáticamente.</small>
    <div class="photo-actions">
      <input #picker type="file" hidden multiple accept="image/jpeg,image/png,image/webp" (change)="selectFiles.emit($event)" />
      <input #camera type="file" hidden accept="image/*" capture="environment" (change)="selectFiles.emit($event)" />
      <button type="button" class="btn btn--secondary btn--sm" [disabled]="photos().length >= 3" (click)="picker.click()"><app-icon name="upload" /> Adjuntar fotos</button>
      <button type="button" class="btn btn--secondary btn--sm camera" [disabled]="photos().length >= 3" (click)="camera.click()">Tomar foto</button>
      <small aria-live="polite">{{ processing() ? 'Preparando fotos…' : photos().length + ' de 3' }}</small>
    </div>
    <app-photo-grid [photos]="photos()" [removable]="true" alt="Vista previa de evidencia" (remove)="remove.emit($event)" />
  </fieldset>
  `,
  styles: `
    legend { font-size: var(--text-sm); font-weight: var(--weight-semibold); padding: 0; }
    .photo-actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); margin: var(--space-3) 0; }
    @media (hover: hover) and (pointer: fine) { .camera { display: none; } }
  `,
})
export class MaintenancePhotosComponent {
  readonly required = input(false);
  readonly photos = input.required<string[]>();
  readonly processing = input.required<boolean>();
  readonly saving = input.required<boolean>();
  readonly selectFiles = output<Event>();
  readonly remove = output<number>();
}
