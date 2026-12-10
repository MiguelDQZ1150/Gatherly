import { Component } from '@angular/core';
import { BrandComponent } from '../brand/brand.component';

@Component({
  selector: 'app-auth-layout',
  standalone: true,
  imports: [BrandComponent],
  templateUrl: './auth-layout.component.html',
  styleUrl: './auth-layout.component.css',
})
export class AuthLayoutComponent {}
