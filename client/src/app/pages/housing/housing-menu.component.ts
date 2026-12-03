import { Component, output, signal } from '@angular/core';
import { HousingComponent } from './housing.component';
import { HousingImportComponent } from './housing-import.component';

@Component({
  selector: 'app-housing-menu',
  imports: [HousingComponent, HousingImportComponent],
  templateUrl: './housing-menu.component.html',
  styleUrl: './housing.component.css',
})
export class HousingMenuComponent {
  readonly back = output<void>();
  readonly mode = signal<'menu' | 'manual' | 'bulk'>('menu');
}
