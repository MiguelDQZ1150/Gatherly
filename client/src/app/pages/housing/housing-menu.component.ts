import { Component, output, signal } from '@angular/core';
import { HousingComponent } from './housing.component';
import { HousingImportComponent } from './housing-import.component';
import { HousingAssociationsComponent } from './housing-associations.component';
import { IconComponent } from '../../shared/icon/icon.component';

@Component({
  selector: 'app-housing-menu',
  imports: [IconComponent, HousingComponent, HousingImportComponent, HousingAssociationsComponent],
  templateUrl: './housing-menu.component.html',
  styleUrl: './housing.component.css',
})
export class HousingMenuComponent {
  readonly back = output<void>();
  readonly mode = signal<'menu' | 'manual' | 'bulk' | 'associations'>('menu');
}
