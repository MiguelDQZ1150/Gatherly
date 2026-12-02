import { Component, EventEmitter, Output } from '@angular/core';

@Component({
  selector: 'app-access-denied',
  standalone: true,
  templateUrl: './access-denied.component.html',
  styleUrl: './access-denied.component.css',
})
export class AccessDeniedComponent {
  @Output() signedOut = new EventEmitter<void>();
}
