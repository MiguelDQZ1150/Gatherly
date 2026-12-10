import { Component, EventEmitter, Output } from '@angular/core';
import { BrandComponent } from '../../shared/brand/brand.component';

@Component({
  selector: 'app-access-denied',
  standalone:true,imports:[BrandComponent],
  templateUrl: './access-denied.component.html',
  styleUrl: './access-denied.component.css',
})
export class AccessDeniedComponent {
  @Output() signedOut = new EventEmitter<void>();
}
