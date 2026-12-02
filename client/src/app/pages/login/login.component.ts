import { Component, EventEmitter, NgZone, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService, type GatherlyProfile } from '../../auth.service';
import { AuthLayoutComponent } from '../../shared/auth-layout/auth-layout.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [AuthLayoutComponent, FormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent {
  @Output() authenticated = new EventEmitter<GatherlyProfile>();
  @Output() recoverPassword = new EventEmitter<void>();

  email = '';
  password = '';
  showPassword = false;
  busy = false;
  errorMessage = '';

  constructor(private readonly auth: AuthService, private readonly zone: NgZone) {}

  async signIn(): Promise<void> {
    this.errorMessage = '';
    if (!this.email.trim() || !this.password) {
      this.errorMessage = 'Ingresa tu correo y contraseña para continuar.';
      return;
    }

    this.busy = true;
    try {
      const { profile, error } = await this.auth.signIn(this.email.trim(), this.password);
      this.zone.run(() => {
        if (error || !profile) {
          this.errorMessage = 'No pudimos iniciar sesión. Revisa tus datos o solicita recuperar tu contraseña.';
          return;
        }
        this.authenticated.emit(profile);
      });
    } catch {
      this.zone.run(() => { this.errorMessage = 'No pudimos conectar con Supabase. Revisa tu conexión e inténtalo de nuevo.'; });
    } finally {
      this.zone.run(() => { this.busy = false; });
    }
  }
}
