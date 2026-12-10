import { Component, output, signal } from '@angular/core';
import { HousingComponent } from './housing.component';
import { HousingImportComponent } from './housing-import.component';
import { HousingAssociationsComponent } from './housing-associations.component';
import { UI } from '../../shared/ui';

@Component({
  selector: 'app-housing-menu',
  imports: [...UI, HousingComponent, HousingImportComponent, HousingAssociationsComponent],
  templateUrl: './housing-menu.component.html',
})
export class HousingMenuComponent {
  readonly back = output<void>();
  readonly mode = signal<'menu' | 'manual' | 'bulk' | 'associations'>('menu');
}
