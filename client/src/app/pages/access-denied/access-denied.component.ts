import { Component, EventEmitter, Output } from '@angular/core';
import { UI } from '../../shared/ui';

@Component({
  selector: 'app-access-denied',
  standalone:true,imports:[...UI],
  templateUrl: './access-denied.component.html',
  styleUrl: './access-denied.component.css',
})
export class AccessDeniedComponent {
  @Output() signedOut = new EventEmitter<void>();
}
